"""Lord Gharn the goblin king, his dark horse, and his bow (+ arrow, quiver), built like the hero.
Gharn is a Person (build_folk.py) on a hero-layout skeleton, so he plays the hero's clips
(sword swings, hurts, the Ride set). The horse is rigid named parts (Body, Neck, Head, Leg0-3 with
Shin0-3, Tail) animated by goblin.js. Exports game/assets/gharn.glb.

Run inside Blender (Blender MCP exec) or: blender -b --python build_gharn.py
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
Person, pmat, cloth, fur, plain, face = (NS[k] for k in ("Person", "pmat", "cloth", "fur", "plain", "face"))
lathe, sphere, tube, prism, box, frame, withmat, combine, beam, xf = (
    NS[k] for k in ("lathe", "sphere", "tube", "prism", "box", "frame", "withmat", "combine", "beam", "xf"))
save_tex, base, mulf, nz, mk = (NS[k] for k in ("save_tex", "base", "mulf", "nz", "NS"))
mk = NS["NS"]["mk"]
GLB = os.path.join(ROOT, "game", "assets", "gharn.glb")
rng = np.random.default_rng(66)


def rx(g, deg):
    return xf(g, Matrix.Rotation(math.radians(deg), 4, 'X'))


def mv(g, v):
    return xf(g, Matrix.Translation(Vector(v)))


def barrel(prof, sides, sx=1.0, sy=1.0, at=(0, 0, 0)):
    return mv(rx(lathe(prof, sides, sx=sx, sy=sy, u_rep=2), 90), at)


def cone_at(base_, tip, r, sides=5):
    return tube([base_, tip], [r, 0.0], sides)


def coll_get(name):
    coll = bpy.data.collections.get(name)
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for block in (bpy.data.meshes, bpy.data.armatures):
            for d in list(block):
                if d.users == 0 and d.name.startswith(("Folk_gharn", "Rig_gharn", "Horse_", "Prop_")):
                    block.remove(d)
    else:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


# ---------------------------------------------------------------- textures
def plate_tex():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.3, 0.3, 0.34))
    f = 0.9 + 0.15 * nz(32, 32)
    f = np.where(yy % 8 == 0, f * 0.55, f)
    f = np.where((xx + (yy // 8) * 4) % 8 == 0, f * 0.7, f)
    mulf(a, f)
    a[(yy % 8 == 4) & (xx % 8 == 2), :3] = (0.75, 0.72, 0.6)       # rivets
    return save_tex("gob_plate", a)


def coat_tex():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.1, 0.09, 0.12))
    f = 0.85 + 0.25 * nz(32, 32)
    f = f * (0.9 + 0.2 * ((xx + yy // 4) % 5 == 0))
    return save_tex("horse_coat", mulf(a, f))


# ---------------------------------------------------------------- Gharn
def gharn(coll):
    p = Person("gharn", dict(leg=0.6, torso=0.5, R=0.2, armU=0.34, armF=0.31, sh=0.22, girth=1.45, belly=1.3, hipw=1.3, flare=1.2))
    skin = (0.42, 0.56, 0.24)
    M = {
        "skin": pmat("Gob Skin", skin),
        "face": pmat("Gob Face", skin, face("gharn", dict(skin=skin, hair=(0.12, 0.1, 0.08), hairline=0, backdown=7, backw=10,
                                                         iris=(1.0, 0.75, 0.1), bushy=True, brow=(0.1, 0.08, 0.06), lip=(0.2, 0.05, 0.05)))),
        "shirt": pmat("Gob Plate", (0.3, 0.3, 0.34), plate_tex()),
        "pants": pmat("Gob Pants", (0.28, 0.18, 0.12), cloth("gob_pants", (0.28, 0.18, 0.12))),
        "hair": pmat("Gob Hair", (0.12, 0.1, 0.08)),
        "boots": pmat("Gob Boots", (0.15, 0.12, 0.1), plain("gob_boots", (0.15, 0.12, 0.1), 0.2)),
        "cuffs": pmat("Gob Fur", (0.35, 0.28, 0.2), fur("gob_fur", (0.35, 0.28, 0.2))),
        "belt": pmat("Gob Belt", (0.22, 0.13, 0.08)),
        "iron": pmat("Gob Iron", (0.42, 0.42, 0.46), plain("gob_iron", (0.42, 0.42, 0.46), 0.15)),
        "gold": pmat("Gob Gold", (0.85, 0.62, 0.15)),
        "gem": pmat("Gob Gem", (1.0, 0.15, 0.1), emit=1.5),
        "cape": pmat("Gob Cape", (0.5, 0.06, 0.1), cloth("gob_cape", (0.5, 0.06, 0.1), (0.25, 0.02, 0.05))),
        "tusk": pmat("Gob Tusk", (0.95, 0.9, 0.75)),
        "blade": pmat("Gob Blade", (0.62, 0.62, 0.66), plain("gob_blade", (0.62, 0.62, 0.66), 0.25)),
    }
    p.body(M, dict(belt=True, longSleeve=True, ear=2.3, earUp=-0.3, foot=1.25))
    R, HC, S = p.R, p.HC, p.S
    # hooked nose, underbite tusks
    p.add("Nose", tube([(0, -R * 0.9, HC - R * 0.05), (0, -R * 1.32, HC - R * 0.2), (0, -R * 1.45, HC - R * 0.45)], [0.07, 0.045, 0.0], 6, ref=(1, 0, 0)), [M["skin"]], "head")
    p.add("Tusks", combine(*[cone_at((s * R * 0.32, -R * 0.82, HC - R * 0.62), (s * R * 0.4, -R * 0.95, HC - R * 0.2), 0.035) for s in (1, -1)]), [M["tusk"]], "head")
    # spiked iron crown with a red gem
    crown = [lathe([(R * 0.98, HC + R * 0.5), (R * 1.02, HC + R * 0.72)], 10, caps=(False, False))]
    for i in range(5):
        a = math.pi * 1.5 + (i - 2) * 0.55
        b = Vector((math.cos(a) * R * 0.98, math.sin(a) * R * 0.98, HC + R * 0.7))
        crown.append(cone_at(b, b + Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, 0.17 + (0.08 if i == 2 else 0))), 0.045, 4))
    p.add("Crown", withmat(combine(*crown), 0), [M["iron"]], "head")
    p.add("Gem", prism([(0, 0.04), (0.035, 0), (0, -0.04), (-0.035, 0)], 0.03, frame((0, -R * 1.03, HC + R * 0.61), (1, 0, 0), (0, 0, 1), (0, -1, 0))), [M["gem"]], "head")
    # pauldrons with spikes
    for s in (1, -1):
        c = Vector((s * (p.sh + 0.02), 0, S + 0.02))
        pad = sphere(tuple(c), 0.16, sides=8, rings=4, zs=0.7, sx=1.15, sy=1.1)
        spikes = [cone_at(c + Vector((s * 0.08, dy, 0.08)), c + Vector((s * 0.2, dy * 1.4, 0.28)), 0.04, 4) for dy in (-0.07, 0.07)]
        p.add("Pauldron", combine(withmat(pad, 0), withmat(combine(*spikes), 1)), [M["iron"], M["tusk"]], "torso")
    # cape from the shoulders to the knees
    cape = lathe([(0.3 * 1.45, p.knee.z), (0.29 * 1.45, p.L + 0.1), (0.24 * 1.45, S - 0.05), (0.16 * 1.4, S + 0.06)], 8, sy=0.9,
                 arc=(math.radians(25), math.radians(155)), caps=(False, False), u_rep=2)
    p.add("Cape", cape, [M["cape"]], "torso")
    p.add("Buckle", box((0, -0.32, p.L + 0.15), (0.12, 0.03, 0.1)), [M["gold"]], "torso")
    # jagged cleaver in the sword hand
    hnd = p.side(p.hand, 1)
    d = Vector((0, -1, -0.35)).normalized()
    G = frame(hnd + Vector((0, -0.02, 0)), Vector((1, 0, 0)), d, Vector((1, 0, 0)).cross(d))
    blade = prism([(-0.02, 0.05), (0.03, 0.05), (0.16, 0.55), (0.1, 0.6), (0.12, 0.66), (0.0, 0.72), (-0.06, 0.62), (-0.03, 0.5)], 0.03, G)
    grip = withmat(xf(tube([(0, -0.08, 0), (0, 0.06, 0)], [0.025, 0.025], 5), G), 1)
    p.add("Cleaver", combine(withmat(blade, 0), grip), [M["blade"], M["belt"]], "hand.L")
    arm, body = p.build(coll, 0.0)
    arm["mouth"] = [46, 21, 50, 22, 64, 32]
    return arm, body


# ---------------------------------------------------------------- the dark horse
class Parts:
    def __init__(self, coll, prefix):
        self.coll, self.prefix = coll, prefix

    def empty(self, name, at=(0, 0, 0), parent=None):
        ob = bpy.data.objects.new(f"{self.prefix}_{name}", None)
        self.coll.objects.link(ob)
        ob.location = at
        ob.empty_display_size = 0.2
        if parent:
            bpy.context.view_layer.update()
            ob.parent = parent
            ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob

    def part(self, name, g, mats, parent, pivot=(0, 0, 0), smooth=True):
        pv = Vector(pivot)
        g = ([tuple(Vector(v) - pv) for v in g[0]], g[1], g[2], g[3])
        ob = mk(f"{self.prefix}_{name}", g, mats, self.coll, smooth=smooth, snap=False)
        ob.location = pv
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob


def horse(coll):
    M = {"coat": pmat("Horse Coat", (0.1, 0.09, 0.12), coat_tex()), "mane": pmat("Horse Mane", (0.28, 0.1, 0.35), plain("horse_mane", (0.28, 0.1, 0.35), 0.3)),
         "eye": pmat("Horse Eye", (1.0, 0.15, 0.05), emit=2.0), "hoof": pmat("Horse Hoof", (0.05, 0.04, 0.04)),
         "leather": pmat("Horse Leather", (0.35, 0.2, 0.1), plain("horse_leather", (0.35, 0.2, 0.1), 0.2)),
         "cloth": pmat("Horse Cloth", (0.5, 0.06, 0.1), cloth("horse_cloth", (0.5, 0.06, 0.1), (0.85, 0.62, 0.15))),
         "iron": pmat("Horse Iron", (0.4, 0.4, 0.44), plain("horse_iron", (0.4, 0.4, 0.44), 0.15))}
    k = Parts(coll, "Horse")
    root = bpy.data.objects.new("Horse_root", None)
    coll.objects.link(root)
    body = k.empty("Body", parent=root)
    k.part("Barrel", barrel([(0.0, -1.3), (0.42, -1.2), (0.6, -0.7), (0.62, 0.2), (0.58, 0.85), (0.4, 1.2), (0.0, 1.28)], 10, sx=0.82, sy=1.0, at=(0, 0, 1.55)),
           [M["coat"]], body)
    # saddle, cloth, stirrups
    k.part("Saddle", combine(withmat(mv(lathe([(0.42, 0.0), (0.4, 0.12)], 10, sx=0.95, sy=1.15, arc=(math.radians(-10), math.radians(190)), caps=(False, False)), (0, 0.05, 1.98)), 0),
                             withmat(prism([(-0.5, -0.35), (0.5, -0.35), (0.55, 0.0), (0.5, 0.35), (-0.5, 0.35)], 0.04, frame((0, 0.05, 2.08), (0, -1, 0), (1, 0, 0), (0, 0, 1))), 1),
                             withmat(combine(*[tube([(s * 0.52, 0.0, 1.9), (s * 0.56, -0.02, 1.35)], [0.015, 0.015], 4) for s in (1, -1)]), 0)),
           [M["leather"], M["cloth"]], body)
    nb = Vector((0, -1.0, 1.85))
    neck = k.empty("Neck", at=nb, parent=body)
    k.part("NeckMesh", tube([nb + Vector((0, 0.15, -0.15)), nb + Vector((0, -0.3, 0.35)), nb + Vector((0, -0.55, 0.75))], [0.4, 0.3, 0.24], 8, ref=(1, 0, 0)), [M["coat"]], neck, pivot=nb)
    tufts = []
    for i in range(6):
        t = i / 5
        at = nb + Vector((0, 0.12 - 0.62 * t, 0.28 + 0.72 * t))
        tufts.append(prism([(-0.1, 0.0), (0.1, 0.0), (0.16 + 0.04 * (i % 2), 0.26), (0.02, 0.12)], 0.07, frame(at, (0, 0.55, 0.3), (0, 0.3, 1.0), (1, 0, 0))))
    k.part("Mane", withmat(combine(*tufts), 0), [M["mane"]], neck, pivot=nb)
    hb = nb + Vector((0, -0.6, 0.85))
    head = k.empty("Head", at=hb, parent=neck)
    k.part("Skull", tube([hb + Vector((0, 0.1, 0.05)), hb + Vector((0, -0.3, -0.12)), hb + Vector((0, -0.62, -0.42))], [0.2, 0.18, 0.14], 8, ref=(1, 0, 0)), [M["coat"]], head, pivot=hb)
    k.part("Chamfron", combine(prism([(-0.13, 0), (0.13, 0), (0.08, 0.45), (-0.08, 0.45)], 0.03, frame(hb + Vector((0, -0.08, 0.17)), (1, 0, 0), (0, -0.85, -0.5), (0, -0.5, 0.85))),
                               cone_at(hb + Vector((0, -0.1, 0.22)), hb + Vector((0, -0.18, 0.5)), 0.05, 4)), [M["iron"]], head, pivot=hb)
    ears = [prism([(0, 0), (0.06, 0.18), (-0.05, 0.12)], 0.03, frame(hb + Vector((s * 0.12, 0.08, 0.15)), (1, 0, 0), (s * 0.3, 0.2, 1), (0, -1, 0))) for s in (1, -1)]
    k.part("Ears", withmat(combine(*ears), 0), [M["coat"]], head, pivot=hb)
    k.part("Eyes", combine(*[sphere(tuple(hb + Vector((s * 0.15, -0.22, 0.02))), 0.05, sides=5, rings=3) for s in (1, -1)]), [M["eye"]], head, pivot=hb, smooth=False)
    k.part("Reins", combine(*[tube([hb + Vector((s * 0.12, -0.55, -0.32)), hb + Vector((s * 0.2, 0.3, -0.4)), Vector((s * 0.12, -0.45, 2.05))], [0.012, 0.012, 0.012], 3) for s in (1, -1)]),
           [M["leather"]], head, pivot=hb)
    tb = Vector((0, 1.22, 1.85))
    tail = k.empty("Tail", at=tb, parent=body)
    k.part("TailMesh", tube([tb, tb + Vector((0, 0.3, -0.1)), tb + Vector((0, 0.45, -0.55)), tb + Vector((0, 0.42, -1.05))], [0.12, 0.14, 0.12, 0.02], 6), [M["mane"]], tail, pivot=tb)
    # legs: upper (pivot at the body) and lower (pivot at the knee), hooves
    for i, (s, y) in enumerate(((1, -0.85), (-1, -0.85), (1, 0.85), (-1, 0.85))):
        top = Vector((s * 0.34, y, 1.4))
        knee = top + Vector((0, 0.06 if i < 2 else -0.1, -0.62))
        leg = k.empty(f"Leg{i}", at=top, parent=body)
        k.part(f"Thigh{i}", tube([top + Vector((0, 0, 0.15)), top + (knee - top) * 0.5, knee], [0.18, 0.14, 0.09], 6), [M["coat"]], leg, pivot=top)
        shin = k.empty(f"Shin{i}", at=knee, parent=leg)
        foot = knee + Vector((0, 0.0, -0.66))
        k.part(f"ShinMesh{i}", combine(withmat(tube([knee, foot + Vector((0, 0, 0.1))], [0.08, 0.07], 6), 0),
                                       withmat(lathe([(0.11, foot.z), (0.1, foot.z + 0.12)], 7, center=(foot.x, foot.y - 0.02)), 1),
                                       withmat(lathe([(0.12, foot.z + 0.12), (0.08, foot.z + 0.3)], 7, center=(foot.x, foot.y), caps=(False, False)), 2)),
               [M["coat"], M["hoof"], M["mane"]], shin, pivot=knee)
    return root


# ---------------------------------------------------------------- bow, arrow, quiver
def props(coll):
    M = {"wood": pmat("Bow Wood", (0.45, 0.24, 0.12), plain("bow_wood", (0.45, 0.24, 0.12), 0.18)), "string": pmat("Bow String", (0.9, 0.88, 0.8)),
         "grip": pmat("Bow Grip", (0.5, 0.06, 0.1)), "gold": pmat("Bow Gold", (0.85, 0.62, 0.15)),
         "head": pmat("Arrow Head", (0.7, 0.72, 0.76)), "feather": pmat("Arrow Feather", (0.85, 0.15, 0.12))}
    # recurve: grip at the origin, limbs up and down (Z), curving back (+Y) then flicking forward at the tips
    limb = lambda s: [Vector((0, 0.0, 0.08 * s)), Vector((0, 0.06, 0.3 * s)), Vector((0, 0.1, 0.48 * s)), Vector((0, 0.06, 0.58 * s)), Vector((0, -0.02, 0.62 * s))]
    bow = combine(withmat(tube(limb(1), [0.022, 0.02, 0.016, 0.012, 0.008], 5, ref=(1, 0, 0)), 0), withmat(tube(limb(-1), [0.022, 0.02, 0.016, 0.012, 0.008], 5, ref=(1, 0, 0)), 0),
                  withmat(tube([(0, 0, -0.1), (0, 0, 0.1)], [0.026, 0.026], 6), 2), withmat(tube([(0, 0.02, 0.6), (0, 0.11, 0.0), (0, 0.02, -0.6)], [0.005, 0.005, 0.005], 3, ref=(1, 0, 0)), 1),
                  withmat(combine(*[lathe([(0.02, z - 0.015), (0.02, z + 0.015)], 5, center=(0, 0.08)) for z in (0.45, -0.45)]), 3))
    for o in (mk("Prop_Bow", bow, [M["wood"], M["string"], M["grip"], M["gold"]], coll, smooth=True, snap=False),):
        o.location = (2.5, 0, 1.2)
    # arrow: nock at the origin, pointing -Y (forward)
    arrow = combine(withmat(tube([(0, 0, 0), (0, -0.7, 0)], [0.008, 0.008], 4, ref=(0, 0, 1)), 0),
                    withmat(prism([(0, 0), (0.03, 0.05), (0, 0.11), (-0.03, 0.05)], 0.008, frame((0, -0.68, 0), (1, 0, 0), (0, -1, 0), (0, 0, 1))), 1),
                    withmat(combine(*[prism([(0, 0), (0.022, 0.02), (0.022, 0.1), (0, 0.11)], 0.003, frame((0, -0.01, 0), (math.cos(a), 0, math.sin(a)), (0, -1, 0), (-math.sin(a), 0, math.cos(a)))) for a in (0, 2.1, 4.2)]), 2))
    o = mk("Prop_Arrow", arrow, [M["wood"], M["head"], M["feather"]], coll, smooth=False, snap=False)
    o.location = (2.8, 0, 1.2)
    quiver = combine(withmat(lathe([(0.07, 0.0), (0.075, 0.45), (0.085, 0.5)], 7, caps=(True, False)), 0),
                     withmat(combine(*[tube([(dx, dy, 0.42), (dx, dy, 0.66)], [0.007, 0.007], 3) for dx, dy in ((0.02, 0.0), (-0.025, 0.02), (0.0, -0.03))]), 1),
                     withmat(combine(*[prism([(0, 0), (0.02, 0.02), (0.02, 0.08), (0, 0.09)], 0.004, frame((dx, dy, 0.6), (1, 0, 0), (0, 0, 1), (0, -1, 0))) for dx, dy in ((0.02, 0.0), (-0.025, 0.02), (0.0, -0.03))]), 2))
    o = mk("Prop_Quiver", quiver, [M["grip"], M["wood"], M["feather"]], coll, smooth=True, snap=False)
    o.location = (3.1, 0, 0.8)


def make_all():
    coll = coll_get("Gharn")
    rig, body = gharn(coll)
    h = horse(coll)
    h.location.x = -2.6
    props(coll)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_skins=True, export_def_bones=True, export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("gharn.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
