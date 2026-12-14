import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {ShaderLib,Texture} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {decodeVisibility} from '../aircraft/as33-me/master-visibility.js';
import {prepareMaster} from '../aircraft/as33-me/master-flight.js';
import {createAS33MeDiscusReflection} from '../aircraft/as33-me/discus-finish.js';

const read=file=>readFileSync(new URL('../aircraft/as33-me/'+file,import.meta.url));
const glb=read('AS33-Me-electric-v1.glb');
const bytes=gunzipSync(read('master-visibility.bin'));

test('Me lightmap matches the flight GLB, with separate contact and canopy visibility in the recesses',()=>{
 const {header,map,vertices}=decodeVisibility(bytes);
 assert.equal(header.source,createHash('sha256').update(glb).digest('hex'));
 const [w,h]=header.size,occupied=new Uint8Array(w*h);
 for(const [part,[x,y,width,height,scale]] of Object.entries(header.planes)){
  assert(x>=0&&y>=0&&x+width<=w&&y+height<=h,part);
  for(let j=y;j<y+height;j++){
   const row=occupied.subarray(j*w+x,j*w+x+width);
   assert(!row.includes(1),part);row.fill(1);
  }
  if(['speed','mechanical','vario','lx9070','acd57','cu34-lcd'].includes(part)){
   const sample=(offset,channel)=>map.image.data[2*((y+(height>>1))*w+x+(width>>1)+offset)+channel];
   for(const channel of [0,1]){
    assert(sample(Math.round(width*.23),channel)>sample((width>>1)-3*scale,channel)+25,part);
   }
  }
 }
 assert.equal(Object.values(header.vertices).reduce((sum,[start,count])=>Math.max(sum,start+count),0),vertices.length);
 assert.throws(()=>decodeVisibility(bytes.subarray(0,65536)));
 map.dispose();
});

test('Me live LCDs, moving hands, seven coated covers and canopy compose with the shared reflection capture',async t=>{
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async()=>({width:32,height:32});
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 t.after(()=>{delete globalThis.self;delete globalThis.createImageBitmap;delete globalThis.document;});
 const glider=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
 const reflection=new Texture(),visibility=decodeVisibility(bytes);
 const me=prepareMaster(glider,{reflection,visibility});
 const capture=createAS33MeDiscusReflection(me,null,null,[]);
 t.after(()=>{capture.dispose();me.dispose();reflection.dispose();});
 const parts=new Map();
 me.model.traverse(o=>{if(o.isMesh)parts.set(o.userData.name,o);});
 const mesh=name=>parts.get('R2 '+name);
 const compile=object=>{
  const m=object.material;
  const shader={...(m.isMeshBasicMaterial?ShaderLib.basic:ShaderLib.physical),uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
 };
 assert.equal(me.finish.visibility.planes,10);
 assert.ok(me.finish.visibility.surfaces>600);
 for(const [face,hand] of [['speed','Airspeed hand'],['mechanical','Variometer hand']]){
  const shader=compile(mesh(face));
  assert(mesh(face).receiveShadow&&mesh(hand).userData.foregroundCastsShadow);
  assert.equal(shader.uniforms.uMePointer.value,mesh(hand).quaternion);
  assert.equal(shader.uniforms.uMeAtlas.value,visibility.map);
  assert(shader.uniforms.uMeRest.value.length()>.02);
 }
 for(const face of ['lx9070','acd57','cu34-lcd','vario']){
  const screen=mesh(face);
  assert(screen.material.map.isCanvasTexture&&!screen.material.toneMapped);
  assert.equal(compile(screen).uniforms.uMeAtlas.value,visibility.map);
 }
 const lenses=[...parts.values()].filter(o=>o.userData.instrumentGlass);
 assert.equal(lenses.length,7);
 for(const lens of lenses){
  assert(lens.receiveShadow&&!lens.userData.foregroundCastsShadow);
  assert(lens.material.transparent&&!lens.material.depthWrite);
  assert.equal(lens.material.envMap,reflection);
  const shader=compile(lens);
  assert.match(shader.fragmentShader,/vec4 cockpit=sampleInstrumentInterior/);
  assert(shader.uniforms.uMeRadius.value.x>0);
 }
 assert(mesh('Glass | LX9070').material.specularIntensity<mesh('Glass | speed').material.specularIntensity);
 const guides=[...parts.values()].filter(o=>o.material.name==='Me | polycarbonate guide · clear');
 assert.equal(guides.length,9);
 for(const guide of guides){
  assert(guide.material.transparent&&!guide.material.depthWrite);
  assert(!guide.userData.foregroundCastsShadow);
  assert.equal(guide.material.envMap,reflection);
 }
 assert.equal(me.glass.length,3);
 for(const o of me.glass){
  assert.equal(o.material.transmission,1);
  assert(!o.userData.foregroundCastsShadow);
  assert.match(compile(o).fragmentShader,/vec4 cockpit=discusInteriorReflection/);
 }
});
