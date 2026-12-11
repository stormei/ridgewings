import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout,input]=process.argv.slice(2);
const path=file=>pathToFileURL(join(resolve(checkout),file));
const {createSoaringWeather}=await import(path('soaring-weather.js'));
const {setImportedAtmosphere}=await import(path('atmosphere-profile.js'));
const {days,levels}=JSON.parse(readFileSync(input));
const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
const sampleOffsets=[-19.2,-9.6,0,9.6,19.2];
const results=[];
for(const day of days){
 if(day.windows.length<4){results.push({date:day.date,windows:[]});continue;}
 const columns=[];
 for(const row of day.windows){
  const names=['x','z'];
  const [x,z]=names.map(key=>row.profile.windLayers[0][key]);
  setImportedAtmosphere(row.profile);
  const varianceBySeed=[];
  const clouds=[];
  for(const seed of [731,732,733,734,735]){
   const f=createSoaringWeather({height:()=>0,landClass:()=>3,seed});
   f.configure({atmosphere:'imported',terrainFlow:true,cover:day.cloudy?.38:0,
    windMps:Math.hypot(x,z),windFrom:(Math.atan2(-x,z)*180/Math.PI+360)%360,
    ridge:1,turbulence:0,hourOfDay:row.endHour+1.25,sun:row.sun,
    surfaceConvection:{virtualTemperatureFlux:row.flux,virtualTemperature:row.thetaV}});
   const p={x:0,z:0,y:row.profile.inversion*.35};
   const traces=levels.map(()=>[]);
   for(let time=0;time<3600;time+=10){
    f.setTime(time);
    f.sample(p);
    if(time<1800)continue;
    for(const [index,h] of levels.entries()){
     const center=h*row.profile.inversion;
     traces[index].push(mean(sampleOffsets.map(d=>f.sample({...p,y:center+d},false).up)));
    }
    if(day.cloudy&&time%60===0){
     const nearby=f.cloudSources(p,[]).filter(s=>s.cloud>.015&&Math.hypot(s.x,s.z)<row.profile.inversion);
     if(nearby.length)clouds.push(Math.min(...nearby.map(s=>s.base)));
    }
   }
   varianceBySeed.push(traces.map(values=>{
    const center=mean(values);
    return mean(values.map(value=>(value-center)**2))/row.velocityScale**2;
   }));
  }
  const variance=levels.map((_,index)=>mean(varianceBySeed.map(seed=>seed[index])));
  columns.push({endHour:row.endHour,variance,clouds});
 }
 results.push({date:day.date,windows:columns});
}
process.stdout.write(JSON.stringify(results,null,2)+'\n');
