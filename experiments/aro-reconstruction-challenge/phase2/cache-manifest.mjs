import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';

const [output] = process.argv.slice(2);
const browser='http://127.0.0.1:9334';
const page='http://127.0.0.1:4196/aro-cache-reader.html';
const target=await (await fetch(browser+'/json/new?'+encodeURIComponent(page),{method:'PUT'})).json();
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
let serial=0;
function evaluate(expression){
  const id=++serial;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('Cache reader timeout')),60000);
    const onResult=event=>{
      const data=JSON.parse(event.data);
      if(data.id!==id)return;
      ws.removeEventListener('message',onResult);
      clearTimeout(timeout);
      if(data.error||data.result.exceptionDetails)reject(Error(JSON.stringify(data.error??data.result.exceptionDetails)));
      else resolve(data.result.result.value);
    };
    ws.addEventListener('message',onResult);
    ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));
  });
}
try{
  for(let i=0;i<15;i++){
    if(await evaluate('location.href==='+JSON.stringify(page)))break;
    await wait(200);
  }
  const assets=await evaluate(`(async()=>{
    if(location.href!==${JSON.stringify(page)})throw Error('Unexpected page origin');
    const cache=await caches.open('flightline-map-tiles-v1');
    const picked=(await cache.keys()).filter(r=>r.url.startsWith('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'));
    return Promise.all(picked.sort((a,b)=>a.url.localeCompare(b.url)).map(async item=>{
      const bytes=await (await cache.match(item)).arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      return {url:item.url,bytes:bytes.byteLength,sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')};
    }));
  })()`);
  if(!assets.length)throw Error('No cached elevation tiles');
  fs.writeFileSync(output,JSON.stringify(assets,null,2)+'\n');
  console.log('Hashed '+assets.length+' cached elevation tiles');
}finally{
  ws.close();
  await fetch(browser+'/json/close/'+target.id).catch(()=>{});
}
