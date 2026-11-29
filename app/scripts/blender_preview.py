# Close-up preview renders of the built set, for checking shapes before packing.
# Run from app/: Blender -b assets-src/study-set.blend -P scripts/blender_preview.py -- <out.png> [piece names...]
import bpy, sys, math, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
out, names = os.path.abspath(argv[0]), argv[1:] or ['piece_w_n', 'piece_b_n', 'piece_w_k', 'piece_b_q']
scene = bpy.context.scene
for o in scene.objects: o.hide_render = o.name not in names
for i, n in enumerate(names):
    o = scene.objects[n]; o.location = (i * 1.0 - (len(names) - 1) / 2, 0, 0); o.rotation_euler = (0, 0, math.radians(-20))
bpy.ops.object.light_add(type='AREA', location=(-3, -4, 5)); key = bpy.context.object; key.data.energy = 900; key.data.size = 3
key.rotation_euler = (math.radians(50), 0, math.radians(-35))
bpy.ops.object.light_add(type='AREA', location=(4, 3, 3)); rim = bpy.context.object; rim.data.energy = 300; rim.data.size = 2
rim.rotation_euler = (math.radians(-60), 0, math.radians(130))
scene.world = scene.world or bpy.data.worlds.new('w'); scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.04, 0.035, 1)
bpy.ops.object.camera_add(location=(0, -1.9 * len(names) - 1.2, 1.4)); cam = bpy.context.object; scene.camera = cam
cam.data.lens = 50
d = Vector((0, 0, 0.7)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.device = 'CPU'
scene.render.resolution_x, scene.render.resolution_y = 1400, 700
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
