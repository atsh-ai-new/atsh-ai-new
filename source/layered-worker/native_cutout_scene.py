"""A registered transparent full-body pass. No user scripts or filenames."""
import bpy,sys,json,math
from pathlib import Path
from mathutils import Vector
p=sys.argv[sys.argv.index('--')+1:]
spec=json.loads(Path(p[0]).read_text());out=Path(p[1])
s=bpy.context.scene; a=next(o for o in s.objects if o.type=='ARMATURE')
b=s.objects['Body']; keys=b.data.shape_keys.key_blocks
woman=spec['identity'] in ('hanaa-v1','sherin-v1')
child=spec['identity'] in ('omar-v1','salma-v1')
rocketbox=woman or child
assert s['display_name_en'].lower()+('-v1' if rocketbox else '-v3')==spec['identity']
motion=spec['action']
assert not woman or motion=='stand'
assert motion!='sit' or child
b.data.shape_keys.animation_data_clear()
action=bpy.data.actions[{'walk':'Walk_Rig','sit':'Sit_Rig','stand':'Idle_Rig'}[motion]]
ad=a.animation_data_create();ad.action=action
start,end=action.frame_range[:];hips=a.pose.bones['mixamorig:Hips'] if motion=='walk' and not child else None
s.frame_set(int(start))
# The walk's native trajectory is converted into an in-place cutout. Compositor
# controls scene position; retain the pose's vertical weight shift.
origin=a.location.copy()
s.camera=s.objects['ATSH angle 000'] if not rocketbox else s.camera
assert s.camera and s.camera.type=='CAMERA'
theta=math.radians(32 if child and motion=='walk' else 22 if child and motion=='sit' else 0)
s.camera.location=(6*math.sin(theta),-6*math.cos(theta),.77 if child else 1.02);s.camera.data.type='ORTHO'
target=Vector((0,-.13 if child and motion=='sit' else 0,.74 if child else .91));s.camera.rotation_euler=(target-s.camera.location).to_track_quat('-Z','Y').to_euler();s.camera.data.ortho_scale=1.70 if child else 1.98
for o in s.objects:
 if o.type=='LIGHT' and not rocketbox:o.hide_render=not o.name.startswith('ATSH ')
s.render.resolution_x=208;s.render.resolution_y=384;s.render.resolution_percentage=100
if rocketbox:
 ground=s.objects.get('Wardrobe ground')
 if ground:ground.hide_render=True
# A child-specific chair is seated in the same 3D space, never a 2D overlay.
if child and motion=='sit':
 seat=.385 if spec['identity']=='omar-v1' else .411
 def material(name,color):
  m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
  node=m.node_tree.nodes.get('Principled BSDF');node.inputs['Base Color'].default_value=(*color,1);node.inputs['Roughness'].default_value=.76
  return m
 cushion=material('ATSH teal cloth',(.065,.24,.23))
 wood=material('ATSH smoked oak',(.20,.115,.056))
 def part(name,center,dims,mat,bevel):
  bpy.ops.mesh.primitive_cube_add(size=1,location=center)
  o=bpy.context.object;o.name=name
  for v in o.data.vertices:
   for ix in range(3):v.co[ix]*=dims[ix]
  o.data.materials.append(mat);be=o.modifiers.new('Soft corners','BEVEL');be.width=bevel;be.segments=3
  o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 part('Seat',(0,.205,seat-.028),(.36,.26,.056),cushion,.026)
 part('Backrest',(0,.33,seat+.235),(.35,.048,.28),cushion,.022)
 for x in (-.147,.147):
  for y in (.10,.300):
   top=seat+.325 if y>.20 else seat-.034
   part('Chair leg',(x,y,top/2),(.035,.035,top),wood,.008)

s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
s.cycles.samples=4;s.cycles.use_denoising=False;s.render.use_persistent_data=True
if child and motion in ('walk','sit'):
 # Low-resolution motion passes fit the dedicated worker memory budget.
 # Preserve exact meshes/material sources and do not change authored assets.
 s.render.use_persistent_data=False
 s.render.use_simplify=True
 s.render.simplify_subdivision_render=0
 s.cycles.texture_limit_render='1024'
for i,pose in enumerate(spec['mouth']):
 t=i/8
 if motion=='walk':f=start+(24*t)%(end-start)
 elif motion=='sit':f=start+min(24*t,end-start)
 else:f=start+min(24*t,end-start) if rocketbox else 24*t
 a.location=origin
 s.frame_set(int(f),subframe=f-int(f));bpy.context.view_layer.update()
 if hips is not None:
  cur=a.matrix_world@hips.head;a.location.y-=cur.y
 elif child and motion=='walk':
  # Use evaluated shoe/body minimum, keeping the lowest planted foot at the
  # studio floor. This is a vertical correction; the native loop stays in-place.
  deps=bpy.context.evaluated_depsgraph_get(); evaluated=b.evaluated_get(deps)
  floor=min((evaluated.matrix_world@Vector(k)).z for k in evaluated.bound_box)
  shift=max(-.045,min(.045,.012-floor))
  parent=a.parent.matrix_world.to_3x3() if a.parent else None
  a.location+=parent.inverted()@Vector((0,0,shift)) if parent else Vector((0,0,shift))
  bpy.context.view_layer.update()
 if child and motion=='sit':
  # Ease hips back once the shoulders lean. The seat sits visibly
  # behind the standing thighs and catches the settled pelvis.
  q=max(0.,min(1.,(f-start-8)/15))
  aback=.095*q*q*(3-2*q)
  parent=a.parent.matrix_world.to_3x3() if a.parent else None
  a.location+=parent.inverted()@Vector((0,aback,0)) if parent else Vector((0,aback,0))
  bpy.context.view_layer.update()
 opacity=min(1.,max(0.,float(pose[0])))
 shape=pose[1]
 keys['jawOpen'].value=opacity*.57; keys['mouthClose'].value=0
 keys['mouthFunnel'].value=0; keys['mouthStretchLeft'].value=0; keys['mouthStretchRight'].value=0
 if shape=='closed':
  keys['jawOpen'].value=.10*opacity;keys['mouthClose'].value=.8
 elif shape=='round':
  keys['mouthFunnel'].value=.69; keys['jawOpen'].value=max(.16,opacity*.35)
 elif shape=='spread':
  keys['mouthStretchLeft'].value=.39;keys['mouthStretchRight'].value=.39
 s.render.filepath=str(out/f'{i:04d}.png');bpy.ops.render.render(write_still=True)
