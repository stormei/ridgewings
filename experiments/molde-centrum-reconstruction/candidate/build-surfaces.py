"""Create non-overlapping, terrain-draped street material regions in simulator X/Z metres."""
import json
import math
from pathlib import Path
import sys

from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import polygonize, transform, unary_union

source, boundary, coast, buildings, output, audit = map(Path,sys.argv[1:])
LAT, LON = 62.745594, 7.267617
MX = 111320*math.cos(math.radians(LAT))

def world(lon, lat):
    return (lon-LON)*MX, (LAT-lat)*111320

def polygons(geom):
    if geom.geom_type=='Polygon' and not geom.is_empty:
        yield geom
    elif hasattr(geom,'geoms'):
        for part in geom.geoms:
            yield from polygons(part)

def width(tags):
    value=tags.get('width','').replace(' m','').replace(',','.')
    try:
        result=float(value)
    except ValueError:
        durations={'primary':8.0,'secondary':7.2,'tertiary':6.4,'residential':5.0,'unclassified':4.9,
                   'service':3.3,'footway':1.9,'cycleway':2.4,'pedestrian':4.8,'steps':1.7}
        return durations.get(tags['highway'],3.2), False
    return min(18,max(.8,result)), .8<=result<=18

aoi=transform(world,shape(json.loads(boundary.read_text())['geometry']))
coast_lines=[]
for row in json.loads(coast.read_text())['elements']:
    if row.get('tags',{}).get('natural')!='coastline':
        continue
    line=LineString([world(n['lon'],n['lat']) for n in row['geometry']])
    if line.intersects(aoi):
        coast_lines.append(line.intersection(aoi.buffer(2)))
cut=unary_union([aoi.boundary,*coast_lines])
land_parts=[p for p in polygonize(cut) if aoi.covers(p.representative_point())]
land_seed=Point(*world(7.159,62.73785))
land=next((p for p in land_parts if p.covers(land_seed)),None)
if land is None or land.area>aoi.area*.995:
    raise ValueError('Coastline did not isolate the mainland from the fjord')
footprints=[]
for row in json.loads(buildings.read_text()):
    if row['tags'].get('building') in (None,'no','construction') or len(row['geometry'])<4:
        continue
    p=Polygon([world(v['lon'],v['lat']) for v in row['geometry']])
    if p.is_valid and p.intersects(land):
        footprints.append(p)
available=land.difference(unary_union(footprints))
data=json.loads(source.read_text())
layers={k:[] for k in ('asphalt','paving','concrete','grass','paint')}
road_status={}
paint_sources=[]
for row in data['roads']:
    t=row['tags']
    line=LineString([world(*v) for v in row['p']])
    if t.get('bridge') or t.get('tunnel') or t.get('layer','0')!='0':
        road_status[row['id']]='Retained existing grade-separated scene'
        continue
    band_width, tagged=width(t)
    surface=t.get('surface','')
    key=('paving' if surface in ('paving_stones','sett','cobblestone') or
        (not surface and t['highway'] in ('footway','pedestrian','steps')) else
        'concrete' if surface.startswith('concrete') else 'asphalt')
    patch=line.buffer(band_width/2,quad_segs=3,cap_style='flat',join_style='round').intersection(available)
    if patch.area<.08:
        road_status[row['id']]='Excluded at shoreline, building or boundary'
        continue
    layers[key].append(patch)
    if key=='asphalt' and t['highway']!='service':
        paint_sources.append((line,band_width))
    road_status[row['id']]='Modelled with tagged width' if tagged else 'Modelled with class width proxy'

for r in data['ground']:
    t=r['tags']
    poly=Polygon([world(*v) for v in r['p']]).intersection(available)
    if poly.area<.08:
        continue
    if t.get('name') in ('Torget','Rådhusplassen'):
        layers['paving'].append(poly)
    if t.get('leisure')=='park':
        layers['grass'].append(poly)
    if (t.get('parking')=='surface' and t.get('access') in ('yes','public')
        and t.get('surface')=='asphalt'):
        layers['asphalt'].append(poly)
for r in data['crossings']:
    if r['tags'].get('crossing:markings') not in ('zebra','yes') and r['tags'].get('crossing') not in ('zebra','marked'):
        continue
    q=Point(*world(*r['p']))
    nearest=min(paint_sources,key=lambda item:q.distance(item[0]),default=None)
    if nearest is None or q.distance(nearest[0])>1.5:
        continue
    line,w=nearest
    d=line.project(q)
    a=line.interpolate(max(0,d-.5))
    b=line.interpolate(min(line.length,d+.5))
    length=a.distance(b)
    if length<.1:
        continue
    tx,tz=(b.x-a.x)/length,(b.y-a.y)/length
    for i in range(-math.floor(w/.96), math.floor(w/.96)+1):
        cx,cz=q.x+tz*i*.48,q.y-tx*i*.48
        stripe=Polygon([(cx+tx*u+tz*v,cz+tz*u-tx*v) for u,v in [(-1.16,-.12),(1.16,-.12),(1.16,.12),(-1.16,.12)]])
        layers['paint'].append(stripe)
combined={key:unary_union(rows).intersection(available) for key,rows in layers.items()}
combined['paint']=combined['paint'].intersection(combined['asphalt'])
priority=['asphalt','concrete','paving','grass']
filled=Polygon()
for key in priority:
    combined[key]=combined[key].difference(filled)
    filled=filled.union(combined[key])
payload={}
for name,geom in combined.items():
    cells=[]
    for piece in polygons(geom):
        if piece.area<.15:
            continue
        left,bottom,right,top=piece.bounds
        for x in range(math.floor(left/8)*8,math.ceil(right),8):
            for z in range(math.floor(bottom/8)*8,math.ceil(top),8):
                for cell in polygons(piece.intersection(box(x,z,x+8,z+8))):
                    if cell.area<.04:
                        continue
                    rings=[cell.exterior,*cell.interiors]
                    encoded=[[[round(x,3),round(z,3)] for x,z in ring.coords[:-1]] for ring in rings]
                    cells.append(encoded)
    payload[name]=cells
output.write_text(json.dumps(payload,separators=(',',':'))+'\n')
audit.write_text(json.dumps(dict(roadStatus={str(k):v for k,v in road_status.items()},
    cells={k:len(v) for k,v in payload.items()},groundAreaM2={k:round(g.area,2) for k,g in combined.items()},
    topologyAreaOverlapM2=round(sum(combined[x].intersection(combined[y]).area for i,x in enumerate(priority)
                                  for y in priority[i+1:]),5), staticCars=0),indent=2)+'\n')
