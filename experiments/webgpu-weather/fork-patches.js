// Test-server transforms only. The installed MIT-licensed fork is never edited.
// Source anchors are checked so a dependency upgrade cannot silently drop a fix.
export function patchForkSource(code,id){
 id=id.split('?')[0];
 if(!id.includes('/fork-src/webgpu/'))return;
 const replace=(from,to)=>{if(!code.includes(from))throw new Error(`Weather lab patch no longer matches ${id}`);code=code.replace(from,to);};
 if(id.endsWith('/common.ts')){
  // Rationalize sqrt(A - sqrt(B)/2): the original subtraction loses
  // metre-scale globe UVs near this tangent frame's origin on WebGPU.
  replace(`    sqrt(
      add(1.5, m2.x)
        .sub(m2.y)
        .sub(sqrt(m2.x.mul(-24).add(q2)).mul(0.5))
    ).mul(m.x.greaterThan(0).select(1, -1))`, `    m.x.mul(sqrt(div(6,add(1.5,m2.x).sub(m2.y).add(sqrt(m2.x.mul(-24).add(q2)).mul(0.5)))))`);

  replace('  add,','  sin,\n  float,\n  add,');
  replace("  return FnVar(\n    (uv: Node<'vec2'>, height: Node<'float'>, mipLevel: Node<'float'>) => {",`  const flight = (parameterUniforms as any).flightWeather ?? float(0)
  const flightCoverage = (parameterUniforms as any).flightCoverage ?? vec4(coverage)
  const regionHash = (p: Node<'vec2'>) => {
    const q=vec3(p.x,p.y,p.x).mul(0.1031).fract().toVar()
    q.addAssign(dot(q,q.yzx.add(33.33)))
    return q.x.add(q.y).mul(q.z).fract()
  }
  const regionNoise = (p: Node<'vec2'>) => {
    const i=p.floor(),f=p.fract(),u=f.mul(f).mul(float(3).sub(f.mul(2)))
    return mix(mix(regionHash(i),regionHash(i.add(vec2(1,0))),u.x),mix(regionHash(i.add(vec2(0,1))),regionHash(i.add(vec2(1,1))),u.x),u.y)
  }
  const distributed = (p: Node<'vec2'>) => p.add(vec2(
    sin(dot(p,vec2(8.3,5.7)).add(1.3)).add(sin(dot(p,vec2(-13.1,9.2)).add(4.1)).mul(0.5)),
    sin(dot(p,vec2(-6.4,10.7)).add(2.8)).add(sin(dot(p,vec2(11.8,7.3)).add(0.6)).mul(0.5))
  ).mul(0.035).mul(flight))
  return FnVar(
    (uv: Node<'vec2'>, height: Node<'float'>, mipLevel: Node<'float'>) => {`);
  replace('.sample(uv.mul(localWeatherRepeat).add(localWeatherOffset))','.sample(distributed(uv.mul(localWeatherRepeat).add(localWeatherOffset)))');
  replace('      const heightScale = shapeAlteringFunction(',`      const region = regionNoise(uv.mul(localWeatherRepeat).add(localWeatherOffset).mul(3).add(vec2(17.3,41.7)))
      const envelope = mix(0.55,1.15,region.smoothstep(0.15,0.85))
      localWeather.rg.assign(localWeather.rg.mul(mix(1,envelope,flight)).clamp())
      const heightScale = shapeAlteringFunction(`);
  replace('const factor = coverage.mul(heightScale).oneMinus().toConst()','const factor = mix(vec4(coverage),flightCoverage,flight).mul(heightScale).oneMinus().toConst()');
  replace('.level(mipLevel)[channels]', '.level(mix(mipLevel,0,flight))[channels]');
  replace('  const { shapeTexture, shapeDetailTexture, turbulenceTexture } = textures',`  const flight = (parameterUniforms as any).flightWeather ?? float(0)
  const { shapeTexture, shapeDetailTexture, turbulenceTexture } = textures`);
  replace('mipLevel.mul(0.5).add(jitter.sub(0.5).mul(0.5)).lessThan(0.5)', 'flight.greaterThan(0.5).select(mipLevel.lessThan(1.25),mipLevel.mul(0.5).add(jitter.sub(0.5).mul(0.5)).lessThan(0.5))');
  replace('remapClamp(density.mul(2), modifier.mul(0.5), vec4(1))','mix(density,remapClamp(density.mul(2), modifier.mul(0.5), vec4(1)),mix(1,float(1).sub(mipLevel.smoothstep(0.65,1.25)),flight))');
  return code;
 }
 if(id.endsWith('/CloudsNode.ts')){
  replace('  resolutionScale: number = defaults.resolutionScale','  renderSize: Vector2 | null = null\n  resolutionScale: number = defaults.resolutionScale');
  replace('const size = renderer.getDrawingBufferSize(sizeScratch)','const size = this.renderSize ?? renderer.getDrawingBufferSize(sizeScratch)');
  return code;
 }
 if(id.endsWith('/CloudsMarchNode.ts')){
  replace('const dy = ((offset.y - 0.5) / resolution.value.y) * 4','const dy = -((offset.y - 0.5) / resolution.value.y) * 4');
  // Projection Y is up, while the scene-depth texture uses top-left UVs.
  replace('.add(this.temporalJitter)', '.add(vec2(this.temporalJitter.x, this.temporalJitter.y.negate()))');
  replace('      let outputColor =',`      const flight=(this.parameterUniforms as any).flightWeather
      if(flight != null){
        const horizon=(this.parameterUniforms as any).flightHorizon
        const optical=frontDepth.mul(1.7/95000)
        const blend=frontDepth.smoothstep(2000,8000).mul(optical.mul(optical).negate().exp().oneMinus()).mul(flight)
        color.rgb.assign(mix(color.rgb,horizon.mul(color.a).mul(0.1),blend.clamp()))
      }
      let outputColor =`);
  return code;
 }
 if(id.endsWith('/CloudsResolveNode.ts')){
  replace('  private clearHistory(renderer: Renderer): void {', '  private clearHistory(renderer: Renderer): void {\n    const clearAlpha=renderer.getClearAlpha()\n    renderer.setClearAlpha(0)');
  replace('    this.needsClearHistory = false', '    renderer.setClearAlpha(clearAlpha)\n    this.needsClearHistory = false');
  replace('  readonly frame: UniformNode<number>', `  readonly stabilityEnabled = uniform(true, 'bool').setName('cloudStabilityEnabled')
  readonly historyAge = uniform(0, 'int').setName('cloudHistoryAge')
  readonly frame: UniformNode<number>`);
  replace('    this.needsClearHistory = false', '    this.historyAge.value = 0\n    this.needsClearHistory = false');
  replace('    this.swapBuffers()', '    this.swapBuffers()\n    this.historyAge.value = Math.min(this.historyAge.value + 1, 16)');
  replace(`          outputColor.assign(currentColor)
          outputShadowLength.assign(currentShadowLength.r)
        }).Else`, `          outputColor.assign(currentColor)
          outputShadowLength.assign(currentShadowLength.r)
          // Reuse history only after the first complete Bayer cycle. Fresh
          // samples retain detail, but no longer flash at full noise amplitude.
          const velocity = getClosestFragment(lowResCoord).gb.toConst()
          const prevUv = screenUV.sub(velocity).toConst()
          If(this.stabilityEnabled.and(this.historyAge.greaterThanEqual(16))
            .and(prevUv.greaterThanEqual(vec2(0)).all())
            .and(prevUv.lessThanEqual(vec2(1)).all()), () => {
            const historyColor = this.historyColorNode.sample(prevUv).toConst()
            const clippedHistory = varianceClippingUv(
              this.colorNode, screenUV, float(1).div(vec2(textureSize(this.colorNode))),
              currentColor, historyColor, this.varianceGamma
            ).toConst()
            const motionPixels = velocity.div(this.texelSize).length().toConst()
            const motionWeight = motionPixels.smoothstep(1, 6).toConst()
            const reactive = currentColor.a.sub(historyColor.a).abs().smoothstep(0.12, 0.35).toConst()
            const currentWeight = mix(0.3, 1, motionWeight.max(reactive)).toConst()
            outputColor.assign(mix(clippedHistory, currentColor, currentWeight))
          })
        }).Else`);
  return code;
 }
 if(id.endsWith('/marchClouds.ts')){
  // Match flight-atmosphere.js: apply powder to direct light, preserving sky fill.
  const old=`          if (options.powder) {
            radiance.mulAssign(
              powderScale
                .mul(exp(media.get('extinction').negate().mul(powderExponent)))
                .oneMinus()
            )
          }`;
  replace(old,'');
  replace('          if (options.groundBounce) {',`          if (options.powder) {
            const backlit = remapClamp(cosTheta, 0.35, 0.95).smoothstep(0, 1)
            radiance.mulAssign(
              powderScale.mul(float(1).sub(backlit.mul(0.8)))
                .mul(exp(media.get('extinction').negate().mul(powderExponent)))
                .oneMinus()
            )
          }
          if (options.groundBounce) {`);
  return code;
 }
}
