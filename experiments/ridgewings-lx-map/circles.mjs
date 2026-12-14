// Bjorli test pilot. Drive normal JSBSim inputs, leave the simulator models unchanged.
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {electricAirframe} from '../../aircraft/as33-me/drive.js';
import {withTowHook} from '../../src/flight/aerotow-physics.js';
import {solveArcusTrim} from '../../src/aircraft/arcus/arcus-s-trim.js';
import {createVariometer} from '../../src/flight/variometer.js';
import {Soaring} from './soaring.mjs';
const model=readFileSync(new URL('../../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
const recordings={};
const out=new URL('../../tmp/lx-soar/',import.meta.url);
const clamp=n=>Math.max(-1,Math.min(1,n));
async function fly(me,dir){
 const samples=recordings[me?'me':'es']=[];
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',me?withTowHook(electricAirframe(model)):model);
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  const dt=1/120,rad=Math.PI/180;
  sim.setDt(dt);if(!sim.loadModel('as33'))throw Error('load');
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);
  const target=me?60:54;
  for(const [k,v] of Object.entries({'ic/h-sl-ft':1396/.3048,'ic/terrain-elevation-ft':583/.3048,'ic/lat-gc-deg':62.235,'ic/long-gc-deg':8.245278,'ic/psi-true-deg':0,'ic/phi-deg':0,'gear/gear-cmd-norm':0,'gear/gear-pos-norm':0,'fcs/flap-cmd-norm':-.25}))set(k,v);
  const trim=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:target});
  if(!trim.converged)throw Error('trim');
  const pitch=get('attitude/theta-rad');
  const vario=createVariometer(),computer=new Soaring(),frames=[];
  vario.reset({altitudeM:1396,tasMps:get('velocities/vt-fps')*.3048,verticalMps:get('velocities/h-dot-fps')*.3048});
  let x=1200,z=-950,integral=0;
  for(let tick=1;tick<=120*165;tick++){
   const t=tick*dt,ramp=Math.max(0,Math.min(1,(t-4)/15));
   const roll=get('attitude/phi-rad'),bank=dir*32*rad*Math.max(0,Math.min(1,(t-20)/6,(151-t)/6));
   const v=get('velocities/vc-kts')-target;
   integral=clamp(integral+v*dt*.00075);
   set('fcs/aileron-cmd-norm',clamp((bank-roll)*1.6-get('velocities/p-rad_sec')*.3));
   set('fcs/rudder-cmd-norm',clamp(-get('aero/beta-deg')*.07-.12*bank));
   set('fcs/elevator-cmd-norm',clamp(trim.elevator-.009*v-integral+1.7*(get('attitude/theta-rad')-pitch)+get('velocities/q-rad_sec')*.52));
   set('atmosphere/wind-east-fps',4*ramp/.3048);set('atmosphere/wind-north-fps',-3*ramp/.3048);
   set('atmosphere/wind-down-fps',-2.2*ramp/.3048);
   if(!sim.run())throw Error('flight stopped');
   const east=get('velocities/v-east-fps')*.3048,north=get('velocities/v-north-fps')*.3048;
   x+=east*dt;z-=north*dt;
   const altitudeM=get('position/h-sl-ft')*.3048,tasMps=get('velocities/vt-fps')*.3048;
   const te=vario.update({altitudeM,tasMps,dt}).electronic;
   const frame={tick,x,z,altitudeM,east,north,headingDeg:get('attitude/psi-rad')/rad,te,tasKts:tasMps*3600/1852,speedKts:get('velocities/vc-kts'),bank:roll/rad,fix:3,airborne:true};
   computer.sample(frame);
   if(tick%12===1)samples.push([tick,x,z,altitudeM,east,north,frame.headingDeg,te,frame.tasKts,frame.speedKts,frame.bank].map(n=>Number(n.toFixed(6))));
   if(tick%120===1)frames.push({...frame,wind:computer.wind,active:computer.active,circles:computer.turn?.circles??0});
  }
  return {aircraft:me?'Me':'Es',dir,frames,climbs:computer.climbs};
 }finally{sim.destroy()}
}
const result=[];
for(const [me,dir] of [[true,1],[false,-1]]){
 const record=await fly(me,dir);result.push(record);
 const a=record.frames[133];
 console.log(record.aircraft,a.bank,a.speedKts,a.circles,a.wind,record.climbs);
}
writeFileSync(new URL('recordings.json',out),JSON.stringify(recordings));
writeFileSync(new URL('circles.json',out),JSON.stringify(result));
