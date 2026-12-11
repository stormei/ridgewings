import {Vector3} from 'three/webgpu';
let enabled=false,revision=0;
export function setRawLightCacheEnabled(value){enabled=!!value;revision++;}
export function rawLightCacheEnabled(){return enabled;}
// Several uniforms consume the same directional/ambient light snapshot.
// Preserve the original arithmetic and light order, refreshing for each pass.
export function createRawLightSnapshot(){
 const direction=Array.from({length:4},()=>new Vector3()),colour=Array.from({length:4},()=>new Vector3()),ambient=new Vector3(),scratch=new Vector3(),stats={scans:0,hits:0};let last=null;
 function update(frame){
  const {scene,camera,renderer,renderId,frameId}=frame,mask=camera.layers.mask;
  if(enabled&&Number.isFinite(renderId)&&Number.isFinite(frameId)&&last?.scene===scene&&last.camera===camera&&last.renderer===renderer&&last.renderId===renderId&&last.frameId===frameId&&last.mask===mask&&last.revision===revision){stats.hits++;return ambient;}
  last={scene,camera,renderer,renderId,frameId,mask,revision};stats.scans++;let i=0;ambient.set(0,0,0);
  scene.traverseVisible(light=>{if(!light.isLight||!light.layers.test(camera.layers))return;if(light.isDirectionalLight&&i<4){direction[i].setFromMatrixPosition(light.matrixWorld).sub(scratch.setFromMatrixPosition(light.target.matrixWorld)).transformDirection(camera.matrixWorldInverse);colour[i].set(light.color.r,light.color.g,light.color.b).multiplyScalar(light.intensity);i++;}else if(light.isAmbientLight)ambient.addScaledVector(scratch.set(light.color.r,light.color.g,light.color.b),light.intensity);});
  for(;i<4;i++)colour[i].set(0,0,0);return ambient;
 }
 return {direction,colour,ambient,update,stats};
}
