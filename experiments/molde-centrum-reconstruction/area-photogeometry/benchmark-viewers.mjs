import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const [mode,out,holdout]=process.argv.slice(2);
if(!['fit','reserve'].includes(mode)||!out||(mode==='reserve'&&!holdout))throw Error('Specify fit or reserve, output, and reserve camera JSON if needed');
const port=process.env.PILOT_PREVIEW_PORT??'4192';
const host=`http://127.0.0.1:${port}`;
const debuggerHost='http://127.0.0.1:9334';
const routes={control:host+(process.env.PILOT_BASE_ROUTE??'/centrum-survey/'),
  pilot:host+(process.env.PILOT_TEST_ROUTE??'/moldegard-survey/?bench=1')};
const version=await fetch(debuggerHost+'/json/version').then(r=>r.json());
await fs.mkdir(out,{recursive:true});

async function session(route,task){
  const target=await fetch(debuggerHost+'/json/new?about:blank',{method:'PUT'}).then(r=>r.json());
  const connection=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{connection.onopen=resolve;connection.onerror=reject;});
  let sequence=0;
  const outstanding=new Map();
  const errors=[];
  connection.onmessage=({data})=>{
    const event=JSON.parse(data);
    if(event.id){
      const item=outstanding.get(event.id);
      if(item){
        outstanding.delete(event.id);
        clearTimeout(item.timeout);
        if(event.error)item.reject(Error(event.error.message));
        else item.resolve(event.result);
      }
    }else if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.text);
    else if(event.method==='Log.entryAdded'&&event.params.entry.level==='error'){
      errors.push(event.params.entry.text);
    }
  };
  function send(method,params={}){
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{outstanding.delete(id);reject(Error(method+' timed out'));},20000);
      outstanding.set(id,{resolve,reject,timeout});
      connection.send(JSON.stringify({id,method,params}));
    });
  }
  async function run(expression,awaitPromise=false){
    const reply=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});
    if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description??reply.exceptionDetails.text);
    return reply.result.value;
  }
  async function until(expression){
    for(let attempt=0;attempt<60;attempt++){
      if(await run(expression))return;
      await sleep(300);
    }
    throw Error('Viewer did not become ready');
  }
  async function shot(file){
    const screenshot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await fs.writeFile(path.join(out,file),Buffer.from(screenshot.data,'base64'));
  }
  try{
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        const context=original.call(this,kind,...args);
        if(kind.startsWith('webgl')&&context)window.surveyGl=context;
        return context;
      };
    `});
    await send('Page.bringToFront');
    await send('Page.navigate',{url:route});
    await until("document.querySelector('#status')?.textContent.startsWith('Survey surface')&&Boolean(window.surveyGl)");
    const device=await run("(()=>{const gl=window.surveyGl,ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)})()");
    const glErrors=()=>run("(()=>{const gl=window.surveyGl,codes=[];for(let i=0;i<16;i++){const code=gl.getError();if(!code)break;codes.push(code)}return codes})()");
    return {device,errors,...await task({run,send,shot,glErrors,until})};
  }finally{
    connection.close();
    await fetch(debuggerHost+'/json/close/'+target.id).catch(()=>{});
  }
}

async function fit(key){
  return session(routes[key],async({run,send,shot,glErrors})=>{
    const measurements=[];
    for(let index=0;index<3;index++){
      const name=['approach','close','overhead'][index];
      await run(`document.querySelectorAll('button[data-view]')[${index}].click()`);
      await sleep(6000);
      const pre=await glErrors();
      await shot(`${key}-${name}.png`);
      if(index===0&&key==='pilot'){
        const bytes=await run("performance.getEntriesByType('resource').filter(r=>r.name.includes('/bundle/')).reduce((sum,r)=>sum+r.encodedBodySize,0)");
        measurements.push({initialViewBundleBytes:bytes});
      }
      await run(`window.orbitSample=new Promise(resolve=>{
        const gaps=[];let started,prior;
        function tick(t){
          started??=t;
          if(prior!==undefined)gaps.push(t-prior);
          prior=t;
          if(t-started<12000)requestAnimationFrame(tick);else resolve(gaps);
        }
        requestAnimationFrame(tick);
      })`);
      const origin={x:640,y:392};
      await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...origin});
      const began=performance.now();
      while(performance.now()-began<12000){
        const time=(performance.now()-began)/1000;
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',buttons:1,
          x:origin.x+78*Math.sin(time*Math.PI/6),y:origin.y+17*Math.sin(time*Math.PI/3)});
        await sleep(12);
      }
      await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...origin});
      const gaps=await run('window.orbitSample',true);
      const sorted=gaps.slice().sort((a,b)=>a-b);
      const p95=sorted[Math.ceil(.95*sorted.length)-1],p99=sorted[Math.ceil(.99*sorted.length)-1];
      const stalls=gaps.filter(gap=>gap>50).length;
      const gl=await glErrors();
      const viewer=await run('window.pilotBench?.status()??null');
      measurements.push({name,gaps,p95,p99,stalls,preSampleGl:pre,sampleGl:gl,viewer,
        passed:p95<=18.5&&p99<=25&&stalls<=1&&pre.length===0&&gl.length===0});
      console.log(key,name,p95.toFixed(2),p99.toFixed(2),stalls);
    }
    return {measurements};
  });
}

const result={mode,browser:version.Browser,routes};
if(mode==='fit'){
  result.control=await fit('control');
  result.pilot=await fit('pilot');
}else{
  const views=JSON.parse(await fs.readFile(holdout,'utf8')).views;
  result.pilot=await session(routes.pilot,async({run,shot,glErrors,until})=>{
    const measurements=[];
    for(const [id,view] of Object.entries(views)){
      await until('window.pilotBench?.status().ready');
      await run(`window.pilotBench.setView(${JSON.stringify(view)})`);
      await sleep(2600);
      await shot(`${id}.png`);
      measurements.push({id,gl:await glErrors(),viewer:await run('window.pilotBench.status()')});
      console.log(id,measurements.at(-1));
    }
    return {measurements};
  });
}
await fs.writeFile(path.join(out,mode+'.json'),JSON.stringify(result,null,2)+'\n');
