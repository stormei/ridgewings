"""Score rendered-placement building meshes against the staged fit-only cloud."""
import json
import sys
from pathlib import Path

import numpy as np


def surface_at(triangles, points):
    result=np.full(len(points),-np.inf)
    for tri in triangles:
        x,y,z=tri.T
        select=((points[:,0]>=x.min()-1e-7)&(points[:,0]<=x.max()+1e-7)&
                (points[:,1]>=z.min()-1e-7)&(points[:,1]<=z.max()+1e-7))
        if not select.any():
            continue
        denom=(z[1]-z[2])*(x[0]-x[2])+(x[2]-x[1])*(z[0]-z[2])
        if abs(denom)<1e-8:
            continue
        px,pz=points[select].T
        a=((z[1]-z[2])*(px-x[2])+(x[2]-x[1])*(pz-z[2]))/denom
        b=((z[2]-z[0])*(px-x[2])+(x[0]-x[2])*(pz-z[2]))/denom
        inside=(a>=-1e-7)&(b>=-1e-7)&(a+b<=1+1e-7)
        i=np.flatnonzero(select)[inside]
        elevation=a[inside]*y[0]+b[inside]*y[1]+(1-a[inside]-b[inside])*y[2]
        result[i]=np.maximum(result[i],elevation)
    return result


def fit_measurements(inputs, geometry, views, foundations):
    rows={}
    offset=0
    for truth in inputs['models']:
        asset=truth['id']
        contacts=truth['wallContacts']
        a, b=offset,offset+1+len(contacts)
        offset=b
        geometry_row=geometry[asset]
        cells=np.asarray(truth['roofCells'])
        triangles=np.asarray(geometry_row['triangles'])
        top=surface_at(triangles,cells[:,:2])
        good=np.isfinite(top)
        near=next(view for view in views if view['id']=='C04')['contacts'][a:b]
        reference=cells[good,2]
        height=top[good]+near[0][2]
        residual=height-reference
        shape=height-np.median(height)-reference+np.median(reference)
        p90=float(np.percentile(height,90)-np.percentile(reference,90))
        views_contact={}
        for view in views:
            contacts_with_anchor=view['contacts'][a:b]
            floor_y=contacts_with_anchor[0][2]-.35
            footing=foundations.get(str(asset),0)
            differences=np.array([floor_y-footing-c[2] for c in contacts_with_anchor[1::2]])
            views_contact[view['id']]=dict(topEmbeddingM=max(0.,-float(differences.min())),
                                           maxGapM=max(0.,float(differences.max())),
                                           count=len(differences))
        rows[str(asset)]=dict(name=truth['name'], paired=int(good.sum()),coverage=float(good.mean()),
                             modelP90M=float(np.percentile(height,90)),referenceP90M=float(np.percentile(reference,90)),
                             p90ResidualM=p90,rmseM=float(np.sqrt(np.mean(residual**2))),
                             profileRmseM=float(np.sqrt(np.mean(shape**2))),
                             contact=views_contact)
    return rows


def main():
    source, geometry, capture, output, *optional=sys.argv[1:]
    read=lambda file:json.loads(Path(file).read_text())
    inputs, models, views=read(source),read(geometry),read(capture)['views']
    result=fit_measurements(inputs,{b['id']:b for b in models},views,read(optional[0]) if optional else {})
    summary=dict(rows=result,medianAbsP90M=float(np.median([abs(r['p90ResidualM']) for r in result.values()])),
                 medianProfileRmseM=float(np.median([r['profileRmseM'] for r in result.values()])))
    Path(output).write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
    print(summary['medianAbsP90M'],summary['medianProfileRmseM'])


if __name__=='__main__':
    main()
