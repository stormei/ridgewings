import test from 'node:test';
import assert from 'node:assert/strict';
import {ShaderLib,Texture} from 'three';
import {addDitheredDistanceFade} from '../src/scenery/vegetation/vegetation.js';
import {createTreeMaterial,createImpostorMaterial} from '../src/scenery/vegetation/vegetation-assets.js';

for(const mid of [false,true])test(`${mid?'impostor':'near tree'} shader shares projected-size fade without extra texture samples`,()=>{
 const material=mid?createImpostorMaterial(new Texture()):createTreeMaterial(new Texture());
 const projection={value:800};
 addDitheredDistanceFade(material,mid?180:0,mid?280:1,mid?950:180,mid?1350:280,mid?'mid-test':'near',projection);
 const shader={uniforms:{},vertexShader:ShaderLib[mid?'basic':'standard'].vertexShader,fragmentShader:ShaderLib[mid?'basic':'standard'].fragmentShader};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.uTreeProjectionScale,projection);
 assert.match(shader.vertexShader,/treeHeight\*uTreeProjectionScale\/treeDepth/);
 assert.match(shader.vertexShader,/smoothstep\(6.0,16.0,vTreePixels\)/);
 assert.doesNotMatch(shader.fragmentShader,/distance\(cameraPosition/);
 assert.match(shader.fragmentShader,/if\(vegetationFade<\.999\)/);
 assert.match(shader.vertexShader,/#include <project_vertex>/);
 if(mid){assert.match(shader.fragmentShader,/1.0-vegetationDither/);assert.match(shader.fragmentShader,/texture2D\(map,atlasUV\)/)}
 material.dispose();
});
