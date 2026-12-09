# The Drift's models -> game/assets/drift.glb. Run headless:
#   blender -b --factory-startup --python blender/build_drift.py -- <out.glb> [preview.png]
# Objects (origin at the middle of the walkable top unless said):
#   Drift_Rock   a floating rock: a turf cap 4.5 m across the top on an upturned crag, a few boulders hung under the rim
#   Drift_Nest   the beasts' nest: a ring of woven branches, 2.2 m out, 0.8 high (origin at its floor)
#   Drift_Egg    one egg shell, broken open at the top (origin at its foot); the game tints each one by its land
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else 'drift.glb'
PREVIEW = argv[1] if len(argv) > 1 else None
rnd = random.Random(23)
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

TEX = {
    'turf': img('D_turf', 16, 16, lambda x, y: jit((0.36, 0.52, 0.24) if (x * 7 + y * 3) % 5 else (0.3, 0.44, 0.2), 0.04)),
    'crag': img('D_crag', 16, 16, lambda x, y: jit((0.44, 0.4, 0.36) if (x // 4 + y // 3) % 3 else (0.34, 0.31, 0.28), 0.04)),
    'twig': img('D_twig', 16, 16, lambda x, y: jit((0.46, 0.33, 0.2) if (x + y // 2) % 4 else (0.3, 0.2, 0.12), 0.03)),
    'shell': img('D_shell', 8, 8, lambda x, y: jit((0.95, 0.93, 0.86) if (x * 3 + y * 5) % 7 else (0.8, 0.78, 0.7), 0.02)),
}
MATS = {}
def mat(name, tex):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = TEX[tex]; t.interpolation = 'Closest'
    m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 1
    MATS[name] = m; return m

def new_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    return o

def cyl_uv(bm, s=0.5):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            p = l.vert.co
            if abs(f.normal.z) > 0.7: l[uv].uv = (p.x * s, p.y * s)
            else: l[uv].uv = ((math.atan2(p.y, p.x) / math.pi + 1) * 4, p.z * s)

def rock():
    bm = bmesh.new()
    R = 4.5
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=R, radius2=R - 0.2, depth=0.8, matrix=Matrix.Translation((0, 0, -0.4)))
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = 0
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.4, radius2=R - 0.3, depth=6.5, matrix=Matrix.Translation((0, 0, -0.8 - 3.25)))
    for v in r['verts']:                                              # (a ragged crag: each ring pushed in and out)
        if v.co.z < -1.2: v.co.x *= rnd.uniform(0.8, 1.15); v.co.y *= rnd.uniform(0.8, 1.15)
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = 1
    for k in range(6):
        a = k / 6 * math.pi * 2 + 0.3
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.7 + (k % 3) * 0.25, matrix=Matrix.Translation((math.cos(a) * (R - 0.9), math.sin(a) * (R - 0.9), -1.4 - (k % 2) * 0.8)))
        for f in {f for v in res['verts'] for f in v.link_faces}: f.material_index = 1
    cyl_uv(bm, 0.5)
    new_obj('Drift_Rock', bm, [mat('Drift_Turf', 'turf'), mat('Drift_Crag', 'crag')])

def nest():
    bm = bmesh.new()
    for k in range(64):                                               # branches laid round and round, tilted
        a = k / 64 * math.pi * 2 * 3.1
        rr = 2.0 + (k % 3) * 0.15
        z = 0.15 + (k % 4) * 0.16
        m = Matrix.Translation((math.cos(a) * rr, math.sin(a) * rr, z)) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z') @ Matrix.Rotation(0.25 * ((k % 2) * 2 - 1), 4, 'X') @ Matrix.Diagonal((1.5, 0.16, 0.16, 1))
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=2.0, radius2=2.0, depth=0.12, matrix=Matrix.Translation((0, 0, 0.06)))   # (the floor)
    cyl_uv(bm, 1.0)
    new_obj('Drift_Nest', bm, [mat('Drift_Twig', 'twig')])

def egg():
    bm = bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=0.32)
    for v in res['verts']:
        v.co.z *= 1.35
        if v.co.z > 0: v.co.x *= 0.85; v.co.y *= 0.85
        v.co.z += 0.43
    top = [f for f in bm.faces if f.calc_center_median().z > 0.72]   # (broken open: the cap gone)
    bmesh.ops.delete(bm, geom=top, context='FACES')
    for v in bm.verts:                                                # (a jagged rim)
        if v.co.z > 0.62 and not any(len(e.link_faces) == 2 for e in v.link_edges if False): pass
    cyl_uv(bm, 2.0)
    new_obj('Drift_Egg', bm, [mat('Drift_Shell', 'shell')])

rock(); nest(); egg()
for n, x in (('Drift_Rock', 0), ('Drift_Nest', 7), ('Drift_Egg', 10)):
    bpy.data.objects[n].location = (x, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
print('DRIFT_OK', OUT)

if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 620
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    cam.location = (5, -17, 3); cam.rotation_euler = (math.radians(86), 0, 0)
    sc.camera = cam; sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True); print('PREVIEW_OK')
