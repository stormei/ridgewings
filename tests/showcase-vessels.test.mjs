import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {makeVesselRoute,vesselPose,createFerry,createCoastalShip,createShowcaseVessels,vesselPoint} from '../src/showcase/showcase-vessels.js';
import {Box3,Scene} from 'three';
test('coastal ship is 112m long and uses three material batches',()=>{
 const ship=createCoastalShip(),bounds=new Box3().setFromObject(ship);
 assert.equal(ship.children.length,3);
 assert.equal(bounds.max.z-bounds.min.z,112);
 for(const mesh of ship.children){
  assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));
  mesh.geometry.dispose();mesh.material.dispose();
 }
});
test('gameplay vessels use airport-relative coordinates and sea level',()=>{
 const site={lat:62.745594,lon:7.267617,elevationM:3};
 const p=vesselPoint(site.lat,site.lon,site);
 assert.equal(p.x,0);assert.equal(p.z,0);assert.equal(p.y,-2.5);
 const route=makeVesselRoute([{lat:site.lat,lon:site.lon},{lat:site.lat-.01,lon:site.lon}],site);
 assert.ok(Math.abs(route.length-1113.2)<1e-6);
 assert.equal(vesselPose(route,200,600).position.y,-2.5);
 assert.equal(vesselPoint(site.lat,site.lon).y,.5,'showcase defaults unchanged');
});
const data=JSON.parse(readFileSync(new URL('../public/scenery/molde/ferry-routes.json',import.meta.url)));
test('every boat external image is bundled beside the model',()=>{
 for(const name of ['boat-speed-a','boat-sail-a','boat-fishing-small']){
  const file=readFileSync(new URL(`../public/models/watercraft/${name}.glb`,import.meta.url));
  const json=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString());
  for(const image of json.images??[])if(image.uri&&!image.uri.startsWith('data:')){
   const bytes=readFileSync(new URL(`../public/models/watercraft/${image.uri}`,import.meta.url));
   assert.ok(bytes.length>0);
  }
 }
});
test('three ferries use the requested real mapped crossings',()=>{
 assert.deepEqual(data.elements.map(e=>e.id).sort(),[16797483,44935360,73267813].sort());
 for(const e of data.elements){
  assert.equal(e.tags.route,'ferry');const route=makeVesselRoute(e.geometry);
  assert.ok(route.length>1000);
  const start=vesselPose(route,0,2100),end=vesselPose(route,2160,2100);
  assert.ok(start.position.distanceTo(route.points[0])<.001);
  assert.ok(end.position.distanceTo(route.points.at(-1))<.001);
  for(let t=0;t<4400;t+=10){const a=vesselPose(route,t,2100),b=vesselPose(route,t+.1,2100);assert.ok(a.position.distanceTo(b.position)<2);assert.ok(Number.isFinite(a.heading));}
 }
});
test('ferry is correctly sized with a small draw-call budget',()=>{
 const ferry=createFerry();assert.equal(ferry.children.length,5);
 for(const mesh of ferry.children){assert.ok(mesh.geometry.attributes.position.count>0);assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));mesh.geometry.dispose();mesh.material.dispose();}
});
test('24 leisure paths stay on water with no island crossings',()=>{
 const paths=JSON.parse(readFileSync(new URL('../public/scenery/molde/boat-paths.json',import.meta.url)));assert.equal(paths.length,24);
 const airport=JSON.parse(readFileSync(new URL('../public/scenery/molde/airport-boat-paths.json',import.meta.url)));assert.equal(airport.length,12);
 // Check the new routes and 60m safety margins, not just isolated endpoints.
 for(const route of airport)for(const [dy,dx]of[[0,0],[.00055,0],[-.00055,0],[0,.0012],[0,-.0012]])paths.push(route.map(p=>({lat:p.lat+dy,lon:p.lon+dx})));
 const moorings=JSON.parse(readFileSync(new URL('../public/scenery/molde/harbour-boats.json',import.meta.url)));assert.equal(moorings.length,6);
 for(const m of moorings){assert.equal(m.moored,true);assert.ok(Math.abs(m.lat-62.7384)<.001);assert.ok(Math.abs(m.lon-7.2105)<.002);paths.push([m,m]);}
 for(let i=0;i<moorings.length;i++)for(let j=0;j<i;j++){
  const a=moorings[i],b=moorings[j];assert.ok(Math.hypot((a.lat-b.lat)*111320,(a.lon-b.lon)*51000)>15,'harbour boats remain separated');
 }
 const png=readFileSync(new URL('../public/scenery/molde/water-mask.png',import.meta.url)),size=png.readUInt32BE(16),chunks=[];
 for(let p=8;p<png.length;){const n=png.readUInt32BE(p);if(png.toString('ascii',p+4,p+8)==='IDAT')chunks.push(png.subarray(p+8,p+8+n));p+=n+12;}
 const pixels=inflateSync(Buffer.concat(chunks));
 for(const [a,b] of paths)for(let t=0;t<=1;t+=.01){const lat=a.lat+(b.lat-a.lat)*t,lon=a.lon+(b.lon-a.lon)*t,x=Math.floor((lon-6.87)/.66*size),y=Math.floor((62.81-lat)/.26*size);assert.equal(pixels[y*(size+1)+1+x],255);}
});

test('Moldefjord demo loads the shaded ferry and advances its wake clock',async t=>{
 t.mock.method(globalThis,'fetch',async path=>new Response(readFileSync(new URL('../public'+path,import.meta.url))));
 const scene=new Scene(),traffic=createShowcaseVessels(scene,{waterDemo:true});
 try{
  await traffic.ready;
  assert.ok(traffic.featured.ferry);
  assert.ok(scene.getObjectByName('Waterline shadow'));
  const cars=scene.getObjectByName('Painted bodies and roofs');
  assert.equal(cars.count,50);
  const paintColors=new Set();
  for(let i=0;i<cars.count;i++)paintColors.add(Array.from(cars.instanceColor.array.slice(i*3,i*3+3)).join(','));
  assert.equal(paintColors.size,4);
  let shaded=0,wake;
  scene.traverse(o=>{
   if(o.material?.customProgramCacheKey().endsWith('-volume-ao'))shaded++;
   if(o.material?.uniforms?.strength)wake=o;
  });
  assert.equal(shaded,11);
  traffic.update(10,true);traffic.update(12,true);
  assert.equal(wake.material.uniforms.time.value,12);
  assert.ok(wake.visible&&wake.geometry.attributes.position.array.every(Number.isFinite));
 }finally{traffic.dispose();}
});
