// Optional simulator-only coupling. Without the callback, the established
// Molde experiment builds the same weather expression as before.
export function portSimulatorClouds(code,id){
 const filename=id.split('?')[0];if(!filename.includes('/fork-src/webgpu/'))return;
 if(filename.endsWith('/common.ts')){
  const signature="(uv: Node<'vec2'>, height: Node<'float'>, mipLevel: Node<'float'>) => {";
  if(!code.includes(signature))throw Error('Simulator weather sampler signature changed');
  code=code.replace(signature,"(uv: Node<'vec2'>, height: Node<'float'>, mipLevel: Node<'float'>, position: Node<'vec3'>) => {");
  const factor='const factor = mix(vec4(coverage),flightCoverage,flight).mul(heightScale).oneMinus().toConst()';
  if(!code.includes(factor))throw Error('Simulator regional coverage anchor changed');
  code=code.replace(factor,`const regionalCoverage=mix(vec4(coverage),flightCoverage,flight)
      const adjustWeather=(parameterUniforms as any).flightSoaringWeather
      const adjustedCoverage=adjustWeather ? adjustWeather(regionalCoverage,position) : regionalCoverage
      const factor=adjustedCoverage.mul(heightScale).oneMinus().toConst()`);
  return code;
 }
 if(filename.endsWith('/marchClouds.ts')||filename.endsWith('/marchBSM.ts'))return code.replaceAll('sampleWeather(uv, height, mipLevel)','sampleWeather(uv, height, mipLevel, position)');
}
