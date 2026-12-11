// Opt-in image readback, never enabled during a performance benchmark.
// Sample the same sky pixels at 320×180 without averaging away small sparkles.
export function lumaDifference(previous,current,width,height){
 let sum=0,squared=0,changed=0,count=0;
 for(let y=0;y<Math.floor(height*.65);y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  const delta=Math.abs(.2126*(current[i]-previous[i])+.7152*(current[i+1]-previous[i+1])+.0722*(current[i+2]-previous[i+2]));
  sum+=delta;squared+=delta*delta;if(delta>2)changed++;count++;
 }
 return {meanLumaDelta:sum/count,rmsLumaDelta:Math.sqrt(squared/count),changedPixelFraction:changed/count};
}
export function createFlickerProbe(canvas){
 const sample=document.createElement('canvas');sample.width=320;sample.height=180;
 const context=sample.getContext('2d',{willReadFrequently:true});context.imageSmoothingEnabled=false;
 let previous=null;const measurements=[];
 return {sample(){context.drawImage(canvas,0,0,320,180);const current=context.getImageData(0,0,320,180).data;if(previous)measurements.push(lumaDifference(previous,current,320,180));previous=current;},result(){
 const mean=key=>measurements.reduce((sum,row)=>sum+row[key],0)/Math.max(1,measurements.length);
 return {framePairs:measurements.length,meanLumaDelta:mean('meanLumaDelta'),rmsLumaDelta:mean('rmsLumaDelta'),changedPixelPercent:mean('changedPixelFraction')*100,note:'Static camera, frozen weather; sampled sky pixels, luma in 0–255 units. Image readback is outside performance benchmarks.'};
 }};
}
