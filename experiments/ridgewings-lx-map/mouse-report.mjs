import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const root=new URL('../../tmp/lx-mouse/',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8'),data=p=>JSON.parse(read(p+'.json'));
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const details=p=>'<details><summary>'+p+'</summary><pre>'+esc(read(p))+'</pre></details>';
const img=(p,label)=>'<figure><img alt="'+label+'" src="data:image/png;base64,'+readFileSync(new URL(p+'.png',root)).toString('base64')+'"><figcaption>'+label+'</figcaption></figure>';
const p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(.95*a.length)-1].toFixed(2);
const cols=a=>a.map(p95).join(' / ');
const ids=['m1','m2'],saved=id=>readdirSync(new URL(id+'/',root)).filter(p=>p.endsWith('.png')&&p!=='difference.png').length;
const prior=read('../lx-panel/report.html');
const traces=id=>{
 const c=data(id+'/clicks'),d=data(id+'/diff'),t=data(id+'/cadence');
 const pref=f=>id+'/'+f;
 return `<h3>${id.toUpperCase()} · ${read(pref('start'))} to ${read(pref('end'))}</h3>
 <p>Failed live checks — ${c.fail.join(', ')||'none'}. ${read(pref('hw.log')).split('\n')[0]}. Unit passes ${read(pref('unit.log')).match(/# pass (\d+)/)[1]}. Regression passes ${read(pref('regression.log')).match(/# pass (\d+)/)[1]}. Stored screenshots ${saved(id)} plus two temporary iframe captures.</p>
 <p>Outside LCD ${d.outside} pixels (${d.percent.toFixed(5)}%). Repeat Δ ${d.repeat}. Fixed viewer p95 ${cols(data(pref('viewerFrames')))} ms. Moving p95 ${cols(data(pref('moving')))} ms. Warm p95 ${cols(t.perf.map(r=>r.hot))} ms. Zoom p95 ${cols(t.perf.map(r=>r.cold))} ms. New range p95 ${cols(t.perf.map(r=>r.misses))} ms.</p>
 <div class="scroll"><table><tr><th>Checkpoint</th><th>Tick</th><th>Mode</th><th>Page index</th><th>Menu</th><th>MC</th><th>Draft</th></tr>${c.log.map(s=>'<tr>'+[s.name,s.tick,s.mode,s.page,s.menu||'—',s.mc,s.editMC??'—'].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</table></div>
 ${['clicks.json','status','gestures.json','unit.log','regression.log','protected.log','files.sha','validation.json','diff.json','cadence.json','viewerFrames.json','moving.json','build.log'].map(f=>details(pref(f))).join('')}`;
};
const html=prior.slice(0,prior.indexOf('<header>')).replace('AS 33 cockpit integration','In-flight mouse controls')+`
<header>RIDGEWINGS &nbsp; / &nbsp; AS 33 ME &nbsp; / &nbsp; 12 DEC 2026<h1>In-flight mouse controls</h1>
<p>Bjorli · Experimental LX9070 Gen 4 · English portrait non-touch · software 9.55 revision 64. Simulator only.</p></header>
${img('m2/keys','Live Me · The 3D display and the enlarged mouse panel show the same navigation actions.')}
<h2>What changed</h2>
<p>The <a href="https://gliding.lxnav.com/wp-content/uploads/manuals/lx90xx-80xxUserManualEnglishVer955rev64.pdf#page=186">LXNAV manual</a> shows MC/BAL and SELECT on the bottom row and MORE on the upper right. First press reveals the labels. Press again to execute. The implementation follows pages 30, 35, 37, 184–188 and 198 for the subset described below. The desktop mouse gestures and enlarged frame are simulation aids.</p>
<pre>${esc(read('../../experiments/ridgewings-lx-map/docs/in-flight-controls.md'))}</pre>
<h2>Live comparison and decisions</h2>
<p>M1 rejected. The 3D CLOSE press failed with the stick in the sight line, leaving MC open for the following press. The AIRSPACE dialog blocked volume. M2 raises the live pilot eye by 40 mm, routes volume independently of the dialog, and adds pan movement. It keeps physical occlusion. The live script uses browser clicks at projected mesh centres and the enlarged instrument buttons. The original fixed viewer comparison remains separate from the live seat change.</p>
<div class="pair">${img('m1/physical-mc','M1 · earlier seat position')}${img('m2/physical-mc','M2 · clear of the stick')}${img('m2/editor','MC adjustment')}${img('m2/load','Ballast estimate')}${img('m2/map-settings','Orientation')}${img('m2/wind','Estimated wind')}${img('m2/more','Second button bank')}${img('m2/view','Fixed camera')}</div>
<p>Two attempts. Wall time through the last comparison ${((Date.parse(read('m2/end'))-Date.parse(read('start')))/60000).toFixed(2)} minutes. One budget approval, no manual flight inputs. GPU use was not metered. The two reference crops were kept out of the report. No stable or aircraft asset changes. No holdouts. Development preview only. The earlier chapters document separate experiments and their limits.</p>
${ids.map(traces).join('')}<h2>Earlier cockpit report</h2>`+prior.slice(prior.indexOf('<header>'));
writeFileSync(new URL('report.html',root),html);
