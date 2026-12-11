"""Bake a browser review of the licensed 2026 Molde colour cloud and mapped streets."""
import argparse
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import LineString, Point, box, shape
from shapely.ops import polygonize, transform, unary_union

parser = argparse.ArgumentParser()
for field in ('cloud', 'streets', 'output'):
    parser.add_argument(field, type=Path)
args = parser.parse_args()
repo = Path(__file__).resolve().parents[3]
args.output.mkdir(parents=True, exist_ok=True)

west, south, east, north = 405600, 6957300, 406400, 6957900
step, mesh_step = .25, .75
width, height = round((east-west)/step), round((north-south)/step)
rect = box(west, south, east, north)
project = Transformer.from_crs(4326, 25832, always_xy=True).transform
nearest = np.full((height, width), np.inf, dtype=np.float32)
elev = np.full((height, width), np.nan, dtype=np.float32)
rgb = np.zeros((height, width, 3), dtype=np.uint8)
sources = []
for path in sorted(args.cloud.glob('*.copc.laz')):
    with laspy.CopcReader.open(path) as cloud:
        crs = cloud.header.parse_crs()
        if not crs.is_compound or [component.to_epsg() for component in crs.sub_crs_list] != [25832,5941]:
            raise ValueError(f'Unexpected source CRS: {path.name}')
        points = cloud.query(laspy.copc.Bounds(np.array([west,south]), np.array([east,north])))
        e, n, z = np.asarray(points.x), np.asarray(points.y), np.asarray(points.z)
        px, py = (e-west)/step, (north-n)/step
        x, y = px.astype(np.int32), py.astype(np.int32)
        usable = (px>=0)&(py>=0)&(x<width)&(y<height)&(z>=-1)&(z<90)
        usable &= (np.asarray(points.red)|np.asarray(points.green)|np.asarray(points.blue)) != 0
        valid = np.flatnonzero(usable)
        flat = y[valid]*width+x[valid]
        dist = (px[valid]-x[valid]-.5)**2+(py[valid]-y[valid]-.5)**2
        order = np.lexsort((dist,flat))
        _, first = np.unique(flat[order],return_index=True)
        local = order[first]
        selected = valid[local]
        dist = dist[local]
        yy, xx = y[selected], x[selected]
        better = dist<nearest[yy,xx]
        yy, xx, selected = yy[better],xx[better],selected[better]
        nearest[yy,xx] = dist[better]
        elev[yy,xx] = z[selected]
        rgb[yy,xx] = np.column_stack([np.asarray(channel)[selected]>>8
                                     for channel in (points.red,points.green,points.blue)])
        sources.append({'file':path.name,'eligiblePoints':int(valid.size),
                        'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})

if len(sources) != 4 or not np.isfinite(elev).any():
    raise ValueError('Expected four valid Molde source tiles')
coast = json.loads((repo/'public/scenery/molde/coastline.json').read_text())['elements']
lines = [LineString([project(q['lon'],q['lat']) for q in row['geometry']]).intersection(rect)
         for row in coast if row.get('tags',{}).get('natural')=='coastline']
seed = Point(*project(7.159,62.73785))
mainland = next((p for p in polygonize(unary_union([rect.boundary,*lines])) if p.covers(seed)), None)
if mainland is None or mainland.area>rect.area*.96:
    raise ValueError('Mapped coast did not isolate mainland')
to_px = lambda coords: [((e-west)/step,(north-n)/step) for e,n in coords]
land_mask = Image.new('1',(width,height))
draw=ImageDraw.Draw(land_mask)
draw.polygon(to_px(mainland.exterior.coords),fill=1)
for hole in mainland.interiors:
    draw.polygon(to_px(hole.coords),fill=0)
land=np.asarray(land_mask)
observed = np.isfinite(elev)&land
coverage=float(observed.sum()/land.sum())
elev[~land] = np.nan
# Fill small sampling holes with adjacent measured values. Stop after 1.5 m.
for _ in range(6):
    known = np.isfinite(elev)
    missing = ~known&land
    if not missing.any():
        break
    for oy,ox in ((1,0),(0,1),(-1,0),(0,-1)):
        dest=(slice(max(oy,0),height+min(oy,0)),slice(max(ox,0),width+min(ox,0)))
        src=(slice(max(-oy,0),height-min(max(oy,0),1)),slice(max(-ox,0),width-min(max(ox,0),1)))
        take=missing[dest]&known[src]
        elev[dest][take]=elev[src][take]
        rgb[dest][take]=rgb[src][take]
        missing[dest][take]=False

Image.fromarray(np.dstack((rgb,np.where(np.isfinite(elev),255,0).astype(np.uint8)))).save(
    args.output/'survey.webp',quality=91,method=5)
rows,cols = int((north-south)/mesh_step)+1,int((east-west)/mesh_step)+1
grid_y=np.clip(np.rint(np.linspace(0,height-1,rows)).astype(int),0,height-1)
grid_x=np.clip(np.rint(np.linspace(0,width-1,cols)).astype(int),0,width-1)
grid=elev[np.ix_(grid_y,grid_x)]
packed = np.where(np.isfinite(grid),np.rint(grid*100),-32768).astype('<i2')
packed.tofile(args.output/'surface.i16')

aoi = transform(project, shape(json.loads((repo/'experiments/molde-centrum-reconstruction/aoi.geojson').read_text())['geometry']))
source = json.loads(args.streets.read_text())
traces = []
for way in source['roads']:
    # Grade-separated ways remain in the inventory but lack drapeable elevation.
    tags=way['tags']
    if tags.get('bridge') or tags.get('tunnel') or tags.get('layer','0')!='0':
        continue
    line=LineString([project(*p) for p in way['p']]).intersection(aoi).intersection(rect)
    segments = [line] if line.geom_type=='LineString' else getattr(line,'geoms',())
    for segment in segments:
        if segment.geom_type!='LineString' or segment.length<.15:
            continue
        coords = [segment.interpolate(float(d)) for d in np.linspace(0,segment.length,int(segment.length/2)+2)]
        traces.append({'id':way['id'], 'type':tags['highway'], 'name':tags.get('name'),
                       'xz':[[round(p.x-west,2),round(north-p.y,2)] for p in coords]})
(args.output/'survey.json').write_text(json.dumps({
    'project':6648,'epoch':'2026-08-26','bounds':[west,south,east,north],
    'cols':cols,'rows':rows,'textureSamplingM':step,
    'observedLandPixelRatio':coverage,'remainingLandPixels':int(np.count_nonzero(land&~np.isfinite(elev))),
    'sources':sources,'streetInventoryWays':len(source['roads']),
    'tracedUniqueWayIds':len({trace['id'] for trace in traces}), 'traces':traces,
},ensure_ascii=False,separators=(',',':'))+'\n')
