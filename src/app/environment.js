import {createSummerFjordController} from '../scenery/water/summer/controller.js';
import {skipUnusedClearSkyShadowLength,skipUnusedShadowLengthResolve} from '../rendering/clouds/cloud-unused-shadow-length.js';
import {copyHdrColor} from '../rendering/hdr-color-copy.js';
import {createAircraftShadowReceivers} from '../aircraft/aircraft-shadow-receiver.js';
import {webglPassProfiler} from '../rendering/webgl-pass-profiler.js';
import {withFrameMatrices} from '../rendering/scene-frame-matrices.js';
import {applyBjorliCloudBudget} from '../scenery/bjorli/bjorli-cloud-budget.js';
import {hasVisibleForeground,renderSceneryPass} from '../rendering/foreground-composite-policy.js';
import {bindForegroundAuthoredTransmission} from '../aircraft/powered/authored-transmission.js';
import * as THREE from 'three';
import {injectConditionCoverage,applyConditionCloudLayers} from '../rendering/clouds/condition-clouds.js';
import {nativeCumulusCoverage} from '../rendering/clouds/cloud-coverage.js';
import {varyCloudDistribution,varyCloudClusters} from '../rendering/clouds/cloud-distribution.js';
import {installCloudInspection} from '../rendering/clouds/cloud-inspection.js';
import {createShowcaseFjord} from '../showcase/showcase-fjord.js';
import {WaterSystem} from '../scenery/water/WaterSystem.ts';
import {installReflectionDiagnostic,reflectionDiagnosticPanel} from '../scenery/water/reflection-diagnostic.js';
import {GAMEPLAY_REFLECTION_QUALITY} from '../scenery/water/reflection-quality.js';
import {createSkyDetailControl} from '../scenery/water/sky-detail-control.js';
import {aircraftWeather} from '../aircraft/aircraft-weather.js';
import {createAircraftCloudProbe} from '../aircraft/aircraft-cloud-probe.js';
import {stabilizeCloudCoordinates,alignCloudCameraHeight} from '../showcase/showcase-cloud-coordinates.js';
import {addShowcaseCloudCorridor} from '../showcase/showcase-cloud-corridor.js';
import {createGameplayCloudBudget,gameplayCloudResolution} from '../rendering/clouds/gameplay-cloud-budget.js';
import {skyPalette,horizonColour,directionalHorizonGLSL} from '../rendering/clouds/sky-colour.js';
import {daylightLightingTrial} from '../rendering/daylight-lighting-trial.js';
import {blendShowcaseCloudHorizon,SHOWCASE_CLOUD_RANGE} from '../showcase/showcase-cloud-horizon.js';
import {blendGameplayCloudHorizon,blendNativeCloudAtmosphere} from '../rendering/clouds/gameplay-cloud-horizon.js';
import {installScatteringSky,cloudDaylight,shadeCloudVolume} from '../atmosphere/flight-atmosphere.js';
import {createSunGlare,solarRadianceGLSL} from '../rendering/clouds/sun-glare.js';
import {stabilizeCloudWeather,stabilizeFlightClouds} from '../rendering/clouds/cloud-near-detail.js';
import {applyGameplayCloudProfile} from '../rendering/clouds/gameplay-cloud-profile.js';
import {createThermalCloudField} from '../rendering/clouds/thermal-cloud-field.js';
import {createAircraftGroundShadow,groundShadowSettings} from '../aircraft/aircraft-ground-shadow.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer, EffectPass, RenderPass } from 'postprocessing';
import { AtmosphereParameters, PrecomputedTexturesGenerator } from '@takram/three-atmosphere';
import { CloudShape, CloudShapeDetail, CloudsEffect, LocalWeather, Turbulence } from '@takram/three-clouds';

function cloudTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),image=ctx.createImageData(256,256),data=image.data;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){const nx=(x-128)/128,ny=(y-128)/128,r=Math.sqrt(nx*nx+ny*ny),noise=Math.sin(nx*13.7+Math.sin(ny*8.1))*.07+Math.sin(ny*19.3-nx*4.2)*.045+Math.sin((nx+ny)*31.1)*.025,density=THREE.MathUtils.smoothstep(1-r+noise,.02,.72),soft=density*density*(3-2*density),o=(y*256+x)*4,light=218+Math.round((1-ny)*14);data[o]=light;data[o+1]=light+4;data[o+2]=Math.min(255,light+8);data[o+3]=Math.round(soft*255)}
  ctx.putImageData(image,0,0);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;return texture;
}

function weatherNoiseTexture(){
  const low=document.createElement('canvas');low.width=low.height=32;const lowCtx=low.getContext('2d'),pixels=lowCtx.createImageData(32,32);let seed=91473;
  for(let i=0;i<pixels.data.length;i+=4){seed=Math.imul(seed,1664525)+1013904223>>>0;const value=65+(seed>>>24)*.72;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;pixels.data[i+3]=255}lowCtx.putImageData(pixels,0,0);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(low,0,0,256,256);
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;return texture;
}

// Bake a small signed-distance-like texture from the exact mapped shoreline.
// This lets the water shader reproduce the lighter, greener shallows visible in
// Norwegian lakes without drawing a second shoreline mesh or reintroducing the
// terrain/water z-fighting that the vector lake fixed.
function shorelineDistanceTexture(polygons){
  if(!polygons?.length){const texture=new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);texture.needsUpdate=true;return{texture,bounds:new THREE.Vector4(-1e6,-1e6,1e6,1e6)}}
  const points=polygons.flatMap(polygon=>polygon.outer),xs=points.map(point=>point[0]),zs=points.map(point=>point[1]),minX=Math.min(...xs)-32,maxX=Math.max(...xs)+32,minZ=Math.min(...zs)-32,maxZ=Math.max(...zs)+32,spanX=maxX-minX,spanZ=maxZ-minZ;
  // Match Molde's ~4 m mask cells instead of stretching 1024 pixels over a lake.
  const cellSize=Math.max(4,spanX/8191,spanZ/8191),width=Math.max(64,Math.ceil(spanX/cellSize)+1),height=Math.max(64,Math.ceil(spanZ/cellSize)+1),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d'),toPixel=([x,z])=>[(x-minX)/spanX*(width-1),(maxZ-z)/spanZ*(height-1)];context.fillStyle='#fff';context.beginPath();
  for(const polygon of polygons){for(const ring of[polygon.outer,...polygon.holes]){const first=toPixel(ring[0]);context.moveTo(first[0],first[1]);for(let i=1;i<ring.length;i++){const point=toPixel(ring[i]);context.lineTo(point[0],point[1])}context.closePath()}}
  context.fill('evenodd');const mask=context.getImageData(0,0,width,height).data,distance=new Float32Array(width*height),diagonal=Math.SQRT2;
  for(let i=0;i<distance.length;i++)distance[i]=mask[i*4]>127?1e6:0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;if(!distance[i])continue;let value=distance[i];if(x)value=Math.min(value,distance[i-1]+1);if(y)value=Math.min(value,distance[i-width]+1);if(x&&y)value=Math.min(value,distance[i-width-1]+diagonal);if(x<width-1&&y)value=Math.min(value,distance[i-width+1]+diagonal);distance[i]=value}
  for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){const i=y*width+x;if(!distance[i])continue;let value=distance[i];if(x<width-1)value=Math.min(value,distance[i+1]+1);if(y<height-1)value=Math.min(value,distance[i+width]+1);if(x<width-1&&y<height-1)value=Math.min(value,distance[i+width+1]+diagonal);if(x&&y<height-1)value=Math.min(value,distance[i+width-1]+diagonal);distance[i]=value}
  const metersPerPixel=(spanX/width+spanZ/height)*.5,data=new Uint8Array(width*height);for(let i=0;i<data.length;i++)data[i]=Math.round(Math.min(distance[i]*metersPerPixel/420,1)*255);
  const texture=new THREE.DataTexture(data,width,height,THREE.RedFormat);texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;texture.needsUpdate=true;return{texture,bounds:new THREE.Vector4(minX,minZ,maxX,maxZ)};
}

function solarDirection(date,latDeg,lonDeg){
  const rad=Math.PI/180,julian=date.getTime()/86400000+2440587.5,n=julian-2451545;
  const meanLong=(280.46+.9856474*n)*rad,anomaly=(357.528+.9856003*n)*rad;
  const ecliptic=meanLong+(1.915*Math.sin(anomaly)+.02*Math.sin(2*anomaly))*rad,obliquity=(23.439-.0000004*n)*rad;
  const rightAscension=Math.atan2(Math.cos(obliquity)*Math.sin(ecliptic),Math.cos(ecliptic)),declination=Math.asin(Math.sin(obliquity)*Math.sin(ecliptic));
  const sidereal=(18.697374558+24.06570982441908*n+lonDeg/15)*15*rad,hour=sidereal-rightAscension,lat=latDeg*rad;
  const east=-Math.cos(declination)*Math.sin(hour),north=Math.sin(declination)*Math.cos(lat)-Math.cos(declination)*Math.cos(hour)*Math.sin(lat),up=Math.sin(declination)*Math.sin(lat)+Math.cos(declination)*Math.cos(hour)*Math.cos(lat);
  return new THREE.Vector3(east,up,-north).normalize();
}

export function createEnvironment(scene,renderer,location,camera,{geodeticCloudCoordinates=false,skyShowcase=false,landingDaylight=false,cloudSkylightScale=1.35,onTerrainShadow=null,onCloudsReady=null,cloudWorkOptimization=true}={}){
  // Takram derives cameraHeight from WGS84, then corrects rays to its atmosphere
  // sphere. Sky-only flythroughs must use both steps to cross cloud layers.
  const cloudEarthRadius=geodeticCloudCoordinates?6378137:AtmosphereParameters.DEFAULT.bottomRadius;
  // Start at 14:00 local time; the weather panel can move the sun dynamically.
  let currentLocalHour=14,daylightTrialEnabled=false,lastLightingInstant=null,lastShowcaseFill=true;const utcHour=currentLocalHour-(location.utcOffsetHours??0);
  const sunDirection=solarDirection(new Date(Date.UTC(2026,6,15,utcHour,0,0)),location.lat,location.lon);
  // Clear Norwegian summer daylight: a definite blue overhead that fades into
  // the cooler, desaturated haze normally seen above distant mountain ranges.
  // The horizon endpoint intentionally matches the scene's exponential fog.
  // Saturation belongs higher in the dome; tinting the endpoint blue creates a
  // visible shelf where distant fogged terrain meets the sky.
  // Calibrated against clear-summer photography from Bjorli: the high sky is
  // a clean ultramarine blue, while the horizon becomes pale blue rather than
  // the previous cyan/green endpoint.
  const flightVisibility={value:95};
  const skyUniforms={uSun:{value:sunDirection.clone()},uZenith:{value:new THREE.Color(0x176fbe)},uUpper:{value:new THREE.Color(0x4b98d2)},uHorizon:{value:new THREE.Color(0xa9cbe2)},uWarmHorizon:{value:new THREE.Color(0xd58a62)},uGolden:{value:0}};
  // Render one opaque sky before the terrain. A transparent full-screen sky is
  // sorted after opaque geometry by Three.js and washes out the whole scene.
  // The gradient and clouds still share the same physical sun direction, final
  // exposure, and ACES output transform, so their lighting remains coherent.
  const sky=new THREE.Mesh(new THREE.SphereGeometry(450000,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:skyUniforms,vertexShader:`varying vec3 vDirection;void main(){vDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,fragmentShader:`uniform vec3 uSun,uZenith,uUpper,uHorizon,uWarmHorizon;uniform float uGolden;varying vec3 vDirection;void main(){vec3 d=normalize(vDirection);float h=clamp(d.y,0.,1.);${directionalHorizonGLSL}vec3 sky=mix(horizon,uUpper,smoothstep(0.,.17,h));sky=mix(sky,uZenith,smoothstep(.17,.64,h));${solarRadianceGLSL}gl_FragColor=vec4(sky,1.);}`}));sky.renderOrder=-100;scene.add(sky);
  renderer.domElement.dataset.skyEngine='sun-matched';
  // Keep the complete scene in a modest HDR range and let AgX compress the
  // sunlit whites. A single exposure value is shared by sky, terrain, water,
  // clouds and the separately composited aircraft.
  renderer.toneMapping=THREE.AgXToneMapping;
  const passProfiler=webglPassProfiler(renderer);
  const directHdrCopy=new URLSearchParams(window.location.search).get('hdrcopy')!=='0';
  let baseToneMappingExposure=1.035;renderer.toneMappingExposure=baseToneMappingExposure;

  // Capture only the small screen region behind the aircraft. The foreground
  // canopy samples this after the atmospheric/cloud pass, providing a stable
  // screen-space refraction/reflection source without a second full-size HDR
  // render target.
  const foregroundCaptureSize=256,foregroundCaptureTexture=new THREE.FramebufferTexture(foregroundCaptureSize,foregroundCaptureSize);foregroundCaptureTexture.colorSpace=THREE.SRGBColorSpace;foregroundCaptureTexture.minFilter=foregroundCaptureTexture.magFilter=THREE.LinearFilter;foregroundCaptureTexture.generateMipmaps=false;
  // A full-frame copy taken after the opaque cockpit pass supplies the canopy
  // with its transmitted scene. Unlike the smaller gelcoat crop, this texture
  // remains valid across the entire bubble when the pilot turns their head.
  const canopyTransmissionSize=new THREE.Vector2();renderer.getDrawingBufferSize(canopyTransmissionSize);
  foregroundCaptureTexture.type=THREE.HalfFloatType;foregroundCaptureTexture.colorSpace=THREE.LinearSRGBColorSpace;
  const cockpitComposite=new THREE.WebGLRenderTarget(canopyTransmissionSize.x,canopyTransmissionSize.y,{type:THREE.HalfFloatType,stencilBuffer:true,samples:4});
  cockpitComposite.depthTexture=new THREE.DepthTexture(canopyTransmissionSize.x,canopyTransmissionSize.y,THREE.UnsignedInt248Type);cockpitComposite.depthTexture.format=THREE.DepthStencilFormat;
  const canopyTransmissionTexture=cockpitComposite.texture,canopyTransmissionDepth=cockpitComposite.depthTexture;
  // Glass reads the current opaque image while writing a separate target.
  // No framebuffer copy or previous-frame colour participates in transmission.
  const canopyComposite=new THREE.WebGLRenderTarget(canopyTransmissionSize.x,canopyTransmissionSize.y,{type:THREE.HalfFloatType,depthBuffer:true});
  const canopyReflectionBuffer=new THREE.WebGLRenderTarget(Math.ceil(canopyTransmissionSize.x/2),Math.ceil(canopyTransmissionSize.y/2),{type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  const outputScene=new THREE.Scene(),outputCamera=new THREE.Camera();
  const sunGlare=createSunGlare();
  const outputMaterial=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:true,uniforms:sunGlare.outputUniforms,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:sunGlare.fragmentShader});
  const outputQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),outputMaterial);outputQuad.frustumCulled=false;outputScene.add(outputQuad);
  const copyMaterial=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{tScene:{value:null}},vertexShader:outputMaterial.vertexShader,fragmentShader:'uniform sampler2D tScene;varying vec2 vUv;void main(){gl_FragColor=texture2D(tScene,vUv);}'});
  const framebufferOrigin=new THREE.Vector2(),foregroundCaptureOrigin=new THREE.Vector2(),drawingBufferSize=new THREE.Vector2(),foregroundScreenPosition=new THREE.Vector3(),foregroundWorldPosition=new THREE.Vector3();
  // Glass is rendered on its own layer after the opaque cockpit while keeping
  // the cockpit depth buffer. Fresnel source-alpha blending then performs the
  // dielectric reflection/transmission composite directly over the finished
  // scene without a second full-resolution colour copy.
  let foregroundGlassObjects=[];

  // Capture the atmospheric sky as an image-based light source. This gives
  // glossy painted surfaces soft illumination from every outdoor direction.
  const pmrem=new THREE.PMREMGenerator(renderer);pmrem.compileEquirectangularShader();
  const reflectionSkyScene=new THREE.Scene(),reflectionSky=sky.clone();reflectionSkyScene.add(reflectionSky);
  let skyReflection=pmrem.fromScene(reflectionSkyScene,.035,.1,100000),skyReflectionDirty=false,lastSkyReflectionUpdate=0;
  scene.environment=skyReflection.texture;scene.environmentIntensity=.36;
  const fogViewDirection=new THREE.Vector3();

  // Keep the local aircraft shadow camera comfortably outside the chase view.
  // Its previous 560 m square clipped long glider shadows into hard-edged dark
  // blocks whenever the sun was low. The wider field and softer PCF kernel
  // trade unnecessary contact sharpness for a natural, boundary-free shadow.
  const sunlight=new THREE.DirectionalLight(0xfff9ec,1.9);sunlight.userData.worldOnly=true;sunlight.position.copy(sunDirection).multiplyScalar(6000);sunlight.castShadow=true;sunlight.shadow.mapSize.set(2048,2048);sunlight.shadow.camera.left=-900;sunlight.shadow.camera.right=900;sunlight.shadow.camera.top=900;sunlight.shadow.camera.bottom=-900;sunlight.shadow.camera.near=100;sunlight.shadow.camera.far=10000;sunlight.shadow.bias=-.00008;sunlight.shadow.normalBias=.055;sunlight.shadow.radius=10;sunlight.shadow.intensity=.18;scene.add(sunlight);scene.add(sunlight.target);
  // These broad world fills are calibrated for kilometre-scale terrain. Letting
  // them illuminate the separately composited aircraft as well washed out the
  // compact self-shadow map, especially beneath the canopy rim. The aircraft
  // has its own restrained sky, ground-bounce and ambient lights on layer 1.
  const hemi=new THREE.HemisphereLight(0xcce8f8,0x4f5944,.67);hemi.userData.worldOnly=true;scene.add(hemi);
  const ambient=new THREE.AmbientLight(0xaebfc8,.045);ambient.userData.worldOnly=true;scene.add(ambient);
  const fillDirection=new THREE.Vector3(-sunDirection.x,.62,-sunDirection.z).normalize(),skyFill=new THREE.DirectionalLight(0x9bc7e4,.12);skyFill.userData.worldOnly=true;skyFill.position.copy(fillDirection).multiplyScalar(3500);scene.add(skyFill);scene.add(skyFill.target);

  // Retain the public marker API; the sky shader alone now renders the sun.
  const sunDisc=new THREE.Object3D();sunDisc.material={opacity:0};scene.add(sunDisc);

  const cloudMap=cloudTexture(),cloudRoot=new THREE.Group();scene.add(cloudRoot);
  const random=(()=>{let s=481516;return()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)})();
  // The volumetric layer owns nearby weather. These inexpensive cards extend
  // the same cloud streets into the 8-25 km horizon where full ray marching
  // contributes little detail but a photographic sky still needs many cells.
  const cloudOffsets=[],cloudScales=[],cloudColors=[],cloudRanks=[],thermalCells=[],cloudCount=72,cloudsPerStreet=9;
  for(let i=0;i<cloudCount;i++){
    const street=Math.floor(i/cloudsPerStreet)-(cloudCount/cloudsPerStreet-1)/2,slot=i%cloudsPerStreet-(cloudsPerStreet-1)/2,development=.08+random()*.92,size=440+development*1180,base=1580+random()*360,height=base+size*.12,centerX=slot*4200+(random()-.5)*1700,centerZ=street*3500+(random()-.5)*1450,rank=(i+1)/cloudCount;
    const puffs=5+Math.floor(development*5);thermalCells.push({x:centerX,z:centerZ,base,radius:size*(.56+random()*.13),strength:1.2+development*3.3,rank});
    for(let p=0;p<puffs;p++){
      const vertical=p<2?-.28+random()*.045:-.1+Math.pow(random(),.68)*(.95+development*.55),puffSize=size*(p<2?.34+random()*.2:.2+random()*.29),shade=vertical<-.18?[.65+development*.06,.7+development*.05,.74+development*.04]:vertical>.52?[1.,1.,.99]:[.88,.91,.93];
      cloudOffsets.push(centerX+(random()-.5)*size*1.45,height+vertical*size*.42,centerZ+(random()-.5)*size*.72);
      cloudScales.push(puffSize*(1.22+random()*.52),puffSize*(.78+random()*.34));cloudColors.push(...shade);cloudRanks.push(rank);
    }
  }
  const cloudBase=new THREE.PlaneGeometry(1,1),cloudGeometry=new THREE.InstancedBufferGeometry();cloudGeometry.index=cloudBase.index;cloudGeometry.setAttribute('position',cloudBase.attributes.position);cloudGeometry.setAttribute('uv',cloudBase.attributes.uv);cloudGeometry.setAttribute('instanceOffset',new THREE.InstancedBufferAttribute(new Float32Array(cloudOffsets),3));cloudGeometry.setAttribute('instanceScale',new THREE.InstancedBufferAttribute(new Float32Array(cloudScales),2));cloudGeometry.setAttribute('instanceColor',new THREE.InstancedBufferAttribute(new Float32Array(cloudColors),3));cloudGeometry.setAttribute('instanceRank',new THREE.InstancedBufferAttribute(new Float32Array(cloudRanks),1));cloudGeometry.instanceCount=cloudRanks.length;
  const fallbackDirect={value:new THREE.Color(0xffffff)},fallbackSky={value:new THREE.Color(0xffffff)};
  const cloudUniforms=THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uMap:{value:cloudMap},uCoverage:{value:.65},uScale:{value:1},uSunDirection:{value:sunDirection.clone()}}]);
  cloudUniforms.uDirect=fallbackDirect;cloudUniforms.uSkyLight=fallbackSky;
  const cloudMaterial=new THREE.ShaderMaterial({uniforms:cloudUniforms,transparent:true,depthWrite:false,depthTest:true,fog:true,vertexShader:`
    attribute vec3 instanceOffset;attribute vec2 instanceScale;attribute vec3 instanceColor;attribute float instanceRank;uniform float uCoverage,uScale;uniform vec3 uSunDirection;varying vec2 vUv;varying vec2 vSunScreen;varying vec3 vColor;varying float vDistance;
    #include <fog_pars_vertex>
    void main(){vUv=uv;vColor=instanceColor;vec3 sunView=mat3(viewMatrix)*uSunDirection;vSunScreen=normalize(sunView.xy+vec2(.0001));float limit=min(1.,uCoverage/.5);if(instanceRank>limit){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 mvPosition=modelViewMatrix*vec4(instanceOffset,1.);vDistance=-mvPosition.z;mvPosition.xy+=position.xy*instanceScale*uScale;gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }
  `,fragmentShader:`
    uniform sampler2D uMap;uniform vec3 uDirect,uSkyLight;varying vec2 vUv;varying vec2 vSunScreen;varying vec3 vColor;varying float vDistance;
    #include <fog_pars_fragment>
    void main(){vec4 texel=texture2D(uMap,vUv);float farField=smoothstep(5200.,8600.,vDistance);float distanceFade=1.-smoothstep(36000.,52000.,vDistance);float alpha=texel.a*.61*farField*distanceFade;if(alpha<.022)discard;vec2 radial=normalize(vUv-.5+vec2(.0001));float sunSide=.5+.5*dot(radial,vSunScreen);float topLight=smoothstep(.08,.84,vUv.y);float silver=pow(1.-texel.a,2.2)*pow(sunSide,2.);vec3 coolShade=vec3(.49,.59,.7),warmLight=vec3(1.1,1.065,1.0);float direct=clamp(.04+topLight*.76+sunSide*.2,0.,1.);vec3 litColor=texel.rgb*vColor*mix(coolShade*uSkyLight,warmLight*uDirect,direct)+silver*.2*uDirect;gl_FragColor=vec4(litColor,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    }
  `});
  const cloudMesh=new THREE.Mesh(cloudGeometry,cloudMaterial);cloudMesh.frustumCulled=false;cloudRoot.add(cloudMesh);

  // Training overlays share the exact cloud-space coordinates used by the
  // thermal flight model, so the visible cores always agree with the lift.
  const assistantRoot=new THREE.Group();cloudRoot.add(assistantRoot);
  const ringLevels=6,maxThermalRings=thermalCells.length*ringLevels,dummy=new THREE.Object3D(),horizontalRing=new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2,0,0));
  const thermalRings=new THREE.InstancedMesh(new THREE.TorusGeometry(1,.014,4,28),new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.14,depthWrite:false,blending:THREE.AdditiveBlending}),maxThermalRings);
  thermalRings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);thermalRings.frustumCulled=false;thermalRings.renderOrder=4;assistantRoot.add(thermalRings);
  const sinkParticleCount=thermalCells.length*4,sinkGeometry=new THREE.BufferGeometry();sinkGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(sinkParticleCount*3),3));
  const sinkParticles=new THREE.Points(sinkGeometry,new THREE.PointsMaterial({color:0x64b8ff,size:13,transparent:true,opacity:.52,depthWrite:false,sizeAttenuation:true,blending:THREE.AdditiveBlending}));sinkParticles.frustumCulled=false;sinkParticles.renderOrder=3;assistantRoot.add(sinkParticles);
  const coreColumns=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,16,1,true),new THREE.MeshBasicMaterial({color:0x8eea7b,transparent:true,opacity:.018,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),thermalCells.length);
  coreColumns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);coreColumns.frustumCulled=false;coreColumns.visible=false;assistantRoot.add(coreColumns);
  let soaringAssistLevel=1,lastAssistTime=-1,terrainLift=false;
  function useTerrainLift(){terrainLift=true;assistantRoot.visible=false;}
  function updateThermalAssistant(time,worldPosition){
    if(terrainLift){assistantRoot.visible=false;return;}
    if(!soaringAssistLevel||time-lastAssistTime<.08)return;lastAssistTime=time;
    const visibleLimit=Math.min(1,cloudCoverage/.72),levels=soaringAssistLevel===1?3:6,dx=worldPosition.x-cloudRoot.position.x,dz=worldPosition.z-cloudRoot.position.z,c=Math.cos(cloudRoot.rotation.y),s=Math.sin(cloudRoot.rotation.y),localX=c*dx-s*dz,localZ=s*dx+c*dz;
    const active=thermalCells.filter(thermal=>thermal.rank<=visibleLimit),shown=soaringAssistLevel===1?active.sort((a,b)=>(a.x-localX)**2+(a.z-localZ)**2-((b.x-localX)**2+(b.z-localZ)**2)).slice(0,4):active;let ringIndex=0,sinkIndex=0,coreIndex=0;
    for(const thermal of shown){
      const height=Math.max(300,thermal.base-220),color=new THREE.Color().setHSL(.29-Math.min(thermal.strength/4.5,.9)*.12,.84,.61);
      dummy.quaternion.copy(horizontalRing);
      for(let level=0;level<levels;level++){
        const phase=(level/levels+time*.085)%1,ease=.15+.85*Math.sin(Math.PI*phase),radius=thermal.radius*(.2+.2*ease);
        dummy.position.set(thermal.x,170+phase*height,thermal.z);dummy.scale.set(radius,radius,radius);dummy.updateMatrix();thermalRings.setMatrixAt(ringIndex,dummy.matrix);thermalRings.setColorAt(ringIndex,color);ringIndex++;
      }
      if(soaringAssistLevel===2){dummy.position.set(thermal.x,170+height*.5,thermal.z);dummy.quaternion.identity();dummy.scale.set(thermal.radius*.08,height,thermal.radius*.08);dummy.updateMatrix();coreColumns.setMatrixAt(coreIndex++,dummy.matrix)}
      const sinkLevels=soaringAssistLevel===2?4:0;for(let level=0;level<sinkLevels;level++){
        const phase=(level/sinkLevels+time*.12)%1,angle=thermal.rank*93+level*2.399+time*.045,radius=thermal.radius*(1.35+.5*Math.sin(level*4.17)**2),positions=sinkGeometry.attributes.position.array;positions[sinkIndex*3]=thermal.x+Math.cos(angle)*radius;positions[sinkIndex*3+1]=thermal.base-100-phase*height*.72;positions[sinkIndex*3+2]=thermal.z+Math.sin(angle)*radius;sinkIndex++;
      }
    }
    thermalRings.count=ringIndex;coreColumns.count=coreIndex;sinkGeometry.setDrawRange(0,sinkIndex);thermalRings.instanceMatrix.needsUpdate=coreColumns.instanceMatrix.needsUpdate=true;sinkGeometry.attributes.position.needsUpdate=true;if(thermalRings.instanceColor)thermalRings.instanceColor.needsUpdate=true;
  }
  function setSoaringAssist(level){soaringAssistLevel=THREE.MathUtils.clamp(Math.round(level),0,2);assistantRoot.visible=soaringAssistLevel>0;lastAssistTime=-1;if(!soaringAssistLevel){thermalRings.count=coreColumns.count=0;sinkGeometry.setDrawRange(0,0)}}

  const overcastUniforms={uSkyLight:fallbackSky,uTime:{value:0},uCoverage:{value:.65},uNoise:{value:weatherNoiseTexture()}};
  const overcast=new THREE.Mesh(new THREE.PlaneGeometry(90000,90000),new THREE.ShaderMaterial({uniforms:overcastUniforms,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,fog:false,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uSkyLight;uniform float uTime,uCoverage;uniform sampler2D uNoise;varying vec2 vUv;void main(){vec2 p=vUv*15.+vec2(uTime*.0018,uTime*.0007);float n=texture2D(uNoise,p*.065).r*.72+texture2D(uNoise,p*.16+vec2(.41,.23)).r*.28;float layer=smoothstep(.68,.88,uCoverage);float threshold=mix(.76,.22,smoothstep(.68,1.,uCoverage));float density=smoothstep(threshold,threshold+.14,n);float alpha=mix(density*.42,.9,smoothstep(.95,1.,uCoverage))*layer;vec3 color=mix(vec3(.55,.62,.65),vec3(.82,.86,.87),n);gl_FragColor=vec4(color*uSkyLight,alpha);}`}));overcast.rotation.x=-Math.PI/2;overcast.position.y=2750;overcast.renderOrder=1;scene.add(overcast);

  const highCloudUniforms={uDirect:fallbackDirect,uTime:{value:0},uCoverage:{value:.18},uNoise:{value:weatherNoiseTexture()}};
  const highCloudFallback=new THREE.Mesh(new THREE.PlaneGeometry(120000,120000),new THREE.ShaderMaterial({uniforms:highCloudUniforms,transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,fog:false,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform vec3 uDirect;uniform float uTime,uCoverage;uniform sampler2D uNoise;varying vec2 vUv;void main(){vec2 wind=vec2(uTime*.0011,uTime*.00035),p=vUv*10.;float broad=texture2D(uNoise,p*.09+wind).r,fine=texture2D(uNoise,p*.31-wind*.7+vec2(.37,.18)).r;float wisps=broad*.72+fine*.28;float threshold=mix(.86,.38,uCoverage);float density=smoothstep(threshold,threshold+.12,wisps);float strands=.72+.28*sin((p.x+p.y*.38)*2.1+fine*5.);float alpha=density*strands*(.08+uCoverage*.28);if(alpha<.008)discard;gl_FragColor=vec4(mix(vec3(.79,.84,.88),vec3(.96,.97,.98),wisps)*uDirect,alpha);}`}));highCloudFallback.rotation.x=-Math.PI/2;highCloudFallback.position.y=6500;highCloudFallback.renderOrder=1;highCloudFallback.visible=false;scene.add(highCloudFallback);

  const inlandWater=Number.isFinite(location.waterElevationM),waterElevationM=inlandWater?location.waterElevationM:0,waterSize=location.waterSizeM||[300000,300000],waterOffset=location.waterOffsetM||[0,0],waterPolygons=location.waterPolygons||(location.waterPolygon?[location.waterPolygon]:null),shoreline=shorelineDistanceTexture(waterPolygons);
  let waterUniforms={tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},color:{value:new THREE.Color(0xffffff)},uTime:{value:0},uSunDirection:{value:sunDirection.clone()},uDeep:{value:new THREE.Color(0x0a3042)},uMid:{value:new THREE.Color(0x1a657c)},uShallow:{value:new THREE.Color(0x397681)},uHorizon:{value:new THREE.Color(0xa9cbe2)},uZenith:{value:new THREE.Color(0x4b98d2)},uShoreDistance:{value:shoreline.texture},uShoreBounds:{value:shoreline.bounds}};
  waterUniforms.uWaterWind={value:new THREE.Vector2(.985,.174)};
  waterUniforms.uGolden={value:0};waterUniforms.uWarmHorizon={value:new THREE.Color(0xd58a62)};
  waterUniforms.uWaterWindStrength={value:THREE.MathUtils.smoothstep(12,0,25)};
  waterUniforms.uShallow.value.set(0x445f59);
  let waterMaterial=new THREE.ShaderMaterial({uniforms:waterUniforms,depthWrite:true,depthTest:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:`
    uniform float uTime;uniform mat4 textureMatrix;varying vec3 vWorld;varying float vWave;varying vec4 vReflectionUv;
    float swell(vec2 p){return sin(dot(p,vec2(.0062,.0021))+uTime*.62)*.19+sin(dot(p,vec2(-.0034,.0081))-uTime*.49)*.13+sin(dot(p,vec2(.012,.009))+uTime*.83)*.055;}
    void main(){vec3 p=position;float w=swell(p.xy);vWave=w;vReflectionUv=textureMatrix*vec4(p,1.);vec4 world=modelMatrix*vec4(p,1.);vWorld=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}
  `,fragmentShader:`
    uniform float uGolden;uniform vec3 uWarmHorizon;
    uniform float uTime,uWaterWindStrength;uniform vec2 uWaterWind;uniform sampler2D tDiffuse,uShoreDistance;uniform vec3 uSunDirection,uDeep,uMid,uShallow,uHorizon,uZenith;uniform vec4 uShoreBounds;varying vec3 vWorld;varying float vWave;varying vec4 vReflectionUv;
    float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float valueNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
    float waveField(vec2 p){vec2 q=p*.012+vec2(uTime*.018,-uTime*.013);float broad=valueNoise(q)+.48*valueNoise(q*2.13+vec2(7.3,2.1))+.2*valueNoise(q*4.71-vec2(3.8,8.2));float cross=.13*sin(dot(p,vec2(.0067,-.0041))+uTime*.31+valueNoise(q*.7)*3.1);return (broad-.84)*1.15+cross;}
    float cloudNoise(vec2 p){float n=sin(p.x*2.7+sin(p.y*1.9))*sin(p.y*2.1+sin(p.x*1.3));n+=.45*sin(p.x*5.3-p.y*3.7+sin(p.x*2.1));return n/1.45;}
    void main(){
      float e=.65;float hx=waveField(vWorld.xz+vec2(e,0.))-waveField(vWorld.xz-vec2(e,0.));float hz=waveField(vWorld.xz+vec2(0,e))-waveField(vWorld.xz-vec2(0,e));
      float waterPixelSize=max(length(dFdx(vWorld.xz)),length(dFdy(vWorld.xz)));
      float waterDetailFilter=1.0-smoothstep(2.0,14.0,waterPixelSize);
      float waterDistance=length(cameraPosition-vWorld),rippleFade=1.-smoothstep(500.,4200.,waterDistance),normalFade=1.-smoothstep(2800.,18000.,waterDistance);vec2 rippleP=vWorld.xz*.071+vec2(uTime*.047,-uTime*.031);float re=.18;vec2 micro=vec2(valueNoise(rippleP+vec2(re,0))-valueNoise(rippleP-vec2(re,0)),valueNoise(rippleP+vec2(0,re))-valueNoise(rippleP-vec2(0,re)))*rippleFade*waterDetailFilter;
      // A compact directional wave spectrum: long wind waves carry the broad
      // reflection, while crossing capillary waves break up highlights. Their
      // screen-space attenuation prevents distant shimmer and moire.
      vec2 wind=normalize(uWaterWind),crossWind=vec2(-wind.y,wind.x),p=vWorld.xz;float waveTime=uTime*mix(.2,1.3,uWaterWindStrength);float phaseWarp=(valueNoise(p*.0027+vec2(waveTime*.004,-waveTime*.002))-0.5)*3.2,detailWarp=(valueNoise(p*.0081-vec2(waveTime*.007,waveTime*.003))-0.5)*1.7;float phase0=dot(p,wind)*.021-waveTime*.48+phaseWarp,phase1=dot(p,normalize(wind+crossWind*.22))*.043-waveTime*.71-phaseWarp*.43+detailWarp,phase2=dot(p,normalize(wind-crossWind*.38))*.081-waveTime*1.03+detailWarp,phase3=dot(p,crossWind)*.137-waveTime*1.26-phaseWarp*.2;
      float aa0=1.-smoothstep(.4,1.15,fwidth(phase0)),aa1=1.-smoothstep(.4,1.15,fwidth(phase1)),aa2=1.-smoothstep(.4,1.15,fwidth(phase2)),aa3=1.-smoothstep(.4,1.15,fwidth(phase3));vec2 windSlope=wind*cos(phase0)*.012*aa0+normalize(wind+crossWind*.22)*cos(phase1)*.008*aa1+normalize(wind-crossWind*.38)*cos(phase2)*.0045*aa2+crossWind*cos(phase3)*.0022*aa3;
      float windAmplitude=mix(.08,1.25,uWaterWindStrength);
      vec3 n=normalize(vec3((-hx*.125+micro.x*.024+windSlope.x)*mix(.38,1.,normalFade)*windAmplitude,1.,(-hz*.125+micro.y*.024+windSlope.y)*mix(.38,1.,normalFade)*windAmplitude));vec3 viewDir=normalize(cameraPosition-vWorld);vec3 reflectedDir=reflect(-viewDir,n);float facing=max(dot(n,viewDir),0.);float fresnel=.02+.98*pow(1.-facing,5.0);
      float skyHeight=clamp(reflectedDir.y,0.,1.);float sunward=max(0.,dot(normalize(reflectedDir.xz+vec2(.00001)),normalize(uSunDirection.xz+vec2(.00001))));vec3 directionalHorizon=mix(uHorizon,uWarmHorizon,uGolden*.58*pow(sunward,3.));vec3 skyReflection=mix(directionalHorizon,uZenith,pow(skyHeight,.42));float haze=pow(1.-skyHeight,5.);skyReflection=mix(skyReflection,directionalHorizon,haze*.32);
      // Reconstruct the missing volumetric-cloud reflection in sky-direction
      // space, not world-position space. It therefore behaves like a distant
      // sky layer as the aircraft moves and cannot form terrain-tile bands.
      vec2 cloudDrift=vec2(uTime*.0022,-uTime*.0011),skyCoord=reflectedDir.xz/max(reflectedDir.y,.14);float cloudBroad=valueNoise(skyCoord*2.03+cloudDrift),cloudMid=valueNoise(skyCoord*4.61-cloudDrift*.54+vec2(4.7,1.9)),cloudFine=valueNoise(skyCoord*9.17+cloudDrift*.31-vec2(2.2,6.1));float reflectedCloudField=cloudBroad*.56+cloudMid*.3+cloudFine*.14,reflectedCloud=smoothstep(.575,.735,reflectedCloudField)*smoothstep(.08,.28,reflectedDir.y);float cloudCrown=smoothstep(.65,.79,reflectedCloudField);vec3 reflectedCloudColor=mix(vec3(.68,.75,.81),vec3(.93,.95,.97),cloudCrown);skyReflection=mix(skyReflection,reflectedCloudColor,reflectedCloud*.14);
      vec4 reflectionUv=vReflectionUv;reflectionUv.xy+=(vec2(n.x,-n.z)*.00235+micro*.00008)*reflectionUv.w;float reflectionBlur=smoothstep(500.,7200.,waterDistance);vec2 blurStep=vec2(.0015,.001)*reflectionUv.w*reflectionBlur;vec3 planarReflection=texture2DProj(tDiffuse,reflectionUv).rgb;planarReflection+=texture2DProj(tDiffuse,reflectionUv+vec4(blurStep,0.,0.)).rgb+texture2DProj(tDiffuse,reflectionUv-vec4(blurStep,0.,0.)).rgb;planarReflection+=texture2DProj(tDiffuse,reflectionUv+vec4(-blurStep.y,blurStep.x,0.,0.)).rgb+texture2DProj(tDiffuse,reflectionUv+vec4(blurStep.y,-blurStep.x,0.,0.)).rgb;planarReflection*=.2;float planarWeight=.28+fresnel*.64;skyReflection=mix(skyReflection,planarReflection,planarWeight);skyReflection*=vec3(.91,.985,1.055);
      float sunAlignment=max(dot(reflectedDir,uSunDirection),0.);float footprint=max(fwidth(sunAlignment),.00028);float broadSun=smoothstep(.987-footprint,.9991+footprint,sunAlignment);float sunCore=smoothstep(.99915-footprint,1.-footprint*.1,sunAlignment);vec2 glitterUv=vec2(dot(vWorld.xz,wind)*.085-uTime*.11,dot(vWorld.xz,crossWind)*.31+uTime*.035);float glintNoise=valueNoise(glitterUv)*.62+valueNoise(glitterUv*2.73+vec2(7.1,2.8))*.38;float glintCells=smoothstep(.67,.91,glintNoise);float sunlight=broadSun*.045+sunCore*(.22+.28*glintCells);
      vec2 shoreUv=vec2((vWorld.x-uShoreBounds.x)/max(uShoreBounds.z-uShoreBounds.x,1.),(uShoreBounds.w-vWorld.z)/max(uShoreBounds.w-uShoreBounds.y,1.));float shoreDistance=texture2D(uShoreDistance,shoreUv).r,shoreVariation=(valueNoise(vWorld.xz*.0047)+valueNoise(vWorld.xz*.013+vec2(3.1,7.7))*.42)/1.42,shallows=1.-smoothstep(.009,.145+(shoreVariation-.5)*.028,shoreDistance),shoreRibbon=smoothstep(.004,.017,shoreDistance)*(1.-smoothstep(.017,.045,shoreDistance));float basin=valueNoise(vWorld.xz*.00042+vec2(uTime*.0007,-uTime*.0004));vec3 water=mix(uDeep,uMid,clamp(.36+vWave*.07+(basin-.5)*.12,0.,1.));water=mix(water,uShallow,shallows*.34);water=mix(water,vec3(.39,.57,.58),shoreRibbon*.04);float reflectionAmount=clamp(.055+fresnel*.91,0.,.965);vec3 color=mix(water,skyReflection,reflectionAmount);float ruffle=(valueNoise(vWorld.xz*.018+vec2(uTime*.009,-uTime*.006))-.5)*.014+(valueNoise(vWorld.xz*.061-vec2(uTime*.021,uTime*.013))-.5)*.006;color*=.997+ruffle;
      vec3 halfSun=normalize(viewDir+uSunDirection);float ndh=max(dot(n,halfSun),0.),sunSpec=pow(ndh,260.)*.5*mix(.3,glintCells,waterDetailFilter)+pow(ndh,82.)*.018;float waveShimmer=mix(.675,.35+.65*valueNoise(vWorld.xz*.12+vec2(uTime*.03,-uTime*.045)),waterDetailFilter);color+=sunlight*vec3(1.,.82,.6)+sunSpec*(.12+.38*waveShimmer)*vec3(1.,.94,.8);
      float horizonFade=smoothstep(20000.,90000.,length(cameraPosition-vWorld));color=mix(color,uHorizon,horizonFade*.24);
      // Keep the water opaque. Revealing the lowered imagery terrain beneath
      // the lake exposes its independent tile/LOD diagonals as false bands.
      // Shore depth and natural colour variation are produced entirely in the
      // continuous water shader instead.
      float bankBlend=(1.-smoothstep(.004,.035,shoreDistance))*.42;
      color=mix(color,mix(uShallow,uDeep,.3),bankBlend);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `});
  let waterGeometry;if(waterPolygons){const shapes=waterPolygons.map(polygon=>{const shape=new THREE.Shape(polygon.outer.map(([x,z])=>new THREE.Vector2(x,-z)));shape.holes=polygon.holes.map(ring=>new THREE.Path(ring.map(([x,z])=>new THREE.Vector2(x,-z))));return shape});waterGeometry=new THREE.ShapeGeometry(shapes)}else waterGeometry=new THREE.PlaneGeometry(waterSize[0],waterSize[1],128,128);
  const reflectionWidth=Math.min(768,Math.max(384,Math.round(innerWidth*.45))),reflectionHeight=Math.min(432,Math.max(216,Math.round(innerHeight*.45)));
  let water=new Reflector(waterGeometry,{clipBias:.004,textureWidth:reflectionWidth,textureHeight:reflectionHeight,multisample:0,shader:{name:'FlightlineWater',uniforms:waterUniforms,vertexShader:waterMaterial.vertexShader,fragmentShader:waterMaterial.fragmentShader}});waterMaterial.dispose();waterMaterial=water.material;waterUniforms=waterMaterial.uniforms;waterMaterial.transparent=false;waterMaterial.depthWrite=true;waterMaterial.depthTest=true;waterMaterial.polygonOffset=true;waterMaterial.polygonOffsetFactor=-2;waterMaterial.polygonOffsetUnits=-4;water.rotation.set(-Math.PI/2,0,THREE.MathUtils.degToRad(location.waterHeadingDeg||0));water.position.set(waterPolygons?0:waterOffset[0],waterElevationM-location.elevationM+.04,waterPolygons?0:waterOffset[1]);water.renderOrder=2;
  let gameplayWater=null,waterSystem=null,summerWater=null,removeReflectionDiagnostic=null;
  if(!skyShowcase){
    const position=water.position.clone(),rotation=water.rotation.clone();
    water.dispose();
    // Standard remains the default. Scenery settings own the opt-in PBR path.
    const waterOptions=new URLSearchParams(window.location.search);
    gameplayWater=createShowcaseFjord(scene,()=>0,Promise.resolve(),()=>{},renderWaterClouds,{mainCamera:camera,geometry:waterGeometry,reflectionSize:GAMEPLAY_REFLECTION_QUALITY.terrainSize,cloudReflectionSize:GAMEPLAY_REFLECTION_QUALITY.cloudOutputSize,getWeather:getAircraftWeather,profileWater:waterOptions.get('waterprofile')==='1'});
    renderer.domElement.dataset.waterRenderer='standard';
    water=gameplayWater.mesh;water.position.copy(position);water.rotation.copy(rotation);water.renderOrder=2;
    waterSystem=new WaterSystem(water.material,sunDirection);
    summerWater=createSummerFjordController(water,camera);
    if(waterOptions.get('waterlighting')==='1'){
      const remove=createSkyDetailControl(waterSystem);
      const previousDispose=waterSystem.dispose.bind(waterSystem);
      waterSystem.dispose=()=>{remove();previousDispose();};
    }
    if(waterOptions.get('waterreflection')==='1')removeReflectionDiagnostic=reflectionDiagnosticPanel(installReflectionDiagnostic(water.material));
  }
  // Camera-facing cloud cards become unnaturally long vertical streaks when
  // projected through the planar reflection camera. Keep real terrain in the
  // reflection target, but let the water shader render its rounded, stable
  // cloud reflection field instead.
  const renderPlanarReflection=water.onBeforeRender.bind(water);water.onBeforeRender=(activeRenderer,activeScene,activeCamera)=>{const cloudVisible=cloudMesh.visible,overcastVisible=overcast.visible,highCloudVisible=highCloudFallback.visible;cloudMesh.visible=overcast.visible=highCloudFallback.visible=false;try{renderPlanarReflection(activeRenderer,activeScene,activeCamera)}finally{cloudMesh.visible=cloudVisible;overcast.visible=overcastVisible;highCloudFallback.visible=highCloudVisible}};
  // Inland water is a bounded surface under a DEM-derived shoreline mask.
  // Sea locations retain the camera-following ocean plane used previously.
  water.visible=inlandWater||location.elevationM<50;scene.add(water);
  function setWaterRealism(value,skyDetail){const mode=waterSystem?.setMode(value)??'standard';summerWater?.setEnabled(mode==='summer');renderer.domElement.dataset.waterRenderer=mode;if(typeof skyDetail==='boolean')waterSystem?.setSkyDetailEnabled(skyDetail);}
  function setWaterTuning(value){waterSystem?.setTuning(value);}

  // Takram's MIT-licensed volumetric renderer runs as a post-process. Build
  // all noise fields locally so a flight never depends on external cloud
  // texture hosting. The old instanced clouds remain the performance fallback
  // while atmosphere LUTs are prepared incrementally.
  let cloudComposer=null,volumetricEffect=null,atmosphereGenerator=null,volumetricReady=false,volumetricEnabled=true,cloudQuality='medium',cloudRealism=.82,cloudCoverage=.38,volumetricBase=1600,cloudDepth=1450,highCloudCoverage=.18,highCloudBase=6500,windFrom=260,windKts=12,foregroundObject=null;
  const volumetricResources=[];
  const thermalCloudField=skyShowcase?null:createThermalCloudField();
  let cloudComparisonMode='soaring',cloudComparisonShaders=null,nativeCloudLayers=null;
  function setCloudComparisonMode(mode){
    cloudComparisonMode=['native','placement','coverage','thermal','conditions','soaring'].includes(mode)?mode:'thermal';
    if(!cloudComparisonShaders||!thermalCloudField)return;
    const native=cloudComparisonMode==='native';
    thermalCloudField.uniforms.cloudDiagnosticStage.value=cloudComparisonMode==='coverage'?1:2;
    for(const [material,key] of [[volumetricEffect.cloudsPass.currentMaterial,'view'],[volumetricEffect.shadowPass.currentMaterial,'shadow']]){
      material.fragmentShader=cloudComparisonShaders[native?'native':['placement','conditions','soaring'].includes(cloudComparisonMode)?cloudComparisonMode:'custom'][key];material.needsUpdate=true;
    }
    for(const effect of [waterCloudEffect,aircraftCloudEffect])if(effect){
      effect.cloudsPass.currentMaterial.fragmentShader=volumetricEffect.cloudsPass.currentMaterial.fragmentShader;
      effect.cloudsPass.currentMaterial.needsUpdate=true;
    }
    applyVolumetricSettings();applyCloudVisibility();
  }
  let middleCloudCoverage=0;
  function setSoaringClouds(sources,focus){
    if(!thermalCloudField)return 0;
    const count=thermalCloudField.update(sources,focus,cloudDepth);
    renderer.domElement.dataset.soaringClouds=String(count);return count;
  }
  async function loadBlueNoise(){
    const response=await fetch('/assets/stbn.bin');if(!response.ok)throw new Error(`Blue-noise texture unavailable: ${response.status}`);
    const data=new Uint8Array(await response.arrayBuffer());if(data.length!==128*128*64)throw new Error('Unexpected blue-noise texture size');
    const texture=new THREE.Data3DTexture(data,128,128,64);texture.type=THREE.UnsignedByteType;texture.format=THREE.RedFormat;texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.wrapS=texture.wrapT=texture.wrapR=THREE.RepeatWrapping;texture.needsUpdate=true;volumetricResources.push(texture);return texture;
  }
  let showcaseCloudResolution=.6,showcaseCloudStreet=false,sceneryCloudProfile=false,sceneryCloudRendering=false;
  const corridorUniforms={cloudBankTrack:{value:new THREE.Vector4()},cloudCasterActive:{value:0},cloudCrownHeight:{value:0},worldToCloudCaster:{value:new THREE.Matrix4()},valleyField:{value:new THREE.Vector4(0,0,0,0)},cloudClusterStrength:{value:.8},sunlitSide:{value:1},sunlitPass:{value:new THREE.Vector4()},showcaseCorridor:{value:new THREE.Vector4()},showcaseCorridorAxis:{value:new THREE.Vector2(1,0)}};
  corridorUniforms.cloudDeckActive=corridorUniforms.cloudCasterActive;
  let lastCloudBankTime=Infinity;
  function setCloudShadowCaster(aircraft,time,cloudTop){
    if(aircraft&&(time<lastCloudBankTime||!corridorUniforms.cloudCasterActive.value)){
      const heading=aircraft.userData.showcaseHeading;
      // Lay the bank along the entry course, with its edge under the solar projection.
      const distance=(aircraft.position.y-cloudTop+12)/Math.max(.1,sunDirection.y);
      corridorUniforms.cloudBankTrack.value.set(aircraft.position.x-distance*sunDirection.x,
        aircraft.position.z-distance*sunDirection.z,Math.sin(heading),-Math.cos(heading));
    }
    lastCloudBankTime=time;
    corridorUniforms.cloudCasterActive.value=aircraft?1:0;
    if(aircraft){
      aircraft.updateWorldMatrix(true,false);
      corridorUniforms.cloudCrownHeight.value=cloudTop;
      corridorUniforms.worldToCloudCaster.value.copy(aircraft.matrixWorld).invert();
    }
  }
  function setValleyCloudField(x,z,dx,dz){corridorUniforms.valleyField.value.set(x,z,dx,dz);}
  function setSunlitCloudPass(origin,heading=0,side=1){
    corridorUniforms.sunlitSide.value=side;
    const pass=corridorUniforms.sunlitPass.value;
    if(origin)pass.set(origin.x,origin.z,Math.sin(heading),-Math.cos(heading));
    else pass.set(0,0,0,0);
    applyVolumetricSettings();
  }
  function setCloudCorridor(origin,heading=0){
    if(!skyShowcase)return;
    if(!origin){corridorUniforms.showcaseCorridor.value.set(0,0,0,0);return;}
    const x=Math.sin(heading),z=-Math.cos(heading);
    corridorUniforms.showcaseCorridorAxis.value.set(x,z);
    corridorUniforms.showcaseCorridor.value.set(origin.x+x*400+z*140,origin.z+z*400-x*140,380,1500);
  }
  function setSceneryCloudProfile(enabled,{rendering=false}={}){if(sceneryCloudProfile===!!enabled&&sceneryCloudRendering===!!rendering)return;sceneryCloudProfile=!!enabled;sceneryCloudRendering=!!enabled&&!!rendering;applyVolumetricSettings();}
  // Preserve native terrain/cockpit pixels around ENLB before reducing the whole image.
  const gameplayCloudBudget=createGameplayCloudBudget(location.icao==='ENLB'?{minFactor:.5,maxResolution:.5,minResolution:.46}:{});
  let gameplayCloudScale=null;
  function tuneCloudResolution(fps,now){
    if(skyShowcase)return false;
    const result=gameplayCloudBudget.update({fps,now,quality:cloudQuality,enabled:volumetricEnabled&&volumetricReady});
    gameplayCloudScale=result.resolution;
    if(volumetricEffect&&Math.abs(volumetricEffect.resolutionScale-result.resolution)>.001)volumetricEffect.resolutionScale=result.resolution;
    renderer.domElement.dataset.cloudResolution=result.resolution.toFixed(3);
    return result.blockGlobalReduction;
  }
  function setShowcaseCloudResolution(value){
    if(!skyShowcase)return;
    showcaseCloudResolution=THREE.MathUtils.clamp(value,.45,1);
    if(volumetricEffect&&!sceneryCloudRendering)volumetricEffect.resolutionScale=showcaseCloudResolution;
  }
  function applyVolumetricSettings(){
    if(!volumetricEffect)return;
    const cinematic=cloudQuality==='cinematic';
    volumetricEffect.qualityPreset=cinematic?'high':cloudQuality;
    volumetricEffect.resolutionScale=skyShowcase&&!sceneryCloudRendering?showcaseCloudResolution:gameplayCloudScale??gameplayCloudResolution(cloudQuality);
    if(location.icao==='ENLB'&&!skyShowcase)volumetricEffect.resolutionScale=Math.min(volumetricEffect.resolutionScale,.5);
    // Gameplay needs Takram's interleaved reconstruction: full cloud sampling
    // every frame caused a substantial cost increase with the native profile.
    // Keep the improved density/shapes, but restore the previous sampling path.
    // Showcase retains its separate non-interleaved aircraft compositing path.
    volumetricEffect.temporalUpscale=!skyShowcase||sceneryCloudRendering;
    volumetricEffect.lightShafts=(cinematic||cloudQuality==='high')&&cloudRealism>.72;
    volumetricEffect.shapeDetail=cloudQuality!=='low'&&cloudRealism>.28;
    volumetricEffect.turbulence=(cinematic||cloudQuality==='high')&&cloudRealism>.58;
    // Per-sample irradiance is essential to reveal the rounded sides and
    // self-shadowing of cumulus cells. Keep only the low preset on the cheaper
    // approximation; medium retains a reduced render scale to contain cost.
    volumetricEffect.clouds.accurateSunSkyLight=cloudQuality!=='low';
    // The full tabulated phase function is physically attractive but makes
    // most camera-facing summer cumulus uniformly grey at this scene's sun
    // angle. The controllable dual-lobe approximation gives the reference's
    // brighter crowns while retaining directional, blue-shadowed volume.
    volumetricEffect.clouds.accuratePhaseFunction=false;
    // The simulator already applies distance fog to the terrain. Enabling the
    // cloud renderer's additional ground haze creates a pale horizontal band
    // between the cloud base and mountain skyline, especially while banking.
    // Distance scattering is handled once by the calibrated terrain shader
    // and scene fog. Enabling cloud haze as well produces a pale seam.
    volumetricEffect.haze=false;
    // Very long cloud rays leave only a handful of temporal samples per far
    // cloud and make the horizon sparkle. Keep useful weather inside the
    // playable region, take smaller steps there, and let atmospheric haze own
    // the extreme distance.
    volumetricEffect.clouds.maxRayDistance=cloudQuality==='low'?20000:cinematic?90000:cloudQuality==='high'?45000:25000;
    // Avoid skipping thin cloud boundaries with half-kilometre steps.
    // Keep the iteration cap unchanged to bound worst-case GPU work.
    volumetricEffect.clouds.maxStepSize=cloudQuality==='low'?1040:cinematic?240:cloudQuality==='high'?320:450;
    // Resolve nearby erosion without increasing the worst-case march budget.
    // Takram high starts at 50 m and ultra at 10 m; cinematic uses a middle
    // ground, retaining temporal reconstruction and adaptive render scale.
    volumetricEffect.clouds.minStepSize=cloudQuality==='low'?100:cinematic?25:50;
    volumetricEffect.clouds.perspectiveStepScale=cloudQuality==='low'?1.013:cinematic?1.004:cloudQuality==='high'?1.005:1.010;
    volumetricEffect.clouds.minDensity=cloudQuality==='low'?4e-4:cinematic?4e-5:cloudQuality==='high'?7e-5:2e-4;
    volumetricEffect.clouds.minExtinction=cloudQuality==='low'?4e-4:cinematic?4e-5:cloudQuality==='high'?7e-5:2e-4;
    volumetricEffect.clouds.minTransmittance=cinematic?1e-2:cloudQuality==='low'?.1:.025;
    volumetricEffect.clouds.multiScatteringOctaves=8;
    volumetricEffect.clouds.maxIterationCount=cinematic?580:cloudQuality==='low'?200:330;
    // Medium already has sky fill. Avoid a secondary density march per sample
    // for a weak ground contribution; reserve it for high/cinematic quality.
    volumetricEffect.clouds.maxIterationCountToGround=cinematic?3:cloudQuality==='high'?1:0;
    // Resolve self-shadowing inside lobes, not only the large ground shadow.
    volumetricEffect.clouds.maxIterationCountToSun=cinematic?4:cloudQuality==='low'?1:2;
    // Spread the existing light samples through a full cumulus lobe rather
    // than just its outer skin. This adds internal shape without more samples.
    // Resolve nearby internal shadow detail at Takram's native 100 m spacing.
    // Keep the existing secondary iteration budget: no additional light samples.
    volumetricEffect.clouds.minSecondaryStepSize=cloudQuality==='low'||(cinematic&&!skyShowcase)?100:cinematic?250:180;
    if(location.icao==='ENLB'&&!skyShowcase){applyBjorliCloudBudget(volumetricEffect);renderer.domElement.dataset.localCloudBudget=`${volumetricEffect.clouds.maxIterationCount}/${volumetricEffect.clouds.maxIterationCountToGround}/${volumetricEffect.clouds.maxIterationCountToSun}`;}
    // Cloud shadow maps need much less range and density than the visible
    // volume in a local soaring scene. A shorter, lower-opacity march removes
    // the hard ink-black patches while also avoiding three costly far-field
    // cascades that cannot be read against the atmospheric horizon.
    volumetricEffect.shadow.cascadeCount=2;
    volumetricEffect.shadow.mapSize.set(256,256);
    volumetricEffect.shadow.maxFar=30000;
    volumetricEffect.shadow.fade=true;
    volumetricEffect.shadow.splitLambda=.65;
    volumetricEffect.shadow.maxIterationCount=cinematic?28:22;
    volumetricEffect.shadow.minStepSize=180;
    volumetricEffect.shadow.maxStepSize=1400;
    volumetricEffect.shadow.minTransmittance=.18;
    volumetricEffect.shadow.opticalDepthTailScale=.22;
    volumetricEffect.clouds.maxShadowFilterRadius=14;
    volumetricEffect.clouds.hazeDensityScale=cinematic?1.6e-5:3e-5;
    volumetricEffect.clouds.hazeExponent=1e-3;
    volumetricEffect.clouds.hazeScatteringCoefficient=.9;
    volumetricEffect.clouds.hazeAbsorptionCoefficient=.5;
    volumetricEffect.scatteringCoefficient=.94+cloudRealism*.12;
    volumetricEffect.absorptionCoefficient=0;
    // Beer-Powder scattering is what gives sunlit cloud edges their rounded,
    // silver-lining response. The previous near-zero value made every visible
    // sample converge toward the same flat grey.
    volumetricEffect.powderScale=cinematic?.8:.62+cloudRealism*.2;
    volumetricEffect.powderExponent=cinematic?150:120;
    volumetricEffect.scatterAnisotropy1=cinematic?.7:.72;
    volumetricEffect.scatterAnisotropy2=cinematic?-.2:-.24;
    volumetricEffect.scatterAnisotropyMix=cinematic?.5:.58;
    // Norwegian daylight keeps even substantial cumulus mostly white. Stronger
    // diffuse sky and terrain bounce lift the undersides while absorption and
    // density still preserve readable depth inside each cloud.
    // Preserve a restrained blue skylight in the shaded cloud volume. Direct
    // summer sunlight still owns the white crowns, while the slightly stronger
    // indirect term keeps sides and distant clouds tied to the blue sky.
    volumetricEffect.skyLightScale=skyShowcase?cloudSkylightScale:cinematic?1.0:1.15;
    volumetricEffect.groundBounceScale=skyShowcase?.7:.45;
    // Different horizontal repeat periods avoid the evenly spaced, same-sized
    // cells that make a procedural cloud field read as a repeating pattern.
    volumetricEffect.localWeatherRepeat.set(47,59);
    volumetricEffect.shapeRepeat.set(.00040,.00044,.00038);
    // Match CloudsEffect's native fine-detail frequency. The old ~.0015
    // frequency stretched erosion fourfold into broad, cushion-like shapes.
    // Leave the primary shape, weather distribution and layer profiles alone.
    volumetricEffect.shapeDetailRepeat.setScalar(.006);
    volumetricEffect.turbulenceRepeat.set(cinematic?20:17,cinematic?20:23);
    volumetricEffect.turbulenceDisplacement=100;
    // Distance atmosphere is handled by the calibrated terrain shader and
    // scene fog. Takram's Earth-scale aerial post-process produced an olive
    // inscatter silhouette on the last local-terrain LOD.
    sky.visible=true;
    const elevation=location.elevationM,low=volumetricEffect.cloudLayers[0],tower=volumetricEffect.cloudLayers[1],high=volumetricEffect.cloudLayers[2];
    const lowActivity=THREE.MathUtils.smoothstep(cloudCoverage,0,.06),highActivity=THREE.MathUtils.smoothstep(highCloudCoverage,0,.08);
    // Keep the shallow base subordinate to the rounded body. Previously two
    // similarly dense layers made a broad horizontal shelf through each cell.
    low.set({altitude:elevation+volumetricBase,height:cloudDepth*.32,densityScale:(.010+cloudRealism*.010)*lowActivity,shapeAmount:.96,shapeDetailAmount:.32,weatherExponent:1.3,shapeAlteringBias:.48,coverageFilterWidth:.45,densityProfile:{expTerm:0,exponent:0,linearTerm:0,constantTerm:.6},shadow:true});
    // Let the broad lower layer cast the soft ground shadow. Excluding the
    // dense tower layer prevents its high optical depth from stamping hard,
    // almost black copies of individual cumulus cells onto the landscape.
    // Takram's height transform rounds the crown; a higher bias moves the
    // widest part up from the base. Explicit profiles also avoid stale values
    // when switching quality presets. Quality should change sampling, not shape.
    tower.set({altitude:elevation+volumetricBase+cloudDepth*.06,height:cloudDepth*1.2,densityScale:(.03+cloudRealism*.04)*lowActivity,shapeAmount:.82,shapeDetailAmount:.22,weatherExponent:1.08,shapeAlteringBias:.6,coverageFilterWidth:.55,densityProfile:{expTerm:0,exponent:0,linearTerm:.2,constantTerm:.45},shadow:false});
    high.set({altitude:elevation+highCloudBase,height:360+highCloudCoverage*620,densityScale:(.0014+highCloudCoverage*.006)*highActivity,shapeAmount:.26+highCloudCoverage*.18,shapeDetailAmount:0,weatherExponent:2.5-highCloudCoverage*1.45,shapeAlteringBias:.5,coverageFilterWidth:.72-highCloudCoverage*.34,shadow:false});
    if(!skyShowcase||sceneryCloudRendering){
      applyGameplayCloudProfile(volumetricEffect,{elevation,base:volumetricBase,depth:cloudDepth,
        activity:lowActivity,highActivity,highBase:highCloudBase,highCoverage:highCloudCoverage,midCoverage:middleCloudCoverage});
      const uniforms=volumetricEffect.cloudsPass.currentMaterial.uniforms;
      if(uniforms.gameplayCloudRange)uniforms.gameplayCloudRange.value=volumetricEffect.clouds.maxRayDistance;
    }
    const toward=THREE.MathUtils.degToRad(windFrom+180),east=Math.sin(toward)*windKts*.514444,north=Math.cos(toward)*windKts*.514444;
    volumetricEffect.shapeVelocity.set(east*.00018,0,-north*.00018);volumetricEffect.shapeDetailVelocity.set(east*.00062,0,-north*.00062);volumetricEffect.localWeatherVelocity.set(east*.000018,-north*.000018);
    // Share gameplay's density, shape, erosion and lighting. Showcase quality
    // may increase sampling, but must not create a different cloud species.
    if(skyShowcase&&!sceneryCloudRendering){
      volumetricEffect.lightShafts=false;
      volumetricEffect.turbulence=false;
      volumetricEffect.clouds.accurateSunSkyLight=false;
      // Bound showcase GPU cost independently of gameplay quality. Preserve
      // native density/shape; spend fewer samples on invisible distant volume
      // and secondary lighting instead of changing the cloud silhouette.
      volumetricEffect.clouds.maxRayDistance=SHOWCASE_CLOUD_RANGE;
      volumetricEffect.clouds.maxIterationCount=360;
      // Resolve the cloud boundary instead of jumping across thin lobes.
      // Takram's empty-weather march uses maxStepSize; its source explicitly
      // notes banding when those jumps exceed the density feature size.
      volumetricEffect.clouds.minStepSize=35;
      volumetricEffect.clouds.maxStepSize=120;
      volumetricEffect.clouds.perspectiveStepScale=1.008;
      volumetricEffect.clouds.maxIterationCountToSun=2;
      volumetricEffect.clouds.maxIterationCountToGround=0;
      volumetricEffect.clouds.multiScatteringOctaves=8;
      // Native Takram density field: isolate one cumulus layer rather than
      // stacking independently shaped shelves under a modified tower.
      volumetricEffect.localWeatherRepeat.set(showcaseCloudStreet?35:100,100);
      volumetricEffect.shapeRepeat.setScalar(.0003);
      volumetricEffect.shapeDetailRepeat.set(.0014,.0017,.0015);
      low.set({channel:'r',altitude:elevation+volumetricBase,height:cloudDepth,
        densityScale:.14*lowActivity,shapeAmount:1,shapeDetailAmount:.45,
        weatherExponent:1,shapeAlteringBias:.35,coverageFilterWidth:.6,
        densityProfile:{expTerm:0,exponent:0,linearTerm:.75,constantTerm:.25},shadow:true});
      tower.set({densityScale:0});high.set({densityScale:0});
      if(sceneryCloudProfile){
        applyGameplayCloudProfile(volumetricEffect,{elevation,base:volumetricBase,depth:cloudDepth,activity:lowActivity,highActivity,highBase:highCloudBase,highCoverage:highCloudCoverage,midCoverage:middleCloudCoverage});
      }
    }
    if(corridorUniforms.cloudCasterActive.value>0){
      // Closely spaced samples resolve the silhouette on a shallow cloud deck.
      volumetricEffect.clouds.minStepSize=4;
      volumetricEffect.clouds.maxStepSize=28;
    }
    if(corridorUniforms.sunlitPass.value.z!==0||corridorUniforms.sunlitPass.value.w!==0){
      const march=volumetricEffect.clouds;
      march.accurateSunSkyLight=true;
      march.minStepSize=22;
      march.maxStepSize=95;
      march.maxIterationCountToSun=5;
      march.minSecondaryStepSize=190;
      // The tower mask supplies the large silhouette. Leave enough condensed
      // water in the core after Takram erodes its boundary with 3-D noise.
      low.shapeAmount=.72;
      low.shapeDetailAmount=.55;
      low.densityScale=.18*lowActivity;
    }
    if(['native','placement'].includes(cloudComparisonMode)&&nativeCloudLayers){
      nativeCloudLayers.forEach((layer,i)=>volumetricEffect.cloudLayers[i].copy(layer));
      volumetricEffect.coverage=.4;
    }
    if(['conditions','soaring'].includes(cloudComparisonMode)&&nativeCloudLayers)applyConditionCloudLayers(volumetricEffect,nativeCloudLayers,{elevation,base:volumetricBase,depth:cloudDepth,highBase:highCloudBase,highCoverage:highCloudCoverage,midCoverage:middleCloudCoverage});
  }
  function applyCloudVisibility(){const useVolume=volumetricEnabled&&volumetricReady;cloudMesh.visible=!useVolume&&cloudCoverage>.001;overcast.visible=!useVolume&&cloudCoverage>.68;highCloudFallback.visible=!useVolume&&highCloudCoverage>.01;
    // The renderer's raw coverage value becomes overcast much sooner than a
    // meteorological percentage. This curve keeps scattered/broken/overcast
    // visually distinct while still allowing a true clear sky and full deck.
    // Keep blue gaps in the nearby volume while the inexpensive far cards
    // carry the denser photographic cloud population along the horizon.
    if(volumetricEffect)volumetricEffect.coverage=Math.max(Math.pow(cloudCoverage,1.2),Math.pow(highCloudCoverage,1.25)*.82);
    if(volumetricEffect&&['native','placement'].includes(cloudComparisonMode)&&nativeCloudLayers){
      nativeCloudLayers.forEach((layer,i)=>volumetricEffect.cloudLayers[i].copy(layer));
      volumetricEffect.coverage=.4;
    }
    // Takram exposes global coverage; our independently controlled layers
    // need separate values in both the view and shadow weather samples.
    thermalCloudField?.uniforms.cloudLayerCoverage.value.set(Math.pow(cloudCoverage,1.2),middleCloudCoverage,highCloudCoverage,0);
    if(['conditions','soaring'].includes(cloudComparisonMode)&&thermalCloudField)thermalCloudField.uniforms.cloudLayerCoverage.value.set(nativeCumulusCoverage(cloudCoverage),nativeCumulusCoverage(cloudCoverage),highCloudCoverage,middleCloudCoverage);
    renderer.domElement.dataset.cloudEngine=useVolume?'volumetric':volumetricEnabled?'loading':'performance';
  }
  async function initializeVolumetricClouds(){
    try{
      atmosphereGenerator=new PrecomputedTexturesGenerator(renderer);const textures=atmosphereGenerator.textures;
      volumetricEffect=new CloudsEffect(camera,{resolutionScale:.6});volumetricEffect.skipRendering=false;volumetricEffect.correctAltitude=geodeticCloudCoordinates;volumetricEffect.worldToECEFMatrix.makeTranslation(0,cloudEarthRadius+location.elevationM,0);volumetricEffect.sunDirection.copy(sunDirection);Object.assign(volumetricEffect,textures);
      // Our terrain uses ordinary scene-relative lighting instead of the
      // example's fully photometric exposure. Apply only a restrained output
      // conversion; preserve Takram's native scattering contrast and colour.
      const volumeMaterial=volumetricEffect.cloudsPass.currentMaterial;
      volumeMaterial.fragmentShader=shadeCloudVolume(alignCloudCameraHeight(stabilizeCloudCoordinates(volumeMaterial.fragmentShader)));
      if(cloudWorkOptimization&&new URLSearchParams(window.location.search).get('cloudwork')!=='reference'){
        try{
          const view=skipUnusedClearSkyShadowLength(volumeMaterial.fragmentShader);
          const resolve=skipUnusedShadowLengthResolve(volumetricEffect.cloudsPass.resolveMaterial.fragmentShader);
          volumeMaterial.fragmentShader=view;volumetricEffect.cloudsPass.resolveMaterial.fragmentShader=resolve;
          volumetricEffect.cloudsPass.resolveMaterial.needsUpdate=true;
          renderer.domElement.dataset.cloudWorkOptimization='unused-shadow-length-work';
        }
        catch(error){renderer.domElement.dataset.cloudWorkOptimization='unsupported';console.warn('Keeping original cloud shader: optimization anchor changed',error);}
      }else renderer.domElement.dataset.cloudWorkOptimization='reference';
      const shadowMaterial=volumetricEffect.shadowPass.currentMaterial;
      shadowMaterial.fragmentShader=stabilizeCloudCoordinates(shadowMaterial.fragmentShader);
      if(skyShowcase)for(const material of [volumeMaterial,shadowMaterial]){
        const distributed=varyCloudClusters(varyCloudDistribution(material.fragmentShader),{showcase:true});
        material.fragmentShader=addShowcaseCloudCorridor(distributed);
        Object.assign(material.uniforms,corridorUniforms);
      }
      // Keep Takram's weather field identical for visible and shadow rays.
      // Mip-dependent coverage changes density with view derivatives.
      volumeMaterial.fragmentShader=volumeMaterial.fragmentShader.replace('outputColor = color;',`
      // Convert native atmospheric radiance to scene exposure without a grey
      // pedestal or a second tone curve. AgX handles highlights downstream.
      // Retain premultiplied alpha and the actual sun/sky lighting contrast.
      color.rgb=max(color.rgb,vec3(0.0))*10.0;
      outputColor = color;`);
      if(skyShowcase){
        volumeMaterial.uniforms.showcaseCloudHorizon={value:scene.fog.color};
        volumeMaterial.fragmentShader=blendShowcaseCloudHorizon(volumeMaterial.fragmentShader);
      }
      if(!skyShowcase){
        volumeMaterial.uniforms.gameplayCloudHorizon={value:scene.fog.color};
        nativeCloudLayers=volumetricEffect.cloudLayers.map(layer=>layer.clone());
        cloudComparisonShaders={native:{view:volumeMaterial.fragmentShader,shadow:volumetricEffect.shadowPass.currentMaterial.fragmentShader},custom:null};
        const flightView=stabilizeFlightClouds(volumeMaterial.fragmentShader);
        const flightShadow=stabilizeFlightClouds(volumetricEffect.shadowPass.currentMaterial.fragmentShader);
        cloudComparisonShaders.conditions={view:varyCloudDistribution(injectConditionCoverage(flightView)),shadow:varyCloudDistribution(injectConditionCoverage(flightShadow))};
        cloudComparisonShaders.placement={view:thermalCloudField.injectPlacement(volumeMaterial.fragmentShader),shadow:thermalCloudField.injectPlacement(volumetricEffect.shadowPass.currentMaterial.fragmentShader)};
        cloudComparisonShaders.soaring={view:varyCloudDistribution(thermalCloudField.injectSoaring(flightView)),shadow:varyCloudDistribution(thermalCloudField.injectSoaring(flightShadow))};
        for(const mode of ['conditions','soaring'])cloudComparisonShaders[mode].view=blendNativeCloudAtmosphere(cloudComparisonShaders[mode].view);
        for(const mode of ['conditions','soaring'])for(const pass of ['view','shadow'])cloudComparisonShaders[mode][pass]=varyCloudClusters(cloudComparisonShaders[mode][pass]);
        volumeMaterial.uniforms.cloudClusterStrength={value:1};
        volumetricEffect.shadowPass.currentMaterial.uniforms.cloudClusterStrength=volumeMaterial.uniforms.cloudClusterStrength;
        volumeMaterial.uniforms.gameplayAerialStrength={value:1};
        volumeMaterial.uniforms.gameplayFogDensity={value:scene.fog.density};
        volumeMaterial.uniforms.gameplayCloudRange={value:25000};
        volumeMaterial.fragmentShader=blendGameplayCloudHorizon(volumeMaterial.fragmentShader);
        volumeMaterial.fragmentShader=stabilizeCloudWeather(volumeMaterial.fragmentShader);
        volumetricEffect.shadowPass.currentMaterial.fragmentShader=stabilizeCloudWeather(volumetricEffect.shadowPass.currentMaterial.fragmentShader);
        volumeMaterial.fragmentShader=thermalCloudField.inject(volumeMaterial.fragmentShader);
        volumetricEffect.shadowPass.currentMaterial.fragmentShader=thermalCloudField.inject(volumetricEffect.shadowPass.currentMaterial.fragmentShader);
        Object.assign(volumeMaterial.uniforms,thermalCloudField.uniforms);
        Object.assign(volumetricEffect.shadowPass.currentMaterial.uniforms,thermalCloudField.uniforms);
        cloudComparisonShaders.custom={view:volumeMaterial.fragmentShader,shadow:volumetricEffect.shadowPass.currentMaterial.fragmentShader};
      }
      volumetricEffect.shadowPass.currentMaterial.needsUpdate=true;
      volumeMaterial.needsUpdate=true;
      const weather=new LocalWeather(),shape=new CloudShape(),detail=new CloudShapeDetail(),turbulenceMap=new Turbulence();volumetricResources.push(weather,shape,detail,turbulenceMap);volumetricEffect.localWeatherTexture=weather;volumetricEffect.shapeTexture=shape;volumetricEffect.shapeDetailTexture=detail;volumetricEffect.turbulenceTexture=turbulenceMap;applyVolumetricSettings();
      await atmosphereGenerator.update();
      if(environmentDisposed)return false;
      installScatteringSky(sky,reflectionSky,textures,volumetricEffect.worldToECEFMatrix,geodeticCloudCoordinates,flightVisibility);
      skyReflectionDirty=true;renderer.domElement.dataset.skyEngine='bruneton';
      weather.render(renderer);shape.render(renderer);detail.render(renderer);turbulenceMap.render(renderer);const blueNoise=await loadBlueNoise();if(environmentDisposed)return false;volumetricEffect.stbnTexture=blueNoise;
      // Terrain clipmaps use stencil rejection to guarantee that only one LOD
      // owns a pixel. The composer's offscreen targets must preserve that
      // attachment or overlapping elevation meshes flicker after postprocess.
      for(const [name,pass] of [['cloud shadow maps',volumetricEffect.shadowPass],['cloud raymarch + resolve',volumetricEffect.cloudsPass]]){
        const update=pass.update.bind(pass);pass.update=(...args)=>passProfiler.measure(name,()=>update(...args));
      }
      cloudComposer=new EffectComposer(renderer,{frameBufferType:THREE.HalfFloatType,stencilBuffer:true});const scenePass=new RenderPass(scene,camera);const drawScenery=scenePass.render.bind(scenePass);scenePass.render=(...args)=>passProfiler.measure('main scenery',()=>drawScenery(...args));scenePass.clearPass.stencil=true;cloudComposer.addPass(scenePass);cloudComposer.addPass(new EffectPass(camera,volumetricEffect));const viewport=renderer.getSize(new THREE.Vector2());cloudComposer.setSize(viewport.x,viewport.y);volumetricReady=true;applyVolumetricSettings();applyCloudVisibility();if(!skyShowcase)setCloudComparisonMode(cloudComparisonMode);onCloudsReady?.(volumetricEffect);return true;
    }catch(error){console.warn('Volumetric clouds unavailable; using performance clouds.',error);volumetricEnabled=false;applyCloudVisibility()}
  }
  let cloudInspectionTick=null;
  let environmentDisposed=false;
  const ready=initializeVolumetricClouds();
  ready.then(()=>{
    if(!new URLSearchParams(window.location.search).has('cloudinspect')||!volumetricReady)return;
    const mode=cloudComparisonMode;
    cloudInspectionTick=installCloudInspection({effect:volumetricEffect,camera,authoredCoverage:()=>cloudCoverage,
      reset:()=>setCloudComparisonMode(mode),
      nativeShader:{view:injectConditionCoverage(cloudComparisonShaders.native.view),shadow:injectConditionCoverage(cloudComparisonShaders.native.shadow)}});
  });
  // Independent temporal history for the mirrored view; never reuse the
  // main camera's cloud history or render a second full-size scene composer.
  let waterCloudEffect=null,waterCloudDepth=null,waterCloudSize=0;
  function renderWaterClouds(reflectionCamera,size){
    if(!volumetricReady||!volumetricEnabled)return null;
    if(!waterCloudEffect){
      waterCloudEffect=new CloudsEffect(reflectionCamera,{resolutionScale:skyShowcase?.5:GAMEPLAY_REFLECTION_QUALITY.cloudResolutionScale});
      waterCloudEffect.initialize(renderer,false,THREE.HalfFloatType);
      waterCloudDepth=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);waterCloudDepth.needsUpdate=true;
      waterCloudEffect.setDepthTexture(waterCloudDepth,THREE.BasicDepthPacking);
      Object.assign(waterCloudEffect,atmosphereGenerator.textures);
      waterCloudEffect.qualityPreset='low';waterCloudEffect.resolutionScale=skyShowcase?.5:GAMEPLAY_REFLECTION_QUALITY.cloudResolutionScale;
      // The mirror camera moves/cuts independently. Interleaved upscaling
      // stretches old cloud samples across the fjord during close flybys.
      waterCloudEffect.temporalUpscale=false;
      waterCloudEffect.lightShafts=false;
      waterCloudEffect.cloudsPass.currentMaterial.fragmentShader=volumetricEffect.cloudsPass.currentMaterial.fragmentShader;
      if(skyShowcase)Object.assign(waterCloudEffect.cloudsPass.currentMaterial.uniforms,corridorUniforms);
      if(skyShowcase)waterCloudEffect.cloudsPass.currentMaterial.uniforms.showcaseCloudHorizon={value:scene.fog.color};
      if(!skyShowcase)for(const key of ['gameplayCloudHorizon','gameplayFogDensity','gameplayCloudRange','gameplayAerialStrength','cloudClusterStrength'])waterCloudEffect.cloudsPass.currentMaterial.uniforms[key]=volumetricEffect.cloudsPass.currentMaterial.uniforms[key];
      if(!skyShowcase)Object.assign(waterCloudEffect.cloudsPass.currentMaterial.uniforms,thermalCloudField.uniforms);
      waterCloudEffect.cloudsPass.currentMaterial.needsUpdate=true;
    }
    if(waterCloudSize!==size){waterCloudEffect.setSize(size,size);waterCloudSize=size;}
    waterCloudEffect.mainCamera=reflectionCamera;
    waterCloudEffect.correctAltitude=volumetricEffect.correctAltitude;
    waterCloudEffect.worldToECEFMatrix.copy(volumetricEffect.worldToECEFMatrix);
    waterCloudEffect.sunDirection.copy(volumetricEffect.sunDirection);
    // Copy offsets as well as textures, so cloud drift cannot diverge.
    for(const [key,uniform] of Object.entries(volumetricEffect.parameterUniforms)){
      const target=waterCloudEffect.parameterUniforms[key];if(!target)continue;
      if(target.value?.copy&&!target.value.isTexture)target.value.copy(uniform.value);else target.value=uniform.value;
    }
    for(let i=0;i<volumetricEffect.cloudLayers.length;i++)waterCloudEffect.cloudLayers[i].copy(volumetricEffect.cloudLayers[i]);
    waterCloudEffect.stbnTexture=volumetricEffect.stbnTexture;
    waterCloudEffect.skyLightScale=volumetricEffect.skyLightScale;
    // Mirror the visible cloud model, not the low preset's unrelated haze,
    // phase function and un-eroded shape. Keep the reflection sampling budget.
    waterCloudEffect.haze=volumetricEffect.haze;
    waterCloudEffect.shapeDetail=volumetricEffect.shapeDetail;
    waterCloudEffect.clouds.accuratePhaseFunction=volumetricEffect.clouds.accuratePhaseFunction;
    waterCloudEffect.clouds.accurateSunSkyLight=volumetricEffect.clouds.accurateSunSkyLight;
    waterCloudEffect.clouds.maxRayDistance=skyShowcase?SHOWCASE_CLOUD_RANGE:volumetricEffect.clouds.maxRayDistance;
    waterCloudEffect.clouds.maxIterationCount=160;
    waterCloudEffect.clouds.minStepSize=60;
    waterCloudEffect.clouds.maxStepSize=240;
    waterCloudEffect.clouds.perspectiveStepScale=1.012;
    passProfiler.measure('reflected clouds',()=>waterCloudEffect.update(renderer,null,0));
    return waterCloudEffect.uniforms.get('cloudsBuffer').value;
  }

  function update(worldPosition,time,cloudTime=time){sunlight.position.copy(worldPosition).addScaledVector(sunDirection,6000);sunlight.target.position.copy(worldPosition);skyFill.position.copy(worldPosition).addScaledVector(fillDirection,3500);skyFill.target.position.copy(worldPosition);sunDisc.position.copy(worldPosition).addScaledVector(sunDirection,9000);if(!inlandWater){water.position.x=worldPosition.x;water.position.z=worldPosition.z}waterUniforms.uTime.value=time;gameplayWater?.setTime(time);waterSystem?.update(time,renderer);summerWater?.update(renderer,time,windKts);cloudRoot.position.x=worldPosition.x*.08;cloudRoot.position.z=worldPosition.z*.08;overcast.position.x=worldPosition.x;overcast.position.z=worldPosition.z;overcastUniforms.uTime.value=cloudTime;highCloudFallback.position.x=worldPosition.x;highCloudFallback.position.z=worldPosition.z;highCloudUniforms.uTime.value=cloudTime;updateThermalAssistant(time,worldPosition);}
  function render(deltaTime){
    passProfiler.begin();
    cloudInspectionTick?.();
    // Main terrain consumes the previous completed map and its matching matrices.
    onTerrainShadow?.(volumetricReady&&volumetricEnabled&&!volumetricEffect.skipRendering?{shadow:volumetricEffect.atmosphereShadow,sun:sunDirection,radius:cloudEarthRadius,elevation:location.elevationM}:null);
    // The showcase travels kilometres. A fixed sky sphere introduces false
    // solar parallax, moving the bright disk away from the glare visibility
    // probe. Sky directions must remain camera-centred like an infinite sky.
    camera.getWorldPosition(sky.position);
    camera.getWorldDirection(fogViewDirection);
    horizonColour(skyUniforms.uHorizon.value,skyUniforms.uWarmHorizon.value,skyUniforms.uGolden.value,fogViewDirection,sunDirection,scene.fog.color);
    if(skyReflectionDirty&&performance.now()-lastSkyReflectionUpdate>250){
      const previous=skyReflection;
      skyReflection=pmrem.fromScene(reflectionSkyScene,.035,.1,100000);
      scene.environment=skyReflection.texture;previous.dispose();skyReflectionDirty=false;lastSkyReflectionUpdate=performance.now();
    }
    updateGroundShadow();
    return withFrameMatrices(scene,()=>{
    const compositeForeground=hasVisibleForeground(foregroundObject,foregroundGlassObjects),volumeActive=volumetricEnabled&&volumetricReady&&cloudComposer;
    const compositeMode=compositeForeground?'foreground':'scenery-direct';
    if(renderer.domElement.dataset.foregroundComposite!==compositeMode)renderer.domElement.dataset.foregroundComposite=compositeMode;
    if(compositeForeground||!volumeActive){
     renderer.getDrawingBufferSize(canopyTransmissionSize);
     if(cockpitComposite.width!==canopyTransmissionSize.x||cockpitComposite.height!==canopyTransmissionSize.y)cockpitComposite.setSize(canopyTransmissionSize.x,canopyTransmissionSize.y);
     if(canopyComposite.width!==canopyTransmissionSize.x||canopyComposite.height!==canopyTransmissionSize.y)canopyComposite.setSize(canopyTransmissionSize.x,canopyTransmissionSize.y);
    }
    outputMaterial.uniforms.tScene.value=cockpitComposite.texture;
    const destination=renderer.getRenderTarget();if(compositeForeground||!volumeActive)renderer.setRenderTarget(cockpitComposite);
    const captureForeground=()=>{
      if(!foregroundObject)return;
      foregroundObject.getWorldPosition(foregroundWorldPosition);foregroundScreenPosition.copy(foregroundWorldPosition).project(camera);renderer.getDrawingBufferSize(drawingBufferSize);
      const centerX=(foregroundScreenPosition.x*.5+.5)*drawingBufferSize.x,centerY=(foregroundScreenPosition.y*.5+.5)*drawingBufferSize.y;
      foregroundCaptureOrigin.set(THREE.MathUtils.clamp(Math.round(centerX-foregroundCaptureSize*.5),0,Math.max(0,drawingBufferSize.x-foregroundCaptureSize)),THREE.MathUtils.clamp(Math.round(centerY-foregroundCaptureSize*.5),0,Math.max(0,drawingBufferSize.y-foregroundCaptureSize)));
      renderer.copyTextureToTexture(cockpitComposite.texture,foregroundCaptureTexture,new THREE.Box2(foregroundCaptureOrigin,foregroundCaptureOrigin.clone().addScalar(foregroundCaptureSize)));
      renderer.setRenderTarget(cockpitComposite);
    };
    const renderCanopy=()=>{
      // The glass layer receives the shadow already drawn by the opaque
      // cockpit. Rebuilding it here would clear the layer-1 caster map.
      renderer.shadowMap.autoUpdate=false;
      camera.layers.set(2);
      const needsReflectionPass=foregroundGlassObjects.some(mesh=>mesh.visible&&mesh.material.uniforms?.uReflectionPass);
      if(needsReflectionPass){
      const width=Math.ceil(canopyTransmissionSize.x/2),height=Math.ceil(canopyTransmissionSize.y/2);
      if(canopyReflectionBuffer.width!==width||canopyReflectionBuffer.height!==height)canopyReflectionBuffer.setSize(width,height);
      for(const mesh of foregroundGlassObjects)if(mesh.material.uniforms?.uReflectionPass){mesh.material.uniforms.uReflectionPass.value=1;mesh.material.uniforms.uReflectionBuffer.value=null;}
      renderer.setRenderTarget(canopyReflectionBuffer);renderer.clear();passProfiler.measure('canopy reflections',()=>renderer.render(scene,camera));
      for(const mesh of foregroundGlassObjects)if(mesh.material.uniforms?.uReflectionPass){mesh.material.uniforms.uReflectionPass.value=0;mesh.material.uniforms.uReflectionBuffer.value=canopyReflectionBuffer.texture;}
      }
      // The near wall of double-sided acrylic must occlude its far wall.
      passProfiler.measure('canopy background copy',()=>{
       if(directHdrCopy)copyHdrColor(renderer,cockpitComposite,canopyComposite);
       else{renderer.setRenderTarget(canopyComposite);copyMaterial.uniforms.tScene.value=cockpitComposite.texture;outputQuad.material=copyMaterial;renderer.render(outputScene,outputCamera);outputQuad.material=outputMaterial;}
      });renderer.clearDepth();
      passProfiler.measure('canopy transmission',()=>renderer.render(scene,camera));outputMaterial.uniforms.tScene.value=canopyComposite.texture;
    };
    if(volumeActive){
      // Temporal reprojection cannot infer velocity for the moving aircraft and
      // otherwise leaves repeated silhouettes at cloud edges. Render the world
      // and volumetrics first, then composite the aircraft at full resolution.
      const layerMask=camera.layers.mask,autoClear=renderer.autoClear,shadowAutoUpdate=renderer.shadowMap.autoUpdate;
      // Original aircraft meshes cast only in the foreground pass. Layer-0
      // shadow-only copies supply the separate sun-aligned ground shadow.
      foregroundObject?.traverse(child=>{if(child.isMesh)child.castShadow=false});
      camera.layers.set(0);const lastPass=cloudComposer.passes[cloudComposer.passes.length-1];lastPass.renderToScreen=false;renderSceneryPass(camera,compositeForeground,()=>passProfiler.measure('scenery + clouds',()=>cloudComposer.render(deltaTime)));
      if(compositeForeground){
       renderer.setRenderTarget(cockpitComposite);copyMaterial.uniforms.tScene.value=cloudComposer.outputBuffer.texture;outputQuad.material=copyMaterial;renderer.render(outputScene,outputCamera);outputQuad.material=outputMaterial;
       captureForeground();renderer.autoClear=false;renderer.clearDepth();
       foregroundObject?.traverse(child=>{if(child.isMesh)child.castShadow=child.userData.foregroundCastsShadow===true});
       renderer.shadowMap.autoUpdate=true;camera.layers.set(1);passProfiler.measure('opaque aircraft + shadows',()=>renderer.render(scene,camera));if(foregroundGlassObjects.length)renderCanopy();
       foregroundObject?.traverse(child=>{if(child.isMesh)child.castShadow=false});
      }else{
       // Pure scenery needs no HDR copies, MSAA resolve or empty canopy passes.
       outputMaterial.uniforms.tScene.value=cloudComposer.outputBuffer.texture;
      }
      camera.layers.mask=layerMask;renderer.shadowMap.autoUpdate=shadowAutoUpdate;renderer.autoClear=autoClear;
    }else if(compositeForeground&&foregroundObject){
      const layerMask=camera.layers.mask,autoClear=renderer.autoClear,shadowAutoUpdate=renderer.shadowMap.autoUpdate;
      foregroundObject.traverse(child=>{if(child.isMesh)child.castShadow=false});
      // EffectComposer disables autoClear even when volumetric clouds are bypassed.
      // The previous frame left aircraft depth in this same target.
      renderer.clear(true,true,true);
      camera.layers.set(0);renderSceneryPass(camera,true,()=>renderer.render(scene,camera));captureForeground();renderer.autoClear=false;renderer.clearDepth();
      foregroundObject.traverse(child=>{if(child.isMesh)child.castShadow=child.userData.foregroundCastsShadow===true});
      renderer.shadowMap.autoUpdate=true;camera.layers.set(1);passProfiler.measure('opaque aircraft + shadows',()=>renderer.render(scene,camera));if(foregroundGlassObjects.length)renderCanopy();
      foregroundObject.traverse(child=>{if(child.isMesh)child.castShadow=false});
      camera.layers.mask=layerMask;renderer.shadowMap.autoUpdate=shadowAutoUpdate;renderer.autoClear=autoClear;
    }else {renderer.clear(true,true,true);renderer.render(scene,camera);}
    sunGlare.update(renderer,outputMaterial.uniforms.tScene.value,camera,sunDirection);
    renderer.setRenderTarget(destination);const finalAutoClear=renderer.autoClear;renderer.autoClear=true;renderer.render(outputScene,outputCamera);renderer.autoClear=finalAutoClear;
    });
  }
  let groundShadow=null,groundHeight=()=>null;
  function setGroundHeightSampler(sample){groundHeight=sample;}
  function updateGroundShadow(){
    if(!foregroundObject||!groundShadow)return;
    foregroundObject.getWorldPosition(foregroundWorldPosition);
    const settings=groundShadowSettings(foregroundWorldPosition,sunDirection,groundHeight),c=sunlight.shadow.camera;
    groundShadow.update(settings.strength>.001);sunlight.shadow.intensity=settings.strength;
    c.left=c.bottom=-settings.extent;c.right=c.top=settings.extent;c.updateProjectionMatrix();
    sunlight.shadow.radius=settings.radius??1.5;sunlight.shadow.normalBias=.035;sunlight.shadow.bias=-.000005;
    // Molde's buildings need a ground shadow footprint even when the glider
    // is high enough for its own small shadow to disappear. The old 28–44 m
    // aircraft-only frustum left almost the entire city unshadowed.
    // A club apron needs building and parked-aircraft shadows even while the
    // flying aircraft is distant. Keep this compact map around the facilities
    // when the viewer is on the ground or on a low approach at Bjorli.
    if(location.icao==='ENLB'&&Math.hypot(camera.position.x-245,camera.position.z-235)<1000){
      const floor=groundHeight(camera.position.x,camera.position.z);
      if(Number.isFinite(floor)&&floor!==null&&camera.position.y-floor<250){
        const extent=145;c.left=c.bottom=-extent;c.right=c.top=extent;c.updateProjectionMatrix();
        sunlight.target.position.set(245,0,235);sunlight.position.copy(sunlight.target.position).addScaledVector(sunDirection,6000);
        sunlight.shadow.intensity=.62*(1-cloudCoverage*.45)*THREE.MathUtils.smoothstep(sunDirection.y,.035,.16);
        sunlight.shadow.radius=1.8;sunlight.shadow.normalBias=.035;sunlight.shadow.bias=-.000005;
      }
    }
    if(location.icao==='ENML'){
      const ground=groundHeight(foregroundWorldPosition.x,foregroundWorldPosition.z);
      if(Number.isFinite(ground)&&ground!==null&&foregroundWorldPosition.y-ground>120){
        const blend=THREE.MathUtils.smoothstep(foregroundWorldPosition.y-ground,120,240);
        const extent=THREE.MathUtils.lerp(settings.extent,550,blend);c.left=c.bottom=-extent;c.right=c.top=extent;c.updateProjectionMatrix();
        sunlight.target.position.set(foregroundWorldPosition.x,THREE.MathUtils.lerp(foregroundWorldPosition.y,ground,blend),foregroundWorldPosition.z);
        // Snap to shadow texels to keep facades stable as the aircraft moves.
        const texel=extent*2/sunlight.shadow.mapSize.x;
        sunlight.target.position.x=Math.round(sunlight.target.position.x/texel)*texel;
        sunlight.target.position.z=Math.round(sunlight.target.position.z/texel)*texel;
        sunlight.position.copy(sunlight.target.position).addScaledVector(sunDirection,6000);
        sunlight.shadow.intensity=THREE.MathUtils.lerp(settings.strength,.48*(1-cloudCoverage*.55)*THREE.MathUtils.smoothstep(sunDirection.y,.035,.16),blend);
        sunlight.shadow.radius=THREE.MathUtils.lerp(settings.radius??1.5,2,blend);sunlight.shadow.normalBias=THREE.MathUtils.lerp(.035,.12,blend);
      }
    }
  }
  function resize(width,height){cloudComposer?.setSize(width,height)}
  let daylightScale={direct:1,diffuse:1};
  function updateCloudDaylight(){
    const next=cloudDaylight(cloudCoverage,middleCloudCoverage,highCloudCoverage,cloudDepth);
    sunlight.intensity*=next.direct/daylightScale.direct;
    hemi.intensity*=next.diffuse/daylightScale.diffuse;
    daylightScale=next;
  }
  function setCloudCover(amount){amount=THREE.MathUtils.clamp(amount,0,1);cloudCoverage=amount;cloudUniforms.uCoverage.value=amount;cloudUniforms.uScale.value=.72+amount*.58;overcastUniforms.uCoverage.value=amount;updateCloudDaylight();
    // Broken/overcast regional cloud is not solely solar convection: otherwise
    // its own shading would extinguish the entire sky at high cover settings.
    if(thermalCloudField)thermalCloudField.uniforms.thermalCloudCoupling.value=1-THREE.MathUtils.smoothstep(amount,.65,.95);
    applyVolumetricSettings();applyCloudVisibility()}
  function setCloudRendering(mode){volumetricEnabled=mode!=='performance';applyCloudVisibility()}
  function setCloudQuality(value){cloudQuality=['low','medium','high','cinematic'].includes(value)?value:'medium';gameplayCloudScale=null;applyVolumetricSettings()}
  function setCloudRealism(amount){cloudRealism=THREE.MathUtils.clamp(amount,0,1);applyVolumetricSettings()}
  function setCloudLayer(base,depth,{street=false}={}){showcaseCloudStreet=skyShowcase&&street;volumetricBase=THREE.MathUtils.clamp(base,500,3500);cloudDepth=THREE.MathUtils.clamp(depth,0,skyShowcase&&sceneryCloudRendering?4000:2400);updateCloudDaylight();volumetricEffect?.worldToECEFMatrix.makeTranslation(0,cloudEarthRadius+location.elevationM,0);applyVolumetricSettings()}
  function setHighCloudLayer(coverage,base,midCoverage=middleCloudCoverage){middleCloudCoverage=THREE.MathUtils.clamp(midCoverage,0,1);highCloudCoverage=THREE.MathUtils.clamp(coverage,0,1);highCloudBase=THREE.MathUtils.clamp(base,4000,11000);highCloudUniforms.uCoverage.value=highCloudCoverage;highCloudFallback.position.y=highCloudBase;updateCloudDaylight();applyVolumetricSettings();applyCloudVisibility()}
  // Calibrated for mountain flying: retain ridge separation at the stated
  // visibility while still allowing the far terrain to converge into haze.
  function setVisibility(km){
    const range=THREE.MathUtils.clamp(km,10,150);
    flightVisibility.value=range;
    const clearAir=THREE.MathUtils.smoothstep(range,105,145);
    scene.fog.density=(skyShowcase?1.7:1.4)*(1-.30*clearAir)/(range*1000);
    const uniform=volumetricEffect?.cloudsPass.currentMaterial.uniforms.gameplayFogDensity;
    if(uniform)uniform.value=scene.fog.density;
  }
  function setTimeOfDay(localHour,showcaseFill=true,instant=null,refreshReflection=true){
    lastLightingInstant=instant;lastShowcaseFill=showcaseFill;
    // Nordic midsummer sunset is later than the gameplay menu's 21:00 limit.
    currentLocalHour=THREE.MathUtils.clamp(localHour,0,24);const utc=currentLocalHour-(location.utcOffsetHours??0),updated=solarDirection(instant?new Date(instant):new Date(Date.UTC(2026,6,15)+Math.round(utc*3600000)),location.lat,location.lon);sunDirection.copy(updated);
    sunGlare.outputUniforms.glareStrength.value=skyShowcase&&!showcaseFill&&currentLocalHour>21?.85:1;
    sunGlare.outputUniforms.cinematicFlare.value=skyShowcase&&!showcaseFill&&currentLocalHour>21?1:0;
    skyUniforms.uSun.value.copy(sunDirection);cloudUniforms.uSunDirection.value.copy(sunDirection);waterUniforms.uSunDirection.value.copy(sunDirection);if(volumetricEffect)volumetricEffect.sunDirection.copy(sunDirection);
    const palette=skyPalette(sunDirection.y,landingDaylight),{daylight,highSun,golden}=palette;
    const lighting=daylightLightingTrial(palette,daylightTrialEnabled&&!skyShowcase);
    skyUniforms.uZenith.value.copy(palette.zenith);skyUniforms.uUpper.value.copy(palette.upper);skyUniforms.uHorizon.value.copy(palette.horizon);skyUniforms.uGolden.value=golden;
    scene.fog.color.copy(palette.horizon);waterUniforms.uHorizon.value.copy(palette.horizon);waterUniforms.uZenith.value.copy(palette.upper);waterUniforms.uGolden.value=golden;
    hemi.color.copy(palette.upper).lerp(new THREE.Color(0xcce8f8),.55*daylight);hemi.groundColor.set(0x4f5944).multiplyScalar(.4+.6*daylight);ambient.color.copy(palette.ambient);skyFill.color.copy(palette.fill);
    if(refreshReflection)skyReflectionDirty=true;
    sunlight.color.copy(new THREE.Color(0xffa15f)).lerp(new THREE.Color(0xfff9ec),highSun);sunlight.intensity=daylight*(.38+1.52*Math.sqrt(highSun));hemi.intensity=.3+.48*daylight;ambient.intensity=.035+.02*daylight;skyFill.intensity=.06+.06*daylight;scene.environmentIntensity=.17+.19*daylight;baseToneMappingExposure=1.035+.055*(1-highSun);renderer.toneMappingExposure=baseToneMappingExposure;
    sunlight.intensity*=lighting.sun;hemi.intensity*=lighting.sky;
    hemi.color.lerp(new THREE.Color(0xdde6ec),lighting.neutralFill);
    skyFill.color.lerp(new THREE.Color(0xdde6ec),lighting.neutralFill);
    scene.environmentIntensity*=lighting.environment;
    baseToneMappingExposure*=lighting.exposure;renderer.toneMappingExposure=baseToneMappingExposure;
    fillDirection.set(-sunDirection.x,.62,-sunDirection.z).normalize();sunDisc.material.opacity=daylight*(.62+.28*highSun);sunDisc.visible=sunDirection.y>-.06;
    // Showcase-only golden-hour fill: reveal shaded valley walls without
    // lifting exposure, ambient illumination or flattening direct shadows.
    if(skyShowcase&&showcaseFill){hemi.intensity*=1.15;skyFill.intensity*=1.12;}
    if(landingDaylight){
      // Lift sky-lit terrain without increasing the direct sun or cloud exposure.
      hemi.intensity*=1+.16*highSun;
      skyFill.intensity*=1+.10*highSun;
      hemi.color.b*=1+.04*highSun;
    }
    daylightScale={direct:1,diffuse:1};updateCloudDaylight();
    fallbackDirect.value.copy(sunlight.color).multiplyScalar(.08+.92*daylight);
    fallbackSky.value.copy(palette.ambient).lerp(new THREE.Color(0xffffff),.5*daylight);
  }
  function getAircraftWeather(position){
    return aircraftWeather({cover:cloudCoverage,highCover:highCloudCoverage,midCover:skyShowcase?0:middleCloudCoverage,highBase:highCloudBase,base:volumetricBase,depth:cloudDepth,altitude:position.y,sunHeight:sunDirection.y});
  }
  let aircraftProbe=null,aircraftCloudEffect=null;
  function renderAircraftClouds(view,size,depth){
    if(!volumetricReady||!volumetricEnabled)return null;
    if(!aircraftCloudEffect){
      aircraftCloudEffect=new CloudsEffect(view,{resolutionScale:.5});
      aircraftCloudEffect.initialize(renderer,false,THREE.HalfFloatType);
      Object.assign(aircraftCloudEffect,atmosphereGenerator.textures);
      aircraftCloudEffect.qualityPreset='low';
      aircraftCloudEffect.resolutionScale=.5;
      aircraftCloudEffect.temporalUpscale=false;
      aircraftCloudEffect.lightShafts=false;
      // Every cube face has a different view; never blend face histories.
      aircraftCloudEffect.cloudsPass.resolveMaterial.uniforms.temporalAlpha.value=1;
      aircraftCloudEffect.cloudsPass.currentMaterial.fragmentShader=volumetricEffect.cloudsPass.currentMaterial.fragmentShader;
      if(skyShowcase)Object.assign(aircraftCloudEffect.cloudsPass.currentMaterial.uniforms,corridorUniforms);
      if(skyShowcase)aircraftCloudEffect.cloudsPass.currentMaterial.uniforms.showcaseCloudHorizon={value:scene.fog.color};
      if(!skyShowcase)for(const key of ['gameplayCloudHorizon','gameplayFogDensity','gameplayCloudRange','gameplayAerialStrength','cloudClusterStrength'])aircraftCloudEffect.cloudsPass.currentMaterial.uniforms[key]=volumetricEffect.cloudsPass.currentMaterial.uniforms[key];
      if(!skyShowcase)Object.assign(aircraftCloudEffect.cloudsPass.currentMaterial.uniforms,thermalCloudField.uniforms);
      aircraftCloudEffect.cloudsPass.currentMaterial.needsUpdate=true;
      aircraftCloudEffect.setSize(size,size);
    }
    const effect=aircraftCloudEffect;
    effect.mainCamera=view;effect.setDepthTexture(depth,THREE.BasicDepthPacking);
    effect.correctAltitude=volumetricEffect.correctAltitude;
    effect.worldToECEFMatrix.copy(volumetricEffect.worldToECEFMatrix);
    effect.sunDirection.copy(volumetricEffect.sunDirection);
    for(const [key,uniform] of Object.entries(volumetricEffect.parameterUniforms)){
      const target=effect.parameterUniforms[key];if(!target)continue;
      if(target.value?.copy&&!target.value.isTexture)target.value.copy(uniform.value);else target.value=uniform.value;
    }
    for(let i=0;i<volumetricEffect.cloudLayers.length;i++)effect.cloudLayers[i].copy(volumetricEffect.cloudLayers[i]);
    effect.stbnTexture=volumetricEffect.stbnTexture;
    effect.skyLightScale=volumetricEffect.skyLightScale;
    effect.shapeDetail=volumetricEffect.shapeDetail;effect.turbulence=volumetricEffect.turbulence;effect.haze=volumetricEffect.haze;
    effect.clouds.accurateSunSkyLight=volumetricEffect.clouds.accurateSunSkyLight;
    effect.clouds.accuratePhaseFunction=volumetricEffect.clouds.accuratePhaseFunction;
    effect.clouds.maxRayDistance=volumetricEffect.clouds.maxRayDistance;
    effect.clouds.maxIterationCount=160;effect.clouds.minStepSize=60;effect.clouds.maxStepSize=240;
    effect.update(renderer,null,0);
    return effect.uniforms.get('cloudsBuffer').value;
  }
  function captureAircraftWeather(position,cube,options={}){
    aircraftProbe??=createAircraftCloudProbe(cube.renderTarget.width,Math.min(128,cube.renderTarget.width));
    const oldPosition=sky.position.clone(),waterRender=water.onBeforeRender;
    sky.position.copy(position);
    // Reuse the last water reflection rather than nesting six mirror captures.
    if(!gameplayWater)water.onBeforeRender=()=>{};
    try{return aircraftProbe.render(renderer,scene,cube,renderAircraftClouds,options);}
    finally{sky.position.copy(oldPosition);water.onBeforeRender=waterRender;}
  }
  function setDaylightLightingTrial(enabled){daylightTrialEnabled=Boolean(enabled);setTimeOfDay(currentLocalHour,lastShowcaseFill,lastLightingInstant);}
  function setExposureCompensation(multiplier=1){renderer.toneMappingExposure=baseToneMappingExposure*THREE.MathUtils.clamp(multiplier,.94,1.08)}
  function setWindSpeed(knots){gameplayWater?.setWind(knots,windFrom);windKts=knots;waterSystem?.setWeather(windKts,windFrom);waterUniforms.uWaterWindStrength.value=THREE.MathUtils.smoothstep(knots,0,25);applyVolumetricSettings()}
  function setWindDirection(fromDeg){gameplayWater?.setWind(windKts,fromDeg);windFrom=fromDeg;waterSystem?.setWeather(windKts,windFrom);const toward=THREE.MathUtils.degToRad(fromDeg+180);waterUniforms.uWaterWind.value.set(Math.sin(toward),-Math.cos(toward));cloudRoot.rotation.y=Math.PI/2-toward;applyVolumetricSettings()}
  const bindAircraftShadows=createAircraftShadowReceivers(camera);
  function setForegroundObject(object){foregroundObject=object;groundShadow?.dispose();groundShadow=object?createAircraftGroundShadow(scene,object):null;if(!object)return;bindAircraftShadows(object,scene.children.filter(light=>light.userData.foregroundShadowLight));object.traverse(child=>child.layers.set(1));camera.layers.enable(1);scene.traverse(child=>{if(!child.isLight)return;if(child.userData.worldOnly)child.layers.disable(1);else child.layers.enable(1);if(child.shadow?.camera){if(child.userData.foregroundShadowLight)child.shadow.camera.layers.set(1);else child.shadow.camera.layers.disable(1)}})}
  const authoredGlassRestores=[];
  function setForegroundGlassObjects(objects=[]){
    for(const restore of authoredGlassRestores.splice(0))restore();
    const authored=objects.filter(object=>(object.userData.discus2bAuthored||object.userData.discus2cImported||object.userData.as33Glass)&&object.material.isMeshPhysicalMaterial&&object.material.transmission>0);
    for(const object of authored)authoredGlassRestores.push(bindForegroundAuthoredTransmission(object,canopyTransmissionTexture,canopyTransmissionSize,canopyTransmissionDepth));
    if(authored.length||objects.some(o=>o.userData.arcusAuthoredGlass||o.userData.eurofoxGlazing))scene.traverse(light=>{
      if(!light.isLight||light.userData.worldOnly||!light.layers.isEnabled(1))return;
      const mask=light.layers.mask;light.layers.enable(2);
      authoredGlassRestores.push(()=>{light.layers.mask=mask;});
    });
    foregroundGlassObjects=objects.filter(object=>object?.material.uniforms?.uReflectionPass||object?.material.userData?.exteriorAcrylic||object?.userData.discus2bAuthored||object?.userData.discus2cImported||object?.userData.as33Glass||object?.userData.arcusAuthoredGlass);
    for(const object of foregroundGlassObjects)object.layers.set(2);
    if(foregroundGlassObjects.length)camera.layers.enable(2);
  }
  function getThermalLift(worldPosition){const dx=worldPosition.x-cloudRoot.position.x,dz=worldPosition.z-cloudRoot.position.z,c=Math.cos(cloudRoot.rotation.y),s=Math.sin(cloudRoot.rotation.y),localX=c*dx-s*dz,localZ=s*dx+c*dz,visibleLimit=Math.min(1,cloudCoverage/.72);let lift=0;for(const thermal of thermalCells){if(thermal.rank>visibleLimit)continue;const tx=localX-thermal.x,tz=localZ-thermal.z,d2=tx*tx+tz*tz,r2=thermal.radius*thermal.radius,core=Math.exp(-d2/(2*r2)),surround=Math.exp(-d2/(11.52*r2)),vertical=THREE.MathUtils.smoothstep(worldPosition.y,180,650)*(1-THREE.MathUtils.smoothstep(worldPosition.y,thermal.base-120,thermal.base+320));lift+=thermal.strength*(core-surround*.13)*vertical}return THREE.MathUtils.clamp(lift,-1.2,4.5)}
  function getNearestThermal(worldPosition){const visibleLimit=Math.min(1,cloudCoverage/.72),c=Math.cos(cloudRoot.rotation.y),s=Math.sin(cloudRoot.rotation.y);let nearest=null,best=Infinity;for(const thermal of thermalCells){if(thermal.rank>visibleLimit)continue;const x=cloudRoot.position.x+c*thermal.x+s*thermal.z,z=cloudRoot.position.z-s*thermal.x+c*thermal.z,distance=Math.hypot(x-worldPosition.x,z-worldPosition.z);if(distance<best){best=distance;nearest={x,z,distance,strength:thermal.strength}}}return nearest}
  setWindDirection(260);
  setCloudCover(.38);
  setTimeOfDay(14);
  setSoaringAssist(1);
  function dispose(){passProfiler.dispose();environmentDisposed=true;sky.geometry.dispose();sky.material.dispose();removeReflectionDiagnostic?.();cloudComposer?.dispose();volumetricEffect?.dispose();atmosphereGenerator?.dispose();thermalCloudField?.dispose();foregroundCaptureTexture.dispose();cockpitComposite.dispose();canopyComposite.dispose();canopyReflectionBuffer.dispose();outputQuad.geometry.dispose();outputMaterial.dispose();copyMaterial.dispose();if(gameplayWater)gameplayWater.dispose();else water.dispose();shoreline.texture.dispose();highCloudFallback.geometry.dispose();highCloudFallback.material.dispose();highCloudUniforms.uNoise.value.dispose();for(const resource of volumetricResources)resource.dispose()}
  function getThermals(){const limit=Math.min(1,cloudCoverage/.72),c=Math.cos(cloudRoot.rotation.y),s=Math.sin(cloudRoot.rotation.y);return thermalCells.flatMap((t,id)=>t.rank>limit?[]:[{id,x:cloudRoot.position.x+c*t.x+s*t.z,z:cloudRoot.position.z-s*t.x+c*t.z,base:t.base,radius:t.radius,strength:t.strength}]);}
  return{setDaylightLightingTrial,setCloudComparisonMode,lakeShoreline:waterPolygons?shoreline:null,setCloudShadowCaster,setValleyCloudField,setSunlitCloudPass,setCloudCorridor,setSoaringClouds,setWaterTuning,setWaterRealism,setSceneryCloudProfile,getAircraftWeather,captureAircraftWeather,skyLightColor:hemi.color,ready,update,render,renderWaterClouds,resize,setShowcaseCloudResolution,tuneCloudResolution,dispose:()=>{summerWater?.dispose();waterSystem?.dispose();aircraftProbe?.dispose();aircraftCloudEffect?.dispose();waterCloudEffect?.dispose();waterCloudDepth?.dispose();skyReflection.dispose();pmrem.dispose();sunGlare.dispose();groundShadow?.dispose();dispose();},useTerrainLift,setGroundHeightSampler,setCloudCover,setCloudRendering,setCloudQuality,setCloudRealism,setCloudLayer,setHighCloudLayer,setVisibility,setTimeOfDay,setWindSpeed,setWindDirection,setForegroundObject,setForegroundGlassObjects,setExposureCompensation,setSoaringAssist,getThermalLift,getNearestThermal,getThermals,foregroundCaptureTexture,foregroundCaptureOrigin,foregroundCaptureSize,canopyTransmissionTexture,canopyTransmissionDepth,canopyTransmissionSize,water,sunDisc,sunDirection,sunlight,cloudRoot,overcast,get clearSunIntensity(){return sunlight.intensity/daylightScale.direct;}};
}
