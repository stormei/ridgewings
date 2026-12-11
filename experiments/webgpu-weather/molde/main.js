import {benchmarkLease} from './benchmark-lease.js';
import {selectedDaylightLook} from './sky-parity.js';
import {waterProfiler} from './water-profile.js';
import {createMoldeGroundShadow} from './ground-shadow.js';
import {matchForegroundShadows} from './shadow-parity.js';
import {applyCloudSurfaceShadows} from './cloud-surface-shadow.js';
import {attachCloudReflections} from './reflection-clouds.js';
import * as T from 'three/webgpu';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SITE} from './geography.js';
import {loadMoldeGeography,createMoldeScenery} from './scenery.js';
import {createMaterialPort,auditGpuScene} from './materials.js';
import {createGpuWeather} from './weather.js';
import {createFjordWater} from './water.js';
import {createArcusGpu} from './arcus.js';
import {createArcusPhysics} from './physics.js';
const profileEnabled=new URLSearchParams(location.search).has('waterProfile'),benchmark=benchmarkLease(profileEnabled);let profileSamples=[];
const $=id=>document.getElementById(id),status=$('status'),errorPanel=$('error');
$('lighting').value=new URLSearchParams(location.search).get('sun')==='low'?'low':'day';
$('daylight-look').value=selectedDaylightLook(location.search);
$('daylight-look').onchange=()=>{const url=new URL(location.href);url.searchParams.set('look',$('daylight-look').value);location.assign(url.href);};
$('lighting').onchange=()=>{const url=new URL(location.href);if($('lighting').value==='low')url.searchParams.set('sun','low');else url.searchParams.delete('sun');location.assign(url.href);};
let renderer,weather,physics,arcus,frameHandle,disposed=false;
function fail(error){if(document.documentElement.dataset.state==='error')return;console.error(error.message||error);renderer?.setAnimationLoop(null);errorPanel.textContent=String(error.stack||error.message||error);status.textContent='WebGPU flight stopped. No WebGL fallback was started.';document.documentElement.dataset.state='error';}
window.addEventListener('unhandledrejection',event=>fail(event.reason));window.addEventListener('shader-port-error',event=>fail(event.detail));
try{
 if(!navigator.gpu)throw Error('WebGPU is required for this Molde flight.');const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw Error('No WebGPU adapter available.');if(adapter.limits.maxSampledTexturesPerShaderStage<32)throw Error('The cloud renderer requires 32 sampled textures per shader stage.');
 renderer=new T.WebGPURenderer({antialias:true,alpha:true,forceWebGL:false,trackTimestamp:false,requiredLimits:{maxSampledTexturesPerShaderStage:32,maxUniformBuffersPerShaderStage:Math.min(16,adapter.limits.maxUniformBuffersPerShaderStage)}});await renderer.init();if(!renderer.backend.isWebGPUBackend)throw Error('WebGPU backend required; fallback refused.');
 renderer.backend.device?.addEventListener('uncapturederror',event=>fail(event.error));renderer.highPrecision=true;renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setSize(innerWidth,innerHeight);renderer.setClearColor(0,0);renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.035;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;document.body.append(renderer.domElement);
 document.documentElement.dataset.renderer='webgpu';document.documentElement.dataset.webglAttempts='0';
 const profiler=profileEnabled?waterProfiler(renderer):null;
 const scene=new T.Scene(),aircraftScene=new T.Scene(),camera=new T.PerspectiveCamera(55,innerWidth/innerHeight,1,150000),aircraftCamera=new T.PerspectiveCamera(55,innerWidth/innerHeight,.025,150000);
 camera.position.set(-1630,660,670);camera.lookAt(-1600,650,650);camera.updateMatrixWorld();
 status.textContent='Preparing native WebGPU atmosphere, cloud reconstruction and reflections…';weather=await createGpuWeather(renderer,scene,camera,aircraftScene,aircraftCamera);
 const port=createMaterialPort(renderer,weather.environment);
 status.textContent='Loading Molde terrain, mapped shoreline, airport and Arcus cockpit…';
 const geo=await loadMoldeGeography();const scenery=createMoldeScenery(scene,renderer,geo,port.convert,()=>{});const water=createFjordWater(scene,geo,weather.sunDirection,port,weather.skyCube.texture);const reflectedClouds=attachCloudReflections(renderer,water,weather);
 [arcus,physics]=await Promise.all([createArcusGpu(aircraftScene,port,weather),createArcusPhysics(geo.height)]);
 const groundShadow=createMoldeGroundShadow(scene,arcus,geo,weather,port);
 let sample=physics.sample(),view='chase',lastTime=0,visualTime=0,frames=0,statTime=0;
 arcus.pose(sample,0,physics.controls);weather.update(arcus.model.position,arcus,'front');status.textContent='Preparing native WebGPU instrument and canopy reflections…';await arcus.prepareReflections(renderer,weather.aircraftLighting.lights);matchForegroundShadows(aircraftScene,weather.aircraftLighting.lights[2]);applyCloudSurfaceShadows(weather,scene);scenery.imageryReady.then(()=>applyCloudSurfaceShadows(weather,scene));const audit=auditGpuScene(scene,aircraftScene);
 const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.minDistance=2;orbit.maxDistance=20000;orbit.target.copy(arcus.model.position);orbit.enabled=false;
 const direction=new T.Vector3(),offset=new T.Vector3(),eye=new T.Vector3(),up=new T.Vector3(),keys=new Set();let drag=null,lookYaw=0,lookPitch=-7*Math.PI/180;
 function setView(value){view=value;arcus.setView(view);lookYaw=0;lookPitch=-7*Math.PI/180;orbit.enabled=['orbit','airport','water','waterline','fjord150','fjord650','water-sun','water-sun-side'].includes(view);camera.up.set(0,1,0);camera.fov=view==='front'||view==='rear'?86:55;camera.updateProjectionMatrix();
  if(view==='orbit'){orbit.target.copy(arcus.model.position);camera.position.copy(arcus.model.position).add(new T.Vector3(22,8,27));}
  if(view==='airport'){orbit.target.set(0,0,0);camera.position.set(-900,390,500);}
  if(view==='water'){orbit.target.set(-1100,-3,1700);camera.position.set(-1300,28,1950);}
  if(view==='waterline'){orbit.target.set(-1100,-1.8,1700);camera.position.set(-1300,-.9,1950);}
  if(view==='fjord150'||view==='fjord650'){const h=view==='fjord150'?150:650;orbit.target.set(-1100,-2.96,1700);camera.position.set(-1500,h-2.96,2350);}
  if(view==='water-sun'||view==='water-sun-side'){const sun=weather.sunDirection,h=150,a=view==='water-sun-side'?.35:0,dx=sun.x*Math.cos(a)-sun.z*Math.sin(a),dz=sun.x*Math.sin(a)+sun.z*Math.cos(a);orbit.target.set(-1100,-2.96,1700);camera.position.set(-1100-dx*h/sun.y,h-2.96,1700-dz*h/sun.y);}
  orbit.update();weather.cloud.resetHistory();
 }
 setView('chase');
 renderer.domElement.addEventListener('pointerdown',event=>{if(view==='front'||view==='rear'){drag={x:event.clientX,y:event.clientY};renderer.domElement.setPointerCapture(event.pointerId);}});
 renderer.domElement.addEventListener('pointerup',()=>drag=null);renderer.domElement.addEventListener('pointermove',event=>{if(!drag)return;lookYaw-=(event.clientX-drag.x)*.003;lookPitch=Math.max(-1.2,Math.min(1.2,lookPitch-(event.clientY-drag.y)*.003));drag={x:event.clientX,y:event.clientY};});
 renderer.domElement.addEventListener('wheel',event=>{if(orbit.enabled)return;event.preventDefault();camera.fov=Math.max(35,Math.min(100,camera.fov+Math.sign(event.deltaY)*3));camera.updateProjectionMatrix();},{passive:false});
 function fly(){physics.running=!physics.running;$('fly').textContent=physics.running?'Pause flight':'Fly Arcus';}
 window.addEventListener('keydown',event=>{if(event.target.matches('input,select,button'))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyA','KeyD','KeyP','KeyG'].includes(event.code))event.preventDefault();if(!event.repeat&&event.code==='KeyP')fly();if(!event.repeat&&event.code==='KeyG')toggleGear();keys.add(event.code);});window.addEventListener('keyup',event=>keys.delete(event.code));window.addEventListener('blur',()=>keys.clear());
 $('fly').onclick=fly;$('reset').onclick=()=>{physics.running=false;$('fly').textContent='Fly Arcus';sample=physics.reset();arcus.pose(sample,0,physics.controls);setView(view);};$('view').onchange=()=>setView($('view').value);
 $('water-mode').onchange=()=>{water.setMode($('water-mode').value);$('sun-response').disabled=water.mode!=='video';$('fine-glitter').disabled=water.mode!=='video';$('wave-displacement').disabled=!['video','video-before'].includes(water.mode);$('crest-reflections').disabled=!['video','video-before'].includes(water.mode)||!$('wave-displacement').checked;document.documentElement.dataset.waterMode=water.mode;};
 if(new URLSearchParams(location.search).get('water')==='video'){$('water-mode').value='video';$('water-mode').onchange();$('view').value='fjord650';setView('fjord650');}
 $('fine-glitter').onchange=()=>water.setFineGlitter($('fine-glitter').checked);
 $('sun-response').onchange=()=>water.setSunModel($('sun-response').value==='physical');
 if(new URLSearchParams(location.search).get('sun')==='low'){$('view').value='water-sun';setView('water-sun');}
 $('wave-displacement').onchange=()=>{water.setDisplacement($('wave-displacement').checked);$('crest-reflections').disabled=!['video','video-before'].includes(water.mode)||!$('wave-displacement').checked;document.documentElement.dataset.waterDisplacement=String($('wave-displacement').checked);};
 $('crest-reflections').onchange=()=>{water.setCrestReflections($('crest-reflections').checked);document.documentElement.dataset.crestReflections=String($('crest-reflections').checked);};
 $('clouds').oninput=()=>weather.setCoverage(Number($('clouds').value));$('reflections').onchange=()=>water.setReflection($('reflections').checked);
 $('canopy').onclick=()=>{physics.controls.canopy=physics.controls.canopy?0:1;$('canopy').textContent=physics.controls.canopy?'Close canopy':'Open canopy';};
 function toggleGear(){physics.controls.gear=physics.controls.gear?0:1;$('gear').textContent=physics.controls.gear?'Retract gear':'Lower gear';} $('gear').onclick=toggleGear;
 for(const id of ['fly','reset','canopy','gear'])$(id).disabled=false;
 document.body.classList.add('ready');document.documentElement.dataset.state='ready';document.documentElement.dataset.nodeMaterials=String(audit.materials);document.documentElement.dataset.materialPorts=JSON.stringify({stats:port.stats,materials:port.report});
 const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();weather.cloud.resetHistory();};window.addEventListener('resize',resize);
 renderer.setAnimationLoop(now=>{if(disposed||document.hidden||benchmark.paused||profiler?.paused){lastTime=now;return;}try{
  const dt=lastTime?Math.min((now-lastTime)/1000,.1):0;lastTime=now;visualTime+=dt;
  physics.controls.roll=(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0);physics.controls.pitch=((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*.55;physics.controls.rudder=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);physics.controls.airbrake=keys.has('Space')?1:0;
  profiler?.next();profiler?.begin('frame');const profileStart=performance.now(),drawStart=renderer.info.render.calls;sample=physics.update(dt);const poseStart=performance.now();arcus.pose(sample,dt,physics.controls);const weatherStart=performance.now();weather.update(arcus.model.position,arcus,view);groundShadow.update(Number($('clouds').value));profiler?.begin('fft');const waveStart=performance.now(),waveCalls=renderer.info.render.calls;water.update(visualTime,Number($('wind').value));const waveEnd=performance.now(),waveEndCalls=renderer.info.render.calls;profiler?.end('fft');
  if(view==='chase'){direction.set(Math.sin(sample.heading),0,-Math.cos(sample.heading));camera.up.set(0,1,0);camera.position.copy(arcus.model.position).addScaledVector(direction,-34).add(new T.Vector3(10,9,0));camera.lookAt(arcus.model.position.clone().add(new T.Vector3(0,.7,0)));}
  else if(view==='front'||view==='rear'){arcus.eye(view==='rear'?1:0,eye);camera.position.copy(eye);up.set(0,1,0).applyQuaternion(arcus.model.quaternion);camera.up.copy(up);direction.set(Math.sin(lookYaw)*Math.cos(lookPitch),Math.sin(lookPitch),Math.cos(lookYaw)*Math.cos(lookPitch)).applyQuaternion(arcus.model.quaternion);camera.lookAt(eye.clone().add(direction));}
  else{if(view==='orbit'){offset.copy(arcus.model.position).sub(orbit.target);camera.position.add(offset);orbit.target.copy(arcus.model.position);}orbit.update();}
  camera.updateMatrixWorld();aircraftCamera.position.copy(camera.position);aircraftCamera.quaternion.copy(camera.quaternion);aircraftCamera.fov=camera.fov;aircraftCamera.aspect=camera.aspect;aircraftCamera.updateProjectionMatrix();aircraftCamera.updateMatrixWorld();
  arcus.updateReflections(now,view);const captureStart=performance.now(),captureCalls=renderer.info.render.calls;profiler?.begin('reflection');reflectedClouds.update(scene,camera,[water.mode,scenery.imagery.loaded,scenery.imagery.failed,$('clouds').value,weather.cloudCacheStats.updates,...Object.values(physics.controls)].join(':'),physics.running);profiler?.end('reflection');const captureEnd=performance.now(),captureEndCalls=renderer.info.render.calls;water.updateProjection(camera);profiler?.begin('composite');weather.pipeline.render();const compositeEnd=performance.now();profiler?.end('composite');profiler?.end('frame');if(profileEnabled){profileSamples.push({physicsCpuMs:poseStart-profileStart,aircraftCpuMs:weatherStart-poseStart,weatherCpuMs:waveStart-weatherStart,compositeCpuMs:compositeEnd-captureEnd,fftCpuMs:waveEnd-waveStart,fftRenderPasses:waveEndCalls-waveCalls,reflectionCpuMs:captureEnd-captureStart,reflectionRenderPasses:captureEndCalls-captureCalls,frameCpuMs:performance.now()-profileStart,frameRenderPasses:renderer.info.render.calls-drawStart});}frames++;
  if(now-statTime>1000){const fps=frames*1000/Math.max(1,now-statTime);statTime=now;frames=0;
   {const sd=weather.worldSun.position.clone().sub(weather.worldSun.target.position).normalize();document.documentElement.dataset.cloudCache=JSON.stringify(weather.cloudCacheStats);document.documentElement.dataset.reflectionCache=JSON.stringify(reflectedClouds.cacheStats);document.documentElement.dataset.sunStudy=JSON.stringify({direction:weather.sunDirection.toArray(),lightDirection:sd.toArray(),alignment:sd.dot(weather.sunDirection),intensity:weather.worldSun.intensity,colour:weather.worldSun.color.toArray()});}
   $('camera-height').textContent=`Camera · ${(camera.position.y+2.96).toFixed(0)} m above sea · ${$('view').selectedOptions[0].textContent}`;
   $('telemetry').textContent=`${sample.ias.toFixed(0)} kt IAS · ${(sample.y+SITE.elevationM).toFixed(0)} m MSL\n${sample.climb.toFixed(1)} m/s · ${(sample.heading*180/Math.PI%360).toFixed(0)}° · ${physics.running?'FLYING':'PAUSED'}`;
   status.textContent=`WebGPU · ${fps.toFixed(0)} FPS\n${scenery.airportBuildings} airport buildings · imagery ${scenery.imagery.loaded}/${scenery.imagery.total}${scenery.imagery.failed?' ('+scenery.imagery.failed+' unavailable)':''}\n${audit.meshes} meshes · ${audit.materials} node materials · 0 WebGL contexts`;
   if(profileEnabled&&profileSamples.length){const summary=Object.fromEntries(Object.keys(profileSamples[0]).map(k=>[k,profileSamples.reduce((s,r)=>s+r[k],0)/profileSamples.length]));document.documentElement.dataset.waterProfile=JSON.stringify({mode:water.mode,reflections:water.reflectionsEnabled,samples:profileSamples.length,...summary});profileSamples=[];}document.documentElement.dataset.flight=JSON.stringify({x:sample.x,y:sample.y,z:sample.z,ias:sample.ias,heading:sample.heading,running:physics.running,view,cameraHeightAboveSeaM:camera.position.y+2.96,cameraFov:camera.fov,simTime:sample.time,waterVisualTime:visualTime,fps,webglAttempts:window.webgpuOnly.webglAttempts});

  }
 }catch(error){fail(error);}});
 window.moldeGpu={renderer,scene,aircraftScene,camera,weather,water,physics,arcus,scenery,audit};
 window.addEventListener('pagehide',()=>{disposed=true;benchmark.dispose();renderer.setAnimationLoop(null);profiler?.dispose();physics.dispose();groundShadow.dispose();arcus.dispose();reflectedClouds.dispose();weather.dispose();renderer.dispose();});
}catch(error){fail(error);}
