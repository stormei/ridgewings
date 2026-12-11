import {applyPerformanceDefaults} from './simulator/performance-defaults.js';
import './simulator/interface.css';
// Original simulator UI/gameplay, isolated behind the native WebGPU renderer.
window.webgpuOnly={webglAttempts:0};
for(const prototype of [HTMLCanvasElement.prototype,globalThis.OffscreenCanvas?.prototype].filter(Boolean)){
 const get=prototype.getContext;prototype.getContext=function(type,...args){
  if(/webgl/i.test(type)){window.webgpuOnly.webglAttempts++;throw Error('WebGL is forbidden in the WebGPU simulator test entry.');}
  return get.call(this,type,...args);
 };
}
document.documentElement.dataset.simulatorBackend='webgpu';
if(!location.search)history.replaceState(null,'',location.pathname+'?setup=1');
const performanceURL=applyPerformanceDefaults(new URL(location.href));
if(performanceURL.href!==location.href)history.replaceState(null,'',performanceURL);
document.addEventListener('click',event=>{
 const anchor=event.target.closest('a[href]');if(!anchor||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||anchor.target==='_blank')return;
 const url=new URL(anchor.href,location.href);if(url.origin===location.origin&&url.pathname==='/'){
  event.preventDefault();url.pathname='/simulator.html';location.assign(url.href);
 }
},true);
await import('../../src/app/bootstrap.js');
