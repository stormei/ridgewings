"""Trace only the three resolved, single-record roofs in the opened fit sites."""
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import sys

import laspy
import numpy as np
from PIL import Image, ImageFilter
from pyproj import CRS, Transformer
from shapely.geometry import box, Point
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import Raster

CELL = .5
SITES = {'D06': ('north', 18), 'D07': ('north', 18), 'D15': ('airport', 48)}


def connected(mask, seed):
    if not mask[seed]:
        raise ValueError('Registry point is outside the elevated component')
    seen, todo = {seed}, [seed]
    while todo:
        y, x = todo.pop()
        for dy, dx in ((-1,0),(1,0),(0,-1),(0,1)):
            yy, xx = y+dy, x+dx
            if (0<=yy<mask.shape[0] and 0<=xx<mask.shape[1] and
                mask[yy,xx] and (yy,xx) not in seen):
                seen.add((yy,xx))
                todo.append((yy,xx))
    return sorted(seen)


def outline(grid, origin, seed, threshold):
    bit = np.isfinite(grid) & (grid>=threshold)
    occupancy = Image.fromarray(bit.astype(np.uint8)*255)
    closed = np.asarray(occupancy.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3)))>0
    component = connected(closed,seed)
    if any(y in (0,grid.shape[0]-1) or x in (0,grid.shape[1]-1) for y,x in component):
        raise ValueError('Roof reaches crop boundary')
    east, north = origin
    strips = []
    rows = defaultdict(list)
    for y,x in component:
        rows[y].append(x)
    for y, xs in rows.items():
        first = last = xs[0]
        for x in xs[1:]+[xs[-1]+2]:
            if x>last+1:
                strips.append(box(east+first*CELL,north+y*CELL,east+(last+1)*CELL,north+(y+1)*CELL))
                first=x
            last=x
    union = unary_union(strips)
    if union.geom_type != 'Polygon':
        raise ValueError('Disconnected roof outline')
    geom = union.simplify(.45,preserve_topology=True)
    if threshold == 3 and any(abs(box(*ring.bounds).area)>2 for ring in geom.interiors):
        raise ValueError('Unverified opening inside roof')
    geom = type(union)(geom.exterior)
    if not geom.is_valid or geom.area<16:
        raise ValueError('Unusable outline')
    return geom, component


def roof_mesh(outline, samples, dtm, projection):
    """Clip a 2 m mesh grid to the observed roof and interpolate local heights."""
    ground = float(dtm.sample(*outline.centroid.coords[0]))
    vertices, cells, incidence = {}, [], defaultdict(int)

    def vertex(xy):
        xy = tuple(round(v, 5) for v in xy)
        if xy not in vertices:
            distance = ((samples[:, :2] - xy) ** 2).sum(axis=1)
            local = np.argsort(distance, kind='stable')[:8]
            weights = 1 / np.maximum(distance[local], .1)
            height = float(np.average(samples[local, 2], weights=weights))
            foot = min(float(dtm.sample(*xy)) - ground - .45, -.45)
            vertices[xy] = (len(vertices), *projection.transform(*xy),
                            round(height-ground, 3), round(foot, 3))
        return vertices[xy][0]

    left,bottom,right,top=outline.bounds
    for e in range(int(np.floor(left/2))*2, int(np.ceil(right)), 2):
        for n in range(int(np.floor(bottom/2))*2, int(np.ceil(top)), 2):
            clip = outline.intersection(box(e,n,e+2,n+2))
            for poly in (clip.geoms if hasattr(clip, 'geoms') else [clip]):
                if poly.geom_type != 'Polygon' or not poly.area:
                    continue
                if poly.interiors:
                    raise ValueError('Unexpected hole in clipped roof')
                cell = [vertex(xy) for xy in list(orient(poly).exterior.coords)[:-1]]
                if len(set(cell)) != len(cell):
                    raise ValueError('Duplicate clipped roof vertex')
                cells.append(cell)
                for edge in zip(cell, cell[1:] + cell[:1]):
                    incidence[edge] += 1
    boundary = [[a,b] for a,b in incidence if (b,a) not in incidence]
    if any(count != 1 for count in incidence.values()) or len({a for a,b in boundary}) != len(boundary):
        raise ValueError('Nonmanifold clipped roof')
    boundary_xy = list(vertices)
    from shapely.geometry import LineString
    if any(not outline.boundary.buffer(.00002).covers(LineString([boundary_xy[a],boundary_xy[b]]))
           for a,b in boundary):
        raise ValueError('Interior seam in clipped roof')
    return dict(vertices=[v[1:] for v in vertices.values()], cells=cells, boundary=boundary)


def main():
    opened, dtm_path, north, airport, output = map(Path,sys.argv[1:])
    sites = json.loads(opened.read_text())['misses']
    dtm = Raster(dtm_path)
    projection = Transformer.from_crs(25832,4326,always_xy=True)
    source = {'north':north,'airport':airport}
    rows = []
    for label,(tile,radius) in SITES.items():
        entry = sites[int(label[1:])-1]
        point=np.asarray(entry['xy'])
        origin=np.floor((point-radius)/CELL)*CELL
        size=int(radius*2/CELL)+2
        seed=tuple(np.floor((point-origin)/CELL).astype(int)[::-1])
        with laspy.CopcReader.open(source[tile]) as cloud:
            crs=cloud.header.parse_crs()
            horizontal=crs.sub_crs_list[0] if crs.is_compound else crs
            if not horizontal.equals(CRS.from_epsg(25832)):
                raise ValueError(f'Unexpected horizontal CRS: {crs}')
            if crs.is_compound and crs.sub_crs_list[1].to_epsg()!=5941:
                raise ValueError(f'Unexpected vertical CRS: {crs}')
            crop=cloud.query(laspy.copc.Bounds(origin,origin+size*CELL))
        e,n,z=map(np.asarray,(crop.x,crop.y,crop.z))
        h=z-dtm.sample(e,n)
        keep=np.isfinite(h)&(h>=-3)&(h<=35)&~np.asarray(crop.withheld,dtype=bool)&~np.isin(crop.classification,[7,18])
        ie,inn=np.floor((np.stack([e,n],axis=1)-origin)/CELL).astype(int).T
        keep &= (ie>=0)&(ie<size)&(inn>=0)&(inn<size)
        wanted=defaultdict(list)
        for x,y,v in zip(ie[keep],inn[keep],h[keep]):
            wanted[y,x].append(v)
        grid=np.full((size,size),np.nan)
        for cell,values in wanted.items():
            if len(values)>=3:
                grid[cell]=np.median(values)
        central, component=outline(grid,origin,seed,3)
        low,_=outline(grid,origin,seed,2.5)
        high,_=outline(grid,origin,seed,3.5)
        agreement=min(central.intersection(low).area/central.union(low).area,
                      central.intersection(high).area/central.union(high).area)
        if agreement<.78 or not central.covers(Point(*point)):
            raise ValueError(f'{label}: threshold-sensitive footprint ({agreement:.3f})')
        samples=np.asarray([grid[y,x] for y,x in component if np.isfinite(grid[y,x]) and grid[y,x]>=3])
        xy = np.asarray([origin + CELL*(np.array([x,y])+.5) for y,x in component
                         if np.isfinite(grid[y,x]) and grid[y,x]>=3])
        absolute = samples + dtm.sample(xy[:,0],xy[:,1])
        mesh = roof_mesh(central, np.column_stack([xy, absolute]), dtm, projection)
        row=dict(mesh=mesh,label=label,id=-int(entry['registryId']),p=[list(projection.transform(e,n)) for e,n in list(central.exterior.coords)[:-1]],
                 footprintEPSG25832=[list(x) for x in central.exterior.coords],areaM2=round(central.area,2),
                 thresholdAgreementIoU=round(agreement,4),heightP10M=round(float(np.percentile(samples,10)),2),
                 heightMedianM=round(float(np.median(samples)),2),heightP90M=round(float(np.percentile(samples,90)),2),
                 roofReference='August 2026 photogrammetric roof perimeter; wall eave offset unknown',
                 sourceTile=source[tile].name,roofSampleCells=len(samples))
        rows.append(row)
        print(label, {k:row[k] for k in ('areaM2','thresholdAgreementIoU','heightP10M','heightMedianM','heightP90M','roofSampleCells')})
    result=dict(source='Geovekst project 6648, acquired 2026-08-26, CC BY 4.0',dtmSha256=dtm.hash,
                cloudSha256={k:hashlib.sha256(p.read_bytes()).hexdigest() for k,p in source.items()},
                cellM=CELL,roofs=rows)
    output.write_text(json.dumps(result,indent=2)+'\n')


if __name__=='__main__':
    main()
