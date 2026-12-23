"""タイトルと対戦画面のキービジュアル。stadium.py が会場を組んだ後に呼ばれる。

  python art/stadium.py title  [出力先] [解像度の倍率] [サンプル数]
  python art/stadium.py versus [出力先] [解像度の倍率] [サンプル数]
  python art/stadium.py racket [出力先] [解像度の倍率] [サンプル数]

構図は poses.json。node art/pose.mjs がゲームの骨格に姿勢を取らせ、poses/*.json に書き出したものを読む。
選手の形は robot.py --full の full.pkl を使う。
"""
import base64
import io
import json
import math
import pickle
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

here = Path(__file__).parent
TEAM = {True: (0.0033, 0.0497, 0.3916), False: (0.3916, 0.004, 0.0091)}
LAMP = {True: (.115, .578, 1), False: (1, .144, .069)}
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
    players(spec, out)
    ball = material('ball', (.95, .235, .012), .42)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0655, segments=64, ring_count=32, location=G(*spec['ball']['at']))
    bpy.ops.object.shade_smooth()
    bpy.context.object.data.materials.append(ball)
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
    path = out / (job + '.exr')
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(path))
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    px = np.empty(w * h * 4, 'f')
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1, :, :3]
    code = film(bloom(px, .55), spec.get('exposure', 1.1))
    grain = np.random.default_rng(3).normal(0, .006, code.shape[:2])[..., None]
    Image.fromarray(np.clip(np.round((code + grain) * 255), 0, 255).astype('u1')).save(out / (job + '.png'))
