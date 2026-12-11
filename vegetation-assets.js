import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Deterministic foliage geometry; Bjorli optionally uses CC0 scanned branch imagery.
export const TREE_SPECIES=['spruce','pine','birch'];
export const IMPOSTOR_SIZE=256;
const VIEWS=8, ROWS=3;
function random(seed){return()=>{seed=Math.imul(seed,1664525)+1013904223|0;return(seed>>>0)/4294967296}}

export function createTreeAtlas(images=null){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
 const ctx=canvas.getContext('2d'),rng=random(8917);
 // Four padded quadrants: spruce bough, pine needles, birch leaves, bark.
 for(let species=0;species<3;species++){
  const ox=(species%2)*512,oy=Math.floor(species/2)*512;
  ctx.save();ctx.translate(ox,oy);ctx.strokeStyle='#635443';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(256,460);ctx.lineTo(251,63);ctx.stroke();
  for(let branch=0;branch<18;branch++){
   const t=branch/18,y=95+t*325,side=branch%2?1:-1,length=(65+110*Math.sin(t*Math.PI))*(.75+rng()*.25);
   const ex=256+side*length,ey=y-25-rng()*25;
   ctx.strokeStyle='#625542';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(256,y+30);ctx.lineTo(ex,ey);ctx.stroke();
   for(let leaf=0;leaf<(species===2?15:42);leaf++){
    const u=rng(),x=256+(ex-256)*u,ly=y+30+(ey-y-30)*u;
    const shade=.7+rng()*.6;
    if(species===2){
     ctx.fillStyle=`rgb(${Math.round(86*shade)},${Math.round(123*shade)},${Math.round(45*shade)})`;
     ctx.beginPath();ctx.ellipse(x+(rng()-.5)*38,ly+(rng()-.5)*40,5+rng()*8,3+rng()*5,rng()*Math.PI,0,Math.PI*2);ctx.fill();
    }else{
     ctx.strokeStyle=`rgb(${Math.round((species===0?47:66)*shade)},${Math.round((species===0?88:101)*shade)},${Math.round(49*shade)})`;
     ctx.lineWidth=species===0?2:2.7;
     for(let n=0;n<3;n++){const angle=-Math.PI*.5+side*(.3+rng()*1.7),l=(species===0?13:23)+rng()*17;
      ctx.beginPath();ctx.moveTo(x,ly);ctx.lineTo(x+Math.cos(angle)*l,ly+Math.sin(angle)*l);ctx.stroke();}
    }
   }
  }
  ctx.restore();
 }
 ctx.fillStyle='#e3dfd3';ctx.fillRect(512,512,512,512);
 for(let i=0;i<1700;i++){const x=518+rng()*500,y=518+rng()*500;ctx.fillStyle=rng()<.5?'#9f998b':'#f5f1e4';ctx.globalAlpha=.15+rng()*.45;ctx.fillRect(x,y,1+rng()*4,3+rng()*55)}
 ctx.globalAlpha=1;
 if(images){
  for(const [tile,key,crop] of [[0,'spruce',[350,0,360,370]],[1,'pine',[0,0,250,460]]]){
   const work=document.createElement('canvas');work.width=work.height=512;const c=work.getContext('2d');
   c.drawImage(images[key+'Color'],...crop,0,0,512,512);const pixels=c.getImageData(0,0,512,512);
   c.clearRect(0,0,512,512);c.drawImage(images[key+'Alpha'],...crop,0,0,512,512);const mask=c.getImageData(0,0,512,512);
   for(let i=0;i<pixels.data.length;i+=4)pixels.data[i+3]=mask.data[i];
   c.putImageData(pixels,0,0);ctx.clearRect(tile*512,0,512,512);ctx.drawImage(work,tile*512,0);
  }
  ctx.drawImage(images.bark,512,512,512,512);
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 return map;
}

function atlasGeometry(g,tile,color){
 const uv=g.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,(tile%2)*.5+.012+uv.getX(i)*.476,1-Math.floor(tile/2)*.5-.012-(1-uv.getY(i))*.476);
 const c=new THREE.Color(color),colors=new Float32Array(g.attributes.position.count*3);
 for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b}
 g.setAttribute('color',new THREE.BufferAttribute(colors,3));return g;
}

export function createTreeGeometry(species,{shadow=false,detail=1,texturedBark=false,variant=0}={}){
 const index=TREE_SPECIES.indexOf(species);if(index<0)throw new Error('Unknown tree species');
 const rng=random(211+index*81+variant*7103),parts=[];
 const trunk=atlasGeometry(new THREE.CylinderGeometry(.025,.10,3.6,7,3),3,species==='birch'?0xe8e1cd:texturedBark?0xffffff:0x806247);trunk.translate(0,1.8,0);parts.push(trunk);
 // White bark gets dark horizontal lenticels as geometry, not a white cone.
 if(species==='birch'&&!shadow)for(let i=0;i<14;i++){
  const scar=atlasGeometry(new THREE.CylinderGeometry(.063,.065,.014,7,1,true,0,1+rng()),3,0x49483e);
  scar.rotateY(rng()*Math.PI*2);scar.translate(0,.25+rng()*1.5,0);parts.push(scar);
 }
 const count=shadow?20:Math.round((index===0?100:index===1?92:120)*detail);
 for(let i=0;i<count;i++){
  const t=i/count,angle=i*2.399963+rng()*.65;
  let y,r,size;
  if(index===0){y=.55+t*3.5;r=(1-t)*.78;size=.5+(1-t)*.67}
  else if(index===1){y=2+t*1.8;r=Math.sin(t*Math.PI)*.85;size=.7+rng()*.36}
  else{y=1.05+t*2.8;r=Math.sin(t*Math.PI)*.77;size=.7+rng()*.4}
  r*=.65+rng()*.65;
  if(variant){
   r*=index===0?.82:index===1?1.16:.9;
   y*=index===0?1.03:.93;
   r*=.8+.25*Math.sin(t*17.+variant*2.1);
  }
  if(detail>1){
   // Open, irregular branch tiers and asymmetric crown instead of a solid cone.
   const tier=Math.floor(t*13);r*=.72+.3*Math.sin(tier*2.73+index);
   r*=1.+.18*Math.sin(angle*3.+t*7.);
  }
  if(detail>1){size*=.66;y+=(rng()-.5)*.12;}
  const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
  if(!shadow&&i%12===0&&r>.12){
   const start=new THREE.Vector3(0,y-.2,0),end=new THREE.Vector3(x,y,z),direction=end.clone().sub(start);
   const branch=atlasGeometry(new THREE.CylinderGeometry(.008,.023,direction.length(),4,1,true),3,index===2?0xb3ac98:0x806247);
   branch.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize()));branch.translate(...start.add(end).multiplyScalar(.5).toArray());parts.push(branch);
  }
  const card=atlasGeometry(new THREE.PlaneGeometry(size,size),index,0xffffff);
  // Inclined branch cards form a volume visible from the air, not upright crosses.
  card.rotateX(-.35-rng()*1.1);card.rotateY(angle);card.translate(x,y,z);
  const n=card.attributes.normal;
  const normal=new THREE.Vector3(x*.65,.45,z*.65).normalize();
  for(let j=0;j<n.count;j++)n.setXYZ(j,normal.x,normal.y,normal.z);
  parts.push(card);
 }
 const result=mergeGeometries(parts);parts.forEach(p=>p.dispose());result.computeBoundingSphere();result.computeBoundingBox();return result;
}

// A small woodland stand is baked once and rendered as one two-triangle card.
// Fifteen narrow, uneven stems fill the forest silhouette without extra live
// geometry or draw calls. The footprint stays inside the same 4.7 m bake box.
export function createTreeGroveGeometry(species,{variant=0}={}){
 const parts=[],rng=random(7123+variant*191),stems=15;
 for(let i=0;i<stems;i++){
  const g=createTreeGeometry(species,{detail:1,texturedBark:true,variant:variant*stems+i});
  const angle=i*2.399963+rng()*.8,r=Math.sqrt((i+.5)/stems)*1.15,x=Math.cos(angle)*r+(rng()-.5)*.15,z=Math.sin(angle)*r+(rng()-.5)*.15,height=.6+rng()*.39,width=.28+rng()*.17;
  g.scale(width,height,width);g.rotateY(rng()*Math.PI*2);g.translate(x,0,z);parts.push(g);
 }
 const result=mergeGeometries(parts);parts.forEach(g=>g.dispose());result.computeBoundingBox();result.computeBoundingSphere();return result;
}

export function createTreeMaterial(map){
 return new THREE.MeshStandardMaterial({map,vertexColors:true,alphaTest:.28,side:THREE.DoubleSide,roughness:.94,metalness:0,emissive:0x51694a,emissiveMap:map,emissiveIntensity:.12});
}

// Bake 8 azimuths at 0/45/90 degrees once at startup, not every frame.
// The aerial row is important for a flight sim: trees must not vanish from above.
export function bakeTreeImpostor(renderer,geometry,material,{size=IMPOSTOR_SIZE,neutral=false}={}){
 const target=new THREE.WebGLRenderTarget(size*VIEWS,size*ROWS,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,depthBuffer:true});
 const scene=new THREE.Scene(),mesh=new THREE.Mesh(geometry,material);scene.add(mesh);
 scene.add(new THREE.HemisphereLight(0xf3f7ff,0x6d7252,neutral?1.8:2.3));
 const sun=new THREE.DirectionalLight(0xffffff,.65);sun.position.set(-3,7,5);scene.add(sun);
 const camera=new THREE.OrthographicCamera(-2.35,2.35,2.35,-2.35,.1,30),centre=new THREE.Vector3(0,2.15,0);
 const oldTarget=renderer.getRenderTarget(),viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),scissorTest=renderer.getScissorTest(),clear=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear,tone=renderer.toneMapping,xr=renderer.xr.enabled;
 try{
  renderer.xr.enabled=false;renderer.toneMapping=THREE.NoToneMapping;renderer.autoClear=true;renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);renderer.setScissorTest(true);
  for(let row=0;row<ROWS;row++)for(let view=0;view<VIEWS;view++){
   const pitch=Math.min(row*Math.PI/4,Math.PI/2-.001),yaw=view*Math.PI*2/VIEWS;
   camera.position.set(Math.sin(yaw)*Math.cos(pitch)*10,Math.sin(pitch)*10,Math.cos(yaw)*Math.cos(pitch)*10).add(centre);camera.lookAt(centre);
   // Target viewports are physical texels; setViewport() would multiply by
   // the screen DPR and corrupt the atlas on Retina/high-DPI displays.
   target.viewport.set(view*size,row*size,size,size);
   target.scissor.copy(target.viewport);target.scissorTest=true;
   renderer.setRenderTarget(target);renderer.render(scene,camera);
  }
 }finally{
  renderer.setRenderTarget(oldTarget);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.setClearColor(clear,alpha);renderer.autoClear=auto;renderer.toneMapping=tone;renderer.xr.enabled=xr;
 }
 return target;
}

export function createImpostorMaterial(texture,{size=IMPOSTOR_SIZE}={}){
 const material=new THREE.MeshBasicMaterial({map:texture,alphaTest:.24,side:THREE.DoubleSide,fog:true});
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 vTreeView;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
   vec3 transformed=vec3(position);
   vec3 centre=vec3(0.,2.15,0.);
   mat4 treeWorld=modelMatrix*instanceMatrix;
   vec3 worldCentre=(treeWorld*vec4(centre,1.)).xyz;
   vec3 worldView=normalize(cameraPosition-worldCentre);
   // Remove instance yaw before selecting the matching baked view.
   mat3 basis=mat3(normalize(treeWorld[0].xyz),normalize(treeWorld[1].xyz),normalize(treeWorld[2].xyz));
   vec3 localView=vec3(dot(worldView,basis[0]),dot(worldView,basis[1]),dot(worldView,basis[2]));
   float yaw=atan(localView.x,localView.z);
   vTreeView=vec2(mod(yaw/6.2831853+1.,1.)*8.,clamp(asin(clamp(localView.y,0.,1.))/0.78539816,0.,2.));
   vec3 right=normalize(vec3(cos(yaw),0.,-sin(yaw)));
   vec3 treeUp=normalize(cross(localView,right));
   transformed=centre+right*position.x+treeUp*position.y;
  `);
  shader.fragmentShader='varying vec2 vTreeView;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 cell=floor(vTreeView+0.5);
   cell.x=mod(cell.x,8.);
   // Half texel inset avoids neighbouring cells bleeding at tile boundaries.
   vec2 atlasUV=(cell+mix(vec2(0.5/${size.toFixed(1)}),vec2(1.-0.5/${size.toFixed(1)}),vMapUv))/vec2(8.,3.);
   diffuseColor*=texture2D(map,atlasUV);
  `);
 };
 material.customProgramCacheKey=()=> `tree-multiview-v2-${size}`;return material;
}

export async function loadBjorliFoliageImages(){
 const files={spruceColor:'spruce-twig_diff',spruceAlpha:'spruce-twig_alpha',pineColor:'pine-twig_diff',pineAlpha:'pine-twig_alpha',bark:'spruce-bark_diff'};
 return Object.fromEntries(await Promise.all(Object.entries(files).map(async([key,file])=>{
  const image=await new THREE.ImageLoader().loadAsync(`/textures/terrain/bjorli/${file}.jpg`);return [key,image];
 })));
}
