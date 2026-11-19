"""The lantern ghost (one model, three sisters by colour in the game), built like the hero:
tattered lathe cloak, a hood with a dark face and glowing eyes, flared sleeves, bony hands and a
hanging lantern. Rigid named parts: Ghost_Body, Ghost_Hood, Ghost_ArmL, Ghost_ArmR, Ghost_Lantern,
Ghost_Flame. Exports game/assets/ghost.glb.

Run inside Blender (Blender MCP exec) or: blender -b --python build_ghost.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
FOLK = os.path.join(ROOT, "build_folk.py")
NS = {"__file__": FOLK, "__name__": "helpers"}
exec(compile(open(FOLK, encoding="utf-8").read().split("# ---------------------------------------------------------------- the five")[0], FOLK, "exec"), NS)
pmat, plain = NS["pmat"], NS["plain"]
H = NS["NS"]
lathe, sphere, tube, prism, box, frame, withmat, combine, xf, mk = (H[k] for k in ("lathe", "sphere", "tube", "prism", "box", "frame", "withmat", "combine", "xf", "mk"))
save_tex, base, mulf, nz = (H[k] for k in ("save_tex", "base", "mulf", "nz"))
GLB = os.path.join(ROOT, "game", "assets", "ghost.glb")
rng = np.random.default_rng(13)


def rag_tex():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.92, 0.9, 0.95))
    f = 0.85 + 0.2 * nz(32, 32)
    f = np.where(xx % 5 == 0, f * 0.8, f)
    f = np.where((yy + xx // 3) % 9 == 0, f * 0.75, f)
    return save_tex("ghost_rag", mulf(a, f))


def make_all():
    coll = bpy.data.collections.get("Ghost")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for d in list(bpy.data.meshes):
            if d.users == 0 and d.name.startswith("Ghost_"):
                bpy.data.meshes.remove(d)
    else:
        coll = bpy.data.collections.new("Ghost")
        bpy.context.scene.collection.children.link(coll)
    M = {"cloak": pmat("Ghost Cloak", (0.92, 0.9, 0.95), rag_tex()), "void": pmat("Ghost Void", (0.02, 0.0, 0.03)),
         "eye": pmat("Ghost Eye", (1.0, 0.95, 0.6), emit=2.0), "bone": pmat("Ghost Bone", (0.88, 0.86, 0.8)),
         "iron": pmat("Ghost Iron", (0.25, 0.22, 0.26), plain("ghost_iron", (0.25, 0.22, 0.26), 0.2)), "flame": pmat("Ghost Flame", (1.0, 0.8, 0.4), emit=2.5)}
    root = bpy.data.objects.new("Ghost", None)
    coll.objects.link(root)

    def part(name, g, mats, parent, pivot=(0, 0, 0), smooth=True):
        pv = Vector(pivot)
        g = ([tuple(Vector(v) - pv) for v in g[0]], g[1], g[2], g[3])
        ob = mk(name, g, mats, coll, smooth=smooth, snap=False)
        ob.location = pv
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob

    def empty(name, at, parent):
        ob = bpy.data.objects.new(name, None)
        coll.objects.link(ob)
        ob.location = at
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob

    # cloak: a bell of rags with tatters hanging off the hem (the body pivots at its middle)
    body = empty("Ghost_Body", (0, 0, 0.9), root)
    bell = lathe([(0.58, 0.18), (0.55, 0.45), (0.48, 0.85), (0.4, 1.15), (0.3, 1.42), (0.16, 1.58)], 10, sy=0.9, caps=(False, False), u_rep=3)
    tatters = []
    for i in range(10):
        a = (i + 0.5) / 10 * 2 * math.pi + rng.uniform(-0.1, 0.1)
        r0 = 0.56
        top = (math.cos(a) * r0, math.sin(a) * r0 * 0.9, 0.24)
        tip = (math.cos(a) * (r0 + 0.08), math.sin(a) * (r0 + 0.08) * 0.9, -0.2 - rng.uniform(0, 0.25))
        tatters.append(tube([top, tip], [0.13, 0.0], 4))
    part("Ghost_Cloak", combine(withmat(bell, 0), withmat(combine(*tatters), 0)), [M["cloak"]], body, pivot=(0, 0, 0.9))
    # hood: open at the front, a black void inside, two burning eyes and a jagged grin
    hood_c = Vector((0, 0, 1.78))
    hp = empty("Ghost_Hood", hood_c, body)
    hood = lathe([(0.3, 1.5), (0.34, 1.72), (0.29, 1.95), (0.14, 2.1), (0.02, 2.16)], 9, arc=(math.radians(-30), math.radians(210)), caps=(False, False), u_rep=2)
    peak = tube([(0, 0.05, 2.1), (0, 0.22, 2.2), (0, 0.38, 2.12)], [0.08, 0.05, 0.0], 5)
    void = sphere((0, -0.02, 1.76), 0.25, sides=8, rings=5, zs=1.1)
    eyes = [sphere((s * 0.09, -0.24, 1.8), 0.045, sides=5, rings=3, zs=1.4) for s in (1, -1)]
    grin = prism([(-0.1, 0), (-0.06, -0.03), (-0.03, 0), (0, -0.035), (0.03, 0), (0.06, -0.03), (0.1, 0), (0.0, 0.02)], 0.01,
                 frame((0, -0.245, 1.66), (1, 0, 0), (0, 0, 1), (0, -1, 0)))
    part("Ghost_HoodMesh", combine(withmat(hood, 0), withmat(peak, 0), withmat(void, 1), withmat(combine(*eyes), 2), withmat(grin, 2)),
         [M["cloak"], M["void"], M["eye"]], hp, pivot=tuple(hood_c))
    # arms: flared sleeves and bony hands; the right one carries the lantern
    for s, nm in ((1, "Ghost_ArmL"), (-1, "Ghost_ArmR")):
        sh = Vector((s * 0.3, 0, 1.42))
        ap = empty(nm, sh, body)
        elbow, wrist = sh + Vector((s * 0.12, -0.12, -0.28)), sh + Vector((s * 0.16, -0.32, -0.5))
        sleeve = tube([sh, elbow, wrist], [0.09, 0.12, 0.17], 6, caps=(True, False))
        fingers = [tube([wrist + Vector((dx, 0, 0)), wrist + Vector((dx * 1.4, -0.06, -0.16))], [0.018, 0.008], 3) for dx in (-0.04, 0.0, 0.04)]
        hand = sphere(tuple(wrist + Vector((0, -0.02, -0.03))), 0.05, sides=5, rings=3)
        part(nm + "Mesh", combine(withmat(sleeve, 0), withmat(combine(hand, *fingers), 1)), [M["cloak"], M["bone"]], ap, pivot=tuple(sh))
        if s < 0:
            lp = wrist + Vector((0, -0.04, -0.14))
            lan = empty("Ghost_Lantern", lp, ap)
            c = lp + Vector((0, 0, -0.3))
            cage = [tube([c + Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.12)), c + Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, -0.12))], [0.012, 0.012], 3)
                    for a in np.linspace(0, 2 * math.pi, 6)[:5]]
            caps = [lathe([(0.13, c.z + 0.12), (0.06, c.z + 0.2), (0.0, c.z + 0.22)], 6, center=(c.x, c.y)), lathe([(0.0, c.z - 0.16), (0.13, c.z - 0.12)], 6, center=(c.x, c.y)),
                    tube([lp, c + Vector((0, 0, 0.22))], [0.01, 0.01], 3)]
            part("Ghost_LanternMesh", withmat(combine(*cage, *caps), 0), [M["iron"]], lan, pivot=tuple(lp))
            fl = empty("Ghost_Flame", c, lan)
            part("Ghost_FlameMesh", lathe([(0.0, c.z - 0.08), (0.07, c.z - 0.02), (0.0, c.z + 0.1)], 5, center=(c.x, c.y)), [M["flame"]], fl, pivot=tuple(c), smooth=False)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("ghost.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
