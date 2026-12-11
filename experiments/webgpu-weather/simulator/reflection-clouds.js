import {freezeCompletedShadows} from './capture-state.js';
import {createReflectionCache} from '../molde/reflection-cache.js';
import {matchWeatherParameters} from '../molde/weather-reference.js';
import {GAMEPLAY_REFLECTION_QUALITY} from '../../../src/scenery/water/reflection-quality.js';
import * as T from 'three/webgpu';
import {context,texture,vec4} from 'three/tsl';
import {AtmosphereContext} from '@takram/three-atmosphere/webgpu';
import {clouds} from '../fork-src/webgpu/index.ts';

// Composite a second cloud view over the native planar capture.
// Render explicitly before the world pass: nesting it in PassNode updates leaves
// captures stale. Clouds use a normal projection; oblique depth is only a sky mask.
// All passes stay on the same WebGPU device; no canvas copies or WebGL renderer.
export function attachCloudReflections(renderer,water,weather){
 const base=water.reflection.reflector,nativeUpdate=base.updateBefore.bind(base);
 const color=texture(new T.Texture()),depth=texture(new T.DepthTexture());
 const reflectionAtmosphere=new AtmosphereContext(weather.atmosphere.parameters,weather.atmosphere.lutNode);
 reflectionAtmosphere.matrixWorldToECEF.value.copy(weather.atmosphere.matrixWorldToECEF.value);
 reflectionAtmosphere.matrixECEFToWorld.onRenderUpdate((_,{value})=>value.copy(reflectionAtmosphere.matrixWorldToECEF.value).invert());
 reflectionAtmosphere.sunDirectionECEF.value.copy(weather.sunDirection);reflectionAtmosphere.constrainCamera=false;
 const reflectionContext=context({...renderer.contextNode.value,getAtmosphere:()=>reflectionAtmosphere});
 const cloudCamera=new T.PerspectiveCamera();reflectionAtmosphere.camera=cloudCamera;
 // The fork scales against the window, not the planar render target.
 const cloud=clouds(null,{shadows:{enabled:false}});cloud.qualityPreset='low';cloud.resolutionScale=.5;cloud.renderSize=new T.Vector2(256,256);cloud.temporalUpscale=false;cloud.resolveNode.stabilityEnabled.value=true;cloud.turbulence=false;cloud.haze=false;cloud.lightShafts=false;cloud.bsm=false;
 cloud.localWeatherTexture=weather.cloud.localWeatherTexture;cloud.shapeTexture=weather.cloud.shapeTexture;cloud.shapeDetailTexture=weather.cloud.shapeDetailTexture;cloud.turbulenceTexture=weather.cloud.turbulenceTexture;cloud.stbnTexture=weather.cloud.stbnTexture;
 cloud.marchNode.skyLightScale.value=.95;cloud.marchNode.groundBounceScale.value=.35;
 matchWeatherParameters(cloud);cloud.parameterUniforms.flightSoaringWeather=weather.cloud.parameterUniforms.flightSoaringWeather;cloud.cloudLayers.copy(weather.cloud.cloudLayers);cloud.marchNode.minStepSize.value=60;cloud.marchNode.maxStepSize.value=240;cloud.marchNode.maxRayDistance.value=25000;cloud.marchNode.maxIterationCount.value=160;cloud.marchNode.perspectiveStepScale.value=1.012;
 const output=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});output.texture.generateMipmaps=true;output.texture.minFilter=T.LinearMipmapLinearFilter;
 const terrainOutput=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});terrainOutput.texture.generateMipmaps=true;terrainOutput.texture.minFilter=T.LinearMipmapLinearFilter;const terrainPipeline=new T.RenderPipeline(renderer,vec4(color.rgb.mul(depth.lessThan(.999999)),depth.lessThan(.999999)));terrainPipeline.outputColorTransform=false;
 const cloudAlpha=depth.greaterThanEqual(.999999).select(cloud.a,0);
 const pipeline=new T.RenderPipeline(renderer,vec4(color.rgb.mul(cloudAlpha.oneMinus()).add(depth.greaterThanEqual(.999999).select(cloud.rgb.mul(10),0)),1));pipeline.outputColorTransform=false;
 const captureCache=createReflectionCache(),cacheEnabled=!new URLSearchParams(location.search).has('reflectionUncached');let rendering=false;
 base.updateBefore=()=>false;
 const update=function(frame,revision,dynamic){
  if(rendering||!water.reflectionsEnabled||!water.captureVisible(frame.camera))return false;
  if(cacheEnabled&&!captureCache.needsCapture(frame.camera.matrixWorld.elements,frame.camera.projectionMatrix.elements,revision,dynamic))return false;
  const restoreShadows=freezeCompletedShadows(frame.scene);let result;try{result=nativeUpdate(frame);}finally{restoreShadows();}if(!base.hasOutput)return result;
  const virtualCamera=base.getVirtualCamera(frame.camera),capture=base.getRenderTarget(virtualCamera);
  cloudCamera.position.copy(virtualCamera.position);cloudCamera.quaternion.copy(virtualCamera.quaternion);cloudCamera.near=frame.camera.near;cloudCamera.far=frame.camera.far;cloudCamera.projectionMatrix.copy(frame.camera.projectionMatrix);cloudCamera.projectionMatrixInverse.copy(frame.camera.projectionMatrixInverse);cloudCamera.updateMatrixWorld();
  reflectionAtmosphere.sunDirectionECEF.value.copy(weather.sunDirection);cloud.enabled=weather.cloud.enabled;cloud.parameterUniforms.flightHorizon.value.copy(weather.cloud.parameterUniforms.flightHorizon.value);for(const key of ['localWeatherOffset','shapeOffset','shapeDetailOffset'])cloud[key].copy(weather.cloud[key]);
  color.value=capture.texture;depth.value=capture.depthTexture;output.setSize(capture.width,capture.height);cloud.cloudLayers.copy(weather.cloud.cloudLayers);cloud.coverage=weather.cloud.coverage;cloud.parameterUniforms.flightCoverage.value.copy(weather.cloud.parameterUniforms.flightCoverage.value);
  const target=renderer.getRenderTarget(),mrt=renderer.getMRT(),rendererContext=renderer.contextNode;
  rendering=true;
  try{
   renderer.contextNode=reflectionContext;renderer.setMRT(null);if(water.mode!=='standard'){terrainOutput.setSize(capture.width,capture.height);renderer.setRenderTarget(terrainOutput);terrainPipeline.render();water.terrainReflection.value=terrainOutput.texture;}renderer.setRenderTarget(output);pipeline.render();
   water.reflection.value=output.texture;
   captureCache.commit(frame.camera.matrixWorld.elements,frame.camera.projectionMatrix.elements,revision);

  }finally{renderer.contextNode=rendererContext;renderer.setRenderTarget(target);renderer.setMRT(mrt);rendering=false;}
  return result;
 };
 return {cloud,cacheStats:captureCache.stats,update:(scene,camera,revision='',dynamic=false)=>update({scene,camera:water.prepareCaptureCamera(camera),renderer,material:water.mesh.material},revision,dynamic),dispose(){base.updateBefore=nativeUpdate;pipeline.dispose();terrainPipeline.dispose();terrainOutput.dispose();cloud.dispose();output.dispose();}};
}
