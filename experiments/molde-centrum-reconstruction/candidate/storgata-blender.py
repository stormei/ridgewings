"""Build an original, survey-fitted Storgata 33 model for the isolated viewer."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

fit, asset, metadata = map(Path,sys.argv[sys.argv.index('--')+1:])
data=json.loads(fit.read_text())
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
lat0,lon0=62.745594,7.267617
meters=111320*math.cos(math.radians(lat0))
frame=[Vector(((lon-lon0)*meters,(lat-lat0)*111320)) for lon,lat in data['modelPolygon']]
center=sum(frame,Vector((0,0)))/len(frame)
frame=[p-center for p in frame]
if sum(a.x*b.y-a.y*b.x for a,b in zip(frame,frame[1:]+frame[:1]))<0:
    raise ValueError('Expected counterclockwise wall ring')
base=data['nearbySurfaceP10M']
eave=13.42-base
profiles=[13.42]+[r['medianM'] for r in data['profileAcrossFirstEdge']]+[13.42]
material_data=[
 ('Red painted masonry',(.40,.045,.035),.83,0),
 ('Pale window surround',(.47,.47,.43),.86,0),
 ('Deep glazing',(.055,.092,.097),.24,.15),
 ('Weathered copper',(.14,.22,.18),.64,.50),
 ('Standing seams',(.105,.17,.137),.62,.48),
 ('Stone plinth',(.30,.28,.24),.86,0),
 ('Bronze window frames',(.090,.082,.055),.59,.26)
]
materials=[]
for name,color,rough,metal in material_data:
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bsdf=m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=(*color,1)
    bsdf.inputs['Roughness'].default_value=rough
    bsdf.inputs['Metallic'].default_value=metal
    materials.append(m)
vertices,faces,slots=[],[],[]
def face(points,material):
    start=len(vertices)
    vertices.extend(points)
    faces.append(tuple(range(start,start+len(points))))
    slots.append(material)
def point(p,y):
    return (p.x,p.y,y)

def panel(a,b,z0,z1, material, displacement=0):
    tangent=(b-a).normalized()
    out=Vector((tangent.y,-tangent.x))*displacement
    face([point(a+out,z0),point(b+out,z0),point(b+out,z1),point(a+out,z1)],material)

def window(a,b,z0,z1):
    tangent=(b-a).normalized()
    panel(a,b,z0,z1,1,.032)
    panel(a+tangent*.105,b-tangent*.105,z0+.105,z1-.105,6,.041)
    panel(a+tangent*.153,b-tangent*.153,z0+.155,z1-.155,2,.052)
    middle=(a+b)*.5
    panel(middle-tangent*.024,middle+tangent*.024,z0+.10,z1-.10,6,.064)

for k,(a,b) in enumerate(zip(frame,frame[1:]+frame[:1])):
    panel(a,b,-.65,eave,0)
    panel(a,b,-.65,.44,5,.017)
    if k==1:
        for u in (.15,.38,.61,.84):
            window(a.lerp(b,u-.079),a.lerp(b,u+.079),1.1,6.33)
    elif k==2:
        window(a.lerp(b,.27),a.lerp(b,.47),4.35,6.45)
        for u in (.27,.39,.51,.63,.75,.87):
            window(a.lerp(b,u-.021),a.lerp(b,u+.021),.87,3.15)
    elif k==3:
        for u in (.19,.43,.69,.88):
            window(a.lerp(b,u-.048),a.lerp(b,u+.048),1.2,4.2)
    else:
        window(a.lerp(b,.33),a.lerp(b,.62),3.8,6.2)

for i,(low,high) in enumerate(zip(profiles,profiles[1:])):
    s,t=i/10,(i+1)/10
    a,b=frame[0].lerp(frame[1],s),frame[0].lerp(frame[1],t)
    c,d=frame[3].lerp(frame[2],s),frame[3].lerp(frame[2],t)
    z0,z1=low-base,high-base
    face([point(a,z0),point(b,z1),point(d,z1),point(c,z0)],3)
    if i not in (0,9):
        face([point(a,eave),point(b,eave),point(b,z1),point(a,z0)],3)
        face([point(d,eave),point(c,eave),point(c,z0),point(d,z1)],3)
    elif i==0:
        face([point(a,eave),point(b,eave),point(b,z1)],3)
        face([point(d,eave),point(c,eave),point(d,z1)],3)
    else:
        face([point(a,eave),point(b,eave),point(a,z0)],3)
        face([point(d,eave),point(c,eave),point(c,z0)],3)
    # Raised seams run across the curved roof on the 0.50 m nominal panel module.
    count=max(1,round((a-c).length/.50))
    for j in range(1,count):
        lo,hi=j/count-.0010,j/count+.0010
        face([point(a.lerp(c,lo),z0+.017),point(b.lerp(d,lo),z1+.017),
              point(b.lerp(d,hi),z1+.017),point(a.lerp(c,hi),z0+.017)],4)
face([point(p,-.65) for p in reversed(frame)],5)
mesh=bpy.data.meshes.new('Mapped envelope with measured roof')
mesh.from_pydata(vertices,[],faces)
mesh.update()
for mat in materials:mesh.materials.append(mat)
for poly,slot in zip(mesh.polygons,slots): poly.material_index=slot
model=bpy.data.objects.new('Storgata 33',mesh)
bpy.context.collection.objects.link(model)
bpy.ops.export_scene.gltf(filepath=str(asset),export_format='GLB')
metadata.write_text(json.dumps(dict(id=data['id'],x=center.x,z=-center.y,worldY=base-3))+'\n')
