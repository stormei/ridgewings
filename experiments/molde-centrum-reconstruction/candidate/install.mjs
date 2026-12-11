import fs from 'node:fs';
import path from 'node:path';
const stage=fs.realpathSync(process.argv[2]);
if(!stage.startsWith('/private/tmp/molde-centrum.')||!fs.existsSync(path.join(stage,'.aro-disposable')))throw Error('Expected the isolated Molde stage');
const work=path.join(stage,'centre-reconstruction');
const original=fs.readFileSync(path.join(work,'control-game.js'),'utf8');
const source=original.replace("const cityRoofLayers=selectedLocation==='molde'?createRoofLayers():null;",`const cityRoofLayers=selectedLocation==='molde'?createRoofLayers():null;
const useCentrum=selectedLocation==='molde'&&new URLSearchParams(location.search).get('centrum')==='1';
const centrumLayer=useCentrum?await (await import('./centre-reconstruction/centre-material.mjs')).createCentrumMaterial(scene):null;
if(centrumLayer)addEventListener('pagehide',()=>centrumLayer.dispose(),{once:true});`)
.replace('    gpuName,\n    sampleTerrain(points)',`    gpuName,
    errors() {
      const codes=[];
      for(let i=0;i<16;i++){
        const code=gl.getError();
        if(code===gl.NO_ERROR)break;
        codes.push(code);
      }
      return codes;
    },
    sampleTerrain(points)`)
.replace('},cityRoofLayers,aroPreview):null;',
'},cityRoofLayers,centrumLayer?.landmarkId?{...aroPreview,buildings:aroPreview?.buildings??[],excludedIds:[centrumLayer.landmarkId]}:aroPreview):null;')
.replace('  if(material.isMeshStandardMaterial&&terrainLightingTrial)terrainLightingTrial.apply(shader);',
'  if(material.isMeshStandardMaterial&&terrainLightingTrial)terrainLightingTrial.apply(shader);\n  centrumLayer?.apply(shader);')
.replace('emissiveMap:photo,','emissiveMap:centrumLayer?null:photo,')
.replace('emissiveMap:texture,','emissiveMap:centrumLayer?null:texture,');
if(source===original||!source.includes('centrumLayer?.apply')||!source.includes('excludedIds:[centrumLayer.landmarkId]')||!source.includes('errors()'))throw Error('Instrumentation anchors changed');
fs.writeFileSync(path.join(stage,'game.js'),source);

const urbanPath=path.join(stage,'molde-urban.js');
const urban=fs.readFileSync(path.join(work,'control-molde-urban.js'),'utf8');
const anchor='const buildings=data.buildings.filter(b=>!airportIds.has(b.id));';
if(urban.split(anchor).length!==2)throw Error('Urban loader anchor changed');
fs.writeFileSync(urbanPath,urban.replace(anchor,
  'const excluded=new Set(preview?.excludedIds); const buildings=data.buildings.filter(b=>!airportIds.has(b.id)&&!excluded.has(b.id));'.replace('\n',' ')));
