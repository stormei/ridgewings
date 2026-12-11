import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildShallowField} from './shore-field.js';

test('estimated shelves stay at the coastline and leave offshore water deep',()=>{
 const width=64,height=8,mask=new Uint8Array(width*height).fill(255);
 for(let y=0;y<height;y++)for(let x=0;x<2;x++)mask[y*width+x]=0;
 const bounds={minX:0,minZ:0,maxX:640,maxZ:80};
 const low=buildShallowField(mask,width,height,width,height,bounds,()=>0).data;
 const steep=buildShallowField(mask,width,height,width,height,bounds,()=>60).data;
 const row=4*width;
 assert.equal(low[row],0);assert.equal(steep[row],0);
 assert.ok(low[row+2]<low[row+5]);
 assert.ok(steep[row+3]>low[row+3]);
 assert.equal(low[row+40],255);assert.equal(steep[row+40],255);
 assert.ok(low[row+3]/255*64<8);
 assert.ok(steep[row+3]/255*64>18);
});
test('a mask without nearby land has no invented shallow-water patches',()=>{
 const field=buildShallowField(new Uint8Array(64).fill(255),8,8,8,8,{minX:0,minZ:0,maxX:80,maxZ:80},()=>0);
 assert.ok(field.data.every(value=>value===255));
});
