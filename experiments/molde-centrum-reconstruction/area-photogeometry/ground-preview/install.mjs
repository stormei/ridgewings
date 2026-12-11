import {access, copyFile, mkdir, realpath, readFile, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';

const root = await realpath(process.argv[2] ?? '.');
if (!/^\/private\/tmp\/molde-centrum\.[^/]+$/.test(root)) {
  throw new Error('Use the disposable Molde simulator root');
}
await readFile(path.join(root, '.aro-disposable'));
const bundle = await realpath(process.argv[3]);
const game = path.join(root, 'game.js');
let source = await readFile(game, 'utf8');

function replace(anchor, replacement, count = 1) {
  if (source.split(anchor).length !== count + 1) throw new Error(`Unexpected game anchor: ${anchor}`);
  source = source.replaceAll(anchor, replacement);
}

if (!source.includes('molde-ground-survey.json')) {
  const start = source.indexOf('const aerialSurvey=selectedLocation');
  const end = source.indexOf('const useMoldeSurvey=', start);
  if (start < 0 || end < 0) throw new Error('Install the disposable flight-preview stage first');
  replace(source.slice(start, end), `const expandedGround=selectedLocation==='molde'&&(
 surveyParameters.get('groundtexture')==='1'||surveyParameters.get('photogeometry')==='1');
const groundSurvey=expandedGround?(await import('./centre-reconstruction/molde-ground-survey.json')).default:null;
`);
  replace("const useMoldeSurvey=useCentrum&&surveyParameters.get('survey')==='1';",
    "const useMoldeSurvey=expandedGround||(useCentrum&&surveyParameters.get('survey')==='1');");
  replace("createSurveyLayer(urbanScenery,canvas,{showFrontages:surveyParameters.get('facades')!=='0'})",
    "createSurveyLayer(scene,canvas,{showFrontages:surveyParameters.get('facades')!=='0',groundSurvey})");
  replace('createCentrumMaterial(urbanScenery)', 'createCentrumMaterial(scene)');
  replace('createMoldeLandmarks(urbanScenery', 'createMoldeLandmarks(scene');
  replace('createMoldeTraffic(urbanScenery', 'createMoldeTraffic(scene');
  replace('foliageImages,scene:urbanScenery,renderer', 'foliageImages,scene,renderer');
  replace('aerialSurvey?.clipMaterial(fallbackGround.material);', '');
  replace('aerialSurvey?.clipMaterial(material);', '');
  replace('aerialSurvey?.update(camera.position,terrainAtWorld(camera.position.x,camera.position.z),now);', '', 3);
  replace('if(aerialSurvey&&!launchPlan&&!townArrival)', 'if(centrumLayer?.launch&&!launchPlan&&!townArrival)');
  replace('aerialSurvey.launch', 'centrumLayer.launch');
  replace('photogeometry:canvas.dataset.moldePhotogeometry,', 'moldeGround:canvas.dataset.moldeSurvey,');
  replace("if(centrumLayer)addEventListener('pagehide',()=>centrumLayer.dispose(),{once:true});",
    `if(centrumLayer)addEventListener('pagehide',()=>centrumLayer.dispose(),{once:true});
if(centrumLayer?.launch){
 document.querySelector('#location-description').textContent='Fly over the Molde waterfront from the town centre to Roseby. '+(!launchPlan?'The preview starts over the fjord, inbound to Molde. ':'')+'Ground imagery: Geovekst CC BY 4.0 and OpenStreetMap contributors.';
}`);
}

const publicDir = path.join(root, 'public/molde-ground-preview');
const assets = [
  [path.join(bundle, 'ground.webp'), path.join(publicDir, 'ground.webp')],
  [path.join(bundle, 'ground.json'), path.join(root, 'centre-reconstruction/molde-ground-survey.json')],
  [new URL('../../survey-in-game/survey-layer.mjs', import.meta.url), path.join(root, 'centre-reconstruction/survey-layer.mjs')],
];
await Promise.all(assets.map(([input]) => access(input)));
await mkdir(publicDir, {recursive:true});
await Promise.all(assets.map(([input, output]) => copyFile(input, output)));
await writeFile(game + '.ground-next', source);
await rename(game + '.ground-next', game);
