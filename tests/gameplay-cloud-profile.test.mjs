import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {readFileSync} from 'node:fs';
import {applyGameplayCloudProfile} from '../src/rendering/clouds/gameplay-cloud-profile.js';
import {improveNearbyClouds,stabilizeCloudWeather} from '../src/rendering/clouds/cloud-near-detail.js';
const settings={elevation:3,base:1600,depth:1450,activity:1,highActivity:1,highBase:6500,highCoverage:.2};
test('middle-only sky renders independently and sparse high clouds retain optical density',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 applyGameplayCloudProfile(effect,{...settings,activity:0,midCoverage:.5,highCoverage:0});
 assert.equal(effect.cloudLayers[0].densityScale,0);
 assert.equal(effect.cloudLayers[1].altitude,3503);
 assert.equal(effect.cloudLayers[1].height,650);
 assert.ok(effect.cloudLayers[1].densityScale>0);
 assert.equal(effect.cloudLayers[2].densityScale,0);
 applyGameplayCloudProfile(effect,{...settings,highCoverage:.02,highActivity:.15625});
 assert.equal(effect.cloudLayers[2].densityScale,.003);
 assert.equal(effect.cloudLayers[1].height,0);
 effect.dispose();
});
test('zero and shallow convective layers are not inflated by the renderer',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.match(source,/cloudDepth=THREE.MathUtils.clamp\(depth,0,/);
 assert.match(source,/thermalCloudField.update\(sources,focus,cloudDepth\)/);
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const depth of [0,50,75,825]){
  applyGameplayCloudProfile(effect,{...settings,depth});
  assert.equal(effect.cloudLayers[0].height,depth);
  assert.equal(effect.cloudLayers[0].densityScale,depth>0?.2:0);
  assert.ok(effect.cloudLayers[2].densityScale>0); // Independent upper layer.
 }
 effect.dispose();
});
test('cover slider refreshes layer density as well as visibility',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 const setter=source.match(/function setCloudCover\(amount\)\{([^}]+)\}/)[1];
 assert.ok(setter.indexOf('cloudCoverage=amount')<setter.indexOf('applyVolumetricSettings()'));
 assert.ok(setter.includes('applyVolumetricSettings();applyCloudVisibility()'));
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const activity of [1,0,1,0,1]){
  applyGameplayCloudProfile(effect,{...settings,activity});
  assert.equal(effect.cloudLayers[0].densityScale,.2*activity);
 }
 effect.dispose();
});
test('native gameplay profile retains economical temporal upscaling at all qualities',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.match(source,/volumetricEffect\.temporalUpscale=!skyShowcase\|\|sceneryCloudRendering;/);
 assert.ok(!source.includes('showcaseCloudSculpted'));
 assert.match(source,/if\(skyShowcase&&!sceneryCloudRendering\)/);
 assert.ok(source.includes('applyGameplayCloudProfile(volumetricEffect'));
 for(const property of ['haze','shapeDetail','clouds.accuratePhaseFunction','clouds.accurateSunSkyLight']){
  assert.ok(source.includes(`waterCloudEffect.${property}=volumetricEffect.${property};`));
 }
});
test('native cumulus has one body and preserves selected base and depth',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 applyGameplayCloudProfile(effect,settings);
 const [body,disabled,high]=effect.cloudLayers;
 assert.equal(body.altitude,1603);assert.equal(body.height,1450);
 assert.equal(body.densityProfile.linearTerm,.75);
 assert.equal(body.densityProfile.constantTerm,.25);
 assert.equal(disabled.height,0);assert.equal(disabled.densityScale,0);
 assert.equal(high.altitude,6503);assert.equal(high.shapeDetailAmount,0);
 assert.equal(effect.localWeatherRepeat.x,100);
 assert.equal(effect.localWeatherRepeat.y,100);
 assert.equal(effect.shapeRepeat.x,.0003);
 assert.equal(effect.shapeDetailRepeat.x,.006);
 assert.equal(body.shapeDetailAmount,1);
 assert.equal(body.coverageFilterWidth,.6);
 assert.equal(body.weatherExponent,.65);
 applyGameplayCloudProfile(effect,{...settings,activity:0,highActivity:0});
 assert.equal(body.densityScale,0);assert.equal(high.densityScale,0);
});
test('view and shadow retain upstream density and erosion, with fixed weather coordinates',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const shader=stabilizeCloudWeather(material.fragmentShader);
  assert.ok(shader.includes('density * 2.0'));
  assert.ok(!shader.includes('macroBody'));
  assert.ok(shader.includes('localWeatherOffset,\n      0.0'));
 }
 const view=improveNearbyClouds(stabilizeCloudWeather(effect.cloudsPass.currentMaterial.fragmentShader));
 assert.ok(view.includes('refiningCloudEntry'));
 assert.ok(view.includes('density * 2.0'));
});
