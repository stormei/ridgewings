import {BJORLI_RUNWAY} from '../../scenery/bjorli/bjorli-airfield-layout.js';
import * as THREE from 'three';
import {createShowcaseTerrain,SHOWCASE_SITE} from '../../showcase/showcase-terrain.js';
import {createVegetation,isMappedVegetationExclusion} from '../../scenery/vegetation/vegetation.js';
import {bjorliLandClassAt} from '../../scenery/bjorli/bjorli-scenery.js';

// Use the existing aerial-imagery terrain and flight tree renderer. Terrain
// coordinates remain in the shared showcase frame; the menu is airfield-local.
export function createAirfieldPreviewScenery({scene,renderer,camera}){
 const root=new THREE.Group();root.name='In-game Bjorli terrain';scene.add(root);
 const east=(8.245278-SHOWCASE_SITE.lon)*111320*Math.cos(SHOWCASE_SITE.lat*Math.PI/180),south=(SHOWCASE_SITE.lat-62.235)*111320;
 const terrain=createShowcaseTerrain(root,renderer,()=>{}, {site:{lat:62.235,lon:8.245278},radius:2,detailLimit:4});
 let ready=false,ground=583;root.position.set(-east,-ground,-south);
 const sampleHeight=(x,z)=>terrain.heightAt(x+east,z+south)-ground;
 const ray=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0),images=new WeakMap();
 function sampleColor(x,z){
  root.updateMatrixWorld(true);origin.set(x,6000,z);ray.set(origin,down);const hit=ray.intersectObject(root,true)[0];if(!hit?.uv)return null;
  const image=hit.object.material.map?.image;if(!image)return null;
  let pixels=images.get(image);if(!pixels){const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);pixels=ctx.getImageData(0,0,c.width,c.height);images.set(image,pixels);}
  const i=(Math.min(pixels.height-1,Math.floor((1-hit.uv.y)*pixels.height))*pixels.width+Math.min(pixels.width-1,Math.floor(hit.uv.x*pixels.width)))*4;
  return [pixels.data[i]/255,pixels.data[i+1]/255,pixels.data[i+2]/255];
 }
 const vegetation=createVegetation({scene,renderer,camera,location:{lat:62.235,lon:8.245278,elevationM:583,headingDeg:BJORLI_RUNWAY.headingDeg,runwayM:BJORLI_RUNWAY.lengthM},sampleHeight,sampleColor,sampleLandClass:bjorliLandClassAt,isExcluded:(x,z)=>Math.abs(x)<32&&Math.abs(z)<140||isMappedVegetationExclusion(x,z),isWater:()=>false,isReady:()=>ready,onCounts:()=>{}});
 terrain.ready.then(()=>{ground=terrain.heightAt(east,south);root.position.y=-ground;ready=true;vegetation.invalidate();});
 root.userData.update=time=>{terrain.update(time,{x:camera.position.x+east,y:camera.position.y+ground,z:camera.position.z+south});if(!ready&&root.children.some(group=>group.children.some(child=>child.isMesh))){const h=terrain.heightAt(east,south);if(h>100){ground=h;root.position.y=-ground;ready=true;}}if(ready)vegetation.update(camera.position);};
 root.userData.dispose=()=>{vegetation.dispose();terrain.dispose();};
 return root;
}
