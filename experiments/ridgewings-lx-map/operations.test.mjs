import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightStats,operational} from './operations.mjs';
import {turnFixture} from './soaring.mjs';
import {Course} from './route.mjs';
import {esPolar} from './es-polar.mjs';
import {mePolar} from './me-polar.mjs';
import {optimum} from './final-glide.mjs';
import {Computer} from '../../tmp/lx-run/src/flight/instruments/lx/computer.js';
test('F4 session history on touchdown, distinct pilots, no shared log',()=>{
 const a=new FlightStats(),b=new FlightStats();
 for(let i=0;i<=50;i++){
  const f={tick:i*120,x:i*3,z:i*4,fix:3,airborne:i<20||i>=25&&i<45};
  a.sample(f);b.sample({...f,airborne:false});
 }
 assert.equal(b.logs.length,0);assert.equal(a.logs.length,2);
 for(const item of a.logs){assert.equal(item.seconds,19);assert.equal(item.distance,95)}
});
test('Me and Es measured polars stay separate',()=>{
 assert.equal(optimum(esPolar,0,0,0).cas,110);assert.equal(optimum(mePolar,0,0,0).cas,123);
});
test('Thermal playback is tick-driven at three render cadences, two repeats each',()=>{
 const Device=operational(Computer);
 let reference;
 for(const hz of [30,60,120,30,60,120]){
  const me=new Device(),es=new Device(),trace=[];
  for(let i=0;i<=115*120;i++){
   me.sample(turnFixture(i/120));es.sample(turnFixture(i/120,-1,25));
   if(i%(120/hz)===0){me.snapshot();es.snapshot()}
   if(i%120===0)trace.push([me.soaring.active,me.soaring.wind,es.soaring.wind,me.soaring.mean,es.soaring.mean]);
  }
  assert.equal(me.soaring.climbs[0].dir,1);assert.equal(es.soaring.climbs[0].dir,-1);
  me.powered=false;assert.equal(me.soaring.climbs.length,0);assert.equal(es.soaring.climbs.length,1);
  reference??=trace;assert.deepEqual(trace,reference);
 }
});
test('F3 no task-to-APT fallback, no gate on an invalid fix',()=>{
 const Device=operational(Computer),d=new Device();
 d.sample({...turnFixture(0),hostTask:true,taskPoints:[],hostIndex:0,airports:[{name:'APT'}]});
 d.action('mode');d.action('mode');assert.equal(d.target,undefined);
 const c=new Course([{x:0,z:0,radius:20}]);
 c.sample({tick:0,x:0,z:0,airborne:true});assert.equal(c.index,0);
});
