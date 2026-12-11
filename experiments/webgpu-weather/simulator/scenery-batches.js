import {createAircraftBatches} from './aircraft-batches.js';
const isCell=object=>object.isMesh&&/^(Molde|Åndalsnes) generic urban cell$/.test(object.name);
// Keep streaming source cells intact. Rebuild only after structural changes
// have settled; meanwhile the original draws handle any changed geometry.
export function createSceneryBatches(scene,{settleMs=500,clock=()=>performance.now()}={}){
 let observed='',built='',changedAt=0,pack=null;
 return {update(){
  const cells=[];scene.traverse(object=>{if(isCell(object))cells.push(object);});
  if(cells.length<2){pack?.dispose();pack=null;built='';return;}
  const signature=cells.map(o=>[o.id,o.geometry.id,o.material.uuid,o.castShadow,o.receiveShadow,o.layers.mask].join(':')).join('|'),now=clock();
  if(signature!==observed){observed=signature;changedAt=now;}
  if(signature!==built&&now-changedAt>=settleMs){pack?.dispose();pack=createAircraftBatches(scene,{filter:isCell});pack.batches.name='Native urban cell batches';built=signature;}
  pack?.update();
 },dispose(){pack?.dispose();pack=null;},get count(){return pack?.count??0;}};
}
