import {readFileSync, readdirSync,existsSync} from 'node:fs';
const root=new URL('../../tmp/lx-panel/',import.meta.url);
const p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
export function measure(id){
 const path=p=>new URL(id+'/'+p,root);
 const text=p=>existsSync(path(p))?readFileSync(path(p),'utf8'):'';
 const json=p=>JSON.parse(text(p+'.json')||'null');
 const cad=json('cadence'),v=json('validation'),d=json('diff'),gestures=json('gestures');
 const timings=k=>cad?.perf.map(w=>+p95(w[k]).toFixed(2));
 const status=Object.fromEntries(text('status').trim().split('\n').map(x=>x.split(' ')));
 const failures=Object.entries(status).filter(([,code])=>code!=='0').map(([name])=>name);
 const frame=json('viewerFrames')?.map(p95);
 const passed=k=>text(k+'.log').match(/^# pass (\d+)/m)?.[1];
 const files=readdirSync(path('.'));
 const seconds=kind=>+files.filter(x=>x.endsWith('.log')).reduce((s,x)=>s+Number(text(x).match(new RegExp('^'+kind+' ([0-9.]+)','m'))?.[1]||0),0).toFixed(2);
 const result={id,start:text('start').trim(),end:text('end').trim(),failures,units:passed('unit'),regression:passed('regression'),viewer:frame,warm:timings('hot'),zoom:timings('cold'),miss:timings('misses'),outside:d?.outside,pct:d?.percent,repeat:d?.repeat,states:gestures?.length,comparisons:gestures?.filter(g=>g.equal===true).length,wheel:gestures?.filter(g=>g.label===578).map(g=>g.volume),live:[v?.live?.tick,v?.after?.tick],saved:files.filter(x=>x.endsWith('.png')&&x!=='difference.png').length,userSec:seconds('user'),systemSec:seconds('sys')};
 return result;
}
if(process.argv[1]?.endsWith('panel-results.mjs'))for(const id of process.argv.slice(2))console.log(JSON.stringify(measure(id)));
