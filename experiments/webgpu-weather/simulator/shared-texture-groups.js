import {updateTextureBinding} from './binding-validation.js';
// Three r184's shared bind-group cache expects nodeUniform.id on every
// non-buffer binding, but NodeSampler/NodeSampledTexture expose textureNode.
// Supply stable, typed cache identities without changing shader resources.
export function supportSharedTextureGroups(builder){
 const original=builder._getBindGroup;
 builder._getBindGroup=function(name,bindings){
  for(const binding of bindings){if(binding.isSampler&&binding.textureNode)binding.update=updateTextureBinding;if(!binding.isNodeUniformsGroup&&!binding.nodeUniform&&binding.textureNode){
   const kind=binding.isSampledTexture?'texture':'sampler';
   binding.nodeUniform={id:`${kind}:${binding.textureNode.id}:${binding.access??''}:${binding.mipLevel??0}:${binding.visibility??0}|`};
  }}
  return original.call(this,name,bindings);
 };
 return builder;
}
