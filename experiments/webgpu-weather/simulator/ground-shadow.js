import * as THREE from 'three/webgpu';
import {createAircraftGroundShadow,groundShadowSettings} from '../../../src/aircraft/aircraft-ground-shadow.js';
import {createAircraftBatches} from './aircraft-batches.js';
// Original aircraft/city/apron shadow-frustum policy, on the native light.
export function createGroundShadow(scene,foregroundObject,sunlight,sunDirection,location,camera,{batch=false}={}){
 const groundShadow=createAircraftGroundShadow(scene,foregroundObject),foregroundWorldPosition=new THREE.Vector3();
 scene.getObjectByName('AIRCRAFT_GROUND_SHADOW')?.traverse(object=>{if(object.isMesh)object.userData.webgpuShadowOnly=true;});
 const shadowRoot=scene.getObjectByName('AIRCRAFT_GROUND_SHADOW');let shadowBatches=null;
 if(batch&&shadowRoot){groundShadow.update(true);shadowBatches=createAircraftBatches(shadowRoot,{mirrored:true,dynamic:true});shadowBatches.batches.traverse(object=>{if(object.isMesh)object.userData.webgpuShadowOnly=true;});}
  function update(groundHeight,cloudCoverage){
    if(!foregroundObject||!groundShadow)return;
    foregroundObject.getWorldPosition(foregroundWorldPosition);
    const settings=groundShadowSettings(foregroundWorldPosition,sunDirection,groundHeight),c=sunlight.shadow.camera;
    groundShadow.update(settings.strength>.001);if(settings.strength>.001)shadowBatches?.update();sunlight.shadow.intensity=settings.strength;
    c.left=c.bottom=-settings.extent;c.right=c.top=settings.extent;c.updateProjectionMatrix();
    sunlight.shadow.radius=settings.radius??1.5;sunlight.shadow.normalBias=.035;sunlight.shadow.bias=-.000005;
    // Molde's buildings need a ground shadow footprint even when the glider
    // is high enough for its own small shadow to disappear. The old 28–44 m
    // aircraft-only frustum left almost the entire city unshadowed.
    // A club apron needs building and parked-aircraft shadows even while the
    // flying aircraft is distant. Keep this compact map around the facilities
    // when the viewer is on the ground or on a low approach at Bjorli.
    if(location.icao==='ENLB'&&Math.hypot(camera.position.x-245,camera.position.z-235)<1000){
      const floor=groundHeight(camera.position.x,camera.position.z);
      if(Number.isFinite(floor)&&floor!==null&&camera.position.y-floor<250){
        const extent=145;c.left=c.bottom=-extent;c.right=c.top=extent;c.updateProjectionMatrix();
        sunlight.target.position.set(245,0,235);sunlight.position.copy(sunlight.target.position).addScaledVector(sunDirection,6000);
        sunlight.shadow.intensity=.62*(1-cloudCoverage*.45)*THREE.MathUtils.smoothstep(sunDirection.y,.035,.16);
        sunlight.shadow.radius=1.8;sunlight.shadow.normalBias=.035;sunlight.shadow.bias=-.000005;
      }
    }
    if(location.icao==='ENML'){
      const ground=groundHeight(foregroundWorldPosition.x,foregroundWorldPosition.z);
      if(Number.isFinite(ground)&&ground!==null&&foregroundWorldPosition.y-ground>120){
        const blend=THREE.MathUtils.smoothstep(foregroundWorldPosition.y-ground,120,240);
        const extent=THREE.MathUtils.lerp(settings.extent,550,blend);c.left=c.bottom=-extent;c.right=c.top=extent;c.updateProjectionMatrix();
        sunlight.target.position.set(foregroundWorldPosition.x,THREE.MathUtils.lerp(foregroundWorldPosition.y,ground,blend),foregroundWorldPosition.z);
        // Snap to shadow texels to keep facades stable as the aircraft moves.
        const texel=extent*2/sunlight.shadow.mapSize.x;
        sunlight.target.position.x=Math.round(sunlight.target.position.x/texel)*texel;
        sunlight.target.position.z=Math.round(sunlight.target.position.z/texel)*texel;
        sunlight.position.copy(sunlight.target.position).addScaledVector(sunDirection,6000);
        sunlight.shadow.intensity=THREE.MathUtils.lerp(settings.strength,.48*(1-cloudCoverage*.55)*THREE.MathUtils.smoothstep(sunDirection.y,.035,.16),blend);
        sunlight.shadow.radius=THREE.MathUtils.lerp(settings.radius??1.5,2,blend);sunlight.shadow.normalBias=THREE.MathUtils.lerp(.035,.12,blend);
      }
    }
  }
 return {update,get report(){return shadowBatches?.report??null;},dispose(){shadowBatches?.dispose();groundShadow.dispose();}};
}
