import fs from 'node:fs';
import path from 'node:path';

const [stageArg, folderArg, outlinesArg] = process.argv.slice(2);
const stage = fs.realpathSync(stageArg);
if (!stage.startsWith('/private/tmp/') || !fs.existsSync(path.join(stage,'.aro-disposable'))) {
  throw Error('This installer requires the disposable Årø stage');
}
const target = name => path.join(stage, name === 'urban-buildings.json' ? 'public/scenery/molde' : '', name);
const runtime = fs.readdirSync(folderArg);
for (const name of runtime) fs.copyFileSync(path.join(folderArg,name), target(name));

const {roofs} = JSON.parse(fs.readFileSync(outlinesArg,'utf8'));
const inventory = JSON.parse(fs.readFileSync(target('urban-buildings.json'),'utf8'));
for (const roof of roofs) {
  if (inventory.buildings.some(b=>b.id===roof.id)) throw Error('Duplicate observed roof ID');
  const home = roof.label !== 'D15';
  inventory.buildings.push({
    id: roof.id, name: 'Årø measured roof '+roof.label, p: roof.p,
    kind: home?'house':'commercial', home, observedRoof: roof.mesh,
    estimated: false
  });
}
fs.writeFileSync(target('urban-buildings.json'), JSON.stringify(inventory)+'\n');

const modulePath = target('molde-urban.js');
const source = fs.readFileSync(modulePath,'utf8');
const anchor = 'export function urbanGeometry(b,site,height=0){';
if (source.split(anchor).length !== 2) throw Error('Expected one urban geometry entry point');
fs.copyFileSync(new URL('./observed-roof.mjs',import.meta.url),target('aro-observed-roof.mjs'));
fs.writeFileSync(modulePath,
  "import {observedRoofGeometry} from './aro-observed-roof.mjs';\n" +
  source.replace(anchor,anchor+'\n if(b.observedRoof)return observedRoofGeometry(b,site,height,urbanRoofColour(b));'));
