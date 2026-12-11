import {nativeFft2D} from './fft-compute.js';
import {screenCoordinate,vec4} from 'three/tsl';
import {fftTimer,timingStats} from './fft-timing.js';
import * as T from 'three/webgpu';
import {WebGLRenderer} from 'three';
import {WaveSimulation} from '../../../src/scenery/water/WaveSimulation.ts';
import {createSpectralFjordField} from '../../../src/scenery/water/LabWaveField.js';
const gpu=location.port==='4185',backend=gpu?(new URLSearchParams(location.search).has('fftRaster')?'webgpu-raster':'webgpu'):'webgl',state=document.querySelector('#state');
try{
 window.addEventListener('shader-port-error',event=>{state.textContent=event.detail.stack;document.documentElement.dataset.state='error';});
 if(gpu)for(const proto of [HTMLCanvasElement.prototype,OffscreenCanvas.prototype]){const get=proto.getContext;proto.getContext=function(type,...args){if(/webgl/i.test(type))throw Error('WebGL forbidden in GPU FFT reference');return get.call(this,type,...args);};}
 const renderer=gpu?new T.WebGPURenderer():new WebGLRenderer();if(gpu){await renderer.init();if(!renderer.backend.isWebGPUBackend)throw Error('WebGPU required');}renderer.setSize(256,256);document.body.append(renderer.domElement);
 if(gpu)renderer.backend.device.addEventListener('uncapturederror',event=>{state.textContent=event.error.message;document.documentElement.dataset.state='error';});
 const jonswap=new WaveSimulation();const lab=createSpectralFjordField();
 if(gpu){renderer.backend.device.pushErrorScope('validation');const ping=[0,1].map(()=>new T.RenderTarget(128,128,{type:T.HalfFloatType,depthBuffer:false}));ping.forEach(t=>t.texture.isStorageTexture=true);const mat=new T.NodeMaterial();mat.fragmentNode=vec4(screenCoordinate.x.lessThan(1).and(screenCoordinate.y.lessThan(1)).select(1,0),0,0,0);const q=new T.QuadMesh(mat);renderer.setRenderTarget(ping[0]);q.render(renderer);nativeFft2D(renderer,ping,128);const read=await renderer.readRenderTargetPixelsAsync(ping[0],0,0,128,128);const impulse=Array.from(read,T.DataUtils.fromHalfFloat);if(!impulse.every((v,i)=>v===(i%4===0?1:0)))throw Error('Native FFT impulse response failed');document.documentElement.dataset.computeImpulse='passed: 128² unit impulse produces a constant field';const validation=await renderer.backend.device.popErrorScope();document.documentElement.dataset.computeError=validation?.message??'none';if(validation)throw Error(validation.message);renderer.setRenderTarget(null);ping.forEach(t=>t.dispose());mat.dispose();}
 async function run(){
  const time=12.5;jonswap.update(renderer,time,7*.514444,6000,.65);lab.update(renderer,time,true);
  const targets=[jonswap.output,...lab.targets],fields=[];
  for(const target of targets){let values;if(gpu)values=await renderer.readRenderTargetPixelsAsync(target,0,0,target.width,target.height);else{values=new Uint16Array(target.width*target.height*4);await renderer.readRenderTargetPixelsAsync(target,0,0,target.width,target.height,values);}fields.push(Float32Array.from(values,T.DataUtils.fromHalfFloat));}
  const summary=fields.map(a=>({finite:a.every(Number.isFinite),rmsSlope:Math.sqrt(a.reduce((s,v,i)=>s+(i%4<2?v*v:0),0)/(a.length/4)),meanMoment:a.reduce((s,v,i)=>s+(i%4===2?v:0),0)/(a.length/4)}));
  state.textContent=JSON.stringify({backend,time,summary},null,2);document.documentElement.dataset.state='ready';document.documentElement.dataset.summary=JSON.stringify(summary);
  if(parent!==window)parent.postMessage({type:'fft-fields',backend,fields},'*');
 }
 addEventListener('message',async e=>{if(e.origin!=='http://127.0.0.1:4185'||e.data?.type!=='fft-benchmark')return;
   try{state.textContent='Timing FFT updates…';const timer=fftTimer(renderer,gpu),other=new WaveSimulation({...jonswap.settings,domainMeters:89},137),rows=[];
    for(const kind of ['Two JONSWAP fields','Two Phillips fields']){const cpu=[],graphics=[];
     for(let i=0;i<45;i++){const t=100+i*.05;timer?.begin();const begin=performance.now();if(kind.startsWith('Two JONSWAP')){jonswap.update(renderer,t,7*.514444,6000,.65);other.update(renderer,t,7*.514444,6000,.65);}else lab.update(renderer,t,true);const submit=performance.now()-begin,elapsed=timer?await timer.end():null;if(i>=10){cpu.push(submit);if(elapsed!==null)graphics.push(elapsed);}}
     const start=performance.now();for(let i=0;i<60;i++){const t=200+i*.05;if(kind.startsWith('Two JONSWAP')){jonswap.update(renderer,t,7*.514444,6000,.65);other.update(renderer,t,7*.514444,6000,.65);}else lab.update(renderer,t,true);}const submission=performance.now()-start;if(gpu)await renderer.backend.device.queue.onSubmittedWorkDone();else{const gl=renderer.getContext(),fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();let status;while((status=gl.clientWaitSync(fence,0,0))===gl.TIMEOUT_EXPIRED)await new Promise(r=>setTimeout(r,1));gl.deleteSync(fence);if(status===gl.WAIT_FAILED)throw Error('GPU completion fence failed');}const completion=performance.now()-start;
     rows.push({scope:kind,cpuSubmission:timingStats(cpu),gpuElapsed:timingStats(graphics),completedBatch:{updates:60,submissionMs:submission,wallMs:completion,msPerUpdate:completion/60}});
    }timer?.dispose();other.dispose();const result={backend,size:128,windKnots:7,rows,note:'Warmed FFT kernels only; both fields updated each sample. GPU elapsed includes submission gaps between passes. CPU measured separately; readbacks excluded. Zero GPU timestamps are unavailable. Completed batch wall time includes submission and completion wait, not just GPU execution. Not whole-water FPS.'};state.textContent=JSON.stringify(result,null,2);parent.postMessage({type:'fft-benchmark-result',result},'*');
   }catch(error){state.textContent=error.stack;parent.postMessage({type:'fft-benchmark-result',result:{backend,error:error.message}},'*');}
  });
 document.querySelector('#run').onclick=()=>run().catch(e=>{state.textContent=e.stack;document.documentElement.dataset.state='error';});await run();
}catch(error){state.textContent=error.stack;document.documentElement.dataset.state='error';}
