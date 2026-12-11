import {simulatorServerPlugins} from './simulator/server.js';
import {portSimulatorClouds} from './simulator/cloud-plugin.js';
import {simulatorSourcePlugin} from './simulator/source-plugin.js';
import {portWaterSource} from './water-port-transform.js';
import {patchForkSource} from './fork-patches.js';
import {fileURLToPath} from 'node:url';
export default {
  publicDir:fileURLToPath(new URL('../../public',import.meta.url)),
  root:fileURLToPath(new URL('.',import.meta.url)),
  server:{watch:{ignored:path=>path.includes('/experiments/webgpu-weather/.cache/')||path.includes('/experiments/webgpu-weather/reports/')||path.includes('/experiments/webgpu-weather/results/')||path.includes('/experiments/webgpu-weather/dist/')||(path.endsWith('.html')&&!path.includes('/experiments/webgpu-weather/'))},host:'127.0.0.1',port:4185,strictPort:true,fs:{allow:[fileURLToPath(new URL('../..',import.meta.url))]}},
  plugins:[...simulatorServerPlugins(),simulatorSourcePlugin,{name:'water-native-webgpu',enforce:'pre',transform:portWaterSource},{name:'weather-lab-fork-fixes',enforce:'pre',transform:patchForkSource},{name:'simulator-physical-cloud-coupling',enforce:'pre',transform:portSimulatorClouds}],
  resolve:{dedupe:['three','@takram/three-atmosphere','@takram/three-geospatial']},
  build:{outDir:'dist',copyPublicDir:false,rollupOptions:{input:{flightAnalysis:fileURLToPath(new URL('flight-analysis.html',import.meta.url)),simulator:fileURLToPath(new URL('simulator.html',import.meta.url)),weatherCompare:fileURLToPath(new URL('weather-compare.html',import.meta.url)),weatherReview:fileURLToPath(new URL('molde/weather-review.html',import.meta.url)),fft:fileURLToPath(new URL('fft-compare.html',import.meta.url)),fftReview:fileURLToPath(new URL('molde/fft-review.html',import.meta.url)),materials:fileURLToPath(new URL('material-compare.html',import.meta.url)),review:fileURLToPath(new URL('molde/shader-review.html',import.meta.url)),molde:fileURLToPath(new URL('molde.html',import.meta.url)),lab:fileURLToPath(new URL('index.html',import.meta.url)),gpu:fileURLToPath(new URL('webgpu.html',import.meta.url))}}}
};
