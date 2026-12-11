import * as THREE from 'three';

const key=(x,z)=>`${x},${z}`;
export function canopyHeight(x,z,step,occupied){
 // Fade to ground at the woodland boundary, including road/building gaps.
 let distance=8;const ix=Math.floor(x/step),iz=Math.floor(z/step);
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  if(occupied.has(key(ix+dx,iz+dz)))continue;
  const left=(ix+dx)*step,top=(iz+dz)*step;
  distance=Math.min(distance,Math.hypot(Math.max(left-x,0,x-left-step),Math.max(top-z,0,z-top-step)));
 }
 const t=Math.min(1,distance/8),edge=t*t*(3-2*t);
 // Rounded, irregular crowns as one connected surface, not separate trees.
 return edge*(3.8+1.1*Math.sin(x*.19+Math.sin(z*.09))*Math.sin(z*.17)+.65*Math.sin(x*.41+z*.27));
}

export function buildCanopyGeometry(cells,step,occupied,sampleHeight,sampleColor,heightScale=1){
 const positions=[],colours=[],indices=[],vertices=new Map();
 function vertex(x,z){
  const k=key(x,z);if(vertices.has(k))return vertices.get(k);
  const ground=sampleHeight(x,z);if(!Number.isFinite(ground))return null;
  const h=canopyHeight(x,z,step,occupied),rgb=sampleColor(x,z);
  const c=rgb?new THREE.Color().setRGB(...rgb,THREE.SRGBColorSpace):new THREE.Color('#45543a');
  // Preserve local image colour rather than painting a saturated green carpet.
  c.lerp(new THREE.Color('#48513b'),.25).multiplyScalar(.92+h*.023);
  const i=positions.length/3;vertices.set(k,i);
  positions.push(x,ground+h*heightScale-.18,z);colours.push(c.r,c.g,c.b);return i;
 }
 for(const [ix,iz] of cells)for(let z=0;z<step;z+=8)for(let x=0;x<step;x+=8){
  const px=ix*step+x,pz=iz*step+z;
  const a=vertex(px,pz),b=vertex(px+8,pz),c=vertex(px,pz+8),d=vertex(px+8,pz+8);
  if([a,b,c,d].some(i=>i===null))continue;
  indices.push(a,c,b,b,c,d);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));g.setIndex(indices);
 g.computeVertexNormals();g.computeBoundingSphere();return g;
}

export function createMoldeCanopy({scene,sampleHeight,sampleColor,isReady,onCounts=()=>{}}){
 const root=new THREE.Group();root.name='Molde low woodland canopy';scene.add(root);
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vCanopyPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCanopyPosition=position;');
  shader.fragmentShader=`varying vec3 vCanopyPosition;
   float canopyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float canopyNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(canopyHash(i),canopyHash(i+vec2(1,0)),f.x),mix(canopyHash(i+vec2(0,1)),canopyHash(i+vec2(1,1)),f.x),f.y);}
   `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float footprint=max(length(dFdx(vCanopyPosition)),length(dFdy(vCanopyPosition)));
   float crownDetail=(canopyNoise(vCanopyPosition.xz*.6)-.5)*(1.-smoothstep(.5,2.,footprint));
   diffuseColor.rgb*=1.+crownDetail*.25;
  `);
 };
 material.customProgramCacheKey=()=> 'molde-low-canopy-v1';
 const tiles=[],occupied=new Set();let step=16,disposed=false,enabled=true,last=0,cursor=0;
 const abort=new AbortController();
 fetch('/scenery/molde/canopy-cells.json',{signal:abort.signal}).then(r=>{if(!r.ok)throw Error('Canopy data unavailable');return r.json();}).then(data=>{
  if(disposed)return;step=data.step;const groups=new Map();
  for(const p of data.cells){occupied.add(key(...p));const k=key(Math.floor(p[0]*step/256),Math.floor(p[1]*step/256));if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
  for(const [k,cells] of groups){const [tx,tz]=k.split(',').map(Number);tiles.push({cells,x:tx*256+128,z:tz*256+128,mesh:null,stamp:0});}
 }).catch(e=>{if(e.name!=='AbortError')console.warn('Molde canopy:',e.message);});
 return {
  setEnabled(value){enabled=value;root.visible=value;},
  invalidate(){for(const t of tiles)t.stamp=0;},
  update(p){
   if(disposed||!enabled||!isReady())return;
   const now=performance.now();if(now-last<100)return;last=now;
   const near=tiles.filter(t=>Math.hypot(t.x-p.x,t.z-p.z)<2400).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)).slice(0,24);
   const active=new Set(near);
   for(const t of tiles)if(t.mesh&&!active.has(t)){root.remove(t.mesh);t.mesh.geometry.dispose();t.mesh=null;t.stamp=0;}
   const tile=near.find(t=>!t.mesh)||near[(cursor++)%near.length];
   // One bounded tile refresh at a time follows terrain streaming without a
   // per-frame elevation query for every vertex or persistent floating crowns.
   if(tile&&(!tile.mesh||tile.stamp===0||now-tile.stamp>10000)){
    const geometry=buildCanopyGeometry(tile.cells,step,occupied,sampleHeight,sampleColor);
    if(tile.mesh){tile.mesh.geometry.dispose();tile.mesh.geometry=geometry;}
    else{tile.mesh=new THREE.Mesh(geometry,material);tile.mesh.receiveShadow=true;root.add(tile.mesh);}
    tile.stamp=now;
   }
   onCounts({patches:root.children.length,triangles:root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)});
  },
  dispose(){disposed=true;abort.abort();root.removeFromParent();for(const t of tiles)t.mesh?.geometry.dispose();material.dispose();}
 };
}
