import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reflectionWeights} from './reflection-blend.js';

test('unreliable captures and rough surfaces recover the reflection-off foundation',()=>{
 assert.deepEqual(reflectionWeights(.3,.15,0),{terrain:0,cloud:0});
 assert.deepEqual(reflectionWeights(.3,.5),{terrain:0,cloud:0});
 assert.ok(reflectionWeights(.9,.15).terrain<reflectionWeights(.1,.15).terrain);
});
test('cloud stamps cannot dominate the base and terrain correction stays nonnegative',()=>{
 for(const cosine of [0,.2,.5,.8,1])for(const roughness of [.05,.18,.3,.42]){
  const weights=reflectionWeights(cosine,roughness);
  assert.ok(weights.cloud*.25<=.05000001);
  for(const coverage of [0,.01,.5,.99,1]){
   const bound=coverage*weights.terrain+.25*(1-coverage)*weights.cloud;
   assert.ok(bound<.56); // Even the strongest dark delta preserves at least 45% of base.
  }
 }
});
