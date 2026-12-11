import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const host=document.querySelector('.viewport');
const status=document.querySelector('#status');
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.10;
host.prepend(renderer.domElement);
const loader=new GLTFLoader();
const pmrem=new THREE.PMREMGenerator(renderer);
const ambient=new RoomEnvironment();
const environment=pmrem.fromScene(ambient,.05);
ambient.dispose();
pmrem.dispose();
function sceneFor(asset){
 const scene=new THREE.Scene();
 scene.background=new THREE.Color(0x242e35);
 scene.add(asset);
 scene.environment=environment.texture;
 scene.environmentIntensity=.60;
 scene.add(new THREE.HemisphereLight(0xe4edfa,0x7e7265,1.55));
 const sun=new THREE.DirectionalLight(0xffedd9,2.2);
 sun.position.set(-19,26,16);
 scene.add(sun);
 return scene;
}
try{
 const [base,variant]=await Promise.all([
  loader.loadAsync('/centrum-materials/storgata-33.glb'),
  loader.loadAsync('/centrum-materials/storgata-33-textured.glb')
 ]);
 const materialMaps=new Map();
 variant.scene.traverse(obj=>{
  if(obj.isMesh&&obj.material.map)materialMaps.set(obj.material.name,obj.material.map.image.width);
 });
 if(materialMaps.size!==2||[...materialMaps.values()].some(width=>!width))throw Error('Required texture maps did not load');
 const scenes=[sceneFor(base.scene),sceneFor(variant.scene)];
 const box=new THREE.Box3().setFromObject(base.scene);
 const centre=box.getCenter(new THREE.Vector3());
 const camera=new THREE.PerspectiveCamera(40,1,.1,300);
 const controls=new OrbitControls(camera,renderer.domElement);
 controls.enableDamping=true;
 controls.target.copy(centre);
 controls.minDistance=13;
 controls.maxDistance=105;
 function choose(view){
  const offset=view==='roof'?[-23,29,23]:[-27,7,22];
  camera.position.copy(centre).add(new THREE.Vector3(...offset));
  controls.target.copy(centre);
  controls.update();
  for(const button of document.querySelectorAll('[data-view]')){
   button.setAttribute('aria-pressed',String(button.dataset.view===view));
  }
 }
 for(const button of document.querySelectorAll('[data-view]')){
  button.addEventListener('click',()=>choose(button.dataset.view));
 }
 choose('square');
 let width=0,height=0;
 renderer.setAnimationLoop(()=>{
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false);}
  controls.update();
  renderer.setScissorTest(true);
  const left=Math.floor(w/2);
  scenes.forEach((scene,i)=>{
   const pane=i===0?left:w-left;
   const x=i===0?0:left;
   camera.aspect=pane/h;
   camera.updateProjectionMatrix();
   renderer.setViewport(x,0,pane,h);
   renderer.setScissor(x,0,pane,h);
   renderer.render(scene,camera);
  });
  renderer.setScissorTest(false);
 });
 status.textContent='Both texture maps loaded. Drag to orbit both models or scroll to zoom.';
}catch(error){
 status.textContent='Model preview unavailable: '+error.message;
 console.error(error);
}
