"""3つのステージの足元。形はゲーム座標で組み、質感は手続きで作る。"""
import math
import random

import numpy as np


def G(x, y, z):
    return (x, -z, y)


class Shade:
    """材質のノードを短く書くための道具。"""

    def __init__(self, stage, title, rough=.6):
        self.m = stage.material(title, rough=rough)
        self.t = self.m.node_tree
        self.b = self.t.nodes['Principled BSDF']

    def node(self, kind, **options):
        n = self.t.nodes.new('ShaderNode' + kind)
        for key, value in options.items():
            setattr(n, key, value)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def attribute(self, title):
        return self.node('Attribute', attribute_name=title)

    def place(self, scale, source='Object'):
        at = self.node('TexCoord').outputs[source]
        n = self.node('Mapping')
        n.inputs['Scale'].default_value = scale
        self.link(at, n.inputs[0])
        return n.outputs[0]

    def noise(self, at, scale, detail=6, rough=.6, warp=0):
        n = self.node('TexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        n.inputs['Distortion'].default_value = warp
        self.link(at, n.inputs['Vector'])
        return n.outputs['Fac']

    def math(self, op, a, b=None, c=None):
        n = self.node('Math', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.link(v, n.inputs[i])
        return n.outputs[0]

    def ramp(self, value, *stops):
        n = self.node('ValToRGB')
        e = n.color_ramp.elements
        while len(e) < len(stops):
            e.new(1)
        for el, (at, c) in zip(e, stops):
            el.position = at
            el.color = (*(c if isinstance(c, tuple) else (c,) * 3), 1)
        self.link(value, n.inputs[0])
        return n.outputs[0]

    def mix(self, a, b, amount, mode='MIX'):
        n = self.node('Mix', data_type='RGBA', blend_type=mode)
        for i, v in ((0, amount), (6, a), (7, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            elif isinstance(v, tuple):
                n.inputs[i].default_value = (*v, 1)
            else:
                self.link(v, n.inputs[i])
        return n.outputs[2]

    def bump(self, height, strength, distance, under=None):
        n = self.node('Bump')
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = distance
        self.link(height, n.inputs['Height'])
        if under:
            self.link(under, n.inputs['Normal'])
        return n.outputs[0]

    def finish(self, color=None, rough=None, normal=None):
        for value, socket in ((color, 'Base Color'), (rough, 'Roughness'), (normal, 'Normal')):
            if value:
                self.link(value, self.b.inputs[socket])
        return self.m


def slabs(stage, title, tiles, material, chamfer, thick=.12, tilt=.0, seed=3):
    """tiles は (x0, x1, z0, z1)。角を落とした板を並べ、1枚ごとの乱数を頂点色 tone に持たせる。"""
    rng = random.Random(seed)
    v, f, tone = [], [], []
    for x0, x1, z0, z1 in tiles:
        at = len(v)
        a, b = rng.random(), rng.random()
        dy = [rng.uniform(-tilt, tilt) for _ in range(4)]
        for inset, y in ((0, -thick), (0, -chamfer), (chamfer, 0)):
            for i, (x, z) in enumerate(((x0 + inset, z1 - inset), (x1 - inset, z1 - inset), (x1 - inset, z0 + inset), (x0 + inset, z0 + inset))):
                v.append(G(x, y + dy[i], z))
        for r in (0, 4):
            f += [(at + r + i, at + r + (i + 1) % 4, at + r + 4 + (i + 1) % 4, at + r + 4 + i) for i in range(4)]
        f.append((at + 8, at + 9, at + 10, at + 11))
        tone += [(a, b, 0, 1)] * 12
    o = stage.mesh(title, v, f, material)
    layer = o.data.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.array(tone, 'f').ravel())
    return o


def tone(s):
    n = s.node('SeparateColor')
    s.link(s.attribute('tone').outputs['Color'], n.inputs[0])
    return n.outputs[0], n.outputs[1]


def shifted(s, amount=37):
    """板ごとに模様の位置をずらした座標。"""
    a, b = tone(s)
    move = s.node('CombineXYZ')
    s.link(s.math('MULTIPLY', a, amount), move.inputs[0])
    s.link(s.math('MULTIPLY', b, amount), move.inputs[1])
    add = s.node('VectorMath', operation='ADD')
    s.link(s.node('TexCoord').outputs['Object'], add.inputs[0])
    s.link(move.outputs[0], add.inputs[1])
    return add.outputs[0]


# ---- 空: 雲海を見下ろす石のテラス ------------------------------------------------
def rail_parts(edge=4.84, far=-7.2, near=13.0, pitch=1.4):
    """ガラスの手すり。支柱と笠木の位置は public/nature.js と同じ。"""
    posts, bars = [], []
    for s in (-1, 1):
        for i in range(int((near - far) / pitch) + 1):
            posts.append(((s * (edge - .07), .5, far + .07 + i * pitch), (.012, .5, .035)))
        bars.append(((s * (edge - .07), 1.02, (near + far) / 2 + .035), (.035, .018, (near - far) / 2 - .035)))
    for i in range(1, 7):
        posts.append(((-edge + .07 + i * (2 * edge - .14) / 7, .5, far + .07), (.035, .5, .012)))
    bars.append(((0, 1.02, far + .07), (edge - .035, .018, .035)))
    return posts, bars


def sky(stage):
    s = Shade(stage, 'stone')
    at = shifted(s)
    one, two = tone(s)
    # 花こう岩。大きなむら、結晶の粒、雨だれの薄いしみを重ねる。
    cloud = s.noise(at, 1.1, 8, .62)
    grain = s.noise(at, 85, 3, .7)
    speck = s.node('TexVoronoi', feature='F1')
    speck.inputs['Scale'].default_value = 120
    s.link(at, speck.inputs['Vector'])
    split = s.node('SeparateColor')
    s.link(speck.outputs['Color'], split.inputs[0])
    color = s.ramp(cloud, (.28, (.205, .200, .196)), (.72, (.30, .292, .282)))
    color = s.mix(color, s.ramp(split.outputs[0], (.0, .30), (.16, .62), (.22, 1.0), (.86, 1.0), (.93, 1.55)), .55, 'MULTIPLY')
    color = s.mix(color, s.ramp(one, (0, (.80, .81, .84)), (.5, (1., 1., 1.)), (1, (1.13, 1.10, 1.05))), 1, 'MULTIPLY')
    stain = s.noise(s.place((.55, .55, .55)), 1, 9, .68, .6)
    color = s.mix(color, s.ramp(stain, (.40, .70), (.56, 1.0)), .7, 'MULTIPLY')
    rough = s.math('ADD', s.math('MULTIPLY', grain, .16), s.math('MULTIPLY', two, .10))
    rough = s.math('ADD', rough, s.math('MULTIPLY', stain, .30))
    s.finish(color, s.math('ADD', rough, .16), s.bump(grain, .10, .004, s.bump(cloud, .25, .010)))
    s.b.inputs['Specular IOR Level'].default_value = .5

    edge, far, near = 4.84, -7.2, 13.0
    gap, tiles = .006, []
    trim = .42
    columns = 8
    wide = (2 * edge - 2 * trim) / columns
    rows = np.arange(far + trim, near, wide * 1.0)
    for j, z in enumerate(rows):
        shift = 0
        for i in range(columns):
            x = -edge + trim + i * wide + shift
            tiles.append((x + gap, x + wide - gap, z + gap, z + wide - gap))
    # 縁を回る笠石
    for s_ in (-1, 1):
        for z in rows[::2]:
            a, b = sorted((s_ * edge, s_ * (edge - trim)))
            tiles.append((a + gap, b - gap, z + gap, z + 2 * wide - gap))
    for i in range(4):
        a = -edge + i * edge / 2
        tiles.append((a + gap, a + edge / 2 - gap, far + gap, far + trim - gap))
    slabs(stage, 'slabs', tiles, s.m, .005, tilt=.0006)
    joint = stage.material('joint', (.035, .033, .031), .95)
    stage.boxes('bed', [((0, -.09, (near + far) / 2), (edge - .01, .08, (near - far) / 2 - .01))], joint)
    steel = stage.material('steel', (.46, .46, .47), .28, 1)
    posts, bars = rail_parts()
    for o in (stage.boxes('posts', posts, steel), stage.boxes('bars', bars, steel)):
        o.visible_camera = False
    shoe = stage.material('shoe', (.02, .02, .022), .5, .6)
    stage.boxes('shoe', [((s_ * (edge - .07), .012, (near + far) / 2), (.05, .012, (near - far) / 2)) for s_ in (-1, 1)]
                + [((0, .012, far + .07), (edge - .02, .012, .05))], shoe)


# ---- 海: 沖に張り出した木のデッキ ------------------------------------------------
def timber(stage, title, pale, deep, bleach, along=(9, .55, 9)):
    """木目。導管の細い筋、年輪のうねり、日に焼けた白っぽさを重ねる。along は板の長手だけ粗くする倍率。"""
    s = Shade(stage, title)
    a, b = tone(s)
    at = s.node('Mapping')
    at.inputs['Scale'].default_value = along
    s.link(shifted(s, 53), at.inputs[0])
    at = at.outputs[0]
    ring = s.node('TexWave', wave_type='BANDS', bands_direction='X', wave_profile='SAW')
    ring.inputs['Scale'].default_value = .9
    ring.inputs['Distortion'].default_value = 7
    ring.inputs['Detail'].default_value = 4
    ring.inputs['Detail Scale'].default_value = .8
    s.link(at, ring.inputs['Vector'])
    ring = ring.outputs['Fac']
    fine = s.noise(at, 9, 8, .72, .4)
    broad = s.noise(at, .55, 5, .6, .8)
    color = s.mix(pale, deep, s.ramp(ring, (.15, 0.), (.85, .75)))
    color = s.mix(color, s.ramp(fine, (.30, (.42, .38, .34)), (.52, (1., 1., 1.)), (.8, (1.18, 1.16, 1.12))), .85, 'MULTIPLY')
    color = s.mix(color, bleach, s.ramp(broad, (.42, .10), (.68, .62)))
    color = s.mix(color, s.ramp(a, (0, (.70, .69, .68)), (.45, (.97, .96, .95)), (1, (1.22, 1.17, 1.10))), 1, 'MULTIPLY')
    rough = s.ramp(fine, (.3, .85), (.7, .56))
    height = s.math('ADD', s.math('MULTIPLY', fine, .7), s.math('MULTIPLY', ring, .3))
    s.finish(color, rough, s.bump(height, .55, .006))
    return s


def sea(stage):
    wood = timber(stage, 'teak', (.44, .31, .20), (.25, .160, .095), (.43, .385, .33))
    rng = random.Random(11)
    edge, far, near = 4.84, -7.2, 13.0
    wide, gap = .186, .0085
    joists = np.arange(far + .3, near, .8)
    tiles, screws = [], []
    count = round(2 * edge / wide)
    wide = 2 * edge / count
    for i in range(count):
        x0, x1 = -edge + i * wide + gap / 2, -edge + (i + 1) * wide - gap / 2
        z, first = far, True
        while z < near:
            # 継ぎ目は根太の上に来る。
            end = joists[min(len(joists) - 1, int(np.searchsorted(joists, z + rng.uniform(1.2 if first else 3.4, 5.2))))]
            if end <= z or near - end < 1:
                end = near
            tiles.append((x0, x1, z + .003, end - .003))
            z, first = end, False
        for j in joists:
            for x in (x0 + .036, x1 - .036):
                screws.append((x + rng.uniform(-.004, .004), j + rng.uniform(-.012, .012)))
    slabs(stage, 'planks', tiles, wood.m, .006, thick=.055, tilt=.0024, seed=5)
    dark = stage.material('joist', (.045, .034, .025), .9)
    stage.boxes('joists', [((0, -.16, z), (edge - .05, .10, .05)) for z in joists], dark)
    steel = stage.material('screw', (.20, .19, .18), .42, 1)
    v, f = [], []
    for x, z in screws:
        at = len(v)
        v += [G(x + .0085 * math.cos(k * math.pi / 4), .0012, z + .0085 * math.sin(k * math.pi / 4)) for k in range(8)]
        f.append([at + k for k in reversed(range(8))])
    o = stage.mesh('screws', v, f, steel)
    # 縁を締める太い角材と、係留の杭。杭の影だけをここで落とす。
    beam = timber(stage, 'beam', (.36, .26, .18), (.20, .135, .085), (.38, .34, .30))
    trim = [(s * edge - .11, s * edge + .11, far - .11, near) for s in (-1, 1)]
    slabs(stage, 'sides', trim, beam.m, .012, thick=.30, seed=8)
    cross = timber(stage, 'cross', (.36, .26, .18), (.20, .135, .085), (.38, .34, .30), (.55, 9, 9))
    slabs(stage, 'end', [(-edge + .115, edge - .115, far - .11, far + .11)], cross.m, .012, thick=.30, seed=9)
    hidden = []
    for x, z in piles():
        stage.bpy.ops.mesh.primitive_cylinder_add(radius=.142, depth=1.6, location=G(x, -.2, z), vertices=32)
        hidden.append(stage.bpy.context.object)
    for o in hidden:
        o.data.materials.append(dark)
        o.visible_camera = False


def piles(edge=4.84, far=-7.2):
    """杭の位置。public/nature.js と同じ。"""
    return [(s * (edge + .02), far + .02 + i * 3.4) for s in (-1, 1) for i in range(6)] + [(s * 1.62, far + .02) for s in (-1, 1)]


# ---- 森: 木漏れ日の差す開けた場所 -------------------------------------------------
def forest(stage):
    import bmesh  # noqa: F401  (bpy の後でないと読み込めない)
    from mathutils import Matrix, Vector

    import woods as W
    bpy = stage.bpy
    rng = random.Random(21)
    green = [W.foliage(stage, 'beech', (.045, .110, .020), (.105, .200, .035), (.34, .47, .06)),
             W.foliage(stage, 'maple', (.065, .130, .022), (.160, .240, .042), (.46, .52, .07))]
    ferny = W.foliage(stage, 'fern', (.040, .095, .022), (.090, .165, .034), (.28, .42, .06), .5)
    grassy = W.foliage(stage, 'grass', (.050, .090, .020), (.130, .180, .045), (.30, .42, .05), .5)
    dry = W.foliage(stage, 'litter', (.080, .040, .018), (.27, .155, .070), (.42, .20, .06), .62, True)
    barks = [W.bark(stage, 'bark-grey', (.150, .130, .105), (.034, .027, .020), (.030, .044, .010), .42, .05),
             W.bark(stage, 'bark-brown', (.150, .098, .062), (.028, .018, .012), (.030, .046, .010), .16, .07)]
    stage.twigs = barks[1]

    def store(name):
        c = bpy.data.collections.new(name)
        return c

    def put(collection, mesh, matrix):
        o = bpy.data.objects.new(mesh.name, mesh)
        o.matrix_world = matrix
        collection.objects.link(o)
        return o

    layers = {k: bpy.data.collections.new(k) for k in ('floor', 'near', 'mid', 'far', 'crown')}
    for c in layers.values():
        stage.scene.collection.children.link(c)
    stage.layers = layers

    def depth(x, z):
        away = math.hypot(x, z - 2)
        return 'near' if z > -12.6 and abs(x) < 11 else 'mid' if away < 27 else 'far'

    def plant(source, x, z, turn=None, size=1, y=0, tilt=0, layer=None):
        at = Matrix.Translation(Vector(G(x, y, z))) @ Matrix.Rotation(rng.uniform(0, 7) if turn is None else turn, 4, 'Z') \
            @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Scale(size, 4)
        if isinstance(source, bpy.types.Collection):
            o = bpy.data.objects.new(f'p{next(names)}', None)
            o.instance_type, o.instance_collection = 'COLLECTION', source
        else:
            o = bpy.data.objects.new(f'p{next(names)}', source)
        o.matrix_world = at
        layers[layer or depth(x, z)].objects.link(o)
        return o

    piles_, names = {}, iter(range(10 ** 9))

    def strew(source, x, z, turn=None, size=1, y=0, tilt=0, layer=None):
        """小さく数の多いものは、位置だけをためて後で1つのメッシュにまとめる。"""
        piles_.setdefault((layer or depth(x, z), source.name), (source, []))[1].append(
            (*G(x, y, z), rng.uniform(0, 7) if turn is None else turn, size, tilt, rng.random()))

    def settle():
        for (layer, name_), (source, spots_) in piles_.items():
            n_, k = len(source.vertices), len(spots_)
            v = np.empty(n_ * 3, 'f')
            source.vertices.foreach_get('co', v)
            v = v.reshape(1, n_, 3)
            tones = np.empty(n_ * 4, 'f')
            source.color_attributes['tone'].data.foreach_get('color', tones)
            corners = np.empty(len(source.loops), 'i')
            source.loops.foreach_get('vertex_index', corners)
            starts = np.empty(len(source.polygons), 'i')
            source.polygons.foreach_get('loop_start', starts)
            a = np.array(spots_, 'f')[:, None, :]
            c, s_ = np.cos(a[..., 5]), np.sin(a[..., 5])
            yy, zz = v[..., 1] * c - v[..., 2] * s_, v[..., 1] * s_ + v[..., 2] * c
            c, s_ = np.cos(a[..., 3]), np.sin(a[..., 3])
            q = np.stack([v[..., 0] * c - yy * s_, v[..., 0] * s_ + yy * c, zz], -1) * a[..., 4:5] + a[..., :3]
            me = bpy.data.meshes.new('strewn')
            me.vertices.add(n_ * k)
            me.vertices.foreach_set('co', q.astype('f').ravel())
            me.loops.add(len(corners) * k)
            me.loops.foreach_set('vertex_index', (corners[None] + np.arange(k)[:, None] * n_).ravel().astype('i'))
            me.polygons.add(len(starts) * k)
            me.polygons.foreach_set('loop_start', (starts[None] + np.arange(k)[:, None] * len(corners)).ravel().astype('i'))
            me.update(calc_edges=True)
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            t = (tones.reshape(1, n_, 4)[..., :1] + a[..., 6:7]) % 1
            layer_ = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT')
            layer_.data.foreach_set('color', np.concatenate([t, t, t, np.ones_like(t)], -1).astype('f').ravel())
            me.materials.append(source.materials[0])
            layers[layer].objects.link(bpy.data.objects.new(f'strewn{next(names)}', me))

    # --- 地面。競技する所は踏み固められて平ら、外側は根や落ち葉でうねる ---
    def rise(x, z):
        out = max(0, abs(x) - 5.0, -6.6 - z, z - 11)
        soft = min(1, out / 3) ** 1.5
        wave = .30 * math.sin(x * .31 + 1.3) * math.cos(z * .27) + .13 * math.sin(x * .83 + z * .7) + .06 * math.sin(z * 1.9 - x * 1.3)
        return soft * (wave + .05 * out ** .8)
    xs = np.concatenate([np.linspace(-60, -13, 40), np.linspace(-12.5, 12.5, 260), np.linspace(13, 60, 40)])
    zs = np.concatenate([np.linspace(-75, -17, 50), np.linspace(-16.5, 14, 300), np.linspace(15, 40, 20)])
    v = [G(x, rise(x, z), z) for z in zs for x in xs]
    n = len(xs)
    f = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(len(zs) - 1) for i in range(n - 1)]
    s = Shade(stage, 'soil')
    at = s.place((1, 1, 1))
    broad, fine, crumb = s.noise(at, .42, 7, .62, .5), s.noise(at, 6, 9, .7), s.noise(at, 48, 6, .75)
    color = s.mix((.046, .029, .016), (.150, .098, .055), fine)
    color = s.mix(color, s.ramp(crumb, (.30, .35), (.5, 1.), (.72, 1.7)), .9, 'MULTIPLY')
    moss = s.math('MULTIPLY', s.ramp(broad, (.49, 0.), (.60, 1.)), s.ramp(fine, (.34, .0), (.56, 1.)))
    color = s.mix(color, s.mix((.022, .034, .008), (.070, .092, .022), crumb), s.math('MULTIPLY', moss, .92))
    s.finish(color, None, s.bump(crumb, .8, .022, s.bump(fine, .9, .07)))
    s.b.inputs['Roughness'].default_value = .93
    ground = stage.mesh('ground', v, f, s.m, True)
    stage.scene.collection.objects.unlink(ground)
    layers['floor'].objects.link(ground)

    # --- 部品 ---
    r = random.Random(5)
    sprays = []
    for i in range(6):
        c = store('spray')
        for m in W.spray(stage, green[i % 2], r, r.uniform(.85, 1.15), r.randint(8, 10), r.uniform(.17, .215)):
            put(c, m, Matrix())
        sprays.append(c)
    ferns = [W.fern(stage, ferny, r) for _ in range(5)]
    tufts = [W.tuft(stage, grassy, r, r.randint(18, 34), r.uniform(.20, .40), r.uniform(.05, .12)) for _ in range(6)]
    sprigs = [W.tuft(stage, grassy, r, 14, .085, .07) for _ in range(4)]
    litter = [W.fallen(stage, dry, r) for _ in range(12)]

    def leafy(tips, scale, keep=1.0):
        c = store('leaves')
        for p, d, size in tips:
            if rng.random() > keep:
                continue
            x = Vector(d)
            y = Vector((0, 0, 1)).cross(x).normalized()
            m = Matrix((x, y, x.cross(y))).transposed().to_4x4()
            o = bpy.data.objects.new(f's{next(names)}', None)
            o.instance_type, o.instance_collection = 'COLLECTION', sprays[rng.randrange(6)]
            o.matrix_world = Matrix.Translation(p) @ m @ Matrix.Rotation(rng.uniform(-.5, .5), 4, 'X') @ Matrix.Scale(size * scale, 4)
            c.objects.link(o)
        return c

    trees = []
    for i in range(5):
        tall, thick = r.uniform(24, 31), r.uniform(.30, .52)
        wood = barks[(i + 1) % 2]
        body, middle = W.trunk(stage, wood, r, tall, thick)
        heap, tips = W.limbs(stage, r, middle, tall, .40 if i % 2 else .48, 15, 6.5)
        c = store('tree')
        put(c, body, Matrix())
        put(c, heap.mesh(bpy, 'limbs', wood), Matrix())
        pair = []
        for keep in (.10, .012):
            whole = store('tree')
            for part in c.objects:
                whole.objects.link(part)
            o = bpy.data.objects.new('crown', None)
            o.instance_type, o.instance_collection = 'COLLECTION', leafy(tips, 1.9, keep)
            whole.objects.link(o)
            pair.append(whole)
        trees.append(pair)
        print('tree', i, len(tips), flush=True)
    young = []
    for i in range(5):
        tall = r.uniform(3.2, 7.5)
        body, middle = W.trunk(stage, barks[i % 2], r, tall, tall * .012 + .014, .12, 12)
        heap, tips = W.limbs(stage, r, middle, tall, .22, 9, tall * .30)
        c = store('young')
        put(c, body, Matrix())
        put(c, heap.mesh(bpy, 'limbs', barks[i % 2]), Matrix())
        o = bpy.data.objects.new('crown', None)
        o.instance_type, o.instance_collection = 'COLLECTION', leafy(tips, .95, .24)
        c.objects.link(o)
        young.append(c)

    # --- 配置。中央の奥は少し開けて、光の抜ける道をつくる ---
    spots = [(-7.6, -9.4), (7.9, -10.6), (-9.3, -2.8), (9.6, -4.2), (-3.4, -14.8), (4.6, -16.4), (-12.4, -13.0), (12.6, -14.5), (-8.8, 5.4), (9.2, 6.6),
             (-6.4, -19.5), (9.0, -21.5), (.7, -24.0)]
    while len(spots) < 120:
        x, z = rng.uniform(-46, 46), rng.uniform(-66, 34)
        if abs(x) < 8.5 and z > -13 or abs(x + .06 * z) < 2.6 and z > -40:
            continue
        gap = 3.4 if z > -34 else 2.6
        if all(math.hypot(x - a, z - b) > gap for a, b in spots):
            spots.append((x, z))
    for i, (x, z) in enumerate(spots):
        # 太陽と開けた場所の間の木は葉を減らし、地面まで日の筋を通す。
        across, ahead = x * .79 - z * .62, -x * .62 - z * .79
        thin = abs(across + .5) < 8 and 2 < ahead < 30
        plant(trees[i % 5][thin], x, z, size=rng.uniform(.82, 1.16), y=rise(x, z) - .02, tilt=rng.uniform(-.03, .03))
    for _ in range(150):
        x, z = rng.uniform(-34, 34), rng.uniform(-52, 12)
        if abs(x) < 7.4 and z > -10.4 or (abs(x) < 3 and z > -20):
            continue
        plant(young[rng.randrange(5)], x, z, size=rng.uniform(.6, 1.15), y=rise(x, z) - .02)
    for _ in range(1500):
        x, z = rng.gauss(0, 15), rng.uniform(-40, 11)
        if abs(x) < 5.9 and z > -8.3 or (rng.random() > .75 and z > -14):
            continue
        plant(ferns[rng.randrange(5)], x, z, size=rng.uniform(.65, 1.45), y=rise(x, z) - .02, tilt=rng.uniform(-.15, .15))
    for _ in range(9000):
        x, z = rng.gauss(0, 9), rng.uniform(-26, 11)
        edge = max(abs(x) - 4.7, -6.9 - z)
        if edge < 0 or rng.random() > .35 + edge * .4:
            continue
        strew(tufts[rng.randrange(6)], x, z, size=rng.uniform(.6, 1.35), y=rise(x, z) - .01, layer='floor' if edge < .5 else None)
    # 足元は落ち葉と、踏まれて短い草。手前ほど細かく置く。
    for _ in range(30000):
        x, z = rng.uniform(-6.2, 6.2), rng.uniform(-8.6, 9.5)
        clear = max(0, 1 - max(abs(x) / 4.6, (abs(z + .3) / 6.4)))
        if rng.random() < clear * .92:
            continue
        strew(litter[rng.randrange(12)], x, z, size=rng.uniform(.7, 1.2), y=rise(x, z), tilt=rng.uniform(-.25, .25), layer='floor')
    for _ in range(26000):
        side = rng.choice((-1, 1))
        x, z = side * rng.uniform(6, 15), rng.uniform(-9, 9.5)
        strew(litter[rng.randrange(12)], x, z, size=rng.uniform(.8, 1.35), y=rise(x, z), tilt=rng.uniform(-.25, .25), layer='floor')
    for _ in range(9000):
        x, z = rng.uniform(-22, 22), rng.uniform(-32, -8)
        strew(litter[rng.randrange(12)], x, z, size=rng.uniform(.9, 1.5), y=rise(x, z), tilt=rng.uniform(-.3, .3), layer='floor' if z > -9 else None)
    patch = lambda x, z: math.sin(x * 1.1 + 2) * math.sin(z * .83 + 1) + .55 * math.sin(x * 2.7 - z * 1.9)
    for _ in range(26000):
        x, z = rng.uniform(-6, 6), rng.uniform(-8, 9)
        if patch(x, z) + rng.gauss(0, .22) < .42:
            continue
        strew(sprigs[rng.randrange(4)], x, z, size=rng.uniform(.45, 1.0), y=rise(x, z) - .004, layer='floor')
    settle()
    # 倒木と、苔むした石
    body, _ = W.trunk(stage, barks[1], r, 7, .34, .02)
    o = plant(body, -9.4, -7.2, turn=.55, y=.22, layer='near')
    o.matrix_world = Matrix.Translation(Vector(G(-10.2, .20, -8.4))) @ Matrix.Rotation(.35, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    s = Shade(stage, 'rock')
    at = s.place((1, 1, 1))
    a, b = s.noise(at, 2.2, 9, .65), s.noise(at, 30, 6, .7)
    top = s.node('SeparateXYZ')
    s.link(s.node('NewGeometry').outputs['Normal'], top.inputs[0])
    mossy = s.ramp(s.math('ADD', s.math('MULTIPLY', top.outputs[2], .55), s.math('MULTIPLY', a, .8)), (.42, 0.), (.62, 1.))
    color = s.mix(s.mix((.020, .020, .017), (.066, .064, .056), b), s.mix((.022, .034, .008), (.070, .092, .022), b), mossy)
    s.finish(color, None, s.bump(b, .7, .03, s.bump(a, .8, .12)))
    for x, z, size in ((7.0, -7.9, .62), (8.1, -8.6, .95), (-6.6, 1.4, .42), (6.7, .6, .5), (-6.3, -8.4, .5), (3.1, -9.6, .45), (-1.9, -10.6, .6)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1)
        o = bpy.context.object
        co = np.empty(len(o.data.vertices) * 3, 'f')
        o.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        k = 1 + .16 * np.sin(co @ np.array([2.1, 1.7, 1.2]) + x) + .10 * np.sin(co @ np.array([-3.9, 4.6, 2.7]) + z) + .04 * np.sin(co @ np.array([9, -8, 11.]))
        o.data.vertices.foreach_set('co', (co * k[:, None] * np.array([1.2, .95, .62])).ravel())
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
        o.data.materials.append(s.m)
        o.matrix_world = Matrix.Translation(Vector(G(x, rise(x, z) + size * .22, z))) @ Matrix.Rotation(x * 3, 4, 'Z') @ Matrix.Scale(size, 4)
        for c in list(o.users_collection):
            c.objects.unlink(o)
        layers['near'].objects.link(o)


# ---- 宇宙: 地球を見下ろす宇宙ステーションのデッキ ----------------------------------------
def handrail_parts(edge=4.84, far=-7.2, near=13.0, pitch=1.62):
    """手すり。支柱と横棒の位置は public/nature.js と同じ。"""
    posts, bars = [], []
    for s in (-1, 1):
        for i in range(int((near - far) / pitch) + 1):
            posts.append(((s * (edge - .09), .5, far + .09 + i * pitch), (.022, .5, .022)))
        for y in (.52, 1.0):
            bars.append(((s * (edge - .09), y, (near + far) / 2 + .045), (.019, .019, (near - far) / 2 - .045)))
    for i in range(1, 6):
        posts.append(((-edge + .09 + i * (2 * edge - .18) / 6, .5, far + .09), (.022, .5, .022)))
    for y in (.52, 1.0):
        bars.append(((0, y, far + .09), (edge - .09, .019, .019)))
    return posts, bars


def space(stage):
    def panel(title, pale, deep, rough):
        """塗装した外板。塗りのむら、擦り傷、手あかでつやが変わる。"""
        s = Shade(stage, title)
        at = shifted(s)
        one, two = tone(s)
        cloud = s.noise(at, 1.6, 8, .62, .4)
        fine = s.noise(at, 42, 4, .7)
        scratch = s.noise(s.place((90, 1.4, 20)), 1, 3, .6, .6)
        across = s.noise(s.place((1.7, 70, 20)), 1, 3, .6, .8)
        color = s.mix(deep, pale, s.ramp(cloud, (.30, .25), (.66, 1.)))
        color = s.mix(color, s.ramp(one, (0, (.80, .82, .85)), (.6, (1., 1., 1.)), (1, (1.16, 1.15, 1.12))), 1, 'MULTIPLY')
        worn = s.math('MAXIMUM', s.ramp(scratch, (.66, 0.), (.74, 1.)), s.ramp(across, (.68, 0.), (.75, 1.)))
        color = s.mix(color, (.42, .43, .45), s.math('MULTIPLY', worn, .22))
        gloss = s.math('ADD', s.math('MULTIPLY', cloud, .22), s.math('MULTIPLY', two, .08))
        s.finish(color, s.math('ADD', gloss, rough), s.bump(fine, .06, .002, s.bump(cloud, .08, .006)))
        return s.m
    dark = panel('graphite', (.085, .091, .104), (.066, .071, .082), .24)
    pale = panel('ceramic', (.50, .51, .52), (.44, .45, .465), .28)
    trim = panel('titanium', (.17, .176, .188), (.135, .14, .152), .22)
    gold = stage.material('gold', (.62, .36, .07), .32, .9)
    steel = stage.material('bolt', (.50, .50, .52), .28, 1)
    under = stage.material('under', (.012, .013, .015), .8)

    edge, far, near = 4.84, -7.2, 13.0
    rng = random.Random(5)
    gap, border = .007, .46
    columns = 6
    wide = (2 * edge - 2 * border) / columns
    groups = {'dark': [], 'pale': [], 'trim': [], 'gold': []}
    bolts = []

    def add(kind, x0, x1, z0, z1, studs=True):
        groups[kind].append((x0 + gap, x1 - gap, z0 + gap, z1 - gap))
        if studs:
            for x in np.linspace(x0 + .055, x1 - .055, max(2, round((x1 - x0) / .36) + 1)):
                bolts.extend([(x, z0 + .055), (x, z1 - .055)])
            for z in np.linspace(z0 + .055, z1 - .055, max(2, round((z1 - z0) / .36) + 1))[1:-1]:
                bolts.extend([(x0 + .055, z), (x1 - .055, z)])
    row, z = 0, far + border
    while z < near:
        for i in range(columns):
            x = -edge + border + i * wide
            kind = 'pale' if i in (0, columns - 1) and row % 4 != 2 else 'dark'
            cut = rng.random()
            if cut < .16:
                # 点検口。ひとまわり小さなふたを、枠の中に収める。
                m = wide * .20
                add(kind, x, x + wide, z, z + m, False)
                add(kind, x, x + wide, z + wide - m, z + wide, False)
                add(kind, x, x + m, z + m, z + wide - m, False)
                add(kind, x + wide - m, x + wide, z + m, z + wide - m, False)
                add('trim', x + m, x + wide - m, z + m, z + wide - m)
            elif cut < .32:
                for a in range(2):
                    add(kind, x + a * wide / 2, x + (a + 1) * wide / 2, z, z + wide)
            elif cut < .44:
                for a in range(2):
                    add(kind, x, x + wide, z + a * wide / 2, z + (a + 1) * wide / 2)
            else:
                add(kind, x, x + wide, z, z + wide)
        z += wide
        row += 1
    # 縁を回る枠と、その内側を走る金色の配管
    long = wide * 2
    for s_ in (-1, 1):
        z = far + border
        while z < near:
            a, b = sorted((s_ * edge, s_ * (edge - border + .10)))
            add('trim', a, b, z, z + long)
            z += long
        a, b = sorted((s_ * (edge - border + .10), s_ * (edge - border)))
        groups['gold'] += [(a + .02, b - .02, z0 + .01, z0 + wide - .01) for z0 in np.arange(far + border, near, wide)]
    for i in range(4):
        a = -edge + i * edge / 2
        add('trim', a, a + edge / 2, far, far + border)
    for title, material, chamfer in (('dark', dark, .006), ('pale', pale, .006), ('trim', trim, .008), ('gold', gold, .012)):
        slabs(stage, title, groups[title], material, chamfer, tilt=.0005)
    # 頭の低いボルト
    v, f = [], []
    for x, z in bolts:
        at = len(v)
        for r, y in ((.0125, 0), (.0115, .0035), (.0055, .0035), (.0055, .0005)):
            v += [G(x + r * math.cos(k * math.pi / 5), y, z + r * math.sin(k * math.pi / 5)) for k in range(10)]
        f += [(at + j * 10 + k, at + (j + 1) * 10 + k, at + (j + 1) * 10 + (k + 1) % 10, at + j * 10 + (k + 1) % 10) for j in range(3) for k in range(10)]
        f.append(tuple(at + 30 + k for k in range(10)))
    stage.mesh('bolts', v, f, steel)
    stage.boxes('bed', [((0, -.10, (near + far) / 2), (edge - .01, .08, (near - far) / 2 - .01))], under)
    posts, bars = handrail_parts()
    for o in (stage.boxes('posts', posts, steel), stage.boxes('bars', bars, steel)):
        o.visible_camera = False


# ---- 東京: 渋谷の交差点の上に組んだ、濡れたアスファルトのコート ----------------------------
def markings(unit=110):
    """床の塗装。奥と手前に横断歩道、左右に路面標示の書き方で「東京」「渋谷」。"""
    from pathlib import Path
    from PIL import Image, ImageDraw, ImageFont
    edge, far, near = 4.84, -7.2, 13.0
    im = Image.new('L', (round(2 * edge * unit), round((near - far) * unit)))
    d = ImageDraw.Draw(im)
    at = lambda x, z: ((x + edge) * unit, (z - far) * unit)
    for a, b in ((-6.7, -4.0), (5.6, 9.2)):
        x = -4.35
        while x < 4.2:
            d.rectangle((*at(x, a), *at(x + .50, b)), fill=255)
            x += .925
    font = ImageFont.truetype(str(Path(__file__).parent / 'render/fonts/line-seed-jp.ttf'), 400)
    for x, word in ((-3.25, '東京'), (3.25, '渋谷')):
        for i, ch in enumerate(word):
            glyph = Image.new('L', (420, 420))
            ImageDraw.Draw(glyph).text((210, 210), ch, 255, font, anchor='mm')
            box = glyph.getbbox()
            glyph = glyph.crop(box).resize((round(2.0 * unit), round(3.2 * unit)), Image.LANCZOS)
            a, b = at(x - 1.0, -2.9 + i * 3.8)
            im.paste(glyph, (round(a), round(b)))
    return im


def tokyo(stage):
    bpy = stage.bpy
    edge, far, near = 4.84, -7.2, 13.0
    im = markings()
    px = np.asarray(im, 'f')[::-1] / 255
    paint = bpy.data.images.new('markings', im.width, im.height)
    paint.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((*px.shape, 4), 'f')
    rgba[..., :3] = px[..., None]
    paint.pixels.foreach_set(rgba.ravel())
    paint.pack()
    s = Shade(stage, 'asphalt')
    at = s.place((1, 1, 1))
    tex, uv = s.node('TexImage', image=paint, extension='EXTEND'), s.node('UVMap', uv_map='uv')
    s.link(uv.outputs[0], tex.inputs[0])
    # 砕石の粒、大きなむら、塗装のかすれとひび
    stones = s.node('TexVoronoi', feature='F1')
    stones.inputs['Scale'].default_value = 62
    s.link(at, stones.inputs['Vector'])
    split = s.node('SeparateColor')
    s.link(stones.outputs['Color'], split.inputs[0])
    cloud, grit, worn = s.noise(at, .8, 8, .62), s.noise(at, 90, 3, .7), s.noise(at, 7, 9, .74)
    crack = s.node('TexVoronoi', feature='DISTANCE_TO_EDGE')
    crack.inputs['Scale'].default_value = .55
    bend = s.node('VectorMath', operation='ADD')
    wobble = s.node('TexNoise')
    wobble.inputs['Scale'].default_value, wobble.inputs['Detail'].default_value = 1.6, 8
    s.link(at, wobble.inputs['Vector'])
    s.link(at, bend.inputs[0])
    s.link(wobble.outputs['Color'], bend.inputs[1])
    s.link(bend.outputs[0], crack.inputs['Vector'])
    line = s.ramp(crack.outputs['Distance'], (.0, 1.), (.010, 0.))
    color = s.mix((.026, .027, .031), (.060, .062, .068), s.ramp(cloud, (.3, 0.), (.7, 1.)))
    color = s.mix(color, s.ramp(split.outputs[0], (0, .55), (.55, 1.0), (.90, 1.2), (.97, 2.6)), .8, 'MULTIPLY')
    color = s.mix(color, (.008, .008, .010), s.math('MULTIPLY', line, .8))
    chip = s.ramp(s.math('ADD', s.math('MULTIPLY', worn, .8), s.math('MULTIPLY', grit, .2)), (.36, .06), (.47, 1.))
    white = s.math('MULTIPLY', tex.outputs['Color'], s.math('SUBTRACT', chip, s.math('MULTIPLY', line, .7)))
    color = s.mix(color, s.mix((.34, .35, .37), (.60, .60, .60), cloud), white)
    s.finish(color, s.math('ADD', s.math('MULTIPLY', grit, .2), .5), s.bump(stones.outputs['Distance'], .35, .010, s.bump(worn, .15, .006)))
    o = stage.mesh('floor', [G(-edge + .1, 0, near), G(edge - .1, 0, near), G(edge - .1, 0, far + .1), G(-edge + .1, 0, far + .1)], [(0, 1, 2, 3)], s.m)
    k = .1 / (2 * edge)
    j = .1 / (near - far)
    o.data.uv_layers.new(name='uv').data.foreach_set('uv', [k, 0, 1 - k, 0, 1 - k, 1 - j, k, 1 - j])
    metal = stage.material('trim', (.09, .092, .10), .35, .8)
    stage.boxes('trim', [((0, -.05, far + .05), (edge, .06, .05)), *(((side * (edge - .05), -.05, (near + far) / 2), (.05, .06, (near - far) / 2)) for side in (-1, 1))], metal)
    posts, bars = rail_parts()
    for o in (stage.boxes('posts', posts, metal), stage.boxes('bars', bars, metal)):
        o.visible_camera = False
