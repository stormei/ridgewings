"""Rasterize the GIS surface masks onto the existing leveled terrain shader."""
import json
import math
from pathlib import Path
import sys

from PIL import Image, ImageDraw

source, target, png, mask = map(Path, sys.argv[1:])
surfaces=json.loads(source.read_text())
coords=[xy for cells in surfaces.values() for cell in cells for ring in cell for xy in ring]
west=math.floor(min(p[0] for p in coords))-1
south=math.floor(min(p[1] for p in coords))-1
east=math.ceil(max(p[0] for p in coords))+1
north=math.ceil(max(p[1] for p in coords))+1
width,height=(east-west)*10,(north-south)*10

def xy(ring):
    return [((x-west)*10,(north-z)*10) for x,z in ring]

palette=dict(asphalt=(76,77,75),paving=(159,150,138),concrete=(132,126,116),
             grass=(84,105,62),paint=(202,200,185))
image=Image.new('RGBA',(width,height))
paver=Image.new('L',(width,height))
for key in ['grass','paving','concrete','asphalt','paint']:
    layer=Image.new('L',(width,height))
    draw=ImageDraw.Draw(layer)
    for outer,*holes in surfaces[key]:
        draw.polygon(xy(outer),fill=255)
        for hole in holes:
            draw.polygon(xy(hole),fill=0)
    image.paste((*palette[key],255),(0,0,width,height),layer)
    paver.paste(255 if key=='paving' else 0,(0,0,width,height),layer)
image.resize((width//2,height//2),Image.Resampling.LANCZOS).save(png,optimize=True)
paver.resize((width//2,height//2),Image.Resampling.LANCZOS).save(mask,optimize=True)
target.write_text(json.dumps([west,south,east-west,north-south])+'\n')
