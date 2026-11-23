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
                if d.users == 0 and d.name.startswith(("Folk_gharn", "Rig_gharn", "Folk_grunt", "Rig_grunt", "Horse_", "Steed_", "Pegasus_", "Prop_")):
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
    p = Person("gharn", dict(leg=0.95, torso=0.66, R=0.21, armU=0.45, armF=0.41, sh=0.25, girth=1.35, belly=1.12, hipw=1.35, flare=1.15))   # a tall goblin: ~2.3 m to the crown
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


# ---------------------------------------------------------------- a goblin grunt (the keep's club goblins)
def ribs_tex():
    """bare goblin skin over a lean chest: rib arcs down the sides, a breastbone, a pot of a belly, a navel"""
    yy, xx = np.mgrid[0:64, 0:64]
    a = base(64, 64, (0.42, 0.56, 0.24))
    f = 0.92 + 0.12 * nz(64, 64)
    u = (xx / 64.0) % 1.0
    front = np.abs(u - 0.75) < 0.22                      # (the lathe's front, where the ribs show)
    for k in range(5):                                   # five rib arcs on each side of the breastbone, upper torso
        yc = 40 + k * 4.2
        arc = np.abs(yy - (yc - 6 * np.abs(u - 0.75) * 4)) < 0.9
        f = np.where(front & arc & (np.abs(u - 0.75) > 0.025) & (yy > 34), f * 0.68, f)
    f = np.where(front & (np.abs(u - 0.75) < 0.012) & (yy > 36) & (yy < 60), f * 0.75, f)   # breastbone
    f = np.where(front & (np.abs(u - 0.75) < 0.02) & (np.abs(yy - 20) < 1.2), f * 0.55, f)  # navel
    back = np.abs(u - 0.25) < 0.03                       # the spine's groove down the back
    f = np.where(back & (yy > 12), f * 0.78, f)
    return save_tex("gob_ribs", mulf(a, f))


def grunt(coll):
    """Gharn's build, shrunk by the game: bare to the waist (a ribby chest, spine bumps down the back), trousers from
    the waist down, a rope belt; no crown, armour, cape or blade (the club is the game's)"""
    p = Person("grunt", dict(leg=0.95, torso=0.66, R=0.21, armU=0.45, armF=0.41, sh=0.25, girth=1.25, belly=1.08, hipw=1.35, flare=1.0))
    skin = (0.42, 0.56, 0.24)
    M = {
        "skin": pmat("Grunt Skin", skin),
        "face": pmat("Grunt Face", skin, face("grunt", dict(skin=skin, hair=(0.12, 0.1, 0.08), hairline=0, backdown=7, backw=10,
                                                           iris=(1.0, 0.45, 0.1), bushy=True, brow=(0.1, 0.08, 0.06), lip=(0.2, 0.05, 0.05)))),
        "shirt": pmat("Grunt Ribs", skin, ribs_tex()),
        "pants": pmat("Grunt Pants", (0.3, 0.2, 0.12), cloth("grunt_pants", (0.3, 0.2, 0.12))),
        "hair": pmat("Grunt Hair", (0.12, 0.1, 0.08)),
        "boots": pmat("Grunt Wraps", (0.4, 0.32, 0.22), plain("grunt_wraps", (0.4, 0.32, 0.22), 0.25)),
        "cuffs": pmat("Grunt Fur", (0.35, 0.28, 0.2), fur("grunt_fur", (0.35, 0.28, 0.2))),
        "belt": pmat("Grunt Rope", (0.55, 0.45, 0.28), plain("grunt_rope", (0.55, 0.45, 0.28), 0.25)),
        "tusk": pmat("Grunt Tusk", (0.95, 0.9, 0.75)),
        # the bone-club goblins' shoulder pads (the game hides them on the wooden-club ones): their own materials
        "pad": pmat("Grunt Pad", (0.42, 0.42, 0.46), plain("grunt_pad", (0.42, 0.42, 0.46), 0.15)),
        "spike": pmat("Grunt Spike", (0.92, 0.88, 0.74)),
    }
    p.body(M, dict(belt=True, longSleeve=False, ear=2.3, earUp=-0.3, foot=1.1))
    R, HC, S, L = p.R, p.HC, p.S, p.L
    T = S - L
    zz = lambda z: L + (z - 0.47) * (T / 0.28)
    g = 1.25
    # trousers from the waist down: the lower trunk wrapped in the trouser cloth (the bare skin stops at the belt)
    bz = zz(0.53)
    p.add("Trunks", lathe([(0.222 * g, zz(0.39)), (0.2 * g * 1.08, zz(0.46)), (0.17 * g * 1.08, bz + 0.012)], 10, sy=0.82, caps=(False, False), u_rep=3), [M["pants"]], "torso")
    # bumps of the spine down the bare back
    bumps = [sphere((0, 0.155 * g * 0.82 + 0.004, z), 0.028, sides=5, rings=3) for z in [bz + 0.06 + i * (S - bz - 0.1) / 6 for i in range(7)]]
    p.add("Spine", combine(*bumps), [M["skin"]], "torso")
    # a few ribs standing out on the sides
    ribs = []
    for k in range(3):
        z = S - 0.12 - k * 0.07
        for sd in (1, -1):
            pts = [(sd * 0.13 * g * 0.95 * math.cos(math.radians(a_)), -0.13 * g * 0.82 * math.sin(math.radians(a_)), z - 0.02 * (a_ / 70)) for a_ in (10, 35, 60, 80)]
            ribs.append(tube(pts, [0.012] * 4, 4))
    p.add("Ribs", combine(*ribs), [M["skin"]], "torso")
    # iron shoulder pads with two bone spikes each, Gharn's minion armour cut down to just the pads
    for s in (1, -1):
        c = Vector((s * (p.sh + 0.02), 0, S + 0.02))
        pad = sphere(tuple(c), 0.15, sides=8, rings=4, zs=0.7, sx=1.15, sy=1.1)
        spikes = [cone_at(c + Vector((s * 0.08, dy, 0.07)), c + Vector((s * 0.19, dy * 1.4, 0.26)), 0.038, 4) for dy in (-0.07, 0.07)]
        p.add("Pauldron", combine(withmat(pad, 0), withmat(combine(*spikes), 1)), [M["pad"], M["spike"]], "torso")
    p.add("Nose", tube([(0, -R * 0.9, HC - R * 0.05), (0, -R * 1.32, HC - R * 0.2), (0, -R * 1.45, HC - R * 0.45)], [0.07, 0.045, 0.0], 6, ref=(1, 0, 0)), [M["skin"]], "head")
    p.add("Tusks", combine(*[cone_at((s_ * R * 0.32, -R * 0.82, HC - R * 0.62), (s_ * R * 0.4, -R * 0.95, HC - R * 0.2), 0.03) for s_ in (1, -1)]), [M["tusk"]], "head")
    arm, body = p.build(coll, 2.6)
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


def bake_mods(ob):
    """apply an object's modifiers (its mesh becomes what they make)"""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    mats = list(ob.data.materials)
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    if not me.materials:
        for m in mats:
            me.materials.append(m)
    if old.users == 0:
        bpy.data.meshes.remove(old)


def saddle(k, body, barrel, mats, L, cy=-0.08, length=(0.42, 0.3), reach=(1.05, 0.8), bits=None, head=None):
    """A saddle laid on this horse's own back: the blanket and the seat are sheets wrapped onto its skin (nothing sinks
    into the back or floats off it), a pommel arching up at the front and a taller cantle at the back, the stirrup
    leathers down both sides to the irons. The Seat marker sits on the leather (the game puts the rider's hips just
    above it); Pommel is where loose reins rest; BitL/BitR on the head are the reins' other ends (horse.js hangs them).
    mats: [leather, cloth]; length: the blanket's and the seat's half lengths; reach: how far round the sides they go"""
    zc = 1.62 + L
    mw = barrel.matrix_world
    mi = mw.inverted()
    def surf(x, y):   # the top of the back at (x, y): a ray straight down onto the skin
        o, d = mi @ Vector((x, y, zc + 3.0)), (mi.to_3x3() @ Vector((0, 0, -1))).normalized()
        hit, loc, nor, _ = barrel.ray_cast(o, d)
        return (mw @ loc, (mw.to_3x3() @ nor).normalized()) if hit else (Vector((x, y, zc + 0.6)), Vector((0, 0, 1)))
    def sheet(name, half, th, mat, off, thick, nu=8, nv=12):
        V, F, U = [], [], []
        for i in range(nu + 1):
            y = cy - half + 2 * half * i / nu
            for j in range(nv + 1):
                a = -th + 2 * th * j / nv
                V.append((math.sin(a) * 0.95, y, zc + math.cos(a) * 0.95))
        for i in range(nu):
            for j in range(nv):
                a = i * (nv + 1) + j
                F.append((a, a + 1, a + nv + 2, a + nv + 1))
                U.append(((j / nv, i / nu), ((j + 1) / nv, i / nu), ((j + 1) / nv, (i + 1) / nu), (j / nv, (i + 1) / nu)))
        ob = k.part(name, (V, F, U, [0] * len(F)), [mat], body)
        sw = ob.modifiers.new("wrap", 'SHRINKWRAP')
        sw.target = barrel
        sw.wrap_method = 'NEAREST_SURFACEPOINT'
        sw.wrap_mode = 'OUTSIDE_SURFACE'
        sw.offset = off
        so = ob.modifiers.new("thick", 'SOLIDIFY')
        so.thickness = thick
        so.offset = 1.0
        bake_mods(ob)
        for poly in ob.data.polygons:
            poly.use_smooth = True
        return ob
    sheet("SaddleCloth", length[0], reach[0], mats[1], 0.015, 0.025)
    sheet("Saddle", length[1], reach[1], mats[0], 0.045, 0.035)
    top = 0.045 + 0.035   # (the seat's upper face over the skin)
    def arch(y, w, h, r):   # a raised lip across the seat
        pts = []
        for i in range(7):
            x = -w + 2 * w * i / 6
            p, n = surf(x, y)
            pts.append(p + Vector((0, 0, top + r * 0.6 + h * (1 - (x / w) ** 2))))
        return tube(pts, [r] * 7, 5, ref=(0, 1, 0))
    lips = [arch(cy - length[1] + 0.05, 0.17, 0.05, 0.04), arch(cy + length[1] - 0.04, 0.22, 0.1, 0.045)]
    straps = []
    for s_ in (1, -1):
        p, n = surf(s_ * 0.3, cy)
        a = p + n * 0.09
        b = Vector((s_ * (abs(a.x) + 0.12), cy - 0.02, 1.4 + L))
        straps.append(tube([a, a.lerp(b, 0.5) + Vector((s_ * 0.02, 0, 0)), b], [0.02, 0.018, 0.018], 4))
        iron = [b + Vector((0, dy, dz)) for dy, dz in ((-0.07, -0.02), (-0.06, -0.1), (0.06, -0.1), (0.07, -0.02))]
        straps.append(tube([b] + iron + [b], [0.016] * 6, 4))
    k.part("SaddleTack", withmat(combine(*lips, *straps), 0), [mats[0]], body)
    seat, _ = surf(0.0, cy)
    k.empty("Seat", at=tuple(seat + Vector((0, 0, top + 0.07))), parent=body)
    pom, _ = surf(0.0, cy - length[1] + 0.05)
    k.empty("Pommel", at=tuple(pom + Vector((0, 0, top + 0.08))), parent=body)
    if bits and head is not None:
        for nm, b in zip(("BitL", "BitR"), bits):
            k.empty(nm, at=tuple(b), parent=head)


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
    L = 0.16   # long legs: everything sits this much higher
    # an athletic warhorse: deep chest, tucked waist, big rounded hindquarters, muscle over the shoulders
    rib = barrel([(0.0, 1.0), (0.4, 0.95), (0.6, 0.7), (0.63, 0.3), (0.56, -0.1), (0.45, -0.5), (0.42, -0.78), (0.0, -0.84)], 12, sx=0.74, sy=1.02, at=(0, 0, 1.62 + L))
    breast = sphere((0, -0.98, 1.38 + L), 0.42, sides=10, rings=6, zs=1.15, sx=1.0, sy=0.75)
    shoulders = [sphere((s * 0.29, -0.72, 1.62 + L), 0.34, sides=8, rings=6, zs=1.45, sx=0.62, sy=0.95) for s in (1, -1)]
    withers = sphere((0, -0.5, 2.18 + L), 0.22, sides=8, rings=4, zs=0.7, sx=1.0, sy=1.6)
    rump = [sphere((s * 0.24, 0.86, 1.8 + L), 0.5, sides=10, rings=6, zs=1.0, sx=0.74, sy=0.9) for s in (1, -1)]
    croup = sphere((0, 0.72, 2.0 + L), 0.42, sides=10, rings=5, zs=0.6, sx=1.15, sy=1.3)
    stifles = [sphere((s * 0.34, 0.62, 1.42 + L), 0.3, sides=8, rings=6, zs=1.6, sx=0.62, sy=1.0) for s in (1, -1)]
    back = k.part("Barrel", combine(rib, breast, withers, croup, *shoulders, *rump, *stifles), [M["coat"]], body)
    # the saddle, wrapped to his back (the bit ends come once the head is built)
    saddle(k, body, back, [M["leather"], M["cloth"]], L, length=(0.46, 0.32), reach=(1.1, 0.85))
    # thick arched neck with a muscled crest
    nb = Vector((0, -0.95, 1.85 + L))
    neck = k.empty("Neck", at=nb, parent=body)
    k.part("NeckMesh", combine(tube([nb + Vector((0, 0.2, -0.1)), nb + Vector((0, -0.25, 0.42)), nb + Vector((0, -0.45, 0.82)), nb + Vector((0, -0.52, 1.02))], [0.44, 0.34, 0.26, 0.21], 9, ref=(1, 0, 0)),
                               tube([nb + Vector((0, 0.28, 0.3)), nb + Vector((0, -0.05, 0.72)), nb + Vector((0, -0.38, 1.08))], [0.16, 0.15, 0.1], 7, ref=(1, 0, 0))),
           [M["coat"]], neck, pivot=nb)
    tufts = []
    for i in range(7):
        t = i / 6
        at = nb + Vector((0, 0.26 - 0.66 * t, 0.42 + 0.7 * t))
        tufts.append(prism([(-0.1, 0.0), (0.1, 0.0), (0.17 + 0.05 * (i % 2), 0.28), (0.02, 0.13)], 0.07, frame(at, (0, 0.55, 0.3), (0, 0.3, 1.0), (1, 0, 0))))
    k.part("Mane", withmat(combine(*tufts), 0), [M["mane"]], neck, pivot=nb)
    hb = nb + Vector((0, -0.58, 1.08))
    head = k.empty("Head", at=hb, parent=neck)
    horse_head(k, head, hb, [M["coat"]], sc=1.08, hinge=False, faces=560)
    k.part("Chamfron", combine(prism([(-0.13, 0), (0.13, 0), (0.08, 0.45), (-0.08, 0.45)], 0.03, frame(hb + Vector((0, -0.05, 0.08)), (1, 0, 0), (0, -0.88, -0.47), (0, -0.47, 0.88))),
                               cone_at(hb + Vector((0, -0.08, 0.12)), hb + Vector((0, -0.17, 0.4)), 0.05, 4)), [M["iron"]], head, pivot=hb)   # (down on the new face line)
    ears = [tube([hb + Vector((s * 0.09, 0.1, 0.1)), hb + Vector((s * 0.115, 0.08, 0.24)), hb + Vector((s * 0.14, 0.055, 0.34)), hb + Vector((s * 0.15, 0.04, 0.39))],
                 [0.058, 0.05, 0.03, 0.0], 5, ref=(0, 1, 0)) for s in (1, -1)]   # (pinned back a touch: he's angry)
    k.part("Ears", withmat(combine(*ears), 0), [M["coat"]], head, pivot=hb)
    k.part("Eyes", combine(*[sphere(tuple(hb + Vector((s * 0.145, -0.2, -0.1))), 0.05, sides=5, rings=3) for s in (1, -1)]), [M["eye"]], head, pivot=hb, smooth=False)
    k.part("Reins", combine(*[tube([hb + Vector((s * 0.12, -0.55, -0.32)), hb + Vector((s * 0.22, 0.4, -0.45)), Vector((s * 0.14, -0.55, 2.34 + L))], [0.012, 0.012, 0.012], 3) for s in (1, -1)]),
           [M["leather"]], head, pivot=hb)   # (hidden in the game: horse.js hangs live reins from the bits)
    for nm, s_ in (("BitL", 1), ("BitR", -1)):
        k.empty(nm, at=tuple(hb + Vector((s_ * 0.12, -0.55, -0.32))), parent=head)
    tb = Vector((0, 1.2, 2.03 + L))
    tail = k.empty("Tail", at=tb, parent=body)
    k.part("TailMesh", tube([tb, tb + Vector((0, 0.32, -0.05)), tb + Vector((0, 0.5, -0.55)), tb + Vector((0, 0.46, -1.15))], [0.13, 0.15, 0.13, 0.02], 6), [M["mane"]], tail, pivot=tb)
    # legs: muscled forearms and gaskins, knobbly knees and hocks, slim cannons, feathered fetlocks, hooves
    for i, (s, y) in enumerate(((1, -0.78), (-1, -0.78), (1, 0.7), (-1, 0.7))):
        front = i < 2
        top = Vector((s * (0.28 if front else 0.31), y, 1.36 + L))
        knee = top + Vector((0, 0.04 if front else 0.16, -0.7))
        leg = k.empty(f"Leg{i}", at=top, parent=body)
        upper = tube([top + Vector((0, 0, 0.18)), top + (knee - top) * 0.45, knee], [0.2 if front else 0.23, 0.15 if front else 0.17, 0.085], 7)
        bulge = sphere(tuple(top + (knee - top) * 0.25 + Vector((0, -0.03 if front else 0.04, 0))), 0.17 if front else 0.2, sides=7, rings=5, zs=1.7, sx=0.85, sy=1.0)
        joint = sphere(tuple(knee + Vector((0, 0.0 if front else 0.05, 0))), 0.1 if front else 0.11, sides=6, rings=4)
        k.part(f"Thigh{i}", combine(upper, bulge, joint), [M["coat"]], leg, pivot=top)
        shin = k.empty(f"Shin{i}", at=knee, parent=leg)
        fet = knee + Vector((0, 0.0 if front else -0.04, -0.58))
        foot = Vector((fet.x, fet.y - 0.06, 0.0))
        k.part(f"ShinMesh{i}", combine(withmat(tube([knee, fet], [0.075, 0.062], 6), 0),
                                       withmat(sphere(tuple(fet), 0.085, sides=6, rings=4), 0),
                                       withmat(tube([fet, foot + Vector((0, 0, 0.12))], [0.07, 0.075], 6), 0),
                                       withmat(lathe([(0.12, 0.0), (0.105, 0.13)], 8, center=(foot.x, foot.y - 0.02)), 1),
                                       withmat(lathe([(0.13, 0.12), (0.12, 0.2), (0.07, 0.34)], 8, center=(foot.x, foot.y), caps=(False, False)), 2)),
               [M["coat"], M["hoof"], M["mane"]], shin, pivot=knee)
    return root


# ---------------------------------------------------------------- the hero's horse (Ollo sells it)
def loft(spine, secs, sides=12, caps=(True, True), side=(1, 0, 0)):
    """one smooth hull through a run of elliptical sections: spine points, secs [(half-width, half-height)] each.
    No overlapping blobs, so no creases. Sections face along the spine; `side` is the width axis."""
    sv = Vector(side)
    V, F, U = [], [], []
    n = len(spine)
    for j, (c, (w, h)) in enumerate(zip(spine, secs)):
        c = Vector(c)
        t = (Vector(spine[min(j + 1, n - 1)]) - Vector(spine[max(j - 1, 0)])).normalized()
        up = t.cross(sv).normalized()
        if up.z < 0:
            up = -up
        for i in range(sides):
            a = 2 * math.pi * i / sides
            V.append(tuple(c + sv * (w * math.cos(a)) + up * (h * math.sin(a))))
    for j in range(n - 1):
        for i in range(sides):
            i1 = (i + 1) % sides
            F.append((j * sides + i, j * sides + i1, (j + 1) * sides + i1, (j + 1) * sides + i))
            U.append([(i / sides, j / (n - 1)), ((i + 1) / sides, j / (n - 1)), ((i + 1) / sides, (j + 1) / (n - 1)), (i / sides, (j + 1) / (n - 1))])
    cuv = lambda i: (0.5 + 0.45 * math.cos(2 * math.pi * i / sides), 0.5 + 0.45 * math.sin(2 * math.pi * i / sides))
    if caps[0]:
        F.append(tuple(reversed(range(sides)))); U.append([cuv(i) for i in reversed(range(sides))])
    if caps[1]:
        b = (n - 1) * sides
        F.append(tuple(b + i for i in range(sides))); U.append([cuv(i) for i in range(sides)])
    return V, F, U, [0] * len(F)


def horse_head(k, head, hb, mats, sc=1.0, hinge=True, faces=640):
    """A horse's head, one smooth skin lofted through tall narrow sections (no creases, no seam down the side): the
    poll, the deep round jowl under big flat cheeks, the face narrowing under the eye to the nose, the muzzle swelling
    at the end. On it: the cheek muscles (masseters) over the jaw, the facial crest from below the eye toward the
    nose, flared nostrils. The lower lip and chin are their own part, hinged back under the cheek
    (Jaw: horse.js opens it to bite and chew; at rest it's shut, a short mouth line at the lips only).
    mats: [coat] or [coat, muzzle] (the front of the face goes the second colour). Returns the head's parts."""
    P0, P1 = hb + Vector((0, 0.12, 0.02)) * sc, hb + Vector((0, -0.7, -0.42)) * sc
    d = (P1 - P0).normalized()
    down = Vector((1, 0, 0)).cross(d).normalized()
    L = (P1 - P0).length
    P = lambda t, o=0.0: P0 + d * (L * t) + down * (o * sc)
    # (t along the head, half-width, half-height, how far the section's middle drops below the face line)
    st = [(0.0, 0.13, 0.16, 0.0), (0.1, 0.155, 0.22, 0.06), (0.22, 0.16, 0.25, 0.09), (0.34, 0.145, 0.21, 0.065), (0.48, 0.118, 0.158, 0.025),
          (0.62, 0.104, 0.126, 0.012), (0.76, 0.108, 0.12, 0.012), (0.88, 0.122, 0.126, 0.016), (0.96, 0.116, 0.11, 0.02), (1.0, 0.075, 0.07, 0.025)]
    hull = loft([tuple(P(t, o)) for t, w, h, o in st], [(w * sc, h * sc) for t, w, h, o in st], 14)
    two = len(mats) > 1
    bits = [withmat(hull, 0),
            sphere(tuple(hb + Vector((0, 0.12, 0.1)) * sc), 0.15 * sc, sides=8, rings=5, zs=0.9, sx=0.85, sy=1.0)]   # the poll, into the crest
    for s in (1, -1):
        bits += [sphere(tuple(P(0.2, 0.12) + Vector((s * 0.1 * sc, 0, 0))), 0.14 * sc, sides=10, rings=6, zs=1.05, sx=0.42, sy=1.05),   # the cheek muscle
                 tube([P(0.36, 0.02) + Vector((s * 0.13 * sc, 0, 0)), P(0.5, 0.03) + Vector((s * 0.112 * sc, 0, 0)), P(0.6, 0.03) + Vector((s * 0.098 * sc, 0, 0))],
                      [0.028 * sc, 0.022 * sc, 0.0], 6, ref=(0, 0, 1)),   # the facial crest
                 sphere(tuple(P(0.93, -0.02) + Vector((s * 0.075 * sc, 0, 0))), 0.06 * sc, sides=8, rings=5, zs=0.95, sx=0.9, sy=1.1)]   # the nostril's flare
    sk = fuse(k.part("Skull", combine(*bits), mats, head, pivot=hb), 0.014 * sc, faces)
    if two:
        if len(sk.data.materials) < 2:
            sk.data.materials.append(mats[1])
        for poly in sk.data.polygons:   # (local to the head: it points down -y)
            if poly.center.y < -0.47 * sc:
                poly.material_index = 1
    out = [sk]
    # the lower lip and chin: tucked under the upper lip, the mouth's corner a little way back along the muzzle
    lip = [sphere(tuple(P(0.9, 0.12)), 0.072 * sc, sides=8, rings=5, zs=0.75, sx=1.35, sy=1.6),
           sphere(tuple(P(0.72, 0.13)), 0.06 * sc, sides=8, rings=5, zs=0.7, sx=1.5, sy=1.8)]
    if hinge:
        # the inside of the mouth, dark, only seen when the lip drops
        out.append(k.part("Mouth", sphere(tuple(P(0.84, 0.11)), 0.06 * sc, sides=8, rings=5, zs=0.7, sx=1.3, sy=1.8), [pmat(f"{k.prefix} Mouth", (0.12, 0.03, 0.04))], head, pivot=hb))
        jh = P(0.66, 0.14)   # (the mouth's corner: the lip swings from here)
        jaw = k.empty("Jaw", at=jh, parent=head)
        jm = fuse(k.part("JawMesh", combine(*lip), mats, jaw, pivot=jh), 0.014 * sc, 220)
        if two:
            if len(jm.data.materials) < 2:
                jm.data.materials.append(mats[1])
            for poly in jm.data.polygons:
                if poly.center.y + jh.y - hb.y < -0.5 * sc:
                    poly.material_index = 1
        out.append(jm)
    else:
        out.append(k.part("Chin", combine(*lip), mats[:1], head, pivot=hb))
    return out


def fuse(ob, voxel, faces, smooth=3, uv=True):
    """merge a part's overlapping shapes into one skin (no creases where they meet): voxel remesh, decimate to a PS1
    budget, soften the seams, new UVs for the painted texture"""
    dg = bpy.context.evaluated_depsgraph_get()
    def bake():
        nonlocal dg
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        mats = list(ob.data.materials)
        ob.modifiers.clear()
        old = ob.data
        ob.data = me
        if not me.materials:
            for m in mats:
                me.materials.append(m)
        if old.users == 0:
            bpy.data.meshes.remove(old)
    rm = ob.modifiers.new("fuse", 'REMESH')
    rm.mode = 'VOXEL'
    rm.voxel_size = voxel
    bake()
    n = max(1, len(ob.data.polygons))
    if n > faces:
        dm = ob.modifiers.new("budget", 'DECIMATE')
        dm.ratio = faces / n
    sm = ob.modifiers.new("soften", 'SMOOTH')
    sm.factor = 0.5
    sm.iterations = smooth
    bake()
    for poly in ob.data.polygons:
        poly.use_smooth = True
    if uv:
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def steed(coll, prefix="Steed", bulk=False, pal=None):
    """A riding horse: the warhorse's own build (deep chest, shoulders, withers, croup, rounded quarters, muscled legs,
    a crested neck), slimmer but still strong, each part's shapes fused into one skin so nothing creases. Bay: a brown coat, a
    black muzzle, a white mane and forelock that fall naturally, white fur over the hooves, a tail black at the root
    and white below. Same pivots and seat as the warhorse (Steed_Body, _Neck, _Head, _Tail, _Leg0-3, _Shin0-3, _Seat),
    so the game's horse code drives it the same way.
    bulk: the warhorse's full muscle (the winged horse Ollo sells last); pal: its colours (coat, muzzle, mane, tail
    root, eye, hoof, hoof fur, leather, cloth, trim)."""
    P = pal or {}
    def tex(c, amt):
        yy, xx = np.mgrid[0:32, 0:32]
        a = base(32, 32, c)
        f = 0.9 + amt * nz(32, 32) + 0.05 * np.sin(yy * 0.6 + xx * 0.15)
        return save_tex(prefix.lower() + "_" + "_".join(str(int(v * 100)) for v in c), mulf(a, f))
    # (2026-11-21, from the user's reference: a deep red-brown coat, dark lower legs, a thick cream mane on the crest, a
    # long all-cream tail, heavy white feathering over the hooves)
    C = {"coat": (0.44, 0.2, 0.1), "muzzle": (0.06, 0.05, 0.05), "mane": (0.96, 0.92, 0.82), "tailroot": (0.96, 0.92, 0.82), "eye": (0.12, 0.07, 0.04),
         "hoof": (0.1, 0.08, 0.07), "fur": (0.97, 0.95, 0.9), "points": (0.16, 0.09, 0.06), "leather": (0.35, 0.2, 0.1), "cloth": (0.15, 0.32, 0.55), "trim": (0.9, 0.78, 0.4), **P}
    M = {"coat": pmat(f"{prefix} Coat", C["coat"], tex(C["coat"], 0.12)), "muzzle": pmat(f"{prefix} Muzzle", C["muzzle"]),
         "points": pmat(f"{prefix} Points", C["points"], tex(C["points"], 0.1)),
         "mane": pmat(f"{prefix} Mane", C["mane"], tex(C["mane"], 0.1)), "tailroot": pmat(f"{prefix} Tail", C["tailroot"]),
         "eye": pmat(f"{prefix} Eye", C["eye"]), "hoof": pmat(f"{prefix} Hoof", C["hoof"]), "fur": pmat(f"{prefix} Fur", C["fur"]),
         "leather": pmat(f"{prefix} Leather", C["leather"], plain(prefix.lower() + "_leather", C["leather"], 0.2)),
         "cloth": pmat(f"{prefix} Cloth", C["cloth"], cloth(prefix.lower() + "_cloth", C["cloth"], C["trim"]))}
    k = Parts(coll, prefix)
    root = bpy.data.objects.new(f"{prefix}_root", None)
    coll.objects.link(root)
    body = k.empty("Body", parent=root)
    L = 0.16
    # the body: the warhorse's shapes, about 15% narrower, fused into one skin
    B = bulk   # (the warhorse's numbers when bulk)
    rib = barrel([(0.0, 1.0), (0.4, 0.95), (0.6, 0.7), (0.63, 0.3), (0.56, -0.1), (0.45, -0.5), (0.42, -0.78), (0.0, -0.84)], 14, sx=0.74 if B else 0.64, sy=1.02 if B else 1.0, at=(0, 0, 1.62 + L))
    breast = sphere((0, -0.98, 1.38 + L if B else 1.4 + L), 0.42 if B else 0.39, sides=12, rings=8, zs=1.15, sx=1.0 if B else 0.86, sy=0.75)
    shoulders = [sphere((s * (0.29 if B else 0.24), -0.72, 1.62 + L if B else 1.64 + L), 0.34 if B else 0.31, sides=10, rings=8, zs=1.45, sx=0.62 if B else 0.56, sy=0.95) for s in (1, -1)]
    withers = sphere((0, -0.5, 2.18 + L if B else 2.15 + L), 0.22 if B else 0.2, sides=10, rings=6, zs=0.7, sx=1.0 if B else 0.85, sy=1.6)
    rump = [sphere((s * (0.24 if B else 0.2), 0.86, 1.8 + L), 0.5 if B else 0.46, sides=12, rings=8, zs=1.0, sx=0.74 if B else 0.66, sy=0.9) for s in (1, -1)]
    croup = sphere((0, 0.72, 2.0 + L if B else 1.98 + L), 0.42 if B else 0.4, sides=12, rings=6, zs=0.6, sx=1.15 if B else 0.98, sy=1.3)
    stifles = [sphere((s * (0.34 if B else 0.28), 0.62, 1.42 + L if B else 1.44 + L), 0.3 if B else 0.27, sides=10, rings=8, zs=1.6, sx=0.62 if B else 0.55, sy=1.0) for s in (1, -1)]
    back = fuse(k.part("Barrel", combine(rib, breast, withers, croup, *shoulders, *rump, *stifles), [M["coat"]], body), 0.035, 1500)
    # the saddle, wrapped to its back (the bit ends come once the head is built)
    saddle(k, body, back, [M["leather"], M["cloth"]], L, length=(0.44, 0.3), reach=(1.05, 0.8))
    # the neck: slim and gently arched, rising from inside the shoulders to the poll
    nb = Vector((0, -0.95, 1.85 + L))
    neck = k.empty("Neck", at=nb, parent=body)
    # the warhorse's arched neck and crest, a little slimmer, fused
    crest_line = [nb + Vector((0, 0.28, 0.3)), nb + Vector((0, -0.05, 0.72)), nb + Vector((0, -0.38, 1.08))]
    crest_r = [0.16, 0.15, 0.1] if bulk else [0.135, 0.125, 0.085]
    fuse(k.part("NeckMesh", combine(tube([nb + Vector((0, 0.2, -0.1)), nb + Vector((0, -0.25, 0.42)), nb + Vector((0, -0.45, 0.82)), nb + Vector((0, -0.52, 1.02))], [0.44, 0.34, 0.26, 0.21] if bulk else [0.38, 0.29, 0.22, 0.18], 10, ref=(1, 0, 0)),
                                    tube(crest_line, crest_r, 8, ref=(1, 0, 0))),
                [M["coat"]], neck, pivot=nb), 0.03, 600)
    # the mane: a rolled crest, locks that fall down one side in a loose wave (longer mid-neck, a few over the other side)
    def crest(t):   # along the top of the crest
        f = t * (len(crest_line) - 1)
        i = min(int(f), len(crest_line) - 2)
        u = f - i
        return crest_line[i].lerp(crest_line[i + 1], u) + Vector((0, 0, (crest_r[i] * (1 - u) + crest_r[i + 1] * u) * 0.95))
    # a thick, fluffy roll along the crest (the reference's mane stands full on top), then short locks spilling both ways
    hair = [withmat(tube([crest(t) + Vector((0, 0, 0.03)) for t in np.linspace(0, 1, 9)], [0.075, 0.09, 0.095, 0.095, 0.09, 0.085, 0.078, 0.07, 0.06], 7), 0)]
    n = 29
    for i in range(n):
        t = i / (n - 1)
        sd = -1 if i % 3 == 1 else 1
        Ln = 0.2 + 0.13 * math.sin(math.pi * t) + 0.05 * ((i * 7) % 3)
        b = crest(t) + Vector((0, 0, 0.05))
        wv = 0.03 * math.sin(i * 1.7)
        pts = [b + Vector((sd * 0.01, 0, 0.04)), b + Vector((sd * 0.08, 0.02, 0.01)), b + Vector((sd * 0.14, 0.04 - wv, -0.08)),
               b + Vector((sd * 0.17, 0.06 + wv, -Ln * 0.7)), b + Vector((sd * 0.16, 0.08 - wv * 0.5, -Ln))]
        hair.append(withmat(tube(pts, [0.07, 0.068, 0.056, 0.034, 0.01], 5), 0))
    k.part("Mane", combine(*hair), [M["mane"]], neck, pivot=nb)
    # the head: a lean taper from the jowl to the muzzle; the muzzle black; the forelock over the brow
    hb = nb + Vector((0, -0.58, 1.08))
    head = k.empty("Head", at=hb, parent=neck)
    horse_head(k, head, hb, [M["coat"], M["muzzle"]])   # (the whole head: see horse_head)
    fl = hb + Vector((0, 0.06, 0.2))
    k.part("Forelock", combine(*[withmat(tube([fl + Vector((dx, 0, 0)), fl + Vector((dx * 1.4 + 0.02, -0.1, 0.02)), fl + Vector((dx * 1.8 + 0.03, -0.19, -0.1)), fl + Vector((dx * 1.6 + 0.02, -0.23, -0.26))],
                                              [0.06, 0.055, 0.036, 0.008], 5), 0) for dx in (-0.04, 0.0, 0.04)]),
           [M["mane"]], head, pivot=hb)
    # the ears: thick leaves rooted down in the poll (no gap behind them), pricked up and a little forward
    # (each its own part, pivoting at its root, so horse.js can flick one: EarL, EarR)
    for s, nm in ((1, "EarL"), (-1, "EarR")):
        eb = hb + Vector((s * 0.085, 0.1, 0.1))
        k.part(nm, withmat(tube([eb, hb + Vector((s * 0.105, 0.075, 0.22)), hb + Vector((s * 0.12, 0.045, 0.31)), hb + Vector((s * 0.125, 0.03, 0.355))],
                                [0.052, 0.046, 0.026, 0.0], 6, ref=(0, 1, 0)), 0), [M["coat"]], head, pivot=eb)
    k.part("Eyes", combine(*[sphere(tuple(hb + Vector((s * 0.135, -0.19, -0.1))), 0.042, sides=6, rings=4) for s in (1, -1)]), [M["eye"]], head, pivot=hb)
    k.part("Reins", combine(*[tube([hb + Vector((s * 0.1, -0.56, -0.34)), hb + Vector((s * 0.2, 0.4, -0.45)), Vector((s * 0.14, -0.55, 2.22 + L))], [0.012, 0.012, 0.012], 3) for s in (1, -1)]),
           [M["leather"]], head, pivot=hb)   # (hidden in the game: horse.js hangs live reins from the bits)
    for nm, s_ in (("BitL", 1), ("BitR", -1)):
        k.empty(nm, at=tuple(hb + Vector((s_ * 0.1, -0.56, -0.34))), parent=head)
    # the tail: long and full (three strands round a dock), in a soft curve; it streams out behind at a gallop (horse.js)
    tb = Vector((0, 1.2, 2.0 + L))
    tail = k.empty("Tail", at=tb, parent=body)
    mid = tb + Vector((0, 0.34, -0.3))
    strands = [withmat(tube([tb, tb + Vector((0, 0.2, -0.04)), mid], [0.075, 0.1, 0.12], 6), 0)]
    for dx, dl, dy in ((0.0, 0.0, 0.0), (0.07, -0.12, 0.05), (-0.07, -0.08, -0.04)):
        strands.append(withmat(tube([mid + Vector((dx * 0.4, 0, 0)), tb + Vector((dx, 0.48 + dy, -0.7)), tb + Vector((dx * 1.3, 0.5 + dy, -1.12 - dl)), tb + Vector((dx * 1.1, 0.44 + dy, -1.42 - dl))],
                                    [0.11, 0.105, 0.075, 0.02], 6), 1))
    k.part("TailMesh", combine(*strands), [M["tailroot"], M["mane"]], tail, pivot=tb)
    # legs: lean, one taper each (no muscle blobs), white fur over the hooves
    for i, (s, y) in enumerate(((1, -0.78), (-1, -0.78), (1, 0.7), (-1, 0.7))):
        front = i < 2
        top = Vector((s * ((0.28 if front else 0.31) if bulk else (0.25 if front else 0.27)), y, 1.36 + L))
        knee = top + Vector((0, 0.04 if front else 0.16, -0.7))
        leg = k.empty(f"Leg{i}", at=top, parent=body)
        mu = 1.13 if bulk else 1.0   # (the warhorse's thighs)
        upper = tube([top + Vector((0, 0, 0.18)), top + (knee - top) * 0.45, knee], [(0.175 if front else 0.2) * mu, (0.13 if front else 0.15) * mu, 0.08 * mu], 8)
        bulge = sphere(tuple(top + (knee - top) * 0.25 + Vector((0, -0.03 if front else 0.04, 0))), (0.15 if front else 0.175) * mu, sides=8, rings=6, zs=1.7, sx=0.85, sy=1.0)
        joint = sphere(tuple(knee + Vector((0, 0.0 if front else 0.05, 0))), (0.095 if front else 0.105) * mu, sides=8, rings=5)
        fuse(k.part(f"Thigh{i}", combine(upper, bulge, joint), [M["coat"]], leg, pivot=top), 0.014, 300)
        shin = k.empty(f"Shin{i}", at=knee, parent=leg)
        fet = knee + Vector((0, 0.0 if front else -0.04, -0.58))
        foot = Vector((fet.x, fet.y - 0.06, 0.0))
        fuse(k.part(f"ShinMesh{i}", combine(tube([knee, fet], [0.072, 0.06], 7), sphere(tuple(fet), 0.08, sides=8, rings=5), tube([fet, foot + Vector((0, 0, 0.12))], [0.066, 0.07], 7)),
                    [M["points"]], shin, pivot=knee), 0.01, 200)
        # heavy feathering: a flared skirt of white hair over the hoof, tufts round its hem, up past the fetlock
        tufts = [tube([Vector((foot.x + math.cos(a) * 0.1, foot.y + math.sin(a) * 0.1, 0.3)), Vector((foot.x + math.cos(a) * 0.15, foot.y + math.sin(a) * 0.15, 0.12)),
                       Vector((foot.x + math.cos(a) * 0.17, foot.y + math.sin(a) * 0.17, 0.03))], [0.045, 0.04, 0.012], 4) for a in np.linspace(0, 2 * math.pi, 7, endpoint=False) + i]
        k.part(f"Hoof{i}", combine(withmat(lathe([(0.11, 0.0), (0.095, 0.13)], 8, center=(foot.x, foot.y - 0.02)), 0),
                                   withmat(lathe([(0.15, 0.06), (0.135, 0.17), (0.105, 0.3), (0.07, 0.46)], 9, center=(foot.x, foot.y), caps=(False, False)), 1),
                                   withmat(combine(*tufts), 1)),
               [M["hoof"], M["fur"]], shin, pivot=knee)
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
    grunt(coll)
    h = horse(coll)
    h.location.x = -2.6
    st = steed(coll)
    st.location.x = -6.0
    # the winged horse: the warhorse's full muscle in white, light grey at the muzzle, hooves, tail root and fetlocks,
    # a silver-white mane that falls naturally; its wings come from extras.glb (the game whitens them)
    pg = steed(coll, "Pegasus", bulk=True, pal={"coat": (0.9, 0.9, 0.93), "points": (0.84, 0.84, 0.88), "muzzle": (0.55, 0.56, 0.6), "mane": (0.97, 0.97, 0.99), "tailroot": (0.72, 0.73, 0.77),
                                               "eye": (0.08, 0.1, 0.18), "hoof": (0.42, 0.43, 0.47), "fur": (0.78, 0.79, 0.83), "leather": (0.62, 0.6, 0.58),
                                               "cloth": (0.32, 0.55, 0.85), "trim": (0.92, 0.93, 0.97)})
    pg.location.x = -9.4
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
