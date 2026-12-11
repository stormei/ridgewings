"""Test the candidate against the opened sites only."""
from collections import Counter
import importlib.util
import json
from pathlib import Path
import sys

from shapely.geometry import Point, Polygon

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('registry_score', here.parent/'coverage-v2/score-holdout.py')
score = importlib.util.module_from_spec(spec)
spec.loader.exec_module(score)

before, after, opened, outlines, output = map(Path, sys.argv[1:])
previous = {row['id']:row for row in score.read(before)}
current = {row['id']:row for row in score.read(after)}
roof_rows = score.read(outlines)['roofs']
added = {row['id'] for row in roof_rows}
unchanged = set(current) == set(previous)|added and all(current[i] == row for i,row in previous.items())
old_sections, new_sections = score.sections(before), score.sections(after)
records = {str(row['registryId']):Point(*row['xy']) for row in score.read(opened)['misses']}
old_matches, baseline = score.match(records, old_sections)
new_matches, candidate = score.match(records, new_sections)
resolved = new_matches-old_matches
wanted = {str(-i) for i in added}
metrics = {}
for roof in roof_rows:
    asset = current[roof['id']]
    faces = asset['triangles']
    edges = Counter()
    for triangle in faces:
        for a,b in zip(triangle, triangle[1:]+triangle[:1]):
            edges[tuple(sorted((tuple(a),tuple(b))))] += 1
    section = new_sections[roof['id']]
    trace = Polygon(roof['footprintEPSG25832'])
    metrics[roof['label']] = dict(
        triangles=len(faces), watertight=all(count==2 for count in edges.values()),
        footprintIoU=section.intersection(trace).area/section.union(trace).area,
        placementM=section.centroid.distance(trace.centroid),
        outlineAreaM2=roof['areaM2'], thresholdAgreementIoU=roof['thresholdAgreementIoU'],
        heightP10M=roof['heightP10M'], heightMedianM=roof['heightMedianM'], heightP90M=roof['heightP90M'])
passed = (unchanged and old_matches<=new_matches and resolved==wanted and
          all(row['watertight'] and row['footprintIoU']>=.98 and row['placementM']<=.5
              for row in metrics.values()))
result = dict(name='Opened fit sites and unchanged prior geometry', passed=passed,
              value=dict(unchanged=unchanged, baseline=baseline, candidate=candidate,
                         resolved=len(resolved), geometry=metrics))
output.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
raise SystemExit(0 if passed else 1)
