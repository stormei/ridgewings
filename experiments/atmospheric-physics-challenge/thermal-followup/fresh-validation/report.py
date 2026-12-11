"""Render measured evidence from each isolated experimental fixture."""
from datetime import datetime
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(name):
    path = ROOT / name
    return json.loads(path.read_text()) if path.is_file() and path.stat().st_size else None


def f(value, places=2):
    return "—" if value is None else f"{value:.{places}f}"


browser = read("browser-results.json")
if browser:
    modes = browser["modes"]
    browser_rows = "".join(
        f'<tr><th>{mode.title()}</th><td>{row["eligiblePairs"]}/5</td>'
        f'<td>{f(row["baselineMedianP95"])}</td><td>{f(row["candidateMedianP95"])}</td>'
        f'<td>{f(row["exploratoryRatio"], 3)}×</td><td>{escape(row["decision"].title())}</td></tr>'
        for mode, row in modes.items()
    )
    def stamp(name):
        return datetime.fromisoformat((ROOT / name).read_text().strip().replace("Z", "+00:00"))

    elapsed = (stamp("browser-ended-utc.txt") - stamp("browser-freeze-utc.txt")).total_seconds() / 60
    duration = sum((row["elapsedMs"] or 0) for row in browser["runs"]) / 60000
    browser_note = (f"{len(browser['runs'])} captures with {duration:.1f} minutes of measured flight "
                    f"and {elapsed:.1f} minutes from freeze to collection. The replay took place in the "
                    "ChatGPT in-app browser with macOS idle and display assertions enabled. "
                    "The matched run required zero manual user interventions.")
else:
    browser_rows = ""
    browser_note = "Browser score pending."

campaign = read("campaign-result.json")
dry = next((item for item in campaign["scores"] if item["regime"] == "clear"), None) if campaign else None
dry_runtime = ""
if dry:
    elapsed_word = next((line.split()[1] for line in (ROOT/"campaign-execution.log").read_text().splitlines()
                         if line.startswith("real ")), None)
    if elapsed_word:
        dry_runtime = f"<p>The independent clear-air evaluator took {float(elapsed_word)/60:.2f} minutes.</p>"


def table_row(case, label):
    return (f'<tr><th>{label}</th><td>{case.get("pairedWindows","—")}</td><td>{case.get("commonLevels","—")}</td>'
            f'<td>{f(case.get("baseline",{}).get("error"),3)}</td>'
            f'<td>{f(case.get("candidate",{}).get("error"),3)}</td>'
            f'<td>{f(case.get("observedProfileSpreadRms"),3)}</td>'
            f'<td>{escape(case["decision"].title())}</td></tr>')


june = read("field-coverage.json")
june09 = read("cloud09-coverage.json")
july = read("july-coverage.json")
august = read("august/coverage.json")
field_rows = ""
if june:
    field_rows += table_row(june["cases"][0], "June 17 low cloud")
if june09:
    field_rows += table_row({"decision":june09["cloudDecision"], "pairedWindows":june09["pairedWindows"]},
                            "June 9 supplementary cloud base")
for label, result in (("July corrected",july),("August corrected",august)):
    if result:
        rows = result["coverage"]
        maximum = max((row.get("pairedWindows",0) for row in rows), default=0)
        field_rows += table_row({"decision": "inconclusive", "pairedWindows": maximum},
                                f"{label} ({len(rows)} days, most windows in one day)")
if dry:
    field_rows += table_row(dry, f"Clear air · June {dry['date'][-2:]}")


def profile(case):
    if not case or "observedProfile" not in case:
        return ""
    traces=[("Observed", case["observedProfile"], "#122c3e"),
            ("Stable", case["baseline"]["profile"], "#a64d1d"),
            ("Optimized", case["candidate"]["profile"], "#007364")]
    xmax=max(max(trace) for _,trace,_ in traces)
    lines=[]
    for index,(label,trace,color) in enumerate(traces):
        values=" ".join(f"{70+375*w/xmax:.2f},{260-230*z:.2f}" for w,z in zip(trace,case["levels"]))
        lines.append(f'<polyline points="{values}" fill="none" stroke="{color}" stroke-width="3"/>'
                     f'<text x="{75+125*index}" y="25" fill="{color}">{label}</text>')
    grids=[]
    for tick in (.25,.5,.75,1.):
        y=260-230*tick
        grids.append(f'<path d="M70 {y}H445" stroke="#d8e0e5"/><text x="58" y="{y+4}" text-anchor="end">{tick:g}</text>')
    for index in range(5):
        x=70+375*index/4
        grids.append(f'<path d="M{x} 30V260" stroke="#d8e0e5"/><text x="{x}" y="279" text-anchor="middle">{xmax*index/4:.2f}</text>')
    return ('<svg style="max-width:32rem" viewBox="0 0 470 315" role="img" aria-label="Clear-air observed and simulated normalized profiles">'
            + "".join(grids+lines)
            + '<text x="255" y="304" text-anchor="middle">Normalized wind variance (σ²w / w*²)</text>'
              '<text transform="translate(16 145) rotate(-90)" text-anchor="middle">Normalized height (z / zi)</text></svg>')


flight_rows = ""
for label,file in (("Stable 30°","circling-stable.json"),("Optimized 30°","circling-optimized.json"),
                   ("Stable 45°","circling-stable-45.json"),("Optimized 45°","circling-optimized-45.json")):
    flight = read(file)
    if not flight:
        continue
    for row in flight["summary"]:
        flight_rows += (f'<tr><th>{label} · {escape(row["id"])}</th><td>{f(row["averageAppliedUpMps"],3)}</td>'
                        f'<td>{f(row["averageBankDeg"],1)}</td><td>{f(row["averageCASKts"],1)}</td>'
                        f'<td>{f(row["averageGuidanceDistanceM"],1)}</td>'
                        f'<td>{f(row["altitudeChangeM"],1)}</td><td>{f(row["energyRateMps"],3)}</td>'
                        f'<td>{row["maxWindErrorMps"]:.2g}</td></tr>')

attribution = read("profile-results.json")
profile_rows = ""
if attribution:
    for run in attribution:
        pieces = run.get("stages") or {}
        weather = run.get("weather") or {}
        profile_rows += (f'<tr><th>{run["variant"].title()} · {run["mode"]}</th>'
                         + "".join(f'<td>{f(pieces.get(name,{}).get("meanMs"),3)}</td>'
                                   for name in ("physics + weather","terrain elevation lookup","lift flow","renderSubmission"))
                         + "".join(f'<td>{f(weather.get(name,{}).get("p95Ms"),3)}</td>'
                                   for name in ("aircraft air sample","cloud sources"))
                         + "</tr>")

plume = read("moist-plume.json")
plume_rows = ""
if plume:
    for row in plume["cases"]:
        if row["step"]!=5:
            continue
        plume_rows += (f'<tr><th>{row["regime"].title()}</th><td>{row["entrainment"]:.3f}</td>'
                       f'<td>{f(row["firstCondensation"],0)}</td><td>{f(row["top"],0)}</td>'
                       f'<td>{f(row["peakLiquidGPerKg"],3)}</td></tr>')

document=f"""<!doctype html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flightline thermal engine fresh validation</title>
<style>
html{{background:#f6f9fa;color:#173041;font:16px/1.55 system-ui,sans-serif}}
body{{max-width:69rem;margin:3rem auto;padding:0 1rem}}
h1,h2{{line-height:1.15}}h2{{margin-top:2rem}}
table{{border-collapse:collapse;width:100%;background:white;font-variant-numeric:tabular-nums}}
th,td{{padding:.55rem;text-align:left;border-bottom:1px solid #d7e2e7}}a{{color:#126269}}
.table{{overflow:auto}}svg{{fill:#193642;font:13px system-ui,sans-serif}}
</style>
<h1>Thermal engine fresh validation</h1>
<p><strong>Keep the stable engine.</strong> Optimized <code>689a504</code> and stable <code>8e87adfa</code> were exercised in isolation. The qualitative 8/10 target remains unverified without a qualified low-cloud observation. No merge or AS 33 flight-model edit occurred.</p>
<h2>Matched browser frame times</h2>
<p>AS 33 Es, Starmoen, 1920 × 1080. Five eligible pairs per diagnostics mode. The pass limit is 1.10× the stable median p95. {escape(browser_note)}</p>
<div class="table"><table><thead><tr><th>Lift diagnostics</th><th>Pairs</th><th>Stable p95 (ms)</th><th>Optimized p95 (ms)</th><th>Ratio</th><th>Gate</th></tr></thead><tbody>{browser_rows}</tbody></table></div>
<p><a href="browser-results.json">Matched scores</a> · <a href="browser-raw.tar.gz">Raw browser telemetry</a> · <a href="browser-power-assertions.txt">macOS assertions</a> · <a href="browser-breakdown.txt">Frame and CPU timing breakdown</a></p>
<p>Earlier unoptimized <code>bd530b9</code> measured 47.9 ms and 49.9 ms in its matched run. Those captures were made in a separate session. These replays establish the scores of the tested revisions under their recorded conditions. Causal attribution to individual code changes requires the separate instrumentation.</p>
<h2>Fresh lidar and low-liquid-cloud evidence</h2>
<p>The earliest June coverage check used a Cloudnet detection-and-attenuation flag as a lidar-availability test. The source-status field is the correct flag. The June checks are retained as part of the audit. Fresh July and August coverage used the corrected field with the same limits on precipitation, inversion height, and minimum windows. The cloud rule needs four paired windows in one episode and a profile needs ten common levels. No dates were ranked by model error.</p>
<div class="table"><table><thead><tr><th>Case or screen</th><th>Windows</th><th>Common levels</th><th>Stable RMSE</th><th>Optimized RMSE</th><th>Observed spread</th><th>Decision</th></tr></thead><tbody>{field_rows}</tbody></table></div>
{profile(dry)}
{dry_runtime}
<p><a href="field-method.md">Field method</a> · <a href="july-method.md">Retrieval correction</a> · <a href="campaign-coverage.json">June coverage</a> · <a href="campaign-cloud-diagnosis.json">June flag audit</a> · <a href="july-coverage.json">July coverage</a> · <a href="august/coverage.json">August coverage</a> · <a href="campaign-result.json">Independent clear-air result</a></p>
<h2>CPU attribution</h2>
<p>Exploratory CPU timing, with instrumentation in separate flights. The terrain and weather measurements can overlap other stages. Render submission time is measured on the CPU.</p>
<div class="table"><table><thead><tr><th>Flight</th><th>Physics and weather (ms/frame)</th><th>Terrain (ms/frame)</th><th>Lift flow (ms/frame)</th><th>Render submission (ms/frame)</th><th>Air sample p95 (ms)</th><th>Cloud sources p95 (ms)</th></tr></thead><tbody>{profile_rows}</tbody></table></div>
<p><a href="profile-results.json">Timing breakdown</a> · <a href="profile-raw.tar.gz">Instrumented flight captures</a></p>
<h2>AS 33 prescribed and simulated climbs</h2>
<p>Metrics cover the final minute. Mechanical energy rate includes speed changes. The 2 m/s eastward prescribed drift is paired with the same horizontal wind. The flat synthetic single-trigger case uses the simulator's thermal sampler with terrain flow disabled and applies wind through the game's JSBSim adapter.</p>
<div class="table"><table><thead><tr><th>Fixture</th><th>Mean applied rise (m/s)</th><th>Mean bank (°)</th><th>Mean CAS (kt)</th><th>Distance to guidance centre (m)</th><th>Height change (m)</th><th>Energy climb (m/s)</th><th>Maximum SDK wind error (m/s)</th></tr></thead><tbody>{flight_rows}</tbody></table></div>
<p><a href="circling-stable.json">Stable 30° traces</a> · <a href="circling-optimized.json">Optimized 30° traces</a> · <a href="circling-stable-45.json">Stable 45° traces</a> · <a href="circling-optimized-45.json">Optimized 45° traces</a> · <a href="regression.log">77 regression tests</a></p>
<h2>Moist plume feasibility</h2>
<p>Five-metre vertical step, idealized dry and moist columns. These are development tests of thermodynamics and bounded entrainment sensitivity. The production model and held-out thresholds are unchanged.</p>
<div class="table"><table><thead><tr><th>Column</th><th>Entrainment (m⁻¹)</th><th>First condensate (m)</th><th>Ascent top (m)</th><th>Peak liquid (g/kg)</th></tr></thead><tbody>{plume_rows}</tbody></table></div>
<p><a href="moist-plume.json">All plume profiles and convergence runs</a> · <a href="development-method.md">Development method and scientific references</a> · <a href="../release-checks/index.html">Previous evidence</a></p>
<p><a href="next-evidence.md">Remaining observation dependency</a> · <a href="README.md">Reproduction instructions</a> · <a href="experiment-protocol.bundle">Version-controlled protocol bundle</a></p>
</html>
"""
(ROOT / "index.html").write_text(document)
