"""Name plates for the HUD, in the logo's style (heavy extruded Georgia Bold, a dark body behind the face),
each face wearing a PS1-style pixel texture colour-coded to its place or its boss:
the lands, the keep and its rooms, the sky base and its rooms, the grottos, every boss, and GAME OVER in red.
Renders game/assets/labels/<slug>.png (cropped, transparent) and labels.json (slug -> [w, h]).

blender -b --python build_labels.py
"""
import json
import math
import os
import re
import sys

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "game", "assets", "labels")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- pixel textures (32 x 32, nearest)
def nz(n=32):
    return rng.random((n, n))


def tile(c, f):
    return np.clip(np.stack([np.full((32, 32), c[0]), np.full((32, 32), c[1]), np.full((32, 32), c[2])], -1) * f[..., None], 0, 1)


def bricks(c, mortar=0.55):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.85 + 0.2 * nz()
    f = np.where((yy % 8 == 0) | (((xx + (yy // 8) * 8) % 16) == 0), f * mortar, f)
    return tile(c, f)


def leaves(c):
    f = 0.75 + 0.35 * nz()
    blot = (np.roll(nz(), 1, 0) + nz()) > 1.45
    f = np.where(blot, f * 0.55, f)
    f = np.where(nz() > 0.94, 1.45, f)
    return tile(c, f)


def sand(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.9 + 0.12 * np.sin(yy * 0.8 + np.sin(xx * 0.4) * 2) + 0.08 * nz()
    return tile(c, f)


def ice(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.85 + 0.1 * nz()
    f = np.where(((xx + yy) % 11 == 0) | ((xx - yy) % 17 == 0), 1.35, f)
    return tile(c, f)


def bark(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.8 + 0.25 * np.sin(xx * 1.3 + np.sin(yy * 0.3) * 1.5) + 0.1 * nz()
    return tile(c, f)


def bands(c):
    yy, xx = np.mgrid[0:32, 0:32]
    b = (yy + (xx >> 2)) % 6
    f = np.where(b < 2, 1.15, np.where(b < 4, 0.7, 0.95)) + 0.06 * nz()
    return tile(c, f)


def scales(c):
    yy, xx = np.mgrid[0:32, 0:32]
    d = np.abs(((xx + (yy // 4 % 2) * 4) % 8) - 4) + (yy % 4)
    f = 0.75 + d * 0.06 + 0.06 * nz()
    return tile(c, f)


def plates(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.85 + 0.15 * nz()
    f = np.where((yy % 16 == 0) | (xx % 16 == 0), f * 0.5, f)
    f = np.where(((yy % 16 == 3) | (yy % 16 == 13)) & ((xx % 8) == 4), 1.5, f)
    return tile(c, f)


def flame(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.7 + 0.5 * (yy / 31) + 0.15 * np.sin(xx * 0.9 + yy * 0.3) + 0.08 * nz()
    return tile(c, f)


def marble(c):
    yy, xx = np.mgrid[0:32, 0:32]
    v = np.abs(np.sin((xx * 0.35 + yy * 0.2) + 2 * np.sin(yy * 0.25)))
    f = 0.95 + 0.1 * nz() - np.where(v < 0.12, 0.35, 0)
    return tile(c, f)


def rock(c):
    f = 0.7 + 0.35 * nz()
    f = np.where(nz() > 0.9, 1.4, f)
    return tile(c, f)


def storm(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.75 + 0.25 * np.sin(yy * 0.5 + xx * 0.2) + 0.08 * nz()
    f = np.where(np.abs(xx - (16 + 6 * np.sin(yy * 0.6))) < 0.8, 1.7, f)
    return tile(c, f)


def gold(c):
    yy, xx = np.mgrid[0:32, 0:32]
    f = 0.85 + 0.25 * np.sin((xx + yy) * 0.3) + 0.08 * nz()
    return tile(c, f)


def cracks(c):
    f = 0.85 + 0.2 * nz()
    yy, xx = np.mgrid[0:32, 0:32]
    f = np.where(np.abs(((xx * 3 + yy * 5) % 23) - 11) < 1, f * 0.45, f)
    return tile(c, f)


# theme: face texture, body colour
T = {
    "hub": (gold((1.0, 0.74, 0.22)), (0.1, 0.04, 0.012)),
    "moss": (leaves((0.42, 0.85, 0.28)), (0.05, 0.1, 0.03)),
    "sand": (sand((1.0, 0.68, 0.3)), (0.16, 0.07, 0.02)),
    "frost": (ice((0.62, 0.9, 1.0)), (0.03, 0.06, 0.14)),
    "keep": (bricks((0.66, 0.52, 0.86)), (0.06, 0.03, 0.09)),
    "sky": (bricks((0.86, 0.9, 1.0), 0.7), (0.1, 0.14, 0.26)),
    "grotto": (rock((0.45, 0.7, 0.66)), (0.02, 0.06, 0.05)),
    "fountain": (marble((1.0, 0.75, 0.9)), (0.18, 0.04, 0.12)),
    "thief": (bands((0.72, 0.4, 0.95)), (0.07, 0.02, 0.1)),
    "boar": (bark((0.66, 0.42, 0.22)), (0.08, 0.04, 0.01)),
    "maw": (scales((1.0, 0.72, 0.36)), (0.14, 0.06, 0.02)),
    "yak": (ice((0.7, 0.95, 1.0)), (0.04, 0.08, 0.16)),
    "gharn": (plates((0.55, 0.9, 0.35)), (0.04, 0.08, 0.02)),
    "wick": (flame((1.0, 0.5, 0.42)), (0.12, 0.03, 0.02)),
    "tallow": (flame((0.55, 0.75, 1.0)), (0.03, 0.05, 0.14)),
    "ember": (flame((0.82, 0.55, 1.0)), (0.08, 0.03, 0.12)),
    "wisp": (storm((0.45, 0.65, 1.0)), (0.03, 0.05, 0.16)),
    "shell": (plates((0.65, 0.68, 0.75)), (0.04, 0.04, 0.06)),
    "shade": (bands((0.55, 0.25, 0.85)), (0.02, 0.0, 0.04)),
    "over": (cracks((1.0, 0.16, 0.12)), (0.12, 0.0, 0.0)),
    "logo": (gold((1.0, 0.8, 0.3)), (0.13, 0.05, 0.015)),
    "combo": (flame((1.0, 0.86, 0.3)), (0.3, 0.05, 0.0)),   # the hit counter: hot gold on a dark red body   # the menus: the logo's gold on dark brown
}
KEEP_ROOMS = ["GATE HALL", "HALL OF EYES", "GUARD ROOM", "THE PIT", "EMBER ROOM", "CRYSTAL ROOM", "STORE ROOM", "WIND HALL",
              "TWISTING HALL", "DINING HALL", "THRONE ROOM", "CHAIN VAULT", "THE CHASM", "LANTERN HALL", "RISING HALL"]
SKY_ROOMS = ["SKY LANDING", "BOOT VAULT", "THE DRIFT", "STORM HALL", "PEG HALL", "WEIGHT ROOM", "THE ANVIL", "IRON NEST", "MIRROR HALL", "CHAIN HALL"]
LABELS = ([("HOLLOWMERE", "hub"), ("MOSSGROVE", "moss"), ("SUNSCAR DUNES", "sand"), ("FROSTREACH", "frost"),
           ("THE HIVE KEEP", "keep"), ("THE SKY BASE", "sky"), ("GROTTO", "grotto"), ("FAIRY FOUNTAIN", "fountain"),
           ("CARAPACE THIEF", "thief"), ("BARKBACK", "boar"), ("DUNEMAW", "maw"), ("FROSTHORN", "yak"), ("LORD GHARN", "gharn"),
           ("WICK", "wick"), ("TALLOW", "tallow"), ("EMBER", "ember"), ("STORM WISP", "wisp"), ("IRON SHELL", "shell"),
           ("SHADE", "shade"), ("GAME OVER", "over"), ("WINGED HORSE", "sky")]
          + [(n, "logo") for n in ["PAUSED", "SAVE GAME", "LOAD GAME", "SETTINGS", "CONTROLS", "OLLO'S CARPET", "CONTINUE?", "PLAY NOW"]]
          + [(n, "hub") for n in ["MOVE", "FIGHT", "ITEMS", "QUICK & MENUS", "HORSES"]]   # the controls page's panel heads, in Hollowmere's gold
          + [(n, "combo") for n in list("0123456789") + ["HITS"]]
          + [(n, "keep") for n in KEEP_ROOMS] + [(n, "sky") for n in SKY_ROOMS])


def slug(s):
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")


def image(name, arr):
    img = bpy.data.images.new(name, 32, 32, alpha=True)
    px = np.concatenate([arr, np.ones((32, 32, 1))], -1)[::-1].reshape(-1)
    img.pixels = px.astype(np.float32).tolist()
    return img


def face_mat(name, arr):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (2.6, 2.6, 2.6)
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = image(name + "_tex", arr)
    tx.interpolation = 'Closest'
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], tx.inputs['Vector'])
    nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
    ec = bsdf.inputs.get('Emission Color') or bsdf.inputs.get('Emission')
    if ec is not None:
        nt.links.new(tx.outputs['Color'], ec)
        bsdf.inputs['Emission Strength'].default_value = 0.45
    bsdf.inputs['Metallic'].default_value = 0.25
    bsdf.inputs['Roughness'].default_value = 0.45
    return m


def flat_mat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 0.7
    return m


def text(body, size, font, mat, extrude, bevel, y, z=0.0):
    cu = bpy.data.curves.new(body, 'FONT')
    cu.body = body
    cu.font = font
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.bevel_resolution = 2
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    ob = bpy.data.objects.new(body, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (0, y, z)
    ob.rotation_euler = (math.radians(90), 0, 0)
    ob.data.materials.append(mat)
    return ob


def setup():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.render.resolution_x, sc.render.resolution_y = 1600, 300
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    try:
        sc.view_settings.view_transform = 'Standard'
    except TypeError:
        pass
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.color = (0.8, 0.75, 0.7)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 14
    cam.location = (0, -20, 0)
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam
    for rot, e in (((math.radians(40), math.radians(-25), math.radians(-30)), 3.2), ((math.radians(-50), math.radians(20), math.radians(160)), 0.8)):
        s = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN'))
        s.data.energy = e
        s.rotation_euler = rot
        sc.collection.objects.link(s)
    return sc


def crop(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    ys, xs = np.nonzero(px[..., 3] > 0.05)
    x0, x1, y0, y1 = max(0, xs.min() - 6), min(w, xs.max() + 7), max(0, ys.min() - 6), min(h, ys.max() + 7)
    sub = px[y0:y1, x0:x1].copy()
    out = bpy.data.images.new("crop", x1 - x0, y1 - y0, alpha=True)
    out.pixels = sub.reshape(-1).tolist()
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(img)
    bpy.data.images.remove(out)
    return [int(x1 - x0), int(y1 - y0)]


def main():
    sc = setup()
    font = bpy.data.fonts.load(r"C:\Windows\Fonts\georgiab.ttf")
    lining = bpy.data.fonts.load(r"C:\Windows\Fonts\cambriab.ttf")   # the hit counter: digits all one height (Georgia's dip and rise)
    mats = {k: (face_mat("face_" + k, v[0]), flat_mat("body_" + k, v[1])) for k, v in T.items()}
    jp = os.path.join(OUT, "labels.json")
    sizes = json.load(open(jp)) if os.path.exists(jp) else {}
    only = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else None   # blender ... -- PAUSED SETTINGS: just those
    for name, theme in LABELS:
        if only and name not in only and theme not in only:
            continue
        for o in [o for o in bpy.data.objects if o.type == 'FONT']:
            bpy.data.objects.remove(o, do_unlink=True)
        face, body = mats[theme]
        fnt = lining if theme == "combo" else font
        text(name, 1.3, fnt, face, 0.06, 0.012, -0.45)
        text(name, 1.3, fnt, body, 0.22, 0.075, 0.06, z=-0.05)
        path = os.path.join(OUT, slug(name) + ".png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        sizes[slug(name)] = crop(path)
        print("label", name, sizes[slug(name)])
    json.dump(sizes, open(jp, "w"), indent=0)


if __name__ == "__main__":
    main()
