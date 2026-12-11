import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SITE,BOUNDS,local,geodetic,tileXY,tileLat,tileLon,runwayElevation,solarDirection} from './geography.js';

test('Molde map coordinates round trip across the full terrain extent',()=>{
 for(const lat of [BOUNDS.south,SITE.lat,BOUNDS.north])for(const lon of [BOUNDS.west,SITE.lon,BOUNDS.east]){
  const p=local(lat,lon),ll=geodetic(p.x,p.z);assert.ok(Math.abs(ll.lat-lat)<1e-10);assert.ok(Math.abs(ll.lon-lon)<1e-10);
 }
 assert.deepEqual(local(SITE.lat,SITE.lon),{x:0,z:0});
});
test('the entire runway lies on its surveyed elevation without flattening distant terrain',()=>{
 const h=SITE.headingDeg*Math.PI/180;
 for(const along of [-1110,0,1110])for(const across of [-22.5,0,22.5]){
  const x=along*Math.sin(h)+across*Math.cos(h),z=-along*Math.cos(h)+across*Math.sin(h);assert.equal(runwayElevation(x,z,42),3);
 }
 assert.equal(runwayElevation(10000,10000,42),42);
});
test('imagery tile bounds contain Molde at both terrain LODs and summer sun is above the horizon',()=>{
 for(const zoom of [11,14]){const {x,y}=tileXY(SITE.lat,SITE.lon,zoom);assert.ok(tileLon(x,zoom)<=SITE.lon&&tileLon(x+1,zoom)>SITE.lon);assert.ok(tileLat(y,zoom)>=SITE.lat&&tileLat(y+1,zoom)<SITE.lat);}
 const sun=solarDirection();assert.ok(Math.abs(Math.hypot(...sun)-1)<1e-10);assert.ok(sun[1]>.4);
});


test('water capture culling retains visible edges and skips sky-only or distant views',async()=>{
 const {PerspectiveCamera,WebGPUCoordinateSystem}=await import('three/webgpu'),{createWaterCaptureVisibility}=await import('./water-capture.js');
 const visible=createWaterCaptureVisibility({minX:-1000,maxX:1000,minZ:-1000,maxZ:1000},-3),camera=new PerspectiveCamera(55,16/9,.1,5000);camera.coordinateSystem=WebGPUCoordinateSystem;camera.updateProjectionMatrix();
 camera.position.set(0,28,100);camera.lookAt(0,-3,0);assert.equal(visible(camera),true);
 camera.position.set(1000,28,100);camera.lookAt(1000,-3,0);assert.equal(visible(camera),true);
 camera.position.set(0,28,100);camera.lookAt(0,1000,100);assert.equal(visible(camera),false);
 camera.far=100;camera.updateProjectionMatrix();camera.position.set(2000,28,100);camera.lookAt(2000,-3,0);assert.equal(visible(camera),false);
});
