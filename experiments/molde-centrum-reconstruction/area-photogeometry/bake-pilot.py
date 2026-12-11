"""Bake the approved pilot to small WebGL height and colour tiles."""
from pathlib import Path
import hashlib
import json
import sys

import laspy
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import LineString, Point, box
from shapely.ops import polygonize, unary_union

work = Path(__file__).resolve().parent
root = work.parents[2]
source,output = map(Path,sys.argv[1:3])
output.mkdir(parents=True,exist_ok=True)
scope=Path(sys.argv[3]) if len(sys.argv)>3 else None
pilot = json.loads(scope.read_text()) if scope else json.loads((work/'coverage.json').read_text())['windows']['pilot']
west,south,east,north = pilot['boundsEpsg25832']
area = box(west,south,east,north)
tile_span,step = 150,.25
pixels = int(tile_span/step)
width,rows = (east-west)//tile_span, (north-south+tile_span-1)//tile_span
w,h=width*pixels,rows*pixels
best=np.full((h,w),np.inf,dtype=np.float32)
zgrid=np.full((h,w),np.nan,dtype=np.float32)
colour=np.zeros((h,w,3),dtype=np.uint8)
inputs=[]
for name in pilot['tiles']:
    path=source/(name+'.laz')
    with laspy.CopcReader.open(path) as reader:
        crs=reader.header.parse_crs()
        if not crs.is_compound or [part.to_epsg() for part in crs.sub_crs_list]!=[25832,5941]:
            raise ValueError(f'Unexpected CRS in {name}')
        points=reader.query(laspy.copc.Bounds(np.array([west,south]),np.array([east,north])))
        e,n,z=np.asarray(points.x),np.asarray(points.y),np.asarray(points.z)
        rgb=[np.asarray(value) for value in (points.red,points.green,points.blue)]
        xp,yp=(e-west)/step,(north-n)/step
        x,y=np.floor(xp).astype(np.int32),np.floor(yp).astype(np.int32)
        chosen=np.flatnonzero((x>=0)&(x<w)&(y>=0)&(y<(north-south)/step)&
                             (z>=-1.5)&(z<310)&((rgb[0]|rgb[1]|rgb[2])!=0))
        dist=(xp[chosen]-x[chosen]-.5)**2+(yp[chosen]-y[chosen]-.5)**2
        flat=y[chosen]*w+x[chosen]
        order=np.lexsort((dist,flat))
        _,first=np.unique(flat[order],return_index=True)
        subset=order[first]
        selected=chosen[subset]
        yy,xx=y[selected],x[selected]
        better=dist[subset]<best[yy,xx]
        selected,yy,xx=selected[better],yy[better],xx[better]
        best[yy,xx]=dist[subset][better]
        zgrid[yy,xx]=z[selected]
        colour[yy,xx]=np.column_stack([band[selected]>>8 for band in rgb])
        inputs.append(dict(id=name,bytes=path.stat().st_size,points=int(reader.header.point_count),
                           surveySamples=len(chosen),sha256=hashlib.sha256(path.read_bytes()).hexdigest()))

geo=Transformer.from_crs(4326,25832,always_xy=True)
coast=json.loads((root/'public/scenery/molde/coastline.json').read_text())['elements']
lines=[LineString([geo.transform(n['lon'],n['lat']) for n in way['geometry']]).intersection(area)
       for way in coast if way.get('tags',{}).get('natural')=='coastline']
seed=Point(*geo.transform(7.18,62.74))
land=next((polygon for polygon in polygonize(unary_union([area.boundary,*lines])) if polygon.covers(seed)),None)
if land is None or not .05<land.area/area.area<.99:
    raise ValueError('Could not separate the pilot mainland from the fjord')

def raster_polygon(polygon):
    result=Image.new('1',(w,h))
    draw=ImageDraw.Draw(result)
    def px(ring):
        return [((e-west)/step,(north-n)/step) for e,n in ring.coords]
    draw.polygon(px(polygon.exterior),fill=1)
    for hole in polygon.interiors:
        draw.polygon(px(hole),fill=0)
    return np.asarray(result)
mainland=raster_polygon(land).copy()
mainland[int((north-south)/step):]=False
original=mainland&np.isfinite(zgrid)
observed=np.count_nonzero(original)
land_count=np.count_nonzero(mainland)
zgrid[~mainland]=np.nan
# Limit propagation to six quarter-metre steps. Capture the starting mask
# each round so values cannot travel farther within a single pass.
for _ in range(6):
    known=np.isfinite(zgrid)
    missing=~known&mainland
    if not missing.any():break
    for dy,dx in ((1,0),(0,1),(-1,0),(0,-1)):
        dest=(slice(max(dy,0),h+min(dy,0)),slice(max(dx,0),w+min(dx,0)))
        prev=(slice(max(-dy,0),h-max(dy,0)),slice(max(-dx,0),w-max(dx,0)))
        take=missing[dest]&known[prev]
        zgrid[dest][take]=zgrid[prev][take]
        colour[dest][take]=colour[prev][take]
        missing[dest][take]=False

water=-150
finite=np.isfinite(zgrid)
# Land voids are amber. Sea and the padding rows are transparent.
colour[mainland&~finite]=[191,145,72]
rgba=np.dstack([colour,(mainland*255).astype(np.uint8)])
quantized=np.where(finite,np.rint(zgrid*100),water).astype('<i2')
detail=int(tile_span/.75)
samples=np.arange(width*detail+1)*3
line_samples=np.arange(rows*detail+1)*3
shared=quantized[np.ix_(np.minimum(line_samples,h-1),np.minimum(samples,w-1))]
tiles=[]
for j in range(rows):
    for i in range(width):
        id=f'{i}-{j}'
        y,x=j*pixels,i*pixels
        tile_image=Image.fromarray(rgba[y:y+pixels,x:x+pixels])
        grid=shared[j*detail:(j+1)*detail+1,i*detail:(i+1)*detail+1]
        if not np.asarray(tile_image)[:,:,3].any():
            continue
        tile_image.save(output/f'{id}-detail.webp',quality=90,method=4)
        tile_image.resize((200,200),Image.Resampling.LANCZOS).save(output/f'{id}-base.webp',quality=85)
        grid.tofile(output/f'{id}-detail.i16')
        grid[::4,::4].tofile(output/f'{id}-base.i16')
        tiles.append(dict(id=id,x=i*tile_span,z=j*tile_span))

roads=json.loads((root/'public/scenery/molde/traffic-roads.json').read_text())['roads']
traces=[]
for road in roads:
    line=LineString([geo.transform(*point) for point in road['points']]).intersection(area)
    for part in [line] if line.geom_type=='LineString' else getattr(line,'geoms',()):
        if part.geom_type!='LineString' or part.length<2:continue
        points=[]
        for t in np.linspace(0,part.length,int(part.length/2)+1):
            e,n=part.interpolate(float(t)).coords[0]
            x,y=int((e-west)/step),int((north-n)/step)
            measured=0<=x<w and 0<=y<h and finite[y,x]
            points.append([round(e-west,2),round(float(zgrid[y,x])+.48,2),round(north-n,2)] if measured else None)
        traces.append(dict(way=road['id'],points=points))

metadata=dict(project=6648,bounds=pilot['boundsEpsg25832'],epoch='2026-08-26',
              tileSpan=tile_span,tiles=tiles,roads=traces)
(output/'pilot.json').write_text(json.dumps(metadata,separators=(',',':'))+'\n')
report=dict(source=inputs,sourceBytes=sum(tile['bytes'] for tile in inputs),
            directLandTexels=int(observed),mappedLandTexels=int(land_count),
            directLandCoveragePct=100*observed/land_count,
            unresolvedLandTexels=int(np.count_nonzero(mainland&~finite)),
            runtimeTiles=len(tiles),runtimeBytes=sum(file.stat().st_size for file in output.iterdir()))
((scope.parent if scope else work)/'bake-measurements.json').write_text(json.dumps(report,indent=2)+'\n')
