// Reuse the existing C3 screen-space raycast fixture in the staged viewer.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.LX_OUTPUT;
const runner=fs.readFileSync(path.resolve(__dirname,'../../tmp/lx-run/lab/controls.cjs'),'utf8')
 .replace('4197','4198').replace("'c3/gestures.json'","process.env.LX_OUTPUT+'/gestures.json'")
 .replace("await record('start');","await record('start');await p.screenshot({path:process.env.LX_OUTPUT+'/physical.png'});")
 .replace('await p.mouse.move(647,348);',"await p.mouse.move(647,348);");
const script=path.join(out,'physical.cjs');
fs.writeFileSync(script,runner);
require('node:child_process').execFileSync(process.execPath,[script],{stdio:'inherit'});
const log=JSON.parse(fs.readFileSync(path.join(out,'gestures.json')));
const wheels=log.filter(p=>p.label===578).map(p=>p.volume);
console.log('Shift-wheel',wheels,'panel comparisons',log.filter(p=>p.equal!==null).length);
assert.deepEqual(wheels,[51,50]);
assert(log.every(p=>p.equal!==false));
