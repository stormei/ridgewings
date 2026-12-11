import {readFileSync, writeFileSync} from 'node:fs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const evidence = 'calibration/evidence/';
const history = read(evidence + 'history.json');
const selected = read(evidence + 'selection.json');
const validation = read(evidence + 'validation/results.json');
const initial = read(evidence + '00-baseline/polar.json');
const final = read(evidence + 'validation/polar.json');
const first = history[0];
const last = history[selected.selectedIteration];
const fmt = (value, digits = 3) => value == null ? '—' : value.toFixed(digits);
const signed = (value, digits = 3) => value == null ? '—' : (value > 0 ? '+' : '') + fmt(value, digits);
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const status = pass => pass ? '<span class="pass">Pass</span>' : '<span class="fail">Fail</span>';
const rms = values => Math.sqrt(values.reduce((sum, value) => sum + value ** 2, 0) / values.length);
const max = values => Math.max(...values);
const absMax = values => max(values.map(Math.abs));
const inside = (value, min, max) => value >= min && value <= max;

function metrics(data, es, me) {
  const residuals = data.comparisons.map(point => point.sinkDeltaMps);
  return {
    maxSink: absMax(residuals), rmsSink: rms(residuals),
    minSink: data.minimumSink, best: data.bestGlide, count: data.polar.length,
    casError: absMax(data.polar.map(point => point.measuredCasKmh - point.targetCasKmh)),
    casRange: max(data.polar.map(point => point.casRangeKmh)),
    sinkRange: max(data.polar.map(point => point.sinkRangeMps)), es, me,
  };
}

const baseline = metrics(initial, first.gates.es, first.gates.me);
const candidate = metrics(final, validation.es.status === 0, validation.me.status === 0);
const reserved = new Set(selected.fitExcludedKmh);
const cases = [
  ['Maximum absolute sink error', '≤ 0.040 m/s', x => x.maxSink <= 0.040, x => fmt(x.maxSink, 4) + ' m/s'],
  ['Equal-weight RMS sink error', '≤ 0.025 m/s', x => x.rmsSink <= 0.025, x => fmt(x.rmsSink, 4) + ' m/s'],
  ['Minimum sink', '0.44–0.50 m/s at 80–90 km/h CAS',
    x => inside(x.minSink.sinkMps, 0.44, 0.50) && inside(x.minSink.targetCasKmh, 80, 90),
    x => fmt(x.minSink.sinkMps, 4) + ' m/s at ' + x.minSink.targetCasKmh + ' km/h'],
  ['Best glide', '54:1–58:1 at 100–115 km/h CAS',
    x => inside(x.best.glideRatio, 54, 58) && inside(x.best.targetCasKmh, 100, 115),
    x => fmt(x.best.glideRatio, 2) + ':1 at ' + x.best.targetCasKmh + ' km/h'],
  ['Steady glides with valid trim and telemetry', '131 points', x => x.count === 131, x => x.count + '/131'],
  ['Largest mean CAS error', '< 0.50 km/h', x => x.casError < 0.5, x => fmt(x.casError, 4) + ' km/h'],
  ['Largest in-window CAS range', '< 0.25 km/h', x => x.casRange < 0.25, x => fmt(x.casRange, 4) + ' km/h'],
  ['Largest in-window sink range', '< 0.08 m/s', x => x.sinkRange < 0.08, x => fmt(x.sinkRange, 4) + ' m/s'],
  ['Shared Es/Me regressions', 'Both pass', x => x.es && x.me, x => Number(x.es) + Number(x.me) + '/2'],
];
const reservedPass = validation.reserved?.status === 0 && validation.reservedData?.length === 4;
const passed = selected.fitPass && cases.every(([, , check]) => check(candidate)) && reservedPass && validation.repeatIdentical;

function chart({title, description, xMin, xMax, yMin, yMax, xTicks, yTicks, xLabel, yLabel, paint}) {
  const x = value => 82 + (value - xMin) / (xMax - xMin) * 714;
  const y = value => 274 - (value - yMin) / (yMax - yMin) * 250;
  const polyline = (points, className) => '<polyline class="' + className + '" points="' +
    points.map(([px, py]) => fmt(x(px), 2) + ',' + fmt(y(py), 2)).join(' ') + '"/>';
  const yGrid = yTicks.map(tick => '<line class="grid" x1="82" x2="796" y1="' + y(tick) + '" y2="' + y(tick) +
    '"/><text x="73" y="' + (y(tick) + 4) + '" text-anchor="end">' + tick + '</text>').join('');
  const xGrid = xTicks.map(tick => '<text x="' + x(tick) + '" y="297" text-anchor="middle">' + tick + '</text>').join('');
  return '<svg class="chart" viewBox="0 0 824 332" role="img"><title>' + escape(title) + '</title><desc>' +
    escape(description) + '</desc>' + yGrid + xGrid +
    '<path class="axes" d="M82 24V274H796"/>' +
    '<text x="440" y="324" text-anchor="middle">' + escape(xLabel) + '</text>' +
    '<text x="17" y="152" transform="rotate(-90 17 152)" text-anchor="middle">' + escape(yLabel) + '</text>' +
    paint(x, y, polyline) + '</svg>';
}

const polarChart = chart({
  title: 'AS 33 Es manufacturer, initial and final glide polars',
  description: 'The seeded model sinks faster than the final model. The final sweep follows the preliminary manufacturer readings.',
  xMin: 80, xMax: 210, yMin: 0.4, yMax: 2.6,
  xTicks: [80, 100, 120, 140, 160, 180, 200, 210], yTicks: [0.5, 1, 1.5, 2, 2.5],
  xLabel: 'Target calibrated airspeed (km/h)', yLabel: 'Sink (m/s, positive down)',
  paint: (x, y, line) => line(initial.polar.map(p => [p.targetCasKmh, p.sinkMps]), 'initial-path')
    + line(final.polar.map(p => [p.targetCasKmh, p.sinkMps]), 'final-path')
    + line(final.reference.points, 'reference-path')
    + final.reference.points.map(([speed, sink]) => '<circle class="ref-dot" cx="' + x(speed) + '" cy="' + y(sink) +
      '" r="' + (reserved.has(speed) ? 4 : 2.8) + '"><title>' + speed + ' km/h, ' + sink + ' m/s' +
      (reserved.has(speed) ? ', reserved' : '') + '</title></circle>').join(''),
});
const convergence = chart({
  title: 'Fit RMS across candidate evaluations',
  description: 'RMS fell after the finite-difference probes and bounded least-squares adjustment. The chosen candidate also met the best-glide speed band.',
  xMin: 0, xMax: history.length - 1, yMin: 0, yMax: 0.225,
  xTicks: history.map(item => item.iteration), yTicks: [0, 0.025, 0.05, 0.10, 0.15, 0.20],
  xLabel: 'Engineering iteration, 0 = seeded baseline', yLabel: 'Ten-point fit RMS (m/s)',
  paint: (x, y, line) => line([[0, 0.025], [history.length - 1, 0.025]], 'reference-path')
    + line(history.filter(p => p.fitRms !== null).map(p => [p.iteration, p.fitRms]), 'trend')
    + history.filter(p => p.fitRms !== null).map(p => '<circle class="' +
      (p.iteration === last.iteration ? 'selected-dot' : p.accepted ? 'accepted-dot' : 'rejected-dot') +
      '" cx="' + x(p.iteration) + '" cy="' + y(p.fitRms) + '" r="' + (p.iteration === last.iteration ? 7 : 4.5) +
      '"><title>Iteration ' + p.iteration + ': ' + fmt(p.fitRms, 5) + ' m/s · ' + escape(p.disposition) + '</title></circle>').join(''),
});

function reportTable(headers, rows) {
  return '<div class="table-wrap"><table><thead><tr>' + headers.map(h => '<th scope="col">' + h + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map((cell, i) => i === 0
      ? '<th scope="row">' + cell + '</th>' : '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
const gatesTable = reportTable(['Approved check', 'Limit', 'Initial evidence', 'Final evidence'], cases.map(
  ([label, limit, check, format]) => [label, limit, format(baseline) + ' · ' + status(check(baseline)),
    format(candidate) + ' · ' + status(check(candidate))],
));
const iterationTable = reportTable(['Iteration', 'Level change', 'Lift slope', 'Fit RMS (m/s)', 'Best glide CAS', 'Disposition', 'Time (s)'],
  history.map(item => [
    '<a href="calibration/' + item.directory + '/assessment.json">' + item.iteration + '</a>', signed(item.params[0] * 100, 2) + '%',
    signed(item.params[1], 4), fmt(item.fitRms, 4), (item.bestGlide?.targetCasKmh ?? '—') + ' km/h',
    escape(item.disposition) + (item.regressions.length ? '<small>' + escape(item.regressions.join(', ')) + '</small>' : ''),
    fmt(item.seconds, 2),
  ]));
const residualTable = reportTable(['CAS target (km/h)', 'Role', 'Manual sink', 'Initial sink', 'Final sink', 'Final Δ', '≤ 0.040 m/s'],
  final.comparisons.map((point, i) => [
    point.speedKmh, reserved.has(point.speedKmh) ? 'Reserved' : 'Fit', fmt(point.referenceSinkMps, 2),
    fmt(initial.comparisons[i].modelSinkMps, 4), fmt(point.modelSinkMps, 4), signed(point.sinkDeltaMps, 4),
    status(Math.abs(point.sinkDeltaMps) <= 0.04),
  ]));
const heldOutTable = reportTable(['Target CAS (km/h)', 'Altitude loss (m)', 'Sink (m/s)', 'Δ vs chart (m/s)', 'Result'],
  (validation.reservedData ?? []).map(point => [point.speedKmh, fmt(point.altitudeLossM, 3), fmt(point.sinkMps, 4),
    signed(point.errorMps, 4), status(Math.abs(point.errorMps) <= 0.04)]));
const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
'<title>AS 33 Es | Blind Calibration Challenge</title><style>' +
':root{color-scheme:light;--ink:#1b2931;--muted:#50646c;--line:#d7e0e0;--teal:#087666;--rust:#a84f36;--paper:#f3f7f6}*{box-sizing:border-box}' +
'body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.58 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:48px 26px 74px}' +
'header{border-top:5px solid var(--teal);padding-top:23px;margin-bottom:24px}h1,h2,h3,p,dl{margin:0}h1{font-family:Georgia,serif;font-weight:500;font-size:clamp(2.2rem,6vw,4rem);line-height:1.06;margin:.18em 0 .34em}h2{font-size:1.37rem;margin-bottom:11px}h3{font-size:1.1rem;margin:18px 0 7px}' +
'.kicker,.caption,small,dt{color:var(--muted)}.kicker{font-size:.88rem;letter-spacing:.06em}.lead{font-size:1.15rem;max-width:74ch}p+p{margin-top:9px}section{margin:24px 0;padding:24px 26px 26px;background:white;border:1px solid var(--line);border-radius:8px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:16px;margin:22px 0 0}.metrics>div{border-left:3px solid var(--line);padding-left:14px}.metrics dd{font-size:1.35rem;font-weight:650;margin:3px 0}' +
'.chart{display:block;width:100%;height:auto;margin:18px 0 0;overflow:visible}.chart text{font:13px system-ui,sans-serif;fill:#41545c}.grid{stroke:#dae2e3;stroke-width:1}.axes{stroke:#849396;fill:none}.chart polyline{fill:none;stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}.initial-path{stroke:var(--rust)}.final-path{stroke:var(--teal)}.chart .reference-path{stroke:#536879;stroke-dasharray:6 5;stroke-width:1.7}.ref-dot{fill:white;stroke:#536879;stroke-width:1.4}.trend{stroke:#789195}.accepted-dot{fill:var(--teal)}.rejected-dot{fill:var(--rust)}.selected-dot{fill:var(--teal);stroke:#152530;stroke-width:2}.legend{display:flex;flex-wrap:wrap;gap:9px 24px;font-size:.9rem;margin:4px 0 13px}.legend span:before{display:inline-block;content:"";width:16px;height:3px;border-radius:2px;background:var(--legend);margin-right:6px;vertical-align:middle}' +
'.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:.91rem;font-variant-numeric:tabular-nums}th,td{text-align:left;vertical-align:top;padding:8px 9px;border-bottom:1px solid var(--line)}thead th{background:#edf4f2}tbody th{font-weight:600}td small{display:block}.pass{color:#08604c;font-weight:680}.fail{color:#a13a24;font-weight:680}a{color:#12665e;text-underline-offset:2px}ul{padding-left:1.2em;margin:9px 0 0}li+li{margin-top:6px}code{overflow-wrap:anywhere;font-size:.86em}.caption{font-size:.91rem}@media(max-width:540px){main{padding:27px 13px}section{padding:15px}th,td{padding:6px}}@media print{body{background:white}main{padding:0}section{break-inside:avoid}}' +
'</style><main><header><p class="kicker">Controlled recovery test · 10 December 2026</p><h1>AS 33 Es calibration challenge</h1><p class="lead">' +
(passed ? 'The seeded model failed four performance gates and the Es regression. Iteration ' + last.iteration + ' passed the approved glide gates, shared-model checks and reserved-speed validation.'
  : 'The selected model did not pass the complete verification protocol.') +
'</p><dl class="metrics"><div><dt>Initial / final RMS, all 14 readings</dt><dd>' + fmt(baseline.rmsSink, 4) + ' → ' + fmt(candidate.rmsSink, 4) +
' m/s</dd></div><div><dt>Engineering iterations</dt><dd>' + (history.length - 1) + ' of ' + selected.maxIterations +
'</dd></div><div><dt>Optimizer execution</dt><dd>' + fmt(selected.seconds, 1) + ' s</dd></div></dl></header>' +
'<section><h2>Manufacturer curve and measured glides</h2>' + polarChart +
'<div class="legend"><span style="--legend:#536879">Manufacturer readings</span><span style="--legend:#a84f36">Seeded baseline</span><span style="--legend:#087666">Final calibration</span></div>' +
'<p class="caption">The manufacturer polyline joins 14 approximate readings. Larger reference markers identify the four reserved speeds. The simulated series contain 131 points and use the unchanged flap schedule.</p></section>' +
'<section><h2>Approved acceptance criteria</h2>' + gatesTable +
'<p class="caption">Criteria use unrounded telemetry. The fit process excluded four reference points. This table uses all 14 after selection.</p></section>' +
'<section><h2>Convergence and parameter evolution</h2>' + convergence +
'<div class="legend"><span style="--legend:#536879">Approved RMS limit</span><span style="--legend:#087666">Incumbent</span><span style="--legend:#a84f36">Rejected</span></div>' +
'<p>The optimizer adjusted the existing clean drag coefficient table as <code>C<sub>D</sub> × [1 + level + slope × clamp(C<sub>L</sub> − 0.7, −1, 1)]</code> relative to the seeded XML. It used signed residuals from ten fit cases and bounds of −30% to +20% on level and −0.20 to +0.20 on slope. The remaining aerodynamic tables and aircraft settings were held fixed.</p>' +
'<p>Finite-difference probes led to a least-squares candidate that had low residuals but put best glide at 98 km/h. A separate gate-guided phase bracketed that candidate with a measured probe whose best glide fell inside the approved speed band. The midpoint passed the fit gates without trading away a previously passing gate or fit point.</p>' +
iterationTable + '</section>' +
'<section><h2>Frozen selection and reserved measurements</h2><p>Iteration ' + last.iteration +
' was frozen before scoring the reserved speeds of 90, 120, 160 and 200 km/h. The full independent process repeat produced ' +
(validation.repeatIdentical ? 'byte-identical sweep JSON' : 'different sweep JSON') +
'. The existing reserved-speed harness estimated sink from MSL altitude loss over twenty seconds with the unloaded browser tow hook.</p>' +
heldOutTable + '<h3>All reference readings</h3><p class="caption">Sink and signed residuals are in m/s. Residual is simulation minus chart.</p>' + residualTable + '</section>' +
'<section><h2>Isolation and provenance</h2><p>Codex prepared the perturbation and designed the optimizer in the same chat, so this is classified as a controlled recovery test. The autonomous optimizer ran in a separate macOS process whose profile denied reads of the stable AS 33 XML, its known prior copies, the workspace calibration notes and the ground-truth directory. Read-denial probes returned EPERM. The optimizer received the seeded XML and frozen test inputs. The manifest was kept outside its process and was not used in candidate selection.</p>' +
'<p>Seed 20261210 generated deterministic changes to the clean drag table. The selected XML remains in the experiment directory. The stable XML was verified byte-for-byte by SHA-256 before and after the experiment. No experimental files were merged into the simulator.</p>' +
'<p>Node ' + escape(final.runtime.node) + ' and JSBSim WASM ' + escape(final.runtime.sdkVersion) + ' ran the existing 120 Hz sweep. Each point started at 300 ft MSL with 5 s settling and 20 s sampling, still standard air, default model CG, gear and airbrakes retracted, 18 m span and 400 kg mass. Wall-clock time from baseline launch to final selection was ' +
fmt(selected.elapsedSeconds, 1) + ' s, including the pause to add the next search strategy. Final validation took ' + fmt(validation.seconds, 1) +
' s. The user authorized the protocol and limit. No human chose or approved individual parameters during the run.</p>' +
'<ul><li><a href="calibration/evidence/history.json">Complete machine-readable iteration history</a> and <a href="calibration/evidence/selection.json">frozen selection and input hashes</a></li>' +
'<li><a href="calibration/evidence/00-baseline/polar.json">Baseline sweep</a>, <a href="calibration/evidence/validation/polar.json">final sweep</a> and <a href="calibration/evidence/validation/results.json">validation results</a></li>' +
'<li><a href="calibration/evidence/selected.xml">Selected model</a>, <a href="isolation-check.txt">isolation probes</a> and <a href="ground-truth/perturbations.json">separate preparation manifest</a></li></ul></section>' +
'<section><h2>What the experiment validates</h2><p>The source is Schleicher’s AS 33 Es Flight Manual, issue 01.11.2020, section 5.3.1, figure 5.3-1, printed page 5.9. It labels this 18 m, 400 kg curve a preliminary estimate. The chart omits the airspeed convention and test CG and gives no statistical uncertainty. The seeded model was derived from an XML already informed by this curve. Success here demonstrates closed-loop recovery from seeded drag errors within the chosen parameter family. <a href="' + escape(final.reference.url) + '">Manufacturer chart</a></p>' +
'<p><strong>Independent real-world flight-data validation remains open.</strong> The four reserved points come from the same manufacturer curve. The separate altitude-loss method is an independent simulator measurement. The available 2024 Idaflieg/DLR account covers an AS 33 Me at 599.4 kg. This test does not establish stall, handling, or other mass and configuration fidelity. <a href="https://nordicgliding.com/polarkurven-18-m-den-nye-performance-revolution/">Published flight-test configuration</a></p></section></main></html>';
writeFileSync(new URL('report.html', import.meta.url), html + '\n');
console.log(JSON.stringify({passed, baseline, candidate, reservedPass, iterations: history.length - 1}));
if (!passed) process.exitCode = 1;
