"""Measure footing gaps against the rendered terrain at the opened fit sites."""
import json
from pathlib import Path
import sys

import numpy as np

outlines, capture, output = map(Path, sys.argv[1:])
roofs = json.loads(outlines.read_text())['roofs']
views = json.loads(capture.read_text())['views']
result = {}
offset = 0
if len(roofs) != len(views):
    raise ValueError("Incomplete detail camera capture")
for roof, view in zip(roofs, views):
    if view['id'] != roof['label'] or not all(run['valid'] for run in view['runs']):
        raise ValueError('Detail camera capture did not qualify')
    vertex_count = len(roof['mesh']['vertices'])
    rows = np.asarray(view['contacts'][offset:offset+vertex_count+1], dtype=float)
    offset += vertex_count+1
    ground = rows[0,2]
    feet = rows[1:,3]
    if vertex_count != len(feet) or not np.isfinite(rows).all():
        raise ValueError('Missing contact sample')
    boundary = sorted({i for edge in roof['mesh']['boundary'] for i in edge})
    gap = ground + np.array([v[3] for v in roof['mesh']['vertices']]) - feet
    result[roof['label']] = dict(n=len(boundary), maxGapM=max(0,float(gap[boundary].max())))
output.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
