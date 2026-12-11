import fs from 'node:fs';
import path from 'node:path';

// Apply only to a disposable copy of the simulator.
const root = path.resolve(process.argv[2] ?? '.');
if (!fs.existsSync(path.join(root, '.aro-disposable'))) {
  throw Error('Expected a disposable simulator snapshot with an .aro-disposable marker');
}
const filename = path.join(root, 'game.js');
const source = fs.readFileSync(filename, 'utf8');
const pin = 'function animate(now){';
const hook = `
const aroBaseline = new URLSearchParams(location.search).has('aroBaseline');
let aroView, aroFrames = [], aroLast = 0, aroSettled = 0, aroStatus = {};
if (aroBaseline) {
  const gl=renderer.getContext(), gpu=gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName=gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const style = document.createElement('style');
  style.textContent = 'body > :not(#game){display:none!important} #game{display:block!important;position:fixed;inset:0}';
  document.head.append(style);
  if(new URLSearchParams(location.search).has('aroNoShadows')) renderer.shadowMap.enabled=false;
  environment.setTimeOfDay(14, false, new Date('2026-09-20T12:00:00Z'));
  environment.setCloudCover(0);
  environment.setHighCloudLayer(0,6500,0);
  environment.setWindSpeed(0);
  environment.setVisibility(95);
  window.aroBaseline = {
    setView(view) { aroView=view; aroFrames=[]; aroLast=0; aroSettled=0; nextLodCheck=0; },
    status() { return {...aroStatus, frames:aroFrames.length}; },
    startSample() { aroFrames=[]; aroLast=0; },
    frames() { return aroFrames.slice(); },
    gpuName,
    sampleTerrain(points) {
      return points.map(([x,z]) => [x,z,physicsTerrainMsl(x,z),terrainAtWorld(x,z)+AIRPORT.elevationM]);
    }
  };
}
function animate(now){
 if(aroBaseline && aroView){
   animationFrame=requestAnimationFrame(animate);
   aroCalls=0;aroTriangles=0;aroCounting=true;
   const start=performance.now();
   camera.position.fromArray(aroView.eye);
   camera.up.fromArray(aroView.up ?? [0,1,0]);
   camera.lookAt(...aroView.target);
   camera.fov=aroView.fov;
   camera.updateProjectionMatrix();
   worldPosition.copy(camera.position);
   aircraft.visible=false;
   flightTrail.visible=false;
   windParticles.visible=false;
   ridgeParticles.visible=false;
   if(now>nextLodCheck){nextLodCheck=now+2000;updateNearImagery();}
   gameplayCoast?.update(worldPosition);
   shorelineBlend?.update(imageryLods,gameplayCoast,worldPosition);
   vegetation?.update(worldPosition);
   vectorScenery?.update(worldPosition,0);
   riverScenery?.update(worldPosition,0);
   moldeBridge?.update(now*.001);
   moldeLandmarks?.update(now*.001,camera.position);
   environment.update(worldPosition,0);
   environment.render(1/60);
   aroCounting=false;
   const busy=imageryLods.some(lod=>lod.loading);
   aroSettled=busy?0:aroSettled+1;
   if(aroLast && aroFrames.length<3000) aroFrames.push([now-aroLast,performance.now()-start,aroCalls,aroTriangles]);
   aroLast=now;
   aroStatus={ready, settled:aroSettled, busy, lods:canvas.dataset.terrainLods, width:canvas.width,
     height:canvas.height, scale:renderScale, sun:environment.sunDirection.toArray(),
     gpu:window.aroBaseline.gpuName,
     ground:physicsTerrainMsl(0,0), geometry:renderer.info.memory.geometries,
     textures:renderer.info.memory.textures};
   flightPerformance.end();
   last=now;
   return;
 }
`;
const imagePin = 'async function updateImageryLod(lod,force,x,z,agl){';
const rendererPin = 'const renderer=new THREE.WebGLRenderer';
const counters = `let aroCalls=0,aroTriangles=0,aroCounting=false;
if(location.search.includes('aroBaseline')){
  for(const [name,countAt,instancesAt] of [['drawArrays',2,null],['drawElements',1,null],
      ['drawArraysInstanced',2,3],['drawElementsInstanced',1,4],['drawRangeElements',3,null]]){
    const draw=gl[name].bind(gl);
    gl[name]=(...args)=>{
      if(aroCounting){
        aroCalls++;
        if(args[0]===gl.TRIANGLES) aroTriangles+=args[countAt]*(instancesAt===null?1:args[instancesAt])/3;
        if(args[0]===gl.TRIANGLE_STRIP || args[0]===gl.TRIANGLE_FAN) aroTriangles+=Math.max(0,args[countAt]-2)*(instancesAt===null?1:args[instancesAt]);
      }
      return draw(...args);
    };
  }
}
`;
const tileLoader = source.includes('async function loadTerrainImage(')
  ? 'loadTerrainImage(selectedLocation,lod.zoom,tx,ty)'
  : 'loadImage(imageryUrl(selectedLocation,lod.zoom,tx,ty))';
const imagePath = `const image=await ${tileLoader};`;
const imageProxy = `const image=location.search.includes('aroBaseline')
      ? document.getElementById('aro-neutral-tile')
      : await ${tileLoader};`;
const tile = `\n if(location.search.includes('aroBaseline')&&!document.getElementById('aro-neutral-tile')){
  const tile=document.createElement('canvas');tile.id='aro-neutral-tile';tile.hidden=true;tile.width=tile.height=256;
  const ctx=tile.getContext('2d');ctx.fillStyle='#8d907e';ctx.fillRect(0,0,256,256);document.body.append(tile);
 }`;
for (const anchor of [pin, imagePin, imagePath, rendererPin]) {
  if (source.split(anchor).length !== 2) throw Error('Unexpected snapshot source for ' + anchor);
}
fs.writeFileSync(filename, source.replace(pin, hook).replace(imagePin, imagePin+tile).replace(imagePath, imageProxy)
  .replace(rendererPin,counters+rendererPin));
