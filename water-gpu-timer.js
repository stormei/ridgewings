// Opt-in, non-blocking water-pass timing. Never substitute CPU frame time
// for GPU time on browsers which do not expose disjoint timer queries.
export function createWaterGpuTimer(renderer,{metric='waterReflectionGpuMs',sampleEvery=30,statusKey='waterGpuTiming',samplesKey='waterGpuSamples'}={}){
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const data=renderer.domElement.dataset;
 data[statusKey]=ext?'pending':'unavailable';
 let query=null,active=false,frame=0,average=null,samples=0;
 return {
  begin(){
   if(!ext)return;
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
    if(query)gl.deleteQuery(query);query=null;average=null;samples=0;
    delete data[metric];data[samplesKey]='0';data[statusKey]='disjoint';return;
   }
   if(query){
    if(gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
     const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
     average=average===null?ms:average*.8+ms*.2;
     data[metric]=average.toFixed(2);
     data[samplesKey]=String(++samples);data[statusKey]='available';
     gl.deleteQuery(query);query=null;
    }
   }
   if(query||frame++%Math.max(1,Math.floor(sampleEvery))!==0||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;
   query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active=true;
  },
  end(){if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);active=false;}},
  dispose(){if(active)gl.endQuery(ext.TIME_ELAPSED_EXT);if(query)gl.deleteQuery(query);query=null;active=false;}
 };
}
