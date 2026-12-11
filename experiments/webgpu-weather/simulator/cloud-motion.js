// Same texture-space wind rates as the WebGL weather, driven by simulator
// seconds so pause, reset and simulation speed stay consistent across views.
export function createCloudMotion(){let previous=null;return (cloud,seconds,knots,fromDegrees)=>{
 if(previous===null||seconds<previous){cloud.localWeatherOffset.set(0,0);cloud.shapeOffset.set(0,0,0);cloud.shapeDetailOffset.set(0,0,0);previous=seconds;return;}
 const dt=seconds-previous;previous=seconds;const toward=(fromDegrees+180)*Math.PI/180,east=Math.sin(toward)*knots*.514444,north=Math.cos(toward)*knots*.514444;
 cloud.localWeatherOffset.x+=east*.000018*dt;cloud.localWeatherOffset.y-=north*.000018*dt;
 cloud.shapeOffset.x+=east*.00018*dt;cloud.shapeOffset.z-=north*.00018*dt;
 cloud.shapeDetailOffset.x+=east*.00062*dt;cloud.shapeDetailOffset.z-=north*.00062*dt;
};}
