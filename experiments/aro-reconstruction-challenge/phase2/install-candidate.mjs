import fs from 'node:fs';
import path from 'node:path';

const [stage, asset] = process.argv.slice(2);
if (!stage || !asset || !fs.existsSync(path.join(stage,'.aro-disposable'))) {
  throw Error('Provide the disposable scene and exported candidate');
}
const file=path.join(stage,'molde-airport-buildings.js');
const original=fs.readFileSync(file,'utf8');
const imported="import envelopes from './aro-airport-envelopes.json' with {type:'json'};";
if(original.includes(imported)) throw Error('Restore the disposable baseline builder first');
function exactly(source,needle,replacement){
  if(source.split(needle).length!==2)throw Error('Candidate patch anchor missing: '+needle);
  return source.replace(needle,replacement);
}
let source=exactly(original,'export const MOLDE_AIRPORT_IDS',imported+'\nexport const MOLDE_AIRPORT_IDS');
source=exactly(source,' const batches=mats.map(()=>[]);',` const batches=mats.map(()=>[]);
 const envelope=envelopes[b.id];
 if(envelope){
  for(const [material,positions] of Object.entries(envelope)){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
   geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
   geometry.computeVertexNormals();
   batches[Number(material)].push(geometry);
  }
 }`);
source=exactly(source,' if(tower){',' if(tower&&!envelope){');
source=exactly(source,' }else{\n  const outline=terminal?', ' }else if(!tower){\n  const outline=terminal?');
source=exactly(source,'  slab(outline,0,h,0);slab(outline,h,.2,2);','  if(!envelope){slab(outline,0,h,0);slab(outline,h,.2,2);}');
source=exactly(source,"   const a=p[0],bb=p[1],c=p[2],dd=p[3];","   if(!envelope){\n   const a=p[0],bb=p[1],c=p[2],dd=p[3];");
source=exactly(source,"add(g,2);\n   // Choose the edge","add(g,2);\n   }\n   // Choose the edge");
fs.copyFileSync(asset,path.join(stage,'aro-airport-envelopes.json'));
fs.writeFileSync(file,source);
