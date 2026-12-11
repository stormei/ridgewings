import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const [rootArg, eligibleFile, evidenceDir] = process.argv.slice(2);
if (!rootArg || !eligibleFile || !evidenceDir) throw Error('Expected stage, eligible ways and evidence directory');
const root = fs.realpathSync(rootArg);
if (!root.startsWith('/private/tmp/') || !fs.existsSync(path.join(root,'.aro-disposable'))) {
  throw Error('Expected the disposable Årø root');
}
const repo = fileURLToPath(new URL('../../../', import.meta.url));
const resolve = name => path.join(root,name);
function edit(file, anchor, replacement) {
  const source = fs.readFileSync(file,'utf8');
  if (source.split(anchor).length!==2) throw Error('Unexpected edit anchor in '+file);
  fs.writeFileSync(file,source.replace(anchor,replacement));
}

const work = fs.mkdtempSync(path.join(root,'coverage-generator-'));
fs.mkdirSync(path.join(work,'source-data/coastline'),{recursive:true});
fs.mkdirSync(path.join(work,'public/scenery/molde'),{recursive:true});
for (const name of ['landmarks','city-landmarks']) {
  fs.copyFileSync(resolve('public/scenery/molde/'+name+'.json'), path.join(work,'public/scenery/molde/'+name+'.json'));
}
fs.copyFileSync(path.join(repo,'source-data/coastline/molde-wide-candidates.json'),
  path.join(work,'source-data/coastline/molde-wide-candidates.json'));
const selected = JSON.parse(fs.readFileSync(eligibleFile,'utf8'));
const generator = path.join(work,'build.mjs');
fs.copyFileSync(path.join(repo,'scripts/build-molde-urban.mjs'),generator);
edit(generator,"import fs from 'node:fs';", `import fs from 'node:fs';\nconst eligible=new Set(${JSON.stringify(selected)});`);
edit(generator,'if(area<12)continue;','if(area<12&&!eligible.has(b.id))continue;');
const run = spawnSync(process.execPath,[generator],{cwd:work,encoding:'utf8'});
if (run.status!==0) throw Error(run.stderr);
const beforeFile = resolve('public/scenery/molde/urban-buildings.json');
const original = JSON.parse(fs.readFileSync(beforeFile,'utf8'));
const generated = JSON.parse(fs.readFileSync(path.join(work,'public/scenery/molde/urban-buildings.json'),'utf8'));
const source = JSON.parse(fs.readFileSync(path.join(work,'source-data/coastline/molde-wide-candidates.json'),'utf8'));
const authored = new Set(['landmarks','city-landmarks','airport-additions'].flatMap(name=>
  JSON.parse(fs.readFileSync(resolve('public/scenery/molde/'+name+'.json'),'utf8')).buildings.map(b=>b.id)));
const selectedSet = new Set(selected);
const existing = new Set(original.buildings.map(b=>b.id));
const tagsById = new Map(source.map(way=>[way.id,way.tags]));
const additions = generated.buildings.filter(b=>selectedSet.has(b.id)&&!authored.has(b.id)&&!existing.has(b.id)).map(b=>{
  const tags=tagsById.get(b.id);
  return tags.amenity==='shelter'?
    {...b,shelter:true,h:b.estimated?2.5:b.h,roof:'flat',roofMapped:false}:b;
});
fs.copyFileSync(beforeFile,path.join(evidenceDir,'original-urban-buildings.json'));
fs.writeFileSync(beforeFile,JSON.stringify({...original,buildings:[...original.buildings,...additions]})+'\n');
fs.writeFileSync(path.join(evidenceDir,'added-buildings.json'),JSON.stringify(additions,null,2)+'\n');

fs.copyFileSync(new URL('./shelter.mjs',import.meta.url),resolve('aro-shelter.mjs'));
edit(resolve('molde-urban.js'),"import {buildUrbanGeometry} from './urban-building-geometry.js';",
  "import {buildUrbanGeometry} from './urban-building-geometry.js';\nimport {shelterGeometry} from './aro-shelter.mjs';");
edit(resolve('molde-urban.js'),'export function urbanGeometry(b,site,height=0){',
  'export function urbanGeometry(b,site,height=0){\n if(b.shelter)return shelterGeometry(b,site,height);');

edit(resolve('showcase-vessels.js'),'  const group=new THREE.Group();',
  '  const group=new THREE.Group();\n  group.visible=false;');
edit(resolve('showcase-vessels.js'),' return {ready,featured,update(seconds,visible,viewer=null){',
  ` return {ready,featured,inspectRunway(runway,width,length){
  root.updateMatrixWorld(true);
  runway.updateMatrixWorld(true);
  const local=new THREE.Matrix4().copy(runway.matrixWorld).invert();
  const world=new THREE.Vector3(),bounds=new THREE.Box3();
  let visible=0,onRunway=0;
  for(const entry of entries){
   if(!root.visible||!entry.group.visible)continue;
   visible++;
   const box=new THREE.Box3().setFromObject(entry.model);
   bounds.makeEmpty();
   for(const x of [box.min.x,box.max.x])for(const z of [box.min.z,box.max.z]){
    bounds.expandByPoint(world.set(x,0,z).applyMatrix4(local));
   }
   if(bounds.min.x<=width/2&&bounds.max.x>=-width/2&&bounds.min.z<=length/2&&bounds.max.z>=-length/2)onRunway++;
  }
  return {visible,onRunway};
 },update(seconds,visible,viewer=null){`);
edit(resolve('game.js'),"const aroBaseline = new URLSearchParams(location.search).has('aroBaseline');",
  `const aroBaseline = new URLSearchParams(location.search).has('aroBaseline');
let aroVesselState=null;
if(aroBaseline&&fjordVessels)fjordVessels.ready.then(()=>{
  fjordVessels.update(0,true);
  aroVesselState=fjordVessels.inspectRunway(runwayGroup,AIRPORT.widthM,AIRPORT.runwayM);
});`);
edit(resolve('game.js'),'   aroStatus={ready, settled:aroSettled, busy, lods:',
  '   aroStatus={ready:ready&&(!fjordVessels||Boolean(aroVesselState)), vessels:aroVesselState, settled:aroSettled, busy, lods:');
console.log(JSON.stringify({existing:original.buildings.length,added:additions.map(b=>b.id)}));
