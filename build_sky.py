"""Act 2 props, built like the hero (lathe/tube/prism, painted nearest textures):
the Float Boots, the Quake Hammer, a hammer peg, a heavy floor switch, the lift pad under the sky base,
and the Iron Shell (the carapace thief's iron cousin: a big plated beetle in named rigid parts that
sky.js animates: Body, Belly, Head, JawL/R, Leg0-5).
Exports game/assets/sky.glb.

Blender is Z-up; three.js +Z (forward) is Blender -Y. The hammer's grip sits at the origin with the
handle along +Z (three.js +Y), so it hangs in the hero's hand like the sword.

Run inside Blender (Blender MCP exec) or: blender -b --python build_sky.py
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
GLB = os.path.join(ROOT, "game", "assets", "sky.glb")


def plate_tex():   # riveted iron plates
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.36, 0.38, 0.42))
    f = 0.85 + 0.18 * nz(32, 32)
    f = np.where((yy % 16 == 0) | (xx % 16 == 0), f * 0.55, f)
    f = np.where(((yy % 16 == 3) | (yy % 16 == 13)) & ((xx % 8) == 4), f * 1.6, f)
    return save_tex("sky_plate", mulf(a, f))


def leather_tex():
    yy, xx = np.mgrid[0:16, 0:16]
    a = base(16, 16, (0.2, 0.42, 0.72))
    f = 0.85 + 0.2 * nz(16, 16)
    f = np.where((yy % 5 == 0), f * 0.75, f)
    return save_tex("sky_leather", mulf(a, f))


def feather(at, side, s=1.0):
    """A swept wing of three feathers on the outside of a boot: outline in the Y-Z plane at x = at.x."""
    out = []
    for i, (ln, up) in enumerate(((0.2, 0.1), (0.17, 0.05), (0.13, 0.0))):
        pts = [(0.0, 0.0), (ln * 0.55, 0.035 + up), (ln, 0.07 + up * 1.3), (ln * 0.8, 0.02 + up * 0.8), (ln * 0.35, -0.025)]
        g = prism([(p[0] * s, p[1] * s) for p in pts], 0.012)
        # outline X -> back along +Y, outline Y -> up along +Z; extrusion (local Z) -> world X
        M = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        g = xf(g, M)
        out.append(mv(g, (at[0] + side * 0.004 * i, at[1] + 0.01 * i, at[2] - 0.035 * i)))
    return combine(*out)


def make_all():
    coll = bpy.data.collections.get("Sky")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        coll = bpy.data.collections.new("Sky")
        bpy.context.scene.collection.children.link(coll)
    pl = plate_tex()
    M = {"leather": pmat("Sky Leather", (0.2, 0.42, 0.72), leather_tex()), "gold": pmat("Sky Gold", (0.9, 0.68, 0.18)),
         "white": pmat("Sky Feather", (0.95, 0.95, 0.92), cloth("sky_feather", (0.95, 0.95, 0.92))),
         "gem": pmat("Sky Gem Crystal", (0.45, 0.95, 1.0), emit=1.6), "sole": pmat("Sky Sole", (0.22, 0.14, 0.1)),
         "wood": pmat("Sky Wood", (0.42, 0.26, 0.14), plain("sky_wood", (0.42, 0.26, 0.14), 0.25)),
         "wrap": pmat("Sky Wrap", (0.55, 0.12, 0.1), cloth("sky_wrap", (0.55, 0.12, 0.1))),
         "iron": pmat("Sky Iron", (0.34, 0.36, 0.42), pl), "stone": pmat("Sky Stone", (0.78, 0.8, 0.88), plain("sky_stone", (0.78, 0.8, 0.88), 0.15)),
         "rune": pmat("Sky Rune Glow", (1.0, 0.6, 0.2), emit=1.8), "belly": pmat("Sky Belly Glow", (1.0, 0.45, 0.2), emit=0.7),
         "eye": pmat("Sky Eye Glow", (1.0, 0.15, 0.1), emit=2.0), "dark": pmat("Sky Dark", (0.12, 0.12, 0.15))}
    k = Kit(coll)
    x = 0.0
    # ---- Float Boots: blue leather, gold cuffs, a white wing on the outside of each, a crystal on the toe
    r = k.root("Sky_Boots", x)
    parts = []
    for sx in (-0.13, 0.13):
        side = 1 if sx > 0 else -1
        parts += [withmat(box((sx, -0.04, 0.015), (0.12, 0.27, 0.03)), 4),
                  withmat(sphere((sx, -0.07, 0.07), 0.065, sides=8, rings=5, sy=1.7, zs=0.75), 0),
                  withmat(lathe([(0.062, 0.04), (0.064, 0.16), (0.07, 0.25), (0.078, 0.29)], 8, center=(sx, 0.015)), 0),
                  withmat(lathe([(0.082, 0.27), (0.088, 0.3), (0.082, 0.33)], 8, center=(sx, 0.015), caps=(False, False)), 1),
                  withmat(sphere((sx, -0.17, 0.085), 0.022, sides=6, rings=4), 3),
                  withmat(feather((sx + side * 0.08, 0.03, 0.26), side, 1.5), 2)]
    k.part("S_Boots", combine(*parts), [M["leather"], M["gold"], M["white"], M["gem"], M["sole"]], r)
    x += 1.5
    # ---- the Quake Hammer: wrapped wooden haft, an iron head: a stone mallet face (+X), a spike on the back (-X), a burning rune
    r = k.root("Sky_Hammer", x)
    head_z = 0.7
    k.part("S_Hammer", combine(
        withmat(tube([(0, 0, -0.14), (0, 0, head_z + 0.1)], [0.028, 0.03], 6), 0),
        withmat(tube([(0, 0, -0.1), (0, 0, 0.14)], [0.034, 0.034], 6), 1),
        withmat(sphere((0, 0, -0.16), 0.045, sides=6, rings=4), 2),
        withmat(mv(xf(lathe([(0.13, -0.17), (0.14, -0.12), (0.14, 0.12), (0.13, 0.17)], 8), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0, 0, head_z)), 2),
        # the mallet face (+X): a stone cap; the back (-X): an iron spike
        withmat(mv(xf(lathe([(0.15, -0.025), (0.15, 0.025)], 8), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0.17, 0, head_z)), 3),
        withmat(mv(xf(lathe([(0.15, 0.0), (0.13, 0.05), (0.0, 0.06)], 8), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0.195, 0, head_z)), 3),
        withmat(mv(xf(lathe([(0.12, 0.0), (0.075, 0.12), (0.0, 0.3)], 6), Matrix.Rotation(-math.pi / 2, 4, 'Y')), (-0.17, 0, head_z)), 2),
        withmat(mv(xf(lathe([(0.143, -0.03), (0.143, 0.03)], 8, caps=(False, False)), Matrix.Rotation(math.pi / 2, 4, 'Y')), (0, 0, head_z)), 4),
        withmat(lathe([(0.045, head_z - 0.2), (0.05, head_z - 0.13)], 6), 2),
    ), [M["wood"], M["wrap"], M["iron"], M["stone"], M["rune"]], r)
    x += 1.5
    # ---- a peg: a fat wooden stake with an iron band and a scuffed flat top (the hammer drives it down)
    r = k.root("Sky_Peg", x)
    k.part("S_Peg", combine(withmat(lathe([(0.3, 0.0), (0.3, 0.85), (0.27, 0.95), (0.0, 0.97)], 8), 0),
                            withmat(lathe([(0.315, 0.62), (0.315, 0.74)], 8, caps=(False, False)), 1),
                            withmat(lathe([(0.315, 0.12), (0.315, 0.22)], 8, caps=(False, False)), 1)), [M["wood"], M["iron"]], r)
    x += 1.5
    # ---- heavy floor switch: a stone ring and an iron plate with the hammer rune (Top sinks when pounded)
    r = k.root("Sky_Plate", x)
    k.part("S_PlateRing", combine(withmat(lathe([(1.25, 0.0), (1.25, 0.14), (1.05, 0.18), (1.0, 0.04)], 12), 0)), [M["stone"]], r)
    tp = k.empty("Sky_PlateTop", (0, 0, 0.0), r)
    k.part("S_PlateTop", combine(withmat(lathe([(0.98, 0.04), (0.98, 0.2), (0.0, 0.2)], 12), 0),
                                 withmat(box((0, 0, 0.205), (0.9, 0.16, 0.012)), 1), withmat(box((0, 0.18, 0.205), (0.16, 0.5, 0.012)), 1),
                                 *[withmat(sphere((math.cos(a) * 0.82, math.sin(a) * 0.82, 0.2), 0.04, sides=5, rings=3), 2) for a in np.linspace(0, 2 * math.pi, 9)[:8]]),
           [M["iron"], M["rune"], M["gold"]], tp)
    x += 3
    # ---- the lift pad under the sky base: a white stone disc, a gold ring, four crystals
    r = k.root("Sky_Lift", x)
    k.part("S_Lift", combine(withmat(lathe([(2.4, 0.0), (2.4, 0.2), (2.2, 0.28), (0.0, 0.28)], 14), 0),
                             withmat(lathe([(1.75, 0.285), (1.95, 0.285)], 14, caps=(False, False)), 1),
                             *[withmat(lathe([(0.12, 0.28), (0.18, 0.6), (0.0, 1.05)], 4, center=(math.cos(a) * 2.05, math.sin(a) * 2.05)), 2) for a in (0.785, 2.356, 3.927, 5.498)]),
           [M["stone"], M["gold"], M["gem"]], r)
    x += 5.5
    # ---- the Iron Shell: a plated beetle ~2.6 m long, facing -Y; named pivots for the game to move
    r = k.root("Sky_Shell", x)
    body = k.empty("Sky_ShellBody", (0, 0, 0.0), r)
    ridge = beam((0, -0.95, 1.12), (0, 1.1, 1.06), 0.1, 0.16, (0, 0, 1))
    k.part("S_ShellBody", combine(withmat(sphere((0, 0.1, 0.7), 1.0, sides=12, rings=7, sx=0.95, sy=1.25, zs=0.62), 0),
                                  withmat(lathe([(1.02, 0.42), (1.05, 0.5), (0.98, 0.56)], 12, center=(0, 0.1), sy=1.27, caps=(False, False)), 1),
                                  withmat(ridge, 1),
                                  *[withmat(sphere((sxx * 0.62, yy, 1.08 - abs(yy) * 0.18), 0.07, sides=5, rings=3), 2) for sxx in (-1, 1) for yy in (-0.6, 0.1, 0.8)],
                                  *[withmat(mv(lathe([(0.1, 0.0), (0.0, 0.18)], 4), (0, yy, 1.24 - abs(yy) * 0.08)), 1) for yy in (-0.45, 0.25, 0.9)]),
           [M["iron"], M["dark"], M["gold"]], body)
    belly = k.empty("Sky_ShellBelly", (0, 0.1, 0.36), r)
    k.part("S_ShellBelly", combine(withmat(sphere((0, 0.1, 0.36), 0.85, sides=10, rings=5, sx=0.95, sy=1.2, zs=0.32), 0),
                                   withmat(mv(lathe([(0.86, -0.012), (0.86, 0.012)], 10, center=(0, 0.1), sy=1.2, caps=(False, False)), (0, 0, 0.36)), 1)),
           [M["belly"], M["dark"]], belly, pivot=(0, 0.1, 0.36))
    head = k.empty("Sky_ShellHead", (0, -1.15, 0.62), r)
    k.part("S_ShellHead", combine(withmat(sphere((0, -1.4, 0.62), 0.42, sides=10, rings=6, sx=1.05, sy=0.9, zs=0.75), 0),
                                  *[withmat(sphere((sxx * 0.2, -1.72, 0.72), 0.08, sides=6, rings=4), 1) for sxx in (-1, 1)],
                                  *[withmat(tube([(sxx * 0.15, -1.5, 0.95), (sxx * 0.32, -1.75, 1.35), (sxx * 0.45, -1.7, 1.55)], [0.035, 0.025, 0.012], 4), 2) for sxx in (-1, 1)]),
           [M["iron"], M["eye"], M["dark"]], head, pivot=(0, -1.15, 0.62))
    for i, sxx in enumerate((-1, 1)):
        jw = k.empty("Sky_ShellJaw" + "LR"[i], (sxx * 0.2, -1.7, 0.45), head)
        k.part("S_ShellJaw" + "LR"[i], withmat(tube([(sxx * 0.2, -1.7, 0.45), (sxx * 0.32, -2.0, 0.4), (sxx * 0.12, -2.25, 0.38)], [0.06, 0.045, 0.01], 5), 0),
               [M["dark"]], jw, pivot=(sxx * 0.2, -1.7, 0.45))
    for i, (sxx, yy) in enumerate([(sx_, y_) for y_ in (-0.6, 0.1, 0.8) for sx_ in (-1, 1)]):
        hip = (sxx * 0.72, yy, 0.5)
        lg = k.empty("Sky_ShellLeg%d" % i, hip, r)
        k.part("S_ShellLeg%d" % i, combine(withmat(tube([hip, (sxx * 1.12, yy + yy * 0.12, 0.72), (sxx * 1.32, yy + yy * 0.2, 0.06)], [0.14, 0.11, 0.07], 6), 0),
                       withmat(lathe([(0.1, 0.0), (0.0, 0.14)], 5, center=(sxx * 1.33, yy + yy * 0.2)), 1)),
               [M["dark"], M["iron"]], lg, pivot=hip)
    return coll


def export(coll):
    objs = set(coll.objects)
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False, export_animations=False,
                              export_yup=True, export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("sky.glb KB", os.path.getsize(GLB) // 1024)


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
