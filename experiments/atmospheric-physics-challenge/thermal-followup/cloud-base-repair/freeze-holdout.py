"""Bind opaque inputs, approved files, browser pass, and the selected runtime."""
from hashlib import sha256
from datetime import datetime, timezone
from pathlib import Path
import json

root = Path(__file__).resolve().parent
def read(name):
    return json.loads((root / name).read_text())

historical = read("reserved-inputs.json")
experiment = read("experiment-freeze.json")
selected = read("browser-selection.json")["browserCandidate"]
browser = read("browser-results.json")
assert not browser["failures"]
assert all(browser["modes"][mode]["decision"] == "pass"
           and browser["modes"][mode]["eligiblePairs"] == 5 for mode in ("off", "on"))
target = root / "held-out"
digest = lambda path: sha256(path.read_bytes()).hexdigest()
evaluation = {file.name: digest(file) for file in
              (target / "evaluate.py", target / "field-model.mjs", target / "approved-protocol.md")}
for name, digest_value in evaluation.items():
    original_name = "proposed-protocol.md" if name == "approved-protocol.md" else name
    expected, = (value for key, value in experiment["protocolAndDevelopmentSha256"].items()
                 if Path(key).name == original_name)
    assert expected == digest_value
record = dict(frozenAtUtc=datetime.now(timezone.utc).isoformat(), stable=historical["historicalControl"],
              candidate=selected, screenOrder=dict(cloudTopped=historical["dateOrder"], clear=[]),
              inputSha256=historical["inputSha256"], evaluationSha256=evaluation,
              browserScoreSha256=digest(root / "browser-results.json"))
with (target / "freeze.json").open("x") as output:
    output.write(json.dumps(record, indent=2) + "\n")
