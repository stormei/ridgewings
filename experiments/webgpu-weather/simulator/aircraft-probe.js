import {freezeCompletedShadows,resizeCubeTarget} from './capture-state.js';
import * as T from 'three/webgpu';
import {context,texture,vec4} from 'three/tsl';
import {AtmosphereContext} from '@takram/three-atmosphere/webgpu';
import {clouds} from '../fork-src/webgpu/index.ts';
import {matchWeatherParameters} from '../molde/weather-reference.js';

// The full simulator's six-face aircraft probe keeps terrain, volumetric
// clouds and HDR history on the same native device as the main view.
export function createAircraftWeatherProbe(renderer,weather){
 const camera=new T.PerspectiveCamera(90,1,3,45000),atmosphere=new AtmosphereContext(weather.atmosphere.parameters,weather.atmosphere.lutNode);
 atmosphere.camera=camera;atmosphere.constrainCamera=false;atmosphere.matrixWorldToECEF.value.copy(weather.atmosphere.matrixWorldToECEF.value);atmosphere.matrixECEFToWorld.onRenderUpdate((_,{value})=>value.copy(atmosphere.matrixWorldToECEF.value).invert());
 const probeContext=context({...renderer.contextNode.value,getAtmosphere:()=>atmosphere});
 const target=new T.RenderTarget(128,128,{type:T.HalfFloatType,depthBuffer:true});target.depthTexture=new T.DepthTexture(128,128,T.UnsignedIntType);
 const base=texture(target.texture),depth=texture(target.depthTexture),cloud=clouds(depth,{shadows:{enabled:false}});
 cloud.qualityPreset='low';cloud.renderSize=new T.Vector2(128,128);cloud.resolutionScale=1;cloud.temporalUpscale=false;cloud.lightShafts=false;cloud.haze=false;cloud.turbulence=false;cloud.bsm=false;
 for(const key of ['localWeatherTexture','shapeTexture','shapeDetailTexture','turbulenceTexture','stbnTexture'])cloud[key]=weather.cloud[key];
 matchWeatherParameters(cloud);cloud.parameterUniforms.flightSoaringWeather=weather.cloud.parameterUniforms.flightSoaringWeather;
 cloud.marchNode.minStepSize.value=60;cloud.marchNode.maxStepSize.value=240;cloud.marchNode.maxRayDistance.value=25000;cloud.marchNode.maxIterationCount.value=160;cloud.marchNode.perspectiveStepScale.value=1.012;
 const composite=new T.NodeMaterial();composite.fragmentNode=vec4(base.rgb.mul(cloud.a.oneMinus()).add(cloud.rgb.mul(10)),1);composite.toneMapped=false;composite.depthTest=false;composite.depthWrite=false;
 const quad=new T.QuadMesh(composite),history=new T.CubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),staging=new T.CubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:false});
 let hasCapture=false,pending=null;
 function copyCube(source,destination){renderer.initRenderTarget(destination);const size=source.width;renderer.copyTextureToTexture(source.texture,destination.texture,new T.Box3(new T.Vector3(0,0,0),new T.Vector3(size,size,6)));destination.texture.needsPMREMUpdate=true;}
 function advance(){
  if(!pending)return false;
  const job=pending,face=job.face,start=performance.now(),previousTarget=renderer.getRenderTarget(),previousFace=renderer.getActiveCubeFace(),previousMip=renderer.getActiveMipmapLevel(),previousContext=renderer.contextNode,previousMrt=renderer.getMRT(),restoreShadows=freezeCompletedShadows(job.scene);
  try{
   renderer.setMRT(null);renderer.contextNode=probeContext;camera.copy(job.views[face],false);camera.updateMatrixWorld(true);
   renderer.setRenderTarget(target);renderer.render(job.scene,camera);
   renderer.setRenderTarget(staging,face);quad.render(renderer);job.times.push(performance.now()-start);job.face++;
   if(job.face===6){copyCube(staging,job.cube.renderTarget);hasCapture=true;pending=null;renderer.domElement.dataset.aircraftProbeProfile=JSON.stringify({faces:job.times,cpuSubmitMs:job.times.reduce((sum,n)=>sum+n,0),latencyMs:performance.now()-job.started,progressive:!job.initial,complete:true});}
   return true;
  }finally{restoreShadows();renderer.setRenderTarget(previousTarget,previousFace,previousMip);renderer.setMRT(previousMrt);renderer.contextNode=previousContext;}
 }
 return {advance,capture(scene,cube){
  if(pending)return hasCapture?history.texture:null;
  resizeCubeTarget(history,cube.renderTarget.width);resizeCubeTarget(staging,cube.renderTarget.width);
  const before=hasCapture?history.texture:null;if(hasCapture)copyCube(cube.renderTarget,history);
  atmosphere.sunDirectionECEF.value.copy(weather.sunDirection);
  if(cube.coordinateSystem!==renderer.coordinateSystem){cube.coordinateSystem=renderer.coordinateSystem;cube.updateCoordinateSystem();}cube.updateMatrixWorld(true);
  const views=cube.children.map(source=>{source.updateMatrixWorld(true);const view=new T.PerspectiveCamera();view.copy(source,false);source.getWorldPosition(view.position);source.getWorldQuaternion(view.quaternion);view.updateMatrixWorld(true);return view;});
  for(const key of ['localWeatherOffset','shapeOffset','shapeDetailOffset'])cloud[key].copy(weather.cloud[key]);cloud.cloudLayers.copy(weather.cloud.cloudLayers);cloud.coverage=weather.cloud.coverage;cloud.parameterUniforms.flightCoverage.value.copy(weather.cloud.parameterUniforms.flightCoverage.value);cloud.parameterUniforms.flightHorizon.value.copy(weather.cloud.parameterUniforms.flightHorizon.value);cloud.enabled=weather.cloud.enabled;
  pending={scene,cube,views,face:0,times:[],started:performance.now(),initial:!hasCapture};
  // The initial environment is completed during loading. Later captures do one
  // identical-resolution face per frame and publish all six together, keeping
  // the public cubemap coherent and the existing canopy blend intact.
  if(!hasCapture)while(pending)advance();else advance();
  return before;
 },dispose(){pending=null;target.dispose();history.dispose();staging.dispose();cloud.dispose();composite.dispose();}};
}
