import {updateDynamicBatch,attributeVersion} from './dynamic-batch-updates.js';
import {installSingleDrawBatch} from './single-draw-batch.js';
import {createComponentMatrices} from './component-matrices.js';
import * as T from 'three/webgpu';
import {normalizeVertexFormats} from './geometry.js';
const activeBatches=new Set();let allBatchesEnabled=true,allLocalMatricesEnabled=typeof location!=='undefined'&&new URLSearchParams(location.search).has('localMatrices');
export function localMatricesEnabled(){return allLocalMatricesEnabled;}
export function setLocalMatricesEnabled(value){allLocalMatricesEnabled=!!value;for(const pack of activeBatches)pack.setLocalMatrices(allLocalMatricesEnabled);}
export function setAircraftBatchesEnabled(value){allBatchesEnabled=!!value;for(const pack of activeBatches)pack.setEnabled(allBatchesEnabled);}
export function aircraftBatchesEnabled(){return allBatchesEnabled;}
export function hasDefaultRenderCallback(object,key='onBeforeRender'){
 if(object[key]===T.Object3D.prototype[key])return true;
 // Source modules can carry another Three build in the Node test harness.
 // Compare against that object's own Object3D base, never a custom callback.
 for(let prototype=Object.getPrototypeOf(object);prototype;prototype=Object.getPrototypeOf(prototype))if(prototype.constructor?.name==='Object3D')return object[key]===prototype[key];
 return false;
}
export function bindControlBatches(visual,batches){
 const controls=visual.controls,update=controls.update;
 controls.update=function(...args){const result=update.apply(this,args);batches.update();return result;};
 return ()=>{controls.update=update;};
}
// Retain the original transform hierarchy for aircraft systems. BatchedMesh
// packs opaque component geometries into shared buffers; instance matrices
// still follow every original animated component, including doors and controls.
export function createAircraftBatches(root,{filter=()=>true,mirrored=false,dynamic=false,singleDraw=typeof location!=='undefined'&&new URLSearchParams(location.search).has('singleDrawBatch'),localMatrices=allLocalMatricesEnabled}={}){
 const variantKey=(source,reverse)=>source.geometry.id+':'+reverse+(singleDraw?':'+source.id:'');
 const groups=new Map(),records=[],inverse=new T.Matrix4(),matrix=new T.Matrix4();
 let enabled=allBatchesEnabled;
 root.updateWorldMatrix(true,true);inverse.copy(root.matrixWorld).invert();
 root.traverse(source=>{
  if(!filter(source))return;const m=source.material,g=source.geometry;
  if(source.isMesh){normalizeVertexFormats(g);source.castShadow=source.userData.foregroundCastsShadow??source.castShadow;}
  if(!source.isMesh||source.isSkinnedMesh||source.isInstancedMesh||source.isBatchedMesh||Array.isArray(m)||m.transparent||m.transmission>0||g.drawRange.start!==0||(g.drawRange.count!==Infinity&&g.drawRange.count!==(g.index?.count??g.attributes.position.count))||Object.keys(g.morphAttributes).length&&(!dynamic||source.morphTargetInfluences?.some(value=>value!==0))||!hasDefaultRenderCallback(source))return;
  // These surface hooks use component-local positions, retained by BatchedMesh.
  if(m.userData.shaderPort?.raw)return;
  const layout=Object.entries(g.attributes).map(([key,a])=>[key,a.itemSize,a.normalized,a.array.constructor.name].join(':')).sort().join(',');
  const key=[m.uuid,layout,!!g.index,source.castShadow,source.receiveShadow,source.layers.mask,source.frustumCulled,source.renderOrder].join('|');
  let group=groups.get(key);if(!group)groups.set(key,group={material:m,sources:[],geometries:new Set()});group.sources.push(source);group.geometries.add(g);
 });
 let componentMatrices=localMatrices?createComponentMatrices(root):null;
 const batches=new T.Group();batches.name='Native aircraft draw batches';root.add(batches);
 for(const group of groups.values()){
  if(group.sources.length<2)continue;
  const variants=new Map();let componentId=0;for(const source of group.sources){matrix.multiplyMatrices(inverse,source.matrixWorld);const reverse=mirrored&&matrix.determinant()<0,key=variantKey(source,reverse);if(!variants.has(key)){let geometry=source.geometry;if(reverse){geometry=geometry.clone();const index=geometry.index;if(index){for(let i=0;i<index.count;i+=3){const a=index.getX(i);index.setX(i,index.getX(i+2));index.setX(i+2,a);}}else{for(const attribute of Object.values(geometry.attributes))for(let i=0;i<attribute.count;i+=3)for(let c=0;c<attribute.itemSize;c++){const a=attribute.getComponent(i,c);attribute.setComponent(i,c,attribute.getComponent(i+2,c));attribute.setComponent(i+2,c,a);}}}if(singleDraw){if(!reverse)geometry=geometry.clone();geometry.setAttribute('nativeBatchId',new T.Uint32BufferAttribute(new Uint32Array(geometry.attributes.position.count).fill(componentId),1));if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));}variants.set(key,{geometry,reverse});}componentId++;}
  let vertices=0,indices=0;for(const {geometry:g}of variants.values()){vertices+=g.attributes.position.count;indices+=g.index?.count??0;}
  const batch=new T.BatchedMesh(group.sources.length,vertices,indices,group.material),ids=new Map();batch.name='Native aircraft batch / '+group.material.name;batch.castShadow=group.sources.some(s=>s.castShadow);batch.receiveShadow=group.sources.some(s=>s.receiveShadow);batch.layers.mask=group.sources[0].layers.mask;batch.renderOrder=group.sources[0].renderOrder;batch.frustumCulled=false;batch.perObjectFrustumCulled=group.sources[0].frustumCulled;
  for(const [key,{geometry,reverse}]of variants){ids.set(key,batch.addGeometry(geometry));if(reverse||singleDraw)geometry.dispose();}batches.add(batch);
  for(const source of group.sources){matrix.multiplyMatrices(inverse,source.matrixWorld);const reverse=mirrored&&matrix.determinant()<0,id=batch.addInstance(ids.get(variantKey(source,reverse)));source.userData.webgpuBatchSource=true;records.push({source,batch,id,reverse,geometry:source.geometry,index:source.geometry.index,indexVersion:source.geometry.index?.version,attributes:Object.fromEntries(Object.entries(source.geometry.attributes).map(([name,a])=>[name,{attribute:a,version:attributeVersion(a)}])),lastMatrix:new Float32Array(16).fill(NaN),visible:null,fallback:false});}
  if(singleDraw)installSingleDrawBatch(batch);
 }
 function update(){
  batches.visible=enabled;if(!enabled){for(const {source}of records)source.userData.webgpuBatchSource=false;return;}
  if(componentMatrices)componentMatrices.begin();else{root.updateWorldMatrix(true,true);inverse.copy(root.matrixWorld).invert();}
  for(const record of records){const {source,batch,id}=record;
   // Mutable geometry keeps its original draw path (wing flex, for example).
   // The same fallback covers material replacement and changed shadow layers.
   if(source.geometry!==record.geometry){record.fallback=true;record.reason='geometry replaced';}
   const changed=Object.keys(source.geometry.attributes).length!==Object.keys(record.attributes).length||source.geometry.index!==record.index||source.geometry.index?.version!==record.indexVersion||Object.entries(record.attributes).some(([name,a])=>source.geometry.attributes[name]!==a.attribute||attributeVersion(a.attribute)!==a.version);
   if(changed){
    const sameLayout=(source.geometry.index?.count??0)===(record.index?.count??0)&&Object.keys(source.geometry.attributes).length===Object.keys(record.attributes).length&&Object.entries(record.attributes).every(([name,a])=>{const next=source.geometry.attributes[name],old=a.attribute;return next&&next.count===old.count&&next.itemSize===old.itemSize&&next.normalized===old.normalized&&next.array.constructor===old.array.constructor;});
    if(dynamic&&!record.fallback&&sameLayout){if(!updateDynamicBatch(record)){let geometry=source.geometry;if(record.reverse){geometry=geometry.clone();const index=geometry.index;if(index){for(let i=0;i<index.count;i+=3){const a=index.getX(i);index.setX(i,index.getX(i+2));index.setX(i+2,a);}}else for(const attribute of Object.values(geometry.attributes))for(let i=0;i<attribute.count;i+=3)for(let c=0;c<attribute.itemSize;c++){const a=attribute.getComponent(i,c);attribute.setComponent(i,c,attribute.getComponent(i+2,c));attribute.setComponent(i+2,c,a);}}
     if(singleDraw){if(!record.reverse)geometry=geometry.clone();geometry.setAttribute('nativeBatchId',new T.Uint32BufferAttribute(new Uint32Array(geometry.attributes.position.count).fill(id),1));if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));}batch.setGeometryAt(batch.getGeometryIdAt(id),geometry);if(record.reverse||singleDraw)geometry.dispose();}
     record.index=source.geometry.index;record.indexVersion=record.index?.version;for(const [name,a]of Object.entries(record.attributes)){a.attribute=source.geometry.attributes[name];a.version=attributeVersion(a.attribute);}
    }else{record.fallback=true;record.reason=dynamic?'layout changed':'vertices changed';}
   }
   const relative=componentMatrices?.get(source);if(componentMatrices&&!relative){source.userData.webgpuBatchSource=false;if(record.visible!==false){batch.setVisibleAt(id,false);record.visible=false;}continue;}if(relative)matrix.copy(relative);else matrix.multiplyMatrices(inverse,source.matrixWorld);const e=matrix.elements;
   const dot=(a,b)=>e[a]*e[b]+e[a+1]*e[b+1]+e[a+2]*e[b+2],length=a=>Math.sqrt(dot(a,a));
   const orthogonal=[0,4,8].every(a=>length(a)>0)&&[[0,4],[0,8],[4,8]].every(([a,b])=>Math.abs(dot(a,b))<=1e-6*length(a)*length(b));
   const determinant=matrix.determinant(),winding=record.reverse?determinant<0:determinant>0;
   const compatible=!record.fallback&&!source.morphTargetInfluences?.some(value=>value!==0)&&orthogonal&&winding&&source.material===batch.material&&source.castShadow===batch.castShadow&&source.receiveShadow===batch.receiveShadow&&source.layers.mask===batch.layers.mask&&source.renderOrder===batch.renderOrder;
   source.userData.webgpuBatchSource=compatible;
   let visible=compatible,ancestor=source;for(;ancestor&&ancestor!==root;ancestor=ancestor.parent)if(!ancestor.visible)visible=false;if(ancestor!==root)visible=false;
   if(record.visible!==visible){batch.setVisibleAt(id,visible);record.visible=visible;}
   if(compatible&&e.some((value,i)=>Math.fround(value)!==record.lastMatrix[i])){batch.setMatrixAt(id,matrix);record.lastMatrix.set(e);}
  }
  batches.layers.mask=root.layers.mask;
 }

 const api={update,count:records.length,batches,setLocalMatrices(value){componentMatrices=value?(componentMatrices??createComponentMatrices(root)):null;update();},setEnabled(value){enabled=!!value;update();},get report(){if(!enabled)return {disabled:records.length};const reasons={};for(const r of records){const key=r.source.userData.webgpuBatchSource?'active':r.reason||'transform, morph or material';reasons[key]=(reasons[key]??0)+1;}return reasons;},dispose(){activeBatches.delete(api);for(const {source}of records)delete source.userData.webgpuBatchSource;for(const batch of batches.children)batch.dispose();batches.removeFromParent();}};
 activeBatches.add(api);update();return api;
}
