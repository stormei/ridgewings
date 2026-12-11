"""Intersect mapped footprints with the local Geovekst VPC index, without reading any points."""
import hashlib
import json
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import Polygon, box, mapping, shape
from shapely.ops import transform, unary_union

root = Path(__file__).resolve().parents[3]
forecast = root / 'experiments/molde-centrum-reconstruction'
index_path = root / 'reference-only/aro-baseline-sources/laser-6648.vpc'
index = json.loads(index_path.read_text())
to_utm = Transformer.from_crs(4326, 25832, always_xy=True)
to_lonlat = Transformer.from_crs(25832, 4326, always_xy=True)
study_ids = {88452674, 74887533, 310662273, 230972703, 339193542}

tiles = [
    (tile['id'], box(*[tile['properties']['proj:bbox'][i] for i in (0, 1, 3, 4)]))
    for tile in index['features']
]
results = []
district = shape(json.loads((forecast / 'aoi.geojson').read_text())['geometry'])
areas = [transform(to_utm.transform, district)]
for filename in ('landmarks.json', 'city-landmarks.json', 'urban-buildings.json'):
    data = json.loads((root / 'public/scenery/molde' / filename).read_text())['buildings']
    for building in data:
        if building['id'] not in study_ids:
            continue
        coords = building.get('p') if filename == 'urban-buildings.json' else [
            (point['lon'], point['lat']) for point in building['geometry']
        ]
        footprint = Polygon([to_utm.transform(lon, lat) for lon, lat in coords])
        buffer = footprint.buffer(25)
        areas.append(buffer)
        matches = [(name, tile) for name, tile in tiles if tile.intersects(buffer)]
        coverage = unary_union([tile for _, tile in matches])
        results.append(dict(
            osmId=building['id'], footprintAreaM2=round(footprint.area, 1),
            footprintEnvelopeCoveragePct=round(100 * footprint.intersection(coverage).area / footprint.area, 3),
            contextEnvelopeCoveragePct=round(100 * buffer.intersection(coverage).area / buffer.area, 3),
            indices=[name for name, _ in matches],
            footprintBoundsUtm32M=[round(value, 2) for value in footprint.bounds],
        ))

out = Path(__file__).resolve().parent
region = unary_union(areas)
(out / 'scope.geojson').write_text(json.dumps({
    'type': 'FeatureCollection',
    'features': [{
        'type': 'Feature',
        'properties': {
            'name': 'Molde centrum and four priority landmark sites',
            'projectedCrs': 'EPSG:25832',
            'construction': 'Original centrum polygon and 25 m buffers around priority landmark outlines',
            'attribution': '© OpenStreetMap contributors, ODbL 1.0',
            'projectedBoundsM': [round(value, 2) for value in region.bounds],
            'areaM2': round(region.area, 1),
        },
        'geometry': mapping(transform(to_lonlat.transform, region)),
    }],
}, separators=(',', ':')) + '\n')
print(json.dumps({
    'projectId': 6648,
    'indexSha256': hashlib.sha256(index_path.read_bytes()).hexdigest(),
    'tileEnvelopeOnly': True,
    'contextBufferM': 25,
    'horizontalCrs': 'EPSG:25832',
    'results': sorted(results, key=lambda item: item['osmId']),
}, indent=2))
