"""森の草木と地面を組み立てる。葉も落ち葉も1枚ずつの形で、写真や外部の素材は使わない。

長さの単位はゲームと同じ（1 が約 0.75m）。
"""
import math
import random

import numpy as np

from nature_sets import G, Shade


def unit(v):
    return v / max(1e-9, np.linalg.norm(v))


def around(axis, angle, v):
    axis = unit(axis)
    return v * math.cos(angle) + np.cross(axis, v) * math.sin(angle) + axis * axis.dot(v) * (1 - math.cos(angle))


class Heap:
    """頂点と面をためて、最後に1つのメッシュにする。座標は Blender の向き（z が上）。"""

    def __init__(self):
        self.v, self.f, self.t = [], [], []

    def add(self, vertices, faces, tone=0.0):
        at = len(self.v)
        self.v += [tuple(p) for p in vertices]
        self.f += [tuple(at + i for i in q) for q in faces]
        self.t += [tone] * len(vertices)

    def mesh(self, bpy, name, material, smooth=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.polygons.foreach_set('use_smooth', [smooth] * len(self.f))
        layer = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
        t = np.array(self.t, 'f')
        layer.data.foreach_set('color', np.stack([t, t, t, np.ones_like(t)], -1).ravel())
        for m in material if isinstance(material, list) else [material]:
            me.materials.append(m)
        return me


def leaf(heap, base, along, face, length, width, fold=.25, droop=.3, tone=0.0, parts=5, wave=0.0):
    """中央の葉脈で折れ、先へ向かって垂れる葉。"""
    along, face = unit(along), unit(face)
    side = unit(np.cross(along, face))
    face = np.cross(side, along)
    points, faces = [], []
    p, d = np.array(base, float), along
    for i in range(parts + 1):
        t = i / parts
        w = width * .5 * math.sin(math.pi * min(1, t ** .78 * .97 + .015)) ** .82
        lift = fold * w + wave * width * math.sin(i * 2.4 + tone * 9)
        up = np.cross(side, d)
        points += [p + side * w + up * lift, p, p - side * w + up * (fold * w - wave * width * math.sin(i * 1.9 + tone * 5))]
        d = unit(d - face * droop / parts)
        p = p + d * length / parts
    for i in range(parts):
        a = i * 3
        faces += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
    heap.add(points, faces, tone)


def tube(heap, points, radii, sides=8, tone=0.0):
    points = [np.array(p, float) for p in points]
    ring, faces = [], []
    ref = np.array([.31, .87, .12])
    for i, p in enumerate(points):
        d = unit(points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)])
        a = unit(np.cross(d, ref))
        b = np.cross(d, a)
        ring += [p + radii[i] * (math.cos(2 * math.pi * k / sides) * a + math.sin(2 * math.pi * k / sides) * b) for k in range(sides)]
    for i in range(len(points) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    heap.add(ring, faces, tone)


# ---- 材質 --------------------------------------------------------------------
def foliage(stage, title, dark, light, glow, rough=.42, dry=False):
    """光を透かす葉。裏から日が当たると明るい黄緑になる。"""
    s = Shade(stage, title)
    info = s.node('ObjectInfo').outputs['Random']
    vary = s.math('FRACT', s.math('ADD', s.math('MULTIPLY', info, 3.7), s.attribute('tone').outputs['Fac']))
    color = s.mix(dark, light, vary)
    blot = s.noise(s.place((1, 1, 1)), 34 if dry else 11, 4, .6)
    color = s.mix(color, s.ramp(blot, (.32, .62), (.62, 1.12)), .8 if dry else .45, 'MULTIPLY')
    s.finish(color)
    s.b.inputs['Roughness'].default_value = rough
    s.b.inputs['Specular IOR Level'].default_value = .35
    through = s.node('BsdfTranslucent')
    s.link(s.mix(color, glow, .55), through.inputs[0])
    add = s.node('MixShader')
    add.inputs[0].default_value = .22 if dry else .46
    s.link(s.b.outputs[0], add.inputs[1])
    s.link(through.outputs[0], add.inputs[2])
    s.link(add.outputs[0], s.t.nodes['Material Output'].inputs[0])
    return s.m


def bark(stage, title, pale, deep, moss, stretch, strength):
    s = Shade(stage, title)
    at = s.node('Mapping')
    at.inputs['Scale'].default_value = (1, 1, stretch)
    move = s.node('VectorMath', operation='ADD')
    place = s.node('CombineXYZ')
    s.link(s.math('MULTIPLY', s.node('ObjectInfo').outputs['Random'], 91), place.inputs[0])
    s.link(s.node('TexCoord').outputs['Object'], move.inputs[0])
    s.link(place.outputs[0], move.inputs[1])
    s.link(move.outputs[0], at.inputs[0])
    at = at.outputs[0]
    crack = s.node('TexVoronoi', feature='DISTANCE_TO_EDGE')
    crack.inputs['Scale'].default_value = 9
    warp = s.node('TexNoise')
    warp.inputs['Scale'].default_value = 5
    warp.inputs['Detail'].default_value = 5
    s.link(at, warp.inputs['Vector'])
    bend = s.node('VectorMath', operation='MULTIPLY_ADD')
    bend.inputs[1].default_value = (.32, .32, .32)
    s.link(warp.outputs['Color'], bend.inputs[0])
    s.link(at, bend.inputs[2])
    s.link(bend.outputs[0], crack.inputs['Vector'])
    ridge = s.ramp(crack.outputs['Distance'], (0, 0.), (.16, .75), (.5, 1.))
    fine = s.noise(at, 26, 8, .7)
    broad = s.noise(move.outputs[0], 1.7, 6, .62)
    height = s.math('ADD', s.math('MULTIPLY', ridge, .72), s.math('MULTIPLY', fine, .5))
    color = s.mix(deep, pale, s.math('MULTIPLY', ridge, s.math('ADD', fine, .35)))
    color = s.mix(color, s.ramp(broad, (.35, .72), (.65, 1.18)), 1, 'MULTIPLY')
    # 地衣と苔。苔は根元と、日の当たらない側に多い。
    spots = s.noise(move.outputs[0], 7, 7, .72)
    color = s.mix(color, (.30, .33, .27), s.math('MULTIPLY', s.ramp(spots, (.57, 0.), (.66, .55)), ridge))
    split = s.node('SeparateXYZ')
    s.link(s.node('NewGeometry').outputs['Position'], split.inputs[0])
    low = s.ramp(s.math('ADD', s.math('MULTIPLY', split.outputs[2], .30), s.math('MULTIPLY', broad, -.9)), (0, 1.), (.38, 0.))
    color = s.mix(color, s.mix(moss, tuple(1.9 * c for c in moss), fine), s.math('MULTIPLY', low, .85))
    s.finish(color, None, s.bump(height, 1.0, strength))
    s.b.inputs['Roughness'].default_value = .86
    return s.m


# ---- 草木の部品 -----------------------------------------------------------------
def spray(stage, material, rng, long=.95, count=15, size=.135):
    """平らに葉の並んだ小枝。広葉樹の枝先として使う。"""
    leaves, twig = Heap(), Heap()
    p, d = np.zeros(3), np.array([1., 0, .12])
    path = [p.copy()]
    for i in range(count):
        d = unit(d + np.array([0, rng.uniform(-.16, .16), rng.uniform(-.11, .05)]))
        p = p + d * long / count
        path.append(p.copy())
        grow = math.sin(math.pi * min(1, .25 + .8 * i / count)) * .55 + .5
        for s in ((-1, 1)[i % 2], (1, -1)[i % 2]) if i % 3 else ((-1, 1)[i % 2],):
            out = unit(d * rng.uniform(.5, .9) + np.array([0, s, rng.uniform(-.25, .2)]))
            leaf(leaves, p + out * .02, out, np.array([rng.uniform(-.35, .35), rng.uniform(-.35, .35), 1]),
                 size * grow * rng.uniform(.8, 1.2), size * .56 * grow, .22, rng.uniform(.1, .7), rng.random(), 5)
    leaf(leaves, p, d, np.array([0, 0, 1.]), size, size * .55, tone=rng.random())
    tube(twig, path, np.linspace(.009, .003, len(path)), 4)
    a = leaves.mesh(stage.bpy, 'spray', material)
    b = twig.mesh(stage.bpy, 'twig', stage.twigs)
    return a, b


def fern(stage, material, rng):
    heap = Heap()
    fronds = rng.randint(9, 13)
    for k in range(fronds):
        a = 2 * math.pi * k / fronds + rng.uniform(-.3, .3)
        flat = np.array([math.cos(a), math.sin(a), 0])
        long = rng.uniform(.75, 1.15)
        climb = rng.uniform(.9, 1.35)
        p, d = np.array([0, 0, .02]), unit(flat + np.array([0, 0, climb]))
        side = np.cross(d, [0, 0, 1])
        side = unit(side)
        n = 30
        path = []
        for i in range(n):
            t = i / n
            path.append(p.copy())
            width = .27 * long * (math.sin(math.pi * min(1, .10 + t * .92)) ** .8) * (1.15 - .75 * t)
            up = np.cross(side, d)
            if t > .10:
                for s in (-1, 1):
                    out = unit(side * s + d * .42 + up * rng.uniform(-.1, .08))
                    # 羽片は、縁が細かく切れ込んで見えるよう小さな葉を連ねる。
                    m = max(2, int(width / .034))
                    for j in range(m):
                        u = (j + .4) / m
                        at = p + out * width * u - up * .10 * width * u * u
                        for q in (-1, 1):
                            leaf(heap, at, unit(out * .7 + d * q * .8), up, .036 * (1.25 - u) + .012, .017, .1, .2, k / fronds, 2)
            p = p + d * long / n
            d = unit(d - np.array([0, 0, 1.]) * (.030 + .065 * t))
        tube(heap, path, np.linspace(.008, .002, n), 4, .95)
    return heap.mesh(stage.bpy, 'fern', material)


def tuft(stage, material, rng, blades=26, tall=.30, spread=.10):
    heap = Heap()
    for _ in range(blades):
        a, r = rng.uniform(0, 7), spread * math.sqrt(rng.random())
        lean = rng.uniform(.05, .75)
        d = unit(np.array([math.cos(a) * lean, math.sin(a) * lean, 1]))
        face = np.array([math.cos(a), math.sin(a), -.2])
        leaf(heap, (r * math.cos(a), r * math.sin(a), -.01), d, -face, tall * rng.uniform(.45, 1.15), .012, .5, rng.uniform(.3, 1.5), rng.random(), 5)
    return heap.mesh(stage.bpy, 'tuft', material)


def fallen(stage, material, rng):
    heap = Heap()
    size = rng.uniform(.07, .125)
    leaf(heap, (-size / 2, 0, rng.uniform(.004, .014)), np.array([1, 0, rng.uniform(-.1, .3)]), np.array([rng.uniform(-.2, .2), rng.uniform(-.2, .2), 1]),
         size, size * rng.uniform(.5, .72), rng.uniform(-.3, .6), rng.uniform(-.8, 1.1), rng.random(), 7, rng.uniform(0, .10))
    return heap.mesh(stage.bpy, 'fallen', material)


def trunk(stage, material, rng, tall, thick, lean=.03, sides=48):
    """根元が張り出し、わずかに曲がった幹。"""
    heap = Heap()
    n = 60
    phase = [rng.uniform(0, 7) for _ in range(8)]
    x = y = 0
    dx, dy = rng.gauss(0, lean), rng.gauss(0, lean)
    ring, faces, middle = [], [], []
    roots = rng.randint(4, 6)
    for i in range(n + 1):
        t = (i / n) ** 1.7
        z = t * tall - .25
        x += dx * tall / n * .7 + .010 * math.sin(phase[0] + z * .7)
        y += dy * tall / n * .7 + .010 * math.sin(phase[1] + z * .6)
        r = thick * (1 - .62 * t ** .9)
        flare = math.exp(-max(0, z) * 2.6 / (thick * 3))
        middle.append((x, y, z, r))
        for k in range(sides):
            a = 2 * math.pi * k / sides
            q = r * (1 + .05 * math.sin(3 * a + phase[2] + z * .3) + .025 * math.sin(7 * a + phase[3] + z * .8)
                     + flare * (.30 + .42 * max(0, math.cos(roots * a / 1 + phase[4])) ** 2.2))
            ring.append((x + q * math.cos(a), y + q * math.sin(a), z))
    for i in range(n):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    heap.add(ring, faces)
    return heap.mesh(stage.bpy, 'trunk', material), middle


def limbs(stage, rng, middle, tall, first, count, reach):
    """幹から出る枝と、葉の付く位置を返す。"""
    heap, tips = Heap(), []

    def grow(p, d, long, thick, level):
        n = 9
        path, radii = [p.copy()], [thick]
        for i in range(n):
            d = unit(d + np.array([rng.gauss(0, .11), rng.gauss(0, .11), rng.gauss(.03, .07)]))
            p = p + d * long / n
            path.append(p.copy())
            radii.append(thick * (1 - .8 * (i + 1) / n))
            t = (i + 1) / n
            if level < 2 and i > 1 and rng.random() < .82:
                turn = around(np.array([0, 0, 1.]), rng.choice((-1, 1)) * rng.uniform(.5, 1.1), d)
                grow(p, unit(turn + np.array([0, 0, rng.uniform(-.1, .25)])), long * rng.uniform(.34, .52) * (1.25 - .5 * t), radii[-1] * .62, level + 1)
            if level and (level == 2 or i > 3):
                for _ in range(2 if level == 2 else 1):
                    tips.append((p.copy(), unit(around(np.array([0, 0, 1.]), rng.uniform(-1.2, 1.2), d)), rng.uniform(.75, 1.2)))
        tube(heap, path, radii, 7 if level < 2 else 4)
    for i in range(count):
        z = tall * (first + (1 - first) * (i + rng.random()) / count)
        x, y, _, r = min(middle, key=lambda m: abs(m[2] - z))
        a = i * 2.4 + rng.uniform(-.5, .5)
        up = rng.uniform(.05, .55)
        shrink = 1 - .55 * (z / tall - first) / (1 - first)
        grow(np.array([x, y, z]), unit(np.array([math.cos(a), math.sin(a), up])), reach * shrink * rng.uniform(.7, 1.1), r * .32, 0)
    return heap, tips
