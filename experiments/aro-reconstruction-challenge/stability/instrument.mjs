import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root, '.aro-disposable'))) {
  throw Error('Disposable Årø scene required');
}
const file = path.join(root, 'game.js');
let source = fs.readFileSync(file, 'utf8');
function edit(anchor, replacement) {
  if (source.split(anchor).length !== 2) throw Error('Expected one instrumentation anchor: '+anchor);
  source = source.replace(anchor, replacement);
}

edit('let aroView, aroFrames', `const aroRenderOptions = new URLSearchParams(location.search);
const aroProfile = aroRenderOptions.has('aroProfile');
let aroMeasure = [], aroGpu = [], aroQuery, aroTimer, aroTicks = 0;
let aroView, aroFrames`);
edit("  const style = document.createElement('style');", `  if (aroProfile) aroTimer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const style = document.createElement('style');`);
edit('startSample() { aroFrames=[]; aroLast=0; },', `startSample() { aroFrames=[]; aroLast=0; aroMeasure=[]; aroGpu=[]; },
    diagnostics() {
      return {gpuTimer:!!aroTimer, gpu:aroGpu, phases:aroMeasure,
        visibility:document.visibilityState, focus:document.hasFocus(),
        refresh:screen.refreshRate ?? null, state:canvas.dataset.elevation};
    },`);
edit('   gameplayCoast?.update(worldPosition);\n   shorelineBlend?', `   const terrainStart=aroProfile?performance.now():0;
   gameplayCoast?.update(worldPosition);
   shorelineBlend?`);
edit('   environment.update(worldPosition,0);\n   environment.render(1/60);', `   const environmentStart=aroProfile?performance.now():0;
   environment.update(worldPosition,0);
   const renderStart=aroProfile?performance.now():0;
   if(aroQuery && gl.getQueryParameter(aroQuery,gl.QUERY_RESULT_AVAILABLE)){
     if(!gl.getParameter(aroTimer.GPU_DISJOINT_EXT)){
       aroGpu.push(gl.getQueryParameter(aroQuery,gl.QUERY_RESULT)/1e6);
     }
     gl.deleteQuery(aroQuery);
     aroQuery=null;
   }
   const queryFrame=aroTimer && !aroQuery && ++aroTicks%16===0;
   if(queryFrame){
     aroQuery=gl.createQuery();
     gl.beginQuery(aroTimer.TIME_ELAPSED_EXT,aroQuery);
   }
   environment.render(1/60);
   if(queryFrame) gl.endQuery(aroTimer.TIME_ELAPSED_EXT);
   if(aroProfile && aroLast && aroMeasure.length<3000){
     aroMeasure.push([terrainStart-start,environmentStart-terrainStart,
       renderStart-environmentStart,performance.now()-renderStart,now-aroLast]);
   }`);
edit('const busy=imageryLods.some(lod=>lod.loading);', 'const busy=terrainLodUpdating||imageryLods.some(lod=>lod.loading);');
fs.writeFileSync(file,source);
