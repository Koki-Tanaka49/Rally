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
def seat(hip=0.160, depth=0.118, power=2.4):
    """腰から股まで。"""
    return union(loft([[-0.585, 0.075, 0.075, -0.004], [-0.545, 0.128, depth * 0.92, -0.008], [-0.49, hip, depth, -0.008],
                       [-0.43, hip * 0.97, depth * 0.95, -0.004], [-0.38, hip * 0.88, depth * 0.88, 0.0]], power),
                 mirror(ball((0.106, -0.525, -0.004), 0.092)), k=0.05)


def limbtube(rows, power=2.1, y0=-0.24, y1=0.24):
    """手足を包む筒。両端は丸めて、関節で隣の部品に重ねる。"""
    return loft([[y, w, d, c] for y, w, d, c in rows], power)


def lengthened(rows, k):
    return [[y * k, *rest] for y, *rest in rows]


def upper_arm(r=0.066, power=2.1, long=0.46):
    return union(limbtube(lengthened([[-0.25, r * .78, r * .80, 0], [-0.12, r * .90, r * .95, 0], [0.03, r * 1.0, r * 1.10, 0.002], [0.14, r * 1.12, r * 1.18, 0], [0.235, r * 1.02, r * 1.05, 0], [0.29, r * .62, r * .62, 0]], long / 0.46), power), ball((0, -0.23 * long / 0.46, 0), r * .80), k=0.02)


def lower_arm(r=0.055, wrist=0.036, power=2.1, long=0.46):
    return union(limbtube(lengthened([[-0.215, wrist, wrist, 0], [-0.12, wrist * 1.12, wrist * 1.2, 0], [0.04, r * .96, r * 1.02, 0.002], [0.14, r * 1.04, r * 1.08, 0.002], [0.235, r * .98, r * .98, 0]], long / 0.46), power), ball((0, 0.23 * long / 0.46, 0), r * .98), k=0.02)


def upper_leg(r=0.094, power=2.15, long=0.52):
    return union(limbtube(lengthened([[-0.27, r * .72, r * .76, 0.006], [-0.14, r * .84, r * .92, 0.008], [0.02, r * .98, r * 1.10, 0.006], [0.15, r * 1.05, r * 1.16, 0], [0.24, r * .98, r * 1.05, 0], [0.30, r * .6, r * .6, 0]], long / 0.52), power), ball((0, -0.26 * long / 0.52, 0.004), r * .73), k=0.02)


def lower_leg(r=0.074, ankle=0.046, power=2.1, long=0.52):
    return union(limbtube(lengthened([[-0.24, ankle, ankle * 1.08, 0.002], [-0.14, ankle * 1.12, ankle * 1.24, -0.004], [0.02, r * .94, r * 1.12, -0.014], [0.12, r * 1.0, r * 1.16, -0.012], [0.22, r * .90, r * .94, 0]], long / 0.52), power), ball((0, 0.255 * long / 0.52, 0.004), r * .92), k=0.02)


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



def crystal(base, tip, r):
    """六角の結晶。"""
    a, b = np.array(base, F), np.array(tip, F)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0])
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    l = np.linalg.norm(b - a)

    def f(x, y, z):
        q = [x - a[0], y - a[1], z - a[2]]
        dot = lambda v: q[0] * v[0] + q[1] * v[1] + q[2] * v[2]
        t, p, s = dot(d), dot(u), dot(w)
        side = np.max(np.broadcast_arrays(*[p * np.cos(i * np.pi / 3) + s * np.sin(i * np.pi / 3) for i in range(6)]), 0)
        return np.maximum(np.maximum(side - r, side + (t - l) * (r / (l * .38)) * .9), -t) * .85
    return f
