import fs from 'node:fs';
import path from 'node:path';

// Apply after the phase-one instrumentation in the disposable Vite root.
const root = process.argv[2];
if (!root || !fs.existsSync(path.join(root, '.aro-disposable'))) throw Error('Disposable root required');

function edit(name, transform) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, 'utf8');
  const result = transform(source);
  if (result === source) throw Error('Phase 2 anchor absent in '+name);
  fs.writeFileSync(file, result);
}

function replaceRange(source, start, stop, replacement) {
  const first = source.indexOf(start);
  const end = source.indexOf(stop, first+start.length);
  if (first<0 || end<0) throw Error('Expected shader block '+start);
  return source.slice(0,first)+replacement+source.slice(end);
}

// The existing coast path binds nine 2D detail samplers in every terrain
// material. Pack the same red channels with the existing shoreline array.
edit('gameplay-coast-mask.js', source => {
  source = replaceRange(source, '${Array.from({length:9}', '\nfloat mappedSea', 'uniform highp sampler2DArray coastDetails;\nuniform vec4 coastDetailBounds[9];\nuniform float coastDetailReady[9];');
  source = replaceRange(source, '${Array.from({length:9}', '\n return textureGrad(coastMask', `for(int i=0;i<9;i++){
    if(coastDetailReady[i]<.5)continue;
    vec4 bound=coastDetailBounds[i];
    vec2 tileUv=(world-bound.xy)/bound.zw;
    if(all(greaterThanEqual(tileUv,vec2(0.)))&&all(lessThanEqual(tileUv,vec2(1.)))){
      vec2 scale=vec2(2048./2050.)/bound.zw;
      return textureGrad(coastDetails,vec3((tileUv*2048.+1.)/2050.,float(i)),dx*scale,dy*scale).r;
    }
  }`);
  return source
  .replace("import * as THREE from 'three';", "import * as THREE from 'three';\nimport {createShorelineMaskArray} from './shoreline-mask-array.js';")
  .replace(/ for\(let i=0;i<9;i\+\+\)\{[\s\S]*?\n }\n shader.fragmentShader/, ` shader.uniforms.coastDetails=coast.detailArray;
 shader.uniforms.coastDetailBounds=coast.detailBounds;
 shader.uniforms.coastDetailReady=coast.detailReady;
 shader.fragmentShader`)
  .replace('let disposed=false;', `const arrays=createShorelineMaskArray();
 const fallback=new THREE.DataArrayTexture(new Uint8Array(9).fill(255),1,1,9);
 fallback.format=THREE.RedFormat;fallback.needsUpdate=true;
 coast.detailArray={value:fallback};
 coast.detailBounds={value:arrays.bounds};
 coast.detailReady={value:Array(9).fill(0)};
 function syncDetails(){
   arrays.update(coast.slots);
   coast.detailArray.value=arrays.texture??fallback;
   for(let i=0;i<coast.slots.length;i++)coast.detailReady.value[i]=coast.slots[i].loaded.value*arrays.ready[i];
 }
 let disposed=false;`)
  .replace('if(center===key)return;center=key;', 'if(center===key){syncDetails();return;}center=key;')
  .replace('slot.texture.value=texture;slot.loaded.value=1;', 'slot.texture.value=texture;slot.loaded.value=1;syncDetails();')
  .replace('coast.dispose=()=>{disposed=true;', 'coast.dispose=()=>{disposed=true;arrays.dispose();fallback.dispose();');
});

edit('game.js', source => source
  .replace('renderer.shadowMap.type=THREE.PCFShadowMap;', "renderer.shadowMap.type=new URLSearchParams(location.search).has('aroBasicShadows')?THREE.BasicShadowMap:THREE.PCFShadowMap;")
  .replace("environment.setCloudCover(0);", "environment.setCloudRendering('performance');\n  if(new URLSearchParams(location.search).has('aroStandardWater'))environment.setWaterRealism('standard',false);\n  environment.setCloudCover(0);")
  .replace('    gpuName,', `    gpuName,
    errors() {
      const codes=[];
      for(let i=0;i<16;i++){const code=gl.getError();if(code===gl.NO_ERROR)break;codes.push(code);}
      return codes;
    },
    trace() {return {draws:aroMisdraws.slice(),shaderFailures:aroShaderFailures.slice()};},`)
  .replace("canvas.dataset.renderer='webgl';", `const aroShaderFailures=[];
if(new URLSearchParams(location.search).has('aroTrace')) renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
  const src=gl.getShaderSource(fragment);
  aroShaderFailures.push({log:gl.getProgramInfoLog(program),lines:src.split('\\n').filter(x=>/sampler|^#define (USE_|NUM_|STANDARD|LOD)/.test(x))});
};
canvas.dataset.renderer='webgl';`)
  .replace('const renderer=new THREE.WebGLRenderer', `const aroMisdraws=[];
if(new URLSearchParams(location.search).has('aroTrace')){
 for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
  const draw=gl[name].bind(gl);
  gl[name]=(...args)=>{
    const result=draw(...args),code=gl.getError();
    if(code!==gl.NO_ERROR && aroMisdraws.length<24){
      const program=gl.getParameter(gl.CURRENT_PROGRAM), uniforms=[];
      const total=program?gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS):0;
      const samplers=[gl.SAMPLER_2D,gl.SAMPLER_3D,gl.SAMPLER_CUBE,gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY,gl.SAMPLER_2D_ARRAY_SHADOW,gl.INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D];
      for(let i=0;i<total;i++){
        const u=gl.getActiveUniform(program,i);
        if(u&&samplers.includes(u.type)) uniforms.push([u.name,u.type,gl.getUniform(program,gl.getUniformLocation(program,u.name))]);
      }
      aroMisdraws.push({code,uniforms});
    }
    return result;
  };
 }
}
const renderer=new THREE.WebGLRenderer`)
  .replace('     ground:physicsTerrainMsl(0,0), geometry:', `     coast:gameplayCoast?.detailReady.value.filter(Boolean).length,
     ground:physicsTerrainMsl(0,0), geometry:`));
