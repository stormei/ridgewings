import {worldDirectionInView} from '../molde/sun-glitter.js';
import {Fn,vec4,uniform,positionWorld,mix,step} from 'three/tsl';
import {TERRAIN_CLOUD_SHADOW_STRENGTH} from '../../../src/scenery/terrain/terrain-lighting-trial.js';

// Consume the fork's Beer shadow map in the physical sun lobe. Ambient/hemi
// and environment light retain their paths, as in the production terrain trial.
export function applyCloudSurfaceShadows(weather,...scenes){
 const {atmosphere,cloud,sunDirection}=weather;
 const attenuation=Fn(builder=>cloud.getSunTransmittanceNode(atmosphere.matrixWorldToECEF.mul(vec4(positionWorld,1)).xyz,builder))();
 const transmission=mix(1,attenuation,TERRAIN_CLOUD_SHADOW_STRENGTH),sunView=worldDirectionInView(uniform(sunDirection));
 const materials=new Set();for(const scene of scenes)scene.traverse(object=>{if(object.isMesh)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);});
 for(const material of materials){if(typeof material.setupLightingModel!=='function'||!material.lights||material.userData.webgpuCloudShadow)continue;const setup=material.setupLightingModel.bind(material);material.setupLightingModel=builder=>{const model=setup(builder),direct=model.direct.bind(model);model.direct=(data,b)=>direct({...data,lightColor:data.lightColor.mul(mix(1,transmission,step(.999,data.lightDirection.dot(sunView))))},b);return model;};material.userData.webgpuCloudShadow=true;material.needsUpdate=true;}
}
