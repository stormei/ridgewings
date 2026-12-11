const $=id=>document.getElementById(id),frames={gl:$('gl'),gpu:$('gpu')},origins={gl:'http://127.0.0.1:4186',gpu:location.origin};
const state={height:700,coverage:.5,quality:'medium',scale:.5,hour:14,width:960,ground:true,stabilize:true,temporal:true,motion:false,yaw:0,pitch:.08,fov:60,motionOrigin:Date.now()};
const ready=new Set(),failed=new Set();let running={gl:true,gpu:true},benchmark=null,lastReport=null,calibration=null,calibrated=false;
const send=(id,message)=>frames[id].contentWindow.postMessage({channel:'weather-lab',...message},origins[id]);
const broadcast=message=>Object.keys(frames).forEach(id=>send(id,message));
function apply(){broadcast({type:'state',state});$('heightValue').value=`${state.height} m`;$('coverageValue').value=`${Math.round(state.coverage*100)}%`;}
function mode(gl,gpu){running={gl,gpu};for(const id of Object.keys(frames))send(id,{type:'running',value:running[id]});}
function lock(value){$('controls').disabled=value;for(const id of ['both','onlygl','onlygpu','benchmark','flicker'])$(id).disabled=value;$('cancel').disabled=!value;}
function cancel(reason='Benchmark cancelled.'){if(!benchmark)return;broadcast({type:'cancel'});benchmark=null;lock(false);mode(true,true);$('progress').textContent=reason;}
function next(){const id=benchmark.queue.shift();if(!id){lastReport={comparisonRevision:3,createdAt:new Date().toISOString(),userAgent:navigator.userAgent,state:{...state},method:{kind:benchmark.kind,warmupSeconds:benchmark.kind==='flicker'?2:5,sampleSeconds:benchmark.kind==='flicker'?2:15,sequential:true,scope:'Integrated weather in synthetic scene; shaders/noise/lighting differ. GPU graphics/compute timings have different scopes; do not compare as total GPU cost.'},results:benchmark.results};$('results').textContent=JSON.stringify(lastReport,null,2);$('download').disabled=false;benchmark=null;lock(false);mode(true,true);$('progress').textContent='Benchmark complete. Both renderers resumed for visual comparison.';return;}
benchmark.current=id;mode(id==='gl',id==='gpu');send(id,{type:'benchmark',kind:benchmark.kind,runId:benchmark.id,warmup:benchmark.kind==='flicker'?2000:5000,duration:benchmark.kind==='flicker'?2000:15000});$('progress').textContent=`Benchmarking ${id==='gl'?'current WebGL':'WebGPU fork'} · ${benchmark.kind==='flicker'?'static flicker capture':'5 s warmup + 15 s capture'}. Other renderer paused.`;}
window.addEventListener('message',event=>{const id=Object.keys(frames).find(key=>frames[key].contentWindow===event.source&&event.origin===origins[key]);if(!id||event.data?.channel!=='weather-lab')return;const m=event.data;
if(m.type==='ready'){if(benchmark)cancel('Benchmark cancelled because a renderer reloaded.');ready.add(id);failed.delete(id);$(id+'Status').classList.remove('error');send(id,{type:'state',state});send(id,{type:'running',value:running[id]});if(id==='gpu'&&calibration)send('gpu',{type:'calibration',calibration});$(id+'Status').textContent=m.detail;$('benchmark').disabled=ready.size!==2||!calibrated;$('progress').textContent=ready.size===2?'Both ready. Use Both for visuals; sequential benchmark for performance.':'Waiting for the other renderer…';}
if(m.type==='error'){failed.add(id);ready.delete(id);$(id+'Status').textContent=m.detail;$(id+'Status').classList.add('error');$('benchmark').disabled=true;if(benchmark)cancel('Benchmark stopped: renderer error.');$('progress').textContent='A renderer failed. See its error below; the simulator is unaffected.';}
if(m.type==='calibrated'&&id==='gpu'){calibrated=true;$('benchmark').disabled=ready.size!==2||!calibrated;$('progress').textContent='Both ready · matched lighting, cloud layers and sampling budgets · adapter v3.';}
if(m.type==='calibration'&&id==='gl'){calibration=m.calibration;send('gpu',{type:'calibration',calibration});}
if(m.type==='metrics')$(id+'Status').textContent=m.detail;
if(m.type==='camera'&&!benchmark){Object.assign(state,m.camera);apply();}
if(m.type==='result'&&benchmark&&m.runId===benchmark.id&&id===benchmark.current){benchmark.results[id]=m.result;next();}
});
for(const id of ['height','coverage','quality','scale','hour','resolution','ground','stabilize','temporal','motion'])$(id).addEventListener('input',()=>{if(benchmark)return;const key=id==='resolution'?'width':id;state[key]=['ground','stabilize','temporal','motion'].includes(id)?$(id).checked:id==='quality'?$(id).value:Number($(id).value);apply();});
$('view').onchange=()=>{state.height={below:700,edge:1375,inside:1750,above:3500}[$('view').value];$('height').value=state.height;apply();};
$('both').onclick=()=>mode(true,true);$('onlygl').onclick=()=>mode(true,false);$('onlygpu').onclick=()=>mode(false,true);
$('benchmark').onclick=()=>{if(ready.size!==2||failed.size||!calibrated)return;benchmark={kind:'performance',id:crypto.randomUUID(),queue:['gl','gpu'],results:{}};lock(true);next();};
$('cancel').onclick=()=>cancel();document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('Benchmark cancelled because the tab was hidden. Keep it visible when measuring.');});
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(lastReport,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='weather-webgpu-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.weatherLab={state,get results(){return lastReport;},get ready(){return [...ready];}};

setTimeout(()=>{for(const id of Object.keys(frames))if(!ready.has(id)&&!failed.has(id)){$(id+'Status').textContent='Not ready after 30 seconds. Check that both lab servers are running and inspect this frame for an initialization error.';$('progress').textContent='Waiting for renderer initialization; the simulator is unaffected.';}},30000);

$('flicker').onclick=()=>{if(ready.size!==2||failed.size||!calibrated)return;state.motion=false;$('motion').checked=false;apply();benchmark={kind:'flicker',id:crypto.randomUUID(),queue:['gl','gpu'],results:{}};lock(true);next();};
