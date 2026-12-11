import assert from 'node:assert/strict';
import {readFileSync, unlinkSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const checkout=resolve(process.argv[2]);
const bankDeg=Number(process.argv[3]??30);
assert([30,45].includes(bankDeg),'Expected one of the two documented orbit fixtures');
const dir=join(checkout,'experiments/atmospheric-physics-challenge');
const source=readFileSync(join(dir,'coupling.mjs'),'utf8');
const adapted=join(dir,'coupling-centering-evaluation.mjs');
const replacements=[
 ["const root = new URL('../../', import.meta.url);",
  "import {createThermalPilot} from '../../scripts/ls8-thermal-pilot.mjs';\nconst root = new URL('../../', import.meta.url);"],
 ["{id: 'thermal-following', real: true, follow: true},",
  "{id: 'thermal-following', real: true, follow: true},\n    {id: 'centered-still', sample: () => zero, follow: true},\n    {id: 'centered-prescribed', sample: () => zero, follow: true},\n    {id: 'thermal-centered-engine', real: true, follow: true},"],
 ["const ground = height(position.x, position.z);",
  "const ground = height(position.x, position.z);\n      const centered = id.startsWith('centered-') || id === 'thermal-centered-engine';"],
 ["if (imported) setImportedAtmosphere(offlineProfile);",
  "if (imported) setImportedAtmosphere(offlineProfile);\n      if (centered) settings.windMps = 0;"],
 ["const f = real ? createSoaringWeather({height,",
  "let commandedUp = 0;\n      let piloting = {};\n      const f = real ? createSoaringWeather({height,"],
 ["sample(p) {return sample(p, this.time);}",
  "sample(p) {return id === 'centered-prescribed' ? {...zero, east: 2, up: commandedUp} : sample(p, this.time);}"],
 ["if (id.startsWith('thermal')) {",
  `const pilot = centered ? createThermalPilot({bankDeg:${bankDeg},speedKts:58,thermal:id!=='centered-still',
        windMps:id==='centered-prescribed'?2:0},get,fixedDt) : null;
      if (id.startsWith('thermal')) {`],
 ["position.z = core.z;", `position.z = core.z;
        if (centered) {
          const heading=get('attitude/psi-rad'), speed=get('velocities/vt-fps')*metresPerFoot;
          const radius=speed**2/(9.81*Math.tan(${bankDeg}*Math.PI/180));
          position.x=core.x-Math.sin(heading)*190-Math.cos(heading)*radius*1.35;
          position.z=core.z+Math.cos(heading)*190-Math.sin(heading)*radius*1.35;
        }`],
 ["const duration = real ? 16 : 5;", "const duration = centered ? 120 : (real ? 16 : 5);"],
 ["const weather = driver.step();", `if (centered) {
          const controls=pilot.commands(tick*fixedDt,0);
          commandedUp=-controls['atmosphere/wind-down-fps']*metresPerFoot;
          for (const [key,value] of Object.entries(controls)) {
            if(key.startsWith('fcs/'))set(key,value);
          }
        }
        const weather = driver.step();`],
 ["assert(sim.run(), 'JSBSim stopped during ' + id);",
  "assert(sim.run(), 'JSBSim stopped during ' + id);\n        if(centered)piloting=pilot.step();"],
 ["rows.push({tick, time: weather.time, ...position, targetUp: weather.target.up,",
  `rows.push({tick, time: weather.time, ...position, targetUp: weather.target.up,
            bankDeg: get('attitude/phi-rad')*180/Math.PI, tas: get('velocities/vt-fps')*metresPerFoot,
            ...(centered ? {guidanceDistance:piloting.coreDistance} : {}),`],
];
const code=replacements.reduce((text,[before,after])=>{
 assert(text.includes(before),before);
 return text.replace(before,after);
},source);
writeFileSync(adapted,code,{flag:'wx'});
try {
 const {measureCoupling}=await import(pathToFileURL(adapted));
 const base={atmosphere:'fair',terrainFlow:true,windFrom:270,windMps:8,turbulence:0,ridge:1,
  cloudBase:1600,cover:.38,hourOfDay:14,sun:{x:0,y:1,z:0}};
 const offlineProfile={temperature:19,dewPoint:10,lapse:.0065,inversion:1800,excess:5.5,pressureHpa:1002};
 const all=await measureCoupling({base,offlineProfile,gaussian:x=>400*Math.exp(-((x/550)**2))});
 const centered=all.filter(c=>c.id.includes('centered'));
 assert(centered.length===3);
 function summary(c) {
  const rows=c.rows.filter(row=>row.time>=60);
  const start=rows[0], end=rows.at(-1), seconds=end.time-start.time;
  const energy=row=>row.altitude+row.tas**2/(2*9.80665);
  const mean=key=>rows.reduce((total,row)=>total+row[key],0)/rows.length;
  return {id:c.id,seconds,altitudeChangeM:end.altitude-start.altitude,energyRateMps:(energy(end)-energy(start))/seconds,
   averageAppliedUpMps:mean('up'),averageBankDeg:mean('bankDeg'),averageCASKts:mean('cas'),
   averageGuidanceDistanceM:mean('guidanceDistance'),maxWindErrorMps:c.maxWindError};
 }
 console.log(JSON.stringify({commandedBankDeg:bankDeg,summary:centered.map(summary),cases:centered},null,2));
} finally {
 unlinkSync(adapted);
}
