import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Texture} from 'three';
import {createBjorliCanopy} from '../src/scenery/bjorli/bjorli-canopy.js';

test('forest tiles follow flights across Bjorli, share crown heights and release distant geometry',()=>{
 const scene=new Scene(),photo=new Texture();
 const lod={bounds:{minX:-8000,maxX:8000,minZ:-8000,maxZ:8000},mesh:{material:{map:photo}}};
 const counts=[];
 const canopy=createBjorliCanopy({scene,isReady:()=>true,accept:(x,z)=>Math.abs(z)>20,
  sampleHeight:()=>100,imageryLods:[lod],getRevision:()=>1,onCounts:c=>counts.push(c)});
 function settle(x,z){
  for(let i=0;i<1800;i++){canopy.update({x,z});if(counts.at(-1)?.patches===81)break;}
  assert.equal(counts.at(-1).patches,81);
  assert.ok(counts.at(-1).triangles<=81*2048);
 }
 settle(0,0);
 assert.ok(canopy.coversInterior(200,200));
 assert.equal(canopy.coversInterior(200,0),false);
 const boundary=[];
 for(const mesh of scene.children[0].children){
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getX(i)===256&&p.getZ(i)===128)boundary.push(p.getY(i));
 }
 assert.equal(boundary.length,2);assert.equal(boundary[0],boundary[1]);assert.ok(boundary[0]>105&&boundary[0]<113);
 let released=0;
 for(const mesh of scene.children[0].children)mesh.geometry.addEventListener('dispose',()=>released++);
 settle(3800,0);
 assert.equal(released,81);assert.equal(canopy.coversInterior(200,200),false);assert.ok(canopy.coversInterior(3800,200));
 canopy.update({x:16000,z:0});assert.equal(counts.at(-1).patches,0);
 canopy.dispose();assert.equal(scene.children.length,0);
});
