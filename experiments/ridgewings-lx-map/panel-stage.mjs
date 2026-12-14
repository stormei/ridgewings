// Apply to a fresh disposable stage only. The software installation keeps the
// complete original cockpit export. C3 remains an independent mechanical study.
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url),site=new URL('tmp/lx-maps/site/',root);
const dest=name=>new URL(name,site);
function edit(name,from,to){
 const path=dest(name),s=readFileSync(path,'utf8');
 if(!s.includes(from))throw Error('Unexpected staging input '+name);
 writeFileSync(path,s.replace(from,to));
}
const fit='aircraft/as33-me/AS33-Me-cockpit-fit.glb';
const original=new URL(fit,root);
if(createHash('sha256').update(readFileSync(original)).digest('hex')!=='0a42f22ca3b462c042e98048cec7ab5226824d05b0dd9f93aa47b9d04a7a02b6')throw Error('Changed panel');
copyFileSync(original,dest(fit));
const view='aircraft/as33-me/view.html';
edit(view,'<h1>RidgeWings · AS 33 Me</h1>','<h1>AS 33 Me · Full glider inspection</h1>');
edit(view,' renderer.setAnimationLoop(now=>{',` // Advance telemetry on every frame. Repaint only when the scene changes.
 const repaint=inspectionRenderer(renderer,scene,camera,contactLighting);
 renderer.setAnimationLoop(now=>{`);
edit(view,'navigationPanel.update(true);contactLighting.render();','navigationPanel.update(true);repaint(playing);');
edit(view,'const orbit=new OrbitControls',"import {inspectionRenderer} from '../../ridgewings/inspection.mjs';\nconst orbit=new OrbitControls");
copyFileSync(new URL('inspection.mjs',import.meta.url),dest('ridgewings/inspection.mjs'));
const av='aircraft/as33/avionics.js';
edit(av,'let flightBus=true','let varioKey=null;\n let flightBus=true');
edit(av,'  if(!flightBus){electronic.ctx',`  const keyV=me&&refinedVario?[flightBus,varioMps,nettoMps,altitudeM].join('|'):null;
  if(keyV===null||keyV!==varioKey){
  varioKey=keyV;
  if(!flightBus){electronic.ctx`);
edit(av,'electronic.texture.needsUpdate=true;','electronic.texture.needsUpdate=true;\n  }');
copyFileSync(new URL('panel-vectors.mjs',import.meta.url),dest('ridgewings/panel-vectors.mjs'));
const chart='ridgewings/chart.mjs';
edit(chart,'export function chart(settings){',`import {vectorLayer} from './panel-vectors.mjs';
export function chart(settings){
 const drawVectors=vectorLayer(water,vectors.roads);`);
const body=readFileSync(dest(chart),'utf8');
const old=body.slice(body.indexOf('  const X=x=>320'),body.indexOf('  const tile={...f,canvas};'));
if(!old.includes('vectors.roads'))throw Error('Changed vector layer');
edit(chart,old,'  drawVectors(g,range,size/span,f,s);\n');
