import base from './vite.config.js';
import {fileURLToPath} from 'node:url';
const three=fileURLToPath(new URL('../../node_modules/three/',import.meta.url));
// A separate local comparison server; the established 4185/4186 pair and
// pinned experiment dependency remain untouched during evaluation.
export default {...base,optimizeDeps:{exclude:['three','three/webgpu','three/tsl','three/core']},cacheDir:'.cache/three185',server:{...base.server,port:4187},resolve:{...base.resolve,alias:[
 {find:/^three$/,replacement:three+'build/three.module.js'},
 {find:/^three\/webgpu$/,replacement:three+'build/three.webgpu.js'},
 {find:/^three\/tsl$/,replacement:fileURLToPath(new URL('./simulator/three185-tsl.js',import.meta.url))},
 {find:/^three\/addons\//,replacement:three+'examples/jsm/'},
 {find:/^three\/src\//,replacement:three+'src/'},
 {find:/^three\/core$/,replacement:three+'build/three.core.js'}
]}};
