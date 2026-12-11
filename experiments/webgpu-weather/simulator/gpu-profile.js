// Diagnostic-only labels for native timestamp queries. Draw commands and
// shaders are unchanged. The URL's gputiming flag enables this module.
export function installGpuProfile(renderer){
 const backend=renderer.backend,draw=backend.draw,beginCompute=backend.beginCompute,labels=new Map(),computeLabels=new Map(),samples=[],phaseSummary=new Map();
 backend.beginCompute=function(group,...args){const result=beginCompute.call(this,group,...args),uid=this.getTimestampUID(group);computeLabels.set(uid,group.name||'compute '+group.id);if(computeLabels.size>128)computeLabels.delete(computeLabels.keys().next().value);return result;};
 backend.draw=function(renderObject,...args){
  const activeContext=renderer._currentRenderContext??renderObject.context,uid=this.getTimestampUID(activeContext);
  if(!labels.has(uid)){
   const {scene,camera,material}=renderObject,context=activeContext;
   labels.set(uid,{scene:scene.name||scene.type,cameraMask:camera.layers.mask,material:material.name||material.type,width:context.width,height:context.height});
   if(labels.size>256)labels.delete(labels.keys().next().value);
  }
  return draw.call(this,renderObject,...args);
 };
 return {record(ms,computeMs){
  const phase=renderer.domElement.dataset.runwayBenchmark||'warmup';
  const renderFrame=backend.timestampQueryPool.render?.frames?.at(-1),computeFrame=backend.timestampQueryPool.compute?.frames?.at(-1);
  const matchedTotalMs=Number.isInteger(renderFrame)&&renderFrame===computeFrame&&Number.isFinite(ms)&&Number.isFinite(computeMs)?ms+computeMs:null;
  if(Number.isFinite(ms)){samples.push({ms,computeMs,phase,matchedTotalMs});if(samples.length>120)samples.shift();}
  const current=samples.filter(sample=>sample.phase===phase).map(sample=>sample.ms).sort((a,b)=>a-b);
  const passes=[...(backend.timestampQueryPool.render?.timestamps??[])].slice(-30).map(([uid,ms])=>({uid,ms,...labels.get(uid)}));
  const compute=samples.filter(sample=>sample.phase===phase&&Number.isFinite(sample.computeMs)).map(sample=>sample.computeMs).sort((a,b)=>a-b),computePasses=[...(backend.timestampQueryPool.compute?.timestamps??[])].slice(-12).map(([uid,ms])=>({uid,ms,label:computeLabels.get(uid)}));
  const matched=samples.filter(sample=>sample.phase===phase&&Number.isFinite(sample.matchedTotalMs)).map(sample=>sample.matchedTotalMs).sort((a,b)=>a-b);
  const summary={count:current.length,medianMs:current[Math.floor(current.length/2)],p95Ms:current[Math.floor(current.length*.95)],medianComputeMs:compute[Math.floor(compute.length/2)],matchedCount:matched.length,medianMatchedTotalMs:matched[Math.floor(matched.length/2)]};
  phaseSummary.set(phase,summary);renderer.domElement.dataset.nativeGpuPhaseSummary=JSON.stringify(Object.fromEntries(phaseSummary));
  renderer.domElement.dataset.nativeGpu=JSON.stringify({ms,computeMs,renderFrame,computeFrame,matchedTotalMs,phase,...summary,passes,computePasses});
 }};
}
