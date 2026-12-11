import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {atmosphericColumn,setImportedAtmosphere} = await import(pathToFileURL(
 resolve(process.argv[2],'atmosphere-profile.js')));
const gravity=9.80665, cp=1004, latent=2.5e6, waterDryRatio=.622, seaLevelPressure=100000;
const satVaporPressure=t=>611.2*Math.exp(17.67*(t-273.15)/(t-29.65));
const humidity=(e,p)=>waterDryRatio*e/(p-(1-waterDryRatio)*e);
const densityTemperature=(t,vapor,liquid)=>t*(1+.61*vapor-liquid);
const staticEnergy=(t,z,vapor)=>cp*t+gravity*z+latent*vapor;

function equilibrium(energy,totalWater,z,p) {
 const unsaturated=(energy-gravity*z-latent*totalWater)/cp;
 if(totalWater<=humidity(satVaporPressure(unsaturated),p)){
  return {temperature:unsaturated,vapor:totalWater,liquid:0};
 }
 let low=unsaturated, high=(energy-gravity*z)/cp;
 for(let i=0;i<42;i++){
  const t=(low+high)/2;
  if(staticEnergy(t,z,humidity(satVaporPressure(t),p))<energy)low=t;
  else high=t;
 }
 const temperature=(low+high)/2;
 const vapor=humidity(satVaporPressure(temperature),p);
 return {temperature,vapor,liquid:totalWater-vapor};
}

function sounding(regime,z) {
 const temperature=296-.009*z+Math.max(0,z-1300)*.010;
 const pressure=seaLevelPressure*Math.exp(-z/8500);
 const dewPoint=regime==='moist'?287-.0035*z:270-.0035*z;
 const vapor=humidity(satVaporPressure(dewPoint),pressure);
 return {temperature,dewPoint,pressure,vapor};
}

function propagate(regime,entrainment,step) {
 const ambient=sounding(regime,0);
 let energy=staticEnergy(ambient.temperature+2,0,ambient.vapor);
 let totalWater=ambient.vapor, kinetic=.5, last=null;
 let base=null, firstCondensation=null, peakLiquid=0, top=2400;
 let maxEnergyError=0, maxWaterError=0;
 const rows=[];
 for(let z=0;z<=2400;z+=step){
  const local=sounding(regime,z);
  if(z>0){
   const middle=sounding(regime,z-step/2);
   const dilution=-Math.expm1(-entrainment*step);
   energy+=(staticEnergy(middle.temperature,z-step/2,middle.vapor)-energy)*dilution;
   totalWater+=(middle.vapor-totalWater)*dilution;
  }
  const parcel=equilibrium(energy,totalWater,z,local.pressure);
  const reference=densityTemperature(local.temperature,local.vapor,0);
  const buoyancy=gravity*(densityTemperature(parcel.temperature,parcel.vapor,parcel.liquid)/reference-1);
  if(last){
   const decay=Math.exp(-2*entrainment*step);
   const duration=entrainment===0?step:-Math.expm1(-2*entrainment*step)/(2*entrainment);
   const next=kinetic*decay+(last.buoyancy+buoyancy)*duration/2;
   if(next<=0){
    top=z-step+step*kinetic/(kinetic-next);
    break;
   }
   kinetic=next;
  }
  maxEnergyError=Math.max(maxEnergyError,Math.abs(staticEnergy(parcel.temperature,z,parcel.vapor)-energy));
  maxWaterError=Math.max(maxWaterError,Math.abs(parcel.vapor+parcel.liquid-totalWater));
  assert(parcel.liquid>=0&&parcel.vapor>=0);
  if(parcel.liquid>0){
   firstCondensation??=z;
   if(buoyancy>0)base??=z;
  }
  peakLiquid=Math.max(peakLiquid,parcel.liquid);
  last={z,buoyancy,speed:Math.sqrt(2*kinetic),liquid:parcel.liquid,temperature:parcel.temperature,energy,totalWater};
  rows.push(last);
 }
 assert(maxEnergyError<1e-4&&maxWaterError<1e-12);
 return {regime,entrainment,step,firstCondensation,firstPositiveBuoyancyCondensation:base,top,
  peakLiquidGPerKg:peakLiquid*1000,maxEnergyError,maxWaterError,rows};
}

const engine={};
for(const regime of ['dry','moist']){
 const profile=[];
 for(let z=0;z<=2400;z+=25){
  const s=sounding(regime,z);
  profile.push({height:z,temperature:s.temperature-273.15,dewPoint:s.dewPoint-273.15});
 }
 setImportedAtmosphere({temperature:profile[0].temperature,dewPoint:profile[0].dewPoint,
  lapse:.009,inversion:1600,excess:2,sounding:profile});
 engine[regime]=atmosphericColumn('imported',0,1);
}
const cases=['dry','moist'].flatMap(regime=>[0,.001,.002,.003].flatMap(entrainment=>
 [20,10,5].map(step=>propagate(regime,entrainment,step))));
assert(cases.filter(result=>result.regime==='dry').every(result=>result.peakLiquidGPerKg===0));
assert(cases.some(result=>result.regime==='moist'&&result.peakLiquidGPerKg>0));
console.log(JSON.stringify({engine,cases},null,2));
