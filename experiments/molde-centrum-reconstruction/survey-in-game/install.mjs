import fs from 'node:fs';
import path from 'node:path';

const stage=fs.realpathSync(process.argv[2]);
if(!stage.startsWith('/private/tmp/molde-centrum.')||!fs.existsSync(path.join(stage,'.aro-disposable'))){
  throw Error('Use a disposable Molde stage with the existing centrum experiment installed');
}

const moduleDir=path.join(stage,'centre-reconstruction');
const gamePath=path.join(stage,'game.js');
const assetDir=path.join(stage,'public/centrum-survey-game');
const source=fs.readFileSync(gamePath,'utf8');
const anchor="const centrumLayer=useCentrum?await (await import('./centre-reconstruction/centre-material.mjs')).createCentrumMaterial(scene):null;";
const oldFilter='const moldeLandmarks=selectedLocation';
const oldPreview='centrumLayer?.landmarkId?{...aroPreview,buildings:aroPreview?.buildings??[],excludedIds:[centrumLayer.landmarkId]}:aroPreview';
const patched=source.includes('createSurveyLayer(scene,canvas');
if(!patched&&(source.split(anchor).length!==2||source.split(oldFilter).length!==2||source.split(oldPreview).length!==2)){
  throw Error('Patch anchors differ from the supported isolated Molde game');
}

const install= [
  ['./survey-layer.mjs',path.join(moduleDir,'survey-layer.mjs')],
  ['./assets/frontages.json',path.join(moduleDir,'survey-frontages.json')],
  ['./assets/survey-ground.json',path.join(moduleDir,'survey-ground.json')],
  ['./assets/survey-ground.webp',path.join(assetDir,'survey-ground.webp')],
  ['./assets/storgata-33-frontage.glb',path.join(assetDir,'storgata-33-frontage.glb')],
  ['./assets/mace-frontage.glb',path.join(assetDir,'mace-frontage.glb')],
  ['../candidate/bundle/storgata-33.glb',path.join(assetDir,'storgata-33-baseline.glb')],
];
for(const [input] of install)fs.accessSync(new URL(input,import.meta.url),fs.constants.R_OK);
fs.mkdirSync(assetDir,{recursive:true});
for(const [input,target] of install)fs.copyFileSync(new URL(input,import.meta.url),target);

if(!patched){
  const updated=source
    .replace(anchor,`const surveyParameters=new URLSearchParams(location.search);
const useMoldeSurvey=useCentrum&&surveyParameters.get('survey')==='1';
const centrumLayer=useMoldeSurvey
 ?await (await import('./centre-reconstruction/survey-layer.mjs')).createSurveyLayer(scene,canvas,{showFrontages:surveyParameters.get('facades')!=='0'})
 :useCentrum?await (await import('./centre-reconstruction/centre-material.mjs')).createCentrumMaterial(scene):null;`)
    .replace(oldFilter,`const reconstructionIds=centrumLayer?.landmarkIds??(centrumLayer?.landmarkId?[centrumLayer.landmarkId]:[]);
const moldeLandmarks=selectedLocation`)
    .replace(oldPreview,'reconstructionIds.length?{...aroPreview,buildings:aroPreview?.buildings??[],excludedIds:reconstructionIds}:aroPreview');
  const temp=gamePath+'.survey-next';
  fs.writeFileSync(temp,updated);
  fs.renameSync(temp,gamePath);
}
