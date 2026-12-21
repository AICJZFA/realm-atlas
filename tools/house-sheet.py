# Run in a separate background Blender process. Only the generated copy is saved.
import bpy,json,math,sys
from pathlib import Path
from mathutils import Vector
if not bpy.app.background or '--' not in sys.argv:
 raise RuntimeError('Use blender -b -P tools/house-sheet.py -- OUTPUT_DIRECTORY')
folder=Path(sys.argv[sys.argv.index('--')+1]).resolve()
data=json.loads((folder/'homes.json').read_text())
scale=data['unit']/100
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.cycles.use_denoising=False
scene.render.resolution_x=1600
scene.render.resolution_y=1360
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Sky')
scene.world.color=(.86,.89,.97)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
def mat(rgb):
 m=bpy.data.materials.new('plaster')
 m.diffuse_color=(*rgb,1)
 return m
bpy.ops.mesh.primitive_plane_add(size=300)
bpy.context.object.data.materials.append(mat([.75,.685,.56]))
for i,h in enumerate(data['meshes']):
 vs=h['vertices']
 mesh=bpy.data.meshes.new(h['form'])
 mesh.from_pydata(vs,[],[(n,n+1,n+2) for n in range(0,len(vs),3)])
 mesh.update()
 obj=bpy.data.objects.new(h['form'],mesh)
 scene.collection.objects.link(obj)
 obj.location=Vector(((i%3-1)*14,12.5 if i<3 else -12.5,0))*scale
 obj['address']=h['key']
 obj.rotation_euler[2]=math.radians(29)
 mats={}
 for p,rgb in zip(mesh.polygons,h['colors']):
  key=tuple(rgb)
  if key not in mats:
   mats[key]=len(mats)
   mesh.materials.append(mat(rgb))
  p.material_index=mats[key]
bpy.ops.object.light_add(type='SUN',location=(-25,-25,44))
sun=bpy.context.object
sun.data.energy=3.4
sun.data.angle=.14
sun.rotation_euler=(-sun.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=Vector((0,-80,56))*scale)
cam=bpy.context.object
scene.camera=cam
cam.data.type='ORTHO'
cam.data.ortho_scale=49*scale
cam.rotation_euler=(Vector((0,0,8.1))*scale-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(folder/'architecture.png')
bpy.ops.wm.save_as_mainfile(filepath="/workspace/realm-shots/realm-homes.blend")
bpy.ops.render.render(write_still=True)
