"""スマホ画面にするラケットの表。赤いラバーと、画面の下端にのぞく板と柄を真上から描く。

  python art/face.py [出力先] [サンプル数] [幅]

画面の幅を1とし、ラバーの下端を y=0 に置く。rubber.webp は y>0、grip.webp は y<0 の部分。
画面の縦横比は機種ごとに違うので、CSSではラバーを上へ、柄を下へ伸ばして境目で合わせる。
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

out = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / 'render')
samples = int(sys.argv[2]) if len(sys.argv) > 2 else 64
out.mkdir(exist_ok=True, parents=True)
WIDTH = int(sys.argv[3]) if len(sys.argv) > 3 else 1080   # 出力の幅(px)
UP, DOWN = 2.4, .62   # 境目から上下に描く長さ

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def shade(name, color, rough, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .22
    return m, t, b


def grain(t, scale, stops):
    """縦に伸ばしたノイズの木目。色の出力を返す。"""
    at = t.nodes.new('ShaderNodeTexCoord')
    stretch = t.nodes.new('ShaderNodeMapping')
    stretch.inputs['Scale'].default_value = scale
    noise = t.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1
    noise.inputs['Detail'].default_value = 8
    ramp = t.nodes.new('ShaderNodeValToRGB')
    for e, (p, c) in zip(ramp.color_ramp.elements, stops):
        e.position, e.color = p, (*c, 1)
    t.links.new(at.outputs['Object'], stretch.inputs[0])
    t.links.new(stretch.outputs[0], noise.inputs['Vector'])
    t.links.new(noise.outputs[0], ramp.inputs[0])
    return ramp.outputs[0]


def add(name, vertices, faces, material, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(vertices, [], faces)
    if material:
        me.materials.append(material)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def slab(name, outline, bottom, top, material, bevel):
    n = len(outline)
    v = [(x, y, bottom) for x, y in outline] + [(x, y, top) for x, y in outline]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = add(name, v, f, material)
    b = o.modifiers.new('bevel', 'BEVEL')
    b.width, b.segments, b.limit_method = bevel, 4, 'ANGLE'
    return o


# ---- ラバー。シートの下にある粒が、表面にわずかに浮く。
red, t, b = shade('rubber', (.56, .0022, .010), .46, .06)
b.inputs['Specular IOR Level'].default_value = .22
pitch = 1 / 40
size = 2160
y, x = np.mgrid[0:size, 0:size] / size
row = pitch * 3 ** .5 / 2
best = np.full((size, size), 9.)
near = np.round(y / row)
for k in (-1, 0, 1):
    r = near + k
    shift = (r % 2) * pitch / 2
    best = np.minimum(best, np.hypot((x - shift + pitch / 2) % pitch - pitch / 2, y - r * row))
bump = np.clip((pitch * .36 - best) / (pitch * .10) + .5, 0, 1)
bump = bump * bump * (3 - 2 * bump)
dots = bpy.data.images.new('dots', size, size, float_buffer=True, is_data=True)
dots.pixels.foreach_set(np.repeat(bump[..., None], 4, 2).astype('f').ravel())
at = t.nodes.new('ShaderNodeTexCoord')
tex = t.nodes.new('ShaderNodeTexImage')
tex.image = dots
raised = t.nodes.new('ShaderNodeBump')
raised.inputs['Strength'].default_value = .13
raised.inputs['Distance'].default_value = .0012
t.links.new(at.outputs['Object'], tex.inputs['Vector'])
t.links.new(tex.outputs['Color'], raised.inputs['Height'])
t.links.new(raised.outputs[0], b.inputs['Normal'])
slab('rubber', [(-.8, 0), (.8, 0), (.8, 3), (-.8, 3)], .004, .052, red, .008)

# ---- 板。画面の両端から柄へ向かって絞る。
ply, t, b = shade('ply', (.6, .38, .18), .5, .25)
t.links.new(grain(t, (75, 2.2, 30), [(.3, (.44, .215, .075)), (.7, (.74, .45, .20))]), b.inputs['Base Color'])
s = np.linspace(0, 1, 40)
curve = np.stack([.62 - .425 * (s * s * (3 - 2 * s)) ** .8, -.03 - .28 * s], 1)
outline = [(.8, 1), (.8, -.03), *map(tuple, curve), (.195, -1.2)]
slab('blade', [(-x, y) for x, y in outline] + [(x, y) for x, y in outline[::-1]], -.09, 0, ply, .010)

# ---- 柄。中央の木目を濃紺と細い白木ではさむ。
nx, ny = 361, 700
u, v = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(0, 1, ny))
yy = -.085 - 1.1 * v - .02 * (1 - u * u) * (1 - v)
half = .186 + .030 * np.exp(-((yy + .085) / .08) ** 2) + .02 * np.clip(-yy - .3, 0, 1)
xx = u * half
side = np.clip((1 - np.abs(u)) * half / .085, 0, 1)
end = np.clip((v * 1.1) / .05, 0, 1)
zz = .13 * np.sqrt(1 - (1 - side) ** 2) * (.35 + .65 * np.sqrt(1 - (1 - end) ** 2)) * np.minimum(1, end * 30)
quads = np.arange(nx * ny).reshape(ny, nx)
faces = np.stack([quads[1:, :-1], quads[1:, 1:], quads[:-1, 1:], quads[:-1, :-1]], -1).reshape(-1, 4)
handle = add('handle', np.stack([xx, yy, zz], -1).reshape(-1, 3).tolist(), faces.tolist(), None, True)
core, t, b = shade('core', (.5, .3, .1), .38, .5)
t.links.new(grain(t, (90, 2.5, 30), [(.3, (.27, .115, .040)), (.7, (.52, .27, .11))]), b.inputs['Base Color'])
navy = shade('navy', (.006, .013, .050), .34, .5)[0]
pale = shade('pale', (.72, .52, .30), .42, .4)[0]
for m in (core, navy, pale):
    handle.data.materials.append(m)
mid = np.abs(u[0, :-1] + u[0, 1:]) / 2
band = np.where(mid < .40, 0, np.where(mid < .47, 2, 1))
handle.data.polygons.foreach_set('material_index', np.tile(band, ny - 1).astype('i'))

floor, _, b = shade('floor', (.006, .010, .024), 1)
b.inputs['Specular IOR Level'].default_value = 0
add('floor', [(-3, -3, -.5), (3, -3, -.5), (3, 5, -.5), (-3, 5, -.5)], [(0, 1, 2, 3)], floor)


def area(at, to, size, power, color):
    light = bpy.data.lights.new('area', 'AREA')
    light.shape, light.size, light.energy, light.color = 'DISK', size, power, color
    o = bpy.data.objects.new('area', light)
    o.location = at
    from mathutils import Vector
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y')
    scene.collection.objects.link(o)


area((-2.2, 4.2, 5), (0, .6, 0), 2.4, 400, (1, .95, .89))
area((2.6, -.8, 1.6), (0, -.2, 0), 1.0, 14, (.55, .72, 1))
scene.world = bpy.data.worlds.new('world')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .8, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .10

cam = bpy.data.cameras.new('cam')
cam.type = 'ORTHO'
cam.ortho_scale = UP + DOWN
eye = bpy.data.objects.new('cam', cam)
eye.location = (0, (UP - DOWN) / 2, 6)
scene.collection.objects.link(eye)
scene.camera = eye
scene.render.engine = 'CYCLES'
scene.cycles.samples = samples
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = WIDTH, round(WIDTH * (UP + DOWN))
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(out / 'face.png')
bpy.ops.render.render(write_still=True)

im = Image.open(out / 'face.png').convert('RGB')
edge = round(WIDTH * UP)
im.crop((0, 0, WIDTH, edge)).save(out / 'rubber.webp', quality=82, method=6)
im.crop((0, edge, WIDTH, im.height)).save(out / 'grip.webp', quality=84, method=6)
