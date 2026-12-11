"""Map indexed 2026 survey coverage and mainland within the proposed viewer scopes."""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer
from shapely.geometry import LineString, Point, box, mapping
from shapely.ops import polygonize, unary_union

out = Path(__file__).resolve().parent
root = out.parents[2]
index_path = root/'reference-only/aro-baseline-sources/laser-6648.vpc'
index = json.loads(index_path.read_text())
source_tiles = [
    (feature['id'],box(*[feature['properties']['proj:bbox'][i] for i in (0,1,3,4)]),
     feature['properties']['pc:count'])
    for feature in index['features']
]
project = Transformer.from_crs(4326,25832,always_xy=True)
unproject = Transformer.from_crs(25832,4326,always_xy=True)
coast = json.loads((root/'public/scenery/molde/coastline.json').read_text())['elements']
coastlines = [
    LineString([project.transform(p['lon'],p['lat']) for p in way['geometry']])
    for way in coast if way.get('tags',{}).get('natural')=='coastline'
]
windows = {
    'existing': ((405600,6957300,406400,6957900),(7.159,62.73785)),
    'pilot': ((406300,6957400,407500,6958400),(7.18,62.740)),
    'city': ((405050,6957050,409700,6959250),(7.16,62.739)),
    'airportCorridor': ((405050,6957000,412800,6959700),(7.16,62.739)),
}
names={'existing':'Molde centre survey', 'pilot':'Moldegård–Roseby pilot',
       'city':'Urban Molde', 'airportCorridor':'Urban Molde to Årø'}
colours={'existing':'#f5bd62','pilot':'#effff4','city':'#a8caff','airportCorridor':'#9ba6ae'}
results,land_by_window,covered_by_window,features = {},{},{},[]

source_files=sorted((root/'reference-only/molde-centrum-reconstruction/fit').glob('*.copc.laz'))
example_bytes=sum(tile.stat().st_size for tile in source_files)
example_points=sum(t[2] for t in source_tiles if t[0]+'.laz' in {f.name for f in source_files})
if not example_bytes or not example_points:
    raise ValueError('The four centre tiles are required for the comparable size estimate')

for key,(bounds,anchor) in windows.items():
    extent=box(*bounds)
    overlaps=[t for t in source_tiles if t[1].intersection(extent).area>0]
    tile_union=unary_union([t[1] for t in overlaps])
    clipped_lines=[line.intersection(extent) for line in coastlines if line.intersects(extent)]
    pieces=polygonize(unary_union([extent.boundary,*clipped_lines]))
    seed=Point(*project.transform(*anchor))
    land=next((piece for piece in pieces if piece.covers(seed)),None)
    if land is None or not .01<land.area/extent.area<.99:
        raise ValueError(f'The coastline did not split the {key} mainland from the fjord')
    covered=land.intersection(tile_union)
    total=sum(t[2] for t in overlaps)
    results[key]={
        'name':names[key], 'boundsEpsg25832':bounds,
        'areaKm2':round(extent.area/1e6,4), 'mainlandKm2':round(land.area/1e6,4),
        'footprintCoveragePct':round(100*extent.intersection(tile_union).area/extent.area,3),
        'mainlandCoveragePct':round(100*covered.area/land.area,3),
        'tiles':sorted(t[0] for t in overlaps), 'publishedPointsInFullTiles':total,
        'estimatedFullTileDownloadGiB':round(total*(example_bytes/example_points)/(2**30),2),
    }
    land_by_window[key]=land
    covered_by_window[key]=covered
    from shapely.ops import transform
    features.append(dict(type='Feature',geometry=mapping(transform(unproject.transform,extent)),
                         properties={'id':key,'name':names[key],'projectedBounds':bounds}))
(out/'coverage.json').write_text(json.dumps({
    'project':6648,'epoch':'2026-08-26','horizontalCrs':'EPSG:25832','verticalDatum':'NN2000',
    'indexSha256':hashlib.sha256(index_path.read_bytes()).hexdigest(),
    'sizeEstimateBasis':{'files':len(source_files),'bytes':example_bytes,'points':example_points},
    'windows':results,
},indent=2)+'\n')
(out/'scope.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=features),indent=2)+'\n')

left,bottom,right,top = windows['airportCorridor'][0]
canvas=Image.new('RGB',(1200,594),'#13212b')
draw=ImageDraw.Draw(canvas)
fontdir=Path('/System/Library/Fonts/Supplemental')
def font(size):
    return ImageFont.truetype(str(fontdir/'Arial.ttf'),size)
def xy(point):
    e,n=point
    return 46+(e-left)*.142, 111+(top-n)*.142
def fill(geom,colour):
    if geom.geom_type=='Polygon':
        draw.polygon([xy(point) for point in geom.exterior.coords],fill=colour)
        for hole in geom.interiors:
            draw.polygon([xy(point) for point in hole.coords],fill='#223746')
    elif hasattr(geom,'geoms'):
        for piece in geom.geoms:
            fill(piece,colour)

draw.text((46,24),'Molde · 2026 survey coverage',font=font(33),fill='#eef5fa')
draw.text((46,65),'Published tile envelopes over mapped mainland',font=font(17),fill='#abc2d2')
draw.rectangle([xy((left,top)),xy((right,bottom))],fill='#223746')
fill(land_by_window['airportCorridor'],'#8d6556')
fill(covered_by_window['airportCorridor'],'#397760')
for key in ['airportCorridor','city','pilot','existing']:
    a,b,c,d=windows[key][0]
    draw.rectangle([xy((a,d)),xy((c,b))],outline=colours[key],width=2 if key!='pilot' else 4)

for label,geo,offset in [
    ('Molde centre',(7.1595,62.7372),(6,12)),
    ('Moldegård–Roseby',(7.1805,62.7425),(-60,-18)),
    ('Årø',(7.267617,62.745594),(10,-26)),
]:
    x,y=xy(project.transform(*geo))
    draw.ellipse((x-3,y-3,x+3,y+3),fill='#fff')
    draw.text((x+offset[0],y+offset[1]),label,fill='#fff',font=font(17),stroke_width=2,stroke_fill='#20342e')

scale_y=483
draw.line([(960,scale_y),(1031,scale_y)],fill='#e1eef4',width=3)
draw.text((1042,scale_y-11),'500 m',font=font(15),fill='#e1eef4')
legend=[('#397760','Indexed land'),('#8d6556','Land outside index'),
        (colours['existing'],'Existing viewer'),(colours['pilot'],'Proposed pilot'),(colours['city'],'Urban extent')]
for i,(colour,label) in enumerate(legend):
    x=46+i*220
    draw.rectangle((x,519,x+20,531),fill=colour)
    draw.text((x+29,515),label,font=font(15),fill='#e1eef4')
draw.text((46,559),'Geovekst project 6648 (CC BY 4.0) · Mainland mask © OpenStreetMap contributors (ODbL)',font=font(14),fill='#abc2d2')
canvas.save(out/'coverage.png',optimize=True)
