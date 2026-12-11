import {buildShallowField} from './shore-field.js';
import {createMoldeTerrainSource} from './terrain-source.js';
import * as T from 'three/webgpu';
import {texture,positionWorld,vec2,float,mix,uv,smoothstep,min,exp} from 'three/tsl';
import {SITE,BOUNDS,local,geodetic,metresLon,tileXY,tileLon,tileLat,runwayElevation} from './geography.js';
import {buildCityLandmark,cityFrame} from '../../../src/scenery/molde/molde-city-landmarks.js';
import {MOLDE_AIRPORT_IDS} from '../../../src/scenery/molde/molde-airport-buildings.js';
import city from '../../../public/scenery/molde/city-landmarks.json';
import additions from '../../../public/scenery/molde/airport-additions.json';
import {createMoldeRunwayMaterial} from '../../../src/scenery/runway-surface.js';

async function pixels(url,size){const response=await fetch(url);if(!response.ok)throw Error(`Required Molde asset ${response.status}: ${url}`);const image=await createImageBitmap(await response.blob(),size?{resizeWidth:size,resizeHeight:size,resizeQuality:'high'}:{});const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height);image.close();canvas.width=canvas.height=1;return data;}
export async function loadMoldeGeography(){
 const [dem,mask]=await Promise.all([pixels('/scenery/molde/dtm.png'),pixels('/scenery/molde/water-mask.png',4096)]);
 const red=new Uint8Array(mask.width*mask.height);for(let i=0;i<red.length;i++)red[i]=mask.data[i*4];
 const coastTexture=new T.DataTexture(red,mask.width,mask.height,T.RedFormat);coastTexture.minFilter=T.LinearFilter;coastTexture.magFilter=T.LinearFilter;coastTexture.generateMipmaps=false;coastTexture.needsUpdate=true;
 const nw=local(BOUNDS.north,BOUNDS.west),se=local(BOUNDS.south,BOUNDS.east);
 const sample=(x,z)=>{const {lat,lon}=geodetic(x,z),u=(lon-BOUNDS.west)/(BOUNDS.east-BOUNDS.west),v=(BOUNDS.north-lat)/(BOUNDS.north-BOUNDS.south);if(u<0||u>1||v<0||v>1)return 0;const px=Math.min(dem.width-1,Math.max(0,Math.round(u*(dem.width-1)))),py=Math.min(dem.height-1,Math.max(0,Math.round(v*(dem.height-1)))),i=(py*dem.width+px)*4,n=dem.data[i]*256+dem.data[i+1];return n===65535?0:(n-1000)/10;};
 const height=(x,z)=>runwayElevation(x,z,sample(x,z));
 const coastUv=positionWorld.xz.sub(vec2(nw.x,nw.z)).div(vec2(se.x-nw.x,se.z-nw.z));
 const sea=texture(coastTexture,coastUv).r;
 const bounds={minX:nw.x,minZ:nw.z,maxX:se.x,maxZ:se.z};
 const shelf=buildShallowField(red,mask.width,mask.height,2048,2048,bounds,sample);
 const shallowTexture=new T.DataTexture(shelf.data,shelf.width,shelf.height,T.RedFormat);shallowTexture.minFilter=T.LinearMipmapLinearFilter;shallowTexture.magFilter=T.LinearFilter;shallowTexture.generateMipmaps=true;shallowTexture.needsUpdate=true;
 return {height,sea,coastTexture,shallowTexture,bounds};
}
function terrainGeometry(bounds,n,height){
 const positions=[],uvs=[],colors=[],indices=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
  const px=bounds.minX+(bounds.maxX-bounds.minX)*x/n,pz=bounds.minZ+(bounds.maxZ-bounds.minZ)*z/n,h=height(px,pz);
  positions.push(px,Math.max(h,1.5)-SITE.elevationM,pz);uvs.push(x/n,1-z/n);
  const c=new T.Color().setRGB(.19,.26,.15).lerp(new T.Color(.42,.43,.39),Math.min(1,Math.max(0,(h-400)/850)));colors.push(c.r,c.g,c.b);
 }
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){const a=z*(n+1)+x,b=a+1,c=a+n+1,d=c+1;indices.push(a,c,b,b,c,d);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setAttribute('biome',new T.Float32BufferAttribute(new Float32Array(positions.length/3),1));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
export function createMoldeScenery(scene,renderer,geo,convert,onStatus){
 const root=new T.Group();root.name='MOLDE_WEBGPU_SCENERY';scene.add(root);
 const terrainSource=createMoldeTerrainSource(new T.MeshStandardMaterial({vertexColors:true,roughness:.96}),.9);terrainSource.userData.webgpuFog=scene.fog;const terrainMat=convert(new T.Mesh(new T.PlaneGeometry(1,1),terrainSource)).material;terrainMat.opacityNode=float(1).sub(geo.sea);terrainMat.alphaTest=.5;
 const terrain=new T.Mesh(terrainGeometry(geo.bounds,384,geo.height),terrainMat);terrain.name='Kartverket Molde terrain';terrain.receiveShadow=true;root.add(terrain);
 let photoLoaded=0,photoFailed=0;
 const nearCenter=tileXY(SITE.lat,SITE.lon,14),jobs=[],coverage={};
 function coverageGrid(zoom,minX,minY,cols,rows){
  const data=new Uint8Array(cols*rows),map=new T.DataTexture(data,cols,rows,T.RedFormat);map.minFilter=map.magFilter=T.NearestFilter;map.needsUpdate=true;
  const nw=local(tileLat(minY,zoom),tileLon(minX,zoom)),se=local(tileLat(minY+rows,zoom),tileLon(minX+cols,zoom));
  const coord=positionWorld.xz.sub(vec2(nw.x,nw.z)).div(vec2(se.x-nw.x,se.z-nw.z));
  const within=coord.greaterThanEqual(vec2(0)).all().and(coord.lessThanEqual(vec2(1)).all());
  return {mask:within.select(texture(map,coord).r,0),mark(x,y){data[(y-minY)*cols+x-minX]=255;map.needsUpdate=true;}};
 }
 coverage.near=coverageGrid(14,nearCenter.x-3,nearCenter.y-3,7,7);
 const farNW=tileXY(BOUNDS.north,BOUNDS.west,11),farSE=tileXY(BOUNDS.south,BOUNDS.east,11);
 coverage.far=coverageGrid(11,farNW.x,farNW.y,farSE.x-farNW.x+1,farSE.y-farNW.y+1);
 terrainMat.opacityNode=float(1).sub(geo.sea).mul(float(1).sub(coverage.near.mask.max(coverage.far.mask)));
 function addPhoto(x,y,zoom){jobs.push(async()=>{
  try{
   const map=await new T.TextureLoader().loadAsync(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
   const nw=local(tileLat(y,zoom),tileLon(x,zoom)),se=local(tileLat(y+1,zoom),tileLon(x+1,zoom));
   const geometry=terrainGeometry({minX:nw.x,minZ:nw.z,maxX:se.x,maxZ:se.z},zoom===14?48:64,geo.height);
   const photoSource=createMoldeTerrainSource(new T.MeshStandardMaterial({map,roughness:.9,emissive:0x363a38,emissiveMap:map,emissiveIntensity:.16}),1.08);photoSource.userData.webgpuFog=scene.fog;const mat=convert(new T.Mesh(new T.PlaneGeometry(1,1),photoSource)).material;mat.opacityNode=float(1).sub(geo.sea).mul(zoom===11?float(1).sub(coverage.near.mask):1);mat.alphaTest=.5;
   const mesh=new T.Mesh(geometry,mat);mesh.receiveShadow=true;root.add(mesh);coverage[zoom===14?'near':'far'].mark(x,y);photoLoaded++;
  }catch(error){photoFailed++;console.warn('Molde imagery tile',error.message);}
  onStatus({photoLoaded,photoFailed});
 });}
 for(let y=nearCenter.y-3;y<=nearCenter.y+3;y++)for(let x=nearCenter.x-3;x<=nearCenter.x+3;x++)addPhoto(x,y,14);
 for(let y=farNW.y;y<=farSE.y;y++)for(let x=farNW.x;x<=farSE.x;x++)addPhoto(x,y,11);
 const imageryReady=(async()=>{let cursor=0;await Promise.all(Array.from({length:4},async()=>{while(cursor<jobs.length)await jobs[cursor++]();}));})();
 // Reuse the authored runway bitmap and its exact 07/25 paint atlas; compose in TSL.
 const runwayMaterial=convert(new T.Mesh(new T.PlaneGeometry(1,1),createMoldeRunwayMaterial(45,2220,8))).material;
 const runway=new T.Mesh(new T.PlaneGeometry(45,2220),runwayMaterial);runway.rotation.set(-Math.PI/2,0,0);const group=new T.Group();group.rotation.y=Math.PI-SITE.headingDeg*Math.PI/180;runway.position.y=.35;group.add(runway);root.add(group);runway.name='Molde runway 07 / 25';runway.receiveShadow=true;
 let airportBuildings=0;for(const building of [...city.buildings,...additions.buildings]){
  if(!MOLDE_AIRPORT_IDS.has(building.id))continue;
  const frame=cityFrame(building,SITE),model=buildCityLandmark(building,frame);model.position.set(frame.x,geo.height(frame.x,frame.z)-SITE.elevationM-.15,frame.z);model.name=`ENML ${building.id}`;convert(model);root.add(model);airportBuildings++;
 }
 // Include the mapped waterfront landmarks for the airfield's western approach.
 for(const building of city.buildings){if(MOLDE_AIRPORT_IDS.has(building.id))continue;const frame=cityFrame(building,SITE);if(Math.hypot(frame.x,frame.z)>10000)continue;const model=buildCityLandmark(building,frame);model.position.set(frame.x,geo.height(frame.x,frame.z)-SITE.elevationM-.3,frame.z);convert(model);root.add(model);}
 return {root,imageryReady,airportBuildings,get imagery(){return {loaded:photoLoaded,failed:photoFailed,total:jobs.length};}};
}
