// Preserve the production sun-facet arithmetic while native physical lighting
// evaluates the two GGX lobes. No Three GLSL lighting chunk reaches the renderer.
export function gpuSunSpecularChunk(chunk){
 const start=chunk.indexOf('vec2 rwGlintQ='),end=chunk.indexOf('reflectedLight.directSpecular=rwBefore+(reflectedLight.directSpecular-rwBefore)*rwClusterGain;');
 if(start<0||end<0)throw Error('Production water sun shader changed');
 let body=chunk.slice(start,end);
 body=body.replace(/PhysicalMaterial rwGlintMaterial=material;/,'')
  .replace('rwGlintMaterial.roughness=','portSunRoughness=')
  .replace(/ReflectedLight rwGlintLight=[^;]+;/,'')
  .replace(/RE_Direct\([^;]+;/,'')
  .replace(/reflectedLight.directSpecular=rwBefore\+mix\([^;]+;/,'');
 return `#include <lights_fragment_begin>\n${body}\nportSunNormal=rwGlintNormal;portSunWeight=rwGlintWeight;portSunGain=rwClusterGain;`;
}
