import {Float32BufferAttribute,MathUtils} from 'three/webgpu';
// WebGPU has no normalized 32-bit integer vertex formats. Decode those glTF
// attributes once into float storage, preserving their normalized values.
const checked=new WeakSet();
export function normalizeVertexFormats(geometry){
 if(!geometry||checked.has(geometry))return;checked.add(geometry);
 for(const [name,attribute] of Object.entries(geometry.attributes)){
  const array=attribute.array;
  if(attribute.normalized&&array instanceof Float32Array){attribute.normalized=false;attribute.needsUpdate=true;continue;}
  if(!attribute.normalized)continue;
  if(attribute.isInterleavedBufferAttribute){const values=new Float32Array(attribute.count*attribute.itemSize);for(let i=0;i<attribute.count;i++)for(let c=0;c<attribute.itemSize;c++)values[i*attribute.itemSize+c]=attribute.getComponent(i,c);geometry.setAttribute(name,new Float32BufferAttribute(values,attribute.itemSize));}
  else geometry.setAttribute(name,new Float32BufferAttribute(Float32Array.from(array,value=>MathUtils.denormalize(value,array)),attribute.itemSize));
 }
}
