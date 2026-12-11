import {ShaderChunk} from 'three';

// The canopy is drawn after the composited sky/clouds and cockpit. Three's
// isolated layer cannot capture that background itself. Only redirect its
// transmission sampler; retain the authored physical material and all maps.
export function bindAuthoredTransmission(material,texture,size,opaqueDepth=null){
 const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.authoredTransmissionMap={value:texture};
  shader.uniforms.authoredTransmissionSize={value:size};
  const chunk=ShaderChunk.transmission_pars_fragment
   .replaceAll('transmissionSamplerMap','authoredTransmissionMap')
   .replaceAll('transmissionSamplerSize','authoredTransmissionSize')
   // The composite has no mip chain. Keep refraction at its full resolution.
   .replace('textureBicubic( authoredTransmissionMap, fragCoord.xy, lod )','bicubic( authoredTransmissionMap, fragCoord.xy, vec4( 1.0 / authoredTransmissionSize, authoredTransmissionSize ), 0.0 )');
  if(opaqueDepth){
   shader.uniforms.authoredOpaqueDepth={value:opaqueDepth};
   shader.fragmentShader='uniform sampler2D authoredOpaqueDepth;\n'+shader.fragmentShader.replace(
    '#include <transmission_fragment>',
    // Aircraft acrylic is a thin sheet. Project the ray from eye space so
    // kilometre-scale flight coordinates never enter the sub-metre calculation.
    `if(gl_FragCoord.z > texture2D(authoredOpaqueDepth,gl_FragCoord.xy/authoredTransmissionSize).r + 0.000002) discard;
     ${ShaderChunk.transmission_fragment
       .replace('vec3 pos = vWorldPosition;', 'vec3 pos = -vViewPosition;')
       .replace('normalize( cameraPosition - pos )', 'normalize( vViewPosition )')
       .replace('transformNormalByInverseViewMatrix( normal, viewMatrix )', 'normal')
       .replace('pos, modelMatrix, viewMatrix, projectionMatrix', 'pos, modelMatrix, mat4(1.0), projectionMatrix')}`
   );
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_pars_fragment>',chunk);
 };
 material.customProgramCacheKey=()=>`${cacheKey.call(material)}:authored-composite-depth-${Boolean(opaqueDepth)}`;
 material.needsUpdate=true;
 return ()=>{material.onBeforeCompile=previous;material.customProgramCacheKey=cacheKey;material.needsUpdate=true;};
}

// Aircraft with thin imported panes need opaque cockpit occlusion and eye-space
// refraction when the world is kilometres from the origin.
export function bindForegroundAuthoredTransmission(object,texture,size,opaqueDepth){
 const needsCockpitDepth=object.userData.as33Glass||object.userData.discus2cImported;
 return bindAuthoredTransmission(object.material,texture,size,needsCockpitDepth?opaqueDepth:null);
}
