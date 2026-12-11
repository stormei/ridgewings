"""Freeze the passing export, runtime and scoring rules before cohort access."""
import hashlib
import json
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
gates, runtime, prior, candidate, output = map(Path,sys.argv[1:])
checks = json.loads(gates.read_text())
expected = {f'Render performance C0{i}' for i in range(1,9)}
expected.update({'Reserved V04 runway clear', 'Opened fit sites and unchanged prior geometry',
                 'Eight complete WebGL-error-free calibration captures', 'All 775 prior OSM buildings retained'})
if not expected <= {row['name'] for row in checks} or not all(row['passed'] for row in checks):
    raise SystemExit('Fit did not pass. Cohort remains sealed.')
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
manifest = json.loads((here/'fresh-holdout-commitment.json').read_text())
selection = dict(
    status='passed-fit', fitGatesSha256=sha(gates), baselineGeometrySha256=sha(prior),
    candidateGeometrySha256=sha(candidate), scorerSha256=sha(here/'score-fresh.py'),
    matchRulesSha256=sha(here.parent/'coverage-v2'/'score-holdout.py'),
    holdoutSha256=manifest['freshCohortSha256'],
    runtimeSha256={p.name:sha(p) for p in sorted(runtime.iterdir()) if p.is_file()})
with output.open('x') as file:
    json.dump(selection,file,indent=2)
    file.write('\n')
print('Fit and scoring rules frozen.')
