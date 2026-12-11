import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaterGpuTimer} from '../src/scenery/water/water-gpu-timer.js';
test('unsupported GPU timing is explicit, with no invented measurement',()=>{
 const dataset={};const timer=createWaterGpuTimer({domElement:{dataset},getContext:()=>({getExtension:()=>null})});
 timer.begin();timer.end();timer.dispose();
 assert.equal(dataset.waterGpuTiming,'unavailable');
 assert.equal(dataset.waterReflectionGpuMs,undefined);
});
test('GPU timer reads completed queries asynchronously and discards disjoint samples',()=>{
 const dataset={};let disjoint=false,active=null,deleted=0;
 const ext={GPU_DISJOINT_EXT:1,TIME_ELAPSED_EXT:2};
 const gl={QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,CURRENT_QUERY:5,
  getExtension:()=>ext,getParameter:()=>disjoint,getQuery:()=>active,
  createQuery:()=>({}),beginQuery:(_,q)=>{active=q;},endQuery:()=>{active=null;},
  getQueryParameter:(_,p)=>p===3?true:2500000,deleteQuery:()=>{deleted++;}};
 const timer=createWaterGpuTimer({domElement:{dataset},getContext:()=>gl},{metric:'waterTotalGpuMs'});
 timer.begin();timer.end();timer.begin();timer.end();
 assert.equal(dataset.waterTotalGpuMs,'2.50');
 assert.equal(dataset.waterReflectionGpuMs,undefined);
 for(let i=0;i<30;i++){timer.begin();timer.end();}
 disjoint=true;timer.begin();timer.end();
 assert.equal(dataset.waterGpuTiming,'disjoint');
 assert.equal(dataset.waterTotalGpuMs,undefined);
 timer.dispose();assert.ok(deleted>0);
});

test('frame timing does not overwrite water timing status',()=>{
 const dataset={waterGpuTiming:'available',waterGpuSamples:'9'};
 const timer=createWaterGpuTimer({domElement:{dataset},getContext:()=>({getExtension:()=>null})},{metric:'flightGpuMs',statusKey:'flightGpuTiming',samplesKey:'flightGpuSamples'});
 timer.begin();timer.end();assert.equal(dataset.flightGpuTiming,'unavailable');assert.equal(dataset.waterGpuTiming,'available');assert.equal(dataset.waterGpuSamples,'9');timer.dispose();
});
