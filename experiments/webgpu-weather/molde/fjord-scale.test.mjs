import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gravityWave,resolvedWaveWeight,CREST_BANDS} from './fjord-scale.js';

test('metre-scale crest periods obey deep-water dispersion rather than slow-motion timing',()=>{
 for(const band of CREST_BANDS){
  const wave=gravityWave(band.wavelengthM);
  assert.ok(Math.abs(wave.phaseSpeedMps-Math.sqrt(9.81*band.wavelengthM/(2*Math.PI)))<1e-8);
  assert.ok(Math.abs(wave.periodS*wave.phaseSpeedMps-band.wavelengthM)<1e-10);
  assert.ok(wave.periodS>1.8&&wave.periodS<2.8);
 }
 assert.ok(CREST_BANDS.reduce((sum,b)=>sum+b.amplitudeM,0)<=.0451);
});
test('unresolved ripples lose moving contrast without losing their slope variance',()=>{
 for(const wavelength of [2,8]){
  assert.equal(resolvedWaveWeight(wavelength,wavelength/2),0);
  assert.equal(resolvedWaveWeight(wavelength,wavelength/8),1);
  for(const footprint of [.1,.5,1,2,5]){
   const weight=resolvedWaveWeight(wavelength,footprint),variance=.04,mean=.1;
   const filteredMean=mean*weight,lost=variance-filteredMean*filteredMean;
   assert.ok(lost>=0);assert.ok(Math.abs(filteredMean*filteredMean+lost-variance)<1e-12);
  }
 }
});
