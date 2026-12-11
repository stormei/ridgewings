#!/bin/sh
set -eu
stage=${1:?pass the disposable scene}
name=${2:?pass an arm name}
route=${3:?"pass the frozen Årø route"}
test -f "$stage/.aro-disposable"
experiment=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output="$stage/stability/$name"
test ! -e "$output"
mkdir -p "$output"
node --input-type=module - "$experiment/cameras.json" "$output" <<'JS'
import fs from 'node:fs';
const [source, output] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(source, 'utf8'));
const order = Array.from({length:8}, (_, i) => 'C0'+(i+1));
if (config.views.map(view => view.id).join() !== order.join()) {
  throw Error('Expected the frozen C01–C08 calibration sequence');
}
for (const [name, views] of [['ground',config.views.slice(0,6)],['approaches',config.views.slice(6)]]) {
  fs.writeFileSync(output+'/'+name+'.json',JSON.stringify({...config,views}));
}
JS
export ARO_WARMUP_MS=5000 ARO_SAMPLE_MS=12000 ARO_REPEATS=3
for group in ground approaches; do
  node "$experiment/capture.mjs" "$output/$group.json" "$output/$group" "$route"
done
node "$experiment/phase2/combine-captures.mjs" "$output/browser-baseline.json" \
  "$output/ground/browser-baseline.json" "$output/approaches/browser-baseline.json"
node "$experiment/summarize.mjs" "$output/browser-baseline.json" "$output/performance.json"
