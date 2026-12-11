export function createWaterGpuTimer(renderer,{statusKey='waterGpuTiming'}={}){
 renderer.domElement.dataset[statusKey]='unavailable';
 return {begin(){},end(){},dispose(){}};
}
