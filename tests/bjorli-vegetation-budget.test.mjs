import test from 'node:test';
import assert from 'node:assert/strict';
import {BJORLI_VEGETATION_BUDGET as budget} from '../src/scenery/bjorli/bjorli-vegetation-budget.js';
import {TREE_SPECIES,createTreeGeometry,createTreeGroveGeometry,createImpostorMaterial} from '../src/scenery/vegetation/vegetation-assets.js';
import {ShaderLib} from 'three';

test('Bjorli tree and grass geometry stays within a small fixed render budget',()=>{
 assert.ok(budget.maxCards*2<=4800,'all trees together must fit in 4800 triangles');
 assert.ok(budget.grassTufts*budget.grassBladesPerTuft*2<=65000,'grass must fit in 65000 triangles');
 const atlasTexels=TREE_SPECIES.length*budget.variants*8*3*budget.atlasCellSize**2;
 assert.ok(atlasTexels<=3*8*3*256**2,'variant atlases use less than the original full-size texture area');
 assert.ok(budget.fadeStart<budget.fadeEnd&&budget.fadeEnd<=budget.radius);
});
for(const species of TREE_SPECIES)test(`${species} has distinct deterministic bake silhouettes`,()=>{
 const options={detail:1.6,texturedBark:true};
 const a=createTreeGeometry(species,{...options,variant:0}),b=createTreeGeometry(species,{...options,variant:1}),repeat=createTreeGeometry(species,{...options,variant:1});
 assert.notDeepEqual(a.attributes.position.array,b.attributes.position.array);
 assert.deepEqual(b.attributes.position.array,repeat.attributes.position.array);
 assert.ok(Array.from(b.attributes.position.array).every(Number.isFinite));
 assert.ok(b.boundingBox.max.y<5&&b.boundingBox.min.y>-.1);
 a.dispose();b.dispose();repeat.dispose();
});
test('small tree atlases use matching texel padding and remain unlit',()=>{
 const m=createImpostorMaterial(null,{size:128}),shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader};m.onBeforeCompile(shader);
 assert.ok(m.isMeshBasicMaterial);assert.match(shader.fragmentShader,/0.5\/128.0/);assert.match(shader.fragmentShader,/vec2\(8\.,3\.\)/);m.dispose();
});

for(const species of TREE_SPECIES)test(`${species} grove fits the baked card and groups a woodland stand`,()=>{
 const g=createTreeGroveGeometry(species,{variant:1});
 assert.ok(g.boundingBox.max.y<4.5&&g.boundingBox.min.y>=0);
 assert.ok(g.boundingBox.max.x<2.35&&g.boundingBox.min.x>-2.35);
 assert.ok(g.boundingBox.max.z<2.35&&g.boundingBox.min.z>-2.35);
 assert.ok(Array.from(g.attributes.position.array).every(Number.isFinite));g.dispose();
});
