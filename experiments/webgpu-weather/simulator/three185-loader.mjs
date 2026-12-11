const three=new URL('../../../node_modules/three/',import.meta.url);
export async function resolve(specifier,context,next){
 const targets={three:'build/three.module.js','three/webgpu':'build/three.webgpu.js','three/tsl':'build/three.tsl.js','three/core':'build/three.core.js'};
 const path=targets[specifier]??(specifier.startsWith('three/addons/')?'examples/jsm/'+specifier.slice(13):specifier.startsWith('three/src/')?'src/'+specifier.slice(10):null);
 return next(specifier==='three/tsl'?new URL('./three185-tsl.js',import.meta.url).href:path?new URL(path,three).href:specifier,context);
}
