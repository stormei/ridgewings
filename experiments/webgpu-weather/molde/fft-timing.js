// Same scope on both backends: GPU timeline markers around the submitted FFT
// work, plus a separate CPU submission clock. Readbacks happen after the clock.
export function fftTimer(renderer,gpu){
 if(gpu){const device=renderer.backend.device;if(!device.features.has('timestamp-query'))return null;
  const query=device.createQuerySet({type:'timestamp',count:2}),resolve=device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),read=device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  return {begin(){const e=device.createCommandEncoder(),p=e.beginComputePass({timestampWrites:{querySet:query,beginningOfPassWriteIndex:0}});p.end();device.queue.submit([e.finish()]);},async end(){const e=device.createCommandEncoder(),p=e.beginComputePass({timestampWrites:{querySet:query,endOfPassWriteIndex:1}});p.end();e.resolveQuerySet(query,0,2,resolve,0);e.copyBufferToBuffer(resolve,0,read,0,16);device.queue.submit([e.finish()]);await read.mapAsync(GPUMapMode.READ);const t=new BigUint64Array(read.getMappedRange()),ms=Number(t[1]-t[0])/1e6;read.unmap();return ms>0?ms:null;},dispose(){query.destroy();resolve.destroy();read.destroy();}};
 }
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(!ext)return null;let query;
 return {begin(){query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);},async end(){gl.endQuery(ext.TIME_ELAPSED_EXT);gl.flush();while(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))await new Promise(r=>setTimeout(r,1));const result=gl.getParameter(ext.GPU_DISJOINT_EXT)?null:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;gl.deleteQuery(query);return result;},dispose(){}};
}
export const timingStats=values=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b);return {samples:a.length,medianMs:a[Math.floor(a.length*.5)]??null,p95Ms:a[Math.min(a.length-1,Math.floor(a.length*.95))]??null};};
