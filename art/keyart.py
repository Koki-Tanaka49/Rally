"""タイトルと対戦画面のキービジュアル。stadium.py が会場を組んだ後に呼ばれる。

  python art/stadium.py title  [出力先] [解像度の倍率] [サンプル数]
  python art/stadium.py versus [出力先] [解像度の倍率] [サンプル数]

構図は poses.json。node art/pose.mjs がゲームの骨格に姿勢を取らせ、poses/*.json に書き出したものを読む。
選手の形は robot.py --full の full.pkl を使う。
"""
import base64
import io
import json
import math
import pickle
import re
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

here = Path(__file__).parent
GAME = re.search(r"gameName = '([^']+)'", (here.parent / 'public/name.js').read_text())[1]
TEAM = {True: (0.0033, 0.0497, 0.3916), False: (0.3916, 0.004, 0.0091)}
LAMP = {True: (.115, .578, 1), False: (1, .144, .069)}
BEAM = (1, .45, .02), (1, .10, .015), (1, .02, .30), (.03, .42, 1)   # 打球の光の帯
turn = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)   # ゲーム座標 → Blender


def image(url, out, name):
    path = out / (name + '.png')
    path.write_bytes(base64.b64decode(url.split(',')[1]))
    return bpy.data.images.load(str(path))


def mesh(name, position, index, matrix, uv=None, flip=False):
    m = np.array(matrix, float).reshape(4, 4).T
    p = np.asarray(position, float).reshape(-1, 3)
    p = (p @ m[:3, :3].T + m[:3, 3]) @ turn.T
    f = np.asarray(index).reshape(-1, 3)
    if np.linalg.det(m[:3, :3]) < 0:
        f = f[:, ::-1]
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.tolist(), [], f.tolist())
    if uv is not None:
        uv = np.asarray(uv, float).reshape(-1, 2)
        layer = me.uv_layers.new(name='uv')
        loops = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', loops)
        layer.data.foreach_set('uv', uv[loops].astype('f').ravel())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    return m, t, t.nodes['Principled BSDF']


def armor(blue):
    """頂点に書いた色・粗さ・金属・発光をそのまま使う塗装。"""
    m, t, b = nodes('armor')
    color = t.nodes.new('ShaderNodeAttribute'); color.attribute_name = 'tint'
    finish = t.nodes.new('ShaderNodeAttribute'); finish.attribute_name = 'finish'
    split = t.nodes.new('ShaderNodeSeparateColor')
    link = t.links.new
    link(color.outputs['Color'], b.inputs['Base Color'])
    link(finish.outputs['Color'], split.inputs[0])
    noise = t.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 26; noise.inputs['Detail'].default_value = 6
    spread = t.nodes.new('ShaderNodeMapRange'); spread.inputs[3].default_value = -.05; spread.inputs[4].default_value = .09
    link(noise.outputs[0], spread.inputs[0])
    rough = t.nodes.new('ShaderNodeMath'); rough.operation = 'ADD'; rough.use_clamp = True
    link(split.outputs[0], rough.inputs[0]); link(spread.outputs[0], rough.inputs[1])
    link(rough.outputs[0], b.inputs['Roughness'])
    link(split.outputs[1], b.inputs['Metallic'])
    lit = t.nodes.new('ShaderNodeMath'); lit.operation = 'MULTIPLY'; lit.inputs[1].default_value = 14
    link(split.outputs[2], lit.inputs[0])
    b.inputs['Emission Color'].default_value = (*LAMP[blue], 1)
    link(lit.outputs[0], b.inputs['Emission Strength'])
    b.inputs['Coat Weight'].default_value = .6
    b.inputs['Coat Roughness'].default_value = .06
    return m


def visor(img):
    m, t, b = nodes('visor')
    b.inputs['Base Color'].default_value = (.002, .003, .004, 1)
    b.inputs['Roughness'].default_value = .05
    b.inputs['Coat Weight'].default_value = 1
    tex = t.nodes.new('ShaderNodeTexImage'); tex.image = img
    t.links.new(tex.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 5
    return m


def rubber(img, red):
    m, t, b = nodes('rubber')
    tex = t.nodes.new('ShaderNodeTexImage'); tex.image = img
    gain = t.nodes.new('ShaderNodeMix'); gain.data_type = 'RGBA'; gain.blend_type = 'MULTIPLY'; gain.inputs[0].default_value = 1
    gain.inputs[7].default_value = (1.5, 1.1, 1.1, 1) if red else (1, 1, 1, 1)
    t.links.new(tex.outputs['Color'], gain.inputs[6])
    t.links.new(gain.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .36
    b.inputs['Coat Weight'].default_value = .3
    b.inputs['Coat Roughness'].default_value = .25
    # シートの粒。
    at = t.nodes.new('ShaderNodeUVMap')
    dots = t.nodes.new('ShaderNodeTexVoronoi'); dots.inputs['Scale'].default_value = 95; dots.inputs['Randomness'].default_value = 0
    t.links.new(at.outputs[0], dots.inputs['Vector'])
    bump = t.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .16; bump.inputs['Distance'].default_value = .002
    t.links.new(dots.outputs['Distance'], bump.inputs['Height'])
    t.links.new(bump.outputs[0], b.inputs['Normal'])
    return m


def wood(inlay):
    m, t, b = nodes('wood')
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'local'
    stretch = t.nodes.new('ShaderNodeMapping'); stretch.inputs['Scale'].default_value = (60, 3, 40)
    grain = t.nodes.new('ShaderNodeTexNoise'); grain.inputs['Scale'].default_value = 1; grain.inputs['Detail'].default_value = 7
    ramp = t.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = .32, (.30, .145, .055, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = .68, (.62, .38, .18, 1)
    link = t.links.new
    link(at.outputs['Vector'], stretch.inputs[0]); link(stretch.outputs[0], grain.inputs['Vector'])
    link(grain.outputs[0], ramp.inputs[0])
    # 合板の層と、柄の両脇に入れた濃紺の飾り板。
    mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[7].default_value = (.012, .020, .055, 1)
    if inlay:
        axes = t.nodes.new('ShaderNodeSeparateXYZ'); link(at.outputs['Vector'], axes.inputs[0])
        over = []
        for axis, limit in ((0, .0195), (2, .0262)):
            size = t.nodes.new('ShaderNodeMath'); size.operation = 'ABSOLUTE'; link(axes.outputs[axis], size.inputs[0])
            test = t.nodes.new('ShaderNodeMath'); test.operation = 'GREATER_THAN'; test.inputs[1].default_value = limit
            link(size.outputs[0], test.inputs[0]); over.append(test)
        both = t.nodes.new('ShaderNodeMath'); both.operation = 'MULTIPLY'
        link(over[0].outputs[0], both.inputs[0]); link(over[1].outputs[0], both.inputs[1])
        link(both.outputs[0], mix.inputs[0])
    else:
        mix.inputs[0].default_value = 0
    link(ramp.outputs[0], mix.inputs[6])
    link(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .42
    b.inputs['Coat Weight'].default_value = .4
    b.inputs['Coat Roughness'].default_value = .2
    return m


def attribute(me, name, kind, data):
    me.attributes.new(name, kind, 'POINT').data.foreach_set({'FLOAT': 'value', 'FLOAT_COLOR': 'color', 'FLOAT_VECTOR': 'vector'}[kind], np.asarray(data, 'f').ravel())


def smooth(o, material, angle=None):
    o.data.materials.append(material)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    if angle:
        o.data.set_sharp_from_angle(angle=angle)


def players(spec, out):
    parts = pickle.loads((here / 'full.pkl').read_bytes())
    paint = {b: armor(b) for b in (True, False)}
    grip, ply = wood(True), wood(False)
    for i, piece in enumerate(spec['meshes']):
        name, blue = piece.get('name'), piece['blue']
        if name:
            p = parts[name]
            o = mesh(name, p['position'], p['index'], piece['matrix'])
            me = o.data
            if name == 'handle':
                smooth(o, grip, .6)
                attribute(me, 'local', 'FLOAT_VECTOR', p['position'])
                continue
            if name == 'visor':
                q = p['position']
                uv = np.stack([.5 + q[:, 0] / .36, .5 + (q[:, 1] + .012) / .225], 1)
                o2 = mesh(name, q, p['index'], piece['matrix'], uv)
                bpy.data.objects.remove(o)
                smooth(o2, visor(image(piece['face'], out, f'face{i}')))
                continue
            c = p['color']
            tint = c[:, :3] ** 2.2 * (1 - c[:, 3:]) + np.array(TEAM[blue]) * c[:, 3:]
            attribute(me, 'tint', 'FLOAT_COLOR', np.hstack([tint, np.ones((len(tint), 1))]))
            attribute(me, 'finish', 'FLOAT_COLOR', np.hstack([p['surface'][:, :3], np.ones((len(tint), 1))]))
            smooth(o, paint[blue])
            continue
        index = piece['index'] or range(len(piece['mesh']) // 3)
        uv = np.array(piece['uv'], float).reshape(-1, 2)
        if piece['mirror']:
            uv[:, 0] = 1 - uv[:, 0]
        o = mesh(piece['kind'], piece['mesh'], list(index), piece['matrix'], uv)
        q = np.array(piece['mesh']).reshape(-1, 3)
        if piece['kind'] == 'core':
            smooth(o, ply, .5)
            attribute(o.data, 'local', 'FLOAT_VECTOR', q)
        else:
            smooth(o, rubber(image(piece['map'], out, f"{piece['kind']}{i}"), piece['kind'] == 'red'), .6)


def sign(spec, out, cam, eye, material):
    """題名の立体文字。最後の1語を下の段に大きく置き、1文字ずつ弾ませる。画面上の位置(幅と高さに対する割合)と奥行きで、カメラの前に置く。"""
    from fontTools.ttLib import TTFont
    font = TTFont(here.parent / 'public/logo.woff2')
    # 大文字の高さを1とする。Blenderは書体の上端から下端までを文字の大きさとして扱う。
    tall = (font['hhea'].ascent - font['hhea'].descent) / font['OS/2'].sCapHeight
    font.flavor = None
    font.save(out / 'logo.ttf')
    font = bpy.data.fonts.load(str(out / 'logo.ttf'))
    words = GAME.split(' ')
    rows = [(' '.join(words[:-1]), 1, POP), (words[-1], 1.16, ICE)] if len(words) > 1 else [(GAME, 1, POP)]
    rim = material('rim', (.62, .66, .74), .14, 1)
    back = material('back', (.012, .006, .05), .22, 0)
    group, sizes = [], []
    for row, (text, big, paint) in enumerate(rows):
        letters, edge = [], np.zeros(BANDS)   # edge は、それまでの文字の右端。高さの帯ごとに持つ。
        for i, char in enumerate(text):
            if char == ' ':
                edge += .5
            else:
                # 文字の後ろに、ひと回り太い濃紺の板を敷く。明るい客席の前でも読める。
                for plate in (False, True):
                    me = letter(font, char, tall, .075 if plate else 0)
                    v = np.empty(len(me.vertices) * 3, 'f')
                    me.vertices.foreach_get('co', v)
                    v = v.reshape(-1, 3)
                    if not plate:
                        left, right = profile(me, v)
                        pen = (edge - left).max() + .15
                        edge = np.maximum(edge, right + pen)
                    letters.append((i, plate, me, v + (pen, 0, -.2 if plate else 0)))
        spans = {i: (v[:, 0].min(), v[:, 0].max()) for i, plate, _, v in letters if not plate}
        center = (min(l for l, _ in spans.values()) + max(r for _, r in spans.values())) / 2
        for i, plate, me, v in letters:
            attribute(me, 'height', 'FLOAT', v[:, 1])
            middle = np.array([sum(spans[i]) / 2, .5, 0])
            sway = (-1) ** (i + row)
            angle, grow = .045 * sway, 1 + .04 * sway
            q = (v - middle) * (grow, grow, 1)
            q = np.stack([q[:, 0] * math.cos(angle) - q[:, 1] * math.sin(angle), q[:, 0] * math.sin(angle) + q[:, 1] * math.cos(angle), q[:, 2]], 1)
            q += middle - (center, 0, 0) + (0, .05 * sway, 0)
            q[:, :2] *= big
            # 下の段は右へずらし、上の段より手前に出す。
            q += (row * .3, -row * 1.52, row * .36)
            me.vertices.foreach_set('co', q.astype('f').ravel())
            if plate:
                me.materials.append(back)
            else:
                low, high = paint(i / max(1, len(text) - 1))
                me.materials.append(enamel(low, high, .4))
                me.materials.append(rim)
                me.polygons.foreach_set('material_index', [0 if p.normal.z > .98 else 1 for p in me.polygons])
            o = bpy.data.objects.new('sign', me)
            bpy.context.scene.collection.objects.link(o)
            group.append(o)
            sizes.append((q.min(0), q.max(0)))
    low, high = np.min([a for a, _ in sizes], 0), np.max([b for _, b in sizes], 0)
    width = high[0] - low[0]
    half = math.tan(math.radians(spec['fov']) / 2)
    s = spec['sign']
    size = s['width'] * 2 * half * 16 / 9 * s['depth'] / width
    place = (Matrix.Translation(((s['at'][0] * 2 - 1 + 2 * spec.get('shift', 0)) * half * 16 / 9 * s['depth'], (1 - s['at'][1] * 2) * half * s['depth'], -s['depth']))
             @ Matrix.Rotation(s['yaw'], 4, 'Y') @ Matrix.Rotation(s['pitch'], 4, 'X') @ Matrix.Rotation(s['roll'], 4, 'Z')
             @ Matrix.Diagonal((size, size * s['tall'], size, 1)) @ Matrix.Translation((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, 0)))
    group.append(trail(low, high))
    for o in group:
        o.matrix_world = cam.matrix_world @ place
    return group


def blend(stops, k):
    """色の並び stops の、割合 k の位置の色。"""
    at = k * (len(stops) - 1)
    i = min(int(at), len(stops) - 2)
    return tuple(a + (b - a) * (at - i) for a, b in zip(stops[i], stops[i + 1]))


def POP(k):
    """上の段。桃色から橙、黄へ、文字ごとに変わる。"""
    return blend([(.42, .001, .20), (.75, .008, .03), (.85, .09, .002)], k), blend([(1, .015, .24), (1, .13, .01), (1, .50, .005)], k)


def ICE(k):
    """下の段。白い塗装の裾を、水色から青紫へ変える。"""
    return blend([(.0, .30, .85), (.02, .07, .80), (.20, .01, .70)], k), (.90, .94, 1)


BANDS = 24


def profile(me, v):
    """文字の左端と右端の位置を、高さの帯ごとに返す。傾いた文字どうしの間をそろえるのに使う。"""
    ends = np.empty(len(me.edges) * 2, 'i')
    me.edges.foreach_get('vertices', ends)
    a, b = v[ends[::2], :2], v[ends[1::2], :2]
    p = np.concatenate([a + (b - a) * k for k in np.linspace(0, 1, BANDS * 2)])
    band = np.clip((p[:, 1] * BANDS).astype(int), 0, BANDS - 1)
    left, right = np.full(BANDS, 9.), np.full(BANDS, -9.)
    np.minimum.at(left, band, p[:, 0])
    np.maximum.at(right, band, p[:, 0])
    return left, right


def letter(font, char, tall, swell):
    curve = bpy.data.curves.new('sign', 'FONT')
    curve.font, curve.body, curve.size = font, char, tall
    curve.extrude, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u, curve.offset = .2, .028, 3, 10, swell
    o = bpy.data.objects.new('sign', curve)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    return me


def enamel(low, high, glow):
    """文字の面の塗装。下から上へ low から high に変わる。縁と側面は金属にする。"""
    m, t, b = nodes('sign')
    where = t.nodes.new('ShaderNodeAttribute'); where.attribute_name = 'height'
    ramp = t.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*low, 1), (*high, 1)
    ramp.color_ramp.elements[1].position = .62
    t.links.new(where.outputs['Fac'], ramp.inputs[0])
    for name in ('Base Color', 'Emission Color'):
        t.links.new(ramp.outputs[0], b.inputs[name])
    b.inputs['Emission Strength'].default_value = glow
    b.inputs['Roughness'].default_value = .26
    b.inputs['Coat Weight'].default_value = 1
    b.inputs['Coat Roughness'].default_value = .04
    return m


def trail(low, high):
    """打球の光の筋。色の違う帯が、文字の下を波打ちながら右から左へ細くなって走る。"""
    v, f, heat, tint = [], [], [], []
    rng = np.random.default_rng(11)
    width, floor = high[0] - low[0], low[1]

    def streak(start, y0, y1, thick, z, hot, color, phase):
        base, steps = len(v), 96
        for i in range(steps + 1):
            k = i / steps
            x = low[0] + (start + (1.3 - start) * k) * width
            y = floor + y0 + (y1 - y0) * k + .11 * math.sin(k * 7.5 + phase)
            half = thick * k ** .8 / 2
            v.extend([(x, y - half, z), (x, y + half, z)])
            heat.extend([hot * min(1, 1.35 * k) ** 1.6] * 2)
            tint.extend([(*color, 1)] * 2)
        f.extend([(base + 2 * i, base + 2 * i + 2, base + 2 * i + 3, base + 2 * i + 1) for i in range(steps)])
    for n, color in enumerate(BEAM):
        streak(-.12 + .05 * n, -.04 - .17 * n, .22 - .15 * n, .13, .04 * n, 1, color, .25 * n)
    # 火の粉。右ほど多く、大きい。
    for _ in range(90):
        k = rng.random() ** .5
        x, y, z = low[0] + (k * 1.08 - .03) * width, floor + rng.normal(-.12, .34), rng.uniform(-.4, .5)
        r = rng.uniform(.008, .028) * (.5 + k)
        long = r * rng.uniform(2, 6)
        base = len(v)
        v.extend([(x - long, y - long * .13, z), (x, y - r, z), (x + long, y + long * .13, z), (x, y + r, z)])
        heat.extend([.9] * 4)
        tint.extend([(*BEAM[rng.integers(len(BEAM))], 1)] * 4)
        f.append((base, base + 1, base + 2, base + 3))
    me = bpy.data.meshes.new('trail')
    me.from_pydata(v, [], f)
    attribute(me, 'heat', 'FLOAT', heat)
    attribute(me, 'tint', 'FLOAT_COLOR', tint)
    m, t, b = nodes('trail')
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    hue = t.nodes.new('ShaderNodeAttribute'); hue.attribute_name = 'tint'
    t.links.new(hue.outputs['Color'], b.inputs['Emission Color'])
    at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'heat'
    gain = t.nodes.new('ShaderNodeMath'); gain.operation = 'MULTIPLY'; gain.inputs[1].default_value = 9
    t.links.new(at.outputs['Fac'], gain.inputs[0])
    t.links.new(gain.outputs[0], b.inputs['Emission Strength'])
    t.links.new(at.outputs['Fac'], b.inputs['Alpha'])
    me.materials.append(m)
    o = bpy.data.objects.new('trail', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def bloom(px, strength):
    from scipy.ndimage import gaussian_filter, zoom
    h, w = px.shape[:2]
    small = np.minimum(np.maximum(px[:h // 4 * 4, :w // 4 * 4].reshape(h // 4, 4, w // 4, 4, 3).mean((1, 3)) - 1.1, 0), 12)
    total = 0
    for r, k in ((.004, .5), (.014, .3), (.05, .2)):
        total = total + k * gaussian_filter(small, (r * w / 4, r * w / 4, 0))
    big = np.stack([zoom(total[..., i], (h / total.shape[0], w / total.shape[1]), order=1) for i in range(3)], -1)
    return px + strength * big


def film(px, exposure):
    """ACES 近似。ゲーム画面の ACESFilmicToneMapping と調子をそろえる。"""
    a = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]])
    b = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
    v = px * exposure / .6 @ a.T
    v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081)
    v = np.clip(v @ b.T, 0, 1)
    return np.where(v <= .0031308, 12.92 * v, 1.055 * v ** (1 / 2.4) - .055)


def render(job, out, scale, samples, area, material, quad, G):
    from PIL import Image
    scene = bpy.context.scene
    spec = json.loads((here / 'poses' / (job + '.json')).read_text())
    before = set(scene.objects)
    players(spec, out)
    ball = material('ball', (.95, .235, .012), .42)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0655, segments=64, ring_count=32, location=G(*spec['ball']['at']))
    bpy.ops.object.shade_smooth()
    bpy.context.object.data.materials.append(ball)
    fronts = {x.name for x in scene.objects if x not in before}
    for at, to, size, power, color in spec['lights']:
        area(at, to, size, power, color)
    c = spec['cam']
    cam = bpy.data.cameras.new('cam')
    o = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(o)
    scene.camera = o
    eye, aim = G(*c['at']), G(*c['to'])
    o.location = eye
    o.rotation_mode = 'QUATERNION'
    q = (aim - eye).to_track_quat('-Z', 'Y')
    o.rotation_quaternion = q @ Matrix.Rotation(c.get('roll', 0), 4, 'Z').to_quaternion()
    w, h = spec.get('size', [2400, 1350])
    scene.render.resolution_x, scene.render.resolution_y = int(w * scale), int(h * scale)
    cam.sensor_width = 36
    cam.sensor_fit = 'VERTICAL'
    cam.sensor_height = 24
    cam.lens = 12 / math.tan(math.radians(c['fov']) / 2)
    cam.shift_x = c.get('shift', 0) * w / h   # shift は画面の幅に対する割合
    cam.dof.use_dof = True
    cam.dof.focus_distance = (G(*c['focus']) - eye).dot((aim - eye).normalized())
    cam.dof.aperture_fstop = cam.lens / 1000 / c['aperture']
    cam.dof.aperture_blades = 9
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 6
    scene.cycles.glossy_bounces = 4
    bpy.context.view_layer.update()
    grade = spec.get('exposure', 1.1)
    letters = sign({**spec, **c}, out, o, eye, material) if 'sign' in spec else []
    for letter in letters:
        letter.visible_camera = False
    code = film(bloom(shoot(out / (job + '.exr')), .55), grade)
    grain = np.random.default_rng(3).normal(0, .006, code.shape[:2])[..., None]
    Image.fromarray(np.clip(np.round((code + grain) * 255), 0, 255).astype('u1')).save(out / (job + '.png'))
    if not letters:
        return
    # 題名だけの透過画像。手前の選手と球の形に切り抜き、光のにじみを足す。
    front = [x for x in scene.objects if x.name in fronts]
    for x in scene.objects:
        x.visible_camera = x in front or x in letters
        x.is_holdout = x in front
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    cut(shoot(out / 'sign.exr', 4), grade).save(out / 'sign.png')
    # 小さく使うロゴ。同じ照明のまま、手前の物を外して正面から写す。
    for x in scene.objects:
        x.visible_camera = x in letters and x.name != 'trail'
        x.is_holdout = False
    box = np.array([o.matrix_world @ Vector(p) for o in letters if o.name != 'trail' for p in o.bound_box])
    m = letters[0].matrix_world.to_3x3()
    side, up, front_ = (m.col[i].normalized() for i in range(3))
    span = np.ptp(box @ np.array(side))
    middle = Vector((box.min(0) + box.max(0)) / 2)
    o.location = middle + (front_ * 1.5 - up * .22 + side * .12) * span
    o.rotation_quaternion = (middle - o.location).to_track_quat('-Z', 'Y')
    roll = (o.rotation_quaternion.inverted() @ side)
    o.rotation_quaternion = o.rotation_quaternion @ Matrix.Rotation(math.atan2(roll.y, roll.x), 4, 'Z').to_quaternion()
    cam.dof.use_dof, cam.shift_x = False, 0
    cam.sensor_fit, cam.lens = 'HORIZONTAL', 36 * 1.5 / 1.16
    scene.render.resolution_x, scene.render.resolution_y = int(1600 * scale), int(760 * scale)
    logo = cut(shoot(out / 'logo.exr', 4), grade, 0)
    logo.crop(logo.getchannel('A').point(lambda a: 255 * (a > 8)).getbbox()).save(out / 'logo.png')


def shoot(path, channels=3):
    scene = bpy.context.scene
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(path))
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    w, h = im.size
    px = np.empty(w * h * 4, 'f')
    im.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[::-1, :, :channels]


def cut(px, grade, strength=.55):
    from PIL import Image
    a = np.clip(px[..., 3:], 0, 1)
    glow = bloom(px[..., :3], strength) - px[..., :3]
    halo = np.clip(film(glow, grade).max(-1, keepdims=True), 0, 1) * (1 - a)
    total = a + halo
    light = film(px[..., :3] / np.maximum(a, 1e-3) + glow, grade) * a + film(glow / np.maximum(glow.max(-1, keepdims=True), 1e-4), 1) * halo
    code = np.concatenate([light / np.maximum(total, 1e-3), total], -1)
    return Image.fromarray(np.clip(np.round(code * 255), 0, 255).astype('u1'), 'RGBA')
