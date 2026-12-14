import {readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
const dir=new URL('../../tmp/lx-soar/',import.meta.url),file=p=>new URL(p,dir);
const read=p=>readFileSync(file(p),'utf8'),json=p=>JSON.parse(read(p+'.json'));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const n=(v,k=2)=>v.toFixed(k), p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
const table=(h,rows)=>'<div class="scroll"><table><thead><tr>'+h.split('|').map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const pic=(p,title)=>'<figure><img alt="'+esc(title)+'" src="data:image/'+(p.endsWith('jpg')?'jpeg':'png')+';base64,'+readFileSync(file(p)).toString('base64')+'"><figcaption>'+esc(title)+'</figcaption></figure>';
const v=json('t8/validation'),c=json('t8/controls'),d=json('t8/diff'),t=json('t8/cadence');
const start=new Date(read('start').trim()),end=statSync(file('t8/difference.png')).mtime;
const decisions=[
'Reject. The moving encoder lost the reverse wheel hit. Thermal sectors, history and return exercised.',
'Keep neutral raycast for development. Reverse restored without editing the mesh.',
'Reject. Added modes, CUP and practice warnings. Extra F3 test found a missing fix advanced a gate.',
'Keep explicit fix types 2 and 3. Add Es comparison and reserve display.',
'Keep velocity fit after three circles. Use drift when the fit is unavailable.',
'Reject. Cockpit replay works. Zoom cost, standalone fix and R1 fail.',
'Reject. Restore demo feed and cache six map tiles. Uncached ranges remain slow. Viewer and R1 fail.',
'Retain development snapshot only. Rasterize terrain sheets once per style. Viewer and R1 still fail.'
];
const ids=decisions.map((_,i)=>'t'+(i+1));
const count=id=>readdirSync(file(id)).filter(x=>x.endsWith('.png')&&x!=='difference.png').length;
const tests=(id,k)=>['pass','fail'].map(a=>read(id+'/'+k+'.log').match(new RegExp('# '+a+' (.*?)\\n'))[1]).join(' / ');
const appendix=p=>'<details><summary>'+esc(p)+'</summary><pre>'+esc(read(p))+'</pre></details>';
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RidgeWings | Bjorli engineering record</title>
<style>body{margin:auto;max-width:1140px;padding:4vw;background:#f3f6f5;color:#162e39;font:16px/1.55 system-ui}header{background:#102c38;color:white;padding:4%;border-radius:14px}h1{font-size:clamp(28px,4vw,54px);margin:.3em 0;line-height:1.14}header b{color:#ffd098}h2{margin-top:2em;border-top:2px solid #59988c;padding-top:14px}figure{margin:12px 0}img{width:100%;display:block}figcaption,summary{padding:9px 12px;background:#fff}summary{cursor:pointer}details{margin:5px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:15px;font-size:13px}table{border-collapse:collapse;background:white;width:100%;font:14px/1.45 system-ui;font-variant-numeric:tabular-nums}td,th{padding:10px;border-bottom:1px solid #d6e2e1;text-align:left}th{background:#174957;color:white}a{color:#006e65}.scroll{overflow:auto}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:740px){.pair{display:block}}figure,tr{break-inside:avoid}</style>
<header>RIDGEWINGS &nbsp; / &nbsp; ENGINEERING RECORD &nbsp; / &nbsp; 12 DEC 2026<h1>Bjorli · AS 33 Me and Es</h1><b>Experimental T8 · rejected for release</b><p>Six straight glides and two circling flights exercised the navigation computer. The visual regression and viewer timing exceed the approved limits. No calibrated 9/10 result. Simulator use only.</p></header>
${pic('t8/cockpit-circle.jpg','AS 33 Me · Recorded JSBSim telemetry at 136 seconds on the stationary inspection model.')}
<h2>01 &nbsp; Reference and scope</h2>
<p>LXNAV LX9070 Gen 4, portrait, non-touch, black, English, single seat, V8 interface target. <a href="https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=212">Software 9.55 manual, revision 64</a>. Simulated sensors. Original rendering, Kartverket terrain and OpenStreetMap context. No manufacturer map binaries. The independent algorithms approximate documented behaviour.</p>
${table('Coverage|Development evidence|Limit',[
['N3–5','Sensor wind, final glide and sampled profile','Local Bjorli grid and steady flight'],
['F3–4 · S05–11','Practice gates, session history, seven partial modes','Simple tasks only. No competition scoring'],
['F6 · N18–20','Turn entry, sector ring, peak, history and exit','Synthetic fixtures and controlled updraft'],
['G05–07','Projected warning for a labelled training cylinder','Fictitious airspace only'],
['R1 · R2','Pixel comparison, state hashes and timing windows','Failed. Matched game timing incomplete'],
['Hardware','Archived C3 geometry and physical interaction probes','No independent photographic qualification']
])}
<p>The practice importer follows a subset of the <a href="https://downloads.naviter.com/docs/SeeYou_CUP_file_format.pdf">Naviter CUP specification</a>. The live simulator owns its task progression. The bench uses independent aircraft profiles. Es adds a second WASM model. Its cockpit was not tested.</p>
<h2>02 &nbsp; Can the Me reach Bjorli?</h2><p>Yes in this simulated case. Start at 1,396 m MSL, 2.471 km from the 583 m field. At MC 1 in calm air the fastest selected cruise for the model is 156 km/h CAS. Predicted arrival is 762 m above the field, leaving 662 m after reserve. Minimum sampled clearance is 600 m. A higher MC trades altitude for time. A sampled line cannot establish clearance between samples or around obstacles.</p>
${table('Along wind m/s|MC m/s|CAS km/h|Arrival MSL m|After 100 m reserve|Min gap m|Time s|Prediction',v.scenarios.map(s=>[n(s.tail,0),s.mc,s.cas,n(s.arrival,1),n(s.margin,1),n(s.min,1),n(s.seconds,1),s.status]))}
<h3>Glide predictions versus 120 Hz WASM flights</h3>
${table('Glider|MC|CAS km/h|Forecast m|Flown m|Flown − forecast m|Miss m', [v.flights,v.es].flatMap((a,i)=>a.map(f=>[i?'Es 400 kg':'Me 495 kg',f.mc,f.cas,n(f.predicted??f.arrival),n(f.actual),n(f.error,3),f.miss==null?'—':n(f.miss)])))}
<p>Both polars came from the same simulator as the flights. These errors measure internal consistency on short steady glides. They cannot establish accuracy on real aircraft or in changing weather.</p>
<div class="pair">${pic('base/mc1.png','Previous development baseline · MC 1')}${pic('t8/mc1.png','T8 · Bjorli profile at MC 1')}</div>
<h2>03 &nbsp; Circling and controls</h2>
<p>Controlled 165 s flights used 4 m/s east, 3 m/s south and uniform 2.2 m/s lift. The instrument estimates wind from velocity and TAS without reading the imposed wind. Mean climb uses the recorded vario. Gain uses altitude endpoints.</p>
${table('Aircraft|Turns|Gain m|Mean m/s|East m/s|North m/s|Vector error m/s',v.circles.map(({wind:w,completed:[a]},i)=>[i?'Es left':'Me right',a.circles,n(a.gain),n(a.mean,3),n(w.east,4),n(w.north,4),n(Math.hypot(w.east-4,w.north+3),5)]))}
<p>Live Me telemetry advanced from tick ${v.live.tick} to ${v.after.tick}. The physical probe recorded ${json('t8/gestures').length} states. ${esc(read('t8/hw.log').trim())}. Bench encoder MC changed from ${c.before.mc} to ${c.after.mc}. Raising reserve to ${c.higher.reserve} m lowered the margin by ${n(c.after.margin-c.higher.margin,0)} m. The practice task selected ${esc(v.task.target)}. The live scene reported a missing parked Eurofox asset.</p>
<div class="pair">${['circles-me','circles-es','right','cockpit-exit','task','finish','inside','setup','live-profile','physical'].map((x,i)=>pic('t8/'+x+(x==='physical'?'.png':'.jpg'),['Me recording','Es recording','Synthetic right turn','Return from thermal view','Practice task','Task completion','Simulated zone','Setup subset','Live session','Physical interaction fixture'][i])).join('')}</div>
<h2>04 &nbsp; Hardware and rendering</h2>
<p>Prior C3 measurements in millimetres from the archived export. No Blender geometry or material changes in this run. All 35 protected checksums passed, including the Me master. The matte black surround is distinguishable from the carbon panel. The lower labels are small at cockpit scale and the inspection controls compete with the display. Reflectance, knob shape and lettering lack independent photographic verification.</p>
${table('Feature|Target mm|Archived mm',[['Opening','109.6 × 179.3','109.60000 × 179.30005'],['Corner radii','11.15','11.144–11.150'],['Chassis','47.75','47.75034'],['Rear envelope','57.80','57.80032']])}
<div class="pair">${pic('t8/view.png','Standalone demo fixture · frozen camera')}${pic('t8/difference.png','Difference from stable · red outside the LCD, green inside')}</div>
<p>R1 failed. ${d.outside} pixels outside the original LCD rectangle changed by more than eight levels in at least one channel, ${n(d.percent,4)}% against 0.10%. First at (${d.first.join(', ')}). Repeat differences totalled ${d.repeat} pixels. The red areas cluster around the bezel and viewer title. The mask was unchanged.</p>
<p>R2 timings in ms. Each cell lists three p95 values. Limits are 0.50 warm, 4.0 zoom and 18.5 viewer. Each window contains 100 warm draws, 20 alternating zoom draws and 60 viewer frames. Additional distinct ranges use 16 draws. T8 terrain preparation took ${v.initialSheetMs} ms. The tile cache improves repeated zoom but first visits still exceed 4 ms. The 3D viewer failed all three T8 windows. No paired three-window game performance verdict.</p>
${table('Run|Warm|Zoom|Distinct ranges|3D viewer|Outside LCD',ids.slice(5).map(id=>{
const perf=json(id+'/cadence').perf, timings=key=>perf.map(r=>r[key]?n(p95(r[key]),1):'—').join(' / ');
return [id,timings('hot'),timings('cold'),timings('misses'),json(id+'/viewerFrames').map(a=>n(p95(a),1)).join(' / '),n(json(id+'/diff').percent,4)+'%']
}))}
<p>For the 124–136 s turn segment, six runs at 30, 60 and 120 Hz produced ${new Set(t.runs.map(r=>r.trace)).size} distinct state trace hash and ${new Set(t.runs.map(r=>r.pixels.join())).size} distinct sequence of four pixel hashes. Inputs were held between 10 Hz samples. Browser schedules are simulated by redraw counts.</p>
<h2>05 &nbsp; Decisions and limits</h2>
<p>Eight instrument candidates and two test-pilot trials consumed ten attempts. Between T4 and T5, pilot trial 1 was rejected after inversion. Trial 2 stabilised bank near 34°. Drift alone missed the Me north component by 0.389 m/s, motivating the fitted wind algorithm. The trials were controller experiments without instrument renders. The table lists automated pass / fail counts, browser duration and saved screenshots excluding derived difference images. T3’s extra failing case is separately archived. Only T6–T8 have full viewer comparisons. No release candidate passed.</p>
${table('Run|Unit|Regression|Browser s|PNG|AI engineering decision',ids.map((id,i)=>{let r=json(id+'/validation');return [id,tests(id,'unit'),tests(id,'regression'),n((Date.parse(r.finished)-Date.parse(r.started))/1000,1),count(id),decisions[i]]}))}
<p>Wall time from ${start.toISOString()} to last pixel comparison ${end.toISOString()} was ${n((end-start)/60000,2)} minutes including overlapping work. Zero manual pilot interventions during automation. The 48 hours were a ceiling. CPU and GPU hours were not independently metered. The run saved ${ids.reduce((a,id)=>a+count(id),0)} candidate screenshots before counting transient iframe comparisons. This exceeded the 200 development allocation and consumed part of the 40-capture reserve. Total project budget compliance is unverified. Stopped without reserved scenarios. Independent hardware references and blind pilot evidence remain missing. No changes merged.</p>
<h2>06 &nbsp; Evidence</h2>
<p>Experimental code and flight inputs were fingerprinted after the development checks. No holdouts opened. Vite builds finished with size warnings. Expand the records for deterministic rules and raw results.</p>
${appendix('../../experiments/ridgewings-lx-map/docs/soaring.md')}${['selection.sha','pilot1/circles.log','pilot2/circles.log','t3/extra-cases.log','t8/meta.json','t8/validation.json','t8/gestures.json','t8/controls.json','t8/hw.log','t8/unit.log','t8/regression.log','t8/cadence.json','t8/viewerFrames.json','t8/diff.json','t8/protected.log','t8/build.log'].map(appendix).join('')}
${ids.map(id=>'<details><summary>'+id+' · archived bench and controls</summary>'+pic(id+'/mc1.jpg',id+' · MC 1')+appendix(id+'/validation.json')+appendix(id+'/hw.log')+appendix(id+'/files.sha')+'</details>').join('')}
</html>`;
writeFileSync(file('soaring-report.html'),html);
