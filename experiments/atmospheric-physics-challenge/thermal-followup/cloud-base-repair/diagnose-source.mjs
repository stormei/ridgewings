import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [checkout,input]=process.argv.slice(2);
const moduleUrl=name=>pathToFileURL(join(resolve(checkout),name));
const {setImportedAtmosphere}=await import(moduleUrl('atmosphere-profile.js'));
const {createSoaringWeather}=await import(moduleUrl('soaring-weather.js'));
const {days}=JSON.parse(readFileSync(input,'utf8'));
const day=days.find(item=>item.date==='20210710');
if(!day)throw new Error('The source audit is restricted to the exposed July 10 case');
const median=values=>{
 const sorted=[...values].sort((a,b)=>a-b), mid=Math.floor(sorted.length/2);
 return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
};

function boltonLcl(temperatureC,dewPointC) {
 const tk=temperatureC+273.15;
 const td=Math.min(tk,dewPointC+273.15);
 const lclTemperature=1/(1/(td-56)+Math.log(tk/td)/800)+56;
 return (tk-lclTemperature)/.0098;
}

const result=[];
for(const row of day.windows){
 const profile=row.profile;
 const {x,z}=profile.windLayers[0];
 const point={x:0,z:0,y:profile.inversion*.35};
 const windows=[];
 setImportedAtmosphere(profile);
 for(const seed of [731,732,733,734,735]){
  const weather=createSoaringWeather({height:()=>0,landClass:()=>3,seed});
  weather.configure({atmosphere:'imported',terrainFlow:true,cover:.38,
   windMps:Math.hypot(x,z),windFrom:(Math.atan2(-x,z)*180/Math.PI+360)%360,
   ridge:1,turbulence:0,hourOfDay:row.endHour+1.25,sun:row.sun,
   surfaceConvection:{virtualTemperatureFlux:row.flux,virtualTemperature:row.thetaV}});
  for(let time=0;time<3600;time+=10){
   weather.setTime(time);
   weather.sample(point);
   if(time<1800||time%60!==0)continue;
   const sources=weather.cloudSources(point,[]).filter(source=>source.cloud>.015&&
     Math.hypot(source.x,source.z)<profile.inversion&&Number.isFinite(source.storedHeat));
   if(!sources.length)continue;
   const trial=sources.map(source=>{
    const excess=profile.excess*source.storedHeat;
    return {excess,base:boltonLcl(profile.temperature+excess,profile.dewPoint),top:source.cloudTop};
   });
   const reachable=trial.filter(source=>source.base<=source.top);
   windows.push({lowestModeledBase:Math.min(...sources.map(source=>source.base)),
    lowestHeatedBase:Math.min(...trial.map(source=>source.base)),
    medianStoredExcessK:median(trial.map(source=>source.excess)),
    hasExistingPlumeTopAtHeatedBase:reachable.length>0});
  }
 }
 result.push({endHourUtc:row.endHour,samples:windows.length,
  medianModeledBaseM:median(windows.map(sample=>sample.lowestModeledBase)),
  medianHeatedBaseM:median(windows.map(sample=>sample.lowestHeatedBase)),
  medianStoredExcessK:median(windows.map(sample=>sample.medianStoredExcessK)),
  reachableSamples:windows.filter(sample=>sample.hasExistingPlumeTopAtHeatedBase).length});
}
console.log(JSON.stringify({date:day.date,diagnosticOnly:true,windows:result},null,2));
