import test from 'node:test';import assert from 'node:assert/strict';
import {createCanopyPixels} from '../src/scenery/bjorli/bjorli-canopy-surface.js';
test('cached woodland relief is deterministic, opaque and upward facing',()=>{
 const a=createCanopyPixels(64),b=createCanopyPixels(64);assert.deepEqual(a,b);
 let contrast=false;for(let i=0;i<a.length;i+=4){assert.ok(a[i+2]>=128);assert.ok(a[i+3]>=163);if(a[i+3]>220)contrast=true;}
 assert.ok(contrast);assert.equal(a.length,64*64*4);
});
