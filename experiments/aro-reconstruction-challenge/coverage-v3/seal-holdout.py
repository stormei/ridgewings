"""Commit unscored registry records from the previously excluded geographic blocks."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

from shapely import union_all
from shapely.geometry import Point, Polygon, box

folder = Path(__file__).resolve().parent
experiment = folder.parent
repo = folder.parents[2]
previous = experiment/'coverage-v2'
spec = importlib.util.spec_from_file_location('previous_score', previous/'score-holdout.py')
score = importlib.util.module_from_spec(spec)
spec.loader.exec_module(score)
from measure import AOI

private, manifest_path = map(Path, sys.argv[1:])
old = score.read(previous/'holdout-commitment.json')
raw = repo/old['rawFile']
if score.sha(raw) != old['sha256']:
    raise ValueError('Source bytes changed')
cases = score.read(repo/'reference-only/aro-baseline-reserved/cases.json')
targets = {r['id'] for r in score.read(previous/'inventory-audit.json')['missing']}
targets |= {int(i) for i in score.read(experiment/'phase2/evidence/candidate-02/cloud-fit.json')['rows']}
ways = score.read(repo/'source-data/coastline/molde-wide-candidates.json')
outlines = {w['id']:Polygon([score.PROJECT.transform(p['lon'],p['lat']) for p in w['geometry']])
            for w in ways if w['id'] in targets}
if set(outlines) != targets:
    raise ValueError('Missing previous fit exclusion polygon')
previously_scored, counts = score.records(raw,cases['blocks'],outlines.values())
eligible, _ = score.records(raw,[],[])
inside = union_all([box(*rect).buffer(-5) for rect in cases['blocks']]).intersection(box(*AOI))
opened = score.read(repo/'reference-only/aro-coverage-v3/diagnostic-records.json')['misses']
guard = union_all([Point(*row['xy']).buffer(25) for row in opened] +
                  [polygon.buffer(25) for polygon in outlines.values()])
cohort = [{'id':identifier,'xy':list(point.coords)[0]} for identifier,point in sorted(eligible.items())
          if inside.contains(point) and not guard.covers(point)]
assert len(previously_scored)==110 and len(cohort)>=30
assert not (set(previously_scored)&{r['id'] for r in cohort})
# Private output. Emit only aggregate count and commitment.
data = (json.dumps(cohort,separators=(',',':'))+'\n').encode()
private.write_bytes(data)
private.chmod(0o400)
manifest = {'parentRegistrySha256':old['sha256'],'freshCohortSha256':hashlib.sha256(data).hexdigest(),
            'cohortCount':len(cohort),'overlapWithPreviouslyScored':0,
            'sourceEpoch':old['responseUtc'],'siteCrs':'EPSG:25832',
            'selection':{'bounds':'previously excluded reserve interiors, eroded 5 m and clipped to AOI',
            'guardM':25,'eligibility':'old verified point and in-use status rules retained'}}
manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps(manifest,indent=2))
