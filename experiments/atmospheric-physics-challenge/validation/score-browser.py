"""Score captured native flight timing runs without changing the frozen gate."""
import hashlib
import json
import math
import statistics
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT=Path(__file__).parent
hashes=dict((line.split()[1],line.split()[0]) for line in (ROOT/'PROTOCOL.sha256').read_text().splitlines())
name_align='browser-start-alignment.json'
assert hashlib.sha256((ROOT/name_align).read_bytes()).hexdigest()==(ROOT/'ALIGNMENT.sha256').read_text().split()[0]
for name in ('browser-protocol.json','browser-amendment.json'):
    assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==hashes[name]
protocol=json.loads((ROOT/'browser-protocol.json').read_text())
base=Path(sys.argv[1])
runs={}
pilots=[]
failures=[]

def position_error(a,b):
    return math.dist([a[k] for k in 'xyz'],[b[k] for k in 'xyz'])

for variant in ('baseline','candidate'):
    for p in sorted((base/variant/'reports/native-flight').glob('*.json')):
        if 'progress' in p.name:
            continue
        capture=json.loads(p.read_text())
        query=parse_qs(urlsplit(capture.get('benchRequest','')).query)
        if 'benchstep' not in query:
            continue
        step=int(query['benchstep'][0])
        data=dict(capture,variant=variant,step=step,caseMode=query['benchdiag'][0],captureFile=p.name)
        frames=data.get('frameTimesMs') or []
        data['p50']=sorted(frames)[math.ceil(.5*len(frames))-1] if frames else None
        if query.get('benchphase')!=['matched']:
            pilots.append(data)
            continue
        if step in runs:
            failures.append(dict(step=step,error='Duplicate completed capture',files=[runs[step]['captureFile'],p.name]))
            continue
        runs[step]=data

def own_failure(r):
    if r.get('invalid'):
        return r.get('reason','Native benchmark invalidated')
    context=r['context']
    if r['elapsedMs']<60000 or not r['frameTimesMs']:
        return 'Incomplete measurement window'
    if (context['width'],context['height'])!=(1920,1080):
        return 'Unexpected canvas resolution'
    if not context['focused'] or context['hidden'] or not r['contextAtEnd']['focused'] or r['contextAtEnd']['hidden']:
        return 'Focus or visibility mismatch'
    if r['flightValidation']['airborneFraction']<protocol['samples']['minimumAirborneFraction']:
        return 'Airborne fraction below frozen minimum'
    return None

pairs=[]
for i in range(0,20,2):
    group={runs[k]['variant']:runs[k] for k in (i,i+1) if k in runs}
    mode='off' if i<10 else 'on'
    pair=dict(mode=mode,index=i//2+1,eligible=False)
    if len(group)!=2:
        pair['reason']='Missing paired capture'
    else:
        b,c=(group[v] for v in ('baseline','candidate'))
        err=own_failure(b) or own_failure(c)
        if err:
            pair['reason']=err
        elif b['context']['signature']!=c['context']['signature'] or b['userAgent']!=c['userAgent']:
            pair['reason']='Browser or rendering signature differs'
        else:
            pair.update(startDeltaM=position_error(b['context']['position'],c['context']['position']),
                endDeltaM=position_error(b['contextAtEnd']['position'],c['contextAtEnd']['position']),
                p95Baseline=b['p95'],p95Candidate=c['p95'])
            if pair['startDeltaM']>1:
                pair['reason']='Measurement start positions exceed 1 m separation'
            else:
                pair['eligible']=True
    pairs.append(pair)

modes={}
for mode in ('off','on'):
    valid=[p for p in pairs if p['mode']==mode and p['eligible']]
    ratios=[p['p95Candidate']/p['p95Baseline'] for p in valid]
    score=(statistics.median(p['p95Candidate'] for p in valid)/
           statistics.median(p['p95Baseline'] for p in valid)) if ratios else None
    complete=len(valid)==protocol['samples']['plannedPairsPerMode']
    modes[mode]=dict(eligiblePairs=len(valid),exploratoryRatio=score,
        baselineMedianP95=statistics.median(p['p95Baseline'] for p in valid) if valid else None,
        candidateMedianP95=statistics.median(p['p95Candidate'] for p in valid) if valid else None,
        decision=('pass' if score<=protocol['gate']['maximum'] else 'fail') if complete else 'inconclusive')
summary=[]
for row in sorted(runs.values(),key=lambda x:x['step']):
    summary.append({key:row[key] for key in ('variant','step','caseMode','captureFile')}|
        {key:row.get(key) for key in ('elapsedMs','p95','p99','p50','fps','stalls','frames','cpu','userAgent','receivedAt','context','contextAtEnd','flightValidation','reason')})
print(json.dumps(dict(pairs=pairs,modes=modes,failures=failures,runs=summary,
    pilot=[{k:r.get(k) for k in ('step','variant','p95','elapsedMs','context','contextAtEnd','captureFile')} for r in pilots]),indent=2))
