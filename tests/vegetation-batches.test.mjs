import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {VegetationBatches} from '../src/scenery/vegetation/vegetation-batches.js';import {TREE_SPECIES,createTreeGeometry} from '../src/scenery/vegetation/vegetation-assets.js';
const setup=()=>{const root=new T.Group(),g=new T.BoxGeometry(2,4,2),m=new T.MeshBasicMaterial();return new VegetationBatches(root,[g],[m],{cellSize:480})};
test('spatial batches preserve every transform/color through buffer growth',()=>{const b=setup();b.begin();for(let i=0;i<150;i++)b.add(0,new T.Matrix4().makeTranslation(i,0,0),new T.Color(.2,.4,.6));b.finish();const mesh=[...b.cells.values()][0].mesh;assert.equal(mesh.count,150);const mat=new T.Matrix4(),color=new T.Color();for(let i=0;i<150;i++){mesh.getMatrixAt(i,mat);assert.equal(mat.elements[12],i);mesh.getColorAt(i,color);assert.ok(Math.abs(color.g-.4)<1e-6)}b.dispose();assert.equal(b.root.children.length,0)});
test('distance rejection includes altitude, retains intersecting bounds and recovers on descent',()=>{const b=setup();b.begin();b.add(0,new T.Matrix4().makeTranslation(0,0,0));b.finish();assert.equal(b.updateVisibility(new T.Vector3(0,800,0),0,590),0);assert.equal(b.updateVisibility(new T.Vector3(0,590,0),0,590),1);assert.equal(b.updateVisibility(new T.Vector3(0,50,0),0,590),1);b.dispose()});
test('empty spatial cells release instances without disposing shared assets',()=>{const b=setup();b.begin();b.add(0,new T.Matrix4());b.add(0,new T.Matrix4().makeTranslation(1000,0,0));b.finish();assert.equal(b.cells.size,2);let disposed=false;b.geometries[0].addEventListener('dispose',()=>disposed=true);b.begin();b.add(0,new T.Matrix4());b.finish();assert.equal(b.cells.size,1);b.dispose();assert.equal(disposed,false)});
for(const species of TREE_SPECIES)test(`${species} shadow proxy reduces triangles by at least half`,()=>{const full=createTreeGeometry(species),shadow=createTreeGeometry(species,{shadow:true});assert.ok(shadow.index.count<full.index.count*.5);full.dispose();shadow.dispose()});

test('small image-based forest can submit one batch per silhouette across map cells',()=>{
 const root=new T.Group(),geometry=new T.PlaneGeometry(4.7,4.7),material=new T.MeshBasicMaterial();
 const batches=new VegetationBatches(root,[geometry],[material],{singleBatch:true});
 const m=new T.Matrix4(),color=new T.Color(0xffffff);
 for(let i=0;i<120;i++){m.makeTranslation((i-60)*25,0,(i%7-3)*200);batches.add(0,m,color);}
 batches.finish();assert.equal(batches.cells.size,1);assert.equal([...batches.cells.values()][0].mesh.count,120);
 batches.dispose();geometry.dispose();material.dispose();
});
