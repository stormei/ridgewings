import {Matrix4} from 'three/webgpu';
import {Fn,vec2,vec3,vec4,float,texture,reference,uniform,screenCoordinate,screenSize,interleavedGradientNoise,vogelDiskSample,positionLocal,normalWorldGeometry} from 'three/tsl';

// Compose model-to-shadow on the CPU, as the source eye-shadow adapter does.
// Keep millimetre cockpit contacts precise at Molde's kilometre coordinates,
// and offset using geometry normals before the fragment's finish/bump relief.
export const webglPcfFilter=Fn(({depthTexture,shadowCoord,shadow})=>{
 const matrix=uniform(new Matrix4()).onObjectUpdate(({object},node)=>node.value.multiplyMatrices(shadow.matrix,object.matrixWorld));
 const biasMatrix=reference('matrix','mat4',shadow),normalBias=reference('normalBias','float',shadow),bias=reference('bias','float',shadow);
 const projected=matrix.mul(vec4(positionLocal,1)).add(biasMatrix.mul(vec4(normalWorldGeometry.mul(normalBias),0))),coord=projected.xyz.div(projected.w);
 const matched=vec3(coord.x,coord.y.oneMinus(),coord.z.add(bias));
 const radius=reference('radius','float',shadow).div(reference('mapSize','vec2',shadow).x),pixel=vec2(screenCoordinate.x,screenSize.y.sub(screenCoordinate.y)),phi=interleavedGradientNoise(pixel).mul(Math.PI*2);
 let result=float(0);for(let i=0;i<5;i++){const offset=vogelDiskSample(i,5,phi).mul(radius).mul(vec2(1,-1));result=result.add(texture(depthTexture,matched.xy.add(offset)).compare(matched.z));}return result.mul(.2);
});
export function matchForegroundShadows(scene,sun){sun.shadow.filterNode=webglPcfFilter;}
