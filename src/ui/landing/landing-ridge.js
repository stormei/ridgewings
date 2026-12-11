import * as THREE from 'three';
import {createTreeAtlas,createTreeGeometry} from '../../scenery/vegetation/vegetation-assets.js';

export const ridgeAlong=-2000,ridgeAcross=3500;

// Two long passes along the valley with a banked return at each end.
export function ridgeFlight(observer,bearing){
 const forward=new THREE.Vector3(Math.sin(bearing),0,-Math.cos(bearing));
 const right=new THREE.Vector3(Math.cos(bearing),0,Math.sin(bearing));
 const radius=305,halfStraight=310;
 const trackBearing=bearing-Math.PI/2-.23;
 const along=new THREE.Vector3(Math.sin(trackBearing),0,-Math.cos(trackBearing));
 const inward=new THREE.Vector3(Math.cos(trackBearing),0,Math.sin(trackBearing));
 const start=observer.clone().addScaledVector(forward,109).addScaledVector(right,205);
 start.y+=12;
 function targetBank(state){
  // Project onto the central line segment. Its nearest point gives the normal
  // to either straight or to the semicircle beyond the end of the segment.
  const alongTrack=state.x*along.x+state.z*along.z-halfStraight*.66;
  const across=state.x*inward.x+state.z*inward.z-radius;
  const beyond=alongTrack-THREE.MathUtils.clamp(alongTrack,-halfStraight,halfStraight);
  const nx=-beyond*along.x-across*inward.x,nz=-beyond*along.z-across*inward.z;
  const error=(Math.hypot(nx,nz)-radius)/radius;
  const target=Math.atan2(nx,-nz)-Math.PI/2+Math.atan(error);
  const correction=Math.atan2(Math.sin(target-state.heading),Math.cos(target-state.heading));
  const turn=THREE.MathUtils.smoothstep(Math.abs(alongTrack),halfStraight-65,halfStraight+65);
  return turn*Math.atan2(state.speed**2,9.81*radius)+correction*.95;
 }
 return {start,heading:trackBearing,targetBank};
}

function tussock(){
 const vertices=[],colors=[];
 for(let i=0;i<32;i++){
  const angle=i*2.4,r=.24*Math.sqrt(i/32),x=r*Math.cos(angle),z=r*Math.sin(angle);
  const dx=.024*Math.cos(angle+.9),dz=.024*Math.sin(angle+.9);
  vertices.push(x-dx,0,z-dz,x+dx,0,z+dz,x*1.6,.19+.22*(1-r/.28),z*1.6);
  colors.push(.10,.11,.038,.12,.13,.048,.32,.29,.13);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}

export function dressLandingRidge(scene,eye,heightAt){
 const group=new THREE.Group();group.name='Bjorli ridge foreground';scene.add(group);
 let seed=20381;
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const transform=new THREE.Object3D(),loader=new THREE.TextureLoader();
 const rockMap=loader.load('/scenery/voss-ground-sample/rock-color.jpg');
 rockMap.colorSpace=THREE.SRGBColorSpace;
 const rockMaterial=new THREE.MeshStandardMaterial({map:rockMap,normalMap:loader.load('/scenery/voss-ground-sample/rock-normal.jpg'),roughness:.96});
 const leaves=new THREE.MeshStandardMaterial({map:createTreeAtlas(),vertexColors:true,alphaTest:.38,side:THREE.DoubleSide,roughness:1});
 function scatter(geometry,material,count,kind){
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  for(let i=0;i<count;i++){
   const angle=rand()*Math.PI*2,d=4+Math.pow(rand(),1.45)*145;
   const x=eye.x+Math.cos(angle)*d,z=eye.z+Math.sin(angle)*d;
   const size=kind==='rock'?.28+Math.pow(rand(),2)*2.9:kind==='birch'?.32+rand()*.64:.8+rand()*1.3;
   transform.position.set(x,heightAt(x,z)-(kind==='rock'?.18*size:.035),z);
   transform.rotation.set(kind==='rock'?rand()*.5:0,rand()*Math.PI*2,kind==='rock'?rand()*.4:0);
   transform.scale.set(size*(.82+rand()*.4),size*(kind==='rock'?.52+rand()*.37:1),size);
   transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  }
  mesh.receiveShadow=true;mesh.castShadow=kind!=='grass';group.add(mesh);
 }
 for(let variant=0;variant<3;variant++){
  const rock=new THREE.IcosahedronGeometry(1,2),p=rock.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const scale=.9+.13*Math.sin(5*x+3*y+variant)*Math.cos(4*z-variant);
   p.setXYZ(i,x*scale,Math.min(.74,y*scale)+x*.13,z*scale);
  }
  rock.computeVertexNormals();scatter(rock,rockMaterial,70,'rock');
 }
 scatter(createTreeGeometry('birch',{detail:1.2,variant:1}),leaves,165,'birch');
 scatter(tussock(),new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:1}),2600,'grass');
 return group;
}
