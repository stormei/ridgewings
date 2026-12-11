import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl, wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {Vector3} from 'three';
import {createSoaringWeather} from '../../src/atmosphere/soaring-weather.js';
import {importedFlightAtmosphere, setImportedAtmosphere} from '../../src/atmosphere/atmosphere-profile.js';
import {createThermalWingLift, thermalRollProperty, thermalWingLiftSlopes} from '../../src/flight/thermal-wing-lift.js';

const root = new URL('../../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const aircraft = {
  as33: ['as33.xml'],
  ls8: ['ls8.xml', ...['ground_reactions', 'fcs', 'aerodynamics', 'external_reactions'].map(name => 'Systems/ls8-' + name + '.xml')],
  arcus: ['arcus.xml']
};
const aircraftPath = (model, file) => 'public/jsbsim-data/aircraft/' + model + '/' + file;
export const sourceFiles = ['src/app/game.js', ...Object.entries(aircraft).flatMap(([model, files]) => files.map(file => aircraftPath(model, file)))];

const game = read('src/app/game.js');
function between(start, stop) {
  const from = game.indexOf(start);
  const to = game.indexOf(stop, from);
  assert(from >= 0 && to > from, 'game weather adapter markers changed');
  return game.slice(from, to);
}

// Execute the game adapter verbatim. Only browser IO and scenario forcing are
// injected. This keeps the baseline independent of DOM, terrain streaming and WebGL.
const adapter = 'let nextWeatherSample=0,nextSoaringCloudSync=0,weatherTarget=null,weatherFiltered=null,fdmWeather=null;\n'
  + between('function updateFdmAtmosphere(', 'const weatherSun=')
  + 'const weatherSun=new Vector3();\n'
  + between('function sampleFlightAir(', 'function terrainAtWorld(')
  + '\n({step(){updateWeather(); return {time:weatherTime, target:weatherTarget, filtered:weatherFiltered};}})';
const fixedDt = 1 / 120;
const metresPerFoot = .3048;
const zero = {east: 0, north: 0, up: 0, thermal: 0, ridge: 0};

function gameWeather({get, set, model, worldPosition, settings, height, field, imported, wing}) {
  const data = {
    '#atmosphere-model': {value: settings.atmosphere}, '#atmosphere-status': {textContent: ''},
    '#cloud-cover': {value: 100 * settings.cover}, '#time-of-day': {value: settings.hourOfDay}
  };
  return runInNewContext(adapter, {
    get, set, Vector3, performance, importedFlightAtmosphere, terrainAtWorld: height, worldPosition,
    soaringWeather: field, AIRCRAFT: {fdmModel: model}, AIRPORT: {elevationM: 0},
    weatherTime: 0, fixedDt, flightSeconds: 0, advancedThermal: null, firstThermal: {active: false},
    q: key => data[key], weatherSnapshot: imported ? {loadedAt: 0, step: 0} : null,
    terrainFlowSetting: {value: settings.terrainFlow ? 'on' : 'off'}, windFromDeg: settings.windFrom,
    baseWindKts: settings.windMps / .514444, turbulence: settings.turbulence,
    ridgeStrength: settings.ridge, cloudBaseSetting: settings.cloudBase,
    environment: {sunlight: {position: new Vector3(settings.sun.x, settings.sun.y, settings.sun.z), target: {position: new Vector3()}},
      setSoaringClouds() {}},
    ridgeCloudWorker: null, weatherPerformance: {measure: (_, callback) => callback(), status() {}},
    canvas: {dataset: {}}, thermalWingLiftSlopes: wing ? thermalWingLiftSlopes : {},
    createThermalWingLift, thermalRollProperty
  });
}

export async function measureCoupling({offlineProfile, gaussian, base}) {
  const cases = [];
  const scenarios = [
    {id: 'still', sample: () => zero},
    {id: 'signed-up', sample: () => ({...zero, east: 4, north: -3, up: 1.5})},
    {id: 'signed-down', sample: () => ({...zero, east: -4, north: 3, up: -1.5})},
    {id: 'step', sample: (_, time) => ({...zero, up: time >= 1 ? 2 : 0})},
    {id: 'ridge', height: gaussian, real: true},
    {id: 'thermal', real: true},
    {id: 'thermal-following', real: true, follow: true},
    {id: 'imported', sample: () => zero, imported: true},
    ...['ls8', 'arcus'].flatMap(model => [0, 1, -1].map(gradient => ({
      id: model + '-roll-' + gradient, model, sample: () => zero, gradient
    })))
  ];
  for (const scenario of scenarios) {
    const {id, model = 'as33', sample, height = () => 0, real, imported, gradient, follow} = scenario;
    const sim = await JSBSimSdk.create({moduleUrl: wasmModuleUrl, wasmUrl: fileURLToPath(wasmBinaryUrl), log: {console: process.env.FLIGHTLINE_ATMO_FDM_LOG === '1'}});
    try {
      for (const file of aircraft[model]) sim.writeDataFile('aircraft/' + model + '/' + file, read(aircraftPath(model, file)));
      sim.configurePaths({rootDir: '/runtime', aircraftPath: 'aircraft', enginePath: 'engine', systemsPath: 'systems'});
      const set = (key, value) => {
        try {sim.setPropertyValue(key, value);}
        catch (cause) {throw new Error('JSBSim property write: ' + key, {cause});}
      };
      const get = key => {
        try {return sim.getPropertyValue(key);}
        catch (cause) {throw new Error(`${id}: JSBSim property read: ${key}`, {cause});}
      };
      sim.setDt(fixedDt);
      assert(sim.loadModel(model), 'failed to load ' + model);
      const position = {x: id === 'ridge' ? -850 : 0, y: 600, z: 650};
      const ground = height(position.x, position.z);
      const initial = {'ic/h-sl-ft': position.y / metresPerFoot, 'ic/terrain-elevation-ft': ground / metresPerFoot,
        'ic/lat-gc-deg': 62, 'ic/long-gc-deg': 8, 'ic/vc-kts': 58, 'ic/alpha-deg': 3.4,
        'ic/gamma-deg': -1, 'ic/psi-true-deg': real ? 90 : 0,
        'gear/gear-cmd-norm': 0, 'gear/gear-pos-norm': 0};
      if (model === 'ls8') {
        for (const key of ['/ls8/options/wingtips', '/sim/hitches/hook-open', '/glider/canopy-cmd',
          '/glider/canopy-jettison-cmd', '/sim/systems/wingflexer/z-m', '/controls/electric/battery-selector-switch']) initial[key] = 0;
      }
      for (const [key, value] of Object.entries(initial)) set(key, value);
      assert(sim.runIc());
      for (const [key, value] of Object.entries({'atmosphere/wind-north-fps': 0, 'atmosphere/wind-east-fps': 0,
        'atmosphere/wind-down-fps': 0, 'atmosphere/delta-T': 0, 'atmosphere/P-sl-psf': 101325 / 47.88025898,
        'fcs/elevator-cmd-norm': model === 'ls8' ? -.42 : 0})) set(key, value);
      if (model !== 'as33') set(thermalRollProperty, 0);
      const settings = {...base, atmosphere: imported ? 'imported' : 'fair', terrainFlow: false,
        sun: id === 'ridge' ? {x: 0, y: -1, z: 0} : base.sun};
      if (imported) setImportedAtmosphere(offlineProfile);
      const f = real ? createSoaringWeather({height, isWater: id === 'ridge' ? () => true : (x, z) => x < 0 || x >= 1300 || z < 0 || z >= 1300})
        : {setTime(t) {this.time = t;}, configure() {}, atmosphere() {}, stats() {return {};}, cloudSources() {return [];},
          sample(p) {return sample(p, this.time);}, convectiveAir(p) {return {up: -.06 * (gradient ?? 0) * p.x};}};
      if (id.startsWith('thermal')) {
        f.configure(settings);
        f.sample(position);
        const core = f.sources({x: 650, y: position.y, z: 650}, false).find(s => s.id === '0:0');
        assert(core);
        position.x = core.x - 250;
        position.z = core.z;
      }
      const sceneStart = {...position};
      const driver = gameWeather({get, set, model, worldPosition: position, settings, height, field: f,
        imported, wing: gradient !== undefined});
      const rows = [];
      let maxWindError = 0;
      const duration = real ? 16 : 5;
      for (let tick = 1; tick <= duration * 120; tick++) {
        // Transects prescribe only the queries; the FDM advances freely under its native forces.
        if (real && !follow) position.x += 30 * fixedDt;
        set('position/terrain-elevation-asl-ft', height(position.x, position.z) / metresPerFoot);
        const weather = driver.step();
        assert(sim.run(), 'JSBSim stopped during ' + id);
        const ned = ['north', 'east', 'down'].map(axis => get('atmosphere/total-wind-' + axis + '-fps') * metresPerFoot);
        const commanded = [weather.filtered.north, weather.filtered.east, -weather.filtered.up];
        maxWindError = Math.max(maxWindError, ...ned.map((v, i) => Math.abs(v - commanded[i])));
        if (tick % 12 === 0 || tick === 1) {
          rows.push({tick, time: weather.time, ...position, targetUp: weather.target.up,
            up: weather.filtered.up, ned, cas: get('velocities/vc-kts'), alpha: get('aero/alpha-deg'),
            vs: get('velocities/h-dot-fps') * metresPerFoot, altitude: get('position/h-sl-ft') * metresPerFoot,
            liftLbs: get('forces/fwz-aero-lbs'), externalBodyZLbs: get('forces/fbz-external-lbs'),
            aeroRollLbsFt: get('moments/l-aero-lbsft'), density: get('atmosphere/rho-slugs_ft3') * 515.379,
            temperatureK: get('atmosphere/T-R') / 1.8, seaLevelPressureHpa: get('atmosphere/P-sl-psf') * 47.88025898 / 100,
            rollRate: get('velocities/p-rad_sec'), sdkTurbType: get('atmosphere/turb-type'),
            rollCoefficient: model === 'as33' ? 0 : get(thermalRollProperty)});
        }
        if (follow) {
          position.x += get('velocities/v-east-fps') * metresPerFoot * fixedDt;
          position.y = get('position/h-sl-ft') * metresPerFoot;
          position.z -= get('velocities/v-north-fps') * metresPerFoot * fixedDt;
        }
      }
      assert(rows.every(row => Object.values(row).flat().every(Number.isFinite)));
      assert(maxWindError < 1e-8, id + ' total JSBSim wind differs from the adapter: ' + maxWindError);
      cases.push({id, model, initial, sceneStart, maxWindError, duration, rows});
    } catch (cause) {
      throw new Error(`Coupling case ${id} failed`, {cause});
    } finally {
      sim.destroy();
    }
  }
  const byId = id => cases.find(c => c.id === id).rows;
  assert(byId('signed-up')[1].liftLbs > byId('still')[1].liftLbs);
  assert(byId('signed-down')[1].liftLbs < byId('still')[1].liftLbs);
  assert(cases.every(c => c.rows.every(r => r.externalBodyZLbs === 0)));
  for (const name of ['ls8', 'arcus']) {
    const control = byId(name + '-roll-0')[1];
    assert(byId(name + '-roll-1')[1].rollRate > control.rollRate);
    assert(byId(name + '-roll--1')[1].rollRate < control.rollRate);
    assert(Math.abs(byId(name + '-roll-1')[1].liftLbs - control.liftLbs) < .001);
    assert(Math.abs(byId(name + '-roll--1')[1].liftLbs - control.liftLbs) < .001);
  }
  return cases;
}
