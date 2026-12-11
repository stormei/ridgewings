"""Summarize the paired timing diagnostics and preserve invalid-capture flags."""
import json
from pathlib import Path
import sys

import numpy as np

candidate, control, output = map(Path, sys.argv[1:])
EXPECTED={f'F{i:02d}' for i in range(1,7)}

def read(path):
    data=json.loads(path.read_text())
    if data['repeats']!=3 or data['sampleWindowMs']!=12000:
        raise ValueError(f'Unexpected sample protocol: {path}')
    views={row['id']:row for row in data['views']}
    if views.keys()!=EXPECTED:
        raise ValueError(f'Incomplete six-view result: {path}')
    return data, views

def metrics(view):
    windows=[]
    for run in view['runs']:
        frames=np.asarray(run['frames'],dtype=float)
        q=np.percentile(frames,95,axis=0)
        windows.append(dict(frames=len(frames),gapP95Ms=q[0],gapP99Ms=np.percentile(frames[:,0],99),
                     cpuP95Ms=q[1],drawsP95=q[2],trianglesP95=q[3],
                     stalledFrames=int((frames[:,0]>50).sum()),valid=run['valid'],
                     webglErrors=run['glErrors']))
    medians={k:round(float(np.median([w[k] for w in windows])),3) for k in
             ('gapP95Ms','gapP99Ms','cpuP95Ms','drawsP95','trianglesP95')}
    return dict(medians=medians,valid=all(w['valid'] for w in windows),
                preSampleErrors=view['preSampleErrors'],windows=windows)

candidate_data, candidate_rows=read(candidate)
control_data, control_rows=read(control)
if candidate_data['browser']!=control_data['browser']:
    raise ValueError('Candidate and control used different browsers')

result=[]
for key,new in sorted(candidate_rows.items()):
    old=control_rows[key]
    if new['runs'][0]['status']['gpu']!=old['runs'][0]['status']['gpu']:
        raise ValueError(f'{key} used different GPUs')
    proposed,baseline=metrics(new),metrics(old)
    a,b=proposed['medians'],baseline['medians']
    limits=dict(gapP95Ms=18.5,gapP99Ms=25,cpuP95Ms=min(12,b['cpuP95Ms']*1.2),
                drawsP95=1.2*b['drawsP95'],trianglesP95=1.2*b['trianglesP95'])
    checks={metric:a[metric]<=limit for metric,limit in limits.items()}
    checks['stalls']=all(w['stalledFrames']<=1 for w in proposed['windows'])
    result.append(dict(id=key,control=baseline,candidate=proposed,limits=limits,
                       numericChecks=checks, passed=all(checks.values()) and proposed['valid'] and baseline['valid']))
output.write_text(json.dumps(dict(passed=all(row['passed'] for row in result),views=result),indent=2)+'\n')
for row in result:
    proposed=row['candidate']
    print(row['id'],row['passed'],proposed['medians']['gapP95Ms'],
          proposed['medians']['cpuP95Ms'],round(row['limits']['cpuP95Ms'],3),
          [key for key,val in row['numericChecks'].items() if not val],proposed['preSampleErrors'])
