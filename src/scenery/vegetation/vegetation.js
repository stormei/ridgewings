import {BJORLI_VEGETATION_BUDGET} from '../bjorli/bjorli-vegetation-budget.js';
import * as THREE from 'three';
import {VegetationBatches} from './vegetation-batches.js';
import {advanceVegetationWork} from './vegetation-work.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from '../bjorli/bjorli-vegetation-exclusions.js';
import {TREE_SPECIES,createTreeAtlas,createTreeGeometry,createTreeGroveGeometry,createTreeMaterial,bakeTreeImpostor,createImpostorMaterial} from './vegetation-assets.js';

const TILE_SIZE=240;
const MID_RADIUS=1650;
const NEAR_FADE_START=180,NEAR_FADE_END=280;
const NEAR_BUILD_RADIUS=430;
const CANDIDATES_PER_TILE=160;
const MAX_NEAR_PER_SPECIES=1800;
const MAX_MID=6000;
const EXCLUSION_CELL_SIZE=300;

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const smoothstep=(edge0,edge1,value)=>{const x=clamp((value-edge0)/(edge1-edge0),0,1);return x*x*(3-2*x)};
function hash32(value){value=Math.imul(value^(value>>>16),0x45d9f3b);value=Math.imul(value^(value>>>16),0x45d9f3b);return (value^(value>>>16))>>>0}
function randomFor(tileX,tileZ,index,channel=0){return hash32(Math.imul(tileX,73856093)^Math.imul(tileZ,19349663)^Math.imul(index+1,83492791)^Math.imul(channel+11,2654435761))/4294967296}
function standNoise(x,z,cellSize,seed=0){const gx=x/cellSize,gz=z/cellSize,x0=Math.floor(gx),z0=Math.floor(gz),sx=(gx-x0)**2*(3-2*(gx-x0)),sz=(gz-z0)**2*(3-2*(gz-z0)),sample=(ix,iz)=>hash32(Math.imul(ix,73856093)^Math.imul(iz,19349663)^seed)/4294967296,a=sample(x0,z0)*(1-sx)+sample(x0+1,z0)*sx,b=sample(x0,z0+1)*(1-sx)+sample(x0+1,z0+1)*sx;return a*(1-sz)+b*sz}
function pointInRing(x,z,ring){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside}
function distanceToSegmentSquared(x,z,x0,z0,x1,z1){const dx=x1-x0,dz=z1-z0,length=dx*dx+dz*dz;if(!length)return(x-x0)**2+(z-z0)**2;const t=clamp(((x-x0)*dx+(z-z0)*dz)/length,0,1),px=x0+t*dx,pz=z0+t*dz;return(x-px)**2+(z-pz)**2}
export function createVegetationExclusionIndex(data){
 const cells=new Map(),key=(x,z)=>`${x},${z}`;
 function add(item,minX,minZ,maxX,maxZ){for(let z=Math.floor(minZ/EXCLUSION_CELL_SIZE);z<=Math.floor(maxZ/EXCLUSION_CELL_SIZE);z++)for(let x=Math.floor(minX/EXCLUSION_CELL_SIZE);x<=Math.floor(maxX/EXCLUSION_CELL_SIZE);x++){const cellKey=key(x,z),cell=cells.get(cellKey);if(cell)cell.push(item);else cells.set(cellKey,[item])}}
 for(const ring of data.polygons){const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);add({type:0,ring},Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs))}
 for(const [x,z,radius] of data.buildings)add({type:1,x,z,radius},x-radius,z-radius,x+radius,z+radius);
 for(const [x0,z0,x1,z1,radius] of data.segments)add({type:2,x0,z0,x1,z1,radius},Math.min(x0,x1)-radius,Math.min(z0,z1)-radius,Math.max(x0,x1)+radius,Math.max(z0,z1)+radius);
 const [minX,minZ,maxX,maxZ]=data.coverage;
 return(x,z)=>{
  // Outside the downloaded mask coverage, omit generated trees rather than
  // risk placing them on unmapped farms or settlements.
  if(x<minX||x>maxX||z<minZ||z>maxZ)return true;
  const candidates=cells.get(key(Math.floor(x/EXCLUSION_CELL_SIZE),Math.floor(z/EXCLUSION_CELL_SIZE)));if(!candidates)return false;
  for(const item of candidates){if(item.type===0&&pointInRing(x,z,item.ring))return true;if(item.type===1&&(x-item.x)**2+(z-item.z)**2<=item.radius**2)return true;if(item.type===2&&distanceToSegmentSquared(x,z,item.x0,item.z0,item.x1,item.z1)<=item.radius**2)return true}
  return false;
 };
}
export const isMappedVegetationExclusion=createVegetationExclusionIndex(BJORLI_VEGETATION_EXCLUSIONS);
export function addDitheredDistanceFade(material,nearStart,nearEnd,farStart,farEnd,key,projectionScale={value:600}){
 const compile=material.onBeforeCompile.bind(material),programKey=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  compile(shader);shader.uniforms.uTreeProjectionScale=projectionScale;
  // All vertices of an instance share its centre: calculate LOD once per
  // vertex, not once for every transparent pixel of its bounding rectangle.
  shader.vertexShader='uniform float uTreeProjectionScale;\nvarying float vTreeFade;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
   vec3 vegetationCentre=(modelMatrix*instanceMatrix*vec4(0.,2.15,0.,1.)).xyz;
   float vegetationDistance=distance(cameraPosition,vegetationCentre);
   float treeHeight=4.3*length((modelMatrix*instanceMatrix)[1].xyz);
   float treeDepth=max(1.0,-(viewMatrix*vec4(vegetationCentre,1.0)).z);
   float vTreePixels=treeHeight*uTreeProjectionScale/treeDepth;
   vTreeFade=smoothstep(${nearStart.toFixed(1)},${nearEnd.toFixed(1)},vegetationDistance)*(1.0-smoothstep(${farStart.toFixed(1)},${farEnd.toFixed(1)},vegetationDistance))*smoothstep(6.0,16.0,vTreePixels);
   #include <project_vertex>`);
  shader.fragmentShader='varying float vTreeFade;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
   float vegetationFade=vTreeFade;
   if(vegetationFade<.001)discard;
   // Fully present trees need no dither hash or per-pixel distance math.
   if(vegetationFade<.999){
    float vegetationDither=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
    if(vegetationDither>vegetationFade)discard;
   }`);
  if(key.startsWith('mid-'))shader.fragmentShader=shader.fragmentShader.replace('if(vegetationDither>vegetationFade)','if(1.0-vegetationDither>vegetationFade)');
 };
 material.customProgramCacheKey=()=>`vegetation-vertex-fade-v3-${key}-${programKey}`;return material;
}

export function createVegetation({scene,renderer,camera,location,sampleHeight,sampleColor,sampleLandClass=()=>0,foliageImages=null,speciesAt=null,treesNear=()=>[],isExcluded=()=>false,isWater,isReady,onCounts}){
 const root=new THREE.Group();root.name='VEGETATION';scene.add(root);
 const auditEnabled=new URLSearchParams(globalThis.location.search).get('vegetationAudit')==='1';
 const lightweight=location.icao==='ENLB',budget=lightweight?BJORLI_VEGETATION_BUDGET:null;
 const variants=budget?.variants??1,species=TREE_SPECIES.flatMap(name=>Array(variants).fill(name));
 const midRadius=budget?.radius??MID_RADIUS,maxMid=budget?.maxCards??MAX_MID,farStart=budget?.fadeStart??950,farEnd=budget?.fadeEnd??1350;
 const treeAtlas=createTreeAtlas(foliageImages),bakeMaterial=createTreeMaterial(treeAtlas);
 const treeProjectionScale={value:600};
 treeAtlas.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const treeGeometries=species.map((name,index)=>lightweight?createTreeGroveGeometry(name,{variant:index%variants}):createTreeGeometry(name)),impostors=treeGeometries.map(g=>bakeTreeImpostor(renderer,g,bakeMaterial,{size:budget?.atlasCellSize??256,neutral:lightweight}));
 bakeMaterial.dispose();
 const treeMaterial=addDitheredDistanceFade(createTreeMaterial(treeAtlas),0,1,NEAR_FADE_START,NEAR_FADE_END,'near',treeProjectionScale);
 if(foliageImages){treeMaterial.color.set(0xcbd7a9);treeMaterial.emissiveIntensity=.22;}
 const billboardGeometry=new THREE.PlaneGeometry(4.7,4.7);
 const midMaterials=species.map((name,index)=>addDitheredDistanceFade(createImpostorMaterial(impostors[index].texture,{size:budget?.atlasCellSize??256}),lightweight?0:NEAR_FADE_START,lightweight?1:NEAR_FADE_END,farStart,farEnd,`mid-${name}`,treeProjectionScale));
 // Double-buffer instance data. Never edit the forest currently being drawn.
 function makeBatches(){const group=new THREE.Group();root.add(group);return {group,
  near:new VegetationBatches(group,treeGeometries,species.map(()=>treeMaterial),{name:'VEGETATION_NEAR',cellSize:240}),
  mid:new VegetationBatches(group,species.map(()=>billboardGeometry),midMaterials,{name:'VEGETATION_DISTANT',cellSize:960,padding:25,singleBatch:lightweight})}}
 let active=makeBatches(),staging=makeBatches();staging.group.visible=false;
 const auditGeometry=auditEnabled?new THREE.BufferGeometry():null,auditMaterial=auditEnabled?new THREE.PointsMaterial({size:7,sizeAttenuation:true,vertexColors:true,depthTest:false,transparent:true,opacity:.9}):null,auditPoints=auditEnabled?new THREE.Points(auditGeometry,auditMaterial):null;if(auditPoints){auditPoints.name='VEGETATION_AUDIT';auditPoints.renderOrder=100;root.add(auditPoints)}
 const auditLegend=auditEnabled?document.createElement('div'):null;if(auditLegend){auditLegend.textContent='VEGETATION AUDIT  •  GREEN placed  •  RED mapped exclusion  •  AMBER imagery rejection';Object.assign(auditLegend.style,{position:'fixed',left:'50%',top:'18px',transform:'translateX(-50%)',zIndex:'1000',padding:'9px 14px',borderRadius:'8px',background:'rgba(5,22,29,.86)',color:'#f4f7f5',font:'12px monospace',letterSpacing:'.04em',pointerEvents:'none'});document.body.append(auditLegend)}
 const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),scale=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),axis=new THREE.Vector3();
 // Geometry/texture albedo is already species-colored; instance colors only
 // provide a gentle per-tree variation instead of multiplying foliage black.
 const speciesColors=[new THREE.Color(0xd5e1cd),new THREE.Color(0xdce5d2),new THREE.Color(0xe4ead8)],midColors=[new THREE.Color(0xc8d5c1),new THREE.Color(0xd1dbc8),new THREE.Color(0xdce3d0)];
 let anchorX=Infinity,anchorZ=Infinity,invalid=true,disposed=false,build=null;
 function invalidate(){invalid=true}
 function forestSuitability(x,z,height,slope){
  if(location.icao!=='ENML'&&Math.abs(x*Math.cos(location.headingDeg*Math.PI/180)+z*Math.sin(location.headingDeg*Math.PI/180))<42&&Math.abs(x*Math.sin(location.headingDeg*Math.PI/180)-z*Math.cos(location.headingDeg*Math.PI/180))<location.runwayM*.62)return 0;
  const samples=[sampleColor(x,z),sampleColor(x-22,z),sampleColor(x+22,z),sampleColor(x,z-22),sampleColor(x,z+22)];if(samples.some(sample=>!sample))return 0;
  const rgb=samples[0],[r,g,b]=rgb,brightness=(r+g+b)/3,green=g-(r+b)*.5;
  let variance=0;for(const color of samples){const luma=(color[0]+color[1]+color[2])/3;variance+=Math.abs(luma-brightness)}variance/=samples.length;
  const greenScore=smoothstep(.008,.082,green),forestTexture=smoothstep(.012,.055,variance),darkForest=1-smoothstep(.46,.66,brightness),notWater=smoothstep(.018,.075,g-b),notSnow=1-smoothstep(.67,.87,brightness);
  const elevationM=height+location.elevationM,treeline=location.treelineM??1080,altitude=1-smoothstep(treeline-180,treeline+45,elevationM),slopeScore=1-smoothstep(.58,.82,slope);
  // Broad and medium coherent noise produces real-looking forest stands and
  // irregular clearings. The previous sine pattern was too even and could be
  // read as a repeating stippled carpet from soaring altitude.
  const broadStand=standNoise(x,z,720,0x41c64e6d),localStand=standNoise(x,z,230,0x1b873593),forestPatch=smoothstep(.24,.68,broadStand*.62+localStand*.38);
  const mappedClass=sampleLandClass(x,z);if(mappedClass===4||mappedClass===5||mappedClass===6)return 0;
  const bareOrBuilt=(brightness>.57&&green<.04)||(brightness>.31&&forestTexture<.12),snowOrWater=notSnow<.34||notWater<.25;
  // Broad OSM forest polygons may contain fields, quarries, clearcuts and
  // buildings. Mapping can boost a plausible forest pixel, never override a
  // strong visual veto from the current high-resolution aerial image.
  const imageryScore=greenScore*forestTexture*darkForest*notWater*notSnow;
  if(location.icao==='ENML'&&mappedClass===7)return clamp(greenScore*notWater*notSnow*.24*altitude*slopeScore,0,.24);
  if(mappedClass===1&&(bareOrBuilt||snowOrWater||imageryScore<.12))return 0;
  const forestEvidence=clamp((darkForest*.45+forestTexture*.4+greenScore*.15)*notWater*notSnow,0,1),coverWeight=mappedClass===1?.48+.46*forestEvidence:mappedClass===2?.24:mappedClass===3?.08:0;
  return clamp(Math.max(imageryScore,coverWeight)*altitude*slopeScore*(.34+.66*forestPatch),0,1);
 }
 function* rebuild(centerX,centerZ){
  if(disposed||!isReady())return;
  invalid=false;
  const nearBatches=staging.near,midBatches=staging.mid;
  nearBatches.begin();midBatches.begin();
  const counts=species.map(()=>0),auditPositions=[],auditColors=[];let midCount=0,mappedRejected=0,classifierRejected=0;
  const audit=(x,y,z,color)=>{if(!auditEnabled)return;auditPositions.push(x,y+7,z);auditColors.push(...color)};
  const tileX=Math.floor(centerX/TILE_SIZE),tileZ=Math.floor(centerZ/TILE_SIZE),tileRadius=Math.ceil(midRadius/TILE_SIZE);
  function* candidates(){
   // Mapped individual trees get first access to the bounded instance budget.
   for(const tree of treesNear(centerX,centerZ,midRadius))yield [Math.floor(tree.x/TILE_SIZE),Math.floor(tree.z/TILE_SIZE),tree.id,tree.x,tree.z,true];
   const cells=[];
   for(let tz=tileZ-tileRadius;tz<=tileZ+tileRadius;tz++)for(let tx=tileX-tileRadius;tx<=tileX+tileRadius;tx++)cells.push({tx,tz,d:(tx-tileX)**2+(tz-tileZ)**2});
   // A dense forest must spend its bounded instance budget around the viewer
   // before filling distant map cells.
   cells.sort((a,b)=>a.d-b.d);
   if(lightweight){
    // Reserve 15% of the same card budget for the outer woodland. Filling
    // every near cell first previously left a conspicuous bare forest ring.
    const outerLimit=Math.floor(maxMid*.15),outerCandidates=36;
    outer:for(const {tx,tz,d} of cells){if(d<9)continue;
     for(let k=0;k<outerCandidates;k++){
      if(midCount>=outerLimit)break outer;
      const i=(budget?.candidatesPerTile??CANDIDATES_PER_TILE)+k;
      yield [tx,tz,i,(tx+randomFor(tx,tz,i,0))*TILE_SIZE,(tz+randomFor(tx,tz,i,1))*TILE_SIZE,false];
     }
    }
   }
   for(const {tx,tz} of cells)for(let i=0;i<(budget?.candidatesPerTile??CANDIDATES_PER_TILE);i++)yield [tx,tz,i,(tx+randomFor(tx,tz,i,0))*TILE_SIZE,(tz+randomFor(tx,tz,i,1))*TILE_SIZE,false];
  }
  for(const [tx,tz,i,x,z,mappedTree] of candidates()){
   if(midCount>=maxMid&&!auditEnabled)break;
   yield; // Includes rejected candidates, so empty terrain is budgeted too.
   const dx=x-centerX,dz=z-centerZ,distance=Math.hypot(dx,dz);if(distance>midRadius)continue;
   const height=sampleHeight(x,z);if(height===null||!Number.isFinite(height)||isWater(x,z,height))continue;
   if(isExcluded(x,z,distance)){mappedRejected++;if(randomFor(tx,tz,i,9)<.28)audit(x,height,z,[1,.12,.05]);continue}
   const sample=18,hx0=sampleHeight(x-sample,z),hx1=sampleHeight(x+sample,z),hz0=sampleHeight(x,z-sample),hz1=sampleHeight(x,z+sample);
   if(![hx0,hx1,hz0,hz1].every(Number.isFinite))continue;
   const slope=Math.hypot((hx1-hx0)/(sample*2),(hz1-hz0)/(sample*2)),suitability=forestSuitability(x,z,height,slope);
   if(!mappedTree&&randomFor(tx,tz,i,2)>=suitability*.94){classifierRejected++;if(randomFor(tx,tz,i,9)<.035)audit(x,height,z,[1,.65,.05]);continue}
   const elevationM=height+location.elevationM,altitudeFactor=1-smoothstep((location.treelineM??1080)-260,(location.treelineM??1080)+20,elevationM),speciesRoll=standNoise(x,z,420,0x27d4eb2d)*.72+randomFor(tx,tz,i,3)*.28,speciesIndex=speciesAt?speciesAt(x,z,speciesRoll):elevationM>900?(speciesRoll<.58?2:1):(speciesRoll<.46?0:speciesRoll<.76?1:2),standHeight=.78+standNoise(x,z,310,0x165667b1)*.46,edgeHeight=mappedTree?1:.64+.36*smoothstep(.08,.55,suitability),baseHeight=edgeHeight*(speciesIndex===2?9:12)*(0.76+randomFor(tx,tz,i,4)*.48)*standHeight*(.66+.34*altitudeFactor),widthScale=.88+randomFor(tx,tz,i,5)*.58,rotation=randomFor(tx,tz,i,6)*Math.PI*2,standShade=.86+standNoise(x,z,520,0x6d2b79f5)*.22;
   position.set(x,height-.15,z);quaternion.setFromAxisAngle(up,rotation);scale.set(baseHeight*.25*widthScale*(lightweight?1.8:1),baseHeight*.25,baseHeight*.25*widthScale*(lightweight?1.8:1));matrix.compose(position,quaternion,scale);
   const treeIndex=speciesIndex*variants+Math.min(variants-1,Math.floor(randomFor(tx,tz,i,12)*variants));
   if(midCount<maxMid){midBatches.add(treeIndex,matrix,midColors[speciesIndex].clone().multiplyScalar(standShade*(.94+randomFor(tx,tz,i,7)*.1)));midCount++}
   audit(x,height,z,[.12,1,.18]);
   if(!lightweight&&distance<=NEAR_BUILD_RADIUS&&counts[speciesIndex]<MAX_NEAR_PER_SPECIES){counts[speciesIndex]++;nearBatches.add(treeIndex,matrix,speciesColors[speciesIndex].clone().multiplyScalar(standShade*(.94+randomFor(tx,tz,i,8)*.12)))}
  }
  yield* nearBatches.finishIncremental();yield* midBatches.finishIncremental();
  if(auditGeometry){auditGeometry.setAttribute('position',new THREE.Float32BufferAttribute(auditPositions,3));auditGeometry.setAttribute('color',new THREE.Float32BufferAttribute(auditColors,3));auditGeometry.computeBoundingSphere()}
  active.group.visible=false;staging.group.visible=true;[active,staging]=[staging,active];
  anchorX=centerX;anchorZ=centerZ;onCounts?.({near:counts.reduce((sum,count)=>sum+count,0),mid:midCount,mappedRejected,classifierRejected,mode:lightweight?'image-based-groves':'mesh-and-cards',treeTriangles:lightweight?midCount*2:null,batches:midBatches.cells.size});
 }
 function setEnabled(enabled){root.visible=Boolean(enabled);if(auditLegend)auditLegend.hidden=!root.visible}
 function update(worldPosition){if(disposed||!root.visible||!isReady())return;
  treeProjectionScale.value=renderer.domElement.height*.5*camera.projectionMatrix.elements[5];
  if(!build&&(invalid||Math.hypot(worldPosition.x-anchorX,worldPosition.z-anchorZ)>TILE_SIZE*.5))build=rebuild(worldPosition.x,worldPosition.z);
  if(build){const work=advanceVegetationWork(build,location.icao==='ENLB'?{budgetMs:1.25,maxSteps:2048}:{});root.userData.buildSliceMs=work.elapsedMs;if(work.done)build=null}
  // Camera distance, including altitude, matches the fragment LOD fades.
  // Bounds are conservative, so no visible crown disappears at a cell edge.
  active.near.updateVisibility(camera.position,0,NEAR_FADE_END,!lightweight);
  active.mid.updateVisibility(camera.position,lightweight?0:NEAR_FADE_START,farEnd);
 }
 function dispose(){disposed=true;build?.return();build=null;for(const batches of [active,staging]){batches.near.dispose();batches.mid.dispose()}scene.remove(root);for(const geometry of treeGeometries)geometry.dispose();treeMaterial.dispose();treeAtlas.dispose();billboardGeometry.dispose();midMaterials.forEach(m=>m.dispose());impostors.forEach(t=>t.dispose());auditGeometry?.dispose();auditMaterial?.dispose();auditLegend?.remove()}
 return{root,update,invalidate,dispose,setEnabled};
}
