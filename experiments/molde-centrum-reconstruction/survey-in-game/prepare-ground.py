"""Reproject the approved survey RGB to the Flightline terrain shader's X/Z axes."""
import json
import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pyproj import Transformer
from shapely.geometry import Polygon, box, shape
from shapely.ops import transform

root = Path(__file__).resolve().parents[3]
centre = Path(__file__).resolve().parent.parent
survey = centre/'survey-review/bundle'
output = Path(sys.argv[1])
output.mkdir(parents=True, exist_ok=True)
meta = json.loads((survey/'survey.json').read_text())
west,south,east,north = meta['bounds']
latitude,longitude = 62.745594,7.267617
m = 111320
m_lon = m*math.cos(math.radians(latitude))
def world(lon,lat):
    return (lon-longitude)*m_lon,(latitude-lat)*m

area = transform(world,shape(json.loads((centre/'aoi.geojson').read_text())['geometry']))
min_x,min_z,max_x,max_z = area.bounds
step = .25
width,height = math.ceil((max_x-min_x)/step),math.ceil((max_z-min_z)/step)
span_x,span_z = width*step,height*step
region = box(min_x,min_z,min_x+span_x,min_z+span_z)
x = min_x+(np.arange(width)+.5)*step
z = min_z+(np.arange(height)+.5)*step
xx,zz = np.meshgrid(x,z)
project = Transformer.from_crs(4326,25832,always_xy=True)
e,n = project.transform(longitude+xx/m_lon,latitude-zz/m)
src = np.asarray(Image.open(survey/'survey.webp').convert('RGBA'))
ix = np.floor((e-west)/(east-west)*src.shape[1]).astype(int)
iy = np.floor((north-n)/(north-south)*src.shape[0]).astype(int)
inside = (ix>=0)&(ix<src.shape[1])&(iy>=0)&(iy<src.shape[0])
raster = np.zeros((height,width,4),dtype=np.uint8)
raster[inside] = src[iy[inside],ix[inside]]

def pixels(coords):
    return [((x-min_x)/step,(z-min_z)/step) for x,z in coords]

# Feather inward only, keeping the approved AOI and the masked buildings clear.
mask = Image.new('L',(width,height))
draw = ImageDraw.Draw(mask)
draw.polygon(pixels(area.exterior.coords),fill=255)
for ring in area.interiors:
    draw.polygon(pixels(ring.coords),fill=0)
draw.rectangle((0,0,width-1,height-1),outline=0,width=2)
feather = mask.filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(3))
usable = np.asarray(mask)
alpha = np.minimum(usable,np.asarray(feather)).copy()
building_cut = Image.new('L',(width,height),255)
draw = ImageDraw.Draw(building_cut)
count = 0
scenery = root/'public/scenery/molde'
for filename in ['urban-buildings','landmarks','city-landmarks']:
    for row in json.loads((scenery/f'{filename}.json').read_text())['buildings']:
        coords = row.get('p') if filename=='urban-buildings' else [
            (point['lon'],point['lat']) for point in row['geometry']
        ]
        footprint = Polygon([world(*p) for p in coords])
        if footprint.is_valid and footprint.intersects(region):
            draw.polygon(pixels(footprint.buffer(.4).exterior.coords),fill=0)
            count += 1
raster[:,:,3] = np.minimum(np.minimum(raster[:,:,3],alpha),np.asarray(building_cut))
Image.fromarray(raster).save(output/'survey-ground.webp',quality=93,method=5)
report = {
    'source': 'Geovekst project 6648, CC BY 4.0',
    'epoch': meta['epoch'],
    'worldBounds': [min_x,min_z,span_x,span_z],
    'worldOrigin': [latitude,longitude,3],
    'sizePixels': [width,height],
    'textureSamplingM': step,
    'validTexelCount': int(np.count_nonzero(raster[:,:,3])),
    'maskedFootprints': count,
    'heightOverride': False,
}
(output/'survey-ground.json').write_text(json.dumps(report,indent=2)+'\n')
