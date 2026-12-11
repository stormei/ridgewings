import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout,control]=process.argv.slice(2);
const at=(root,file)=>pathToFileURL(resolve(root,file));
const {moistAscent,prepareSounding}=await import(at(checkout,'imported-moist-plume.js'));
const {atmosphericColumn,setImportedAtmosphere,interpolateLayer,importedFlightAtmosphere}=await import(at(checkout,'atmosphere-profile.js'));
const {createSoaringWeather}=await import(at(checkout,'soaring-weather.js'));
const baseline=await import(at(control,'soaring-weather.js'));
const baselineProfile=await import(at(control,'atmosphere-profile.js'));

function profile(moist,offset=0){
 const sounding=[];
 for(let z=0;z<=2400;z+=25){
  sounding.push({height:z+offset,temperature:23-.009*z+Math.max(0,z-1300)*.013,
   dewPoint:(moist?20:-5)-.004*z});
 }
 return {...sounding[0],sounding,pressureHpa:1000,excess:2,lapse:.009,inversion:1600+offset,
  upperWind:1.25,veer:12};
}
const moist=profile(true),dry=profile(false),elevated=profile(true,500);
setImportedAtmosphere(moist);
const unheated=atmosphericColumn('imported',0,0);
assert.equal(unheated.top,0);
assert.equal(unheated.condensation,null);
const cloudy=atmosphericColumn('imported',0,1);
assert.ok(cloudy.condensation>0&&cloudy.condensation<cloudy.top);
setImportedAtmosphere(dry);
const capped=atmosphericColumn('imported',0,1);
assert.equal(capped.condensation,null);
assert.ok(capped.top>0);
setImportedAtmosphere(elevated);
const terrainTrigger=atmosphericColumn('imported',500,1);
assert.ok(Math.abs(terrainTrigger.top-cloudy.top-500)<25);
assert.ok(Math.abs(terrainTrigger.condensation-cloudy.condensation-500)<=25);

function bolton(temperature,dewPoint){
 const t=temperature+273.15,d=dewPoint+273.15;
 return (t-(1/(1/(d-56)+Math.log(t/d)/800)+56))/.0098;
}
const source=prepareSounding(moist,interpolateLayer);
const controls=[1,2].map(excess=>{
 const column=moistAscent(source,0,moist.inversion,moist.temperature,moist.dewPoint,excess,0);
 const analytical=bolton(moist.temperature+excess,moist.dewPoint);
 assert.ok(Math.abs(column.condensation-analytical)<=25);
 return {...column,boltonMetres:analytical};
});
assert.ok(controls[1].condensation>controls[0].condensation);

const settings={atmosphere:'imported',terrainFlow:true,cover:.38,windMps:5,windFrom:270,
 hourOfDay:13,turbulence:.25,sun:{x:0,y:1,z:0}};
function make(create,weather,height=()=>0){
 const field=create({height,landClass:()=>3,seed:731});
 field.configure(weather);
 return field;
}
setImportedAtmosphere(moist);
baselineProfile.setImportedAtmosphere(moist);
for(const y of [0,350,900,1500,3100]){
 assert.deepEqual(importedFlightAtmosphere(y,500),baselineProfile.importedFlightAtmosphere(y,500));
}
const first=make(createSoaringWeather,settings);
const second=make(createSoaringWeather,settings);
const p={x:0,y:400,z:0};
let nonzeroSupply=0;
for(let t=0;t<=720;t+=10){
 first.setTime(t);second.setTime(t);
 const main=first.sample(p);
 for(const y of [80,240,690,1900])first.sample({x:p.x+30,y,z:p.z},false);
 assert.deepEqual(main,second.sample(p));
 const clouds=first.cloudSources(p,[]);
 assert.deepEqual(clouds,second.cloudSources(p,[]));
 nonzeroSupply+=clouds.filter(c=>c.cloud>.015&&c.base<c.cloudTop).length;
}
assert.ok(nonzeroSupply>0);
const dryField=make(createSoaringWeather,settings);
setImportedAtmosphere(dry);
dryField.setTime(900);
dryField.sample(p);
assert.deepEqual(dryField.cloudSources(p,[]),[]);
const weather={...settings,atmosphere:'fair'};
const slope=(x,z)=>Math.max(-50,Math.min(350,(x+.4*z)*.16));
const oldFair=make(baseline.createSoaringWeather,weather,slope);
const newFair=make(createSoaringWeather,weather,slope);
let parityChecks=0,ridgeMin=Infinity,ridgeMax=-Infinity;
for(let t=0;t<=120;t+=10){
 oldFair.setTime(t);newFair.setTime(t);
 for(const x of [-350,0,350])for(const y of [175,600,1300,2800]){
  const position={x,y,z:50};
  const sample=newFair.sample(position);
  assert.deepEqual(oldFair.sample(position),sample);
  ridgeMin=Math.min(sample.ridge,ridgeMin);ridgeMax=Math.max(sample.ridge,ridgeMax);
  parityChecks++;
 }
}
newFair.configure(settings);newFair.sample(p);
newFair.configure(weather);oldFair.setTime(140);newFair.setTime(140);
const cleanFair=make(baseline.createSoaringWeather,weather,slope);
cleanFair.setTime(140);
assert.deepEqual(newFair.sample(p),cleanFair.sample(p));
console.log(JSON.stringify({unheated,cloudy,capped,terrainTrigger,controls,nonzeroSupply,
 deterministicTimeSteps:73,readOnlyProbeCount:292,fairExactSamples:parityChecks,
 fairRidgeRangeMps:[ridgeMin,ridgeMax],importedPressureAndTemperatureParity:true,
 presetDispatchParity:true},null,2));
