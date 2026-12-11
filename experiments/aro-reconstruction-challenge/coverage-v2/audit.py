"""Read-only diagnosis against the previously opened OSM inventory."""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

from shapely.geometry import Polygon, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import AOI, PROJECT, project


def generator_area(points):
    lon = sum(point['lon'] for point in points) / len(points)
    lat = sum(point['lat'] for point in points) / len(points)
    cross = sum((a['lon'] - lon) * (b['lat'] - lat) -
                (b['lon'] - lon) * (a['lat'] - lat) for a, b in zip(points, points[1:]))
    return abs(cross) * 111320**2 * math.cos(math.radians(lat)) / 2


def read(path):
    return json.loads(path.read_text())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('baseline_geometry', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    experiment = Path(__file__).resolve().parents[1]
    repo = experiment.parents[1]
    source = repo / 'source-data/coastline/molde-wide-candidates.json'
    layers = {name: read(repo / 'public/scenery/molde' / f'{name}.json')
              for name in ('urban-buildings', 'city-landmarks', 'landmarks', 'airport-additions')}
    layer_ids = {way['id'] for layer in layers.values() for way in layer['buildings']}
    modeled = {asset['id'] for asset in read(args.baseline_geometry)
               if box(*AOI).covers(Polygon([project(x, z) for x, z in asset['p']]).centroid)}
    old_holdout = set(read(experiment / 'c04/evidence/reserved/geometry-summary.json')
                      ['baseline']['completeness']['missingIds'])
    eligible = {}
    for way in read(source):
        points, tags = way['geometry'], way['tags']
        if tags.get('building') in (None, 'no', 'construction') or len(points) < 4:
            continue
        coords = [PROJECT.transform(p['lon'], p['lat']) for p in points]
        polygon = Polygon(coords)
        if coords[0] == coords[-1] and polygon.is_valid and polygon.area >= 4 and box(*AOI).covers(polygon.centroid):
            eligible[way['id']] = (way, polygon.area)
    rows = []
    for identifier, (way, area) in sorted(eligible.items()):
        if identifier in modeled:
            continue
        tags = way['tags']
        area_gen = generator_area(way['geometry'])
        assert identifier not in layer_ids and identifier not in layers['urban-buildings']['excluded']
        assert not tags.get('building:part') and len(way['geometry']) <= 300 and area_gen < 12
        rows.append(dict(id=identifier, oldSplit='reserved' if identifier in old_holdout else 'fit',
                         kind=tags['building'], use=tags.get('shelter_type'),
                         generatorAreaM2=round(area_gen, 4), metricAreaM2=round(area, 4),
                         excludedBy='generator minimum area of 12 m²'))
    assert old_holdout.issubset({row['id'] for row in rows})
    result = dict(mappedWays=len(eligible), matched=len(modeled & eligible.keys()), missing=rows,
                  sha256={source.name: hashlib.sha256(source.read_bytes()).hexdigest(),
                          'baselineGeometry': hashlib.sha256(args.baseline_geometry.read_bytes()).hexdigest()})
    args.output.write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    main()
