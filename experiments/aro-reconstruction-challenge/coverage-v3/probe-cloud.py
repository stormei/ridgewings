"""Sample Geovekst 6648 only near the previously disclosed mismatches."""
from collections import defaultdict
import json
from pathlib import Path
import sys

import laspy
import numpy as np
from pyproj import CRS

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from measure import Raster

records, dtm_path, north_tile, airport_tile, output = map(Path, sys.argv[1:])
dtm = Raster(dtm_path)
matches = json.loads(records.read_text())['misses']
bins = defaultdict(list)
files = {'north':north_tile, 'airport':airport_tile}
seen = {}
for name, path in files.items():
    with laspy.CopcReader.open(path) as cloud:
        crs = cloud.header.parse_crs()
        expected = CRS.from_epsg(25832)
        horizontal = crs.sub_crs_list[0] if crs.is_compound else crs
        if not horizontal.equals(expected):
            raise ValueError(f'Unexpected horizontal CRS in {path.name}: {crs}')
        if crs.is_compound and crs.sub_crs_list[1].to_epsg() != 5941:
            raise ValueError(f'Unexpected vertical CRS in {path.name}: {crs}')
        seen[name] = {'file':path.name,'crs':crs.to_string(),'pointCount':cloud.header.point_count}
        lower, upper = cloud.header.mins[:2], cloud.header.maxs[:2]
        for row in matches:
            xy = np.asarray(row['xy'])
            if np.any(xy + 10 < lower) or np.any(xy - 10 > upper):
                continue
            roi = laspy.copc.Bounds(xy-10,xy+10)
            crop = cloud.query(roi)
            x,y,z = np.asarray(crop.x),np.asarray(crop.y),np.asarray(crop.z)
            z = z-dtm.sample(x,y)
            use = np.isfinite(z) & (z>=-3) & (z<=35) & ~np.asarray(crop.withheld,dtype=bool) & ~np.isin(crop.classification,[7,18])
            bins[row['registryId']].append(np.column_stack((x[use],y[use],z[use])))
rows = []
for row in matches:
    identifier = row['registryId']
    xy = np.asarray(row['xy'])
    samples = np.unique(np.concatenate(bins[identifier]),axis=0)
    cells = defaultdict(list)
    for x,y,z in samples:
        cells[(int(np.floor(x*2)),int(np.floor(y*2)))].append(z)
    medians = np.array([[(e+.5)/2,(n+.5)/2,np.median(z)] for (e,n),z in cells.items() if len(z)>=3])
    distance = np.linalg.norm(medians[:,:2]-xy,axis=1)
    local = {}
    for radius in (1,2,4):
        near = medians[distance<=radius,2]
        local[str(radius)] = {'cellCount':len(near),'medianM':round(float(np.median(near)),3) if len(near) else None,
                              'p90M':round(float(np.percentile(near,90)),3) if len(near) else None}
    elevated = medians[medians[:,2]>=2,:2]
    near_elevated = float(np.linalg.norm(elevated-xy,axis=1).min()) if len(elevated) else None
    rows.append({'registryId':identifier,'near':local,
                 'distanceToElevatedCellM':round(near_elevated,3) if near_elevated is not None else None})
output.write_text(json.dumps({'source':seen,'rows':rows},indent=2)+'\n')
for row in rows:
    print(row['registryId'], row['near'],row['distanceToElevatedCellM'])
