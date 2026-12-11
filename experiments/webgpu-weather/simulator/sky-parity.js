import {Fn,If,vec2,vec3,vec4,uniform} from 'three/tsl';
import {getSplitIlluminance,getIndirectLuminanceToPoint} from '@takram/three-atmosphere/webgpu';
import * as T from 'three/webgpu';
import {compilePortProgram} from '../molde/shader-port.js';
import {directionalHorizonGLSL,skyPalette} from '../../../src/rendering/clouds/sky-colour.js';
import {solarRadianceGLSL} from '../../../src/rendering/clouds/sun-glare.js';

// Match installScatteringSky, the active WebGL sky after weather initialization.
// Cloud and sky use the same Bruneton atmosphere; only camera skies add a sun.
export function flightSky(radiance,direction,sun,{includeSun=true,look='webgl',controls=null}={}){
 const ground=Fn(builder=>{
  const c=builder.context.getAtmosphere(),camera=c.cameraPositionUnit.add(c.altitudeCorrectionUnit),ray=c.matrixWorldToECEF.mul(vec4(direction,0)).xyz.normalize(),radius=c.parametersNode.bottomRadius;
  const b=camera.dot(ray),discriminant=b.mul(b).sub(camera.dot(camera)).add(radius.mul(radius)),colour=vec3(radiance).toVar();
  If(b.lessThan(0).and(discriminant.greaterThanEqual(0)),()=>{
   const distance=b.negate().sub(discriminant.max(0).sqrt()),normal=camera.add(ray.mul(distance)).normalize();
   const illumination=getSplitIlluminance(camera,normal,c.sunDirectionECEF),transfer=getIndirectLuminanceToPoint(camera,normal.mul(radius),vec2(0),c.sunDirectionECEF);
   colour.assign(uniform(new T.Color(0x424935)).mul(1/Math.PI).mul(illumination.get('direct').add(illumination.get('indirect'))).mul(transfer.get('transmittance')).add(transfer.get('luminance')));
  });return colour;
 })();
 const height=Fn(builder=>{const c=builder.context.getAtmosphere();return c.cameraPositionUnit.add(c.altitudeCorrectionUnit).length().sub(c.parametersNode.bottomRadius).div(c.parametersNode.worldToUnit).max(0);})();
 // Small daylight LUT gain match, measured against the settled WebGL sky.
 // Keep the horizon endpoint and low-sun response unchanged.
 const bright=look==='video',palette=lookDaylight(sun,look).palette,uniforms={uSkyScale:{value:(10-.6*T.MathUtils.smoothstep(sun.y,.38,.7))*(bright?1.18:1)},uSun:{value:sun},uHorizon:{value:palette.horizon},uWarmHorizon:{value:palette.warm},uGolden:{value:palette.golden},d:{value:null},baseSky:{value:null},heightM:{value:null}};
 const code=`uniform vec3 uSun,uHorizon,uWarmHorizon,d,baseSky;uniform float uGolden,heightM,uSkyScale;vec3 flightSky(){vec3 sky=max(baseSky,vec3(0.))*uSkyScale;${directionalHorizonGLSL}float horizonBand=1.-smoothstep(.0,.085,abs(d.y));float aerosol=(1.-smoothstep(10.,100.,95.))*exp(-heightM/2400.);float lowSky=1.-smoothstep(.025,.42,abs(d.y));horizonBand+=aerosol*.65*lowSky*(1.-horizonBand);sky=mix(sky,horizon,horizonBand);${bright?`float coolHaze=(1.-smoothstep(.03,.30,abs(d.y)))*(1.-smoothstep(.92,.995,dot(d,uSun)))*exp(-heightM/7000.);sky=mix(sky,uHorizon,coolHaze*.28);`:''}${includeSun?(bright?solarRadianceGLSL.replace('solarDisk*32.','solarDisk*128.'):solarRadianceGLSL):''}return sky;}`;
 controls?.push(nextPalette=>{const p=nextPalette??lookDaylight(sun,look).palette;uniforms.uHorizon.value.copy(p.horizon);uniforms.uWarmHorizon.value.copy(p.warm);uniforms.uGolden.value=p.golden;uniforms.uSkyScale.value=(10-.6*T.MathUtils.smoothstep(sun.y,.38,.7))*(bright?1.18:1);});
 return compilePortProgram(code,uniforms,{d:direction,baseSky:ground,heightM:height}).flightSky();
}

// Same scene-referred daylight response as environment.js setTimeOfDay.
export function referenceDaylight(sun){
 const palette=skyPalette(sun.y),{daylight,highSun}=palette;
 return {palette,sunColour:new T.Color(0xffa15f).lerp(new T.Color(0xfff9ec),highSun),sunIntensity:daylight*(.38+1.52*Math.sqrt(highSun)),skyIntensity:.3+.48*daylight,ambientIntensity:.035+.02*daylight,fillIntensity:.06+.06*daylight,environmentIntensity:.17+.19*daylight,exposure:1.035+.055*(1-highSun)};
}


// Visual reference look; keep the WebGL match available for exact A/B checks.
export function selectedDaylightLook(search=''){
 const params=new URLSearchParams(search);
 return params.get('look')==='webgl'?'webgl':params.get('look')==='video'||params.get('water')==='video'?'video':'webgl';
}
export function lookDaylight(sun,look='webgl'){
 const daylight=referenceDaylight(sun);
 if(look!=='video')return daylight;
 daylight.palette.horizon.lerp(new T.Color(0x7eb8ef),.85);
 daylight.palette.warm.lerp(new T.Color(0xffe5c0),.44);
 daylight.sunColour.lerp(new T.Color(1,.97,.86),.4);
 daylight.sunIntensity*=1.55;daylight.skyIntensity*=1.26;
 daylight.fillIntensity*=1.26;daylight.environmentIntensity*=1.06;
 return daylight;
}
