import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [stage, source] = [process.env.ARO_TEST_STAGE,process.env.ARO_TEST_ENVELOPES];
if(!stage||!source) throw Error('Set ARO_TEST_STAGE and ARO_TEST_ENVELOPES');
const root=path.resolve(stage);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const {cityFrame,buildCityLandmark}=await import(pathToFileURL(path.join(root,'molde-city-landmarks.js')));
const {MOLDE_AIRPORT_IDS}=await import(pathToFileURL(path.join(root,'molde-airport-buildings.js')));
const {Box3}=await import(pathToFileURL(path.join(root,'node_modules/three/build/three.module.js')));
const specs=read(source);
const assets=['city-landmarks','airport-additions'].flatMap(file=>read(path.join(root,'public/scenery/molde',file+'.json')).buildings)
  .filter(building=>MOLDE_AIRPORT_IDS.has(building.id));

test('fitted airport envelopes retain six IDs, batching and exact authorized footing depth',()=>{
  assert.equal(assets.length,6);
  assert.equal(Object.keys(specs).length,6);
  for(const building of assets){
    const frame=cityFrame(building,{lat:62.745594,lon:7.267617});
    const model=buildCityLandmark(building,frame);
    const bounds=new Box3().setFromObject(model,true);
    assert.ok(model.children.length<=8);
    assert.ok(Math.abs(bounds.min.y+specs[building.id].foundationM)<.001,building.name);
    assert.ok(bounds.max.y<23 && bounds.max.y>bounds.min.y,building.name);
    for(const mesh of model.children){
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
      assert.ok(mesh.castShadow&&mesh.receiveShadow);
      mesh.geometry.dispose();
      mesh.material.userData.ownedTexture?.dispose();
      mesh.material.dispose();
    }
  }
});
