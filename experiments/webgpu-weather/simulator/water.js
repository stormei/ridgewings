import {attachCoastUniforms} from '../../../src/scenery/water/gameplay-coast-mask.js';
import {createSpectralGlitterField} from '../molde/spectral-glitter.js';
import {applySunFacets} from '../molde/sun-facets.js';
import {applyReflectionBlend} from '../molde/reflection-blend.js';
import {applyShallowOptics} from '../molde/shore-field.js';
import {applySummerFjord} from '../molde/fjord-scale.js';
import {createWaterCrests} from '../molde/water-crests.js';
import {VIDEO_WATER_TUNING,VIDEO_WATER_CLOSEUP_TUNING,VIDEO_WATER_V1_TUNING,applyVideoWaterOptics} from '../molde/video-water.js';
import {createWaterCaptureVisibility} from '../molde/water-capture.js';
import {WaterSystem} from '../../../src/scenery/water/WaterSystem.ts';
import {GAMEPLAY_REFLECTION_QUALITY} from '../../../src/scenery/water/reflection-quality.js';
import * as T from 'three/webgpu';
import {reflector} from 'three/tsl';
import {createShowcaseFjord} from '../../../src/showcase/showcase-fjord.js';
import {SITE as DEFAULT_SITE} from './geography.js';

// Preserve the production Standard water shader, not a simplified analytic
// substitute. Its authored packets, lost variance, wind lanes, BRDF and dense
// reflection filtering are translated by the same material port as the Arcus.
export function createFjordWater(scene,geo,sunDirection,port,environment,site=DEFAULT_SITE){
 const SITE=site;
 const shortWaves=createSpectralGlitterField();
 const glitterStrength={value:1},sunModel={value:1},sunWind={value:7*.514444};
 const crests=createWaterCrests(geo.bounds,(geo.waterElevationM??0)-SITE.elevationM+.04);
 const template=createShowcaseFjord(new T.Scene(),geo.height,new Promise(()=>{}),()=>{},()=>null,{gameplayShading:true,reflectionSize:GAMEPLAY_REFLECTION_QUALITY.terrainSize});
 const captureCamera=new T.PerspectiveCamera(),terrainReflection={value:new T.Texture()};
 const source=template.mesh.material,reflection=reflector({resolutionScale:.35,generateMipmaps:false,bounces:false,depth:true});
 const captured={uniforms:{},vertexShader:'void main() {}',fragmentShader:'void main() {}'};source.onBeforeCompile(captured);
 reflection.reflector._updateResolution=target=>target.setSize(GAMEPLAY_REFLECTION_QUALITY.terrainSize,GAMEPLAY_REFLECTION_QUALITY.terrainSize);
 const original=source.onBeforeCompile;
 source.onBeforeCompile=function(shader){original(shader);
  shader.uniforms.fjordMask={value:geo.coastTexture};
  // World-registered north-at-top shoreline UV, independent of plane rotation.
  shader.vertexShader=shader.vertexShader.replace('fjordUv=uv;','fjordUv=vec2(uv.x,1.-uv.y);');
  shader.uniforms.fjordReflection={get value(){return reflection.value;}};
  shader.uniforms.fjordDepth={get value(){return reflection.getDepthNode().value;}};shader.uniforms.fjordTerrainReflection={get value(){return terrainReflection.value;}};shader.uniforms.fjordSeparatedReflection={get value(){return reflectionsEnabled&&currentMode!=='standard'?1:0;}};
  shader.fragmentShader=shader.fragmentShader.replace('vec2 projectedSlope=vec2(slopeView.x,-slopeView.y);','vec2 projectedSlope=vec2(slopeView.x,slopeView.y);');
 };
 source.envMap=environment;source.envMapIntensity=1.25;const system=new WaterSystem(source,sunDirection);const spectralCompile=source.onBeforeCompile;source.onBeforeCompile=function(shader){spectralCompile.call(source,shader);if(currentMode.startsWith('video'))applyVideoWaterOptics(shader,currentMode==='video-v1',currentMode==='video');if(currentMode==='video'){applySummerFjord(shader);applyShallowOptics(shader,geo.shallowTexture);shader.uniforms.fjordSunModel=sunModel;shader.uniforms.fjordSunWind=sunWind;applySunFacets(shader,glitterStrength,shortWaves);}if(currentMode==='video'||currentMode==='video-before'){shader.uniforms.crestMask={value:geo.coastTexture};crests.apply(shader);}if(currentMode==='video')applyReflectionBlend(shader);
 if(geo.opticsBounds){
  const o=geo.opticsBounds;
  shader.uniforms.fullOpticsBounds={value:new T.Vector4(o.minX,o.minZ,o.maxX,o.maxZ)};
  shader.vertexShader='uniform vec4 fullOpticsBounds;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace(/fjordUv=[^;]+;/g,'fjordUv=((modelMatrix*vec4(transformed,1.)).xz-fullOpticsBounds.xy)/(fullOpticsBounds.zw-fullOpticsBounds.xy);').replace('vec2 maskUv=(world-crestBounds.xy)/(crestBounds.zw-crestBounds.xy);','vec2 maskUv=(world-fullOpticsBounds.xy)/(fullOpticsBounds.zw-fullOpticsBounds.xy);');
  shader.fragmentShader=shader.fragmentShader.replace('float summerDepth=texture2D(summerShallows,fjordUv).r*64.;','float summerDepth=texture2D(summerShallows,fjordUv).r*64.;if(any(lessThan(fjordUv,vec2(0.)))||any(greaterThan(fjordUv,vec2(1.))))summerDepth=64.;');
 }
 if(geo.coast){attachCoastUniforms(shader,geo.coast);shader.fragmentShader=shader.fragmentShader.replace('float fjordCoverage=texture2D(fjordMask,fjordUv).r;','float coastCoverage=mappedSea(fjordWorld.xz);float fjordCoverage=coastCoverage<0.?1.:coastCoverage;');}
 shader.fragmentShader=shader.fragmentShader.replace('vec4(rwUv*2.-1.,rwCaptureDepth*2.-1.,1.)','vec4(vec2(rwUv.x*2.-1.,1.-rwUv.y*2.),rwCaptureDepth,1.)').replace('rwRayProjection.xy/rwRayProjection.w*.5+.5','rwRayProjection.xy/rwRayProjection.w*vec2(.5,-.5)+.5');};let reflectionsEnabled=true,lastWind=null;let activeMaterial;const materials=new Map(),baselineTuning={...source.userData.waterTuning};const selectMaterial=()=>{system.setMode(currentMode.startsWith('video')?'reference':currentMode);system.setTuning(currentMode==='video'?VIDEO_WATER_TUNING:currentMode==='video-before'?VIDEO_WATER_CLOSEUP_TUNING:currentMode==='video-v1'?VIDEO_WATER_V1_TUNING:baselineTuning);const key=currentMode;if(!materials.has(key)){port.cache.delete(source);const m=port.material(source);m.opacityNode=geo.sea;m.alphaTest=.001;m.depthWrite=true;m.polygonOffset=false;materials.set(key,m);}activeMaterial=materials.get(key);return activeMaterial;};let currentMode='standard';const material=selectMaterial();
 const b=geo.bounds,captureVisible=createWaterCaptureVisibility(b,(geo.waterElevationM??0)-SITE.elevationM+.04),mesh=new T.Mesh(geo.surfaceGeometry??new T.PlaneGeometry(b.maxX-b.minX,b.maxZ-b.minZ),material);mesh.name='WEBGPU_FJORD · production Standard shader';mesh.rotation.x=-Math.PI/2;mesh.position.set(geo.surfaceGeometry?0:(b.minX+b.maxX)/2,(geo.waterElevationM??0)-SITE.elevationM+.04,geo.surfaceGeometry?0:(b.minZ+b.maxZ)/2);mesh.add(reflection.target);scene.add(mesh);
 const flatGeometry=mesh.geometry,crestGeometry=new T.PlaneGeometry(2,2,128,128);let displacementEnabled=true;mesh.frustumCulled=false;const updateGeometry=()=>{const enabled=(currentMode==='video'||currentMode==='video-before')&&displacementEnabled;crests.uniforms.crestEnabled.value=enabled?1:0;mesh.geometry=enabled?crestGeometry:flatGeometry;};
 const matrix=captured.uniforms.fjordMatrix.value,bias=new T.Matrix4().set(.5,0,0,.5,0,-.5,0,.5,0,0,1,0,0,0,0,1);
 return {mesh,template,reflection,terrainReflection,captureVisible(camera){return mesh.visible&&captureVisible(camera);},get reflectionsEnabled(){return reflectionsEnabled;},setMode(mode){currentMode=mode;mesh.material=selectMaterial();updateGeometry();mesh.name='WEBGPU_FJORD · '+currentMode;},get mode(){return currentMode;},setTuning(values){system.setTuning(values);},
  setFineGlitter(value){glitterStrength.value=value?1:0;},
  setSunModel(value){sunModel.value=value?1:0;},
  setCrestReflections(value){crests.uniforms.crestFollow.value=value?1:0;},
  setDisplacement(value){displacementEnabled=!!value;updateGeometry();},
  update(time,knots=7,fromDegrees=260){sunWind.value=knots*.514444;crests.update(time,knots);template.setTime(time);if(knots+':'+fromDegrees!==lastWind){template.setWind(knots,fromDegrees);system.setWeather(knots,fromDegrees);lastWind=knots+':'+fromDegrees;}system.update(time,port.renderer);if(currentMode==='video')shortWaves.update(port.renderer,time);},
  prepareCaptureCamera(camera){crests.setCamera(camera);captureCamera.copy(camera,false);captureCamera.projectionMatrix.elements[0]/=1.18;captureCamera.projectionMatrix.elements[5]/=1.18;captureCamera.projectionMatrixInverse.copy(captureCamera.projectionMatrix).invert();return captureCamera;},
  updateProjection(){const virtual=reflection.reflector.getVirtualCamera(captureCamera);virtual.getWorldDirection(crests.uniforms.crestCaptureForward.value);matrix.copy(bias).multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse).multiply(mesh.matrixWorld);const vp=captured.uniforms.fjordReflectionVP?.value;if(vp){vp.copy(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);captured.uniforms.fjordReflectionInverseVP.value.copy(vp).invert();}},
  setReflection(value){reflectionsEnabled=!!value;captured.uniforms.fjordViewerProjection.value=!!value;},
  dispose(){shortWaves.dispose();system.dispose();for(const m of materials.values())m.dispose();template.dispose();reflection.dispose();material.dispose();flatGeometry.dispose();crestGeometry.dispose();geo.shallowTexture.dispose();}
 };
}
