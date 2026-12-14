import {test} from 'node:test';
import assert from 'node:assert/strict';
import {section,glide} from './navigation.mjs';
import {relative,fitWidth,reliefPixels} from './relief.mjs';
test('Bearing wrap, lost track, zoom bounds and rotation',()=>{
 assert.equal(relative(1,359),2);assert.equal(relative(359,1),-2);assert.equal(relative(42,null),null);
 assert.equal(fitWidth(0,0,0),1);assert.equal(fitWidth(1e6,2e6,90),200);
 assert.equal(fitWidth(4200,0,0),10);assert.equal(fitWidth(0,4200,90),10);
});
test('Deterministic relief, switchable shadows and void treatment',()=>{
 const cfg={terrain:true,shadows:true,offset:0,palette:'low'};
 const slope=(x,z)=>900+x*.3-z*.2;
 const render=(s,fn=slope)=>reliefPixels(20,200,0,0,fn,s);
 assert.deepEqual(render(cfg),render(cfg));assert.notDeepEqual(render(cfg),render({...cfg,shadows:false}));
 assert(render({...cfg,terrain:false}).every(v=>v===255));
 assert.notDeepEqual(render(cfg,()=>0),render(cfg,()=>null));
});
test('Terrain profile preserves endpoints, voids and route direction',()=>{
 const a={x:300,z:-400},b={x:0,z:0},s=section(a,b,(x,z)=>x===150?null:x-z);
 assert.equal(s.distance,500);assert.equal(s.heights[0],700);assert.equal(s.heights[200],null);
 assert.equal(s.heights.at(-1),0);assert.equal(section(a,a,()=>0),null);
});
test('Glide needs three uninterrupted airborne minutes and positive loss',()=>{
 const h=Array.from({length:181},(_,i)=>({tick:i*120,x:i*15,z:i*20,altitudeM:1100-i*.5,airborne:true}));
 assert.equal(glide(h),50);assert.equal(glide(h.slice(1)),null);
 for(const change of [{tick:1},{airborne:false},{altitudeM:null},{altitudeM:1100}]){
  assert.equal(glide(h.with(-1,{...h.at(-1),...change})),null);
 }
});
test('Profile zoom leaves the target above the side view',()=>{
 for(let a=0;a<360;a+=5){
  const width=fitWidth(3000,-4000,a,170/480);
  assert(Math.abs(4000*Math.cos(a*Math.PI/180)+3000*Math.sin(a*Math.PI/180))*.48/width<=170);
 }
});
