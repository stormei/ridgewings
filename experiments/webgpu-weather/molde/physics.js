import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import wasmBinaryUrl from '@0x62/jsbsim-wasm/wasm/binary?url';
import wasmModuleUrl from '@0x62/jsbsim-wasm/wasm/module?url';
import {solveArcusTrim} from '../../../src/aircraft/arcus/arcus-s-trim.js';
import {SITE,local,geodetic} from './geography.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export async function createArcusPhysics(heightAt){
 const response=await fetch('/jsbsim-data/aircraft/arcus/arcus.xml');if(!response.ok)throw Error('Arcus flight model unavailable');const xml=await response.text();
 const fdm=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:wasmBinaryUrl,log:{console:false,stripAnsi:true}});
 fdm.writeDataFile('aircraft/arcus/arcus.xml',xml);fdm.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});fdm.setDt(1/120);if(!fdm.loadModel('arcus'))throw Error('Arcus JSBSim load failed');
 const get=key=>fdm.getPropertyValue(key),set=(key,value)=>fdm.setPropertyValue(key,value);
 let accumulator=0,time=0,x=-1600,z=650,running=false,trim=0,previous=null;
 const controls={roll:0,pitch:0,rudder:0,gear:0,airbrake:0,flaps:0,canopy:0};
 function reset(){const ll=geodetic(-1600,650);for(const [key,value] of Object.entries({'ic/h-sl-ft':653/.3048,'ic/terrain-elevation-ft':3/.3048,'ic/lat-gc-deg':ll.lat,'ic/long-gc-deg':ll.lon,'ic/psi-true-deg':SITE.headingDeg,'ic/phi-deg':0,'ic/theta-deg':3,'ic/p-rad_sec':0,'ic/q-rad_sec':0,'ic/r-rad_sec':0,'gear/gear-cmd-norm':0,'gear/gear-pos-norm':0,'fcs/flap-cmd-norm':0,'fcs/speedbrake-cmd-norm':0,'fcs/rudder-cmd-norm':0,'fcs/aileron-cmd-norm':0}))set(key,value);
  const result=solveArcusTrim({set,get,runIc:()=>fdm.runIc(),speedKts:58});if(!result.converged)throw Error('Arcus launch trim did not converge');trim=result.elevator;x=-1600;z=650;time=0;accumulator=0;controls.roll=controls.pitch=controls.rudder=0;previous=sample();return previous;
 }
 function sample(){const ll=geodetic(x,z);return {x,z,y:get('position/h-sl-ft')*.3048-SITE.elevationM,heading:get('attitude/psi-rad'),pitch:get('attitude/theta-rad'),bank:get('attitude/phi-rad'),ias:get('velocities/vc-kts'),climb:get('velocities/h-dot-fps')*.3048,load:get('accelerations/Nz'),lat:ll.lat,lon:ll.lon,time,gear:get('gear/gear-pos-norm')};}
 function update(dt){if(!running)return sample();accumulator=Math.min(accumulator+Math.min(dt,.1),.2);while(accumulator>=1/120){previous=sample();set('fcs/aileron-cmd-norm',controls.roll);set('fcs/elevator-cmd-norm',clamp(trim+controls.pitch,-1,1));set('fcs/rudder-cmd-norm',controls.rudder);set('fcs/speedbrake-cmd-norm',controls.airbrake);set('gear/gear-cmd-norm',controls.gear);set('fcs/flap-cmd-norm',controls.flaps);set('ic/terrain-elevation-ft',heightAt(x,z)/.3048);set('position/terrain-elevation-asl-ft',heightAt(x,z)/.3048);
   if(!fdm.run())throw Error('JSBSim flight step failed');x+=get('velocities/v-east-fps')*.3048/120;z-=get('velocities/v-north-fps')*.3048/120;time+=1/120;accumulator-=1/120;
  }
  const current=sample(),a=accumulator*120,result={...current};for(const key of ['x','y','z','pitch','bank'])result[key]=previous[key]+(current[key]-previous[key])*a;
  result.heading=previous.heading+Math.atan2(Math.sin(current.heading-previous.heading),Math.cos(current.heading-previous.heading))*a;
  if(!Object.values(result).every(Number.isFinite))throw Error('Non-finite Arcus flight state');return result;
 }
 reset();return {fdm,controls,reset,update,sample,get running(){return running;},set running(value){running=!!value;accumulator=0;},dispose(){fdm.destroy();}};
}
