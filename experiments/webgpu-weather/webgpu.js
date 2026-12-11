import {assignUniform} from './calibration.js';
import * as T from 'three/webgpu';
import {context,pass,vec4,vec3,mix,smoothstep,screenUV,toneMapping,uniform} from 'three/tsl';
import {AtmosphereContext,AtmosphereParameters,aerialPerspective} from '@takram/three-atmosphere/webgpu';
import {DataTextureLoader,parseUint8Array,STBNLoader} from '@takram/three-geospatial';
import {clouds,configurePlaceholder2DTexture,configurePlaceholder3DTexture,configurePlaceholderSTBNTexture} from './fork-src/webgpu/index.ts';
import weatherUrl from './node_modules/@yong_three/three-clouds/assets/local_weather.png?url';
import shapeUrl from './node_modules/@yong_three/three-clouds/assets/shape.bin?url';
import detailUrl from './node_modules/@yong_three/three-clouds/assets/shape_detail.bin?url';
import turbulenceUrl from './node_modules/@yong_three/three-clouds/assets/turbulence.png?url';
import stbnUrl from '../../public/assets/stbn.bin?url';
import {fixture,harness,reportError,sunDirection} from './shared.js';
try{
 if(!navigator.gpu)throw new Error('WebGPU is unavailable in this browser. Open this lab in a WebGPU-capable browser; there is deliberately no silent WebGL fallback.');
 const adapter=await navigator.gpu.requestAdapter();if(!adapter)throw new Error('No WebGPU adapter available.');if(adapter.limits.maxSampledTexturesPerShaderStage<32)throw new Error('This fork requires 32 sampled textures per shader stage; this GPU does not expose that limit.');
 const renderer=new T.WebGPURenderer({antialias:true,forceWebGL:false,requiredLimits:{maxSampledTexturesPerShaderStage:32},trackTimestamp:true});renderer.setPixelRatio(1);renderer.setSize(960,540,false);await renderer.init();
 if(!renderer.backend.isWebGPUBackend)throw new Error('Renderer selected WebGL fallback. WebGPU comparison stopped.');
 document.body.append(renderer.domElement);renderer.highPrecision=true;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,1,500000);camera.position.set(0,700,0);camera.updateMatrixWorld();
 const atmosphereParameters=new AtmosphereParameters();atmosphereParameters.groundAlbedo.setScalar(.1);
 const atmosphere=new AtmosphereContext(atmosphereParameters);atmosphere.camera=camera;atmosphere.matrixWorldToECEF.value.makeTranslation(0,6378137,0);
 // The library assumes an orthogonal (rotation-only) frame and transposes it.
 // This lab uses a translated local frame; cloud history needs the full inverse.
 atmosphere.matrixECEFToWorld.onRenderUpdate((_,{value})=>value.copy(atmosphere.matrixWorldToECEF.value).invert());renderer.contextNode=context({...renderer.contextNode.value,getAtmosphere:()=>atmosphere});
 scene.fog=new T.FogExp2(0xa9cbe2,1.7/95000);
 const terrain=fixture(T,scene),sun=new T.DirectionalLight(0xfff9ec,1.9),hemi=new T.HemisphereLight(0xcce8f8,0x4f5944,.67);scene.add(sun,hemi);
 const scenePass=pass(scene,camera,{samples:0}),color=scenePass.getTextureNode('output'),depth=scenePass.getTextureNode('depth'),cloud=clouds(depth);
 const volume=async(url,size)=>configurePlaceholder3DTexture(await new DataTextureLoader(T.Data3DTexture,parseUint8Array,{width:size,height:size,depth:size,format:T.RedFormat}).loadAsync(url));
 const textures=await Promise.all([new T.TextureLoader().loadAsync(weatherUrl),volume(shapeUrl,128),volume(detailUrl,32),new T.TextureLoader().loadAsync(turbulenceUrl),new STBNLoader().loadAsync(stbnUrl)]);
 cloud.localWeatherTexture=configurePlaceholder2DTexture(textures[0]);cloud.shapeTexture=textures[1];cloud.shapeDetailTexture=textures[2];cloud.turbulenceTexture=configurePlaceholder2DTexture(textures[3]);cloud.stbnTexture=configurePlaceholderSTBNTexture(textures[4]);
 cloud.setCloudLayers([{channel:'r',altitude:1375,height:825,densityScale:.2,shadow:true},{height:0},{height:0},{height:0}]);cloud.localWeatherVelocity.set(0,0);cloud.shapeVelocity.set(0,0,0);cloud.shapeDetailVelocity.set(0,0,0);
 const aerial=aerialPerspective(color,depth),shadowLength=cloud.getShadowLengthNode();aerial.shadowLengthNode=shadowLength;if(aerial.skyNode)aerial.skyNode.shadowLengthNode=shadowLength;
 // Match Flightline's scene-linear radiance conversion before one AgX output.
 const horizon=uniform(new T.Color(0xa9cbe2)),warm=uniform(new T.Color(0xd58a62)),golden=uniform(0),sunUniform=uniform(new T.Vector3(...sunDirection(14)));
 const viewRay=uniform(camera.projectionMatrixInverse).mul(vec4(screenUV.x.mul(2).sub(1),screenUV.y.mul(-2).add(1),0,1)).xyz;
 const direction=uniform(camera.matrixWorld).mul(vec4(viewRay,0)).xyz.normalize();
 const sunward=direction.xz.normalize().dot(sunUniform.xz.normalize()).max(0);
 const horizonTint=mix(horizon,warm,golden.mul(.58).mul(sunward.pow(3)));
 const horizonBand=smoothstep(0,.085,direction.y.abs()).oneMinus();
 aerial.skyNode.showSun=false;aerial.skyNode.showMoon=false;aerial.skyNode.showStars=false;
 const skyColor=mix(aerial.skyNode.mul(10),horizonTint,horizonBand);
 // Geometry is already lit and fogged in scenePass, as in the current renderer.
 const background=depth.greaterThanEqual(1).select(skyColor,color.rgb);
 const composite=vec4(background.mul(cloud.a.oneMinus()).add(cloud.rgb.mul(10)),1),exposure=uniform(1.035),pipeline=new T.RenderPipeline(renderer,toneMapping(T.AgXToneMapping,exposure,composite));
 const calibratedLights=[];scene.remove(sun,hemi);
 function calibrate(c){
  for(const [key,value] of Object.entries(c.parameters))assignUniform(cloud.parameterUniforms[key],value);
  cloud.coverage=c.coverage;cloud.setCloudLayers(c.layers);
  for(const [key,value] of Object.entries(c.properties)){if(cloud.marchNode[key]?.isNode)assignUniform(cloud.marchNode[key],value);else if(key in cloud.marchNode)cloud.marchNode[key]=value;}
  for(const [key,value] of Object.entries(c.march)){if(cloud.marchNode[key]?.isNode)assignUniform(cloud.marchNode[key],value);else if(key in cloud.marchNode)cloud.marchNode[key]=value;}
  for(const key of ['shapeDetail','turbulence','lightShafts','haze'])cloud[key]=c.features[key];
  cloud.marchNode.accurateSunSkyLight=c.features.accurateSunSkyLight;cloud.marchNode.accuratePhaseFunction=c.features.accuratePhaseFunction;
  for(const [key,value] of Object.entries(c.shadow)){
   if(key==='mapSize')cloud.shadowNode.shadowMaps.mapSize.fromArray(value);
   else if(key==='cascadeCount')cloud.shadowNode.cascadeCount=value;
   else if(cloud.shadowNode[key]?.isNode)assignUniform(cloud.shadowNode[key],value);
   else if(key in cloud.shadowNode.shadowMaps)cloud.shadowNode.shadowMaps[key]=value;
  }
  c.lights.forEach((data,index)=>{
   let light=calibratedLights[index];
   if(!light){light=data.type==='HemisphereLight'?new T.HemisphereLight():data.type==='AmbientLight'?new T.AmbientLight():new T.DirectionalLight();calibratedLights[index]=light;scene.add(light);}
   light.color.fromArray(data.color);light.intensity=data.intensity;light.position.fromArray(data.position);if(data.target&&light.target){light.target.position.fromArray(data.target);scene.add(light.target);}if(data.groundColor)light.groundColor.fromArray(data.groundColor);
  });
  atmosphere.sunDirectionECEF.value.fromArray(c.sun);sunUniform.value.fromArray(c.sun);exposure.value=c.exposure;
  if(c.sky){horizon.value.fromArray(c.sky.horizon);warm.value.fromArray(c.sky.warm);golden.value=c.sky.golden;scene.fog.color.copy(horizon.value);}
  cloud.resetHistory();pipeline.needsUpdate=true;
  document.body.dataset.calibration='matched-v3';matchedConfiguration=c;parent.postMessage({channel:'weather-lab',type:'calibrated',revision:3},'http://127.0.0.1:4185');
 }
 let lastState={},pending=false,frame=0,gpu=null,matchedConfiguration=null;const hasTimer=renderer.hasFeature('timestamp-query');
 harness({id:'gpu',T,renderer,camera,calibrate,configuration:()=>({revision:3,calibration:matchedConfiguration,patches:['local-frame-inverse','top-left-bayer-jitter','direct-only-powder','motion-adaptive-history','depth-jitter-y'],radianceScale:10}),detail:`WebGPU · Three ${T.REVISION} · matched fork 0.1.3 · timestamps ${hasTimer?'available':'unavailable'}`,
 applyState(s){cloud.resolveNode.stabilityEnabled.value=s.stabilize!==false;if(s.stabilize!==lastState.stabilize)cloud.resetHistory();terrain.visible=s.ground;const direction=new T.Vector3(...sunDirection(s.hour)).normalize();atmosphere.sunDirectionECEF.value.copy(direction);sun.position.copy(direction).multiplyScalar(6000);if(s.quality!==lastState.quality){cloud.qualityPreset=s.quality;cloud.haze=false;cloud.lightShafts=s.quality==='high';pipeline.needsUpdate=true;}if(s.temporal!==lastState.temporal){cloud.temporalUpscale=s.temporal;pipeline.needsUpdate=true;cloud.resetHistory();}cloud.resolutionScale=s.scale;if(s.coverage!==lastState.coverage)cloud.coverage=s.coverage;if(s.coverage!==lastState.coverage||s.quality!==lastState.quality)cloud.resetHistory();lastState={...s};},
 render(){pipeline.render();if(hasTimer&&!pending&&frame++%10===0){pending=true;Promise.all([renderer.resolveTimestampsAsync('render'),renderer.resolveTimestampsAsync('compute')]).then(()=>{gpu={graphics:renderer.info.render.timestamp,compute:renderer.info.compute.timestamp,fresh:true};}).catch(()=>{gpu=null;}).finally(()=>pending=false);}},
 gpuSample(){const sample=gpu?{...gpu}:null;if(gpu)gpu.fresh=false;return sample;}});
 window.weatherCloud=cloud;
 if(new URLSearchParams(location.search).has('diagnostic'))setTimeout(async()=>{
 const rt=cloud.marchNode.renderTarget,values=await renderer.readRenderTargetPixelsAsync(rt,Math.floor(rt.width/2),Math.floor(rt.height/3),2,2,1);
 const debug={frame:cloud.frame,march:[rt.width,rt.height],resolve:[cloud.resolveNode.resolveRT.width,cloud.resolveNode.resolveRT.height],clear:cloud.resolveNode.needsClearHistory,jitter:cloud.marchNode.temporalJitter.value.toArray(),velocity:[...values].map(T.DataUtils.fromHalfFloat)};
 document.body.dataset.diagnostic=JSON.stringify(debug);
 },3000);
}catch(error){reportError(error);}
