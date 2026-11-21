"""The three beasts, built like the hero (lathe/tube/sphere/prism, painted nearest textures).
Each is a hierarchy of rigid named parts on pivots (Body, Head, Jaw, Leg0-3, Tail, Fin,
Core, Belly, HornL/R, ArmorL/R) that beasts.js animates. Exports game/assets/beasts.glb.

Run inside Blender (Blender MCP exec) or: blender -b --python build_beasts.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
HERO = os.path.join(ROOT, "build_hero_ps1.py")
NS = {"__file__": HERO, "__name__": "helpers"}
exec(compile(open(HERO, encoding="utf-8").read().rsplit("\nbuild()", 1)[0], HERO, "exec"), NS)
lathe, sphere, tube, prism, box, xf, frame, withmat, combine = (
    NS[k] for k in ("lathe", "sphere", "tube", "prism", "box", "xf", "frame", "withmat", "combine"))
save_tex, base, mulf, nz, lin = (NS[k] for k in ("save_tex", "base", "mulf", "nz", "lin"))
FOLK = os.path.join(ROOT, "build_folk.py")
pmat = None
GLB = os.path.join(ROOT, "game", "assets", "beasts.glb")
rng = np.random.default_rng(91)


def _pmat():
    ns = {"__file__": FOLK, "__name__": "helpers"}
    src = open(FOLK, encoding="utf-8").read()
    exec(compile(src.split("# ---------------------------------------------------------------- one villager")[0], FOLK, "exec"), ns)
    return ns["pmat"]


def rx(g, deg):
    return xf(g, Matrix.Rotation(math.radians(deg), 4, 'X'))


def mv(g, v):
    return xf(g, Matrix.Translation(Vector(v)))


def scl(g, s):
    return xf(g, Matrix.Diagonal((*s, 1)))


def barrel(prof, sides, sx=1.0, sy=1.0, at=(0, 0, 0), u_rep=2):
    """Lying lathe: prof [(r, t)] with t along the body, +t = forward (-Y); sx width, sy height."""
    return mv(rx(lathe(prof, sides, sx=sx, sy=sy, u_rep=u_rep), 90), at)


# ---------------------------------------------------------------- textures
def tex_bark():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.34, 0.21, 0.12))
    f = 0.85 + 0.2 * nz(32, 32)
    f = np.where(xx % 6 == 0, f * 0.62, f)
    f = np.where((yy + (xx // 6) * 3) % 10 == 0, f * 0.7, f)
    mulf(a, f)
    moss = (rng.random((32, 32)) < 0.025) & (yy < 12)
    a[moss, :3] = (0.3, 0.52, 0.16)
    return save_tex("beast_bark", a)


def tex_noise(name, c, n=0.3, size=16, streak=False):
    yy, xx = np.mgrid[0:size, 0:size]
    a = base(size, size, c)
    f = 1 + n * nz(size, size)
    if streak:
        f = f * (0.86 + 0.16 * ((xx + (yy // 3)) % 3 == 0))
    return save_tex(name, mulf(a, f))


def tex_bands():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.86, 0.68, 0.42))
    f = 0.92 + 0.1 * nz(32, 32)
    f = np.where(yy % 8 < 2, f * 0.62, f)
    f = np.where(((xx + yy * 2) % 9 == 0) & (yy % 8 > 2), f * 0.8, f)
    return save_tex("beast_bands", mulf(a, f))


def tex_ice():
    yy, xx = np.mgrid[0:16, 0:16]
    a = base(16, 16, (0.62, 0.9, 1.0))
    f = 0.9 + 0.12 * nz(16, 16)
    a = mulf(a, f)
    a[((xx * 2 + yy) % 7) == 0, :3] = (1, 1, 1)
    return save_tex("beast_ice", a)


# ---------------------------------------------------------------- objects
class Kit:
    def __init__(self, coll, prefix):
        self.coll, self.prefix = coll, prefix

    def empty(self, name, at=(0, 0, 0), parent=None):
        ob = bpy.data.objects.new(f"{self.prefix}_{name}" if name != "root" else f"Beast_{self.prefix.lower()}", None)
        self.coll.objects.link(ob)
        ob.location = at
        ob.empty_display_size = 0.3
        if parent:
            bpy.context.view_layer.update()
            ob.parent = parent
            ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob

    def part(self, name, g, mats, parent, pivot=(0, 0, 0), smooth=True):
        pv = Vector(pivot)
        g = ([tuple(Vector(v) - pv) for v in g[0]], g[1], g[2], g[3])
        ob = NS["mk"](f"{self.prefix}_{name}", g, mats, self.coll, smooth=smooth, snap=False)
        ob.location = pv
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob


def boar(coll, M):
    k = Kit(coll, "Boar")
    root = k.empty("root")
    body = k.empty("Body", parent=root)
    # barrel body with a high humped back, bark plates and a moss mane
    torso = barrel([(0.0, -1.75), (0.62, -1.6), (1.0, -1.1), (1.16, -0.35), (1.18, 0.35), (1.08, 0.95), (0.8, 1.35), (0.0, 1.5)], 10,
                   sx=0.92, sy=0.95, at=(0, 0, 1.55))
    hump = sphere((0, 0.15, 2.15), 0.95, sides=10, rings=6, zs=0.55, sx=0.95, sy=1.35)
    k.part("Torso", combine(torso, hump), [M["bark"]], body)
    mane = mv(scl(lathe([(0.9, 0.0), (0.82, 0.18), (0.55, 0.32), (0.0, 0.36)], 9, u_rep=2), (0.75, 1.5, 1.0)), (0, 0.1, 2.55))
    k.part("Mane", mane, [M["moss"]], body)
    shrooms = []
    for x, y in ((-0.35, 0.6), (0.3, -0.2), (0.05, 0.95), (-0.2, -0.75)):
        z = 2.82
        shrooms.append(withmat(lathe([(0.06, z), (0.07, z + 0.18)], 6, center=(x, y), caps=(False, False)), 1))
        shrooms.append(withmat(lathe([(0.24, z + 0.16), (0.2, z + 0.26), (0.0, z + 0.32)], 7, center=(x, y)), 0))
    k.part("Shrooms", combine(*shrooms), [M["cap"], M["stem"]], body)
    core = withmat(prism([(-0.16, -0.9), (0.12, -0.5), (-0.1, 0.0), (0.14, 0.45), (-0.08, 0.9), (0.2, 0.9), (0.28, 0.4), (0.06, -0.05), (0.3, -0.5), (0.06, -0.9)], 0.1,
                         frame((0, 0.1, 2.72), (1, 0, 0), (0, -1, 0), (0, 0, 1))), 0)
    k.part("Core", core, [M["core"]], body, pivot=(0, 0.1, 2.72))
    # head: skull, long snout, flat nose, curved tusks, ears, glowing eyes
    hp = Vector((0, -1.55, 1.55))
    head = k.empty("Head", at=hp, parent=body)
    skull = sphere((0, -1.95, 1.62), 0.75, sides=9, rings=6, zs=0.85, sx=1.05, sy=1.15)
    snout = barrel([(0.48, 0.0), (0.44, 0.35), (0.42, 0.65), (0.46, 0.8), (0.0, 0.82)], 8, sx=1.05, sy=0.85, at=(0, -2.3, 1.38))
    k.part("Skull", combine(skull, snout), [M["bark"]], head, pivot=hp)
    k.part("Nose", combine(barrel([(0.4, 0.0), (0.0, 0.04)], 8, sx=1.05, sy=0.85, at=(0, -3.07, 1.38)),
                           withmat(sphere((0.13, -3.13, 1.4), 0.07, sides=5, rings=3), 1), withmat(sphere((-0.13, -3.13, 1.4), 0.07, sides=5, rings=3), 1)),
           [M["nose"], M["dark"]], head, pivot=hp)
    tusks, ears, eyes = [], [], []
    for s in (1, -1):
        tusks.append(tube([(s * 0.36, -2.8, 1.2), (s * 0.62, -3.1, 1.12), (s * 0.86, -3.42, 1.38), (s * 0.92, -3.55, 1.82), (s * 0.76, -3.48, 2.18)],
                          [0.15, 0.13, 0.1, 0.06, 0.0], 7, ref=(0, 0, 1)))
        o = Vector((s * 0.5, -1.7, 2.05))
        ex = Vector((s * 0.7, 0.4, 0.6)).normalized()
        ey = Vector((0, 1, 0)) - ex * ex.y
        ears.append(prism([(0, -0.14), (0.42, -0.06), (0.5, 0.05), (0, 0.16)], 0.06, frame(o, ex, ey.normalized(), ex.cross(ey.normalized()))))
        eyes.append(sphere((s * 0.4, -2.38, 1.82), 0.085, sides=6, rings=4))
    k.part("Tusks", combine(*tusks), [M["tusk"]], head, pivot=hp)
    k.part("Ears", withmat(combine(*ears), 0), [M["bark"]], head, pivot=hp)
    k.part("Eyes", combine(*eyes), [M["eye"]], head, pivot=hp, smooth=False)
    # legs: thick, slightly bent, cloven hooves
    for i, (s, y) in enumerate(((1, -0.95), (-1, -0.95), (1, 1.0), (-1, 1.0))):
        hip = Vector((s * 0.72, y, 1.45))
        leg = k.empty(f"Leg{i}", at=hip, parent=body)
        k.part(f"LegMesh{i}", combine(tube([hip, hip + Vector((s * 0.05, 0.08, -0.6)), hip + Vector((s * 0.06, -0.05, -1.25))], [0.3, 0.24, 0.2], 7, caps=(True, False)),
                                      withmat(lathe([(0.24, 0.0), (0.26, 0.1), (0.22, 0.22)], 8, center=(hip.x + s * 0.06, hip.y - 0.07)), 1)),
               [M["bark"], M["hoof"]], leg, pivot=hip)
    tail = k.empty("Tail", at=(0, 1.42, 1.9), parent=body)
    k.part("TailMesh", tube([(0, 1.42, 1.9), (0, 1.65, 1.7), (0, 1.75, 1.35)], [0.09, 0.07, 0.0], 5), [M["bark"]], tail, pivot=(0, 1.42, 1.9))
    return root


def maw(coll, M):
    k = Kit(coll, "Maw")
    root = k.empty("root")
    body = k.empty("Body", parent=root)
    # armoured bands like a pangolin, a shark fin, broad shovel head
    bands = []
    for i, (r, t) in enumerate(((0.8, -1.45), (0.95, -0.85), (1.0, -0.25), (0.98, 0.35), (0.88, 0.95))):
        bands.append(barrel([(r * 0.92, t - 0.36), (r, t - 0.28), (r * 1.04, t + 0.2), (r * 0.9, t + 0.32)], 9, sx=1.0, sy=0.8, at=(0, 0, 1.05)))
    spikes = [mv(lathe([(0.12, 0.0), (0.0, 0.42)], 4), (x, t, 1.05 + 0.8 * r)) for (r, t) in ((0.95, -0.85), (1.0, -0.25), (0.98, 0.35)) for x in (-0.45, 0.45)]
    k.part("Bands", combine(*bands, withmat(combine(*spikes), 1)), [M["bands"], M["tooth"]], body)
    k.part("Under", barrel([(0.0, -1.85), (0.6, -1.6), (0.85, 0.0), (0.7, 1.2), (0.0, 1.4)], 8, sx=0.98, sy=0.72, at=(0, 0, 1.0)), [M["hide"]], body)
    fin = prism([(-0.75, 0.0), (0.55, 0.0), (0.2, 0.45), (-0.25, 1.15), (-0.55, 0.85)], 0.14, frame((0, 0.25, 1.75), (0, -1, 0), (0, 0, 1), (1, 0, 0)))
    k.part("Fin", fin, [M["bands"], M["bands"], M["hide"]], body, pivot=(0, 0.25, 1.75))
    k.part("Belly", barrel([(0.0, -1.3), (0.5, -1.1), (0.62, 0.0), (0.5, 1.0), (0.0, 1.2)], 8, sx=1.0, sy=0.28, at=(0, 0, 0.42)), [M["belly"]], body, pivot=(0, 0, 0.42))
    # the neck: a thick armoured stalk from the front band into the skull, ridged along the top with neck bones, so the
    # head reads as joined on when it lunges and turns
    nk0, nk1 = Vector((0, -1.2, 1.08)), Vector((0, -1.95, 1.2))
    neck = tube([nk0, nk0.lerp(nk1, 0.5) + Vector((0, 0, 0.05)), nk1], [0.78, 0.74, 0.66], 9)
    ridges = [mv(lathe([(0.16, 0.0), (0.0, 0.3)], 4), tuple(nk0.lerp(nk1, t) + Vector((0, 0, 0.62 - 0.08 * t)))) for t in (0.15, 0.5, 0.85)]
    k.part("Neck", combine(neck, withmat(combine(*ridges), 1)), [M["hide"], M["tooth"]], body)
    hp = Vector((0, -1.55, 1.1))
    head = k.empty("Head", at=hp, parent=body)
    upper = barrel([(0.85, 0.0), (0.95, 0.35), (0.92, 0.8), (0.65, 1.15), (0.0, 1.22)], 9, sx=1.35, sy=0.52, at=(0, -1.6, 1.3))
    k.part("Upper", upper, [M["bands"]], head, pivot=hp)
    eyes = [sphere((s * 0.78, -1.95, 1.62), 0.14, sides=6, rings=4) for s in (1, -1)]
    k.part("Eyes", combine(*eyes), [M["eye"]], head, pivot=hp, smooth=False)
    top_teeth = [mv(rx(lathe([(0.1, 0.0), (0.0, 0.34)], 4), 180), (x, -2.72 + abs(x) * 0.4, 1.12)) for x in (-0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9)]
    k.part("TeethTop", combine(*top_teeth), [M["tooth"]], head, pivot=hp, smooth=False)
    jp = Vector((0, -1.65, 1.0))
    jaw = k.empty("Jaw", at=jp, parent=head)
    lower = barrel([(0.8, 0.0), (0.88, 0.35), (0.84, 0.8), (0.6, 1.15), (0.0, 1.22)], 9, sx=1.38, sy=0.34, at=(0, -1.65, 0.92))
    low_teeth = [mv(lathe([(0.09, 0.0), (0.0, 0.3)], 4), (x, -2.78 + abs(x) * 0.4, 0.98)) for x in (-0.75, -0.45, -0.15, 0.15, 0.45, 0.75)]
    k.part("Lower", combine(lower, withmat(combine(*low_teeth), 1)), [M["bands"], M["tooth"]], jaw, pivot=jp)
    tp = Vector((0, 1.7, 1.05))
    tail = k.empty("Tail", at=tp, parent=body)
    club = combine(tube([tp, tp + Vector((0, 0.7, 0.05)), tp + Vector((0, 1.3, 0.12))], [0.42, 0.3, 0.2], 7),
                   withmat(sphere((0, 3.1, 1.2), 0.42, sides=7, rings=5), 1),
                   withmat(combine(*[mv(rx(lathe([(0.08, 0.0), (0.0, 0.32)], 4), a), (0, 3.1, 1.2)) for a in (0, 90, 180, 270)]), 2))
    k.part("Club", club, [M["bands"], M["hide"], M["tooth"]], tail, pivot=tp)
    for i, (s, y) in enumerate(((1, -0.85), (-1, -0.85), (1, 0.75), (-1, 0.75))):
        hip = Vector((s * 0.82, y, 0.75))
        leg = k.empty(f"Leg{i}", at=hip, parent=body)
        k.part(f"LegMesh{i}", tube([hip, hip + Vector((s * 0.3, -0.1, -0.35)), hip + Vector((s * 0.42, -0.2, -0.72))], [0.3, 0.26, 0.24], 6),
               [M["hide"]], leg, pivot=hip)
    return root


def yak(coll, M):
    k = Kit(coll, "Yak")
    root = k.empty("root")
    body = k.empty("Body", parent=root)
    # shaggy barrel with a skirt of hanging fur, big shoulder hump
    torso = barrel([(0.0, -1.7), (0.75, -1.55), (1.15, -1.0), (1.3, -0.2), (1.32, 0.5), (1.15, 1.2), (0.7, 1.6), (0.0, 1.72)], 10, sx=0.95, sy=0.95, at=(0, 0, 2.1))
    hump = sphere((0, -0.85, 2.95), 1.0, sides=10, rings=6, zs=0.6, sx=1.0, sy=1.1)
    skirt_prof = [(1.22 + 0.16 * ((i * 7) % 3) / 2, 1.55 - i * 0.13) for i in range(8)]
    skirt = lathe([(r, z) for r, z in reversed(skirt_prof)], 12, sx=0.95, sy=1.35, caps=(False, False), u_rep=3)
    k.part("Torso", combine(torso, hump, withmat(skirt, 0)), [M["fur"]], body)
    for s in (1, -1):
        plate = prism([(-0.45, -0.35), (0.45, -0.4), (0.55, 0.2), (0.0, 0.5), (-0.55, 0.25)], 0.12,
                      frame((s * 0.85, -0.9, 3.2), (0, -1, 0), (s * 0.45, 0, 0.9), (0, 0, 1)))
        k.part("ArmorL" if s > 0 else "ArmorR", plate, [M["ice"]], body, pivot=(s * 0.85, -0.9, 3.2))
    hp = Vector((0, -1.65, 2.2))
    head = k.empty("Head", at=hp, parent=body)
    skull = sphere((0, -2.15, 2.05), 0.62, sides=9, rings=6, zs=1.0, sx=1.15, sy=1.1)
    muzzle = barrel([(0.42, 0.0), (0.4, 0.3), (0.32, 0.5), (0.0, 0.54)], 8, sx=1.0, sy=0.9, at=(0, -2.55, 1.78))
    k.part("Face", combine(skull, muzzle), [M["face"]], head, pivot=hp)
    k.part("Forelock", mv(scl(lathe([(0.7, 0.0), (0.6, 0.25), (0.3, 0.45), (0.0, 0.5)], 9), (1.1, 1.0, 1.0)), (0, -2.05, 2.35)), [M["fur"]], head, pivot=hp)
    k.part("Beard", tube([(0, -2.6, 1.55), (0, -2.55, 1.2), (0, -2.45, 0.95)], [0.32, 0.22, 0.0], 7), [M["fur"]], head, pivot=hp)
    eyes = [sphere((s * 0.4, -2.62, 2.18), 0.08, sides=6, rings=4) for s in (1, -1)]
    k.part("Eyes", combine(*eyes), [M["eye"]], head, pivot=hp, smooth=False)
    for s, nm in ((1, "HornL"), (-1, "HornR")):
        base_ = Vector((s * 0.55, -2.1, 2.45))
        horn = k.empty(nm, at=base_, parent=head)
        k.part(nm + "Mesh", tube([base_, base_ + Vector((s * 0.55, 0.1, 0.25)), base_ + Vector((s * 0.95, -0.25, 0.25)), base_ + Vector((s * 1.05, -0.75, 0.6)),
                                  base_ + Vector((s * 0.9, -1.0, 1.05))], [0.22, 0.2, 0.16, 0.1, 0.0], 7, ref=(0, 0, 1)),
               [M["ice"]], horn, pivot=base_)
    for i, (s, y) in enumerate(((1, -1.05), (-1, -1.05), (1, 1.05), (-1, 1.05))):
        hip = Vector((s * 0.85, y, 1.6))
        leg = k.empty(f"Leg{i}", at=hip, parent=body)
        k.part(f"LegMesh{i}", combine(tube([hip, hip + Vector((0, 0.06, -0.8)), hip + Vector((0, -0.04, -1.4))], [0.4, 0.33, 0.28], 7, caps=(True, False)),
                                      withmat(lathe([(0.3, 0.0), (0.33, 0.12), (0.29, 0.26)], 8, center=(hip.x, hip.y - 0.04)), 1)),
               [M["fur"], M["hoof"]], leg, pivot=hip)
    return root


def make_all():
    global pmat
    pmat = _pmat()
    coll = bpy.data.collections.get("Beasts")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for d in list(bpy.data.meshes):
            if d.users == 0 and d.name.startswith(("Boar_", "Maw_", "Yak_")):
                bpy.data.meshes.remove(d)
    else:
        coll = bpy.data.collections.new("Beasts")
        bpy.context.scene.collection.children.link(coll)
    bark = tex_bark()
    M = {
        "bark": pmat("Beast Bark", (0.34, 0.21, 0.12), bark), "moss": pmat("Beast Moss", (0.3, 0.52, 0.16), tex_noise("beast_moss", (0.3, 0.52, 0.16), 0.5)),
        "cap": pmat("Beast Cap", (0.85, 0.2, 0.15), tex_noise("beast_cap", (0.85, 0.2, 0.15), 0.25)), "stem": pmat("Beast Stem", (0.93, 0.88, 0.78)),
        "core": pmat("Beast Core boar", (1.0, 0.55, 0.12), emit=2.0), "nose": pmat("Beast Nose", (0.55, 0.32, 0.26)),
        "dark": pmat("Beast Dark", (0.08, 0.05, 0.04)), "tusk": pmat("Beast Tusk", (0.94, 0.89, 0.76), tex_noise("beast_tusk", (0.94, 0.89, 0.76), 0.12)),
        "eye": pmat("Beast Eye boar", (1.0, 0.7, 0.1), emit=2.0), "hoof": pmat("Beast Hoof", (0.12, 0.09, 0.08)),
    }
    out = [boar(coll, M)]
    M = {
        "bands": pmat("Beast Bands", (0.86, 0.68, 0.42), tex_bands()), "hide": pmat("Beast Hide", (0.52, 0.36, 0.22), tex_noise("beast_hide", (0.52, 0.36, 0.22), 0.3)),
        "belly": pmat("Beast Core maw", (1.0, 0.82, 0.5), emit=2.0), "tooth": pmat("Beast Tooth", (0.98, 0.95, 0.88)),
        "eye": pmat("Beast Eye maw", (0.3, 1.0, 0.4), emit=2.0),
    }
    out.append(maw(coll, M))
    M = {
        "fur": pmat("Beast Fur", (0.86, 0.88, 0.94), tex_noise("beast_fur", (0.86, 0.88, 0.94), 0.25, streak=True)),
        "face": pmat("Beast Face", (0.2, 0.22, 0.3), tex_noise("beast_face", (0.2, 0.22, 0.3), 0.3)),
        "ice": pmat("Beast Ice yak", (0.62, 0.9, 1.0), tex_ice(), emit=0.6), "eye": pmat("Beast Eye yak", (0.6, 0.92, 1.0), emit=2.0),
        "hoof": pmat("Beast Hoof yak", (0.12, 0.09, 0.08)),
    }
    out.append(yak(coll, M))
    for i, r in enumerate(out):
        r.location.x = (i - 1) * 6.0
    return out


def export(roots):
    objs = set()
    for r in roots:
        objs.add(r)
        objs.update(r.children_recursive)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("beasts.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
