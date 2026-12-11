import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SHORT_SPECTRUM,createShortSpectrumSeed,spectrumVariance} from './spectral-glitter.js';
import {longSpectrumVariance} from './sun-facets.js';
import {partitionVariance,sunSlopeVariance,SOLAR_SLOPE_VARIANCE,gaussianLambda} from './sun-physics.js';
import {calibrateSolar,luminance,SOLAR_PROJECTED_SOLID_ANGLE} from './solar-calibration.js';

test('short FFT is deterministic, normalized and exposure filtering conserves missing variance',()=>{
 const seed=createShortSpectrumSeed(),again=createShortSpectrumSeed();assert.deepEqual(seed.data,again.data);
 assert.ok(Math.abs(seed.full[0]+seed.full[1]-1)<1e-6);
 for(let i=0;i<2;i++){assert.ok(seed.full[i]>0);assert.ok(seed.filtered[i]>0&&seed.filtered[i]<seed.full[i]);}
 assert.deepEqual(spectrumVariance(seed.data,SHORT_SPECTRUM.size,SHORT_SPECTRUM.domainM).full,seed.full);
});
test('the short-wave spectrum has a meaningful surface-tension contribution',()=>{
 const k=2*Math.PI/(2*SHORT_SPECTRUM.domainM/SHORT_SPECTRUM.size);
 assert.ok(SHORT_SPECTRUM.tensionOverDensity*k*k/SHORT_SPECTRUM.gravity>.4);
});
test('resolved FFT energy and unresolved BRDF variance share one wind budget',()=>{
 const short=createShortSpectrumSeed().full,long=longSpectrumVariance();
 for(const u of [.2,3.6,12.35]){
  const v=sunSlopeVariance(u),total=[v.along-SOLAR_SLOPE_VARIANCE,v.cross-SOLAR_SLOPE_VARIANCE];
  const coarse=long.map(n=>n*Math.min(2,u/3.6)),crest=[.0001,.00002],p=partitionVariance(total,coarse,short,crest);
  assert.ok(p.gain2>=0);for(let i=0;i<2;i++){
   assert.ok(p.residual[i]>=SOLAR_SLOPE_VARIANCE);
   assert.ok(Math.abs(coarse[i]+crest[i]+short[i]*p.gain2+p.residual[i]-total[i]-SOLAR_SLOPE_VARIANCE)<1e-8);
  }
 }
});
test('Gaussian masking is finite at grazing and tends to one toward normal incidence',()=>{
 const values=[.001,.05,.2,.8,1].map(c=>1/(1+2*gaussianLambda(c,.01)));
 assert.ok(values.every(v=>Number.isFinite(v)&&v>0&&v<=1));
 for(let i=1;i<values.length;i++)assert.ok(values[i]>=values[i-1]);assert.equal(values.at(-1),1);
});
test('solar calibration has one scene scale and normalizes the visible disc to direct irradiance',()=>{
 const result=calibrateSolar([1.4,1.3,1.1],[1.1,.8,.4],1.8);
 assert.ok(Math.abs(luminance(result.referenceIrradiance.map(v=>v*result.sceneScale))-1.8)<1e-12);
 for(let i=0;i<3;i++)assert.ok(Math.abs(result.diskRadiance[i]*SOLAR_PROJECTED_SOLID_ANGLE-result.irradiance[i])<1e-12);
 assert.ok(luminance(result.irradiance)<1.8);assert.throws(()=>calibrateSolar([0,0,0],[1,1,1]),/Invalid/);
});
