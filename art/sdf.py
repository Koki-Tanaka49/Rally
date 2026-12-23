"""距離関数で部品を造形し、三角形メッシュへ変換する小さな道具箱。

角の丸み、合わせ目の溝、部品どうしのなじみを式のまま扱い、
法線は距離関数の勾配から求めるので、少ない頂点でもハイライトが滑らかに流れる。
"""
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification

F = np.float32


def length(*v):
    return np.sqrt(sum(a * a for a in v))


def ball(c, r):
    return lambda x, y, z: length(x - c[0], y - c[1], z - c[2]) - r


def ellipsoid(c, r):
    def f(x, y, z):
        x, y, z = x - c[0], y - c[1], z - c[2]
        k = length(x / r[0], y / r[1], z / r[2])
        g = length(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2)
        return k * (k - 1) / np.maximum(g, 1e-4)
    return f


def box(c, half, r=0.01):
    def f(x, y, z):
        q = [np.abs(a - b) - h + r for a, b, h in zip((x, y, z), c, half)]
        return length(*(np.maximum(a, 0) for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    return f


def capsule(a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a, F), np.array(b, F)
    d = b - a

    def f(x, y, z):
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
        return length(x - a[0] - t * d[0], y - a[1] - t * d[1], z - a[2] - t * d[2]) - ra - t * (rb - ra)
    return f


def cylinder(c, r, half, axis='y', e=0.006):
    """軸方向の半長 half、角の丸み e の円柱。"""
    i = 'xyz'.index(axis)

    def f(*p):
        p = [a - b for a, b in zip(p, c)]
        h = np.abs(p.pop(i)) - half + e
        q = length(*p) - r + e
        return np.minimum(np.maximum(h, q), 0) + length(np.maximum(h, 0), np.maximum(q, 0)) - e
    return f


def torus(c, r, t, axis='y'):
    i = 'xyz'.index(axis)

    def f(*p):
        p = [a - b for a, b in zip(p, c)]
        h = p.pop(i)
        return length(length(*p) - r, h) - t
    return f


def loft(rows, power=2.0):
    """[高さ, 半幅, 奥行き半径, 前後中心] を滑らかにつなぐ胴。power が大きいほど角張る。"""
    rows = np.array(sorted(rows), F)
    from scipy.interpolate import PchipInterpolator
    ys = np.linspace(rows[0, 0], rows[-1, 0], 256)
    table = [PchipInterpolator(rows[:, 0], rows[:, i])(ys).astype(F) for i in range(1, 4)]

    def f(x, y, z):
        w, d, c = (np.interp(y, ys, t).astype(F) for t in table)
        u, v = np.abs(x) / w, np.abs(z - c) / d
        k = (u ** power + v ** power + 1e-9) ** (1 / power)
        side = (k - 1) * np.minimum(w, d) * 0.92
        cap = np.maximum(rows[0, 0] - y, y - rows[-1, 0])
        return smax(side, cap, 0.02)
    return f


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def smax(a, b, k):
    return -smin(-a, -b, k)


def union(*fs, k=0.0):
    def f(x, y, z):
        d = fs[0](x, y, z)
        for g in fs[1:]:
            d = smin(d, g(x, y, z), k) if k else np.minimum(d, g(x, y, z))
        return d
    return f


def both(*fs, k=0.006):
    def f(x, y, z):
        d = fs[0](x, y, z)
        for g in fs[1:]:
            d = smax(d, g(x, y, z), k)
        return d
    return f


def cut(a, *bs, k=0.006):
    return both(a, *[(lambda b: lambda x, y, z: -b(x, y, z))(b) for b in bs], k=k)


def grow(a, r):
    return lambda x, y, z: a(x, y, z) - r


def shell(a, t):
    """面 a の外側に厚み t の殻を作る。"""
    return lambda x, y, z: np.abs(a(x, y, z) - t / 2) - t / 2


def groove(a, plane, width=0.004, deep=0.008):
    """plane=0 の線に沿って合わせ目を彫る。"""
    def f(x, y, z):
        d = a(x, y, z)
        return smax(d, -np.maximum(np.abs(plane(x, y, z)) - width, -d - deep), 0.004)
    return f


def mirror(a):
    return lambda x, y, z: a(np.abs(x), y, z)


def turn(a, axis, angle, pivot=(0, 0, 0)):
    c, s = np.cos(angle), np.sin(angle)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]

    def f(*p):
        p = [v - o for v, o in zip(p, pivot)]
        u, v = p[i] * c + p[j] * s, p[j] * c - p[i] * s
        p[i], p[j] = u, v
        return a(*(v + o for v, o in zip(p, pivot)))
    return f


def move(a, t):
    return lambda x, y, z: a(x - t[0], y - t[1], z - t[2])


def polygon(points, half, e=0.01, axis='z', center=0.0):
    """多角形の輪郭を押し出した板。"""
    pts = np.array(points, F)

    def f(*p):
        p = list(p)
        depth = p.pop('xyz'.index(axis)) - center
        x, y = p
        d = np.full(np.broadcast(x, y).shape, 1e9, F)
        inside = np.zeros(d.shape, bool)
        for a, b in zip(pts, np.roll(pts, -1, 0)):
            ex, ey = b - a
            wx, wy = x - a[0], y - a[1]
            t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
            d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
            if ey:
                inside ^= ((a[1] > y) != (b[1] > y)) & (x < ex * (y - a[1]) / ey + a[0])
        side = np.where(inside, -1, 1) * np.sqrt(d) + e
        h = np.abs(depth) - half + e
        return np.minimum(np.maximum(h, side), 0) + length(np.maximum(h, 0), np.maximum(side, 0)) - e
    return f


def mesh(f, lo, hi, step, keep):
    """距離関数を三角形へ。keep は残す三角形の目標数。"""
    lo, hi = np.array(lo, F) - 2 * step, np.array(hi, F) + 2 * step
    axes = [np.arange(a, b, step, F) for a, b in zip(lo, hi)]
    grid = f(*np.meshgrid(*axes, indexing='ij', sparse=True))
    grid = np.array(np.broadcast_to(grid, [len(a) for a in axes]), F)
    if grid.min() > 0 or grid.max() < 0:
        raise ValueError('面がない部品')
    v, t, _, _ = marching_cubes(grid, 0, spacing=(step,) * 3)
    v = (v + lo).astype(F)
    # skimage は値が増える向きを裏とみなすので、外向きに揃える。
    p, q, r = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    if np.einsum('ij,ij->', np.cross(q - p, r - p), p - v.mean(0)) < 0:
        t = t[:, ::-1]
    if len(t) > keep:
        v, t = fast_simplification.simplify(v, t.astype(np.int32), target_count=keep, agg=4)
    v = v.astype(F)
    for _ in range(2):
        d, n = f(*v.T), normal(f, v, step)
        v = v - n * np.clip(d, -step, step)[:, None] * 0.8
    return v, t.astype(np.uint32), normal(f, v, step * 0.6)


def bricks(boxes, bevel):
    """長い直線の部材は、面取りした直方体をそのまま組む。"""
    v, t, n = [], [], []
    for c, h in boxes:
        c, h = np.array(c, F), np.array(h, F)
        def face(points, direction):
            at = len(v)
            v.extend(points)
            n.extend([direction] * len(points))
            flip = np.dot(np.cross(points[1] - points[0], points[2] - points[0]), direction) < 0
            for i in range(1, len(points) - 1):
                t.append((at, at + i + 1, at + i) if flip else (at, at + i, at + i + 1))
        for i in range(3):
            j, k = (i + 1) % 3, (i + 2) % 3
            for s in (-1, 1):
                d = np.zeros(3, F)
                d[i] = s
                q = []
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = c.copy()
                    p[i] += s * h[i]
                    p[j] += a * (h[j] - bevel)
                    p[k] += b * (h[k] - bevel)
                    q.append(p)
                face(q, d)
                for r in (-1, 1):
                    e = np.zeros(3, F)
                    e[i], e[j] = s, r
                    q = []
                    for u, w, b in ((1, 0, -1), (0, 1, -1), (0, 1, 1), (1, 0, 1)):
                        p = c.copy()
                        p[i] += s * (h[i] - bevel * w)
                        p[j] += r * (h[j] - bevel * u)
                        p[k] += b * (h[k] - bevel)
                        q.append(p)
                    face(q, e / np.sqrt(2))
    return np.array(v, F), np.array(t, np.uint32), np.array(n, F)


def normal(f, v, e):
    x, y, z = v.T
    n = np.stack([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def occlusion(f, v, n, reach=0.09):
    dark = np.zeros(len(v), F)
    total = 0
    for i in range(1, 7):
        d = reach * i / 6
        w = 0.72 ** i
        dark += w * np.clip((d - f(*(v + n * d).T)) / d, 0, 1)
        total += w
    return np.clip(1 - 0.95 * dark / total, 0.06, 1) ** 1.25
