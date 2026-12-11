import {captureCalibration} from './calibration.js';
import * as T from 'three';
import {createEnvironment} from '../../src/app/environment.js';
import {fixture,harness,reportError} from './shared.js';
try{
 const renderer=new T.WebGLRenderer({antialias:true,stencil:true});renderer.setPixelRatio(1);renderer.setSize(960,540,false);document.body.append(renderer.domElement);
 const scene=new T.Scene();scene.fog=new T.FogExp2(0xa9cbe2,1.7/95000);
 const camera=new T.PerspectiveCamera(60,16/9,1,500000);camera.position.set(0,700,0);
 const env=createEnvironment(scene,renderer,{lat:47.1717,lon:9.03944,elevationM:0,utcOffsetHours:2},camera,{geodeticCloudCoordinates:true});
 env.water.visible=false;env.setWindSpeed(0);env.setSoaringAssist(0);env.setCloudQuality('medium');env.setCloudCover(.5);env.setCloudLayer(1375,825);env.setHighCloudLayer(0,6500);env.setCloudRendering('volumetric');
 const terrain=fixture(T,scene);const success=await env.ready;if(!success)throw new Error('Current volumetric weather failed to initialize; refusing to benchmark the fallback cloud cards.');
 const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');let query=null,active=false,gpu=null,frame=0,lastState={};
 function begin(){if(!ext)return;if(gl.getParameter(ext.GPU_DISJOINT_EXT)){if(query)gl.deleteQuery(query);query=null;gpu=null;return;}if(query&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){gpu={graphics:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6,fresh:true};gl.deleteQuery(query);query=null;}if(!query&&frame++%10===0&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active=true;}}
 harness({id:'gl',T,renderer,camera,detail:`WebGL · Three ${T.REVISION} · current environment · GPU timer ${ext?'available':'unavailable'}`,
 applyState(s){const weatherChanged=s.quality!==lastState.quality||s.coverage!==lastState.coverage||s.hour!==lastState.hour;terrain.visible=s.ground;if(s.quality!==lastState.quality)env.setCloudQuality(s.quality);if(s.coverage!==lastState.coverage)env.setCloudCover(s.coverage);if(s.hour!==lastState.hour)env.setTimeOfDay(s.hour,true,null,false);
 // Observe the real CloudsEffect instance without changing environment.js.
 if(window.__labCloudEffect){window.__labCloudEffect.resolutionScale=s.scale;window.__labCloudEffect.temporalUpscale=s.temporal;}lastState={...s};if(weatherChanged)env.update(camera.position,0,0);if(weatherChanged)parent.postMessage({channel:'weather-lab',type:'calibration',calibration:captureCalibration(scene,env,renderer,window.__labCloudEffect,s)},'http://127.0.0.1:4185');},
 render(dt,s){begin();env.update(camera.position,0,0);env.render(dt||1/60);if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);active=false;}},
 gpuSample(){const sample=gpu?{...gpu}:null;if(gpu)gpu.fresh=false;return sample;}});
}catch(error){reportError(error);}
