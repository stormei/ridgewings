"""Summarize separate instrumented flights without modifying the browser gate."""
import json
from pathlib import Path
import sys
from urllib.parse import parse_qs, urlsplit

root = Path(sys.argv[1])
runs = []
for path in root.glob("profile-*/reports/native-flight/bjorli-*.json"):
    if path.name == "bjorli-progress.json":
        continue
    capture = json.loads(path.read_text())
    query = parse_qs(urlsplit(capture["benchRequest"]).query)
    variant = path.parents[2].name.removeprefix("profile-")
    weather = {}
    for line in (capture.get("weatherAttribution") or "").splitlines():
        cells = [value.strip() for value in line.split("|")]
        if len(cells) != 6 or not cells[1].isdigit():
            continue
        name, calls, mean, p95, maximum, per_second = cells
        weather[name] = dict(calls=int(calls), meanMs=float(mean), p95Ms=float(p95),
                             maxMs=float(maximum), elapsedMsPerSecond=float(per_second))
    runs.append(dict(step=int(query["benchstep"][0]), mode=query["benchdiag"][0], variant=variant,
                     elapsedMs=capture.get("elapsedMs"), stages=capture.get("cpuAttribution"),
                     weather=weather, invalid=capture.get("reason"), filename=path.name))
assert len({row["step"] for row in runs}) == len(runs), "Duplicate instrumented flight step"
print(json.dumps(sorted(runs, key=lambda row: row["step"]), indent=2))
