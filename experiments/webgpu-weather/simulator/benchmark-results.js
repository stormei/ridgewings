const key='flightline.webgpu.towBenchmark.latest';
const enabled=typeof location!=='undefined'&&new URLSearchParams(location.search).get('bench')==='tow';
const runId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
let finished=false;
const parse=value=>{try{return JSON.parse(value||'null');}catch{return null;}};

export function buildTowBenchmarkRecord(data,history,{url='',id=runId,at=new Date().toISOString()}={}){
 const release=parse(data.benchmarkTowRelease),tow=parse(data.aerotow);
 const complete=release?.before?.state==='towing'&&release.before.broken===false&&release.after?.state==='released'&&release.after.broken===false&&release.after.tensionN===0&&release.gliderAglM>1&&release.towplaneAglM>3;
 return {id,recordedAt:at,url,status:complete?'complete':release?'invalid':tow?.broken?'failed':'running',phase:data.runwayBenchmark,tow,release,performance:history.filter(sample=>sample.phase==='moving'),adapter:parse(data.nativeAdapter),pipelines:parse(data.pipelineCache),gpuPhases:parse(data.nativeGpuPhaseSummary)};
}
export function saveTowBenchmark(canvas,history){
 if(!enabled||finished)return;
 const record=buildTowBenchmarkRecord(canvas.dataset,history,{url:location.href});
 try{localStorage.setItem(key,JSON.stringify(record));canvas.dataset.savedTowBenchmark=record.status;finished=record.status==='complete'||record.status==='failed'||record.status==='invalid';}
 catch(error){canvas.dataset.savedTowBenchmark='Storage unavailable: '+error.message;}
}
export function readSavedTowBenchmark(){return parse(localStorage.getItem(key));}
