import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceVegetationWork} from '../src/scenery/vegetation/vegetation-work.js';
import {VegetationBatches} from '../src/scenery/vegetation/vegetation-batches.js';
import * as T from 'three';
test('rebuild pauses at its time budget and resumes without losing candidates',()=>{
 let clock=0,count=0;
 function* build(){for(let i=0;i<100;i++){count++;clock+=.4;yield}}
 const iterator=build();let slices=0,result;
 do{result=advanceVegetationWork(iterator,{budgetMs:2,now:()=>clock});assert.ok(result.steps<=6);slices++}while(!result.done);
 assert.equal(count,100);assert.ok(slices>=17);
});
test('step cap also bounds work when the timer has coarse resolution',()=>{
 let count=0;function* build(){while(true){count++;yield}}
 const result=advanceVegetationWork(build(),{maxSteps:32,now:()=>0});assert.equal(count,32);assert.equal(result.done,false);
});
test('hidden staging batches finish cell by cell without changing visible instances',()=>{
 const geometry=new T.BoxGeometry(),material=new T.MeshBasicMaterial(),visible=new T.Group(),hidden=new T.Group();hidden.visible=false;
 const a=new VegetationBatches(visible,[geometry],[material]),b=new VegetationBatches(hidden,[geometry],[material]);
 a.add(0,new T.Matrix4());a.finish();
 for(let i=0;i<8;i++)b.add(0,new T.Matrix4().makeTranslation(i*1000,0,0));
 const job=b.finishIncremental();let completed=false;
 for(let i=0;i<8;i++){assert.equal(job.next().done,false);assert.equal(a.cells.size,1);assert.equal(hidden.visible,false)}
 completed=job.next().done;assert.equal(completed,true);
 for(const {mesh}of b.cells.values()){assert.ok(mesh.boundingSphere);assert.equal(mesh.castShadow,false)}
 a.dispose();b.dispose();geometry.dispose();material.dispose();
});
