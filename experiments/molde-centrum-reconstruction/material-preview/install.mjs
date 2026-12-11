import fs from 'node:fs';
import path from 'node:path';
const stage=fs.realpathSync(process.argv[2]);
if(!stage.startsWith('/private/tmp/molde-centrum.')||!fs.existsSync(path.join(stage,'.aro-disposable'))){
  throw Error('Expected the isolated Molde stage');
}
const materialPath=path.join(stage,'centre-reconstruction/centre-material.mjs');
const original=fs.readFileSync(new URL('../candidate/centre-material.mjs',import.meta.url),'utf8');
const anchor="  const result=await new GLTFLoader().loadAsync('/centrum-materials/storgata-33.glb');";
if(original.split(anchor).length!==2)throw Error('Unexpected Storgata model loader');
const preview=original.replace(anchor,`  const textured=new URLSearchParams(location.search).get('facadeTextures')==='1';
  const filename=textured?'storgata-33-textured.glb':'storgata-33.glb';
  const result=await new GLTFLoader().loadAsync('/centrum-materials/'+filename);`);
fs.copyFileSync(new URL('./assets/storgata-33-textured.glb',import.meta.url),
  path.join(stage,'public/centrum-materials/storgata-33-textured.glb'));
fs.writeFileSync(materialPath,preview);
const reviewPath=path.join(stage,'storgata-texture-review');
fs.mkdirSync(reviewPath,{recursive:true});
for(const [source, target] of [
  ['review.html','index.html'],
  ['review.mjs','review.mjs'],
  ['assets/red-render-albedo.png','red-render-albedo.png'],
  ['assets/patinated-copper-albedo.png','patinated-copper-albedo.png'],
]){
  fs.copyFileSync(new URL(source,import.meta.url),path.join(reviewPath,target));
}
