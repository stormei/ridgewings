import * as T from 'three/webgpu';
import {portRawMaterial} from './shader-port.js';

// The production kernels keep their uniforms and GLSL arithmetic as source
// templates. Only native node materials are ever submitted to WebGPU.
export function NativeFftMaterial(options){
 const source=new T.ShaderMaterial(options),material=portRawMaterial(source);
 material.uniforms=source.uniforms;material.name='WebGPU FFT kernel';
 return material;
}
