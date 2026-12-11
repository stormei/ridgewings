import * as T from 'three/webgpu';
import {createComponentMatrices} from './component-matrices.js';
import {hasDefaultRenderCallback} from './aircraft-batches.js';
const vesselRootName='Moldefjord ferry and leisure traffic';
function eligible(object,scene){
 const material=object.material,geometry=object.geometry;
 if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.isBatchedMesh||!material?.isNodeMaterial||Array.isArray(material)||material.transparent||material.opacity<1||material.transmission>0||!material.depthWrite||!material.colorWrite||material.userData.shaderPort||Object.hasOwn(material,'onBeforeRender')||!hasDefaultRenderCallback(object)||!hasDefaultRenderCallback(object,'onBeforeShadow')||geometry.isInstancedBufferGeometry||Object.keys(geometry.morphAttributes).length||Object.values(geometry.attributes).some(a=>a.isInstancedBufferAttribute||a.data?.isInstancedInterleavedBuffer))return false;
 let found=false;for(let parent=object.parent;parent&&parent!==scene;parent=parent.parent){if(parent.renderOrder)return false;if(parent.name===vesselRootName)found=true;}return found;
}
function orthogonal(matrix){const e=matrix.elements,dot=(a,b)=>e[a]*e[b]+e[a+1]*e[b+1]+e[a+2]*e[b+2],length=a=>Math.sqrt(dot(a,a));return matrix.determinant()>0&&[0,4,8].every(a=>length(a)>0)&&[[0,4],[0,8],[4,8]].every(([a,b])=>Math.abs(dot(a,b))<=1e-6*length(a)*length(b));}
export function createVesselInstances(scene,{settleMs=200,clock=()=>performance.now()}={}){
 const root=new T.Group();root.name='Native vessel instances';scene.add(root);
 const matrices=createComponentMatrices(scene),projection=new T.Matrix4(),frustum=new T.Frustum(),world=new T.Matrix4(),sphere=new T.Sphere();
 let observed='',built='',changedAt=0,groups=[],records=[];
 function clear(){for(const record of records)delete record.source.userData.webgpuBatchSource;for(const group of groups){for(const ref of group.proxies){const proxy=ref.deref();proxy?.dispose();}group.mesh.removeFromParent();}groups=[];records=[];built='';}
 function prepare(group,camera){
  projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection,camera.coordinateSystem);
  let proxy=group.cameras.get(camera);if(!proxy){proxy=new T.InstancedMesh(group.geometry,group.material,group.records.length);proxy.name='Native vessel instance / '+group.material.name;proxy.instanceMatrix.setUsage(T.DynamicDrawUsage);proxy.frustumCulled=false;proxy.castShadow=group.mesh.castShadow;proxy.receiveShadow=group.mesh.receiveShadow;proxy.layers.mask=group.mesh.layers.mask;proxy.renderOrder=group.mesh.renderOrder;group.cameras.set(camera,proxy);group.proxies.push(new WeakRef(proxy));}
  proxy.matrixWorld.copy(group.mesh.matrixWorld);let count=0,changed=false;
  for(const record of group.records){if(!record.visible||!record.compatible)continue;world.multiplyMatrices(scene.matrixWorld,record.matrix);if(record.source.frustumCulled){sphere.copy(group.geometry.boundingSphere).applyMatrix4(world);if(!frustum.intersectsSphere(sphere))continue;}
   const elements=record.matrix.elements,offset=count*16,array=proxy.instanceMatrix.array;if(elements.some((value,i)=>Math.fround(value)!==array[offset+i])){proxy.setMatrixAt(count,record.matrix);changed=true;}count++;
  }
  proxy.count=count;if(changed&&count){proxy.instanceMatrix.addUpdateRange(0,count*16);proxy.instanceMatrix.needsUpdate=true;}return proxy;
 }
 return {update(){
  const candidates=[];scene.traverse(object=>{if(eligible(object,scene))candidates.push(object);});
  const signature=candidates.map(o=>[o.id,o.geometry.id,o.material.id,o.castShadow,o.receiveShadow,o.layers.mask,o.renderOrder,o.frustumCulled].join(':')).join('|'),now=clock();
  if(signature!==observed){observed=signature;changedAt=now;clear();}
  if(signature!==built&&now-changedAt>=settleMs){
   const selected=new Map();for(const source of candidates){const key=[source.geometry.id,source.material.id,source.castShadow,source.receiveShadow,source.layers.mask,source.renderOrder,source.frustumCulled].join(':');let sources=selected.get(key);if(!sources)selected.set(key,sources=[]);sources.push(source);}
   for(const sources of selected.values()){if(sources.length<2)continue;const source=sources[0],mesh=new T.Mesh(source.geometry,source.material),group={geometry:source.geometry,material:source.material,mesh,records:[],cameras:new WeakMap(),proxies:[]};if(!group.geometry.boundingSphere)group.geometry.computeBoundingSphere();mesh.name='Vessel instance draw / '+source.material.name;mesh.frustumCulled=false;mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;mesh.layers.mask=source.layers.mask;mesh.renderOrder=source.renderOrder;mesh.raycast=()=>{};mesh.userData.vesselInstanceProxy=camera=>prepare(group,camera);root.add(mesh);groups.push(group);for(const source of sources){const record={source,matrix:new T.Matrix4(),compatible:false,visible:false};group.records.push(record);records.push(record);}}
   built=signature;
  }
  scene.updateWorldMatrix(true,false);matrices.begin();
  for(const record of records){const relative=matrices.get(record.source);record.compatible=!!relative&&orthogonal(relative);if(relative)record.matrix.copy(relative);let visible=true,parent=record.source;for(;parent&&parent!==scene;parent=parent.parent)if(!parent.visible)visible=false;record.visible=visible&&parent===scene;record.source.userData.webgpuBatchSource=record.compatible;}
 },get report(){return {parts:records.length,groups:groups.length,active:records.filter(r=>r.compatible).length,visible:records.filter(r=>r.compatible&&r.visible).length};},dispose(){clear();root.removeFromParent();}};
}
