// Isolate opt-in profiling from other Molde previews sharing the same GPU.
// A short expiring lease also resumes previews if a benchmark tab crashes.
export function benchmarkLease(profiling){
 const channel=new BroadcastChannel('molde-webgpu-profile'),id=crypto.randomUUID();let until=0;
 const send=active=>channel.postMessage({id,active});
 channel.onmessage=({data})=>{if(data.id===id||profiling)return;until=data.active?performance.now()+2500:0;document.documentElement.dataset.benchmarkSuspended=String(until>0);};
 const timer=profiling?setInterval(()=>send(true),1000):null;if(profiling)send(true);
 return {get paused(){return !profiling&&performance.now()<until;},dispose(){if(timer)clearInterval(timer);if(profiling)send(false);channel.close();}};
}
