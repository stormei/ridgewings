"""Diagnose only the set already exposed by the previous coverage run."""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.strtree import STRtree

folder = Path(__file__).resolve().parent
experiment = folder.parent
repo = folder.parents[2]
previous_dir = experiment / 'coverage-v2'
spec = importlib.util.spec_from_file_location('previous_score', previous_dir/'score-holdout.py')
score = importlib.util.module_from_spec(spec)
spec.loader.exec_module(score)
from measure import Raster, AOI


def nearest(point, tree, ids, shapes, limit=3):
    positions = sorted(range(len(shapes)), key=lambda i: (point.distance(shapes[i]), ids[i]))[:limit]
    assert int(tree.nearest(point)) in positions
    return [{'id': ids[i], 'distanceM':round(point.distance(shapes[i]), 3),
             'areaM2':round(shapes[i].area, 2)} for i in positions]


def sample_height(point, dom, dtm, radius):
    e, n = dom.centers(point.buffer(radius).bounds)
    use = (e-point.x)**2 + (n-point.y)**2 <= radius**2
    values = dom.sample(e[use],n[use])-dtm.sample(e[use],n[use])
    values = values[np.isfinite(values)]
    return {'cells':len(values), 'p50M':round(float(np.median(values)),3),
            'p90M':round(float(np.percentile(values,90)),3)} if len(values) else {'cells':0}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('candidate', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    commitment = score.read(previous_dir/'evidence/selected-fit/commitment.json')
    manifest = score.read(previous_dir/'holdout-commitment.json')
    raw = repo/manifest['rawFile']
    if score.sha(raw) != manifest['sha256'] or score.sha(args.candidate) != commitment['candidateGeometrySha256']:
        raise SystemExit('Previous reference or frozen candidate hash mismatch.')
    old_reserve = repo/'reference-only/aro-baseline-reserved'
    source_path = repo/'source-data/coastline/molde-wide-candidates.json'
    source = {w['id']:w for w in score.read(source_path)}
    affected = {r['id'] for r in score.read(previous_dir/'inventory-audit.json')['missing']}
    affected |= {int(i) for i in score.read(experiment/'phase2/evidence/candidate-02/cloud-fit.json')['rows']}
    def outline(item):
        return Polygon([score.PROJECT.transform(p['lon'],p['lat']) for p in item['geometry']])
    points, counts = score.records(raw, score.read(old_reserve/'cases.json')['blocks'],
                                  [outline(source[i]) for i in sorted(affected)])
    models = score.sections(args.candidate)
    matched, tally = score.match(points, models)
    assert len(points) == 110 and tally == {'matched':94,'ambiguous':0,'unmatched':16}
    osm = {}
    for i, way in source.items():
        nodes = way['geometry']
        if len(nodes) < 4 or nodes[0] != nodes[-1]:
            continue
        poly = outline(way)
        if poly.is_valid and not poly.is_empty:
            osm[i] = poly
    candidates = {i: poly for i, poly in osm.items()
                  if source[i]['tags'].get('building') not in (None,'no','construction')}
    model_ids, osm_ids = list(models), list(candidates)
    model_shapes, osm_shapes = list(models.values()), list(candidates.values())
    model_tree, osm_tree = STRtree(model_shapes), STRtree(osm_shapes)
    bbox = shapely.box(*AOI)
    dom,dtm = [Raster(old_reserve/(kind+'.tif')) for kind in ('DOM','DTM')]
    features = {el.findtext('./{*}bygningsnummer'):el
                for row in score.ET.parse(raw).getroot().findall('./{*}member')
                for el in row.findall('./{*}Bygning')}
    misses = []
    for i in sorted(points.keys()-matched):
        p = points[i]
        near_map = nearest(p,osm_tree,osm_ids,osm_shapes)
        feature = features[i]
        for hit in near_map:
            tags = source[hit['id']]['tags']
            hit['modeled'] = hit['id'] in models
            hit['kind'] = tags.get('building')
            hit['buildingPart'] = tags.get('building:part')
            hit['registryIdAgrees'] = tags.get('ref:bygningsnr') == i
            hit['centroidInAOI'] = bool(bbox.covers(osm[hit['id']].centroid))
        misses.append({'registryId':i, 'xy':list(p.coords)[0],
                       'type': feature.findtext('./{*}bygningstype'), 'status': feature.findtext('./{*}bygningsstatus'),
                       'nearestModelSections':nearest(p,model_tree,model_ids,model_shapes),
                       'nearestOsmBuildings':near_map,
                       'osmRegistryIdLinks':[j for j,w in source.items() if w['tags'].get('ref:bygningsnr') == i],
                       'nhmDomMinusDtm2m':sample_height(p,dom,dtm,2),
                       'nhmDomMinusDtm4m':sample_height(p,dom,dtm,4)})
    result = {'oldScore':tally,'oldCohort':counts,'evidenceHashes':{'osm':score.sha(source_path),
              'dtm':dtm.hash,'dom':dom.hash,'registry':manifest['sha256'],
              'candidate':commitment['candidateGeometrySha256']},'misses':misses}
    args.output.write_text(json.dumps(result,indent=2)+'\n')
    for row in misses:
        print(row['registryId'],row['type'],row['status'],row['xy'],
              row['nearestModelSections'][0],
              [(x['id'],x['distanceM'],x['modeled'],x['kind'],x['registryIdAgrees']) for x in row['nearestOsmBuildings']],
              row['osmRegistryIdLinks'],row['nhmDomMinusDtm2m'],row['nhmDomMinusDtm4m'])


if __name__ == '__main__':
    main()
