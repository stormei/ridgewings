import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../tmp/lx-maps/',import.meta.url);
const read=(name,format='utf8')=>readFileSync(new URL(name,root),format);
const escape=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;');
function run(folder,title,notes){
 const data=read(folder+'validation.json'),r=JSON.parse(data);
 if(!r.after||r.after.page!==2||r.errors.length)throw Error('Incomplete live run');
 const times=r.redrawMs.toSorted((a,b)=>a-b);
 const ms=p=>times[Math.ceil(times.length*p)-1].toFixed(2);
 console.log(title,r.live.tick,r.after.tick,ms(.95),ms(1));
 return `<h2>${title}</h2><p>${notes}</p><p>Recorded interval ${(Date.parse(r.finished)-Date.parse(r.started))/1000} s · ENLB ticks ${r.live.tick} → ${r.after.tick} · ${times.length} redraws, median ${ms(.5)} ms, p95 ${ms(.95)} ms, peak ${ms(1)} ms.</p>
 <section>${(folder?['profile']:['kartverket','data','profile','glide','arrival','viewer-profile','live-data','live-profile']).map(name=>`<figure><img alt="${name}" src="data:image/png;base64,${read(folder+name+'.png','base64')}"><figcaption>${name}</figcaption></figure>`).join('')}</section>
 <details><summary>Raw browser measurements</summary><pre>${escape(data)}</pre></details>`;
}
const html=`<!doctype html><meta charset=utf-8><title>RidgeWings · Bjorli navigation</title>
<style>body{max-width:1120px;margin:4% auto;padding:16px;font:17px/1.5 system-ui;color:#18384a}h2,summary{color:#076e65}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(470px,100%),1fr));gap:16px}figure{margin:0}img{width:100%}summary{cursor:pointer}pre{overflow:auto;font-size:13px}</style>
<h1>RidgeWings · LX9070 at Bjorli</h1>
<p>Development supplement · 12 December 2026 · AS 33 Me · Kartverket only. No change to the rejected C3 decision, geometry, materials, physics or reserved scenarios. No cross-aircraft trial in this increment.</p>
<p>Terrain at ENLB measures 583.2 m, 0.2 m above the nominal airport elevation. This point comparison does not establish accuracy elsewhere. The simulated approach and live JSBSim flight are separate scenarios. The PAGE dial, reverse bench click, page wrap, shadow toggle, replay, automatic zoom override and live page transition were checked in Chrome.</p>
<p>Timing covers synchronous slider input through canvas draw calls for seconds 90–149, including history reconstruction. It excludes GPU presentation. The first interval begins after initial capture and the second before Chrome launch. Neither measures total engineering time.</p>
${run('b-first/','First build · revised','The hovered PAGE label washed out. Instrument calculations passed the development checks.')}
${run('','Selected development build','The dial keeps its dark fill and gains a teal outline. Map tiles now persist across page changes at equal scale. Visual inspection confirmed the sidebar, profile and cockpit page changes. Exact manufacturer likeness remains unscored. The staged simulator requested a missing parked Eurofox scenery model.')}
<h2>Evidence and limitations</h2><pre style="white-space:pre-wrap">${escape(read('../../experiments/ridgewings-lx-map/docs/evidence.md'))}</pre>
${['b-tests.txt','protected-b.log','build-b.log'].map(file=>`<details><summary>${file}</summary><pre>${escape(read(file))}</pre></details>`).join('')}
<footer>© Kartverket CC BY 4.0 · resampled and shaded terrain · © OpenStreetMap contributors ODbL · simulation only</footer>`;
writeFileSync(new URL('navigation-report.html',root),html);
