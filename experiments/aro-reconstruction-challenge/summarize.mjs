import fs from 'node:fs';
import {summarizeFrames} from '../../src/rendering/frame-statistics.js';

const [input, output] = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(input,'utf8'));
const quantile=(items,q)=>{
  const sorted=[...items].sort((a,b)=>a-b);
  const index=(sorted.length-1)*q;
  const low=Math.floor(index),high=Math.ceil(index);
  return sorted[low]+(sorted[high]-sorted[low])*(index-low);
};
const round=value=>Number(value.toFixed(3));
const results=data.views.map(({id,runs})=>{
  if(runs.length!==data.repeats || runs.some(({valid})=>!valid)) throw Error('Invalid timing run '+id);
  const windows=runs.map(({frames,status})=>{
    const summary=summarizeFrames(frames.map(([gap,cpu])=>({gap,cpu})));
    const p=(i,q)=>round(quantile(frames.map(row=>row[i]),q));
    const drawsP95=p(2,.95),trianglesP95=p(3,.95);
    return {frames:frames.length,gapP95Ms:p(0,.95),gapP99Ms:p(0,.99),onePercentLowFps:round(summary.low1),
      stalledFrames:frames.filter(row=>row[0]>50).length,cpuP95Ms:p(1,.95),
      drawsP95:drawsP95>1?drawsP95:null,trianglesP95:trianglesP95>2?trianglesP95:null,
      geometries:status.geometry,textures:status.textures,lods:status.lods};
  });
  const median=key=>{
    const values=windows.map(window=>window[key]);
    return values.some(value=>value===null)?null:round(quantile(values,.5));
  };
  const stats=['gapP95Ms','gapP99Ms','cpuP95Ms','drawsP95','trianglesP95','onePercentLowFps'];
  return {id,medians:Object.fromEntries(stats.map(key=>[key,median(key)])),windows};
});
fs.writeFileSync(output,JSON.stringify({browser:data.browser,gpu:data.views[0].runs[0].status.gpu,
  profile:'Geometry-first neutral-tile inspection at 1280x720, no active flight',
  sampleWindowMs:data.sampleWindowMs,repeats:data.repeats,results},null,2)+'\n');
