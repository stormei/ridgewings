"""Measure frozen Flightline geometry against mapped outlines and NHM surfaces."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely import contains_xy, make_valid
from shapely.geometry import LineString, Polygon, box
from shapely.ops import polygonize, unary_union

AOI = (410395, 6957434, 412595, 6959434)
LAT, LON = 62.745594, 7.267617
M_LON = 111320 * np.cos(np.radians(LAT))
PROJECT = Transformer.from_crs(4326, 25832, always_xy=True)


def project(x, z):
    return PROJECT.transform(LON + np.asarray(x) / M_LON, LAT - np.asarray(z) / 111320)


def stats(values):
    a = np.asarray(values, dtype=float)
    if not a.size:
        return {"n": 0}
    return dict(n=int(a.size), bias=float(a.mean()), rmse=float(np.sqrt(np.mean(a*a))),
                median=float(np.median(a)), medianAbs=float(np.median(abs(a))),
                p95Abs=float(np.percentile(abs(a), 95)), maxAbs=float(max(abs(a))))


def wall_section(triangles):
    lines = []
    cut = .8
    for t in triangles:
        if not (t[:, 1].min() < cut < t[:, 1].max()):
            continue
        crossing = []
        for a, b in zip(t, np.roll(t, 1, axis=0)):
            if (a[1] > cut) != (b[1] > cut):
                # Give shared edges one direction before millimetre rounding.
                # Opposite rounding at a half-millimetre opens a closed section.
                if a[1] > b[1]:
                    a, b = b, a
                crossing.append(np.round((a + (b - a) * (cut - a[1]) / (b[1] - a[1]))[[0, 2]], 3))
        if len(crossing) == 2 and not np.array_equal(crossing[0], crossing[1]):
            lines.append(LineString(crossing))
    if not lines:
        return Polygon()
    return unary_union(list(polygonize(unary_union(lines))))


class Raster:
    def __init__(self, path):
        image = Image.open(path)
        assert image.mode == 'F'
        with np.errstate(invalid='ignore'):
            self.values = np.asarray(image).astype(float)
        self.x, self.y = image.tag_v2[33922][3:5]
        self.dx, self.dy = image.tag_v2[33550][:2]
        self.hash = hashlib.sha256(path.read_bytes()).hexdigest()

    def sample(self, e, n):
        row = np.floor((self.y-n)/self.dy).astype(int)
        col = np.floor((e-self.x)/self.dx).astype(int)
        inside = ((row >= 0) & (row < self.values.shape[0]) &
                  (col >= 0) & (col < self.values.shape[1]))
        value = self.values[row.clip(0,self.values.shape[0]-1),col.clip(0,self.values.shape[1]-1)]
        return np.where(inside & np.isfinite(value) & (value >= -2) & (value <= 300), value, np.nan)

    def centers(self, bounds):
        x0,y0,x1,y1 = bounds
        grid = np.meshgrid(
            self.x + (np.arange(int(np.floor((x0-self.x)/self.dx)), int(np.ceil((x1-self.x)/self.dx))+1)+.5)*self.dx,
            self.y - (np.arange(int(np.floor((self.y-y1)/self.dy)), int(np.ceil((self.y-y0)/self.dy))+1)+.5)*self.dy)
        return [values.ravel() for values in grid]


def roof_profile(triangles, building, dom, dtm, e_tri, n_tri):
    inner = building.buffer(-2)
    if inner.is_empty:
        return None
    e, n = dom.centers(inner.bounds)
    inside = contains_xy(inner,e,n)
    e,n = e[inside],n[inside]
    if len(e) < 6:
        return None
    surface = dom.sample(e,n) - dtm.sample(e,n)
    tops = np.full(len(e), -np.inf)
    for t, x, z in zip(triangles,e_tri,n_tri):
        candidates = (e>=x.min()) & (e<=x.max()) & (n>=z.min()) & (n<=z.max())
        if not candidates.any():
            continue
        den = (z[1]-z[2])*(x[0]-x[2]) + (x[2]-x[1])*(z[0]-z[2])
        if abs(den)<1e-8:
            continue
        a=((z[1]-z[2])*(e[candidates]-x[2])+(x[2]-x[1])*(n[candidates]-z[2]))/den
        b=((z[2]-z[0])*(e[candidates]-x[2])+(x[0]-x[2])*(n[candidates]-z[2]))/den
        good=(a>=-1e-8)&(b>=-1e-8)&(a+b<=1+1e-8)
        indices=np.flatnonzero(candidates)[good]
        height=a[good]*t[0,1]+b[good]*t[1,1]+(1-a[good]-b[good])*t[2,1]
        tops[indices]=np.maximum(tops[indices],height)
    good=np.isfinite(tops)&np.isfinite(surface)&(surface>=1.5)&(surface<=45)
    if good.sum()<6 or good.mean()<.7:
        return None
    observed = surface[good]
    simulated = tops[good]
    # Compare normalized relief separately from the vertical offset.
    return dict(n=int(good.sum()), coverage=float(good.mean()),
                referenceP90M=float(np.percentile(observed,90)),
                modelP90M=float(np.percentile(simulated,90)),
                heightP90ErrorM=float(np.percentile(simulated,90)-np.percentile(observed,90)),
                profileRmseM=stats(simulated-observed)['rmse'],
                centeredProfileRmseM=stats((simulated-np.median(simulated))-
                                           (observed-np.median(observed)))['rmse'])


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('scene_geometry',type=Path)
    parser.add_argument('terrain_samples',type=Path)
    parser.add_argument('references',type=Path)
    parser.add_argument('osm',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('reserve',type=Path)
    parser.add_argument('--split',choices=('fit','reserved'),default='fit')
    args=parser.parse_args()
    geographic=box(*AOI)
    dtm,dom=[Raster(args.references/(name+'.tif')) for name in ('DTM','DOM')]
    secret=json.loads(args.reserve.read_text())

    def reserved(e,n):
        return any(w<=e<r and s<=n<t for w,s,r,t in secret['blocks'])

    def included(e,n):
        return reserved(e,n)==(args.split=='reserved')

    osm={}
    for item in json.loads(args.osm.read_text()):
        tags=item['tags']
        if tags.get('building') in (None,'no','construction') or len(item['geometry'])<4:
            continue
        coords=[PROJECT.transform(p['lon'],p['lat']) for p in item['geometry']]
        if coords[0]!=coords[-1]:
            continue
        outline=Polygon(coords)
        if outline.is_valid and outline.area>=4 and geographic.covers(outline.centroid):
            osm[item['id']]=outline

    modeled=set()
    rows=[]
    for item in json.loads(args.scene_geometry.read_text()):
        x,z=np.array(item['p']).T
        mapped=Polygon(np.column_stack(project(x,z)))
        if not mapped.is_valid:
            mapped=make_valid(mapped)
        if not geographic.covers(mapped.centroid):
            continue
        if not included(mapped.centroid.x,mapped.centroid.y):
            continue
        modeled.add(item['id'])
        triangles=np.asarray(item['triangles'],dtype=float)
        valid=np.isfinite(triangles).all(axis=(1,2))
        finite=triangles[valid]
        degenerate=(np.linalg.norm(np.cross(finite[:,1]-finite[:,0],finite[:,2]-finite[:,0]),axis=1)<2e-8)
        finite=finite[~degenerate]
        e,n=project(finite[:,:,0],finite[:,:,2])
        section=wall_section(np.stack((e,finite[:,:,1],n),axis=2))
        original=osm.get(item['id'])
        row=dict(id=item['id'],name=item['name'],detailed=item['detailed'],triangles=len(triangles),
                 nonFinite=int((~valid).sum()),degenerate=int(degenerate.sum()),
                 sectionAreaM2=float(section.area),matched=original is not None)
        if original is not None and not section.is_empty:
            combined=original.union(section)
            row.update(iou=float(original.intersection(section).area/combined.area),
                       centroidM=float(original.centroid.distance(section.centroid)),
                       outlineHausdorffM=float(original.boundary.hausdorff_distance(section.boundary)))
            row['roof']=roof_profile(finite,original,dom,dtm,e,n)
        rows.append(row)
    terrain=[]
    for x,z,ground,cached in json.loads(args.terrain_samples.read_text()):
        e,n=map(float,project(x,z))
        if not geographic.covers(box(e-.001,n-.001,e+.001,n+.001)) or not included(e,n):
            continue
        a=dom.sample(e,n).item()
        b=dtm.sample(e,n).item()
        # Land/low-obstruction filter. This avoids claiming water or roof samples as terrain checkpoints.
        if not (np.isfinite(a) and np.isfinite(b) and b>=.5 and -1<=a-b<=.8):
            continue
        terrain.append(dict(x=x,z=z,ref=b,rendered=ground,cached=cached,
                            residual=None if ground is None else ground-b))
    fit_osm={k:v for k,v in osm.items() if included(v.centroid.x,v.centroid.y)}
    comparison=[r for r in rows if 'iou' in r]
    roofs=[r['roof'] for r in comparison if r.get('roof')]
    result=dict(aoi=dict(epsg=25832,bbox=AOI), hashes=dict(dtm=dtm.hash,dom=dom.hash),
                completeness=dict(mappedWays=len(fit_osm),simulatorAssets=len(rows),
                                  matched=len(set(fit_osm)&modeled),
                                  missingIds=sorted(set(fit_osm)-modeled), unmatchedModels=sorted(modeled-set(fit_osm))),
                geometry=dict(triangles=sum(r['triangles'] for r in rows),
                              degenerate=sum(r['degenerate'] for r in rows),
                              nonFinite=sum(r['nonFinite'] for r in rows),
                              validSections=sum(r['sectionAreaM2']>0 for r in rows)),
                footprint=dict(n=len(comparison),iouMedian=float(np.median([r['iou'] for r in comparison])),
                               iouP10=float(np.percentile([r['iou'] for r in comparison],10)),
                               centroidM=stats([r['centroidM'] for r in comparison])),
                roof=dict(heightP90ErrorM=stats([r['heightP90ErrorM'] for r in roofs]),
                          centeredProfileRmseM=stats([r['centeredProfileRmseM'] for r in roofs])),
                terrain=dict(rendered=stats([r['residual'] for r in terrain if r['residual'] is not None]),
                             cached=stats([r['cached']-r['ref'] for r in terrain if r['cached'] is not None]),
                             eligible=len(terrain)), buildingRows=rows,terrainRows=terrain)
    args.output.write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')


if __name__ == '__main__':
    main()
