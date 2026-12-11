"""Summarize recorded CPU and frame metrics. Does not attribute stalls to a subsystem."""
import json
from pathlib import Path
import statistics
import sys
from urllib.parse import parse_qs,urlsplit

root=Path(sys.argv[1])
data={}
for capture in root.glob('*/reports/native-flight/*complete*.json'):
    row=json.loads(capture.read_text())
    variant=capture.parents[2].name
    mode=parse_qs(urlsplit(row['benchRequest']).query)['benchdiag'][0]
    data.setdefault((mode,variant),[]).append(row)
for (mode,variant),runs in sorted(data.items()):
    timings=[f for row in runs for f in row['frameTimesMs']]
    stalls=[s for row in runs for s in row['slowFrames']]
    previous_cpu=[s['previousCpuMs'] for s in stalls if s.get('previousCpuMs') is not None]
    print(mode,variant,len(runs),
          'median per-run fps',round(statistics.median(r['fps'] for r in runs),2),
          'median per-run CPU ms',round(statistics.median(r['cpu'] for r in runs),2),
          'median pooled frame ms',round(statistics.median(timings),2),
          'frames over 50 ms',sum(t>50 for t in timings),
          'median CPU preceding recorded slow frames ms',
          round(statistics.median(previous_cpu),2) if previous_cpu else None)
