import * as THREE from 'three';
import {createBjorliCanopySurface} from './bjorli-canopy-surface.js';
import {advanceVegetationWork} from '../vegetation/vegetation-work.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from './bjorli-vegetation-exclusions.js';

const TILE=256,CELL=16,SPACING=8,RING=4;
const key=(x,z)=>`${x},${z}`;
const [west,north,east,south]=BJORLI_VEGETATION_EXCLUSIONS.coverage;
const probes=[[8,8],[1,1],[15,1],[1,15],[15,15]];

function* sampleMask(tile,accept){
 // One cell of overlap supplies identical heights at shared tile boundaries.
 const occupied=new Set();
 for(let z=-1;z<=16;z++){
  for(let x=-1;x<=16;x++){
   const wx=tile.x+x*CELL,wz=tile.z+z*CELL;
   if(probes.every(([dx,dz])=>accept(wx+dx,wz+dz)))occupied.add(key(x,z));
   yield;
  }
 }
 return occupied;
}

function* buildTile(tile,sampleHeight){
 const positions=[],uv=[],detailUv=[],crownLift=[],indices=[],vertices=new Map();
 function vertex(i,j){
  const id=j*33+i;
  if(vertices.has(id))return vertices.get(id);
  const x=tile.x+i*SPACING,z=tile.z+j*SPACING,ground=sampleHeight(x,z);
  if(!Number.isFinite(ground))return null;
  // On this 8 m lattice the existing 8 m woodland taper reaches ground
  // wherever a shared vertex touches an unoccupied 16 m cell.
  const interior=[Math.floor((i-1)/2),Math.floor(i/2)].every(cx=>
   [Math.floor((j-1)/2),Math.floor(j/2)].every(cz=>tile.mask.has(key(cx,cz))));
  const crown=7.6+2.2*Math.sin(x*.19+Math.sin(z*.09))*Math.sin(z*.17)+1.3*Math.sin(x*.41+z*.27);
  const lift=interior?3.7+crown*(.74+.06*Math.sin(x*.018+z*.014)):0;
  const index=positions.length/3;
  vertices.set(id,index);positions.push(x,ground+lift-.2,z);
  crownLift.push(lift);uv.push(x,z);detailUv.push(x/96,-z/96);
  return index;
 }
 for(let j=0;j<32;j++){
  for(let i=0;i<32;i++){
   if(!tile.mask.has(key(i>>1,j>>1)))continue;
   const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1);
   if(a!==null&&b!==null&&c!==null&&d!==null)indices.push(a,c,b,b,c,d);
  }
  yield;
 }
 if(!indices.length)return null;
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setAttribute('uv1',new THREE.Float32BufferAttribute(detailUv,2));
 geometry.setAttribute('crownLift',new THREE.Float32BufferAttribute(crownLift,1));
 geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
 return geometry;
}

export function createBjorliCanopy({scene,isReady,accept,sampleHeight,imageryLods,getRevision,onCounts=()=>{}}){
 const root=new THREE.Group();root.name='Bjorli streamed woodland';scene.add(root);
 const relief=createBjorliCanopySurface();relief.channel=1;
 const tiles=new Map(),materials=new Map();
 let queue=[],anchor='',job=null,enabled=true;
 function layerMaterial(lod){
  let entry=materials.get(lod);
  if(!entry){
   const bounds={value:new THREE.Vector4()};
   const material=new THREE.MeshStandardMaterial({normalMap:relief,normalScale:new THREE.Vector2(.38,.38),roughness:1});
   material.onBeforeCompile=shader=>{
    shader.uniforms.canopyBounds=bounds;
    shader.vertexShader='uniform vec4 canopyBounds;\n'+shader.vertexShader.replace('#include <uv_vertex>',
     '#include <uv_vertex>\nvMapUv=(uv-canopyBounds.xy)*canopyBounds.zw; vMapUv.y=1.-vMapUv.y;');
    // The mesh gives way to the existing instanced trees on close approaches.
    shader.vertexShader='attribute float crownLift;\nvarying float canopyDistance;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
     #include <begin_vertex>
     canopyDistance=distance(cameraPosition,(modelMatrix*vec4(position,1.)).xyz);
     transformed.y-=crownLift*(1.-smoothstep(65.,230.,canopyDistance));`);
    shader.fragmentShader='varying float canopyDistance;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
     #include <map_fragment>
     if(canopyDistance<65.) discard;
     float nearDetail=1.-smoothstep(180.,640.,canopyDistance);
     float crown=texture2D(normalMap,vNormalMapUv).a;
     // Rotate the smaller branch clusters to break alignment with the crown pattern.
     vec2 branchUv=mat2(3.,4.,-4.,3.)*vNormalMapUv;
     float branches=texture2D(normalMap,branchUv).a;
     diffuseColor.rgb*=mix(1.,(.60+.49*crown)*(.76+.32*branches),nearDetail);`);
   };
   entry={material,bounds};materials.set(lod,entry);
  }
  const b=lod.bounds;
  entry.material.map=lod.mesh.material.map;
  entry.bounds.value.set(b.minX,b.minZ,1/(b.maxX-b.minX),1/(b.maxZ-b.minZ));
  return entry.material;
 }
 function removeMesh(tile){if(tile.mesh){tile.mesh.removeFromParent();tile.mesh.geometry.dispose();tile.mesh=null;}}
 function report(){onCounts({patches:root.children.length,triangles:root.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0)});}
 function move(tx,tz){
  const wanted=new Set();
  for(let j=-RING;j<=RING;j++)for(let i=-RING;i<=RING;i++){
   const x=(tx+i)*TILE,z=(tz+j)*TILE;
   if(x>=east||x+TILE<=west||z>=south||z+TILE<=north)continue;
   const id=key(tx+i,tz+j);wanted.add(id);
   if(!tiles.has(id))tiles.set(id,{x,z});
   tiles.get(id).distance=i*i+j*j;
  }
  for(const [id,tile] of tiles)if(!wanted.has(id)){removeMesh(tile);tiles.delete(id);if(job?.tile===tile)job=null;}
  queue=[...tiles.values()].sort((a,b)=>a.distance-b.distance);
  report();
 }
 function* prepare(tile,revision){
  tile.mask??=yield* sampleMask(tile,accept);
  const geometry=yield* buildTile(tile,sampleHeight);
  removeMesh(tile);
  if(geometry){tile.mesh=new THREE.Mesh(geometry,tile.material);tile.mesh.receiveShadow=true;root.add(tile.mesh);}
  tile.revision=revision;report();
 }
 function update(position){
  if(!enabled||!isReady())return;
  const tx=Math.floor(position.x/TILE),tz=Math.floor(position.z/TILE),id=key(tx,tz);
  if(id!==anchor){anchor=id;move(tx,tz);}
  const revision=getRevision();
  let pending=null;
  for(const tile of queue){
   const lod=imageryLods.find(({bounds:b,mesh})=>mesh?.material.map&&b&&b.minX<=tile.x&&b.maxX>=tile.x+TILE&&b.minZ<=tile.z&&b.maxZ>=tile.z+TILE);
   tile.material=lod?layerMaterial(lod):null;
   if(tile.mesh){tile.mesh.visible=!!lod;if(lod)tile.mesh.material=tile.material;}
   if(lod&&tile.revision!==revision&&!pending)pending=tile;
  }
  if(job&&!job.tile.material)job=null;
  if(!job&&pending)job={tile:pending,work:prepare(pending,revision)};
  if(job&&advanceVegetationWork(job.work,{budgetMs:1.4,maxSteps:512}).done)job=null;
 }
 return {update,setEnabled(value){enabled=value;root.visible=value;},
  coversInterior(x,z){
   const tile=tiles.get(key(Math.floor(x/TILE),Math.floor(z/TILE)));
   if(!tile?.mesh?.visible)return false;
   const i=Math.floor((x-tile.x)/CELL),j=Math.floor((z-tile.z)/CELL);
   return [[0,0],[-1,0],[1,0],[0,1],[0,-1]].every(([dx,dz])=>tile.mask.has(key(i+dx,j+dz)));
  },
  dispose(){enabled=false;job=null;root.removeFromParent();for(const t of tiles.values())removeMesh(t);tiles.clear();for(const e of materials.values())e.material.dispose();relief.dispose();}
 };
}
