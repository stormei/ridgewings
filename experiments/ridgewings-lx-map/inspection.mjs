// Only the isolated inspection viewer uses this. The simulator draws continuously.
export function inspectionRenderer(renderer,scene,camera,lighting){
 const poses=new Map(),versions=new Map();
 const view=camera.matrixWorld.clone(),projection=camera.projectionMatrix.clone();
 // A directional light with fixed projection casts the same shadows from every
 // inspection angle. Regenerate depth when objects move or visibility changes.
 renderer.shadowMap.autoUpdate=false;
 let dirty=true,geometry=true;
 function render(){
  renderer.shadowMap.needsUpdate=geometry;
  lighting.render();
  geometry=false;
 }
 const invalidate=()=>{geometry=dirty=true};
 for(const event of ['resize','pageshow','focus'])window.addEventListener(event,invalidate);
 renderer.domElement.addEventListener('webglcontextrestored',invalidate);
 document.fonts?.addEventListener('loadingdone',invalidate);
 function texture(t){
  if(!t?.isTexture||versions.get(t)===t.version)return;
  versions.set(t,t.version);dirty=true;
 }
 function material(m){
  if(!m)return;
  texture(m.map);texture(m.emissiveMap);
 }
 function visit(o){
  const last=poses.get(o);
  if(!last){
   poses.set(o,{matrix:o.matrixWorld.clone(),visible:o.visible});geometry=dirty=true;
  }else if(last.visible!==o.visible||!last.matrix.equals(o.matrixWorld)){
   last.visible=o.visible;last.matrix.copy(o.matrixWorld);geometry=dirty=true;
  }
  if(Array.isArray(o.material))o.material.forEach(material);
  else material(o.material);
 }
 return playing=>{
  if(playing){geometry=dirty=true;render();geometry=true;return}
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  scene.traverse(visit);
  if(!dirty&&view.equals(camera.matrixWorld)&&projection.equals(camera.projectionMatrix))return;
  view.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
  dirty=false;
  render();
 };
}
