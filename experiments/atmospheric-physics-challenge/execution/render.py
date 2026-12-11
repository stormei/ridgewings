"""Render frozen Flightline execution evidence. Python 3 standard library only."""
from pathlib import Path
import gzip
import html
import json
import math
import statistics

ROOT = Path(__file__).parent
EVIDENCE = ROOT / "evidence"
escape = html.escape
COLORS = ("#2162a3", "#b95228", "#007f73", "#6e468b", "#67562a")


def read(name):
    p = EVIDENCE / name
    if not p.is_file() or p.stat().st_size == 0:
        return None
    if p.suffix == ".gz":
        with gzip.open(p, "rt") as stream:
            return json.load(stream)
    return json.loads(p.read_text())


def number(v, decimals=3):
    if v is None:
        return "—"
    if v != 0 and abs(v) < .1 ** decimals:
        return f"{v:.2e}"
    return f"{v:.{decimals}f}"


def status(v):
    return "Pass" if v else "Fail"


def table(headers, rows):
    top = "".join(f'<th scope="col">{escape(str(v))}</th>' for v in headers)
    middle = "".join("<tr>" + "".join(f"<td>{escape(str(v))}</td>" for v in row) + "</tr>" for row in rows)
    return f'<div class="table"><table><thead><tr>{top}</tr></thead><tbody>{middle}</tbody></table></div>'


def plot(title, xlabel, ylabel, lines):
    width, height = 588, 276
    left, top, right, bottom = 57, 15, 15, 48
    points = [(x,y) for _, series in lines for x,y in series if y is not None]
    if not points:
        return ""
    xmin, xmax = min(x for x,_ in points), max(x for x,_ in points)
    ymin, ymax = min(y for _,y in points), max(y for _,y in points)
    if ymin == ymax:
        ymin -= 1
        ymax += 1
    if xmin == xmax:
        xmin -= 1
        xmax += 1
    pw, ph = width-left-right, height-top-bottom
    xp = lambda x: left + (x-xmin)*pw/(xmax-xmin)
    yp = lambda y: top + (ymax-y)*ph/(ymax-ymin)
    parts = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{escape(title)}">']
    for i in range(5):
        y = ymin+i*(ymax-ymin)/4
        x = xmin+i*(xmax-xmin)/4
        parts.append(f'<path class="grid" d="M {left} {yp(y):.1f} h {pw}"/>'
                     f'<text x="{left-6}" y="{yp(y)+4:.1f}" text-anchor="end">{y:.3g}</text>'
                     f'<text x="{xp(x):.1f}" y="{height-26}" text-anchor="middle">{x:.4g}</text>')
    if ymin < 0 < ymax:
        parts.append(f'<path class="zero" d="M {left} {yp(0):.1f} h {pw}"/>')
    for index, (_, series) in enumerate(lines):
        path = []
        new = True
        for x,y in series:
            if y is None:
                new = True
                continue
            path.append(f'{"M" if new else "L"}{xp(x):.2f} {yp(y):.2f}')
            new = False
        parts.append(f'<path d="{" ".join(path)}" fill="none" stroke="{COLORS[index]}" stroke-width="2"/>')
    parts.append(f'<text x="{width/2}" y="{height-7}" text-anchor="middle">{escape(xlabel)}</text>'
                 f'<text x="13" y="{height/2}" text-anchor="middle" transform="rotate(-90 13 {height/2})">{escape(ylabel)}</text></svg>')
    legend = "".join(f'<span><i style="background:{COLORS[i]}"></i>{escape(label)}</span>' for i,(label,_) in enumerate(lines))
    return f'<figure><figcaption>{escape(title)}</figcaption>{"".join(parts)}<div class="legend">{legend}</div></figure>'


def vector_plot(vectors):
    width, height, x0, y0, pw, ph = 588, 278, 55, 12, 505, 212
    xmin, xmax = min(r["distance"] for r in vectors), max(r["distance"] for r in vectors)
    vertical_limit = max(abs(r["w"]) for r in vectors) or 1
    xp = lambda x: x0 + pw*(x-xmin)/(xmax-xmin)
    yp = lambda y: y0 + ph*(1-y/1200)
    terrain_samples = sorted({(r["distance"],r["y"]-r["level"]) for r in vectors})
    terrain_path = " ".join(f"{xp(x):.2f},{yp(y):.2f}" for x,y in terrain_samples)
    paths = []
    for row in vectors:
        x, y = xp(row["distance"]), yp(row["y"])
        dx, dy = row["east"]*1.75, -row["w"]*29
        color = "#067e76" if row["w"]>=0 else "#b24d25"
        opacity = .28+.72*abs(row["w"])/vertical_limit
        end_x,end_y=x+dx,y+dy
        angle=math.atan2(dy,dx)
        points=" ".join(f"{end_x-4*math.cos(angle+d):.2f},{end_y-4*math.sin(angle+d):.2f}" for d in (-.55,.55))
        paths.append(f'<path d="M{x:.2f} {y:.2f}L{end_x:.2f} {end_y:.2f}" stroke="{color}" opacity="{opacity:.2f}"/>'
                     f'<polygon points="{end_x:.2f},{end_y:.2f} {points}" fill="{color}" opacity="{opacity:.2f}"/>')
    labels = "".join(f'<text x="{xp(v):.1f}" y="242" text-anchor="middle">{v:.0f}</text>' for v in (xmin,0,xmax))
    labels += "".join(f'<text x="45" y="{yp(y)+4:.1f}" text-anchor="end">{y}</text>' for y in (0,300,600,900,1200))
    return (f'<figure><figcaption>Held-in ridge wind vectors</figcaption><svg role="img" aria-label="Neutral low-hill air velocity vectors" viewBox="0 0 {width} {height}">'
            f'<polyline fill="none" stroke="#6f6961" stroke-width="1.5" points="{terrain_path}"/>{"".join(paths)}{labels}'
            '<text x="305" y="267" text-anchor="middle">Cross-ridge distance (m)</text>'
            '<text x="13" y="136" text-anchor="middle" transform="rotate(-90 13 136)">Height above mean terrain (m)</text>'
            '</svg><div class="legend"><span><i style="background:#067e76"></i>Updraft</span><span><i style="background:#b24d25"></i>Downdraft</span>'
            '<span>Vertical arrow component exaggerated 16.6× relative to the horizontal.</span></div></figure>')


summary = read("summary.json")
baseline = read("baseline/measurements.json.gz")
post = read("iter03/post/measurements.json.gz")
base_score = read("baseline/final-score/scoring.json")
trial1 = read("iter01/post/scoring.json")
score = read("iter03/post/scoring.json")
pair1 = read("iter01/post/paired.json.gz")
pair3 = read("iter03/post/paired.json.gz")
validation = read("holdout.json")
extras = read("additional.json")
fair = lambda run: next(c for c in run["thermal"] if c["atmosphere"] == "fair" and c["windMps"] == 8)
fair0, fair3 = fair(baseline), fair(post)
at600 = lambda c: next(p for p in c["profiles"]["atHeight"] if p["y"] == 600)
ridge = lambda run: next(c["rows"] for c in run["ridge"] if c["terrain"] == "gaussian" and c["id"] == "cross-east")

thermal_plots = plot("Thermal crosswind transect at 600 m AGL", "Distance from core centroid (m)", "Vertical air velocity (m/s)",
    [(name,[(r["d"],r["across"]) for r in at600(c)["radial"]]) for name,c in (("Frozen baseline",fair0),("Candidate 3",fair3))])
thermal_plots += plot("Fair thermal vertical profile at 300 s", "Vertical air velocity at centroid (m/s)", "Height (m AGL)",
    [(name,[(r["w"],r["y"]) for r in c["profiles"]["vertical"]]) for name,c in (("Frozen baseline",fair0),("Candidate 3",fair3))])
thermal_plots += plot("Thermal drift and plume intermittency", "Simulation time (s)", "Centroid east offset (m)",
    [(name,[(r["time"],r["core"]["x"]-r["core"]["sourceX"] if r.get("core") else None) for r in c["timeSeries"]])
     for name,c in (("Frozen baseline",fair0),("Candidate 3",fair3))])
thermal_plots += plot("Thermal lifecycle and loss of heating at 610 s", "Simulation time (s)", "Centroid updraft (m/s)",
    [(name,[(r["time"],r["w"] or 0) for r in c["timeSeries"]]) for name,c in (("Frozen baseline",fair0),("Candidate 3",fair3))])

ridge_plots = plot("Gaussian ridge cross-section at 120 m AGL", "East of crest (m)", "Vertical air velocity (m/s)",
    [(name,[(r["x"],r["up"]) for r in ridge(run) if r["agl"]==120]) for name,run in (("Frozen baseline",baseline),("Candidate 3",post))])
ridge_plots += plot("Gaussian ridge cross-section at 25 m AGL", "East of crest (m)", "Vertical air velocity (m/s)",
    [(name,[(r["x"],r["up"]) for r in ridge(run) if r["agl"]==25]) for name,run in (("Frozen baseline",baseline),("Candidate 3",post))])
ridge_plots += vector_plot(score["ridgeVectors"])
ridge_plots += plot("Held-in sinusoid · normalized vertical error", "Mean-plane height (m)", "NRMSE (%)",
    [(name,[(r["y"],100*r["nrmse"]) for r in d["a3"]["levels"]])
     for name,d in (("Baseline",base_score),("Candidate 1",trial1),("Candidate 3",score))]
    + [("Maximum",[(y,5) for y in (120,300,600)])])


def thermal_metrics(c):
    vertical = max(c["profiles"]["vertical"],key=lambda r:r["w"])
    core = c["timeSeries"][30].get("core")
    lifetime = next((r["time"] for r in c["timeSeries"] if r["time"]>=610 and not r.get("core")), None)
    return [number(vertical["w"]),vertical["y"],number(c["timeSeries"][30]["w"]),number(core["x"]-core["sourceX"],1),
            lifetime if lifetime is not None else ">1800",number(max(r["cap"] or 0 for r in c["timeSeries"]))]


def gust(cases, name, component, key):
    return statistics.median(row["stats"][component][key] for row in cases if row["id"]==name)


def fdm_cases(data):
    return {row["id"]:row for row in data["jsbsim"]}


original_fdm, final_fdm = fdm_cases(baseline),fdm_cases(post)
r1 = score["r1"]
q0, q3 = base_score["a1"], score["a1"]
m0, m3 = base_score["a2"], score["a2"]
s0, s3 = base_score["a5"], score["a5"]
headline = ("The candidate passed the held-in checks and reserved synthetic verification."
            if validation and validation.get("status")=="passed" else
            "The candidate qualified for reserved verification, which exposed a failed transfer check."
            if validation and validation.get("status")=="failed" else
            "The run ended without qualifying a candidate for reserved verification.")

metrics = [
    ("A1 · exact replay and query independence",f"Replay {q0['sameSeed']}; fields {q0['queryEqual']}; coupled {q0['coupledQueryEqual']}",
     f"Replay {q3['sameSeed']}; fields {q3['queryEqual']}; coupled {q3['coupledQueryEqual']}", "Exact", status(q3["pass"])),
    ("A1 · cross-engine max field delta (m/s)",number(q0["maxRuntimeError"]),number(q3["maxRuntimeError"]),"≤1e−8",status(q3["maxRuntimeError"]<=1e-8)),
    ("A1 · JSBSim max total NED error (m/s)",number(q0["maxNedError"]),number(q3["maxNedError"]),"≤1e−8",status(q3["maxNedError"]<=1e-8)),
    ("A1 · time to 63.2% from target step (s)",number(q0["step"]["elapsedS"]),number(q3["step"]["elapsedS"]),"0.25 ± 1/120",status(q3["pass"])),
    ("A2 · flat, calm, aligned |w| (m/s)",f"{number(m0['flat'])} / {number(m0['calm'])} / {number(m0['along'])}",
     f"{number(m3['flat'])} / {number(m3['calm'])} / {number(m3['along'])}", "≤1e−8 / 1e−8 / 1e−6", status(m3["pass"])),
    ("A2 · mirrored reversal max delta (m/s)",number(m0["reversal"]),number(m3["reversal"]),"≤1e−6",status(m3["reversal"]<=1e-6)),
    ("A2 · ground normal max residual (m/s)",number(m0["boundary"]),number(m3["boundary"]),"≤1e−6",status(m3["boundary"]<=1e-6)),
    ("A4 · Allen published outer radius (m) and count","Published 79.4 m and 5",
     f"{number(score['allen']['radius'],5)} m and {score['allen']['count']}","±0.05 m and exact count",status(score["allen"]["pass"])),
    ("A5 · max uniform parcel transport error (m)",number(s0["transportError"]),number(s3["transportError"]),"≤1e−8",status(s3["passTransport"])),
    ("A5 · shear displacement change on halving step", "Baseline step fixed at 10 s",
     number(100*s3["shear"]["displacementChange"],3)+"%" if s3["shear"]["displacementChange"] is not None else "—",
     "≤1%",status(s3["passRefinement"])),
    ("A5 · maximum parcel-strength change on halving step","Baseline step fixed at 10 s",
     number(100*s3["shear"]["peakChange"],3)+"%", "≤1%",status(s3["passRefinement"])),
    ("A5 · isolated section net/upward volume flux",number(s0["section"]["fluxRatio"]),number(s3["section"]["fluxRatio"]),"≤0.01",status(s3["passSection"])),
    ("A6 · 359°→1° wind component error (m/s)",number(base_score["a6"]["wrapErrMps"]),number(score["a6"]["wrapErrMps"]),"≤1e−8",status(score["a6"]["passControls"])),
    ("A6 · calm, reversed, high-LCL ridge caps; blue cap","0 / 0 / 0; 0",
     f"{score['a6']['ridgeCaps']['calm']} / {score['a6']['ridgeCaps']['reversed']} / {score['a6']['ridgeCaps']['high LCL']}; {score['a6']['blueMaxCloud']}",
     "Zero",status(score["a6"]["passControls"])),
    ("R1 · AS 33 still-air CAS / altitude deltas", "Reference trajectory",
     number(r1["stillDelta"]["casMps"])+" m/s / "+number(r1["stillDelta"]["altitudeM"])+" m",
     "≤1e−6 m/s / 1e−5 m", status(r1["passFlight"])),
]
a3_rows = []
for a,b in zip(base_score["a3"]["levels"],score["a3"]["levels"]):
    a3_rows.append([a["y"],number(100*a["nrmse"],2),number(100*b["nrmse"],6),number(a["phaseM"],2),number(b["phaseM"],6),
                    number(b["bias"],6),number(a["horizontalRmse"]),number(b["horizontalRmse"],6),
                    number(b["minimum"]),number(b["maximum"])])
convergence = [[r["step"],number(r["displacement"],3),number(r["peak"],5)] for r in s3["shear"]["tests"]]
grid = [[r["dx"],number(r["up"],2),number(r["down"],2),number(r["peak"],4),number(r["fluxRatio"],6)]
        for r in s3["section"]["refinements"]]
perf = []
if pair3:
    for name,row in pair3["result"].items():
        perf.append((name,number(row["baseline"]),number(pair1["result"][name]["candidate"]),
                     number(row["candidate"]),f"{100*(row['ratio']-1):+.1f}%",status(row["pass"])))
gust_rows = []
for case in ("flat-calm","flat-wind","ridge-lee","convective-edge"):
    a,b=baseline["gust"],post["gust"]
    details=[r["extra"]["up"] for r in score["gustMetadata"] if r["id"]==case]
    gust_rows.append([case,number(gust(a,case,"up","sd"),4),
        *(number(gust(b,case,v,"sd"),4) for v in ("east","north","up")),
        number(gust(b,case,"up","correlation1s")),number(gust(b,case,"up","correlation10s")),
        number(statistics.median(r["integralTimeS"] for r in details)),number(statistics.median(r["slope"] for r in details))])

validation_rows=[]
if validation and validation.get("ridge"):
    validation_rows += [[f"Rotated ridge, mean-plane {r['y']} m",number(100*r["nrmse"],6)+"%",number(r["phaseM"],6)+" m",
                         "≤5% and ≤25 m",status(r["nrmse"]<=.05 and abs(r["phaseM"])<=25)] for r in validation["ridge"]["levels"]]
    sh=validation["shear"]
    validation_rows += [["Fresh shear and forcing schedule",number(100*sh["displacementChange"],4)+"%",
                         number(100*sh["peakChange"],4)+"%","≤1% each",status(validation["shearPass"])]]
else:
    validation_rows.append(["Rotated shorter ridge and fresh shear forcing","—","—","Sealed until eligibility","Unopened"])

outcomes = []
for run in summary["iterations"]:
    outcomes.append([run["id"],run["commit"][:12],run["result"],run["basis"],run["commandsSeconds"],run["cpuSeconds"]])
fit0=base_score["gainFit"]
fit3=score["gainFit"]
candidate_names = ("Still","Signed up","Signed down","Step","Ridge","Thermal","Thermal-following")
combined_fdm=[]
for label in candidate_names:
    k=label.lower().replace(" ","-")
    a,b=original_fdm[k],final_fdm[k]
    combined_fdm.append([label,number(max(r["targetUp"] for r in a["rows"])),number(max(r["targetUp"] for r in b["rows"])),
                         number(b["rows"][1]["liftLbs"],1),number(b["rows"][-1]["vs"]),number(b["maxWindError"],9)])

normalized = extras["normalized"] if extras else []
parts={
    "headline":escape(headline),
    "disposition":escape(summary["disposition"]),
    "runtime":escape(f"{summary['wallSeconds']:.1f} s elapsed · {summary['cpuSeconds']:.1f} CPU s measured · 0 human interventions after approval"),
    "metrics":table(["Check","Baseline","Candidate 3","Approved threshold","Result"],metrics),
    "iterations":table(["Iteration","Isolated commit","Decision","Decisive evidence","Timed commands (s)","CPU (s)"],outcomes),
    "thermal":table(["Run","Peak w m/s","Peak height m","w at 600 m m/s","East offset at 600 m","First absent after 610 s","Peak cap amount"],
                    [("Frozen baseline",*thermal_metrics(fair0)),("Candidate 3",*thermal_metrics(fair3))]),
    "thermalPlots":thermal_plots, "ridgePlots":ridge_plots,
    "a3":table(["Mean-plane m","Baseline NRMSE %","C3 NRMSE %","Base phase m","C3 phase m","C3 bias m/s","Base horizontal RMSE","C3 horizontal RMSE","C3 min m/s","C3 max m/s"],a3_rows),
    "gust":table(["Fixture","Base σ up m/s","C3 σ east","C3 σ north","C3 σ up","C3 ρ₁","C3 ρ₁₀","C3 integral time s","C3 log PSD slope"],gust_rows),
    "shear":table(["Parcel step s","Tracked parcel east displacement m at 500 s","Peak packet velocity scale m/s"],convergence),
    "section":table(["Grid m","Upward flux m³/s","Downward flux m³/s","Peak w m/s","Net/upward flux"],grid),
    "perf":table(["Operation","Baseline p95 ms","C1 p95 ms","C3 p95 ms","C3 change","R1"],perf),
    "validation":table(["Case","Vertical NRMSE or displacement change","Phase or strength change","Approval threshold","Result"],validation_rows),
    "sw":table(["FDM case","Baseline peak target w m/s","C3 peak target w m/s","C3 lift at 0.1 s lbf","C3 final vertical speed m/s","Max NED mismatch m/s"],combined_fdm),
    "fit":table(["Input shape","Initial gain","Optimal bounded gain","Raw RMSE m/s","Optimized RMSE m/s","Applied"],
                [("Baseline analytic-section response",number(fit0["prior"]),number(fit0["solution"],5),number(fit0["priorRmse"],5),number(fit0["optimumRmse"],5),"No"),
                 ("Candidate 3 spectral response",number(fit3["prior"]),number(fit3["solution"],5),number(fit3["priorRmse"],9),number(fit3["optimumRmse"],9),"Unity retained")]),
    "allenPlot":plot("Allen Appendix A/B verification transect", "North coordinate (m)", "Vertical air velocity (m/s)",
                     [("Recomputed check case",[(p["y"],p["w"]) for p in score["allen"]["crossSection"]])]),
    "allenComparison":table(["z/zᵢ","Flightline peak/w*","Allen peak/w*","Flightline disk mean/w*","Allen disk mean/w*",
                             "Flightline zero crossing m","Allen zero crossing m","Flightline min/w*","Allen min/w*"],
                            [[number(r[k]) for k in ("fraction","flightPeak","allenPeak","flightMean","allenMean",
                                                     "flightZero","allenZero","flightMin","allenMin")] for r in normalized]),
    "replay":escape(summary["replay"]),
}
body=(ROOT/"template.html").read_text()
for key,value in parts.items():
    body=body.replace("{{"+key+"}}",value)
assert "{{" not in body
(ROOT/"index.html").write_text(body)
