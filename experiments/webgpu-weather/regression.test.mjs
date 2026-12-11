import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {patchForkSource} from './fork-patches.js';
import {assignUniform} from './calibration.js';
const read=name=>readFile(new URL(name,import.meta.url),'utf8');

test('translated local cloud positions reproject into the same pixel',()=>{
 const camera=new T.PerspectiveCamera(60,16/9,1,500000);camera.coordinateSystem=T.WebGPUCoordinateSystem;camera.updateProjectionMatrix();camera.position.set(0,700,0);camera.rotation.x=.08;camera.updateMatrixWorld();
 const toECEF=new T.Matrix4().makeTranslation(0,6378137,0),fromECEF=toECEF.clone().invert();
 for(const point of [new T.Vector3(-400,1500,-3000),new T.Vector3(800,2100,-6000)]){
  const expected=point.clone().project(camera),ecef=point.clone().applyMatrix4(toECEF);
  assert.ok(ecef.clone().applyMatrix4(fromECEF).project(camera).distanceTo(expected)<1e-9);
  assert.ok(ecef.clone().applyMatrix4(toECEF.clone().transpose()).project(camera).distanceTo(expected)>1,'transpose must reproduce the old invalid-history case');
 }
});

test('served and built Bayer jitter samples all sixteen correct screen pixels',async()=>{
 const source=await read('fork-src/webgpu/CloudsMarchNode.ts');
 const patched=patchForkSource(source,'/lab/fork-src/webgpu/CloudsMarchNode.ts?v=cache-key');
 const dx=new Function('offset','resolution',`return ${patched.match(/const dx = (.+)/)[1]}`);
 const dy=new Function('offset','resolution',`return ${patched.match(/const dy = (.+)/)[1]}`);
 const camera=new T.PerspectiveCamera(60,16/9,1,500000);camera.coordinateSystem=T.WebGPUCoordinateSystem;camera.updateProjectionMatrix();
 const resolution={value:new T.Vector2(480,272)},pixels=new Set(),lowX=17,lowY=9;
 for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  const offset={x:(col+.5)/4,y:(row+.5)/4},projection=camera.projectionMatrix.clone();projection.elements[8]+=dx(offset,resolution)*2;projection.elements[9]+=dy(offset,resolution)*2;
  const ray=new T.Vector4((lowX+.5)/120*2-1,1-(lowY+.5)/68*2,0,1).applyMatrix4(projection.invert());
  const clip=ray.applyMatrix4(camera.projectionMatrix);clip.divideScalar(clip.w);
  const x=(clip.x*.5+.5)*480-.5,y=(-clip.y*.5+.5)*272-.5;
  assert.ok(Math.abs(x-(lowX*4+col))<1e-9);assert.ok(Math.abs(y-(lowY*4+row))<1e-9);
  pixels.add(`${Math.round(x)},${Math.round(y)}`);
 }
 assert.equal(pixels.size,16);
});

test('lighting adaptation preserves diffuse sky fill and fails closed on changed upstream code',async()=>{
 const source=await read('fork-src/webgpu/marchClouds.ts');
 const patched=patchForkSource(source,'/lab/fork-src/webgpu/marchClouds.ts?v=x');
 assert.ok(patched.indexOf('if (options.powder)')<patched.indexOf('if (options.groundBounce)'));
 assert.ok(patched.indexOf('if (options.powder)')<patched.indexOf('radiance.addAssign(\n            skyIrradiance'));
 assert.throws(()=>patchForkSource('incompatible upstream','/lab/fork-src/webgpu/marchClouds.ts'),/no longer matches/);
 const node={value:new T.Vector3()};assignUniform(node,[1,2,3]);assert.deepEqual(node.value.toArray(),[1,2,3]);
 const scalar={value:1};assignUniform(scalar,0);assert.equal(scalar.value,0);
});


test('scene-depth UVs use the same top-left sample position as the jittered ray',async()=>{
 const source=await read('fork-src/webgpu/CloudsMarchNode.ts');
 const patched=patchForkSource(source,'/lab/fork-src/webgpu/CloudsMarchNode.ts');
 assert.ok(patched.includes('.add(vec2(this.temporalJitter.x, this.temporalJitter.y.negate()))'));
 const dy=new Function('offset','resolution',`return ${patched.match(/const dy = (.+)/)[1]}`);
 for(let row=0;row<4;row++){
  const jitterY=dy({y:(row+.5)/4},{value:{y:272}});
  const depthUv=(9+.5)/68-jitterY;
  assert.ok(Math.abs(depthUv-(9*4+row+.5)/272)<1e-10);
 }
});

test('flicker metric ignores ground and alpha while measuring sky brightness changes',async()=>{
 const {lumaDifference}=await import('./flicker-probe.js');
 const previous=new Uint8ClampedArray(2*4*4),current=previous.slice();
 assert.deepEqual(lumaDifference(previous,current,2,4),{meanLumaDelta:0,rmsLumaDelta:0,changedPixelFraction:0});
 current.set([100,100,100,255],0);current.set([255,255,255,255],3*2*4);
 const measurement=lumaDifference(previous,current,2,4);
 assert.equal(measurement.meanLumaDelta,25);assert.equal(measurement.rmsLumaDelta,50);assert.equal(measurement.changedPixelFraction,.25);
});
