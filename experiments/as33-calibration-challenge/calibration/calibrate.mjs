import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';

const maxIterations = 10;
const excluded = new Set([90, 120, 160, 200]);
const modelPath = 'public/jsbsim-data/aircraft/as33/as33.xml';
const initial = readFileSync('initial.xml', 'utf8');
const table = /(<independentVar lookup="row">aero\/as33-cl<\/independentVar>\s*<tableData>\n)([\s\S]*?)(\n<\/tableData>)/;
const checks = {
  polar: ['scripts/as33-glide-polar.mjs'],
  es: ['--test', 'tests/as33-flight.test.mjs'],
  me: ['--test', 'tests/as33me-flight.test.mjs'],
};
const sha256 = value => createHash('sha256').update(value).digest('hex');
const rms = values => Math.sqrt(values.reduce((sum, value) => sum + value ** 2, 0) / values.length);
const maxAbs = values => Math.max(...values.map(Math.abs));
const bound = (value, range) => Math.max(range[0], Math.min(range[1], value));
const inBand = (value, min, max) => value >= min && value <= max;
const limits = [[-0.30, 0.20], [-0.20, 0.20]];
const evidence = 'evidence';
const runStart = performance.now();
const resume = process.argv.includes('--resume');
const former = resume ? JSON.parse(readFileSync(evidence + '/selection.json')) : null;
const startUTC = former?.startUTC ?? new Date().toISOString();
const history = resume ? JSON.parse(readFileSync(evidence + '/history.json')) : [];
let best = former ? history[former.selectedIteration] : undefined;

function model([level, slope]) {
  assert(table.test(initial), 'Missing clean drag coefficient table');
  return initial.replace(table, (_, prefix, data, suffix) => {
    const rows = data.split('\n').map(line => {
      const [lift, drag] = line.trim().split(/\s+/).map(Number);
      const multiplier = 1 + level + slope * bound(lift - 0.7, [-1, 1]);
      assert(multiplier >= 0.50 && multiplier <= 1.40, 'Nonphysical drag multiplier');
      return lift + ' ' + (drag * multiplier).toFixed(10);
    });
    return prefix + rows.join('\n') + suffix;
  });
}

function execute(args, stdoutPath) {
  const start = performance.now();
  const result = spawnSync(process.execPath, args, {encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, timeout: 90000});
  writeFileSync(stdoutPath, result.stdout ?? '');
  writeFileSync(stdoutPath + '.stderr', (result.stderr ?? '') + (result.error ? String(result.error) : ''));
  return {status: result.status, signal: result.signal, seconds: (performance.now() - start) / 1000, stdout: result.stdout};
}

function assess(directory, params, reason) {
  const index = history.length;
  const roundStart = performance.now();
  const xml = index === 0 ? initial : model(params);
  mkdirSync(directory);
  writeFileSync(modelPath, xml);
  writeFileSync(directory + '/model.xml', xml);
  const polar = execute(checks.polar, directory + '/polar.json');
  const es = execute(checks.es, directory + '/es.tap');
  const me = execute(checks.me, directory + '/me.tap');
  const data = polar.status === 0 ? JSON.parse(polar.stdout) : null;
  const fit = data?.comparisons.filter(point => !excluded.has(point.speedKmh)) ?? [];
  if (data) assert.equal(fit.length, 10);
  const residuals = fit.map(point => point.sinkDeltaMps);
  const gates = {
    sweep: polar.status === 0 && data.polar.length === 131,
    fitPoint: fit.length > 0 && maxAbs(residuals) <= 0.040,
    fitRms: fit.length > 0 && rms(residuals) <= 0.025,
    minimumSink: Boolean(data && inBand(data.minimumSink.sinkMps, 0.44, 0.50)
      && inBand(data.minimumSink.targetCasKmh, 80, 90)),
    bestGlide: Boolean(data && inBand(data.bestGlide.glideRatio, 54, 58)
      && inBand(data.bestGlide.targetCasKmh, 100, 115)),
    es: es.status === 0,
    me: me.status === 0,
  };
  const score = fit.length > 0 ? rms(residuals) : null;
  const regressions = Object.keys(gates).filter(key => best?.gates[key] && !gates[key]);
  if (best && fit.length > 0) {
    for (const [i, point] of fit.entries()) {
      if (Math.abs(best.fit[i].sinkDeltaMps) <= 0.040 && Math.abs(point.sinkDeltaMps) > 0.040) {
        regressions.push('Previously passing fit point at ' + point.speedKmh + ' km/h');
      }
    }
  }
  const gained = Object.keys(gates).some(key => gates[key] && !best?.gates[key]);
  const accepted = index === 0 || (gates.sweep && regressions.length === 0 && (gained || score < best.fitRms));
  const commandStatus = {polar: polar.status, es: es.status, me: me.status};
  const commandSeconds = {polar: polar.seconds, es: es.seconds, me: me.seconds};
  const entry = {
    iteration: index, directory, reason, params, sha256: sha256(xml),
    fit, fitRms: score, fitMax: fit.length ? maxAbs(residuals) : null,
    minimumSink: data?.minimumSink ?? null, bestGlide: data?.bestGlide ?? null,
    gates, commandStatus, commandSeconds, regressions, accepted,
    disposition: index === 0 ? 'Initial baseline'
      : accepted ? 'Accepted as incumbent'
        : regressions.length ? 'Rejected for regression'
          : gates.sweep ? 'Rejected for no fit improvement' : 'Rejected for invalid sweep',
    seconds: (performance.now() - roundStart) / 1000,
  };
  history.push(entry);
  if (accepted) best = entry;
  writeFileSync(directory + '/assessment.json', JSON.stringify(entry, null, 2) + '\n');
  writeFileSync(evidence + '/history.json', JSON.stringify(history, null, 2) + '\n');
  console.log(JSON.stringify({iteration: index, params, fitRms: score, gates, disposition: entry.disposition}));
  return entry;
}

function fitPass(entry) {
  return Object.values(entry.gates).every(Boolean);
}

function proposal(anchor, sensitivities) {
  let a = 0, b = 0, c = 0, d = 0, e = 0;
  for (const [i, point] of anchor.fit.entries()) {
    const [x, y] = sensitivities.map(column => column[i]);
    a += x * x; b += x * y; c += y * y;
    d -= x * point.sinkDeltaMps; e -= y * point.sinkDeltaMps;
  }
  const determinant = a * c - b * b;
  assert(determinant > 1e-9, 'Fit sensitivities are not identifiable');
  return {update: [(c * d - b * e) / determinant, (a * e - b * d) / determinant], determinant};
}

if (!resume) mkdirSync(evidence);
const baseline = resume ? history[0] : assess(evidence + '/00-baseline', [0, 0], 'Measure seeded aircraft before proposing a change.');
assert(baseline.gates.sweep, 'Perturbed aircraft did not complete all 131 glides');
assert(!baseline.gates.fitPoint && !baseline.gates.fitRms, 'Perturbed aircraft must fail approved sink gates');
let stopReason = 'Iteration budget reached';
while (!resume && !fitPass(best) && history.length <= maxIterations - 2) {
  const anchor = best;
  const probes = [[-0.04, 0], [0, 0.05]];
  const sensitivities = [];
  for (const [axis, offset] of probes.entries()) {
    const index = history.length;
    const dir = evidence + '/' + String(index).padStart(2, '0') + '-candidate';
    const params = anchor.params.map((value, i) => bound(value + offset[i], limits[i]));
    const step = params[axis] - anchor.params[axis];
    if (Math.abs(step) < 1e-9) {
      stopReason = 'Sensitivity step reached parameter bound';
      break;
    }
    const candidate = assess(dir, params, axis === 0
      ? 'Probe overall clean drag. A broadly positive residual warrants a reduction in drag.'
      : 'Probe drag variation with lift coefficient to separate low- and high-speed errors.');
    if (fitPass(best)) break;
    if (!candidate.gates.sweep) {
      stopReason = 'Numerically invalid sensitivity probe';
      break;
    }
    sensitivities.push(candidate.fit.map((point, i) => (point.sinkDeltaMps - anchor.fit[i].sinkDeltaMps) / step));
  }
  if (fitPass(best) || sensitivities.length !== 2) break;
  const {update, determinant} = proposal(anchor, sensitivities);
  const index = history.length;
  const params = anchor.params.map((value, i) => bound(value + update[i], limits[i]));
  if (params.every((value, i) => Math.abs(value - anchor.params[i]) < 1e-5)) {
    stopReason = 'Bounded least-squares update converged without passing all gates';
    break;
  }
  const dir = evidence + '/' + String(index).padStart(2, '0') + '-candidate';
  assess(dir, params, {strategy: 'Bounded equal-weight least squares on ten signed fit residuals.',
    anchor: anchor.iteration, sensitivities, determinant, unconstrainedUpdate: update});
}
if (resume && !fitPass(best)) {
  const anchor = best;
  const missing = Object.keys(anchor.gates).filter(key => !anchor.gates[key]);
  const bridge = history.filter(trial => trial.gates.sweep && missing.every(key => trial.gates[key]))
    .sort((a, b) => a.fitRms - b.fitRms)[0];
  if (bridge) {
    let lo = 0;
    let hi = 1;
    while (!fitPass(best) && history.length <= maxIterations) {
      const fraction = (lo + hi) / 2;
      const params = anchor.params.map((value, i) => value + fraction * (bridge.params[i] - value));
      const index = history.length;
      const trial = assess(evidence + '/' + String(index).padStart(2, '0') + '-candidate', params, {
        strategy: 'Bisect between the fit incumbent and the best earlier probe satisfying the missing gate.',
        missing, anchor: anchor.iteration, bridge: bridge.iteration, fraction,
      });
      if (missing.every(key => trial.gates[key])) hi = fraction;
      else lo = fraction;
    }
  } else {
    stopReason = 'No measured candidate brackets the remaining gate';
  }
}
if (fitPass(best)) stopReason = 'All fitting and shared regression gates passed. Frozen selection for reserved validation.';
copyFileSync(best.directory + '/model.xml', modelPath);
copyFileSync(modelPath, evidence + '/selected.xml');
writeFileSync(evidence + '/selection.json', JSON.stringify({
  maxIterations, startUTC, stopUTC: new Date().toISOString(),
  seconds: (former?.seconds ?? 0) + (performance.now() - runStart) / 1000,
  elapsedSeconds: (Date.now() - Date.parse(startUTC)) / 1000,
  selectedIteration: best.iteration, selectionSha256: best.sha256, fitPass: fitPass(best), stopReason,
  fitExcludedKmh: [...excluded], commands: checks,
  frozenInputs: Object.fromEntries(Object.values(checks).map(args => args.at(-1)).concat(
    ['initial.xml', 'package-lock.json', 'arcus-s-trim.js', 'aircraft/as33-me/drive.js', 'aerotow-physics.js'],
  ).map(path => [path, sha256(readFileSync(path))])),
}, null, 2) + '\n');
