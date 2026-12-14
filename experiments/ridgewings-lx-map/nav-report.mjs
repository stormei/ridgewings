import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const root=new URL('../../tmp/lx-nav/',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8'),data=p=>JSON.parse(read(p+'.json'));
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const details=p=>'<details><summary>'+p+'</summary><pre>'+esc(read(p))+'</pre></details>';
const img=(p,label)=>'<figure><img alt="'+label+'" src="data:image/png;base64,'+readFileSync(new URL(p+'.png',root)).toString('base64')+'"><figcaption>'+label+'</figcaption></figure>';
const p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(.95*a.length)-1].toFixed(2);
const cols=a=>a.map(p95).join(' / ');
const ids=['n2','n3'],saved=id=>readdirSync(new URL(id+'/',root)).filter(p=>p.endsWith('.png')&&p!=='difference.png').length;
const prior=read('../lx-mouse/report.html');
const traces=id=>{
 const c=data(id+'/clicks'),d=data(id+'/diff'),t=data(id+'/cadence');
 const pref=f=>id+'/'+f;
 return `<h3>${id.toUpperCase()} · ${read(pref('start'))} to ${read(pref('end'))}</h3>
 <p>Failed live checks — ${c.fail.join(', ')||'none'}. ${read(pref('hw.log')).split('\n')[0]}. Unit passes ${read(pref('unit.log')).match(/# pass (\d+)/)[1]}. Regression passes ${read(pref('regression.log')).match(/# pass (\d+)/)[1]}. Stored screenshots ${saved(id)} plus two temporary iframe captures.</p>
 <p>Outside LCD ${d.outside} pixels (${d.percent.toFixed(5)}%). Repeat Δ ${d.repeat}. Fixed viewer p95 ${cols(data(pref('viewerFrames')))} ms. Moving p95 ${cols(data(pref('moving')))} ms. Warm p95 ${cols(t.perf.map(r=>r.hot))} ms. Zoom p95 ${cols(t.perf.map(r=>r.cold))} ms. New range p95 ${cols(t.perf.map(r=>r.misses))} ms.</p>
 <div class="scroll"><table><tr><th>Checkpoint</th><th>Tick</th><th>Mode</th><th>Page index</th><th>Menu</th><th>MC</th><th>Draft</th></tr>${c.log.map(s=>'<tr>'+[s.name,s.tick,s.mode,s.page,s.menu||'—',s.mc,s.editMC??'—'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</table></div>
 ${['menus.json','clicks.json','status','meta.json','controls.log','hw.log','gestures.json','unit.log','regression.log','protected.log','files.sha','validation.json','diff.json','cadence.json','viewerFrames.json','moving.json','build.log'].map(f=>details(pref(f))).join('')}`;
};
import snapshot from './sectors.mjs';
const docs=p=>esc(read('../../experiments/ridgewings-lx-map/'+p));
const jpg=(p,label)=>'<figure><img alt="'+label+'" src="data:image/jpeg;base64,'+readFileSync(new URL(p+'.jpg',root)).toString('base64')+'"><figcaption>'+label+'</figcaption></figure>';
const v=data('n3/validation'),t=data('n3/menus')[0],c=data('n3/clicks');
const elapsed=(Date.parse(read('n3/end'))-Date.parse(read('start')))/1000;
const table=(headers,rows)=>'<div class="scroll"><table><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</table></div>';
const measured=id=>{
 const cadence=data(id+'/cadence'),logs=readdirSync(new URL(id+'/',root)).filter(x=>x.endsWith('.log')).map(x=>read(id+'/'+x)).join('\n');
 return '<p>'+id.toUpperCase()+' · Timed process CPU seconds (user + system) '+[...logs.matchAll(/^(?:user|sys) ([\d.]+)$/gm)].reduce((a,r)=>a+Number(r[1]),0).toFixed(2)+'. '+cadence.runs.length+' cadence sequences, '+new Set(cadence.runs.map(r=>r.trace)).size+' distinct state trace and '+new Set(cadence.runs.map(r=>JSON.stringify(r.pixels))).size+' distinct pixel sequence.</p>';
};
const html=prior.slice(0,prior.indexOf('<header>')).replace('In-flight mouse controls','Task navigation at Bjorli')+`
<header>RIDGEWINGS &nbsp; / &nbsp; EXPERIMENTAL AVIONICS &nbsp; / &nbsp; 12 DEC 2026
<h1>Task navigation at Bjorli</h1><p>AS 33 Me · LX9070 Gen 4 · portrait 480 × 800 · English non-touch · 9.55 rev 64 · Option B</p></header>
<h2>N3 frozen for simulator evaluation</h2>
<p>All three attempts used. No production integration, no reserved scenarios. The measured development checks support a local racing task and partial regional airspace. They cannot establish firmware equivalence, an overall 8/10 rating or real flight suitability.</p>
${img('n3/molde','Live AS 33 Me · Molde TIZ selected from the aircraft at Bjorli. The two screens show the same polygon.')}
<h2>Reference and traceability</h2>
<p>The <a href="https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=173">LXNAV task editor</a> supplies the softkey arrangement. The <a href="https://dronesoner.no/lisensvilkaar.html">Norwegian CAA open-data terms</a> cover the selected layers. Kilde: Luftfartstilsynet / dronesoner.no. NLOD 2.0. No manufacturer cartography.</p>
${table(['User objective','Evidence','Scope'],[
['Operate in flight','Live ticks '+c.log[0].tick+' to '+c.log.at(-1).tick+', '+c.log.length+' checkpoints, '+c.fail.length+' failures','Projected physical mouse clicks plus enlarged panel for task edits'],
['Menu fidelity','Manual pp. 171–173, five task pages, three editor banks','Local subset, no firmware execution'],
['Task navigation','START → VALLEY → BJORLI, finish at replay checkpoint 220 s','Cylinder racing, independent instrument route'],
['Real data',snapshot.zones.length+' polygons · 20 CTR, 34 TIZ, 3 radio/transponder, 15 danger, 29 restricted','28 unknown lower limits. No activation feed'],
['Graphics','Original shaded Kartverket terrain, OSM vectors, blue zones and magenta guidance','Layout review only. No calibrated hardware comparison'],
['Mechanical and material','35 protected file checks, prior dimensions and renders below','No geometry, materials or lights changed or remeasured'],
['Reuse','Me and Es replay and polar checks','Live task editing verified on Me alone']])}
<h2>Baseline, discrepancy and selection</h2>
<p>N1 rejected before testing. ${esc(read('n1/status'))}. ${read('n1/start')} to ${read('n1/end')}. No captures. The staging script expected the previous page expression. N2 corrected it and passed its probes. Its 1.5 km view hid the finish and its profile joined endpoints directly. N3 supersedes N2 for development. It fits the remaining cylinders, breaks the glide profile at leg boundaries, distinguishes manual advancement and adds a scale and category to the airspace diagram.</p>
<div class="pair">${jpg('../lx-mouse/m2/task','M2 · prior task with exercise alert')}${jpg('n3/task','N3 · same exercise')}${jpg('n2/task-1','N2 · VALLEY only at 1.5 km')}${jpg('n3/task-1','N3 · all three points at 6 km')}${jpg('n3/task-2','Task data')}${jpg('n3/task-3','Profile to finish')}${jpg('n3/task-edit','First editor bank')}${jpg('n3/finish','Replay completion')}${jpg('n2/regional','N2 · category code')}${jpg('n3/regional','N3 · expanded category and scale')}</div>
<p>Visual review of the captured images found a legible three-point route, a highlighted editor row and matching in-flight and magnified outlines. Small labels and the compact instrument in the full cockpit remain harder to read. Terrain hues, font metrics, symbols and the regional sketch are approximate. The outside-LCD comparison measures collateral change only.</p>
${img('n3/tsk-reverse','Live flight · reversed draft before application')}
<h2>Numerical checks</h2>
<p>At 90 s the calm task replay has ${t.segments} remaining segments covering ${t.distance.toFixed(2)} m. Predicted arrival ${t.finish.toFixed(2)} m MSL. The following separate direct-to-ENLB cases use the simulated Me polar. All values are simulator results. Negative along-track wind denotes a headwind.</p>
${table(['Wind m/s','MC m/s','CAS km/h','Arrival MSL m','After reserve m','Min terrain gap m'],v.scenarios.map(r=>[r.tail.toFixed(1),r.mc,r.cas,r.arrival.toFixed(1),r.margin.toFixed(1),r.min?.toFixed(1)??'unknown']))}
<p>Independent fixtures check 100 m loss over perpendicular legs, a later ridge conflict, missing data, a 10 m/s wind at a turn, fix gaps and a Molde boundary. See unit logs. The algorithm uses a discrete polar minimum and a single finish reserve. Human judgement did not enter the calculations.</p>
<h2>Acceptance and cost</h2>
<p>N3 meets the unchanged outside-LCD limit of 0.10% at a channel difference above eight. Repeated viewer images agree. P95 limits are 18.5 ms fixed viewer, 0.50 ms warm and 4 ms alternating zoom. Three windows each use 60, 100 and 20 samples respectively. Distinct uncached ranges, 16 samples per window, reached 4.8 ms p95. Fixed intervals include frame reuse. Motion is reported separately. No paired full-game performance claim. The isolated build warns about bundle size and the scene lacks the parked Eurofox.</p>
<p>${read('start')} through ${read('n3/end')} UTC, ${elapsed} seconds through final measurement including preparation. One scope approval and zero manual flight inputs. ${ids.reduce((n,id)=>n+saved(id)+2,0)} browser captures including four transient iframe images. JPEG derivatives and difference masks excluded. Four GeoJSON files total ${snapshot.sources.reduce((n,x)=>n+x.bytes,0)} bytes. CPU for timed probes below excludes staging, analysis and report generation. GPU consumption was not metered. No extra attempts.</p>
${ids.map(measured).join('')}
<details><summary>Assumptions, commands and limitations</summary><pre>${docs('docs/task-navigation.md')}</pre></details>
<details><summary>Licences, modifications and source checksums</summary><pre>${docs('ATTRIBUTION.md')}\n${esc(JSON.stringify(snapshot.sources,null,2))}</pre></details>
${details('preview.sha')}
<h2>Development records</h2>${ids.map(traces).join('')}
<h2>Prior milestones · historical measurements and limitations</h2>`+prior.slice(prior.indexOf('<header>'));
writeFileSync(new URL('report.html',root),html);
