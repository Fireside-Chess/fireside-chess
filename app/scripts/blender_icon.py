# The app icon: the Study Set's white king on oxblood leather, lamp-lit. Kept inside the middle 70% so the same
# image works as a maskable icon. Run from app/: npm run icon
import bpy, math, os
from mathutils import Vector

scene = bpy.context.scene
for o in scene.objects: o.hide_render = o.name != 'piece_w_k'
k = scene.objects['piece_w_k']; k.location = (0, 0, 0); k.rotation_euler = (0, 0, math.radians(-20))
bpy.context.view_layer.update()
zs = [(k.matrix_world @ Vector(c)).z for c in k.bound_box]; h = max(zs) - min(zs)

# Leather sweep: floor curving up into a wall, oxblood with the UI's grain.
img = bpy.data.images.load(os.path.abspath('src/ui/leather.webp'))
mat = bpy.data.materials.new('leather'); mat.use_nodes = True; nt = mat.node_tree
bsdf = nt.nodes['Principled BSDF']; tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.projection = 'BOX'; tex.projection_blend = 0.3
mix = nt.nodes.new('ShaderNodeMixRGB'); mix.blend_type = 'MULTIPLY'; mix.inputs['Fac'].default_value = 0.55
mix.inputs['Color1'].default_value = (0.1, 0.014, 0.01, 1)  # #4A1714 in linear, lifted for the grain's grey
nt.links.new(tex.outputs['Color'], mix.inputs['Color2']); nt.links.new(mix.outputs['Color'], bsdf.inputs['Base Color'])
mapping = nt.nodes.new('ShaderNodeMapping'); coord = nt.nodes.new('ShaderNodeTexCoord')
mapping.inputs['Scale'].default_value = (0.7, 0.7, 0.7)
nt.links.new(coord.outputs['Object'], mapping.inputs['Vector']); nt.links.new(mapping.outputs['Vector'], tex.inputs['Vector'])
bsdf.inputs['Roughness'].default_value = 0.8
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); sweep = bpy.context.object
sweep.scale = (12, 1, 1)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.object.mode_set(mode='OBJECT')
# rebuild as an L profile extruded along X, then bevel the corner for a soft sweep
import bmesh
bm = bmesh.new()
prof = [(-6, 0), (1.2, 0)] + [(1.2 + 1.5 * math.sin(a * math.pi / 2 / 8), 1.5 - 1.5 * math.cos(a * math.pi / 2 / 8)) for a in range(1, 9)] + [(2.7, 8)]
vs = [[bm.verts.new((x, -y if False else y, z)) for (y, z) in prof] for x in (-8, 8)]
for i in range(len(prof) - 1): bm.faces.new((vs[0][i], vs[1][i], vs[1][i + 1], vs[0][i + 1]))
bm.to_mesh(sweep.data); bm.free(); sweep.scale = (1, 1, 1); sweep.data.materials.append(mat)
for p in sweep.data.polygons: p.use_smooth = True

bpy.ops.object.light_add(type='AREA', location=(-2.5, -3, 4.5)); key = bpy.context.object; key.data.energy = 700; key.data.size = 2.5
key.data.color = (1.0, 0.86, 0.66); key.rotation_euler = (math.radians(45), 0, math.radians(-38))
bpy.ops.object.light_add(type='AREA', location=(3.5, 1, 2)); rim = bpy.context.object; rim.data.energy = 260; rim.data.size = 1.5
rim.data.color = (1.0, 0.55, 0.25); rim.rotation_euler = (math.radians(-70), 0, math.radians(110)); rim.visible_camera = False
scene.world = scene.world or bpy.data.worlds.new('w'); scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.02, 0.01, 0.008, 1)

bpy.ops.object.camera_add(location=(0, -2.5 * h, 0.6 * h)); cam = bpy.context.object; scene.camera = cam
cam.data.lens = 50
d = Vector((0, 0, h * 0.48)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.cycles.device = 'CPU'
scene.render.resolution_x = scene.render.resolution_y = 1024
scene.render.filepath = os.path.abspath('assets-src/icon.png')
bpy.ops.render.render(write_still=True)
