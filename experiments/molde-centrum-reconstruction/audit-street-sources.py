"""Inventory licensed street and frontage leads without deriving scenery assets."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import osmium
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import transform, unary_union

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True).transform
PARK = {'parking', 'parking_space'}
EXCLUDED = {'construction', 'proposed', 'abandoned', 'raceway', 'platform'}


def main():
    source, output = map(Path, sys.argv[1:])
    aoi = shape(json.loads((HERE/'aoi.geojson').read_text())['geometry'])
    xmin, ymin, xmax, ymax = aoi.bounds
    streets = defaultdict(list)
    street_ways = Counter()
    parking = {}
    parking_markers = Counter()
    trees = {}
    sign_leads = Counter()

    def inside(point):
        x, y = point
        return xmin <= x <= xmax and ymin <= y <= ymax and aoi.covers(Point(point))

    def record_parking(key, geom, tags):
        if geom.is_empty or not geom.is_valid:
            return
        clipped = geom.intersection(aoi)
        if clipped.area <= 0:
            return
        parking[key] = dict(amenity=tags['amenity'], parking=tags.get('parking', 'unspecified'),
                            access=tags.get('access', 'unspecified'), capacity=tags.get('capacity'),
                            covered=tags.get('covered'), layer=tags.get('layer'),
                            areaInsideM2=round(transform(PROJECT, clipped).area, 1))

    def record_name(tags):
        if tags.get('name') and any(tags.get(k) for k in ('shop', 'office', 'craft', 'tourism', 'amenity')):
            sign_leads['shop' if tags.get('shop') else 'other named place'] += 1

    with TemporaryDirectory(prefix='molde-source-audit-') as cache:
        features = osmium.FileProcessor(source).with_locations('sparse_file_array,'+cache+'/nodes.idx')
        features = features.with_areas(osmium.filter.TagFilter(*[('amenity', k) for k in sorted(PARK)]))
        for obj in features:
            t = obj.tags
            if isinstance(obj, osmium.osm.Node):
                marked_tree = t.get('natural') == 'tree'
                marked_parking = t.get('amenity') in PARK
                if not (marked_tree or marked_parking or t.get('name')):
                    continue
                if not obj.location.valid() or not inside((obj.lon, obj.lat)):
                    continue
                if marked_tree:
                    trees[obj.id] = (obj.lon, obj.lat)
                if marked_parking:
                    parking_markers[t['amenity']] += 1
                record_name(t)
                continue

            if isinstance(obj, osmium.osm.Area):
                if not obj.from_way() and t.get('amenity') in PARK:
                    for index, outer in enumerate(obj.outer_rings()):
                        polygon = Polygon([(n.lon,n.lat) for n in outer],
                                          [[(n.lon,n.lat) for n in ring] for ring in obj.inner_rings(outer)])
                        record_parking(f'relation/{obj.orig_id()}/{index}', polygon, t)
                continue

            if not isinstance(obj, osmium.osm.Way):
                continue
            road = t.get('highway')
            is_road = road and road not in EXCLUDED and t.get('indoor') != 'yes' and t.get('area') != 'yes'
            is_parking = t.get('amenity') in PARK
            if not (is_road or is_parking or t.get('name')):
                continue
            coords = [(n.lon,n.lat) for n in obj.nodes if n.location.valid()]
            if len(coords) < 2:
                continue
            x,y = zip(*coords)
            if min(x)>xmax or max(x)<xmin or min(y)>ymax or max(y)<ymin:
                continue
            line = LineString(coords)
            if is_road:
                clipped = line.intersection(aoi)
                if clipped.length > 0:
                    name = t.get('name') or ''
                    streets[(name,road)].append(clipped)
                    street_ways[(name,road)] += 1
            if is_parking and len(coords) >= 4 and coords[0] == coords[-1]:
                record_parking(f'way/{obj.id}', Polygon(coords), t)
            if t.get('name') and line.intersects(aoi):
                record_name(t)

    mapped_trees = json.loads((ROOT/'public/scenery/molde/vegetation.json').read_text())['trees']
    in_scene_data = {row['id'] for row in mapped_trees if inside(row['p'])}
    labelled_streets = [
        dict(name=name, highwayClass=kind, ways=street_ways[name,kind],
             clippedLengthM=round(transform(PROJECT, unary_union(lines)).length,1))
        for (name,kind), lines in sorted(streets.items())
    ]
    names = {name for name,_ in streets if name}
    numeric_service_labels = {name for name,kind in streets if kind=='service' and name.isdecimal()}
    named_streets = names - numeric_service_labels
    result = dict(
        source='OpenStreetMap contributors, Geofabrik Vestlandet extract 2026-09-20, ODbL 1.0',
        sourcePublishedMd5='49c2c32bc17fa7d8a22bdefd926242ee',
        namedStreetCount=len(named_streets), numericServiceLabelCount=len(numeric_service_labels),
        outdoorHighwayWays=sum(street_ways.values()), segmentsByNameAndClass=labelled_streets,
        parkingPolygons=parking, pointOnlyParkingMarkers=parking_markers,
        treePointsInExtract=len(trees), treePointsInSimulatorData=len(in_scene_data),
        treePointsSharedById=len(set(trees) & in_scene_data),
        namesRequiringCurrentSignCheck=sign_leads
    )
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')


if __name__ == '__main__':
    main()
