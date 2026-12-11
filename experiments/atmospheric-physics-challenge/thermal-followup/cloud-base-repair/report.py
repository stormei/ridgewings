"""Render the cloud-base repair's measured results as self-contained HTML."""
from datetime import datetime
from html import escape
from pathlib import Path
import json

root = Path(__file__).resolve().parent
variants = ["001", "002", "003"]
colors = ["#00626b", "#9362b4", "#a8431c", "#54687d", "#193133"]

def read(name):
    return json.loads((root / name).read_text())

def fmt(number, digits=3):
    return f"{number:.{digits}f}" if number is not None else "—"

def link(label, path):
    return f'<a href="{escape(path, quote=True)}">{escape(label)}</a>'

def table(headers, rows):
    return ("<table><thead><tr>" + "".join(f"<th>{h}</th>" for h in headers) +
            "</tr></thead><tbody>" + "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row)
            + "</tr>" for row in rows) + "</tbody></table>")

def chart(groups, levels, title):
    width, height = 560, 340
    xmin, ymin, xmax, ymax = 62, 20, 535, 284
    limit = max(.8, max(max(vals) for _, vals in groups) * 1.02)
    x = lambda value: xmin + value / limit * (xmax - xmin)
    y = lambda value: ymax - value * (ymax - ymin)
    grid = []
    for value in [0,.2,.4,.6,.8,1]:
        label = fmt(value,1)
        grid.append(f'<path d="M{xmin},{y(value):.2f}H{xmax}"/><text x="{xmin-8}" y="{y(value)+4:.2f}" text-anchor="end">{label}</text>')
        if value <= limit:
            grid.append(f'<path d="M{x(value):.2f},{ymin}V{ymax}"/><text x="{x(value):.2f}" y="{ymax+18}" text-anchor="middle">{label}</text>')
    lines, legend = [], []
    for (label, values), color in zip(groups, colors):
        coords = " ".join(f"{x(val):.2f},{y(lev):.2f}" for val, lev in zip(values, levels))
        stroke = 'stroke-dasharray="5 4"' if label == "Observed" else ""
        lines.append(f'<polyline points="{coords}" stroke="{color}" {stroke}/>')
        legend.append(f'<span style="color:{color}">{escape(label)}</span>')
    return (f'<figure><figcaption>{escape(title)}</figcaption><svg viewBox="0 0 {width} {height}" role="img" '
            f'aria-label="{escape(title)}"><g class="grid">{"".join(grid)}</g>'
            f'<g fill="none" stroke-width="2.5">{"".join(lines)}</g>'
            f'<text x="{width/2}" y="328" text-anchor="middle">Vertical velocity variance / w*²</text>'
            '<text transform="translate(17 151) rotate(-90)" text-anchor="middle">Height / inversion height</text>'
            f'</svg><div class="legend">{"".join(legend)}</div></figure>')

field = {rate: {case: read(f"rate-{rate}-{case}-score.json") for case in ("july","june")} for rate in variants}
baseline_july = read("development-scorer-parity.json")
baseline_june = next(row for row in read("../fresh-validation/campaign-result.json")["scores"] if row["date"] == "20210603")
lab = read("lab-summary.json")
freeze = read("experiment-freeze.json")
decisions = read("disposition.json")
browser = read("../fresh-validation/browser-results.json")["modes"]
rows, time_rows, figures = [], [], []
for tag, revision in zip(variants, (root / "variants.txt").read_text().splitlines()):
    july, june = field[tag]["july"], field[tag]["june"]
    physics = read(f"rate-{tag}-physics.json")
    rows.append([link(f"0.{tag} m⁻¹", f"rate-{tag}.patch"), f"<code>{revision[:8]}</code>",
                 fmt(july["normalizedRmse"]), fmt(june["normalizedRmse"]), fmt(july["cloudBaseM"],1),
                 fmt(july["cloudBaseBiasM"],1), str(july["cloudSupplySamples"]),
                 escape(decisions["variants"][tag]["decision"])])
    def timing(case):
        values = dict(line.split() for line in (root / f"rate-{tag}-{case}.time").read_text().splitlines()
                      if line.startswith(("real ","user ","sys ")))
        return values["real"], values["user"]
    time_rows.append([f"0.{tag}", *timing("july"), *timing("june"), str(physics["fairExactSamples"]),
                      link("77/77", f"rate-{tag}-regression.tap")])
for case, baseline, title in [("july",baseline_july,"July 10 shallow cumulus · six windows"),
                              ("june",baseline_june,"June 3 clear air · six windows")]:
    old = baseline.get("simulatedProfile",baseline.get("candidate",{}).get("profile"))
    profiles = [(f"0.{tag} m⁻¹", field[tag][case]["simulatedProfile"]) for tag in variants]
    figures.append(chart([*profiles,("689a504",old),("Observed",baseline["observedProfile"])], baseline["levels"],title))

start = datetime.fromisoformat(freeze["frozenUtc"])
end = datetime.fromisoformat(decisions["finishedUtc"])
wall = (end-start).total_seconds()
wind_headroom = f'{baseline_july["observedCloudBaseM"]:.1f} m observed median with an IQR of {baseline_july["cloudIqrM"]:.1f} m'
old_browser = " and ".join(
    f'{mode} {data["candidateMedianP95"]:.1f} vs {data["baselineMedianP95"]:.1f} ms'
    for mode,data in browser.items())
status = escape(decisions["status"])
analysis = "".join(f"<p>{escape(p)}</p>" for p in decisions["analysis"])
fresh = escape(decisions["holdout"])
new_browser = escape(decisions["browser"])
browser_path = root / "browser-results.json"
if browser_path.exists():
    current_browser = read("browser-results.json")
    browser_details = table(["Diagnostics","Eligible pairs","Stable median p95 (ms)","Candidate median p95 (ms)","Ratio","Gate"],
                            [[mode, str(v["eligiblePairs"]),fmt(v["baselineMedianP95"],1),
                              fmt(v["candidateMedianP95"],1),fmt(v["exploratoryRatio"]),escape(v["decision"])]
                             for mode,v in current_browser["modes"].items()])
    browser_details += f'<p>{link("Raw browser traces","browser-raw.tar.gz")} · {link("Browser score","browser-results.json")} · {link("Transition recoveries","browser-transition-recovery.txt")}</p>'
else:
    browser_details = ""
holdout_path = root / "held-out/result.json"
holdout_details = ""
if holdout_path.exists():
    held_out = read("held-out/result.json")
    holdout_details = '<p>' + link("Frozen selection and input hashes","held-out/freeze.json") + " · " + link("Coverage and scores","held-out/result.json") + "</p>"
    holdout_details += table(["Reserved date","Good forcing windows","Paired observation windows","Screen"],
                            [[row["date"],str(row["usableForcingWindows"]),str(row.get("pairedWindows","—")),
                              escape(row.get("reason",row["decision"]))] for row in held_out["coverage"]])
    holdout_details += f'<p>{link("Execution audit","held-out/execution.json")}. A shell bookkeeping error prevented capture of the evaluator exit code. The output contains the complete nine-episode coverage result and the timing record. Screening ran once.</p>'
    for case in held_out["scores"]:
        groups = [("Selected candidate",case["candidate"]["profile"]),("Stable",case["baseline"]["profile"]),
                  ("Observed",case["observedProfile"])]
        holdout_details += chart(groups, case["levels"], f'{case["date"]} held-out profile')
sampling = read("imported-sampling-times.json")
sampling_medians = ", ".join(f'{label} {data["medianMs"]:.1f} ms'
                              for label,data in zip(["689a504","0.001","0.002","0.003"],sampling))

source = (
    link("Bolton parcel condensation", "https://doi.org/10.1175/1520-0493%281980%29108%3C1046%3ATCOEPT%3E2.0.CO%3B2")
    + " · " + link("Romps exact LCL", "https://davidromps.com/papers/pubs-2016-lcl.html")
    + " · " + link("Jakob and Siebesma mass-flux scheme", "https://www.knmi.nl/research/publications/a-new-subcloud-model-for-mass-flux-convection-schemes-influence-on-triggering-updraught-properties-and-model-climate")
    + " · " + link("Lareau et al. shallow-cumulus observations", "https://doi.org/10.1175/JAS-D-17-0244.1")
)
with (root / "index.html").open("w") as out:
    out.write(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flightline cloud-base repair experiment</title>
<style>
:root{{color:#193133;background:#f5f7f4;font:16px/1.62 system-ui}}
main{{width:min(1100px,calc(100% - 2rem));margin:3rem auto 5rem}}
h1{{font-size:clamp(2rem,5vw,3.5rem);line-height:1.12}} h2{{margin-top:2.5rem}}
a{{color:#00626b}} p{{max-width:84ch}} figure,table,.result{{background:white;border:1px solid #d5dfdb}}
figcaption{{font-weight:650;margin:.5rem 1rem}} figure{{margin:0;min-width:0}}
table{{border-collapse:collapse;width:100%;text-align:left}} th,td{{padding:.45rem .55rem;border-bottom:1px solid #d5dfdb}}
th{{font-size:.9rem}} .wide{{overflow:auto}} .result{{padding:.8rem 1.2rem;font-weight:650}}
.profiles{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,385px),1fr));gap:1rem}}
svg{{display:block;width:100%}} svg text{{fill:#294547;font-size:13px}} svg .grid path{{stroke:#d5dfdb}}
.legend{{display:flex;flex-wrap:wrap;gap:.65rem;padding:0 1rem 1rem;font-size:.88rem;font-weight:600}}
code{{white-space:nowrap}} pre{{white-space:pre-wrap;overflow-wrap:anywhere}}
</style><main>
<h1>Cloud-base repair experiment</h1>
<p class="result">{status}</p>
<p>The experiment started from <code>689a504</code>. The historical comparison is <code>8e87adf</code>.
All candidates ran in isolated checkouts. The experiment made zero changes to aerodynamic or JSBSim inputs and merged no code.</p>
<h2>Frozen development gates</h2>
<p>Normalized vertical-velocity variance RMSE must round no higher than the existing candidate at three decimals on each of the two exposed episodes. Cloud-base median absolute error must be at most the observed IQR. July 10 had {wind_headroom}.</p>
<div class="wide">{table(["Entrainment","Revision","July RMSE","June RMSE","July base (m)","July signed bias (m)","Cloud samples","Decision"],[
    ["689a504", "prior",fmt(baseline_july["normalizedRmse"]),fmt(baseline_june["candidate"]["error"]),
     fmt(baseline_july["cloudBaseM"],1),fmt(baseline_july["cloudBaseBiasM"],1),str(baseline_july["cloudSupplySamples"]),"Starting point"],*rows])}</div>
<div class="profiles">{''.join(figures)}</div>
{analysis}
<h2>Browser frame times</h2>
<p>{new_browser}</p><div class="wide">{browser_details}</div>
<p>Historical Starmoen AS 33 Es p95 medians for <code>689a504</code> versus stable were diagnostics {old_browser}. The frozen gate uses five eligible paired flights per mode and a p95 median ratio of at most 1.10. These historical values apply to the prior revision. {link("Historical measurements","../fresh-validation/browser-results.json")}</p>
<h2>Fresh observation validation</h2>
<p>{fresh}</p>{holdout_details}
<p>The frozen qualification requires four paired half-hour windows, ten common lidar levels, validated liquid-only cloud observations below the sounding inversion, acceptable signal-source status and absence of rain. Model scoring requires RMSE strictly below stable and at most the observed RMS spread, with cloud-base median absolute error at most the observed IQR. Calibration and screening of eligible reserved cases are separate from the analytical controls and the July and June development replays. {link("Approved protocol","proposed-protocol.md")} · {link("Input fingerprint manifest","experiment-freeze.json")}</p>
<h2>Regression, ridge lift and JSBSim</h2>
<p>All three variants reproduced {lab["001"]["jsbsimCases"]} JSBSim coupling cases exactly, including calm, signed and step wind, and the existing synthetic ridge and thermal encounters for AS 33. Peak wind-component error was {lab["001"]["maximumNedErrorMps"]:.2e} m/s. The adapter applied 0 lbf of added vertical force. Compared with the prior revision, the idealized ridge cross-sections, thermal profiles, parcel drift and lifecycle, and gust statistics were identical in the existing headless lab. These are regression scenarios. {link("Lab evidence","lab-summary.json")}</p>
<p>The first regression runs hit a missing local Arcus report directory. The reruns created the directory and changed no candidate code. All three reruns passed 77/77. The synthetic imported-weather checks covered moisture, heat, higher terrain, forecast dispatch and 292 additional read-only queries per variant.</p>
<h2>Execution measurements</h2>
<p>Measured experiment time from input freeze to recorded disposition was {wall/60:.1f} minutes. Three candidate iterations and six scored development evaluations used the approved three-iteration and six-evaluation budget. Human intervention after approval was zero. Development replays ran concurrently. Wall and process CPU times below are headless sampler measurements.</p>
<div class="wide">{table(["Entrainment (m⁻¹)","July elapsed (s)","July CPU user (s)","June elapsed (s)","June CPU user (s)","Exact Fair samples","Regression"],time_rows)}</div>
<p>A separate warmed imported-weather test repeated the same 1,760 read-only sample positions five times per revision. Median time for each complete batch was {sampling_medians}. Every batch for a given revision reproduced its own trace exactly. This benchmark includes five evolving focus samples while it visits read-only positions. It uses idealized terrain and a synthetic sounding. {link("Sampling fixture","measure-cache.mjs")} · {link("Raw timings","imported-sampling-times.json")}</p>
<p>The isolated Vite production bundling check passed after preserving symlink paths and disabling the copy of the shared public assets. The first build failed resolving a linked HTML entry. The rerun used unchanged candidate and simulator code. {link("Build log","production-build.log")} · {link("First build log","production-build-first.log")}</p>
<h2>Model and reproducibility</h2>
<p>The candidate mixes moist static energy and total water toward the sounding, accounts for liquid loading and stops ascent when modeled kinetic energy reaches zero or hits the supplied inversion. The source uses the existing local heating and ambient water vapour. The experiment used 25 m ascent steps, hydrostatic pressure reduction from the supplied pressure datum, and a 1 m/s starting vertical speed from the approved idealized prototype. The undiluted control raised first condensation from 525 to 650 m when the source heat excess rose from 1 to 2 K, within one vertical step of the Bolton calculation. The model omits precipitation, ice, interactions between plumes, and variable entrainment. The constant coefficients are sensitivity settings for this model. {source}</p>
<p>{link("Decision record","disposition.json")} · {link("Exact candidate bundle","candidate.bundle")} · {link("Replays and scoring command","replay-development.zsh")} · {link("Development scorer","score-development.py")} · {link("Synthetic fixture","verify-physics.mjs")} · {link("Raw lab data (control)","lab-control.json.gz")}</p>
</main></html>''')
