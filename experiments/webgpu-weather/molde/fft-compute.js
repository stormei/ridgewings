// Two native workgroup FFTs replace fourteen render passes. Evolution, moments,
// spectra and cadence remain the production implementations. Each butterfly
// truncates to f16 like the render-target conversion, matching the original half-float ping-pong render targets.
export const useRasterFft=typeof location!=='undefined'&&new URLSearchParams(location.search).has('fftRaster');
const caches=new WeakMap();
export function nativeFft2D(renderer,ping,size){
 if(!renderer.backend.isWebGPUBackend)throw Error('Native FFT requires WebGPU');
 if(size<8||size>256||(size&(size-1)))throw Error('Unsupported native FFT size');
 const backend=renderer.backend,device=backend.device;let cache=caches.get(renderer);if(!cache)caches.set(renderer,cache=new Map());let plan=cache.get(size);
 if(!plan){
  const shader=`@group(0) @binding(0) var inputField:texture_2d<f32>;
@group(0) @binding(1) var outputField:texture_storage_2d<rgba16float,write>;
var<workgroup> a:array<vec4<f32>,${size}>;
var<workgroup> b:array<vec4<f32>,${size}>;
fn renderHalf(v:vec4<f32>)->vec4<f32>{
 let bits=bitcast<vec4<u32>>(v);let magnitude=bits&vec4<u32>(0x7fffffffu);
 let normal=bitcast<vec4<f32>>(bits&vec4<u32>(0xffffe000u));
 let small=sign(v)*floor(abs(v)*16777216.)/16777216.;
 return select(small,normal,magnitude>=vec4<u32>(0x38800000u));
}
fn multiply(x:vec4<f32>,w:vec2<f32>)->vec4<f32>{return vec4<f32>(x.x*w.x-x.y*w.y,x.x*w.y+x.y*w.x,x.z*w.x-x.w*w.y,x.z*w.y+x.w*w.x);}
fn transform(index:u32,line:u32,axis:u32){
 let reversed=reverseBits(index)>>${32-Math.log2(size)}u;
 let source=select(vec2<u32>(reversed,line),vec2<u32>(line,reversed),axis==1u);
 a[index]=textureLoad(inputField,vec2<i32>(source),0);workgroupBarrier();
 var readIndex=0u;
 for(var span=2u;span<=${size}u;span*=2u){
  let halfSpan=span/2u;let local=index%span;let j=local%halfSpan;let ia=index-local+j;let ib=ia+halfSpan;
  let angle=6.283185307*f32(j)/f32(span);let w=vec2<f32>(cos(angle),sin(angle));let sign=select(-1.,1.,local<halfSpan);
  if(readIndex==0u){b[index]=renderHalf(a[ia]+sign*multiply(a[ib],w));}
  else{a[index]=renderHalf(b[ia]+sign*multiply(b[ib],w));}
  workgroupBarrier();readIndex=1u-readIndex;
 }
 let destination=select(vec2<u32>(index,line),vec2<u32>(line,index),axis==1u);
 if(readIndex==0u){textureStore(outputField,vec2<i32>(destination),a[index]);}
 else{textureStore(outputField,vec2<i32>(destination),b[index]);}
}
@compute @workgroup_size(${size}) fn row(@builtin(local_invocation_id) local:vec3<u32>,@builtin(workgroup_id) group:vec3<u32>){transform(local.x,group.x,0u);}
@compute @workgroup_size(${size}) fn column(@builtin(local_invocation_id) local:vec3<u32>,@builtin(workgroup_id) group:vec3<u32>){transform(local.x,group.x,1u);}`;
  const module=device.createShaderModule({label:'Production-equivalent half-float FFT',code:shader});
  plan={pipelines:['row','column'].map(entryPoint=>device.createComputePipeline({label:'Water FFT '+entryPoint,layout:'auto',compute:{module,entryPoint}})),groups:new WeakMap()};cache.set(size,plan);
 }
 for(const target of ping)if(!backend.get(target.texture).texture)renderer.initRenderTarget(target);
 const textures=ping.map(t=>backend.get(t.texture).texture);let groups=plan.groups.get(textures[0]);
 if(!groups||groups.second!==textures[1]){groups={second:textures[1],bindings:plan.pipelines.map((pipeline,axis)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:textures[axis].createView()},{binding:1,resource:textures[1-axis].createView()}]}))};plan.groups.set(textures[0],groups);}
 const encoder=device.createCommandEncoder({label:'Water FFT row + column'});
 for(let axis=0;axis<2;axis++){const pass=encoder.beginComputePass();pass.setPipeline(plan.pipelines[axis]);pass.setBindGroup(0,groups.bindings[axis]);pass.dispatchWorkgroups(size);pass.end();}
 device.queue.submit([encoder.finish()]);
}
