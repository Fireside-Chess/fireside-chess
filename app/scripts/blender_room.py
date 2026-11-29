# Bake the study's light onto the desk and leather (docs/3d-assets-plan.md "Bake the room").
# The lights copy src/scene.ts. The board and books are only there to cast shadows and bounce light; pieces move, so
# they stay live. Writes public/set/{desk,leather}_lm.webp. scene.ts draws those two surfaces unlit: map x lightMap.
# Run from app/: Blender -b assets-src/study-set.blend -P scripts/blender_room.py
# Units (checked in Cycles): a light with a Constant falloff node and power P = 4*pi*I matches three.js
# (intensity I, decay 0), a sun's strength equals the irradiance, and a diffuse bake without colour stores irradiance/pi.
import bpy, math, numpy as np
from mathutils import Vector

K = 6.0          # stored value = (irradiance/pi) / K, sRGB-encoded. scene.ts uses lightMapIntensity = pi * K.
PX = 32          # lightmap pixels per square
L = math.pi      # scene.ts's legacy-light factor
sc = bpy.context.scene

def lin(hexs):   # sRGB hex to linear, as three.js does for colour strings
    c = [int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
def B(x, y, z): return Vector((x, -z, y))  # three.js (Y up) to Blender (Z up)

for o in list(sc.objects):
    if o.name.startswith('piece_') or o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o)

def mat(name, hexs, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*lin(hexs), 1); p.inputs['Roughness'].default_value = rough
    return m

def plane(name, w, d, z, m):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, z)); o = bpy.context.object
    o.name = name; o.scale = (w, d, 1); bpy.ops.object.transform_apply(scale=True); o.data.materials.append(m); return o
desk = plane('desk', 26, 40, -0.44, mat('desk', '#3a160c', 0.4))
leather = plane('leather', 15, 24, -0.437, mat('leather', '#1f3527', 0.72))
y = -0.44  # the book stack, as scene.ts builds it
for col, w, d, h, rot in [('#5a1a17', 3.0, 2.2, 0.55, -0.12), ('#16324a', 2.8, 2.0, 0.5, 0.2), ('#2c4a2e', 2.6, 1.9, 0.45, -0.05)]:
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(-7.4, y + h / 2, -3.8), rotation=(0, 0, rot))
    o = bpy.context.object; o.scale = (w, d, h); o.data.materials.append(mat('book', col)); y += h

def light(kind, pos, hexs, I, target=(0, 0, 0), soft=0.0, **kw):
    ld = bpy.data.lights.new(kind, kind); ld.color = lin(hexs); ld.use_shadow = True
    for k, v in kw.items(): setattr(ld, k, v)
    o = bpy.data.objects.new(kind, ld); sc.collection.objects.link(o); o.location = B(*pos)
    o.rotation_euler = (B(*target) - o.location).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'SUN': ld.energy = I; ld.angle = soft; return o
    ld.shadow_soft_size = soft; ld.energy = 1; ld.use_nodes = True; nt = ld.node_tree
    f = nt.nodes.new('ShaderNodeLightFalloff'); f.inputs['Strength'].default_value = 4 * math.pi * I  # decay 0
    nt.links.new(f.outputs['Constant'], nt.nodes['Emission'].inputs['Strength']); return o

light('SPOT', (-5.5, 15, 7.5), '#ffcf94', 1.9 * L, soft=0.35, spot_size=0.84, spot_blend=1.0)   # lamp
light('SUN', (5, 7, -11), '#b7c6ff', 0.25 * L, soft=0.05)                                          # rim
light('POINT', (13, 1.6, 3.5), '#ff7a2e', 1.6 * L, soft=0.6)                                       # fire (baked still)
win = light('SPOT', (-17, 13, -7), '#b4c6ff', 3.4 * L, target=(0.5, 0, 0.5), soft=0.02, spot_size=1.0, spot_blend=0.15)
# The window gobo, built as real mullions 2 units in front of the light (scene.ts draws the same grid on a canvas).
d, hw = 2.0, 2.0 * math.tan(0.5)
def bar(x0, y0, x1, y1):  # in the gobo canvas's 512 px, y down
    s = lambda p: (p / 512 - 0.5) * 2 * hw
    bpy.ops.mesh.primitive_cube_add(size=1, location=((s(x0) + s(x1)) / 2, -(s(y0) + s(y1)) / 2, -d))
    o = bpy.context.object; o.scale = (s(x1) - s(x0), s(y1) - s(y0), 0.01); o.parent = win
pad, gap, pw, ph = 40, 24, (512 - 80 - 48) / 3, (512 - 80 - 72) / 4
for x0, x1 in [(-400, pad), (512 - pad, 912)]: bar(x0, -400, x1, 912)
for y0, y1 in [(-400, pad), (512 - pad, 912)]: bar(pad, y0, 512 - pad, y1)
for i in (1, 2): x = pad + i * pw + (i - 1) * gap; bar(x, pad, x + gap, 512 - pad)
for i in (1, 2, 3): yy = pad + i * ph + (i - 1) * gap; bar(pad, yy, 512 - pad, yy + gap)

# World: the HDRI (scene.environment) plus scene.ts's hemisphere light, as radiance (irradiance/pi).
w = sc.world = bpy.data.worlds.new('room'); w.use_nodes = True; nt = w.node_tree; N = nt.nodes.new
env = N('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(bpy.path.abspath('//../public/env/fireplace_1k.hdr'))
tc, sep, mr, mix = N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeMapRange'), N('ShaderNodeMix')
mix.data_type = 'RGBA'; mr.inputs['From Min'].default_value = -1
mix.inputs[6].default_value = (*[c * 0.16 for c in lin('#1a0f08')], 1); mix.inputs[7].default_value = (*[c * 0.16 for c in lin('#ffe6c6')], 1)
add = N('ShaderNodeMix'); add.data_type = 'RGBA'; add.blend_type = 'ADD'; add.inputs[0].default_value = 1
links = nt.links.new
links(tc.outputs['Generated'], sep.inputs[0]); links(sep.outputs['Z'], mr.inputs['Value']); links(mr.outputs['Result'], mix.inputs[0])
links(env.outputs['Color'], add.inputs[6]); links(mix.outputs[2], add.inputs[7]); links(add.outputs[2], nt.nodes['Background'].inputs['Color'])

sc.render.engine = 'CYCLES'; sc.cycles.samples = 1024
prefs = bpy.context.preferences.addons['cycles'].preferences
try: prefs.compute_device_type = 'METAL'; prefs.get_devices(); [setattr(dv, 'use', True) for dv in prefs.devices]; sc.cycles.device = 'GPU'
except Exception: sc.cycles.device = 'CPU'

def bake(o, name):
    w_, h_ = round(o.dimensions.x * PX), round(o.dimensions.y * PX)
    img = bpy.data.images.new(name, w_, h_, float_buffer=True)
    m = o.data.materials[0]; tn = m.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; m.node_tree.nodes.active = tn
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8)
    px = np.array(img.pixels[:]).reshape(h_, w_, 4)
    # ponytail: 3x3 box blur instead of a denoiser; light here is smooth apart from the window bars, which stay soft.
    pad_ = np.pad(px[..., :3], ((1, 1), (1, 1), (0, 0)), mode='edge')
    rgb = sum(pad_[i:i + h_, j:j + w_] for i in range(3) for j in range(3)) / 9
    print(name, 'irradiance/pi p50 %.3f p99.9 %.3f max %.3f, clipped %.4f%%' % (np.percentile(rgb, 50), np.percentile(rgb, 99.9), rgb.max(), (rgb > K).mean() * 100))
    v = np.clip(rgb / K, 0, 1); v = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
    out = bpy.data.images.new(name + '_out', w_, h_); out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(np.concatenate([v, np.ones((h_, w_, 1))], axis=2).astype(np.float32).ravel())
    out.file_format = 'WEBP'; out.filepath_raw = bpy.path.abspath(f'//../public/set/{name}.webp'); out.save(quality=90)

bake(desk, 'desk_lm'); bake(leather, 'leather_lm')
