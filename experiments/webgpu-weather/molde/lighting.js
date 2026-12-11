import {webglPcfFilter} from './shadow-parity.js';
import {aircraftWeather} from '../../../src/aircraft/aircraft-weather.js';
import * as T from 'three/webgpu';
import {cockpitLightingProfile} from '../../../src/rendering/cockpit/cockpit-lighting-trial.js';
import {arcusCockpitLighting,arcusSkyDirection} from '../../../src/aircraft/arcus/arcus-s-lighting.js';
import {exteriorSkyDirection} from '../../../src/aircraft/aircraft-lighting.js';

export function createArcusLighting(scene,sun,sunDirection){
 sun.userData.foregroundShadowLight=true;sun.shadow.filterNode=webglPcfFilter;
 const fill=new T.DirectionalLight(0xe6f4fb,.085),bounce=new T.DirectionalLight(0xb9b39d,.03),ambient=new T.HemisphereLight(0xc6dce6,0x615d52,.043),diffuse=new T.AmbientLight(0xd9ddd8,0),sky=new T.DirectionalLight(0xd7e8ed,0),canopyBounce=new T.PointLight(0xd7e8ed,0,3,2);
 scene.add(fill,fill.target,bounce,bounce.target,ambient,diffuse,sky,sky.target,canopyBounce);
 const worldUp=new T.Vector3(0,1,0),direction=new T.Vector3(),eye=new T.Vector3();let lastMode=null,lastTime=null,direct=1,diffuseScale=1;
 return {lights:[fill,bounce,sun,ambient,diffuse,sky,canopyBounce],update(arcus,camera,view,weather){const cockpit=view==='front'||view==='rear',profile=arcusCockpitLighting(cockpit,cockpitLightingProfile(cockpit,true,true)),origin=arcus.model.position;
  fill.intensity=profile.fill;bounce.intensity=profile.bounce;ambient.intensity=profile.ambient;diffuse.intensity=profile.diffuse;sky.intensity=profile.sky;canopyBounce.intensity=profile.canopyBounce??0;
  if(weather){const time=performance.now(),response=1-Math.exp(-Math.min(.1,lastTime===null?0:(time-lastTime)/1000)/.7);lastTime=time;const value=aircraftWeather({cover:weather.cover,highCover:0,midCover:0,base:1200,depth:950,altitude:origin.y,sunHeight:sunDirection.y});direct+=(value.direct-direct)*response;diffuseScale+=(value.diffuse-diffuseScale)*response;for(const l of [fill,ambient,diffuse,sky,canopyBounce])l.intensity*=diffuseScale;for(const l of [fill,ambient,sky,canopyBounce])l.color.copy(weather.skyLightColor);sun.color.copy(weather.sunColor);sun.intensity=weather.clearSunIntensity*direct;if(arcus.canopy){arcus.canopy.interior.uniforms.uDirectSun.value=direct*Math.min(1,weather.clearSunIntensity/1.9);}}
  ambient.color.setHex(cockpit?0xd8e2e1:0xc6dce6);ambient.groundColor.setHex(cockpit?0x746e62:0x615d52);if(weather)ambient.color.copy(weather.skyLightColor);
  if(cockpit)fill.position.copy(camera.position);else fill.position.copy(origin).addScaledVector(exteriorSkyDirection(direction,worldUp,sunDirection),12);fill.target.position.copy(origin);bounce.position.copy(origin).addScaledVector(worldUp,-12);bounce.target.position.copy(origin);
  arcus.eye(view==='rear'?1:0,eye);arcusSkyDirection(direction,worldUp,arcus.model.quaternion);sky.position.copy(eye).addScaledVector(direction,8);sky.target.position.copy(eye);
  canopyBounce.position.set(-.42,.3,.15).applyQuaternion(arcus.model.quaternion).add(eye);
  sun.position.copy(cockpit?eye:origin).addScaledVector(sunDirection,36);sun.target.position.copy(cockpit?eye:origin);
  if(lastMode!==cockpit){const c=sun.shadow.camera,h=cockpit?1.1:11,v=cockpit?1.05:11;Object.assign(c,{left:-h,right:h,top:v,bottom:-v,near:.5,far:80});c.updateProjectionMatrix();sun.shadow.normalBias=cockpit?.00065:.024;sun.shadow.bias=cockpit?-.00004:-.00012;sun.shadow.radius=cockpit?1.6:3.2;sun.shadow.intensity=.95;lastMode=cockpit;}
 }};
}
