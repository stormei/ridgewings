import * as N from 'three/tsl';
import {SOLAR_SLOPE_VARIANCE,sunSlopeVariance} from './sun-physics.js';
export {sunSlopeVariance};
export const worldDirectionInView=direction=>N.cameraViewMatrix.transformDirection(direction);
const lambda=N.Fn(([cosine,variance])=>{
 const c=cosine.clamp(.001,1),a=c.div(N.float(1).sub(c.mul(c)).mul(variance).mul(2).max(1e-12).sqrt());
 const e=a.mul(a).negate().exp(),erfc=e.mul(2).div(a.mul(2.319).add(N.float(4).add(a.mul(a).mul(1.52)).sqrt()));
 return e.sub(a.mul(Math.sqrt(Math.PI)).mul(erfc)).div(a.mul(2*Math.sqrt(Math.PI))).max(0);
});
const distribution=(x,y,vx,vy,noH)=>x.mul(x).div(vx).add(y.mul(y).div(vy)).mul(-.5).exp().div(vx.mul(vy).sqrt().mul(2*Math.PI).mul(noH.pow(4)));
// Spectrum means and unresolved second moments are from the same moving FFT
// textures as the water. No independent random orientation map is involved.
export const waterSunGlitter=N.Fn(([light,lightColour,waterNormal,windAxis,windSpeed,detailStrength,crestNormal,longWave,shortWave,longVariance,shortVariance,crestVariance])=>{
 const view=N.positionViewDirection,half=light.add(view).normalize(),flat=N.normalViewGeometry;
 const tangent=worldDirectionInView(N.vec3(windAxis.x,0,windAxis.y));
 const flatAcross=tangent.cross(flat).normalize(),flatAlong=flat.cross(flatAcross).normalize();
 const noH=flat.dot(half).max(.001),noV=flat.dot(view).max(.001),noL=flat.dot(light).max(0);
 const speed=windSpeed.max(.2),total=N.vec2(speed.mul(.00316),speed.mul(.00192).add(.003));
 const broadVariance=total.add(SOLAR_SLOPE_VARIANCE),slope=N.vec2(half.dot(flatAlong),half.dot(flatAcross)).div(noH);
 const broad=distribution(slope.x,slope.y,broadVariance.x,broadVariance.y,noH);
 const remaining=total.sub(longVariance).sub(crestVariance).max(0);
 const active=N.smoothstep(.05,.5,windSpeed);
 const gains=remaining.mul(.8).div(shortVariance.max(1e-8));
 const gain2=N.min(gains.x,gains.y).max(0).mul(active.mul(active)),gain=gain2.sqrt();
 const mean=longWave.xy.add(shortWave.xy.mul(gain));
 const residual=total.sub(longVariance).sub(crestVariance).sub(shortVariance.mul(gain2)).add(longWave.zw).add(shortWave.zw.mul(gain2)).add(SOLAR_SLOPE_VARIANCE).max(SOLAR_SLOPE_VARIANCE);
 const detailNoH=crestNormal.dot(half).max(.001),across=tangent.cross(crestNormal).normalize(),along=crestNormal.cross(across).normalize();
 // FFT values are height gradients; the reflecting normal carries their negative.
 const target=N.vec2(half.dot(along),half.dot(across)).div(detailNoH).negate().sub(mean);
 const detailed=distribution(target.x,target.y,residual.x,residual.y,detailNoH);
 // Matched Gaussian Smith masking/shadowing, using wind-directional variance.
 const vX=view.dot(flatAlong),vY=view.dot(flatAcross),lX=light.dot(flatAlong),lY=light.dot(flatAcross);
 const varianceV=total.x.mul(vX.mul(vX)).add(total.y.mul(vY.mul(vY))).div(vX.mul(vX).add(vY.mul(vY)).max(1e-8));
 const varianceL=total.x.mul(lX.mul(lX)).add(total.y.mul(lY.mul(lY))).div(lX.mul(lX).add(lY.mul(lY)).max(1e-8));
 const masking=N.float(1).div(N.float(1).add(lambda(noV,varianceV)).add(lambda(noL.max(.001),varianceL)));
 const fresnel=N.float(.02037).add(N.float(.97963).mul(N.float(1).sub(view.dot(half).clamp()).pow(5)));
 const response=N.mix(broad,detailed,detailStrength).mul(fresnel).mul(masking).div(noV.mul(4));
 return lightColour.mul(response).mul(N.step(.0001,noL));
});
