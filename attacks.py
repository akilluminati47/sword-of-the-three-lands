"""24 attacks for the rigged hero, run from rig_hero.py (needs its make_action/qrot globals).

Each move is a few key poses given as numbers (angles in degrees, offsets in metres),
eased per segment and keyed on every frame, so sweeps follow real arcs and spins
can go past 180 degrees. Game data (hit windows, cancel frame, lunge...) goes to
game/assets/moves.json so the game and the animation agree.

Pose parameters (armature rest axes: X = character's left, -Y = forward, Z = up):
  hz hips drop, hr hips turn, twist chest turn (+ = sword shoulder back), lean (+ = forward),
  side bend, sa sword arm (x raise, y spread, z sweep; x applied first), sf sword forearm,
  sh sword hand, oa/of off arm and forearm, fl/fr foot controls (dx, dy, dz, toe roll),
  rootz/rootx/rooty whole-body spin/flip/roll (pivot at the belly), lift hop, head, cap fling.
"""
import json
import math
import os

from mathutils import Quaternion, Vector

GUARD = dict(hz=-0.04, hr=0.0, twist=0.0, lean=6.0, side=0.0, sa=(-25.0, -15.0, 0.0), sf=-40.0,
             sh=(56.0, -22.0, 0.0), oa=(-10.0, 12.0, 0.0), of=-35.0,
             fl=(0.0, -0.06, 0.0, 0.0), fr=(0.0, 0.05, 0.0, 10.0),
             rootz=0.0, rootx=0.0, rooty=0.0, lift=0.0, head=(0.0, 0.0), cap=0.0, pz=0.6)
AIR = dict(GUARD, hz=0.0, lean=4.0, fl=(0.0, 0.03, 0.14, 20.0), fr=(0.0, 0.07, 0.10, 25.0), cap=-15.0)

EASE = {'lin': lambda t: t, 'out': lambda t: 1 - (1 - t) ** 3, 'in': lambda t: t ** 2,
        'io': lambda t: t * t * (3 - 2 * t)}


def K(f, base=GUARD, ease='out', **o):
    p = dict(base)
    for k, v in o.items():
        p[k] = tuple(float(x) for x in v) if isinstance(v, tuple) else float(v)
    return (f, p, ease)


def _lerp(a, b, t):
    if isinstance(a, tuple):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return a + (b - a) * t


def params_at(keys, f):
    for i in range(1, len(keys)):
        f0, p0, _ = keys[i - 1]
        f1, p1, e = keys[i]
        if f <= f1:
            t = EASE[e]((f - f0) / (f1 - f0)) if f1 > f0 else 1.0
            return {k: _lerp(p0[k], p1[k], t) for k in p1}
    return keys[-1][1]


def to_pose(p):
    tw, ln, sd = p['twist'], p['lean'], p['side']
    q = (Quaternion((0, 0, 1), math.radians(p['rootz'])) @ Quaternion((0, 1, 0), math.radians(p['rooty']))
         @ Quaternion((1, 0, 0), math.radians(p['rootx'])))
    center = Vector((0, 0, p.get('pz', 0.6)))   # pivot for flips and rolls
    off = center - q @ center + Vector((0, 0, p['lift']))
    return {
        "root": {"r": [("z", p['rootz']), ("y", p['rooty']), ("x", p['rootx'])], "l": tuple(off)},
        "hips": {"l": (0, 0, p['hz']), "r": [("z", p['hr'])]},
        "spine": {"r": [("z", tw * 0.45), ("y", sd * 0.5), ("x", ln * 0.5)]},
        "chest": {"r": [("z", tw * 0.55), ("y", sd * 0.5), ("x", ln * 0.5)]},
        "head": {"r": [("z", p['head'][1] - tw * 0.6), ("x", p['head'][0] - ln * 0.6)]},
        "upperarm.L": {"r": [("z", p['sa'][2]), ("y", p['sa'][1]), ("x", p['sa'][0])]},
        "forearm.L": {"r": [("x", p['sf'])]},
        "hand.L": {"r": [("z", p['sh'][2]), ("y", p['sh'][1]), ("x", p['sh'][0])]},
        "upperarm.R": {"r": [("z", p['oa'][2]), ("y", p['oa'][1]), ("x", p['oa'][0])]},
        "forearm.R": {"r": [("x", p['of'])]},
        "foot_ik.L": {"l": p['fl'][:3], "r": [("x", p['fl'][3])]},
        "foot_ik.R": {"l": p['fr'][:3], "r": [("x", p['fr'][3])]},
        "cap1": {"r": [("x", p['cap'] * 0.5)]}, "cap2": {"r": [("x", p['cap'] * 0.8)]},
        "cap3": {"r": [("x", p['cap'])]},
    }


G = GUARD
MOVES = []


def move(name, keys, **meta):
    MOVES.append((name, keys, meta))


# ---------------------------------------------------------------- sword, standing string
move("Slash", [
    K(1, G), K(4, G, 'io', twist=35, hr=10, sa=(-80, 0, 85), sf=-15, lean=4),
    K(7, G, 'out', twist=-40, hr=-12, sa=(-85, 0, -55), sf=-5, lean=10, hz=-0.06, fl=(0, -0.14, 0, -5)),
    K(9, G, 'out', twist=-50, hr=-14, sa=(-70, 0, -85), sf=-25, lean=10, hz=-0.06, fl=(0, -0.14, 0, -5)),
    K(14, G, 'io')], hits=[[5, 8]], cancel=8, range=1.9, arc=150, dmg=1, kb=4, lunge=[3, 7, 3.0])
move("Backhand", [
    K(1, G), K(3, G, 'io', twist=-45, hr=-10, sa=(-80, 0, -80), sf=-20),
    K(6, G, 'out', twist=40, hr=12, sa=(-88, 0, 60), sf=-5, lean=10, hz=-0.06, fr=(0, -0.12, 0, -5), fl=(0, 0.06, 0, 15)),
    K(8, G, 'out', twist=50, hr=14, sa=(-75, 0, 90), sf=-20, lean=10, hz=-0.06, fr=(0, -0.12, 0, -5), fl=(0, 0.06, 0, 15)),
    K(13, G, 'io')], hits=[[4, 7]], cancel=7, range=1.9, arc=150, dmg=1, kb=4, lunge=[2, 6, 2.6])
move("Rising", [
    K(1, G), K(3, G, 'io', lean=20, hz=-0.11, twist=-30, sa=(-15, 0, -55), sf=-10),
    K(6, G, 'out', lean=-10, hz=-0.02, twist=30, sa=(-160, 0, 45), sf=-5, lift=0.08, fl=(0, -0.04, 0.06, 20), fr=(0, 0.04, 0, 30), cap=-20),
    K(8, G, 'out', lean=-12, twist=35, sa=(-178, 0, 60), sf=-10, lift=0.05, cap=-10),
    K(14, G, 'io')], hits=[[4, 7]], cancel=8, range=1.8, arc=120, dmg=1, kb=2, up=7, lunge=[2, 6, 2.0])
move("Overhead", [
    K(1, G), K(4, G, 'io', sa=(-178, 0, 10), sf=-35, lean=-10, hz=-0.03, cap=10),
    K(7, G, 'out', sa=(-35, 0, -5), sf=-5, lean=24, hz=-0.10, fl=(0, -0.16, 0, 0), fr=(0, 0.08, 0, 25), cap=-15),
    K(9, G, 'lin', sa=(-30, 0, -5), sf=-5, lean=26, hz=-0.11, fl=(0, -0.16, 0, 0), fr=(0, 0.08, 0, 25), cap=-10),
    K(15, G, 'io')], hits=[[5, 8]], cancel=9, range=2.0, arc=80, dmg=2, kb=6, lunge=[3, 7, 3.2], shake=0.3)
move("SpinSlash", [
    K(1, G), K(3, G, 'io', hz=-0.08, twist=30, sa=(-85, 0, 80), sf=-5, lean=8),
    K(11, G, 'lin', hz=-0.08, twist=-10, sa=(-88, 0, 60), sf=-5, lean=8, rootz=-360, cap=-25),
    K(13, G, 'out', hz=-0.06, twist=-35, sa=(-80, 0, -30), sf=-15, rootz=-370),
    K(18, G, 'io', rootz=-360)], hits=[[3, 7], [7, 11]], cancel=12, range=2.1, arc=360, dmg=1, kb=5, lunge=[2, 10, 2.0])
move("Finisher", [
    K(1, G), K(4, G, 'io', hz=-0.13, lean=16, sa=(-30, 0, 40), sf=-20, cap=10),
    K(8, G, 'out', lift=0.5, hz=0.0, sa=(-178, 0, 0), sf=-40, lean=-10, fl=(0, 0.02, 0.15, 20), fr=(0, 0.06, 0.10, 20), cap=-25),
    K(11, G, 'in', hz=-0.15, sa=(-25, 0, 0), sf=-5, lean=32, fl=(0, -0.15, 0, 0), fr=(0, 0.12, 0, 30), cap=15),
    K(15, G, 'lin', hz=-0.15, sa=(-22, 0, 0), sf=-5, lean=32, fl=(0, -0.15, 0, 0), fr=(0, 0.12, 0, 30)),
    K(22, G, 'io')], hits=[[10, 12]], cancel=15, range=3.2, arc=360, dmg=3, kb=9, up=5, shake=1.0, ring=True, lunge=[3, 10, 3.0])

# ---------------------------------------------------------------- sword, running string
move("DashStab", [
    K(1, G), K(3, G, 'io', sa=(30, 0, 10), sf=-95, twist=30, lean=10, hz=-0.06),
    K(5, G, 'out', sa=(-90, 0, -5), sf=0, twist=-25, lean=18, hz=-0.11, fl=(0, -0.22, 0, -5), fr=(0, 0.16, 0, 30), cap=-15),
    K(8, G, 'lin', sa=(-90, 0, -5), sf=0, twist=-25, lean=18, hz=-0.11, fl=(0, -0.22, 0, -5), fr=(0, 0.16, 0, 30), cap=-5),
    K(13, G, 'io')], hits=[[4, 8]], cancel=8, range=2.3, arc=50, dmg=1, kb=6, lunge=[3, 8, 8.0])
move("TwinCut", [
    K(1, G), K(3, G, 'io', twist=35, sa=(-80, 0, 80), sf=-10),
    K(5, G, 'out', twist=-35, sa=(-85, 0, -60), sf=-5, hz=-0.06),
    K(7, G, 'io', twist=-40, sa=(-100, 0, -75), sf=-15, hz=-0.06),
    K(9, G, 'out', twist=40, sa=(-85, 0, 65), sf=-5, hz=-0.07, fr=(0, -0.1, 0, 0)),
    K(14, G, 'io')], hits=[[4, 5], [8, 9]], cancel=10, range=1.9, arc=150, dmg=1, kb=3, lunge=[2, 9, 4.0])
move("SpinCut", [
    K(1, G), K(3, G, 'io', hz=-0.12, twist=-30, sa=(-80, 0, -70), sf=-5, lean=14, fl=(0.08, -0.1, 0, 0)),
    K(11, G, 'lin', hz=-0.12, twist=10, sa=(-85, 0, -50), sf=-5, lean=14, rootz=360, fl=(0.08, -0.1, 0, 0), cap=-20),
    K(13, G, 'out', twist=35, sa=(-80, 0, 40), rootz=365, hz=-0.08),
    K(17, G, 'io', rootz=360)], hits=[[3, 7], [7, 11]], cancel=12, range=2.1, arc=360, dmg=1, kb=5, lunge=[2, 11, 4.5])
move("LeapChop", [
    K(1, G), K(3, G, 'io', hz=-0.1, lean=14, sa=(-40, 0, 20)),
    K(6, G, 'out', lift=0.35, hz=0.0, sa=(-178, 0, 0), sf=-30, lean=-8, fl=(0, 0.02, 0.12, 20), fr=(0, 0.08, 0.08, 25), cap=-20),
    K(9, G, 'in', hz=-0.12, sa=(-35, 0, 0), sf=-5, lean=26, fl=(0, -0.14, 0, 0), fr=(0, 0.1, 0, 25), cap=10),
    K(11, G, 'lin', hz=-0.12, sa=(-32, 0, 0), sf=-5, lean=26, fl=(0, -0.14, 0, 0), fr=(0, 0.1, 0, 25)),
    K(16, G, 'io')], hits=[[8, 10]], cancel=11, range=2.4, arc=90, dmg=2, kb=7, lunge=[2, 9, 6.0], shake=0.4)
move("LungeThrust", [
    K(1, G), K(4, G, 'in', sa=(35, 0, 10), sf=-100, twist=40, lean=8, hz=-0.08, fr=(0, 0.1, 0, 20)),
    K(7, G, 'out', sa=(-95, 0, -5), sf=0, twist=-35, lean=30, hz=-0.17, fl=(0, -0.28, 0, -5), fr=(0, 0.2, 0, 40), cap=-25),
    K(11, G, 'lin', sa=(-95, 0, -5), sf=0, twist=-35, lean=30, hz=-0.17, fl=(0, -0.28, 0, -5), fr=(0, 0.2, 0, 40), cap=-5),
    K(17, G, 'io')], hits=[[6, 10]], cancel=12, range=2.6, arc=50, dmg=3, kb=10, lunge=[5, 10, 10.0], shake=0.6)

# ---------------------------------------------------------------- sword, air string
move("AirSlash", [
    K(1, AIR), K(3, AIR, 'io', twist=40, sa=(-85, 0, 85), sf=-10),
    K(6, AIR, 'out', twist=-45, sa=(-85, 0, -70), sf=-5, cap=-25),
    K(11, AIR, 'io')], hits=[[4, 6]], cancel=7, range=1.9, arc=160, dmg=1, kb=3, air=True)
move("AirFlip", [
    K(1, AIR), K(2, AIR, 'io', sa=(-178, 0, 0), sf=-10),
    K(12, AIR, 'lin', sa=(-178, 0, 0), sf=-10, rootx=360, cap=-30),
    K(15, AIR, 'io', rootx=360)], hits=[[3, 7], [7, 11]], cancel=12, range=2.0, arc=100, dmg=1, kb=5, air=True)
move("JumpSpin", [
    K(1, AIR), K(2, AIR, 'io', sa=(-88, 0, 80), sf=-5),
    K(14, AIR, 'lin', sa=(-88, 0, 70), sf=-5, rootz=-720, cap=-30),
    K(17, AIR, 'io', rootz=-720)], hits=[[2, 7], [7, 13]], cancel=14, range=2.1, arc=360, dmg=1, kb=5, air=True)
move("Plunge", [
    K(1, AIR), K(3, AIR, 'io', sa=(-178, 0, 0), sf=-20, lean=-6, lift=0.1),
    K(6, AIR, 'out', sa=(-10, -10, 0), sf=-5, lean=20, fl=(0, 0.0, 0.05, 30), fr=(0, 0.04, 0.02, 30), cap=-35),
    K(8, AIR, 'lin', sa=(-10, -10, 0), sf=-5, lean=20, fl=(0, 0.0, 0.05, 30), fr=(0, 0.04, 0.02, 30), cap=-35)],
    hits=[[4, 8]], cancel=99, range=1.3, arc=360, dmg=1, kb=3, air=True, plunge=True, ring=True, shake=1.0)

# ---------------------------------------------------------------- technique string (kicks and tricks)
move("Kick", [
    K(1, G), K(3, G, 'io', fr=(0, -0.04, 0.2, -20), lean=-6, twist=-10, oa=(-40, 30, 0), sa=(-10, -30, 0)),
    K(5, G, 'out', fr=(0, -0.30, 0.30, -40), lean=-16, twist=-20, hz=-0.02, oa=(-30, 40, 0), sa=(-5, -35, 0)),
    K(7, G, 'lin', fr=(0, -0.30, 0.30, -40), lean=-16, twist=-20, hz=-0.02, oa=(-30, 40, 0), sa=(-5, -35, 0)),
    K(9, G, 'in', fr=(0, -0.04, 0.18, -10), lean=-5),
    K(12, G, 'io')], hits=[[4, 7]], cancel=7, range=1.5, arc=70, dmg=1, kb=7, lunge=[2, 6, 2.5])
move("Pommel", [
    K(1, G), K(2, G, 'io', sa=(-40, 0, 15), sf=-110, sh=(-30, -22, 0), twist=20),
    K(4, G, 'out', sa=(-85, 0, -5), sf=-35, sh=(-40, -22, 0), twist=-25, lean=14, hz=-0.06, fl=(0, -0.12, 0, 0)),
    K(6, G, 'lin', sa=(-85, 0, -5), sf=-35, sh=(-40, -22, 0), twist=-25, lean=14, hz=-0.06, fl=(0, -0.12, 0, 0)),
    K(10, G, 'io')], hits=[[3, 5]], cancel=5, range=1.4, arc=70, dmg=1, kb=5, lunge=[1, 4, 3.0])
move("Roundhouse", [
    K(1, G), K(3, G, 'io', hz=-0.05, rootz=60, fl=(0.0, -0.02, 0.12, -10), lean=-4),
    K(10, G, 'lin', hz=-0.02, rootz=360, fl=(0.30, -0.05, 0.33, -30), lean=-20, side=-20, sa=(-30, -60, 0), oa=(-20, 50, 0), cap=-25),
    K(12, G, 'out', rootz=380, fl=(0.06, -0.04, 0.12, -10), lean=-6),
    K(16, G, 'io', rootz=360)], hits=[[5, 10]], cancel=11, range=1.9, arc=360, dmg=2, kb=8)
move("Crescent", [
    K(1, G), K(2, G, 'io', sa=(30, 0, 5), sf=-5, twist=10),
    K(10, G, 'lin', sa=(-330, 0, 5), sf=-5, twist=-10, lean=14, hz=-0.08, fl=(0, -0.1, 0, 0), cap=-20),
    K(14, G, 'io', sa=(-385, -15, 0))], hits=[[3, 9]], cancel=10, range=2.0, arc=100, dmg=2, kb=5, up=4, lunge=[2, 9, 2.0])
move("ShoulderBash", [
    K(1, G), K(3, G, 'io', twist=-30, lean=4, sa=(35, 0, 0), sf=-80, oa=(-60, -40, 0), of=-110, hz=-0.06),
    K(5, G, 'out', twist=55, lean=26, hz=-0.12, sa=(40, -10, 0), sf=-80, oa=(-50, -50, 0), of=-120, fl=(0, -0.08, 0, 0), fr=(0, 0.18, 0, 35), cap=-25),
    K(9, G, 'lin', twist=55, lean=26, hz=-0.12, sa=(40, -10, 0), sf=-80, oa=(-50, -50, 0), of=-120, fl=(0, -0.08, 0, 0), fr=(0, 0.18, 0, 35), cap=-10),
    K(14, G, 'io')], hits=[[4, 9]], cancel=9, range=1.6, arc=90, dmg=1, kb=12, lunge=[3, 9, 9.0], shake=0.4)
move("Uppercut", [
    K(1, G), K(3, G, 'io', hz=-0.15, lean=18, sa=(-15, 0, -30), sf=-10, twist=-20),
    K(6, G, 'out', lift=0.28, hz=0.0, sa=(-178, 0, -10), sf=-5, lean=-14, twist=20, fr=(0, -0.04, 0.18, -20), fl=(0, 0.02, 0.04, 25), cap=-30),
    K(9, G, 'lin', lift=0.3, hz=0.0, sa=(-178, 0, -5), sf=-10, lean=-14, twist=20, fr=(0, -0.04, 0.18, -20), fl=(0, 0.02, 0.04, 25), cap=-15),
    K(15, G, 'io')], hits=[[4, 7]], cancel=9, range=1.9, arc=110, dmg=1, kb=2, up=10)

# ---------------------------------------------------------------- fists (bow out, or an empty jar in hand)
move("Jab", [
    K(1, G), K(2, G, 'io', twist=-15, oa=(-60, 10, -25), of=-100),
    K(4, G, 'out', twist=28, lean=10, hz=-0.05, oa=(-88, 0, -8), of=-4, fl=(0, -0.1, 0, 0)),
    K(5, G, 'lin', twist=28, lean=10, hz=-0.05, oa=(-88, 0, -8), of=-4, fl=(0, -0.1, 0, 0)),
    K(9, G, 'io')], hits=[[3, 5]], cancel=5, range=1.35, arc=70, dmg=1, kb=3, lunge=[1, 4, 2.4])
move("Cross", [
    K(1, G), K(2, G, 'io', twist=20, sa=(-50, -10, 25), sf=-110),
    K(4, G, 'out', twist=-32, lean=14, hz=-0.07, sa=(-88, 0, 8), sf=-4, fl=(0, -0.14, 0, -5), fr=(0, 0.1, 0, 25)),
    K(6, G, 'lin', twist=-32, lean=14, hz=-0.07, sa=(-88, 0, 8), sf=-4, fl=(0, -0.14, 0, -5), fr=(0, 0.1, 0, 25)),
    K(11, G, 'io')], hits=[[3, 6]], cancel=6, range=1.45, arc=70, dmg=1, kb=4, lunge=[1, 5, 3.0])
move("Hook", [
    K(1, G), K(3, G, 'io', twist=38, hr=10, sa=(-80, -10, 75), sf=-60, lean=6),
    K(6, G, 'out', twist=-42, hr=-12, sa=(-88, 0, -45), sf=-55, lean=14, hz=-0.08, fl=(0, -0.14, 0, -5), cap=-12),
    K(8, G, 'lin', twist=-48, hr=-14, sa=(-82, 0, -60), sf=-60, lean=14, hz=-0.08, fl=(0, -0.14, 0, -5)),
    K(13, G, 'io')], hits=[[4, 7]], cancel=8, range=1.6, arc=130, dmg=2, kb=7, lunge=[2, 6, 3.0], shake=0.2)
# the shield: a bash off the off arm (RT, sword away), and a duck under it standing still
move("ShieldBash", [
    K(1, G), K(2, G, 'io', twist=-25, lean=8, hz=-0.08, oa=(-70, 15, -30), of=-90, sa=(-20, -25, 0)),
    K(4, G, 'out', twist=42, lean=26, hz=-0.13, oa=(-86, 0, -8), of=-55, sa=(-10, -35, 0),
      fl=(0, -0.22, 0, -5), fr=(0, 0.16, 0, 35), cap=-20),
    K(8, G, 'lin', twist=40, lean=24, hz=-0.12, oa=(-84, 0, -10), of=-60, sa=(-10, -35, 0),
      fl=(0, -0.22, 0, -5), fr=(0, 0.16, 0, 35), cap=-8),
    K(13, G, 'io', hz=-0.09, lean=12, oa=(-75, 10, -25), of=-80, sa=(-70, -10, 25), sf=-75)],
    hits=[[3, 8]], cancel=8, range=1.7, arc=110, dmg=1, kb=11, lunge=[2, 8, 9.0], shake=0.3)

# ---------------------------------------------------------------- specials
move("Whirlwind", [
    K(1, G), K(3, G, 'io', hz=-0.12, twist=35, sa=(-88, 0, 85), sf=-5, lean=10),
    K(17, G, 'lin', hz=-0.12, twist=-10, sa=(-88, 0, 60), sf=-5, lean=10, rootz=-720, cap=-35),
    K(19, G, 'out', hz=-0.08, twist=-35, sa=(-80, 0, -30), rootz=-725),
    K(24, G, 'io', rootz=-720)], hits=[[3, 8], [8, 13], [13, 17]], cancel=18, range=2.8, arc=360, dmg=2, kb=8, shake=0.5, ring=True)
move("Backflip", [
    K(1, G), K(3, G, 'io', hz=-0.12, lean=10, sa=(-40, 0, 20)),
    K(12, G, 'lin', rootx=-360, sa=(-178, 0, 0), sf=-10, lift=0.3, fl=(0, 0.03, 0.12, 20), fr=(0, 0.07, 0.10, 25), cap=-30),
    K(14, G, 'out', rootx=-360, hz=-0.1, lean=12, sa=(-60, 0, 0)),
    K(18, G, 'io', rootx=-360)], hits=[[4, 10]], cancel=13, range=1.8, arc=140, dmg=1, kb=4, up=5, dodge=-6.5, iframes=[1, 12])
move("Cartwheel", [
    K(1, G), K(3, G, 'io', hz=-0.1, side=15, sa=(-90, -60, 0)),
    K(12, G, 'lin', rooty=360, sa=(-90, -70, 0), sf=-5, lift=0.2, cap=-30, fl=(0.15, 0, 0.1, 0), fr=(-0.15, 0, 0.1, 0)),
    K(14, G, 'out', rooty=360, hz=-0.1),
    K(18, G, 'io', rooty=360)], hits=[[4, 11]], cancel=13, range=1.9, arc=360, dmg=1, kb=5, side=7.0, iframes=[1, 12])


# ---------------------------------------------------------------- charged (hold and release) attacks
LOW = dict(G, hz=-0.12, lean=14)
move("Tempest", [   # ground, long sword hold: leap, triple spin, slam
    K(1, G), K(4, G, 'io', hz=-0.15, lean=18, twist=40, sa=(-60, 0, 85), sf=-15, cap=10),
    K(8, G, 'out', lift=0.6, hz=0.0, twist=0, sa=(-90, 0, 75), sf=-5, rootz=-300, lean=6,
      fl=(0, 0.02, 0.15, 20), fr=(0, 0.06, 0.12, 20), cap=-30),
    K(19, G, 'lin', lift=0.55, hz=0.0, sa=(-92, 0, 70), sf=-5, rootz=-1080, lean=6, fl=(0, 0.02, 0.15, 20), fr=(0, 0.06, 0.12, 20), cap=-35),
    K(22, G, 'in', rootz=-1080, sa=(-178, 0, 0), sf=-30, lift=0.35, lean=-8, cap=-20),
    K(25, G, 'in', rootz=-1080, hz=-0.17, sa=(-24, 0, 0), sf=-5, lean=34, fl=(0, -0.15, 0, 0), fr=(0, 0.12, 0, 30), cap=15),
    K(32, G, 'io', rootz=-1080)],
    hits=[[5, 9], [9, 13], [13, 17], [17, 20], [24, 26]], cancel=27, range=2.6, arc=360, dmg=2, kb=7, shake=1.0, ring=True, charged=True)
move("DashCyclone", [   # running sword hold: spinning dash
    K(1, G), K(3, LOW, 'io', twist=35, sa=(-85, 0, 85), sf=-5, lean=18),
    K(15, LOW, 'lin', twist=-10, sa=(-88, 0, 60), sf=-5, lean=18, rootz=-720, cap=-35, fl=(0.06, -0.1, 0, 0)),
    K(17, G, 'out', twist=-35, sa=(-80, 0, -30), rootz=-725, hz=-0.08),
    K(21, G, 'io', rootz=-720)],
    hits=[[3, 7], [7, 11], [11, 15]], cancel=16, range=2.4, arc=360, dmg=2, kb=6, lunge=[2, 15, 9.0], charged=True)
move("SkyCyclone", [   # air sword hold: double spin the other way round (backhand), then dive slam
    K(1, AIR), K(3, AIR, 'io', twist=-38, sa=(-85, 0, -80), sf=-8, lean=6),
    K(12, AIR, 'lin', twist=8, sa=(-88, 0, -58), sf=-5, rootz=720, lean=8, cap=-35),
    K(14, AIR, 'out', rootz=725, twist=30, sa=(-80, 0, 25), sf=-5, lean=20, cap=-40),
    K(18, AIR, 'lin', rootz=720, sa=(-18, -10, 0), sf=-5, lean=24, cap=-40)],
    hits=[[3, 8], [8, 13]], cancel=99, range=2.4, arc=360, dmg=2, kb=6, air=True, plunge=True, diveAt=13, diveVy=-24,
    slam=3.6, ring=True, shake=1.0, charged=True)
move("PiercingStar", [   # locked sword hold: long lunging thrust
    K(1, G), K(4, G, 'in', sa=(40, 0, 10), sf=-110, twist=45, lean=6, hz=-0.1, fr=(0, 0.12, 0, 20), cap=10),
    K(7, G, 'out', sa=(-95, 0, -5), sf=0, sh=(56, -22, 180), twist=-40, lean=34, hz=-0.18,
      fl=(0, -0.32, 0, -5), fr=(0, 0.22, 0, 40), cap=-30),
    K(12, G, 'lin', sa=(-95, 0, -5), sf=0, sh=(56, -22, 360), twist=-40, lean=34, hz=-0.18,
      fl=(0, -0.32, 0, -5), fr=(0, 0.22, 0, 40), cap=-10),
    K(18, G, 'io', sh=(56, -22, 360))],
    hits=[[6, 12]], cancel=13, range=2.7, arc=45, dmg=3, kb=12, lunge=[5, 11, 14.0], shake=0.6, charged=True)
move("Ambush", [   # sneak sword hold: crouched X-cut
    K(1, LOW), K(3, LOW, 'io', sa=(-130, 0, 70), sf=-10, twist=25, hz=-0.15),
    K(5, LOW, 'out', sa=(-45, 0, -60), sf=-5, twist=-30, hz=-0.16, fl=(0, -0.12, 0, 0)),
    K(7, LOW, 'io', sa=(-135, 0, -65), sf=-10, twist=-25, hz=-0.15),
    K(9, LOW, 'out', sa=(-45, 0, 65), sf=-5, twist=30, hz=-0.16, fl=(0, -0.12, 0, 0)),
    K(14, G, 'io')],
    hits=[[4, 5], [8, 9]], cancel=10, range=2.0, arc=120, dmg=2, kb=4, lunge=[2, 8, 6.0], charged=True)
move("RollRiser", [   # sword held through a roll: spinning rising launcher
    K(1, LOW, 'io', hz=-0.16, lean=24, sa=(-20, 0, -30)),
    K(10, G, 'out', lift=0.45, hz=0.0, rootz=-360, sa=(-178, 0, -10), sf=-5, lean=-12, fl=(0, 0.02, 0.12, 20), fr=(0, -0.04, 0.18, -20), cap=-35),
    K(13, G, 'lin', lift=0.4, rootz=-360, sa=(-175, 0, -5), sf=-10, lean=-10, fl=(0, 0.02, 0.12, 20), fr=(0, -0.04, 0.18, -20), cap=-20),
    K(18, G, 'io', rootz=-360)],
    hits=[[2, 10]], cancel=13, range=2.1, arc=360, dmg=2, kb=3, up=9, lunge=[1, 6, 5.0], charged=True)
move("Earthbreaker", [   # ground kick hold: hop and double-foot stomp
    K(1, G), K(4, G, 'io', hz=-0.14, lean=16, sa=(-40, -30, 0), oa=(-40, 30, 0), cap=10),
    K(8, G, 'out', lift=0.4, hz=0.0, lean=-4, sa=(-150, -30, 0), oa=(-150, 30, 0), sf=-30, of=-30,
      fl=(0, 0.0, 0.2, 10), fr=(0, 0.02, 0.2, 10), cap=-30),
    K(11, G, 'in', hz=-0.18, lean=22, sa=(-20, -40, 0), oa=(-20, 40, 0), sf=-10, of=-10,
      fl=(0.04, -0.02, 0, 0), fr=(-0.04, 0.02, 0, 0), cap=20),
    K(14, G, 'lin', hz=-0.18, lean=22, sa=(-20, -40, 0), oa=(-20, 40, 0), cap=5),
    K(22, G, 'io')],
    hits=[[10, 12]], cancel=15, range=3.0, arc=360, dmg=2, kb=6, up=6, ring=True, shake=1.0, tech=True, charged=True)
move("FlipKick", [   # ground kick, long hold: backflip kick launcher
    K(1, G), K(3, G, 'io', hz=-0.14, lean=12, sa=(-40, -20, 0), oa=(-40, 20, 0)),
    K(8, G, 'out', rootx=-180, lift=0.35, fl=(0, -0.25, 0.32, -40), fr=(0, -0.05, 0.15, -10), sa=(-150, -40, 0), oa=(-150, 40, 0), cap=-30),
    K(14, G, 'lin', rootx=-360, lift=0.25, fl=(0, 0.02, 0.12, 20), fr=(0, 0.06, 0.1, 20), cap=-20),
    K(17, G, 'out', rootx=-360, hz=-0.12, lean=14),
    K(21, G, 'io', rootx=-360)],
    hits=[[5, 10]], cancel=15, range=1.9, arc=150, dmg=2, kb=4, up=10, tech=True, charged=True)
move("SlideKick", [   # running kick hold: baseball slide
    K(1, G), K(3, G, 'in', rootx=-55, pz=0.3, lift=-0.18, lean=-6, fl=(0, -0.3, 0.05, -30), fr=(0, -0.05, 0.08, 30),
      sa=(10, -40, 0), oa=(10, 40, 0), cap=-25),
    K(13, G, 'lin', rootx=-55, pz=0.3, lift=-0.18, lean=-6, fl=(0, -0.3, 0.05, -30), fr=(0, -0.05, 0.08, 30),
      sa=(10, -40, 0), oa=(10, 40, 0), cap=-30),
    K(18, G, 'io', pz=0.3)],
    hits=[[3, 13]], cancel=14, range=1.7, arc=70, dmg=1, kb=3, up=7, lunge=[2, 13, 8.5], tech=True, charged=True)
move("DiveKick", [   # air kick hold: diagonal dive kick
    K(1, AIR), K(3, AIR, 'out', rootx=35, fl=(0, -0.28, -0.02, -40), fr=(0, 0.04, 0.14, 25), lean=-10,
      sa=(-20, -50, 0), oa=(-20, 50, 0), cap=-40),
    K(12, AIR, 'lin', rootx=35, fl=(0, -0.28, -0.02, -40), fr=(0, 0.04, 0.14, 25), lean=-10,
      sa=(-20, -50, 0), oa=(-20, 50, 0), cap=-40)],
    hits=[[3, 12]], cancel=99, range=1.4, arc=120, dmg=2, kb=8, air=True, plunge=True, diveAt=3, diveVy=-14, diveFwd=10,
    slam=2.6, ring=True, shake=0.7, tech=True, charged=True)
move("HurricaneKick", [   # locked kick hold: helicopter kick
    K(1, G), K(3, G, 'io', hz=-0.1, lean=6, rootz=40),
    K(6, G, 'out', lift=0.4, rootz=200, fl=(0.30, -0.05, 0.32, -30), fr=(0, 0.04, 0.12, 20), lean=-16, side=-18,
      sa=(-60, -70, 0), oa=(-60, 70, 0), cap=-30),
    K(21, G, 'lin', lift=0.4, rootz=1080, fl=(0.30, -0.05, 0.32, -30), fr=(0, 0.04, 0.12, 20), lean=-16, side=-18,
      sa=(-60, -70, 0), oa=(-60, 70, 0), cap=-35),
    K(24, G, 'out', rootz=1090, hz=-0.1, lean=10),
    K(28, G, 'io', rootz=1080)],
    hits=[[4, 8], [8, 12], [12, 16], [16, 21]], cancel=24, range=1.9, arc=360, dmg=1, kb=6, tech=True, charged=True)
move("CannonRoll", [   # kick held through a roll: bowling double roll
    K(1, LOW, 'in', lean=40, hz=-0.18, pz=0.3, sa=(-60, -20, 0), oa=(-60, 20, 0), fl=(0, 0.04, 0.12, 20), fr=(0, 0.08, 0.12, 20)),
    K(17, LOW, 'lin', rootx=720, pz=0.3, lean=70, hz=-0.22, lift=-0.05, sa=(-60, -20, 0), oa=(-60, 20, 0),
      fl=(0, 0.02, 0.16, 30), fr=(0, 0.06, 0.16, 30), cap=10),
    K(21, G, 'io', rootx=720, pz=0.3, lean=14, hz=-0.06)],
    hits=[[2, 7], [7, 12], [12, 17]], cancel=18, range=1.5, arc=360, dmg=1, kb=7, up=4, lunge=[1, 17, 8.0], tech=True, charged=True)


# ---------------------------------------------------------------- movement, dodges, damage (kind=motion)
TAU = 2 * math.pi


def _ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# Every locomotion cycle plants the LEFT foot at phase 0, so the game can blend
# any of them on one shared phase clock without the legs fighting.
ZERO = {"fl": (0.0, 0.0, 0.0, 0.0), "fr": (0.0, 0.0, 0.0, 0.0)}
STANCE = {"fl": GUARD["fl"], "fr": GUARD["fr"]}


def _add(a, b):
    return tuple(float(x + y) for x, y in zip(a, b))


def feet_run(p, S, lift, stance=0.42, base=ZERO):
    out = {}
    for side, ph in (("fl", 0.0), ("fr", 0.5)):
        q = (p + ph) % 1.0
        y = -S * math.cos(TAU * q)
        if q < stance:
            z, roll = 0.0, -5 + 40 * _ss(stance * 0.6, stance, q)
        else:
            t = (q - stance) / (1 - stance)
            z, roll = lift * math.sin(math.pi * t), 35 - 40 * _ss(0.3, 1.0, t)
        out[side] = _add(base[side], (0.0, y, z, roll))
    return out


def feet_walk(p, S, lift, axis=1, sign=1, base=ZERO):
    """axis 1 = forward/back, 0 = sideways. sign -1 runs the stance the other way (backpedal, strafe left)."""
    out = {}
    for side, ph in (("fl", 0.0), ("fr", 0.5)):
        q = (p + ph) % 1.0
        if q < 0.5:
            v, z = -S + 2 * S * (q / 0.5), 0.0
        else:
            t = (q - 0.5) / 0.5
            v, z = S * math.cos(math.pi * t), lift * math.sin(math.pi * t)
        vec = [0.0, 0.0, z, 0.0]
        vec[axis] += v * sign
        out[side] = _add(base[side], vec)
    return out


def sprint(p):
    c = math.cos(TAU * p)
    return dict(G, hz=-0.06 - 0.025 * math.cos(2 * TAU * (p - 0.2)), hr=-10 * c, twist=14 * c, lean=20,
                sa=(48 * c, -14, 0), sf=-85, oa=(-48 * c, 14, 0), of=-85, cap=22 + 10 * math.sin(2 * TAU * p),
                **feet_run(p, 0.25, 0.2))


def sneak(p):
    c = math.cos(TAU * p)
    return dict(G, hz=-0.12 - 0.01 * math.cos(2 * TAU * p), hr=-4 * c, twist=5 * c, lean=16,
                sa=(-35, -15, 0), oa=(-25, 12, 0), cap=3 * math.sin(2 * TAU * p), **feet_walk(p, 0.09, 0.05))


# locked-on combat stance: same guard upper body in every direction, sword always presented
def lock_idle(p):
    b = math.sin(TAU * p)
    return dict(G, hz=-0.045 + 0.006 * b, lean=6 + 1.5 * b, sa=(-25 + 2 * b, -15, 0), cap=2 * b)


def lock_fwd(p):
    c = math.cos(TAU * p)
    return dict(G, hz=-0.06 - 0.015 * math.cos(2 * TAU * p), hr=-4 * c, twist=6 * c, lean=11,
                cap=6 + 4 * math.sin(2 * TAU * p), **feet_run(p, 0.17, 0.11))


def lock_back(p):
    return dict(G, hz=-0.06 - 0.01 * math.cos(2 * TAU * p), lean=3, cap=-4 + 3 * math.sin(2 * TAU * p),
                **feet_walk(p, 0.12, 0.06, sign=-1))


def strafe(sign):
    return lambda p: dict(G, hz=-0.06 - 0.012 * math.cos(2 * TAU * p), side=-3 * sign * math.sin(TAU * p),
                          cap=4 * math.sin(2 * TAU * p), **feet_walk(p, 0.11, 0.07, axis=0, sign=sign, base=STANCE))


def charge(p):
    s = math.sin(4 * TAU * p)
    return dict(G, hz=-0.1, lean=10, twist=35 + 2 * s, sa=(-60, 0, 85), sf=-15, cap=-10 + 4 * s)


# sword put away: arms hang loose
RELAX = dict(GUARD, hz=-0.02, lean=2.0, sa=(6.0, -8.0, 0.0), sf=-14.0, oa=(6.0, 8.0, 0.0), of=-14.0,
             fl=(0.0, 0.0, 0.0, 0.0), fr=(0.0, 0.0, 0.0, 0.0))
# idle base for fidgets (close to both idles; fidgets play on the upper body only)
IB = dict(GUARD, hz=-0.02, lean=2.0, sa=(0.0, -10.0, 0.0), sf=-15.0, oa=(0.0, 10.0, 0.0), of=-15.0,
          fl=(0.0, 0.0, 0.0, 0.0), fr=(0.0, 0.0, 0.0, 0.0))
# left hand reaching over the left shoulder to the back scabbard
REACH = dict(sa=(-165.0, -5.0, 10.0), sf=-115.0, twist=-12.0, head=(8.0, 0.0), lean=4.0)


def idle_relaxed(p):
    b = math.sin(TAU * p)
    return dict(RELAX, hz=-0.02 + 0.004 * b, side=3 * math.sin(TAU * p), lean=2 + b,
                head=(0, 6 * math.sin(TAU * p + 1)), sa=(6 + 2 * b, -8, 0), oa=(6 + 2 * b, 8, 0), cap=2 * b)


def sneak_idle(p):
    b = math.sin(TAU * p)
    return dict(G, hz=-0.13 + 0.004 * b, lean=18 + b, sa=(-35, -15, 0), oa=(-25, 12, 0),
                head=(0, 10 * math.sin(TAU * p)), fl=(0, -0.05, 0, 0), fr=(0, 0.05, 0, 10))


def tired_idle(p):
    b = math.sin(2 * TAU * p)
    return dict(G, hz=-0.1 + 0.01 * b, lean=32 + 5 * b, sa=(-35, -5, 0), sf=-15, oa=(-35, 5, 0), of=-15,
                head=(-12 - 4 * b, 0), cap=4 * b, fl=(0.02, -0.04, 0, 0), fr=(-0.02, 0.05, 0, 5))


def fall(p):
    s = math.sin(TAU * p)
    return dict(AIR, hz=0.0, lean=-6, sa=(-120 + 10 * s, -45, 0), sf=-30, oa=(-120 - 10 * s, 45, 0), of=-30,
                fl=(0, -0.02, 0.08 + 0.05 * s, 10), fr=(0, 0.05, 0.08 - 0.05 * s, 10), cap=-40 + 8 * s, head=(-8, 0))


# hanging from a lantern chain: both hands up the chain, knees bent, the legs sway with the swing
def hang(p):
    s = math.sin(TAU * p)
    return dict(AIR, hz=0.0, lean=2 + 4 * s, sa=(-174, -10, 4), sf=-6, oa=(-174, 10, -4), of=-6, sh=(0, 0, 0),
                fl=(0, -0.04 + 0.03 * s, 0.16, 30 + 6 * s), fr=(0, 0.06 - 0.03 * s, 0.22, 38 - 6 * s), cap=-10 + 10 * s, head=(-14, 0))


# climbing the chain hand over hand
def chain_climb(p):
    s = math.sin(TAU * p)
    return dict(AIR, hz=0.0, lean=4, sa=(-160 - 18 * s, -10, 4), sf=-20 + 14 * s, oa=(-160 + 18 * s, 10, -4), of=-20 - 14 * s,
                fl=(0, -0.02, 0.14 + 0.08 * s, 30), fr=(0, 0.05, 0.14 - 0.08 * s, 30), cap=-8, head=(-16, 0))


# crouched under the shield, standing still: knees bent, the shield up over the head and shoulders
def shield_duck(p):
    b = math.sin(TAU * p)
    return dict(G, hz=-0.33 + 0.006 * b, lean=24, twist=12, oa=(-118, 18, -40), of=-95, sa=(-35, -25, 15), sf=-70,
                fl=(0, -0.12, 0, 0), fr=(0, 0.14, 0, 35), head=(18, 0), cap=4 + b)


# up a ladder: hands take the rungs in turn, the feet step up under them
def ladder_climb(p):
    s = math.sin(TAU * p)
    c = math.cos(TAU * p)
    return dict(AIR, hz=-0.02, lean=3, side=4 * s, sa=(-148 - 22 * s, -6, 4), sf=-38 + 22 * s, sh=(20, -10, 0),
                oa=(-148 + 22 * s, 6, -4), of=-38 - 22 * s,
                fl=(0.02, -0.1, 0.17 + 0.15 * s, 25 + 10 * c), fr=(-0.02, -0.1, 0.17 - 0.15 * s, 25 - 10 * c),
                cap=-6, head=(-12, 0))


# Oska's stance: arms folded over the chest, chin up, breathing slow
def arms_crossed(p):
    b = math.sin(TAU * p)
    # at rest: forearms level across the front, hands meeting in the middle, legs straight in a wide planted stance
    return dict(RELAX, hz=0.0, lean=-5 + 0.6 * b, sa=(-12, -10, -52), sf=-80, sh=(0, 0, 0), oa=(-5, 10, 56), of=-86,
                head=(-7 + 0.6 * b, 0), fl=(0.075, 0.0, 0, 0), fr=(-0.075, 0.0, 0, 0))


# talking: the arms folded in tight at the elbows (a gesture while he speaks, not his resting pose)
def arms_folded(p):
    b = math.sin(TAU * p)
    # (y turns the bent arm about the spine: the forearm wraps flat across the chest, the elbows stay at the sides)
    return dict(RELAX, hz=0.0, lean=-5 + 0.8 * b, sa=(-4, 80, 10), sf=-84, sh=(0, 0, 0), oa=(0, -82, -10), of=-88,
                head=(-4 + 2.5 * b, 4 * math.sin(TAU * p * 2)), fl=(0.075, 0.0, 0, 0), fr=(-0.075, 0.0, 0, 0))


# talking with the hands: forearms out in front, hands open to the sides, rising and falling with the words
def talk_open(p):
    s = math.sin(TAU * p)
    c = math.cos(TAU * p)
    return dict(RELAX, hz=0.0, lean=2 + s, sa=(-30 + 12 * s, -58 + 12 * c, 0), sf=-60 + 14 * s, sh=(0, 0, 0),
                oa=(-28 - 12 * s, 55 - 12 * c, 0), of=-60 - 14 * s, head=(-3 + 2 * s, 6 * c),
                fl=(0.075, 0.0, 0, 0), fr=(-0.075, 0.0, 0, 0))


# cowering: crouched small, arms over the head, trembling
def cower(p):
    q = math.sin(TAU * p * 6)
    return dict(RELAX, hz=-0.34, lean=32 + 2 * q, sa=(-150, -22, -28), sf=-112, oa=(-150, 22, 28), of=-112, head=(30, 2 * q),
                fl=(0.02, 0.1, 0, 0), fr=(-0.02, -0.1, 0, 20), side=1.5 * q)


def shield_hold(p):
    b = math.sin(TAU * p)
    return dict(G, hz=-0.09 + 0.004 * b, lean=12, sa=(-70, -10, 25), sf=-75, oa=(-75, 10, -25), of=-80,
                head=(8, 0), cap=b)


CYCLES = {"Sprint": (sprint, 12), "Sneak": (sneak, 28), "LockIdle": (lock_idle, 36), "LockFwd": (lock_fwd, 14),
          "LockBack": (lock_back, 20), "StrafeR": (strafe(1), 16), "StrafeL": (strafe(-1), 16),
          "Charge": (charge, 8), "IdleRelaxed": (idle_relaxed, 48), "SneakIdle": (sneak_idle, 36),
          "TiredIdle": (tired_idle, 24), "Fall": (fall, 12), "ShieldHold": (shield_hold, 24),
          "Hang": (hang, 40), "ChainClimb": (chain_climb, 16),
          "ShieldDuck": (shield_duck, 30), "LadderClimb": (ladder_climb, 18),
          "ArmsCrossed": (arms_crossed, 60), "ArmsFolded": (arms_folded, 40), "TalkOpen": (talk_open, 36), "Cower": (cower, 24)}


def hop(sg):
    return [K(1, G), K(3, G, 'io', hz=-0.1, side=-12 * sg, fl=(0.03 * sg, -0.06, 0, 0), fr=(0.03 * sg, 0.05, 0, 10)),
            K(6, G, 'out', lift=0.22, hz=0.0, side=12 * sg, fl=(0.05 * sg, -0.04, 0.08, 15), fr=(-0.02 * sg, 0.04, 0.06, 20),
              sa=(-30, -35, 0), oa=(-20, 35, 0), cap=-10),
            K(10, G, 'in', hz=-0.1, side=-6 * sg), K(14, G, 'io')]


LYING = dict(rootx=-86, lift=-0.47, lean=0, hz=0, sa=(-160, -50, 0), oa=(-160, 50, 0),
             fl=(0, -0.18, 0.05, -30), fr=(0, -0.12, 0.08, -30), cap=40)
# asleep on his back: sword hand tucked behind the head, off hand on the belly, one knee up
SLEEP = dict(RELAX, rootx=-86, lift=-0.47, lean=0, hz=0, twist=0, sa=(-165, -35, 25), sf=-125,
             oa=(8, 14, 0), of=-12, fl=(0, -0.18, 0.05, -30), fr=(0.05, -0.02, 0.22, 10), head=(4, 28), cap=40)


def sleep(p):
    b = math.sin(TAU * p)
    return dict(SLEEP, lean=2.5 * b, head=(4 + 1.5 * b, 28), cap=40 + 2 * b)


CYCLES["Sleep"] = (sleep, 48)


# villagers share the hero's skeleton layout, so these play on them too
def talk(p):
    b, c = math.sin(TAU * p), math.sin(2 * TAU * p)
    return dict(RELAX, lean=4 + 2 * b, hz=-0.02, twist=-6 * b, head=(4 + 5 * c, 8 * b),
                oa=(-45 - 25 * max(0.0, b), 25 + 10 * c, -25), of=-75 - 20 * b, sa=(-8, -14, 0), sf=-25)


def talk2(p):
    b, c = math.sin(TAU * p), math.sin(2 * TAU * p)
    return dict(RELAX, lean=3 + 2 * c, hz=-0.02, head=(2 + 4 * c, -6 * b),
                oa=(-50 - 12 * c, 35, -30), of=-60, sa=(-50 - 12 * c, -35, 30), sf=-60)


def old_idle(p):
    b = math.sin(TAU * p)
    return dict(RELAX, hz=-0.06 + 0.005 * b, lean=16 + 1.5 * b, head=(-10, 6 * math.sin(TAU * p + 1)),
                sa=(-20, -10, 0), sf=-30, oa=(10 + 2 * b, 10, 0), cap=2 * b)


CYCLES.update({"Talk": (talk, 40), "Talk2": (talk2, 48), "OldIdle": (old_idle, 56)})


# astride a galloping horse (Gharn): knees out round the barrel, hands on the reins
def ride(p):
    b = math.sin(TAU * p)
    return dict(G, hz=-0.05 + 0.035 * b, lean=14 + 5 * b, twist=0, sa=(-55, -15, 10), sf=-70, oa=(-55, 15, -10), of=-70,
                head=(-6 - 4 * b, 0), cap=6 * b, fl=(0.2, -0.14, 0.14 + 0.02 * b, 10), fr=(-0.2, -0.14, 0.14 + 0.02 * b, 10))


CYCLES["Ride"] = (ride, 16)
R0 = ride(0.0)
# down on one knee (Gharn, beaten): hips low, the left foot planted ahead, the right knee down behind, head bowed
# down on one knee: the left knee on the ground with the foot back on its toes, the right foot planted just ahead
# (no leg thrown forward), the off hand resting on the front knee
KNEEL = dict(RELAX, hz=-0.34, lean=14, head=(20, 0), sa=(-30, -12, 0), sf=-58, oa=(-38, 6, 0), of=-34,
             fl=(0, 0.28, 0.02, 30), fr=(0, -0.13, 0.0, 0), cap=10)
MOTIONS = {
    "SideHopL": hop(1), "SideHopR": hop(-1),
    "Kneel": [K(1, RELAX), K(8, RELAX, 'io', hz=-0.2, lean=12, fl=(0, 0.12, 0.08, 10)), K(16, KNEEL, 'out'), K(20, KNEEL, 'lin', lean=24, head=(26, 0)),
              K(60, KNEEL, 'io', lean=22, head=(24, 0))],
    "Hurt": [K(1, G), K(3, G, 'out', lean=-20, hz=-0.07, twist=-15, head=(-15, 0), sa=(-50, -45, 0), sf=-20,
                         oa=(-50, 45, 0), of=-20, cap=25, fr=(0, 0.1, 0, 15)),
             K(7, G, 'io', lean=-6, twist=-5, hz=-0.06), K(14, G, 'io')],
    "Knockdown": [K(1, G), K(4, G, 'out', rootx=-40, lift=0.15, lean=-10, sa=(-120, -40, 0), oa=(-120, 40, 0),
                              fl=(0, -0.15, 0.15, -20), fr=(0, -0.1, 0.2, -20), cap=30),
                  K(9, G, 'in', **LYING), K(11, G, 'out', **dict(LYING, rootx=-80, lift=-0.42)),
                  K(13, G, 'in', **LYING), K(20, G, 'lin', **LYING),
                  K(26, G, 'io', rootx=-35, lift=-0.28, hz=-0.1, lean=30, sa=(-20, -40, 0), oa=(-20, 40, 0),
                    fl=(0, -0.2, 0, -10), fr=(0, -0.15, 0, -10)),
                  K(31, G, 'io', hz=-0.16, lean=20), K(36, G, 'io')],
    "Faint": [K(1, G), K(5, G, 'io', lean=20, hz=-0.15, head=(20, 0), sa=(-5, -10, 0), oa=(-5, 10, 0)),
              K(14, G, 'in', rootx=86, lift=-0.47, lean=0, hz=0, sa=(-170, -20, 0), oa=(-170, 20, 0),
                fl=(0, 0.1, 0.05, 30), fr=(0, 0.14, 0.08, 30), cap=-30),
              K(18, G, 'lin', rootx=86, lift=-0.47, lean=0, hz=0, sa=(-170, -20, 0), oa=(-170, 20, 0),
                fl=(0, 0.1, 0.05, 30), fr=(0, 0.14, 0.08, 30), cap=-30)],
    "Land": [K(1, G, 'io', hz=-0.13, lean=14, cap=12), K(7, G, 'io')],
    # forward roll around a low pivot, ending in a run lean
    "Roll": [K(1, G, 'io', lean=15, hz=-0.05, pz=0.32),
             K(3, G, 'in', lean=55, hz=-0.2, rootx=40, pz=0.32, sa=(-80, -20, 0), oa=(-80, 20, 0), cap=-20,
               fl=(0, 0.05, 0.1, 20), fr=(0, 0.1, 0.12, 20)),
             K(11, G, 'lin', rootx=360, pz=0.32, lean=70, hz=-0.22, lift=-0.05, sa=(-60, -20, 0), oa=(-60, 20, 0),
               fl=(0, 0.02, 0.16, 30), fr=(0, 0.06, 0.16, 30), cap=10),
             K(14, G, 'out', rootx=360, pz=0.32, lean=30, hz=-0.15),
             K(18, G, 'io', rootx=360, pz=0.32, lean=14, hz=-0.06)],
    "Sheathe": [K(1, G), K(6, G, 'io', **REACH), K(9, G, 'lin', **REACH), K(16, RELAX, 'io')],
    "Draw": [K(1, RELAX), K(5, RELAX, 'io', **REACH), K(8, G, 'out', sa=(-100, -10, 70), sf=-10, twist=20), K(13, G, 'io')],
    "ShieldHit": [K(1, shield_hold(0)), K(3, shield_hold(0), 'out', lean=2, hz=-0.12, head=(-4, 0), fl=(0, 0.04, 0, 0), fr=(0, 0.12, 0, 15)),
                  K(10, shield_hold(0), 'io')],
    # idle fidgets (played on the upper body after a while with no input)
    "LookAround": [K(1, IB), K(14, IB, 'io', head=(4, 55), twist=12), K(26, IB, 'lin', head=(4, 55), twist=12),
                   K(40, IB, 'io', head=(2, -55), twist=-12), K(54, IB, 'lin', head=(2, -55), twist=-12), K(70, IB, 'io')],
    "AdjustCap": [K(1, IB), K(12, IB, 'io', oa=(-150, 10, -20), of=-110, head=(10, 0)),
                  K(18, IB, 'io', oa=(-158, 14, -25), of=-115, head=(14, -8), cap=-8),
                  K(24, IB, 'io', oa=(-150, 10, -20), of=-110, head=(10, 4), cap=4),
                  K(30, IB, 'io', oa=(-158, 14, -25), of=-115, head=(14, -8), cap=-8), K(48, IB, 'io')],
    "Stretch": [K(1, IB), K(16, IB, 'io', sa=(-172, -18, 0), sf=-10, oa=(-172, 18, 0), of=-10, lean=-12, head=(-22, 0), hz=0.0),
                K(36, IB, 'lin', sa=(-172, -18, 0), sf=-10, oa=(-172, 18, 0), of=-10, lean=-12, head=(-26, 0), hz=0.0),
                K(58, IB, 'io')],
    "ShiftWeight": [K(1, IB), K(10, IB, 'io', side=6, hr=6, fr=(0, 0, 0.03, -10)), K(16, IB, 'io', side=6, hr=6, fr=(0, 0, 0, 15)),
                    K(22, IB, 'io', side=6, hr=6, fr=(0, 0, 0.03, -10)), K(28, IB, 'io', side=6, hr=6, fr=(0, 0, 0, 15)),
                    K(42, IB, 'io')],
    "CheckSword": [K(1, IB), K(12, IB, 'io', sa=(-95, 0, -35), sf=-70, sh=(56, -22, 40), head=(12, -20)),
                   K(24, IB, 'lin', sa=(-95, 0, -30), sf=-72, sh=(56, -22, 55), head=(12, -24)),
                   K(30, IB, 'out', sa=(-80, 0, -10), sf=-40, sh=(56, -22, 0)), K(48, IB, 'io')],
    # story: the fairy bonks him in his sleep, he wakes, stretches; dialogue reactions; levers
    "Bonk": [K(1, SLEEP), K(3, SLEEP, 'out', head=(-16, 6), cap=58, twist=8, oa=(-60, 30, -20)),
             K(9, SLEEP, 'io', head=(6, 20)), K(20, SLEEP, 'io')],
    "WakeUp": [K(1, SLEEP), K(4, SLEEP, 'out', head=(-26, 0), sa=(-120, -60, 0), sf=-30, oa=(-120, 60, 0), of=-30, cap=62),
               K(10, SLEEP, 'io', head=(-12, 0), sa=(-30, -30, 0), sf=-20, oa=(-150, 10, -30), of=-135),
               K(16, SLEEP, 'io', head=(-14, 0), sa=(-30, -30, 0), sf=-20, oa=(-150, 14, -26), of=-128),
               K(24, RELAX, 'io', rootx=-35, lift=-0.28, hz=-0.1, lean=30, sa=(-20, -40, 0), oa=(-20, 40, 0),
                 fl=(0, -0.2, 0, -10), fr=(0, -0.15, 0, -10)),
               K(30, RELAX, 'io', hz=-0.16, lean=20), K(36, RELAX, 'io'),
               K(46, RELAX, 'io', sa=(-172, -18, 0), sf=-10, oa=(-172, 18, 0), of=-10, lean=-12, head=(-24, 0), hz=0.0),
               K(54, RELAX, 'lin', sa=(-172, -18, 0), sf=-10, oa=(-172, 18, 0), of=-10, lean=-12, head=(-28, 0), hz=0.0),
               K(66, RELAX, 'io')],
    "Nod": [K(1, IB), K(5, IB, 'io', head=(16, 0)), K(9, IB, 'io', head=(-2, 0)), K(12, IB, 'io', head=(11, 0)), K(18, IB, 'io')],
    "Surprised": [K(1, RELAX), K(4, RELAX, 'out', lean=-14, hz=-0.06, head=(-14, 0), sa=(-60, -50, 0), sf=-60,
                                oa=(-60, 50, 0), of=-60, cap=25, fr=(0, 0.1, 0, 15)),
                  K(14, RELAX, 'lin', lean=-12, hz=-0.06, head=(-12, 0), sa=(-55, -45, 0), sf=-60, oa=(-55, 45, 0), of=-60,
                    cap=20, fr=(0, 0.1, 0, 15)), K(26, RELAX, 'io')],
    "Resolve": [K(1, RELAX), K(8, RELAX, 'out', sa=(-150, -10, 0), sf=-100, head=(-10, 0), lean=-4),
                K(12, RELAX, 'io', sa=(-112, -10, 0), sf=-122, lean=6, hz=-0.05, head=(4, 0)),
                K(22, RELAX, 'lin', sa=(-112, -10, 0), sf=-122, lean=6, hz=-0.05, head=(4, 0)), K(32, RELAX, 'io')],
    "Wave": [K(1, RELAX), K(6, RELAX, 'io', oa=(-168, 22, -10), of=-35, head=(-6, 0), side=-4),
             K(10, RELAX, 'io', oa=(-168, 22, -45), of=-35, head=(-6, 0), side=-4), K(14, RELAX, 'io', oa=(-168, 22, 20), of=-35, head=(-6, 0), side=-4),
             K(18, RELAX, 'io', oa=(-168, 22, -45), of=-35, head=(-6, 0), side=-4), K(22, RELAX, 'io', oa=(-168, 22, 20), of=-35, head=(-6, 0), side=-4),
             K(32, RELAX, 'io')],
    "Cheer": [K(1, RELAX), K(5, RELAX, 'out', hz=-0.1, sa=(-60, -30, 0), oa=(-60, 30, 0)),
              K(10, RELAX, 'out', lift=0.18, sa=(-170, -25, 0), sf=-10, oa=(-170, 25, 0), of=-10, head=(-14, 0), cap=-15),
              K(15, RELAX, 'in', hz=-0.08, sa=(-165, -25, 0), oa=(-165, 25, 0), sf=-10, of=-10),
              K(20, RELAX, 'out', lift=0.12, sa=(-170, -25, 0), sf=-10, oa=(-170, 25, 0), of=-10, head=(-14, 0)),
              K(25, RELAX, 'in', hz=-0.06), K(32, RELAX, 'io')],
    "RideSwing": [K(1, R0), K(6, R0, 'io', twist=40, sa=(-165, -10, 35), sf=-35, lean=6), K(10, R0, 'out', twist=-45, sa=(-60, 0, -75), sf=-10, lean=24),
                  K(13, R0, 'lin', twist=-45, sa=(-55, 0, -80), sf=-10, lean=24), K(20, R0, 'io')],
    "RideShoot": [K(1, R0), K(7, R0, 'io', twist=35, oa=(-95, 0, -30), of=-5, sa=(-95, -10, 40), sf=-130, head=(2, -20)),
                  K(18, R0, 'lin', twist=38, oa=(-95, 0, -30), of=-5, sa=(-97, -10, 42), sf=-134, head=(2, -20)),
                  K(20, R0, 'out', twist=30, oa=(-95, 0, -30), of=-5, sa=(-85, -10, 20), sf=-90), K(26, R0, 'io')],
    "RideHurt": [K(1, R0), K(3, R0, 'out', lean=-20, head=(-18, 0), sa=(-90, -50, 0), oa=(-90, 50, 0), cap=25), K(14, R0, 'io')],
    "Taunt": [K(1, RELAX), K(8, RELAX, 'io', lean=-10, sa=(-60, -60, 0), sf=-30, oa=(-60, 60, 0), of=-30, head=(-18, 0)),
              K(12, RELAX, 'io', lean=-6, sa=(-60, -60, 0), sf=-30, oa=(-60, 60, 0), of=-30, head=(-12, 0)),
              K(16, RELAX, 'io', lean=-10, sa=(-60, -60, 0), sf=-30, oa=(-60, 60, 0), of=-30, head=(-18, 0)),
              K(20, RELAX, 'io', lean=-6, sa=(-60, -60, 0), sf=-30, oa=(-60, 60, 0), of=-30, head=(-12, 0)), K(36, RELAX, 'io')],
    "Point": [K(1, RELAX), K(8, RELAX, 'io', oa=(-95, 10, -20), of=-5, head=(-4, 0), lean=6), K(24, RELAX, 'lin', oa=(-97, 10, -20), of=-5, head=(-4, 0), lean=6),
              K(32, RELAX, 'io')],
    "LeverPull": [K(1, RELAX), K(6, RELAX, 'io', sa=(-150, -5, 0), sf=-20, oa=(-150, 5, 0), of=-20, lean=4, head=(-12, 0)),
                  K(14, RELAX, 'in', sa=(-40, -5, 0), sf=-40, oa=(-40, 5, 0), of=-40, lean=26, hz=-0.17, fl=(0, -0.12, 0, 0)),
                  K(20, RELAX, 'lin', sa=(-38, -5, 0), sf=-40, oa=(-38, 5, 0), of=-40, lean=26, hz=-0.17, fl=(0, -0.12, 0, 0)),
                  K(28, RELAX, 'io')],
}

# a purple potion in the right hand (game: the jar is placed by the game each frame, from the hand and the lips)
# a toast: held up high to the others; or held out low, at the chest
TOAST = dict(oa=(-150.0, 12.0, 12.0), of=-26.0, head=(-10.0, 0.0), lean=-2.0)
TOASTLOW = dict(oa=(-82.0, 14.0, 8.0), of=-46.0, head=(-4.0, 0.0))
# drinking: the jar to the chest (the cork pops off), up to the lips with the head back, gulps (head and jar tip
# further back each one), then down again with a breath
SIP = dict(oa=(-110.0, 20.0, 80.0), of=-80.0, head=(-26.0, 0.0), lean=-6.0)   # (the game reaches the hand the last bit to the jar)
MOTIONS.update({
    "Toast": [K(1, RELAX), K(9, RELAX, 'io', **TOAST), K(14, RELAX, 'io', **dict(TOAST, oa=(-158.0, 12.0, 12.0), of=-20.0, head=(-12.0, 0.0))),
              K(40, RELAX, 'lin', **dict(TOAST, oa=(-155.0, 12.0, 12.0), of=-24.0, head=(-12.0, 0.0)))],
    "ToastLow": [K(1, RELAX), K(10, RELAX, 'io', **TOASTLOW), K(40, RELAX, 'lin', **dict(TOASTLOW, oa=(-84.0, 14.0, 8.0)))],
    "Drink": [K(1, RELAX), K(8, RELAX, 'io', oa=(-55.0, 8.0, 26.0), of=-96.0, head=(6.0, 0.0)),
              K(12, RELAX, 'lin', oa=(-58.0, 8.0, 26.0), of=-98.0, head=(8.0, 0.0)),
              K(18, RELAX, 'io', **SIP),
              K(22, RELAX, 'io', **dict(SIP, oa=(-114.0, 20.0, 80.0), head=(-31.0, 0.0))),
              K(26, RELAX, 'io', **dict(SIP, oa=(-111.0, 20.0, 80.0), head=(-27.0, 0.0))),
              K(30, RELAX, 'io', **dict(SIP, oa=(-117.0, 20.0, 80.0), head=(-33.0, 0.0))),
              K(34, RELAX, 'io', **dict(SIP, oa=(-114.0, 20.0, 80.0), head=(-29.0, 0.0))),
              K(39, RELAX, 'io', **dict(SIP, oa=(-120.0, 20.0, 80.0), head=(-36.0, 0.0), lean=-8.0)),
              K(46, RELAX, 'io', oa=(-50.0, 8.0, 20.0), of=-80.0, head=(4.0, 0.0), lean=3.0, hz=-0.03),
              K(56, RELAX, 'io')],
})


# in the saddle, the horse standing: the right hand leaves the reins for a moment (played over Ride on the right arm and
# the head only: player.js RIDE_IDLE), starting and ending on the riding pose
EAR = dict(oa=(-152.0, 45.0, -28.0), of=-135.0)
CUFF = dict(oa=(-62.0, 8.0, 30.0), of=-125.0)
BELT = dict(oa=(-25.0, 30.0, 42.0), of=-62.0)
MOTIONS.update({
    # an itch behind the ear: up, a few quick scratches, back to the reins
    "RideScratch": [K(1, R0), K(12, R0, 'io', head=(6, 0), **EAR),
                    K(16, R0, 'io', head=(6, 0), **dict(EAR, of=-120.0)), K(20, R0, 'io', head=(6, 0), **dict(EAR, of=-132.0)),
                    K(24, R0, 'io', head=(6, 0), **dict(EAR, of=-120.0)), K(28, R0, 'io', head=(6, 0), **dict(EAR, of=-132.0)),
                    K(34, R0, 'io', head=(4, 0), **EAR), K(48, R0, 'io')],
    # a look at the bracelet: the forearm comes up, the head bows to it, a turn of the wrist, back
    "RideBracelet": [K(1, R0), K(14, R0, 'io', head=(22, 12), **CUFF), K(22, R0, 'io', head=(24, 14), **dict(CUFF, oa=(-62.0, 8.0, 38.0))),
                     K(38, R0, 'lin', head=(24, 16), **dict(CUFF, oa=(-62.0, 8.0, 38.0))), K(44, R0, 'io', head=(20, 10), **CUFF), K(58, R0, 'io')],
    # a tug at the belt: the hand down to the buckle, two pulls, back
    "RideBelt": [K(1, R0), K(12, R0, 'io', head=(16, 6), **BELT),
                 K(16, R0, 'out', head=(16, 6), **dict(BELT, oa=(-16.0, 30.0, 42.0), of=-54.0)), K(20, R0, 'io', head=(16, 6), **BELT),
                 K(24, R0, 'out', head=(16, 6), **dict(BELT, oa=(-16.0, 30.0, 42.0), of=-54.0)), K(28, R0, 'io', head=(14, 4), **BELT),
                 K(42, R0, 'io')],
    # holding on through a buck: right down on the neck, both arms forward round it, head in against the mane
    "RideHold": [K(1, R0), K(5, R0, 'out', lean=42, hz=-0.08, sa=(-82, -28, 18), sf=-28, oa=(-82, 28, -18), of=-28, head=(26, 0), cap=-10),
                 K(18, R0, 'lin', lean=44, hz=-0.08, sa=(-84, -30, 18), sf=-30, oa=(-84, 30, -18), of=-30, head=(28, 0), cap=-12),
                 K(26, R0, 'io')],
    # a carrot spent on the ground: a lean in, both hands reaching up the reins, back
    "RideUrge": [K(1, R0), K(4, R0, 'out', lean=30, hz=-0.07, sa=(-78, -14, 10), sf=-42, oa=(-78, 14, -10), of=-42, head=(-10, 0)),
                 K(8, R0, 'lin', lean=28, hz=-0.07, sa=(-76, -14, 10), sf=-44, oa=(-76, 14, -10), of=-44, head=(-8, 0)), K(16, R0, 'io')],
    # in the air a carrot spent: the right hand pats the neck, three times, a word in its ear
    "RidePat": [K(1, R0), K(6, R0, 'io', lean=20, oa=(-72, 22, 24), of=-38, head=(14, 10)),
                K(9, R0, 'out', lean=20, oa=(-66, 22, 24), of=-52, head=(14, 10)), K(12, R0, 'io', lean=20, oa=(-72, 22, 24), of=-38, head=(14, 10)),
                K(15, R0, 'out', lean=20, oa=(-66, 22, 24), of=-52, head=(14, 10)), K(18, R0, 'io', lean=20, oa=(-72, 22, 24), of=-38, head=(14, 10)),
                K(21, R0, 'out', lean=20, oa=(-66, 22, 24), of=-52, head=(14, 10)), K(32, R0, 'io')],
    # the head wanders: a slow look one way, the other, home (the standing idle's sway, in the saddle)
    "RideLook": [K(1, R0), K(18, R0, 'io', head=(-2, 40)), K(30, R0, 'lin', head=(0, 42)), K(52, R0, 'io', head=(-4, -36)),
                 K(64, R0, 'lin', head=(-2, -38)), K(82, R0, 'io')],
})


def build_attacks():
    acts, meta = {}, {}
    for name, keys, m in MOVES:
        end = keys[-1][0]
        frames = [(f, to_pose(params_at(keys, f))) for f in range(1, end + 1)]
        acts[name] = make_action(name, frames, 'LINEAR')  # noqa: F821 (from rig_hero.py)
        meta[name] = dict(frames=end, kind="attack", **m)
    for name, (fn, n) in CYCLES.items():
        acts[name] = make_action(name, [(1 + i, to_pose(fn(i / n))) for i in range(n + 1)], 'LINEAR')  # noqa: F821
        meta[name] = dict(frames=n + 1, kind="motion", loop=True)
    for name, keys in MOTIONS.items():
        end = keys[-1][0]
        acts[name] = make_action(name, [(f, to_pose(params_at(keys, f))) for f in range(1, end + 1)], 'LINEAR')  # noqa: F821
        meta[name] = dict(frames=end, kind="motion")
    out = os.path.join(ROOT, "game", "assets", "moves.json")  # noqa: F821
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"fps": FPS, "moves": meta}, fh, indent=1)  # noqa: F821
    return acts
