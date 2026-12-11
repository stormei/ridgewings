"""Model the visible photo-backed frontages without changing stable geography."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

source, output = map(Path,sys.argv[sys.argv.index('--')+1:])
root = Path(__file__).resolve().parents[3]
experiment = Path(__file__).resolve().parent.parent
lat,lon = 62.745594,7.267617
scale = 111320*math.cos(math.radians(lat))
def frame(coords):
    points = [Vector(((e-lon)*scale,(n-lat)*111320)) for e,n in coords]
    center = sum(points,Vector((0,0)))/len(points)
    return center,[point-center for point in points]

def material(name,color,roughness=.72):
    value=bpy.data.materials.new(name)
    value.diffuse_color=(*color,1)
    value.use_nodes=True
    shader=value.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*color,1)
    shader.inputs['Roughness'].default_value=roughness
    return value

class Frontage:
    def __init__(self,name,origin,vertices,materials):
        self.name,self.origin,self.ring,self.materials=name,origin,vertices,materials
        self.verts,self.faces,self.slots,self.uv=[],[],[],[]

    def face(self,points,mat,uv):
        index=len(self.verts)
        self.verts.extend(points)
        self.faces.append(tuple(range(index,index+len(points))))
        self.slots.append(self.materials.index(mat))
        self.uv.extend(uv)

    def edge(self,i):
        a,b=self.ring[i],self.ring[(i+1)%len(self.ring)]
        direction=(b-a).normalized()
        # Both input rings were normalized to counter-clockwise.
        return a,direction,Vector((direction.y,-direction.x)),(b-a).length

    def point(self,i,u,y,out=0):
        a,direction,normal,_=self.edge(i)
        position=a+direction*u+normal*out
        return (position.x,position.y,y)

    def rect(self,i,u0,u1,y0,y1,mat,out=0):
        if min(u1-u0,y1-y0)<=1e-5:
            raise ValueError('Collapsed frontage panel')
        corners=[(u0,y0),(u1,y0),(u1,y1),(u0,y1)]
        self.face([self.point(i,u,y,out) for u,y in corners],mat,
                  [(u/3,y/3) for u,y in corners])

    def opening(self,i,x0,x1,y0,y1,reveal,frame_mat,glass,depth=.18,trim=.07,divider=True):
        corners=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
        for (a,b),(c,d) in zip(corners,corners[1:]+corners[:1]):
            self.face([self.point(i,c,d),self.point(i,a,b),
                       self.point(i,a,b,-depth),self.point(i,c,d,-depth)],
                      reveal,[(c/3,d/3),(a/3,b/3),(a/3,b/3),(c/3,d/3)])
        self.rect(i,x0,x1,y0,y1,frame_mat,-depth)
        self.rect(i,x0+trim,x1-trim,y0+trim,y1-trim,glass,-depth+.007)
        if divider:
            x=x0+(x1-x0)*.61
            self.rect(i,x-.024,x+.024,y0+trim,y1-trim,frame_mat,-depth+.02)

    def wall(self,i,bottom,top,mat,holes):
        length=self.edge(i)[-1]
        ys=sorted({bottom,top,*[y for _,_,y0,y1 in holes for y in (y0,y1)]})
        for lo,hi in zip(ys,ys[1:]):
            active=sorted((a,b) for a,b,y0,y1 in holes if y0<hi and y1>lo)
            previous=0
            for start,end in active+[(length,length)]:
                if start<previous or end>length or lo<bottom or hi>top:
                    raise ValueError(f"Invalid or overlapping opening in {self.name}")
                if start-previous>1e-5:
                    self.rect(i,previous,start,lo,hi,mat)
                previous=end

    def commit(self,offset_z):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        mesh.update()
        for mat in self.materials:
            mesh.materials.append(mat)
        uv=mesh.uv_layers.new(name='UVMap')
        for entry,coordinates in zip(uv.data,self.uv):
            entry.uv=coordinates
        for poly,slot in zip(mesh.polygons,self.slots):
            poly.material_index=slot
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location=(self.origin.x,self.origin.y,offset_z)
        return obj

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
fit=json.loads((experiment/'evidence/storgata-fit.json').read_text())
center,ring=frame(fit['modelPolygon'])
# Keep the original roof export and unseen east/north materials. Remove the
# earlier flat windows and wall triangles on the two photographed elevations.
wall_materials={'Red painted masonry','Pale window surround','Deep glazing',
                'Stone plinth','Bronze window frames'}
point_tolerance=.075
import bmesh
removed=0
for obj in list(bpy.context.scene.objects):
    if obj.type!='MESH':
        continue
    geometry=bmesh.new()
    geometry.from_mesh(obj.data)
    matches=[]
    for face in geometry.faces:
        if obj.data.materials[face.material_index].name.split('.')[0] not in wall_materials:
            continue
        coords=[obj.matrix_world@v.co for v in face.verts]
        for i in (1,2):
            a,b=ring[i],ring[i+1]
            d=(b-a).normalized()
            normal=Vector((d.y,-d.x))
            relative=[Vector((p.x,p.y))-a for p in coords]
            if all(abs(p.dot(normal))<point_tolerance and -.01<=p.dot(d)<=(b-a).length+.01 for p in relative):
                matches.append(face)
                break
    removed+=len(matches)
    bmesh.ops.delete(geometry,geom=matches,context='FACES')
    geometry.to_mesh(obj.data)
    geometry.free()
if removed<20:
    raise ValueError(f'Expected prior wall geometry on two edges, got {removed}')

paint=bpy.data.materials['Red painted masonry']
stone=bpy.data.materials['Stone plinth']
glass=bpy.data.materials['Deep glazing']
bronze=bpy.data.materials['Bronze window frames']
stoneband=material('Square facade limestone',(.55,.51,.40))
pier=material('Square facade bush-hammered concrete',(.29,.28,.25))
spandrel=material('Pale spandrel',(.69,.70,.65))
drain=material('Weathered drain pipe',(.11,.135,.11),.57)
door=material('Dark bronze entrance',(.083,.066,.044),.48)
wall=Frontage('Storgata 33 | photographed west and south elevations',Vector((0,0)),ring,
              [paint,stone,glass,bronze,stoneband,pier,spandrel,drain,door])
top=13.42-fit['nearbySurfaceP10M']
span=wall.edge(1)[-1]
left,right=span*.11,span*.94
bay=(right-left)/7
west=[]
for i in range(7):
    start=left+i*bay+.12
    end=left+(i+1)*bay-.14
    west.extend((start,end,lo,hi) for lo,hi in ((.91,2.77),(5.16,7.05)))
# Recessed windows cut through the rebuilt wall. The pale spandrels and
# concrete pilasters continue through both levels, as on the licensed photos.
wall.wall(1,-.65,top,paint,west)
wall.rect(1,left-.13,right+.1,7.69,7.88,stoneband,.037)
for i in range(7):
    start=left+i*bay
    wall.rect(1,start,start+.12,.25,7.69,pier,.055)
    wall.rect(1,start+.12,start+bay-.14,2.77,5.16,spandrel,.026)
    wall.rect(1,start+.12,start+bay-.14,7.05,7.69,spandrel,.022)
wall.rect(1,right-.14,right+.1,.25,7.69,pier,.06)
for hole in west:
    wall.opening(1,*hole,pier,bronze,glass,depth=.22)
wall.rect(1,0,span,-.65,.27,stone,.019)
wall.rect(1,span-.17,span-.10,.26,top-.12,drain,.045)

span=wall.edge(2)[-1]
upper=[(.18*span,.38*span,4.92,6.82),(.68*span,.84*span,4.92,6.65)]
slits=[(span*(.16+.052*i),span*(.178+.052*i),1.13,3.93) for i in range(7)]
entrance=(span*.76,span*.90,-.14,2.67)
wall.wall(2,-.65,top,paint,[*upper,*slits,entrance])
for hole in upper:
    wall.opening(2,*hole,stoneband,bronze,glass,depth=.24)
    a,b,y0,y1=hole
    wall.rect(2,a-.07,b+.07,y1,y1+.12,stoneband,.06)
    wall.rect(2,a-.07,b+.07,y0-.10,y0,stoneband,.068)
for hole in slits:
    wall.opening(2,*hole,paint,bronze,glass,depth=.23,trim=.032,divider=False)
wall.opening(2,*entrance,stoneband,door,glass,depth=.36,divider=True)
a,b,y0,y1=entrance
wall.rect(2,a-.13,b+.14,y1,y1+.18,stoneband,.055)
wall.rect(2,a-.10,a,y0,y1,stoneband,.05)
wall.rect(2,b,b+.10,y0,y1,stoneband,.05)
for a,b in ((0,entrance[0]),(entrance[1],span)):
    wall.rect(2,a,b,-.65,.28,stone,.018)
wall.commit(0)
bpy.ops.export_scene.gltf(filepath=str(output/'storgata-33-frontage.glb'),export_format='GLB',export_animations=False)

# Independently placed Macé volume. The observed north and west elevations
# are detailed; the other elevations and upper roof silhouette remain proxies.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
rows=json.loads((root/'public/scenery/molde/urban-buildings.json').read_text())['buildings']
mace_record=next(row for row in rows if row['id']==976346077)
mace_center,mace_ring=frame(mace_record['p'])
if sum(a.x*b.y-a.y*b.x for a,b in zip(mace_ring,mace_ring[1:]+mace_ring[:1]))<=0:
    raise ValueError('Expected counter-clockwise Macé exterior')
limestone=material('Macé cream render',(.59,.51,.37))
ground_glass=material('Macé shop glazing',(.058,.092,.102),.25)
window_frame=material('Macé dark window frames',(.075,.069,.061))
roof=material('Macé grey metal roof',(.14,.156,.14),.56)
canopy=material('Macé bronze canopy fascia',(.16,.115,.078))
letters=material('Macé DNB sign lettering',(.042,.046,.041))
mace=Frontage('Macé | photographed north and west elevations',Vector((0,0)),mace_ring,
              [limestone,ground_glass,window_frame,roof,canopy,letters])
height=10.9
for i in range(len(mace_ring)):
    length=mace.edge(i)[-1]
    holes=[]
    if i in (10,11):
        bays={10:9,11:10}[i]
        for fraction in ((j+.5)/bays for j in range(bays)):
            centerline=fraction*length
            half=min(.67,length/bays*.30)
            holes.extend((centerline-half,centerline+half,lo,hi) for lo,hi in ((3.8,5.62),(7.07,8.83)))
            if i==11:
                half=min(1.14,length/bays*.39)
                holes.append((centerline-half,centerline+half,.27,2.85))
    mace.wall(i,-.33,height,limestone,holes)
    for opening in holes:
        mace.opening(i,*opening,limestone,window_frame,ground_glass,depth=.15)
    if i in (10,11):
        mace.rect(i,0,length,2.98,3.51,canopy,.23)
        mace.rect(i,0,length,9.46,height,roof,.025)
mace.face([(p.x,p.y,height) for p in mace_ring],roof,[(p.x/3,p.y/3) for p in mace_ring])
mace.commit(0)

# Original plain lettering for a name visible in the Wolfmann photo. No
# logo artwork or pixels from the photo are incorporated in the asset.
import mathutils
a,d,n,length=mace.edge(10)
text=bpy.data.curves.new('DNB plain lettering','FONT')
text.body='DNB'
text.align_x='CENTER'
text.align_y='CENTER'
text.size=.83
text.extrude=.012
text.materials.append(letters)
sign=bpy.data.objects.new('DNB · north frontage',text)
bpy.context.collection.objects.link(sign)
sign.location=mace.point(10,length*.79,6.4,.04)
sign.rotation_euler=mathutils.Matrix(((d.x,0,n.x),(d.y,0,n.y),(0,1,0))).to_euler()
bpy.context.view_layer.objects.active=sign
sign.select_set(True)
bpy.ops.object.convert(target='MESH')
bpy.ops.export_scene.gltf(filepath=str(output/'mace-frontage.glb'),export_format='GLB',export_animations=False)

(output/'frontages.json').write_text(json.dumps({
    "storgata": {"id":fit['id'],"x":center.x,"z":-center.y,"worldY":fit['nearbySurfaceP10M']-3},
    "mace": {"id":mace_record['id'],"x":mace_center.x,"z":-mace_center.y,"worldY":.75},
    "openingCounts":{"storgataWest":{"upperWindows":7,"lowerWindows":7},
                     "storgataSouth":{"upperWindows":2,"slits":7,"entrances":1},
                     "maceNorth":{"upperWindows":18,"signs":1},
                     "maceWest":{"upperWindows":20,"shopGlazingBays":10}},
    "removedStorgataFaces":removed,
},indent=2)+'\n')
