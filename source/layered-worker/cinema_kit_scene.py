"""Render specifically selected trusted Blender datablocks in one physical stage."""
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

blend, spec, dest = sys.argv[sys.argv.index('--')+1:]
p=json.load(open(spec))
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.resolution_x,s.render.resolution_y=p['size']
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.render.film_transparent=False
s.render.engine='CYCLES'
s.cycles.samples=32
s.cycles.use_denoising=False
s.cycles.max_bounces=5
s.view_settings.view_transform='AgX'
collections=[p['stage'],p['lighting'],*(i['collection'] for i in p['items'])]
with bpy.data.libraries.load(blend,link=False,assets_only=True) as (src,dst):
    if not all(c in src.collections for c in collections) or p['world'] not in src.worlds:
        raise RuntimeError('Pinned Blender kit datablocks missing')
    dst.collections=collections
    dst.worlds=[p['world']]
if any(x.library for x in dst.collections+dst.worlds) or any(im.source=='FILE' and not im.packed_file for im in bpy.data.images):
    raise RuntimeError(('Unpacked kit dependencies',[(im.name,im.source,im.filepath) for im in bpy.data.images if not im.packed_file]))
s.world=dst.worlds[0]
if 'screen' in p:
    # Derive the local texture name from the trusted per-shot spec path.
    inp=Path(spec)
    png=inp.with_name('kit-screen-'+inp.stem.removeprefix('kit-')+'.png')
    i=next(i for i,item in enumerate(p['items']) if item['slot']==p['screen'])
    nodes={m.node_tree.nodes['REPLACE_SCREEN'] for o in dst.collections[i+2].all_objects
           if o.type=='MESH' for m in o.data.materials if m and m.use_nodes
           and 'REPLACE_SCREEN' in m.node_tree.nodes}
    if len(nodes)!=1:raise RuntimeError('Expected exactly one editable screen surface')
    screen=bpy.data.images.load(str(png),check_existing=False)
    next(iter(nodes)).image=screen

def instance(name,collection,location=(0,0,0),scale=1):
    o=bpy.data.objects.new(name,None);s.collection.objects.link(o)
    o.instance_type='COLLECTION';o.instance_collection=collection
    o.location=location;o.scale=(scale,)*3
    return o
instance('Studio sweep',dst.collections[0])
instance('Studio key fill rim top',dst.collections[1])
def bounds(col):
    s.collection.children.link(col)
    try:
        bpy.context.view_layer.update()
        depsgraph=bpy.context.evaluated_depsgraph_get()
        a=[]
        for original in col.all_objects:
            if original.type!='MESH' or original.hide_render:continue
            o=original.evaluated_get(depsgraph)
            a.extend(o.matrix_world@Vector(v)-col.instance_offset for v in o.bound_box)
        return tuple(Vector(f(v[k] for v in a) for k in range(3)) for f in (min,max))
    finally:
        s.collection.children.unlink(col)
def corners(lo,hi):
    return [Vector((x,y,z)) for x in (lo.x,hi.x) for y in (lo.y,hi.y) for z in (lo.z,hi.z)]
# Fit dimensions in stage metres. Original editable screens are authored as
# hero-scale assets, hence explicit target sizes instead of arbitrary image zoom.
target={'plinth-round':1.1,'plinth-rect':1.15,'screen-phone':.52,'screen-desktop':1.03,
 'screen-laptop':.8,'table':1.12,'shelves':1.5,'cabinet':1.25,'plant':.95,'box':.45}
bounds3=[];sizes=[]
for item,col in zip(p['items'],dst.collections[2:]):
    lo,hi=bounds(col)
    if not all(math.isfinite(x) for x in (*lo,*hi)) or min(hi-lo)<=.00001:
        raise RuntimeError('Invalid native kit bounds')
    scale=target[item['id']]/max(hi-lo)
    sizes.append((item,col,lo,hi,scale))
slot=lambda v:{'left':-1,'center':0,'right':1}[v]
n=len(sizes)
for item,col,lo,hi,scale in sizes:
    x=slot(item['slot'])*(max((v[3].x-v[2].x)*v[4] for v in sizes)+.17 if n>1 else .30)
    y=abs(slot(item['slot']))*.11 if n>1 else 0
    pos=Vector((x-(lo.x+hi.x)*scale/2,y-(lo.y+hi.y)*scale/2,-lo.z*scale))
    instance(item['id'],col,pos,scale)
    bounds3+=corners(lo*scale+pos,hi*scale+pos)
all_min, all_max=tuple(Vector(f(v[k] for v in bounds3) for k in range(3)) for f in (min,max))
aim=(all_min+all_max)*.5
d=bpy.data.cameras.new('Studio shot lens')
d.lens=51
cam=bpy.data.objects.new('Studio shot camera',d);s.collection.objects.link(cam);s.camera=cam
direction=Vector({'front':(0,-1,.32),'left':(-.62,-1,.39),'right':(.62,-1,.39),
                  'high':(.23,-1,.82),'low':(.18,-1,.135)}[p['angle']]).normalized()
margin={'wide':.18,'medium':.125,'close':.10}[p['distance']]
# Physical projection fit in the final orientation, never crop/zoom the pixels.
near,far=.6,16.
def pose(r):
    cam.location=aim+direction*r
    cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    return all(margin<=v.x<=1-margin and margin<=v.y<=1-margin and v.z>0
               for c in bounds3 for v in (world_to_camera_view(s,cam,c),))
if not pose(far):raise RuntimeError('Cannot fit pinned kit shot')
for _ in range(17):
    mid=(far+near)/2
    if pose(mid):far=mid
    else:near=mid
if not pose(far):raise RuntimeError('Cannot restore kit framing')
# The sweep extends only to y=5; the camera itself can be forward of its ground.
s.render.filepath=dest
bpy.ops.render.render(write_still=True)
