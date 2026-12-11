import {Vector2} from 'three/webgpu';
import {createFjordSpectrum} from '../../../src/scenery/water/LabWaveField.js';
import {spectrumVariance,SHORT_SPECTRUM} from './spectral-glitter.js';
import {VIDEO_WATER_TUNING} from './video-water.js';

export function longSpectrumVariance(){
 const tuning=VIDEO_WATER_TUNING;
 const fields=[{domain:16,seed:7139,gain:tuning.fine*.95},{domain:60,seed:8070,gain:tuning.coarse*1.30*.95}];
 return fields.reduce((sum,f)=>{const data=createFjordSpectrum(128,f.domain,f.seed,tuning),v=spectrumVariance(data,128,f.domain).full;return sum.map((n,i)=>n+v[i]*f.gain*f.gain);},[0,0]);
}
const longVariance=longSpectrumVariance();
export function applySunFacets(shader,strength,short){
 shader.uniforms.fjordGlitterStrength=strength;
 shader.uniforms.sunShortField={value:short.texture};
 shader.uniforms.sunShortVariance={value:new Vector2(...short.variance)};
 shader.uniforms.sunShortTemporalLost={value:new Vector2(...short.temporalLost)};
 shader.uniforms.sunLongVariance={value:new Vector2(...longVariance)};
 shader.fragmentShader=`uniform sampler2D sunShortField;uniform vec2 sunShortVariance,sunShortTemporalLost,sunLongVariance;\n`+shader.fragmentShader;
 const anchor='portSunGain=rwClusterGain;';
 if(!shader.fragmentShader.includes(anchor))throw Error('Spectral solar shader anchor missing');
 shader.fragmentShader=shader.fragmentShader.replace(anchor,`
 // Identical coordinates, phase and seeds to the water's existing FFT fields.
 vec2 solarUvA=rwP/rwDomain,solarUvB=rwP/rwDomainB+vec2(.37,.13);
 vec4 solarA=textureGrad(rwSpectrum,solarUvA,dFdx(solarUvA),dFdy(solarUvA));
 vec4 solarB=textureGrad(rwSpectrumB,solarUvB,dFdx(solarUvB),dFdy(solarUvB));
 float solarWind=sqrt(clamp(rwWind/.21,0.,2.));
 vec2 solarGains=vec2(we_fine*.95,we_coarse*1.30*.95)*solarWind;
 // Existing RGB moments are unchanged; alpha now carries XX-YY.
 vec2 solarLostA=max(vec2(0.),.5*vec2(solarA.z+solarA.w,solarA.z-solarA.w)-solarA.xy*solarA.xy);
 vec2 solarLostB=max(vec2(0.),.5*vec2(solarB.z+solarB.w,solarB.z-solarB.w)-solarB.xy*solarB.xy);
 portSunLong=vec4(solarA.xy*solarGains.x+solarB.xy*solarGains.y,solarLostA*solarGains.x*solarGains.x+solarLostB*solarGains.y*solarGains.y);
 portSunLongVariance=sunLongVariance*solarWind*solarWind;
 vec2 solarShortUv=rwP/${SHORT_SPECTRUM.domainM};
 vec4 solarShort=textureGrad(sunShortField,solarShortUv,dFdx(solarShortUv),dFdy(solarShortUv));
 portSunShort=vec4(solarShort.xy,max(vec2(0.),solarShort.zw-solarShort.xy*solarShort.xy)+sunShortTemporalLost);
 portSunGain=1.;`);
}
