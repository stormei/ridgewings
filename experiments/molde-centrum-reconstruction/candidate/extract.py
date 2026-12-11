"""Export only documented Molde outdoor transport geometry from the licensed PBF."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

import osmium
from shapely.geometry import LineString, Point, Polygon, shape

source, boundary, output = map(Path, sys.argv[1:])
aoi = shape(json.loads(boundary.read_text())['geometry'])
xmin, ymin, xmax, ymax = aoi.bounds
roads, ground, crossings = [], [], []
polygon_kinds = {('leisure', 'park'), ('leisure', 'playground'), ('natural', 'coastline'),
                 ('amenity', 'parking'), ('amenity', 'parking_space'), ('man_made', 'pier'),
                 ('highway', 'pedestrian'), ('place','square')}
wanted = {'highway', 'width', 'lanes', 'surface', 'name', 'area', 'bridge',
          'tunnel', 'layer', 'place', 'leisure', 'natural', 'amenity', 'man_made',
          'parking', 'access', 'capacity', 'crossing', 'crossing:markings'}
with TemporaryDirectory(prefix='molde-fit-index-') as place:
    cache = 'sparse_file_array,' + place + '/nodes.idx'
    for obj in osmium.FileProcessor(source).with_locations(cache).with_filter(osmium.filter.KeyFilter('highway','leisure','place','amenity','man_made')):
        t = obj.tags
        if isinstance(obj, osmium.osm.Node):
            if t.get('highway')=='crossing' and obj.location.valid() and aoi.covers(Point(obj.lon,obj.lat)):
                crossings.append(dict(id=obj.id, p=[obj.lon,obj.lat],tags={k:t[k] for k in wanted if k in t}))
            continue
        if not isinstance(obj, osmium.osm.Way) or t.get('indoor')=='yes':
            continue
        coords = [(n.lon,n.lat) for n in obj.nodes if n.location.valid()]
        if len(coords)<2:
            continue
        x,y=zip(*coords)
        if min(x)>xmax or max(x)<xmin or min(y)>ymax or max(y)<ymin:
            continue
        tags={k:t[k] for k in wanted if k in t}
        flags={(k,v) for k,v in tags.items()}
        is_polygon=len(coords)>3 and coords[0]==coords[-1] and bool(flags&polygon_kinds) and (
            not t.get('highway') or t.get('area')=='yes')
        geometry=Polygon(coords) if is_polygon else LineString(coords)
        if not geometry.is_valid or not aoi.intersects(geometry):
            continue
        row=dict(id=obj.id,tags=tags,p=coords)
        if is_polygon:
            ground.append(row)
        elif t.get('highway') and t.get('highway') not in ('proposed','construction','raceway','abandoned','platform') and t.get('area')!='yes':
            roads.append(row)
output.write_text(json.dumps(dict(roads=roads,ground=ground,crossings=crossings),ensure_ascii=False,separators=(',',':'))+'\n')
print(len(roads),len(ground),len(crossings))
