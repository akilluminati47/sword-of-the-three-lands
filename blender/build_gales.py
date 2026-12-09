# The Gale Spires' models -> game/assets/gales.glb. Run headless:
#   blender -b --factory-startup --python blender/build_gales.py -- <out.glb> [preview.png]
# Objects (each a root named Gale_*, origin at its foot unless said):
#   Gale_Stone   the hammer-stone: a slab, a peg with a wind glyph, six standing stones round it
#   Gale_Spire   the wind spire, 16 m, octagonal, banded, wind slits, a crenellated top
#   Gale_Vane    its bronze fan (origin at the hub; spun in the game)
#   Gale_Isle    a sky island: turf top (origin at the turf), crag underneath
#   Gale_Peg     a bronze-capped post for the hammer (origin at its foot)
#   Gale_Altar   a stone pedestal; Gale_Cage its bars (lifted off in the game)
#   Gale_Feather the prize (its material glows: "Crystal" in the name)
# Textures are tiny pixel images made here (nearest-filtered in the game: the PS1 look).
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'gales.glb'
PREVIEW = argv[1] if len(argv) > 1 else None
rnd = random.Random(7)

for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

# ---------------------------------------------------------------- textures
def img(name, w, h, fn):
    im = bpy.data.images.new(name, w, h, alpha=False)
    px = []
    for y in range(h):
        for x in range(w):
            r, g, b = fn(x, y)
            px += [max(0, min(1, r)), max(0, min(1, g)), max(0, min(1, b)), 1.0]
    im.pixels = px
    im.pack()
    return im

def jit(c, a=0.06):
    j = rnd.uniform(-a, a)
    return tuple(v + j for v in c)

def bricks(x, y, base=(0.52, 0.5, 0.46), mortar=(0.3, 0.28, 0.26), bw=16, bh=8, W=32):
    row = y // bh
    off = (bw // 2) * (row % 2)
    if y % bh == 0 or (x + off) % bw == 0: return jit(mortar, 0.03)
    seed = (row * 7 + (x + off) // bw * 13) % 5
    return jit(tuple(v * (0.9 + seed * 0.04) for v in base), 0.04)

TEX = {
    'stone': img('T_stone', 32, 32, lambda x, y: bricks(x, y)),
    'band': img('T_band', 16, 16, lambda x, y: jit((0.34, 0.42, 0.5) if (x + y) % 8 < 6 else (0.24, 0.3, 0.36), 0.03)),
    'turf': img('T_turf', 32, 32, lambda x, y: jit((0.33, 0.5, 0.24) if rnd.random() > 0.15 else (0.42, 0.58, 0.28), 0.05)),
    'crag': img('T_crag', 32, 32, lambda x, y: jit((0.42, 0.37, 0.32) if (x * 3 + y * 5) % 11 > 2 else (0.3, 0.26, 0.23), 0.05)),
    'bronze': img('T_bronze', 16, 16, lambda x, y: jit((0.72, 0.52, 0.24) if (x + 2 * y) % 7 else (0.5, 0.34, 0.14), 0.04)),
    'wood': img('T_wood', 16, 16, lambda x, y: jit((0.45, 0.3, 0.17) if x % 5 else (0.33, 0.21, 0.12), 0.03)),
}

MATS = {}
def mat(name, tex=None, color=(1, 1, 1)):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = TEX[tex]; t.interpolation = 'Closest'
        m.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = 1
    MATS[name] = m
    return m

M_STONE = lambda: mat('Gale_Stone', 'stone')
M_BAND = lambda: mat('Gale_Band', 'band')
M_TURF = lambda: mat('Gale_Turf', 'turf')
M_CRAG = lambda: mat('Gale_Crag', 'crag')
M_BRONZE = lambda: mat('Gale_Bronze', 'bronze')
M_WOOD = lambda: mat('Gale_Wood', 'wood')
M_SLIT = lambda: mat('Gale_Slit', color=(0.04, 0.05, 0.07))
M_GLYPH = lambda: mat('Gale_GlyphCrystal', color=(0.55, 0.95, 1.0))
M_FEATHER = lambda: mat('Gale_FeatherCrystal', color=(0.8, 1.0, 1.0))
M_QUILL = lambda: mat('Gale_Quill', color=(0.95, 0.85, 0.55))

# ---------------------------------------------------------------- mesh helpers
def new_obj(name, bm, parent=None, mats=()):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    if parent: o.parent = parent
    return o

def box_uv(bm, scale=0.5):
    """UVs by projection on each face's main axis: `scale` repeats per metre (the texture tiles in world size)"""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            u, v = [(p.y, p.z), (p.x, p.z), (p.x, p.y)][ax]
            l[uv].uv = (u * scale, v * scale)

def cyl_uv(bm, scale=0.5, top_scale=0.5):
    """UVs round a column: u along the circumference, v up (tops/bottoms projected flat)"""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        flat = abs(f.normal.z) > 0.7
        cx = sum((l.vert.co.x for l in f.loops)) / len(f.loops)
        cy = sum((l.vert.co.y for l in f.loops)) / len(f.loops)
        ac = math.atan2(cy, cx)
        for l in f.loops:
            p = l.vert.co
            if flat: l[uv].uv = (p.x * top_scale, p.y * top_scale); continue
            a = math.atan2(p.y, p.x)
            if a - ac > math.pi: a -= 2 * math.pi
            if ac - a > math.pi: a += 2 * math.pi
            r = math.hypot(p.x, p.y)
            l[uv].uv = (a * max(r, 0.3) * scale, p.z * scale)

def frustum(bm, r0, r1, z0, z1, seg, mi=0, cap=True, mat_cap=None):
    """a tapered column of `seg` sides from z0 (radius r0) to z1 (radius r1)"""
    lo = [bm.verts.new((math.cos(i / seg * 2 * math.pi) * r0, math.sin(i / seg * 2 * math.pi) * r0, z0)) for i in range(seg)]
    hi = [bm.verts.new((math.cos(i / seg * 2 * math.pi) * r1, math.sin(i / seg * 2 * math.pi) * r1, z1)) for i in range(seg)]
    for i in range(seg):
        f = bm.faces.new((lo[i], lo[(i + 1) % seg], hi[(i + 1) % seg], hi[i])); f.material_index = mi
    if cap:
        f = bm.faces.new(list(reversed(lo))); f.material_index = mi if mat_cap is None else mat_cap
        f = bm.faces.new(hi); f.material_index = mi if mat_cap is None else mat_cap
    return lo, hi

def cube(bm, c, s, mi=0, rot=0.0, tilt=0.0):
    m = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Diagonal((*s, 1))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    for f in {f for v in res['verts'] for f in v.link_faces}: f.material_index = mi

def finish(bm):
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

# The game is Y-up; Blender is Z-up and the glTF exporter turns +Z into +Y. Everything below is built Z-up.

# ---------------------------------------------------------------- Gale_Stone
def build_stone():
    bm = bmesh.new()
    frustum(bm, 3.3, 3.1, -0.3, 0.12, 12, 0)                     # the slab
    frustum(bm, 0.62, 0.55, 0.12, 0.95, 8, 0)                    # the peg
    frustum(bm, 0.55, 0.3, 0.95, 1.15, 8, 0)
    for i in range(6):                                           # the six stones
        a = i / 6 * 2 * math.pi + 0.3
        h = 1.0 + (i % 3) * 0.3
        cube(bm, (math.cos(a) * 2.6, math.sin(a) * 2.6, 0.1 + h / 2), (0.55, 0.4, h), 0, rot=a, tilt=rnd.uniform(-0.12, 0.12))
    finish(bm); box_uv(bm, 0.5)
    o = new_obj('Gale_Stone', bm, mats=[M_STONE()])
    # the wind glyph on the peg's top: a little emissive swirl
    g = bmesh.new()
    for k in range(3):
        a0 = k / 3 * 2 * math.pi
        pts = [(math.cos(a0 + t * 2.2) * (0.08 + t * 0.2), math.sin(a0 + t * 2.2) * (0.08 + t * 0.2)) for t in [i / 5 for i in range(6)]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = Vector((x1 - x0, y1 - y0, 0)); n = Vector((-d.y, d.x, 0)).normalized() * 0.035
            vs = [g.verts.new((x0 + n.x, y0 + n.y, 1.16)), g.verts.new((x1 + n.x, y1 + n.y, 1.16)), g.verts.new((x1 - n.x, y1 - n.y, 1.16)), g.verts.new((x0 - n.x, y0 - n.y, 1.16))]
            g.faces.new(vs)
    finish(g)
    new_obj('Gale_StoneGlyph', g, o, [M_GLYPH()])
    return o

# ---------------------------------------------------------------- Gale_Spire + Gale_Vane
def build_spire():
    bm = bmesh.new()
    H = 16.0
    frustum(bm, 2.3, 2.1, -1.0, 0.6, 8, 1)                         # the plinth (banded stone)
    frustum(bm, 2.0, 1.45, 0.6, H - 1.2, 8, 0, cap=False)           # the shaft
    for z in (4.5, 9.0):                                            # bands
        r = 2.0 - (2.0 - 1.45) * (z / (H - 1.2))
        frustum(bm, r + 0.12, r + 0.1, z - 0.25, z + 0.25, 8, 1)
    frustum(bm, 1.45, 2.2, H - 1.2, H - 0.4, 8, 1)                   # the corbel out to the top
    frustum(bm, 2.2, 2.2, H - 0.4, H, 8, 0)                         # the top's floor
    for i in range(8):                                              # crenels
        if i % 2: continue
        a = (i + 0.5) / 8 * 2 * math.pi
        cube(bm, (math.cos(a) * 2.0, math.sin(a) * 2.0, H + 0.35), (0.7, 0.35, 0.7), 0, rot=a + math.pi / 2)
    finish(bm); cyl_uv(bm, 0.5, 0.5)
    o = new_obj('Gale_Spire', bm, mats=[M_STONE(), M_BAND()])
    s = bmesh.new()                                                 # wind slits, a hair proud of the shaft
    for z in (2.6, 7.0, 11.4):
        for i in range(4):
            a = (i + (z > 5) * 0.5) / 4 * 2 * math.pi
            r = 2.0 - (2.0 - 1.45) * (z / (H - 1.2)) + 0.03
            cube(s, (math.cos(a) * r, math.sin(a) * r, z), (0.08, 0.42, 1.3), 0, rot=a)
    finish(s)
    new_obj('Gale_SpireSlits', s, o, [M_SLIT()])
    # the vane: four bronze blades on a hub (origin at the hub, the axis along +Z: it spins about the game's Y)
    v = bmesh.new()
    frustum(v, 0.35, 0.35, -0.3, 0.3, 8, 0)
    for i in range(4):
        a = i / 4 * 2 * math.pi
        cube(v, (math.cos(a) * 1.3, math.sin(a) * 1.3, 0), (2.2, 0.55, 0.06), 0, rot=a, tilt=0.35)
    frustum(v, 0.12, 0.12, -1.8, -0.3, 6, 1)                        # the mast down into the top
    finish(v); box_uv(v, 1.0)
    new_obj('Gale_Vane', v, mats=[M_BRONZE(), M_WOOD()])
    return o

# ---------------------------------------------------------------- Gale_Isle
def build_isle():
    bm = bmesh.new()
    seg, R = 14, 7.0
    rs = [R * (0.88 + rnd.random() * 0.18) for _ in range(seg)]
    top = [bm.verts.new((math.cos(i / seg * 2 * math.pi) * rs[i], math.sin(i / seg * 2 * math.pi) * rs[i], 0)) for i in range(seg)]
    lip = [bm.verts.new((math.cos(i / seg * 2 * math.pi) * rs[i] * 1.01, math.sin(i / seg * 2 * math.pi) * rs[i] * 1.01, -0.7)) for i in range(seg)]
    f = bm.faces.new(top); f.material_index = 0
    for i in range(seg):
        f = bm.faces.new((lip[i], lip[(i + 1) % seg], top[(i + 1) % seg], top[i])); f.material_index = 0
    # the crag: rings narrowing down to a point, jittered
    prev = lip
    for k, (fr, z) in enumerate([(0.86, -2.2), (0.62, -4.2), (0.36, -6.4), (0.14, -8.2)]):
        ring = [bm.verts.new((math.cos(i / seg * 2 * math.pi) * rs[i] * fr * rnd.uniform(0.85, 1.1), math.sin(i / seg * 2 * math.pi) * rs[i] * fr * rnd.uniform(0.85, 1.1), z + rnd.uniform(-0.4, 0.4))) for i in range(seg)]
        for i in range(seg):
            f = bm.faces.new((ring[i], ring[(i + 1) % seg], prev[(i + 1) % seg], prev[i])); f.material_index = 1
        prev = ring
    tip = bm.verts.new((0, 0, -9.6))
    for i in range(seg):
        f = bm.faces.new((prev[(i + 1) % seg], prev[i], tip)); f.material_index = 1
    finish(bm); box_uv(bm, 0.35)
    o = new_obj('Gale_Isle', bm, mats=[M_TURF(), M_CRAG()])
    r = bmesh.new()                                                 # a few boulders round the rim
    for i in range(5):
        a = i / 5 * 2 * math.pi + 0.4
        res = bmesh.ops.create_icosphere(r, subdivisions=1, radius=0.6 + (i % 2) * 0.3, matrix=Matrix.Translation((math.cos(a) * 5.6, math.sin(a) * 5.6, 0.15)))
    finish(r); box_uv(r, 0.5)
    new_obj('Gale_IsleRocks', r, o, [M_CRAG()])
    return o

# ---------------------------------------------------------------- Gale_Peg, Gale_Altar, Gale_Cage, Gale_Feather
def build_small():
    p = bmesh.new()
    frustum(p, 0.34, 0.34, 0, 0.75, 8, 1)
    frustum(p, 0.42, 0.42, 0.75, 0.95, 8, 0)
    finish(p); cyl_uv(p, 1.0, 1.0)
    new_obj('Gale_Peg', p, mats=[M_BRONZE(), M_WOOD()])
    a = bmesh.new()
    frustum(a, 0.8, 0.6, 0, 0.3, 8, 0)
    frustum(a, 0.5, 0.45, 0.3, 1.0, 8, 0)
    frustum(a, 0.45, 0.7, 1.0, 1.15, 8, 0)
    finish(a); cyl_uv(a, 0.6, 0.6)
    new_obj('Gale_Altar', a, mats=[M_STONE()])
    c = bmesh.new()
    for i in range(6):
        t = i / 6 * 2 * math.pi
        frustum(c, 0.05, 0.05, 1.15, 2.6, 4, 0, cap=True) if False else None
        cube(c, (math.cos(t) * 0.62, math.sin(t) * 0.62, 1.85), (0.09, 0.09, 1.4), 0, rot=t)
    frustum(c, 0.72, 0.4, 2.5, 2.75, 8, 0)
    finish(c); box_uv(c, 1.0)
    new_obj('Gale_Cage', c, mats=[M_BRONZE()])
    f = bmesh.new()                                                 # a feather: a vane of quads along a curved quill
    n = 7
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        def at(t): return Vector((0.05 * math.sin(t * 3.0), 0, t * 0.7))
        def w(t): return 0.16 * math.sin(math.pi * min(1, t * 1.15)) + 0.02
        p0, p1 = at(t0), at(t1)
        vs = [f.verts.new(p0 + Vector((-w(t0), 0, 0.02))), f.verts.new(p1 + Vector((-w(t1), 0, 0.02))), f.verts.new(p1 + Vector((w(t1), 0, -0.02))), f.verts.new(p0 + Vector((w(t0), 0, -0.02)))]
        f.faces.new(vs).material_index = 0
    finish(f)
    fo = new_obj('Gale_Feather', f, mats=[M_FEATHER()])
    q = bmesh.new()
    frustum(q, 0.02, 0.012, -0.15, 0.72, 4, 0)
    finish(q)
    new_obj('Gale_FeatherQuill', q, fo, [M_QUILL()])

build_stone(); build_spire(); build_isle(); build_small()

# spread out for the preview (the game resets each root's position)
lay = {'Gale_Stone': (-12, 0), 'Gale_Spire': (0, 0), 'Gale_Vane': (0, 0), 'Gale_Isle': (14, 0), 'Gale_Peg': (-6, -6), 'Gale_Altar': (-3, -6), 'Gale_Cage': (-3, -6), 'Gale_Feather': (0, -6)}
for n, (x, y) in lay.items():
    o = bpy.data.objects[n]; o.location = (x, y, 0)
bpy.data.objects['Gale_Vane'].location = (0, 0, 17.5)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT', export_image_format='AUTO')
print('GALES_OK', OUT, len(bpy.data.objects))

if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    bpy.context.collection.objects.link(cam)
    cam.location = (2, -38, 14)
    cam.rotation_euler = (math.radians(78), 0, 0)
    sc.camera = cam
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print('PREVIEW_OK', PREVIEW)
