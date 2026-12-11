import test from 'node:test';
import assert from 'node:assert/strict';
import {canopyHeight,buildCanopyGeometry} from '../src/scenery/molde/molde-canopy.js';
import data from '../public/scenery/molde/canopy-cells.json' with {type:'json'};
import {createMoldeVegetationMap} from '../src/scenery/molde/molde-vegetation.js';

test('canopy cells stay in mapped woodland away from road/building/airport masks',()=>{
 const map=createMoldeVegetationMap(data.site);
 assert.ok(data.cells.length>100);
 for(const [ix,iz] of data.cells)for(let dx=0;dx<=16;dx+=4)for(let dz=0;dz<=16;dz+=4){
  const x=ix*16+dx,z=iz*16+dz;
  assert.equal(map.landClassAt(x,z),1);assert.equal(map.isExcluded(x,z),false);
 }
});
test('canopy follows every sampled terrain vertex and buries perimeter into ground',()=>{
 const cells=[];for(let x=0;x<5;x++)for(let z=0;z<5;z++)cells.push([x,z]);
 const occupied=new Set(cells.map(p=>p.join(','))),ground=(x,z)=>100+x*.3+z*.2;
 const g=buildCanopyGeometry(cells,16,occupied,ground,()=>[.25,.32,.2]);
 const p=g.attributes.position;let raised=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=canopyHeight(x,z,16,occupied);
  assert.ok(Math.abs(y-ground(x,z)-h+.18)<.0001);
  if(h>1)raised++;
  if(x===0||z===0||x===80||z===80)assert.equal(h,0);
 }
 assert.ok(raised>0);assert.ok(g.index.count/3<=cells.length*8);g.dispose();
});
test('unknown terrain produces no floating replacement surface',()=>{
 const g=buildCanopyGeometry([[0,0]],16,new Set(['0,0']),()=>null,()=>null);
 assert.equal(g.index.count,0);g.dispose();
});
