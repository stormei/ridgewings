import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mePolar} from './me-polar.mjs';
import {finalGlide,interpolate,optimum} from './final-glide.mjs';
const f={x:0,z:6000,altitudeM:1000,windEast:0,windNorth:0};
const goal={x:0,z:0,elevationM:700};
const leg=(overrides={},height=()=>700)=>finalGlide([[108,30,.6]],{...f,...overrides},goal,1,100,height);
test('N4 analytic leg, signs, reserve, chevrons and wind',()=>{
 const g=leg();
 assert.deepEqual([g.ratio,g.loss,g.required,g.margin,g.arrival,g.above,g.reqE,g.chevrons],[50,120,920,80,880,180,30,6]);
 assert.equal(leg({windNorth:-10}).loss,180);assert.equal(leg({windNorth:10}).loss,90);
 assert.equal(leg({windEast:18}).loss,150);
 assert.equal(leg({altitudeM:920}).margin,0);assert.equal(leg({altitudeM:900}).status,'Below reserve');
 assert.equal(leg({altitudeM:800}).reqE,null);assert.equal(leg({altitudeM:800}).chevrons,-6);
 for(const params of [{windEast:35},{windNorth:-30},{windEast:null},{z:0},{altitudeM:NaN}])assert.equal(leg(params),null);
});
test('Terrain can block a positive arrival. Gaps cannot give a clear route',()=>{
 const g=leg({},(x,z)=>z===3000?960:700);
 assert.equal(g.min,-20);assert.equal(g.at,3000);assert.equal(g.conflict,.5);assert.equal(g.status,'Terrain conflict');
 assert.equal(leg({},(x,z)=>z===4500?null:700).status,'Coverage gap');
});
const raw=JSON.parse(readFileSync(new URL('../../tmp/lx-final/me.json',import.meta.url))).polar;
test('N16 all 121 Me knots and 120 midpoints, no extrapolation',()=>{
 for(let i=0;i<raw.length;i++){
  const a=raw[i],b=raw[i+1];
  assert.equal(interpolate(mePolar,a.targetCasKmh)[2],a.sinkMps);
  if(b)assert(Math.abs(interpolate(mePolar,a.targetCasKmh+.5)[2]-(a.sinkMps+b.sinkMps)/2)<1e-12);
 }
 assert.equal(interpolate(mePolar,89.9),null);assert.equal(interpolate(mePolar,210.1),null);
});
test('N17 independent 0.1 km/h scan of raw JSBSim samples',()=>{
 for(const mc of [0,1,2])for(const wind of [-10,0,10])for(const side of [-12,0,12]){
  let speed,cost=Infinity;
  for(let j=0;j<=1200;j++){
   const i=Math.min(119,Math.floor(j/10)),q=j/10-i;
   const value=k=>(1-q)*raw[i][k]+q*raw[i+1][k];
   const v=value('horizontalMps'),gs=wind+v*Math.cos(Math.asin(side/v));
   const score=(mc+value('sinkMps'))/gs;
   if(score<cost){cost=score;speed=90+j/10}
  }
  assert(Math.abs(optimum(mePolar,mc,wind,side).cas-speed)<=1);
 }
});
