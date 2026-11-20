"""The title, built like the rest of the game's art:
  - the swirl emblem (a soft-serve coil on a round base, curl on top), exported to game/assets/title.glb
    and rendered in the game with the PS1 look while brown specks fly together into it
  - the logo: heavy extruded, bevelled lettering (gold faces, dark brown body, black outline),
    rendered to game/assets/logo.png with a transparent background

blender -b --python build_title.py
"""
import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
FOLK = os.path.join(ROOT, "build_folk.py")
NS = {"__file__": FOLK, "__name__": "helpers"}
exec(compile(open(FOLK, encoding="utf-8").read().split("# ---------------------------------------------------------------- the five")[0], FOLK, "exec"), NS)
pmat, plain = NS["pmat"], NS["plain"]
H = NS["NS"]
tube, sphere, combine, withmat, mk = (H[k] for k in ("tube", "sphere", "combine", "withmat", "mk"))
A = os.path.join(ROOT, "game", "assets")


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def swirl():
    """A coil climbing a cone: fat at the bottom, thin at the top, a curl to finish."""
    pts, radii, n, turns = [], [], 90, 2.7
    for i in range(n + 1):
        t = i / n
        a = t * turns * 2 * math.pi
        R = 0.93 * (1 - t) ** 0.85 + 0.05
        pts.append((math.cos(a) * R, math.sin(a) * R, 0.36 + t * 1.42))
        radii.append(0.41 * (1 - 0.7 * t))
    # the curl: up and over
    x, y, z = pts[-1]
    for k, (dx, dy, dz, r) in enumerate([(0.02, 0.05, 0.12, 0.1), (-0.02, 0.1, 0.24, 0.08), (-0.1, 0.12, 0.33, 0.055), (-0.2, 0.09, 0.36, 0.03)]):
        pts.append((x + dx, y + dy, z + dz))
        radii.append(r)
    coil = tube(pts, radii, 10, ref=(0, 0, 1))
    base = sphere((0, 0, 0.3), 0.78, sides=14, rings=7, zs=0.42)
    col = (0.34, 0.18, 0.07)
    mats = [pmat("Swirl", col, plain("swirl_brown", col, 0.22)), pmat("Swirl Dark", (0.22, 0.11, 0.04))]
    coll = bpy.context.scene.collection
    ob = mk("Title_Swirl", combine(withmat(coil, 0), withmat(base, 1)), mats, coll, smooth=True, snap=False)
    return ob


def export_swirl():
    clear()
    ob = swirl()
    for o in bpy.context.scene.objects:
        o.select_set(o is ob)
    path = os.path.join(A, "title.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_animations=False)
    print("title.glb KB", os.path.getsize(path) // 1024)


def principled(name, color, emit=0.0, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = (*color, 1)
    n.inputs['Metallic'].default_value = metal
    n.inputs['Roughness'].default_value = rough
    ec = n.inputs.get('Emission Color') or n.inputs.get('Emission')
    if ec is not None and emit > 0:
        ec.default_value = (*color, 1)
        n.inputs['Emission Strength'].default_value = emit
    return m


def text(body, size, z, font, mat, extrude, bevel, y=0.0, spacing=1.0):
    cu = bpy.data.curves.new(body, 'FONT')
    cu.body = body
    cu.font = font
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.bevel_resolution = 2
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.space_character = spacing
    ob = bpy.data.objects.new(body, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (0, y, z)
    ob.rotation_euler = (math.radians(90), 0, 0)   # face the camera (-Y)
    ob.data.materials.append(mat)
    return ob


def render_logo():
    clear()
    sc = bpy.context.scene
    font = bpy.data.fonts.load(r"C:\Windows\Fonts\georgiab.ttf")
    gold = principled("Logo Gold", (1.0, 0.74, 0.22), emit=0.35, metal=0.55, rough=0.32)
    body = principled("Logo Body", (0.1, 0.04, 0.012), emit=0.0, rough=0.7)
    for line, size, z in (("SWORD OF THE", 0.62, 1.12), ("THREE LANDS", 1.35, 0.0)):
        text(line, size, z, font, gold, 0.06, 0.012, y=-0.45)
        text(line, size, z - 0.05, font, body, 0.22, 0.075, y=0.06)   # the heavy body behind, a little low: depth
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.render.resolution_x, sc.render.resolution_y = 1600, 560
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.use_freestyle = False   # the dark body behind already outlines every letter
    try:
        sc.view_settings.view_transform = 'Standard'
    except TypeError:
        pass
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.color = (0.8, 0.75, 0.7)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 10.2
    cam.location = (0, -20, 0.5)
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam
    for rot, e in (((math.radians(40), math.radians(-25), math.radians(-30)), 3.5), ((math.radians(-50), math.radians(20), math.radians(160)), 0.8)):
        s = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN'))
        s.data.energy = e
        s.rotation_euler = rot
        sc.collection.objects.link(s)
    out = os.path.join(A, "logo.png")
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    # crop to the lettering
    img = bpy.data.images.load(out)
    w, h = img.size
    px = list(img.pixels)
    xs, ys = [], []
    for j in range(0, h, 2):
        for i in range(0, w, 2):
            if px[(j * w + i) * 4 + 3] > 0.05:
                xs.append(i); ys.append(j)
    x0, x1, y0, y1 = max(0, min(xs) - 8), min(w, max(xs) + 8), max(0, min(ys) - 8), min(h, max(ys) + 8)
    cw, ch = x1 - x0, y1 - y0
    out_px = [0.0] * (cw * ch * 4)
    for j in range(ch):
        src = ((y0 + j) * w + x0) * 4
        out_px[j * cw * 4:(j + 1) * cw * 4] = px[src:src + cw * 4]
    crop = bpy.data.images.new("logo_crop", cw, ch, alpha=True)
    crop.pixels = out_px
    crop.filepath_raw = out
    crop.file_format = 'PNG'
    crop.save()
    print("logo.png", cw, ch)


if __name__ == "__main__":
    export_swirl()
    render_logo()
