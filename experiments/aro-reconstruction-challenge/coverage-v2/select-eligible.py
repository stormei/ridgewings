"""Select all standalone OSM polygons meeting the approved Årø area floor."""
import json
import sys
from pathlib import Path

from shapely.geometry import Polygon, box
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import AOI, PROJECT

source, output = map(Path, sys.argv[1:])
area = box(*AOI)
eligible = []
for way in json.loads(source.read_text()):
    tags, points = way['tags'], way['geometry']
    if tags.get('building') in (None, 'no', 'construction') or tags.get('building:part') or not 4 <= len(points) <= 300:
        continue
    coordinates = [PROJECT.transform(p['lon'], p['lat']) for p in points]
    if coordinates[0] != coordinates[-1]:
        continue
    polygon = Polygon(coordinates)
    if polygon.is_valid and polygon.area >= 4 and area.covers(polygon.centroid):
        eligible.append(way['id'])
output.write_text(json.dumps(sorted(eligible)) + '\n')
