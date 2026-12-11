import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join, resolve} from 'node:path';
const [checkout] = process.argv.slice(2);
assert(checkout);
const reference = new URL('../../validation/observations-protocol.json', import.meta.url);
const input = readFileSync(reference);
const hash = createHash('sha256').update(input).digest('hex');
assert.equal(hash, '22cb57ded5101e88b6f708b104ad511c28655de1a609048b29f50ef3c441d87f');
const protocol = JSON.parse(input);
const model = await import(pathToFileURL(join(resolve(checkout), 'soaring-weather.js')));
const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
const rmse=values=>Math.sqrt(mean(values.map(w=>w*w)));
const median=values=>{
  const sorted=[...values].sort((a,b)=>a-b), n=sorted.length;
  return (sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2;
};
const steps=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const variance=s=>{
  const m=mean(s);
  return mean(s.map(w=>(w-m)**2));
};
function thermal({createSoaringWeather},clocked,depthMode) {
  const {levels,seeds,probeES}=protocol.thermal;
  const cases=[];
  for(const seed of seeds){
    const f=createSoaringWeather({height:()=>0,clocked,seed,mechanicalBoundary:clocked});
    f.configure({atmosphere:'blue',terrainFlow:true,windFrom:270,windMps:8,turbulence:0,ridge:1,cover:0,
      hourOfDay:14,sun:{x:0,y:1,z:0}});
    const depth=depthMode==='inversion'?f.thermalCeiling():f.atmosphere().top;
    const focus={x:0,y:depth*.35,z:0};
    const seconds=10, windowSize=1800/seconds, warmup=1800;
    const windows=steps(3,()=>probeES.map(()=>levels.map(()=>[])));
    for(let t=0;t<warmup+windows.length*1800;t+=seconds){
      f.setTime(t);
      if(clocked)f.advanceThermals(focus);
      else {
        // Match deployed clock and cloud preparation while leaving point
        // observations non-evolving. The baseline cloud path primes sources.
        f.cloudSources(focus,[]);
        f.sample(focus);
      }
      if(t<warmup)continue;
      const window=windows[Math.floor((t-warmup)/1800)];
      for(let c=0;c<probeES.length;c++){
        const [x,z]=probeES[c];
        for(let h=0;h<levels.length;h++){
          const y=levels[h]*depth;
          const value=mean([-10,0,10].map(d=>f.thermal({x,y:y+d,z},false)));
          window[c][h].push(value);
        }
      }
    }
    const profiles=windows.flatMap(window=>window.map(column=>column.map(s=>{
      assert.equal(s.length,windowSize);
      return variance(s);
    })));
    const medianProfile=levels.map((_,h)=>median(profiles.map(p=>p[h])));
    const peak=levels[medianProfile.indexOf(Math.max(...medianProfile))];
    cases.push({seed,depth,peak,medianProfile,profiles});
  }
  const combined=levels.map((level,h)=>({level,varianceM2S2:median(cases.flatMap(c=>c.profiles.map(p=>p[h])))}));
  const peak=combined.reduce((a,b)=>a.varianceM2S2>=b.varianceM2S2?a:b).level;
  const lower=combined.find(r=>r.level===.35).varianceM2S2,upper=combined.find(r=>r.level===.75).varianceM2S2;
  return {depthMode,peak,lower,upper,cases,combined,pass:peak>=.15&&peak<=.35&&lower>upper};
}
process.stdout.write(JSON.stringify(thermal(model, false, 'inversion'), null, 2) + '\n');
