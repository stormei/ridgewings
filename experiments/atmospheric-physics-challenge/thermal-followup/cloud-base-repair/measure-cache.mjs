import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const roots=process.argv.slice(2);
const models=await Promise.all(roots.map(async root=>({
 ...await import(pathToFileURL(resolve(root,'soaring-weather.js'))),
 ...await import(pathToFileURL(resolve(root,'atmosphere-profile.js')))
})));
const sounding=Array.from({length:121},(_,i)=>({
 height:i*25,temperature:20-i*.15,dewPoint:10-i*.07
}));
const profile={temperature:20,dewPoint:10,excess:5.8,lapse:.006,inversion:1700,
 pressureHpa:1012,sounding};
const settings={atmosphere:'imported',terrainFlow:true,windMps:6,windFrom:270,
 turbulence:.25,cover:.30,hourOfDay:14,sun:{x:.6,y:.8,z:0},
 surfaceConvection:{virtualTemperatureFlux:.12,virtualTemperature:297}};
const focus={x:45,y:600,z:50};

function measure(model){
 const field=model.createSoaringWeather({
  height:(x,z)=>40*Math.sin(x/795)+24*Math.cos(z/655),
  seed:731, landClass:()=>3
 });
 model.setImportedAtmosphere(profile);
 field.configure(settings);
 for(let t=0;t<=300;t+=10){
  field.setTime(t);
  field.sample(focus);
 }
 const start=performance.now();
 const trace=[];
 for(let t=310;t<=350;t+=10){
  field.setTime(t);
  field.sample(focus);
  for(let y=125;y<=2050;y+=275){
   for(let n=0;n<44;n++){
    trace.push(field.sample({x:(n%11-5)*237,y,z:(Math.floor(n/11)-2)*327},false));
   }
  }
 }
 const durationMs=performance.now()-start;
 return {durationMs,samples:trace.length,digest:createHash('sha256').update(JSON.stringify(trace)).digest('hex')};
}

const rows=models.map(model=>{
 const witness=measure(model);
 return {samples:witness.samples,deterministicDigest:witness.digest,timesMs:[]};
});
for(let trial=0;trial<5;trial++){
 const indices=models.map((_,i)=>i);
 if(trial%2)indices.reverse();
 for(const i of indices){
  const measurement=measure(models[i]);
  assert.equal(measurement.digest,rows[i].deterministicDigest);
  rows[i].timesMs.push(measurement.durationMs);
 }
}
for(const row of rows)row.medianMs=[...row.timesMs].sort((a,b)=>a-b)[2];
console.log(JSON.stringify(rows,null,2));
