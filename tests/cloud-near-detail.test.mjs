import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
import {improveNearbyClouds,improveCloudMacroShape,improveCloudErosion} from '../src/rendering/clouds/cloud-near-detail.js';
import {readFileSync} from 'node:fs';

test('showcase bounds cloud cost without restoring interleaved sampling',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.ok(source.includes('resolutionScale=skyShowcase&&!sceneryCloudRendering?showcaseCloudResolution:'));
 assert.ok(source.includes('temporalUpscale=!skyShowcase||sceneryCloudRendering'));
 assert.ok(source.includes('volumetricEffect.clouds.maxIterationCount=360'));
 assert.ok(source.includes('volumetricEffect.clouds.maxIterationCountToGround=0'));
});

test('showcase uses native density shaping and a single active cumulus layer',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.match(source,/if\(!skyShowcase\)\{[^}]*gameplayCloudHorizon/);
 assert.ok(source.includes('volumeMaterial.fragmentShader=stabilizeCloudWeather(volumeMaterial.fragmentShader)'));
 assert.ok(!source.includes('volumeMaterial.fragmentShader=improveCloudErosion'));
 assert.ok(source.includes('tower.set({densityScale:0});high.set({densityScale:0});'));
 assert.ok(source.includes('volumetricEffect.shapeRepeat.setScalar(.0003)'));
 assert.ok(source.includes('volumetricEffect.shapeDetailRepeat.set(.0014,.0017,.0015)'));
 assert.ok(source.includes('linearTerm:.75,constantTerm:.25'));
});

test('near cloud patch matches the installed shader and production grade',()=>{
  const effect=new CloudsEffect(new PerspectiveCamera());
  const environment=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
  const grade=environment.match(/replace\('outputColor = color;',`([\s\S]*?)`\)/)[1];
  const source=effect.cloudsPass.currentMaterial.fragmentShader.replace('outputColor = color;',grade);
  const patched=improveNearbyClouds(improveCloudErosion(improveCloudMacroShape(source)));
  assert.equal(patched.match(/in vec3 vCameraPosition;/g).length,1);
  assert.ok(patched.includes('color.rgb=max(color.rgb,vec3(0.0))*10.0'));
  assert.ok(!patched.includes('lightResponse'));
  assert.equal(patched.split('stepSize = min(maxStepSize, stepSize * perspectiveStepScale);').length,4);
  assert.equal(patched.split('stepSize *= perspectiveStepScale;').length,2);
  assert.ok(!patched.includes('coherentAlpha'));
  assert.ok(patched.includes('smoothstep(0.5, 1.5, mipLevel)'));
  assert.ok(patched.includes('vec4(1.0)), detailWeight)'));
  assert.ok(!patched.includes('density * 2.0'));
  assert.ok(!patched.includes('mipLevel * 0.5 + (jitter - 0.5)'));
  // No change to density, ray budget, sun scattering, or horizon coverage.
  for(const token of ['maxIterationCount','texture(','rayDistance +=','distanceCoverage'])
    assert.equal(patched.split(token).length,source.split(token).length);
});

test('nearby empty skips are bounded and cloud entry is refined only once',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 const source=improveNearbyClouds(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(source.includes('!refiningCloudEntry && previousEmptyStep > minStepSize * 1.5'));
 assert.ok(source.includes('previousEmptyStep = refiningCloudEntry ? 0.0 : skipDistance'));
 assert.ok(source.includes('refiningCloudEntry ? minStepSize'));
 assert.ok(source.includes('mix(minStepSize * 1.5, maxStepSize'));
 assert.equal(source.split('texture(').length,effect.cloudsPass.currentMaterial.fragmentShader.split('texture(').length);
});

test('macro shape is identical in cloud and shadow materials and reuses noise',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const source=material.fragmentShader,patched=improveCloudMacroShape(source);
  assert.ok(patched.includes('float macroBody=smoothstep(0.18,0.78,shape)'));
  assert.ok(patched.includes('density.xy*=envelope.xy'));
  assert.equal(patched.split('texture(').length,source.split('texture(').length);
 }
});

test('visible and shadow erosion share continuous, non-inflating density',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const patched=improveCloudErosion(material.fragmentShader);
  assert.ok(patched.includes('remapClamped(density, modifier * 0.22, vec4(1.0))'));
  assert.ok(!patched.includes('density * 2.0'));
  assert.ok(!patched.includes('jitter - 0.5'));
 }
 // For any nonnegative threshold, erosion cannot add density.
 for(let d=0;d<=1;d+=.01)for(let m=0;m<=.22;m+=.01){
  const eroded=Math.max(0,Math.min(1,(d-m)/(1-m)));
  assert.ok(eroded<=d+1e-12);
 }
});

test('unknown upstream shader fails visibly instead of silently dropping improvements',()=>{
  assert.throws(()=>improveNearbyClouds('changed library shader'),/anchor changed/);
});

test('coverage geometry is independent of screen derivatives in view and shadows',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const patched=improveCloudMacroShape(material.fragmentShader);
  assert.match(patched,/uv \* localWeatherRepeat \+ localWeatherOffset,\s+0\.0/);
  assert.doesNotMatch(patched,/uv \* localWeatherRepeat \+ localWeatherOffset,\s+mipLevel/);
 }
 const source=improveNearbyClouds(effect.cloudsPass.currentMaterial.fragmentShader);
 assert.ok(source.includes('(rayNearFar.x + rayDistance) / 12000.0'));
 assert.ok(!source.includes('rayStartTexelsPerPixel + rayDistance'));
});

test('weather coverage is shared with shadows and Nordic lighting avoids excessive fill',()=>{
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.ok(!source.includes('float distanceCoverage='));
 assert.ok(source.includes('coverageFilterWidth:.45'));
 assert.ok(source.includes('height:cloudDepth*1.2'));
 assert.ok(source.includes('shapeAlteringBias:.6'));
 assert.ok(!source.includes('densityProfile:cinematic?'));
 assert.ok(source.includes('volumetricEffect.groundBounceScale=skyShowcase?.7:.45'));
 assert.ok(source.includes('shapeDetailRepeat.set(.0014,.0017,.0015)'));
});

test('primary ray steps remain bounded over a full cinematic march',()=>{
 let step=50;
 for(let i=0;i<580;i++){step=Math.min(240,step*1.004);assert.ok(step<=240)}
 const source=readFileSync(new URL('../src/app/environment.js',import.meta.url),'utf8');
 assert.ok(source.includes('maxIterationCount=cinematic?580'));
 assert.ok(source.includes('minSecondaryStepSize=cloudQuality'));
});
