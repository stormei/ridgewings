import {copyFile, realpath, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const root = await realpath(process.argv[2] ?? '.');
if (!root.startsWith('/private/tmp/molde-centrum.') || !path.basename(root).startsWith('molde-centrum.')) {
  throw new Error('Use the disposable Molde simulator root');
}
await readFile(path.join(root, '.aro-disposable'));
const game = path.join(root, 'game.js');
let source = await readFile(game, 'utf8');

function insert(anchor, replacement) {
  if (source.split(anchor).length !== 2) throw new Error(`Expected one game anchor: ${anchor}`);
  source = source.replace(anchor, replacement);
}

if (!source.includes('aerial-photogeometry.mjs')) {
  insert("const useMoldeSurvey=useCentrum&&surveyParameters.get('survey')==='1';", `
const aerialSurvey=selectedLocation==='molde'&&surveyParameters.get('photogeometry')==='1'
 ?await (await import('./centre-reconstruction/aerial-photogeometry.mjs')).createAerialPhotogeometry({scene,canvas,renderer,airport:AIRPORT})
 :null;
const urbanScenery=aerialSurvey?.displaced??scene;
if(aerialSurvey){
 addEventListener('pagehide',()=>aerialSurvey.dispose(),{once:true});
 const description=document.querySelector('#location-description');
 description.textContent='Explore the Geovekst 2026 aerial survey from Molde centre to Roseby. '+(!launchPlan?'The preview starts over the fjord, inbound to Molde. ':'')+'Standard scenery returns at low altitude. Data: Geovekst CC BY 4.0 and OpenStreetMap contributors.';
}
const useMoldeSurvey=useCentrum&&surveyParameters.get('survey')==='1';`);
  for (const name of ['createSurveyLayer','createCentrumMaterial','createMoldeLandmarks','createMoldeTraffic']) {
    insert(`${name}(scene`, `${name}(urbanScenery`);
  }
  insert('foliageImages,scene,renderer,camera,location:AIRPORT', 'foliageImages,scene:urbanScenery,renderer,camera,location:AIRPORT');
  insert('scene.add(fallbackGround);', 'scene.add(fallbackGround);aerialSurvey?.clipMaterial(fallbackGround.material);');
  insert('${!!material.userData.elevationNormals}`;return material;', '${!!material.userData.elevationNormals}`;aerialSurvey?.clipMaterial(material);return material;');
  insert('function airborneDropoff(){', `function airborneDropoff(){
 if(aerialSurvey&&!launchPlan&&!townArrival)return {...flightStartPreview(selectedLocation,'free',selectedAircraft,terrainAtWorld,aerialSurvey.launch,1100),headingDeg:285};`);
  const update = 'moldeLandmarks?.update(now*.001,camera.position);';
  if (source.split(update).length !== 4) throw new Error('Expected game and diagnostic scenery update paths');
  source = source.replaceAll(update, `${update}aerialSurvey?.update(camera.position,terrainAtWorld(camera.position.x,camera.position.z),now);`);
  insert('gpu:window.aroBaseline.gpuName,', 'gpu:window.aroBaseline.gpuName,photogeometry:canvas.dataset.moldePhotogeometry,');
  await writeFile(game, source);
}
await copyFile(new URL('./aerial-photogeometry.mjs', import.meta.url),
  path.join(root, 'centre-reconstruction/aerial-photogeometry.mjs'));
