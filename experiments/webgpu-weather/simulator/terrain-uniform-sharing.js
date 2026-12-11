const urbanName=/^(Molde|Åndalsnes) generic urban cell$/;
function eligible(ro){
 const {object,material,clippingContext}=ro,port=material.userData?.shaderPort;
 if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.isBatchedMesh||Array.isArray(object.material)||Object.hasOwn(object,'onBeforeRender')||Object.keys(object.geometry.morphAttributes).length||!port||port.raw||material.isShadowPassMaterial||material.clippingPlanes||clippingContext?.unionPlanes?.length||clippingContext?.intersectionPlanes?.length)return false;
 return urbanName.test(object.name)||!!(material.userData.clipMin&&material.userData.clipMax&&port.vertexCode?.includes('vTerrainClipPosition=position.xz'));
}
export function installTerrainUniformSharing(renderer){
 const nodes=renderer._nodes,bindings=renderer._bindings,updateNodes=nodes.updateForRender,updateBindings=bindings.updateForRender;
 const matrices=new WeakMap(),followers=new WeakSet(),scopes=[];let groups=new Map(),stats={eligible:0,reused:0,leaders:0};
 function matrixKey(object){
  const elements=object.matrixWorld.elements;let saved=matrices.get(object);
  if(!saved||elements.some((value,i)=>value!==saved.elements[i])){saved={elements:elements.slice(),key:elements.join(',')};matrices.set(object,saved);}
  return saved.key;
 }
 nodes.updateForRender=function(ro){
  if(!scopes.length||!eligible(ro))return updateNodes.call(this,ro);
  const state=ro.getNodeBuilderState();if(state.updateAfterNodes?.length)return updateNodes.call(this,ro);
  const frame=this.getNodeFrameForRender(ro),key=[frame.renderId,ro.camera.id,ro.material.id,ro.object.receiveShadow,ro.object.castShadow,matrixKey(ro.object)].join('|');
  let group=groups.get(state);if(!group)groups.set(state,group=new Map());
  stats.eligible++;
  const shared=group.get(key);
  if(!shared){updateNodes.call(this,ro);group.set(key,ro.getBindings());stats.leaders++;return;}
  const original=ro.getBindings();ro._bindings=shared;followers.add(ro);const index=scopes.length-1;scopes[index]??=[];scopes[index].push([ro,original]);stats.reused++;
 };
 bindings.updateForRender=function(ro){if(!followers.has(ro))return updateBindings.call(this,ro);};
 return {beginFrame(){renderer.domElement.dataset.terrainUniformSharing=JSON.stringify(stats);stats={eligible:0,reused:0,leaders:0};groups.clear();},enter(){scopes.push(null);},exit(){const scope=scopes.pop();if(scope)for(const [ro,original]of scope){ro._bindings=original;followers.delete(ro);}},dispose(){nodes.updateForRender=updateNodes;bindings.updateForRender=updateBindings;groups.clear();scopes.length=0;}};
}
