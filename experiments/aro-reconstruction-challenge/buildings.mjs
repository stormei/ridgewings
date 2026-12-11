import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [stage, output] = process.argv.slice(2);
const root=path.resolve(stage);
const importScene = name => import(pathToFileURL(path.join(root,name)));
const {cityFrame,buildCityLandmark}=await importScene('molde-city-landmarks.js');
const {urbanGeometry}=await importScene('molde-urban.js');
const read = file => JSON.parse(fs.readFileSync(path.join(root,'public/scenery/molde',file),'utf8'));
const authored=[...read('city-landmarks.json').buildings,...read('airport-additions.json').buildings];
const authoredIds=new Set(authored.map(b=>b.id));
const urban=read('urban-buildings.json').buildings.filter(b=>!authoredIds.has(b.id));
const site={lat:62.745594,lon:7.267617};
const world=([lon,lat])=>[(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-lat)*111320];
const rows=[];
for (const building of [...authored,...urban]) {
  const detailed=authoredIds.has(building.id);
  const p=(building.p ?? building.geometry.map(({lon,lat})=>[lon,lat])).map(world);
  if(!p.some(([x,z])=>Math.abs(x)<1250&&Math.abs(z)<1200)) continue;
  const frame=detailed?cityFrame(building,site):{x:0,z:0};
  const generated=detailed?buildCityLandmark(building,frame):null;
  const parts=detailed?generated.children.map(o=>o.geometry):[urbanGeometry(building,site,0)];
  const triangles=[];
  for (const geometry of parts) {
    const position=geometry.getAttribute('position');
    const count=geometry.index?.count ?? position.count;
    for(let start=0;start<count;start+=3) {
      const points=[0,1,2].map(offset=>{
        const i=geometry.index?.getX(start+offset) ?? start+offset;
        const x=position.getX(i)+frame.x,y=position.getY(i)-(detailed ? .35 : 0),z=position.getZ(i)+frame.z;
        return [x,y,z];
      });
      triangles.push(points);
    }
  }
  rows.push({id:building.id,name:building.name ?? null,detailed,p,
    roofTag:building.roof ?? null, estimated:building.estimated ?? null,triangles});
}
fs.writeFileSync(output,JSON.stringify(rows));
console.log(rows.length+' in buffered extraction');
