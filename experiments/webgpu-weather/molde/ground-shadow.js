import {SITE} from './geography.js';
import * as T from 'three/webgpu';
import {createAircraftGroundShadow,groundShadowSettings} from '../../../src/aircraft/aircraft-ground-shadow.js';
export function createMoldeGroundShadow(scene,arcus,geo,weather,port){
 const copies=createAircraftGroundShadow(scene,arcus.model),sun=weather.worldSun;
 let group;scene.traverse(o=>{if(o.name==='AIRCRAFT_GROUND_SHADOW')group=o;});if(group)port.convert(group);
 sun.castShadow=true;sun.shadow.autoUpdate=false;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.near=100;sun.shadow.camera.far=10000;
 return {update(cover){sun.shadow.needsUpdate=true;const p=arcus.model.position,settings=groundShadowSettings(p,weather.sunDirection,(x,z)=>geo.height(x,z)-SITE.elevationM),c=sun.shadow.camera;copies.update(settings.strength>.001);sun.shadow.intensity=settings.strength;Object.assign(c,{left:-settings.extent,right:settings.extent,top:settings.extent,bottom:-settings.extent});sun.shadow.radius=settings.radius??1.5;sun.shadow.normalBias=.035;sun.shadow.bias=-.000005;
  const ground=geo.height(p.x,p.z)-SITE.elevationM;if(Number.isFinite(ground)&&p.y-ground>120){const blend=T.MathUtils.smoothstep(p.y-ground,120,240),extent=T.MathUtils.lerp(settings.extent,550,blend);Object.assign(c,{left:-extent,right:extent,top:extent,bottom:-extent});sun.target.position.set(p.x,T.MathUtils.lerp(p.y,ground,blend),p.z);const texel=extent*2/sun.shadow.mapSize.x;sun.target.position.x=Math.round(sun.target.position.x/texel)*texel;sun.target.position.z=Math.round(sun.target.position.z/texel)*texel;sun.position.copy(sun.target.position).addScaledVector(weather.sunDirection,6000);sun.shadow.intensity=T.MathUtils.lerp(settings.strength,.48*(1-cover*.55)*T.MathUtils.smoothstep(weather.sunDirection.y,.035,.16),blend);sun.shadow.radius=T.MathUtils.lerp(settings.radius??1.5,2,blend);sun.shadow.normalBias=T.MathUtils.lerp(.035,.12,blend);}
  c.updateProjectionMatrix();},dispose:()=>copies.dispose()};
}
