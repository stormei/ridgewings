import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReflectionCache} from './reflection-cache.js';
import {settleCloudView} from './stationary-clouds.js';

test('reflection reuse invalidates on camera, projection, imagery, weather or active flight',()=>{
 const cache=createReflectionCache(),world=[1,0,0],projection=[1,0,0];
 assert.equal(cache.needsCapture(world,projection,'tiles:65:cover:.32'),true);
 cache.commit(world,projection,'tiles:65:cover:.32');
 assert.equal(cache.needsCapture([...world],[...projection],'tiles:65:cover:.32'),false);
 world[2]=.001;assert.equal(cache.needsCapture(world,projection,'tiles:65:cover:.32'),true);
 world[2]=0;assert.equal(cache.needsCapture(world,[2,0,0],'tiles:65:cover:.32'),true);
 for(const revision of ['tiles:66:cover:.32','tiles:65:cover:.56'])assert.equal(cache.needsCapture(world,projection,revision),true);
 assert.equal(cache.needsCapture(world,projection,'tiles:65:cover:.32',true),true);
});

test('static clouds settle fully, then camera, weather, viewport and wind changes resume rendering',()=>{
 let updates=0,width=640,wind=0;const velocity={lengthSq:()=>wind};
 const cloud={updateBefore(){updates++;},resetHistory(){},coverage:.32,resolutionScale:.5,temporalUpscale:true,localWeatherVelocity:velocity,shapeVelocity:velocity,shapeDetailVelocity:velocity};
 const camera={matrixWorld:{elements:[1,0,0]},projectionMatrix:{elements:[1,0,0]},updateMatrixWorld(){}},renderer={getDrawingBufferSize(v){v.set(width,480);}};
 const stats=settleCloudView(cloud,renderer,camera);
 for(let i=0;i<40;i++)cloud.updateBefore({});assert.equal(updates,32);assert.equal(stats.reused,8);
 camera.matrixWorld.elements[2]=.01;cloud.updateBefore({});assert.equal(updates,33);
 for(let i=0;i<31;i++)cloud.updateBefore({});assert.equal(updates,64);
 cloud.resetHistory();cloud.updateBefore({});assert.equal(updates,65);
 for(let i=0;i<31;i++)cloud.updateBefore({});
 width=1280;cloud.updateBefore({});assert.equal(updates,97);
 wind=1;for(let i=0;i<40;i++)cloud.updateBefore({});assert.equal(updates,137);
});
