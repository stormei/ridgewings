import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sunSlopeVariance} from './sun-glitter.js';
import {solarDirection} from './geography.js';

test('wind-slope distribution stays finite and broadens with wind',()=>{
 const calm=sunSlopeVariance(0),breeze=sunSlopeVariance(7*.514444),windy=sunSlopeVariance(10);
 assert.ok(calm.along>0&&calm.cross>0);
 assert.ok(calm.along<breeze.along&&breeze.along<windy.along);
 assert.ok(calm.cross<breeze.cross&&breeze.cross<windy.cross);
 // Numerically integrate the chosen 2-D Gaussian: normalized slope energy
 // changes its angular spread with wind rather than creating another sun.
 for(const variance of [calm,breeze,windy]){
  const sx=Math.sqrt(variance.along),sy=Math.sqrt(variance.cross),dx=12*sx/160,dy=12*sy/160;
  let integral=0;
  for(let y=0;y<160;y++)for(let x=0;x<160;x++){
   const px=-6*sx+(x+.5)*dx,py=-6*sy+(y+.5)*dy;
   integral+=Math.exp(-.5*(px*px/variance.along+py*py/variance.cross))/(2*Math.PI*sx*sy)*dx*dy;
  }
  assert.ok(Math.abs(integral-1)<1e-6);
 }
});
test('reference lighting uses a low sun while retaining the midday setting',()=>{
 const midday=Math.asin(solarDirection(14)[1])*180/Math.PI,reference=Math.asin(solarDirection(20.5)[1])*180/Math.PI;
 assert.ok(midday>45&&midday<52);assert.ok(reference>11&&reference<15);
});

test('mean streak follows mirror geometry and has tapered, sun-height-dependent width',async()=>{
 const {analyzeStreak,streakRadiance}=await import('./sun-streak-analysis.mjs');
 const low=analyzeStreak(20.5),high=analyzeStreak(14);
 assert.ok(low.flatMirrorRangeM>640&&low.flatMirrorRangeM<650);
 assert.ok(high.flatMirrorRangeM>130&&high.flatMirrorRangeM<135);
 assert.ok(low.sections[0].azimuthWidthDeg<high.sections[0].azimuthWidthDeg);
 for(const hour of [14,20.5]){const b=hour===14?48.54:13.12,centre=streakRadiance(hour,b,0);assert.ok(streakRadiance(hour,b,30)<centre*.12);assert.ok(streakRadiance(hour,b,60)<centre*.001);}
});


test('daylight lighting matches captured WebGL midday and low-sun references',async()=>{
 const {referenceDaylight}=await import('./sky-parity.js');
 const midday=referenceDaylight({y:solarDirection(14)[1]}),low=referenceDaylight({y:solarDirection(20.5)[1]});
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} differs from WebGL ${b}`);
 for(const [a,b] of [[midday.sunIntensity,1.9],[midday.exposure,1.035],[midday.environmentIntensity,.36],[low.sunIntensity,1.568747052235147],[low.exposure,1.0563601214158256]])close(a,b);
 midday.sunColour.toArray().forEach((v,i)=>close(v,[1,.9473065367320066,.8387990117372213][i]));
 low.sunColour.toArray().forEach((v,i)=>close(v,[1,.7178186768910693,.5574809161886741][i]));
});
