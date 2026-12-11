"""Stage only roof cells and terrain contacts for the six published fit models."""
import argparse
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import Polygon, Point

LAT = 62.745594
LON = 7.267617
NORTH_PER_DEG = 111320
EAST_PER_DEG = NORTH_PER_DEG*np.cos(np.deg2rad(LAT))
IDS = {75059232, 393295964, 393295969, 695652396, 183316787, 183316786}


def filehash(path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda:handle.read(1024*1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser=argparse.ArgumentParser()
    for name in ('stage','dtm','output'):
        parser.add_argument(name,type=Path)
    args=parser.parse_args()
    study = args.stage/'public/scenery/molde'
    metadata = json.loads((args.stage/'phase2-fit-tile-index.json').read_text())
    sources = [dict(file=p.name,sha256=filehash(p),bytes=p.stat().st_size)
               for p in sorted((args.stage/'raw-pointcloud').glob('*.laz'))]
    scene_models = [b for filename in ('city-landmarks.json','airport-additions.json')
                    for b in json.loads((study/filename).read_text())['buildings'] if b['id'] in IDS]
    to_utm = Transformer.from_crs(4326,25832,always_xy=True)
    from_utm = Transformer.from_crs(25832,4326,always_xy=True)
    with Image.open(args.dtm) as tif:
        matrix = np.asarray(tif)
        west,north = tif.tag_v2[33922][3:5]
        dx,dy = tif.tag_v2[33550][:2]

    def sample(x,y):
        ix = np.floor((x-west)/dx).astype(int)
        iy = np.floor((north-y)/dy).astype(int)
        return matrix[iy,ix]

    def world(e,n):
        lon,lat=from_utm.transform(e,n)
        return (lon-LON)*EAST_PER_DEG,(LAT-lat)*NORTH_PER_DEG

    models = []
    all_contacts = []
    for b in scene_models:
        coords = [to_utm.transform(p['lon'],p['lat']) for p in b['geometry']]
        footprint = Polygon(coords)
        inner = footprint.buffer(-.75)
        xmin,ymin,xmax,ymax=footprint.bounds
        roi = laspy.copc.Bounds(np.array([xmin-3,ymin-3]),np.array([xmax+3,ymax+3]))
        samples = []
        for name, ids in metadata.items():
            if b['id'] not in ids:
                continue
            with laspy.CopcReader.open(args.stage/'raw-pointcloud'/name) as cloud:
                points = cloud.query(roi)
                samples.append(np.column_stack((points.x,points.y,points.z,np.asarray(points.classification))))
        raw = np.unique(np.concatenate(samples),axis=0)
        delta = raw[:,2]-sample(*raw[:,:2].T)
        roof = raw[contains_xy(inner,raw[:,0],raw[:,1]) & (delta>1.5) & (delta<45) & ~np.isin(raw[:,3],[7,18])]
        cells = {}
        for e,n,z,_ in roof:
            cells.setdefault((int(e*2),int(n*2)),[]).append(z)
        roof_cells = [[(e+.5)/2,(n+.5)/2,float(np.median(z)),len(z)]
                      for (e,n),z in sorted(cells.items()) if len(z)>=3]
        if len(roof_cells)<12:
            raise ValueError(f"Insufficient data for {b['id']}: {len(roof_cells)} cells")
        xy=np.asarray(roof_cells)
        ground=sample(xy[:,0],xy[:,1])
        xyz=np.column_stack((*world(xy[:,0],xy[:,1]),xy[:,2],ground,xy[:,3]))
        finite=xyz[np.isfinite(xyz).all(axis=1)&(xyz[:,3]>-2)&(xyz[:,3]<200)]
        lon=[p['lon'] for p in b['geometry']]
        lat=[p['lat'] for p in b['geometry']]
        x=((min(lon)+max(lon))/2-LON)*EAST_PER_DEG
        z=(LAT-(min(lat)+max(lat))/2)*NORTH_PER_DEG
        ae,an=to_utm.transform(LON+x/EAST_PER_DEG,LAT-z/NORTH_PER_DEG)
        anchor=dict(x=x,z=z,dtmM=float(sample(ae,an)))
        ring=footprint.exterior
        contacts=[]
        for distance in np.arange(0,ring.length,8):
            p=ring.interpolate(distance)
            p2=p.buffer(.5).difference(footprint).representative_point()
            for label,pt in [('wall',p),('outside',p2)]:
                cx,cz=world(pt.x,pt.y)
                contacts.append(dict(use=label,x=cx,z=cz,dtmM=float(sample(pt.x,pt.y))))
        all_contacts.extend([[x,z],*[[p['x'],p['z']] for p in contacts]])
        models.append(dict(id=b['id'],name=b['name'],kind=b['kind'],anchor=anchor,
                           wallContacts=contacts,cellColumns=['worldX','worldZ','roofMslM','dtmMslM','pointCount'],
                           roofCells=np.round(finite,4).tolist(),pointCount=int(len(roof)),
                           classCounts={str(int(c)):int(np.sum(raw[:,3]==c)) for c in np.unique(raw[:,3])}))
    result=dict(project='Bilde Molde Åndalsnes 2026, Høydedata 6648',acquisition='2026-08-26',
                license='CC BY 4.0, Geovekst',horizontalCrs=25832,verticalCrs=5941,
                gridM=.5,sources=sources,dtmSha256=filehash(args.dtm),models=models)
    args.output.write_text(json.dumps(result,separators=(',',':'),allow_nan=False)+'\n')
    args.output.with_name('contact-points.json').write_text(json.dumps(all_contacts)+'\n')
    for b in models:
        print(b['id'],b['name'],b['pointCount'],len(b['roofCells']))


if __name__=='__main__':
    main()
