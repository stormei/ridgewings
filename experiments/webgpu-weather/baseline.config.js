import {baselineBenchmark} from './baseline-benchmark.js';
import {weatherReferencePlugin} from './weather-reference-plugin.js';
import {fileURLToPath} from 'node:url';
// Separate Vite process: baseline imports resolve against the simulator's dependencies.
export default {
  cacheDir:fileURLToPath(new URL('node_modules/.vite-baseline',import.meta.url)),
  root:fileURLToPath(new URL('../..',import.meta.url)),
  resolve:{dedupe:['three','@takram/three-atmosphere','@takram/three-geospatial','@takram/three-clouds','postprocessing']},
  // Lab-only instrumentation; the source file and normal Vite server are unchanged.
  plugins:[baselineBenchmark,weatherReferencePlugin,{name:'weather-lab-observe-cloud-effect',transform(code,id){
    if(id.split('?')[0]!==fileURLToPath(new URL('../../src/app/environment.js',import.meta.url)))return;
    const marker='volumetricEffect.skipRendering=false;';
    if(!code.includes(marker))throw new Error('Weather lab instrumentation no longer matches environment.js');
    return code.replace(marker,'window.__labCloudEffect=volumetricEffect;'+marker);
  }}],
  server:{watch:{ignored:path=>path.includes('/experiments/webgpu-weather/dist/')||(path.endsWith('.html')&&!path.includes('/experiments/webgpu-weather/'))},host:'127.0.0.1',port:4186,strictPort:true},
  optimizeDeps:{include:['three','postprocessing','@takram/three-atmosphere','@takram/three-clouds']}
};
