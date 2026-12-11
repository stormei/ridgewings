import * as T from 'three';
import {createEnvironment} from '../../../src/app/environment.js';
import {captureCalibration} from '../calibration.js';
import {SITE} from './geography.js';
const state=document.querySelector('#state');
try{
 const renderer=new T.WebGLRenderer({stencil:true});renderer.setSize(480,320);document.body.append(renderer.domElement);const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1.5,1,150000);camera.position.set(-1630,650,670);camera.lookAt(-1600,650,650);camera.updateMatrixWorld();scene.fog=new T.FogExp2(0xa9cbe2,1.7/95000);
 const env=createEnvironment(scene,renderer,{...SITE,utcOffsetHours:2},camera,{geodeticCloudCoordinates:true});env.water.visible=false;env.setWindSpeed(0);env.setSoaringAssist(0);env.setCloudQuality('medium');env.setCloudCover(.32);env.setCloudLayer(1200,950);env.setHighCloudLayer(0,6500,0);
 if(!await env.ready)throw Error('Actual volumetric weather failed');env.update(camera.position,0,0);env.render(1/60);
 const effect=window.__labCloudEffect,gl=renderer.getContext(),fbo=gl.createFramebuffer(),manifest={};
 for(const [name,property] of [['weather','localWeatherTexture'],['shape','shapeTexture'],['detail','shapeDetailTexture'],['turbulence','turbulenceTexture']]){
  const resource=effect[property],texture=resource.texture??resource,{width,height,depth=1}=texture.image;const channels=texture.format===T.RedFormat?1:4,data=new Uint8Array(width*height*depth*channels),rgba=new Uint8Array(width*height*4);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  for(let z=0;z<depth;z++){
   const handle=renderer.properties.get(texture).__webglTexture;
   if(depth>1)gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,handle,0,z);else gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,handle,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete reference '+name);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);if(gl.getError())throw Error('Unable to read reference '+name);
   if(channels===4)data.set(rgba,z*width*height*4);else for(let i=0;i<width*height;i++)data[z*width*height+i]=rgba[i*4];
  }
  manifest[name]={width,height,depth,channels};const response=await fetch('/__weather-reference/'+name,{method:'POST',body:data});if(!response.ok)throw Error(await response.text());
 }
 gl.deleteFramebuffer(fbo);renderer.setRenderTarget(null);
 const calibration=captureCalibration(scene,env,renderer,effect,{quality:'medium',coverage:.32,hour:14});calibration.textures=manifest;calibration.site=SITE;calibration.mode='soaring';calibration.groundAlbedo=.1;
 const response=await fetch('/__weather-reference/calibration',{method:'POST',body:JSON.stringify(calibration,null,2)});if(!response.ok)throw Error(await response.text());state.textContent='Saved actual Molde weather parameters and all four procedural noise fields.';document.documentElement.dataset.state='ready';document.documentElement.dataset.calibration=JSON.stringify(calibration);env.dispose();renderer.dispose();
}catch(error){state.textContent=error.stack;document.documentElement.dataset.state='error';}
