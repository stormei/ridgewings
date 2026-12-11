import {Matrix4} from 'three/webgpu';
// Compute component-to-root matrices directly. Aircraft world translation and
// rotation cancel from this transform and need not be recomputed/inverted.
export function createComponentMatrices(root){
 const cache=new WeakMap(),identity=new Matrix4();let epoch=0;
 function get(object){
  if(object===root)return identity;
  if(!object?.parent)return null;
  let entry=cache.get(object);if(!entry){entry={epoch:-1,matrix:new Matrix4(),attached:false};cache.set(object,entry);}
  if(entry.epoch!==epoch){
   entry.epoch=epoch;const parent=get(object.parent);entry.attached=parent!==null;
   if(parent){if(object.matrixAutoUpdate)object.updateMatrix();object.matrixWorldNeedsUpdate=true;entry.matrix.multiplyMatrices(parent,object.matrix);}
  }
  return entry.attached?entry.matrix:null;
 }
 return {begin(){epoch++;},get};
}
