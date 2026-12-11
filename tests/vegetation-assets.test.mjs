import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_SPECIES,createTreeGeometry,createImpostorMaterial} from '../src/scenery/vegetation/vegetation-assets.js';

for(const species of TREE_SPECIES)test(`${species}: UV-mapped finite foliage volume within budget`,()=>{
 const g=createTreeGeometry(species);
 assert.ok(g.index.count/3<700,'per-tree triangle budget');
 for(const key of ['position','normal','uv','color'])assert.ok(Array.from(g.attributes[key].array).every(Number.isFinite));
 for(const v of g.attributes.uv.array)assert.ok(v>=0&&v<=1);
 assert.ok(g.boundingBox.max.y>3.5);assert.ok(g.boundingBox.max.z-g.boundingBox.min.z>1);
 g.dispose();
});
test('impostor shader selects local-yaw and aerial atlas rows',()=>{
 const m=createImpostorMaterial(null),shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};m.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/dot\(worldView,basis\[0\]\)/);assert.match(shader.vertexShader,/asin/);assert.match(shader.fragmentShader,/vec2\(8\.,3\.\)/);m.dispose();
});
