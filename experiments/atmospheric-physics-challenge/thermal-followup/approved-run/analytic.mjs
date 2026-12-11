import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout]=process.argv.slice(2);
const file=name=>pathToFileURL(join(resolve(checkout),name));
const {convectiveVelocity,convectiveVariance}=await import(file('convective-boundary-layer.js'));
const {createSoaringWeather}=await import(file('soaring-weather.js'));
const {thermalCore}=await import(file('thermal-core.js'));
const {advanceThermalSite}=await import(file('thermal-parcels.js'));

const velocity=convectiveVelocity(1600,.12,300);
assert.equal(convectiveVelocity(1600,0,300),0);
assert.equal(convectiveVelocity(1600,-.12,300),0);
assert.ok(Math.abs(convectiveVelocity(1600,.96,300)/velocity-2)<1e-12);
assert.equal(convectiveVariance(0),0);
assert.ok(convectiveVariance(.3125)>convectiveVariance(.75));
const quadrature=[];
for(const phase of [0,1,3]){
 let net=0, absolute=0;
 for(let x=-16;x<=16;x+=.1){
  for(let z=-16;z<=16;z+=.1){
   const w=thermalCore(x,z,phase)*.01;
   net+=w;
   absolute+=Math.abs(w);
  }
 }
 const residual=Math.abs(net)/absolute;
 assert.ok(residual<1e-7);
 quadrature.push({phase,net,relativeResidual:residual});
}
const dry=createSoaringWeather({height:()=>0});
dry.configure({atmosphere:'blue',terrainFlow:true,turbulence:0,cover:0,
 sun:{x:0,y:1,z:0},surfaceConvection:{virtualTemperatureFlux:0,virtualTemperature:300}});
assert.equal(dry.sample({x:0,y:450,z:0}).thermal,0);
assert.equal(dry.sources({x:0,y:450,z:0}).length,0);
const fixed={target:1,ground:0,top:1900};
const uniform=advanceThermalSite(null,0,{...fixed,wind:()=>({x:8,z:-2})});
const uniformError=Math.max(...uniform.parcels.map(p=>Math.hypot(p.x-8*p.age,p.z+2*p.age)));
assert.equal(uniformError,0);
const calm=advanceThermalSite(null,0,{...fixed,wind:()=>({x:0,z:0})});
const shear=advanceThermalSite(null,0,{...fixed,wind:y=>({x:4+y*.008,z:0})});
assert.deepEqual(calm.parcels.map(p=>p.y),shear.parcels.map(p=>p.y));
assert.ok(shear.parcels.every(p=>p.x>=4*p.age));
assert.ok(shear.parcels.some(p=>p.x>8*p.age));
process.stdout.write(JSON.stringify({velocity,quadrature,uniformError,
 zeroFluxThermal:0,shear:shear.parcels.map(({age,x,y})=>({age,x,y}))},null,2)+'\n');
