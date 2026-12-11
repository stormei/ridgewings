import {benchmarkStructure} from './benchmark-structure.js';
import {createVesselInstances} from './vessel-instances.js';
import {shaderInventory} from './shader-inventory.js';
import {createAircraftBatches} from './aircraft-batches.js';
import {createGroundShadow} from './ground-shadow.js';
import {createCloudMotion} from './cloud-motion.js';
import {createPerformanceClouds} from './performance-clouds.js';
import {disposeCoastArray,updateCoastArray} from './coast-array.js';
import {createAircraftWeatherProbe} from './aircraft-probe.js';
import {createLakeSurface,waterShorelineTexture} from './lake-geometry.js';
import {createGameplayCloudBudget} from '../../../src/rendering/clouds/gameplay-cloud-budget.js';
import {daylightLightingTrial} from '../../../src/rendering/daylight-lighting-trial.js';
import {createNativeSoaringClouds} from './soaring-clouds.js';
import * as T from 'three/webgpu';
import {float} from 'three/tsl';
import {createGpuWeather} from './weather.js';
import {lookDaylight} from './sky-parity.js';
import {solarDirection} from './geography.js';
import {createFjordWater} from './water.js';
import {shorelineDistanceTexture} from './shoreline.js';
import {loadMoldeGeography} from '../molde/scenery.js';
import {attachCloudReflections} from './reflection-clouds.js';
import {applyCloudSurfaceShadows} from './cloud-surface-shadow.js';
import {aircraftWeather} from '../../../src/aircraft/aircraft-weather.js';
import {calibration} from '../molde/weather-reference.js';

// Native rendering boundary for the original simulator. Gameplay/physics/UI
// remain in the original modules; the old WebGL environment is never loaded.
export function createEnvironment(scene,renderer,site,camera,options={}){
 const advanceCloudMotion=createCloudMotion(),soaringClouds=createNativeSoaringClouds(),cloudBudget=createGameplayCloudBudget({maxResolution:.5,minResolution:site.icao==='ENLB'?.46:.32,minFactor:.65});
 const aircraftScene=new T.Scene(),aircraftCamera=new T.PerspectiveCamera(55,1,.025,150000);
 aircraftCamera.layers.set(1);
 const params=new URLSearchParams(location.search),diagnostic=params.has('renderdiag'),renderFeatures={planar:!diagnostic,probe:!diagnostic,shadows:!diagnostic,clouds:!diagnostic},look=params.get('look')==='webgl'?'webgl':'video';
 let nextAudit=0,lastShadowRevision=-1,weatherRevision=0;
 let aircraftProbe=null,performanceClouds=null,groundShadow=null,foregroundBatches=null,vesselInstances=null;
 let native=null,water=null,reflections=null,foreground=null,disposed=false,fieldSources=[],height=()=>0,time=0,hour=14,exposure=1,dirtyEnvironment=false;
 const state={cover:.38,base:1600,depth:1450,highCover:.18,highBase:6500,wind:12,windFrom:260,quality:'medium',realism:.82,visibility:95,mode:'conditions',assist:1,cloudRendering:'volumetric'};
 const sunDirection=new T.Vector3(...solarDirection(hour,site)),sunDisc=new T.Object3D(),cloudRoot=new T.Group(),overcast=new T.Group();sunDisc.material={opacity:0};
 const shoreline=shorelineDistanceTexture(site.waterPolygons||(site.waterPolygon?[site.waterPolygon]:null));
 const transmissionSize=new T.Vector2(1,1);
 const api={foregroundScene:aircraftScene,sunDirection,sunDisc,cloudRoot,overcast,lakeShoreline:site.waterElevationM!==undefined?shoreline:null,
  get water(){return water?.mesh;},get sunlight(){return native?.worldSun;},get skyLightColor(){return native?.worldLights.find(l=>l.isHemisphereLight).color;},get clearSunIntensity(){return native?.daylight.sunIntensity??0;},
  get canopyTransmissionTexture(){return native?.transmission.color;},get canopyTransmissionDepth(){return native?.transmission.depth;},get canopyTransmissionSize(){return native?.transmission.size??transmissionSize;},
  setGroundHeightSampler(fn){height=fn;},useTerrainLift(){state.assist=0;},setSoaringAssist(value){state.assist=value;},
  getThermalLift(){return 0;},getNearestThermal(){return null;},getThermals(){return fieldSources;},
  getAirMotion(){const a=state.windFrom*Math.PI/180,s=state.wind*.514444;return {east:-Math.sin(a)*s,north:-Math.cos(a)*s,up:0};},
  getAircraftWeather(position){return aircraftWeather({cover:state.cover,highCover:state.highCover,midCover:0,highBase:state.highBase,base:state.base,depth:state.depth,altitude:position.y,sunHeight:sunDirection.y});},
  setSoaringClouds(sources,focus){fieldSources=sources;const count=soaringClouds.update(sources,focus,state.depth);renderer.domElement.dataset.soaringClouds=String(count);return count;},
  setCloudComparisonMode(value){state.mode=value;soaringClouds.setMode(value);native?.cloud.resetHistory();},
  setCloudCover(value){state.cover=T.MathUtils.clamp(value,0,1);applyClouds();},
  setCloudLayer(base,depth){state.base=base;state.depth=depth;applyClouds();},
  setHighCloudLayer(cover,base){state.highCover=cover;state.highBase=base;applyClouds();},
  setCloudQuality(value){state.quality=value;if(native){native.cloud.qualityPreset=value==='cinematic'?'high':value;native.cloud.resetHistory();}},
  tuneCloudResolution(fps,now){const result=cloudBudget.update({fps,now,quality:state.quality,enabled:!!native&&state.cloudRendering!=='off'&&state.cloudRendering!=='performance'});if(native&&Math.abs(native.cloud.resolutionScale-result.resolution)>.001){native.cloud.resolutionScale=result.resolution;native.cloud.resetHistory();}renderer.domElement.dataset.cloudResolution=result.resolution.toFixed(3);return result.blockGlobalReduction;},
  setCloudRealism(value){state.realism=value;if(native){native.cloud.marchNode.powderScale.value=calibration.properties.powderScale*value/.82;native.cloud.resetHistory();}},
  setCloudRendering(value){weatherRevision++;state.cloudRendering=value;if(native)native.cloud.enabled=renderFeatures.clouds&&value!=='off'&&value!=='performance';if(value==='performance')performanceClouds??=createPerformanceClouds(scene,sunDirection);performanceClouds?.setEnabled(value==='performance');},
  setVisibility(value){state.visibility=value;scene.fog?.density&&(scene.fog.density=1.7/(Math.max(1,value)*1000));native?.cloud.resetHistory();},
  setWindSpeed(value){state.wind=value;},setWindDirection(value){state.windFrom=value;},
  setWaterRealism(value,skyDetail=true){water?.setMode(['standard','realistic','advanced','reference'].includes(value)?value:'video');water?.setReflection(renderFeatures.planar&&!!skyDetail);},setWaterTuning(value){water?.setTuning(value);},
  setDaylightLightingTrial(value){state.daylightTrial=value;applySun();applyClouds();},
  setTimeOfDay(value,showcaseFill=true,instant=null){hour=value;sunDirection.fromArray(solarDirection(value,site,instant));applySun();},
  setExposureCompensation(value){exposure=value;},
  setForegroundObject(object){foregroundBatches?.dispose();foregroundBatches=null;groundShadow?.dispose();groundShadow=null;foreground=object;if(!object)return;object?.traverse(child=>child.layers.set(1));if(native){aircraftScene.add(object);renderer.port.convert(object);foregroundBatches=params.get('batch')==='0'||params.get('foregroundBatch')==='0'?null:createAircraftBatches(object,{mirrored:params.has('mirroredBatch'),dynamic:params.has('dynamicBatch')});renderer.domElement.dataset.foregroundBatchedParts=String(foregroundBatches?.count??0);groundShadow=createGroundShadow(scene,object,native.worldSun,sunDirection,site,camera,{batch:params.has('dynamicBatch')});}},
  setForegroundGlassObjects(objects=[]){for(const object of objects)object.layers.set(2);for(const light of aircraftScene.children)if(light.isLight)light.layers.enable(2);},
  captureAircraftWeather(position,cube){if(!native||!renderFeatures.probe)return null;const visible=water.mesh.visible;water.mesh.visible=false;try{aircraftProbe??=createAircraftWeatherProbe(renderer,native);return aircraftProbe.capture(scene,cube);}finally{water.mesh.visible=visible;}},
  update(position,seconds,cloudSeconds=seconds){if(params.get('bench')==='static')seconds=cloudSeconds=10;time=seconds;if(!native)return;if(params.get('bench')==='static'){if(native.cloud.resolutionScale!==.5){native.cloud.resolutionScale=.5;native.cloud.resetHistory();}renderer.domElement.dataset.cloudResolution='0.500';}foregroundBatches?.update();if(aircraftProbe){const visible=water.mesh.visible;water.mesh.visible=false;try{aircraftProbe.advance();}finally{water.mesh.visible=visible;}}soaringClouds.prepare(renderer);advanceCloudMotion(native.cloud,cloudSeconds,state.wind,state.windFrom);native.update(position,null,'world');groundShadow?.update(height,state.cover);if(native.worldSun.castShadow)native.worldSun.shadow.needsUpdate=true;performanceClouds?.update(position,seconds,state,native.daylight);if(water.mesh.visible)water.update(seconds,state.wind,state.windFrom);},
  render(){if(!native||disposed||renderer.failure)return;const profile={},started=performance.now();let mark=started;const stage=name=>{const now=performance.now();profile[name]=now-mark;mark=now;};try{if(options.coast?.slots?.[0])updateCoastArray(options.coast.slots[0].texture);options.onTerrainShadow?.(null);renderer.convertVisible(scene);if(renderer.vesselInstancesEnabled){vesselInstances??=createVesselInstances(scene);vesselInstances.update();}else if(vesselInstances){vesselInstances.dispose();vesselInstances=null;}if(lastShadowRevision!==renderer.port.stats.materials){applyCloudSurfaceShadows(native,scene);lastShadowRevision=renderer.port.stats.materials;}
   for(const light of [...scene.children])if(light.isLight&&light.layers.isEnabled(1)){aircraftScene.add(light);light.layers.enable(2);if(light.target)aircraftScene.add(light.target);}
   if(performance.now()>nextAudit){nextAudit=performance.now()+1000;if(params.get('bench')==='static'){renderer.domElement.dataset.benchmarkStructure=benchmarkStructure(scene);renderer.domElement.dataset.benchmarkWeather=String(weatherRevision);}let masks={};foreground?.traverseVisible(object=>{if(object.isMesh)masks[object.layers.mask]=(masks[object.layers.mask]??0)+1;});renderer.domElement.dataset.nativeScene=JSON.stringify({vesselInstances:vesselInstances?.report,batchReport:foregroundBatches?.report,shadowBatchReport:groundShadow?.report,foregroundMasks:masks,cameraMask:aircraftCamera.layers.mask,lights:aircraftScene.children.filter(l=>l.isLight).map(l=>({type:l.type,intensity:l.intensity,mask:l.layers.mask,position:l.position.toArray()}))});}
   stage('conversionAndLighting');camera.updateMatrixWorld();aircraftCamera.position.copy(camera.position);aircraftCamera.quaternion.copy(camera.quaternion);aircraftCamera.fov=camera.fov;aircraftCamera.aspect=camera.aspect;aircraftCamera.updateProjectionMatrix();aircraftCamera.updateMatrixWorld();
   if(dirtyEnvironment){native.refreshEnvironment();dirtyEnvironment=false;}
   reflections.update(scene,camera,[weatherRevision,renderer.port.stats.materials,Math.floor(time)].join(':'),false);water.updateProjection(camera);stage('waterReflections');
   renderer.toneMappingExposure=native.daylight.exposure*exposure;
   native.pipeline.render();stage('mainPipeline');if(performance.now()-Number(renderer.domElement.dataset.nativeProfileTime||0)>1000){renderer.domElement.dataset.nativeProfileTime=String(performance.now());renderer.domElement.dataset.nativeProfile=JSON.stringify({...profile,total:performance.now()-started,drawCalls:renderer.info.render.drawCalls,triangles:renderer.info.render.triangles});if(params.has('shaderInventory')&&renderer.domElement.dataset.runwayBenchmark==='moving'&&!renderer.domElement.dataset.shaderInventory)renderer.domElement.dataset.shaderInventory=JSON.stringify(shaderInventory(renderer));renderer.domElement.dataset.pipelineCache=JSON.stringify({pipelines:renderer._pipelines.caches.size,vertex:renderer._pipelines.programs.vertex.size,fragment:renderer._pipelines.programs.fragment.size});}renderer.domElement.dataset.renderer='webgpu';renderer.domElement.dataset.webglAttempts=String(window.webgpuOnly?.webglAttempts??0); }catch(error){renderer.fail(error);}
  },
  resize(){native?.cloud.resetHistory();},
  dispose(){if(options.coast?.slots?.[0])disposeCoastArray(options.coast.slots[0].texture);disposed=true;vesselInstances?.dispose();foregroundBatches?.dispose();groundShadow?.dispose();performanceClouds?.dispose();aircraftProbe?.dispose();reflections?.dispose();water?.dispose();native?.dispose();soaringClouds.dispose();shoreline.texture.dispose();}
 };
 function applyClouds(){if(!native)return;weatherRevision++;native.setCoverage(state.cover);const layers=calibration.layers.map(l=>({...l}));for(let i=0;i<2;i++){layers[i].altitude=state.base;layers[i].thickness=state.depth;}if(layers[2]){layers[2].altitude=state.highBase;layers[2].densityScale*=state.highCover;}native.cloud.setCloudLayers(layers);native.cloud.parameterUniforms.flightCoverage.value.z=state.highCover;native.cloud.resetHistory();}
 function applySun(){if(!native)return;weatherRevision++;native.sunDirection.copy(sunDirection);native.atmosphere.sunDirectionECEF.value.copy(sunDirection);Object.assign(native.daylight,lookDaylight(sunDirection,look));const d=native.daylight,lights=native.worldLights,trial=daylightLightingTrial(d.palette,!!state.daylightTrial);d.sunIntensity*=trial.sun;d.skyIntensity*=trial.sky;d.environmentIntensity*=trial.environment;d.exposure*=trial.exposure;scene.environmentIntensity=aircraftScene.environmentIntensity=d.environmentIntensity;
  native.worldSun.color.copy(d.sunColour);native.worldSun.intensity=d.sunIntensity*(1-.77*T.MathUtils.smoothstep(state.cover,.48,1));
  const hemi=lights.find(l=>l.isHemisphereLight),ambient=lights.find(l=>l.isAmbientLight),fill=lights.filter(l=>l.isDirectionalLight)[1];hemi.color.copy(d.palette.upper).lerp(new T.Color(0xcce8f8),.43*d.palette.daylight);hemi.intensity=d.skyIntensity;hemi.groundColor.setHex(0x4f5944).multiplyScalar(.4+.6*d.palette.daylight);ambient.color.copy(d.palette.ambient);ambient.intensity=d.ambientIntensity;fill.color.copy(d.palette.fill);fill.intensity=d.fillIntensity;
  scene.fog.color.copy(d.palette.horizon);native.cloud.parameterUniforms.flightHorizon.value.copy(d.palette.horizon);native.skyControls.forEach(update=>update(d.palette));native.cloud.resetHistory();dirtyEnvironment=true;
 }
 api.ready=(async()=>{
  await renderer.init();renderer.setClearColor(0,0);native=await createGpuWeather(renderer,scene,camera,aircraftScene,aircraftCamera,{site,hour,look,soaringWeather:soaringClouds.adjust});
  native.cloud.parameterUniforms.flightSoaringWeather=soaringClouds.adjust;
  for(const light of native.aircraftLighting.lights){light.intensity=0;light.castShadow=false;aircraftScene.remove(light);if(light.target)aircraftScene.remove(light.target);}
  native.sunDirection.copy(sunDirection);renderer.port.environment=native.environment;
  let geo;
  if(params.get('location')==='molde'){geo=await loadMoldeGeography();if(options.coast){geo.opticsBounds={...geo.bounds};geo.coast=options.coast;geo.bounds={minX:-150000,minZ:-150000,maxX:150000,maxZ:150000};geo.sea=float(1);}}else{
   const polygons=site.waterPolygons||(site.waterPolygon?[site.waterPolygon]:null),b=shoreline.bounds;
   const lake=polygons?createLakeSurface(polygons,b):null,bounds=lake?.bounds??{minX:-150000,minZ:-150000,maxX:150000,maxZ:150000},surfaceGeometry=lake?.geometry??null;
   const waterMask=lake?waterShorelineTexture(shoreline.texture):shoreline.texture;
   geo={height:(x,z)=>height(x,z)??0,sea:float(1),coastTexture:waterMask,shallowTexture:waterMask,bounds,opticsBounds:lake?bounds:null,waterElevationM:site.waterElevationM??0,surfaceGeometry};
  }
  water=createFjordWater(scene,geo,native.sunDirection,renderer.port,native.skyCube.texture,site);water.setMode('video');if(geo.surfaceGeometry)water.setDisplacement(false);reflections=attachCloudReflections(renderer,water,native);
  if(foreground)api.setForegroundObject(foreground);applySun();applyClouds();
  if(diagnostic){renderer.shadowMap.enabled=false;native.cloud.enabled=false;water.setReflection(false);const panel=document.createElement('fieldset');panel.id='render-diagnostics';panel.style.cssText='position:fixed;right:12px;top:12px;z-index:100000;background:#142534ee;color:white;padding:14px;font:13px system-ui';panel.innerHTML='<legend>Rendering isolation — not an acceptance run</legend>';for(const [key,label] of Object.entries({planar:'Planar reflection capture',probe:'Aircraft cube capture',shadows:'Shadow rendering',clouds:'Volumetric clouds'})){const row=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.onchange=()=>{renderFeatures[key]=input.checked;weatherRevision++;if(key==='planar')water.setReflection(input.checked);if(key==='shadows')renderer.shadowMap.enabled=input.checked;if(key==='clouds')native.cloud.enabled=input.checked;};row.style.display='block';row.append(input,' '+label);panel.append(row);}document.body.append(panel);}
  return true;
 })();
 return api;
}
