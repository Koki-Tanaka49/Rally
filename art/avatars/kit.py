"""アバターの造形に共通する道具。体の寸法、素材、衣服と頭髪の作り方を持つ。

座標はゲームの骨格（public/athlete.js）に合わせる。
  胴と腰: 原点は胸の中心。肩は (±0.204, 0.035, 0)、股関節は (±0.112, -0.516, 0)
  頭:     原点は首の付け根から見て (0, 0.335, 0.064)。顔は +Z
  手足:   +Y が胴側、X がヒンジ軸、長さは腕が 0.46、脚が 0.52。左側として作り、右側は鏡映する
  靴:     足首が原点、つま先が +Z、底は y=-0.108
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent.parent))
from sdf import *

# 表面の細かな凹凸。番号は public/models.js の attire と揃える。
PLAIN, CLOTH, LEATHER, HAIR, ROCK, FUR, SCALES, HAMMERED, CRYSTAL, SKIN, LACED = range(11)


def mat(color, rough=0.5, metal=0.0, glow=0, team=0, grain=PLAIN):
    """color は 0〜1 の線形の値か、#rrggbb。team=1 でチームカラーに染まり、glow=1 で光る。"""
    if isinstance(color, str):
        color = tuple((int(color[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
    return color, rough, metal, glow, team, grain


def cloth(color, rough=0.82, **k):
    return mat(color, rough, grain=CLOTH, **k)


TEAM = mat((1, 1, 1), 0.27, team=1)
TEAMCLOTH = cloth((1, 1, 1), team=1)
LAMP = mat((1, 1, 1), 0.4, glow=1, team=1)
STEEL = mat((0.60, 0.61, 0.63), 0.27, 1.0)
DARKSTEEL = mat((0.18, 0.185, 0.20), 0.36, 1.0)
GOLD = mat((0.95, 0.60, 0.20), 0.26, 1.0)
RUBBER = mat((0.022, 0.022, 0.024), 0.78)
WHITE = mat((0.72, 0.73, 0.74), 0.30)
BLACK = mat((0.020, 0.021, 0.025), 0.30)


class Avatar:
    def __init__(self, name):
        self.name, self.parts, self.chains = name, {}, {}

    def part(self, name, *components, step=0.004, reach=0.09):
        """components は (形, 素材[, 細かさ]) の並び。"""
        self.parts[name] = (step, [(*c, 1.0)[:3] for c in components], reach)

    def soft(self, name, anchor, chains, *components, step=0.004, spring=0.12, drag=0.08, weight=1.0, reach=0.05):
        """揺れる部品。chains は付け根から先へ並べた節の座標で、anchor（head か body）の座標で書く。"""
        self.part(name, *components, step=step, reach=reach)
        self.chains[name] = dict(anchor=anchor, spring=spring, drag=drag, weight=weight,
                                 chains=[[list(map(float, p)) for p in chain] for chain in chains])


# ---- 形の道具 ---------------------------------------------------------------
def below(h):
    return lambda x, y, z: y - h


def above(h):
    return lambda x, y, z: h - y


def ahead(h):
    return lambda x, y, z: h - z


def behind(h):
    return lambda x, y, z: z - h


def between(y0, y1):
    return lambda x, y, z: np.maximum(y0 - y, y - y1)


def path(points, radii, k=0.012, flat=None):
    """折れ線に沿って太さの変わる管。flat=(軸, 倍率) で平たくつぶす。"""
    pts = [np.array(p, F) for p in points]
    radii = radii if np.ndim(radii) else [radii] * len(pts)
    segments = [capsule(a, b, ra, rb) for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:])]
    return union(*segments, k=k) if len(segments) > 1 else segments[0]


def curve(points, n=9):
    """通る点を滑らかに結び、n 個の点に直す。"""
    from scipy.interpolate import CubicSpline
    p = np.array(points, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return CubicSpline(t, p, axis=0)(np.linspace(0, t[-1], n))


def lock(points, width, thick=None, n=8, tip=0.10):
    """毛束。根元が太く、先へ細くなる。"""
    p = curve(points, n)
    s = np.linspace(0, 1, n)
    r = width * np.clip(np.minimum(1, 0.55 + 2.2 * s) * (1 - s ** 2.2) + tip * s, 0.001, None)
    return path(p, list(r), k=0.006)


def ribbon(points, width, thick, up=(0, 0, 1), n=12, taper=None):
    """帯。points に沿い、up の向きに平たい。"""
    p = curve(points, n).astype(F)
    up = np.array(up, F)

    def f(x, y, z):
        best = None
        for i in range(n - 1):
            a, b = p[i], p[i + 1]
            d = b - a
            l = np.linalg.norm(d)
            d = d / l
            u = up - d * (up @ d)
            u /= np.linalg.norm(u)
            w = np.cross(d, u)
            q = [x - (a[0] + b[0]) / 2, y - (a[1] + b[1]) / 2, z - (a[2] + b[2]) / 2]
            dot = lambda v: q[0] * v[0] + q[1] * v[1] + q[2] * v[2]
            half = width if taper is None else width * np.interp((i + .5) / (n - 1), *taper)
            e = [np.abs(dot(d)) - l / 2 - thick * .3, np.abs(dot(w)) - half + thick, np.abs(dot(u)) - thick * .1]
            g = length(*(np.maximum(v, 0) for v in e)) + np.minimum(np.maximum(np.maximum(e[0], e[1]), e[2]), 0) - thick * .9
            best = g if best is None else smin(best, g, thick)
        return best
    return f


def folds(f, amp, freq=34, slant=0.6, seed=0.0, lo=-9, hi=9, soft=0.06):
    """布のしわ。lo〜hi の高さに寄せる。"""
    def g(x, y, z):
        a = np.arctan2(x, z + 1e-6)
        wave = np.sin(freq * (y + slant * 0.09 * np.sin(a + seed)) + 1.7 * np.sin(2 * a + seed * 2.1) + seed)
        ridge = 1 - np.abs(wave) ** 0.8
        near = 1 / (1 + np.exp(-(y - lo) / soft * 4)) / (1 + np.exp((y - hi) / soft * 4))
        return f(x, y, z) - amp * near * (ridge - 0.4)
    return g


def tiers(f, pitch, amp, top=0.0, slope=0.0):
    """重なり合う小札の段。下の縁が外へ張り出す。"""
    def g(x, y, z):
        u = (top - y + slope * np.abs(x)) / pitch
        u = u - np.floor(u)
        return f(x, y, z) - amp * np.where(u < 0.9, u / 0.9, (1 - u) / 0.1)
    return g


def star(c, r, spikes, inner, half, axis='z', turnby=0.0):
    pts = []
    for i in range(spikes * 2):
        a = np.pi * i / spikes + turnby
        q = r if i % 2 == 0 else inner
        pts.append([c[0] + q * np.sin(a), c[1] + q * np.cos(a)])
    return polygon(pts, half, 0.002, axis, c[2])


# ---- 人の体 -----------------------------------------------------------------
def bust(shoulder=0.200, chest=0.185, waist=0.130, depth=0.120, belly=0.100, power=2.35, neck=0.066, hip=0.150):
    """首の付け根から腰までの胴。"""
    return loft([[-0.50, hip, belly + 0.012, -0.004], [-0.42, (hip + waist) / 2 + .004, belly + 0.002, 0.000], [-0.32, waist, belly - 0.004, 0.004],
                 [-0.20, (waist + chest) / 2 + 0.006, (depth + belly) / 2, 0.006], [-0.08, chest, depth, 0.006], [0.02, shoulder, depth * 0.95, 0.0],
                 [0.075, shoulder * 0.93, depth * 0.82, -0.006], [0.115, shoulder * 0.66, depth * 0.66, -0.006], [0.15, neck * 1.25, 0.068, 0.004], [0.185, neck, 0.062, 0.016]], power)


def seat(hip=0.160, depth=0.118, power=2.4):
    """腰から股まで。"""
    return union(loft([[-0.585, 0.075, 0.075, -0.004], [-0.545, 0.128, depth * 0.92, -0.008], [-0.49, hip, depth, -0.008],
                       [-0.43, hip * 0.97, depth * 0.95, -0.004], [-0.38, hip * 0.88, depth * 0.88, 0.0]], power),
                 mirror(ball((0.106, -0.525, -0.004), 0.092)), k=0.05)


def neckline(r=0.054, top=0.27):
    return capsule((0, 0.10, 0.004), (0, top, 0.046), r * 1.08, r)


def limbtube(rows, power=2.1, y0=-0.24, y1=0.24):
    """手足を包む筒。両端は丸めて、関節で隣の部品に重ねる。"""
    return loft([[y, w, d, c] for y, w, d, c in rows], power)


def upper_arm(r=0.066, power=2.1):
    return union(limbtube([[-0.25, r * .78, r * .80, 0], [-0.12, r * .90, r * .95, 0], [0.03, r * 1.0, r * 1.10, 0.002], [0.14, r * 1.12, r * 1.18, 0], [0.235, r * 1.02, r * 1.05, 0], [0.29, r * .62, r * .62, 0]], power), ball((0, -0.23, 0), r * .80), k=0.02)


def lower_arm(r=0.055, wrist=0.036, power=2.1):
    return union(limbtube([[-0.215, wrist, wrist, 0], [-0.12, wrist * 1.12, wrist * 1.2, 0], [0.04, r * .96, r * 1.02, 0.002], [0.14, r * 1.04, r * 1.08, 0.002], [0.235, r * .98, r * .98, 0]], power), ball((0, 0.23, 0), r * .98), k=0.02)


def upper_leg(r=0.094, power=2.15):
    return union(limbtube([[-0.27, r * .72, r * .76, 0.006], [-0.14, r * .84, r * .92, 0.008], [0.02, r * .98, r * 1.10, 0.006], [0.15, r * 1.05, r * 1.16, 0], [0.24, r * .98, r * 1.05, 0], [0.30, r * .6, r * .6, 0]], power), ball((0, -0.26, 0.004), r * .73), k=0.02)


def lower_leg(r=0.074, ankle=0.046, power=2.1):
    return union(limbtube([[-0.24, ankle, ankle * 1.08, 0.002], [-0.14, ankle * 1.12, ankle * 1.24, -0.004], [0.02, r * .94, r * 1.12, -0.014], [0.12, r * 1.0, r * 1.16, -0.012], [0.22, r * .90, r * .94, 0]], power), ball((0, 0.255, 0.004), r * .92), k=0.02)


def head_skin(jaw=1.0, chin=1.0):
    """あごと鼻筋のある人の顔。目もとは眼鏡や面で隠す前提で、くぼみだけを作る。"""
    skull = union(ellipsoid((0, 0.040, -0.014), (0.098, 0.112, 0.120)), ellipsoid((0, -0.050, 0.022), (0.076 * jaw, 0.088, 0.086)), k=0.05)
    f = union(skull, ellipsoid((0, -0.116, 0.066), (0.032 * jaw, 0.020 * chin, 0.026)), k=0.045)
    f = union(f, mirror(ball((0.054, -0.012, 0.068), 0.022)), k=0.045)
    f = union(f, capsule((-0.036, 0.030, 0.098), (0.036, 0.030, 0.098), 0.011), k=0.03)
    f = cut(f, mirror(ellipsoid((0.036, 0.008, 0.124), (0.022, 0.013, 0.020))), k=0.022)
    nose = union(capsule((0, 0.016, 0.106), (0, -0.030, 0.128), 0.0075, 0.0105), mirror(ellipsoid((0.0115, -0.034, 0.116), (0.0085, 0.0075, 0.011))), k=0.010)
    f = union(f, nose, k=0.016)
    f = union(f, ellipsoid((0, -0.072, 0.096), (0.030, 0.022, 0.016)), k=0.025)
    f = cut(f, capsule((-0.022, -0.0715, 0.1155), (0.022, -0.0715, 0.1155), 0.0022), k=0.006)
    ear = cut(ellipsoid((0.101, -0.004, -0.010), (0.011, 0.032, 0.020)), ellipsoid((0.112, 0.000, -0.004), (0.008, 0.020, 0.011)), k=0.006)
    return union(f, mirror(turn(ear, 'x', 0.2, (0.1, 0, -0.01))), k=0.010)


lips = union(cut(ellipsoid((0, -0.0665, 0.1100), (0.022, 0.0055, 0.0085)), ball((0, -0.057, 0.120), 0.006), k=0.006),
             ellipsoid((0, -0.0775, 0.1085), (0.0195, 0.0065, 0.0090)), k=0.003)


def glove(av, palm, finger, back=None, big=1.0):
    """手。指は3節で曲がる。back は甲に載せる装甲の素材。"""
    b = big
    hand = union(box((0, 0, -0.004), (0.060 * b, 0.025 * b, 0.058), 0.024), cylinder((0, 0, -0.066), 0.036 * b, 0.026, 'z', 0.012), k=0.02)
    comps = [(hand, palm, 1.6)]
    if back:
        comps += [(both(grow(hand, 0.007), below(-0.004), lambda x, y, z: np.abs(z + 0.004) - 0.046, k=0.006), back, 1.5),
                  (union(*[ellipsoid(((i - 1.5) * 0.031 * b, -0.014, 0.056), (0.014 * b, 0.016 * b, 0.014)) for i in range(4)]), back, 1.5)]
    av.part('palm', *comps, step=0.003, reach=0.05)
    for name, l, r in (('finger0', 0.050, 0.0142), ('finger1', 0.036, 0.0134), ('finger2', 0.030, 0.0126)):
        r *= b
        seg = [capsule(((i - 1.5) * 0.031 * b, 0, -0.002), ((i - 1.5) * 0.031 * b, 0, l * (1 if i in (1, 2) else 0.93)), r, r * .95) for i in range(4)]
        comps = [(union(*seg), finger, 1.6)]
        if back:
            comps.append((both(grow(union(*seg), 0.003), below(-0.004), lambda x, y, z, l=l: np.abs(z - l * .45) - l * .30, k=0.003), back, 1.4))
        av.part(name, *comps, step=0.0028, reach=0.03)
    av.part('thumb', (capsule((0, 0, 0), (0, 0, 0.052), 0.0165 * b, 0.0145 * b), finger, 1.6), step=0.0028, reach=0.03)
    av.part('thumbTip', (capsule((0, 0, 0.002), (0, 0, 0.034), 0.0142 * b, 0.0125 * b), finger, 1.6), step=0.0028, reach=0.03)


def sneaker(av, upper, sole, accent, lace, high=0.0, chunky=1.0):
    outline = lambda x, y, z: (length(np.abs(x) / 0.086, (z - 0.066) / 0.180) - 1) * 0.084
    wedge = lambda x, y, z: y - (0.012 - 0.30 * np.clip(z - 0.03, 0, 0.2) + 0.06 * np.clip(-z, 0, .1))
    body = both(outline, wedge, above(-0.084), k=0.045)
    if high:
        body = union(body, loft([[-0.03, 0.062, 0.076, -0.004], [high, 0.056, 0.064, -0.006]], 2.2), k=0.03)
    w = 0.012 * chunky
    base = both(grow(outline, w), lambda x, y, z: y + 0.066 - 0.012 * (chunky - 1) - 0.10 * np.clip(z - .16, 0, .1), lambda x, y, z: -0.108 - y + 0.18 * np.clip(z - 0.17, 0, 0.1), k=0.014)
    tread = lambda x, y, z: np.maximum(np.abs(((z + 1) % 0.026) - 0.013) - 0.003, y + 0.094)
    side = both(grow(body, 0.0045), lambda x, y, z: np.abs(z - 0.03 + 0.9 * (y + 0.04)) - 0.013, lambda x, y, z: 0.036 - np.abs(x), below(-0.012), k=0.004)
    av.part('shoe', (cut(base, tread, k=0.002), sole, 1.2),
            (groove(groove(body, lambda x, y, z: z - 0.150 - 0.5 * np.abs(x), 0.002, 0.005), lambda x, y, z: z + 0.035 + 0.35 * y, 0.002, 0.005), upper, 1.3),
            (side, accent, 1.2),
            (union(*[both(grow(body, 0.0075), lambda x, y, z, i=i: np.abs(z - 0.066 - i * 0.021) - 0.0048, lambda x, y, z: np.abs(x) - 0.034, above(-0.05), k=0.004) for i in range(5)]), lace, 1.2))


def boot(av, leather, sole, trim=None, height=0.10, r=0.062, toe=None):
    outline = lambda x, y, z: (length(np.abs(x) / 0.080, (z - 0.062) / 0.176) - 1) * 0.078
    wedge = lambda x, y, z: y - (0.030 - 0.42 * np.clip(z - 0.02, 0, 0.2))
    body = union(both(outline, wedge, above(-0.092), k=0.05), loft([[-0.06, r * .98, r * 1.1, 0], [height, r, r * 1.08, -0.004]], 2.1), k=0.045)
    base = both(grow(outline, 0.006), below(-0.080), above(-0.108), k=0.008)
    base = cut(base, both(lambda x, y, z: np.abs(z - 0.012) - 0.022, below(-0.094), k=0.004), k=0.004)
    comps = [(folds(body, 0.004, 70, 1.0, 1.0, -0.02, 0.08), leather, 1.3), (base, sole)]
    if trim:
        comps.append((both(grow(body, 0.006), between(height - 0.026, height - 0.004), k=0.005), trim))
    if toe:
        comps.append((both(grow(body, 0.005), ahead(0.142), k=0.006), toe))
    av.part('shoe', *comps)
