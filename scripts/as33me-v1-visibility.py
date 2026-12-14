"""Blender background bake. After -- pass the game GLB and output .bin path.

Use packed vertex order and glTF coordinates, converted to mm. The red channel
measures local contact visibility. Green measures access to the sky through
the clear canopy, with a small contribution from the reflected hemisphere.
Only the second is stored per vertex on the rest of the cabin.
"""
import sys, math, json, re, struct, gzip, time, hashlib
from pathlib import Path
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

src, dst = map(Path,sys.argv[sys.argv.index('--')+1:])
raw=src.read_bytes()
length=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+length])
nodes=g['nodes']
parents={j:i for i,n in enumerate(nodes) for j in n.get('children',[])}
def matrix(i):
    n=nodes[i]
    x,y,z,w=n.get('rotation',(0,0,0,1))
    m=Matrix.LocRotScale(Vector(n.get('translation',(0,0,0))),Quaternion((w,x,y,z)),Vector(n.get('scale',(1,1,1))))
    return matrix(parents[i]) @ m if i in parents else m
def data(i,n):
    a=g['accessors'][i]
    b=g['bufferViews'][a['bufferView']]
    assert 'byteStride' not in b
    return np.frombuffer(raw,dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']],
        count=n*a['count'],offset=28+length+b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
def unit(x):
    return x/max(1e-9,x.length)
moving=re.compile(r'^(Airspeed hand|Variometer hand|Toggle lever|CU34 throttle|Valve (switch|tip)|Selector (grip|pointer)|Gear (lever|slider)|Recline (pull|link)|Adjustment (knob|lever)|Yellow release|Tow rod|Flap (handgrip|lever)|Airbrake handle|Trim (knob|paddle)|Green trim|Brake elbow|White index|Joystick|Emergency stop|CU34 breaker tongue|Switch plate|Release bar)')
points=[];faces=[];receivers={}
# Receiver tiles are independent to preserve the shadow under each raised lip.
# Rectangles in the 1280 x 1024 visibility atlas include a 2 mm guard band.
tiles={
 'Carbon instrument board':(0,0,2),
 'LX9070 fascia':(784,0,2),
 'lx9070':(784,368,2),
 'speed':(0,730,4),'mechanical':(252,730,4),'vario':(504,730,4),
 'ACD57 fascia':(1020,0,3),'acd57':(1020,200,4),
 'CU34 faceplate':(1020,375,2),'cu34-lcd':(1020,610,4)
}
for i,n in enumerate(nodes):
    if 'mesh' not in n:continue
    name=n['name']
    cabin=name.startswith('R2 ')
    if not cabin and not re.search('canopy|frame|sill|fuselage|coaming|sidewall',name,re.I):continue
    if name.startswith('R2 Glass |'):continue
    mat=matrix(i)
    rot=mat.to_3x3()
    for p in g['meshes'][n['mesh']]['primitives']:
        m=g['materials'][p['material']]
        if m.get('alphaMode')=='BLEND' or 'KHR_materials_transmission' in m.get('extensions',{}) or 'acrylic' in m['name'].lower():continue
        v=data(p['attributes']['POSITION'],3)
        verts=[(mat @ Vector(q))*1000 for q in v]
        if cabin:
            key=name[3:]
            normals=[unit(rot@Vector(q)) for q in data(p['attributes']['NORMAL'],3)]
            receivers[key]=(verts,normals,v)
            if moving.search(key) or m['name'].startswith('R2 | Print ') and key not in tiles:continue
        tris=data(p['indices'],1).astype('int32').reshape(-1,3)
        faces.extend((tris+len(points)).tolist());points.extend(verts)
print('Occluders',len(faces),'triangles, receivers',len(receivers),flush=True)
tree=BVHTree.FromPolygons(points,faces,all_triangles=True)
ray=tree.ray_cast
def sphere(n):
    for i in range(n):
        a=i*2.39996323
        y=(i+.5)*2/n-1
        r=math.sqrt(1-y*y)
        yield Vector((math.cos(a)*r,y,math.sin(a)*r))
def hemisphere(normal):
    tangent=unit(normal.orthogonal());other=normal.cross(tangent)
    for j in range(48):
        a=j*2.39996323
        r=math.sqrt((j+.5)/48)
        d=normal*math.sqrt(1-r*r)+(tangent*math.cos(a)+other*math.sin(a))*r
        yield d,0.12+max(0,d.y)*1.5
def trace(origin,dirs,total):
    contact=0.;light=0.
    for d,k in dirs:
        distance=ray(origin,d,1600.)[3]
        if distance is None:light+=k
        else:
            if distance<42:contact+=(1-distance/42)**2
            light+=k*min(.29,distance*.00055)
    return 1-contact/len(dirs),light/total
W,H=1280,1024
atlas=np.ones((H,W,2),dtype='f4')
meta={'version':1,'size':[W,H],'source':hashlib.sha256(raw).hexdigest(),'planes':{},'vertices':{}}
t0=time.time()
normal=Vector((0,.157,-1)).normalized()
dirs=list(hemisphere(normal));total=sum(k for d,k in dirs)
for key,(x,y,r) in tiles.items():
    verts,_,local=receivers[key]
    v=np.array(verts)
    depth=np.max(-v[:,2]+.157*(v[:,1]-610))
    lo=v[:,:2].min(axis=0)-2
    w,h=np.ceil((v[:,:2].max(axis=0)+2-lo)*r).astype(int)
    assert x+w<=W and y+h<=H
    origin=Vector((lo[0],lo[1],.157*(lo[1]-610)-depth))+normal*.12
    dx=Vector((1/r,0,0));dy=Vector((0,1/r,.157/r))
    tile=atlas[y:y+h,x:x+w]
    for j in range(h):
        row=origin+dy*(j+.5)
        for i in range(w):tile[j,i]=trace(row+dx*(i+.5),dirs,total)
    # Small separable reconstruction filter reduces finite sample noise.
    for axis in [0,1]:
        a=np.pad(tile,((1,1),(1,1),(0,0)),mode='edge')
        tile[:]=(.5*a+.25*np.roll(a,1,axis)+.25*np.roll(a,-1,axis))[1:-1,1:-1]
    meta['planes'][key]=[x,y,int(w),int(h),r,*[round(float(val),5) for val in (local[:,:2].min(axis=0)*1000-2)]]
    print(key,w,h,tile.mean(axis=(0,1)),round(time.time()-t0,2),flush=True)
samples=list(sphere(96));values=bytearray()
for name,(verts,normals,local) in receivers.items():
    if name in tiles:continue
    meta['vertices'][name]=[len(values),len(verts)]
    for p,n in zip(verts,normals):
        weights=[(d,max(0,d.dot(n))*(.16+max(0,d.y)*1.5)) for d in samples if d.dot(n)>.02]
        if not weights:values.append(128);continue
        _,sky=trace(p+n*.28,weights,sum(k for d,k in weights))
        values.append(round(max(0,min(1,sky))*255))
header=json.dumps(meta,separators=(',',':')).encode()
pixels=np.uint8(np.clip(atlas*255+.5,0,255)).tobytes()
dst.write_bytes(gzip.compress(struct.pack('<I',len(header))+header+pixels+values,compresslevel=7,mtime=0))
print('Done',len(values),'vertex samples',dst.stat().st_size,'bytes',round(time.time()-t0,2),flush=True)
