import * as THREE from 'three';
import {WaveSimulation} from './WaveSimulation.ts';
import {ADVANCED_SPECTRA} from './OceanSpectrum.ts';
const button=document.querySelector<HTMLButtonElement>('#run');
const result=document.querySelector<HTMLPreElement>('#result');
if(button&&result)button.onclick=()=>{
 const renderer=new THREE.WebGLRenderer();const simulation=new WaveSimulation({size:32,domainMeters:32,minWavelength:2,maxWavelength:16});
 try{
  if(!renderer.extensions.has('EXT_color_buffer_float'))throw new Error('Float render targets unavailable');
  const previous=new THREE.WebGLRenderTarget(2,2);renderer.setRenderTarget(previous);
  const data=new Uint16Array(32*32*4);
  simulation.update(renderer,0,5,6000,.65,true);
  if(renderer.getRenderTarget()!==previous)throw new Error('Render target not restored');
  renderer.readRenderTargetPixels(simulation.output,0,0,32,32,data);
  let error=0,slopeError=0;
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
   const i=(y*32+x)*4,phase=x*2*Math.PI/32;
   error=Math.max(error,Math.abs(THREE.DataUtils.fromHalfFloat(data[i+3])-Math.cos(phase)));
   slopeError=Math.max(slopeError,Math.abs(THREE.DataUtils.fromHalfFloat(data[i])+Math.sin(phase)*Math.sin(2*Math.PI/32)));
  }
  if(error>.004||slopeError>.002)throw new Error(`IFFT mismatch: height ${error}, slope ${slopeError}`);
  simulation.update(renderer,1,5,6000,.65);
  renderer.readRenderTargetPixels(simulation.output,0,0,32,32,data);
  let square=0,mean=0,maxSlope=0;
  for(let i=0;i<data.length;i+=4){const h=THREE.DataUtils.fromHalfFloat(data[i+3]);if(!Number.isFinite(h))throw new Error('Nonfinite height');mean+=h;square+=h*h;maxSlope=Math.max(maxSlope,Math.hypot(THREE.DataUtils.fromHalfFloat(data[i]),THREE.DataUtils.fromHalfFloat(data[i+1])));}
  const rms=Math.sqrt(square/1024);mean/=1024;
  if(rms<.001||rms>1||Math.abs(mean)>.001)throw new Error(`Invalid JONSWAP height: rms ${rms}, mean ${mean}`);
  const first=data.slice();simulation.update(renderer,2,5,6000,.65);renderer.readRenderTargetPixels(simulation.output,0,0,32,32,data);
  if(data.every((v,i)=>v===first[i]))throw new Error('Waves do not evolve');
  simulation.update(renderer,3,0,6000,.65);renderer.readRenderTargetPixels(simulation.output,0,0,32,32,data);
  if(data.some(v=>Math.abs(THREE.DataUtils.fromHalfFloat(v))>1e-5))throw new Error('Zero wind should have zero spectral energy');
  let analyticSlopeError=0;
  const analytic=new WaveSimulation({size:32,domainMeters:32,minWavelength:2,maxWavelength:16,band:'medium'},719);
  try{
   analytic.update(renderer,0,5,6000,.65,true);renderer.readRenderTargetPixels(analytic.output,0,0,32,32,data);
   for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const i=(y*32+x)*4;
    analyticSlopeError=Math.max(analyticSlopeError,Math.abs(THREE.DataUtils.fromHalfFloat(data[i])+Math.sin(x*2*Math.PI/32)*2*Math.PI/32),Math.abs(THREE.DataUtils.fromHalfFloat(data[i+1])));
   }
   if(analyticSlopeError>.002)throw new Error(`Analytic slope mismatch ${analyticSlopeError}`);
  }finally{analytic.dispose();}
  const advancedRms=[];
  for(let band=0;band<3;band++){
   const sim=new WaveSimulation(ADVANCED_SPECTRA[band],[719,2141,5023][band]);
   try{
    sim.update(renderer,1,7,6000,.65);
    const pixels=new Uint16Array(256*256*4);renderer.readRenderTargetPixels(sim.output,0,0,256,256,pixels);
    let energy=0;
    for(let i=0;i<pixels.length;i+=4){
     const sx=THREE.DataUtils.fromHalfFloat(pixels[i]),sy=THREE.DataUtils.fromHalfFloat(pixels[i+1]);
     if(!Number.isFinite(sx+sy))throw new Error('Advanced slope not finite');energy+=sx*sx+sy*sy;
    }
    const slopeRms=Math.sqrt(energy/(256*256));if(slopeRms<=0||slopeRms>2)throw new Error(`Invalid advanced band ${band}: ${slopeRms}`);
    advancedRms.push(slopeRms);
   }finally{sim.dispose();}
  }
  renderer.setRenderTarget(null);previous.dispose();
  result.textContent=JSON.stringify({status:'PASS',heightMaxError:error,slopeMaxError:slopeError,analyticSlopeError,advancedRms,jonswapRmsMetres:rms,meanHeightMetres:mean,maxSlope,evolution:true,zeroWind:true,targetRestored:true},null,2);
 }catch(error){result.textContent=`FAIL: ${String(error)}`;}
 finally{simulation.dispose();renderer.dispose();}
};
