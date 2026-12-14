const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const out=process.env.LX_OUTPUT?process.env.LX_OUTPUT+'/':__dirname+'/../../tmp/lx-final/';
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:1440,height:980}});
  await p.goto('http://127.0.0.1:4198/ridgewings/');
  await p.waitForFunction(()=>!!window.ridgeMaps?.solution);
  const read=()=>p.evaluate(()=>window.ridgeMaps.solution);
  const key=n=>p.locator('#topKeys button').nth(n).click();
  const before=await read();
  await key(2);await key(2);
  assert(await p.locator('#mc').isDisabled());
  await p.locator('#bottomKeys button').last().click();
  await p.screenshot({path:out+'mc-dialog.png'});
  await key(1);
  const after=await read();assert.equal(after.mc,1.1);
  await p.locator('#reserve').selectOption('300');
  const higher=await read();
  assert(Math.abs(after.margin-higher.margin-200)<1e-6);assert.equal(higher.arrival,after.arrival);
  const windows=await p.evaluate(()=>{
   const slider=document.getElementById('mc');
   return Array.from({length:3},()=>{
    const samples=[];
    for(let i=0;i<150;i++){
     const start=performance.now();slider.value=i%2?'1':'2';slider.dispatchEvent(new Event('input'));
     if(i>=30)samples.push(performance.now()-start);
    }
    return samples;
   });
  });
  fs.writeFileSync(out+'controls.json',JSON.stringify({before,after,higher,windows}));
  console.log(windows.map(s=>s.sort((a,b)=>a-b)[113]));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
