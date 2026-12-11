import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';

const start = performance.now();
const chosen = JSON.parse(readFileSync('evidence/selection.json'));
const modelPath = 'public/jsbsim-data/aircraft/as33/as33.xml';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(readFileSync(modelPath)), chosen.selectionSha256);
assert.equal(sha(readFileSync('evidence/selected.xml')), chosen.selectionSha256);
for (const [path, hash] of Object.entries(chosen.frozenInputs)) {
  assert.equal(sha(readFileSync(path)), hash, path + ' changed after selection');
}
mkdirSync('evidence/validation');
const dir = 'evidence/validation/';
function execute(args, file) {
  const started = performance.now();
  const result = spawnSync(process.execPath, args, {encoding: 'utf8', timeout: 90000, maxBuffer: 4 * 1024 * 1024});
  writeFileSync(dir + file, result.stdout ?? '');
  writeFileSync(dir + file + '.stderr', (result.stderr ?? '') + (result.error ? String(result.error) : ''));
  return {args, status: result.status, seconds: (performance.now() - started) / 1000};
}
const polar = execute(chosen.commands.polar, 'polar.json');
const es = execute(chosen.commands.es, 'es.tap');
const me = execute(chosen.commands.me, 'me.tap');
const reserved = chosen.fitPass
  ? execute(['verify-reserved-speeds.mjs'], 'reserved-altitude-loss.json') : null;
const prior = JSON.parse(readFileSync('evidence/history.json'))[chosen.selectedIteration];
const data = polar.status === 0 ? JSON.parse(readFileSync(dir + 'polar.json')) : null;
const repeatIdentical = Boolean(data && readFileSync(dir + 'polar.json').equals(readFileSync(prior.directory + '/polar.json')));
const reservedData = reserved?.status === 0 ? JSON.parse(readFileSync(dir + 'reserved-altitude-loss.json')) : null;
const summary = {
  polar, es, me, reserved, repeatIdentical, reservedData,
  reservedScriptSha256: sha(readFileSync('verify-reserved-speeds.mjs')),
  seconds: (performance.now() - start) / 1000,
};
writeFileSync(dir + 'results.json', JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary));
