"""Create the pre-unsealing commitment only for a complete passing fit."""
import hashlib
import json
from pathlib import Path
import sys

report, runtime, baseline, candidate, output = map(Path, sys.argv[1:])
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
gates = report/'gates.json'
data = json.loads(gates.read_text())
expected = {f'Render performance C0{i}' for i in range(1,9)}
if not expected.issubset({row['name'] for row in data}) or not all(row['passed'] for row in data):
    raise SystemExit('Fit did not qualify; holdout remains sealed.')
scorer = Path(__file__).with_name('score-holdout.py')
out = {
    'status':'passed-fit', 'fitGatesSha256':sha(gates),
    'baselineGeometrySha256':sha(baseline), 'candidateGeometrySha256':sha(candidate),
    'scorerSha256':sha(scorer),
    'runtimeSha256':{str(p.relative_to(runtime)):sha(p) for p in sorted(runtime.iterdir()) if p.is_file()},
}
output.write_text(json.dumps(out,indent=2)+'\n')
print('Frozen passing geometry and runtime.')
