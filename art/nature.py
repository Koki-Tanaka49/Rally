"""森、海、空のステージを描き、public/nature/ に置く素材を書き出す。

  python art/nature.py <sky|sea|forest> <dome|back|env|floor|all> [出力先] [解像度の倍率] [サンプル数]

dome は空の色、back は遠景、env は映り込みと環境光、floor は足元（空の光と日なたを別々に描く）。
座標は stadium.py と同じで「ゲームの (x, y, z) → Blender の (x, -z, y)」。
"""
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

import clouds

here = Path(__file__).parent
layout = json.loads((here / 'nature.json').read_text())
eye = np.array(layout['view']['eye'])
half, low, high = (layout['view'][k] for k in ('half', 'low', 'high'))
court = layout['court']


def encode(px, path, limit, gamma, quality):
    """明るさを gamma 乗根で 8bit に収める。シェーダー側で limit·c^gamma に戻す。"""
    code = np.clip(px / limit, 0, 1) ** (1 / gamma)
    noise = np.random.default_rng(1).random(code.shape, 'f') - .5
    Image.fromarray(np.clip(np.round(code * 255 + noise * 0.8), 0, 255).astype('u1')).save(path, quality=quality, method=6)
    print(path.name, px.shape, 'mean', px.mean((0, 1)).round(3), 'max', px.max().round(2), path.stat().st_size, flush=True)


def preview(px, path, exposure=1.24):
    """ゲームと同じ階調（ACES）で見る確認用の画像。"""
    x = px * exposure / .6
    a = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]])
    b = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
    v = x @ a.T
    v = np.clip(((v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081)) @ b.T, 0, 1)
    v = np.where(v < .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
    Image.fromarray((v * 255).astype('u1')).save(path, quality=90)


# ---- 空の色。Blender の大気散乱モデルを全天球に描く ------------------------------
def start():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.view_settings.view_transform = 'Raw'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_mode = 'RGB'
    world = bpy.data.worlds.new('world')
    scene.world = world
    world.use_nodes = True
    return bpy, scene, world.node_tree


def shoot(bpy, scene, width, height, path):
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = 'Non-Color'
    px = np.empty(width * height * 4, 'f')
    image.pixels.foreach_get(px)
    bpy.data.images.remove(image)
    return px.reshape(height, width, 4)[::-1]


def dome(sky, out):
    bpy, scene, tree = start()
    air = tree.nodes.new('ShaderNodeTexSky')
    air.sky_type = 'MULTIPLE_SCATTERING'
    air.sun_disc = False
    air.sun_elevation, air.sun_rotation = math.radians(sky['elevation']), math.radians(sky['azimuth'])
    air.altitude, air.aerosol_density = sky['altitude'], sky.get('aerosol', 1)
    tree.links.new(air.outputs[0], tree.nodes['Background'].inputs[0])
    lens = bpy.data.cameras.new('camera')
    lens.type, lens.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    camera = bpy.data.objects.new('camera', lens)
    camera.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.cycles.samples = 4
    px = shoot(bpy, scene, 1024, 512, out / (name + '-dome.exr'))[..., :3]
    np.save(out / (name + '-dome.npy'), px)


def tamed(color, limit, power):
    """太陽のまわりだけを圧縮し、色を残す。"""
    return color * np.minimum(1, limit / np.maximum(color.mean(-1, keepdims=True), 1e-6)) ** power


def heaven(sky, rays, out):
    px = np.load(out / (name + '-dome.npy')).astype(float) * sky['scale']
    # 青に寄りすぎた空を、薄雲のある日の色へ少し戻す。
    px += (px.mean(-1, keepdims=True) - px) * sky.get('mute', 0)

    def look(r, least):
        r = r.copy()
        r[..., 1] = np.maximum(r[..., 1], least)
        return clouds.lookup(px, r / np.linalg.norm(r, axis=-1, keepdims=True))
    flat = rays.copy()
    flat[..., 1] = .02
    return tamed(look(rays, .012), 1.0, .55), tamed(look(flat, 0), .85, .7)


def haze(distance, reach):
    return (1 - np.exp(-(np.where(np.isfinite(distance), distance, 0) / reach) ** 1.25))[..., None]


def backdrop(rays, out, seed=1, steps=240):
    sky = layout[name]['sky']
    sun = clouds.direction(sky['azimuth'], sky['elevation'])
    above, horizon = heaven(sky, rays, out)
    light, shade = np.array(sky['sun']), np.array(sky['shade'])
    back, far = np.where(rays[..., 1:2] < 0, horizon * (1 - (1 - sky.get('below', 1)) * clouds.smooth(.02, .12, -rays[..., 1:2])), above), np.full(rays.shape[:2], np.inf)
    if 'peaks' in sky:
        rock, far = clouds.mountains(rays, sky['peaks'], sun, light * 1.1, shade * 1.7, sky.get('level', -900), green='level' in sky)
        fog = haze(far, sky['reach'])
        back = np.where(np.isfinite(far)[..., None], rock * (1 - fog) + horizon * fog, back)
    for cloud in sky['clouds']:
        o = clouds.layer(rays, cloud['field'], sun, light * cloud.get('gain', 1), shade * cloud.get('open', .8), shade * cloud.get('under', .3),
                         far=np.minimum(far, 80000), steps=steps, seed=seed)
        fog, see = haze(o[..., 4], cloud.get('reach', sky['reach'])), o[..., 3:4]
        back = o[..., :3] * (1 - fog) + horizon * fog * (1 - see) + back * see
    return back


def smoothed(render, passes):
    """粒を散らして何度か描き、平均する。画素の中でも視線をずらす。"""
    total = 0
    for i in range(passes):
        total = total + render(i)
    return total / passes


def calm(px, reach=13, soft=.0006):
    """雲を刻みながら進むときに出る薄い縞を、輪郭を残したままならす（ガイデッドフィルター）。"""
    from scipy.ndimage import uniform_filter
    code = np.log(np.maximum(px, 1e-4)).astype('f4')
    out = np.empty_like(code)
    for c in range(3):
        v = code[..., c]
        mean = uniform_filter(v, reach)
        spread = uniform_filter(v * v, reach) - mean * mean
        a = spread / (spread + soft)
        out[..., c] = uniform_filter(a, reach) * v + uniform_filter((1 - a) * mean, reach)
    return np.exp(out)


def airy(px, rays):
    """水平線近くのかすみに、晴れた日の青みを足す。"""
    tint = np.array(layout[name]['sky'].get('haze', (1, 1, 1)))
    return px * tint ** np.exp(-np.maximum(rays[..., 1:2], 0) / .16)


def paint_back(out, scale, passes):
    low = layout[name].get('low', layout['view']['low'])
    width, height = int(3072 * scale), int(3072 * scale * (high - low) / (2 * half))
    dx, dy = 2 * half / width, (high - low) / height
    rng = np.random.default_rng(4)

    def once(i):
        a, b = (rng.random(2) - .5)
        rays = clouds.view_rays(width, height, half, low, high)
        rays = rays / -rays[..., 2:3] + np.array([a * dx, b * dy, 0])
        return backdrop(rays / np.linalg.norm(rays, axis=-1, keepdims=True), out, i + 1)
    px = calm(smoothed(once, passes), max(3, round(13 * scale)))
    px = airy(px, clouds.view_rays(width, height, half, low, high))
    np.save(out / (name + '-back.npy'), px.astype('f4'))
    encode(px, out / (name + '-back.webp'), 16, 3, layout['quality'])
    preview(px, out / (name + '-back.jpg'))


def paint_env(out, scale):
    width, height = int(1024 * scale), int(512 * scale)
    rays = clouds.sphere_rays(width, height)
    px = backdrop(rays, out, steps=160)
    if 'water' in layout[name]['sky']:
        px[rays[..., 1] < 0] = layout[name]['sky']['water']
    # 足元には床の色が映る。
    drop = np.where(rays[..., 1] < 0, 1.4 / np.maximum(-rays[..., 1], 1e-4), 1e9)
    x, z = rays[..., 0] * drop, rays[..., 2] * drop
    inside = (np.abs(x) < court['x']) & (z > court['far']) & (z < 13)
    px[inside] = layout[name]['ground']
    np.save(out / (name + '-env.npy'), px.astype('f4'))
    encode(px, out / (name + '-env.webp'), 64, 4, 90)
    preview(px, out / (name + '-env.jpg'))


# ---- 足元 ---------------------------------------------------------------------
def G(x, y, z):
    return (x, -z, y)


class Set:
    """Blender の場面を組み立てる道具。"""

    def __init__(self, out):
        self.bpy, self.scene, self.tree = start()
        bpy = self.bpy
        px = np.load(out / (name + '-env.npy'))
        rgba = np.ones((*px.shape[:2], 4), 'f')
        rgba[..., :3] = px[::-1]
        image = bpy.data.images.new('env', px.shape[1], px.shape[0], float_buffer=True)
        image.colorspace_settings.name = 'Non-Color'
        image.pixels.foreach_set(rgba.ravel())
        image.pack()
        env = self.tree.nodes.new('ShaderNodeTexEnvironment')
        env.image = image
        turn = self.tree.nodes.new('ShaderNodeMapping')
        turn.inputs['Rotation'].default_value = (0, 0, 0)
        at = self.tree.nodes.new('ShaderNodeTexCoord')
        self.tree.links.new(at.outputs['Generated'], turn.inputs[0])
        self.tree.links.new(turn.outputs[0], env.inputs[0])
        self.tree.links.new(env.outputs[0], self.tree.nodes['Background'].inputs[0])
        self.sky = self.tree.nodes['Background'].inputs[1]
        # Blender の全天球画像は中央が +y、つまりゲームの奥（-z）を向く。
        turn.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
        sky = layout[name]['sky']
        lamp = bpy.data.lights.new('sun', 'SUN')
        lamp.angle = math.radians(.53)
        lamp.energy = 1
        lamp.color = [math.pi * c for c in sky['sun']]
        self.sun = bpy.data.objects.new('sun', lamp)
        from mathutils import Vector
        self.sun.rotation_euler = Vector(G(*clouds.direction(sky['azimuth'], sky['elevation']))).to_track_quat('Z', 'Y').to_euler()
        self.scene.collection.objects.link(self.sun)

    def material(self, title, color=(.5,) * 3, rough=.6, metal=0):
        m = self.bpy.data.materials.new(title)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*color, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        return m

    def mesh(self, title, vertices, faces, material=None, smooth=False):
        me = self.bpy.data.meshes.new(title)
        me.from_pydata(vertices, [], faces)
        if smooth:
            me.polygons.foreach_set('use_smooth', [True] * len(faces))
        if material:
            me.materials.append(material)
        o = self.bpy.data.objects.new(title, me)
        self.scene.collection.objects.link(o)
        return o

    def boxes(self, title, items, material):
        """items は (中心, 半寸)。ゲーム座標。"""
        v, f = [], []
        for c, h in items:
            at = len(v)
            v += [G(c[0] + a * h[0], c[1] + b * h[1], c[2] + d * h[2]) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
            f += [[at + i for i in q] for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
        return self.mesh(title, v, f, material)

    def table(self):
        """影だけを落とす卓球台。ゲームと同じ形を models.bin から読み、脚の接地を合わせる。"""
        dark = self.material('table', (.02, .03, .05), .5)
        data = (here.parent / 'public/models.bin').read_bytes()
        head = int.from_bytes(data[:4], 'little')
        index = json.loads(data[4:4 + head])
        v, f = [], []
        for part in ('tableRim', 'tableLegs', 'tablePosts'):
            shape = index[part]
            n, at = shape['vertices'], 4 + head + shape['at']
            points = np.frombuffer(data, '<u2', n * 3, at).reshape(-1, 3) / 65535 * shape['size'] + shape['lo']
            at += -(-n * 6 // 4) * 4 + -(-n * 3 // 4) * 4 + n * 8
            faces = np.frombuffer(data, '<u4' if n > 65535 else '<u2', shape['triangles'] * 3, at).reshape(-1, 3)
            f += (faces.astype(int) + len(v)).tolist()
            v += [G(*p) for p in points]
        frame = self.mesh('frame', v, f, dark)
        frame.visible_camera = False
        o = self.boxes('table', [((0, .99, 0), (1.6, .03, 2.5))], dark)
        o.visible_camera = False
        frame.parent = o
        return o

    def camera(self, width, height, bottom, top):
        lens = self.bpy.data.cameras.new('camera')
        o = self.bpy.data.objects.new('camera', lens)
        self.scene.collection.objects.link(o)
        self.scene.camera = o
        o.location = G(*eye)
        o.rotation_euler = (math.pi / 2, 0, 0)
        lens.sensor_width, lens.sensor_fit = 36, 'HORIZONTAL'
        lens.lens = 18 / half
        lens.shift_y = (top + bottom) / 2 / (2 * half)
        lens.clip_end = 500

    def render(self, width, height, path, samples, sky, sun, alpha=False):
        c = self.scene.cycles
        c.samples = samples
        c.use_denoising = True
        c.use_adaptive_sampling = True
        c.adaptive_threshold = .02
        c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 5, 3, 2, 24
        c.sample_clamp_indirect = 4
        self.scene.render.film_transparent = True
        self.scene.render.image_settings.color_mode = 'RGBA'
        self.sky.default_value = sky
        self.sun.hide_render = not sun
        return shoot(self.bpy, self.scene, width, height, path)


def paint_floor(out, scale, samples):
    """空の光だけの画と、台の影を抜いた日なたの画を描く。後者との比から、影の中の明るさを書き出す。"""
    import nature_sets
    stage = Set(out)
    getattr(nature_sets, name)(stage)
    table = stage.table()
    top = layout['floorTop']
    width = int(3840 * scale)
    height = int(width * (top - low) / (2 * half))
    stage.camera(width, height, low, top)
    shade = stage.render(width, height, out / 'floor-sky.exr', samples, 1, False)
    for o in (table, *table.children):
        o.hide_render = True
    lit = stage.render(width, height, out / 'floor-sun.exr', max(16, samples // 2), 0, True)
    mask = shade[..., 3:4]
    whole = (shade[..., :3] + lit[..., :3]) / np.maximum(mask, 1e-3)
    np.save(out / (name + '-floor.npy'), np.concatenate([whole, shade[..., :3] / np.maximum(mask, 1e-3), mask], -1).astype('f4'))
    finish_floor(out)


def finish_floor(out):
    # lift は石や板の明るさの調整。比には影響しない。
    px = np.load(out / (name + '-floor.npy')) * layout[name].get('lift', 1)
    # 縁の欠けた画素は値が荒れるので、すぐ内側の色で外へ延ばす。
    solid = (np.load(out / (name + '-floor.npy'), mmap_mode='r')[..., 6:] > .97).astype('f4')
    if solid.min() < 1:
        px[..., :6] = np.concatenate([spread(px[..., i:i + 3] * solid, solid) for i in (0, 3)], -1)
    whole, shade = px[..., :3], px[..., 3:6]
    encode(whole, out / (name + '-floor.webp'), 16, 3, layout['quality'])
    ratio = np.clip(shade.mean(-1) / np.maximum(whole.mean(-1), 1e-4), 0, 1)
    im = Image.fromarray((ratio * 255).astype('u1'))
    im = im.resize((im.width // 3, im.height // 3), Image.BOX)
    im.save(out / (name + '-shade.webp'), quality=92, method=6)
    preview(whole, out / (name + '-floor.jpg'))
    print('shade', ratio.mean().round(3), (shade.mean((0, 1)) / whole.mean((0, 1))).round(3), (out / (name + '-shade.webp')).stat().st_size)


# ---- 森。遠景・中ほど・手前を分けて描き、カメラが動くと重なりがずれるようにする -----------------
def spread(color, alpha):
    """透明な画素へ、縁の色をにじませておく。縮小したときに黒い縁が出ない。"""
    from scipy.ndimage import gaussian_filter
    out, hole = color * (alpha > .02), alpha < .5
    weight = (alpha >= .5).astype('f4')
    fill, total = np.zeros_like(color), np.zeros_like(alpha)
    for r in (2, 8, 40):
        w = gaussian_filter(weight, (r, r, 0))
        fill = np.where(total > 0, fill, gaussian_filter(color * weight, (r, r, 0)) / np.maximum(w, 1e-6))
        total = np.where(total > 0, total, w > 1e-3)
    return np.where(hole, fill, out)


def paint_woods(out, scale, samples, parts):
    import nature_sets
    look = layout['forest']
    bpy = None
    rays = clouds.sphere_rays(1024, 512)
    above, _ = heaven(look['sky'], rays, out)
    np.save(out / 'forest-env.npy', np.where(rays[..., 1:2] < 0, .02, above).astype('f4'))
    stage = Set(out)
    nature_sets.forest(stage)
    bpy, scene = stage.bpy, stage.scene
    gain, boost = look['gain'], look['boost']

    def members(key):
        return list(stage.layers[key].objects)

    def show(*keys, cut=()):
        for key in stage.layers:
            for o in members(key):
                o.visible_camera = key in keys or key in cut
                o.is_holdout = key in cut

    def distance(width, height, path):
        flat = bpy.data.materials.new('distance')
        flat.use_nodes = True
        t = flat.node_tree
        t.nodes.clear()
        glow, end = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial')
        t.links.new(t.nodes.new('ShaderNodeCameraData').outputs['View Distance'], glow.inputs[1])
        t.links.new(glow.outputs[0], end.inputs[0])
        layer = scene.view_layers[0]
        layer.material_override = flat
        scene.cycles.use_denoising = False
        keep = scene.world.node_tree.nodes['Background'].inputs[1].default_value
        bounces = scene.cycles.max_bounces
        scene.cycles.samples, scene.cycles.max_bounces = 6, 0
        scene.cycles.sample_clamp_direct = 0
        px = shoot(bpy, scene, width, height, path)
        layer.material_override, scene.cycles.max_bounces = None, bounces
        return px[..., 0] / np.maximum(px[..., 3], 1e-3)

    for part, wide, cut in (('far', 2048, ()), ('mid', 2560, ('floor', 'near')), ('near', 3072, ('floor',))):
        if part not in parts:
            continue
        began = time.time()
        width = int(wide * scale)
        height = int(width * (high - low) / (2 * half))
        stage.camera(width, height, low, high)
        show(part, *(('floor',) if part == 'far' else ()), cut=cut if part != 'mid' else ('floor',))
        px = stage.render(width, height, out / (part + '.exr'), samples, boost, True)
        far = distance(width, height, out / 'distance.exr')
        alpha = np.clip(px[..., 3:4], 0, 1)
        color = px[..., :3] / np.maximum(alpha, 1e-3) * gain
        np.save(out / f'forest-{part}.npy', np.concatenate([color, alpha, far[..., None]], -1).astype('f4'))
        finish_woods(out, part)
        print(part, round(time.time() - began), 's', flush=True)

    if 'env' in parts:
        for key in stage.layers:
            for o in members(key):
                o.visible_camera, o.is_holdout = True, False
        lens = scene.camera.data
        lens.type, lens.panorama_type = 'PANO', 'EQUIRECTANGULAR'
        lens.shift_y = 0
        scene.camera.location = G(0, 1.7, 0)
        px = stage.render(1024, 512, out / 'env.exr', max(48, samples), boost, True)
        color = px[..., :3] * gain + above * 1.2 * (1 - px[..., 3:4])
        np.save(out / 'forest-env2.npy', color.astype('f4'))
        encode(color, out / 'forest-env.webp', 64, 4, 90)
        preview(color, out / 'forest-env.jpg')

    if 'floor' in parts:
        # 足元は、空の光と日なたを分ける。日の当たり方は選手と台にも使う。
        show('floor')
        table = stage.table()
        top = look['floorTop']
        width = int(3840 * scale)
        height = int(width * (top - low) / (2 * half))
        stage.camera(width, height, low, top)
        shade = stage.render(width, height, out / 'floor-sky.exr', samples, boost, False)
        for o in (table, *table.children):
            o.hide_render = True
        lit = stage.render(width, height, out / 'floor-sun.exr', max(24, samples // 2), 0, True)
        mask = np.maximum(shade[..., 3:4], 1e-3)
        np.save(out / 'forest-floor.npy', np.concatenate([(shade[..., :3] + lit[..., :3]) / mask * gain, shade[..., :3] / mask * gain, mask], -1).astype('f4'))
        finish_floor(out)

    if 'leaves' in parts:
        # 太陽から見て、葉の隙間がどこにあるか。y=0 の面での日当たりを真上から焼き付ける。
        size = 512
        white = stage.material('white', (1, 1, 1), 1)
        sheet = stage.mesh('sheet', [G(-7, .9, 9), G(7, .9, 9), G(7, .9, -9), G(-7, .9, -9)], [(0, 1, 2, 3)], white)
        show()
        for o in members('near') + members('floor'):
            o.hide_render = True
        sheet.visible_camera = True
        lens = bpy.data.cameras.new('above')
        lens.type, lens.ortho_scale = 'ORTHO', 18
        o = bpy.data.objects.new('above', lens)
        o.location = G(0, 8, 0)
        scene.collection.objects.link(o)
        scene.camera = o
        px = stage.render(size, size, out / 'leaves.exr', 64, 0, True)
        level = px[..., :3].mean(-1)
        np.save(out / 'forest-leaves.npy', level.astype('f4'))
        finish_leaves(out)


def finish_woods(out, part):
    """奥行きに合わせてもやをかけ、書き出す。描き直さずに濃さだけを変えられる。"""
    look = layout['forest']
    px = np.load(out / f'forest-{part}.npy')
    color, alpha, far = px[..., :3], px[..., 3:4], px[..., 4:5]
    view = clouds.view_rays(px.shape[1], px.shape[0], half, low, high)
    # 日の差す側ほど、もやが明るい。
    toward = clouds.smooth(.45, 1.0, view @ clouds.direction(look['sky']['azimuth'], look['sky']['elevation']))[..., None]
    mist = np.array(look['fog']) * (1 + 1.5 * toward)
    thick = 1 - np.exp(-np.maximum(far - 13, 0) / look['reach'])
    color = color * (1 - thick) + mist * thick
    color = color * alpha + mist * (1 - alpha) if part == 'far' else spread(color, alpha)
    px = np.concatenate([color, alpha], -1).astype('f4')
    code = np.clip(px[..., :3] / 16, 0, 1) ** (1 / 3)
    noise = np.random.default_rng(1).random(code.shape, 'f') - .5
    rgb = np.clip(np.round(code * 255 + noise * .8), 0, 255).astype('u1')
    path = out / f'forest-{part}.webp'
    if part == 'far':
        Image.fromarray(rgb).save(path, quality=88, method=6)
    else:
        a = (px[..., 3:] * 255).round().astype('u1')
        Image.fromarray(np.concatenate([rgb, a], -1)).save(path, quality=86, alpha_quality=80, method=6, exact=True)
    preview(px[..., :3] * px[..., 3:] + .05 * (1 - px[..., 3:]), out / f'forest-{part}.jpg')
    print(path.name, px.shape, path.stat().st_size, flush=True)


def finish_leaves(out):
    level = np.load(out / 'forest-leaves.npy')
    level = np.clip(level / np.percentile(level, 99.5), 0, 1)
    Image.fromarray((level * 255).astype('u1')).save(out / 'forest-leaves.webp', quality=88, method=6)
    print('leaves', level.mean().round(3))


if __name__ == '__main__':
    name, job = sys.argv[1:3]
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else here / 'render'
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
    samples = int(sys.argv[5]) if len(sys.argv) > 5 else 96
    out.mkdir(exist_ok=True)
    began = time.time()
    if job in ('dome', 'all') or not (out / (name + '-dome.npy')).exists():
        dome(layout[name]['sky'], out)
    if name == 'forest' and job == 'grade':
        for part in ('far', 'mid', 'near'):
            finish_woods(out, part)
        sys.exit()
    if name == 'forest':
        paint_woods(out, scale, samples, ('far', 'mid', 'near', 'env', 'floor', 'leaves') if job == 'all' else job.split(','))
        sys.exit()
    if job in ('back', 'all'):
        paint_back(out, scale, max(1, samples // 32))
    if job in ('env', 'all'):
        paint_env(out, 1)
    if job in ('floor', 'all'):
        paint_floor(out, scale, samples)
    print(name, job, round(time.time() - began), 's')
