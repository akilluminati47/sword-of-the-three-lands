"""Item icons for the HUD and the item wheel, rendered from the game's own models:
the old sword and the sword from the stone (hero.glb), Gharn's bow (gharn.glb), the Chainshot (keep.glb), the Quake Hammer and the Float Boots (sky.glb).
Each prop is laid along the icon's diagonal, lit, outlined, and saved as a small transparent PNG.

blender -b --python render_icons.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(ROOT, "game", "assets")
OUT = os.path.join(A, "icons")
SIZE = 96
# name, glb, node, flip (which end of the long axis goes up-right), roll (turn about the long axis, degrees),
# glow (dark props get some of their own colour as emission so they read on the dark HUD),
# fat (thicken across the long axis: a 5 cm bow is all outline at icon size)
ITEMS = [
    ("sword", "hero.glb", "Sword", False, 25, 0.0, 1.0),
    ("legend", "hero.glb", "LegendSword", False, 25, 0.0, 1.0),
    ("bow", "gharn.glb", "Prop_Bow", False, 0, 0.5, 2.6),
    ("chain", "keep.glb", "Keep_Chainshot", True, 30, 0.25, 1.0),
    ("hammer", "sky.glb", "Sky_Hammer", False, 20, 0.15, 1.0),
    ("boots", "sky.glb", "Sky_Boots", False, 0, 0.15, 1.0),
]


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def verts_world(objs):
    pts = []
    for o in objs:
        if o.type == 'MESH':
            pts += [o.matrix_world @ v.co for v in o.data.vertices]
    return pts


def setup_scene():
    sc = bpy.context.scene
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.render.resolution_x = sc.render.resolution_y = SIZE * 3
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 2.2
    for ls in sc.view_layers[0].freestyle_settings.linesets:
        ls.linestyle.color = (0.02, 0.01, 0.03)
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.color = (1.0, 0.97, 0.92)
    try:
        sc.view_settings.view_transform = 'Standard'
    except TypeError:
        pass
    return sc


def render(name, glb, node, flip, roll, glow, fat):
    clear()
    bpy.ops.import_scene.gltf(filepath=os.path.join(A, glb))
    root = bpy.data.objects[node]
    keep = {root, *root.children_recursive}
    mw = root.matrix_world.copy()
    for o in list(bpy.data.objects):
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    root.parent = None
    root.matrix_world = Matrix.Identity(4)
    bpy.context.view_layer.update()
    # crisp, unfiltered textures like the game
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE':
                    n.interpolation = 'Closest'
            for n in m.node_tree.nodes:
                if n.type != 'BSDF_PRINCIPLED' or glow <= 0:
                    continue
                bc, ec = n.inputs['Base Color'], n.inputs.get('Emission Color') or n.inputs.get('Emission')
                if ec is None:
                    continue
                if bc.is_linked:
                    m.node_tree.links.new(bc.links[0].from_socket, ec)
                else:
                    ec.default_value = bc.default_value
                n.inputs['Emission Strength'].default_value = glow
    objs = [root, *root.children_recursive]
    pts = verts_world(objs)
    P = np.array([tuple(p) for p in pts])
    c0 = P.mean(axis=0)
    w, vec = np.linalg.eigh(np.cov((P - c0).T))      # principal axes: thin, mid, long
    thin, mid, long_ = (Vector(vec[:, i]) for i in range(3))
    # the heavier end (hilt, grip) goes bottom-left unless flipped
    proj = (P - c0) @ np.array(long_)
    if (np.abs(proj[proj > 0]).sum() > np.abs(proj[proj < 0]).sum()) != flip:
        long_ = -long_
    if thin.dot(long_.cross(mid)) < 0:
        thin = -thin
    lo = Vector(P.min(axis=0))
    hi = Vector(P.max(axis=0))
    # long axis -> the icon diagonal, thin axis -> toward the camera (-Y)
    diag = Vector((1, 0, 1)).normalized()
    toward = Vector((0, -1, 0))
    other = toward.cross(diag)
    R = Matrix((diag, other, toward)).transposed()      # world columns for (long, mid, thin)
    L = Matrix((long_, mid, thin)).transposed()           # local columns
    M = (R @ Matrix.Diagonal((1.0, fat, fat)) @ L.inverted()).to_4x4()
    M = Matrix.Rotation(math.radians(roll), 4, diag) @ M
    root.matrix_world = M @ Matrix.Translation(-Vector(c0))
    bpy.context.view_layer.update()
    pts = verts_world(objs)
    lo = Vector((min(p[i] for p in pts) for i in range(3)))
    hi = Vector((max(p[i] for p in pts) for i in range(3)))
    span = max(hi.x - lo.x, hi.z - lo.z)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = span * 1.12
    cam.location = ((lo.x + hi.x) / 2, -20, (lo.z + hi.z) / 2)
    cam.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN'))
    sun.data.energy = 4.5
    sun.rotation_euler = (math.radians(35), math.radians(-30), math.radians(-20))
    bpy.context.scene.collection.objects.link(sun)
    fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", 'SUN'))
    fill.data.energy = 1.2
    fill.rotation_euler = (math.radians(-60), math.radians(30), math.radians(150))
    bpy.context.scene.collection.objects.link(fill)
    sc = bpy.context.scene
    sc.render.filepath = os.path.join(OUT, name + "_big.png")
    bpy.ops.render.render(write_still=True)
    # down to icon size, nearest, for the PS1 look
    img = bpy.data.images.load(sc.render.filepath)
    img.scale(SIZE, SIZE)
    img.filepath_raw = os.path.join(OUT, name + ".png")
    img.file_format = 'PNG'
    img.save()
    os.remove(sc.render.filepath)
    print("icon", name)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    setup_scene()
    for it in ITEMS:
        render(*it)
