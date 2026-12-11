"""Compare the survey fit against the frozen isolated control."""
import json
from pathlib import Path
import sys

import numpy as np

before, after, output = map(Path,sys.argv[1:])
control = json.loads(before.read_text())
candidate = json.loads(after.read_text())
cameras = json.loads(Path(__file__).with_name('fit-cameras.json').read_text())
expected = [view['id'] for view in cameras['views']]
if not control['browser']==candidate['browser']:
    raise ValueError('Browser differs between control and candidate')
for run in (control,candidate):
    if (run['sampleWindowMs'],run['warmupMs'],run['repeats'])!=(12000,6000,3):
        raise ValueError('Run did not use the frozen capture window')
    if [view['id'] for view in run['views']]!=expected:
        raise ValueError('Missing or reordered fit captures')

def metrics(view):
    samples=[]
    for run in view['runs']:
        frames=np.asarray(run['frames'])
        gap,cpu,draws,triangles=np.percentile(frames,95,axis=0)
        samples.append(dict(frameP95=gap,frameP99=np.percentile(frames[:,0],99),
                            cpuP95=cpu,drawsP95=draws,trianglesP95=triangles,
                            stalls=int(np.count_nonzero(frames[:,0]>50))))
    medians={name:round(float(np.median([row[name] for row in samples])),3)
             for name in samples[0] if name!='stalls'}
    return dict(medians=medians,maxStalls=max(s['stalls'] for s in samples),
                startsWithGlErrors=view['preSampleErrors'],
                valid=all(run['valid'] for run in view['runs']))

results={}
for old,new in zip(control['views'],candidate['views']):
    name=new['id']
    if old['runs'][0]['status']['gpu']!=new['runs'][0]['status']['gpu']:
        raise ValueError(f'GPU changed for {name}')
    baseline,trial=metrics(old),metrics(new)
    values=baseline['medians']
    limits=dict(frameP95=18.5,frameP99=25,
                cpuP95=min(12,1.2*values['cpuP95']),
                drawsP95=1.2*values['drawsP95'],trianglesP95=1.2*values['trianglesP95'])
    failures=[limit for limit,value in limits.items() if trial['medians'][limit]>value]
    if trial['maxStalls']>1:
        failures.append('stalls')
    if not baseline['valid'] or not trial['valid']:
        failures.append('capture validity')
    results[name]=dict(baseline=baseline,candidate=trial,limits=limits,failures=failures)

out=dict(passed=all(not v['failures'] for k,v in results.items() if k!='W00'),
         warmup='W00',control=control['route'],candidate=candidate['route'],views=results)
output.write_text(json.dumps(out,indent=2)+'\n')
for name,result in results.items():
    print(name,result['candidate']['medians'],result['failures'])
