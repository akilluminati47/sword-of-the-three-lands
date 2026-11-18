"""Rig the PS1 hero and export it for the game.

Deform skeleton (root, hips, spine, chest, neck, head, 3-bone cap, arms, legs),
IK legs with knee poles, FK everything else, control shapes, bone collections,
six actions (Idle, Walk, Run, Jump, Attack, Raise) and a GLB with the sword
and the shrine sword as separate skinned meshes.

Run inside Blender (Blender MCP exec, or blender -b --python rig_hero.py).
It rebuilds the scene with build_hero_ps1.py first.
"""
import math
import os

import bpy
from mathutils import Quaternion, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.join(ROOT, "game", "assets", "hero.glb")
FPS = 24

# ---------------------------------------------------------------- scene
NS = {"__file__": os.path.join(ROOT, "build_hero_ps1.py"), "__name__": "__main__"}
exec(compile(open(NS["__file__"], encoding="utf-8").read(), NS["__file__"], "exec"), NS)
scn = bpy.context.scene
hero_coll = bpy.data.collections["PS1 Hero"]


def override(**kw):
    wm = bpy.context.window_manager
    for win in wm.windows:
        for area in win.screen.areas:
            if area.type == 'VIEW_3D':
                reg = next(r for r in area.regions if r.type == 'WINDOW')
                kw.update(window=win, screen=win.screen, area=area, region=reg)
                return bpy.context.temp_override(**kw)
    return bpy.context.temp_override(**kw)


def select_only(objs, active):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def set_mode(ob, mode):
    select_only([ob], ob)
    with override(active_object=ob, object=ob):
        bpy.ops.object.mode_set(mode=mode)


# ---------------------------------------------------------------- shrine sword (hidden until the ending)
def legend_sword():
    prism, box, tube, frame, combine, withmat, mk = (NS[k] for k in
                                                      ("prism", "box", "tube", "frame", "combine", "withmat", "mk"))
    grip_mat = bpy.data.materials.get("PS1 Grip") or NS["material"]("PS1 Grip", (0.55, 0.12, 0.08))
    gem_mat = bpy.data.materials.get("PS1 Gem") or NS["material"]("PS1 Gem", (0.95, 0.20, 0.12), emit=1.4)
    hand = Vector((0.228, -0.048, 0.432))
    d = Vector((-0.30, -0.62, -0.42)).normalized()
    ex = d.cross(Vector((0, 0, 1))).normalized()
    ez = ex.cross(d)
    G = frame(hand + d * 0.045, ex, d, ez)
    blade = prism([(-0.026, 0.0), (0.026, 0.0), (0.029, 0.36), (0.0, 0.47), (-0.029, 0.36)], 0.012, G)
    sun = [(0.05 * math.cos(math.pi / 8 + k * math.pi / 4), 0.05 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
    disc = withmat(prism(sun, 0.03, G), 3)
    bar = withmat(box((0, 0, 0), (0.17, 0.026, 0.026), G), 3)
    gem = withmat(prism([(x * 0.4, y * 0.4) for x, y in sun], 0.034, G), 5)
    grip = withmat(NS["xf"](tube([(0, -0.02, 0), (0, -0.115, 0)], [0.015, 0.015], 6), G), 4)
    pommel = withmat(box((0, -0.125, 0), (0.034, 0.024, 0.034), G), 3)
    mats = [bpy.data.materials["PS1 Blade"], bpy.data.materials["PS1 Blade"], bpy.data.materials["PS1 Silver"],
            bpy.data.materials["PS1 Gold"], grip_mat, gem_mat]
    return mk("LegendSword", combine(blade, disc, bar, gem, grip, pommel), mats, hero_coll)


legend = legend_sword()

# strip the vertex-snap modifiers (the game snaps in its shader)
PARTS = ["Head", "Hair", "Mask", "Ears", "Cap", "Neck", "Tunic", "Fringe", "Belt", "Legs", "Boots",
         "Sleeves", "Arms", "Bracer", "Sword", "Shield", "LegendSword"]
for n in PARTS:
    ob = bpy.data.objects[n]
    for md in list(ob.modifiers):
        ob.modifiers.remove(md)


# ---------------------------------------------------------------- weights
def clamp01(t):
    return max(0.0, min(1.0, t))


def ss(a, b, x):
    t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def sd(x):
    return "L" if x >= 0 else "R"


def scaled(w, k):
    return {n: v * (1 - k) for n, v in w.items()}


def w_torso(x, y, z):
    if z >= 0.72:
        w = {"chest": 1.0}
    elif z >= 0.64:
        t = ss(0.64, 0.72, z)
        w = {"chest": t, "spine": 1 - t}
    elif z >= 0.56:
        t = ss(0.56, 0.64, z)
        w = {"spine": t, "hips": 1 - t}
    else:
        w = {"hips": 1.0}
    if z < 0.47:                                   # skirt follows the legs a little
        k = 0.45 * ss(0.47, 0.36, z) * min(1.0, abs(x) / 0.08)
        if k > 0:
            w = scaled(w, k)
            w["thigh." + sd(x)] = k
    if z > 0.68 and abs(x) > 0.12:                 # shoulders
        k = 0.3 * ss(0.12, 0.16, abs(x))
        w = scaled(w, k)
        w["upperarm." + sd(x)] = w.get("upperarm." + sd(x), 0) + k
    return w


CAP_RING = [{"head": 1}, {"head": 1}, {"head": .5, "cap1": .5}, {"cap1": 1}, {"cap1": .4, "cap2": .6},
            {"cap2": 1}, {"cap2": .4, "cap3": .6}, {"cap3": 1}]


def rule(part, i, co):
    x, y, z = co
    if part in ("Head", "Hair", "Mask", "Ears"):
        return {"head": 1}
    if part == "Cap":
        return CAP_RING[min(i // 8, 7)]
    if part == "Neck":
        return {"neck": 1}
    if part in ("Tunic", "Fringe", "Belt"):
        return w_torso(x, y, z)
    if part == "Legs":
        t = ss(0.27, 0.33, z)
        return {"thigh." + sd(x): t, "shin." + sd(x): 1 - t}
    if part == "Boots":
        t = ss(-0.03, -0.08, y) if z < 0.12 else 0.0
        return {"foot." + sd(x): t, "shin." + sd(x): 1 - t}
    if part == "Sleeves":
        return {"upperarm." + sd(x): .65, "chest": .35} if (i % 18) // 6 == 0 else {"upperarm." + sd(x): 1}
    if part == "Arms":
        s = sd(x)
        if z > 0.59:
            return {"forearm." + s: .6, "upperarm." + s: .4}
        t = ss(0.455, 0.48, z)
        return {"forearm." + s: t, "hand." + s: 1 - t}
    if part == "Bracer":
        return {"forearm.L": 1}
    if part in ("Sword", "LegendSword"):
        return {"hand.L": 1}
    if part == "Shield":
        return {"chest": 1}
    raise KeyError(part)


for n in PARTS:
    ob = bpy.data.objects[n]
    for i, v in enumerate(ob.data.vertices):
        for name, val in rule(n, i, tuple(v.co)).items():
            if val > 1e-4:
                g = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
                g.add([i], val, 'REPLACE')

# join the body (swords and shield stay separate so the game can move them between sockets)
body_parts = [bpy.data.objects[n] for n in PARTS if n not in ("Sword", "LegendSword", "Shield")]
select_only(body_parts, body_parts[0])
with override(active_object=body_parts[0], object=body_parts[0],
              selected_objects=body_parts, selected_editable_objects=body_parts):
    bpy.ops.object.join()
hero = body_parts[0]
hero.name = hero.data.name = "Hero"
sword = bpy.data.objects["Sword"]
shield = bpy.data.objects["Shield"]

# ---------------------------------------------------------------- armature
BONES = [
    ("root", (0, 0, 0), (0, -0.25, 0), None, True),
    ("hips", (0, 0, 0.50), (0, 0, 0.60), "root", True),
    ("spine", (0, 0, 0.60), (0, 0, 0.70), "hips", True),
    ("chest", (0, 0, 0.70), (0, 0, 0.80), "spine", True),
    ("neck", (0, 0, 0.80), (0, 0, 0.87), "chest", True),
    ("head", (0, 0, 0.87), (0, 0, 1.16), "neck", True),
    ("cap1", (0, 0.07, 1.15), (0, 0.27, 1.15), "head", True),
    ("cap2", (0, 0.27, 1.15), (0, 0.35, 0.93), "cap1", True),
    ("cap3", (0, 0.35, 0.93), (0, 0.34, 0.76), "cap2", True),
]
for s, S in ((1, "L"), (-1, "R")):
    BONES += [
        ("upperarm." + S, (s * 0.145, 0, 0.75), (s * 0.212, -0.008, 0.605), "chest", True),
        ("forearm." + S, (s * 0.212, -0.008, 0.605), (s * 0.226, -0.04, 0.468), "upperarm." + S, True),
        ("hand." + S, (s * 0.226, -0.04, 0.468), (s * 0.229, -0.05, 0.40), "forearm." + S, True),
        ("thigh." + S, (s * 0.08, 0, 0.47), (s * 0.081, -0.02, 0.27), "hips", True),
        ("shin." + S, (s * 0.081, -0.02, 0.27), (s * 0.085, 0, 0.06), "thigh." + S, True),
        ("foot." + S, (s * 0.085, 0, 0.06), (s * 0.085, -0.13, 0.02), "shin." + S, True),
        ("foot_ik." + S, (s * 0.085, 0, 0.06), (s * 0.085, -0.13, 0.02), "root", False),
        ("knee_pole." + S, (s * 0.081, -0.5, 0.27), (s * 0.081, -0.5, 0.33), "root", False),
    ]

ad = bpy.data.armatures.new("HeroRig")
arm = bpy.data.objects.new("HeroRig", ad)
hero_coll.objects.link(arm)
ad.display_type = 'OCTAHEDRAL'
arm.show_in_front = True
set_mode(arm, 'EDIT')
for name, h, t, parent, deform in BONES:
    eb = ad.edit_bones.new(name)
    eb.head, eb.tail, eb.roll = h, t, 0.0
    eb.use_deform = deform
    if parent:
        eb.parent = ad.edit_bones[parent]
        eb.use_connect = False
set_mode(arm, 'OBJECT')

for ob in (hero, sword, legend, shield):
    ob.parent = arm
    md = ob.modifiers.new("Armature", 'ARMATURE')
    md.object = arm

# bone collections and control shapes
c_ctrl = ad.collections.new("Controls")
c_fk = ad.collections.new("FK")
c_mech = ad.collections.new("Leg Mechanics")
for b in ad.bones:
    n = b.name
    if n.startswith(("root", "hips", "foot_ik", "knee_pole")):
        c_ctrl.assign(b)
    elif n.startswith(("thigh", "shin", "foot")):
        c_mech.assign(b)
    else:
        c_fk.assign(b)
c_mech.is_visible = False

wcoll = bpy.data.collections.get("PS1 Widgets") or bpy.data.collections.new("PS1 Widgets")
if wcoll.name not in scn.collection.children:
    scn.collection.children.link(wcoll)
wcoll.hide_viewport = wcoll.hide_render = True


def widget(name, verts, edges):
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, edges, [])
    ob = bpy.data.objects.new(name, me)
    wcoll.objects.link(ob)
    return ob


n = 16
w_circle = widget("WGT_circle", [(math.cos(2 * math.pi * i / n), 0, math.sin(2 * math.pi * i / n)) for i in range(n)],
                  [(i, (i + 1) % n) for i in range(n)])
cv = [(x, y, z) for x in (-.5, .5) for y in (0, 1) for z in (-.5, .5)]
w_box = widget("WGT_box", cv, [(a, b) for a in range(8) for b in range(a + 1, 8)
                                if sum(1 for k in range(3) if cv[a][k] != cv[b][k]) == 1])
w_diamond = widget("WGT_diamond", [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)],
                   [(a, b) for a in range(6) for b in range(a + 1, 6) if a // 2 != b // 2])
SHAPES = {"root": (w_circle, 1.6), "hips": (w_circle, 2.2), "spine": (w_circle, 1.6), "chest": (w_circle, 1.6),
          "head": (w_circle, 0.7), "foot_ik.L": (w_box, 1.0), "foot_ik.R": (w_box, 1.0),
          "knee_pole.L": (w_diamond, 0.5), "knee_pole.R": (w_diamond, 0.5)}
for name, (wg, sc) in SHAPES.items():
    pb = arm.pose.bones[name]
    pb.custom_shape = wg
    pb.custom_shape_scale_xyz = (sc, sc, sc)

# IK legs
for S in ("L", "R"):
    ik = arm.pose.bones["shin." + S].constraints.new('IK')
    ik.target, ik.subtarget = arm, "foot_ik." + S
    ik.pole_target, ik.pole_subtarget = arm, "knee_pole." + S
    ik.chain_count = 2
    cr = arm.pose.bones["foot." + S].constraints.new('COPY_ROTATION')
    cr.target, cr.subtarget = arm, "foot_ik." + S

for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
    pb.location = (0, 0, 0)
    pb.rotation_quaternion = (1, 0, 0, 0)


def rest_err(S):
    bpy.context.view_layer.update()
    err = 0.0
    for b in ("thigh." + S, "shin." + S):
        pm = arm.pose.bones[b].matrix.to_3x3()
        rm = ad.bones[b].matrix_local.to_3x3()
        err += (pm @ rm.inverted()).to_quaternion().angle
    return err


POLE = {}
for S in ("L", "R"):
    ik = arm.pose.bones["shin." + S].constraints[0]
    best = min((rest_err(S) if not setattr(ik, "pole_angle", math.radians(a)) else 0, a) for a in (-90, 0, 90, 180))
    ik.pole_angle = math.radians(best[1])
    POLE[S] = (best[1], round(best[0], 4))
bpy.context.view_layer.update()

# ---------------------------------------------------------------- actions
REST = {b.name: b.matrix_local.to_3x3() for b in ad.bones}
AXIS = {"x": Vector((1, 0, 0)), "y": Vector((0, 1, 0)), "z": Vector((0, 0, 1))}
KEYED = [b.name for b in ad.bones if not b.name.startswith(("thigh", "shin", "foot."))]


def qrot(name, rots):
    bi = REST[name].inverted()
    q = Quaternion()
    for ax, deg in rots:
        q = q @ Quaternion((bi @ AXIS[ax]).normalized(), math.radians(deg))
    return q


def pose_key(f, P):
    """P: {bone: {"r": [(axis, deg)], "l": (x, y, z)}} in armature rest space; absent bones key rest."""
    for name in KEYED:
        pb = arm.pose.bones[name]
        spec = P.get(name, {})
        pb.rotation_quaternion = qrot(name, spec.get("r", []))
        pb.location = REST[name].inverted() @ Vector(spec.get("l", (0, 0, 0)))
        pb.keyframe_insert("rotation_quaternion", frame=f, group=name)
        pb.keyframe_insert("location", frame=f, group=name)


def make_action(name, keys, interp):
    prefs = bpy.context.preferences.edit
    old = prefs.keyframe_new_interpolation_type
    prefs.keyframe_new_interpolation_type = interp
    old_act = bpy.data.actions.get(name)
    if old_act:
        bpy.data.actions.remove(old_act)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    for f, P in keys:
        pose_key(f, P)
    prefs.keyframe_new_interpolation_type = old
    return act


TAU = 2 * math.pi


def arms_idle(b=0.0):
    return {"upperarm.L": {"r": [("y", -10), ("x", 3 * b)]}, "upperarm.R": {"r": [("y", 10), ("x", 3 * b)]},
            "forearm.L": {"r": [("x", -15)]}, "forearm.R": {"r": [("x", -15)]}}


def idle(p):
    b = math.sin(TAU * p)
    P = arms_idle(b)
    P.update({"hips": {"l": (0, 0, -0.02 + 0.004 * b)}, "spine": {"r": [("x", 1 + b)]},
              "chest": {"r": [("x", 1.5 * b)]}, "head": {"r": [("z", 4 * math.sin(TAU * p + 1)), ("x", -1 - b)]},
              "cap1": {"r": [("x", 2 * b)]}, "cap2": {"r": [("x", 3 * math.sin(TAU * p - 0.6))]},
              "cap3": {"r": [("x", 4 * math.sin(TAU * p - 1.2))]}})
    return P


def walk(p, S=0.15, lift=0.07):
    c = math.cos(TAU * p)
    s2 = math.sin(2 * TAU * p)
    P = {"hips": {"l": (0, 0, -0.025 - 0.012 * c * c * 2 + 0.012), "r": [("z", -6 * c)]},
         "spine": {"r": [("z", 8 * c), ("x", 4)]}, "chest": {"r": [("x", 2)]},
         "head": {"r": [("z", -3 * c), ("x", -4)]},
         "upperarm.L": {"r": [("y", -10), ("x", 20 * c)]}, "upperarm.R": {"r": [("y", 10), ("x", -20 * c)]},
         "forearm.L": {"r": [("x", -15 - 12 * max(0, -c))]}, "forearm.R": {"r": [("x", -15 - 12 * max(0, c))]},
         "cap1": {"r": [("x", 4 * s2)]}, "cap2": {"r": [("x", 6 * math.sin(2 * TAU * p - 0.8))]},
         "cap3": {"r": [("x", 8 * math.sin(2 * TAU * p - 1.6))]}}
    for side, ph in (("L", 0.0), ("R", 0.5)):
        q = (p + ph) % 1.0
        if q < 0.5:
            y, z = -S + 2 * S * (q / 0.5), 0.0
            roll = -10 + 10 * ss(0, 0.15, q) + 25 * ss(0.3, 0.5, q)
        else:
            t = (q - 0.5) / 0.5
            y, z = S * math.cos(math.pi * t), lift * math.sin(math.pi * t)
            roll = 25 - 35 * ss(0, 1, t)
        P["foot_ik." + side] = {"l": (0, y, z), "r": [("x", roll)]}
    return P


def run(p, S=0.20, lift=0.16):
    c = math.cos(TAU * p)
    P = {"hips": {"l": (0, 0, -0.045 - 0.02 * math.cos(2 * TAU * (p - 0.2))), "r": [("z", -9 * c)]},
         "spine": {"r": [("z", 12 * c), ("x", 10)]}, "chest": {"r": [("x", 4)]},
         "head": {"r": [("z", -4 * c), ("x", -9)]},
         "upperarm.L": {"r": [("y", -12), ("x", 40 * c)]}, "upperarm.R": {"r": [("y", 12), ("x", -40 * c)]},
         "forearm.L": {"r": [("x", -70)]}, "forearm.R": {"r": [("x", -70)]},
         "cap1": {"r": [("x", 8 + 6 * math.sin(2 * TAU * p))]},
         "cap2": {"r": [("x", 10 + 9 * math.sin(2 * TAU * p - 0.8))]},
         "cap3": {"r": [("x", 12 + 12 * math.sin(2 * TAU * p - 1.6))]}}
    for side, ph in (("L", 0.0), ("R", 0.5)):
        q = (p + ph) % 1.0
        y = -S * math.cos(TAU * q)
        if q < 0.42:
            z = 0.0
            roll = -5 + 40 * ss(0.25, 0.42, q)
        else:
            t = (q - 0.42) / 0.58
            z = lift * math.sin(math.pi * t)
            roll = 35 - 40 * ss(0.3, 1.0, t)
        P["foot_ik." + side] = {"l": (0, y, z), "r": [("x", roll)]}
    return P


def merge(*ps):
    out = {}
    for p in ps:
        out.update(p)
    return out


def jump_keys():
    crouch = merge(arms_idle(), {"hips": {"l": (0, 0, -0.09)}, "spine": {"r": [("x", 12)]},
                                 "upperarm.L": {"r": [("y", -10), ("x", 25)]}, "upperarm.R": {"r": [("y", 10), ("x", 25)]}})
    launch = {"hips": {"l": (0, 0, -0.01)}, "spine": {"r": [("x", -4)]},
              "upperarm.L": {"r": [("y", -25), ("x", -60)]}, "upperarm.R": {"r": [("y", 25), ("x", -60)]},
              "forearm.L": {"r": [("x", -30)]}, "forearm.R": {"r": [("x", -30)]},
              "foot_ik.L": {"l": (0, 0.02, 0.0), "r": [("x", 25)]}, "foot_ik.R": {"l": (0, 0.02, 0.0), "r": [("x", 25)]},
              "cap2": {"r": [("x", -10)]}, "cap3": {"r": [("x", -10)]}}
    air = {"hips": {"l": (0, 0, 0.0)}, "spine": {"r": [("x", 3)]},
           "upperarm.L": {"r": [("y", -35), ("x", -40)]}, "upperarm.R": {"r": [("y", 35), ("x", -40)]},
           "forearm.L": {"r": [("x", -35)]}, "forearm.R": {"r": [("x", -35)]},
           "foot_ik.L": {"l": (0, 0.03, 0.14), "r": [("x", 20)]}, "foot_ik.R": {"l": (0, 0.07, 0.10), "r": [("x", 25)]},
           "cap1": {"r": [("x", -8)]}, "cap2": {"r": [("x", -15)]}, "cap3": {"r": [("x", -20)]}}
    return [(1, crouch), (4, launch), (9, air), (13, air)]


def attack_keys():
    base = merge(arms_idle(), {"hips": {"l": (0, 0, -0.02)}})
    wind = {"hips": {"l": (0, 0, -0.03)}, "spine": {"r": [("x", -6)]}, "chest": {"r": [("z", 18)]},
            "upperarm.L": {"r": [("y", -15), ("x", -150)]}, "forearm.L": {"r": [("x", -45)]},
            "hand.L": {"r": [("x", 20)]},
            "upperarm.R": {"r": [("y", 15), ("x", 25)]}, "forearm.R": {"r": [("x", -20)]},
            "foot_ik.L": {"l": (0, -0.04, 0.0)}, "foot_ik.R": {"l": (0, 0.04, 0.0)},
            "cap2": {"r": [("x", 6)]}, "cap3": {"r": [("x", 8)]}}
    strike = {"hips": {"l": (0, 0, -0.06)}, "spine": {"r": [("x", 16)]}, "chest": {"r": [("z", -22)]},
              "head": {"r": [("x", -10)]},
              "upperarm.L": {"r": [("y", -10), ("x", -25)]}, "forearm.L": {"r": [("x", -10)]},
              "hand.L": {"r": [("x", -30)]},
              "upperarm.R": {"r": [("y", 20), ("x", 35)]}, "forearm.R": {"r": [("x", -25)]},
              "foot_ik.L": {"l": (0, -0.12, 0.0)}, "foot_ik.R": {"l": (0, 0.08, 0.0), "r": [("x", 20)]},
              "cap1": {"r": [("x", -6)]}, "cap2": {"r": [("x", -12)]}, "cap3": {"r": [("x", -16)]}}
    return [(1, base), (5, wind), (9, strike), (11, strike), (17, base)]


def raise_keys():
    base = merge(arms_idle(), {"hips": {"l": (0, 0, -0.02)}})
    up = {"hips": {"l": (0, 0, -0.02)}, "spine": {"r": [("x", -6)]}, "chest": {"r": [("x", -4)]},
          "head": {"r": [("x", -18)]},
          "upperarm.L": {"r": [("x", -178)]}, "hand.L": {"r": [("y", -22), ("x", 56)]},
          "upperarm.R": {"r": [("y", 25), ("x", 5)]}, "forearm.R": {"r": [("x", -10)]},
          "cap2": {"r": [("x", 4)]}, "cap3": {"r": [("x", 6)]}}
    hold = merge(up, {"head": {"r": [("x", -22)]}})
    return [(1, base), (12, up), (31, hold)]


def cycle(fn, frames, step):
    return [(1 + i, fn(i / frames)) for i in range(0, frames + 1, step)]


scn.render.fps = FPS
ACTIONS = {
    "Idle": make_action("Idle", cycle(idle, 48, 4), 'LINEAR'),
    "Walk": make_action("Walk", cycle(walk, 20, 2), 'LINEAR'),
    "Run": make_action("Run", cycle(run, 14, 1), 'LINEAR'),
    "Jump": make_action("Jump", jump_keys(), 'BEZIER'),
    "Attack": make_action("Attack", attack_keys(), 'BEZIER'),
    "Raise": make_action("Raise", raise_keys(), 'BEZIER'),
}
_atk = os.path.join(ROOT, "attacks.py")
exec(compile(open(_atk, encoding="utf-8").read(), _atk, "exec"), globals())
ACTIONS.update(build_attacks())  # noqa: F821 (defined by attacks.py)
arm.animation_data.action = ACTIONS["Idle"]
scn.frame_start, scn.frame_end = 1, 49
scn.frame_set(1)

# IK check: does the shin tail reach the foot control?
bpy.context.view_layer.update()
gap = (arm.pose.bones["shin.L"].tail - arm.pose.bones["foot_ik.L"].head).length


# ---------------------------------------------------------------- export
def gltf_material(m):
    """Principled copy that the glTF exporter understands (image, colour, alpha)."""
    nodes = m.node_tree.nodes
    tex = next((n for n in nodes if n.type == 'TEX_IMAGE'), None)
    has_alpha = any(n.type == 'BSDF_TRANSPARENT' for n in nodes)
    g = bpy.data.materials.new(m.name + ".gltf")
    try:
        g.use_nodes = True
    except Exception:
        pass
    gn = g.node_tree.nodes
    bsdf = next((n for n in gn if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        for n in list(gn):
            gn.remove(n)
        bsdf = gn.new('ShaderNodeBsdfPrincipled')
        out = gn.new('ShaderNodeOutputMaterial')
        g.node_tree.links.new(bsdf.outputs[0], out.inputs['Surface'])
    bsdf.inputs['Roughness'].default_value = 1.0
    if tex is not None:
        t = gn.new('ShaderNodeTexImage')
        t.image, t.interpolation = tex.image, 'Closest'
        g.node_tree.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        if has_alpha:
            g.node_tree.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    else:
        bsdf.inputs['Base Color'].default_value = m.diffuse_color
    return g


def export_glb(objs):
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    swaps, made = [], {}
    for ob in objs:
        if ob.type != 'MESH':
            continue
        for slot in ob.material_slots:
            m = slot.material
            if m is None:
                continue
            if m.name not in made:
                made[m.name] = gltf_material(m)
            swaps.append((slot, m))
    names = {}
    for orig_name, g in made.items():
        o = bpy.data.materials[orig_name]
        names[orig_name] = o
        o.name = orig_name + ".orig"
        g.name = orig_name
    for slot, m in swaps:
        slot.material = made[m.name.replace(".orig", "")]
    select_only(objs, arm)
    try:
        with override(active_object=arm, object=arm, selected_objects=objs):
            bpy.ops.export_scene.gltf(
                filepath=GLB, export_format='GLB', use_selection=True, export_apply=False,
                export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                export_def_bones=True, export_optimize_animation_size=False, export_reset_pose_bones=True,
                export_skins=True, export_yup=True, export_materials='EXPORT', export_image_format='AUTO')
    finally:
        for slot, m in swaps:
            slot.material = m
        for orig_name, o in names.items():
            g = made[orig_name]
            g.name = orig_name + ".gltf"
            o.name = orig_name
            bpy.data.materials.remove(g)
    arm.animation_data.action = ACTIONS["Idle"]


export_glb([arm, hero, sword, legend, shield])
legend.hide_set(True)
select_only([arm], arm)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "hero_rigged.blend"), relative_remap=True)
print("pole angles", POLE, "| IK gap mm", round(gap * 1000, 2), "| hero verts", len(hero.data.vertices),
      "| glb KB", os.path.getsize(GLB) // 1024)
