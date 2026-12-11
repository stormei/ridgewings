import {sharedUniformGroup} from 'three/tsl';
export function createPortUniformGroup(materialId,stableNames=false){
 // Each material retains its own group object and uniforms. Stable spelling
 // lets identical shader sources reuse native programs and pipelines.
 return sharedUniformGroup(stableNames?'portedMaterial':'portedMaterial'+materialId,1,'render');
}
