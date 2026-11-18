"""PS1-style hero: green-tunic elf with a back shield, a tribal mask and a fairy.

Low poly, tiny nearest-filtered textures, screen-space vertex snap (geometry
nodes), no anti-aliasing, no shadows (blob shadow), depth fog. render_ps1.py
then renders and applies 15-bit colour with the PS1 4x4 dither.

Run inside Blender (exec via Blender MCP) or: blender -b --python build_hero_ps1.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(ROOT, "tex")
os.makedirs(TEX, exist_ok=True)
rng = np.random.default_rng(47)

FOV = 26.0                      # vertical field of view, degrees
DIST, AZ, CAM_H = 3.3, 22.0, 0.92
TARGET_Z = 0.64
FRAMES, FPS = 60, 15
FOG0, FOG1 = 6.0, 32.0          # view depth where fog starts / is full
SKY_HORIZON = (0.80, 0.84, 0.86)
SKY_ZENITH = (0.40, 0.58, 0.86)
AMBIENT = 0.55                  # world light strength (sky seen by camera stays 1)


def lin(c):
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c[:3])


# ---------------------------------------------------------------- clean
def clean():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
                 bpy.data.node_groups, bpy.data.curves):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)
    for im in list(bpy.data.images):
        if im.type == 'IMAGE' and im.users == 0:
            bpy.data.images.remove(im)
    for c in list(bpy.data.collections):
        if c.name.startswith("PS1 "):
            bpy.data.collections.remove(c)


# ---------------------------------------------------------------- textures
def save_tex(name, arr):
    """arr: (h, w, 4) sRGB floats, row 0 = top. Saved as PNG, loaded back."""
    h, w = arr.shape[:2]
    path = os.path.join(TEX, name + ".png")
    tmp = bpy.data.images.new("_tmp_" + name, w, h, alpha=True)
    tmp.pixels.foreach_set(np.ascontiguousarray(np.clip(arr[::-1], 0, 1), dtype=np.float32).ravel())
    tmp.filepath_raw = path
    tmp.file_format = 'PNG'
    tmp.save()
    bpy.data.images.remove(tmp)
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    im = bpy.data.images.load(path, check_existing=False)
    im.name = name
    return im


def base(h, w, c):
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = c
    return a


def mulf(a, f):
    a[..., :3] = np.clip(a[..., :3] * f[..., None], 0, 1)
    return a


def nz(h, w):
    return rng.random((h, w)).astype(np.float32) - 0.5


def blur(f, n=2):
    for _ in range(n):
        f = (f + np.roll(f, 1, 0) + np.roll(f, -1, 0) + np.roll(f, 1, 1) + np.roll(f, -1, 1)) / 5.0
    return f


def lowfreq(h, w, cell):
    g = rng.random((h // cell, w // cell)).astype(np.float32)
    return blur(np.kron(g, np.ones((cell, cell), np.float32)), 3)


def pip(px, py, poly):
    inside = np.zeros(px.shape, bool)
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if y1 == y2:
            continue
        cond = (y1 > py) != (y2 > py)
        xint = (x2 - x1) * (py - y1) / (y2 - y1) + x1
        inside ^= cond & (px < xint)
    return inside


def segdist(px, py, poly):
    d = np.full(px.shape, 1e9, np.float32)
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % n]
        vx, vy = bx - ax, by - ay
        t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1)
        d = np.minimum(d, np.hypot(px - (ax + t * vx), py - (ay + t * vy)))
    return d


SHIELD = [(-0.22, 0.27), (-0.11, 0.245), (0.0, 0.27), (0.11, 0.245), (0.22, 0.27),
          (0.22, 0.02), (0.17, -0.13), (0.09, -0.22), (0.0, -0.28),
          (-0.09, -0.22), (-0.17, -0.13), (-0.22, 0.02)]


def make_textures():
    T = {}
    # tunic: woven green
    h = w = 32
    yy, xx = np.mgrid[0:h, 0:w]
    a = base(h, w, (0.20, 0.40, 0.13))
    f = 0.90 + 0.10 * (((xx // 2) + (yy // 2)) % 2) + 0.10 * nz(h, w)
    f = np.where(yy % 8 == 7, f * 0.80, f)
    T["tunic"] = save_tex("ps1_tunic", mulf(a, f))

    # cap: lighter green, diagonal leafy scales
    a = base(h, w, (0.27, 0.50, 0.17))
    f = 0.84 + 0.20 * (((xx + 2 * yy) % 6) < 2) + 0.10 * nz(h, w)
    T["cap"] = save_tex("ps1_cap", mulf(a, f))

    # fringe: hanging strands, alpha cut
    fh, fw = 16, 33
    yy, xx = np.mgrid[0:fh, 0:fw]
    a = base(fh, fw, (0.17, 0.27, 0.10))
    L = rng.integers(10, 17, size=fw // 3 + 1)
    ln = L[xx // 3]
    alpha = (yy < 4) | ((xx % 3 != 2) & (yy < ln))
    tip = (yy >= ln - 2) & (yy < ln) & (xx % 3 != 2)
    a[tip, :3] = (0.40, 0.40, 0.16)
    mulf(a, 0.9 + 0.2 * nz(fh, fw))
    a[..., 3] = alpha
    T["fringe"] = save_tex("ps1_fringe", a)

    # leather
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.36, 0.22, 0.12))
    f = 0.88 + 0.16 * nz(32, 32)
    f = np.where(xx % 8 == 3, f * 0.78, f)
    f = np.where(yy < 2, f * 0.70, f)
    mulf(a, f)
    a[5, ::3, :3] = (0.66, 0.52, 0.36)
    T["leather"] = save_tex("ps1_leather", a)

    # fur cuff
    a = base(16, 16, (0.62, 0.50, 0.30))
    T["fur"] = save_tex("ps1_fur", mulf(a, 0.62 + 0.75 * rng.random((16, 16)).astype(np.float32)))

    # hair
    yy, xx = np.mgrid[0:16, 0:16]
    a = base(16, 16, (0.96, 0.80, 0.38))
    f = 0.90 + 0.12 * (xx % 3 == 0) - 0.14 * (xx % 5 == 2) + 0.08 * nz(16, 16)
    T["hair"] = save_tex("ps1_hair", mulf(a, f))

    # mask: white, red tribal paint, eye holes, alpha-cut outline
    h = w = 64
    yy, xx = np.mgrid[0:h, 0:w]
    x = 2 * (xx + 0.5) / w - 1
    y = 1 - 2 * (yy + 0.5) / h
    wf = 0.95 - 0.42 * np.clip(-y, 0, None) ** 1.6 - 1.4 * np.clip(y - 0.80, 0, None) ** 1.3
    inside = (np.abs(x) <= wf) & (y > -0.96)
    a = base(h, w, (0.94, 0.92, 0.86))
    mulf(a, 1 - 0.20 * x ** 2 - 0.10 * np.clip(-y, 0, None) + 0.04 * nz(h, w))
    red = (0.78, 0.10, 0.07)
    e = ((np.abs(x) - 0.36) / 0.16) ** 2 + ((y - 0.18) / 0.10) ** 2
    a[(e <= 2.2) & (e > 1.0), :3] = red
    a[e <= 1.0, :3] = (0.06, 0.04, 0.04)
    a[np.abs(x) / 0.13 + np.abs(y - 0.66) / 0.16 <= 1, :3] = red
    for yc in (-0.16, -0.30):
        a[(np.abs(y - yc) < 0.04) & (np.abs(x) > 0.24) & (np.abs(x) < 0.62), :3] = red
    tri = np.abs(((x * 4) % 2) - 1)
    a[(np.abs(y - (-0.60 + 0.07 * tri)) < 0.045) & (np.abs(x) < 0.42), :3] = red
    a[..., 3] = inside
    T["mask"] = save_tex("ps1_mask", a)

    # shield face: silver rim, blue field, red sun and chevron
    W, H = 64, 80
    minx, maxx, miny, maxy = -0.22, 0.22, -0.28, 0.27
    yy, xx = np.mgrid[0:H, 0:W]
    px = minx + (xx + 0.5) / W * (maxx - minx)
    py = maxy - (yy + 0.5) / H * (maxy - miny)
    ins = pip(px, py, SHIELD)
    dist = segdist(px, py, SHIELD)
    a = base(H, W, (0.17, 0.24, 0.62))
    mulf(a, 0.90 + 0.14 * (py - miny) / (maxy - miny) + 0.06 * nz(H, W))
    r = np.hypot(px, py - 0.06)
    ang = np.arctan2(py - 0.06, px)
    off = np.abs(((ang + math.pi / 8) % (math.pi / 4)) - math.pi / 8)
    rays = (r >= 0.068) & (r < 0.118) & (off < 0.22 * (1 - (r - 0.068) / 0.06))
    chev = (np.abs(px) < 0.12) & (py >= -0.20 + 0.6 * np.abs(px)) & (py <= -0.145 + 0.6 * np.abs(px))
    sred = (0.82, 0.15, 0.09)
    a[(r < 0.052) | rays | chev, :3] = sred
    rim = (dist < 0.030) | ~ins
    shade = np.clip(1.18 - 0.45 * dist / 0.03, 0.7, 1.2)
    silver = np.array((0.70, 0.72, 0.77), np.float32)
    a[rim, :3] = np.clip(silver[None, :] * shade[rim][:, None], 0, 1)
    for rx, ry in ((-0.19, 0.24), (0.19, 0.24), (-0.19, 0.0), (0.19, 0.0), (0.0, -0.24)):
        a[(np.hypot(px - rx, py - ry) < 0.009), :3] = (0.95, 0.95, 0.97)
    T["shield"] = save_tex("ps1_shield", a)

    # blade: bright centre ridge
    yy, xx = np.mgrid[0:64, 0:16]
    a = base(64, 16, (0.78, 0.80, 0.85))
    T["blade"] = save_tex("ps1_blade", mulf(a, 0.72 + 0.48 * (1 - np.abs(2 * (xx + 0.5) / 16 - 1)) + 0.05 * nz(64, 16)))

    # dirt path
    a = base(64, 64, (0.50, 0.40, 0.28))
    mulf(a, 0.86 + 0.30 * (lowfreq(64, 64, 8) - 0.5) + 0.16 * nz(64, 64))
    for c, n in (((0.70, 0.64, 0.54), 50), ((0.30, 0.23, 0.16), 50)):
        idx = rng.integers(0, 64, (n, 2))
        a[idx[:, 0], idx[:, 1], :3] = c
    T["dirt"] = save_tex("ps1_dirt", a)

    # grass ground
    a = base(64, 64, (0.28, 0.46, 0.15))
    mulf(a, 0.86 + 0.34 * (lowfreq(64, 64, 8) - 0.5) + 0.18 * nz(64, 64))
    for c, n in (((0.46, 0.64, 0.26), 70), ((0.16, 0.30, 0.09), 70)):
        idx = rng.integers(0, 64, (n, 2))
        a[idx[:, 0], idx[:, 1], :3] = c
    T["grass"] = save_tex("ps1_grass", a)

    # grass tuft (alpha blades)
    a = np.zeros((32, 32, 4), np.float32)
    cols = np.arange(32) + 0.5
    for _ in range(9):
        x0 = rng.uniform(5, 27)
        x1 = x0 + rng.uniform(-8, 8)
        hgt = rng.uniform(16, 31)
        w0 = rng.uniform(2.0, 3.6)
        col = rng.uniform((0.22, 0.42, 0.10), (0.44, 0.68, 0.22))
        for yb in range(32):
            t = yb / hgt
            if t > 1:
                break
            cx = x0 + (x1 - x0) * t ** 1.5
            sel = np.abs(cols - cx) < (w0 * (1 - t) + 0.6) / 2
            a[31 - yb, sel, :3] = col * (0.72 + 0.38 * t)
            a[31 - yb, sel, 3] = 1
    T["tuft"] = save_tex("ps1_tuft", a)

    # wood
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, (0.47, 0.32, 0.18))
    f = 0.88 + 0.12 * np.sin(yy * 1.1 + 1.5 * np.sin(xx * 0.35)) + 0.08 * nz(32, 32)
    f = np.where(yy % 11 == 0, f * 0.7, f)
    T["wood"] = save_tex("ps1_wood", mulf(a, f))

    # leaves
    a = base(16, 16, (0.20, 0.36, 0.13))
    T["leaves"] = save_tex("ps1_leaves", mulf(a, 0.68 + 0.64 * rng.random((16, 16)).astype(np.float32)))

    # plaster and roof
    a = base(32, 32, (0.86, 0.80, 0.68))
    f = 0.92 + 0.10 * nz(32, 32)
    f = np.where((yy % 16 == 0) | (xx % 16 == 0), 0.45, f)
    T["plaster"] = save_tex("ps1_plaster", mulf(a, f))
    a = base(32, 32, (0.55, 0.26, 0.17))
    f = 0.88 + 0.10 * nz(32, 32)
    f = np.where(yy % 6 == 0, 0.62, f)
    f = np.where((yy % 6 != 0) & (((xx + 4 * ((yy // 6) % 2)) % 8) == 0), 0.7, f)
    T["roof"] = save_tex("ps1_roof", mulf(a, f))

    # fairy wing
    yy, xx = np.mgrid[0:16, 0:16]
    u = (xx + 0.5) / 16
    v = 1 - (yy + 0.5) / 16
    a = base(16, 16, (0.86, 0.95, 1.0))
    a[..., 3] = ((u - 0.5) ** 2 / 0.25 + (v - 0.5) ** 2 / 0.25) <= 1
    T["wing"] = save_tex("ps1_wing", a)
    return T


# ---------------------------------------------------------------- materials
def material(name, color=(1, 1, 1), img=None, alpha=None, blend=False, emit=None, fog=True):
    """Lambert (or emission) + optional alpha + PS1 depth fog toward the horizon colour."""
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    for n in list(N):
        N.remove(n)
    out = N.new('ShaderNodeOutputMaterial')
    out.location = (900, 0)
    if emit is not None:
        sh = N.new('ShaderNodeEmission')
        sh.inputs['Strength'].default_value = emit
    else:
        sh = N.new('ShaderNodeBsdfDiffuse')
    sh.location = (200, 0)
    col_in = sh.inputs['Color']
    alpha_src = None
    if img is not None:
        t = N.new('ShaderNodeTexImage')
        t.image = img
        t.interpolation = 'Closest'
        t.location = (-200, 0)
        Lk.new(t.outputs['Color'], col_in)
        alpha_src = t.outputs['Alpha']
    else:
        col_in.default_value = (*lin(color), 1)
    shaded = sh.outputs[0]
    if fog:
        cam = N.new('ShaderNodeCameraData')
        cam.location = (-200, -300)
        mr = N.new('ShaderNodeMapRange')
        mr.location = (100, -300)
        mr.clamp = True
        mr.inputs['From Min'].default_value = FOG0
        mr.inputs['From Max'].default_value = FOG1
        Lk.new(cam.outputs['View Z Depth'], mr.inputs['Value'])
        fe = N.new('ShaderNodeEmission')
        fe.location = (200, -150)
        fe.inputs['Color'].default_value = (*lin(SKY_HORIZON), 1)
        fm = N.new('ShaderNodeMixShader')
        fm.location = (450, 0)
        Lk.new(mr.outputs[0], fm.inputs[0])
        Lk.new(shaded, fm.inputs[1])
        Lk.new(fe.outputs[0], fm.inputs[2])
        shaded = fm.outputs[0]
    if alpha is not None:
        tr = N.new('ShaderNodeBsdfTransparent')
        tr.location = (450, 200)
        am = N.new('ShaderNodeMixShader')
        am.location = (700, 0)
        if alpha == 'tex':
            Lk.new(alpha_src, am.inputs[0])
        else:
            am.inputs[0].default_value = alpha
        Lk.new(tr.outputs[0], am.inputs[1])
        Lk.new(shaded, am.inputs[2])
        shaded = am.outputs[0]
    Lk.new(shaded, out.inputs['Surface'])
    if blend:
        m.surface_render_method = 'BLENDED'
    m.diffuse_color = (*lin(color), 1)
    return m


# ---------------------------------------------------------------- geometry
def lathe(prof, sides, center=(0.0, 0.0), sx=1.0, sy=1.0, arc=None, phase=0.0,
          caps=(True, True), u_rep=1.0, v0=0.0, v1=1.0):
    """prof: [(r, z)] bottom to top. Returns (verts, faces, uvs, matidx)."""
    closed = arc is None
    if closed:
        angs = [phase + 2 * math.pi * i / sides for i in range(sides)]
    else:
        angs = [arc[0] + (arc[1] - arc[0]) * i / sides for i in range(sides + 1)]
    nc = len(angs)
    V = [(center[0] + r * math.cos(a) * sx, center[1] + r * math.sin(a) * sy, z)
         for r, z in prof for a in angs]
    F, U = [], []
    n = len(prof)
    for j in range(n - 1):
        for i in range(sides):
            i1 = (i + 1) % nc if closed else i + 1
            F.append((j * nc + i, j * nc + i1, (j + 1) * nc + i1, (j + 1) * nc + i))
            ua, ub = i / sides * u_rep, (i + 1) / sides * u_rep
            va = v0 + (v1 - v0) * j / (n - 1)
            vb = v0 + (v1 - v0) * (j + 1) / (n - 1)
            U.append([(ua, va), (ub, va), (ub, vb), (ua, vb)])
    if closed:
        cuv = lambda i: (0.5 + 0.45 * math.cos(angs[i]), 0.5 + 0.45 * math.sin(angs[i]))
        if caps[0] and prof[0][0] > 1e-6:
            F.append(tuple(reversed(range(nc))))
            U.append([cuv(i) for i in reversed(range(nc))])
        if caps[1] and prof[-1][0] > 1e-6:
            b = (n - 1) * nc
            F.append(tuple(b + i for i in range(nc)))
            U.append([cuv(i) for i in range(nc)])
    return V, F, U, [0] * len(F)


def sphere(c, r, sides=8, rings=6, zs=1.0, sx=1.0, sy=1.0):
    prof = []
    for k in range(rings + 1):
        ph = -math.pi / 2 + math.pi * k / rings
        prof.append((r * math.cos(ph), c[2] + r * zs * math.sin(ph)))
    return lathe(prof, sides, center=(c[0], c[1]), sx=sx, sy=sy, caps=(False, False))


def tube(pts, radii, sides, ref=(1, 0, 0), caps=(True, True), u_rep=1.0):
    pts = [Vector(p) for p in pts]
    n = len(pts)
    refv = Vector(ref)
    V = []
    for k in range(n):
        if k == 0:
            t = pts[1] - pts[0]
        elif k == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = pts[k + 1] - pts[k - 1]
        t.normalize()
        u = refv - t * refv.dot(t)
        u.normalize()
        v = t.cross(u)
        for i in range(sides):
            a = 2 * math.pi * i / sides
            V.append(tuple(pts[k] + radii[k] * (math.cos(a) * u + math.sin(a) * v)))
    F, U = [], []
    for j in range(n - 1):
        for i in range(sides):
            i1 = (i + 1) % sides
            F.append((j * sides + i, j * sides + i1, (j + 1) * sides + i1, (j + 1) * sides + i))
            ua, ub = i / sides * u_rep, (i + 1) / sides * u_rep
            U.append([(ua, j / (n - 1)), (ub, j / (n - 1)), (ub, (j + 1) / (n - 1)), (ua, (j + 1) / (n - 1))])
    cuv = lambda i: (0.5 + 0.45 * math.cos(2 * math.pi * i / sides), 0.5 + 0.45 * math.sin(2 * math.pi * i / sides))
    if caps[0] and radii[0] > 1e-6:
        F.append(tuple(reversed(range(sides))))
        U.append([cuv(i) for i in reversed(range(sides))])
    if caps[1] and radii[-1] > 1e-6:
        b = (n - 1) * sides
        F.append(tuple(b + i for i in range(sides)))
        U.append([cuv(i) for i in range(sides)])
    return V, F, U, [0] * len(F)


def prism(outline, depth, M=None):
    """Outline in local XY, extruded along Z. Mat index 0 front (+Z), 1 back, 2 sides."""
    pts = list(outline)
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    if area < 0:
        pts = pts[::-1]
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    mnx, mny = min(xs), min(ys)
    w, h = max(xs) - mnx, max(ys) - mny
    V = [(x, y, depth / 2) for x, y in pts] + [(x, y, -depth / 2) for x, y in pts]
    uv = [((x - mnx) / w, (y - mny) / h) for x, y in pts]
    F = [tuple(range(n)), tuple(n + i for i in reversed(range(n)))]
    U = [uv[:], [uv[i] for i in reversed(range(n))]]
    Mi = [0, 1]
    for i in range(n):
        j = (i + 1) % n
        F.append((n + i, n + j, j, i))
        U.append([(0.02, 0.02), (0.04, 0.02), (0.04, 0.04), (0.02, 0.04)])
        Mi.append(2)
    g = (V, F, U, Mi)
    return xf(g, M) if M is not None else g


def box(c, s, M=None):
    sx, sy, sz = s
    g = prism([(-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2)], sz,
              Matrix.Translation(Vector(c)))
    g = (g[0], g[1], g[2], [0] * len(g[1]))
    return xf(g, M) if M is not None else g


def xf(g, M):
    return ([tuple(M @ Vector(v)) for v in g[0]], g[1], g[2], g[3])


def frame(origin, ex, ey, ez):
    m = Matrix.Identity(4)
    for r in range(3):
        m[r][0], m[r][1], m[r][2], m[r][3] = ex[r], ey[r], ez[r], origin[r]
    return m


def withmat(g, idx):
    return (g[0], g[1], g[2], [idx] * len(g[1]))


def combine(*gs):
    V, F, U, M = [], [], [], []
    for g in gs:
        off = len(V)
        V += list(g[0])
        F += [tuple(i + off for i in f) for f in g[1]]
        U += list(g[2])
        M += list(g[3])
    return V, F, U, M


def beam(p0, p1, w, t, normal):
    p0, p1 = Vector(p0), Vector(p1)
    ey = p1 - p0
    length = ey.length
    ey.normalize()
    ex = ey.cross(Vector(normal)).normalized()
    ez = ex.cross(ey)
    g = prism([(-w / 2, 0), (w / 2, 0), (w / 2, length), (-w / 2, length)], t, frame(p0, ex, ey, ez))
    return (g[0], g[1], g[2], [0] * len(g[1]))


SNAP = None


def mk(name, g, mats, coll, smooth=False, snap=True, parent=None):
    V, F, U, Mi = g
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F])
    uvl = me.uv_layers.new(name="UVMap")
    for poly, fuv in zip(me.polygons, U):
        for li, uv in zip(poly.loop_indices, fuv):
            uvl.data[li].uv = uv
    for m in mats:
        me.materials.append(m)
    for poly, mi in zip(me.polygons, Mi):
        poly.material_index = min(mi, len(mats) - 1)
        poly.use_smooth = smooth
    me.update()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    if snap and SNAP is not None:
        md = ob.modifiers.new("PS1 Snap", 'NODES')
        md.node_group = SNAP
    return ob


# ---------------------------------------------------------------- vertex snap
def snap_group(cam, grid):
    """Snap every vertex to the 320x240 pixel grid as seen from cam (PS1 GTE has no subpixel)."""
    ng = bpy.data.node_groups.new("PS1 Vertex Snap", 'GeometryNodeTree')
    ng.interface.new_socket(name="Geometry", in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name="Geometry", in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, Lk = ng.nodes, ng.links
    gi = N.new('NodeGroupInput')
    go = N.new('NodeGroupOutput')
    oi = N.new('GeometryNodeObjectInfo')
    oi.transform_space = 'RELATIVE'
    oi.inputs['Object'].default_value = cam
    inv = N.new('FunctionNodeInvertMatrix')
    Lk.new(oi.outputs['Transform'], inv.inputs['Matrix'])
    pos = N.new('GeometryNodeInputPosition')
    tp = N.new('FunctionNodeTransformPoint')
    Lk.new(pos.outputs['Position'], tp.inputs['Vector'])
    Lk.new(inv.outputs['Matrix'], tp.inputs['Transform'])
    sep = N.new('ShaderNodeSeparateXYZ')
    Lk.new(tp.outputs['Vector'], sep.inputs[0])

    def op(kind, a, b=None):
        n = N.new('ShaderNodeMath')
        n.operation = kind
        for i, val in enumerate((a, b)):
            if val is None:
                continue
            if isinstance(val, (int, float)):
                n.inputs[i].default_value = val
            else:
                Lk.new(val, n.inputs[i])
        return n.outputs[0]

    d = op('MULTIPLY', sep.outputs['Z'], -1.0)

    def snap(c):
        s = op('MULTIPLY', op('DIVIDE', c, d), grid)
        return op('MULTIPLY', op('DIVIDE', op('ROUND', s), grid), d)

    comb = N.new('ShaderNodeCombineXYZ')
    Lk.new(snap(sep.outputs['X']), comb.inputs[0])
    Lk.new(snap(sep.outputs['Y']), comb.inputs[1])
    Lk.new(sep.outputs['Z'], comb.inputs[2])
    back = N.new('FunctionNodeTransformPoint')
    Lk.new(comb.outputs[0], back.inputs['Vector'])
    Lk.new(oi.outputs['Transform'], back.inputs['Transform'])
    sw = N.new('GeometryNodeSwitch')
    sw.input_type = 'VECTOR'
    Lk.new(op('GREATER_THAN', d, 0.05), sw.inputs['Switch'])
    Lk.new(pos.outputs['Position'], sw.inputs['False'])
    Lk.new(back.outputs['Vector'], sw.inputs['True'])
    sp = N.new('GeometryNodeSetPosition')
    Lk.new(gi.outputs[0], sp.inputs['Geometry'])
    Lk.new(sw.outputs[0], sp.inputs['Position'])
    Lk.new(sp.outputs[0], go.inputs[0])
    return ng


# ---------------------------------------------------------------- build
def build():
    global SNAP
    clean()
    scn = bpy.context.scene
    hero = bpy.data.collections.new("PS1 Hero")
    sett = bpy.data.collections.new("PS1 Set")
    scn.collection.children.link(hero)
    scn.collection.children.link(sett)

    # camera on a turntable
    orbit = bpy.data.objects.new("Orbit", None)
    target = bpy.data.objects.new("Target", None)
    target.location = (0, 0, TARGET_Z)
    cd = bpy.data.cameras.new("PS1 Cam")
    cd.sensor_fit = 'VERTICAL'
    cd.sensor_height = 24.0
    cd.lens = 12.0 / math.tan(math.radians(FOV / 2))
    cd.clip_start, cd.clip_end = 0.1, 80.0
    cam = bpy.data.objects.new("PS1 Cam", cd)
    for o in (orbit, target, cam):
        sett.objects.link(o)
    cam.parent = orbit
    az = math.radians(AZ)
    cam.location = (DIST * math.sin(az), -DIST * math.cos(az), CAM_H)
    con = cam.constraints.new('TRACK_TO')
    con.target = target
    con.track_axis, con.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
    scn.camera = cam
    fc = orbit.driver_add("rotation_euler", 2)
    fc.driver.type = 'SCRIPTED'
    fc.driver.expression = "(frame - 1) * %.8f" % (2 * math.pi / FRAMES)

    SNAP = snap_group(cam, 120.0 / math.tan(math.radians(FOV / 2)))

    T = make_textures()
    M = {
        "tunic": material("PS1 Tunic", (0.2, 0.4, 0.13), T["tunic"]),
        "cap": material("PS1 Cap", (0.27, 0.5, 0.17), T["cap"]),
        "fringe": material("PS1 Fringe", (0.17, 0.27, 0.1), T["fringe"], alpha='tex'),
        "leather": material("PS1 Leather", (0.36, 0.22, 0.12), T["leather"]),
        "fur": material("PS1 Fur", (0.62, 0.5, 0.3), T["fur"]),
        "hair": material("PS1 Hair", (0.96, 0.8, 0.38), T["hair"]),
        "skin": material("PS1 Skin", (0.98, 0.78, 0.62)),
        "mask": material("PS1 Mask", (0.94, 0.92, 0.86), T["mask"], alpha='tex'),
        "shield": material("PS1 Shield", (0.17, 0.24, 0.62), T["shield"]),
        "shield_back": material("PS1 Shield Back", (0.30, 0.20, 0.12), T["wood"]),
        "silver": material("PS1 Silver", (0.74, 0.76, 0.80)),
        "blade": material("PS1 Blade", (0.78, 0.8, 0.85), T["blade"]),
        "gold": material("PS1 Gold", (0.88, 0.66, 0.18)),
        "belt": material("PS1 Belt", (0.30, 0.18, 0.10)),
        "dark": material("PS1 Dark", (0.07, 0.05, 0.05)),
        "dirt": material("PS1 Dirt", (0.5, 0.4, 0.28), T["dirt"]),
        "grass": material("PS1 Grass", (0.28, 0.46, 0.15), T["grass"]),
        "tuft": material("PS1 Tuft", (0.3, 0.5, 0.15), T["tuft"], alpha='tex'),
        "wood": material("PS1 Wood", (0.47, 0.32, 0.18), T["wood"]),
        "leaves": material("PS1 Leaves", (0.2, 0.36, 0.13), T["leaves"]),
        "bark": material("PS1 Bark", (0.33, 0.23, 0.14)),
        "plaster": material("PS1 Plaster", (0.86, 0.8, 0.68), T["plaster"]),
        "roof": material("PS1 Roof", (0.55, 0.26, 0.17), T["roof"]),
        "blob": material("PS1 Blob Shadow", (0.05, 0.04, 0.03), alpha=0.55, blend=True, fog=False),
        "fairy": material("PS1 Fairy", (0.88, 0.96, 1.0), emit=3.0, fog=False),
        "halo": material("PS1 Fairy Halo", (0.80, 0.92, 1.0), emit=1.5, alpha=0.35, blend=True, fog=False),
        "wing": material("PS1 Wing", (0.86, 0.95, 1.0), T["wing"], alpha='tex', emit=1.2, fog=False),
    }

    # ---- hero (faces -Y, feet at z=0)
    HC = (0.0, 0.0, 0.985)
    R, ZS = 0.165, 1.05
    mk("Head", sphere(HC, R, sides=10, rings=6, zs=ZS), [M["skin"]], hero, smooth=True)
    rh = R * 1.07
    hair = lathe([(rh * math.cos(math.radians(p)), HC[2] + rh * ZS * 1.02 * math.sin(math.radians(p)))
                  for p in (-30, 0, 30, 55)], 8, arc=(math.radians(-35), math.radians(215)), u_rep=2)
    mk("Hair", hair, [M["hair"]], hero, smooth=True)
    rm = R * 1.15
    mask = lathe([(rm * math.cos(math.radians(p)), HC[2] + rm * ZS * math.sin(math.radians(p)))
                  for p in (-60, -36, -12, 10, 30, 48)], 6,
                 arc=(math.radians(-157), math.radians(-23)))
    mk("Mask", mask, [M["mask"]], hero, smooth=True)

    ears = []
    for s in (1, -1):
        o = Vector((s * R * 0.92, 0.015, 0.975))
        ex = Vector((s * 1.0, 0.30, 0.38)).normalized()
        ey = (Vector((0, 0, 1)) - ex * ex.z).normalized()
        ez = ex.cross(ey)
        ears.append(prism([(0, -0.035), (0.06, -0.03), (0.15, 0.005), (0.06, 0.03), (0, 0.04)], 0.018,
                          frame(o, ex, ey, ez)))
    mk("Ears", withmat(combine(*ears), 0), [M["skin"]], hero)

    cap = tube([(0, 0.015, 1.035), (0, 0.07, 1.15), (0, 0.17, 1.20), (0, 0.27, 1.15),
                (0, 0.33, 1.04), (0, 0.35, 0.93), (0, 0.35, 0.83), (0, 0.34, 0.76)],
               [0.178, 0.150, 0.115, 0.085, 0.062, 0.045, 0.028, 0.0], 8, caps=(False, False), u_rep=2)
    mk("Cap", cap, [M["cap"]], hero, smooth=True)
    mk("Neck", lathe([(0.045, 0.79), (0.045, 0.87)], 6, caps=(False, False)), [M["skin"]], hero, smooth=True)

    torso = lathe([(0.215, 0.40), (0.19, 0.46), (0.158, 0.54), (0.152, 0.62), (0.166, 0.69),
                   (0.155, 0.755), (0.105, 0.795), (0.05, 0.815)], 10, sy=0.78, u_rep=3)
    mk("Tunic", torso, [M["tunic"]], hero, smooth=True)
    mk("Fringe", lathe([(0.222, 0.345), (0.219, 0.41)], 10, sy=0.785, caps=(False, False), u_rep=5),
       [M["fringe"]], hero, smooth=True)

    belt = withmat(lathe([(0.162, 0.522), (0.160, 0.568)], 10, sy=0.80, caps=(False, False)), 0)
    rx90 = Matrix.Rotation(math.radians(90), 4, 'X')
    oct_out = [(0.032 * math.cos(math.pi / 8 + k * math.pi / 4), 0.032 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
    oct_in = [(x * 0.55, y * 0.55) for x, y in oct_out]
    by = -0.162 * 0.80 - 0.004
    buckle = withmat(prism(oct_out, 0.012, Matrix.Translation((0, by, 0.545)) @ rx90), 1)
    hole = withmat(prism(oct_in, 0.014, Matrix.Translation((0, by - 0.001, 0.545)) @ rx90), 2)
    strap_f = withmat(beam((0.125, -0.138, 0.77), (-0.13, -0.128, 0.51), 0.036, 0.012, (0, -1, 0)), 0)
    strap_b = withmat(beam((0.125, 0.138, 0.77), (-0.13, 0.128, 0.51), 0.036, 0.012, (0, 1, 0)), 0)
    pouch1 = withmat(box((0.135, 0.06, 0.515), (0.06, 0.05, 0.07)), 3)
    pouch2 = withmat(box((-0.10, -0.10, 0.515), (0.05, 0.045, 0.06)), 3)
    mk("Belt", combine(belt, buckle, hole, strap_f, strap_b, pouch1, pouch2),
       [M["belt"], M["silver"], M["dark"], M["leather"]], hero)

    legs, boots, arms, skin_arms = [], [], [], []
    for s in (1, -1):
        legs.append(tube([(s * 0.078, 0, 0.43), (s * 0.080, -0.008, 0.30), (s * 0.082, 0, 0.20)],
                         [0.05, 0.047, 0.045], 6, caps=(False, False)))   # knee ring for the rig
        cx = s * 0.085
        boots.append(withmat(lathe([(0.058, 0.0), (0.064, 0.06), (0.062, 0.14), (0.063, 0.215)], 8,
                                   center=(cx, 0.0), caps=(True, False), u_rep=2), 0))
        foot = prism([(0.05, 0.0), (-0.12, 0.0), (-0.155, 0.03), (-0.13, 0.075), (-0.04, 0.10), (0.05, 0.09)],
                     0.105, frame((cx, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0)))
        boots.append(withmat(foot, 0))
        boots.append(withmat(lathe([(0.072, 0.185), (0.082, 0.225), (0.075, 0.255), (0.06, 0.262)], 8,
                                   center=(cx, 0.0), caps=(False, False)), 1))
        arms.append(tube([(s * 0.145, 0, 0.75), (s * 0.195, 0.0, 0.665), (s * 0.212, -0.008, 0.605)],
                         [0.062, 0.058, 0.057], 6, caps=(False, True)))
        skin_arms.append(tube([(s * 0.21, -0.008, 0.615), (s * 0.222, -0.025, 0.525), (s * 0.226, -0.04, 0.468)],
                              [0.04, 0.038, 0.034], 6, caps=(False, False)))
        skin_arms.append(sphere((s * 0.228, -0.048, 0.432), 0.042, sides=6, rings=4, zs=1.1))
    mk("Legs", withmat(combine(*legs), 0), [M["skin"]], hero, smooth=True)
    mk("Boots", combine(*boots), [M["leather"], M["fur"]], hero, smooth=True)
    mk("Sleeves", withmat(combine(*arms), 0), [M["tunic"]], hero, smooth=True)
    mk("Arms", withmat(combine(*skin_arms), 0), [M["skin"]], hero, smooth=True)
    mk("Bracer", lathe([(0.046, 0.47), (0.048, 0.505)], 6, center=(0.224, -0.035), caps=(False, False)),
       [M["gold"]], hero)

    # sword in the left hand (+X), blade down and forward
    hand = Vector((0.228, -0.048, 0.432))
    d = Vector((-0.30, -0.62, -0.42)).normalized()
    ex = d.cross(Vector((0, 0, 1))).normalized()
    ez = ex.cross(d)
    G = frame(hand + d * 0.045, ex, d, ez)
    blade = prism([(-0.021, 0.0), (0.021, 0.0), (0.023, 0.24), (0.0, 0.32), (-0.023, 0.24)], 0.010, G)
    guard = withmat(box((0, 0, 0), (0.11, 0.024, 0.028), G), 3)
    grip = withmat(xf(tube([(0, -0.012, 0), (0, -0.085, 0)], [0.013, 0.013], 5), G), 4)
    pommel = withmat(box((0, -0.095, 0), (0.03, 0.022, 0.03), G), 3)
    mk("Sword", combine(blade, guard, grip, pommel),
       [M["blade"], M["blade"], M["silver"], M["gold"], M["belt"]], hero)

    # shield on the back, facing +Y
    sx = Vector((-1, 0, 0))
    sy_ = Vector((0, 0.12, 1)).normalized()
    shield = prism(SHIELD, 0.035, frame((0, 0.228, 0.62), sx, sy_, sx.cross(sy_)))
    mk("Shield", shield, [M["shield"], M["shield_back"], M["silver"]], hero)

    blob = lathe([(0.27, 0.004)], 12, sy=0.85, caps=(False, True))
    mk("Blob Shadow", blob, [M["blob"]], hero, snap=False)

    # fairy companion (bobs)
    fairy = bpy.data.objects.new("Fairy", None)
    hero.objects.link(fairy)
    fairy.location = (-0.40, -0.06, 1.12)
    fz = fairy.driver_add("location", 2)
    fz.driver.type = 'SCRIPTED'
    fz.driver.expression = "1.12 + 0.025 * sin(frame * 0.45)"
    mk("Fairy Core", sphere((0, 0, 0), 0.028, sides=6, rings=4), [M["fairy"]], hero, smooth=True, snap=False, parent=fairy)
    mk("Fairy Halo", sphere((0, 0, 0), 0.062, sides=8, rings=5), [M["halo"]], hero, smooth=True, snap=False, parent=fairy)
    wings = []
    for s in (1, -1):
        for (x1, z1, x2, z2) in ((0.085, 0.02, 0.06, 0.075), (0.06, -0.02, 0.035, -0.05)):
            o = len(wings) * 4
            wings.append(([(0, 0.004, 0), (s * x1, 0.01, z1), (s * x2, 0.01, z2), (s * 0.01, 0.006, z2 * 0.8)],
                          [(0, 1, 2, 3)], [[(0.5, 0.0), (1.0, 0.5), (0.5, 1.0), (0.0, 0.5)]], [0]))
    mk("Fairy Wings", combine(*wings), [M["wing"]], hero, snap=False, parent=fairy)
    pl = bpy.data.lights.new("Fairy Light", 'POINT')
    pl.energy, pl.color, pl.shadow_soft_size = 4.0, (0.8, 0.9, 1.0), 0.05
    pl.use_shadow = False
    plo = bpy.data.objects.new("Fairy Light", pl)
    hero.objects.link(plo)
    plo.parent = fairy

    # ---- set
    V, F, U, Mi = [], [], [], []
    xs, ys = list(range(-14, 15)), list(range(-12, 25))
    nx = len(xs)
    for yv in ys:
        for xv in xs:
            V.append((xv, yv, 0.0))
    for j in range(len(ys) - 1):
        for i in range(nx - 1):
            a = j * nx + i
            F.append((a, a + 1, a + nx + 1, a + nx))
            x0, y0 = xs[i], ys[j]
            U.append([(x0 / 1.6, y0 / 1.6), ((x0 + 1) / 1.6, y0 / 1.6),
                      ((x0 + 1) / 1.6, (y0 + 1) / 1.6), (x0 / 1.6, (y0 + 1) / 1.6)])
            cx = abs(x0 + 0.5)
            Mi.append(0 if cx < 2 or (cx < 3 and rng.random() < 0.3) else 1)
    mk("Ground", (V, F, U, Mi), [M["dirt"], M["grass"]], sett, snap=False)

    tufts = []
    placed = 0
    while placed < 90:
        x, y = rng.uniform(-7, 7), rng.uniform(-6, 12)
        if math.hypot(x, y) < 0.7 or (abs(x) < 1.6 and rng.random() < 0.8):
            continue
        w, h, yaw = rng.uniform(0.35, 0.6), rng.uniform(0.22, 0.48), rng.uniform(0, math.pi)
        for k in range(2):
            a = yaw + k * math.pi / 2
            dx, dy = math.cos(a) * w / 2, math.sin(a) * w / 2
            tufts.append(([(x - dx, y - dy, 0), (x + dx, y + dy, 0), (x + dx, y + dy, h), (x - dx, y - dy, h)],
                          [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], [0]))
        placed += 1
    for (x, y) in ((0.75, -1.05), (-0.85, -0.7), (1.1, -0.4)):
        for k in range(2):
            a = 0.4 + k * math.pi / 2
            dx, dy = math.cos(a) * 0.25, math.sin(a) * 0.25
            tufts.append(([(x - dx, y - dy, 0), (x + dx, y + dy, 0), (x + dx, y + dy, 0.4), (x - dx, y - dy, 0.4)],
                          [(0, 1, 2, 3)], [[(0, 0), (1, 0), (1, 1), (0, 1)]], [0]))
    mk("Grass Tufts", combine(*tufts), [M["tuft"]], sett)

    fence = []
    for k in range(9):
        y = -1.5 + k * 1.4
        fence.append(box((-4.2, y, 0.47), (0.09, 0.09, 0.95)))      # outside the camera orbit
    for z in (0.42, 0.78):
        fence.append(box((-4.2, -1.5 + 5.6, z), (0.05, 11.3, 0.09)))
    mk("Fence", combine(*fence), [M["wood"]], sett)

    hx, hy = -6.8, 11.0
    house = [withmat(box((hx, hy, 1.0), (3.2, 2.6, 2.0)), 0)]
    roof = prism([(-1.75, 0), (1.75, 0), (0, 1.35)], 3.6, frame((hx, hy, 2.0), (0, 1, 0), (0, 0, 1), (1, 0, 0)))
    house.append(withmat(roof, 1))
    house.append(withmat(box((hx + 0.4, hy - 1.31, 0.55), (0.65, 0.04, 1.1)), 2))
    house.append(withmat(box((hx - 0.8, hy - 1.31, 1.25), (0.5, 0.04, 0.45)), 3))
    mk("Cottage", combine(*house), [M["plaster"], M["roof"], M["wood"], M["dark"]], sett)

    trees_t, trees_l = [], []
    for k in range(11):
        a = 2 * math.pi * k / 11 + rng.uniform(-0.2, 0.2)
        rr = rng.uniform(8.0, 12.5)
        tx, ty = rr * math.cos(a), rr * math.sin(a) + 3.0
        sc = rng.uniform(0.85, 1.35)
        if math.hypot(tx - hx, ty - hy) < 4.0:      # keep clear of the cottage
            continue
        trees_t.append(lathe([(0.16 * sc, 0), (0.12 * sc, 1.3 * sc)], 5, center=(tx, ty), caps=(False, False)))
        trees_l.append(lathe([(1.05 * sc, 1.0 * sc), (0.0, 2.7 * sc)], 7, center=(tx, ty), caps=(True, False)))
        trees_l.append(lathe([(0.80 * sc, 2.0 * sc), (0.0, 3.4 * sc)], 7, center=(tx, ty), caps=(True, False),
                             phase=0.4))
    mk("Tree Trunks", withmat(combine(*trees_t), 0), [M["bark"]], sett)
    mk("Tree Leaves", withmat(combine(*trees_l), 0), [M["leaves"]], sett)

    # ---- light and sky
    sun_d = bpy.data.lights.new("PS1 Sun", 'SUN')
    sun_d.energy, sun_d.color = 3.0, (1.0, 0.95, 0.86)
    sun_d.use_shadow = False
    sun = bpy.data.objects.new("PS1 Sun", sun_d)
    sett.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))

    w = scn.world or bpy.data.worlds.new("World")
    scn.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    N, Lk = w.node_tree.nodes, w.node_tree.links
    for n in list(N):
        N.remove(n)
    tc = N.new('ShaderNodeTexCoord')
    sp = N.new('ShaderNodeSeparateXYZ')
    Lk.new(tc.outputs['Generated'], sp.inputs[0])
    mr = N.new('ShaderNodeMapRange')
    mr.clamp = True
    mr.inputs['From Min'].default_value = 0.0
    mr.inputs['From Max'].default_value = 0.55
    Lk.new(sp.outputs['Z'], mr.inputs['Value'])
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*lin(SKY_HORIZON), 1)
    ramp.color_ramp.elements[1].color = (*lin(SKY_ZENITH), 1)
    Lk.new(mr.outputs[0], ramp.inputs['Fac'])
    bg_cam = N.new('ShaderNodeBackground')
    bg_amb = N.new('ShaderNodeBackground')
    bg_amb.inputs['Strength'].default_value = AMBIENT
    Lk.new(ramp.outputs['Color'], bg_cam.inputs['Color'])
    Lk.new(ramp.outputs['Color'], bg_amb.inputs['Color'])
    lp = N.new('ShaderNodeLightPath')
    ms = N.new('ShaderNodeMixShader')
    Lk.new(lp.outputs['Is Camera Ray'], ms.inputs[0])
    Lk.new(bg_amb.outputs[0], ms.inputs[1])
    Lk.new(bg_cam.outputs[0], ms.inputs[2])
    wo = N.new('ShaderNodeOutputWorld')
    Lk.new(ms.outputs[0], wo.inputs['Surface'])

    # ---- render: native 320x240, one sample (no AA), flat colour
    r = scn.render
    r.engine = 'BLENDER_EEVEE'
    r.resolution_x, r.resolution_y, r.resolution_percentage = 320, 240, 100
    r.filter_size = 0.0
    r.dither_intensity = 0.0
    r.film_transparent = False
    r.fps = FPS
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGB'
    r.image_settings.color_depth = '8'
    scn.frame_start, scn.frame_end = 1, FRAMES
    ee = scn.eevee
    ee.taa_render_samples = 1
    ee.taa_samples = 1
    for attr, val in (("use_shadows", False), ("use_raytracing", False), ("use_gtao", False)):
        if hasattr(ee, attr):
            try:
                setattr(ee, attr, val)
            except Exception:
                pass
    scn.view_settings.view_transform = 'Standard'
    scn.view_settings.look = 'None'
    scn.view_settings.exposure = 0.0
    scn.view_settings.gamma = 1.0
    scn.frame_set(1)

    # show it through the camera in the user's viewport
    try:
        for win in bpy.context.window_manager.windows:
            for area in win.screen.areas:
                if area.type == 'VIEW_3D':
                    sp3 = area.spaces.active
                    sp3.shading.type = 'MATERIAL'
                    sp3.region_3d.view_perspective = 'CAMERA'
    except Exception as exc:
        print("viewport:", exc)

    print("built:", len(bpy.data.objects), "objects,",
          sum(len(o.data.polygons) for o in hero.objects if o.type == 'MESH'), "hero faces")


build()
