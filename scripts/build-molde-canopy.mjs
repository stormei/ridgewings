// Bake conservative woodland cells offline; no large polygon index at runtime.
import {writeFileSync} from 'node:fs';
import {createMoldeVegetationMap} from '../src/scenery/molde/molde-vegetation.js';
const site={lat:62.745594,lon:7.267617,headingDeg:70.98,runwayM:2220};
const map=createMoldeVegetationMap(site),step=16,cells=[];
const sx=111320*Math.cos(site.lat*Math.PI/180);
for(let iz=Math.floor((site.lat-62.80)*111320/step);iz<Math.ceil((site.lat-62.72)*111320/step);iz++){
 for(let ix=Math.floor((7.03-site.lon)*sx/step);ix<Math.ceil((7.34-site.lon)*sx/step);ix++){
  let safe=true;
  // Four-metre samples keep mapped roads/buildings out of the patch footprint.
  for(let dz=0;dz<=step&&safe;dz+=4)for(let dx=0;dx<=step;dx+=4){
   const x=ix*step+dx,z=iz*step+dz;
   if(map.landClassAt(x,z)!==1||map.isExcluded(x,z)){safe=false;break;}
  }
  if(safe)cells.push([ix,iz]);
 }
}
writeFileSync(new URL('../public/scenery/molde/canopy-cells.json',import.meta.url),JSON.stringify({source:'OpenStreetMap contributors / ODbL-1.0; estimated canopy, not surveyed trees',site,step,cells}));
console.log(`Baked ${cells.length} woodland cells`);
