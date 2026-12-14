import test from 'node:test';
import assert from 'node:assert/strict';
import {adjusted,labels} from './mouse-keys.mjs';
import {LXNavigation} from '../../tmp/lx-maps/site/src/flight/instruments/lx/prototype.js';
test('Navigation row follows the portrait example. Reveal first, then More and timeout',()=>{
 for(let i=1;i<=8;i++){
  const s=new LXNavigation();
  s.action('key'+i);assert.equal(s.labels,true);assert.equal(s.menu,'');assert.equal(s.bank,0);
  assert.deepEqual(labels(s),['AIRSPACE','FLARM','MARK','MORE>>','MAP','WIND','MC/BAL','SELECT']);
  s.action('key4');assert.equal(labels(s)[4],'OFF');
  s.action('key4');assert.equal(labels(s)[7],'NIGHT');
  s.action('key4');assert.equal(s.bank,0);
  s.advance(599);assert(s.labels);s.advance(600);assert(!s.labels);
 }
});
test('MC and BAL and BUGS share a draft and save once on timeout',()=>{
 const calls=[],s=new LXNavigation({onMacCready:v=>calls.push(v)});
 for(const k of ['key7','key7','page','key8','page','key8','page'])s.action(k);
 assert.equal(s.mc,1);assert.equal(s.water,0);assert.equal(s.bugs,0);
 s.advance(1199);assert.equal(s.menu,'MC');s.advance(1200);s.advance(1500);
 assert.deepEqual([s.mc,s.water,s.bugs],[1.1,5,1]);assert.deepEqual(calls,[1.1]);
 const rows=[[100,30,1,3],[200,60,3,4]],[[cas,v,w]]=adjusted(rows,495,5,10);
 assert(Math.abs(v/w-27)<1e-8);assert(cas>105);assert.equal(rows[0][0],100);
});
test('Select, cancel, map orientation, wind, power confirmation and bus loss',()=>{
 const s=new LXNavigation(),keys=(...a)=>a.forEach(k=>s.action(k));
 s.frame.airports=[{id:1},{id:2}];
 keys('key8','key8','page','key8');assert.equal(s.target.id,1);
 keys('key8','key8','page','key1');assert.equal(s.target.id,2);
 keys('key5','key5','page','key5');assert(!s.northUp);
 keys('key6','key6');assert.equal(s.menu,'WIND');
 keys('key5','key4','key4','key5');assert.equal(s.menu,'OFF');
 keys('key8');assert.equal(s.stage,'run');s.powered=false;assert(!s.action('key4'));
});
test('Volume remains available in airspace. Pan never changes navigation target',()=>{
 const s=new LXNavigation();
 s.sample({tick:120,x:500,z:600,fix:3,altitudeM:1100,airports:[{id:'A',x:0,z:0}]});
 for(const cmd of ['key1','key1','volume'])s.action(cmd);
 assert.equal(s.volume,51);assert.equal(s.menu,'AIRSPACE');
 for(const cmd of ['key5','key4','key4','key1','mode','page','zoom','key8'])s.action(cmd);
 assert.equal(s.menu,'PAN');assert.equal(s.pan.info,1);assert(s.pan.x>500&&s.pan.z>600&&s.pan.range<8);
 assert.equal(s.target.id,'A');s.action('key5');assert.equal(s.menu,'');assert.equal(s.pan,null);
 s.action('powerHold');assert.equal(s.stage,'off');s.action('key4');assert.equal(s.stage,'loader');
});
