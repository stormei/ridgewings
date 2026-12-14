const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const out=process.env.LX_OUTPUT;
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1440,height:980}});
 await page.goto('http://127.0.0.1:4198/ridgewings/');
 await page.waitForFunction(()=>window.ridgeMaps?.provider);
 const results=await page.evaluate(async()=>{
  const {LXNavigation}=await import('/src/flight/instruments/lx/prototype.js');
  const {default:records}=await import('/ridgewings/recordings.json');
  const cfg=window.ridgeMaps,f=cfg.fixture;
  const make=()=>{const c=document.createElement('canvas');c.width=480;c.height=800;return c.getContext('2d',{willReadFrequently:true})};
  const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const runs=[];
  for(const hz of [30,30,60,60,120,120]){
   const d=new LXNavigation(),c=make(),states=[],pixels=[];
   // 12 s excerpt, from established turn through first three-circle wind fix.
   for(let i=0;i<=1360;i++){
    const [tick,x,z,altitudeM,east,north,headingDeg,te,tasKts,speedKts]=records.me[i];
    d.sample({...f,windEast:undefined,windNorth:undefined,tick,x,z,altitudeM,east,north,headingDeg,te,tasKts,speedKts});
    if(i<1240)continue;
    states.push([d.snapshot(),d.soaring.wind,d.soaring.turn?.circles]);
    for(let frame=0;frame<hz/10;frame++)d.draw(c);
    if(i%40===0)pixels.push(await hash(c.getImageData(0,0,480,800).data));
   }
   runs.push({hz,trace:await hash(new TextEncoder().encode(JSON.stringify(states))),pixels});
  }
  const perf=[];
  for(let r=0;r<3;r++){
   const d=new LXNavigation(),c=make(),hot=[],cold=[];
   cfg.auto=false;
   for(let i=0;i<120;i++){
    for(let j=0;j<100;j++)d.update(f,(i*100+j)*125);
    const t=performance.now();d.draw(c);
    if(i>=20)hot.push(performance.now()-t);
   }
   for(let i=0;i<24;i++){
    d.action('zoom',i%2?1:-1);const t=performance.now();d.draw(c);
    if(i>=4)cold.push(performance.now()-t);
   }
   const misses=[];
   for(let i=0;i<16;i++){
    d.range=2.75+i*.17+r*.01;
    const t=performance.now();d.draw(c);misses.push(performance.now()-t);
   }
   perf.push({hot,cold,misses});
  }
  return {runs,perf};
 });
 fs.writeFileSync(out+'/cadence.json',JSON.stringify(results));
 const p95=a=>a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
 console.log(results.perf.map(w=>[p95(w.hot),p95(w.cold),p95(w.misses)]));
 for(const run of results.runs){assert.equal(run.trace,results.runs[0].trace);assert.deepEqual(run.pixels,results.runs[0].pixels)}
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
