"""Independent NVDB centreline comparison. Edges and lane widths are outside this check."""
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from pyproj import Transformer
import shapely
from shapely.geometry import LineString, shape
from shapely.ops import transform, unary_union

source, fit_audit, boundary, nvdb, output = map(Path,sys.argv[1:])
raw=nvdb.read_bytes()
utm=Transformer.from_crs(4326,25832,always_xy=True).transform
to_utm=Transformer.from_crs(25833,25832,always_xy=True).transform
aoi=transform(utm,shape(json.loads(boundary.read_text())['geometry']))
status=json.loads(fit_audit.read_text())['roadStatus']

def classify(osm):
    if osm in ('footway','pedestrian','cycleway'):return 'walking/cycling'
    if osm=='steps':return 'stairs'
    return 'drivable'

reference_classes={'enkelBilveg':'drivable','kanalisertVeg':'drivable','rundkjøring':'drivable',
                   'fortau':'walking/cycling','gangOgSykkelveg':'walking/cycling',
                   'gangfelt':'walking/cycling','gangveg':'walking/cycling','gågate':'walking/cycling','trapp':'stairs'}
model=defaultdict(list)
for row in json.loads(source.read_text())['roads']:
    if status[str(row['id'])].startswith('Modelled'):
        model[classify(row['tags']['highway'])].append(transform(utm,LineString(row['p'])).intersection(aoi))
model={key:unary_union(value) for key,value in model.items()}
distances=defaultdict(list)
segments=defaultdict(int)
for obj in json.loads(raw)['objekter']:
    group=reference_classes.get(obj.get('typeVeg_sosi'))
    if group not in model or not obj.get('geometri'):
        continue
    g=obj['geometri']
    if g.get('srid') not in (5973,25833):
        raise ValueError(f'Unexpected reference CRS {g.get("srid")}')
    line=transform(to_utm,shapely.force_2d(shapely.from_wkt(g['wkt']))).intersection(aoi)
    parts=line.geoms if hasattr(line,'geoms') else [line]
    for part in parts:
        if part.geom_type!='LineString' or part.length<1:
            continue
        segments[group]+=1
        for m in np.arange(1,part.length,3):
            distances[group].append(part.interpolate(m).distance(model[group]))
result=dict(source='Statens vegvesen NVDB Vegnett, NLOD, retrieved 2026-12-10',
            rawSha256=hashlib.sha256(raw).hexdigest(),comparison='nearest modeled same-class OSM centreline, 3 m spacing',
            groups={k:dict(segments=segments[k],samples=len(d),medianM=round(float(np.median(d)),3),
                           p95M=round(float(np.percentile(d,95)),3),
                           within2M=round(float(np.mean(np.asarray(d)<=2)),4)) for k,d in distances.items()})
output.write_text(json.dumps(result,indent=2)+'\n')
print(result['groups'])
