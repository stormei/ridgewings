import {portSurfaceHooks,portRawMaterial} from './shader-port.js';
import * as T from 'three/webgpu';
export function createMaterialPort(renderer,environment){
 const cache=new Map(),stats={materials:0,glass:0,gelcoat:0,unsupported:0,custom:0,raw:0};
 function material(source){
  if(source.isNodeMaterial)return source;if(cache.has(source))return cache.get(source);
  if(source.isShaderMaterial||source.isRawShaderMaterial){const node=portRawMaterial(source);cache.set(source,node);stats.materials++;stats.raw++;return node;}
  const node=renderer.library.fromMaterial(source);if(!node)throw Error(`Unsupported WebGPU material: ${source.type}`);
  node.onBeforeCompile=T.Material.prototype.onBeforeCompile;node.customProgramCacheKey=Object.getPrototypeOf(node).customProgramCacheKey;
  node.name=source.name;node.userData={...source.userData,webgpuPort:true};
  if(source.onBeforeCompile!==T.Material.prototype.onBeforeCompile){portSurfaceHooks(source,node);stats.custom++;}
  cache.set(source,node);stats.materials++;return node;
 }
 function convert(root){root.traverse(object=>{if(!object.isMesh)return;object.material=Array.isArray(object.material)?object.material.map(material):material(object.material);const mats=Array.isArray(object.material)?object.material:[object.material];object.castShadow=object.userData.foregroundCastsShadow??mats.every(m=>!m.transparent);if(object.userData.glass)object.receiveShadow=false;if(object.customDepthMaterial){if(!mats.some(m=>m.positionNode))throw Error(`Missing WebGPU shadow deformation: ${object.name}`);object.userData.webgpuShadowDeformation='native positionNode';object.customDepthMaterial.dispose();object.customDepthMaterial=null;}});return root;}
 return {renderer,convert,material,stats,cache,get report(){return [...cache].map(([source,node])=>({name:source.name,type:source.type,key:source.customProgramCacheKey(),port:node.userData.shaderPort?.raw?'raw TSL':node.userData.shaderPort?'physical TSL':'native PBR',textures:Object.keys(source).filter(key=>source[key]?.isTexture)}));}};
}
export function auditGpuScene(...scenes){let meshes=0,materials=new Set();for(const scene of scenes)scene.traverse(object=>{if(!object.isMesh)return;if(object.customDepthMaterial&&!object.customDepthMaterial.isNodeMaterial)throw Error(`Unported depth material: ${object.name}`);meshes++;for(const material of Array.isArray(object.material)?object.material:[object.material]){if(!material.isNodeMaterial)throw Error(`Non-node material reached WebGPU scene: ${object.name} / ${material.name}`);if(material.isShaderMaterial||material.isRawShaderMaterial)throw Error('GLSL material in WebGPU scene');materials.add(material);}});return {meshes,materials:materials.size};}
