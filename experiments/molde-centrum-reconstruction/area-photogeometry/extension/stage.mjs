import fs from 'node:fs';
import path from 'node:path';

const input=new URL('../viewer/',import.meta.url);
const output=new URL('./viewer/',import.meta.url);
const cameras=JSON.parse(fs.readFileSync(new URL('./cameras.json',import.meta.url),'utf8'));
fs.mkdirSync(output,{recursive:true});

const html=fs.readFileSync(new URL('index.html',input),'utf8')
  .replaceAll('Moldegård–Roseby','Molde · Centre to Roseby')
  .replace('1.2 km² east of Molde centre','2.34 km² · continuous waterfront')
  .replace('  <label><input', '  <button type="button" data-view="centre" aria-pressed="false">Molde centre</button>\n  <label><input')
  .replace('survey-pilot.mjs','survey-coast.mjs')
  .replace('Molde centre viewer</a>','Original centre viewer</a>');
const moduleText=fs.readFileSync(new URL('survey-pilot.mjs',input),'utf8');
const cameraBlock=/const views=\{[\s\S]*?\n\};/g;
if([...moduleText.matchAll(cameraBlock)].length!==1)throw Error('Expected one camera preset block');
fs.writeFileSync(new URL('index.html',output),html);
fs.writeFileSync(new URL('survey-coast.mjs',output),moduleText.replace(cameraBlock,`const views=${JSON.stringify(cameras,null,2)};`));

if(process.argv[2]){
  const stage=fs.realpathSync(process.argv[2]);
  if(!stage.startsWith('/private/tmp/molde-centrum.')||!fs.existsSync(path.join(stage,'.aro-disposable'))){
    throw Error('The extension can only be installed into the marked disposable preview');
  }
  if(!fs.existsSync(new URL('bundle/pilot.json',output)))throw Error('Build the survey bundle first');
  fs.cpSync(output,path.join(stage,'molde-waterfront-survey'),{recursive:true});
}
