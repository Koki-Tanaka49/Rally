"""雲と空を光線追跡で描く。雲の中で何度も散乱する光は、Wrenninge のオクターブ近似で足し合わせる。

座標はゲームと同じ向き（+y が上、-z が奥）で、単位は m。
"""
import math

import numpy as np
from numba import njit, prange

TAU = 2 * math.pi


# ---- くり返せる3次元のノイズ ---------------------------------------------------
@njit(cache=True)
def _hash(x, y, z, seed):
    h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 2246822519) & 0xFFFFFFFF
    return ((h ^ (h >> 13)) & 0xFFFFFF) / 0xFFFFFF


@njit(cache=True)
def _worley(x, y, z, n, seed):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    best = 9.0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                i, j, k = (ix + a) % n, (iy + b) % n, (iz + c) % n
                dx = ix + a + _hash(i, j, k, seed) - x
                dy = iy + b + _hash(i, j, k, seed + 1) - y
                dz = iz + c + _hash(i, j, k, seed + 2) - z
                best = min(best, dx * dx + dy * dy + dz * dz)
    return max(0.0, 1 - math.sqrt(best))


@njit(cache=True)
def _value(x, y, z, n, seed):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = [f * f * f * (f * (f * 6 - 15) + 10) for f in (fx, fy, fz)]
    total = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                w = (fx if a else 1 - fx) * (fy if b else 1 - fy) * (fz if c else 1 - fz)
                total += w * _hash((ix + a) % n, (iy + b) % n, (iz + c) % n, seed)
    return total


@njit(parallel=True, cache=True)
def shape_noise(size=128):
    """大きな塊（Perlin 風と Worley の合成）。"""
    out = np.empty((size, size, size), np.float32)
    for i in prange(size):
        for j in range(size):
            for k in range(size):
                x, y, z = i / size, j / size, k / size
                p, amp, n = 0.0, 0.5, 4
                for o in range(5):
                    p += amp * _value(x * n, y * n, z * n, n, 11 + o)
                    amp *= 0.5
                    n *= 2
                w = 0.625 * _worley(x * 4, y * 4, z * 4, 4, 31) + 0.25 * _worley(x * 8, y * 8, z * 8, 8, 41) + 0.125 * _worley(x * 16, y * 16, z * 16, 16, 51)
                out[i, j, k] = p * 0.42 + w * 0.58
    return out


@njit(parallel=True, cache=True)
def detail_noise(size=96):
    """縁を削る細かな泡。"""
    out = np.empty((size, size, size), np.float32)
    for i in prange(size):
        for j in range(size):
            for k in range(size):
                x, y, z = i / size, j / size, k / size
                out[i, j, k] = (0.55 * _worley(x * 6, y * 6, z * 6, 6, 61) + 0.3 * _worley(x * 12, y * 12, z * 12, 12, 71)
                                + 0.15 * _worley(x * 24, y * 24, z * 24, 24, 81))
    return out


@njit(cache=True, fastmath=True)
def _sample(v, x, y, z):
    n = v.shape[0]
    x, y, z = x * n, y * n, z * n
    i, j, k = math.floor(x), math.floor(y), math.floor(z)
    a, b, c = x - i, y - j, z - k
    i, j, k = int(i) % n, int(j) % n, int(k) % n
    i1, j1, k1 = (i + 1) % n, (j + 1) % n, (k + 1) % n
    return ((v[i, j, k] * (1 - c) + v[i, j, k1] * c) * (1 - b) + (v[i, j1, k] * (1 - c) + v[i, j1, k1] * c) * b) * (1 - a) + \
           ((v[i1, j, k] * (1 - c) + v[i1, j, k1] * c) * (1 - b) + (v[i1, j1, k] * (1 - c) + v[i1, j1, k1] * c) * b) * a


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


@njit(cache=True, fastmath=True)
def _step(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---- 雲の形 -------------------------------------------------------------------
# field: [底の高さ, 頂の高さ, 塊の幅, 泡の幅, 濃さ, 覆う割合, むらの幅, 塔の強さ, 削る強さ]
@njit(cache=True, fastmath=True)
def _density(field, shape, detail, x, y, z, fine):
    base, top, wide, small, thick, cover, patch, tower, erode = field
    if y < base or y > top:
        return 0.0
    h = (y - base) / (top - base)
    # 場所ごとの雲の高さ。大きなうねりと、ところどころの塔。
    wx, wz = x / patch, z / patch
    local = _sample(shape, wx, 0.37, wz) * 1.25 + _sample(shape, wx * 2.9 + 0.3, 0.71, wz * 2.9) * 0.45
    rise = min(0.94, cover + (local - 0.72) * tower)
    # 底は平ら、頂は丸い。
    lid = _step(0.0, 0.06, h) * (1 - h / max(0.04, rise)) if rise > 0.04 else -1.0
    if lid <= 0:
        return 0.0
    s = _sample(shape, x / wide, y / wide * 1.15, z / wide)
    body = s - (0.62 - 0.52 * math.sqrt(lid))
    if body <= 0:
        return 0.0
    if fine:
        d = _sample(detail, x / small, y / small, z / small)
        e = _sample(detail, x / small * 4.3 + 0.2, y / small * 4.3, z / small * 4.3)
        body -= erode * (1 - (0.72 * d + 0.28 * e) * 1.35) * (1 - _step(0.0, 0.30, body))
    return thick * _step(0.0, 0.16, body) if body > 0 else 0.0


@njit(cache=True, fastmath=True)
def _phase(c, g):
    return (1 - g * g) / (4 * math.pi * (1 + g * g - 2 * g * c) ** 1.5)


@njit(parallel=True, cache=True, fastmath=True)
def _march(rays, field, shape, detail, sun, sunlight, above, below, near, far, steps, noise):
    """返り値は (雲の明るさ rgb, 透過率, 雲までの距離)。"""
    count = rays.shape[0]
    out = np.zeros((count, 5), np.float32)
    base, top = field[0], field[1]
    for r in prange(count):
        dx, dy, dz = rays[r, 0], rays[r, 1], rays[r, 2]
        # 雲の層と交わる区間。地球の丸みは、遠くの層を下げて表す。
        if abs(dy) < 1e-5:
            dy = 1e-5
        if base <= 0 <= top:
            t0, t1 = near, (top if dy > 0 else base) / dy
        else:
            a, b = base / dy, top / dy
            t0, t1 = min(a, b), max(a, b)
            if t1 <= 0:
                out[r, 3] = 1
                continue
        t0, t1 = max(t0, near), min(t1, far[r])
        if t1 <= t0:
            out[r, 3] = 1
            continue
        cos = dx * sun[0] + dy * sun[1] + dz * sun[2]
        t = t0
        see = 1.0
        cr = cg = cb = 0.0
        depth = weight = 0.0
        jitter = noise[r]
        first = True
        n = 0
        while t < t1 and see > 0.004 and n < steps * 3:
            n += 1
            # 遠いほど大股に進む。雲の外ではさらに倍。
            dt = max((t1 - t0) / steps * 0.25, t * 0.0085)
            if first:
                t += dt * jitter
                first = False
            x, y, z = dx * t, dy * t, dz * t
            rough = _density(field, shape, detail, x, y, z, False)
            if rough <= 0:
                t += dt * 1.6
                continue
            d = _density(field, shape, detail, x, y, z, True)
            if d <= 0:
                t += dt
                continue
            # 太陽へ向かう厚み
            tau, step, s = 0.0, (top - base) * 0.012, 0.0
            for i in range(9):
                s += step
                tau += step * _density(field, shape, detail, x + sun[0] * s, y + sun[1] * s, z + sun[2] * s, i < 4)
                step *= 1.75
                if tau > 40:
                    break
            up = 0.0
            for i in range(3):
                q = (top - base) * (0.05 + 0.11 * i)
                up += (top - base) * 0.09 * _density(field, shape, detail, x, y + q, z, False)
            glow, a, b, c = 0.0, 1.0, 1.0, 1.0
            for o in range(5):
                glow += a * math.exp(-tau * b) * (0.68 * _phase(cos, 0.80 * c) + 0.32 * _phase(cos, -0.22 * c))
                a *= 0.62
                b *= 0.36
                c *= 0.55
            open_ = 0.30 * math.exp(-up * 0.9) + 0.70 * math.exp(-up * 0.12)
            h = (y - base) / (top - base)
            gone = 1 - math.exp(-d * dt)
            w = see * gone
            cr += w * (sunlight[0] * glow * 9.0 + above[0] * open_ + below[0] * (1 - open_) * (0.35 + h))
            cg += w * (sunlight[1] * glow * 9.0 + above[1] * open_ + below[1] * (1 - open_) * (0.35 + h))
            cb += w * (sunlight[2] * glow * 9.0 + above[2] * open_ + below[2] * (1 - open_) * (0.35 + h))
            depth += w * t
            weight += w
            see *= 1 - gone
            t += dt
        out[r, 0], out[r, 1], out[r, 2], out[r, 3] = cr, cg, cb, see
        out[r, 4] = depth / weight if weight > 0 else far[r]
    return out


_volumes = None


def volumes():
    global _volumes
    if _volumes is None:
        shape, detail = shape_noise(), detail_noise()
        for v in (shape, detail):
            v -= v.min()
            v /= v.max()
        _volumes = shape, detail
    return _volumes


def layer(rays, field, sun, sunlight, above, below, near=1, far=60000, steps=220, seed=1):
    shape, detail = volumes()
    flat = rays.reshape(-1, 3).astype(np.float64)
    noise = np.random.default_rng(seed).random(len(flat))
    limit = np.broadcast_to(np.asarray(far, float), rays.shape[:2]).reshape(-1).copy()
    out = _march(flat, np.array(field, float), shape, detail, np.array(sun, float), np.array(sunlight, float), np.array(above, float), np.array(below, float), near, limit, steps, noise)
    return out.reshape(*rays.shape[:2], 5)


def direction(azimuth, elevation):
    """方位は奥（-z）が0で、右回りが正。いずれも度。"""
    a, e = math.radians(azimuth), math.radians(elevation)
    return np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])


def view_rays(width, height, half, low, high):
    """撮影位置から奥を向いた画面。上下は水平線からの正接。"""
    x = ((np.arange(width) + .5) / width * 2 - 1) * half
    y = high - (np.arange(height) + .5) / height * (high - low)
    d = np.stack(np.broadcast_arrays(x[None, :], y[:, None], -1.0), -1).astype(np.float64)
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def sphere_rays(width, height):
    a = ((np.arange(width) + .5) / width - .5) * TAU
    e = (.5 - (np.arange(height) + .5) / height) * math.pi
    return np.stack(np.broadcast_arrays(np.sin(a)[None] * np.cos(e)[:, None], np.sin(e)[:, None], -np.cos(a)[None] * np.cos(e)[:, None]), -1)


# ---- 雲から突き出た山 ---------------------------------------------------------
@njit(parallel=True, cache=True)
def _relief(size, span, peaks, seed, rough):
    out = np.zeros((size, size), np.float32)
    for i in prange(size):
        for j in range(size):
            x, z = (i / size - .5) * span, (j / size - 1) * span
            wx = x + 900 * (_value(x / 2600, 3.1, z / 2600, 4096, seed) - .5)
            wz = z + 900 * (_value(x / 2600, 7.3, z / 2600, 4096, seed + 1) - .5)
            ridge, amp, freq, last = 0.0, 0.5, 1 / 2300, 1.0
            for o in range(9):
                v = 1 - abs(2 * _value(wx * freq + 40, 1.7 * o, wz * freq + 40, 4096, seed + 2 + o) - 1)
                v = v * v * last
                last = min(1.0, v * 1.7)
                ridge += v * amp
                amp *= 0.5
                freq *= 2.03
            h = -4000.0
            for p in range(peaks.shape[0]):
                px, pz, tall, wide = peaks[p]
                d = math.sqrt((wx - px) ** 2 + (wz - pz) ** 2) / wide
                h = max(h, tall - 1350 * d ** 0.9 + 1500 * rough * (ridge - 0.62) * min(1.0, 0.45 + d))
            out[i, j] = h
    return out


@njit(cache=True, fastmath=True)
def _height(m, span, x, z):
    n = m.shape[0]
    u, v = (x / span + .5) * n - .5, (z / span + 1) * n - .5
    if u < 1 or v < 1 or u >= n - 2 or v >= n - 2:
        return -4000.0
    i, j = int(u), int(v)
    a, b = u - i, v - j
    return (m[i, j] * (1 - a) + m[i + 1, j] * a) * (1 - b) + (m[i, j + 1] * (1 - a) + m[i + 1, j + 1] * a) * b


@njit(parallel=True, cache=True, fastmath=True)
def _climb(rays, relief, span, sun, floor):
    """返り値は (距離, 法線 xyz, 日当たり)。当たらなければ距離は負。"""
    out = np.zeros((rays.shape[0], 5), np.float32)
    for r in prange(rays.shape[0]):
        dx, dy, dz = rays[r]
        out[r, 0] = -1
        t, last = 1500.0, 1500.0
        while t < span * 1.1:
            y = dy * t
            h = _height(relief, span, dx * t, dz * t)
            if y < h:
                a, b = last, t
                for i in range(14):
                    m = (a + b) / 2
                    if dy * m < _height(relief, span, dx * m, dz * m):
                        b = m
                    else:
                        a = m
                x, y, z = dx * b, dy * b, dz * b
                e = max(10.0, b * 0.0011)
                nx = _height(relief, span, x - e, z) - _height(relief, span, x + e, z)
                nz = _height(relief, span, x, z - e) - _height(relief, span, x, z + e)
                k = 1 / math.sqrt(nx * nx + nz * nz + 4 * e * e)
                lit, s = 1.0, 30.0
                while s < 5000 and lit > 0:
                    gap = y + 6 + sun[1] * s - _height(relief, span, x + sun[0] * s, z + sun[2] * s)
                    lit = min(lit, max(0.0, 0.5 + gap / (0.03 * s + 12)))
                    s *= 1.09
                out[r, 0], out[r, 1], out[r, 2], out[r, 3], out[r, 4] = b, nx * k, 2 * e * k, nz * k, lit
                break
            if y < floor and dy < 0:
                break
            last = t
            t += max(10.0, (y - h) * 0.32)
    return out


def mountains(rays, peaks, sun, sunlight, above, floor, span=30000, size=3000, seed=5, green=False):
    """雪と岩の峰、または緑の島。(色, 距離) を返す。空に抜けた画素の距離は無限大。"""
    relief = _relief(size, span, np.array(peaks, float), seed, 0.32 if green else 1.0)
    hit = _climb(rays.reshape(-1, 3).astype(float), relief, span, np.array(sun, float), floor).reshape(*rays.shape[:2], 5)
    far = np.where(hit[..., 0] > 0, hit[..., 0], np.inf)
    n = hit[..., 1:4]
    p = rays * np.where(np.isfinite(far), far, 0)[..., None]
    grain = np.random.default_rng(3).random((256, 256)).astype('f4')
    u = (p[..., 0] / 37).astype(int) % 256, (p[..., 1] / 23 + p[..., 2] / 41).astype(int) % 256
    snow = smooth(*((.30, .48) if green else (.60, .78)), n[..., 1] + (grain[u] - .5) * .10)[..., None]
    rock = np.array([.085, .074, .066]) * (.75 + .5 * grain[u][..., None])
    base = rock * (1 - snow) + np.array([.80, .82, .86]) * snow
    if green:
        tree = np.array([.020, .046, .014]) * (.55 + .9 * grain[u][..., None])
        base = tree * snow + np.array([.17, .14, .10]) * (.8 + .4 * grain[u][..., None]) * (1 - snow)
        beach = smooth(26, 8, p[..., 1] - floor)[..., None]
        base = base * (1 - beach) + np.array([.52, .46, .34]) * beach
    direct = np.clip(n @ sun, 0, 1)[..., None] * hit[..., 4:5]
    return base * (np.array(sunlight) * direct + np.array(above) * (.55 + .45 * n[..., 1:2])), far


def lookup(sphere, rays):
    """全天球の画像を、視線の向きで双線形に引く。"""
    from scipy.ndimage import map_coordinates
    h, w = sphere.shape[:2]
    u = (np.arctan2(rays[..., 0], -rays[..., 2]) / TAU + .5) * w - .5
    v = (.5 - np.arcsin(np.clip(rays[..., 1], -1, 1)) / math.pi) * h - .5
    return np.stack([map_coordinates(sphere[..., i], [v, u], order=1, mode='grid-wrap') for i in range(3)], -1)
