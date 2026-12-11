"""Render the release checks without mixing evidence from different revisions."""
from datetime import datetime
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load(path):
    return json.loads((ROOT / path).read_text())


def number(value, pattern=".3g"):
    return "—" if value is None else format(value, pattern)


def profile_plot(title, case):
    if "observedProfile" not in case:
        return ""
    traces = (
        ("Observed", "#132e36", case["observedProfile"]),
        ("Stable", "#a3501b", case["baseline"]["profile"]),
        ("Candidate", "#087e83", case["candidate"]["profile"]),
    )
    x_max = max(max(values) for _, _, values in traces)
    x_max = max(0.1, (int(x_max * 10) + 1) / 10)
    x_at = lambda value: 61 + value / x_max * 348
    y_at = lambda level: 223 - level * 177
    grid = []
    for tick in range(5):
        level = tick / 4
        y = y_at(level)
        grid.append(f'<path d="M61 {y:.1f}H409"/><text x="49" y="{y+4:.1f}" text-anchor="end">{level:.2f}</text>')
    for tick in range(5):
        value = x_max * tick / 4
        x = x_at(value)
        grid.append(f'<path d="M{x:.1f} 46V223"/><text x="{x:.1f}" y="244" text-anchor="middle">{value:.2f}</text>')
    lines, labels = [], []
    for index, (label, color, values) in enumerate(traces):
        points = " ".join(f"{x_at(value):.2f},{y_at(level):.2f}" for level, value in zip(case["levels"], values))
        lines.append(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="2.5"/>')
        x = 60 + index * 118
        labels.append(f'<path d="M{x} 22h18" stroke="{color}" stroke-width="2.5"/>'
                      f'<text x="{x+23}" y="26">{label}</text>')
    return (f'<figure><figcaption>{escape(title)}</figcaption>'
            f'<svg viewBox="0 0 440 280" role="img" aria-label="{escape(title)} vertical wind variance">'
            f'<g class="grid">{"".join(grid)}</g>{"".join(lines)}{"".join(labels)}'
            '<text x="235" y="271" text-anchor="middle">Normalized variance (σ²w / w*²)</text>'
            '<text transform="translate(13 132) rotate(-90)" text-anchor="middle">Normalized height (z / zi)</text>'
            '</svg></figure>')


browser = load("browser-results.json")
wet = load("shallow-results.json")["cases"][0]
dry = load("../approved-run/field-results.json")["cases"][0]
assert wet["date"] == "20210627"
assert load("shallow-freeze.json")["candidate"] == "bd530b90ae378331c4ec869aa4d0be3509491500"
rows = []
for label, case in zip(("Clear air", "Shallow cumulus"), (dry, wet)):
    supplemental = " · local eddy-covariance forcing" if label == "Shallow cumulus" else ""
    baseline_error = case.get("baseline", {}).get("error")
    candidate_error = case.get("candidate", {}).get("error")
    spread = case.get("observedProfileSpreadRms")
    profile_decision = case["decision"]
    if None not in (baseline_error, candidate_error, spread):
        profile_decision = "pass" if candidate_error < baseline_error and candidate_error <= spread else "fail"
    rows.append(f"""<tr><th scope="row">{label}{supplemental}</th>
<td>{case.get("pairedWindows",case.get("usableForcingWindows","—"))}</td>
<td>{case.get("commonLevels", "—")}</td><td>{number(baseline_error)}</td><td>{number(candidate_error)}</td>
<td>{number(spread)}</td><td>{escape(profile_decision.capitalize())}</td></tr>""")
field_rows = "".join(rows)
profiles = profile_plot("Clear air", dry) + profile_plot("Shallow cumulus", wet)

rows = []
for mode in ("off","on"):
    data = browser["modes"][mode]
    rows.append(f"""<tr><th scope="row">{mode.capitalize()}</th><td>{data["eligiblePairs"]}/5</td>
<td>{number(data["baselineMedianP95"],".2f")}</td><td>{number(data["candidateMedianP95"],".2f")}</td>
<td>{number(data["exploratoryRatio"],".3f")}</td><td>{escape(data["decision"].capitalize())}</td></tr>""")
browser_rows = "".join(rows)
browser_started = datetime.fromisoformat((ROOT / "browser-started-utc.txt").read_text().strip().replace("Z", "+00:00"))
browser_ended = datetime.fromisoformat((ROOT / "browser-ended-utc.txt").read_text().strip().replace("Z", "+00:00"))
browser_wall_minutes = (browser_ended - browser_started).total_seconds() / 60
browser_sample_minutes = sum((run["elapsedMs"] or 0) for run in browser["runs"]) / 60000
eligible_pairs = [pair for pair in browser["pairs"] if pair["eligible"]]
max_start = max(pair["startDeltaM"] for pair in eligible_pairs)
max_end = max(pair["endDeltaM"] for pair in eligible_pairs)
field_runtime = ""
field_log = ROOT / "shallow-execution.log"
if field_log.exists():
    wall = next((line.split()[1] for line in field_log.read_text().splitlines()
                 if line.startswith("real ")), None)
    if wall:
        field_runtime = f"<p>The shallow-cumulus replay took {float(wall):.1f} seconds.</p>"

wet_note=wet.get("reason","")
if wet.get("cloudDecision"):
    cloud=wet.get("candidate",{}).get("cloudBase")
    if cloud:
        wet_note += (f' The modeled median cloud base was {cloud["simulatedM"]:.0f} m AGL. '
                     f'The observed median was {cloud["observedM"]:.0f} m AGL, with an interquartile width '
                     f'of {cloud["spreadM"]:.0f} m. The cloud-base gate scored {wet["cloudDecision"]}.')
    else:
        wet_note += " The cloud-base gate remains inconclusive."
audit = load("cloud-base-audit.json")["windows"]
base_count = sum(window["cloudBaseSamples"] for window in audit)
low_count = sum(window["cloudBasesAtOrBelowInversion"] for window in audit)
ice_count = sum(window["classificationCountsAtNearestBaseBin"].get("4", 0) for window in audit)
audit_note = (f"The Cloudnet variable pools cloud layers. Only {low_count} of {base_count} reported bases "
              f"were at or below the sounding-derived inversion. The closest classified range bin contained ice "
              f"at {ice_count} of the reported bases. The frozen all-cloud score is recorded as failed. "
              "Its target cannot establish shallow-cumulus cloud-base accuracy. No alternative cloud score was computed.")
profile_gate = wet["decision"] == "pass" and wet.get("cloudDecision") == "pass"
approved = profile_gate and all(row["decision"] == "pass" for row in browser["modes"].values())
decision = "The frozen release checks passed." if approved else "Keep the candidate isolated."
reason = ("The 8/10 target remains unverified because a field or browser gate has not passed."
          if not approved else "The candidate met the agreed clear-air, shallow-cumulus and browser gates. Individual thermal lifecycle realism remains a separate scientific question.")
optimization_section = ""
if (ROOT / "sampling-results.json").exists() and (ROOT / "sampling-results.json").stat().st_size:
    optimized = load("sampling-results.json")
    optimization_rows = "".join(
        f'<tr><th scope="row">{escape(row["preset"].capitalize())}</th><td>{row["points"]}</td>'
        f'<td>{number(row["medianFrozenMs"], ".1f")}</td><td>{number(row["medianOptimizedMs"], ".1f")}</td>'
        f'<td>{row["frozenTerrainReads"]:,}</td><td>{row["optimizedTerrainReads"]:,}</td></tr>'
        for row in optimized
    )
    regression = (ROOT / "optimization-regression-summary.txt")
    regression_note = f"<p>{escape(regression.read_text().strip())}</p>" if regression.exists() else ""
    build_result = ROOT / "optimization-build.exit"
    build_note = ""
    if build_result.exists() and build_result.read_text().strip() == "0":
        build_note = ("<p>Vite bundled the simulator and viewer entry points in the isolated fixture with "
                      "public-asset copying disabled. The first two attempts exposed missing fixture files "
                      "and path resolution through linked aircraft assets. Restoring the fixture inputs "
                      "and preserving symlinks resolved the build. "
                      '<a href="optimization-build.log">Final build log</a></p>')
    optimization_section = f"""
<h2>Separate sampling optimization</h2>
<p>The isolated cache and terrain-query changes preserve exact sampled wind values across the listed cases. Timing covers each full sampling batch. The matched browser results above apply to the original frozen candidate. This revision has no matched browser score.</p>
<table><thead><tr><th>Preset</th><th>Samples</th><th>Frozen median (ms)</th><th>Optimized median (ms)</th><th>Frozen terrain reads</th><th>Optimized terrain reads</th></tr></thead><tbody>{optimization_rows}</tbody></table>
{regression_note}
{build_note}
<p><a href="sampling-results.json">Headless timings and parity hashes</a> · <a href="sampling-performance.patch">Optimization patch</a> · <a href="optimization.bundle">Isolated commit bundle</a></p>
"""
document = f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flightline thermal engine release checks</title>
<style>
html{{background:#f7fafb;color:#1b3038;font:16px/1.55 system-ui,sans-serif}}
body{{max-width:67rem;margin:3rem auto;padding:0 1rem}}
h1,h2{{line-height:1.16}}h2{{margin-top:2.5rem}}table{{width:100%;border-collapse:collapse;background:white;font-variant-numeric:tabular-nums}}
td,th{{text-align:left;padding:.65rem;border-bottom:1px solid #d9e2e6}}a{{color:#155569}}
.plots{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,25rem),1fr));gap:1rem;margin-top:1.5rem}}
figure{{margin:0;background:white;border:1px solid #d9e2e6;padding:.7rem}}
figcaption{{font-weight:650}}svg{{display:block;width:100%;height:auto;fill:#1b3038;font:12px system-ui,sans-serif}}
.grid path{{fill:none;stroke:#d9e2e6;stroke-width:1}}
</style>
<h1>Thermal engine release checks</h1>
<p><strong>{decision}</strong> {reason} Stable <code>8e87adfa</code> and candidate <code>bd530b9</code> were run in isolation. Simulator source and aircraft data were preserved and no merge occurred.</p>
<h2>Browser frame times</h2>
<p>The matched scenario is the AS 33 Es at Starmoen, 1920 × 1080. The approved limit is 1.10× stable median p95, with five eligible pairs per diagnostic mode. macOS idle and display sleep assertions covered the replay.</p>
<p>The browser replay took {browser_wall_minutes:.1f} minutes including setup and transitions. Native telemetry contains {browser_sample_minutes:.1f} minutes of measured flight. Human interventions during the run were zero.</p>
<table><thead><tr><th>Lift diagnostics</th><th>Eligible pairs</th><th>Stable p95 (ms)</th><th>Candidate p95 (ms)</th><th>Ratio</th><th>Gate</th></tr></thead><tbody>{browser_rows}</tbody></table>
<p>The largest paired start separation was {max_start:.1f} m. The largest ending separation was {max_end:.1f} m, so the timing includes the effect of the naturally diverging flight paths. Pooled median frame time was 16.7 ms across all four groups. The gate measures slower frames. These captures do not isolate the cost of individual simulator subsystems.</p>
<p><a href="browser-results.json">Browser run data</a> · <a href="browser-raw.tar.gz">Raw frame and flight captures</a> · <a href="browser-method.md">Matched browser method</a> · <a href="browser-breakdown.txt">Frame and CPU timing breakdown</a></p>
<h2>Independent observations</h2>
<p>The shallow-cumulus sensitivity uses the same preselected 27 June lidar target and scoring thresholds with independent local grassland heat-flux measurements. The six quality-screened forcing windows were identified before opening the targets. The original scintillometer-forced check remains inconclusive.</p>
<table><thead><tr><th>Case</th><th>Valid windows</th><th>Common levels</th><th>Stable RMSE</th><th>Candidate RMSE</th><th>Observed RMS spread</th><th>Profile gate</th></tr></thead><tbody>{field_rows}</tbody></table>
<p>{escape(wet_note)}</p>
<p>{escape(audit_note)} <a href="cloud-base-audit.json">Post-score cloud-layer audit</a></p>
{field_runtime}
<div class="plots">{profiles}</div>
<p><a href="shallow-results.json">Shallow-cumulus scoring</a> · <a href="shallow-freeze.json">Sensitivity freeze</a> · <a href="shallow-method.md">Field method</a> · <a href="../approved-run/index.html">Clear-air, physics and AS 33 regressions</a> · <a href="reference-notes.md">Scientific reference notes</a></p>
<h2>Mechanical ridge lift and JSBSim</h2>
<p>The frozen thermal revision reproduced stable's sampled mechanical ridge lift and still-air JSBSim trace. The earlier candidate 22a8f3c failed the independent ridge observations, with a normalized RMSE of 1.98 against observed RMS spread of 0.336. In the prior AS 33 free crossing the candidate lost 4.4 m of altitude and stable lost 5.0 m. Both revisions descended in the 60-second circling fixture.</p>
<p><a href="../../validation/index.html">Earlier independent ridge test</a> · <a href="../approved-run/index.html">AS 33 and thermal fixture measurements</a></p>
{optimization_section}
<h2>Next experiment</h2>
<p><a href="next-experiment.md">Proposed profiling, moist convection and flight validation protocol</a></p>
</html>
"""
(ROOT/"index.html").write_text(document)
