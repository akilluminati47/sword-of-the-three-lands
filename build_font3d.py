"""The 3D font: every letter, digit and mark in the logo's style (heavy extruded Georgia Bold, gold face, dark brown
body), one PNG per glyph on a shared baseline, so the HUD can set any text in it (hud.js t3d()).
Renders game/assets/font3d/atlas.png (every glyph side by side, half size) and font3d.json ({ h, w, g: { code: [x, width] } }).

blender -b --python build_font3d.py
"""
import json
import os

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
LAB = os.path.join(ROOT, "build_labels.py")
NS = {"__file__": LAB, "__name__": "helpers"}
exec(compile(open(LAB, encoding="utf-8").read().split("def main")[0], LAB, "exec"), NS)
OUT = os.path.join(ROOT, "game", "assets", "font3d")
os.makedirs(OUT, exist_ok=True)
CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?.,':;-+/&()\"%#*="


def main():
    sc = NS["setup"]()
    sc.render.resolution_x, sc.render.resolution_y = 300, 300
    cam = sc.camera
    cam.data.ortho_scale = 14 * 300 / 1600   # the same size per unit as the name plates
    font = bpy.data.fonts.load(r"C:\Windows\Fonts\georgiab.ttf")
    face, body = NS["face_mat"]("face_font", NS["T"]["logo"][0]), NS["flat_mat"]("body_font", NS["T"]["logo"][1])
    raw = {}
    for ch in CHARS:
        for o in [o for o in bpy.data.objects if o.type == 'FONT']:
            bpy.data.objects.remove(o, do_unlink=True)
        for mat, ext, bev, y, z in ((face, 0.06, 0.012, -0.45, 0.0), (body, 0.22, 0.075, 0.06, -0.05)):
            ob = NS["text"](ch, 1.3, font, mat, ext, bev, y, z)
            ob.data.align_y = 'BOTTOM_BASELINE'
            ob.location.z = z - 0.45   # every glyph on one baseline, a little below the middle
        path = os.path.join(OUT, f"{ord(ch)}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(path)
        w, h = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        bpy.data.images.remove(img)
        raw[ch] = (path, px)
    # one shared band of rows for all glyphs (so they sit on the same line); each cropped tight left and right
    rows = [np.nonzero(px[..., 3].max(axis=1) > 0.05)[0] for _, px in raw.values()]
    rows = [r for r in rows if len(r)]
    y0, y1 = max(0, min(r.min() for r in rows) - 3), min(300, max(r.max() for r in rows) + 4)
    # pack every glyph side by side into one atlas, at half size (2 x 2 average)
    subs = []
    for ch, (path, px) in raw.items():
        os.remove(path)
        cols = np.nonzero(px[..., 3].max(axis=0) > 0.05)[0]
        if not len(cols):
            continue
        x0, x1 = max(0, cols.min() - 3), min(300, cols.max() + 4)
        x1 += (x1 - x0) % 2
        subs.append((ch, px[y0:y1 - (y1 - y0) % 2, x0:x1]))
    H = subs[0][1].shape[0]
    W = sum(s.shape[1] + 4 for _, s in subs)
    atlas = np.zeros((H, W, 4), dtype=np.float32)
    meta, x = {}, 0
    for ch, s in subs:
        atlas[:, x:x + s.shape[1]] = s
        meta[str(ord(ch))] = [x // 2, s.shape[1] // 2]
        x += s.shape[1] + 4
    half = atlas.reshape(H // 2, 2, W // 2, 2, 4).mean(axis=(1, 3))
    out = bpy.data.images.new("atlas", W // 2, H // 2, alpha=True)
    out.pixels = half.reshape(-1).tolist()
    out.filepath_raw = os.path.join(OUT, "atlas.png")
    out.file_format = 'PNG'
    out.save()
    json.dump({"h": H // 2, "w": W // 2, "g": meta}, open(os.path.join(OUT, "font3d.json"), "w"))
    print("font3d glyphs", len(meta), "atlas", W // 2, H // 2)


if __name__ == "__main__":
    main()
