import {createFlickerProbe} from './flicker-probe.js';
// No engine imports here: each iframe uses its own pinned Three.js instance.
export const initialState={height:700,coverage:.5,quality:'medium',scale:.5,hour:14,width:960,ground:true,stabilize:true,temporal:true,motion:false,yaw:0,pitch:.08,fov:60};
export function sunDirection(hour){
 const rad=Math.PI/180,date=Date.UTC(2026,6,15)+(hour-2)*3600000,n=date/86400000+2440587.5-2451545;
 const mean=(280.46+.9856474*n)*rad,anomaly=(357.528+.9856003*n)*rad,ecliptic=mean+(1.915*Math.sin(anomaly)+.02*Math.sin(2*anomaly))*rad,obliquity=(23.439-.0000004*n)*rad;
 const ra=Math.atan2(Math.cos(obliquity)*Math.sin(ecliptic),Math.cos(ecliptic)),dec=Math.asin(Math.sin(obliquity)*Math.sin(ecliptic)),h=(18.697374558+24.06570982441908*n+9.03944/15)*15*rad-ra,lat=47.1717*rad;
 // Matches environment.js's local east/up/north axes.
 return [-Math.cos(dec)*Math.sin(h),Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(h),-(Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(h))];
}
export function fixture(T,scene){
 const root=new T.Group();scene.add(root);
 const ground=new T.Mesh(new T.PlaneGeometry(160000,160000),new T.MeshStandardMaterial({color:0x52674a,roughness:1}));ground.rotation.x=-Math.PI/2;root.add(ground);
 for(let i=0;i<9;i++){const height=400+(i*719%1700),mountain=new T.Mesh(new T.ConeGeometry(1600+i%3*400,height,7),new T.MeshStandardMaterial({color:0x697064,roughness:1}));mountain.position.set((i-4)*3500,height/2,-12000-(i%3)*5000);root.add(mountain);}
 const marker=new T.Mesh(new T.BoxGeometry(150,100,150),new T.MeshStandardMaterial({color:0xb2b6ad,roughness:.7}));marker.position.set(600,50,-2500);root.add(marker);return root;
}
const stats=a=>{if(!a.length)return null;const sorted=[...a].sort((a,b)=>a-b);return {samples:a.length,meanMs:+(a.reduce((a,b)=>a+b,0)/a.length).toFixed(3),p95Ms:+sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*.95)-1)].toFixed(3)};};
export function harness({id,T,renderer,camera,applyState,render,gpuSample=()=>null,calibrate=()=>{},configuration=()=>({revision:3}),detail}){
 const parentOrigin='http://127.0.0.1:4185',state={...initialState};let running=true,job=null,last=0,reportAt=0,drag=null,failed=false,configuredWidth=0,configuredFov=0;
 const notify=m=>parent.postMessage({channel:'weather-lab',...m},parentOrigin);
 const error=e=>{if(failed)return;failed=true;renderer.setAnimationLoop(null);document.getElementById('error').textContent=String(e?.stack||e);notify({type:'error',detail:String(e?.message||e)});};
 function configure(){if(configuredWidth!==state.width){renderer.setSize(state.width,Math.round(state.width*9/16),false);configuredWidth=state.width;}if(configuredFov!==state.fov){camera.aspect=16/9;camera.fov=state.fov;camera.updateProjectionMatrix();configuredFov=state.fov;}applyState(state);}
 window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==parentOrigin||e.data?.channel!=='weather-lab')return;const m=e.data;try{if(m.type==='state'){Object.assign(state,m.state);configure();}if(m.type==='running'){running=m.value;last=0;notify({type:'metrics',detail:detail+(running?' · running':' · paused')});}if(m.type==='benchmark')job={kind:m.kind||'performance',probe:m.kind==='flicker'?createFlickerProbe(renderer.domElement):null,id:m.runId,start:performance.now()+m.warmup,end:performance.now()+m.warmup+m.duration,frame:[],cpu:[],graphics:[],compute:[]};if(m.type==='calibration')calibrate(m.calibration);if(m.type==='cancel')job=null;}catch(e){error(e);}});
 renderer.domElement.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
 renderer.domElement.addEventListener('pointerup',()=>drag=null);
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag||job)return;state.yaw-=(e.clientX-drag.x)*.004;state.pitch=Math.max(-1.3,Math.min(1.3,state.pitch+(e.clientY-drag.y)*.004));drag={x:e.clientX,y:e.clientY};notify({type:'camera',camera:{yaw:state.yaw,pitch:state.pitch,fov:state.fov}});});
 renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();if(job)return;state.fov=Math.max(25,Math.min(100,state.fov+Math.sign(e.deltaY)*3));camera.fov=state.fov;camera.updateProjectionMatrix();notify({type:'camera',camera:{yaw:state.yaw,pitch:state.pitch,fov:state.fov}});},{passive:false});
 document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden)job=null;});
 configure();notify({type:'ready',detail});
 renderer.setAnimationLoop(now=>{if(!running||document.hidden||failed)return;try{
 const dt=last?now-last:0;last=now;const phase=job?(now-job.start)/1000:(Date.now()-(state.motionOrigin||0))/1000,motion=state.motion?Math.sin(phase*.8):0;
 camera.position.set(0,state.height,0);camera.rotation.order='YXZ';camera.rotation.set(state.pitch+motion*.08,state.yaw+motion*.25,motion*.18);camera.updateMatrixWorld();
 const t=performance.now();render(Math.min(dt/1000,.1),state);const cpu=performance.now()-t,gpu=gpuSample();
 if(job&&now>=job.start&&now<job.end){job.probe?.sample();if(dt>0)job.frame.push(dt);job.cpu.push(cpu);if(gpu?.fresh){if(gpu.graphics>0)job.graphics.push(gpu.graphics);if(gpu.compute>0)job.compute.push(gpu.compute);}}
 if(job&&now>=job.end){const result=job.probe?{backend:id,state:{...state},flicker:job.probe.result()}:{configuration:configuration(),backend:id,details:detail,resolution:[state.width,Math.round(state.width*9/16)],state:{...state},frameIntervals:stats(job.frame),cpuSubmission:stats(job.cpu),gpuGraphics:stats(job.graphics),gpuCompute:stats(job.compute),gpuNote:id==='gl'?'WebGL disjoint timer query covers the full render callback.':'Three.js graphics and compute timestamp pools reported separately; not a comparable total GPU measurement.'};notify({type:'result',runId:job.id,result});job=null;}
 if(now-reportAt>1000){reportAt=now;notify({type:'metrics',detail:`${detail} · ${running?'running':'paused'} · ${state.width}×${Math.round(state.width*9/16)} · ${dt>0?(1000/dt).toFixed(0):'—'} FPS · submit ${cpu.toFixed(1)} ms${gpu?.graphics>0?` · GPU graphics ${gpu.graphics.toFixed(1)} ms`:''}${gpu?.compute>0?` · compute ${gpu.compute.toFixed(1)} ms`:''}`});}
 }catch(e){error(e);}});
 window.addEventListener('pagehide',()=>{renderer.setAnimationLoop(null);});window.weatherRenderer={renderer,camera,state};
}
export function reportError(error){document.getElementById('error').textContent=String(error.stack||error);parent.postMessage({channel:'weather-lab',type:'error',detail:String(error.message||error)},'http://127.0.0.1:4185');}
