import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {vegetationCandidates} from './vegetation-studio-data.js';
function treeGeometry(species){
 const trunk=new THREE.CylinderGeometry(.035,.055,1,5);trunk.translate(0,.5,0);
 const crown=species==='spruce'?new THREE.ConeGeometry(.28,.8,6):new THREE.IcosahedronGeometry(.32,0);
 if(species==='pine'){crown.scale(1.2,.6,1.2);crown.translate(0,.76,0);}else crown.translate(0,species==='spruce'?.6:.68,0);
 for(const [g,tint] of [[trunk,0x4a3827],[crown,species==='spruce'?0x355436:species==='pine'?0x496540:0x597346]]){
  const c=new THREE.Color(tint),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
 }
 // Merge non-indexed geometry so trunks and crowns share one draw.
 const parts=[trunk,crown].map(g=>g.index?g.toNonIndexed():g);
 const result=mergeGeometries(parts);new Set([...parts,trunk,crown]).forEach(g=>g.dispose());return result;
}
export function createStudioVegetation({scene,camera,sampleHeight,isExcluded,terrainRevision=()=>0}){
 const root=new THREE.Group();root.name='Studio vegetation';scene.add(root);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
 const geometries=Object.fromEntries(['spruce','pine','birch','scrub'].map(s=>[s,treeGeometry(s)]));
 const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),s=new THREE.Vector3(),color=new THREE.Color();
 let candidates=[],batches=[],cursor=0,revision=null,groundDirty=true,visible=true,groundSamples=0;
 const clear=()=>{for(const b of batches){root.remove(b.mesh);b.mesh.dispose();}batches=[];};
 function setData(data){
  clear();candidates=vegetationCandidates(data);cursor=0;groundDirty=true;const cells=new Map();
  for(const tree of candidates){const species=geometries[tree.species]?tree.species:'birch',key=`${Math.floor(tree.x/480)},${Math.floor(tree.z/480)},${species}`;
   let b=cells.get(key);if(!b){b={species,trees:[],heights:[],mesh:null};cells.set(key,b);}tree.batch=b;tree.index=b.trees.length;b.trees.push(tree);
  }
  for(const b of cells.values()){
   b.mesh=new THREE.InstancedMesh(geometries[b.species],material,b.trees.length);
   b.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);b.mesh.count=0;
   b.mesh.castShadow=false;b.mesh.receiveShadow=false;b.mesh.frustumCulled=true;
   for(let i=0;i<b.trees.length;i++){color.setScalar(b.trees[i].shade);b.mesh.setColorAt(i,color);}
   b.mesh.instanceColor.needsUpdate=true;root.add(b.mesh);batches.push(b);
  }
 }
 return {root,setData,setEnabled(value){visible=!!value;root.visible=visible;},
 update(){if(!visible)return;
  const next=terrainRevision();if(next!==revision){revision=next;groundDirty=true;cursor=0;}
  if(groundDirty){
   const start=performance.now(),dirty=new Map();let processed=0;
   while(cursor<candidates.length&&processed<100&&performance.now()-start<2){
    const tree=candidates[cursor++],b=tree.batch,i=tree.index;processed++;groundSamples++;
    const h=sampleHeight(tree.x,tree.z),valid=Number.isFinite(h)&&!isExcluded(tree.x,tree.z,h),height=valid?h:null;
    if(!Number.isFinite(h)&&b.heights[i]!==undefined)continue;
    if(b.heights[i]===height)continue;b.heights[i]=height;
    v.set(tree.x,(valid?h:0)-.1,tree.z);s.setScalar(valid?tree.height:0);matrix.compose(v,q,s);
    b.mesh.setMatrixAt(i,matrix);b.mesh.count=Math.max(b.mesh.count,i+1);
    const range=dirty.get(b)??[i,i];range[0]=Math.min(range[0],i);range[1]=Math.max(range[1],i);dirty.set(b,range);
   }
   for(const [b,[first,last]] of dirty){b.mesh.instanceMatrix.addUpdateRange(first*16,(last-first+1)*16);b.mesh.instanceMatrix.needsUpdate=true;b.mesh.computeBoundingSphere();}
   if(cursor>=candidates.length)groundDirty=false;
  }
  for(const b of batches){const sphere=b.mesh.boundingSphere;b.mesh.visible=!camera||!sphere||camera.position.distanceTo(sphere.center)<1800+sphere.radius;}
 },get count(){return candidates.length;},get stats(){return {batches:batches.length,groundSamples};},
 dispose(){clear();scene.remove(root);Object.values(geometries).forEach(g=>g.dispose());material.dispose();}};
}
