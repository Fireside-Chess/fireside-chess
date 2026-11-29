# Fireside Chess: the Study Set (draft 3) and board, built headless in Blender (Plan 3, docs/3d-assets-plan.md).
# Run from app/:  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/blender_set.py
# In:  assets-src/profiles.json (from src/profiles.js), assets-src/textures/*.jpg (scripts/fetch-textures.mjs)
# Out: assets-src/study-set.glb (uncompressed; scripts/pack-set.mjs compresses it into public/models/)
#
# Units: 1 board square = 1 Blender unit = 55 mm. Z is up here; the glTF exporter turns it into three.js Y-up.
# ponytail: detail is kept in geometry (decimated to the plan's triangle budgets) and AO is baked into vertex
# colours, instead of a high-to-low normal-map bake. Add the normal bake if close-ups show faceting.
import bpy, bmesh, json, math, random, os
from mathutils import Vector

ROOT = os.getcwd()
SRC = os.path.join(ROOT, 'assets-src')
TEX = os.path.join(SRC, 'textures')
P = json.load(open(os.path.join(SRC, 'profiles.json')))
S = 1 / 55
random.seed(7)
TRI_BUDGET = {'p': 4500, 'r': 7000, 'b': 9000, 'n': 9000, 'q': 12000, 'k': 12000}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- materials ----------
def img(name, color=True):
    im = bpy.data.images.load(os.path.join(TEX, name), check_existing=True)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    return im

def wood(name, tex, tint, coat=0.85, coat_rough=0.14, rough_mul=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(f'{tex}_diff.jpg')
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
    # Mix (RGBA) sockets share names, so use indices: 6 = A colour, 7 = B colour, output 2 = colour result.
    nt.links.new(t.outputs['Color'], mix.inputs[6]); mix.inputs[7].default_value = (*tint, 1)
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    r = nt.nodes.new('ShaderNodeTexImage'); r.image = img(f'{tex}_rough.jpg', False)
    nt.links.new(r.outputs['Color'], bsdf.inputs['Roughness'])
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(f'{tex}_nor_gl.jpg', False)
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
    nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Coat Weight'].default_value = coat; bsdf.inputs['Coat Roughness'].default_value = coat_rough
    return m

def plain(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    return m

srgb = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))  # hex to linear
MAT = {
    'w': wood('wood_light', 'white_maple_veneer', srgb('#f3d7a8')),         # lacquered maple, warm
    'b': wood('wood_dark', 'black_walnut_veneer_01', srgb('#2e241e')),      # ebonised walnut
    'sq_light': wood('square_light', 'white_maple_veneer', srgb('#e6b878'), coat=0.55, coat_rough=0.22),
    'sq_dark': wood('square_dark', 'american_walnut_veneer', srgb('#b0805c'), coat=0.55, coat_rough=0.22),
    'frame': wood('frame', 'natural_walnut_veneer', srgb('#7a5236'), coat=1.0, coat_rough=0.12),
    'brass': plain('brass', srgb('#c99a52'), 1.0, 0.3),
    'felt': plain('felt', srgb('#203a27'), 0.0, 1.0),
    'detail_w': plain('detail_light', srgb('#5a3a1e'), 0.0, 0.6),
    'detail_b': plain('detail_dark', srgb('#050201'), 0.0, 0.5),
}

# ---------- helpers ----------
def obj_from(bm, name, mat):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return o

def activate(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)

def apply_mods(o):
    activate(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def catmull(pts, n, closed=False):
    """Centripetal Catmull-Rom through pts, n samples (three.js CatmullRomCurve3 'centripetal')."""
    pts = [Vector((p[0], p[1], 0)) for p in pts]
    m = len(pts); segs = m if closed else m - 1; out = []
    for i in range(n if closed else n + 1):
        t = i / n * segs; k = min(int(t), segs - 1); u = t - k
        def at(j):
            if closed: return pts[j % m]
            if j < 0: return pts[0] * 2 - pts[1]
            if j >= m: return pts[-1] * 2 - pts[-2]
            return pts[j]
        p0, p1, p2, p3 = at(k - 1), at(k), at(k + 1), at(k + 2)
        d = lambda a, b: max((b - a).length ** 0.5, 1e-4)
        t0, t1 = 0, d(p0, p1); t2 = t1 + d(p1, p2); t3 = t2 + d(p2, p3)
        tt = t1 + (t2 - t1) * u
        A1 = p0 * ((t1 - tt) / (t1 - t0)) + p1 * ((tt - t0) / (t1 - t0))
        A2 = p1 * ((t2 - tt) / (t2 - t1)) + p2 * ((tt - t1) / (t2 - t1))
        A3 = p2 * ((t3 - tt) / (t3 - t2)) + p3 * ((tt - t2) / (t3 - t2))
        B1 = A1 * ((t2 - tt) / (t2 - t0)) + A2 * ((tt - t0) / (t2 - t0))
        B2 = A2 * ((t3 - tt) / (t3 - t1)) + A3 * ((tt - t1) / (t3 - t1))
        out.append(B1 * ((t2 - tt) / (t2 - t1)) + B2 * ((tt - t1) / (t2 - t1)))
    return [(v.x, v.y) for v in out]

def lathe(name, prof, mat, segs=96, phi0=0.0, phi=2 * math.pi, closed_ring=True):
    """Revolve (radius, height) points about Z. UVs: grain runs up the piece (height -> texture u, 1 tex = 1 m)."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
    rings, arc = [], [0.0]
    for a, b in zip(prof, prof[1:]): arc.append(arc[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    cols = segs if closed_ring and phi >= 2 * math.pi - 1e-6 else segs + 1
    for r, h in prof:
        rings.append([bm.verts.new((r * math.cos(phi0 + phi * j / segs), r * math.sin(phi0 + phi * j / segs), h)) for j in range(cols)])
    rref = max(r for r, _ in prof)
    for i in range(len(prof) - 1):
        for j in range(segs):
            j2 = (j + 1) % cols
            vs = [rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]]
            if len({v.index if v.index >= 0 else id(v) for v in vs}) < 3: continue
            try: f = bm.faces.new(vs)
            except ValueError: continue
            for loop, (ii, jj) in zip(f.loops, [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]):
                loop[uv].uv = (arc[ii] * 55 / 1000 * 2, jj / segs * phi * rref * 55 / 1000 * 2)  # 2: show grain a little larger
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if cols == segs + 1: bmesh.ops.holes_fill(bm, edges=bm.edges, sides=0)  # cap the ends of partial revolutions
    # Face outward. recalc_face_normals can flip open surfaces (the brass bands), which three.js then lights from behind.
    bm.normal_update()
    out = sum(f.normal.x * f.calc_center_median().x + f.normal.y * f.calc_center_median().y for f in bm.faces)
    if out < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return obj_from(bm, name, mat)

def sphere(r, loc, mat, scale=(1, 1, 1), name='ball'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=r)
    o = obj_from(bm, name, mat); o.location = loc; o.scale = scale
    return o

def shape_extrude(name, pts2d, depth, mat, bevel=0.0, bevel_segs=4):
    """2D outline in the XZ plane (x across, z up) extruded along Y, centred."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, -depth / 2, z)) for x, z in pts2d]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.y += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from(bm, name, mat)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = bevel_segs; b.limit_method = 'ANGLE'
        apply_mods(o)
    return o

def join(objs, name):
    activate(objs[0])
    for o in objs[1:]: o.select_set(True)
    bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o

def smooth_by_angle(o, deg=35):
    activate(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))

def tri_count(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def decimate_to(o, target):
    t = tri_count(o)
    if t > target:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = target / t; d.use_collapse_triangulate = True
        apply_mods(o)

# ---------- pieces ----------
def build_piece(t, color):
    D = P[t]; sr, k = D['sr'], D['k']
    R = lambda x: x * sr * S
    Y = lambda h: (h * sr if h <= 8 else 8 * sr + (h - 8) * k) * S
    wood_m, det = MAT[color], MAT['detail_' + color]
    raw = [(x * sr, (h * sr if h <= 8 else 8 * sr + (h - 8) * k)) for x, h in D['profile']]
    prof = [(0.0, 0.0)] + [(max(0.0, x) * S, h * S) for x, h in catmull(raw[1:], len(raw) * 6)]
    prof[-1] = (0.0, prof[-1][1])
    parts = [lathe(f'{t}_body', prof, wood_m, segs=128 if D['flutes'] else 96)]
    if D['flutes']:  # carve vertical flutes into the crown
        f0, f1, n = D['flutes']; lo, hi = Y(f0), Y(f1)
        for v in parts[0].data.vertices:
            z = v.co.z
            if z < lo or z > hi or math.hypot(v.co.x, v.co.y) < 1e-6: continue
            edge = min(1, (z - lo) / (hi - lo) * 6, (hi - z) / (hi - lo) * 6)
            dd = 1 - 0.07 * edge * (0.5 + 0.5 * math.cos(n * math.atan2(v.co.x, v.co.y))) ** 2
            v.co.x *= dd; v.co.y *= dd
    fr = R(D['base0'] / 2) * 0.97
    parts.append(lathe(f'{t}_felt', [(0, -0.6 * S), (fr, -0.6 * S), (fr, 0.0), (0, 0.0)], MAT['felt'], segs=64))
    if D['brass']:
        y0, y1 = D['brass']
        pts = [(x + 0.25, y) for x, y in D['profile'] if y0 - 0.6 <= y <= y1 + 0.6]
        band = [(pts[0][0] - 1, y0)] + pts + [(pts[-1][0] - 1, y1)]
        parts.append(lathe(f'{t}_brass', [(R(x), Y(y)) for x, y in band], MAT['brass'], segs=96))
    top = D['top']
    if top == 'ball': parts.append(sphere(R(5.6), (0, 0, Y(30.4)), wood_m))
    if top == 'finial':
        parts.append(sphere(R(1.9), (0, 0, Y(54.4)), wood_m, (1, 1, 1.3)))
        parts.append(sphere(R(2.2), (0, 0, Y(53.2)), wood_m, (1, 1, 0.45)))
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        slit = obj_from(bm, 'slit', det); slit.scale = (R(1.1), R(17), Y(51) - Y(44))
        slit.location = (R(2.6), 0, (Y(40.5) + Y(47.5)) / 2); slit.rotation_euler = (0, 0.6, 0)
        parts.append(slit)
    if top == 'cross':
        for i in range(8):
            a = i / 8 * math.tau + math.pi / 8
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
            c = obj_from(bm, 'stud', wood_m); c.scale = (R(2.6), R(2.2), Y(62) - Y(60.2))
            activate(c); bpy.ops.object.transform_apply(scale=True)
            bv = c.modifiers.new('b', 'BEVEL'); bv.width = R(0.5); bv.segments = 2
            c.location = (math.sin(a) * R(10.1), -math.cos(a) * R(10.1), (Y(60.2) + Y(62)) / 2); c.rotation_euler = (0, 0, a)
            parts.append(c)
        pts = [(-0.9, 65), (-0.9, 67.6), (-3.4, 67.0), (-3.4, 70.4), (-0.9, 69.8), (-1.4, 72.6), (1.4, 72.6), (0.9, 69.8), (3.4, 70.4), (3.4, 67.0), (0.9, 67.6), (0.9, 65)]
        parts.append(shape_extrude('cross', [(R(x), Y(y)) for x, y in pts], R(1.4) + 2 * R(0.4), wood_m, bevel=R(0.4)))
        parts.append(sphere(R(1.5), (0, 0, Y(64.9)), MAT['brass']))
    if top == 'coronet':
        for i in range(8):
            a = i / 8 * math.tau
            bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=R(1.7), radius2=0, depth=Y(60.6) - Y(56.6))
            c = obj_from(bm, 'point', wood_m)
            c.location = (math.sin(a) * R(10.2), -math.cos(a) * R(10.2), (Y(56.6) + Y(60.6)) / 2)
            c.rotation_euler = (math.cos(a) * 0.18, math.sin(a) * 0.18, 0)
            parts.append(c)
            parts.append(sphere(R(0.95), (math.sin(a) * R(10.6), -math.cos(a) * R(10.6), Y(60.9)), wood_m))
        parts.append(sphere(R(2.4), (0, 0, Y(62.6)), wood_m))
        parts.append(sphere(R(1.4), (0, 0, Y(61.2)), wood_m, (1, 1, 0.6)))
    if top == 'crenels':
        for i in range(6):
            blk = [(R(x), Y(y)) for x, y in [(8.2, 40), (10.5, 40), (10.5, 44), (8.2, 44), (8.2, 40)]]
            parts.append(lathe('crenel', blk, wood_m, segs=12, phi0=i * math.pi / 3 + 0.2, phi=math.pi / 3 - 0.4, closed_ring=False))
    if top == 'head': parts += knight_head(R, Y, wood_m, det)
    for o in parts:  # cap any open crenel ends etc. by filling holes
        activate(o); apply_mods(o)
    o = join(parts, f'piece_{color}_{t}')
    decimate_to(o, TRI_BUDGET[t])
    smooth_by_angle(o, 40)
    return o

def knight_head(R, Y, wood_m, det):
    """Scripted 'sculpt': the side silhouette, thickened, voxel-remeshed and smoothed into rounded carved forms,
    then tapered: a narrow muzzle and a thick neck, with a ridged mane and set-in eyes."""
    sil = catmull([(R(x), Y(y)) for x, y in P['knight']], 96, closed=True)
    head = shape_extrude('head', sil, R(8) + 2 * R(3), wood_m, bevel=R(2.2), bevel_segs=6)
    head.location.x = -R(2.2)
    ribs = []
    for i in range(7):
        tt = i / 6
        ribs.append(sphere(R(1.5), (R(-8.0 + tt * 7.2 - 2.0), 0, Y(16 + tt * 31)), wood_m, (1.2, 2.6, 0.8)))
    o = join([head] + ribs, 'knight_head')
    activate(o); bpy.ops.object.transform_apply(location=True, scale=True)
    rm = o.modifiers.new('remesh', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = R(0.45)
    sm = o.modifiers.new('smooth', 'LAPLACIANSMOOTH'); sm.lambda_factor = 0.6; sm.iterations = 6
    apply_mods(o)
    xs = [v.co.x for v in o.data.vertices]; x0, x1 = min(xs), max(xs)
    zs = [v.co.z for v in o.data.vertices]; z0, z1 = min(zs), max(zs)
    for v in o.data.vertices:  # taper: muzzle (front) narrower, ears and forelock slimmer, neck full
        fx = (v.co.x - x0) / (x1 - x0); fz = (v.co.z - z0) / (z1 - z0)
        s = 1 - 0.35 * max(0, fx - 0.45) / 0.55 - 0.2 * max(0, fz - 0.8) / 0.2
        v.co.y *= max(0.5, s)
    # uv: grain up the head, side projection
    me = o.data
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    uvl = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl[li].uv = (co.z * 55 / 1000 * 2, (co.x + co.y) * 55 / 1000 * 2)
    eyes = [sphere(R(1.2), (R(3), sd * R(6.0), Y(38.6)), det, (1.4, 0.5, 1.0), 'eye') for sd in (1, -1)]
    return [o] + eyes

# ---------- board ----------
def box_uv(o, scale=55 / 1000, offset=(0, 0), rot=False):
    me = o.data
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    uvl = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        for li in poly.loop_indices:
            co = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            a, b = (co.x, co.y) if abs(n.z) > 0.5 else (co.x, co.z) if abs(n.y) > 0.5 else (co.y, co.z)
            if rot: a, b = b, a
            uvl[li].uv = (a * scale + offset[0], b * scale + offset[1])

def build_board():
    light, dark = [], []
    for r in range(8):
        for f in range(8):
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
            sq = obj_from(bm, 'sq', MAT['sq_light' if (r + f) % 2 else 'sq_dark'])
            sq.scale = (0.992, 0.992, 0.04); sq.location = (f - 3.5, r - 3.5, 0.02)  # Blender +Y = three -Z: rank 1 at -Y? see note
            activate(sq); bpy.ops.object.transform_apply(location=True, scale=True)
            bv = sq.modifiers.new('b', 'BEVEL'); bv.width = 0.008; bv.segments = 3
            apply_mods(sq)
            box_uv(sq, offset=(random.random() * 0.5, random.random() * 0.5), rot=(r + f) % 2 == 0)
            ((light if (r + f) % 2 else dark)).append(sq)
    sql, sqd = join(light, 'board_squares_light'), join(dark, 'board_squares_dark')
    # Frame: a box with a moulded (rounded) outer top edge, sitting under the squares.
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    fr = obj_from(bm, 'board_frame', MAT['frame']); fr.scale = (9.5, 9.5, 0.44); fr.location = (0, 0, -0.22)
    activate(fr); bpy.ops.object.transform_apply(location=True, scale=True)
    for poly in fr.data.polygons: poly.use_smooth = True
    # Harden normals: a rounded moulding while the big flat top stays flat (no smeared lamp highlight).
    bv = fr.modifiers.new('b', 'BEVEL'); bv.width = 0.09; bv.segments = 5; bv.profile = 0.6; bv.harden_normals = True
    apply_mods(fr); box_uv(fr)
    inlay = []
    for x, y, w, d in [(0, 4.09, 8.24, 0.06), (0, -4.09, 8.24, 0.06), (4.09, 0, 0.06, 8.24), (-4.09, 0, 0.06, 8.24)]:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        b = obj_from(bm, 'inlay', MAT['brass']); b.scale = (w, d, 0.03); b.location = (x, y, 0.006)
        activate(b); bpy.ops.object.transform_apply(location=True, scale=True); inlay.append(b)
    il = join(inlay, 'board_inlay')
    # Squares stay flat-shaded: smoothing their micro-bevels domes each top and puts a lamp highlight on every square.
    smooth_by_angle(il, 30)
    return [sql, sqd, fr, il]

# ---------- AO bake into vertex colours ----------
def bake_ao(objs):
    scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 96
    if not scene.world: scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = 0.07  # about 4 mm: crevices, not whole grooves
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=20)
    ground = obj_from(bm, 'ground', MAT['felt'])
    for o in objs:
        others = [x for x in scene.objects if x not in (o, ground)]
        saved = [(x.location.copy()) for x in others]
        for x in others: x.location.z += 1000  # bake each piece alone, standing on the ground
        ca = o.data.color_attributes.new('AO', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = ca
        activate(o); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        for c in ca.data:  # lift the floor: deep grooves read as shadowed wood, never black
            v = 0.4 + 0.6 * c.color[0]; c.color = (v, v, v, 1)
        for x, s in zip(others, saved): x.location = s
    bpy.data.objects.remove(ground)

# ---------- go ----------
pieces = []
for t in ['p', 'r', 'n', 'b', 'q', 'k']:
    for c in ['w', 'b']:
        o = build_piece(t, c); pieces.append(o)
        print(o.name, tri_count(o), 'tris')
for i, o in enumerate(pieces): o.location = ((i % 6) * 1.0 - 2.5, (i // 6) * 1.2 - 6, 0)
bake_ao(pieces)
for o in pieces: o.location = (0, 0, 0)
board = build_board()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, 'study-set.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(SRC, 'study-set.glb'), export_format='GLB',
                          export_vertex_color='ACTIVE', export_apply=True, export_yup=True)
print('exported', [o.name for o in pieces + board])
