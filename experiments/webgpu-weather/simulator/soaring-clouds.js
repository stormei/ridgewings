import {createThermalCloudField} from '../../../src/rendering/clouds/thermal-cloud-field.js';
import * as T from 'three/webgpu';
import {Fn,uniform,texture,uv,vec2,vec4,float} from 'three/tsl';
export function createNativeSoaringClouds(){
 const field=createThermalCloudField(),bounds=uniform(field.uniforms.thermalCloudBounds.value),enabled=uniform(0),coupling=uniform(1);
 const source=texture(field.texture).setUpdateMatrix(false),target=new T.RenderTarget(384,384,{format:T.RedFormat,type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 // Filter the 19 km formation guide once per field update, rather than doing
 // five texture reads at every step of every main/reflected cloud ray.
 const coordinate=uv(),step=bounds.zw.mul(900),filtered=source.sample(coordinate).level(0).r.mul(.4).add(source.sample(coordinate.add(vec2(step.x,0))).level(0).r.mul(.15)).add(source.sample(coordinate.sub(vec2(step.x,0))).level(0).r.mul(.15)).add(source.sample(coordinate.add(vec2(0,step.y))).level(0).r.mul(.15)).add(source.sample(coordinate.sub(vec2(0,step.y))).level(0).r.mul(.15));
 const material=new T.NodeMaterial();material.fragmentNode=vec4(filtered,0,0,1);material.toneMapped=false;material.depthTest=false;material.depthWrite=false;const quad=new T.QuadMesh(material);let dirty=true;
 const map=texture(target.texture).setUpdateMatrix(false);
 const adjust=Fn(([coverage,position])=>{
  const uv=position.xz.sub(bounds.xy).mul(bounds.zw),edge=uv.smoothstep(0,.16).mul(float(1).sub(uv.smoothstep(.84,1))),weight=enabled.mul(coupling).mul(edge.x).mul(edge.y).clamp();
  const activity=map.sample(uv).level(0).r;
  const preference=float(1).mix(float(.9).add(activity.clamp().mul(.2)),weight);
  return coverage.mul(vec4(preference,preference,1,1)).clamp();
 });
 return {field,adjust,prepare(renderer){if(!dirty)return;const previous=renderer.getRenderTarget(),mrt=renderer.getMRT();try{renderer.setMRT(null);renderer.setRenderTarget(target);quad.render(renderer);dirty=false;}finally{renderer.setRenderTarget(previous);renderer.setMRT(mrt);}},setMode(mode){coupling.value=mode==='native'?0:1;},update(sources,focus,depth){const count=field.update(sources,focus,depth);dirty=true;enabled.value=1;return count;},dispose(){field.dispose();target.dispose();material.dispose();}};
}
