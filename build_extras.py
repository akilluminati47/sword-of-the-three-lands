"""Props for the grottos, the fairy fountain and Ollo's growing riches, built like the hero
(lathe/tube/prism, painted nearest textures):
  Extra_Fish (Body + Tail pivot), Extra_Column (Florentine: plinth, fluted shaft, flared capital, abacus),
  Extra_Arch (a round arch to span two columns), Extra_Fountain (two basins on a pedestal, a finial),
  Extra_Hole (a ring of rough stones round a pit), Extra_CoinPile, Extra_Parasol, Extra_Crown, Extra_Vase, Extra_Target.
Exports game/assets/extras.glb.

blender -b --python build_extras.py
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
pmat, cloth, plain = (NSK[k] for k in ("pmat", "cloth", "plain"))
lathe, sphere, tube, prism, box, combine, withmat, beam, xf, mk = (NSK[k] for k in ("lathe", "sphere", "tube", "prism", "box", "combine", "withmat", "beam", "xf", "mk"))
save_tex, base, mulf, nz = (NSK[k] for k in ("save_tex", "base", "mulf", "nz"))
mv, rot, Kit = NSK["mv"], NSK["rot"], NSK["Kit"]
drum_lid, hollow_box = NSK["drum_lid"], NSK["hollow_box"]
GLB = os.path.join(ROOT, "game", "assets", "extras.glb")
rng = np.random.default_rng(11)


def marble_tex():
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.93, 0.88, 0.86))
    v = np.abs(np.sin((xx * 0.35 + yy * 0.2) + 2 * np.sin(yy * 0.25)))
    f = 0.95 + 0.06 * nz(32, 32) - np.where(v < 0.1, 0.18, 0)
    return save_tex("extra_marble", mulf(a, f))


def scale_tex(c, name):
    yy, xx = np.mgrid[0:16, 0:16]
    d = np.abs(((xx + (yy // 3 % 2) * 2) % 4) - 2) + (yy % 3)
    return save_tex(name, mulf(base(16, 16, c), 0.8 + d * 0.06))


def stripes_tex():
    yy, xx = np.mgrid[0:16, 0:16]
    a = np.where(((xx // 4) % 2 == 0)[..., None], np.array([0.9, 0.2, 0.25, 1.0]), np.array([0.98, 0.9, 0.7, 1.0]))
    return save_tex("extra_stripes", a.astype(np.float32))


def make_all():
    coll = bpy.data.collections.get("Extras")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        coll = bpy.data.collections.new("Extras")
        bpy.context.scene.collection.children.link(coll)
    M = {"marble": pmat("Extra Marble", (0.93, 0.88, 0.86), marble_tex()), "rose": pmat("Extra Rose Marble", (0.9, 0.62, 0.66), plain("extra_rose", (0.9, 0.62, 0.66), 0.12)),
         "gold": pmat("Extra Gold", (0.95, 0.72, 0.2)), "fish": pmat("Extra Fish Scales", (1.0, 0.55, 0.2), scale_tex((1.0, 0.55, 0.2), "extra_fish")),
         "belly": pmat("Extra Fish Belly", (0.98, 0.92, 0.82)), "fin": pmat("Extra Fin", (0.95, 0.35, 0.15)), "eye": pmat("Extra Fish Eye", (0.05, 0.05, 0.06)),
         "rock": pmat("Extra Rock", (0.42, 0.4, 0.36), plain("extra_rock", (0.42, 0.4, 0.36), 0.3)), "dirt": pmat("Extra Dirt", (0.3, 0.22, 0.14), plain("extra_dirt", (0.3, 0.22, 0.14), 0.25)),
         "stripes": pmat("Extra Canopy", (0.9, 0.5, 0.45), stripes_tex()), "wood": pmat("Extra Wood", (0.42, 0.26, 0.14), plain("extra_wood", (0.42, 0.26, 0.14), 0.25)),
         "ruby": pmat("Extra Ruby Gem", (0.95, 0.1, 0.2), emit=1.2), "sapph": pmat("Extra Sapphire Gem", (0.2, 0.4, 1.0), emit=1.2)}
    k = Kit(coll)
    x = 0.0
    # ---- fish: a plump body (faces -Y, three.js +Z), fins; the tail swings on its own pivot
    r = k.root("Extra_Fish", x)
    body = xf(lathe([(0.0, -0.13), (0.045, -0.1), (0.06, -0.02), (0.05, 0.06), (0.025, 0.11), (0.012, 0.13)], 8, sy=0.65), Matrix.Rotation(math.pi / 2, 4, 'X'))
    k.part("X_FishBody", combine(withmat(body, 0), withmat(mv(xf(lathe([(0.0, -0.1), (0.04, -0.02), (0.0, 0.06)], 6, sy=0.5), Matrix.Rotation(math.pi / 2, 4, 'X')), (0, 0, -0.015)), 1),
                                 withmat(prism([(0, 0), (0.05, 0.035), (0.07, 0.0)], 0.006, Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((0, 0.02, 0))), 2),
                                 *[withmat(sphere((sx * 0.03, -0.09, 0.012), 0.009, sides=5, rings=3), 3) for sx in (-1, 1)]),
           [M["fish"], M["belly"], M["fin"], M["eye"]], r)
    tl = k.empty("Extra_FishTail", (0, 0.12, 0), r)
    k.part("X_FishTail", withmat(prism([(0, 0), (-0.045, 0.08), (0.0, 0.055), (0.045, 0.08)], 0.006, Matrix.Translation((0, 0.12, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(math.pi / 2, 4, 'Z')), 0),
           [M["fin"]], tl, pivot=(0, 0.12, 0))
    x += 1
    # ---- a Florentine column: square plinth, torus mouldings, a fluted shaft with entasis, a flared capital, abacus
    r = k.root("Extra_Column", x)
    n = 24
    prof = []
    for zi, zz in enumerate(np.linspace(0.45, 3.35, 12)):
        rr = 0.27 - 0.03 * ((zz - 0.45) / 2.9) ** 1.5
        prof.append((rr, zz))
    shaft = lathe(prof, n, u_rep=3)
    V, F, U, Mi = shaft
    V = [(vx * (1.0 if (i % n) % 2 == 0 else 0.9), vy * (1.0 if (i % n) % 2 == 0 else 0.9), vz) for i, (vx, vy, vz) in enumerate(V)]   # fluting
    shaft = (V, F, U, Mi)
    k.part("X_Column", combine(withmat(box((0, 0, 0.12), (0.8, 0.8, 0.24)), 0),
                               withmat(lathe([(0.36, 0.24), (0.38, 0.29), (0.36, 0.34), (0.3, 0.36), (0.32, 0.4), (0.29, 0.45)], 16), 0),
                               withmat(shaft, 0),
                               withmat(lathe([(0.25, 3.35), (0.3, 3.4), (0.27, 3.45), (0.3, 3.55), (0.42, 3.75), (0.46, 3.82)], 16), 1),
                               *[withmat(sphere((math.cos(a) * 0.42, math.sin(a) * 0.42, 3.72), 0.07, sides=6, rings=4), 2) for a in np.linspace(0, 2 * math.pi, 9)[:8] + math.pi / 8],
                               withmat(box((0, 0, 3.9), (0.98, 0.98, 0.16)), 0)),
           [M["marble"], M["rose"], M["gold"]], r)
    x += 1.5
    # ---- a round arch spanning 3 m between column centres (sits on the abaci)
    r = k.root("Extra_Arch", x)
    pts = [(-1.5 + 1.5 * (1 - math.cos(t)), 0, 3.98 + 1.5 * math.sin(t)) for t in np.linspace(0, math.pi, 13)]
    k.part("X_Arch", combine(withmat(tube(pts, [0.2] * len(pts), 4, ref=(0, 1, 0), caps=(True, True)), 0),
                             withmat(box((0, 0, 5.75), (3.6, 0.5, 0.35)), 1)), [M["marble"], M["rose"]], r)
    x += 4
    # ---- the fountain: a wide basin, a pedestal, a smaller bowl, a finial (water drawn in the game)
    r = k.root("Extra_Fountain", x)
    k.part("X_Fountain", combine(withmat(lathe([(1.9, 0.0), (2.0, 0.1), (2.0, 0.55), (1.85, 0.6), (1.75, 0.3), (0.0, 0.3)], 18), 0),
                                 withmat(lathe([(0.35, 0.3), (0.28, 0.6), (0.2, 1.2), (0.32, 1.35)], 10), 1),
                                 withmat(lathe([(0.32, 1.35), (0.85, 1.45), (0.95, 1.7), (0.85, 1.72), (0.7, 1.55), (0.0, 1.55)], 14), 0),
                                 withmat(lathe([(0.1, 1.55), (0.08, 2.0), (0.16, 2.1), (0.0, 2.35)], 8), 2)),
           [M["marble"], M["rose"], M["gold"]], r)
    x += 5
    # ---- the hole: a ring of rough stones and dirt round a dark pit (the dark is the game's)
    r = k.root("Extra_Hole", x)
    stones = []
    for i, a in enumerate(np.linspace(0, 2 * math.pi, 15)[:14]):
        rr = 1.05 + rng.uniform(-0.05, 0.08)
        stones.append(mv(xf(sphere((0, 0, 0), 0.2 + rng.uniform(0, 0.08), sides=5, rings=3, zs=0.55), Matrix.Rotation(a, 4, 'Z')), (math.cos(a) * rr, math.sin(a) * rr, 0.04)))
    k.part("X_Hole", combine(withmat(lathe([(1.35, 0.0), (1.2, 0.06), (0.92, 0.03), (0.86, -0.25)], 16, caps=(False, False)), 1), withmat(combine(*stones), 0)),
           [M["rock"], M["dirt"]], r, smooth=False)
    x += 3
    # ---- Ollo's riches: a coin pile, a striped parasol, a gold crown, a gold vase
    r = k.root("Extra_CoinPile", x)
    coins = [mv(lathe([(0.07, 0.0), (0.07, 0.012)], 8), (rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), 0.0)) for _ in range(8)]
    k.part("X_CoinPile", combine(withmat(lathe([(0.32, 0.0), (0.26, 0.08), (0.16, 0.16), (0.06, 0.21), (0.0, 0.22)], 10), 0), withmat(combine(*coins), 0)), [M["gold"]], r)
    x += 1.2
    r = k.root("Extra_Parasol", x)
    k.part("X_Parasol", combine(withmat(tube([(0, 0, 0), (0, 0, 2.6)], [0.035, 0.03], 6), 0),
                                withmat(lathe([(1.25, 2.15), (0.9, 2.4), (0.0, 2.75)], 12, u_rep=1, caps=(False, False)), 1),
                                withmat(lathe([(1.26, 2.13), (1.26, 2.17)], 12, caps=(False, False)), 2),
                                withmat(sphere((0, 0, 2.78), 0.06, sides=6, rings=4), 2)), [M["wood"], M["stripes"], M["gold"]], r)
    x += 3
    r = k.root("Extra_Crown", x)
    k.part("X_Crown", combine(withmat(lathe([(0.11, 0.0), (0.12, 0.05), (0.11, 0.07)], 10, caps=(False, False)), 0),
                              *[withmat(mv(lathe([(0.03, 0.0), (0.0, 0.07)], 4), (math.cos(a) * 0.11, math.sin(a) * 0.11, 0.06)), 0) for a in np.linspace(0, 2 * math.pi, 6)[:5]],
                              *[withmat(sphere((math.cos(a) * 0.118, math.sin(a) * 0.118, 0.035), 0.016, sides=5, rings=3), 1 if i % 2 else 2) for i, a in enumerate(np.linspace(0, 2 * math.pi, 6)[:5] + 0.63)]),
           [M["gold"], M["ruby"], M["sapph"]], r)
    x += 1
    r = k.root("Extra_Vase", x)
    k.part("X_Vase", combine(withmat(lathe([(0.12, 0.0), (0.18, 0.12), (0.2, 0.25), (0.1, 0.42), (0.08, 0.5), (0.13, 0.56)], 10), 0),
                             withmat(lathe([(0.205, 0.22), (0.205, 0.27)], 10, caps=(False, False)), 1)), [M["gold"], M["ruby"]], r)
    x += 1
    # ---- the money: a cut gem (table, crown, girdle, pavilion to a point), flat facets so it flashes as it
    # spins; the game tints it green, blue or gold by value
    r = k.root("Extra_Gem", x)
    k.part("X_Gem", combine(withmat(lathe([(0.0, -0.17), (0.06, -0.1), (0.12, 0.0), (0.12, 0.018), (0.095, 0.05), (0.06, 0.07), (0.0, 0.07)], 8), 0)),
           [pmat("Extra Gem", (0.9, 0.95, 1.0))], r, smooth=False)
    x += 1
    # ---- a magic flask: round glass belly, a neck, a cork (the glowing magic inside is the game's)
    r = k.root("Extra_Flask", x)
    k.part("X_Flask", combine(withmat(lathe([(0.0, 0.0), (0.06, 0.005), (0.095, 0.04), (0.105, 0.09), (0.085, 0.14), (0.04, 0.17), (0.032, 0.215), (0.045, 0.225), (0.045, 0.235)], 10, caps=(False, False)), 0),
                              withmat(lathe([(0.036, 0.215), (0.04, 0.25), (0.03, 0.27), (0.0, 0.272)], 6), 1)),
           [pmat("Extra Glass", (0.8, 0.95, 1.0)), M["wood"]], r)
    x += 1
    iron = pmat("Extra Iron", (0.26, 0.25, 0.28), plain("extra_iron", (0.26, 0.25, 0.28), 0.2))
    flame = pmat("Extra Lantern Glow", (1.0, 0.72, 0.3), emit=1.6)
    # ---- a hanging lantern for the chains over the pits: a ring on top, a cap, an iron cage round warm glass, a base
    r = k.root("Extra_Lantern", x)
    bars = [withmat(tube([(math.cos(a) * 0.15, math.sin(a) * 0.15, -0.3), (math.cos(a) * 0.15, math.sin(a) * 0.15, -0.06)], [0.016, 0.016], 4), 0) for a in np.linspace(0, 2 * math.pi, 7)[:6]]
    ring = [(math.cos(t) * 0.05, 0, 0.05 + math.sin(t) * 0.05) for t in np.linspace(0, 2 * math.pi, 9)]
    k.part("X_Lantern", combine(withmat(tube(ring, [0.014] * len(ring), 4, ref=(0, 1, 0), caps=(False, False)), 0),
                                withmat(lathe([(0.03, 0.0), (0.2, -0.07), (0.18, -0.09), (0.0, -0.09)], 8), 0),
                                *bars, withmat(lathe([(0.0, -0.08), (0.12, -0.1), (0.12, -0.28), (0.0, -0.3)], 8), 1),
                                withmat(lathe([(0.0, -0.3), (0.19, -0.31), (0.17, -0.36), (0.06, -0.4), (0.0, -0.42)], 8), 0)),
           [iron, flame], r)
    x += 1
    # ---- one chain link (the game strings them down from the ceiling)
    r = k.root("Extra_ChainLink", x)
    loop = [(math.cos(t) * 0.035, 0, math.sin(t) * 0.06) for t in np.linspace(0, 2 * math.pi, 11)]
    k.part("X_ChainLink", combine(withmat(tube(loop, [0.012] * len(loop), 4, ref=(0, 1, 0), caps=(False, False)), 0)), [iron], r)
    x += 1
    # ---- the boss chest: the third kind. Deep red and gold, a crowned plate with a red gem on the front, a round lid
    # (the lid hinges at the back like the others)
    r = k.root("Extra_BossChest", x)
    red = pmat("Extra Boss Red", (0.55, 0.06, 0.1), plain("extra_bossred", (0.55, 0.06, 0.1), 0.18))
    W, D, Hc = 1.5, 1.0, 0.75
    crown = [(-0.16, 0.0), (0.16, 0.0), (0.16, 0.12), (0.1, 0.06), (0.05, 0.16), (0.0, 0.08), (-0.05, 0.16), (-0.1, 0.06), (-0.16, 0.12)]
    rim = combine(*[box((0, sy * (D / 2 + 0.01), Hc - 0.04), (W + 0.04, 0.06, 0.08)) for sy in (-1, 1)],
                  *[box((sx * (W / 2 + 0.01), 0, Hc - 0.04), (0.06, D + 0.04, 0.08)) for sx in (-1, 1)])
    k.part("X_BossChestBase", combine(withmat(hollow_box(W, D, Hc, 0.08), 0),
                                      withmat(box((0, 0, 0.05), (W + 0.06, D + 0.06, 0.1)), 1), withmat(rim, 1),
                                      *[withmat(box((sx * (W / 2 - 0.04), sy * (D / 2 - 0.04), Hc / 2), (0.12, 0.12, Hc + 0.04)), 1) for sx in (-1, 1) for sy in (-1, 1)],
                                      withmat(prism(crown, 0.04, Matrix.Translation((0, -D / 2 - 0.03, Hc - 0.42)) @ Matrix.Rotation(math.pi / 2, 4, 'X')), 1),
                                      withmat(sphere((0, -D / 2 - 0.07, Hc - 0.3), 0.06, sides=6, rings=4), 2)),
           [red, M["gold"], M["ruby"]], r)
    lid = k.empty("Extra_BossChestLid", (0, D / 2, Hc), r)
    shell = lambda rr, a, b: mv(xf(lathe([(rr, a), (rr, b)], 10, arc=(math.pi / 2, 1.5 * math.pi), caps=(False, False)), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0, 0, Hc))
    k.part("X_BossChestLid", combine(withmat(drum_lid(D / 2, -W / 2, W / 2, 0.06, Hc, 10), 0), *[withmat(shell(D / 2 + 0.03, dx - 0.06, dx + 0.06), 1) for dx in (-0.5, 0, 0.5)],
                                     withmat(box((0, -D / 2 - 0.01, Hc + 0.12), (0.26, 0.06, 0.24)), 1)), [red, M["gold"]], lid, pivot=(0, D / 2, Hc))
    x += 3
    # ---- the boss key: big and gold, a ring bow with a red gem, a long shaft, a toothed bit
    r = k.root("Extra_BossKey", x)
    bow = [(math.cos(t) * 0.11, 0, 0.42 + math.sin(t) * 0.11) for t in np.linspace(0, 2 * math.pi, 13)]
    k.part("X_BossKey", combine(withmat(tube(bow, [0.03] * len(bow), 5, ref=(0, 1, 0), caps=(False, False)), 0),
                                withmat(sphere((0, 0, 0.42), 0.055, sides=6, rings=4), 1),
                                withmat(tube([(0, 0, 0.3), (0, 0, -0.3)], [0.032, 0.03], 6, caps=(True, True)), 0),
                                withmat(box((0.07, 0, -0.24), (0.12, 0.04, 0.06)), 0), withmat(box((0.06, 0, -0.12), (0.09, 0.04, 0.05)), 0),
                                withmat(lathe([(0.05, 0.27), (0.05, 0.31)], 8), 0)), [M["gold"], M["ruby"]], r)
    x += 1
    # ---- a black wing for Gharn's horse, built like a bird's: an arm (shoulder to wrist) and a hand hinged at the wrist
    # (X_WingHand, so it can fold back). Spread flat: the bones along +X, the feathers trailing back (+Y, three.js -Z):
    # coverts on top, secondaries on the arm, primaries fanning from the hand
    r = k.root("Extra_Wing", x)
    bone = pmat("Extra Wing Bone", (0.09, 0.07, 0.11), plain("extra_wing_bone", (0.09, 0.07, 0.11), 0.15))
    flight = pmat("Extra Feather", (0.05, 0.045, 0.065), plain("extra_feather", (0.05, 0.045, 0.065), 0.18))
    covert = pmat("Extra Feather Covert", (0.1, 0.08, 0.13), plain("extra_covert", (0.1, 0.08, 0.13), 0.18))
    tip = pmat("Extra Feather Tip", (0.2, 0.09, 0.3))
    SH, EL, WR, TP = Vector((0, 0, 0)), Vector((0.46, -0.05, 0.04)), Vector((0.9, 0.02, 0.02)), Vector((1.42, 0.1, -0.02))

    def feather(root, ang, ln, w, z, mat):
        """a flat feather from `root`, pointing back (+Y) turned `ang` toward +X; `z` lifts it (layers don't fight)"""
        prof = [(-w, 0.04), (w, 0.04), (w * 0.85, -ln * 0.82), (0, -ln), (-w * 0.85, -ln * 0.82)]
        return withmat(prism(prof, 0.016, Matrix.Translation(root + Vector((0, 0, z))) @ Matrix.Rotation(math.pi - ang, 4, 'Z')), mat)

    def edge(a, b, c, t):   # along the leading edge a-b-c
        return a.lerp(b, t * 2) if t < 0.5 else b.lerp(c, t * 2 - 1)
    arm = [withmat(tube([SH, EL, WR], [0.075, 0.058, 0.045], 6), 0)]
    for i in range(9):   # secondaries: short by the body, longest mid-arm
        t = i / 8
        arm.append(feather(edge(SH, EL, WR, 0.06 + t * 0.92), 0.04 + t * 0.2, 0.56 + 0.22 * math.sin(t * math.pi * 0.85), 0.075, -0.004 * i, 1))
    for i in range(7):   # coverts over their roots
        t = i / 6
        arm.append(feather(edge(SH, EL, WR, 0.04 + t * 0.9), 0.08 + t * 0.15, 0.3 + 0.06 * math.sin(t * math.pi), 0.07, 0.03, 2))
    arm_ob = k.part("X_Wing", combine(*arm), [bone, flight, covert], r)
    hand = [withmat(tube([WR, TP], [0.045, 0.022], 6), 0)]
    for i in range(7):   # primaries: from straight back at the wrist to swept out at the tip; the outer two tipped violet
        t = i / 6
        hand.append(feather(WR.lerp(TP, 0.05 + t * 0.9), 0.3 + t * 0.95, 0.72 + 0.2 * math.sin(t * math.pi * 0.8), 0.068, -0.03 - 0.005 * i, 3 if i >= 5 else 1))
    for i in range(4):
        t = i / 3
        hand.append(feather(WR.lerp(TP, 0.05 + t * 0.75), 0.35 + t * 0.6, 0.3, 0.06, 0.02, 2))
    k.part("X_WingHand", combine(*hand), [bone, flight, covert, tip], arm_ob, pivot=tuple(WR))
    x += 2
    # ---- Gharn's longsword: the grip at the origin, the blade up +Z (three.js +Y); a wide crossguard, a red gem
    r = k.root("Extra_Longsword", x)
    steel = pmat("Extra Steel", (0.78, 0.8, 0.86), plain("extra_steel", (0.78, 0.8, 0.86), 0.1))
    dark = pmat("Extra Grip", (0.18, 0.08, 0.06), plain("extra_grip", (0.18, 0.08, 0.06), 0.2))
    blade = prism([(-0.045, 0.0), (0.045, 0.0), (0.04, 1.18), (0.0, 1.32), (-0.04, 1.18)], 0.018, Matrix.Translation((0, 0.009, 0.16)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    k.part("X_Longsword", combine(withmat(blade, 0),
                                  withmat(box((0, 0, 0.15), (0.42, 0.06, 0.05)), 1),
                                  *[withmat(sphere((sx * 0.22, 0, 0.15), 0.035, sides=5, rings=3), 1) for sx in (-1, 1)],
                                  withmat(tube([(0, 0, 0.13), (0, 0, -0.16)], [0.026, 0.024], 6), 2),
                                  withmat(sphere((0, 0, -0.19), 0.045, sides=6, rings=4), 1),
                                  withmat(sphere((0, -0.035, 0.15), 0.028, sides=5, rings=3), 3)),
           [steel, M["gold"], dark, M["ruby"]], r)
    x += 2
    # ---- the ocarina Ollo gives with the horse: a sweet-potato ocarina in Discord blurple (#5865F2; linear values below),
    # a mouthpiece at one end, finger holes cut into the shell on top and two thumb holes under it (recessed, dark
    # inside: the shell is boolean-cut, nothing sticks out). Its tune calls the horse
    blurple = pmat("Extra Ocarina", (0.098, 0.131, 0.888))   # (made once: both ocarinas share them)
    holes = pmat("Extra Ocarina Holes", (0.01, 0.01, 0.03))
    def ocarina(rname, x, ring):
        r = k.root(rname, x)
        A, B, C = 0.06 * 1.55, 0.06, 0.06 * 0.62   # the shell's half-sizes
        shell = k.part("X_Ocarina", withmat(sphere((0, 0, 0), 0.06, sides=20, rings=12, zs=0.62, sx=1.55, sy=1.0), 0), [blurple, holes], r)
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = shell
        shell.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=1e-5)   # (closed at the poles, so the cut is clean)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        if len(shell.data.materials) < 2:
            shell.data.materials.append(holes)

        def hole(hx, hy, hr_, up=True):
            """a blind cylinder down the shell's normal at (hx, hy): 4 mm deep"""
            z = C * math.sqrt(max(0.0, 1 - (hx / A) ** 2 - (hy / B) ** 2)) * (1 if up else -1)
            n = Vector((hx / A ** 2, hy / B ** 2, z / C ** 2)).normalized()
            pt = Vector((hx, hy, z))
            return withmat(tube([tuple(pt + n * 0.012), tuple(pt - n * 0.004)], [hr_, hr_], 10), 0)
        top = [((-0.03, -0.02), 0.0085), ((0.0, -0.025), 0.0085), ((0.03, -0.02), 0.0085), ((-0.03, 0.02), 0.0085), ((0.0, 0.025), 0.0085), ((0.03, 0.02), 0.0085), ((0.055, 0.0), 0.0065)]
        cuts = [hole(hx, hy, hr_) for (hx, hy), hr_ in top] + [hole(hx, 0.0, 0.0075, up=False) for hx in (-0.02, 0.02)]
        cutter = mk("X_OcarinaCut", combine(*cuts), [holes], coll, smooth=False, snap=False)
        cutter.location = shell.matrix_world.translation.copy()
        bpy.context.view_layer.update()
        bm_ = shell.modifiers.new("holes", 'BOOLEAN')
        bm_.operation = 'DIFFERENCE'
        bm_.object = cutter
        bm_.solver = 'EXACT'
        try:
            bm_.material_mode = 'TRANSFER'
        except Exception:
            pass
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(shell.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        shell.modifiers.clear()
        old = shell.data
        shell.data = me
        if not me.materials:
            me.materials.append(blurple)
            me.materials.append(holes)
        bpy.data.meshes.remove(old)
        bpy.data.objects.remove(cutter, do_unlink=True)
        # the hole walls and floors (the cut faces, under the shell's surface) go dark
        for poly in shell.data.polygons:
            q = poly.center
            if (q.x / A) ** 2 + (q.y / B) ** 2 + (q.z / C) ** 2 < 0.93:
                poly.material_index = 1
        for poly in shell.data.polygons:
            poly.use_smooth = True
        mouth = tube([(-0.075, 0, 0.005), (-0.13, 0, 0.012)], [0.024, 0.017], 8)
        tip = sphere((0.088, 0, 0.0), 0.022, sides=8, rings=5, zs=0.8)
        k.part("X_OcarinaEnds", combine(withmat(mouth, 0), withmat(tip, 0), withmat(tube([(-0.1285, 0, 0.012), (-0.1306, 0, 0.012)], [0.009, 0.009], 8), 1)), [blurple, holes], r)
        if ring:   # the gold ring: a band round the soundhole end, flush on the shell (it follows the oval, a hair proud)
            xs, n_, out = (0.065, 0.071, 0.077), 20, 1.035
            V_, F_ = [], []
            for xi in xs:
                f_ = math.sqrt(max(0.0, 1 - (xi / A) ** 2))
                for i in range(n_):
                    a_ = 2 * math.pi * i / n_
                    V_.append((xi, B * f_ * out * math.cos(a_), C * f_ * out * math.sin(a_)))
            U_ = []
            for j in range(len(xs) - 1):
                for i in range(n_):
                    i1 = (i + 1) % n_
                    F_.append((j * n_ + i, j * n_ + i1, (j + 1) * n_ + i1, (j + 1) * n_ + i))
                    U_.append([(i / n_, 0), ((i + 1) / n_, 0), ((i + 1) / n_, 1), (i / n_, 1)])
            k.part("X_OcarinaRing", (V_, F_, U_, [0] * len(F_)), [M["gold"]], r)
    # the plain one, and the one Ollo's winged horse comes with: the same, with a gold ring round the soundhole end
    ocarina("Extra_Ocarina", x, False)
    x += 1
    ocarina("Extra_OcarinaGold", x, True)
    x += 1
    # ---- the "!" over someone with news: a fat gold bar tapering down to a point, a gold dot under it, a dark rim
    # (the game spins and bobs it over their head)
    r = k.root("Extra_Bang", x)
    goldtex = pmat("Extra Bang Gold", (1.0, 0.78, 0.2), plain("extra_bang_gold", (1.0, 0.78, 0.2), 0.16))
    bar = lathe([(0.0, 0.26), (0.05, 0.27), (0.085, 0.36), (0.1, 0.62), (0.095, 0.7), (0.0, 0.72)], 6)
    dot = sphere((0, 0, 0.1), 0.085, sides=6, rings=4)
    k.part("X_Bang", combine(withmat(bar, 0), withmat(dot, 0)), [goldtex], r, smooth=False)
    x += 1
    # ---- a carrot (the horse's stamina, drawn on the HUD): a ridged orange root, a green crown of leaves
    r = k.root("Extra_Carrot", x)
    orange = pmat("Extra Carrot", (1.0, 0.5, 0.12), plain("extra_carrot", (1.0, 0.5, 0.12), 0.18))
    leaf = pmat("Extra Carrot Leaf", (0.3, 0.7, 0.2), plain("extra_carrot_leaf", (0.3, 0.7, 0.2), 0.2))
    root = lathe([(0.0, 0.0), (0.02, 0.06), (0.045, 0.2), (0.06, 0.34), (0.055, 0.4), (0.03, 0.42), (0.0, 0.42)], 7)
    leaves = [prism([(0, 0), (0.025, 0.12), (0.0, 0.2), (-0.025, 0.12)], 0.01, Matrix.Translation((0, 0, 0.4)) @ Matrix.Rotation(math.radians(a_), 4, 'Z') @ Matrix.Rotation(math.radians(70), 4, 'X') @ Matrix.Rotation(math.radians(18), 4, 'Y'))
              for a_ in (0, 120, 240)]
    k.part("X_Carrot", combine(withmat(root, 0), withmat(combine(*leaves), 1)), [orange, leaf], r, smooth=False)
    x += 1
    # ---- the Sunscar tournament's target: a giant fired-clay bullseye. Five stacked discs, each a little thicker, so
    # every ring stands proud of the one round it: a terracotta rim, cream slip, umber, slip again, an ochre boss.
    # The face looks -Y (three.js +Z), its centre 2.2 m up, on a wooden A-frame with a prop leg behind
    r = k.root("Extra_Target", x)
    clay = lambda nm, c, n: pmat("Extra " + nm, c, plain("extra_" + nm.lower().replace(" ", "_"), c, n))
    rings = [(1.6, 0.30, clay("Terracotta", (0.74, 0.36, 0.21), 0.24)), (1.24, 0.335, clay("Clay Slip", (0.93, 0.83, 0.62), 0.14)),
             (0.94, 0.365, clay("Clay Umber", (0.42, 0.2, 0.12), 0.2)), (0.64, 0.395, clay("Clay Slip2", (0.95, 0.86, 0.66), 0.12)),
             (0.34, 0.44, clay("Clay Ochre", (0.8, 0.24, 0.12), 0.18))]
    circ = lambda R_, n=20: [(R_ * math.cos(a_), R_ * math.sin(a_)) for a_ in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    discs = [withmat(prism(circ(R_, 20 if R_ > 0.5 else 12), d_, Matrix.Translation((0, 0.2 - d_ / 2, 2.2)) @ Matrix.Rotation(math.pi / 2, 4, 'X')), i)
             for i, (R_, d_, _) in enumerate(rings)]
    legs = [withmat(tube([(sx * 1.15, 0.55, 0.0), (sx * 0.55, 0.32, 3.1)], [0.07, 0.06], 5), 5) for sx in (-1, 1)]
    bar = withmat(tube([(-0.95, 0.47, 1.0), (0.95, 0.47, 1.0)], [0.05, 0.05], 5), 5)
    prop = withmat(tube([(0.0, 1.5, 0.0), (0.0, 0.34, 2.7)], [0.065, 0.055], 5), 5)
    k.part("X_Target", combine(*discs, *legs, bar, prop), [m_ for _, _, m_ in rings] + [M["wood"]], r, smooth=False)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("extras.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
