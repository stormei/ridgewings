import {discus2cBuildAssets} from './discus2c-build-assets.js';
import {vossComparisonServer} from './voss-comparison-server.js';
import {flightBenchmarkServer} from './flight-benchmark-server.js';
import {defineConfig} from 'vite';
import {waterPresetServer} from './water-preset-server.js';
import {sceneryAuthServer} from './scenery-auth-server.js';
import {wasserkuppeImageryServer} from './wasserkuppe-imagery-server.js';
import {ignImageryServer} from './ign-imagery-server.js';
export default defineConfig({
 // Prepare the lazy gameplay dependencies before the planner navigates into a flight.
 optimizeDeps:{include:['three','postprocessing','@takram/three-atmosphere','@takram/three-clouds','@0x62/jsbsim-wasm']},
 plugins:[discus2cBuildAssets(),vossComparisonServer(),flightBenchmarkServer(),sceneryAuthServer(),waterPresetServer(),ignImageryServer(),wasserkuppeImageryServer()],server:{watch:{ignored:['**/reports/native-flight/**','**/public/water-presets.json','**/public/water-presets.json.tmp','**/public/scenery/aubenasson/imagery/**','**/public/scenery/wasserkuppe/imagery/**']}},build:{rolldownOptions:{input:{game:'index.html',inspection:'aircraft/as33/view.html',discusInspection:'aircraft/discus2c-rebuild/imported.html',discusReflectionComparison:'aircraft/discus2c-rebuild/reflection-compare.html',electricInspection:'aircraft/as33-me/view.html',electricPanelReview:'aircraft/as33-me/panel-review.html',electricReferenceReview:'aircraft/as33-me/reference-review.html',portfolio:'behind-the-scenes.html',analysis:'flight-analysis.html'}}}});
