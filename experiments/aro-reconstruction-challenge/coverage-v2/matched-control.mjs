import fs from 'node:fs';

const [originalFile, refreshedFile, output] = process.argv.slice(2);
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const original = read(originalFile);
const refreshed = read(refreshedFile);
const old = original.results.find(v => v.id === 'C03');
const current = refreshed.results.find(v => v.id === 'C03');
if (original.browser.browserVersion !== refreshed.browser.browserVersion ||
    original.gpu !== refreshed.gpu ||
    original.sampleWindowMs !== refreshed.sampleWindowMs ||
    original.repeats !== refreshed.repeats ||
    !old || !current || current.windows.length !== 3) {
  throw Error('Unmatched refreshed renderer, settings or C03 capture');
}
const a = old.medians, b = current.medians;
if (a.drawsP95 !== b.drawsP95 || a.trianglesP95 !== b.trianglesP95 ||
    b.gapP95Ms > 18.5 || b.gapP99Ms > 25 || b.cpuP95Ms > 12) {
  throw Error('Refreshed C03 did not reproduce the stable rendering workload and timing profile');
}
const results = original.results.map(v => v.id === 'C03' ? current : v);
const control = {...original,results,
  refreshedView:'C03',originalControl:originalFile,refreshedControl:refreshedFile};
fs.writeFileSync(output,JSON.stringify(control,null,2)+'\n');
console.log('C03 control CPU p95 '+b.cpuP95Ms+' ms, cap '+Math.min(12,b.cpuP95Ms*1.15).toFixed(3)+' ms.');
