import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {applyLs8ExteriorFinish,createExteriorCanopyMaterial} from '../aircraft-exterior.js';
import {createCanopyCues} from '../../rendering/cockpit/canopy-cues.js';
import {bakeCockpitCube} from '../../rendering/cockpit/cockpit-static-cube.js';

const $=s=>document.querySelector(s),renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.015,2000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=1;controls.maxDistance=26;controls.maxPolarAngle=Math.PI*.49;
const hemi=new THREE.HemisphereLight(0xdcecff,0x626047,.85),sun=new THREE.DirectionalLight(0xfff4df,3);
sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-.000025;sun.shadow.normalBias=.009;sun.shadow.radius=2;
sun.shadow.camera.near=.1;sun.shadow.camera.far=40;scene.add(hemi,sun,sun.target);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),new THREE.MeshStandardMaterial({color:0x667151,roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const apron=new THREE.Mesh(new THREE.PlaneGeometry(22,27),new THREE.MeshStandardMaterial({color:0x727875,roughness:.94}));apron.rotation.x=-Math.PI/2;apron.position.y=.002;apron.receiveShadow=true;scene.add(apron);
const skyScene=new THREE.Scene(),sky=new Sky();sky.scale.setScalar(1000);sky.material.uniforms.turbidity.value=2;sky.material.uniforms.rayleigh.value=2;skyScene.add(sky);
// Sky's radiance is authored for its own exposure. Normalize the probe before
// feeding it into our glider-scale direct + indirect lighting, not twice after.
sky.material.fragmentShader=sky.material.fragmentShader.replace('vec4( texColor, 1.0 )','vec4( texColor * 0.12, 1.0 )');
const skyTarget=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
const skyCamera=new THREE.CubeCamera(.1,2000,skyTarget),pmrem=new THREE.PMREMGenerator(renderer);
let environment,capture,model,mode='exterior',lightIndex=0,glassEnabled=true,yaw=0,pitch=-.13;
const sunDirection=new THREE.Vector3(),glassMeshes=[],interiorMaterials=[],exteriorMaterials=[];
const eye=new THREE.Vector3(0,-.20,.42),worldEye=new THREE.Vector3(),inverseRotation=new THREE.Matrix3();
const blank=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);blank.needsUpdate=true;

function updateLighting(){
 const directions=[[-.55,.75,-.6],[.8,.4,-.25],[-.45,.45,.8]];
 sunDirection.fromArray(directions[lightIndex]).normalize();sky.material.uniforms.sunPosition.value.copy(sunDirection);
 skyCamera.update(renderer,skyScene);environment?.dispose();environment=pmrem.fromCubemap(skyTarget.texture);
 scene.background=skyTarget.texture;scene.environment=environment.texture;scene.environmentIntensity=.55;
 const target=mode==='cockpit'?worldEye:new THREE.Vector3(0,1.4,1.3);
 sun.target.position.copy(target);sun.position.copy(target).addScaledVector(sunDirection,18);
 const radius=mode==='cockpit'?2.1:8;
 Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius});sun.shadow.camera.updateProjectionMatrix();
 for(const m of exteriorMaterials)m.envMap=environment.texture;
 for(const m of interiorMaterials)m.userData.sunDirection.copy(sunDirection);
 if(model){
  capture?.target.dispose();capture?.depthTarget.dispose();
  capture=bakeCockpitCube(renderer,model,eye,[hemi,sun],{
   resolution:1024,captureMesh:o=>o.isMesh&&o.userData.cockpitCapture&&!o.userData.glass,
   enclosureMesh:o=>o.userData.glass&&!o.userData.instrument,
  });
  model.updateWorldMatrix(true,true);inverseRotation.setFromMatrix4(model.matrixWorld).invert();
  for(const m of interiorMaterials){
   const u=m.uniforms;u.uCockpit.value=capture.target.texture;u.uCockpitDepth.value=capture.depthTarget.texture;u.uStaticCockpit.value=1;
   u.uWorldToAircraft.value.copy(inverseRotation);u.uProbeWorldPosition.value.copy(worldEye);u.uCaptureEye.value.copy(eye);
   u.uCockpitBoxMin.value.copy(capture.bounds.min);u.uCockpitBoxMax.value.copy(capture.bounds.max);
  }
 }
}

function setView(next){
 mode=next;controls.enabled=mode!=='cockpit';
 for(const id of ['exterior','cockpit','detail'])$('#'+id).setAttribute('aria-pressed',String(id===next));
 if(mode==='cockpit'){yaw=0;pitch=-.13;camera.fov=66;camera.position.copy(worldEye);}
 else {camera.fov=43;controls.target.set(0,1.6,1);camera.position.set(mode==='detail'?3.4:8,mode==='detail'?2.7:4.5,mode==='detail'?-3.8:-9);controls.update();}
 camera.updateProjectionMatrix();
 for(const mesh of glassMeshes){mesh.material=mode==='cockpit'?mesh.userData.insideMaterial:mesh.userData.outsideMaterial;mesh.visible=glassEnabled;}
 $('#hint').textContent=mode==='cockpit'?'Drag to look around · Scroll to zoom · Static instruments':'Drag to orbit · Scroll to zoom';
 updateLighting();
}

async function load(){
 updateLighting();
 const airframeNormal=await new THREE.TextureLoader().loadAsync('/models/pa18/airframe-normal.png');airframeNormal.flipY=false;
 model=(await new GLTFLoader().loadAsync('/models/pa18/pa18-bush-preview.glb')).scene;
 // Nose points -Z. A modest tail-down parking attitude seats the tailwheel.
 model.rotation.x=THREE.MathUtils.degToRad(13.2);
 // Exact vertices: a rotated fuselage AABB extends below the real tyres and
 // would leave the complete aircraft visibly hovering above its shadow.
 model.updateMatrixWorld(true);model.position.y=-new THREE.Box3().setFromObject(model,true).min.y+.012;scene.add(model);model.updateMatrixWorld(true);worldEye.copy(eye).applyMatrix4(model.matrixWorld);
 const maxAniso=renderer.capabilities.getMaxAnisotropy();
 model.traverse(o=>{
  if(!o.isMesh)return;
  const n=(o.userData.sourceName??o.name).toLowerCase();
  // Instrument cover glass gets the physical sheet but is not a cabin pane.
  const gaugeGlass=o.userData.glass&&!/^(screen$|window_(l_0|r_0|rear_l_0|rear_r_0|top)$)/.test(n);
  if(o.userData.glass){
   o.castShadow=false;o.receiveShadow=false;o.renderOrder=gaugeGlass?1:2;
   const outside=createExteriorCanopyMaterial(environment.texture);outside.side=THREE.DoubleSide;outside.forceSinglePass=true;
   exteriorMaterials.push(outside);
   if(gaugeGlass){o.material=outside;return;}
   const inside=createCanopyCues({roughness:blank,perimeter:blank,skyReflection:skyTarget.texture,closedShell:false,staticCockpit:true});
   interiorMaterials.push(inside);o.userData.insideMaterial=inside;o.userData.outsideMaterial=outside;glassMeshes.push(o);o.material=outside;return;
  }
  o.castShadow=true;o.receiveShadow=true;
  o.userData.cockpitCapture=o.userData.instrument||/interior|seat|stick|panel|frame|floor|cable|window.*[1]|throttle|door|trim|rudderpedal|brake_front|handle/.test(n);
  const convert=source=>{
   const m=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(m,source);
   const sourceColor=source.color.clone();applyLs8ExteriorFinish(m);
   m.color.copy(sourceColor);m.onBeforeCompile=()=>{};m.customProgramCacheKey=()=> 'pa18-painted-fabric-v1';
   m.roughness=.43;m.clearcoat=.28;m.clearcoatRoughness=.29;m.envMapIntensity=.8;
   m.side=THREE.DoubleSide;m.shadowSide=THREE.DoubleSide;
   if(o.userData.cockpitCapture){m.roughness=.68;m.clearcoat=.08;m.envMapIntensity=.6;}
   if(/tyre|tail_wheel_bush/.test(n)){m.color.set(0x252728);m.map=null;m.roughness=.89;m.clearcoat=0;}
   if(/seat/.test(n)){m.roughness=.85;m.clearcoat=0;}
   if(/axle|coil|brake_cable|exhaust|hinge/.test(n)){m.metalness=.55;m.roughness=.42;}
   if(/nose_p18|propeller_[01]/.test(n)){m.roughness=.3;m.clearcoat=.45;}
   if(!o.userData.cockpitCapture&&/^(wing_[lr]_p18|nose_p18|fuselage_p18|tailplane_p18|rudder_p18|elevator_p18|aileron_[lr]|flaps_p18)/.test(n)){
    m.normalMap=airframeNormal;m.normalScale.set(.16,.16);
   }
   for(const key of ['map','normalMap','roughnessMap','aoMap'])if(m[key])m[key].anisotropy=maxAniso;
   return m;
  };
  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
 });
 setView(new URLSearchParams(location.search).get('view')==='cockpit'?'cockpit':'exterior');
 $('#status').textContent=`PA-18 ready · ${glassMeshes.length} cabin panes · Self-shadows on`;
 renderer.domElement.dataset.ready='true';
}
for(const id of ['exterior','cockpit','detail'])$('#'+id).onclick=()=>setView(id);
$('#light').onclick=()=>{lightIndex=(lightIndex+1)%3;updateLighting();};
$('#glass').onclick=()=>{glassEnabled=!glassEnabled;for(const m of glassMeshes)m.visible=glassEnabled;$('#glass').textContent=glassEnabled?'Glass on':'Glass off';$('#glass').setAttribute('aria-pressed',String(glassEnabled));};
let drag=null;renderer.domElement.addEventListener('pointerdown',e=>{if(mode==='cockpit'){drag=[e.clientX,e.clientY];renderer.domElement.setPointerCapture(e.pointerId);}});
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.003;pitch=THREE.MathUtils.clamp(pitch-(e.clientY-drag[1])*.003,-1.2,1.1);drag=[e.clientX,e.clientY];});
renderer.domElement.addEventListener('pointerup',()=>{drag=null;});renderer.domElement.addEventListener('pointercancel',()=>{drag=null;});
renderer.domElement.addEventListener('wheel',e=>{if(mode==='cockpit'){e.preventDefault();camera.fov=THREE.MathUtils.clamp(camera.fov+e.deltaY*.025,35,85);camera.updateProjectionMatrix();}},{passive:false});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
renderer.setAnimationLoop(()=>{
 if(mode==='cockpit'&&model){const dir=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));dir.transformDirection(model.matrixWorld);camera.position.copy(worldEye);camera.lookAt(worldEye.clone().add(dir));}else controls.update();
 renderer.render(scene,camera);
 renderer.domElement.dataset.view=mode;
 renderer.domElement.dataset.camera=JSON.stringify({eye:camera.position.toArray(),direction:camera.getWorldDirection(new THREE.Vector3()).toArray(),yaw,pitch});
});
load().catch(e=>{$('#error').hidden=false;$('#error').textContent=e.message||'An aircraft asset could not be loaded. Reload the preview after the asset build completes.';$('#status').textContent='Preview failed';console.error(e);});
