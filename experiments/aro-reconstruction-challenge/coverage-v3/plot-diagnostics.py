"""Map the opened points against modeled outlines and Geovekst surface heights."""
from collections import defaultdict
import json
from pathlib import Path
import sys

import laspy
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import Polygon, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import PROJECT, Raster

source, dtm_file, north_tile, airport_tile, diagnostics, image_file, output = map(Path,sys.argv[1:])
dtm = Raster(dtm_file)
ways = json.loads(source.read_text())
outlines = []
for way in ways:
    points = way['geometry']
    if len(points) < 4 or points[0] != points[-1]:
        continue
    if way['tags'].get('building') in (None,'no','construction'):
        continue
    poly = Polygon([PROJECT.transform(p['lon'],p['lat']) for p in points])
    if poly.is_valid:
        outlines.append(poly)
rows = json.loads(diagnostics.read_text())['misses']
panels = [
    ('Årølia and northern built edge',north_tile,[r for r in rows if r['xy'][1]>6958900],(60,116,784,390)),
    ('Airport commercial area',airport_tile,[r for r in rows if r['xy'][1]<=6958900],(920,116,385,390)),
]
canvas=Image.new('RGB',(1365,600),'#121b26')
draw=ImageDraw.Draw(canvas)
font='/System/Library/Fonts/Supplemental/Arial.ttf'
text=ImageFont.truetype(font,18)
title=ImageFont.truetype(font,31)
draw.text((42,28),'Årø building coverage diagnostics',font=title,fill='#f2f7fb')
draw.text((43,68),'Aug 2026 photogrammetric heights above terrain · EPSG:25832',font=text,fill='#afc4d5')
details={}
for label,tile,selected,(ox,oy,width,height) in panels:
    xy=np.array([r['xy'] for r in selected])
    center=(xy.min(axis=0)+xy.max(axis=0))/2
    dx,dy=xy.max(axis=0)-xy.min(axis=0)
    unit=max((dx+55)/width,(dy+55)/height)
    half=np.array([width,height])*unit/2
    lo,hi=center-half,center+half
    with laspy.CopcReader.open(tile) as cloud:
        q=cloud.query(laspy.copc.Bounds(lo,hi))
    x,y,z=map(np.asarray,(q.x,q.y,q.z))
    z=z-dtm.sample(x,y)
    use=np.isfinite(z)&(z>=-3)&(z<=35)&~np.asarray(q.withheld,dtype=bool)&~np.isin(q.classification,[7,18])
    # Median reduces noisy edge returns. Missing cells stay uncoloured.
    bins=defaultdict(list)
    for x,y,z in zip(x[use],y[use],z[use]):
        bins[(int(np.floor(x*2)),int(np.floor(y*2)))].append(z)
    medians={k:float(np.median(v)) for k,v in bins.items() if len(v)>=3}
    mask={key for key,z in medians.items() if z>=2}
    groups={}
    count=0
    while mask:
        todo=[min(mask)]
        mask.remove(todo[0])
        count+=1
        while todo:
            key=todo.pop()
            groups[key]=count
            a,b=key
            for neighbor in ((a-1,b),(a+1,b),(a,b-1),(a,b+1)):
                if neighbor in mask:
                    mask.remove(neighbor)
                    todo.append(neighbor)
    occupancy=defaultdict(list)
    for i,row in enumerate(rows,1):
        if row not in selected:
            continue
        x,y=row['xy']
        group=groups.get((int(np.floor(x*2)),int(np.floor(y*2))))
        occupancy[group if group is not None else -i].append((i,x,y))
    details[label]={'registryPointsOnSameElevatedComponent':[[f'D{i:02}' for i,_,_ in items]
                    for key,items in occupancy.items() if key>0],
                    'pointsNotOnElevatedComponent':[f'D{i:02}' for key,items in occupancy.items() if key<0 for i,_,_ in items]}
    def pixel(x,y):
        return ox+(x-lo[0])/unit,oy+(hi[1]-y)/unit
    draw.rectangle((ox,oy,ox+width,oy+height),fill='#263443')
    draw.text((ox,oy-25),label,font=text,fill='white')
    for (e,n),z in medians.items():
        px,py=pixel(e/2,(n+1)/2)
        f=min(1,max(0,z/10))
        rgb=(int(24+240*f),int(45+140*f),int(60-14*f))
        draw.rectangle((px,py,px+.5/unit,py+.5/unit),fill=rgb)
    bounds=box(*lo,*hi)
    for outline in outlines:
        if outline.intersects(bounds):
            clipped=outline.intersection(bounds)
            for geometry in getattr(clipped,'geoms',[clipped]):
                if geometry.geom_type=='Polygon':
                    draw.line([pixel(x,y) for x,y in geometry.exterior.coords],fill='#83d7ff',width=2)
    for items in occupancy.values():
        for i,e,n in items:
            x,y=pixel(e,n)
            draw.ellipse((x-4,y-4,x+4,y+4),fill='#fff9fd',outline='#30105a',width=2)
        numbers=[i for i,_,_ in items]
        group_name=f'D{numbers[0]:02}'
        if len(numbers)>1:
            consecutive=numbers==list(range(numbers[0],numbers[-1]+1))
            group_name=(f'D{numbers[0]:02}–{numbers[-1]:02}' if consecutive else
                        '/'.join(f'D{i:02}' for i in numbers))
        x,y=pixel(np.mean([e for _,e,_ in items]),np.mean([n for _,_,n in items]))
        draw.text((x+4,y-18),group_name,font=ImageFont.truetype(font,14),fill='white',stroke_width=2,stroke_fill='#241b3a')
    length=10/unit
    draw.line((ox+15,oy+height-14,ox+15+length,oy+height-14),fill='white',width=3)
    draw.text((ox+15,oy+height-38),'10 m',font=text,fill='white',stroke_width=1,stroke_fill='#22252a')
draw.text((46,528),'White markers   Opened registry misses     Blue outlines   Mapped OSM buildings     Amber   Higher surfaces',font=text,fill='#d8e6f1')
draw.text((46,562),'Surface source © Geovekst CC BY 4.0   ·   Outlines © OpenStreetMap contributors ODbL',font=text,fill='#afc4d5')
canvas.save(image_file)
output.write_text(json.dumps(details,indent=2)+'\n')
print(json.dumps(details,indent=2))
