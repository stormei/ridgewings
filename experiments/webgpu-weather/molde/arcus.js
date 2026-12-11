import {bakeArcusAsiReflection} from '../../../src/aircraft/arcus/arcus-asi-reflection.js';
import {bakePanelReflection,bindPanelReflection} from '../../../src/rendering/cockpit/cockpit-panel-reflection.js';
import {arcusPanelReflectionOptions} from '../../../src/aircraft/arcus/arcus-panel-reflection.js';
import {reflectionRenderer} from './reflection-adapter.js';
import {bindArcusCanopy} from '../../../src/aircraft/arcus/arcus-s-canopy.js';
import {loadArcusCrewFace} from '../../../src/aircraft/arcus/arcus-crew-face.js';
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadArcus} from '../../../src/aircraft/arcus/arcus-s-aircraft.js';
import {loadArcusCockpitAssets} from '../../../src/aircraft/arcus/arcus-cockpit-assets.js';
import {loadArcusSurfaceTextures} from '../../../src/aircraft/arcus/arcus-surface-textures.js';
import {fitArcusCrew} from '../../../src/aircraft/arcus/arcus-crew.js';
export async function createArcusGpu(scene,port,weather){
 const loader=new GLTFLoader(),[cockpitAssets,exteriorSurface]=await Promise.all([loadArcusCockpitAssets(),loadArcusSurfaceTextures()]);
 const mask=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);mask.needsUpdate=true;const worldToAircraft=new T.Matrix3();let canopy;
 const aircraft=await loadArcus(loader,{anisotropy:8,cockpitAssets,exteriorSurface,reflection:weather.skyCube.texture,createCanopy:model=>{
  canopy=bindArcusCanopy(model,{mask,reflection:weather.skyCube.texture,worldToAircraft,transmission:weather.transmission});
  const setCockpit=canopy.setCockpit.bind(canopy),setOpen=canopy.setOpen.bind(canopy);
  canopy.setCockpit=value=>{setCockpit(value);for(const {mesh} of canopy.panes)mesh.material=port.material(mesh.material);};
  canopy.setOpen=value=>{setOpen(value);const gpu=port.cache.get(canopy.exterior);if(gpu){gpu.side=canopy.exterior.side;gpu.needsUpdate=true;}};
  port.material(canopy.interior);port.material(canopy.exterior);canopy.interior.uniforms.uCockpitDepthTrial.value=1;canopy.interior.userData.sunDirection.copy(weather.sunDirection);return canopy;
 }});
 // Create live display textures before porting: updates retain the same texture sources.
 aircraft.setFlightData({iasKph:107,altitudeM:650,varioMps:-.65,backupVarioMps:-.65,headingDeg:71,qnhHpa:1013,latitude:62.7456,longitude:7.2676});
 const eyes=[];for(let i=0;i<2;i++){aircraft.setSeat(i);eyes.push(aircraft.getPilotEye(new T.Vector3()));}aircraft.setSeat(0);
 const crewSource=await loader.loadAsync('/models/sailplane/ask21-crew.glb');
 const faceTexture=await loadArcusCrewFace();
 const crew=fitArcusCrew(crewSource.scene,eyes,{faceTexture,reflection:weather.skyCube.texture,getStickGrip:(...args)=>aircraft.getStickGrip(...args)});aircraft.model.add(crew.root);
 port.convert(aircraft.model);if(weather.transmission)for(const {mesh} of canopy.panes)mesh.layers.set(2);scene.add(aircraft.model);
 const pose=new T.Quaternion();let flexTime=0,activeSeat=0,nextPanel=0;const captures=[],panels=[];
 return {aircraft,crew,canopy,
  async prepareReflections(renderer,lights){const adapter=port.renderer?reflectionRenderer(renderer,port):renderer;for(let seat=0;seat<2;seat++){captures[seat]=await bakeArcusAsiReflection(adapter,aircraft.model,lights,{seat});panels[seat]=bakePanelReflection(adapter,aircraft.model,eyes[seat],lights,{...arcusPanelReflectionOptions(aircraft.model,seat),resolution:512});}bindPanelReflection(canopy.interior,panels[activeSeat]);},
  updateReflections(now,view){const cockpit=view==='front'||view==='rear';for(let seat=0;seat<2;seat++)captures[seat]?.setEnabled(cockpit&&seat===activeSeat);if(cockpit){captures[activeSeat]?.update(now);if(now>=nextPanel&&panels[activeSeat]){panels[activeSeat].update();nextPanel=now+1000/12;}}},
  model:aircraft.model,eyes,
  pose(sample,dt,controls){
   aircraft.model.position.set(sample.x,sample.y,sample.z);pose.setFromEuler(new T.Euler(-sample.pitch,Math.PI-sample.heading,sample.bank,'YXZ'));aircraft.model.quaternion.copy(pose);aircraft.model.updateMatrixWorld(true);worldToAircraft.setFromMatrix4(aircraft.model.matrixWorld).invert();
   aircraft.update({aileron:controls.roll,elevator:controls.pitch,rudder:controls.rudder,gear:controls.gear,airbrake:controls.airbrake,flaps:controls.flaps,canopy:controls.canopy},dt);
   flexTime+=dt;if(flexTime>1/30){aircraft.updateFlex(sample.load,flexTime);flexTime=0;}
   aircraft.setFlightData({iasKph:sample.ias*1.852,altitudeM:sample.y+3,varioMps:sample.climb,backupVarioMps:sample.climb,headingDeg:sample.heading*180/Math.PI,qnhHpa:1013,latitude:sample.lat,longitude:sample.lon});
   crew.update(dt,{time:sample.time,loadFactor:sample.load,bank:sample.bank});
  },
  setView(mode){activeSeat=mode==='rear'?1:0;if(panels[activeSeat])bindPanelReflection(canopy.interior,panels[activeSeat]);crew.setView(mode==='front'||mode==='rear',mode==='rear'?1:0);aircraft.setSeat(mode==='rear'?1:0);aircraft.setCockpit(mode==='front'||mode==='rear');},
  eye(seat,target){aircraft.model.updateMatrixWorld(true);return target.copy(eyes[seat]).applyMatrix4(aircraft.model.matrixWorld);},
  dispose(){for(const capture of [...captures,...panels])capture?.dispose();mask.dispose();crew.dispose();aircraft.dispose();}
 };
}
