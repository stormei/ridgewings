import {BJORLI_VEGETATION_BUDGET as budget} from './bjorli-vegetation-budget.js';
import {BJORLI_RUNWAY} from './bjorli-airfield-layout.js';
import * as THREE from 'three';
import {isBjorliApronArea} from './bjorli-airfield-surfaces.js';
const heading=BJORLI_RUNWAY.headingDeg*Math.PI/180,s=Math.sin(heading),c=Math.cos(heading);
export function bjorliFieldPoint(along,across){return {x:BJORLI_RUNWAY.centerX+along*s+across*c,z:BJORLI_RUNWAY.centerZ-along*c+across*s};}
export function isBjorliFieldVerge(x,z){const worldX=x,worldZ=z;x-=BJORLI_RUNWAY.centerX;z-=BJORLI_RUNWAY.centerZ;const along=x*s-z*c,across=x*c+z*s;return Math.abs(along)<425&&Math.abs(across)>9&&Math.abs(across)<48&&!isBjorliApronArea(worldX,worldZ);}
export function createBjorliFieldEdges(sampleHeight){
 const root=new THREE.Group();root.name='Bjorli mixed grass field margins';
 let seed=1123;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const blade=new THREE.BufferGeometry(),bladePositions=[],bladeIndices=[];
 // Small tufts with narrow, bent blades rather than isolated triangular spikes.
 for(let i=0;i<budget.grassBladesPerTuft;i++){
  const a=random()*Math.PI*2,r=random()*.14,x=Math.cos(a)*r,z=Math.sin(a)*r,h=.18+random()*.3,w=.005+random()*.006,b=bladePositions.length/3;
  const dx=Math.cos(a)*w,dz=Math.sin(a)*w;
  bladePositions.push(x-dx,0,z-dz,x+dx,0,z+dz,x+dx*.4+.025,h*.65,z+dz*.4,x+.045,h,z+.015);
  bladeIndices.push(b,b+1,b+2,b,b+2,b+3);
 }
 blade.setAttribute('position',new THREE.Float32BufferAttribute(bladePositions,3));blade.setIndex(bladeIndices);blade.computeVertexNormals();
 const grassMat=new THREE.MeshStandardMaterial({color:0x8b9369,side:THREE.DoubleSide,roughness:1});
 grassMat.onBeforeCompile=shader=>{shader.vertexShader='varying float bjGrassDistance;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nbjGrassDistance=length(mvPosition.xyz);');shader.fragmentShader='varying float bjGrassDistance;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(bjGrassDistance>65.)discard;');};grassMat.customProgramCacheKey=()=> 'bjorli-verge-grass-v1';
 const grass=new THREE.InstancedMesh(blade,grassMat,budget.grassTufts),matrix=new THREE.Matrix4(),quat=new THREE.Quaternion(),scale=new THREE.Vector3(),pos=new THREE.Vector3();let count=0;
 for(let i=0;i<50000&&count<budget.grassTufts;i++){
  const along=-425+random()*850,across=(10+random()*36)*(random()<.5?-1:1),q=bjorliFieldPoint(along,across);
  if(!isBjorliFieldVerge(q.x,q.z)||Math.hypot(q.x-245,q.z-235)>240)continue;
  pos.set(q.x,sampleHeight(q.x,q.z)+.04,q.z);quat.setFromAxisAngle(new THREE.Vector3(0,1,0),random()*Math.PI);scale.set(.4+random()*.6,.18+random()*.35,.4+random()*.6);matrix.compose(pos,quat,scale);grass.setMatrixAt(count,matrix);grass.setColorAt(count,new THREE.Color().setHSL(.18+random()*.055,.20+random()*.15,.26+random()*.15));count++;
 }
 grass.count=count;grass.instanceMatrix.needsUpdate=true;grass.receiveShadow=true;root.add(grass);
 let refreshIndex=-1;
 root.userData.update=(cameraPosition)=>{if(refreshIndex>=0){
   const start=refreshIndex,end=Math.min(grass.count,start+256);
   for(let i=start;i<end;i++){grass.getMatrixAt(i,matrix);matrix.elements[13]=sampleHeight(matrix.elements[12],matrix.elements[14])+.04;grass.setMatrixAt(i,matrix);}
   grass.instanceMatrix.clearUpdateRanges();grass.instanceMatrix.addUpdateRange(start*16,(end-start)*16);grass.instanceMatrix.needsUpdate=true;
   refreshIndex=end===grass.count?-1:end;if(refreshIndex<0){grass.instanceMatrix.clearUpdateRanges();grass.instanceMatrix.addUpdateRange(0,grass.count*16);grass.computeBoundingSphere();}
  }
  grass.visible=cameraPosition.y-sampleHeight(cameraPosition.x,cameraPosition.z)<18&&Math.hypot(cameraPosition.x-245,cameraPosition.z-235)<320;};
 root.userData.refresh=()=>{refreshIndex=0;};
 return root;
}
