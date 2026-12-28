"""Renders the parts of the notebook scene, once: the room is dark and the screen is the light.

Run: <python with bpy 4.5> cena.py <out folder> [scale of the render, 0 to 1] [samples]
- uv.exr: which point of the screen each pixel sees, directly or mirrored on the table
- luz-XX.exr: the whole scene lit by one tile of the screen (4 x 3 tiles)
- quarto.exr: the little that is left with the screen black
compor.py mixes them with the recorded site.
"""
import bpy, math, os, sys
from mathutils import Vector, Matrix

OUT = sys.argv[1]
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1
SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 96
W, H = 1152, 2048
SW, SH = 0.300, 0.1875
OPEN = math.radians(108)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.view_settings.view_transform = "Raw"
sc.render.image_settings.file_format = "OPEN_EXR"
sc.render.image_settings.color_depth = "16"
sc.world = bpy.data.worlds.new("w")
sc.world.use_nodes = True
WORLD = sc.world.node_tree.nodes["Background"]
WORLD.inputs[0].default_value = (0.5, 0.62, 1, 1)


def mat(name, color, rough, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    return m


def emit(name, color=(1, 1, 1), strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree
    n.nodes.clear()
    e = n.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*color, 1)
    e.inputs[1].default_value = strength
    o = n.nodes.new("ShaderNodeOutputMaterial")
    n.links.new(e.outputs[0], o.inputs[0])
    return m, e


def not_in_table(m, e):
    """The table's mirror gets the real site later (uv.exr), so it must not see the lamp."""
    n = m.node_tree
    lp, geo = n.nodes.new("ShaderNodeLightPath"), n.nodes.new("ShaderNodeNewGeometry")
    sep = n.nodes.new("ShaderNodeSeparateXYZ")
    org = n.nodes.new("ShaderNodeVectorMath")
    org.operation = "MULTIPLY_ADD"
    n.links.new(geo.outputs["Incoming"], org.inputs[0])
    comb = n.nodes.new("ShaderNodeCombineXYZ")
    for i in range(3):
        n.links.new(lp.outputs["Ray Length"], comb.inputs[i])
    n.links.new(comb.outputs[0], org.inputs[1])
    n.links.new(geo.outputs["Position"], org.inputs[2])
    n.links.new(org.outputs[0], sep.inputs[0])
    low = n.nodes.new("ShaderNodeMath")
    low.operation = "LESS_THAN"
    low.inputs[1].default_value = -0.0010
    n.links.new(sep.outputs[2], low.inputs[0])
    both = n.nodes.new("ShaderNodeMath")
    both.operation = "MULTIPLY"
    n.links.new(low.outputs[0], both.inputs[0])
    n.links.new(lp.outputs["Is Glossy Ray"], both.inputs[1])
    mix = n.nodes.new("ShaderNodeMixShader")
    black = n.nodes.new("ShaderNodeEmission")
    black.inputs[1].default_value = 0
    n.links.new(both.outputs[0], mix.inputs[0])
    n.links.new(e.outputs[0], mix.inputs[1])
    n.links.new(black.outputs[0], mix.inputs[2])
    n.links.new(mix.outputs[0], n.nodes["Material Output"].inputs[0])


def box(name, size, loc, material, bevel=0.0, parent=None, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.location = loc
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width = bevel
        b.segments = seg
        bpy.ops.object.shade_smooth()
        o.modifiers.new("n", "WEIGHTED_NORMAL")
    o.data.materials.append(material)
    o.parent = parent
    return o


def slab(name, w, d, t, radius, edge, loc, material, parent=None):
    """A plate with round corners and a soft edge, like milled metal."""
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "2D"
    c.fill_mode = "BOTH"
    c.extrude = t / 2 - edge
    c.bevel_depth = edge
    c.bevel_resolution = 4
    c.offset = -edge
    sp = c.splines.new("POLY")
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(13):
            a = math.radians(a0 + k * 7.5)
            pts.append((cx * (w / 2 - radius) + radius * math.cos(a), cy * (d / 2 - radius) + radius * math.sin(a)))
    sp.points.add(len(pts) - 1)
    for q, (x, y) in zip(sp.points, pts):
        q.co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, c)
    sc.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    bpy.ops.object.shade_auto_smooth(angle=math.radians(35))
    o.location = loc
    o.data.materials.append(material)
    o.parent = parent
    return o


def used(m, grain=0.0, scale=9000, low=0.3, high=0.5, smudge=28):
    """Uneven shine from hands, and the fine grain of the surface."""
    n = m.node_tree
    b = n.nodes["Principled BSDF"]
    co = n.nodes.new("ShaderNodeTexCoord")
    a = n.nodes.new("ShaderNodeTexNoise")
    a.inputs["Scale"].default_value = smudge
    a.inputs["Detail"].default_value = 7
    a.inputs["Roughness"].default_value = 0.62
    a.inputs["Distortion"].default_value = 0.9
    k = n.nodes.new("ShaderNodeMapRange")
    k.inputs["From Min"].default_value, k.inputs["From Max"].default_value = 0.35, 0.68
    k.inputs["To Min"].default_value, k.inputs["To Max"].default_value = low, high
    n.links.new(co.outputs["Object"], a.inputs["Vector"])
    n.links.new(a.outputs[0], k.inputs[0])
    n.links.new(k.outputs[0], b.inputs["Roughness"])
    if grain:
        g = n.nodes.new("ShaderNodeTexNoise")
        g.inputs["Scale"].default_value = scale
        bump = n.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.00004
        n.links.new(co.outputs["Object"], g.inputs["Vector"])
        n.links.new(g.outputs[0], bump.inputs["Height"])
        n.links.new(bump.outputs[0], b.inputs["Normal"])
    return m


alu = mat("aluminio", (0.105, 0.108, 0.116), 0.36, 0.95)
used(alu, 0.5, 4200, 0.335, 0.405, 70)
polido = mat("chanfro", (0.42, 0.43, 0.46), 0.2, 1)
tecla = mat("tecla", (0.011, 0.011, 0.012), 0.42)
used(tecla, 0.5, 5200, 0.44, 0.66, 130)
tecla.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.2
poeira = mat("poeira", (0.5, 0.47, 0.43), 1)
fundo = mat("poco", (0.006, 0.006, 0.007), 0.6)
borracha = mat("borracha", (0.005, 0.005, 0.005), 0.55)
escuro = mat("escuro", (0.001, 0.001, 0.001), 0.7)
lente = mat("lente", (0.002, 0.003, 0.006), 0.05, 0.0, 1.0)
vidro = mat("moldura", (0.004, 0.004, 0.004), 0.12)
pad = mat("touchpad", (0.088, 0.090, 0.097), 0.36, 0.95)
used(pad, 0.25, 4200, 0.32, 0.385, 80)


def wood():
    """Dark varnished wood: long grain, pores, and a clear coat that mirrors the room."""
    m = mat("mesa", (0.02, 0.01, 0.005), 0.4)
    n = m.node_tree
    b = n.nodes["Principled BSDF"]
    co = n.nodes.new("ShaderNodeTexCoord")
    mp = n.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.6, 22, 1)
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(4))
    a = n.nodes.new("ShaderNodeTexNoise")
    a.inputs["Scale"].default_value, a.inputs["Detail"].default_value = 3.2, 9
    a.inputs["Distortion"].default_value = 1.4
    fino = n.nodes.new("ShaderNodeTexNoise")
    fino.inputs["Scale"].default_value, fino.inputs["Detail"].default_value = 26, 4
    mix = n.nodes.new("ShaderNodeMath")
    mix.operation = "MULTIPLY_ADD"
    mix.inputs[1].default_value = 0.35
    ramp = n.nodes.new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.52, (0.022, 0.010, 0.005, 1)
    e[1].position, e[1].color = 0.86, (0.30, 0.15, 0.07, 1)
    x = ramp.color_ramp.elements.new(0.68)
    x.color = (0.10, 0.047, 0.021, 1)
    bump = n.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.35, 0.00012
    n.links.new(co.outputs["Object"], mp.inputs["Vector"])
    for t in (a, fino):
        n.links.new(mp.outputs[0], t.inputs["Vector"])
    n.links.new(fino.outputs[0], mix.inputs[0])
    n.links.new(a.outputs[0], mix.inputs[2])
    n.links.new(mix.outputs[0], ramp.inputs[0])
    n.links.new(ramp.outputs[0], b.inputs["Base Color"])
    n.links.new(mix.outputs[0], bump.inputs["Height"])
    n.links.new(bump.outputs[0], b.inputs["Normal"])
    b.inputs["Specular IOR Level"].default_value = 0.12
    b.inputs["Coat Weight"].default_value = 0.7
    b.inputs["Coat Roughness"].default_value = 0.07
    return m


mesa = wood()
letra, LETRA = emit("letra", (0.75, 0.85, 1))

table = box("mesa", (3, 2.2, 0.02), (0, -0.35, -0.0112), mesa)

# The room: plaster wall, a plant, a lamp that is off, a sketchbook with a pen.
parede = mat("parede", (0.34, 0.33, 0.32), 0.85)
n = parede.node_tree
co, big, small, soma, bump = (n.nodes.new(k) for k in ("ShaderNodeTexCoord", "ShaderNodeTexNoise", "ShaderNodeTexNoise", "ShaderNodeMath", "ShaderNodeBump"))
big.inputs["Scale"].default_value, big.inputs["Detail"].default_value, big.inputs["Distortion"].default_value = 9, 8, 0.6
small.inputs["Scale"].default_value, small.inputs["Detail"].default_value = 95, 6
soma.operation = "MULTIPLY_ADD"
soma.inputs[1].default_value = 0.35
bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.9, 0.006
for t in (big, small):
    n.links.new(co.outputs["Object"], t.inputs["Vector"])
n.links.new(small.outputs[0], soma.inputs[0])
n.links.new(big.outputs[0], soma.inputs[2])
n.links.new(soma.outputs[0], bump.inputs["Height"])
n.links.new(bump.outputs[0], n.nodes["Principled BSDF"].inputs["Normal"])
box("parede", (3, 0.02, 2.4), (0, 0.76, 1.0), parede)


def turn(name, profile, loc, material, parent=None, steps=72):
    """A round object from its outline [(radius, height)]."""
    v, f = [], []
    for k in range(steps):
        a = 2 * math.pi * k / steps
        v += [(q * math.cos(a), q * math.sin(a), z) for q, z in profile]
    c = len(profile)
    for k in range(steps):
        for i in range(c - 1):
            f.append((k * c + i, (k + 1) % steps * c + i, (k + 1) % steps * c + i + 1, k * c + i + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    for q in me.polygons:
        q.use_smooth = True
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.location = loc
    o.parent = parent
    me.materials.append(material)
    return o


def tube(name, pts, radius, material, taper=None):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = radius
    c.bevel_resolution = 4
    sp = c.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for k, (q, x) in enumerate(zip(sp.points, pts)):
        q.co = (*x, 1)
        q.radius = 1 if taper is None else 1 - (1 - taper) * k / (len(pts) - 1)
    sp.use_endpoint_u = True
    o = bpy.data.objects.new(name, c)
    sc.collection.objects.link(o)
    c.materials.append(material)
    return o


barro = mat("barro", (0.30, 0.13, 0.075), 0.8)
used(barro, 0.9, 900, 0.7, 0.95, 40)
terra = mat("terra", (0.02, 0.013, 0.009), 1)
used(terra, 1, 600, 0.9, 1, 40)
folha = mat("folha", (0.035, 0.13, 0.045), 0.36)
used(folha, 0.4, 500, 0.28, 0.5, 60)
folha.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight"].default_value = 0.0
caule = mat("caule", (0.05, 0.12, 0.04), 0.5)
preto_fosco = mat("luminaria", (0.02, 0.021, 0.022), 0.42, 0.2)
used(preto_fosco, 0.3, 3000, 0.36, 0.5, 40)

import random

rnd = random.Random(11)
PX, PY = 0.118, 0.31
turn("vaso", [(0, 0), (0.045, 0), (0.049, 0.004), (0.061, 0.098), (0.066, 0.099), (0.067, 0.118), (0.061, 0.119), (0.058, 0.104), (0, 0.104)], (PX, PY, 0), barro)
turn("terra", [(0, 0.107), (0.058, 0.105)], (PX, PY, 0), terra)


def leaf(base, tip, width, roll):
    base, tip = Vector(base), Vector(tip)
    d = tip - base
    L = d.length
    fwd = d.normalized()
    side = fwd.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(fwd)
    side, up = side * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - side * math.sin(roll)
    NU, NV = 22, 9
    v, f = [], []
    for i in range(NU):
        u = i / (NU - 1)
        w = width * (math.sin(math.pi * u**0.72) ** 0.85) * (1 - 0.15 * u)
        for j in range(NV):
            s_ = j / (NV - 1) * 2 - 1
            z = abs(s_) * w * 0.34 - 0.24 * L * u**2 + math.sin(u * 40) * 0.0008 * abs(s_)
            v.append(base + fwd * (L * u) + side * (s_ * w) + up * z)
    for i in range(NU - 1):
        for j in range(NV - 1):
            f.append((i * NV + j, i * NV + j + 1, (i + 1) * NV + j + 1, (i + 1) * NV + j))
    me = bpy.data.meshes.new("folha")
    me.from_pydata(v, [], f)
    for q in me.polygons:
        q.use_smooth = True
    o = bpy.data.objects.new("folha", me)
    sc.collection.objects.link(o)
    me.materials.append(folha)
    o.modifiers.new("s", "SOLIDIFY").thickness = 0.0007


for k in range(15):
    a = k * 2.4 + rnd.uniform(-0.25, 0.25)
    alt = 0.185 + 0.125 * (k / 14) + rnd.uniform(-0.015, 0.015)
    out = 0.095 - 0.055 * (k / 14)
    x, y = PX + math.cos(a) * out, PY + math.sin(a) * out
    tube("caule", [(PX + math.cos(a) * 0.012, PY + math.sin(a) * 0.012, 0.10), (PX + math.cos(a) * 0.02, PY + math.sin(a) * 0.02, 0.10 + (alt - 0.1) * 0.6), (x, y, alt)], 0.0021, caule, 0.6)
    L = rnd.uniform(0.060, 0.085)
    leaf((x, y, alt), (x + math.cos(a) * L, y + math.sin(a) * L, alt + L * rnd.uniform(0.25, 0.75)), L * 0.36, rnd.uniform(-0.4, 0.4))

LX, LY = -0.225, 0.36
turn("pe", [(0, 0.016), (0.07, 0.014), (0.075, 0.006), (0.075, 0)], (LX, LY, 0), preto_fosco)
tube("haste1", [(LX, LY, 0.01), (LX - 0.015, LY, 0.12), (LX - 0.03, LY, 0.25)], 0.0045, preto_fosco)
tube("haste2", [(LX - 0.03, LY, 0.25), (LX + 0.01, LY - 0.01, 0.30), (LX + 0.06, LY - 0.02, 0.362)], 0.0045, preto_fosco)
cupula = turn("cupula", [(0.0, 0.052), (0.016, 0.052), (0.021, 0.044), (0.024, 0.026), (0.056, -0.036), (0.0575, -0.040), (0.055, -0.038), (0.022, 0.022), (0, 0.030)], (LX + 0.068, LY - 0.022, 0.352), preto_fosco)
cupula.rotation_euler = (math.radians(8), math.radians(-28), 0)

capa = mat("capa", (0.36, 0.29, 0.20), 0.7)
used(capa, 0.9, 1500, 0.5, 0.75, 50)
papel = mat("papel", (0.62, 0.58, 0.50), 0.85)
caderno = bpy.data.objects.new("caderno", None)
sc.collection.objects.link(caderno)
caderno.location = (0.088, -0.232, -0.0012)
caderno.rotation_euler = (0, 0, math.radians(-24))
slab("miolo", 0.134, 0.094, 0.006, 0.003, 0.0004, (0, 0, 0.0046), papel, caderno)
slab("capa1", 0.139, 0.099, 0.0014, 0.005, 0.0006, (0, 0, 0.0008), capa, caderno)
slab("capa2", 0.139, 0.099, 0.0014, 0.005, 0.0006, (0, 0, 0.0084), capa, caderno)
slab("elastico", 0.005, 0.0995, 0.0006, 0.0005, 0.0002, (0.052, 0, 0.0094), borracha, caderno)
latao = mat("latao", (0.62, 0.42, 0.17), 0.24, 1)
used(latao, 0, 0, 0.18, 0.34, 80)
caneta = turn("caneta", [(0, 0), (0.0006, 0), (0.0012, 0.005), (0.0036, 0.017), (0.0040, 0.03), (0.0040, 0.118), (0.0034, 0.121), (0.0034, 0.130), (0, 0.131)], (0.040, -0.026, 0.0131), latao, caderno, 32)
caneta.rotation_euler = (0, math.radians(-90), math.radians(-22))

# Street light through a blind, only on the wall.
sp = bpy.data.lights.new("rua", "SPOT")
sp.energy = 0
sp.color = (0.62, 0.76, 1)
sp.spot_size = math.radians(40)
sp.spot_blend = 0.5
sp.shadow_soft_size = 0.004
rua = bpy.data.objects.new("rua", sp)
sc.collection.objects.link(rua)
rua.location = (-0.95, 0.05, 0.80)
alvo = Vector((0.03, 0.75, 0.46))
rua.rotation_euler = (alvo - rua.location).to_track_quat("-Z", "Y").to_euler()
# The same light from the street draws the outline of the plant and of the lamp.
RIM = bpy.data.lights.new("contorno", "AREA")
RIM.energy = 0
RIM.color = (0.55, 0.72, 1)
RIM.size = 0.25
contorno = bpy.data.objects.new("contorno", RIM)
sc.collection.objects.link(contorno)
contorno.location = (-0.62, 0.52, 0.72)
contorno.rotation_euler = (Vector((0.10, 0.31, 0.26)) - contorno.location).to_track_quat("-Z", "Y").to_euler()
persiana = bpy.data.objects.new("persiana", None)
sc.collection.objects.link(persiana)
persiana.matrix_world = Matrix.Translation(rua.location.lerp(alvo, 0.32)) @ rua.rotation_euler.to_matrix().to_4x4()
for k in range(-14, 15):
    box("lamina", (1.2, 0.0085, 0.001), (0, k * 0.0155, 0), escuro, 0, persiana)
box("quadro", (0.012, 0.6, 0.002), (0.02, 0, 0), escuro, 0, persiana)
BW, BD, BT = 0.316, 0.222, 0.0115
rig = bpy.data.objects.new("rig", None)
sc.collection.objects.link(rig)
slab("base", BW, BD, BT, 0.0105, 0.0016, (0, 0, BT / 2 + 0.0012), alu, rig)
slab("sola", BW - 0.012, BD - 0.012, 0.002, 0.009, 0.0006, (0, 0, 0.0008), borracha, rig)
# The dip to open the lid, and the ports.
slab("entalhe", 0.052, 0.0052, 0.0016, 0.0025, 0.0005, (0, -BD / 2 + 0.0004, BT + 0.0008), escuro, rig)
for side in (-1, 1):
    for py in (0.074, 0.056) if side < 0 else (0.074,):
        o = slab("porta", 0.0092, 0.0032, 0.0008, 0.0015, 0.0002, (side * (BW / 2 + 0.00005), py, 0.0068), escuro, rig)
        o.rotation_euler = (math.pi / 2, 0, math.pi / 2)
top = BT + 0.0012
# Keyboard: back edge of the base is +y.
slab("poco", 0.2815, 0.1085, 0.0006, 0.003, 0.0002, (0, 0.0425, top - 0.0001), fundo, rig)
rows = [
    ("esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ".split(" "), [1] * 13 + [1.5], 0.010),
    (list("'1234567890-=") + ["←"], [1] * 13 + [1.5], 0.0165),
    (["tab"] + list("QWERTYUIOP´["), [1.5] + [1] * 12 + [1.0], 0.0165),
    (["caps"] + list("ASDFGHJKLÇ~") + ["enter"], [1.8] + [1] * 11 + [1.7], 0.0165),
    (["shift"] + list("ZXCVBNM,.;/") + ["shift"], [2.2] + [1] * 11 + [1.3], 0.0165),
    (["fn", "ctrl", "alt", "", "", "", "alt", "", "", ""], [1, 1, 1, 1.25, 5.0, 1.25, 1, 1, 1, 1], 0.0165),
]
y = 0.043 + 0.052
import random
rnd_k = random.Random(5)
for labels, widths, h in rows:
    unit = 0.276 / sum(widths[: max(len(labels), len(widths))])
    x = -0.138
    for i, w in enumerate(widths):
        kw = w * unit
        gasta = rnd_k.uniform(-0.00012, 0.00012)  # no two keys sit at the same height
        parts = [(0, h)]
        if len(widths) == 10 and i >= 7:
            parts = [(h / 4, h / 2), (-h / 4, h / 2)] if i == 8 else [(-h / 4, h / 2)]
        for dy, kh in parts:
            k = slab("k", kw - 0.0030, kh - 0.0028, 0.0013, 0.0016, 0.0005, (x + kw / 2, y - h / 2 + dy, top + 0.0009 + gasta), tecla, rig)
            k.rotation_euler = (rnd_k.uniform(-0.008, 0.008), rnd_k.uniform(-0.008, 0.008), rnd_k.uniform(-0.004, 0.004))
        text = labels[i] if i < len(labels) else ""
        if text:
            c = bpy.data.curves.new("t", "FONT")
            c.body = text
            c.size = 0.0062 if len(text) == 1 else 0.0036
            c.align_x, c.align_y = "CENTER", "CENTER"
            t = bpy.data.objects.new("t", c)
            c.materials.append(letra)
            t.location = (x + kw / 2, y - h / 2, top + 0.00172)
            t.parent = rig
            sc.collection.objects.link(t)
        x += kw
    y -= h
slab("fresta", 0.1236, 0.0756, 0.0004, 0.0046, 0.0001, (0, -0.0615, top - 0.0001), escuro, rig)
slab("touchpad", 0.1224, 0.0744, 0.0006, 0.0041, 0.00015, (0, -0.0615, top - 0.0001), pad, rig)


def specks(name, pts, material, parent, sides=7):
    """Many small discs in one mesh: speaker holes, dust."""
    v, f = [], []
    for x, y, z, q in pts:
        c = len(v)
        v += [(x + q * math.cos(2 * math.pi * k / sides), y + q * math.sin(2 * math.pi * k / sides), z) for k in range(sides)]
        f.append(tuple(range(c, c + sides)))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.materials.append(material)
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    o.parent = parent
    return o


# Speaker holes on both sides of the keyboard.
furos = []
for side in (-1, 1):
    for i in range(6):
        for j in range(72):
            furos.append((side * (0.1447 + i * 0.00145), -0.010 + j * 0.00145 + (i % 2) * 0.00072, top + 0.00004, 0.00036))
specks("furos", furos, escuro, rig, 10)
# Dust: more of it around the keys and near the hinge than where hands rest.
po = []
for _ in range(1500):
    x, q = rnd_k.uniform(-0.153, 0.153), rnd_k.uniform(0.00005, 0.00017)
    y_ = rnd_k.uniform(-0.105, 0.102) if rnd_k.random() < 0.45 else rnd_k.uniform(-0.012, 0.102)
    na_tecla = abs(x) < 0.138 and -0.010 < y_ < 0.095
    po.append((x, y_, top + (0.00185 if na_tecla else 0.00045 if abs(x) < 0.061 and y_ < -0.025 else 0.0001), q))
specks("po", po, poeira, rig, 5)


def edge(name, w, d, radius, z, y0, parent, thick):
    """The bright cut that runs around milled aluminium."""
    pts = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(9):
            a = math.radians(a0 + k * 11.25)
            pts.append((cx * (w / 2 - radius) + radius * math.cos(a), y0 + cy * (d / 2 - radius) + radius * math.sin(a), z))
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = thick
    c.bevel_resolution = 3
    sp = c.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for q, x in zip(sp.points, pts):
        q.co = (*x, 1)
    sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, c)
    sc.collection.objects.link(o)
    c.materials.append(polido)
    o.parent = parent


edge("chanfro1", BW - 0.0016, BD - 0.0016, 0.0098, top - 0.00035, 0, rig, 0.00042)
edge("chanfro_pad", 0.1232, 0.0752, 0.0044, top - 0.00012, -0.0615, rig, 0.00022)
# Lid, turned around the hinge.
hinge = bpy.data.objects.new("dobradica", None)
sc.collection.objects.link(hinge)
hinge.parent = rig
hinge.location = (0, BD / 2 - 0.004, top + 0.001)
hinge.rotation_euler = (math.pi / 2 - (OPEN - math.pi / 2) * 1, 0, 0)
hinge.rotation_euler = (math.radians(180) - OPEN, 0, 0)
LH = SH + 0.018
slab("tampa", BW, LH, 0.0044, 0.0105, 0.0013, (0, LH / 2, -0.0024), alu, hinge)
slab("borracha", BW - 0.0022, LH - 0.0022, 0.0012, 0.0096, 0.0005, (0, LH / 2, -0.0002), borracha, hinge)
slab("moldura", BW - 0.0050, LH - 0.0050, 0.0007, 0.0084, 0.0002, (0, LH / 2, 0.0001), vidro, hinge)
edge("chanfro2", BW - 0.0014, LH - 0.0014, 0.0098, -0.0006, LH / 2, hinge, 0.0004)
bpy.ops.mesh.primitive_cylinder_add(radius=0.0017, depth=0.0003, vertices=40)
webcam = bpy.context.object
webcam.location = (0, 0.0115 + SH + 0.0028, 0.0005)
webcam.parent = hinge
webcam.data.materials.append(lente)
cyl = box("eixo", (0.25, 0.008, 0.007), (0, 0.0, -0.002), vidro, 0.003, hinge)

sy0 = 0.0115
TX, TY = 4, 3
tiles = []
for j in range(TY):
    for i in range(TX):
        m, e = emit(f"tela{j}{i}")
        not_in_table(m, e)
        bpy.ops.mesh.primitive_plane_add(size=1)
        o = bpy.context.object
        o.scale = (SW / TX, SH / TY, 1)
        o.location = (-SW / 2 + SW * (i + 0.5) / TX, sy0 + SH - SH * (j + 0.5) / TY, 0.0006)
        o.parent = hinge
        o.data.materials.append(m)
        o.visible_camera = False
        tiles.append((o, e))

# The same screen, coloured by its own coordinates.
m = bpy.data.materials.new("uv")
m.use_nodes = True
n = m.node_tree
n.nodes.clear()
tc, sep, com = (n.nodes.new(k) for k in ("ShaderNodeTexCoord", "ShaderNodeSeparateXYZ", "ShaderNodeCombineXYZ"))
e, o_ = n.nodes.new("ShaderNodeEmission"), n.nodes.new("ShaderNodeOutputMaterial")
com.inputs[2].default_value = 1
n.links.new(tc.outputs["UV"], sep.inputs[0])
n.links.new(sep.outputs[0], com.inputs[0])
n.links.new(sep.outputs[1], com.inputs[1])
n.links.new(com.outputs[0], e.inputs[0])
n.links.new(e.outputs[0], o_.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=1)
uvp = bpy.context.object
uvp.scale = (SW, SH, 1)
uvp.location = (0, sy0 + SH / 2, 0.0007)
uvp.parent = hinge
uvp.data.materials.append(m)

rig.rotation_euler = (0, 0, math.radians(15))

cam = bpy.data.cameras.new("c")
co = bpy.data.objects.new("c", cam)
sc.collection.objects.link(co)
sc.camera = co
cam.sensor_fit = "HORIZONTAL"
cam.sensor_width = 36
cam.lens = 65
cam.shift_x = -0.066
cam.shift_y = 0.085
cam.dof.use_dof = True
cam.dof.focus_distance = 0.60
cam.dof.aperture_fstop = 15
co.location = (-0.010, -0.500, 0.128)
target = Vector((-0.012, 0.06, 0.046))
co.rotation_euler = (target - co.location).to_track_quat("-Z", "Y").to_euler()
co.rotation_euler.rotate_axis("Z", math.radians(-1.2))

r = sc.render


def shot(name, w, h, spp, denoise):
    r.resolution_x, r.resolution_y = int(w), int(h)
    sc.cycles.samples = spp
    sc.cycles.use_denoising = denoise
    sc.cycles.pixel_filter_type = "BLACKMAN_HARRIS" if denoise else "BOX"
    sc.cycles.filter_width = 1.5 if denoise else 0.01
    r.filepath = f"{OUT}/{name}.exr"
    bpy.ops.render.render(write_still=True)


sc.cycles.max_bounces = 4
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.03
sc.render.use_persistent_data = True
uvp.hide_render = True
for o, e in tiles:
    e.inputs[1].default_value = 0
WORLD.inputs[1].default_value = 0.014
LETRA.inputs[1].default_value = 0.22
sp.energy = 4.2
RIM.energy = 0.55
shot("quarto", W * SCALE, H * SCALE, SPP, True)

WORLD.inputs[1].default_value = 0
sp.energy = 0
RIM.energy = 0
LETRA.inputs[1].default_value = 0
for k, (o, e) in enumerate(tiles):
    if os.environ.get("RAPIDO"):  # look tests: the whole screen at once, in one file
        for _, x in tiles:
            x.inputs[1].default_value = 1
        shot("luz-00", W * SCALE, H * SCALE, SPP, True)
        break
    for _, x in tiles:
        x.inputs[1].default_value = 0
    e.inputs[1].default_value = 1
    shot(f"luz-{k:02d}", W * SCALE * 0.8, H * SCALE * 0.8, SPP, True)

cam.dof.use_dof = False
# UV: the table is a mirror and nothing else gives light.
for o, e in tiles:
    o.hide_render = True
uvp.hide_render = False
n = mesa.node_tree
g = n.nodes.new("ShaderNodeBsdfGlossy")
g.inputs["Roughness"].default_value = 0
g.inputs["Color"].default_value = (1, 1, 1, 1)
b_ = [x for x in n.nodes if x.type == "BUMP"][0]
b_.inputs["Strength"].default_value = 0.05
n.links.new(b_.outputs[0], g.inputs["Normal"])
n.links.new(g.outputs[0], n.nodes["Material Output"].inputs[0])
preto, _ = emit("preto")
for ob in bpy.data.objects:
    if ob.type in ("MESH", "FONT", "CURVE") and ob not in (table, uvp):
        ob.data.materials.clear()
        ob.data.materials.append(preto)
r.image_settings.color_depth = "32"
shot("uv", W * 2 * SCALE, H * 2 * SCALE, 1, False)
