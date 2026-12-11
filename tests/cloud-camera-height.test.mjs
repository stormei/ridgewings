import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {AtmosphereParameters} from '@takram/three-atmosphere';
import {alignCloudCameraHeight} from '../src/showcase/showcase-cloud-coordinates.js';
import {readFileSync} from 'node:fs';

test('production cloud view uses ray-origin height, not ellipsoid camera height',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const shader=alignCloudCameraHeight(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(shader.includes('#define cameraHeight (length(vCameraPosition + altitudeCorrection) - bottomRadius)'));
 assert.ok(!shader.includes('uniform float cameraHeight;'));
 assert.ok(shader.includes('if (cameraHeight < minHeight)'));
 assert.ok(shader.includes('nearFar = vec2(intersections.first.z, intersections.second.z)'));
 effect.dispose();
});
test('local spherical camera heights classify below, inside and above consistently',()=>{
 const radius=AtmosphereParameters.DEFAULT.bottomRadius,elevation=416;
 const classify=h=>h<elevation+1375?'below':h<elevation+2200?'inside':'above';
 for(const [y,expected] of [[900,'below'],[1800,'inside'],[3500,'above'],[9000,'above']]){
  const spherical=Math.hypot(0,radius+elevation+y,0)-radius;
  assert.equal(classify(spherical),expected);
 }
 // Regression: the same local point is below WGS84's equatorial surface.
 assert.ok(radius+elevation+3500-6378137<0);
});
test('environment installs correction before derived cloud views clone it',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.ok(source.includes('alignCloudCameraHeight(stabilizeCloudCoordinates(volumeMaterial.fragmentShader))'));
});
