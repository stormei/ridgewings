import {readFileSync,writeFileSync,statSync} from 'node:fs';
const dir=new URL('../../tmp/lx-final/',import.meta.url);
const read=(p,type='utf8')=>readFileSync(new URL(p,dir),type);
const v=JSON.parse(read('validation.json')),c=JSON.parse(read('controls.json'));
const polar=JSON.parse(read('me.json'));
const start=statSync(new URL('baseline/profile.png',dir)).birthtime;
const p95=a=>a.slice().sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(2);
const photo=(name,caption)=>`<figure><img alt="${caption}" src="data:image/png;base64,${read(name+'.png','base64')}"><figcaption>${caption}</figcaption></figure>`;
const table=(names,rows)=>'<div style="overflow:auto"><table><tr>'+names.split('|').map(n=>'<th>'+n+'</th>').join('')+'</tr>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</table></div>';
const g=v.scenarios[1],flight=v.flights[1];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const body=`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width"><title>RidgeWings · AS 33 Me final glide</title>
<style>body{max-width:1100px;margin:3% auto;padding:16px;font:16px/1.55 system-ui;color:#162f40}h1,h2{line-height:1.2}h2{margin-top:32px}b,summary,a{color:#086d67}header{background:#102b3a;padding:26px;color:white;border-radius:12px}table{width:100%;font-variant-numeric:tabular-nums;border-collapse:collapse;text-align:right}td,th{padding:10px;border-bottom:1px solid #ccd9de}tr:nth-child(even){background:#eef5f5}figure{margin:0}img{max-width:100%}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(470px,100%),1fr));gap:16px}summary{cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}</style>
<header>RIDGEWINGS &nbsp; / &nbsp; SIMULATION ONLY &nbsp; / &nbsp; 12 DEC 2026
<h1>AS 33 Me · Final glide to Bjorli</h1>
${g.status} at MC 1.0 · ${g.cas} km/h CAS · ${g.arrival.toFixed(1)} m MSL · ${g.above.toFixed(1)} m above field · ${g.margin.toFixed(1)} m after reserve</header>
<p>The 90 s replay point is ${(g.distance/1000).toFixed(3)} km from ENLB at 1,396 m MSL. The straight glide has ${g.min.toFixed(1)} m minimum sampled clearance at ${g.at.toFixed()} m along track. The independently flown trajectory recorded ${flight.min.toFixed(1)} m. Both assume the glider starts at the selected speed. Neither includes the transition from the replay's 40 kt CAS.</p>
<h2>Three trimmed JSBSim flights · still air</h2>
${table('MC m/s|CAS km/h|Time s|Predicted MSL m|Flown MSL m|Error m|Lateral miss m|Min gap m',v.flights.map(f=>[f.mc,f.cas,f.seconds.toFixed(2),f.predicted.toFixed(2),f.actual.toFixed(2),f.error.toFixed(3),f.miss.toFixed(1),f.min.toFixed(1)]))}
<p>Time ends at the perpendicular goal line. Miss is distance to the runway reference at crossing. The flight and polar use the same physics engine. This measures model consistency. Best measured L/D ${polar.bestGlide.glideRatio.toFixed(2)} at ${polar.bestGlide.targetCasKmh} km/h CAS. Minimum sink ${polar.minimumSink.sinkMps.toFixed(3)} m/s at ${polar.minimumSink.targetCasKmh} km/h CAS.</p>
<h2>Wind and MC predictions</h2>
${table('Tailwind m/s|MC m/s|CAS km/h|Loss m|Above field m|Reserve margin m|Min gap m|Time s',v.scenarios.map(s=>[Math.round(s.tail),s.mc,s.cas,...[s.loss,s.above,s.margin,s.min,s.seconds].map(n=>n.toFixed(1))]))}
<p>Negative tailwind is a headwind. MC 2 in a 10 m/s headwind reached the 210 km/h polar boundary. No extrapolation. These nine predictions use a 100 m reserve and constant wind.</p>
<h2>Development decision · retain in isolation</h2>
<p>One completed candidate. Initial harness setup exposed an incorrectly initialised heading, so the trim harness now sets heading before each initial-condition run. A staging quoting error was fixed before browser evaluation. No flight physics changed. The numerical and control checks passed. The implementation adds the signed margin, altitude reserve, CAS and two profile traces to the former blank fields. At this short distance the MC lines nearly coincide. Exact LXNAV visual equivalence is unverified.</p>
<p>Chrome ${v.browser} · browser test ${((Date.parse(v.finished)-Date.parse(v.started))/1000).toFixed(2)} s. Elapsed from baseline copy to report generation ${((Date.now()-start)/1000).toFixed(1)} s. Zero manual interventions during the automated checks. MC edit via key, PAGE and confirm changed ${c.before.mc} to ${c.after.mc}. Increasing reserve by 200 m reduced the margin by ${(c.after.margin-c.higher.margin).toFixed()} m.</p>
<p>Warm MC input p95 across three 120-sample windows after 30 warm-ups each was ${c.windows.map(p95).join(' / ')} ms. Moving replay p95 was ${p95(v.redrawMs)} ms over 60 inputs including history reconstruction and scale changes. These are CPU input timings. No matched R2 full-frame qualification. Live telemetry advanced from tick ${v.live.tick} to ${v.after.tick}. Missing scenery model ${v.missingModels.join(', ')}. No reserved validation, cross-aircraft run or release decision. No new geometry or material claims.</p>
<section>${[['baseline/profile','Baseline · no glide prediction'],['mc1','Selected build · MC 1'],['mc0','MC 0 · range'],['mc2','MC 2 · faster cruise'],['mc-dialog','Physical key emulation · MC edit'],['viewer-profile','Cockpit inspection'],['live-profile','Live simulator startup · separate from test flights'],['arrival','At goal · no remaining route']].map(pair=>photo(...pair)).join('')}</section>
<h2>Protocol and raw evidence</h2><pre>${esc(read('../../experiments/ridgewings-lx-map/docs/final-glide.md'))}</pre>
${['units.log','regress.log','protected.log','build.log','manifest.sha','validation.json','controls.json','me.json','tracks.json'].map(file=>'<details><summary>'+file+'</summary><pre>'+esc(read(file))+'</pre></details>').join('')}
<p>© Kartverket, CC BY 4.0, resampled terrain · © OpenStreetMap contributors, ODbL · <a href="https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=209">LX90xx manual</a></p></html>`;
writeFileSync(new URL('final-glide.html',dir),body);
