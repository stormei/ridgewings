import * as T from 'three/webgpu';
export {TERRAIN_CLOUD_SHADOW_STRENGTH} from '../../../src/scenery/terrain/terrain-lighting-trial.js';
// Native Beer shadows are installed in each physical light model by
// cloud-surface-shadow.js. Keep the original terrain balance controls here;
// expanding WebGL's entire light loop would count that lighting twice.
export function createTerrainLightingTrial(camera){
 const uniforms={groundShadowReady:{value:0},groundShadowEnabled:{value:1},groundBalanceEnabled:{value:0},groundMainCamera:{value:new T.Vector3()}};
 return {uniforms,sync(){camera.getWorldPosition(uniforms.groundMainCamera.value);},apply(shader){
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader='uniform float groundBalanceEnabled;uniform vec3 groundMainCamera;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   float groundBalance=groundBalanceEnabled*float(distance(cameraPosition,groundMainCamera)<.1);
   reflectedLight.indirectDiffuse*=mix(1.,.82,groundBalance);
   totalEmissiveRadiance*=mix(1.,.35,groundBalance);
  `);
 },dispose(){}};
}
