from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import json
import sys

root = Path(sys.argv[1])
records = []
for variant in ("baseline", "candidate"):
    native = root / variant / "reports/native-flight"
    progress = native / "bjorli-progress.json"
    for path in [progress, *native.glob("bjorli-complete-*.json")]:
        try:
            stat = path.stat()
            data = json.loads(path.read_text())
            step = int(parse_qs(urlparse(data["benchRequest"]).query)["benchstep"][0])
        except (OSError, KeyError, ValueError):
            continue
        records.append(dict(variant=variant, complete=path!=progress, step=step, phase=data.get("phase"),
                            stampUtc=datetime.fromtimestamp(stat.st_mtime,timezone.utc).isoformat(),
                            frames=data.get("frames") if path==progress else None))
done = sorted(r["step"] for r in records if r["complete"])
current = max((r for r in records if not r["complete"]), key=lambda r:r["stampUtc"], default=None)
print(json.dumps(dict(completed=done, current=current)))
