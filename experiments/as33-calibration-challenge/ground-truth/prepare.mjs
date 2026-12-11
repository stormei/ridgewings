import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';

const [source, destination, manifest] = process.argv.slice(2);
const seed = 20261210;
let state = seed;
function random() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return state / 2 ** 32;
}

const xml = readFileSync(source, 'utf8');
const level = 0.13 + 0.05 * random();
const tilt = (random() < 0.5 ? -1 : 1) * (0.035 + 0.045 * random());
const table = /(<independentVar lookup="row">aero\/as33-cl<\/independentVar>\s*<tableData>\n)([\s\S]*?)(\n<\/tableData>)/;
const entries = [];
const perturbed = xml.replace(table, (_, prefix, data, suffix) => {
  const rows = data.split('\n').map(line => {
    const [cl, cd] = line.trim().split(/\s+/).map(Number);
    const factor = 1 + level + tilt * Math.max(-1, Math.min(1, cl - 0.7));
    const changed = Number((cd * factor).toFixed(10));
    entries.push({cl, originalCd: cd, perturbedCd: changed, factor});
    return cl + ' ' + changed;
  });
  return prefix + rows.join('\n') + suffix;
});
if (entries.length < 10 || perturbed === xml) throw new Error('Clean drag polar table unavailable');
const hash = text => createHash('sha256').update(text).digest('hex');
writeFileSync(destination, perturbed, {flag: 'wx'});
writeFileSync(manifest, JSON.stringify({
  seed, prng: '32-bit LCG, multiplier 1664525, increment 1013904223',
  groundTruth: 'Preparation only. Excluded from the calibration process.',
  originalSha256: hash(xml), perturbedSha256: hash(perturbed), level, tilt, entries,
}, null, 2) + '\n', {flag: 'wx'});
