import test from 'node:test';
import assert from 'node:assert/strict';
import {Racing,Editor,taskGlide,taskSection,raceStats} from './racing.mjs';
import {nearby,warningFor,project,locate,sectors} from './region.mjs';
import {parseCup,exampleCup} from './route.mjs';
const f={x:0,z:0,tick:0,fix:3,airborne:true,altitudeM:1200,windEast:0,windNorth:0};
const route=parseCup(exampleCup,{lat:62.235,lon:8.245278});
test('Start on exit, duplicate ticks ignored, finish and restart',()=>{
 const course=new Racing(route.legs),[start,tp,finish]=route.legs;
 const sample=(p,tick)=>course.sample({...f,...p,tick});
 sample(start,0);assert(course.inside);assert.equal(course.index,0);
 sample(tp,120);sample(tp,120);assert.equal(course.index,1);
 sample(tp,240);sample(finish,360);assert.equal(course.index,3);
 assert.equal(course.started,120);assert.equal(course.finished,360);
 assert.equal(raceStats({course,frame:finish,tick:720,nav:{fix:3}}).elapsed,2);
 course.manual(-1,480);assert.equal(course.index,2);assert.equal(course.finished,null);
});
test('No fabricated start through an invalid fix or sample gap',()=>{
 const c=new Racing(route.legs);
 c.sample({...f,...route.legs[0]});c.sample({...f,tick:1,fix:0});c.sample({...f,tick:2});assert.equal(c.index,0);
 c.sample({...f,...route.legs[0],tick:3});c.sample({...f,tick:140});assert.equal(c.index,0);
});
test('Two perpendicular legs, one reserve, later terrain conflict, missing heights',()=>{
 const points=[{x:1500,z:0,elevationM:800},{x:1500,z:1500,elevationM:700}];
 const solve=h=>taskGlide([[108,30,1]],f,points,1,100,h);
 const g=solve(()=>0);assert.equal(g.distance,3000);assert.equal(g.loss,100);assert.equal(g.arrival,1100);
 assert.equal(g.margin,300);assert.equal(g.seconds,100);assert.equal(g.reqE,7.5);
 const h=(x,z)=>z>700?1240:220;
 const conflict=solve(h);assert.equal(conflict.status,'Terrain conflict');assert(conflict.hit.z>700);
 assert.equal(taskSection(g,h).heights[300],1240);assert.equal(solve((x,z)=>z>800?null:100).status,'Coverage gap');
});
test('Validated task draft, reversible save, cylinder and movement',()=>{
 const e=new Editor(route);let store;
 const k=(...a)=>a.forEach(cmd=>e.action(cmd,1,s=>store=s,()=>store));
 k('key6','page','key7');assert.equal(e.legs[0].radius,300);assert.equal(route.legs[0].radius,200);
 k('key4','key8','key5');assert.equal(e.legs[0].name,'BJORLI');
 k('key4','key4','key2');assert.equal(e.legs[0].name,'START');
 k('key4','key1','key4','key4');assert.equal(e.action('key7',1),undefined);
 k('key2');assert.equal(e.action('key7',1),'apply');
});
test('Published Molde TIZ, unknown altitudes, Bjorli local absence and projection',()=>{
 assert.equal(nearby(f,20000).length,0);
 assert.equal(nearby(f)[0].a.name,'END306 Aura - Viklandet Kraftlinjer');
 const p={...f,...project([7.26,62.745]),east:0,north:0,altitudeM:700};
 const {a,d}=nearby(p)[0];assert.equal(a.name,'Molde TIZ');assert.equal(d,0);
 assert.equal(a.ceiling,1066.8);assert.equal(warningFor(p).name,a.name);
 assert.equal(warningFor({...p,altitudeM:1500}),null);assert.equal(warningFor({...p,fix:0}),null);
 assert.equal(sectors.find(x=>x.name.startsWith('EN R408')).ceiling,null);
 const ring=(n)=>[[-n,-n],[n,-n],[n,n],[-n,n],[-n,-n]].map(([x,z])=>({x,z}));
 assert.equal(locate({rings:[ring(10),ring(5)]},f),5);
});
import {profilePaths} from './navigation.mjs';
test('Wind-dependent profile at a turn, once-only reserve at finish',()=>{
 const g=taskGlide([[108,30,1]],{...f,windEast:10},[{x:1600,z:0,elevationM:800},{x:1600,z:1600,elevationM:700}],1,100,()=>0);
 const p=profilePaths(f.altitudeM,g,g.required-g.loss);
 assert.deepEqual(p.flight[1],[256,1160]);
 assert(Math.abs(p.flight[2][1]-(1160-1600/Math.sqrt(800)))<1e-9);
 for(const path of [p.zero,p.required])assert(Math.abs(path[2][1]-800)<1e-9);
});
test('Manual leg advance cannot claim an automatically completed race speed',()=>{
 const course=new Racing(route.legs);
 course.manual(1,120);course.manual(1,240);
 course.sample({...f,tick:360,...route.legs.at(-1)});
 assert.equal(course.events.length,1);assert(course.manualLeg);
 assert.equal(raceStats({course,frame:f,tick:360,nav:f}).speed,null);
 course.manual(-1,480);course.manual(-1,600);course.manual(-1,720);
 assert.equal(course.index,0);assert.equal(course.started,null);assert(!course.manualLeg);
});
