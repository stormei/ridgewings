import {EqualDepth} from 'three/webgpu';
// Keep the original native sky shader, but let opaque depth reject covered
// sky pixels. Transparent objects still render after the sky as before.
export function installLateBackground(renderer,worldPass,{enabled=true}={}){
 const background=renderer._background,update=background.update,passUpdate=worldPass.updateBefore,materials=new WeakMap(),owned=new Set();let activeTarget=null;
 const wrappedUpdate=function(scene,list,context){
  const result=update.call(this,scene,list,context);
  if(!enabled||!activeTarget||context.textures?.[0]!==activeTarget||!context.depth||!context.clearDepth||context.clearDepthValue!==1)return result;
  const item=list.opaque[0];if(item?.object.name!=='Background.mesh'||item.material.name!=='Background.material')return result;
  // Depthless opaque colour or colourless depth needs the original ordering.
  if(list.opaque.slice(1).some(({material:m})=>m.depthWrite===false&&m.colorWrite!==false||m.depthWrite!==false&&m.colorWrite===false)){renderer.domElement.dataset.lateBackground='bypassed: opaque depth policy';return result;}
  const source=item.material;let cached=materials.get(source);
  if(!cached){cached={material:source.clone(),version:-1};materials.set(source,cached);owned.add(cached.material);}
  if(cached.version!==source.version){cached.material.copy(source);cached.material.name='Background.material (late)';cached.material.depthTest=true;cached.material.depthFunc=EqualDepth;cached.material.needsUpdate=true;cached.version=source.version;}
  item.material=cached.material;list.opaque.shift();list.opaque.push(item);renderer.domElement.dataset.lateBackground='active';return result;
 };
 const wrappedPass=function(frame){const previous=activeTarget;activeTarget=this.renderTarget.texture;try{return passUpdate.call(this,frame);}finally{activeTarget=previous;}};
 background.update=wrappedUpdate;worldPass.updateBefore=wrappedPass;
 return {get enabled(){return enabled;},setEnabled(value){enabled=!!value;renderer.domElement.dataset.lateBackground=enabled?'pending':'disabled';},dispose(){if(background.update===wrappedUpdate)background.update=update;if(worldPass.updateBefore===wrappedPass)worldPass.updateBefore=passUpdate;for(const material of owned)material.dispose();owned.clear();}};
}
