"""Render the PS1 hero scene and apply the PS1 look to the frames.

Set MODE = "still" or "turntable" in the exec globals (default still).
Post: 24-bit -> 15-bit colour with the PS1 GPU's 4x4 dither table,
then a nearest-neighbour x4 upscale for viewing (the x1 file stays native 320x240).
"""
import os

import bpy
import numpy as np

ROOT = os.path.dirname(os.path.abspath(__file__))
MODE = globals().get("MODE", "still")

# PS1 GPU dither offsets (added to 8-bit colour before truncating to 5 bits)
DITHER = np.array([[-4, 0, -3, 1],
                   [2, -2, 3, -1],
                   [-3, 1, -4, 0],
                   [3, -1, 2, -2]], np.float32)


def ps1_post(src, dst, scale=4):
    img = bpy.data.images.load(src, check_existing=False)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    a = a.reshape(h, w, 4)
    rgb = a[..., :3] * 255.0
    yy = (h - 1 - np.arange(h))[:, None] % 4      # rows are stored bottom-up
    xx = np.arange(w)[None, :] % 4
    q = np.clip(np.floor((rgb + DITHER[yy, xx][..., None]) / 8.0), 0, 31)
    out = (q * 8 + np.floor(q / 4)) / 255.0
    out = np.repeat(np.repeat(out, scale, 0), scale, 1)
    H, W = out.shape[:2]
    o = np.concatenate([out, np.ones((H, W, 1), np.float32)], -1).astype(np.float32)
    im = bpy.data.images.new("_ps1_post", W, H, alpha=False)
    im.pixels.foreach_set(o.ravel())
    im.filepath_raw = dst
    im.file_format = 'PNG'
    im.save()
    bpy.data.images.remove(im)


scn = bpy.context.scene
if MODE == "still":
    d = os.path.join(ROOT, "render")
    os.makedirs(d, exist_ok=True)
    scn.frame_set(1)
    raw = os.path.join(d, "hero_raw.png")
    scn.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    ps1_post(raw, os.path.join(d, "hero_ps1_320x240.png"), scale=1)
    ps1_post(raw, os.path.join(d, "hero_ps1.png"), scale=4)
    print("still done:", d)
else:
    d = os.path.join(ROOT, "turntable")
    os.makedirs(d, exist_ok=True)
    scn.render.filepath = os.path.join(d, "raw_####")
    bpy.ops.render.render(animation=True)
    for f in range(scn.frame_start, scn.frame_end + 1):
        ps1_post(os.path.join(d, "raw_%04d.png" % f), os.path.join(d, "ps1_%04d.png" % f), scale=4)
    scn.frame_set(1)
    print("turntable done:", d, scn.frame_end - scn.frame_start + 1, "frames")
