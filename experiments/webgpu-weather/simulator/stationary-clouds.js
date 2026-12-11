import {Vector2} from 'three/webgpu';
// Finish two complete 16-phase Bayer cycles before reusing a static volume.
// Moving cameras and advecting weather retain the original full-rate path.
export function settleCloudView(cloud,renderer,camera,{continuous=false}={}){
 const update=cloud.updateBefore.bind(cloud),reset=cloud.resetHistory.bind(cloud),size=new Vector2();
 let saved=null,settled=0,revision=0;const stats={updates:0,reused:0,settled:0};
 cloud.resetHistory=(...args)=>{revision++;return reset(...args);};
 cloud.updateBefore=frame=>{
  camera.updateMatrixWorld();renderer.getDrawingBufferSize(size);
  const key=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements,size.x,size.y,revision,cloud.coverage,cloud.resolutionScale,cloud.temporalUpscale,...cloud.localWeatherOffset.toArray(),...cloud.shapeOffset.toArray(),...cloud.shapeDetailOffset.toArray()];
  const moving=[cloud.localWeatherVelocity,cloud.shapeVelocity,cloud.shapeDetailVelocity].some(v=>v.lengthSq()>0);
  const same=saved&&key.every((v,i)=>v===saved[i]);
  if(!continuous&&!moving&&same&&settled>=32){stats.reused++;return;}
  if(!same||moving)settled=0;
  update(frame);saved=key;settled++;stats.updates++;stats.settled=settled;
 };
 return stats;
}
