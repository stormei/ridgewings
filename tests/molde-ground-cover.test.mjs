import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addTerrainSurfaceDetail} from '../src/scenery/terrain/terrain-surface-detail.js';

function shader(){return {vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>'};}
test('Molde aerial relief is optional and filtered with distance and footprint',()=>{
 const ordinary=shader(),molde=shader();
 addTerrainSurfaceDetail(ordinary);
 addTerrainSurfaceDetail(molde,{aerialVegetation:true});
 assert.ok(!ordinary.fragmentShader.includes('coverRelief'));
 for(const token of ['coverMask','coverFade','coverFilter','groundGradient*=','coverRelief'])assert.ok(molde.fragmentShader.includes(token));
 assert.ok(!molde.vertexShader.includes('coverRelief'),'relief does not displace the terrain');
});
test('Norwegian flight trees load on demand and Molde uses mapped species and exclusions',()=>{
 const game=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.ok(game.includes("await import('../scenery/molde/molde-vegetation.js')"));
 assert.ok(game.includes('({landClassAt,isExcluded,speciesAt,treesNear}=createMoldeVegetationMap(AIRPORT))'));
 assert.ok(game.includes('enabled&&VEGETATION_AIRPORTS[selectedLocation]&&!vegetation&&!treeLoad'));
 assert.ok(!game.includes('createMoldeCanopy'));
});
