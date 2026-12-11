import {DataArrayTexture,RedFormat,LinearMipmapLinearFilter,LinearFilter} from 'three/webgpu';
import {texture,int,renderGroup} from 'three/tsl';
const fields=new WeakMap();
// Nine streamed rasters share one native texture binding and sampler. Keep the
// original per-slot bounds, readiness and explicit gradients unchanged.
export function coastArrayBindings(uniforms){
 if(!uniforms.coastDetail0||!uniforms.coastDetail8)return {};
 const key=uniforms.coastDetail0;let field=fields.get(key);
 if(!field){
  const size=2050,array=new DataArrayTexture(new Uint8Array(size*size*9).fill(255),size,size,9),sources=Array(9).fill(null);
  array.flipY=true;array.format=RedFormat;array.minFilter=LinearMipmapLinearFilter;array.magFilter=LinearFilter;array.generateMipmaps=true;array.needsUpdate=true;
  field={array,update(){let changed=false;for(let i=0;i<9;i++){const source=uniforms['coastDetail'+i].value,image=source?.image;if(uniforms['coastDetailReady'+i].value<.5||!image?.data||image.width!==size||image.height!==size||sources[i]===source)continue;array.image.data.set(image.data,i*size*size);array.addLayerUpdate(i);sources[i]=source;changed=true;}if(changed)array.needsUpdate=true;}};fields.set(key,field);
 }
 field.update();
 if(!field.node){field.node=texture(field.array).setUpdateMatrix(false).onRenderUpdate(()=>{field.update();return field.array;});if(typeof location!=='undefined'&&new URLSearchParams(location.search).has('sharedTextures'))field.node.setGroup(renderGroup);}const shared=field.node;
 return Object.fromEntries(Array.from({length:9},(_,i)=>['coastDetail'+i,shared.depth(int(i))]));
}
export function disposeCoastArray(key){const field=fields.get(key);if(field){field.array.dispose();fields.delete(key);}}

export function updateCoastArray(key){fields.get(key)?.update();}
