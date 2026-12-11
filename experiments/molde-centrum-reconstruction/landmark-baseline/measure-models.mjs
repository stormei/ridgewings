import fs from 'node:fs';
import * as THREE from 'three';
import {buildMoldeLandmark,landmarkFrame} from '../../../src/scenery/molde/molde-landmarks.js';
import {buildCityLandmark,cityFrame} from '../../../src/scenery/molde/molde-city-landmarks.js';

const origin={lat:62.745594,lon:7.267617,elevationM:3};
const round=value=>Number(value.toFixed(3));
const landmarks=[
  {id:88452674,name:'Scandic Seilet',kind:'seilet'},
  {id:74887533,name:'Aker Stadion'},
  {id:310662273,name:'Molde domkirke',kind:'cathedral'},
  {id:339193542,name:'Hatleliblokka'},
];
const data=['landmarks','city-landmarks'].flatMap(file=>JSON.parse(
  fs.readFileSync(new URL(`../../../public/scenery/molde/${file}.json`,import.meta.url),'utf8')).buildings);
const models=landmarks.map(({id,name,kind})=>{
  const building=data.find(entry=>entry.id===id);
  const frame=kind?landmarkFrame(building,origin):cityFrame(building,origin);
  const model=kind?buildMoldeLandmark(kind):buildCityLandmark(building,frame);
  if(kind){
    model.rotation.y=frame.yaw;
    if(kind==='seilet')model.scale.x=frame.length/74.7;
    else model.scale.z=frame.length/62;
  }
  const bounds=new THREE.Box3().setFromObject(model,true);
  const size=bounds.getSize(new THREE.Vector3());
  let meshes=0,triangles=0,degenerate=0,nonFinite=0;
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    meshes++;
    const {attributes:{position},index}=mesh.geometry;
    const count=index?.count??position.count;
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let offset=0;offset<count;offset+=3){
      a.fromBufferAttribute(position,index?.getX(offset)??offset);
      b.fromBufferAttribute(position,index?.getX(offset+1)??offset+1);
      c.fromBufferAttribute(position,index?.getX(offset+2)??offset+2);
      const areaTwice=b.sub(a).cross(c.sub(a)).length();
      if(!Number.isFinite(areaTwice))nonFinite++;
      else if(areaTwice<1e-7)degenerate++;
      triangles++;
    }
  });
  return {id,name,anchorXZ:[round(frame.x),round(frame.z)],
    modelBoundsXYZM:size.toArray().map(round),minYAboveModelOriginM:round(bounds.min.y),
    maxYAboveModelOriginM:round(bounds.max.y),meshes,triangles,degenerate,nonFinite};
});
console.log(JSON.stringify({origin,models},null,2));
