"""Build a standalone HTML report using the measured artifacts."""
from datetime import datetime
import gzip
from html import escape
import json
import math
from pathlib import Path

root = Path(__file__).resolve().parent


def load(name):
    file = root / name
    if file.exists():
        return json.loads(file.read_text())
    with gzip.open(Path(str(file) + ".gz"), "rt") as stream:
        return json.load(stream)


def text(value):
    return escape(str(value))


def number(value, digits=3):
    return "—" if value is None else f"{value:.{digits}g}"


def plot(curves, title, x_label, log_scale=False, band=False):
    width, height = 720, 385
    left, right, top, bottom = 117, 681, 35, 324
    all_x = [x for _, _, points in curves for x, _ in points]
    values = [math.log10(x) if log_scale else x for x in all_x]
    low = math.floor(min(values)) if log_scale else 0
    high = math.ceil(max(values)) if log_scale else max(values)*1.07
    high = max(high,low+.001)
    x_at = lambda x: left+(x-low)/(high-low)*(right-left)
    y_at = lambda y: bottom-y*(bottom-top)
    vertical_ticks = [step/5 for step in range(6)]
    horizontal_ticks = range(low,high+1) if log_scale else [high*i/4 for i in range(5)]
    parts = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{text(title)}">']
    if band:
        parts.append(f'<rect x="{left}" width="{right-left}" y="{y_at(.35)}" height="{y_at(.15)-y_at(.35)}" fill="#e7f3eb"/>')
    for v in vertical_ticks:
        y = y_at(v)
        parts.append(f'<path d="M{left} {y}H{right}" stroke="#ccd7db"/><text x="{left-14}" y="{y+5}" text-anchor="end">{v:.1f}</text>')
    for v in horizontal_ticks:
        x = x_at(v)
        label = f"1e{v}" if log_scale else f"{v:.2f}"
        parts.append(f'<text x="{x}" y="{bottom+23}" text-anchor="middle">{label}</text>')
    for _, color, points in curves:
        spectrum = " ".join(f"{x_at(math.log10(x) if log_scale else x):.1f},{y_at(y):.1f}" for x,y in points)
        parts.append(f'<polyline points="{spectrum}" fill="none" stroke="{color}" stroke-width="3"/>')
    parts.append(f'<text x="{(left+right)/2}" y="{bottom+49}" text-anchor="middle">{text(x_label)}</text>')
    parts.append(f'<text transform="translate(24 {(top+bottom)/2}) rotate(-90)" text-anchor="middle">Fraction of mixed-layer depth</text></svg>')
    legend = " · ".join(f'<span style="color:{color}">{text(name)}</span>' for name,color,_ in curves)
    return '<figure>'+''.join(parts)+f'<figcaption>{legend}</figcaption></figure>'


selection=load("selection.json")
field=load("field-results.json")
start=datetime.fromisoformat((root/"started-utc").read_text().strip().replace("Z","+00:00"))
stop=datetime.fromisoformat((root/"ended-utc").read_text().strip().replace("Z","+00:00"))
minutes=round((stop-start).total_seconds()/60,1)
baseline=load("stable-development.json")
iterations=[load(f"iter0{i}/development.json") for i in range(1,4)]
labels=["Stable","1 · Plume area correction","2 · Residual circulation","3 · Mixed-layer transport"]
colors=["#4d5364","#b6482d","#7760a4","#056b50"]
chart=plot([(label,color,[(row["varianceM2S2"],row["level"]) for row in data["combined"]])
            for label,color,data in zip(labels,colors,[baseline]+iterations)],
           "Development vertical velocity variance profiles","Vertical wind variance (m²/s², logarithmic)",True,True)
dev_rows=[]
for label,data in zip(labels,[baseline]+iterations):
    dev_rows.append(f'<tr><th scope="row">{text(label)}</th><td>{data["peak"]:.2f}</td>'
                    f'<td>{number(data["lower"])}</td><td>{number(data["upper"])}</td>'
                    f'<td>{"Pass" if data["pass"] else "Fail"}</td></tr>')
field_rows=[]
field_charts=[]
for case in field["cases"]:
    if "observedProfile" in case:
        curves=[]
        for label,color,profile in [("Lidar","#161d21",case["observedProfile"]),
                                    ("Stable","#a34830",case["baseline"]["profile"]),
                                    ("Frozen candidate","#056b50",case["candidate"]["profile"])]:
            curves.append((label,color,list(zip(profile,case["levels"]))))
        field_charts.append(plot(curves,"Independent clear-air variance profile","Variance normalized by w*²"))
    notes=case.get("reason",f'{case.get("commonLevels","—")} common levels')
    field_rows.append(f'<tr><th scope="row">{text(case["date"])}</th>'
                      f'<td>{case.get("pairedWindows",case.get("usableForcingWindows","—"))}</td>'
                      f'<td>{number(case.get("baseline",{}).get("error"))}</td>'
                      f'<td>{number(case.get("candidate",{}).get("error"))}</td>'
                      f'<td>{number(case.get("observedProfileSpreadRms"))}</td>'
                      f'<td>{text(case["decision"].capitalize())}. {text(notes)}.</td></tr>')
stable_lab,test_lab=load("stable-lab.json"),load("iter03/lab.json")
thermal_rows=[]
for label,lab in [("Stable",stable_lab),("Frozen candidate",test_lab)]:
    thermal = next(case for case in lab["thermal"] if case["atmosphere"]=="fair" and case["windMps"]==8)
    valid = [row for row in thermal["timeSeries"] if row["core"]]
    core = next(row["core"] for row in valid if row["time"]==300)
    drift = math.hypot(core["x"]-core["sourceX"],core["z"]-core["sourceZ"])
    last = max((row["time"] for row in valid if row["w"]>.1),default=0)
    fields = []
    for height in (600,1400):
        profile = next(row["radial"] for row in thermal["profiles"]["atHeight"] if row["y"]==height)
        fields.extend([max(s["across"] for s in profile),min(s["across"] for s in profile)])
    thermal_rows.append(f'<tr><th scope="row">{label}</th><td>{fields[0]:.2f} / {fields[1]:.2f}</td>'
                        f'<td>{fields[2]:.2f} / {fields[3]:.2f}</td><td>{drift:.0f}</td><td>{last}</td></tr>')
timing=[]
for before,after in zip(stable_lab["timing"],test_lab["timing"]):
    timing.append(f'<tr><th scope="row">{text(before["id"])}</th><td>{number(before["p95Ms"])}</td>'
                  f'<td>{number(after["p95Ms"])}</td></tr>')
flights=[]
for data in [load("stable-flight.json"),load("iter03/flight.json")]:
    rows=[]
    for case in data:
        trace=case["rows"]
        rows.append((min(r["up"] for r in trace),max(r["up"] for r in trace),
                     trace[-1]["altitude"]-trace[0]["altitude"]))
    flights.append(rows)
flight_rows=[]
for label,stable,candidate in zip(["Still air","Prescribed crossing","Free crossing","Left-bank circling"],*flights):
    flight_rows.append(f'<tr><th scope="row">{label}</th><td>{stable[0]:.2f} to {stable[1]:.2f}</td>'
                       f'<td>{candidate[0]:.2f} to {candidate[1]:.2f}</td><td>{stable[2]:.1f}</td><td>{candidate[2]:.1f}</td></tr>')
heading="Retain the stable engine"
disposition="The selected candidate passed the development screen. The independent validation required for promotion was incomplete or failed."
if all(case["decision"]=="pass" for case in field["cases"]):
    disposition="Both field profiles passed. Browser performance remains a separate release gate."
document=f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flightline thermal convection follow-up</title>
<style>
:root{{font:16px/1.55 system-ui,sans-serif;color:#172b35;background:#f8fafb}}
body{{max-width:73rem;margin:3rem auto;padding:0 1.2rem}} h1,h2{{line-height:1.12}} h1{{font-size:2.6rem}} h2{{margin-top:2.7rem}}
a{{color:#17536d}} table{{width:100%;border-collapse:collapse;background:#fff;font-variant-numeric:tabular-nums}}
th,td{{text-align:left;padding:.6rem;border-bottom:1px solid #d5e0e4}} th{{vertical-align:top}}
code{{overflow-wrap:anywhere}} figure{{margin:1rem 0;background:#fff;padding:1rem;border:1px solid #d5e0e4}}
svg{{display:block;width:100%;max-width:760px;height:auto}} figcaption{{padding:.4rem 1rem}}
</style>
<h1>Thermal convection follow-up</h1>
<p><strong>{heading}.</strong> {disposition} The flight simulator and AS 33 assets were preserved. Three isolated iterations ran in {minutes:.1f} minutes with zero manual interventions during the run.</p>
<p>Stable <code>{selection["stable"]}</code>. Selected <code>{selection["candidate"]}</code>. The selector froze the revision and case evaluator at {text(selection["frozenAtUtc"])} UTC before accessing the reserved lidar targets.</p>
<h2>Development screen</h2>
<p>Five seeds, five virtual lidars, and three half-hour windows per seed. The exposed Oklahoma comparison requires a peak between 0.15 and 0.35 of mixed-layer depth and higher variance at 0.35 than at 0.75. Shading marks the allowed peak band.</p>
{chart}
<table><thead><tr><th>Revision</th><th>Peak fraction</th><th>Variance at 0.35 (m²/s²)</th><th>Variance at 0.75 (m²/s²)</th><th>Decision</th></tr></thead><tbody>{''.join(dev_rows)}</tbody></table>
<p>Iteration 1 scaled individual core amplitude for widening footprint and the published dry ensemble profile. Iteration 2 introduced large-scale residual buoyant motion with the variance still available after accounting for the resolved plumes. Iteration 3 transported large structures with one representative mixed-layer wind and retained height-dependent transport for the parcels. This reduced sensitivity to height-varying phase at a fixed probe. It also strengthened lower-layer variance by orders of magnitude in the development replay. That test constrained profile shape and had no matched absolute flux.</p>
<p>The experimental closure uses the Deardorff velocity scale and Lenschow dry variance curve. The preset anchor uses the mean Desert Rock pair from Allen's Table 1 as a provisional scale, with a linear heating-to-flux proxy. The resolved variance estimate assumes one plume per 1.3 km cell and ignores cross-correlations. The large-scale modes approximate vertical motion without resolving its coupled horizontal return circulation or terrain response. Moisture contributes to measured buoyancy flux, but the variance closure is dry and explicitly experimental. [Scientific references] are linked in the approved protocol.</p>
<h2>Independent field validation</h2>
<p>Falkenberg L2 vertical-stare lidar, Lindenberg sondes and Cloudnet classification, with measured Falkenberg–Lindenberg surface fluxes. The original gates require at least four valid half-hour windows and ten common levels, improvement over stable, and normalized RMSE no larger than the observed RMS within-day spread. That spread is engineering evidence of variability. The sounding-based depth uses a first sustained bulk Richardson crossing of 0.25. The two stations have different footprints, and each forcing window is replayed as a steady snapshot.</p>
<table><thead><tr><th>UTC date</th><th>Windows</th><th>Stable RMSE</th><th>Candidate RMSE</th><th>Observed RMS spread</th><th>Decision</th></tr></thead><tbody>{''.join(field_rows)}</tbody></table>
{''.join(field_charts)}
<h2>Flight and regression</h2>
<p>Stable and all three candidates passed 77 checks after creating the scratch checkout's report directory. The first stable invocation recorded one missing-directory failure. The selected candidate's full development output replayed byte for byte. The JSBSim still-air trace and sampled mechanical ridge component matched stable exactly. The artificial isolated thermal fixture measures response and coupling. Its 60-second circling replay uses a deterministic 35° left-bank controller, and net descent is visible in both runs.</p>
<table><thead><tr><th>AS 33 fixture</th><th>Stable applied vertical air (m/s)</th><th>Candidate applied vertical air (m/s)</th><th>Stable altitude change (m)</th><th>Candidate altitude change (m)</th></tr></thead><tbody>{''.join(flight_rows)}</tbody></table>
<p>The zero-flux case produced zero dry thermal air motion. Radial quadrature checked cancellation of the inherited core and its surrounding return flow. Uniform parcel drift was exact at the 10 s integration step, and the prescribed shear case increased horizontal displacement with height. [Analytic measurements] are in the run artifacts.</p>
<h2>Radial lift, drift and lifecycle</h2>
<p>Single land trigger, Fair preset and 8 m/s surface wind. The vertical-air extrema are from crosswind transects at 300 s. Solar forcing switched off at 610 s. Drift is the sampled core offset from its trigger at 600 m AGL and 300 s. The lifecycle measurement uses the final sampled core velocity above 0.1 m/s.</p>
<table><thead><tr><th>Revision</th><th>600 m max / min (m/s)</th><th>1,400 m max / min (m/s)</th><th>Core drift (m)</th><th>Last lift (s)</th></tr></thead><tbody>{''.join(thermal_rows)}</tbody></table>
<h2>Performance</h2>
<p>These native Node timings are exploratory samples from the headless lab. The run stopped before browser scoring because the independent field stage was incomplete. The previous diagnostics-on result for <code>22a8f3c</code> belongs to that revision.</p>
<table><thead><tr><th>Headless operation</th><th>Stable p95 (ms)</th><th>Candidate p95 (ms)</th></tr></thead><tbody>{''.join(timing)}</tbody></table>
<h2>Artifacts</h2>
<p><a href="approved-protocol.md">Approved protocol and references</a> · <a href="selection.json">Candidate freeze</a> · <a href="field-results.json">Field calculations</a> · <a href="iter03/analytic.json">Analytic measurements</a> · <a href="iter03/regression.tap">Regression results</a> · <a href="candidate.patch">Candidate patch</a> · <a href="candidate.bundle">Candidate Git bundle</a></p>
</html>
"""
document=document.replace("[Scientific references] are linked in the approved protocol.",'See the <a href="approved-protocol.md">approved protocol</a> for the scientific references.').replace("[Analytic measurements] are in the run artifacts.",'See the <a href="iter03/analytic.json">analytic measurements</a>.')
(root/"index.html").write_text(document)
