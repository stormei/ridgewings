import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl, wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {modelCg, withTowHook} from './aerotow-physics.js';
import {solveArcusTrim} from './arcus-s-trim.js';

const source = readFileSync(new URL('./public/jsbsim-data/aircraft/as33/as33.xml', import.meta.url), 'utf8');
const xml = withTowHook(source, {cg: modelCg(source)});
const cases = [
  {speedKmh: 90, flap: 0, flapDeg: 3, chart: 0.48},
  {speedKmh: 120, flap: -0.5, flapDeg: -1, chart: 0.62},
  {speedKmh: 160, flap: -0.75, flapDeg: -3, chart: 1.08},
  {speedKmh: 200, flap: -1, flapDeg: -6, chart: 1.85},
];
const results = [];
for (const {speedKmh, flap, flapDeg, chart} of cases) {
  const sim = await JSBSimSdk.create({moduleUrl: wasmModuleUrl, wasmUrl: fileURLToPath(wasmBinaryUrl), log: {console: false}});
  try {
    sim.writeDataFile('aircraft/as33/as33.xml', xml);
    sim.configurePaths({rootDir: '/runtime', aircraftPath: 'aircraft', enginePath: 'engine', systemsPath: 'systems'});
    sim.setDt(1 / 120);
    assert(sim.loadModel('as33'));
    const set = (property, value) => sim.setPropertyValue(property, value);
    const get = property => sim.getPropertyValue(property);
    const runIc = () => assert(sim.runIc());
    set('ic/h-sl-ft', 300);
    set('ic/terrain-elevation-ft', 0);
    set('ic/lat-gc-deg', 62);
    set('ic/long-gc-deg', 8);
    set('ic/psi-true-deg', 0);
    set('ic/phi-deg', 0);
    set('ic/beta-deg', 0);
    set('gear/gear-cmd-norm', 0);
    set('gear/gear-pos-norm', 0);
    set('fcs/speedbrake-cmd-norm', 0);
    set('fcs/flap-cmd-norm', flap);
    set('atmosphere/wind-north-fps', 0);
    set('atmosphere/wind-east-fps', 0);
    set('atmosphere/wind-down-fps', 0);
    set('external_reactions/flightline_tow/magnitude', 0);
    const trim = solveArcusTrim({set, get, runIc, speedKts: speedKmh / 1.852});
    assert(trim.converged, JSON.stringify(trim));
    for (let step = 0; step < 600; step++) assert(sim.run());
    const startFt = get('position/h-sl-ft');
    for (let step = 0; step < 2400; step++) {
      assert(sim.run());
      assert(Math.abs(get('velocities/vc-kts') * 1.852 - speedKmh) < 0.5);
      assert(Math.abs(get('fcs/flap-pos-deg') - flapDeg) < 0.001);
      assert(Math.abs(get('gear/gear-pos-norm')) < 0.001);
      assert(Math.abs(get('fcs/speedbrake-pos-norm')) < 0.001);
      assert.equal(get('forces/fbx-external-lbs'), 0);
    }
    const endFt = get('position/h-sl-ft');
    assert(endFt > 0 && Number.isFinite(startFt));
    const altitudeLossM = (startFt - endFt) * 0.3048;
    const sinkMps = altitudeLossM / 20;
    const errorMps = sinkMps - chart;
    assert(Math.abs(errorMps) <= 0.04, `${speedKmh} km/h: ${errorMps}`);
    results.push({speedKmh, chartSinkMps: chart, altitudeLossM, sinkMps, errorMps});
  } finally {
    sim.destroy();
  }
}
console.log(JSON.stringify(results, null, 2));
