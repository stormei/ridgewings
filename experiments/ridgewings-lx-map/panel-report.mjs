import {measure} from './panel-results.mjs';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const dir=new URL('../../tmp/lx-panel/',import.meta.url);
const path=p=>new URL(p,dir);
const text=p=>readFileSync(path(p),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const pic=(p,title)=>'<figure><img alt="'+title+'" src="data:image/'+(p.endsWith('jpg')?'jpeg':'png')+';base64,'+readFileSync(path(p)).toString('base64')+'"><figcaption>'+title+'</figcaption></figure>';
const details=p=>existsSync(path(p))?'<details><summary>'+esc(p)+'</summary><pre>'+esc(text(p))+'</pre></details>':'';
const rows=['p1','p2','p3'].filter(id=>existsSync(path(id+'/end'))).map(measure);
const last=rows.at(-1);
const archive=text('../lx-soar/soaring-report.html');
const format=a=>a?.join(' / ')??'—';
function result(r){
 const id=r.id;
 return `<h3>${id.toUpperCase()} · ${r.start} to ${r.end}</h3>
 <p>${r.units} unit and ${r.regression} regression passes. Probe failures — ${esc(r.failures.join(', ')||'none')}. Timing and visual thresholds evaluated separately. Live Me ticks ${format(r.live)}. Physical wheel ${format(r.wheel)}. Matched panel states ${r.comparisons}. User CPU ${r.userSec} s, system CPU ${r.systemSec} s for timed commands.</p>
 <div class="pair">${pic(id+'/view.png','Direct viewer')}${pic(id+'/difference.png','Outside LCD in red, LCD in green')}${pic(id+'/cockpit-circle.png','Recorded turn')}${pic(id+'/live-profile.png','Live Me telemetry')}</div>
 ${['status','files.sha','protected.log','unit.log','regression.log','validation.json','gestures.json','controls.json','meta.json','cadence.json','viewerFrames.json','diff.json','build.log'].map(f=>details(id+'/'+f)).join('')}`;
}
const moving=id=>existsSync(path(id+'/moving.json'))?format(JSON.parse(text(id+'/moving.json')).map(a=>a.toSorted((x,y)=>x-y)[Math.ceil(a.length*.95)-1])):'—';
const main=archive.slice(0,archive.indexOf('<header>')).replace('Bjorli engineering record','AS 33 cockpit integration')+`
<header>RIDGEWINGS &nbsp; / &nbsp; AS 33 ME &nbsp; / &nbsp; 12 DEC 2026
<h1>Bjorli · Cockpit integration</h1><b>Isolated software installation · development use only</b>
<p>The installation uses the unmodified original AS 33 Me cockpit export in every view. The C3 Blender study remains separate. Its dimensions cannot be attributed to this installation. No hardware fidelity rating or release qualification.</p></header>
<h2>Fixed view and moving view</h2>
<p>The threshold outside the LCD is 0.10% above eight channel levels. The mask is unchanged. Of 20,854 T8 differences, 17,239 were around the instrument and 3,586 were in the title region. The new build retains the original viewer heading and uses RidgeWings in the app. Repeated stills are compared pixel for pixel.</p>
<div class="pair">${pic('../lx-run/base/view.png','Original fixed view')}${pic(last.id+'/view.png','Latest software installation')}</div>
<div class="scroll"><table><thead><tr><th>Run</th><th>Outside LCD</th><th>Repeat Δ</th><th>Static p95</th><th>Moving p95</th><th>Warm p95</th><th>Alternating zoom</th><th>Distinct ranges</th></tr></thead><tbody>
${rows.map(r=>`<tr><td>${r.id}</td><td>${r.outside} · ${r.pct.toFixed(5)}%</td><td>${r.repeat}</td><td>${format(r.viewer)}</td><td>${moving(r.id)}</td><td>${format(r.warm)}</td><td>${format(r.zoom)}</td><td>${format(r.miss)}</td></tr>`).join('')}
</tbody></table></div>
<p>Times in ms. Frozen limits are 18.5 for the fixed viewer, 0.50 for warm draws and 4.0 on zoom. P2 onwards reuses a still frame until something changes. The fixed probe measures animation callback intervals, so its result cannot establish sustained 3D rendering speed. The extra motion probe translates the camera by up to 25 mm and records three more 60-frame windows. Distinct ranges exercise cache misses. No paired flight timing verdict.</p>
<h2>Decisions and reproducibility</h2>
<pre>${esc(text('decisions.txt'))}</pre>
<p>${rows.length} of three allowed attempts. ${rows.reduce((a,r)=>a+r.saved,0)} stored captures plus two temporary iframe captures per completed browser run. No screenshots in the motion test. Wall time from ${esc(text('start').trim())} to last automated check was ${((Date.parse(last.end)-Date.parse(text('start')))/60000).toFixed(2)} minutes. One user budget approval, zero manual test interventions. Timed subprocess CPU totals exclude staging and report generation. GPU time was not metered. Vite development websocket warnings occurred with hot reload disabled. All experiments used exposed scenarios. No holdouts or merge.</p>
${rows.map(result).join('')}
<h2>Previous milestone archive</h2><p>The following earlier report preserves the separate C3 mechanical measurements, navigation scenarios, sources, prior budget overrun and previous failures. Its T8 screenshots and timing results predate this installation.</p>`+archive.slice(archive.indexOf('<header>'));
writeFileSync(path('report.html'),main);
