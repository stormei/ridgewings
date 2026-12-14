import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCup,exampleCup,Course,trainingZone,warning} from './route.mjs';
const origin={lat:62.235,lon:8.245278},load=s=>parseCup(s,origin);
test('N5 simple CUP order, quoted comma, conversion and rejected ambiguity',()=>{
 const p=load(exampleCup.replaceAll('"VALLEY"','"A, B"').replace('760m','1000ft'));
 assert.deepEqual(p.points.map(x=>x.name),['BJORLI','START','A, B']);
 assert.deepEqual(p.legs.map(x=>x.id),['cup-1','cup-2','cup-0']);
 assert.equal(p.points[2].elevationM,304.8);
 assert.equal(p.points.filter(x=>x.landable).length,1);
 for(const bad of ['','?',exampleCup+'\nOptions,Start',exampleCup.replace('6214.100','6264.100'),exampleCup.replace('START','BJORLI'),exampleCup.replace('START','OTHER'),exampleCup.replace('583m','583')])assert.throws(()=>load(bad));
});
test('F3 Bjorli task start, turn and finish with stable leg IDs',()=>{
 const {legs}=load(exampleCup),c=new Course(legs);
 for(let i=0;i<220;i++){
  const f={x:(210-i)*18,z:(i-210)*10,tick:i*120,fix:3,airborne:true};
  c.sample(f);c.sample(f);
  if(i===90)assert.equal(c.index,1);
 }
 assert.deepEqual(c.events.map(e=>e.id),legs.map(p=>p.id));assert.equal(c.index,3);
});
test('Duplicate cylinders require exit, invalid fix cannot bridge a gap',()=>{
 const point={x:0,z:0,radius:20,id:'a'},c=new Course([point,point]);
 [100,0,0,50,0].forEach((x,i)=>c.sample({x,z:0,tick:i*120,fix:3,airborne:true}));
 assert.deepEqual(c.events.map(e=>e.tick),[120,480]);
 const d=new Course([point]);
 [100,0,-100].forEach((x,i)=>d.sample({x,z:0,tick:i*120,fix:i===1?0:3,airborne:true}));
 assert.equal(d.index,0);
});
test('N5 training zone horizontal and vertical limits, swept crossing, disabled and unknown',()=>{
 const z=trainingZone,f={fix:3,x:z.x+1800,z:z.z,altitudeM:z.top,east:-40,north:0};
 const warn=(overrides={})=>warning({...f,...overrides},z);
 assert.equal(warn(),'Near');assert.equal(warn({x:z.x+1200}),'Imminent');
 assert.equal(warn({x:z.x+280}),'Inside');assert.equal(warn({x:z.x,altitudeM:z.base}),'Inside');
 assert.equal(warn({x:z.x,altitudeM:z.top+100}),'Near');assert.equal(warn({altitudeM:z.top+101}),'Clear');
 assert.equal(warn({fix:0}),'Unknown');assert.equal(warn({altitudeM:null}),'Unknown');assert.equal(warning(f,null),'Off');
});
