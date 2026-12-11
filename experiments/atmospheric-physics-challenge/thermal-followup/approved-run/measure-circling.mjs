import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';

const [checkout] = process.argv.slice(2);
const dir=join(resolve(checkout),'experiments/atmospheric-physics-challenge');
const source=readFileSync(join(dir,'coupling.mjs'),'utf8');
const file=join(dir,'coupling-circling.mjs');
function amend(oldText,newText) {
 assert(source.includes(oldText),oldText);
 return [oldText,newText];
}
const replacements=[
 amend("{id: 'thermal-following', real: true, follow: true},",
 "{id: 'thermal-following', real: true, follow: true},\n    {id: 'thermal-circling', real: true, follow: true},"),
 amend("const ground = height(position.x, position.z);","const ground = height(position.x, position.z);\n      const circling = id === 'thermal-circling';"),
 amend("sun: id === 'ridge' ? {x: 0, y: -1, z: 0} : base.sun};",
 "sun: id === 'ridge' ? {x: 0, y: -1, z: 0} : base.sun};\n      if (circling) settings.windMps = 0;"),
 amend("position.z = core.z;", "position.z = core.z;\n        if (circling) { position.x = core.x; position.z += (58*.514444)**2/(9.80665*Math.tan(35*Math.PI/180)); }"),
 amend("const duration = real ? 16 : 5;","const duration = circling ? 60 : real ? 16 : 5;")
];
replacements.push(amend("const weather = driver.step();",`if (circling) {
          const bank = get('attitude/phi-rad');
          const rollRate = get('velocities/p-rad_sec');
          const bankTarget = -35*Math.PI/180;
          set('fcs/aileron-cmd-norm', Math.max(-1,Math.min(1,2*(bankTarget-bank)-.5*rollRate)));
        }
        const weather = driver.step();`));
replacements.push(amend("rollRate: get('velocities/p-rad_sec'), sdkTurbType:",
 "bankDeg: get('attitude/phi-rad')*180/Math.PI, rollRate: get('velocities/p-rad_sec'), sdkTurbType:"));
const adapted=replacements.reduce((text,[from,to])=>text.replace(from,to),source);
writeFileSync(file,adapted,{flag:'wx'});
try {
 const {measureCoupling}=await import(pathToFileURL(file));
 const base={atmosphere:'fair',terrainFlow:true,windFrom:270,windMps:8,turbulence:0,
  ridge:1,cloudBase:1600,cover:.38,hourOfDay:14,sun:{x:0,y:1,z:0}};
 const offlineProfile={temperature:19,dewPoint:10,lapse:.0065,inversion:1800,excess:5.5,pressureHpa:1002};
 const cases=await measureCoupling({base,offlineProfile,gaussian:x=>400*Math.exp(-((x/550)**2))});
 process.stdout.write(JSON.stringify(cases.filter(c=>['still','thermal','thermal-following','thermal-circling'].includes(c.id)))+'\n');
} finally {
 unlinkSync(file);
}
