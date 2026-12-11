import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const [checkout, revision, mode] = process.argv.slice(2);
assert(checkout && /^[a-f0-9]{40}$/.test(revision) && ['baseline', 'candidate'].includes(mode));
assert.equal(execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim(), revision);
const {createSoaringWeather} = await import(pathToFileURL(join(resolve(checkout), 'soaring-weather.js')));

const seed = 731;
const levels = [.15, .25, .35, .50, .65, .75, .85, .95];
const offsets = Array.from({length: 11}, (_, index) => 240 * (index - 5));
const grid = offsets.flatMap(x => offsets.map(z => ({x, z})));
const times = Array.from({length: 10}, (_, index) => 1800 + 180 * index);
const clocked = mode === 'candidate';
const field = createSoaringWeather({height: () => 0, clocked, seed, mechanicalBoundary: clocked});
field.configure({atmosphere: 'blue', terrainFlow: true, windFrom: 270, windMps: 8, turbulence: 0,
  ridge: 1, cover: 0, hourOfDay: 14, sun: {x: 0, y: 1, z: 0}});
const depth = field.thermalCeiling();
const focus = {x: 0, y: .35 * depth, z: 0};

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function variance(values) {
  const average = mean(values);
  return mean(values.map(value => (value - average) ** 2));
}

const samples = levels.map(() => []);
const sourceSamples = levels.map(() => []);
for (let time = 0; time <= times.at(-1); time += 10) {
  field.setTime(time);
  if (clocked) {
    field.advanceThermals(focus);
  } else {
    field.cloudSources(focus, []);
    field.sample(focus);
  }

  if (!times.includes(time)) continue;
  for (const [index, level] of levels.entries()) {
    const y = depth * level;
    const velocities = grid.map(({x, z}) => field.thermal({x, y, z}, false));
    assert(velocities.every(Number.isFinite));
    samples[index].push(velocities);

    // This is the diagnostic sources() neighborhood, which is smaller
    // than the potentially extended upwind neighborhood used by thermal().
    const sources = field.sources({x: 0, y, z: 0});
    sourceSamples[index].push(...sources.map(({radius, strength}) => ({radius, strength})));
  }
}

const profile = samples.map((windows, index) => {
  const pooled = windows.flat();
  const cores = sourceSamples[index];
  return {
    depthFraction: levels[index],
    heightM: depth * levels[index],
    meanSpatialVarianceM2S2: mean(windows.map(variance)),
    meanPointTemporalVarianceM2S2: mean(grid.map((_, cell) => variance(windows.map(row => row[cell])))),
    meanVerticalAirMps: mean(pooled),
    updraftCoverageAbovePointOne: pooled.filter(value => value > .1).length / pooled.length,
    sampledSources: cores.length,
    meanSourceRadiusM: cores.length ? mean(cores.map(core => core.radius)) : null,
    meanSourceStrengthMps: cores.length ? mean(cores.map(core => core.strength)) : null
  };
});

process.stdout.write(JSON.stringify({revision, mode, seed, depthM: depth, gridOffsetsM: offsets,
  sampleTimesS: times, profile}, null, 2) + '\n');
