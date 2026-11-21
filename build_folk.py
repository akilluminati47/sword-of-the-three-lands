"""Hollowmere's villagers, built the way the hero is: lathe-turned bodies, sphere heads with
elf ears, tube limbs with knee rings, painted nearest-filtered textures. Each stands on a
skeleton laid out like the hero's (same bone directions and roll, own lengths), so the game
plays the hero's clips on them (rotations only). Exports game/assets/folk.glb.

Run inside Blender (Blender MCP exec) or: blender -b --python build_folk.py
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
lathe, sphere, tube, prism, box, xf, frame, withmat, combine, beam = (
    NS[k] for k in ("lathe", "sphere", "tube", "prism", "box", "xf", "frame", "withmat", "combine", "beam"))
save_tex, base, mulf, nz, lin = (NS[k] for k in ("save_tex", "base", "mulf", "nz", "lin"))
GLB = os.path.join(ROOT, "game", "assets", "folk.glb")
rng = np.random.default_rng(23)

# hero bone directions (rest), so clip rotations mean the same thing on every body
D = {k: Vector(v).normalized() for k, v in {
    "up": (0.067, -0.008, -0.145), "fore": (0.014, -0.032, -0.137), "hand": (0.003, -0.01, -0.068),
    "thigh": (0.001, -0.02, -0.2), "shin": (0.004, 0.02, -0.21)}.items()}


# ---------------------------------------------------------------- textures
def cloth(name, c, stripe=None, check=False):
    yy, xx = np.mgrid[0:32, 0:32]
    a = base(32, 32, c)
    f = 0.9 + 0.1 * (((xx // 2) + (yy // 2)) % 2) + 0.1 * nz(32, 32)
    if check:
        f = f * (0.82 + 0.18 * (((xx // 8) + (yy // 8)) % 2))
    f = np.where(yy % 8 == 7, f * 0.82, f)
    mulf(a, f)
    if stripe is not None:
        a[(yy % 16) < 3, :3] = stripe
    return save_tex("folk_" + name, a)


def fur(name, c):
    a = base(16, 16, c)
    return save_tex("folk_" + name, mulf(a, 0.65 + 0.7 * rng.random((16, 16)).astype(np.float32)))


def plain(name, c, n=0.12, size=16):
    a = base(size, size, c)
    return save_tex("folk_" + name, mulf(a, 1 + n * nz(size, size)))


def face(name, f):
    """64 x 32 wrap round the head sphere: u = angle (front at 0.75), v = up. Row 0 = top."""
    h, w = 32, 64
    yy, xx = np.mgrid[0:h, 0:w]
    a = base(h, w, f["skin"])
    mulf(a, 1 + 0.05 * nz(h, w))
    hair = np.array(f["hair"], np.float32)
    top = f.get("hairline", 7)
    a[yy < top, :3] = hair
    back = (np.abs(xx - 16) < f.get("backw", 14)) & (yy < f.get("backdown", 18))
    a[back, :3] = hair
    a[yy < top, :3] *= (0.9 + 0.15 * (xx % 3 == 0))[yy < top][:, None]
    cx, ey = 48, 15
    dark = (0.08, 0.05, 0.05)
    for s in (-1, 1):
        ex = cx + s * 5
        if f.get("sleepy"):
            a[ey, ex - 1:ex + 2, :3] = dark
        else:
            a[ey - 1:ey + 2, ex - 1:ex + 1, :3] = dark
            a[ey - 1, ex - 1 + (s < 0), :3] = (1, 1, 1)
            if f.get("iris"):
                a[ey + 1, ex - 1:ex + 1, :3] = f["iris"]
        bc = f.get("brow", hair * 0.6)
        bw = 3 if f.get("bushy") else 2
        a[ey - 3:ey - 3 + (2 if f.get("bushy") else 1), ex - bw + (s > 0):ex + bw - (s < 0), :3] = bc
    a[17:19, cx - 1:cx + 1, :3] = np.array(f["skin"]) * 0.82                 # nose shade
    a[21, cx - 2:cx + 2, :3] = f.get("lip", (0.55, 0.2, 0.15))               # mouth
    if f.get("blush"):
        for s in (-1, 1):
            a[18:20, cx + s * 7 - 1:cx + s * 7 + 1, :3] = np.array(f["skin"]) * 0.6 + np.array((1, 0.3, 0.3)) * 0.4
    if f.get("freckles"):
        for p in ((44, 18), (46, 19), (51, 18), (53, 19), (45, 17), (52, 17)):
            a[p[1], p[0], :3] = np.array(f["skin"]) * 0.72
    if f.get("mustache"):
        a[20, cx - 3:cx + 3, :3] = f["mustache"]
    return save_tex("folk_face_" + name, a)


# ---------------------------------------------------------------- materials (glTF-friendly)
def pmat(name, color=(1, 1, 1), img=None, emit=0.0):
    m = bpy.data.materials.get(name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    N, Lk = m.node_tree.nodes, m.node_tree.links
    for n in list(N):
        N.remove(n)
    out = N.new('ShaderNodeOutputMaterial')
    b = N.new('ShaderNodeBsdfPrincipled')
    Lk.new(b.outputs[0], out.inputs['Surface'])
    b.inputs['Roughness'].default_value = 1.0
    if img is not None:
        t = N.new('ShaderNodeTexImage')
        t.image, t.interpolation = img, 'Closest'
        Lk.new(t.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*lin(color), 1)
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(color), 1)
        b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*lin(color), 1)
    return m


# ---------------------------------------------------------------- one villager
class Person:
    def __init__(self, key, P):
        self.key, self.P = key, P
        L, R = P["leg"], P["R"]
        S = L + P["torso"]
        k = R / 0.165
        self.L, self.S, self.R, self.k = L, S, R, k
        self.HB = S + 0.12 * k
        self.HC = self.HB + R * 0.72
        self.sh = P.get("sh", 0.145)
        self.hipx = 0.08 * P.get("hipw", 1.0)
        su = Vector((self.sh, 0, S))
        self.elbow = su + D["up"] * P["armU"]
        self.wrist = self.elbow + D["fore"] * P["armF"]
        self.hand = self.wrist + D["hand"] * 0.07 * k
        self.knee = Vector((self.hipx, 0, L)) + D["thigh"] * (L * 0.43)
        self.ankle = Vector((self.hipx + 0.004, 0, 0.06))
        self.parts = []   # (name, geo, mats, region)

    def side(self, v, s):
        return Vector((v.x * s, v.y, v.z))

    def add(self, name, geo, mats, region):
        self.parts.append((name, geo, mats, region))

    def bones(self):
        L, S, HB, R, k = self.L, self.S, self.HB, self.R, self.k
        hz = L + 0.03
        B = [("root", (0, 0, 0), (0, -0.25, 0), None),
             ("hips", (0, 0, hz), (0, 0, hz + (S - L) * 0.36), "root"),
             ("spine", (0, 0, hz + (S - L) * 0.36), (0, 0, hz + (S - L) * 0.71), "hips"),
             ("chest", (0, 0, hz + (S - L) * 0.71), (0, 0, S + 0.05 * k), "spine"),
             ("neck", (0, 0, S + 0.05 * k), (0, 0, HB), "chest"),
             ("head", (0, 0, HB), (0, 0, HB + R * 1.76), "neck")]
        ct = HB + R * 1.7
        B += [("cap1", (0, 0.07 * k, ct), (0, 0.27 * k, ct), "head"),
              ("cap2", (0, 0.27 * k, ct), (0, 0.35 * k, ct - 0.22 * k), "cap1"),
              ("cap3", (0, 0.35 * k, ct - 0.22 * k), (0, 0.34 * k, ct - 0.39 * k), "cap2")]
        for s, n in ((1, "L"), (-1, "R")):
            sv = lambda v: tuple(self.side(v, s))
            B += [("upperarm." + n, sv(Vector((self.sh, 0, S))), sv(self.elbow), "chest"),
                  ("forearm." + n, sv(self.elbow), sv(self.wrist), "upperarm." + n),
                  ("hand." + n, sv(self.wrist), sv(self.hand), "forearm." + n),
                  ("thigh." + n, (s * self.hipx, 0, L), sv(self.knee), "hips"),
                  ("shin." + n, sv(self.knee), sv(self.ankle), "thigh." + n),
                  ("foot." + n, sv(self.ankle), (s * (self.hipx + 0.004), -0.13, 0.02), "shin." + n)]
        return B

    # body regions -> weights
    def weight(self, region, i, co):
        x, y, z = co
        sd = "L" if x >= 0 else "R"
        L, S = self.L, self.S
        T = S - L
        ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (v - a) / (b - a))))
        if region in ("head", "neck", "chest", "hand.L", "hand.R", "hips"):
            return {region: 1.0}
        if region == "torso":
            if z >= L + 0.89 * T:
                w = {"chest": 1.0}
            elif z >= L + 0.61 * T:
                t = ss(L + 0.61 * T, L + 0.89 * T, z); w = {"chest": t, "spine": 1 - t}
            elif z >= L + 0.32 * T:
                t = ss(L + 0.32 * T, L + 0.61 * T, z); w = {"spine": t, "hips": 1 - t}
            else:
                w = {"hips": 1.0}
            if z < L:                                         # skirts and robes follow the legs a bit
                kk = 0.5 * ss(L, L * 0.55, z) * min(1.0, abs(x) / 0.08)
                if kk > 0:
                    w = {n: v * (1 - kk) for n, v in w.items()}
                    w["thigh." + sd] = w.get("thigh." + sd, 0) + kk * 0.6
                    w["shin." + sd] = kk * 0.4 * ss(L * 0.75, L * 0.35, z) + 0.0
                    tot = sum(w.values())
                    w = {n: v / tot for n, v in w.items()}
            if z > S - 0.06 and abs(x) > self.sh * 0.8:          # shoulders
                kk = 0.3 * ss(self.sh * 0.8, self.sh * 1.1, abs(x))
                w = {n: v * (1 - kk) for n, v in w.items()}
                w["upperarm." + sd] = w.get("upperarm." + sd, 0) + kk
            return w
        if region == "legs":
            t = ss(self.knee.z - 0.03, self.knee.z + 0.03, z)
            return {"thigh." + sd: t, "shin." + sd: 1 - t}
        if region == "boots":
            t = ss(-0.03, -0.08, y) if z < 0.12 else 0.0
            return {"foot." + sd: t, "shin." + sd: 1 - t}
        if region == "arm":
            if z > self.elbow.z + 0.015:
                t = ss(self.S - 0.02, self.S + 0.02, z)
                return {"upperarm." + sd: 1 - 0.35 * t, "chest": 0.35 * t}
            if z > self.wrist.z + 0.01:
                t = ss(self.elbow.z - 0.02, self.elbow.z + 0.02, z)
                return {"upperarm." + sd: t, "forearm." + sd: 1 - t}
            t = ss(self.wrist.z - 0.015, self.wrist.z + 0.015, z)
            return {"forearm." + sd: t, "hand." + sd: 1 - t}
        if region == "tail":                                  # ponytails, braids: swing on the cap chain
            t = (self.HC - z) / max(0.01, self.R * 2.2)
            return {"cap3": 1.0} if t > 0.66 else {"cap2": 1.0} if t > 0.33 else {"cap1": 1.0}
        raise KeyError(region)

    # ---------------------------------------------------------------- shared body
    def body(self, M, o):
        P, L, S, R, k, HC = self.P, self.L, self.S, self.R, self.k, self.HC
        g, bl = P.get("girth", 1.0), P.get("belly", 1.0)
        T = S - L
        zz = lambda z: L + (z - 0.47) * (T / 0.28)
        prof = [(0.215 * g * P.get("flare", 1.0), zz(0.40)), (0.19 * g * bl, zz(0.46)), (0.158 * g * bl, zz(0.54)),
                (0.152 * g, zz(0.62)), (0.166 * g, zz(0.69)), (0.155 * g, zz(0.755)), (0.105 * g, zz(0.795)), (0.05 * k, S + 0.065 * k)]
        self.add("Torso", lathe(prof, 10, sy=0.8, u_rep=3), [M["shirt"]], "torso")
        if o.get("robe"):     # long robe down to the shins
            rp = [(0.27 * g, 0.08), (0.24 * g, L * 0.45), (0.21 * g, L * 0.85), (0.19 * g * bl, zz(0.46) + 0.02)]
            self.add("Robe", lathe(rp, 10, sy=0.85, caps=(False, False), u_rep=3), [M["shirt"]], "torso")
        if o.get("belt"):
            bz = zz(0.53)
            self.add("Belt", lathe([(0.165 * g * bl, bz - 0.025), (0.163 * g * bl, bz + 0.025)], 10, sy=0.82, caps=(False, False)), [M["belt"]], "torso")
        self.add("Neck", lathe([(0.045 * k, S + 0.03), (0.045 * k, self.HB + 0.02)], 6, caps=(False, False)), [M["skin"]], "neck")
        self.add("Head", sphere((0, 0, HC), R, sides=10, rings=6, zs=1.05), [M["face"]], "head")
        ears = []
        for s in (1, -1):
            oe = Vector((s * R * 0.92, 0.015 * k, HC - 0.01 * k))
            ex = Vector((s * 1.0, 0.30, 0.38 + o.get("earUp", 0))).normalized()
            ey = (Vector((0, 0, 1)) - ex * ex.z).normalized()
            el = o.get("ear", 1.0) * k
            ears.append(prism([(0, -0.035 * el), (0.06 * el, -0.03 * el), (0.15 * el, 0.005 * el), (0.06 * el, 0.03 * el), (0, 0.04 * el)], 0.018 * k,
                              frame(oe, ex, ey, ex.cross(ey))))
        self.add("Ears", withmat(combine(*ears), 0), [M["skin"]], "head")
        legs, boots, sleeves, arms = [], [], [], []
        bootH = L * o.get("boot", 0.46)
        b = bootH / 0.215
        for s in (1, -1):
            hip = Vector((s * self.hipx * 0.97, 0, L - 0.04))
            kn = self.side(self.knee, s)
            if o.get("puffy"):
                mid = hip + (kn - hip) * 0.5 + Vector((s * 0.012, -0.01, 0))
                low = kn + (Vector((s * (self.hipx + 0.002), 0, bootH)) - kn) * 0.5
                legs.append(tube([hip, mid, kn + Vector((0, -0.012, 0)), low, Vector((s * (self.hipx + 0.002), 0, bootH - 0.01))],
                                 [0.07 * g, 0.088 * k, 0.084 * k, 0.07 * k, 0.05 * k], 8, caps=(False, False)))
            else:
                legs.append(tube([hip, kn + Vector((0, -0.008, 0)), Vector((s * (self.hipx + 0.002), 0, bootH - 0.01))],
                                 [0.05 * g * 0.95, 0.047 * k * 1.05, 0.045 * k * 1.05], 6, caps=(False, False)))
            cx = s * (self.hipx + 0.005)
            fs = o.get("foot", 1.0) * (0.85 + 0.15 * k)
            boots.append(withmat(lathe([(0.058 * fs, 0.0), (0.064 * fs, 0.06 * b), (0.062 * fs, 0.14 * b), (0.063 * fs, 0.215 * b)], 8,
                                       center=(cx, 0.0), caps=(True, False), u_rep=2), 0))
            boots.append(withmat(prism([(0.05 * fs, 0.0), (-0.12 * fs, 0.0), (-0.155 * fs, 0.03), (-0.13 * fs, 0.075), (-0.04 * fs, 0.10), (0.05 * fs, 0.09)],
                                       0.105 * fs, frame((cx, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))), 0))
            if o.get("cuff", True):
                # (never wider than the gap to the middle: a ring crossing it gets weighted to the other leg and the
                # two cuffs stretch into one band when the legs move)
                cf = min(fs, abs(cx) * 0.92 / 0.082)
                boots.append(withmat(lathe([(0.072 * cf, bootH - 0.03 * b), (0.082 * cf, bootH + 0.01), (0.075 * cf, bootH + 0.04 * b), (0.06 * cf, bootH + 0.047 * b)], 8,
                                           center=(cx, 0.0), caps=(False, False)), 1))
            sh = Vector((s * self.sh, 0, S))
            el, wr = self.side(self.elbow, s), self.side(self.wrist, s)
            long = o.get("longSleeve", False)
            send = wr + (el - wr) * 0.15 if long else el + (wr - el) * 0.1
            sleeves.append(tube([sh, el, send], [0.062 * g ** 0.5, 0.058 * k, (0.06 if long else 0.057) * k], 6, caps=(False, True)))
            arms.append(tube([el + (wr - el) * 0.05, wr], [0.04 * k, 0.034 * k], 6, caps=(False, False)))
            arms.append(sphere(tuple(self.side(self.hand, s) + Vector((0, 0, 0.01))), 0.042 * k, sides=6, rings=4, zs=1.1))
        self.add("Legs", withmat(combine(*legs), 0), [M["pants"]], "legs")
        self.add("Boots", combine(*boots), [M["boots"], M["cuffs"]], "boots")
        self.add("Sleeves", withmat(combine(*sleeves), 0), [M["shirt"]], "arm")
        self.add("Arms", withmat(combine(*arms), 0), [M["skin"]], "arm")

    def hair_arc(self, M, lat=(-30, 0, 30, 55), arc=(-35, 215), r=1.07):
        R, HC = self.R * r, self.HC
        prof = [(R * math.cos(math.radians(p)), HC + R * 1.05 * math.sin(math.radians(p))) for p in lat]
        self.add("Hair", lathe(prof, 8, arc=(math.radians(arc[0]), math.radians(arc[1])), u_rep=2), [M["hair"]], "head")

    def dome(self, name, M, mat, prof_r, region="head"):
        """Hat-like lathe on the head: prof_r = [(radius_k, z_k)] in head radii from the centre."""
        R, HC = self.R, self.HC
        self.add(name, lathe([(R * a, HC + R * b) for a, b in prof_r], 10, u_rep=2, caps=(False, True)), [M[mat]], region)

    def build(self, coll, x0):
        objs = []
        for name, geo, mats, region in self.parts:
            ob = NS["mk"](f"{self.key}_{name}", geo, mats, coll, smooth=True, snap=False)
            for i, v in enumerate(ob.data.vertices):
                for bn, val in self.weight(region, i, tuple(v.co)).items():
                    if val > 1e-4:
                        vg = ob.vertex_groups.get(bn) or ob.vertex_groups.new(name=bn)
                        vg.add([i], val, 'REPLACE')
            objs.append(ob)
        for o in bpy.context.scene.objects:
            if o:
                o.select_set(False)
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
        body = objs[0]
        body.name = body.data.name = "Folk_" + self.key
        ad = bpy.data.armatures.new("Rig_" + self.key)
        arm = bpy.data.objects.new("Rig_" + self.key, ad)
        coll.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        for o in bpy.context.scene.objects:
            if o:
                o.select_set(o is arm)
        bpy.ops.object.mode_set(mode='EDIT')
        for name, h, t, parent in self.bones():
            eb = ad.edit_bones.new(name)
            eb.head, eb.tail, eb.roll = h, t, 0.0
            if parent:
                eb.parent = ad.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        body.parent = arm
        md = body.modifiers.new("Armature", 'ARMATURE')
        md.object = arm
        arm.location.x = x0
        arm["mouth"] = [46, 21, 50, 22, 64, 32]
        return arm, body


# ---------------------------------------------------------------- the five
def make_all():
    coll = bpy.data.collections.get("Folk")
    if coll:
        for o in list(coll.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        for block in (bpy.data.meshes, bpy.data.armatures):
            for d in list(block):
                if d.users == 0 and d.name.startswith(("Folk_", "Rig_")):
                    block.remove(d)
    else:
        coll = bpy.data.collections.new("Folk")
        bpy.context.scene.collection.children.link(coll)

    leather = NS["save_tex"]("folk_leather", mulf(base(32, 32, (0.36, 0.22, 0.12)), 0.88 + 0.16 * nz(32, 32)))
    shared = {"boots": pmat("Folk Boots", (0.36, 0.22, 0.12), leather), "cuffs": pmat("Folk Cuffs", (0.62, 0.5, 0.3), fur("cuff", (0.62, 0.5, 0.3))),
              "belt": pmat("Folk Belt", (0.3, 0.18, 0.1)), "wood": pmat("Folk Wood", (0.47, 0.32, 0.18), plain("wood", (0.47, 0.32, 0.18))),
              "metal": pmat("Folk Metal", (0.74, 0.76, 0.8)), "gold": pmat("Folk Gold", (0.88, 0.66, 0.18))}

    def mats(name, skin, shirt, pants, hair, fc, extra=None):
        M = dict(shared)
        M["skin"] = pmat(f"Folk Skin {name}", skin)
        M["face"] = pmat(f"Folk Face {name}", skin, face(name, dict(fc, skin=skin, hair=hair)))
        M["shirt"] = pmat(f"Folk Shirt {name}", shirt[0], cloth("shirt_" + name, shirt[0], *shirt[1:]))
        M["pants"] = pmat(f"Folk Pants {name}", pants, cloth("pants_" + name, pants))
        M["hair"] = pmat(f"Folk Hair {name}", hair, plain("hair_" + name, hair, 0.18))
        for k, v in (extra or {}).items():
            M[k] = v
        return M

    people = []

    # ELDER BRAM: stooped, long white hair and beard, robe, staff with a crystal
    p = Person("bram", dict(leg=0.62, torso=0.42, R=0.142, armU=0.24, armF=0.21, sh=0.165, girth=1.18, belly=1.12, flare=1.1))
    M = mats("bram", (0.93, 0.72, 0.58), ((0.36, 0.24, 0.5), (0.85, 0.7, 0.3)), (0.3, 0.22, 0.36), (0.94, 0.94, 0.92),
             dict(sleepy=True, bushy=True, brow=(0.97, 0.97, 0.97), hairline=4, backdown=20))
    M["beard"] = pmat("Folk Beard bram", (0.95, 0.95, 0.93), plain("beard", (0.95, 0.95, 0.93), 0.2))
    M["crystal"] = pmat("Folk Crystal", (0.6, 0.85, 1.0), emit=1.5)
    p.body(M, dict(robe=True, belt=True, longSleeve=True, ear=1.15, earUp=-0.15))
    p.hair_arc(M, lat=(-50, -20, 10, 35), arc=(-25, 205))
    R, HC = p.R, p.HC
    p.add("Beard", lathe([(0.0, HC - R * 2.1), (R * 0.32, HC - R * 1.7), (R * 0.55, HC - R * 1.15), (R * 0.68, HC - R * 0.6), (R * 0.55, HC - R * 0.25)], 8,
                         center=(0, -R * 0.58), sy=0.62, caps=(False, False)), [M["beard"]], "head")
    p.add("Brows", combine(*[box((s * R * 0.3, -R * 0.86, HC + R * 0.27), (R * 0.28, R * 0.1, R * 0.1)) for s in (1, -1)]), [M["beard"]], "head")
    hand = p.side(p.hand, 1)
    p.add("Staff", combine(tube([hand + Vector((0, -0.03, -0.62)), hand + Vector((0, -0.03, 0.95))], [0.024, 0.02], 6),
                           withmat(sphere(tuple(hand + Vector((0, -0.03, 1.03))), 0.07, sides=5, rings=3, zs=1.6), 1)),
          [M["wood"], M["crystal"]], "hand.L")
    people.append(p)

    # WREN: woodcutter, auburn ponytail, green tunic, leather vest, axe on the back
    p = Person("wren", dict(leg=0.66, torso=0.38, R=0.146, armU=0.24, armF=0.21, sh=0.15, girth=1.02, belly=0.95))
    M = mats("wren", (0.86, 0.62, 0.44), ((0.26, 0.5, 0.2),), (0.4, 0.28, 0.16), (0.66, 0.26, 0.1),
             dict(iris=(0.2, 0.55, 0.2), blush=True, hairline=8))
    p.body(M, dict(belt=True))
    p.hair_arc(M)
    p.add("Fringe", lathe([(p.R * 1.08 * math.cos(math.radians(a)), p.HC + p.R * 1.1 * math.sin(math.radians(a))) for a in (32, 50, 70)], 6,
                          arc=(math.radians(220), math.radians(320)), caps=(False, False)), [M["hair"]], "head")
    tail = [Vector((0, p.R * 0.95, p.HC + p.R * 0.35)), Vector((0, p.R * 1.35, p.HC - p.R * 0.4)), Vector((0, p.R * 1.4, p.HC - p.R * 1.3)), Vector((0, p.R * 1.3, p.HC - p.R * 2.1))]
    p.add("Ponytail", tube(tail, [0.05, 0.055, 0.04, 0.0], 6), [M["hair"]], "tail")
    vest = lathe([(0.17, p.L + 0.08), (0.165, p.S - 0.1), (0.13, p.S)], 10, sy=0.82, arc=(math.radians(-40), math.radians(220)), caps=(False, False))
    p.add("Vest", vest, [shared["boots"]], "torso")
    ax0 = Vector((0.12, 0.17, p.S + 0.05)); ax1 = Vector((-0.14, 0.17, p.L + 0.08))
    p.add("Axe", combine(beam(ax1, ax0, 0.035, 0.03, (0, 1, 0)), withmat(prism([(0, 0), (0.12, -0.03), (0.13, 0.1), (0, 0.07)], 0.02,
          frame(ax0 + Vector((0.0, 0.01, -0.05)), (1, 0, 0), (0, 0, 1), (0, -1, 0))), 1)), [M["wood"], shared["metal"]], "chest")
    people.append(p)

    # OLLO: trader, turban with a jewel, big moustache, orange robe-shirt and sash, huge backpack
    p = Person("ollo", dict(leg=0.7, torso=0.46, R=0.15, armU=0.26, armF=0.23, sh=0.175, girth=1.3, belly=1.28))
    M = mats("ollo", (0.62, 0.4, 0.26), ((0.85, 0.5, 0.15), (0.6, 0.15, 0.1)), (0.5, 0.22, 0.1), (0.1, 0.07, 0.06),
             dict(bushy=True, brow=(0.08, 0.05, 0.04), mustache=(0.1, 0.07, 0.06), hairline=9))
    M["turban"] = pmat("Folk Turban", (0.92, 0.88, 0.76), cloth("turban", (0.92, 0.88, 0.76), (0.75, 0.25, 0.15)))
    M["jewel"] = pmat("Folk Jewel", (1.0, 0.25, 0.2), emit=1.0)
    p.body(M, dict(belt=True, longSleeve=True))
    p.dome("Turban", M, "turban", [(1.08, 0.06), (1.18, 0.3), (1.22, 0.58), (1.1, 0.85), (0.8, 1.05), (0.3, 1.17)])
    p.add("Jewel", prism([(0, 0.035), (0.03, 0), (0, -0.035), (-0.03, 0)], 0.02, frame((0, -p.R * 1.18, p.HC + p.R * 0.5), (1, 0, 0), (0, 0, 1), (0, -1, 0))), [M["jewel"]], "head")
    p.add("Moustache", prism([(-0.07, 0), (-0.02, 0.012), (0, 0.004), (0.02, 0.012), (0.07, 0), (0.05, -0.02), (0, -0.008), (-0.05, -0.02)], 0.02,
                             frame((0, -p.R * 0.98, p.HC - p.R * 0.25), (1, 0, 0), (0, 0, 1), (0, -1, 0))), [M["hair"]], "head")
    pk = Vector((0, 0.27, p.L + 0.28))
    p.add("Pack", combine(withmat(box(tuple(pk), (0.36, 0.22, 0.42)), 0), withmat(tube([pk + Vector((-0.22, 0.0, 0.26)), pk + Vector((0.22, 0.0, 0.26))], [0.07, 0.07], 6), 1),
                          withmat(tube([pk + Vector((0.2, -0.02, -0.15)), pk + Vector((0.2, -0.02, 0.35))], [0.02, 0.02], 4), 2)),
          [shared["boots"], M["turban"], shared["wood"]], "chest")
    people.append(p)

    turban_m, jewel_m = M["turban"], M["jewel"]   # (shared with Oska: same hat)

    # OSKA: Ollo's old travelling partner, a sellsword: the same turban and jewel, a short black beard, broad shoulders
    # and a thick neck, a sleeveless vest over bare arms, a red sash, puffy pants into the boots (no pack: his big sword
    # is strapped on in the game)
    p = Person("oska", dict(leg=0.74, torso=0.5, R=0.148, armU=0.27, armF=0.24, sh=0.205, girth=1.38, belly=1.0, flare=0.82, hipw=1.32))
    M = mats("oska", (0.55, 0.36, 0.24), ((0.34, 0.22, 0.14),), (0.62, 0.46, 0.26), (0.08, 0.06, 0.05),
             dict(bushy=True, brow=(0.06, 0.04, 0.03), hairline=9))
    M["turban"], M["jewel"] = turban_m, jewel_m
    M["beard"] = pmat("Folk Beard oska", (0.08, 0.06, 0.05), plain("beard_oska", (0.08, 0.06, 0.05), 0.2))
    M["sash"] = pmat("Folk Sash oska", (0.72, 0.12, 0.1), cloth("sash_oska", (0.72, 0.12, 0.1), (0.9, 0.7, 0.2)))
    p.body(M, dict(belt=False, longSleeve=False, puffy=True, boot=0.34, foot=1.12))
    p.dome("Turban", M, "turban", [(1.08, 0.06), (1.18, 0.3), (1.22, 0.58), (1.1, 0.85), (0.8, 1.05), (0.3, 1.17)])
    p.add("Jewel", prism([(0, 0.035), (0.03, 0), (0, -0.035), (-0.03, 0)], 0.02, frame((0, -p.R * 1.18, p.HC + p.R * 0.5), (1, 0, 0), (0, 0, 1), (0, -1, 0))), [M["jewel"]], "head")
    R, HC = p.R, p.HC
    p.add("Beard", lathe([(0.0, HC - R * 1.55), (R * 0.42, HC - R * 1.35), (R * 0.66, HC - R * 0.95), (R * 0.74, HC - R * 0.5), (R * 0.62, HC - R * 0.2)], 8,
                         center=(0, -R * 0.55), sy=0.66, caps=(False, False)), [M["beard"]], "head")
    p.add("Brows", combine(*[box((s * R * 0.3, -R * 0.87, HC + R * 0.24), (R * 0.3, R * 0.1, R * 0.08)) for s in (1, -1)]), [M["beard"]], "head")
    g = 1.38
    bz = p.L + (p.S - p.L) * 0.22
    p.add("Sash", combine(lathe([(0.2 * g * 0.82, bz - 0.04), (0.205 * g * 0.82, bz + 0.04)], 10, sy=0.82, caps=(False, False)),
                          tube([Vector((0.12, -0.16, bz)), Vector((0.15, -0.19, bz - 0.14)), Vector((0.14, -0.18, bz - 0.26))], [0.03, 0.028, 0.02], 4)),
          [M["sash"]], "torso")
    vest = lathe([(0.205 * g * 0.82, p.L + 0.1), (0.2 * g * 0.82, p.S - 0.12), (0.14, p.S + 0.01)], 10, sy=0.84, arc=(math.radians(-50), math.radians(230)), caps=(False, False))
    p.add("Vest", vest, [shared["boots"]], "torso")
    people.append(p)

    # TILDA: ice fisher, round fur hat, blonde braids, red scarf, blue coat, rod
    p = Person("tilda", dict(leg=0.6, torso=0.38, R=0.15, armU=0.23, armF=0.2, sh=0.155, girth=1.15, belly=1.05, flare=1.25))
    M = mats("tilda", (0.97, 0.8, 0.68), ((0.22, 0.42, 0.72), (0.9, 0.9, 0.95), True), (0.18, 0.24, 0.4), (0.95, 0.8, 0.35),
             dict(iris=(0.2, 0.45, 0.8), blush=True, hairline=8))
    M["furhat"] = pmat("Folk Fur Hat", (0.55, 0.4, 0.28), fur("furhat", (0.55, 0.4, 0.28)))
    M["scarf"] = pmat("Folk Scarf", (0.85, 0.15, 0.12), cloth("scarf", (0.85, 0.15, 0.12), (0.95, 0.9, 0.85)))
    p.body(M, dict(belt=True, longSleeve=True, foot=1.1))
    p.hair_arc(M, lat=(-25, 0, 25, 45))
    p.dome("FurHat", M, "furhat", [(1.1, 0.12), (1.3, 0.3), (1.34, 0.6), (1.18, 0.92), (0.75, 1.18), (0.1, 1.26)])
    for s in (1, -1):
        bt = [Vector((s * p.R * 0.85, 0.02, p.HC - p.R * 0.1)), Vector((s * p.R * 0.95, -0.01, p.HC - p.R * 0.9)), Vector((s * p.R * 0.9, -0.02, p.HC - p.R * 1.7))]
        p.add("Braid", tube(bt, [0.035, 0.032, 0.02], 5), [M["hair"]], "head")
    p.add("Scarf", combine(lathe([(0.075 * p.k * 1.3, p.S + 0.0), (0.085 * p.k * 1.3, p.S + 0.04), (0.07 * p.k * 1.3, p.S + 0.085)], 8, caps=(False, False)),
                           tube([Vector((0.06, -0.08, p.S + 0.02)), Vector((0.08, -0.14, p.S - 0.12)), Vector((0.085, -0.15, p.S - 0.24))], [0.035, 0.03, 0.028], 4)),
          [M["scarf"]], "chest")
    hand = p.side(p.hand, 1)
    p.add("Rod", tube([hand + Vector((0, 0.03, -0.05)), hand + Vector((0, -0.55, 0.85))], [0.016, 0.008], 4), [M["wood"]], "hand.L")
    people.append(p)

    # KIP: the kid, cap with a brim, freckles, big eyes, red shirt, shorts
    p = Person("kip", dict(leg=0.38, torso=0.25, R=0.158, armU=0.15, armF=0.13, sh=0.13, girth=0.92, belly=0.98))
    M = mats("kip", (0.94, 0.74, 0.58), ((0.82, 0.28, 0.2), (0.95, 0.85, 0.3)), (0.24, 0.32, 0.62), (0.4, 0.22, 0.08),
             dict(freckles=True, iris=(0.35, 0.22, 0.1), hairline=8))
    M["capk"] = pmat("Folk Cap kip", (0.25, 0.5, 0.85), cloth("capk", (0.25, 0.5, 0.85)))
    p.body(M, dict(belt=False, boot=0.5))
    p.hair_arc(M, lat=(-30, 0, 30, 50), r=1.09)
    p.dome("Cap", M, "capk", [(1.1, 0.22), (1.13, 0.5), (0.95, 0.85), (0.55, 1.08), (0.12, 1.14)])
    p.add("Brim", prism([(-0.13, 0), (0.13, 0), (0.1, 0.1), (-0.1, 0.1)], 0.018, frame((0, -p.R * 1.02, p.HC + p.R * 0.3), (1, 0, 0), (0, -1, 0.15), (0, 0, -1))),
          [M["capk"]], "head")
    people.append(p)

    # SKELETON: the sky base's bone soldiers. Not a villager: an enemy on the same skeleton, so it plays the hero's
    # swings and taunts. Skull with dark sockets and a cold glow in them, a rusty half-helm, ribs, spine and pelvis,
    # thin limb bones, a rusty pauldron and a rag of a sash (the sword is fitted in the game)
    p = Person("skel", dict(leg=0.7, torso=0.44, R=0.13, armU=0.26, armF=0.23, sh=0.17, girth=0.7, belly=0.7))
    bone_m = pmat("Folk Bone", (0.9, 0.86, 0.76), plain("bone", (0.9, 0.86, 0.76), 0.16))
    sock_m = pmat("Folk Socket", (0.05, 0.03, 0.05))
    glow_m = pmat("Folk Skel Eye", (0.55, 1.0, 0.85), emit=2.5)
    rust_m = pmat("Folk Rust", (0.45, 0.26, 0.15), plain("rust", (0.45, 0.26, 0.15), 0.28))
    rag_m = pmat("Folk Rag", (0.38, 0.08, 0.1), cloth("rag", (0.38, 0.08, 0.1)))
    R, HC, L, S = p.R, p.HC, p.L, p.S
    T = S - L
    skull = sphere((0, 0.01, HC + R * 0.12), R, sides=8, rings=6, zs=1.08)
    jaw = box((0, -R * 0.3, HC - R * 0.78), (R * 1.15, R * 0.95, R * 0.34))
    teeth = box((0, -R * 0.77, HC - R * 0.52), (R * 0.8, R * 0.06, R * 0.16))
    sockets = [sphere((sd * R * 0.4, -R * 0.8, HC + R * 0.12), R * 0.27, sides=6, rings=4) for sd in (1, -1)]
    eyes = [sphere((sd * R * 0.4, -R * 0.93, HC + R * 0.1), R * 0.1, sides=4, rings=3) for sd in (1, -1)]
    p.add("Skull", combine(withmat(skull, 0), withmat(jaw, 0), withmat(teeth, 0), withmat(combine(*sockets), 1), withmat(combine(*eyes), 2)),
          [bone_m, sock_m, glow_m], "head")
    p.dome("Helm", dict(rust=rust_m), "rust", [(1.12, 0.3), (1.16, 0.55), (1.02, 0.86), (0.6, 1.1), (0.1, 1.18)])
    p.add("NeckBones", tube([(0, 0.01, S + 0.02), (0, 0.01, p.HB + 0.03)], [0.03, 0.028], 5), [bone_m], "neck")
    p.add("Spine", tube([(0, 0.05, L + 0.02), (0, 0.06, L + T * 0.5), (0, 0.04, S + 0.04)], [0.035, 0.035, 0.033], 5), [bone_m], "torso")
    ribs = []
    for i in range(5):
        z = L + T * (0.46 + i * 0.11)
        rx, ry = 0.15 * (1 - abs(i - 2.5) * 0.09), 0.11 * (1 - abs(i - 2.5) * 0.08)
        pts = [(rx * math.cos(math.radians(a_)), 0.03 + ry * math.sin(math.radians(a_)), z - 0.02 * math.sin(math.radians(a_ + 90))) for a_ in range(-70, 251, 40)]
        ribs.append(tube(pts, [0.016] * len(pts), 4))
    p.add("Ribs", combine(*ribs, box((0, -0.105, L + T * 0.72), (0.035, 0.03, T * 0.36))), [bone_m], "torso")
    p.add("Pelvis", combine(box((0, 0.02, L + 0.03), (0.27, 0.12, 0.1)), box((0, 0.03, L - 0.02), (0.12, 0.08, 0.08))), [bone_m], "hips")
    p.add("Clavicle", tube([(-p.sh, 0.0, S - 0.01), (0, -0.04, S - 0.03), (p.sh, 0.0, S - 0.01)], [0.024, 0.024, 0.024], 4), [bone_m], "chest")
    p.add("Pauldron", sphere((-p.sh - 0.01, 0.0, S + 0.01), 0.085, sides=6, rings=4, zs=0.7), [rust_m], "chest")
    p.add("Sash", combine(lathe([(0.15, L + 0.06), (0.152, L + 0.11)], 8, sy=0.85, caps=(False, False)),
                          tube([(0.06, -0.12, L + 0.07), (0.08, -0.13, L - 0.12), (0.06, -0.12, L - 0.26)], [0.04, 0.035, 0.02], 4)), [rag_m], "hips")
    arms, legs, feet = [], [], []
    for sd in (1, -1):
        sh_ = Vector((sd * p.sh, 0, S)); el = p.side(p.elbow, sd); wr = p.side(p.wrist, sd); hd = p.side(p.hand, sd)
        arms += [tube([sh_, el], [0.028, 0.024], 5), tube([el, wr], [0.022, 0.019], 5), sphere(tuple(el), 0.032, sides=5, rings=3),
                 box(tuple(hd + Vector((0, 0, 0.01))), (0.05, 0.035, 0.08))]
        hip = Vector((sd * p.hipx, 0, L)); kn = p.side(p.knee, sd); an = p.side(p.ankle, sd) + Vector((0, 0, 0.05))
        legs += [tube([hip, kn], [0.034, 0.03], 5), tube([kn, an], [0.028, 0.024], 5), sphere(tuple(kn), 0.04, sides=5, rings=3)]
        feet.append(box((sd * (p.hipx + 0.004), -0.05, 0.025), (0.075, 0.17, 0.05)))
    p.add("ArmBones", combine(*arms), [bone_m], "arm")
    p.add("LegBones", combine(*legs), [bone_m], "legs")
    p.add("FootBones", combine(*feet), [bone_m], "boots")
    people.append(p)

    out = []
    for i, p in enumerate(people):
        out.append(p.build(coll, (i - 3) * 1.2))
    return out


def export(rigs):
    objs = [o for pair in rigs for o in pair]
    for o in bpy.context.scene.objects:
        if o:
            o.select_set(o in objs)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=False, export_skins=True, export_def_bones=True, export_yup=True,
                              export_materials='EXPORT', export_image_format='AUTO', export_extras=True)
    print("folk.glb KB", os.path.getsize(GLB) // 1024, "| people", len(rigs))


if __name__ == "__main__":
    if bpy.app.background:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    export(make_all())
