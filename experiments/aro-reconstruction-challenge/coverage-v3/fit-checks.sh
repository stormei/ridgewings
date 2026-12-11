#!/bin/sh
set -eu
stage=${1:?pass disposable stage}
run=${2:?pass the completed fit capture name}
experiment=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
repo=$(CDPATH= cd -- "$experiment/../.." && pwd)
out="$stage/phase2-fit/coverage-v3"
reports="$experiment/coverage-v3/evidence/fit"
capture="$stage/stability/$run"
baseline="$stage/phase2-validator/c04"
control_performance=${3:-"$experiment/c04/evidence/baseline/performance.json"}
reports=${4:-"$reports"}
reference="$repo/reference-only/aro-baseline-reserved"
source="$repo/source-data/coastline/molde-wide-candidates.json"
python="$repo/.venv-terrain/bin/python"
mkdir -p "$reports"
printf '{"blocks":[]}\n' > "$out/full-aoi.json"
export PYTHONDONTWRITEBYTECODE=1
"$python" "$experiment/measure.py" "$baseline/baseline-geometry.json" \
 "$stage/stability/c04-control/ground/terrain-samples.json" "$reference" "$source" \
 "$out/fit-baseline.json" "$out/full-aoi.json"
"$python" "$experiment/measure.py" "$out/candidate-geometry.json" \
 "$capture/ground/terrain-samples.json" "$reference" "$source" \
 "$out/fit-candidate.json" "$out/full-aoi.json"
"$python" - "$experiment" "$out" "$baseline" "$capture" "$reports" "$control_performance" <<'PY'
import json,sys
from pathlib import Path
experiment,out,baseline,capture,reports,control_performance=map(Path,sys.argv[1:])
sys.path.insert(0,str(experiment/'phase2'))
from gates import evaluate

def read(path):
 return json.loads(path.read_text())

def rows(path):
 return {item['id']:item for item in read(path)}

archive=experiment/'phase2/evidence'
cloud=read(archive/'candidate-02/cloud-fit.json')
previous=rows(baseline/'candidate-geometry.json')
current=rows(out/'candidate-geometry.json')
priority_unchanged=all(previous[int(i)]==current[int(i)] for i in cloud['rows'])
checks=evaluate(read(out/'fit-baseline.json'),read(out/'fit-candidate.json'),
                read(control_performance),read(capture/'performance.json'),
                read(archive/'baseline/cloud-baseline.json'),cloud)
candidate_inventory=read(out/'fit-candidate.json')['completeness']
checks.append(dict(name='All 775 prior OSM buildings retained',
                   passed=candidate_inventory['matched']==candidate_inventory['mappedWays']==775,
                   value=candidate_inventory))
checks.append(read(out/'known-fit.json'))
contact=read(out/'detail-contact.json')
checks.append(dict(name='Added building footing gaps', passed=len(contact)==3 and
                   all(row['n']>0 and row['maxGapM']<=.25 for row in contact.values()),value=contact))

v04=read(out/'v04/browser-baseline.json')['views']
v04_run=v04[0]['runs'][0]
checks.append(dict(name='Reserved V04 runway clear', passed=len(v04)==1 and v04[0]['id']=='V04'
                   and v04_run['valid'] and v04_run['status'].get('vessels',{}).get('onRunway')==0,
                   value=v04_run['status'].get('vessels')))
checks.append(dict(name='Priority roof meshes byte-equivalent in the export',passed=priority_unchanged))
views=read(capture/'browser-baseline.json')['views']
vessels={v['id']:[r['status'].get('vessels') for r in v['runs']] for v in views}
clear=len(vessels)==8 and all(len(states)==3 and all(s and s['onRunway']==0 and (s['visible']>0 or s.get('stationaryScene') is True) for s in states) for states in vessels.values())
checks.append(dict(name='No vessel projected onto runway',passed=clear,value=vessels))
summary={k:{name:read(out/f'fit-{k}.json')[name] for name in ('footprint','terrain','geometry','completeness')}
         for k in ('baseline','candidate')}
(reports/'geometry-summary.json').write_text(json.dumps(summary,indent=2)+'\n')
expected={f'C0{i}' for i in range(1,9)}
rendered={view['id'] for view in views}
calibration_ok=rendered==expected and len(views)==8 and all(
    len(view['runs'])==3 and all(run['valid'] for run in view['runs']) for view in views)
checks.append(dict(name='Eight complete WebGL-error-free calibration captures', passed=calibration_ok))
(reports/'gates.json').write_text(json.dumps(checks,indent=2)+'\n')
for check in checks:
 print('PASS' if check['passed'] else 'FAIL', check['name'])
raise SystemExit(0 if all(check['passed'] for check in checks) else 1)
PY
