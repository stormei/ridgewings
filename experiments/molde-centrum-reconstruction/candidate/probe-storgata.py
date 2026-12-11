"""Measure the photographed Storgata 33 vaulted roof from the fit-only COPC tiles."""
import hashlib
import json
from pathlib import Path
import sys

import laspy
import numpy as np
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import Polygon

root, cloud, output = map(Path,sys.argv[1:])
rows=json.loads((root/'public/scenery/molde/urban-buildings.json').read_text())['buildings']
b=next(r for r in rows if r['id']==172573646)
project=Transformer.from_crs(4326,25832,always_xy=True)
ring=np.array([project.transform(*p) for p in b['p']])
outline=Polygon(ring)
low=np.array(outline.bounds[:2])-4
high=np.array(outline.bounds[2:])+4
points=[]
sources=[]
for file in sorted(cloud.glob('*.copc.laz')):
    sources.append(dict(name=file.name,sha256=hashlib.sha256(file.read_bytes()).hexdigest(),bytes=file.stat().st_size))
    with laspy.CopcReader.open(file) as copc:
        crs=copc.header.parse_crs()
        if not crs.is_compound or [s.to_epsg() for s in crs.sub_crs_list]!=[25832,5941]:
            raise ValueError(f'Unexpected COPC datum: {crs}')
        p=copc.query(laspy.copc.Bounds(low,high))
        keep=~np.asarray(p.withheld,dtype=bool)&~np.isin(p.classification,[7,18])
        points.append(np.column_stack([p.x,p.y,p.z])[keep])
cloud_xyz=np.concatenate(points)
x,y,z=cloud_xyz.T
inner=outline.buffer(-.85)
inside=contains_xy(inner,x,y)
outer=contains_xy(outline.buffer(3.0),x,y)&~contains_xy(outline.buffer(.8),x,y)
center=ring.mean(axis=0)
edge=ring[1]-ring[0]
u=edge/np.linalg.norm(edge)
v=np.array([-u[1],u[0]])
coords=(cloud_xyz[:,:2]-center) @ np.array([u,v]).T
profile=[]
for i in range(2):
    extent=(ring-center)@([u,v][i])
    run=[]
    for fraction in np.linspace(.1,.9,9):
        aim=extent.min()+fraction*np.ptp(extent)
        selected=inside&(abs(coords[:,i]-aim)<.65)
        run.append(dict(fraction=round(fraction,2),n=int(selected.sum()),
                        medianM=round(float(np.median(z[selected])),3) if selected.any() else None))
    profile.append(run)
result=dict(id=b['id'],modelPolygon=b['p'],project='Geovekst 6648, 2026-08-26, EPSG:25832 and EPSG:5941',
            cropPoints=int(len(z)),roofSamples=int(inside.sum()),surroundingSamples=int(outer.sum()),
            roofP10P50P90M=np.percentile(z[inside],[10,50,90]).round(3).tolist(),
            nearbySurfaceP10M=round(float(np.percentile(z[outer],10)),3),
            profileAcrossFirstEdge=profile[0],profilePerpendicularToFirstEdge=profile[1],
            componentEdgeLengthsM=np.linalg.norm(np.roll(ring,-1,axis=0)-ring,axis=1).round(3).tolist(),sources=sources)
output.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:result[k] for k in ('roofP10P50P90M','nearbySurfaceP10M','profileAcrossFirstEdge','profilePerpendicularToFirstEdge')}))
