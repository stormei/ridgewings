import * as THREE from 'three';

// Spatial batches preserve deterministic instance transforms while giving the
// renderer useful per-cell bounds (including for reflection/shadow cameras).
export class VegetationBatches{
 constructor(root,geometries,materials,{cellSize=480,name='trees',castShadow=false,padding=0,singleBatch=false}={}){Object.assign(this,{root,geometries,materials,cellSize,name,castShadow,padding,singleBatch});this.cells=new Map()}
 begin(){for(const cell of this.cells.values())cell.count=0}
 add(species,matrix,color){
  const e=matrix.elements,key=this.singleBatch?`${species}:all`:`${species}:${Math.floor(e[12]/this.cellSize)}:${Math.floor(e[14]/this.cellSize)}`;
  let cell=this.cells.get(key);
  if(!cell){cell={species,count:0,mesh:null};this.cells.set(key,cell)}
  if(!cell.mesh||cell.count===cell.mesh.instanceMatrix.count){
   const old=cell.mesh,capacity=old?old.instanceMatrix.count*2:64;
   const mesh=new THREE.InstancedMesh(this.geometries[species],this.materials[species],capacity);
   mesh.name=`${this.name}:${key}`;mesh.castShadow=this.castShadow;mesh.receiveShadow=!this.castShadow;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   if(old){mesh.instanceMatrix.array.set(old.instanceMatrix.array);if(old.instanceColor){mesh.setColorAt(0,new THREE.Color());mesh.instanceColor.array.set(old.instanceColor.array)}this.root.remove(old);old.dispose()}
   this.root.add(mesh);cell.mesh=mesh;
  }
  cell.mesh.setMatrixAt(cell.count,matrix);if(color)cell.mesh.setColorAt(cell.count,color);cell.count++;
 }
 *finishIncremental(){for(const[key,cell]of this.cells){const mesh=cell.mesh;if(!cell.count){this.root.remove(mesh);mesh.dispose();this.cells.delete(key)}else{mesh.count=cell.count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();mesh.boundingSphere.radius+=this.padding}yield}}
 finish(){for(const unused of this.finishIncremental()){ /* synchronous callers */ }}
 updateVisibility(cameraPosition,near,far,enabled=true){
  let instances=0;
  for(const{mesh}of this.cells.values()){
   const sphere=mesh.boundingSphere,d=cameraPosition.distanceTo(sphere.center);
   mesh.visible=enabled&&d-sphere.radius<far&&d+sphere.radius>near;
   if(mesh.visible)instances+=mesh.count;
  }
  return instances;
 }
 dispose(){for(const{mesh}of this.cells.values()){this.root.remove(mesh);mesh.dispose()}this.cells.clear()}
}
