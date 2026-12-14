import {readFileSync,writeFileSync} from 'node:fs';
import {esPolar} from './es-polar.mjs';
import {mePolar} from './me-polar.mjs';
import {optimum} from './final-glide.mjs';
const es=process.argv.includes('--es');
const dir=new URL(es?'../../tmp/lx-soar/':'../../tmp/lx-final/',import.meta.url);
const sweep=readFileSync(new URL(es?'es-sweep.mjs':'sweep.mjs',dir),'utf8');
const script=sweep.replace("const runIc = () => assert(sim.runIc()", "const runIc = () => assert((set('ic/psi-true-deg',180+Math.atan2(18,10)*180/Math.PI),sim.runIc())").split('    const samples =')[0].replace("'ic/psi-true-deg': 0","'ic/psi-true-deg': 180+Math.atan2(18,10)*180/Math.PI")+`
    let x=2160,z=-1200;
    const track=[];
    for(let tick=0;tick<120*120;tick++){
      if(tick%12===0||x*18-z*10<=0){
        track.push({tick,x,z,altitudeM:get('position/h-sl-ft')*.3048,cas:get('velocities/vc-kts')*1.852});
        if(x*18-z*10<=0)return track;
      }
      assert(sim.run());
      x+=get('velocities/v-east-fps')*.3048/120;
      z-=get('velocities/v-north-fps')*.3048/120;
    }
    console.log(track[0],track[1],track.at(-1));throw Error('Goal not crossed');
  } finally {sim.destroy()}
}
export {measure};
`;
const file=new URL('fly.mjs',dir);writeFileSync(file,script);
const {measure}=await import(file.href);
const flights=[];
for(const mc of [0,1,2]){
 const {cas,ratio}=optimum(es?esPolar:mePolar,mc,0,0),predicted=1396-Math.hypot(2160,1200)/ratio;
 const track=await measure(cas),end=track.at(-1);
 const summary={mc,cas,predicted,actual:end.altitudeM,error:end.altitudeM-predicted,miss:Math.hypot(end.x,end.z),seconds:end.tick/120};
 console.log(summary);flights.push({...summary,track});
}
writeFileSync(new URL('tracks.json',dir),JSON.stringify(flights));
