import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
import {createSoaringWeather} from '../../src/atmosphere/soaring-weather.js';
import {advanceThermalSite} from '../../src/atmosphere/thermal-parcels.js';
import {setImportedAtmosphere} from '../../src/atmosphere/atmosphere-profile.js';
import {measureCoupling, sourceFiles} from './coupling.mjs';

const root = new URL('../../', import.meta.url);
const cell = 1300;
const flat = () => 0;
const gaussian = x => 400 * Math.exp(-((x / 550) ** 2));
const waveNumber = 2 * Math.PI / 4000;
const lowHill = x => 25 * Math.cos(waveNumber * x);
const overhead = {x: 0, y: 1, z: 0};
const dark = {x: 0, y: -1, z: 0};
const primarySeed = 731;
const seeds = [731, 732, 733, 734, 735];
const base = {atmosphere: 'fair', terrainFlow: true, windFrom: 270, windMps: 8,
  turbulence: 0, ridge: 1, cloudBase: 1600, cover: .38, hourOfDay: 14, sun: overhead};
const point = (x, y, z = 650) => ({x, y, z});
const sequence = (start, end, step) => Array.from({length: Math.floor((end - start) / step) + 1}, (_, i) => start + i * step);
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const max = xs => Math.max(...xs);
const min = xs => Math.min(...xs);
const hash = value => createHash('sha256').update(value).digest('hex');
const digest = value => hash(JSON.stringify(value));
const singleLand = (x, z) => !(x >= 0 && x < cell && z >= 0 && z < cell);
const noLand = () => true;
const centre = (f, y) => f.sources(point(650, y), false).find(s => s.id === '0:0');
const airAt = (f, s, y) => s ? f.thermal(point(s.x, y, s.z), false) : null;
const windOff = {sun: dark, turbulence: 0};

function field(settings = {}, {height = flat, isWater = noLand, seed = primarySeed} = {}) {
  const model = createSoaringWeather({height, isWater, seed});
  model.configure({...base, ...settings});
  return model;
}

function thermalCase(atmosphere, windMps, seed, includeProfiles = false) {
  const f = field({atmosphere, windMps}, {isWater: singleLand, seed});
  f.setTime(0);
  f.sample(point(650, 600));
  const yLevels = sequence(0, 3200, 25);
  const timeSeries = [];
  let profiles;
  for (const time of sequence(0, 1800, 10)) {
    f.setTime(time);
    if (atmosphere !== 'legacy' && time === 610) f.configure({sun: dark});
    f.sample(point(650, 600));
    const core = centre(f, 600);
    const cap = time % 30 === 0 ? f.cloudSources(point(650, 1500), []).find(s => s.id === '0:0') : null;
    timeSeries.push({time, w: airAt(f, core, 600), core, cap: cap?.cloud ?? null});
    if (includeProfiles && time === 300) {
      const vertical = yLevels.map(y => {
        const s = centre(f, y);
        return {y, w: airAt(f, s, y) ?? 0, core: s};
      });
      const atHeight = [300, 600, 1000, 1400, 1800].flatMap(y => {
        const s = centre(f, y);
        if (!s) return [];
        const {w} = f.ridgeAt(point(s.x, y, s.z));
        const speed = Math.hypot(w.x, w.z);
        const ux = speed ? w.x / speed : 1;
        const uz = speed ? w.z / speed : 0;
        const radial = sequence(-800, 800, 10).map(d => ({
          d, along: f.thermal(point(s.x + ux * d, y, s.z + uz * d), false),
          across: f.thermal(point(s.x - uz * d, y, s.z + ux * d), false)
        }));
        return [{y, core: s, radial}];
      });
      const slice = sequence(0, 2400, 60).map(y => ({
        y, samples: sequence(-600, 5400, 60).map(x => f.thermal(point(x, y, core?.z ?? 650), false))
      }));
      profiles = {vertical, atHeight, slice, sliceX: sequence(-600, 5400, 60), sliceZ: core?.z ?? 650};
    }
  }
  return {atmosphere, windMps, seed, profiles, timeSeries};
}

function ridgeCases() {
  return Object.entries({gaussian, lowHill}).flatMap(([terrain, height]) =>
    [{id: 'cross-east', windFrom: 270, windMps: 8}, {id: 'cross-west', windFrom: 90, windMps: 8},
      {id: 'parallel', windFrom: 0, windMps: 8}, {id: 'calm', windFrom: 270, windMps: 0},
      {id: 'day-calm', windFrom: 270, windMps: 0, sun: overhead}].map(({id, ...wind}) => {
      const f = field({...windOff, ...wind, terrainFlow: id === 'day-calm'}, {height});
      const rows = [0, 25, 120, 300, 600, 1200].flatMap(agl => sequence(-2000, 2000, 25).map(x => {
        const y = height(x) + agl;
        const p = point(x, y);
        const a = f.sample(p);
        const {w, gx, gz} = f.ridgeAt(p);
        const surfaceNormalResidual = a.up - (a.east * gx - a.north * gz);
        // Linear neutral inviscid flow over h=A cos(kx), with uniform upstream U.
        // The fixture is gentle. Samples use z relative to the mean surface.
        const cross = id === 'cross-east' ? 8 : id === 'cross-west' ? -8 : 0;
        const reference = terrain === 'lowHill' && y >= 25 && id !== 'day-calm'
          ? -cross * 25 * waveNumber * Math.sin(waveNumber * x) * Math.exp(-waveNumber * y) : null;
        return {x, y, agl, ...a, backgroundEast: w.x, backgroundNorth: -w.z, surfaceNormalResidual, reference};
      }));
      return {id, terrain, rows};
    }));
}

function cloudCases() {
  const hill = x => 600 + 450 * Math.tanh(x / 1400);
  const p = point(0, 900, 0);
  return [
    {id: 'moist crosswind', height: hill, windFrom: 270, windMps: 10, cloudBase: 850},
    {id: 'reversed', height: hill, windFrom: 90, windMps: 10, cloudBase: 850},
    {id: 'calm', height: hill, windFrom: 270, windMps: 0, cloudBase: 850},
    {id: 'high LCL', height: hill, windFrom: 270, windMps: 10, cloudBase: 3000},
    {id: 'flat', height: () => 600, windFrom: 270, windMps: 10, cloudBase: 850}
  ].map(({id, height, ...settings}) => {
    const f = field({...windOff, atmosphere: 'legacy', ...settings}, {height});
    return {id, sources: f.ridgeCloudSources(p)};
  });
}

function distribution() {
  return seeds.map(seed => {
    const f = field({}, {seed, isWater: () => false});
    f.setTime(300);
    return {seed, sources: f.sources(point(0, 600))};
  });
}

const offlineProfile = {temperature: 19, dewPoint: 10, lapse: .0065, inversion: 1800,
  excess: 5.5, pressureHpa: 1002, windLayers: [{height: 10, x: 0, z: -6},
    {height: 500, x: 2, z: -8}, {height: 1800, x: -4, z: -10}],
  sounding: [{height: 2, temperature: 19, dewPoint: 10}, {height: 1000, temperature: 13, dewPoint: 5},
    {height: 2000, temperature: 7, dewPoint: 0}]};

function windCases() {
  setImportedAtmosphere(offlineProfile);
  return Object.fromEntries(['legacy', 'fair', 'strong', 'blue', 'stable', 'imported'].map(atmosphere => {
    const settings = atmosphere === 'imported' ? {windFrom: 180, windMps: 6} : {};
    const f = field({...windOff, atmosphere, ...settings});
    return [atmosphere, [0, 10, 50, 80, 120, 220, 500, 1000, 1800, 2400].map(y => ({y, ...f.sample(point(0, y))}))];
  }));
}

function statistics(rows, key) {
  const xs = rows.map(r => r[key]);
  const average = mean(xs);
  const variance = mean(xs.map(x => (x - average) ** 2));
  const correlation = lag => variance ? mean(xs.slice(lag).map((x, i) => (x - average) * (xs[i] - average))) / variance : null;
  return {mean: average, sd: Math.sqrt(variance), min: min(xs), max: max(xs), correlation1s: correlation(5), correlation10s: correlation(50)};
}

function gustCases(seed) {
  return [
    {id: 'flat-calm', height: flat, windMps: 0, p: point(0, 120)},
    {id: 'flat-wind', height: flat, windMps: 8, p: point(0, 120)},
    {id: 'ridge-lee', height: gaussian, windMps: 8, p: point(550, gaussian(550) + 120)},
    {id: 'convective-edge', height: flat, windMps: 8, p: point(650, 600), convective: true}
  ].map(({id, height, windMps, p, convective}) => {
    const settings = {sun: convective ? overhead : dark, windMps, terrainFlow: !!convective};
    const inputs = {height, seed, isWater: convective ? singleLand : noLand};
    const on = field({...settings, turbulence: .25}, inputs);
    const off = field({...settings, turbulence: 0}, inputs);
    on.setTime(0); off.setTime(0);
    on.sample(p); off.sample(p);
    const rows = sequence(0, 600, .2).map(time => {
      on.setTime(time); off.setTime(time);
      if (convective) {
        on.sample(p); off.sample(p);
        const s = centre(on, 600);
        if (s) p = point(s.x, 600, s.z + 105);
      }
      const a = on.sample(p, false), b = off.sample(p, false);
      return {time, east: a.east - b.east, north: a.north - b.north, up: a.up - b.up, reportedUpGust: a.turbulence, shear: a.convectiveShear};
    });
    const stats = Object.fromEntries(['east', 'north', 'up'].map(key => [key, statistics(rows, key)]));
    return {seed, id, stats, rows};
  });
}

function queryEffect(extra) {
  const target = point(650, 600);
  const f = field({}, {isWater: singleLand});
  if (extra === 'cloud') f.cloudSources(target, []);
  if (extra === 'map') f.sources(target);
  if (extra === 'read-only') f.sample(target, false);
  f.setTime(600);
  f.configure({sun: dark, cover: 0});
  const air = f.sample(target);
  const activeCore = centre(f, 600) ?? null;
  return {air, activeCore, state: f.stats(), atCore: airAt(f, activeCore, 600)};
}

function parcelKernel() {
  const profiles = {};
  for (const [name, x] of Object.entries({calm: 0, wind: 8})) {
    let state;
    const rows = [];
    for (const time of sequence(0, 1500, 10)) {
      state = advanceThermalSite(state, time, {target: time <= 600 ? 1 : 0, ground: 0,
        top: 1650, base: 1375, wind: () => ({x, z: 0})});
      rows.push({time, heat: state.heat, cloud: {...state.cloud}, parcels: state.parcels.map(p => ({...p})),
        newestId: state.serial - 1});
    }
    profiles[name] = rows;
  }
  return profiles;
}

function stability() {
  const path = sequence(0, 120, 1).map(t => point(-1200 + 20 * t, 600, 650 + 2 * t));
  const fields = [1, .5, .1].map(step => {
    const f = field({turbulence: .25}, {height: gaussian, isWater: () => false});
    return {step, trace: path.map((p, i) => {
      for (let sub = 1; i > 0 && sub < Math.round(1 / step); sub++) {
        const t = i - 1 + sub * step;
        f.setTime(t); f.sample(point(-1200 + 20 * t, 600, 650 + 2 * t));
      }
      f.setTime(i);
      return f.sample(p);
    })};
  });
  const extremes = field({windMps: 25, ridge: 1.5, turbulence: 1, atmosphere: 'stable'},
    {height: (x, z) => 1800 * Math.exp(-((x / 420) ** 2)) + 100 * Math.sin(z / 190), isWater: () => false});
  const stress = sequence(0, 800, 1).map(i => {
    extremes.setTime(i * 300);
    return extremes.sample(point((i % 41 - 20) * 100, (i % 31) * 100, 80 * i));
  });
  for (const row of [...stress, ...fields.flatMap(f => f.trace)]) {
    assert(Object.values(row).every(Number.isFinite), 'non-finite synthetic field');
    assert(row.up >= -7.5 && row.up <= 8.5, 'outside total vertical cap');
  }
  return {fields, stress, finalCache: extremes.stats()};
}

function timings() {
  const f = field({turbulence: .25}, {height: gaussian, isWater: () => false});
  const p = point(-450, 600);
  const operations = {
    'aircraft centre': () => f.sample(p),
    'two wings': () => {f.convectiveAir({...p, x: p.x - 4}, false); f.convectiveAir({...p, x: p.x + 4}, false);},
    'cloud cached ridge': () => f.cloudSources(p),
    'cloud ridge rebuild': i => {f.setTime(i * 5.01); f.cloudSources(p);},
    'map tile, 100 probes': () => {
      for (let i = 0; i < 100; i++) f.sample(point(-1000 + (i % 10) * 200, 600, 200 * Math.floor(i / 10)), false);
    }
  };
  let batch = 0;
  return Object.entries(operations).map(([id, op]) => {
    const n = id.includes('map') || id.includes('rebuild') ? 60 : 300;
    batch += 1;
    for (let i = 0; i < 25; i++) op(i + batch * 1000);
    const durations = Array.from({length: n}, (_, i) => {
      const start = performance.now(); op(i + batch * 1000 + 25); return performance.now() - start;
    });
    const sorted = [...durations].sort((a, b) => a - b);
    const percentile = q => sorted[Math.ceil(q * n) - 1];
    return {id, n, p50Ms: percentile(.5), p95Ms: percentile(.95), maxMs: sorted.at(-1), durations};
  });
}

const files = [...new Set([...sourceFiles, 'src/atmosphere/soaring-weather.js', 'src/atmosphere/thermal-core.js', 'src/atmosphere/thermal-parcels.js', 'src/atmosphere/terrain-airflow.js',
  'src/atmosphere/atmosphere-profile.js', 'src/atmosphere/weather-import.js', 'src/flight/thermal-wing-lift.js', 'src/rendering/clouds/thermal-cloud-field.js', 'src/rendering/clouds/ridge-cloud-worker.js',
  'src/rendering/clouds/ridge-cloud-client.js', 'src/app/bootstrap.js', 'src/app/environment.js', 'index.html', 'src/scenery/terrain/terrain-physics.js',
  'src/showcase/showcase-flight-dynamics.js', 'src/showcase/showcase-flight-runtime.js', 'src/flight/first-thermal.js', 'src/flight/advanced-thermalling.js',
  'package-lock.json', 'node_modules/@0x62/jsbsim-wasm/package.json',
  'node_modules/@0x62/jsbsim-wasm/dist/wasm/jsbsim_wasm.wasm', 'src/aircraft/arcus/arcus-s-config.js',
  'experiments/atmospheric-physics-challenge/lab.mjs', 'experiments/atmospheric-physics-challenge/coupling.mjs'])];
const replay = seed => {
  const f = field({turbulence: .25}, {height: gaussian, isWater: () => false, seed});
  return sequence(0, 240, 2).map(t => {
    f.setTime(t);
    return f.sample(point(-450 + t * 5, 650));
  });
};
const replayDigests = [primarySeed, primarySeed, ...seeds.slice(1)].map(seed => ({seed, sha256: digest(replay(seed))}));
assert.equal(replayDigests[0].sha256, replayDigests[1].sha256);
assert.notEqual(replayDigests[0].sha256, replayDigests[2].sha256);

const queryModes = Object.fromEntries(['none', 'read-only', 'map', 'cloud'].map(id => [id, queryEffect(id)]));
assert.deepEqual(queryModes.none, queryModes['read-only']);
const report = {
  manifest: {head: execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim(),
    branch: execFileSync('git', ['branch', '--show-current'], {cwd: root, encoding: 'utf8'}).trim(),
    runtime: process.versions, host: {platform: os.platform(), release: os.release(), arch: os.arch(), cpu: os.cpus()[0]?.model},
    hashes: Object.fromEntries(files.map(file => [file, hash(readFileSync(new URL(file, root)))])),
    settings: base, seeds, offlineProfile, coordinateFrame: 'x east, y above airport elevation, z south, SI units',
    createdUtc: new Date().toISOString()},
  thermal: ['legacy', 'fair', 'strong', 'blue', 'stable'].flatMap(atmosphere =>
    [0, 8].map(wind => thermalCase(atmosphere, wind, primarySeed, true))),
  thermalEnsemble: seeds.slice(1).map(seed => thermalCase('fair', 8, seed)),
  parcelKernel: parcelKernel(),
  ridge: ridgeCases(), ridgeCloud: cloudCases(), distribution: distribution(), wind: windCases(), gust: seeds.flatMap(gustCases), replayDigests,
  queryEffect: queryModes,
  stability: stability(),
  jsbsim: await measureCoupling({offlineProfile, gaussian, base}),
  timing: timings()
};
process.stdout.write(JSON.stringify(report, null, 1) + '\n');
