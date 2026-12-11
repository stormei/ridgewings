"""Fit bounded roof surfaces and foundation closures from Phase 2 fit evidence."""
import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
from shapely import set_precision
from shapely.affinity import scale
from shapely.geometry import MultiPoint, Polygon, box
from shapely.ops import triangulate


def roof_estimator(points, bandwidth, fallback_radius, neighbors=12):
    def estimate(plan):
        weights=[]
        # Solve in small batches to bound local memory when fitting the terminal.
        for sample in np.array_split(np.asarray(plan),max(1,(len(plan)+47)//48)):
            distances=np.sum((sample[:,None,:]-points[None,:,:2])**2,axis=2)
            near=np.argpartition(distances,kth=neighbors-1,axis=1)[:,:neighbors]
            d=np.sqrt(np.take_along_axis(distances,near,axis=1))
            scale_m=np.maximum(bandwidth,d.min(axis=1)/1.5)
            h=points[near,2]
            w=np.exp(-.5*(d/scale_m[:,None])**2)
            if np.max(d.min(axis=1))>fallback_radius:
                raise ValueError(f'Roof extrapolation beyond {fallback_radius} m')
            weights.extend((w*h).sum(axis=1)/w.sum(axis=1))
        return weights
    return estimate


def fitted_plane(points):
    design=np.column_stack((np.ones(len(points)),points[:,:2]))
    height=points[:,2]
    mask=np.ones(len(points),dtype=bool)
    for _ in range(4):
        coefficients=np.linalg.lstsq(design[mask],height[mask],rcond=None)[0]
        residual=np.abs(np.sum(design*coefficients,axis=1)-height)
        mask=residual<=max(.08,np.percentile(residual,80))
    return lambda xy:coefficients[0]+np.sum(np.asarray(xy)*coefficients[1:],axis=1)


def fitted_hangar(points, footprint, rounded):
    rectangle=np.array(footprint.minimum_rotated_rectangle.exterior.coords)[:4]
    candidates=[]
    for axis in np.diff(rectangle,axis=0)[:2]:
        axis=axis/np.linalg.norm(axis)
        bounds=np.sum(np.array(footprint.exterior.coords)*axis,axis=1)
        mid=(bounds.max()+bounds.min())/2
        half=(bounds.max()-bounds.min())/2
        u=(np.sum(points[:,:2]*axis,axis=1)-mid)/half
        heights=points[:,2]
        groups=np.digitize(u,np.linspace(-1,1,23))
        bins=[(np.median(u[groups==g]),np.median(heights[groups==g]))
              for g in np.unique(groups) if np.sum(groups==g)>=10]
        x,z=np.array(bins).T
        if rounded:
            coefficients=np.polyfit(x,z,4)
            profile=lambda t,c=coefficients:np.polyval(c,t)
        else:
            ridge=np.linspace(-.25,.25,21)
            fits=[]
            for peak in ridge:
                matrix=np.column_stack((np.ones(len(x)),x,np.abs(x-peak)))
                c=np.linalg.lstsq(matrix,z,rcond=None)[0]
                fits.append((float(np.mean((np.sum(matrix*c,axis=1)-z)**2)),peak,c))
            _,peak,coefficients=min(fits,key=lambda m:m[0])
            profile=lambda t,p=peak,c=coefficients:c[0]+c[1]*t+c[2]*np.abs(t-p)
        low,high=np.percentile(heights,[1,99])
        def fit(xy, axis=axis, mid=mid, half=half, profile=profile, low=low, high=high):
            return np.clip(profile((np.sum(np.asarray(xy)*axis,axis=1)-mid)/half),low-.2,high+.2)
        candidates.append((float(np.median(np.abs(fit(points[:,:2])-heights))),fit))
    return min(candidates,key=lambda f:f[0])[1]


def tessellate(polygon, step):
    polygon=set_precision(polygon,.00001)
    x0,z0,x1,z1=polygon.bounds
    triangles=[]
    for x in np.arange(np.floor(x0/step)*step,x1,step):
        for z in np.arange(np.floor(z0/step)*step,z1,step):
            cut=polygon.intersection(box(x,z,x+step,z+step),grid_size=.00001)
            parts=list(cut.geoms) if hasattr(cut,'geoms') else [cut]
            for part in parts:
                if not isinstance(part,Polygon) or part.area<1e-9:
                    continue
                for tr in triangulate(part):
                    if not part.covers(tr) or tr.area < 1e-9:
                        continue
                    points=list(tr.exterior.coords)[:3]
                    if tr.exterior.is_ccw:
                        points.reverse()
                    triangles.append([tuple(np.round(v,5)) for v in points])
    # A missing cell would leave an open wall or a false roof terrace.
    area = sum(Polygon(tr).area for tr in triangles)
    if abs(area-polygon.area)>.005:
        raise ValueError(f'Tessellation lost area: {area:.4f} / {polygon.area:.4f}')
    return triangles


def solid(plan, step, top, bottom, wall_material=0):
    mesh=tessellate(plan,step)
    nodes=sorted({v for tri in mesh for v in tri})
    indices={v:i for i,v in enumerate(nodes)}
    top_values=top(nodes)
    bottom_values=bottom(nodes) if callable(bottom) else [bottom]*len(nodes)
    if np.any(np.asarray(top_values)<=np.asarray(bottom_values)):
        raise ValueError('Roof intersects foundation')
    vertices=[[x,float(y),z] for (x,z),y in zip(nodes,top_values)]
    vertices.extend([[x,float(y),z] for (x,z),y in zip(nodes,bottom_values)])
    n=len(nodes)
    faces=[]
    edges=Counter()
    directions={}
    for tri in mesh:
        ids=[indices[x] for x in tri]
        faces.append([2,ids])
        faces.append([0,[n+k for k in reversed(ids)]])
        for a,b in zip(ids,ids[1:]+ids[:1]):
            key=min(a,b),max(a,b)
            edges[key]+=1
            directions[key]=a,b
    for edge,count in edges.items():
        if count==1:
            a,b=directions[edge]
            faces.extend([[wall_material,[a,a+n,b+n]],[wall_material,[a,b+n,b]]])
        elif count!=2:
            raise ValueError('Roof triangulation has a nonmanifold edge')
    return dict(vertices=vertices,faces=faces)


def main():
    parser=argparse.ArgumentParser()
    for name in ('reference','geometry','baseline_capture','output'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--bandwidth-m',type=float,default=.65)
    parser.add_argument('--grid-m',type=float,default=2.)
    parser.add_argument('--regularized',action='store_true')
    args=parser.parse_args()
    load=lambda path:json.loads(path.read_text())
    reference=load(args.reference)
    input_geometry={str(b['id']):b for b in load(args.geometry)}
    views=load(args.baseline_capture)['views']
    assert len(views)==8 and all(r['valid'] for v in views for r in v['runs'])
    close_view=next(view for view in views if view['id']=='C04')
    models={}
    offset=0
    for building in reference['models']:
        identifier=str(building['id'])
        original=input_geometry[identifier]
        geometry=original['p']
        anchor=building['anchor']
        x,z=anchor['x'],anchor['z']
        profile=np.array(building['roofCells'])
        count=len(building['wallContacts'])
        building_ground=close_view['contacts'][offset][2]
        # Runtime places the group 0.35 m below its terrain anchor.
        group_msl=building_ground-.35
        profile[:,:3]-=[x,z,group_msl]
        positive_gaps=[]
        for view in views:
            rows=view['contacts'][offset:offset+1+count]
            positive_gaps.extend(rows[0][2]-.35-r[2] for r in rows[1::2])
        max_gap=max(positive_gaps)
        foundation=max(0.,max_gap-.12) if max_gap>.25 else 0.
        offset+=1+count
        points=np.array(geometry[:-1] if geometry[0]==geometry[-1] else geometry)-[x,z]
        if identifier=='75059232':
            points=points[:18]  # Existing base polygon leaves the elevated link intact.
        shape=Polygon(points)
        if not shape.is_valid:
            raise ValueError(f'Invalid source footprint for {identifier}')
        if identifier=='695652396':
            cloud=np.array(building['roofCells'])
            high=cloud[:,2]>14.
            high_plan=MultiPoint(profile[high,:2]).convex_hull.buffer(.22,join_style=2)
            if high_plan.area<35 or high_plan.area>160:
                raise ValueError('Unresolved tower roof component')
            # Estimate the obscured roof under the cupola from the adjacent low surface.
            base=roof_estimator(profile[cloud[:,2]<12.,:3],args.bandwidth_m,8.)
            cupola=roof_estimator(profile[high,:3],args.bandwidth_m,3.)
            y=float(np.percentile(profile[high,2],10))-2.5
            shaft=scale(high_plan,.78,.78,origin='centroid')
            top_slab=solid(high_plan,args.grid_m,cupola,y,wall_material=1)
            body=solid(shaft,args.grid_m,lambda nodes:[y]*len(nodes),base)
            pieces=[solid(shape,args.grid_m,base,-foundation),body,top_slab]
        else:
            if args.regularized and identifier in {'393295964','393295969'}:
                roof=fitted_hangar(profile[:,:3],shape,rounded=identifier=='393295964')
            elif args.regularized and identifier in {'183316787','183316786'}:
                roof=fitted_plane(profile[:,:3])
            else:
                roof=roof_estimator(profile[:,:3],args.bandwidth_m,4.5,
                                    neighbors=48 if args.regularized else 12)
            pieces=[solid(shape,args.grid_m,roof,-foundation)]
        models[identifier]=dict(parts=pieces,foundationM=foundation,existingMaxGapM=max_gap,
                                fitOriginMsl=group_msl,roofGridM=args.grid_m,bandwidthM=args.bandwidth_m,
                                regularized=args.regularized)
    args.output.write_text(json.dumps(models,separators=(',',':'),allow_nan=False)+'\n')
    print({i:sum(len(x['faces']) for x in b['parts']) for i,b in models.items()})


if __name__=='__main__':
    main()
