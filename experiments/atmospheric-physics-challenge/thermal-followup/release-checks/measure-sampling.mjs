import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';

const [frozenPath,optimizedPath]=process.argv.slice(2);
const load=async checkout=>({
 ...await import(pathToFileURL(join(resolve(checkout),'soaring-weather.js'))),
 ...await import(pathToFileURL(join(resolve(checkout),'atmosphere-profile.js')))
});
const frozen=await load(frozenPath);
const optimized=await load(optimizedPath);
const waterMask=(ground,x,z)=>ground < -31 || (x < -1200 && z > 1840);
const heights=Array.from({length:121},(_,i)=>i*25);
const median=list=>[...list].sort((a,b)=>a-b)[Math.floor(list.length/2)];

function measure(model,preset,options){
 let terrainReads=0;
 const height=(x,z)=>{
  terrainReads++;
  return Math.sin(x/795)*40+Math.cos(z/655)*24;
 };
 const f=model.createSoaringWeather({height,seed:731,
  isWater:options.optimized
   ?(x,z,ground=height(x,z))=>waterMask(ground,x,z)
   :(x,z)=>waterMask(height(x,z),x,z),
  landClass:(x,z)=>Math.abs(Math.floor(x/300+z/270))%7});
 const profile={
  temperature:20,dewPoint:9,excess:5.8,lapse:.0061,inversion:1750,
  sounding:heights.map(height=>({height,temperature:20-height*.0061,dewPoint:9-height*.0028})),
  windLayers:heights.map(height=>({height,x:4+height*.003,z:1-height*.001}))
 };
 model.setImportedAtmosphere(profile);
 f.configure({atmosphere:preset,terrainFlow:true,windMps:6,turbulence:.25,
  surfaceConvection:{virtualTemperatureFlux:.12,virtualTemperature:297},
  cover:.30,hourOfDay:14,sun:{x:.6,y:.8,z:0}});
 const focus={x:45,y:600,z:50};
 for(let t=0;t<=300;t+=10){
  f.setTime(t);
  f.sample(focus);
 }
 const samples=[];
 const renewProfile=(step)=>{
  if(preset==='imported'&&step===1)model.setImportedAtmosphere({...profile,excess:4.9,inversion:1600});
 };
 for(let step=0;step<3;step++){
  renewProfile(step);
  f.setTime(320+step*10);
  f.sample(focus);
  for(let y=125;y<2100;y+=275){
   for(let n=0;n<44;n++){
    samples.push(f.sample({x:(n%11-5)*237,y,z:(Math.floor(n/11)-2)*327},false));
   }
  }
 }
 return {samples,terrainReads};
}
const rows=[];
for(const preset of ['fair','imported']){
 const warmA=measure(frozen,preset,{optimized:false});
 const warmB=measure(optimized,preset,{optimized:true});
 assert.deepEqual(warmB.samples,warmA.samples);
 const sampleHash=createHash('sha256').update(JSON.stringify(warmA.samples)).digest('hex');
 const timings=[];
 for(let trial=0;trial<5;trial++){
  const measurements={};
  const pair=[['frozen',frozen,false],['optimized',optimized,true]];
  if(trial%2)pair.reverse();
  for(const [label,model,isOptimized] of pair){
   const start=performance.now();
   const measured=measure(model,preset,{optimized:isOptimized});
   measurements[label]=performance.now()-start;
   assert.deepEqual(measured.samples,warmA.samples);
  }
  timings.push(measurements);
 }
 rows.push({preset,points:warmA.samples.length,sampleHash,timings,
  medianFrozenMs:median(timings.map(t=>t.frozen)),medianOptimizedMs:median(timings.map(t=>t.optimized)),
  frozenTerrainReads:warmA.terrainReads,optimizedTerrainReads:warmB.terrainReads});
}
process.stdout.write(JSON.stringify(rows,null,2)+'\n');
