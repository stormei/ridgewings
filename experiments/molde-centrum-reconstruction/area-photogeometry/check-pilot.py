"""Verify shared height borders, runtime bundle budget and road registration."""
import json
from pathlib import Path
import sys
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point

work=Path(__file__).resolve().parent
root=work.parents[2]
profile=Path(sys.argv[1]) if len(sys.argv)>1 else work
bundle=profile/'viewer/bundle'
meta=json.loads((bundle/'pilot.json').read_text())
measured=json.loads((profile/'bake-measurements.json').read_text())
extent=json.loads((profile/'extent.json').read_text()) if profile!=work else json.loads((work/'coverage.json').read_text())['windows']['pilot']
assert len(measured['source'])==len(extent['tiles']) and measured['directLandCoveragePct']>=98
tiles={(tile['x'],tile['z']):tile['id'] for tile in meta['tiles']}
span=meta['tileSpan']

def heights(name,level,side):
    return np.fromfile(bundle/f'{name}-{level}.i16',dtype='<i2').reshape(side,side)

pairs=0
worst=0
for (x,z),name in tiles.items():
    base=heights(name,'base',51)
    full=heights(name,'detail',201)
    assert np.array_equal(base,full[::4,::4])
    for delta,across in [((span,0),False),((0,span),True)]:
        adjacent=tiles.get((x+delta[0],z+delta[1]))
        if adjacent is None:
            continue
        second=heights(adjacent,'detail',201)
        diff=full[-1,:].astype(np.int32)-second[0,:] if across else full[:,-1].astype(np.int32)-second[:,0]
        worst=max(worst,int(np.abs(diff).max()))
        pairs+=1
assert pairs and worst<=10

geo=Transformer.from_crs(4326,25832,always_xy=True)
road_data=json.loads((root/'public/scenery/molde/traffic-roads.json').read_text())['roads']
roads={road['id']:LineString([geo.transform(*point) for point in road['points']]) for road in road_data}
west,_,_,north=meta['bounds']
controls=[]
for trace in meta['roads']:
    for nz in trace['points']:
        if nz is None:continue
        x,_,z=nz
        reference=roads[trace['way']]
        point=Point(west+x,north-z)
        controls.append((x,z,reference.distance(point)))
max_residual=max(error for _,_,error in controls)
assert len(controls)>=3 and max_residual<=.25
p=np.asarray([values[:2] for values in controls])
rank=np.linalg.matrix_rank(p-p[0])
assert rank==2

base_bytes=sum(file.stat().st_size for file in bundle.glob('*-base.*'))
detail_bytes=sorted((sum((bundle/f"{tile['id']}-detail.{ext}").stat().st_size for ext in ('webp','i16'))
                     for tile in meta['tiles']),reverse=True)
max_first=base_bytes+(bundle/'pilot.json').stat().st_size+sum(detail_bytes[:12])
size=sum(file.stat().st_size for file in bundle.iterdir())
assert max_first<=12*1024**2 and size<=24*1024**2

print(json.dumps(dict(
    tileBorderPairs=pairs,matchingHeightKnotsPerEdge=201,maxBorderGapM=worst/100,
    sourceLineRegistrationChecks=len(controls),nonCollinear=bool(rank==2),
    maxTraceRoundTripErrorM=max_residual,baseBytes=base_bytes,
    maxInitialBundleBytes=max_first,totalBundleBytes=size,
),indent=2))
