import {installLateBackground} from './late-background.js';
import {settleCloudView} from './stationary-clouds.js';
import {measureSolarCalibration,luminance} from '../molde/solar-calibration.js';
import {flightSky,lookDaylight,selectedDaylightLook} from './sky-parity.js';
import {nativeCumulusCoverage} from '../../../src/rendering/clouds/cloud-coverage.js';
import {loadReferenceWeather,matchWeatherParameters,calibration} from '../molde/weather-reference.js';
import {createCanopyCompositor} from '../molde/canopy-compositor.js';
import {createArcusLighting} from '../molde/lighting.js';
import * as T from 'three/webgpu';
import {context,pass,uniform,reference,vec4,mix,smoothstep,screenUV,positionWorldDirection} from 'three/tsl';
import {AtmosphereContext,AtmosphereParameters,aerialPerspective,skyBackground} from '@takram/three-atmosphere/webgpu';
import {STBNLoader} from '@takram/three-geospatial';
import {clouds,configurePlaceholderSTBNTexture} from '../fork-src/webgpu/index.ts';
import stbnUrl from '../../../public/assets/stbn.bin?url';
import {SITE as DEFAULT_SITE,solarDirection} from './geography.js';
export async function createGpuWeather(renderer,scene,camera,aircraftScene,aircraftCamera,{site=DEFAULT_SITE,hour=14,look:requestedLook='video',soaringWeather=null}={}){
 const SITE=site;
 const parameters=new AtmosphereParameters();parameters.groundAlbedo.setScalar(.1);
 const atmosphere=new AtmosphereContext(parameters);atmosphere.camera=camera;atmosphere.matrixWorldToECEF.value.makeTranslation(0,6378137+SITE.elevationM,0);atmosphere.matrixECEFToWorld.onRenderUpdate((_,{value})=>value.copy(atmosphere.matrixWorldToECEF.value).invert());
 renderer.contextNode=context({...renderer.contextNode.value,getAtmosphere:()=>atmosphere});
 const look=requestedLook,sceneScale={value:look==='video'?11.8:10},skyControls=[],solarState={includeSun:true,look,controls:skyControls};
 document.documentElement.dataset.daylightLook=look;
 const lowSun=new URLSearchParams(location.search).get('sun')==='low';
 const sunDirection=new T.Vector3(...solarDirection(lowSun?20.5:hour,SITE)).normalize();atmosphere.sunDirectionECEF.value.copy(sunDirection);
 const sun=new T.DirectionalLight();sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);aircraftScene.add(sun,sun.target);const aircraftLighting=createArcusLighting(aircraftScene,sun,sunDirection);
 const worldLights=calibration.lights.map(data=>{const light=data.type==='HemisphereLight'?new T.HemisphereLight():data.type==='AmbientLight'?new T.AmbientLight():new T.DirectionalLight();light.color.fromArray(data.color);light.intensity=data.intensity;light.position.fromArray(data.position);if(data.groundColor)light.groundColor.fromArray(data.groundColor);if(data.target)light.target.position.fromArray(data.target);scene.add(light);if(light.target)scene.add(light.target);return light;});const worldSun=worldLights.find(l=>l.isDirectionalLight);const skyLightColor=worldLights.find(l=>l.isHemisphereLight).color;
 const daylight=lookDaylight(sunDirection,look),hemi=worldLights.find(l=>l.isHemisphereLight),ambient=worldLights.find(l=>l.isAmbientLight),skyFill=worldLights.filter(l=>l.isDirectionalLight)[1];
 worldSun.color.copy(daylight.sunColour);worldSun.intensity=daylight.sunIntensity;worldSun.castShadow=true;worldSun.shadow.autoUpdate=false;worldSun.shadow.mapSize.set(2048,2048);Object.assign(worldSun.shadow.camera,{left:-900,right:900,top:900,bottom:-900,near:100,far:10000});worldSun.shadow.camera.updateProjectionMatrix();worldSun.shadow.bias=-.00008;worldSun.shadow.normalBias=.055;worldSun.shadow.radius=10;worldSun.shadow.intensity=.18;
 hemi.color.copy(daylight.palette.upper).lerp(new T.Color(0xcce8f8),(look==='video'?.43:.55)*daylight.palette.daylight);hemi.groundColor.setHex(0x4f5944).multiplyScalar(.4+.6*daylight.palette.daylight);hemi.intensity=daylight.skyIntensity;
 ambient.color.copy(daylight.palette.ambient);ambient.intensity=daylight.ambientIntensity;skyFill.color.copy(daylight.palette.fill);skyFill.intensity=daylight.fillIntensity;
 sun.color.copy(worldSun.color);sun.intensity=worldSun.intensity;
 scene.fog=new T.FogExp2(daylight.palette.horizon,1.7/95000);
 const worldPass=pass(scene,camera,{samples:0}),color=worldPass.getTextureNode('output'),depth=worldPass.getTextureNode('depth'),cloud=clouds(depth);
 const textures=await loadReferenceWeather();cloud.localWeatherTexture=textures.weather;cloud.shapeTexture=textures.shape;cloud.shapeDetailTexture=textures.detail;cloud.turbulenceTexture=textures.turbulence;cloud.stbnTexture=configurePlaceholderSTBNTexture(await new STBNLoader().loadAsync(stbnUrl));
 cloud.qualityPreset='medium';cloud.resolutionScale=.5;cloud.temporalUpscale=true;cloud.resolveNode.stabilityEnabled.value=true;matchWeatherParameters(cloud);if(soaringWeather)cloud.parameterUniforms.flightSoaringWeather=soaringWeather;cloud.parameterUniforms.flightHorizon.value.copy(daylight.palette.horizon);cloud.shadowNode.temporalJitter=false;
 const cloudCacheStats=settleCloudView(cloud,renderer,camera,{continuous:new URLSearchParams(location.search).has('continuousClouds')});
 const aerial=aerialPerspective(color,depth);aerial.skyNode.showSun=false;aerial.skyNode.showMoon=false;aerial.skyNode.showStars=false;
 const inverseProjection=uniform(camera.projectionMatrixInverse),worldMatrix=uniform(camera.matrixWorld);
 const ray=inverseProjection.mul(vec4(screenUV.x.mul(2).sub(1),screenUV.y.mul(-2).add(1),0,1)).xyz,direction=worldMatrix.mul(vec4(ray,0)).xyz.normalize();
 const horizon=uniform(new T.Color().fromArray(calibration.sky.horizon));const skyColor=flightSky(aerial.skyNode,direction,sunDirection,solarState);
 const background=depth.greaterThanEqual(1).select(skyColor,color.rgb),weatherColor=background.mul(cloud.a.oneMinus()).add(cloud.rgb.mul(reference('value','float',sceneScale)));
 const foreground=pass(aircraftScene,aircraftCamera,{samples:4}),planeColor=foreground.getTextureNode('output');
 const combined=weatherColor.mul(planeColor.a.oneMinus()).add(planeColor.rgb);
 sun.layers.enable(2);const compositor=createCanopyCompositor(renderer,aircraftScene,aircraftCamera,camera,combined,depth,foreground,sunDirection);const pipeline=compositor.pipeline;
 // Native atmospheric sky also supplies the planar water and aircraft IBL captures.
 const reflectionSky=skyBackground();reflectionSky.showSun=false;reflectionSky.showMoon=false;reflectionSky.showStars=false;
 const reflectionColor=flightSky(reflectionSky,positionWorldDirection,sunDirection,{...solarState,includeSun:false});scene.backgroundNode=reflectionColor;const skyFlags=new URLSearchParams(location.search),lateBackground=skyFlags.has('lateSky')||skyFlags.has('compare')?installLateBackground(renderer,worldPass,{enabled:renderer.comparisonDesiredLateSky??skyFlags.has('lateSky')}):null;renderer.lateBackgroundController=lateBackground;
 const envScene=new T.Scene();envScene.backgroundNode=reflectionColor;const generator=new T.PMREMGenerator(renderer),skyCube=new T.CubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),cubeCamera=new T.CubeCamera(.1,100000,skyCube);
 // LUT generation is time-sliced. Await it before capturing the permanent IBL,
 // otherwise the probe bakes the first incomplete atmosphere tables forever.
 // This scene has a fixed atmospheric composition; solar direction is a lookup.
 atmosphere.lutNode.updateBefore=()=>{};
 const probeAtmosphere=new AtmosphereContext(parameters,atmosphere.lutNode);probeAtmosphere.matrixWorldToECEF.value.copy(atmosphere.matrixWorldToECEF.value);probeAtmosphere.sunDirectionECEF.value.copy(sunDirection);probeAtmosphere.matrixECEFToWorld.onRenderUpdate((_,{value})=>value.copy(probeAtmosphere.matrixWorldToECEF.value).invert());
 const previousContext=renderer.contextNode;let environment,solarCalibration;
 try{renderer.contextNode=context({...previousContext.value,getAtmosphere:()=>probeAtmosphere});const lutScene=new T.Scene();lutScene.backgroundNode=reflectionSky;await renderer.compileAsync(lutScene,cubeCamera.children[0]);await atmosphere.lutNode.updateTextures(renderer);
 const anchorLight=calibration.lights.find(l=>l.type==='DirectionalLight');const anchor=luminance(anchorLight.color.map(v=>v*anchorLight.intensity));
 solarCalibration=await measureSolarCalibration(renderer,[new T.Vector3(...solarDirection(14,SITE)),sunDirection],anchor);// Preserve the established display sky/cloud brightness and horizon palette.
 // The direct-irradiance LUT scale is not a replacement for that artistic sky match.
 sceneScale.value=look==='video'?11.8:10;
 environment=generator.fromScene(envScene,.035,.1,100000);cubeCamera.update(renderer,envScene);}finally{renderer.contextNode=previousContext;}
 scene.environment=environment.texture;scene.environmentIntensity=daylight.environmentIntensity;aircraftScene.environment=environment.texture;aircraftScene.environmentIntensity=daylight.environmentIntensity;

 const baseSunIntensity=daylight.sunIntensity,baseSolar=new T.Vector3(worldSun.color.r,worldSun.color.g,worldSun.color.b).multiplyScalar(baseSunIntensity);
 worldSun.color.setRGB(baseSolar.x/Math.max(1e-8,baseSunIntensity),baseSolar.y/Math.max(1e-8,baseSunIntensity),baseSolar.z/Math.max(1e-8,baseSunIntensity));worldSun.intensity=baseSunIntensity;sun.color.copy(worldSun.color);sun.intensity=baseSunIntensity;
 document.documentElement.dataset.solarCalibration=JSON.stringify({...solarCalibration,environmentContainsSolarDisk:false,lightingReference:look==='video'?'Bright fjord visual reference at video 19:10':'WebGL sky palette and daylight response',appliedIrradiance:baseSolar.toArray(),cloudAttenuation:1,units:'LUT irradiance is diagnostic; applied irradiance uses the selected daylight look'});
 let coverage=.32;let eyeExposure=1;function update(origin,arcus,view){const cockpit=view==='front'||view==='rear',forward=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion),attention=cockpit?T.MathUtils.clamp((forward.y+.16)/.72,0,1):.7,target=cockpit?T.MathUtils.lerp(1.075,1.035,attention):1;eyeExposure=T.MathUtils.lerp(eyeExposure,target,.04);renderer.toneMappingExposure=daylight.exposure*eyeExposure;if(arcus)aircraftLighting.update(arcus,camera,view,{skyLightColor,clearSunIntensity:baseSunIntensity,sunColor:worldSun.color,cover:coverage});for(let i=0;i<worldLights.length;i++){const light=worldLights[i],data=calibration.lights[i];if(!light.isDirectionalLight)continue;const d=light===worldSun?sunDirection:new T.Vector3(-sunDirection.x,.62,-sunDirection.z).normalize();light.position.copy(origin).addScaledVector(d,6000);light.target.position.copy(origin);}}
 return {pipeline,worldSun,solarCalibration,cloudCacheStats,daylight,worldLights,skyControls,refreshEnvironment(){const previous=renderer.contextNode;try{probeAtmosphere.sunDirectionECEF.value.copy(sunDirection);renderer.contextNode=context({...previous.value,getAtmosphere:()=>probeAtmosphere});generator.fromScene(envScene,.035,.1,100000,{renderTarget:environment});cubeCamera.update(renderer,envScene);}finally{renderer.contextNode=previous;}},transmission:compositor.transmission,cloud,atmosphere,skyCube,aircraftLighting,environment:environment.texture,sunDirection,update,setCoverage(value){coverage=value;const deck=T.MathUtils.smoothstep(value,.48,1),direct=1-.77*deck;worldSun.intensity=daylight.sunIntensity*direct;document.documentElement.dataset.solarCalibration=JSON.stringify({...solarCalibration,environmentContainsSolarDisk:false,lightingReference:look==='video'?'Bright fjord visual reference at video 19:10':'WebGL sky palette and daylight response',appliedIrradiance:baseSolar.toArray(),cloudAttenuation:direct,activeIrradiance:baseSolar.clone().multiplyScalar(direct).toArray(),units:'Applied direct light uses selected daylight look'});worldLights.find(l=>l.isHemisphereLight).intensity=daylight.skyIntensity*(1+.27*(1-direct));cloud.setCloudLayers(calibration.layers.map(l=>({...l,densityScale:l.densityScale*T.MathUtils.smoothstep(value,0,.06)})));cloud.coverage=Math.pow(value,1.2);const channelCoverage=nativeCumulusCoverage(value);cloud.parameterUniforms.flightCoverage.value.set(channelCoverage,channelCoverage,0,0);cloud.resetHistory();},dispose(){lateBackground?.dispose();if(renderer.lateBackgroundController===lateBackground)renderer.lateBackgroundController=null;compositor.dispose();skyCube.dispose();cloud.dispose();atmosphere.dispose();environment.dispose();generator.dispose();}};
}
