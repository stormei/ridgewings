// The existing capture helpers create ordinary Three materials and render
// targets, but never create a renderer/context. Port every capture material
// before compilation/submission, using the same WebGPU device as the flight.
export function reflectionRenderer(renderer,port){return new Proxy(renderer,{get(target,key){if(key==='render'||key==='compileAsync')return function(scene,...args){port.convert(scene);return target[key](scene,...args);};const value=target[key];return typeof value==='function'?value.bind(target):value;},set(target,key,value){target[key]=value;return true;}});}
