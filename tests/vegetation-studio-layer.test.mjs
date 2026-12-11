import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createStudioVegetation} from '../src/scenery/vegetation/vegetation-studio-layer.js';
import {normalizeVegetation} from '../src/scenery/vegetation/vegetation-studio-data.js';
test('thousands of instances settle without repeated grounding or duplicate species draws',()=>{
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();let revision=0,samples=0;
 const layer=createStudioVegetation({scene,camera,sampleHeight:()=>{samples++;return 20;},isExcluded:()=>false,terrainRevision:()=>revision});
 layer.setData(normalizeVegetation({areas:[{radius:1000,density:250}]}));
 for(let i=0;i<200;i++)layer.update();
 assert.equal(layer.count,2500);assert.equal(samples,2500);
 assert.equal(layer.root.children.reduce((n,m)=>n+m.count,0),2500);
 assert.ok(layer.root.children.every(m=>m.frustumCulled&&!m.castShadow&&m.geometry.attributes.position.count<150));
 for(let i=0;i<60;i++)layer.update();assert.equal(samples,2500);
 revision++;for(let i=0;i<200;i++)layer.update();assert.equal(samples,5000);
 camera.position.set(100000,0,0);layer.update();assert.ok(layer.root.children.every(m=>!m.visible));
 layer.dispose();assert.equal(scene.children.length,0);
});
