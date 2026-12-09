# The Windworn Vault's models -> game/assets/vault.glb. Run headless:
#   blender -b --factory-startup --python blender/build_vault.py -- <out.glb> [preview.png]
# Objects (origin at the foot unless said):
#   Vault_Gatehouse  the squat gatehouse that rises out of the ground at the Roost's stair (door facing -Y in Blender =
#                    +Z in the game), three little stone vanes on its roof, a wind glyph over the arch (glows)
#   Vault_Plank      a bridge plank, 2.4 x 1.3 m, iron-strapped (origin at its top's middle)
#   Vault_Coil       the Long Chain: a coil of gold links (glows: "Jewel")
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'vault.glb'
PREVIEW = argv[1] if len(argv) > 1 else None
rnd = random.Random(11)
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)

def img(name, w, h, fn):
    im = bpy.data.images.new(name, w, h, alpha=False)
    px = []
    for y in range(h):
        for x in range(w):
            r, g, b = fn(x, y); px += [max(0, min(1, r)), max(0, min(1, g)), max(0, min(1, b)), 1.0]
    im.pixels = px; im.pack()
    return im

def jit(c, a=0.05):
    j = rnd.uniform(-a, a); return tuple(v + j for v in c)

def bricks(x, y, base, mortar, bw=16, bh=8):
    row = y // bh; off = (bw // 2) * (row % 2)
    if y % bh == 0 or (x + off) % bw == 0: return jit(mortar, 0.03)
    k = (row * 7 + (x + off) // bw * 13) % 5
    return jit(tuple(v * (0.88 + k * 0.05) for v in base), 0.04)

TEX = {
    'stone': img('V_stone', 32, 32, lambda x, y: bricks(x, y, (0.46, 0.47, 0.5), (0.26, 0.26, 0.3))),
    'roof': img('V_roof', 16, 16, lambda x, y: jit((0.3, 0.36, 0.44) if y % 4 else (0.2, 0.24, 0.3), 0.03)),
    'wood': img('V_wood', 16, 16, lambda x, y: jit((0.5, 0.34, 0.2) if x % 6 else (0.36, 0.24, 0.13), 0.03)),
    'iron': img('V_iron', 8, 8, lambda x, y: jit((0.3, 0.3, 0.33), 0.03)),
}
MATS = {}
def mat(name, tex=None, color=(1, 1, 1)):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = TEX[tex]; t.interpolation = 'Closest'
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 1
    MATS[name] = m; return m

def new_obj(name, bm, mats, parent=None):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    if parent: o.parent = parent
    return o

def box_uv(bm, s=0.5):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        ax = max(range(3), key=lambda i: abs(f.normal[i]))
        for l in f.loops:
            p = l.vert.co; u, v = [(p.y, p.z), (p.x, p.z), (p.x, p.y)][ax]; l[uv].uv = (u * s, v * s)

def cube(bm, c, s, mi=0, rot=0.0):
    m = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Diagonal((*s, 1))
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = mi

def prism(bm, c, w, d, h, mi):
    """a gable roof: w across (x), d deep (y), h high, ridge along y"""
    x, y, z = c
    vs = [bm.verts.new(p) for p in [(x - w / 2, y - d / 2, z), (x + w / 2, y - d / 2, z), (x, y - d / 2, z + h), (x - w / 2, y + d / 2, z), (x + w / 2, y + d / 2, z), (x, y + d / 2, z + h)]]
    for f in [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (3, 0, 2, 5)]:
        bm.faces.new([vs[i] for i in f]).material_index = mi

# ---------------------------------------------------------------- the gatehouse (5 m wide, 4 deep, door 1.8 x 2.6)
def gatehouse():
    bm = bmesh.new()
    W, D, H = 5.0, 4.0, 3.6
    cube(bm, (0, 0, -0.6), (W + 0.6, D + 0.6, 1.2), 0)               # the footing (buried a little)
    cube(bm, (-(W / 2 - 0.8), 0, H / 2), (1.6, D, H), 0)              # the two piers either side of the door
    cube(bm, ((W / 2 - 0.8), 0, H / 2), (1.6, D, H), 0)
    cube(bm, (0, 0.6, H / 2), (W, D - 1.2, H), 0)                     # the back block (the doorway is 1.2 deep in front)
    cube(bm, (0, 0, H - 0.35), (W, D, 0.7), 0)                        # the lintel course over the door
    cube(bm, (0, 0, H + 0.12), (W + 0.4, D + 0.4, 0.24), 1)           # the eave
    prism(bm, (0, 0, H + 0.24), W + 0.2, D + 0.2, 1.4, 1)            # the roof
    for i, x in enumerate((-1.6, 0, 1.6)):                            # three little stone vanes on the ridge
        cube(bm, (x, 0, H + 1.4 + 0.45), (0.12, 0.7, 0.9), 0, rot=0.6 * (i - 1))
    box_uv(bm, 0.5)
    o = new_obj('Vault_Gatehouse', bm, [mat('Vault_Stone', 'stone'), mat('Vault_Roof', 'roof')])
    d = bmesh.new()                                                   # the dark doorway, set back in the arch
    cube(d, (0, -D / 2 + 0.57, 1.3), (1.8, 0.04, 2.6), 0)   # (on the back block's face, 0.6 into the arch)
    new_obj('Vault_Door', d, [mat('Vault_Dark', color=(0.02, 0.02, 0.03))], o)
    g = bmesh.new()                                                   # the wind glyph on the lintel (three swirls)
    for k in range(3):
        cx = (k - 1) * 0.9
        for j in range(8):
            a0, a1 = j / 8 * 4.5, (j + 1) / 8 * 4.5
            r0, r1 = 0.08 + j * 0.035, 0.08 + (j + 1) * 0.035
            p0 = Vector((cx + math.cos(a0) * r0, -D / 2 - 0.03, H - 0.35 + math.sin(a0) * r0))
            p1 = Vector((cx + math.cos(a1) * r1, -D / 2 - 0.03, H - 0.35 + math.sin(a1) * r1))
            n = Vector((0, 0, 0.04)) if abs(p1.x - p0.x) > abs(p1.z - p0.z) else Vector((0.04, 0, 0))
            vs = [g.verts.new(p0 + n), g.verts.new(p1 + n), g.verts.new(p1 - n), g.verts.new(p0 - n)]
            g.faces.new(vs)
    new_obj('Vault_Glyph', g, [mat('Vault_GlyphCrystal', color=(0.6, 0.95, 1.0))], o)
    return o

def plank():
    bm = bmesh.new()
    cube(bm, (0, 0, -0.12), (2.4, 1.3, 0.24), 0)
    for y in (-0.42, 0.42): cube(bm, (0, y, -0.1), (2.46, 0.12, 0.26), 1)
    box_uv(bm, 1.0)
    new_obj('Vault_Plank', bm, [mat('Vault_Wood', 'wood'), mat('Vault_Iron', 'iron')])

def coil():
    bm = bmesh.new()
    for i in range(22):                                               # links round a rising spiral
        t = i / 22 * math.pi * 4.4
        r = 0.32 - i * 0.004
        c = Vector((math.cos(t) * r, math.sin(t) * r, 0.08 + i * 0.022))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(c) @ Matrix.Rotation(t, 4, 'Z') @ Matrix.Rotation((i % 2) * math.pi / 2, 4, 'Y') @ Matrix.Diagonal((0.16, 0.05, 0.09, 1)))
    new_obj('Vault_Coil', bm, [mat('Vault_GoldJewel', color=(1.0, 0.78, 0.25))])

gatehouse(); plank(); coil()
for n, x in (('Vault_Gatehouse', 0), ('Vault_Plank', 5), ('Vault_Coil', 7)):
    bpy.data.objects[n].location = (x, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('VAULT_OK', OUT)

if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 620
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    cam.location = (3.5, -13, 4.5); cam.rotation_euler = (math.radians(80), 0, math.radians(8))
    sc.camera = cam; sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True); print('PREVIEW_OK')
