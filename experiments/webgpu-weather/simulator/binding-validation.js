// Equivalent to NodeSampler/NodeSampledTexture.update in Three r184, with one
// texture lookup and no repeated accessor/super dispatch in the hot draw loop.
export function updateTextureBinding(){
 const texture=this.textureNode.value;
 if(this._texture!==texture){this.texture=texture;return true;}
 if(this.version!==texture.version){this.version=texture.version;return true;}
 return false;
}
// Preserve NodeManager.updateGroup's (manager, group, binding, version) key.
// The owner check makes shallow-cloned bindings initialize independently.
export function updateBindingGroup(binding){
 const group=binding.groupNode,state=binding.nativeVersionState;
 if(state?.owner===binding&&state.manager===this){if(state.group===group&&state.version===group.version)return false;state.group=group;state.version=group.version;return true;}
 binding.nativeVersionState={owner:binding,manager:this,group,version:group.version};return true;
}
export function installBindingValidation(renderer){
 const nodes=renderer._nodes,original=nodes.updateGroup;nodes.updateGroup=updateBindingGroup;
 return {dispose(){nodes.updateGroup=original;}};
}
