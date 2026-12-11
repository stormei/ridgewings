"""Create the standalone report from the frozen evaluator's measured results."""
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load(name):
    return json.loads((ROOT / name).read_text())


def fmt(value):
    return "—" if value is None else f"{value:.3f}"


frozen = load("freeze.json")
qualification = load("coverage.json")["coverage"]
result = load("result.json")
assert result["candidate"] == frozen["candidate"]
assert len(result["scores"]) == 1
case = result["scores"][0]
assert next(row for row in qualification if row["decision"] == "qualified")["date"] == case["date"]
limit = case["observedProfileSpreadRms"]
base, candidate = (case[name] for name in ("baseline", "candidate"))
wind_pass = candidate["error"] < base["error"] and candidate["error"] <= limit
cloud_decision = case["cloudDecision"]
decision = "Pass" if wind_pass and cloud_decision == "pass" else (
    "Fail" if not wind_pass or cloud_decision == "fail" else "Inconclusive"
)
cloud = load("observed.json")
assert cloud["date"] == case["date"]
for model in (base, candidate):
    if "cloudBase" in model:
        assert model["cloudBase"]["observedM"] == cloud["observedM"]
        assert model["cloudBase"]["spreadM"] == cloud["spreadM"]
date = f'{case["date"][:4]}-{case["date"][4:6]}-{case["date"][6:]}'
finish = (ROOT / "replay-ended-utc.txt").read_text().strip()
elapsed = next(line.split()[1] for line in (ROOT / "replay.log").read_text().splitlines()
               if line.startswith("real "))


def time_text(hour):
    minutes = round(hour * 60)
    return f"{minutes//60:02d}:{minutes%60:02d}"


coverage_rows = "".join(
    f'<tr><th>{row["date"]}</th><td>{row["usableForcingWindows"]}</td>'
    f'<td>{row.get("pairedWindows","—")}</td><td>{row.get("commonLevels","—")}</td>'
    f'<td>{escape(row["decision"].title())}</td></tr>'
    for row in qualification
)
windows = ", ".join(time_text(hour) for hour in case["endHours"])
traces = [("Observed",case["observedProfile"],"#15394d"),
          ("Stable",base["profile"],"#ac4b25"),("Optimized",candidate["profile"],"#007660")]
xmax = max(max(trace) for _, trace, _ in traces)
grid = []
for tick in range(5):
    x = 62 + 414 * tick / 4
    y = 257 - 213 * tick / 4
    grid.append(f'<path d="M{x:.1f} 44V257M62 {y:.1f}H476" stroke="#dbe5ec"/>'
                f'<text x="{x:.1f}" y="279" text-anchor="middle">{xmax*tick/4:.2f}</text>'
                f'<text x="48" y="{y+4:.1f}" text-anchor="end">{tick/4:g}</text>')
paths = []
for index, (label, trace, color) in enumerate(traces):
    points = " ".join(f"{62+414*variance/xmax:.2f},{257-213*height:.2f}"
                      for height, variance in zip(case["levels"], trace))
    paths.append(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="2.5"/>'
                 f'<text x="{65+139*index}" y="23" fill="{color}">{label}</text>')
cloud_base_rows = []
for label, data in (("Stable", base), ("Optimized", candidate)):
    info = data.get("cloudBase", {})
    bias = info["simulatedM"] - info["observedM"] if info else None
    cloud_base_rows.append(f'<tr><th>{label}</th><td>{fmt(info.get("simulatedM"))}</td><td>{fmt(bias)}</td>'
                           f'<td>{info.get("simulatedCount","—")}</td></tr>')

document = f"""<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flightline independent low-cloud validation</title>
<style>
html{{background:#f5f8fa;color:#173041;font:16px/1.55 system-ui,sans-serif}}
body{{max-width:62rem;margin:3rem auto;padding:0 1rem}}
h1,h2{{line-height:1.15}}h2{{margin-top:2rem}}
table{{background:#fff;border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}
th,td{{padding:.55rem;text-align:left;border-bottom:1px solid #d5e1e8}}
svg{{display:block;width:100%;max-width:35rem;fill:#193642;font:13px system-ui,sans-serif}}
a{{color:#08646b}}.table{{overflow:auto}}
</style>
<h1>Independent low-cloud validation</h1>
<p><strong>Frozen holdout result: {decision}.</strong> Falkenberg–Lindenberg on {date} was the first eligible date in a frozen chronological list of {len(frozen["screenOrder"]["cloudTopped"])} untouched dates. The comparison uses stable <code>{frozen["stable"][:7]}</code> and optimized <code>{frozen["candidate"][:7]}</code>. No merge or source change to either simulator revision occurred.</p>
<p>{case["pairedWindows"]} valid half-hour windows ending at {windows} UTC. {case["commonLevels"]} normalized lidar heights were common below the window-specific median cloud bases. Evaluation used real forcing, the same five seeds, and the existing steady half-hour replay. It took {float(elapsed)/60:.2f} minutes and finished at {finish}.</p>
<h2>Below-cloud wind variance</h2>
<p>Normalized RMSE must improve on stable and stay within the RMS spread of the observed within-day profiles. Gate result <strong>{"Pass" if wind_pass else "Fail"}</strong>.</p>
<table><thead><tr><th>Stable normalized RMSE</th><th>Optimized normalized RMSE</th><th>Observed RMS spread limit</th></tr></thead>
<tbody><tr><td>{fmt(base["error"])}</td><td>{fmt(candidate["error"])}</td><td>{fmt(limit)}</td></tr></tbody></table>
<svg viewBox="0 0 510 315" role="img" aria-label="Wind variance profile against independent lidar">
{"".join(grid+paths)}<text x="268" y="306" text-anchor="middle">Normalized wind variance (σ²w / w*²)</text>
<text transform="translate(12 154) rotate(-90)" text-anchor="middle">Normalized height (z / zi)</text></svg>
<h2>Low-cloud base</h2>
<p>Observed median <strong>{fmt(cloud["observedM"])} m AGL</strong> from {cloud["cloudBaseCount"]} qualified Cloudnet reports. The absolute median error must be at most the observed interquartile width of <strong>{fmt(cloud["spreadM"])} m</strong>. Gate result <strong>{escape(cloud_decision.title())}</strong>.</p>
<table><thead><tr><th>Revision</th><th>Median base (m AGL)</th><th>Signed bias (m)</th><th>Modeled base samples</th></tr></thead>
<tbody>{"".join(cloud_base_rows)}</tbody></table>
<p>Both revisions use the same sounding-based condensation-height calculation. The equal median bases in this replay leave the cloud-base bias unresolved even though the candidate improved vertical-wind variance.</p>
<h2>Chronological coverage</h2>
<p>The scan ended at the first eligible date. It screened coverage before model scoring. The lidar and Cloudnet have different footprints, and half-hours from the same episode are correlated.</p>
<div class="table"><table><thead><tr><th>Date</th><th>Forced windows</th><th>Paired windows</th><th>Common heights</th><th>Coverage</th></tr></thead>
<tbody>{coverage_rows}</tbody></table></div>
<p><a href="result.json">Measured scores and profiles</a> · <a href="observed.json">Observed cloud bases by half-hour</a> · <a href="coverage.json">Coverage by half-hour</a> · <a href="freeze.json">Frozen evidence manifest</a> · <a href="method.md">Method and observation sources</a> · <a href="README.md">Reproduction</a> · <a href="protocol.bundle">Versioned protocol</a></p>
</html>
"""
(ROOT / "index.html").write_text(document)
