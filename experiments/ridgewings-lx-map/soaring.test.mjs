import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitWind,Soaring,turnFixture,windComponents,colour,describeWind} from './soaring.mjs';
const near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,a+' vs '+b);
test('F6 left/right, exit, disable, full circle drift, peak and deterministic replay',()=>{
 for(const dir of [1,-1])for(const enabled of [false,true]){
  const s=new Soaring();
  for(let i=0;i<=1150;i++){
   s.sample(turnFixture(i/10,dir),{enabled});
   if(i===60)assert(!s.active);
   if(i===700)assert.equal(s.wind.method,'Triangle');
   if(i===900){
    assert.equal(s.active,enabled);assert.equal(s.turn.dir,dir);
    assert.equal(s.wind.drift.method,'Drift');near(s.wind.east,4,.01);near(s.wind.north,-3,.01);
    near(s.turn.peak.te,2.85,.05);assert.equal(s.turn.sectors.filter(Boolean).length,24);
    s.exit();assert(!s.active);
   }
  }
  assert.equal(s.climbs.length,1);assert.equal(s.climbs[0].circles,4);assert(!s.active);
 }
});
test('F6 exact angle and manual suppression until straight',()=>{
 const s=new Soaring();
 for(let i=0;i<=90;i++){
  const a=i*2*Math.PI/180;
  s.sample({...turnFixture(i/10),east:30*Math.sin(a),north:30*Math.cos(a)});
  assert.equal(s.active,i===90);
 }
 s.exit();s.sample(turnFixture(9.1));assert(!s.active);
});
test('N20 last four recorded climbs, fifth evicts first, no duplicate samples',()=>{
 const s=new Soaring();
 for(let j=1;j<=5;j++)for(let i=0;i<1150;i++){
  const p={...turnFixture(i/10),tick:12*((j-1)*1150+i),te:j};
  s.sample(p);s.sample(p);
 }
 assert.equal(s.climbs.length,4);near(s.mean,3.5,.05);
 s.sample({...turnFixture(0),fix:0});assert.equal(s.wind,null);assert.equal(s.mean,null);
});
test('N3 wind signs, oblique track, missing data and lift categories',()=>{
 for(const [b,tail,cross] of [[0,0,5],[90,5,0],[180,0,-5],[270,-5,0],[45,Math.sqrt(12.5),Math.sqrt(12.5)]]){
  const w=windComponents(5,0,b);near(w.tail,tail);near(w.cross,cross);
 }
 assert.equal(describeWind({east:5,north:0}),'270° / 5.0 m/s');
 assert.equal(windComponents(null,0,90),null);
 assert.deepEqual([0,.49,.5,1,1.1].map(v=>colour(v,1)),['#889098','#236bbb','#ef8a13','#ef8a13','#e72e25']);
});
test('Wind fit rejects straight samples. Drift works without heading or TAS',()=>{
 assert.equal(fitWind(Array.from({length:90},()=>({east:3,north:26,tas:27}))),null);
 const s=new Soaring();
 for(let i=0;i<=900;i++)s.sample({...turnFixture(i/10),headingDeg:null,tasKts:null});
 assert.equal(s.wind.method,'Drift');near(s.wind.east,4,.01);near(s.wind.north,-3,.01);
});
