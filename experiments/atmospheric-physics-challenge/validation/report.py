"""Build the browser and field-observation report from captured results."""
import html
import json
from pathlib import Path

ROOT=Path(__file__).parent
E=html.escape

def load(name):
    p=ROOT/name
    return json.loads(p.read_text()) if p.exists() and p.stat().st_size else None

def f(x,n=2):
    return "—" if x is None else f"{x:.{n}f}"

def table(columns,rows):
    return ('<div class="scroll"><table><thead><tr>'
            + ''.join(f'<th scope="col">{E(str(a))}</th>' for a in columns)+'</tr></thead><tbody>'
            + ''.join('<tr>'+''.join(f'<td>{E(str(a))}</td>' for a in row)+'</tr>' for row in rows)
            + '</tbody></table></div>')

obs=load('observations-results.json')
perf=load('browser-results.json')
mode_rows=[]
pair_rows=[]
capture_rows=[]
if perf:
    for mode,result in perf['modes'].items():
        ratio=result['exploratoryRatio']
        mode_rows.append([mode,result['eligiblePairs'],f(result['baselineMedianP95']),f(result['candidateMedianP95']),f(ratio,3),result['decision']])
    for pair in perf['pairs']:
        pair_rows.append([pair['mode'],pair['index'],f(pair.get('startDeltaM')),f(pair.get('endDeltaM')),
                          f(pair.get('p95Baseline')),f(pair.get('p95Candidate')),
                          'Eligible' if pair['eligible'] else pair['reason']])
    for capture in perf['runs']:
        valid=capture.get('flightValidation') or {}
        capture_rows.append([capture['step'],capture['variant'],capture['caseMode'],f(capture['p50']),f(capture['p95']),f(capture['p99']),f(capture['cpu']),f(capture['fps'],1),
                             capture['frames'],capture['stalls'],f(valid.get('airborneFraction'),3),capture['reason'] or 'Captured'])
sections={}
sections['browser']=table(['Lift diagnostics','Eligible pairs / 5','Baseline median p95 ms','Candidate median p95 ms','Candidate/baseline p95','Gate decision'],mode_rows)
sections['pairs']=table(['Diagnostics','Pair','Start delta m','End delta m','Baseline p95 ms','Candidate p95 ms','Eligibility'],pair_rows)
sections['runs']=table(['Sequence','Revision','Diagnostics','p50 ms','p95 ms','p99 ms','Mean CPU ms','FPS','Frames','Stalls >50 ms','Airborne fraction','Capture'],capture_rows)
if obs:
    rows=[]
    for name,d in obs['thermal'].items():
        rows.append([name,d['depthMode'],f(d['cases'][0]['depth'],1),f(d['peak']),f(d['lower'],4),f(d['upper'],4),
                     ', '.join(f(c['peak']) for c in d['cases']),'Pass' if d['pass'] else 'Fail'])
    sections['thermal']=table(['Run','Normalization depth','Depth m','Peak z/zᵢ','Variance 0.35 m²/s²','Variance 0.75 m²/s²','Five seed peaks','Shape screen'],rows)
    rows=[]
    for name,d in obs['ridge'].items():
        rows.append([name,len(d['rows']),f(d['rmseOverUStar'],3),f(d['biasOverUStar'],3),f(d['rmsObservedSD'],3),
                     f(d['rescaledRMSEMps'],3),f(d['rescaledBiasMps'],3),f"{d['signsMatch']}/{d['signsResolved']}",
                     'Pass' if d['pass'] else 'Fail'])
    sections['ridge']=table(['Run','Sonic records','RMSE w/u*','Bias w/u*','RMS observed SD','Rescaled RMSE m/s','Rescaled bias m/s','Resolved signs','Screen'],rows)
    sections['masts']=table(['Mast / sensor','Samples','Model AGL m','Observed mean w/u*','Observed SD','C3 prediction','Signed residual'],
                           [[r['id'],r['n'],f(r['modelAGL']),f(r['observedWOverUStar'],3),f(r['observedSDOverUStar'],3),
                             f(r['predictedWOverUStar'],3),f(r['residual'],3)] for r in obs['ridge']['candidate']['rows']])

    traces=[(('Baseline' if n=='baseline' else 'Candidate' if n=='candidate' else 'Candidate, buoyancy ceiling'),data['combined'])
            for n,data in obs['thermal'].items()]
    color=['#285f9b','#087b66','#a44b35']
    w,h=560,267
    xmax=max(a['varianceM2S2'] for _,rows in traces for a in rows)
    xp=lambda x:63+465*x/xmax
    yp=lambda y:218-210*y
    parts=[f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="Simulated variance profiles. The green band marks the observational shape threshold.">',
           f'<rect x="63" y="{yp(.35)}" width="465" height="{yp(.15)-yp(.35)}" fill="#e4efe6"/>']
    for i in range(6):
        v=i/5
        parts+=[f'<path class="grid" d="M 63 {yp(v)} h 465"/>',
                f'<text x="55" y="{yp(v)+4}" text-anchor="end">{v:.1f}</text>',
                f'<text x="{xp(v*xmax):.1f}" y="236" text-anchor="middle">{v*xmax:.3f}</text>']
    for j,(_,rows) in enumerate(traces):
        d=' '.join(f'{xp(r["varianceM2S2"]):.2f},{yp(r["level"]):.2f}' for r in rows)
        parts.append(f'<polyline points="{d}" fill="none" stroke="{color[j]}" stroke-width="2.5"/>')
    parts+=['<text x="295" y="257" text-anchor="middle">Median variance (m²/s²)</text>',
            '<text x="13" y="129" text-anchor="middle" transform="rotate(-90 13 129)">Normalized height z/zᵢ</text></svg>']
    sections['plot']=''.join(parts)+'<p class="meta">'+' · '.join(f'<span style="color:{color[i]}">{E(name)}</span>' for i,(name,_) in enumerate(traces))+'</p>'
else:
    for key in ('thermal','ridge','masts','plot'):
        sections[key]='<p>No completed observational score available.</p>'
page=(ROOT/'report-template.html').read_text()
for k,v in sections.items():
    page=page.replace('{{'+k+'}}',v)
assert '{{' not in page
(ROOT/'index.html').write_text(page)
