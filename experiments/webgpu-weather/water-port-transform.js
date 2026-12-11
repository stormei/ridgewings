import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../src/scenery/water/',import.meta.url));
const kernel=fileURLToPath(new URL('./molde/fft-kernel.js',import.meta.url));
const compute=fileURLToPath(new URL('./molde/fft-compute.js',import.meta.url));
const direct=fileURLToPath(new URL('./molde/water-direct.js',import.meta.url));
// Applied only by the experimental GPU Vite server/build. The baseline server
// and the production sources retain their WebGL implementations.
export function portWaterSource(source,id){
 const path=id.split('?')[0];
 if(path===fileURLToPath(new URL('../../src/rendering/clouds/sun-glare.js',import.meta.url))){
  let code=`import {NativeFftMaterial} from ${JSON.stringify(kernel)};\n`+source;
  code=code.replace("from 'three'","from 'three/webgpu'").replaceAll('new THREE.WebGLRenderTarget','new THREE.RenderTarget').replaceAll('new THREE.ShaderMaterial','new NativeFftMaterial').replaceAll('new THREE.Camera()','new THREE.OrthographicCamera(-1,1,1,-1,-1,1)');
  code=code.replace('vUv=uv;','vUv=vec2(uv.x,1.-uv.y);').replace('texture2D(tScene,sunUv+vec2(float(x),float(y))*sunRadiusUv*.45)','texture2D(tScene,vec2(sunUv.x,1.-sunUv.y)+vec2(float(x),-float(y))*sunRadiusUv*.45)').replace('texture2D(tScene,vUv)','texture2D(tScene,vec2(vUv.x,1.-vUv.y))');
  code=code.replace('#include <tonemapping_fragment>','').replace('#include <colorspace_fragment>','');
  return {code,map:null};
 }
 if(path!==root+'WaveSimulation.ts'&&path!==root+'LabWaveField.js'&&path!==root+'WaterSystem.ts')return;
 let code=source;
 if(path.endsWith('WaterSystem.ts')){
  code=`import {gpuSunSpecularChunk} from ${JSON.stringify(direct)};\n`+code;
  code=code.replace("if(!renderer.extensions.has('EXT_color_buffer_float'))",'if(!renderer.backend.isWebGPUBackend)');
  code=code.replace('sunOnlySpecularChunk());','gpuSunSpecularChunk(sunOnlySpecularChunk()));');
  code=code.replace("console.warn('Water FFT unavailable; retaining PBR micro-surface',error);",'throw error;');
 }else{
  code=`import {NativeFftMaterial} from ${JSON.stringify(kernel)};\n`+code;
  code=code.replaceAll("from 'three'","from 'three/webgpu'").replaceAll('new THREE.WebGLRenderTarget','new THREE.RenderTarget').replaceAll('new THREE.ShaderMaterial','new NativeFftMaterial');
  code=code.replaceAll('new THREE.Camera()','new THREE.OrthographicCamera(-1,1,1,-1,-1,1)');
  code=code.replaceAll('renderer.getActiveCubeFace()','0').replaceAll('renderer.getActiveMipmapLevel()','0');
  code=`import {nativeFft2D,useRasterFft} from ${JSON.stringify(compute)};\n`+code;
  if(path.endsWith('WaveSimulation.ts')){
   code=code.replace('this.ping=[target(false),target(false)];','this.ping=[target(false),target(false)];this.ping.forEach(t=>t.texture.isStorageTexture=true);');
   const start=code.indexOf('   for(let axis=0;axis<2;axis++)for(let span=2;span<=this.settings.size;span*=2){'),end=code.indexOf('   this.moments.uniforms.source.value=',start);
   if(start<0||end<0)throw Error('Production JONSWAP butterfly anchors changed');
   const original=code.slice(start,end);code=code.slice(0,start)+`   if(useRasterFft){${original}}else nativeFft2D(renderer,this.ping,this.settings.size);\n`+code.slice(end);
  }else{
   // Preserve RGB/trace for existing materials and expose exact diagonal moments to solar lighting.
   code=code.replace('gl_FragColor=vec4(slope,dot(slope,slope),1.);','gl_FragColor=vec4(slope,dot(slope,slope),slope.x*slope.x-slope.y*slope.y);');
   code=code.replace(' const base={depthTest:', ' ping.forEach(t=>t.texture.isStorageTexture=true);\n const base={depthTest:');
   const start=code.indexOf('     for(let axis=0;axis<2;axis++)for(let span=2;span<=size;span*=2){'),end=code.indexOf('     moments.uniforms.source.value=',start);
   if(start<0||end<0)throw Error('Production Phillips butterfly anchors changed');
   const original=code.slice(start,end);code=code.slice(0,start)+`     if(useRasterFft){${original}}else nativeFft2D(renderer,ping,size);\n`+code.slice(end);
  }

 }
 return {code,map:null};
}
