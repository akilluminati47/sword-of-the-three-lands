"""The race island's trireme: a Greek rowing warship, built big (40 m stem to stern, an 18 m mast) and PS1-style
like the hero (lathe/tube/prism, painted nearest textures). A long tarred hull with a blue upper strake and a red
line, a bronze ram at the waterline, the hero's shield crest painted large on both sides of the bow, an outrigger
along each side, three banks of oars (each bank one object, Ship_Oars{L,R}{0,1,2}, pivoting on its row so the game
can row them), a deck long enough for six horses (empties Ship_Stall0..5 mark their places), a row of round shields
along each rail, two steering oars and a curled stern, and a great square sail striped red with the crest again.
The bow points Blender -Y (three.js +Z). Exports game/assets/ship.glb.

blender -b --python build_ship.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
KEEP = os.path.join(ROOT, "build_keep.py")
NSK = {"__file__": KEEP, "__name__": "helpers"}
exec(compile(open(KEEP, encoding="utf-8").read().split("def make_all")[0], KEEP, "exec"), NSK)
pmat, plain = NSK["pmat"], NSK["plain"]
lathe, sphere, tube, prism, box, combine, withmat, xf, mk = (NSK[k] for k in ("lathe", "sphere", "tube", "prism", "box", "combine", "withmat", "xf", "mk"))
frame = NSK["frame"]
save_tex, base, mulf, nz = (NSK[k] for k in ("save_tex", "base", "mulf", "nz"))
Kit = NSK["Kit"]
SHIELD = NSK["H"]["SHIELD"]
GLB = os.path.join(ROOT, "game", "assets", "ship.glb")
TEX = os.path.join(ROOT, "tex")
rng = np.random.default_rng(23)

L2 = 19.0          # half length (bow at -L2)
DECK = 2.0         # deck height above the waterline (z = 0)
TOP = 2.45         # the gunwale


def lin(a, b, n):
    return [float(x) for x in np.linspace(a, b, n)]


def planks(name, c, dark=0.75, rows=8, w=64, h=64):
    """horizontal planks with seams and nail rows"""
    yy, xx = np.mgrid[0:h, 0:w]
    a = base(h, w, c)
    f = 0.9 + 0.12 * nz(h, w)
    f = f * np.where((yy % (h // rows)) == 0, dark, 1.0)
    f = f * np.where(((xx + (yy // (h // rows)) * 17) % 32) == 0, 0.85, 1.0)
    return save_tex(name, mulf(a, f))


def stripes(name):
    """the sail: cream linen, three red bands"""
    yy, xx = np.mgrid[0:64, 0:64]
    a = base(64, 64, (0.93, 0.88, 0.74))
    red = (xx >= 8) & (xx < 16) | (xx >= 28) & (xx < 36) | (xx >= 48) & (xx < 56)
    a[red, :3] = (0.72, 0.12, 0.1)
    mulf(a, 0.92 + 0.1 * nz(64, 64) - np.where(yy % 16 == 0, 0.08, 0))
    return save_tex(name, a)


def halfw(y):
    """the hull's half beam along its length: fine at the bow, fuller amidships, drawn in at the stern"""
    u = (y + L2) / (2 * L2)           # 0 bow .. 1 stern
    return 2.9 * math.sin(math.pi * min(1.0, max(0.0, u)) ** 0.85) ** 0.55 + 0.05


def keel(y):
    u = (y + L2) / (2 * L2)
    return -1.5 + 0.9 * max(0.0, u - 0.82) / 0.18


def hull():
    """sections along the length, each a U from gunwale to keel to gunwale; faces split by height into the tarred
    lower hull (0), the blue strake (1)"""
    ys = lin(-L2, L2, 34)
    NS = 12
    V, F, U, Mi = [], [], [], []
    for j, y in enumerate(ys):
        hw, kz = halfw(y), keel(y)
        top = TOP + 0.9 * max(0.0, (-y - (L2 - 4)) / 4) + 1.2 * max(0.0, (y - (L2 - 3)) / 3)   # (the bow and stern sweep up)
        for i in range(NS + 1):
            th = -math.pi / 2 + math.pi * i / NS
            x = hw * math.sin(th) * (1 - 0.12 * math.cos(th) ** 2)
            z = top - (top - kz) * math.cos(th) ** 0.8
            V.append((x, y, z))
    W = NS + 1
    for j in range(len(ys) - 1):
        for i in range(NS):
            a, b, c, d = j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i
            F.append((a, b, c, d))
            U.append([(i / NS * 2, j / 6), ((i + 1) / NS * 2, j / 6), ((i + 1) / NS * 2, (j + 1) / 6), (i / NS * 2, (j + 1) / 6)])
            zc = (V[a][2] + V[c][2]) / 2
            Mi.append(1 if zc > 1.05 else 0)
    # caps at bow and stern: fans
    for j, flip in ((0, True), (len(ys) - 1, False)):
        ring = [j * W + i for i in range(W)]
        f = tuple(reversed(ring)) if flip else tuple(ring)
        F.append(f); U.append([(0.5, 0.5)] * len(f)); Mi.append(0)
    return V, F, U, Mi


def remap(g, m):
    return (g[0], g[1], g[2], [m.get(i, i) for i in g[3]])


def make_all():
    coll = bpy.data.collections.get("Ship")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        coll = bpy.data.collections.new("Ship")
        bpy.context.scene.collection.children.link(coll)
    k = Kit(coll)
    tar = pmat("Ship Tar", (0.16, 0.12, 0.1), planks("ship_tar", (0.16, 0.12, 0.1)))
    blue = pmat("Ship Blue", (0.17, 0.26, 0.6), planks("ship_blue", (0.17, 0.26, 0.6), 0.8))
    red = pmat("Ship Red", (0.72, 0.13, 0.09), plain("ship_red", (0.72, 0.13, 0.09), 0.12))
    deck = pmat("Ship Deck", (0.62, 0.45, 0.28), planks("ship_deck", (0.62, 0.45, 0.28), 0.7, rows=12))
    bronze = pmat("Ship Bronze", (0.72, 0.5, 0.22), plain("ship_bronze", (0.72, 0.5, 0.22), 0.18))
    sail = pmat("Ship Sail", (0.93, 0.88, 0.74), stripes("ship_sail"))
    crest_img = bpy.data.images.load(os.path.join(TEX, "ps1_shield.png"), check_existing=True)
    crest = pmat("Ship Crest", (0.17, 0.24, 0.62), crest_img)
    oar = pmat("Ship Oar", (0.7, 0.56, 0.36), plain("ship_oar", (0.7, 0.56, 0.36), 0.15))
    rope = pmat("Ship Rope", (0.45, 0.38, 0.26), plain("ship_rope", (0.45, 0.38, 0.26), 0.2))
    silver = pmat("Ship Silver", (0.7, 0.72, 0.77), plain("ship_silver", (0.7, 0.72, 0.77), 0.1))
    M = [tar, blue, red, deck, bronze, sail, crest, oar, rope, silver]
    r = k.root("Ship_Trireme", 0)

    # ---- the hull, its red line, the deck
    parts = [hull()]
    line = [(halfw(y) * 1.01, y, 1.05) for y in np.linspace(-L2 + 0.6, L2 - 0.6, 30)]
    for s in (1, -1):
        parts.append(withmat(tube([(s * x, y, z) for x, y, z in line], [0.09] * len(line), 4), 2))
        gun = [(s * halfw(y) * 0.98, y, TOP + 0.02) for y in np.linspace(-L2 + 3.6, L2 - 2.6, 30)]
        parts.append(withmat(tube(gun, [0.12] * len(gun), 4), 2))
    deck_out = [(halfw(y) * 0.93, y) for y in np.linspace(-L2 + 2.2, L2 - 1.6, 20)]
    deck_poly = deck_out + [(-x, y) for x, y in reversed(deck_out)]
    parts.append(remap(prism(deck_poly, 0.2, Matrix.Translation((0, 0, DECK))), {0: 3, 1: 0, 2: 1}))
    # ---- the ram: a bronze three-bladed beak at the waterline, and the stem post curling up over the bow
    parts.append(withmat(combine(box((0, -L2 - 1.4, -0.2), (0.6, 3.0, 0.5)), box((0, -L2 - 1.2, 0.25), (1.3, 2.4, 0.12)),
                                 box((0, -L2 - 1.2, -0.62), (1.3, 2.4, 0.12)), box((0, -L2 - 2.75, -0.2), (1.5, 0.3, 1.0))), 4))
    stem = [(0, -L2 + 0.4 - 0.2 * t - 1.2 * t * t, TOP + 0.9 + 2.6 * t) for t in np.linspace(0, 1, 8)]
    parts.append(withmat(tube(stem, lin(0.32, 0.18, 8), 6), 1))
    # ---- the stern: the curled aphlaston fanning up and over, a helm deck, two steering oars
    curl = [(0, L2 - 0.5 + 2.2 * math.sin(t * 1.6), TOP + 1.4 + 3.6 * (1 - math.cos(t * 1.6))) for t in np.linspace(0, 1.6, 12)]
    for dx in (-0.45, 0, 0.45):
        parts.append(withmat(tube([(dx, y, z) for _, y, z in curl], lin(0.28, 0.12, 12), 5), 1))
    parts.append(withmat(sphere((0, curl[-1][1], curl[-1][2]), 0.42, 8, 6), 4))
    parts.append(remap(prism([(-2.2, L2 - 7), (2.2, L2 - 7), (1.7, L2 - 1.5), (-1.7, L2 - 1.5)], 0.25, Matrix.Translation((0, 0, DECK + 0.9))), {0: 3, 1: 0, 2: 2}))
    for s in (1, -1):
        parts.append(withmat(tube([(s * 2.6, L2 - 4.5, DECK + 1.6), (s * 3.3, L2 - 1.5, -0.8)], [0.12, 0.1], 5), 7))
        parts.append(withmat(box((s * 3.35, L2 - 1.2, -1.0), (0.12, 1.4, 0.9)), 7))
    # ---- the outriggers the top oars work from
    for s in (1, -1):
        parts.append(withmat(box((s * 3.15, -1.0, 1.65), (0.6, 24.0, 0.5)), 1))
        parts.append(withmat(box((s * 3.42, -1.0, 1.65), (0.08, 24.2, 0.62)), 2))
    # ---- the hero's crest, big, on both sides of the bow
    S = 7.5
    crest_poly = [(x * S, y * S) for x, y in SHIELD]
    for s in (1, -1):
        y0 = -L2 + 5.2
        ex, ey = Vector((0, -s, 0)), Vector((0, 0, 1))
        ez = ex.cross(ey)
        at = Vector((s * (halfw(y0) + 0.12), y0, 1.55))
        parts.append(remap(prism(crest_poly, 0.12, frame(at, ex, ey, ez)), {0: 6, 1: 1, 2: 9}))
    # ---- round shields along both rails
    for s in (1, -1):
        for i, y in enumerate(np.linspace(-L2 + 6.5, L2 - 7.5, 13)):
            disc = lathe([(0.0, 0.0), (0.46, 0.0), (0.46, 0.06), (0.1, 0.12), (0.0, 0.12)], 10)
            at = Vector((s * (halfw(y) + 0.05), y, TOP - 0.15))
            parts.append(withmat(xf(disc, Matrix.Translation(at) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y')), 4 if i % 2 else 1))   # (facing out)
    # ---- the mast, its yard and stays
    parts.append(withmat(tube([(0, -3.0, DECK), (0, -3.0, DECK + 17.5)], [0.32, 0.22], 8), 7))
    parts.append(withmat(tube([(-8.4, -3.0, DECK + 15.6), (8.4, -3.0, DECK + 15.6)], [0.16, 0.16], 6), 7))
    for a, b in (((0, -3.0, DECK + 17.2), (0, -L2 + 1.0, TOP + 2.8)), ((0, -3.0, DECK + 17.2), (0, L2 - 1.5, TOP + 3.5)),
                 ((0, -3.0, DECK + 17.2), (2.8, -3.0, TOP)), ((0, -3.0, DECK + 17.2), (-2.8, -3.0, TOP))):
        parts.append(withmat(tube([a, b], [0.035, 0.035], 3), 8))
    body = combine(*parts)
    k.part("Ship_Hull", body, M, r, smooth=False)
    # ---- the sail: a great square of striped linen bellied forward, the crest again in the middle (both faces)
    SW, SH, NX, NY = 15.6, 11.0, 8, 6
    V, F, U = [], [], []
    for j in range(NY + 1):
        for i in range(NX + 1):
            u, v = i / NX, j / NY
            belly = math.sin(math.pi * u) * math.sin(math.pi * (0.15 + 0.85 * v)) * 1.3
            V.append(((u - 0.5) * SW, -3.25 - belly, DECK + 15.4 - v * SH))
    for j in range(NY):
        for i in range(NX):
            a = j * (NX + 1) + i
            for f in ((a, a + 1, a + NX + 2, a + NX + 1), (a, a + NX + 1, a + NX + 2, a + 1)):   # (both faces)
                F.append(f); U.append([((V[x][0] / SW) + 0.5, 1 - (DECK + 15.4 - V[x][2]) / SH) for x in f])
    sailg = (V, F, U, [0] * len(F))
    ex, ey = Vector((1, 0, 0)), Vector((0, 0, 1))
    crest_front = remap(prism([(x * 12, y * 12) for x, y in SHIELD], 0.06, frame(Vector((0, -3.25 - 1.32, DECK + 10.2)), -ex, ey, (-ex).cross(ey))), {0: 1, 1: 1, 2: 1})
    k.part("Ship_Sail", combine(sailg, crest_front), [sail, crest], r, smooth=False)
    # ---- the oars: three banks a side, each bank one object hinged along its row (the game rows them)
    for s, side in ((1, "R"), (-1, "L")):
        for b, (z, reach, out) in enumerate(((0.75, 5.0, 2.9), (1.25, 5.8, 3.0), (1.75, 6.6, 3.45))):
            pv = (s * out, -1.0, z)
            oars = []
            for y in np.linspace(-11.5, 9.5, 15):
                y = y + b * 0.45
                a = Vector((s * (out - 0.8), y, z + 0.35))
                e = Vector((s * (out + reach), y + 0.6, -0.35))
                oars.append(withmat(tube([tuple(a), tuple(e)], [0.06, 0.05], 4), 0))
                d = (e - a).normalized()
                blade = box(tuple(e - d * 0.5), (0.08, 0.32, 1.0))
                oars.append(withmat(blade, 0))
            k.part(f"Ship_Oars{side}{b}", combine(*oars), [oar], r, pivot=pv, smooth=False)
    # ---- where the horses stand on deck: two rows of three, facing forward
    for i, (x, y) in enumerate([(-1.1, -8.5), (1.1, -8.5), (-1.1, 1.0), (1.1, 1.0), (-1.1, 7.5), (1.1, 7.5)]):
        k.empty(f"Ship_Stall{i}", (x, y, DECK + 0.1), r)
    # the gangplank's foot (the game lays it down the side to the shore)
    k.empty("Ship_Gang", (3.0, 4.0, DECK + 0.1), r)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("ship.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
