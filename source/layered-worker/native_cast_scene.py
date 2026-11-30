"""Allowlisted frozen 3D cast preview, invoked by trusted worker only."""
import bpy, math, sys
from mathutils import Vector
from pathlib import Path
dest, fmt = sys.argv[sys.argv.index('--')+1:]
s=bpy.context.scene
a=next(o for o in s.objects if o.type=='ARMATURE')
b=s.objects['Body']; keys=b.data.shape_keys.key_blocks
assert s.get('display_name_en') in ('Adam','Karim')
assert keys.get('jawOpen') and keys.get('mouthClose') and keys.get('mouthFunnel')
a.animation_data.action=bpy.data.actions['Idle_Rig']
s.render.fps=12
s.frame_set(1)
# Use the prepared portrait camera and its light rig, not an uploaded camera path.
s.camera=s.objects['Comparison camera']
for o in s.objects:
 if o.type=='LIGHT':o.hide_render=o.name.startswith('ATSH ')
s.render.resolution_x,s.render.resolution_y=(240,426) if fmt=='9:16' else (426,240)
s.render.resolution_percentage=100;s.render.use_persistent_data=True
s.cycles.samples=3;s.cycles.use_denoising=False
s.render.image_settings.file_format='PNG'
s.frame_start=1;s.frame_end=36
cues=[(.59,'closed'),(.64,'round'),(.74,'spread'),(.89,'closed'),(.96,'spread'),(1.09,'open'),(1.28,'closed'),(1.35,'open'),(1.47,'closed'),(1.55,'open'),(1.66,'spread'),(1.74,'rest')]
sets={'rest':{},'closed':{'jawOpen':.13,'mouthClose':.84},'round':{'jawOpen':.29,'mouthFunnel':.76},'spread':{'jawOpen':.16,'mouthStretchLeft':.28,'mouthStretchRight':.28},'open':{'jawOpen':.59}}
names=['jawOpen','mouthClose','mouthFunnel','mouthStretchLeft','mouthStretchRight']
for frame,state in [(1,'rest'),*[(1+t*12,n) for t,n in cues],(36,'rest')]:
 for name in names:
  if (key:=keys.get(name)):
   key.value=sets[state].get(name,0)
   key.keyframe_insert('value',frame=frame)
s.render.filepath=str(Path(dest)/'img-')
bpy.ops.render.render(animation=True)
