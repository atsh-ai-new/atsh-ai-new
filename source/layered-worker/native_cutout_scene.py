"""A registered transparent full-body pass. No user scripts or filenames."""
import bpy,sys,json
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
assert not rocketbox or spec['action']=='stand'
b.data.shape_keys.animation_data_clear()
action=bpy.data.actions['Walk_Rig' if spec['action']=='walk' else 'Idle_Rig']
ad=a.animation_data_create();ad.action=action
start,end=action.frame_range[:];hips=a.pose.bones['mixamorig:Hips'] if spec['action']=='walk' else None
s.frame_set(int(start))
# The walk's native trajectory is converted into an in-place cutout. Compositor
# controls scene position; retain the pose's vertical weight shift.
origin=a.location.copy()
s.camera=s.objects['ATSH angle 000'] if not rocketbox else s.camera
assert s.camera and s.camera.type=='CAMERA'
s.camera.location=(0,-6,.77 if child else 1.02);s.camera.data.type='ORTHO'
target=Vector((0,0,.74 if child else .91));s.camera.rotation_euler=(target-s.camera.location).to_track_quat('-Z','Y').to_euler();s.camera.data.ortho_scale=1.70 if child else 1.98
for o in s.objects:
 if o.type=='LIGHT' and not rocketbox:o.hide_render=not o.name.startswith('ATSH ')
s.render.resolution_x=208;s.render.resolution_y=384;s.render.resolution_percentage=100
if rocketbox:
 ground=s.objects.get('Wardrobe ground')
 if ground:ground.hide_render=True
s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
s.cycles.samples=4;s.cycles.use_denoising=False;s.render.use_persistent_data=True
for i,pose in enumerate(spec['mouth']):
 t=i/8
 f=(start+min(24*t,end-start) if rocketbox else 24*t) if spec['action']=='stand' else start+(24*t)%(end-start)
 a.location=origin
 s.frame_set(int(f),subframe=f-int(f));bpy.context.view_layer.update()
 if spec['action']=='walk':
  cur=a.matrix_world@hips.head;a.location.y-=cur.y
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
