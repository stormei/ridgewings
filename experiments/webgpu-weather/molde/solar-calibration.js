import * as T from 'three/webgpu';
import * as N from 'three/tsl';
import {getSplitScalarIlluminance} from '@takram/three-atmosphere/webgpu';
import {SUN_RADIUS} from './sun-physics.js';
export const SOLAR_PROJECTED_SOLID_ANGLE=Math.PI*Math.sin(SUN_RADIUS)**2;
export const luminance=rgb=>rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
export function calibrateSolar(reference,current,anchor=1.9){
 if(![...reference,...current,anchor].every(Number.isFinite)||luminance(reference)<=0||anchor<=0)throw Error('Invalid solar calibration');
 const sceneScale=anchor/luminance(reference),irradiance=current.map(v=>Math.max(0,v)*sceneScale);
 return {sceneScale,irradiance,diskRadiance:irradiance.map(v=>v/SOLAR_PROJECTED_SOLID_ANGLE),referenceIrradiance:reference,atmosphericIrradiance:current,anchorLuminance:anchor};
}
// Only startup uses readback: direct normal irradiance from the same LUT as
// the sky, at sea level. Camera motion and flight never trigger readbacks.
export async function measureSolarCalibration(renderer,directions,anchor){
 const direction=new T.Vector3(),material=new T.MeshBasicNodeMaterial();material.toneMapped=false;
 const direct=N.Fn(builder=>{const c=builder.context.getAtmosphere(),p=N.vec3(0,c.parametersNode.bottomRadius.add(c.parametersNode.worldToUnit.mul(3)),0);return getSplitScalarIlluminance(p,N.uniform(direction)).get('direct');})();
 material.fragmentNode=N.vec4(direct,1);const quad=new T.QuadMesh(material),target=new T.RenderTarget(1,1,{type:T.FloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),destination=renderer.getRenderTarget(),values=[];
 try{for(const d of directions){direction.copy(d);renderer.setRenderTarget(target);quad.render(renderer);const result=await renderer.readRenderTargetPixelsAsync(target,0,0,1,1);values.push(Array.from(result).slice(0,3));}}
 finally{renderer.setRenderTarget(destination);target.dispose();material.dispose();}
 return calibrateSolar(values[0],values[1],anchor);
}
export const calibratedSolarDiskGLSL=`
 float solarAngle=acos(clamp(dot(d,uSun),-1.,1.));
 float solarAA=max(fwidth(solarAngle),.00008);
 float solarDisk=1.-smoothstep(${SUN_RADIUS}-solarAA,${SUN_RADIUS}+solarAA,solarAngle);
 sky+=uSolarIrradiance*solarDisk/${SOLAR_PROJECTED_SOLID_ANGLE};
`;
