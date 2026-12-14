import { WebGPUEngine, Scene, ArcRotateCamera, Vector3, Color3, Color4, DirectionalLight, HemisphericLight, Mesh, VertexData, StandardMaterial, ImportMeshAsync, MeshBuilder } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { loadBjorliDtm10, sampleBjorliDtm10 } from '../scenery/bjorli/bjorli-dtm10.js';
import { loadBjorliDtm1, sampleBjorliDtm1 } from '../scenery/bjorli/bjorli-dtm1.js';
import { BJORLI_RUNWAY } from '../scenery/bjorli/bjorli-airfield-layout.js';

const canvas = document.querySelector('#render');
const status = document.querySelector('#status');
let engine;
const originElevation = 583;
function elevation(x,z) {
  const h = sampleBjorliDtm10(x,z);
  if (!Number.isFinite(h)) throw new Error('Missing Bjorli elevation');
  return sampleBjorliDtm1(x,z,h)-originElevation;
}
function terrain(scene) {
  const positions=[], indices=[], colors=[], normals=[];
  const n=400, span=16000;
  for(let j=0;j<=n;j++) for(let i=0;i<=n;i++){
    const x=i/n*span-span/2,z=j/n*span-span/2,y=elevation(x,z);
    positions.push(x,y,z);
    const t=Math.max(0,Math.min(1,(y+583-900)/700));
    colors.push(.22+.19*t,.32+.06*t,.15+.22*t,1);
    if(i<n&&j<n){const a=j*(n+1)+i,b=a+n+1;indices.push(a,b,a+1,a+1,b,b+1);}
  }
  VertexData.ComputeNormals(positions,indices,normals,{useRightHandedSystem:true});
  // Ensure normals point upwards in the east/up/south coordinate frame.
  if(normals[1]<0){for(let i=0;i<indices.length;i+=3){const t=indices[i+1];indices[i+1]=indices[i+2];indices[i+2]=t;} VertexData.ComputeNormals(positions,indices,normals,{useRightHandedSystem:true});}
  const mesh=new Mesh('Bjorli Kartverket DTM',scene);
  const data=new VertexData();Object.assign(data,{positions,indices,normals,colors});data.applyToMesh(mesh);
  const material=new StandardMaterial('temporary elevation palette',scene);material.diffuseColor=Color3.White();material.specularColor=Color3.Black();material.backFaceCulling=false;mesh.material=material;
  return mesh;
}
async function start(){
  if(!navigator.gpu || !await WebGPUEngine.IsSupportedAsync) throw new Error('Native WebGPU unavailable; no WebGL fallback');
  engine=new WebGPUEngine(canvas,{antialias:true});await engine.initAsync();
  const scene=new Scene(engine);scene.useRightHandedSystem=true;
  scene.clearColor=new Color4(.47,.66,.85,1);scene.fogMode=Scene.FOGMODE_EXP2;scene.fogColor=new Color3(.58,.71,.83);scene.fogDensity=.000065;
  const sun=new DirectionalLight('sun',new Vector3(-.5,-.8,.35),scene);sun.intensity=2;
  const ambient=new HemisphericLight('sky fill',Vector3.Up(),scene);ambient.intensity=.7;
  const camera=new ArcRotateCamera('inspection',-Math.PI/2,1.1,35,new Vector3(0,900,0),scene);
  camera.minZ=.1;camera.maxZ=40000;camera.lowerRadiusLimit=3;camera.upperRadiusLimit=18000;camera.attachControl(canvas,true);
  status.textContent='Loading original Bjorli elevation…';
  await loadBjorliDtm10();let dtm1=true;try{await loadBjorliDtm1();}catch(e){dtm1=false;console.warn(e);}
  terrain(scene);
  const r=BJORLI_RUNWAY;
  const runway=MeshBuilder.CreateGround('runway reference', {width:r.widthM,height:r.lengthM},scene);
  runway.position.set(r.centerX,elevation(r.centerX,r.centerZ)+.3,r.centerZ);
  runway.rotation.y=-r.headingDeg*Math.PI/180;
  const asphalt=new StandardMaterial('temporary runway',scene);asphalt.diffuseColor=new Color3(.19,.19,.19);runway.material=asphalt;
  status.textContent='Loading original AS 33 Me GLB…';
  const url=new URL('../../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url).href;
  const result=await ImportMeshAsync(url,scene,{pluginExtension:'.glb'});
  const root=result.meshes[0];if(!root)throw new Error('AS33 Me asset returned no meshes');
  for(const group of result.animationGroups)group.stop();
  root.position.set(0,900,0);
  const resize=()=>engine.resize();window.addEventListener('resize',resize);
  engine.runRenderLoop(()=>{scene.render();status.textContent='Native WebGPU | '+engine.getFps().toFixed(0)+' FPS\nBjorli DTM10'+(dtm1?' + DTM1 samples':' (DTM1 unavailable)')+' | AS 33 Me\nStatic inspection only — placeholder sky, terrain palette; no flight or clouds';});
  window.addEventListener('pagehide',()=>{window.removeEventListener('resize',resize);engine.stopRenderLoop();scene.dispose();engine.dispose();},{once:true});
}
start().catch(error=>{console.error(error);status.textContent='WebGPU preview failed: '+String(error);engine?.dispose();});
