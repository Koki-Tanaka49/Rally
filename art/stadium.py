"""会場を Cycles でレンダリングし、背景・環境光・ライトマップを書き出す。

  python art/stadium.py <idle|cheer1|cheer2|env|court|table> [出力先] [解像度の倍率] [サンプル数]

座標は「ゲームの (x, y, z) → Blender の (x, -z, y)」。1単位は約0.75m。
"""
import json
import math
import pickle
import random
import re
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

here = Path(__file__).parent
job = sys.argv[1]
out = Path(sys.argv[2]) if len(sys.argv) > 2 else here / 'render'
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 96
out.mkdir(exist_ok=True)
layout = json.loads((here / 'layout.json').read_text())

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
G = lambda x, y, z: Vector((x, -z, y))


# ---- 材質 -----------------------------------------------------------------
def material(name, color=(0.5,) * 3, rough=0.6, metal=0.0, glow=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*glow, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def varied(name, stops, rough):
    """インスタンスごとに色を選ぶ。stops は (割合, 色) の列。"""
    m = material(name, rough=rough)
    t = m.node_tree
    info = t.nodes.new('ShaderNodeObjectInfo')
    ramp = t.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    seed = t.nodes.new('ShaderNodeMath')
    seed.operation = 'FRACT'
    spread = t.nodes.new('ShaderNodeMath')
    spread.operation = 'MULTIPLY'
    spread.inputs[1].default_value = {'shirt': 1.0, 'skin': 7.31, 'hair': 13.7, 'pants': 23.9}.get(name, 1)
    t.links.new(info.outputs['Random'], spread.inputs[0])
    t.links.new(spread.outputs[0], seed.inputs[0])
    t.links.new(seed.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    while len(e) < len(stops):
        e.new(1)
    at = 0
    for el, (w, c) in zip(e, stops):
        el.position, el.color = at, (*c, 1)
        at += w
    t.links.new(ramp.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    return m


crowd = {
    'shirt': varied('shirt', [(.13, (.016, .018, .024)), (.10, (.55, .55, .54)), (.09, (.02, .045, .13)), (.08, (.16, .17, .19)), (.07, (.36, .02, .025)),
                              (.08, (.05, .06, .075)), (.06, (.42, .38, .30)), (.06, (.03, .13, .26)), (.05, (.10, .05, .03)), (.06, (.62, .62, .63)),
                              (.05, (.20, .03, .06)), (.05, (.05, .12, .09)), (.04, (.55, .28, .04)), (.04, (.24, .28, .34)), (.04, (.11, .07, .16))], .85),
    'skin': varied('skin', [(.42, (.52, .31, .21)), (.26, (.43, .24, .15)), (.14, (.60, .38, .28)), (.10, (.22, .11, .065)), (.08, (.10, .05, .03))], .55),
    'hair': varied('hair', [(.55, (.010, .008, .007)), (.2, (.025, .014, .009)), (.12, (.07, .035, .016)), (.06, (.25, .24, .23)), (.07, (.18, .10, .045))], .5),
    'pants': varied('pants', [(.4, (.018, .022, .035)), (.3, (.012, .012, .014)), (.15, (.05, .07, .12)), (.15, (.16, .14, .11))], .9),
    'shoes': material('shoes', (.12, .12, .12)),
}
concrete = material('concrete', (.055, .058, .066), .75)
seatmat = material('seat', (.012, .022, .050), .45)
steel = material('steel', (.10, .105, .115), .45, .8)
black = material('black', (.010, .011, .013), .7)
wall = material('wall', (.020, .024, .034), .8)
outer = material('outer', (.028, .031, .038), .38)


def obj(name, me, mat=None, hide=()):
    o = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    scene.collection.objects.link(o)
    for ray in hide:
        setattr(o, 'visible_' + ray, False)
    return o


def boxes(name, items, mat, hide=()):
    """items: 中心, 半寸, Y軸まわりの向き（すべてゲーム座標）。1つのメッシュにまとめる。"""
    v, f = [], []
    corners = [(a, b, c) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    for c, h, yaw in items:
        s, k = math.sin(yaw), math.cos(yaw)
        at = len(v)
        for a, b, d in corners:
            x, y, z = a * h[0], b * h[1], d * h[2]
            v.append(G(c[0] + x * k + z * s, c[1] + y, c[2] - x * s + z * k))
        f += [[at + i for i in q] for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.update()
    return obj(name, me, mat, hide)


def quad(name, center, u, v, mat, hide=()):
    """中心と2本の半辺ベクトル。UV は u が右、v が上。"""
    c, u, v = (np.array(a, float) for a in (center, u, v))
    me = bpy.data.meshes.new(name)
    me.from_pydata([G(*(c + a * u + b * v)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='uv')
    for i, p in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = p
    return obj(name, me, mat, hide)


# ---- 客席。コートを囲む U 字の線から外側へ段を重ねる ----------------------------
front, side, corner, back = (layout['stand'][k] for k in ('front', 'side', 'corner', 'back'))
quarter = math.pi / 2


def rail(d):
    """外側へ d ずらした U 字線を、弧長 → (x, z, 向き) で返す。"""
    r = corner + d
    a, b = back + front - corner, side - corner
    arcs = r * quarter
    total = 2 * a + 2 * arcs + 2 * b

    def at(s):
        if s < a:
            return -(side + d), back - s, quarter
        s -= a
        if s < arcs:
            t = s / r
            return -b - r * math.cos(t), -(front - corner) - r * math.sin(t), quarter - t
        s -= arcs
        if s < 2 * b:
            return -b + s, -(front + d), 0
        s -= 2 * b
        if s < arcs:
            t = s / r
            return b + r * math.sin(t), -(front - corner) - r * math.cos(t), -t
        s -= arcs
        return side + d, -(front - corner) + s, -quarter
    return total, at


def sweep(name, profile, mat, hide=()):
    """[外側への距離, 高さ] の折れ線を U 字に沿って押し出す。"""
    v, f = [], []
    n = 96
    for d, y in profile:
        total, at = rail(d)
        for i in range(n + 1):
            x, z, _ = at(total * i / n)
            v.append(G(x, y, z))
    for j in range(len(profile) - 1):
        for i in range(n):
            a = j * (n + 1) + i
            f.append((a, a + 1, a + n + 2, a + n + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    return obj(name, me, mat, hide)


people = pickle.loads((here / 'crowd.pkl').read_bytes())
bodies = {}
for key, slots in people.items():
    v, f, slot_of = [], [], []
    for i, (slot, p, t, n) in enumerate(slots):
        f += (t + len(v)).tolist()
        slot_of += [i] * len(t)
        v += [G(*q) for q in p]
    me = bpy.data.meshes.new('person')
    me.from_pydata(v, [], f)
    me.polygons.foreach_set('use_smooth', [True] * len(f))
    for slot, *_ in slots:
        me.materials.append(crowd[slot])
    me.polygons.foreach_set('material_index', slot_of)
    bodies[key] = me

rng = random.Random(7)
keyart = job in ('title', 'versus')
phase = {'cheer1': 1, 'cheer2': 2, 'title': 1, 'versus': 1}.get(job, 0)
seats, steps, rails_ = [], [], []
fans = 0
for tier in layout['tiers']:
    profile = []
    for row in range(tier['rows']):
        d, y = tier['d'] + row * tier['pitch'], tier['y'] + row * tier['rise']
        profile += [[d - tier['pitch'] / 2, y], [d + tier['pitch'] / 2, y]]
        total, at = rail(d)
        pitch = 0.78
        count = int(total / pitch)
        for i in range(count):
            s = (i + 0.5) * total / count
            x, z, yaw = at(s)
            r = [rng.random() for _ in range(8)]
            # 通路
            if abs((s - total / 2 + 60.0) % 12.0 - 6.0) > 5.45:
                continue
            seats.append(((x - math.sin(yaw) * 0.17, y + 0.62, z - math.cos(yaw) * 0.17), (0.31, 0.36, 0.05), yaw))
            seats.append(((x + math.sin(yaw) * 0.12, y + 0.56, z + math.cos(yaw) * 0.12), (0.31, 0.04, 0.27), yaw))
            if r[0] < tier['empty']:
                continue
            build = int(r[1] * 4)
            if phase == 0:
                pose = 'sit' if r[2] < .55 else 'lean' if r[2] < .9 else 'clap'
            else:
                q = (r[2] * 7.7 + (phase - 1) * 0.37) % 1
                pose = 'clap' if q < .22 else 'arms' if q < .42 else 'stand' if q < .64 else 'wave' if q < .80 else 'fist'
            o = bpy.data.objects.new('fan', bodies[build, pose])
            size = 0.93 + 0.13 * r[3]
            jitter = (r[4] - .5) * 0.10
            wobble = 0 if phase == 0 else (r[6] - .5) * 0.10 * (1 if phase == 1 else -1)
            o.matrix_world = (Matrix.Translation(G(x + jitter * math.cos(yaw), y + 0.62 + wobble, z - jitter * math.sin(yaw)))
                              @ Matrix.Rotation(yaw * 0.86 + (r[5] - .5) * 0.5, 4, 'Z') @ Matrix.Diagonal((size, size, size, 1)))
            scene.collection.objects.link(o)
            fans += 1
    top = profile[-1]
    sweep('tier', [[profile[0][0] - 0.24, tier['base']], [profile[0][0] - 0.24, tier['y']]] + profile + [[top[0], top[1] + tier['wall']]], concrete)
    # 最前列の腰壁と手すり
    d0 = profile[0][0] - 0.24
    sweep('parapet', [[d0, tier['base']], [d0 - 0.12, tier['base']], [d0 - 0.12, tier['y'] + 0.56], [d0, tier['y'] + 0.56], [d0, tier['y']]], wall)
    sweep('rail', [[d0 - 0.06, tier['y'] + 0.98], [d0 - 0.09, tier['y'] + 1.01], [d0 - 0.06, tier['y'] + 1.04], [d0 - 0.03, tier['y'] + 1.01], [d0 - 0.06, tier['y'] + 0.98]], steel)
# 腰壁の上端に細い光の線を通す。
d0 = layout['tiers'][0]['d'] - layout['tiers'][0]['pitch'] / 2 - 0.37
sweep('line', [[d0, layout['tiers'][0]['y'] + 0.44], [d0, layout['tiers'][0]['y'] + 0.48]], material('line', (0, 0, 0), glow=(.16, .42, 1), strength=2.2))
boxes('seats', seats, seatmat)
print('fans', fans, flush=True)

lower, upper_ = layout['tiers']
# 上下の客席を分ける電光の帯。文字は暗い帯の上で流れる。
ribbon_d = upper_['d'] - upper_['pitch'] / 2 - 0.40


def screen_material(name, image, strength):
    m = material(name, (0, 0, 0), .4)
    t = m.node_tree
    tex = t.nodes.new('ShaderNodeTexImage')
    tex.image = image
    b = t.nodes['Principled BSDF']
    t.links.new(tex.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = strength
    return m


GAME = re.search(r"gameName = '([^']+)'", (here.parent / 'public/name.js').read_text())[1]


def picture(name, w, h, paint):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new('RGB', (w, h))
    paint(im, ImageDraw.Draw(im), lambda s: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf', s))
    path = out / (name + '.png')
    im.save(path)
    return bpy.data.images.load(str(path))


def wordmark(im, d, font, x, y, size, color, room, slant=0.2):
    """名前を中央に書き、書いた幅を返す。room に収まらないときは小さくする。"""
    from PIL import Image, ImageDraw
    size = int(size * min(1, room / d.textlength(GAME, font=font(size))))
    f = font(size)
    width = d.textlength(GAME, font=f)
    layer = Image.new('L', (int(width) + size, int(size * 1.4)))
    ImageDraw.Draw(layer).text((size * 0.4, size * 0.05), GAME, font=f, fill=255)
    layer = layer.transform(layer.size, Image.AFFINE, (1, slant, -slant * size * 0.7, 0, 1, 0), Image.BICUBIC)
    im.paste(color, (int(x - layer.width / 2), int(y - size * 0.62)), layer)
    return width


def board(im, d, font):
    w, h = im.size
    for y in range(h):
        d.line([(0, y), (w, y)], fill=(4, int(16 + 26 * y / h), int(52 + 66 * y / h)))
    for i in range(-8, 24):
        x = i * w / 16
        d.polygon([(x, 0), (x + 26, 0), (x + 26 - h * 0.5, h), (x - h * 0.5, h)], fill=(6, 36, 92))
    width = wordmark(im, d, font, w * 0.47, h * 0.5, int(h * 0.50), (232, 242, 255), w * 0.78)
    r = width * 0.065
    dot = w * 0.47 + width / 2 + r * 0.2
    d.ellipse((dot, h * 0.5 + width * 0.07 - r, dot + r, h * 0.5 + width * 0.07), fill=(255, 132, 24))


def ribbon(im, d, font):
    w, h = im.size
    d.rectangle((0, 0, w, h), fill=(3, 14, 44))
    for i in range(8):
        x = (i + 0.5) * w / 8
        wordmark(im, d, font, x, h * 0.5, int(h * 0.62), (150, 200, 255), w / 8 - 150)
        for j in range(4):
            d.rectangle((x + w / 16 - 40 + j * 22, h * .25, x + w / 16 - 28 + j * 22, h * .75), fill=(255, 120, 26) if j < 1 else (30, 96, 200))


def fence_picture(im, d, font):
    w, h = im.size
    for y in range(h):
        d.line([(0, y), (w, y)], fill=(4, int(16 + 34 * y / h), int(58 + 84 * y / h)))
    for i in range(4):
        x = (i + .5) * w / 4
        for s in (-1, 1):
            for j in range(9):
                at = x + s * (w / 8 - 12 - j * 21)
                d.polygon([(at + h * .17, 0), (at + h * .17 + 4 + j, 0), (at - h * .17 + 4 + j, h), (at - h * .17, h)], fill=(15, 87, 216))
            at = x + s * (w / 8 - 215)
            d.polygon([(at + h * .17, 0), (at + h * .17 + 12, 0), (at - h * .17 + 12, h), (at - h * .17, h)], fill=(255, 122, 28))
        dot = x + wordmark(im, d, font, x, h * .5, int(h * .72), (238, 245, 255), 470) / 2
        d.ellipse((dot, h * .62, dot + 22, h * .62 + 22), fill=(255, 138, 42))


big = screen_material('screen', picture('screen', 1600, 720, board), 1.5)
quad('screen', (0, 12.3, -24.0), (4.9, 0, 0), (0, 2.05, 0), big)
boxes('screen-frame', [((0, 12.3, -24.22), (5.05, 2.2, 0.18), 0)], black)
belt = screen_material('belt', picture('belt', 4096, 96, ribbon), 1.1)
total, at = rail(ribbon_d)
me = bpy.data.meshes.new('ribbon')
n = 160
pts, faces = [], []
for i in range(n + 1):
    x, z, _ = at(total * i / n)
    pts += [G(x, upper_['base'] + 0.18, z), G(x, upper_['base'] + 0.86, z)]
for i in range(n):
    faces.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
me.from_pydata(pts, [], faces)
uv = me.uv_layers.new(name='uv')
for i in range(n):
    for j, (a, b) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i * 4 + j].uv = ((i + a) / n * 3, b)
obj('ribbon', me, belt)

# ---- 天井のトラスと灯体 ------------------------------------------------------
truss, lenses = [], []
for z in (-26, -20, -14, -8, -2, 4):
    for i in range(-19, 20):
        x = i * 1.5
        truss += [((x, 17.4, z), (0.75, .05, .05), 0), ((x, 16.6, z), (0.75, .05, .05), 0), ((x, 17.0, z), (.035, .4, .035), 0)]
boxes('truss', truss, steel)
quad('roof', (0, 20.5, -8), (44, 0, 0), (0, 0, -40), black)
spot = material('spot', (0, 0, 0), glow=(.80, .90, 1.0), strength=70)
warm = material('warm', (0, 0, 0), glow=(1.0, .80, .56), strength=16)
cans = []
for z, y, xs in ((-20.0, 13.9, range(-7, 8)), (-25.0, 14.4, range(-6, 7))):
    for i in xs:
        x = i * 2.35
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.15, segments=16, ring_count=8, location=G(x, y, z + 0.32))
        bpy.context.object.data.materials.append(spot)
        cans.append(((x, y + 0.02, z), (.22, .24, .28), 0))
        cans.append(((x, y + 0.52, z), (.05, .35, .05), 0))
    cans.append(((0, y + 0.9, z), (19, .06, .06), 0))
boxes('cans', cans, black)
# 通路の足元灯と、上段の壁を舐める電球色の間接照明
sweep('cove', [[lower['d'] + lower['rows'] * lower['pitch'] - 0.2, lower['y'] + lower['rows'] * lower['rise'] + 1.4], [lower['d'] + lower['rows'] * lower['pitch'] - 0.2, lower['y'] + lower['rows'] * lower['rise'] + 1.47]], warm)

# 競技エリアの真上に並ぶ大きな面光源。選手と台のつやはほぼこれで決まる。
court = layout['court']
if job != 'none':
    soft = material('soft', (0, 0, 0), glow=(1.0, .975, .94), strength=layout['soft'] * (layout['envSoft'] if job == 'env' else layout['posterSoft'] if keyart else 1))
    grids = []
    for z in (-5.2, -2.6, 0, 2.6, 5.2):
        for x in (-3.0, 0, 3.0):
            quad('soft', (x, 9.6, z), (1.05, 0, 0), (0, 0, 0.62), soft)
    quad('softwall', (0, 9.75, 0), (5.2, 0, 0), (0, 0, 7), black)


def area(at_, to, size, power, color):
    l = bpy.data.lights.new('area', 'AREA')
    l.shape, l.size, l.size_y = 'RECTANGLE', *size
    l.energy, l.color = power, color
    o = bpy.data.objects.new('area', l)
    o.location = G(*at_)
    o.rotation_euler = (G(*to) - G(*at_)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = o.visible_glossy = False
    scene.collection.objects.link(o)


# 客席: 正面からの寒色、背後からの輪郭光、左右のチームカラー
house = layout['posterHouse'] if keyart else layout['house']
area((0, 15, -3), (0, 4, -24), (22, 4), 2600 * house, (.62, .78, 1))
area((-20, 15, 2), (-22, 3, -8), (12, 4), 900 * house, (.35, .60, 1))
area((20, 15, 2), (22, 3, -8), (12, 4), 900 * house, (1, .42, .40))
area((0, 17, -30), (0, 3, -18), (30, 2), 2600 * house, (.55, .72, 1))
area((-24, 16, -24), (-10, 3, -14), (10, 2), 1100 * house, (.40, .62, 1))
area((24, 16, -24), (10, 3, -14), (10, 2), 1100 * house, (1, .52, .42))

world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.010, .016, .030, 1)

# ---- コート -----------------------------------------------------------------
direct = job in ('court', 'table')
x0, z0, z1 = court['x'], court['far'], court['near']
hide_near = ('camera',) if job in ('idle', 'cheer1', 'cheer2') else ()
red = material('red', layout['mat'], .5)
floor = quad('floor', (0, 0, (z0 + z1) / 2), (x0, 0, 0), (0, 0, -(z1 - z0) / 2), red, hide_near)
quad('outer', (0, -0.012, -10), (60, 0, 0), (0, 0, -50), outer)
led = material('led', (0.01,) * 3, .4, glow=(.09, .25, .72), strength=layout['led'])
if keyart:
    led = screen_material('fence', picture('fence', 4096, 128, fence_picture), 1.2)
h = court['height']
fence = [((0, h / 2, z0), (x0 + .05, h / 2, .05), 0)] + [((s * x0, h / 2, (z0 + z1) / 2), (.05, h / 2, (z1 - z0) / 2), 0) for s in (-1, 1)]
boxes('fence', fence, black, hide_near)
quad('led', (0, h * .53, z0 + .056), (x0 - .1, 0, 0), (0, h * .40, 0), led, hide_near)
for s in (-1, 1):
    quad('led', (s * (x0 - .056), h * .53, (z0 + z1) / 2), (0, 0, s * (z1 - z0) / 2), (0, h * .40, 0), led, hide_near)

blue = material('top', layout['top'], .45)
top = quad('top', (0, 1.021, 0), (1.6, 0, 0), (0, 0, -2.5), blue, hide_near)
boxes('slab', [((0, .985, 0), (1.6, .034, 2.5), 0)], blue, hide_near)
parts = pickle.loads((here / 'cache.pkl').read_bytes())
for name in ('tableRim', 'tableLegs', 'tablePosts'):
    p = parts[name]
    me = bpy.data.meshes.new(name)
    me.from_pydata([G(*q) for q in p['position']], [], p['index'].tolist())
    obj(name, me, black, hide_near)
# ネットは半分ほど光を通す。
veil = material('veil', (.02, .02, .02), .8)
veil.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .42
quad('net', (0, 1.2, 0), (1.70, 0, 0), (0, .17, 0), veil, hide_near)
quad('tape', (0, 1.38, .0), (1.70, 0, 0), (0, .014, 0), material('tape', (.8,) * 3), hide_near)


if keyart:
    paint = material('paint', (.75, .77, .76), .4)
    for x in (-1.582, 1.582):
        quad('line', (x, 1.0222, 0), (.018, 0, 0), (0, 0, -2.5), paint)
    quad('line', (0, 1.0222, 0), (.0055, 0, 0), (0, 0, -2.5), paint)
    for z in (-2.482, 2.482):
        quad('line', (0, 1.0222, z), (1.6, 0, 0), (0, 0, -.018), paint)
    for o in scene.objects:
        if o.name.startswith('screen'):
            o.hide_render = True

# ---- 出力。明るさは gamma 乗根で 8bit に収め、シェーダー側で range*c^gamma に戻す ----------
def save(image_or_pixels, name, size, limit, gamma, quality, flip=True):
    from PIL import Image
    w, h_ = size
    px = np.empty(w * h_ * 4, 'f')
    image_or_pixels.pixels.foreach_get(px)
    px = px.reshape(h_, w, 4)[::-1, :, :3]
    np.save(out / (name + '.npy'), px.astype(np.float16))
    code = np.clip(px / limit, 0, 1) ** (1 / gamma)
    noise = np.random.default_rng(1).random(code.shape, 'f') - .5
    Image.fromarray(np.clip(np.round(code * 255 + noise * 0.8), 0, 255).astype('u1')).save(out / (name + '.webp'), quality=quality, method=6)
    print(name, w, h_, 'mean', px.mean((0, 1)).round(3), 'p50', np.median(px, (0, 1)).round(3), 'max', px.max().round(2), (out / (name + '.webp')).stat().st_size)


scene.render.engine = 'CYCLES'
c = scene.cycles
c.samples = samples
c.use_denoising = True
c.max_bounces = 4
c.diffuse_bounces = 3
c.glossy_bounces = 2
c.sample_clamp_indirect = 4
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.02
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format = 'OPEN_EXR'
scene.render.image_settings.color_mode = 'RGB'

if keyart:
    import keyart as poster
    poster.render(job, out, scale, samples, area, material, quad, G)
elif direct:
    c.use_denoising = False
    target, size = (floor, (640, 1024)) if job == 'court' else (top, (512, 800))
    size = tuple(int(a * scale) for a in size)
    image = bpy.data.images.new('bake', *size, float_buffer=True)
    mat = target.data.materials[0].copy()
    target.data.materials[0] = mat
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.nodes.active = node
    bpy.context.view_layer.objects.active = target
    target.select_set(True)
    scene.render.bake.use_pass_color = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=2)
    from scipy.ndimage import gaussian_filter
    px = np.array(image.pixels[:], 'f').reshape(size[1], size[0], 4)
    px = gaussian_filter(px, (1.3, 1.3, 0), mode='nearest')
    image.pixels.foreach_set(px.ravel())
    save(image, 'light-' + job, size, 4, 2.2, 92)
else:
    cam = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(o)
    scene.camera = o
    if job == 'env':
        cam.type = 'PANO'
        cam.panorama_type = 'EQUIRECTANGULAR'
        o.location = G(0, 1.7, 0)
        o.rotation_euler = (math.pi / 2, 0, 0)
        size = (1024, 512)
        for x in scene.objects:
            if x.name.startswith(('net', 'tape', 'table', 'top', 'slab')):
                x.hide_render = True
    else:
        view = layout['view']
        size = (view['width'], view['height'])
        o.location = G(*view['eye'])
        o.rotation_euler = (math.pi / 2, 0, 0)
        cam.sensor_width = 36
        cam.lens = 18 / view['half']
        # 高さ方向は水平線を基準に、低い側 low から高い側 high まで（いずれも正接）。
        cam.shift_y = (view['high'] + view['low']) / 2 / (2 * view['half'])
        cam.dof.use_dof = True
        cam.dof.focus_distance = view['eye'][2]
        cam.dof.aperture_fstop = cam.lens / 1000 / view['aperture']
    size = tuple(int(a * scale) for a in size)
    scene.render.resolution_x, scene.render.resolution_y = size
    path = out / (job + '.exr')
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = 'Non-Color'
    save(image, job, size, *((64, 4, 90) if job == 'env' else (16, 3, layout['quality'])))
