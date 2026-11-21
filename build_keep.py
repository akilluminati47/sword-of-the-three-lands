"""Props for Gharn's keep, built like the hero (lathe/tube/prism, painted nearest textures):
lever, eye target, crystal switch, brazier, wall torch, chest, small key, barred door, pillar,
dining table, chair, chandelier, throne. Moving parts are named pivots (Handle, Lid, Eye, Gem).
Exports game/assets/keep.glb.

Run inside Blender (Blender MCP exec) or: blender -b --python build_keep.py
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
pmat, cloth, plain, fur = (NS[k] for k in ("pmat", "cloth", "plain", "fur"))
H = NS["NS"]
lathe, sphere, tube, prism, box, frame, withmat, combine, beam, xf, mk = (H[k] for k in ("lathe", "sphere", "tube", "prism", "box", "frame", "withmat", "combine", "beam", "xf", "mk"))
save_tex, base, mulf, nz = (H[k] for k in ("save_tex", "base", "mulf", "nz"))
GLB = os.path.join(ROOT, "game", "assets", "keep.glb")
rng = np.random.default_rng(5)


def mv(g, v):
    return xf(g, Matrix.Translation(Vector(v)))


def rot(g, axis, deg):
    return xf(g, Matrix.Rotation(math.radians(deg), 4, axis))


def drum_lid(R, x0, x1, t, zc, segs=8):
    """A chest lid that is a real solid: a half drum over the top (hinge axis along X) with a wall thickness t, closed
    ends, and a hollow underside, so the inside shows when it swings open. Returns (verts, faces, uvs, matidx)."""
    V, F, U = [], [], []

    def ring(x, r):
        i0 = len(V)
        for i in range(segs + 1):
            a = math.pi * i / segs
            V.append((x, r * math.cos(a), zc + r * math.sin(a)))
        return list(range(i0, i0 + segs + 1))

    def face(idx, out, uv):
        # wind it so its normal points along `out` (a direction, or a function of the face centre)
        a, b, c = (Vector(V[k]) for k in idx[:3])
        n = (b - a).cross(c - a)
        cen = sum((Vector(V[k]) for k in idx), Vector()) / len(idx)
        o = out(cen) if callable(out) else Vector(out)
        if n.dot(o) < 0:
            idx, uv = list(reversed(idx)), list(reversed(uv))
        F.append(tuple(idx)); U.append(uv)

    ri = R - t
    O0, O1, I0, I1 = ring(x0, R), ring(x1, R), ring(x0 + t, ri), ring(x1 - t, ri)
    away = lambda c: Vector((0, c.y, c.z - zc))
    toward = lambda c: -Vector((0, c.y, c.z - zc))
    for i in range(segs):
        u0, u1 = i / segs, (i + 1) / segs
        face([O0[i], O1[i], O1[i + 1], O0[i + 1]], away, [(0, u0), (1, u0), (1, u1), (0, u1)])
        face([I0[i], I1[i], I1[i + 1], I0[i + 1]], toward, [(0, u0), (1, u0), (1, u1), (0, u1)])
    disc = lambda ids: [(0.5 + V[k][1] / (2 * R), (V[k][2] - zc) / R) for k in ids]
    face(O0, (-1, 0, 0), disc(O0)); face(O1, (1, 0, 0), disc(O1))
    face(I0, (1, 0, 0), disc(I0)); face(I1, (-1, 0, 0), disc(I1))
    # the rim underneath: a frame between the outer edge and the hollow
    c = len(V)
    for (x, y) in ((x0, -R), (x1, -R), (x1, R), (x0, R), (x0 + t, -ri), (x1 - t, -ri), (x1 - t, ri), (x0 + t, ri)):
        V.append((x, y, zc))
    q = lambda a, b, c_, d: face([c + a, c + b, c + c_, c + d], (0, 0, -1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    q(0, 1, 5, 4); q(1, 2, 6, 5); q(2, 3, 7, 6); q(3, 0, 4, 7)
    return V, F, U, [0] * len(F)


def hollow_box(W, D, H, t, z0=0.0):
    """An open-topped box (a chest's body): floor and four walls, the inside sunk in."""
    return combine(box((0, 0, z0 + t / 2), (W, D, t)),
                   box((0, -D / 2 + t / 2, z0 + H / 2), (W, t, H)), box((0, D / 2 - t / 2, z0 + H / 2), (W, t, H)),
                   box((-W / 2 + t / 2, 0, z0 + H / 2), (t, D - 2 * t, H)), box((W / 2 - t / 2, 0, z0 + H / 2), (t, D - 2 * t, H)))


def stone_tex():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.42, 0.38, 0.46))
    f = 0.85 + 0.2 * nz(32, 32)
    f = np.where((yy % 8 == 0) | (((xx + (yy // 8) * 8) % 16) == 0), f * 0.55, f)
    return save_tex("keep_stone", mulf(a, f))


class Kit:
    def __init__(self, coll):
        self.coll = coll

    def root(self, name, x):
        ob = bpy.data.objects.new(name, None)
        self.coll.objects.link(ob)
        ob.location = (x, 0, 0)
        bpy.context.view_layer.update()
        return ob

    def empty(self, name, at, parent):
        ob = bpy.data.objects.new(name, None)
        self.coll.objects.link(ob)
        ob.location = Vector(at) + parent.matrix_world.translation
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob

    def part(self, name, g, mats, parent, pivot=(0, 0, 0), smooth=True):
        # geometry is given relative to the prop root; pivot too
        root_t = parent.matrix_world.translation if parent.parent is None else parent.parent.matrix_world.translation
        pv = Vector(pivot)
        g = ([tuple(Vector(v) - pv) for v in g[0]], g[1], g[2], g[3])
        ob = mk(name, g, mats, self.coll, smooth=smooth, snap=False)
        ob.location = pv + root_t
        bpy.context.view_layer.update()
        ob.parent = parent
        ob.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.view_layer.update()
        return ob


def make_all():
    coll = bpy.data.collections.get("Keep")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for d in list(bpy.data.meshes):
            if d.users == 0 and d.name.startswith("K_"):
                bpy.data.meshes.remove(d)
    else:
        coll = bpy.data.collections.new("Keep")
        bpy.context.scene.collection.children.link(coll)
    st = stone_tex()
    M = {"stone": pmat("Keep Stone", (0.42, 0.38, 0.46), st), "iron": pmat("Keep Iron", (0.3, 0.3, 0.34), plain("keep_iron", (0.3, 0.3, 0.34), 0.2)),
         "wood": pmat("Keep Wood", (0.38, 0.22, 0.12), plain("keep_wood", (0.38, 0.22, 0.12), 0.25)), "gold": pmat("Keep Gold", (0.85, 0.62, 0.15)),
         "eye": pmat("Keep Eye", (1.0, 0.85, 0.2), emit=1.5), "pupil": pmat("Keep Pupil", (0.05, 0.02, 0.02)),
         "crystal": pmat("Keep Crystal", (0.55, 0.85, 1.0), emit=1.2), "red": pmat("Keep Velvet", (0.5, 0.06, 0.12), cloth("keep_velvet", (0.5, 0.06, 0.12))),
         "bone": pmat("Keep Bone", (0.9, 0.86, 0.75)), "cloth": pmat("Keep Cloth", (0.86, 0.82, 0.7), cloth("keep_cloth", (0.86, 0.82, 0.7)))}
    k = Kit(coll)
    x = 0.0
    # lever: stone base, iron slot, wooden handle with a knob (Handle pivots about X)
    r = k.root("Keep_Lever", x)
    k.part("K_LeverBase", combine(withmat(box((0, 0, 0.35), (0.7, 0.5, 0.7)), 0), withmat(box((0, 0, 0.72), (0.12, 0.42, 0.06)), 1)), [M["stone"], M["iron"]], r)
    h = k.empty("Keep_LeverHandle", (0, 0, 0.72), r)
    k.part("K_LeverStick", combine(withmat(tube([(0, 0, 0.72), (0, -0.25, 1.45)], [0.045, 0.04], 6), 0), withmat(sphere((0, -0.27, 1.5), 0.09, sides=6, rings=4), 1)),
           [M["wood"], M["red"]], h, pivot=(0, 0, 0.72))
    x += 2
    # eye target: carved stone frame, a big staring eye with an iron lid that drops when hit
    r = k.root("Keep_EyeTarget", x)
    k.part("K_EyeFrame", combine(withmat(lathe([(0.55, -0.12), (0.62, 0.0), (0.62, 0.1), (0.45, 0.14)], 10), 0),
                                 *[withmat(rot(lathe([(0.09, 0.0), (0.0, 0.3)], 4), 'Y', 90 * i + 45), 1) for i in range(4)]), [M["stone"], M["gold"]], r)
    ey = k.empty("Keep_EyeBall", (0, 0, 0.0), r)
    k.part("K_Eye", combine(withmat(sphere((0, 0, 0.05), 0.42, sides=10, rings=6, zs=0.5), 0), withmat(lathe([(0.16, 0.24), (0.0, 0.27)], 8), 1)), [M["eye"], M["pupil"]], ey)
    x += 2
    # crystal switch: pedestal with a floating diamond (Gem spins; lights up when struck)
    r = k.root("Keep_Crystal", x)
    k.part("K_CrystalBase", lathe([(0.45, 0.0), (0.4, 0.2), (0.22, 0.3), (0.2, 0.85), (0.32, 0.95), (0.3, 1.02)], 8), [M["stone"]], r)
    gm = k.empty("Keep_CrystalGem", (0, 0, 1.55), r)
    k.part("K_Gem", combine(lathe([(0.0, 1.1), (0.32, 1.55), (0.0, 2.05)], 6)), [M["crystal"]], gm, pivot=(0, 0, 1.55), smooth=False)
    x += 2
    # brazier: tripod and a wide iron bowl (flame drawn in the game)
    r = k.root("Keep_Brazier", x)
    legs = [tube([(math.cos(a) * 0.08, math.sin(a) * 0.08, 0.95), (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.0)], [0.04, 0.035], 5) for a in (0.3, 2.4, 4.5)]
    k.part("K_Brazier", combine(withmat(lathe([(0.12, 0.85), (0.45, 1.0), (0.55, 1.18), (0.5, 1.2)], 10), 0), withmat(combine(*legs), 0)), [M["iron"]], r)
    x += 2
    # wall torch: iron bracket and a wrapped stick (Y+ is the wall)
    r = k.root("Keep_Sconce", x)
    k.part("K_Sconce", combine(withmat(box((0, 0.08, 0), (0.18, 0.06, 0.3)), 0), withmat(tube([(0, 0.06, -0.05), (0, -0.22, 0.25)], [0.025, 0.025], 4), 0),
                               withmat(tube([(0, -0.22, 0.12), (0, -0.25, 0.55)], [0.05, 0.06], 6), 1), withmat(lathe([(0.08, 0.42), (0.09, 0.56)], 6, center=(0, -0.25)), 2)),
           [M["iron"], M["wood"], M["cloth"]], r)
    x += 2
    # chest: wooden box with iron bands; Lid hinges at the back (pivot about X)
    r = k.root("Keep_Chest", x)
    k.part("K_ChestBase", combine(withmat(hollow_box(1.1, 0.7, 0.6, 0.07), 0),
                                  *[withmat(box((dx, sy * 0.36, 0.3), (0.08, 0.02, 0.62)), 1) for dx in (-0.4, 0.4) for sy in (-1, 1)]),
           [M["wood"], M["iron"]], r)
    lid = k.empty("Keep_ChestLid", (0, 0.35, 0.6), r)
    k.part("K_ChestLid", combine(withmat(drum_lid(0.35, -0.55, 0.55, 0.05, 0.6), 0),
                                 withmat(box((0, -0.36, 0.7), (0.16, 0.04, 0.18)), 2)), [M["wood"], M["iron"], M["gold"]], lid, pivot=(0, 0.35, 0.6))
    x += 2
    # small key (floats over the opened chest)
    r = k.root("Keep_Key", x)
    kbow = [(math.cos(t_) * 0.085, 0, 0.47 + math.sin(t_) * 0.085) for t_ in np.linspace(0, 2 * math.pi, 13)]
    k.part("K_Key", combine(tube(kbow, [0.026] * len(kbow), 6, ref=(0, 1, 0), caps=(False, False)), tube([(0, 0, 0.39), (0, 0, 0.0)], [0.025, 0.025], 6),
                            box((0.05, 0, 0.05), (0.1, 0.03, 0.04)), box((0.05, 0, 0.13), (0.08, 0.03, 0.04))), [M["gold"]], r)
    x += 2
    # barred door panel 3 x 4 m (slides up into the wall) and a lock plate
    r = k.root("Keep_Bars", x)
    bars = [tube([(bx, 0, 0), (bx, 0, 4.0)], [0.06, 0.06], 5) for bx in np.linspace(-1.35, 1.35, 8)]
    rails = [beam((-1.5, 0, z), (1.5, 0, z), 0.12, 0.1, (0, -1, 0)) for z in (0.4, 2.0, 3.6)]
    spikes = [lathe([(0.06, 0.0), (0.0, 0.2)], 4, center=(bx, 0)) for bx in np.linspace(-1.35, 1.35, 8)]
    k.part("K_Bars", withmat(combine(*bars, *rails, *[mv(s_, (0, 0, -0.18)) for s_ in spikes]), 0), [M["iron"]], r)
    r = k.root("Keep_Lock", x + 2)
    k.part("K_Lock", combine(withmat(box((0, 0, 0), (0.6, 0.12, 0.7)), 0), withmat(box((0, -0.07, 0.05), (0.12, 0.04, 0.24)), 1)), [M["gold"], M["iron"]], r)
    x += 4
    # pillar with a carved base and capital
    r = k.root("Keep_Pillar", x)
    k.part("K_Pillar", lathe([(0.75, 0.0), (0.75, 0.3), (0.55, 0.45), (0.5, 4.4), (0.62, 4.6), (0.8, 4.8), (0.8, 5.0)], 8, u_rep=2), [M["stone"]], r)
    x += 2.5
    # dining table with a cloth, a chair, a chandelier, the throne
    r = k.root("Keep_Table", x)
    tl = [box((sx * 2.3, sy * 0.7, 0.4), (0.14, 0.14, 0.8)) for sx in (-1, 1) for sy in (-1, 1)]
    k.part("K_Table", combine(withmat(box((0, 0, 0.85), (5.0, 1.8, 0.12)), 0), withmat(combine(*tl), 0), withmat(box((0, 0, 0.92), (5.1, 1.2, 0.02)), 1)), [M["wood"], M["cloth"]], r)
    x += 6
    r = k.root("Keep_Chair", x)
    k.part("K_Chair", combine(withmat(box((0, 0, 0.5), (0.55, 0.55, 0.08)), 0), *[withmat(box((sx * 0.22, sy * 0.22, 0.25), (0.06, 0.06, 0.5)), 0) for sx in (-1, 1) for sy in (-1, 1)],
                              withmat(box((0, 0.25, 1.0), (0.55, 0.06, 1.0)), 0), withmat(box((0, 0.21, 1.05), (0.4, 0.02, 0.7)), 1)), [M["wood"], M["red"]], r)
    x += 1.5
    r = k.root("Keep_Chandelier", x)
    arms = [tube([(0, 0, 0), (math.cos(a) * 0.9, math.sin(a) * 0.9, -0.2)], [0.03, 0.03], 4) for a in np.linspace(0, 2 * math.pi, 7)[:6]]
    cups = [lathe([(0.08, -0.25), (0.1, -0.18)], 6, center=(math.cos(a) * 0.9, math.sin(a) * 0.9)) for a in np.linspace(0, 2 * math.pi, 7)[:6]]
    k.part("K_Chandelier", combine(withmat(lathe([(0.9, -0.05), (0.95, 0.05)], 12, caps=(False, False)), 0), withmat(combine(*arms, *cups), 0), withmat(tube([(0, 0, 0), (0, 0, 3)], [0.02, 0.02], 4), 0)),
           [M["iron"]], r)
    x += 2.5
    r = k.root("Keep_Throne", x)
    k.part("K_Throne", combine(withmat(box((0, 0, 0.25), (2.2, 1.6, 0.5)), 0), withmat(box((0, 0, 0.75), (1.3, 1.0, 0.5)), 1), withmat(box((0, 0.42, 1.9), (1.3, 0.2, 2.6)), 1),
                               *[withmat(lathe([(0.08, 3.2), (0.0, 3.7)], 4, center=(sx * 0.5, 0.42)), 2) for sx in (-1, 0, 1)],
                               *[withmat(box((sx * 0.6, 0, 1.2), (0.12, 0.9, 0.12)), 1) for sx in (-1, 1)], withmat(box((0, 0.3, 1.6), (0.9, 0.04, 1.6)), 3)),
           [M["stone"], M["iron"], M["bone"], M["red"]], r)
    x += 3
    # ---- the Chainshot dungeon
    # big chest: long and iron-bound, gold corners and lock (Lid hinges at the back, like the small one)
    r = k.root("Keep_BigChest", x)
    W, D, Hc = 1.7, 1.05, 0.8
    k.part("K_BigChestBase", combine(withmat(hollow_box(W, D, Hc, 0.08), 0),
                                     *[withmat(box((dx, sy * (D / 2 + 0.01), Hc / 2), (0.1, 0.02, Hc + 0.02)), 1) for dx in (-0.55, 0.55) for sy in (-1, 1)],
                                     *[withmat(box((sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), Hc / 2), (0.13, 0.13, Hc + 0.03)), 2) for sx in (-1, 1) for sy in (-1, 1)],
                                     withmat(box((0, -D / 2 - 0.02, Hc - 0.14), (0.28, 0.05, 0.32)), 2)),
           [M["wood"], M["iron"], M["gold"]], r)
    lid = k.empty("Keep_BigChestLid", (0, D / 2, Hc), r)
    shell = lambda rr, a, b, caps: mv(xf(lathe([(rr, a), (rr, b)], 10, arc=(math.pi / 2, 1.5 * math.pi), caps=caps), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0, 0, Hc))
    k.part("K_BigChestLid", combine(withmat(drum_lid(D / 2, -W / 2, W / 2, 0.06, Hc, 10), 0), *[withmat(shell(D / 2 + 0.025, dx - 0.05, dx + 0.05, (False, False)), 2) for dx in (-0.55, 0.55)],
                                    withmat(box((0, -D / 2 - 0.01, Hc + 0.1), (0.22, 0.05, 0.22)), 2)), [M["wood"], M["iron"], M["gold"]], lid, pivot=(0, D / 2, Hc))
    x += 3
    # the Chainshot: wooden grip, iron barrel (three.js +Z = Blender -Y), chain drum, the claw on the muzzle
    r = k.root("Keep_Chainshot", x)
    drum = xf(lathe([(0.07, -0.055), (0.07, 0.055)], 8), Matrix.Rotation(math.pi / 2, 4, 'Y'))
    k.part("K_Chainshot", combine(withmat(tube([(0, 0.03, -0.04), (0, 0.09, -0.19)], [0.034, 0.03], 6), 0),
                                  withmat(tube([(0, 0.1, 0.05), (0, -0.4, 0.05)], [0.052, 0.046], 7), 1),
                                  withmat(mv(drum, (0, -0.1, -0.04)), 1),
                                  *[withmat(mv(xf(lathe([(0.078, -0.01), (0.078, 0.01)], 8), Matrix.Rotation(math.pi / 2, 4, 'Y')), (dx, -0.1, -0.04)), 2) for dx in (-0.055, 0.055)],
                                  withmat(box((0, -0.22, 0.05), (0.03, 0.3, 0.13)), 1),
                                  withmat(mv(xf(lathe([(0.064, -0.025), (0.064, 0.025)], 7), Matrix.Rotation(math.pi / 2, 4, 'X')), (0, -0.39, 0.05)), 2)),
           [M["wood"], M["iron"], M["gold"]], r)

    def claw(at):   # the hook head along -Y from `at`: a spear point and three swept-back claws
        tip = mv(xf(lathe([(0.05, 0.0), (0.035, 0.07), (0.0, 0.17)], 6), Matrix.Rotation(math.pi / 2, 4, 'X')), at)
        prongs = []
        for i in range(3):
            a = i * 2 * math.pi / 3 + 0.5
            u = Vector((math.cos(a), 0, math.sin(a)))
            pts = [Vector(at) + u * 0.035 + Vector((0, -0.05, 0)), Vector(at) + u * 0.11 + Vector((0, 0.02, 0)), Vector(at) + u * 0.1 + Vector((0, 0.1, 0))]
            prongs.append(tube([tuple(p) for p in pts], [0.022, 0.018, 0.008], 4, ref=(0, 1, 0)))
        return combine(withmat(tip, 0), withmat(combine(*prongs), 0), withmat(mv(xf(lathe([(0.045, -0.03), (0.045, 0.03)], 6), Matrix.Rotation(math.pi / 2, 4, 'X')), at), 1))
    hk = k.empty("Keep_ChainshotHook", (0, -0.42, 0.05), r)
    k.part("K_ChainshotHook", claw((0, -0.42, 0.05)), [M["iron"], M["gold"]], hk, pivot=(0, -0.42, 0.05))
    x += 1.5
    r = k.root("Keep_ChainHook", x)   # the flying head
    k.part("K_ChainHook", claw((0, 0, 0)), [M["iron"], M["gold"]], r)
    x += 1.5

    def rings(c, R, rr):   # two crossed gold rings: the mark of everything the Chainshot can bite
        n = 14
        a = [2 * math.pi * i / n for i in range(n + 1)]
        r1 = tube([(c[0] + R * math.cos(t), c[1], c[2] + R * math.sin(t)) for t in a], [rr] * (n + 1), 5, ref=(0, 1, 0), caps=(False, False))
        r2 = tube([(c[0], c[1] + R * math.cos(t), c[2] + R * math.sin(t)) for t in a], [rr] * (n + 1), 5, ref=(1, 0, 0), caps=(False, False))
        return combine(r1, r2, sphere(c, rr * 2.2, sides=6, rings=4))
    # grapple post: stone foot, a tarred beam, iron cap, crossed gold rings on top
    r = k.root("Keep_GrapplePost", x)
    k.part("K_GrapplePost", combine(withmat(lathe([(0.5, 0.0), (0.45, 0.25), (0.3, 0.35)], 8), 0), withmat(box((0, 0, 1.45), (0.3, 0.3, 2.3)), 1),
                                    withmat(lathe([(0.24, 2.55), (0.26, 2.7), (0.12, 2.8)], 6), 2), withmat(rings((0, 0, 3.15), 0.32, 0.05), 3)),
           [M["stone"], M["wood"], M["iron"], M["gold"]], r)
    x += 2
    # rope ladder's stiffer cousin: two rails and rungs, 4.2 m (hangs from its top)
    r = k.root("Keep_Ladder", x)
    k.part("K_Ladder", combine(*[withmat(box((sx * 0.3, 0, 2.1), (0.08, 0.08, 4.2)), 0) for sx in (-1, 1)],
                               *[withmat(tube([(-0.3, 0, z), (0.3, 0, z)], [0.03, 0.03], 5, ref=(0, 1, 0)), 0) for z in np.arange(0.25, 4.1, 0.38)],
                               *[withmat(box((sx * 0.3, 0, 4.15), (0.12, 0.12, 0.12)), 1) for sx in (-1, 1)]),
           [M["wood"], M["iron"]], r)
    x += 1.5
    # Gharn's shield: spiked iron dome (faces -Y), dark boss plate, the crossed gold rings at its heart
    r = k.root("Keep_GoblinShield", x)
    dome = xf(lathe([(0.62, 0.0), (0.6, 0.07), (0.42, 0.13), (0.0, 0.17)], 10), Matrix.Rotation(math.pi / 2, 4, 'X'))
    rim = xf(lathe([(0.64, -0.03), (0.64, 0.04)], 10, caps=(False, False)), Matrix.Rotation(math.pi / 2, 4, 'X'))
    spikes = [mv(xf(lathe([(0.05, 0.0), (0.0, 0.16)], 4), Matrix.Rotation(math.pi / 2, 4, 'X')), (math.cos(a) * 0.48, -0.06, math.sin(a) * 0.48)) for a in np.linspace(0, 2 * math.pi, 7)[:6] + 0.26]
    k.part("K_GoblinShield", combine(withmat(dome, 0), withmat(rim, 1), withmat(combine(*spikes), 1), withmat(rings((0, -0.26, 0), 0.15, 0.035), 2),
                                     withmat(box((0, 0.08, 0), (0.08, 0.12, 0.4)), 1)), [M["red"], M["iron"], M["gold"]], r)
    x += 2
    # the map (rolled parchment, red tie) and the compass (gold case, white face, red needle)
    r = k.root("Keep_Map", x)
    k.part("K_Map", combine(withmat(tube([(-0.28, 0, 0), (0.28, 0, 0)], [0.07, 0.07], 8, ref=(0, 0, 1)), 0),
                            withmat(tube([(-0.03, 0, 0), (0.03, 0, 0)], [0.075, 0.075], 8, ref=(0, 0, 1)), 1)), [M["cloth"], M["red"]], r)
    x += 1
    r = k.root("Keep_Compass", x)
    case = xf(lathe([(0.17, -0.035), (0.18, 0.0), (0.17, 0.035)], 10), Matrix.Rotation(math.pi / 2, 4, 'X'))
    face = xf(lathe([(0.145, 0.037), (0.0, 0.037)], 10, caps=(False, False)), Matrix.Rotation(math.pi / 2, 4, 'X'))
    k.part("K_Compass", combine(withmat(case, 0), withmat(face, 1), withmat(box((0, -0.045, 0.05), (0.03, 0.01, 0.12)), 2), withmat(box((0, -0.045, -0.05), (0.03, 0.01, 0.12)), 3),
                                withmat(rings((0, 0, 0.21), 0.035, 0.01), 0)), [M["gold"], M["cloth"], M["red"], M["iron"]], r)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("keep.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
