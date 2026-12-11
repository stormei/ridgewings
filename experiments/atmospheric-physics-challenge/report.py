"""Render the frozen measurements and engineering assessment as standalone HTML."""
import gzip
import html
import json
import math
import statistics
import sys
from pathlib import Path

HERE = Path(__file__).parent
BASELINE = HERE / "baseline"
RAW = Path(sys.argv[1]) if len(sys.argv) > 1 else BASELINE / "measurements.json.gz"
with gzip.open(RAW, "rt") as f:
    data = json.load(f)

COLORS = ("#067b75", "#af471c", "#4a63ad", "#893889", "#526e25", "#53483d")
esc = html.escape


def f(value, digits=3):
    return "—" if value is None else f"{value:.{digits}f}"


def table(headers, rows):
    heading = "".join(f'<th scope="col">{esc(str(col))}</th>' for col in headers)
    body = "".join("<tr>" + "".join(f"<td>{esc(str(col))}</td>" for col in row) + "</tr>" for row in rows)
    return f'<div class="table"><table><thead><tr>{heading}</tr></thead><tbody>{body}</tbody></table></div>'


def chart(title, lines, xlabel, ylabel, *, xlim=None, ylim=None):
    width, height = 580, 290
    left, top, right, bottom = 61, 15, 15, 48
    plot_w, plot_h = width - left - right, height - top - bottom
    points = [p for _, line in lines for p in line if p[1] is not None]
    xmin, xmax = xlim or (min(x for x, _ in points), max(x for x, _ in points))
    ymin, ymax = ylim or (min(y for _, y in points), max(y for _, y in points))
    xp = lambda x: left + plot_w * (x - xmin) / (xmax - xmin)
    yp = lambda y: top + plot_h * (ymax - y) / (ymax - ymin)
    svg = [f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{esc(title)}">']
    for i in range(6):
        y = ymin + i * (ymax - ymin) / 5
        svg.append(f'<path class="grid" d="M {left} {yp(y)} h {plot_w}"/><text x="{left - 7}" y="{yp(y) + 4}" text-anchor="end">{y:.3g}</text>')
    for i in range(6):
        x = xmin + i * (xmax - xmin) / 5
        svg.append(f'<text x="{xp(x)}" y="{height - 29}" text-anchor="middle">{x:.4g}</text>')
    if ymin < 0 < ymax:
        svg.append(f'<path class="zero" d="M {left} {yp(0)} h {plot_w}"/>')
    for i, (_, line) in enumerate(lines):
        path = []
        start = True
        for x, y in line:
            if y is None:
                start = True
            else:
                path.append(f'{"M" if start else "L"}{xp(x):.2f},{yp(y):.2f}')
                start = False
        svg.append(f'<path stroke="{COLORS[i]}" stroke-width="2.2" fill="none" d="{" ".join(path)}"/>')
    svg.append(f'<text x="{width / 2}" y="{height - 7}" text-anchor="middle">{esc(xlabel)}</text>')
    svg.append(f'<text x="15" y="{height / 2}" text-anchor="middle" transform="rotate(-90 15 {height / 2})">{esc(ylabel)}</text></svg>')
    legend = "".join(f'<span><i style="background:{COLORS[i]}"></i>{esc(label)}</span>' for i, (label, _) in enumerate(lines))
    return f'<figure><figcaption>{esc(title)}</figcaption>{"".join(svg)}<div class="legend">{legend}</div></figure>'


def heatmap(title, rows, xs, unit):
    ys = [row["y"] for row in rows]
    data_abs = max(abs(v) for row in rows for v in row["samples"])
    width, height = 580, 290
    x0, y0, pw, ph = 62, 14, 483, 224
    dw, dh = pw / len(xs), ph / len(ys)
    cells = []
    for j, row in enumerate(rows):
        for i, value in enumerate(row["samples"]):
            mix = min(1, abs(value) / data_abs)
            target = (7, 121, 106) if value > 0 else (180, 63, 29)
            rgb = tuple(round(246 + (channel - 246) * mix) for channel in target)
            cells.append(f'<rect x="{x0+i*dw:.2f}" y="{y0+ph-(j+1)*dh:.2f}" width="{dw+.03:.2f}" height="{dh+.03:.2f}" fill="rgb{rgb}"/>')
    labels = [
        f'<text x="{x0 + i * pw / 5}" y="{height - 33}" text-anchor="middle">{xs[0] + i * (xs[-1] - xs[0]) / 5:.0f}</text>' for i in range(6)
    ] + [
        f'<text x="{x0 - 8}" y="{y0+ph-i*ph/4+4}" text-anchor="end">{ys[-1] * i / 4:.0f}</text>' for i in range(5)
    ]
    return (f'<figure><figcaption>{esc(title)}</figcaption><svg role="img" aria-label="{esc(title)}" viewBox="0 0 {width} {height}">'
            + "".join(cells + labels)
            + f'<text x="{width/2}" y="{height-9}" text-anchor="middle">East (m)</text>'
            + f'<text x="15" y="{height/2}" text-anchor="middle" transform="rotate(-90 15 {height/2})">Height (m above mean datum)</text></svg>'
            + f'<div class="legend"><span><i style="background:#b43f1d"></i>−{data_abs:.2f}</span><span>0</span>'
            + f'<span><i style="background:#07796a"></i>+{data_abs:.2f} {unit}</span> <span>Symmetric scale</span></div></figure>')


thermal = data["thermal"]
fair = next(c for c in thermal if c["atmosphere"] == "fair" and c["windMps"] == 8)
row600 = next(p for p in fair["profiles"]["atHeight"] if p["y"] == 600)
ridge = {(c["terrain"], c["id"]): c["rows"] for c in data["ridge"]}
fdm = {c["id"]: c for c in data["jsbsim"]}


def levels(rows, agl):
    return [r for r in rows if r["agl"] == agl]


def heating_rows():
    for c in thermal:
        p = max(c["profiles"]["vertical"], key=lambda x: x["w"])
        t = c["timeSeries"][30]
        source = t.get("core")
        off = next((r["time"] for r in c["timeSeries"] if r["time"] >= 610 and r.get("core") is None), None)
        yield (c["atmosphere"], c["windMps"], f(p["w"]), p["y"], f(t["w"]),
               f(source["radius"] if source else None, 1),
               f(source["x"] - source["sourceX"] if source else None, 1),
               "Continuous forcing" if c["atmosphere"] == "legacy" else off or ">1800",
               f(max((r["cap"] or 0) for r in c["timeSeries"]), 2))


def flow_rows():
    for (terrain, name), rows in ridge.items():
        low = levels(rows, 120)
        upper = levels(rows, 600)
        ref = [r["up"] - r["reference"] for r in low if r["reference"] is not None]
        yield (terrain, name, f(max(r["up"] for r in low)), f(min(r["up"] for r in low)),
               f(max(r["up"] for r in upper)), f(max(abs(r["surfaceNormalResidual"]) for r in levels(rows, 0))),
               f(math.sqrt(statistics.mean(x * x for x in ref)) if ref else None))


def fdm_rows():
    for name, c in fdm.items():
        rows = c["rows"]
        row = rows[1]
        yield (name, c["model"], ", ".join(f(v, 3) for v in row["ned"]), f(max(r["targetUp"] for r in rows)),
               f(row["alpha"]), f(row["liftLbs"], 1), f(row["rollRate"], 5), f(rows[-1]["vs"]),
               f(c["maxWindError"], 12))


def gust_rows():
    for id in ("flat-calm", "flat-wind", "ridge-lee", "convective-edge"):
        records = [r["stats"] for r in data["gust"] if r["id"] == id]
        sd = [r["up"]["sd"] for r in records]
        yield (id, *(f(statistics.median(r[key]["sd"] for r in records), 4) for key in ("east", "north", "up")),
               f"{min(sd):.4f} to {max(sd):.4f}", f(statistics.median(r["up"]["mean"] for r in records), 4),
               *(f(statistics.median(r["up"][key] for r in records)) for key in ("correlation1s", "correlation10s")))


def stability_rows():
    a, *rest = data["stability"]["fields"]
    for b in rest:
        yield (f(b["step"], 1), *(f(max(abs(x[key] - y[key]) for x, y in zip(a["trace"], b["trace"])), 9)
                                   for key in ("east", "north", "up")))


def thermal_timing():
    by_name = {c["id"]: c["rows"] for c in data["jsbsim"]}
    step = by_name["step"]
    onset = next(r for r in step if r["targetUp"] > 0)
    # The chart uses retained output at 0.1 s intervals.
    reached = next(r for r in step if r["up"] >= 2 * (1 - math.exp(-1)))
    return f"First retained step command {onset['time']:.1f} s. First retained 63.2% response {reached['time']:.1f} s."


def row_summary():
    a = ridge[("gaussian", "parallel")]
    b = ridge[("gaussian", "cross-east")]
    r600 = fair["timeSeries"][30]
    core = r600["core"]
    query = data["queryEffect"]["map"]["atCore"]
    worst_error = max(c["maxWindError"] for c in data["jsbsim"])
    return (f"Seed 731 · ridge +{max(r['up'] for r in levels(b, 120)):.2f} m/s at 120 m AGL · "
            f"surface-aligned wind residual {max(abs(r['up']) for r in levels(a, 120)):.3f} m/s · "
            f"fair thermal {r600['w']:.2f} m/s at its 600 m source centroid · "
            f"prior map query leaves {query:.2f} m/s at the 600 m centroid after forcing shuts off · "
            f"maximum mismatch with JSBSim total wind {worst_error:.2e} m/s.")


def axis_crossings():
    # Report the contiguous positive-core interval about the source centroid.
    def crossing(a, b, key):
        return a["d"] - a[key] * (b["d"] - a["d"]) / (b[key] - a[key])
    values = row600["radial"]
    answers = []
    for key in ("along", "across"):
        edges = [crossing(a, b, key) for a, b in zip(values, values[1:]) if (a[key] > 0) != (b[key] > 0)]
        inner = [max((x for x in edges if x <= 0), default=None), min((x for x in edges if x >= 0), default=None)]
        answers.append((key, *(f(v, 1) for v in inner), f(min(r[key] for r in values)),
                        f(max(r[key] for r in values))))
    return answers


plot_data = fair["profiles"]
ridge_plot = ridge[("gaussian", "cross-east")]
low_plot = levels(ridge[("lowHill", "cross-east")], 120)
thermal_lines = [(c["atmosphere"], [(v["w"], v["y"]) for v in c["profiles"]["vertical"]])
                 for c in thermal if c["windMps"] == 8]
lifecycle_lines = [(c["atmosphere"], [(r["time"], r["w"] or 0) for r in c["timeSeries"]])
                   for c in thermal if c["windMps"] == 8]
quantities = {
    "summary": esc(row_summary()),
    "runtime": esc(f"{data['manifest']['runtime']['node']} / {data['manifest']['host']['cpu']} / "
                   f"{data['manifest']['host']['platform']} {data['manifest']['host']['release']}"),
    "head": esc(data["manifest"]["head"]),
    "thermalTable": table(["Air mass", "Wind m/s", "Peak w m/s", "Peak height m", "600 m w m/s",
                           "600 m scale m", "600 m east offset m", "First absence from 610 s", "Peak cloud amount"], heating_rows()),
    "radialTable": table(["Axis at 600 m", "First zero − m", "First zero + m", "Minimum m/s", "Maximum m/s"], axis_crossings()),
    "thermalPlots": chart("Centroid profile at t = 300 s, w versus height", thermal_lines, "Vertical air velocity (m/s)", "Height (m AGL)")
        + chart("Fair thermal at 600 m AGL, t = 300 s", [(k, [(r["d"], r[k]) for r in row600["radial"]]) for k in ("along", "across")],
                "Distance from source centroid (m)", "Vertical air velocity (m/s)")
        + heatmap("Fair thermal east–height slice at t = 300 s", plot_data["slice"], plot_data["sliceX"], "m/s")
        + chart("600 m centroid history; heating removed at 610 s except Legacy", lifecycle_lines, "Simulation time (s)", "Vertical air velocity (m/s)"),
    "parcel": table(["Uniform wind m/s", "State step s", "Packet move m/step", "Max retained", "Heat at 600 s", "Heat at 1200 s", "Peak cap supply amount"],
                    [(wind, 10, f(next(p["vx"] for r in rows for p in r["parcels"]) * 10, 1), max(len(r["parcels"]) for r in rows),
                      f(rows[60]["heat"]), f(rows[120]["heat"]), f(max(r["cloud"]["amount"] for r in rows)))
                     for wind, rows in data["parcelKernel"].items()]),
    "driftPlot": chart("Fair thermal centroid offset from ground trigger, 600 m AGL",
                     [(label, [(r["time"], (r["core"][axis] - r["core"][source]) if r.get("core") else None)
                               for r in fair["timeSeries"]])
                      for label, axis, source in (("East offset", "x", "sourceX"), ("South offset", "z", "sourceZ"))],
                     "Simulation time (s)", "Centroid displacement (m)"),
    "distribution": table(["Seed", "Usable sources / 49 cells at 600 m", "Mean source strength m/s", "Mean radius scale m"],
                    [(row["seed"], len(row["sources"]), f(statistics.mean(s["strength"] for s in row["sources"])),
                      f(statistics.mean(s["radius"] for s in row["sources"]), 1)) for row in data["distribution"]]),
    "ridgeTable": table(["Terrain", "Wind", "120 m max m/s", "120 m min m/s", "600 m max m/s", "Max surface residual m/s", "120 m analytic RMSE m/s"], flow_rows()),
    "ridgePlots": chart("Gaussian ridge section, wind from west", [(f"{y} m AGL", [(r["x"], r["up"]) for r in levels(ridge_plot, y)])
                          for y in (25, 120, 300, 600, 1200)], "East of ridge crest (m)", "Vertical air velocity (m/s)")
        + chart("Gentle sinusoid at 120 m AGL", [("Flightline", [(r["x"], r["up"]) for r in low_plot]),
                 ("Linear neutral potential flow", [(r["x"], r["reference"]) for r in low_plot])],
                 "East of crest (m)", "Vertical air velocity (m/s)"),
    "ridgeCloud": table(["Legacy tanh escarpment fixture", "Ridge caps"], [(c["id"], len(c["sources"])) for c in data["ridgeCloud"]]),
    "windTable": table(["Air mass", "10 m E / N m/s", "220 m E / N m/s", "1000 m E / N m/s", "2400 m E / N m/s"],
                      [(model, *(f'{f(r["east"])} / {f(r["north"])}' for r in rows if r["y"] in (10, 220, 1000, 2400)))
                       for model, rows in data["wind"].items()]),
    "gustTable": table(["Five seeds, medians", "σ east m/s", "σ north m/s", "σ up m/s", "σ up range m/s", "Mean up m/s", "ρ up 1 s", "ρ up 10 s"], gust_rows()),
    "stability": table(["Query step s (vs 1 s)", "Max ΔE m/s", "Max ΔN m/s", "Max Δup m/s"], stability_rows()),
    "query": table(["Query at 0 s", "Core present at 600 s", "Centroid w m/s", "Retained packets"],
                   [(k, bool(r["activeCore"]), f(r["atCore"]), r["state"]["parcels"]) for k, r in data["queryEffect"].items()]),
    "stress": esc(f"{len(data['stability']['stress'])} finite stress probes, "
                  f"observed w range {min(r['up'] for r in data['stability']['stress']):.3f} to "
                  f"{max(r['up'] for r in data['stability']['stress']):.3f} m/s. "
                  f"Final anchor and site counts {data['stability']['finalCache']['cachedTerrainCells']} and "
                  f"{data['stability']['finalCache']['thermalSites']}."),
    "fdmTable": table(["Case", "Aircraft", "N / E / D m/s at 0.1 s", "Peak target up m/s", "AoA at 0.1 s °", "Lift at 0.1 s lbf",
                       "Roll rate at 0.1 s rad/s", "Final vertical speed m/s", "Max NED error m/s"], fdm_rows()),
    "fdmPlots": chart("AS 33 vertical wind step", [(k, [(r["time"], r[key]) for r in fdm["step"]["rows"]])
                      for k, key in (("Target", "targetUp"), ("Filtered", "up"), ("Aircraft vertical speed", "vs"))],
                      "Simulation time (s)", "Velocity (m/s)")
        + chart("Thermal and ridge transects, centre wind before filtering",
                [(k, [(r["time"], r["targetUp"]) for r in fdm[k]["rows"]]) for k in ("thermal", "thermal-following", "ridge")],
                "Simulation time (s)", "Vertical air velocity (m/s)"),
    "stepTiming": esc(thermal_timing()),
    "thermodynamics": table(["AS 33 case at 0.1 s", "Temperature K", "Sea-level pressure hPa", "Density kg/m³", "SDK turbulence mode enum"],
                          [(k, f(r["temperatureK"], 2), f(r["seaLevelPressureHpa"], 2), f(r["density"], 4), r["sdkTurbType"])
                           for k in ("still", "imported") for r in [fdm[k]["rows"][1]]]),
    "timing": table(["Operation", "Timed samples", "Median ms", "P95 ms", "Max ms"],
                    [(r["id"], r["n"], f(r["p50Ms"]), f(r["p95Ms"]), f(r["maxMs"])) for r in data["timing"]]),
    "manifest": esc(json.dumps(data["manifest"], indent=2)),
}

result = (HERE / "report-template.html").read_text()
for name, value in quantities.items():
    marker = "{{" + name + "}}"
    if marker in result:
        result = result.replace(marker, value)
(BASELINE / "index.html").write_text(result)
