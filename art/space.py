"""宇宙のステージを描く。

  python art/space.py <fetch|earth|galaxy|stars|env|floor|all> <出力先> [解像度の倍率] [サンプル数]

街明かり、雲、陸の色、星は実際の観測データから作る。出典と利用条件は art/README.md にまとめている。
方角はゲームと同じで、+x が右、+y が上、-z が奥。
"""
import glob
import json
import math
import os
import re
import sys
import tarfile
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image

import clouds
import nature

look = nature.layout['space']
half, low, high = (nature.layout['view'][k] for k in ('half', 'low', 'high'))
Image.MAX_IMAGE_PIXELS = None


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


# ---- 観測データを取りに行く -----------------------------------------------------
lights_at = 'https://globalnightlight.s3.amazonaws.com/'
goes_at = 'https://noaa-goes16.s3.amazonaws.com/'
relief_at = 'https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip'
stars_at = 'https://registry.npmjs.org/d3-celestial/-/d3-celestial-0.7.35.tgz'
# 月のない夜。日本の上を通ったものだけを使う。
nights = {'201411': range(20, 25), '201412': range(20, 25)}
west, south, east, north = 112, 22, 160, 52


def one_night(job):
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    month, item, path = job
    if path.exists():
        return
    ca = os.environ.get('CURL_CA_BUNDLE')
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', **({'GDAL_CURL_CA_BUNDLE': ca} if ca else {})):
        with rasterio.open(lights_at + month + '/' + item) as s:
            b = s.bounds
            if b.right < west + 2 or b.left > east - 2 or b.top < 30 or b.bottom > 40:
                return
            px = s.read(1, window=from_bounds(west, south, east, north, transform=s.transform), out_shape=(3000, 4800),
                        boundless=True, fill_value=np.nan, resampling=Resampling.average)
    np.save(path, px.astype('f2'))


def clear_night(job):
    """何夜か重ねた明るめの順位をとり、雲で隠れた夜を除く。"""
    files, row = job
    s = np.stack([np.load(f, mmap_mode='r')[row:row + 100] for f in files]).astype('f4')
    s[s < -50] = np.nan
    n = np.isfinite(s).sum(0)
    s.sort(0)
    pick = np.clip((n * .68).astype(int), 0, np.maximum(n - 1, 0))
    return np.nan_to_num(np.take_along_axis(s, pick[None], 0)[0])


def from_goes(lat, lon):
    """緯度経度から、静止衛星 GOES-16 の走査角へ。"""
    far, a, b = 42164160., 6378137., 6356752.31414
    la, lo = np.radians(lat), np.radians(lon + 75)
    pc = np.arctan(b * b / a / a * np.tan(la))
    r = b / np.sqrt(1 - (1 - b * b / a / a) * np.cos(pc) ** 2)
    x, y, z = far - r * np.cos(pc) * np.cos(lo), -r * np.cos(pc) * np.sin(lo), r * np.sin(pc)
    return np.arcsin(-y / np.sqrt(x * x + y * y + z * z)), np.arctan(z / x)


def fetch(raw):
    raw.mkdir(parents=True, exist_ok=True)
    if not (raw / 'lights.npy').exists():
        (raw / 'night').mkdir(exist_ok=True)
        jobs = []
        for month, days in nights.items():
            catalog = json.load(urllib.request.urlopen(f'{lights_at}{month}/{month}_catalog.json'))
            for link in catalog['links']:
                m = re.search(r'(SVDNB_npp_d\d{6}(\d\d)_t1[5678]\S+)\.json', link['href'])
                if m and int(m[2]) in days:
                    jobs.append((month, m[1] + '.tif', raw / 'night' / (m[1][10:28] + '.npy')))
        with ThreadPoolExecutor(10) as pool:
            list(pool.map(one_night, jobs))
        files = sorted(glob.glob(str(raw / 'night/*.npy')))
        with Pool(4) as pool:
            np.save(raw / 'lights.npy', np.concatenate(pool.map(clear_night, [(files, r) for r in range(0, 3000, 100)])))
    if not (raw / 'cloud.npy').exists():
        import fsspec
        import h5py
        from scipy.ndimage import gaussian_filter, map_coordinates
        listing = urllib.request.urlopen(goes_at + '?list-type=2&prefix=ABI-L2-CMIPF/2024/300/16/OR_ABI-L2-CMIPF-M6C02').read().decode()
        f = h5py.File(fsspec.open(goes_at + re.search('<Key>([^<]*)', listing)[1], 'rb', block_size=8 << 20).open())
        lat, lon = np.meshgrid(np.linspace(52, 14, 3800), np.linspace(-80, -28, 5200), indexing='ij')
        x, y = from_goes(lat, lon)
        i, j = ((v - f[k].attrs['add_offset'][0]) / f[k].attrs['scale_factor'][0] for v, k in ((y, 'y'), (x, 'x')))
        i0, i1, j0, j1 = int(i.min()), int(i.max()) + 2, int(j.min()), int(j.max()) + 2
        px = f['CMI'][i0:i1, j0:j1].astype('f4') * f['CMI'].attrs['scale_factor'][0]
        px[px > 1.5] = 0
        np.save(raw / 'cloud.npy', map_coordinates(gaussian_filter(px, .7), [i - i0, j - j0], order=1).astype('f2'))
    for url, name, member in ((relief_at, 'relief.tif', 'NE2_50M_SR_W.tif'), (stars_at, 'stars.json', 'package/data/stars.8.json')):
        if (raw / name).exists():
            continue
        packed, _ = urllib.request.urlretrieve(url)
        if name == 'relief.tif':
            with zipfile.ZipFile(packed) as z:
                (raw / name).write_bytes(z.read(next(n for n in z.namelist() if n.endswith(member))))
        else:
            with tarfile.open(packed) as t:
                (raw / name).write_bytes(t.extractfile(member).read())


# ---- 夜の地球。日本の東を中心に、地表へ接する平面へ投影した地図 ---------------------------
def globe(lat, lon):
    lat, lon = math.radians(lat), math.radians(lon)
    return np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)])


def plate(scale):
    """地図の画素ごとの緯度と経度。"""
    centre, (wide, tall) = look['map']['centre'], look['map']['half']
    p = globe(*centre)
    right = unit(np.cross([0, 0, 1], p))
    up = np.cross(p, right)
    w = int(look['map']['width'] * scale)
    h = int(w * tall / wide)
    x = ((np.arange(w) + .5) / w * 2 - 1) * wide
    y = (1 - (np.arange(h) + .5) / h * 2) * tall
    v = unit(p + x[None, :, None] * right + y[:, None, None] * up)
    return np.degrees(np.arcsin(v[..., 2])), np.degrees(np.arctan2(v[..., 1], v[..., 0])) % 360


def paint_earth(out, scale):
    from scipy.ndimage import gaussian_filter, map_coordinates
    raw = out / 'raw'
    lat, lon = plate(scale)

    def sample(px, top, left, step, order=1, **options):
        return map_coordinates(px, [(top - lat) / step - .5, (lon - left) / step - .5], order=order, **options)
    cloud = np.load(raw / 'cloud.npy').astype('f4')
    rows, cols = np.radians(np.linspace(52, 14, cloud.shape[0]))[:, None], np.radians(np.linspace(-80, -28, cloud.shape[1]))
    # 撮影したときの太陽の高さで割り、雲そのものの白さに直す。
    height = np.sin(rows) * math.sin(math.radians(-12.9)) + np.cos(rows) * math.cos(math.radians(-12.9)) * np.cos(cols - math.radians(-64))
    cloud = np.clip((cloud / np.maximum(height, .25) - .062) / .80, 0, 1)
    # 北米の陸地は、雲と間違えないよう明るさの下限を上げる。
    cloud *= clouds.smooth(-.02, .30, cloud + .32 * clouds.smooth(-72, -66, np.degrees(cols)))
    # 大西洋の実際の雲を、経度だけずらして太平洋に置く。
    veil = map_coordinates(cloud, [(52 - lat) / 38 * 3799, (lon - look['map']['shift'] + 80) / 52 * 5199], order=1, mode='reflect')
    light = np.clip(sample(np.load(raw / 'lights.npy'), 52, 112, .01, mode='constant') - .5, 0, None)
    land = np.asarray(Image.open(raw / 'relief.tif').convert('RGB'))
    step = 360 / land.shape[1]
    ground = np.stack([sample(land[..., c].astype('f4') / 255, 90, -180, step) if lon.max() < 180 else
                       map_coordinates(land[..., c].astype('f4') / 255, [(90 - lat) / step - .5, (lon + 180) % 360 / step - .5], order=1) for c in range(3)], -1) ** 2.2
    water = np.clip((ground[..., 2] - ground[..., 0]) * 9, 0, 1)[..., None]
    # 陸は少し沈め、海は深い青にする。
    ground = ground * .42 * (1 - water) + np.array([.006, .017, .036]) * water
    # 街の明かりは雲を通すと広がって弱まる。
    soft = gaussian_filter(light, 9 * scale)
    veil = np.clip(np.nan_to_num(veil), 0, 1)[..., None]
    through = light[..., None] * (1 - veil) ** 1.6 + soft[..., None] * veil * .5
    albedo = ground * (1 - veil) + np.array([.80, .82, .85]) * veil
    # ナトリウム灯の橙から、中心街の白へ。
    core = np.clip(np.log10(np.maximum(through, .01)) / 1.9, 0, 1)
    warm = np.array([1.0, .50, .17]) * (1 - core) + np.array([1.0, .80, .52]) * core
    glow = through / 60 * warm
    save(np.clip(albedo, 0, 1) ** (1 / 2.2), out / 'space-ground.webp', 74)
    save(np.clip(glow / 3, 0, 1) ** (1 / 3), out / 'space-lights.webp', 86)


def save(code, path, quality):
    noise = np.random.default_rng(1).random(code.shape[:2] + (1,), 'f') - .5
    Image.fromarray(np.clip(np.round(code * 255 + noise * .8), 0, 255).astype('u1')).save(path, quality=quality, method=6)
    print(path.name, code.shape, path.stat().st_size, flush=True)


# ---- 天の川。銀河円盤の星と塵を、太陽の位置から光線に沿って積み上げる -----------------------------
def galactic():
    """ゲームの向きから銀河座標（x が銀河中心、z が銀河の北）への回転。"""
    x, y, tilt = look['galaxy']
    core = unit([x, y, -1])
    side = unit(np.cross(core, [0, 1, 0]))
    up = np.cross(side, core)
    t = math.radians(tilt)
    # 銀河の北は、帯に垂直な向き。
    pole = up * math.cos(t) - side * math.sin(t)
    return np.stack([core, np.cross(pole, core), pole])


# 赤道座標（J2000）から銀河座標へ。
equatorial = np.array([[-.0548755604, -.8734370902, -.4838350155], [.4941094279, -.4448296300, .7469822445], [-.8676661490, -.1980763734, .4559837762]])


@njit(cache=True)
def _noise(x, y, z, seed):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - ix, y - iy, z - iz
    fx, fy, fz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    total = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                w = (fx if a else 1 - fx) * (fy if b else 1 - fy) * (fz if c else 1 - fz)
                total += w * clouds._hash(ix + a, iy + b, iz + c, seed)
    return total


@njit(cache=True)
def _dust(x, y, z, finest):
    """塵の濃さ。単位は kpc。大きなむらを、細い筋になるまでくり返し折りたたむ。"""
    wx = _noise(x * 2.1, y * 2.1, z * 4, 5) - .5
    wy = _noise(x * 2.1, y * 2.1, z * 4, 6) - .5
    wz = _noise(x * 3.1, y * 3.1, z * 5, 7) - .5
    x, y, z = x + wx * .30, y + wy * .30, z + wz * .07
    total, amp, f = 0.0, .5, 2.2
    for o in range(9):
        if f * finest > 1.2:
            total += amp * .5
        else:
            n = _noise(x * f, y * f, z * f * 1.5, 20 + o)
            total += amp * (n if o < 2 else 1 - abs(2 * n - 1) * 1.05)
        amp *= .68
        f *= 2.05
    return total


@njit(parallel=True, cache=True)
def _march(rays, pixel, steps):
    h, w, _ = rays.shape
    out = np.zeros((h, w, 3), np.float32)
    for i in prange(h):
        for j in range(w):
            gx, gy, gz = rays[i, j]
            deep = 0.0
            r = g = b = 0.0
            last = .08
            for k in range(steps):
                s = .08 * (170.0 ** ((k + clouds._hash(i, j, 3, 9)) / steps))
                ds = s - last if k else .02
                last = s
                x, y, z = 8.2 - gx * s, gy * s, gz * s + .017
                R = math.sqrt(x * x + y * y)
                if abs(z) > 3.2:
                    break
                flat = abs(z) / (.066 + .006 * R)
                if flat < 6:
                    n = _dust(x, y, z, s * pixel)
                    d = max(0.0, n - .72)
                    deep += ds * 17 * d * d * (.30 + 5 * d) * math.exp(-flat) * math.exp(-(R - 8.2) / 5.5) * (.25 + .75 * min(1.0, R / 3.2))
                # 若い星は腕に、年老いた星は円盤と中心のふくらみに集まる。
                angle = math.atan2(y, x)
                arm = math.cos(2 * (angle - math.log(max(R, .5)) / math.tan(.22)) + 1.1)
                young = math.exp(-R / 3.0) * math.exp(-abs(z) / .10) * (1 + .75 * arm) * 7
                old = math.exp(-R / 2.6) * math.exp(-abs(z) / .30) * 10
                q = math.sqrt((x / 1.25) ** 2 + (y / .95) ** 2 + (z / .62) ** 2)
                bulge = 13 * math.exp(-1.7 * q)
                clump = .55 + .9 * _noise(x * 5, y * 5, z * 9, 3)
                r += ds * ((young * .74 + old * 1.0) * clump + bulge * 1.06) * math.exp(-deep * .80)
                g += ds * ((young * .86 + old * .84) * clump + bulge * .84) * math.exp(-deep * 1.02)
                b += ds * ((young * 1.12 + old * .66) * clump + bulge * .60) * math.exp(-deep * 1.34)
            out[i, j] = r, g, b
    return out


# 実際の散光星雲。赤経、赤緯、見かけの半径（度）、強さ。
nebulae = [(270.92, -24.38, .55, 1.0), (270.63, -22.97, .22, .7), (274.70, -13.80, .38, .7), (275.19, -16.17, .36, 1.0), (260.2, -35.9, .55, .6),
           (258.4, -38.5, .5, .4), (252.5, -40.6, .75, .4), (246.4, -23.4, 1.6, .10), (248.6, -28.2, 1.0, .10), (274.0, -11.7, .5, .3), (278.0, -9.3, .3, .3),
           (265.9, -30.2, .25, .3), (262.0, -34.3, .4, .3), (304.5, 40.7, 2.2, .20), (314.7, 44.3, 1.2, .35), (161.3, -59.7, 1.1, 1.1), (187.0, -62.5, .6, .3)]


def paint_galaxy(out, scale):
    from scipy.ndimage import gaussian_filter
    width = int(3072 * scale)
    height = int(width * (high - low) / (2 * half))
    turn = galactic()
    rays = clouds.view_rays(width, height, half, low, high) @ turn.T
    px = _march(rays, 2 * half / width, 110) * look['glow']
    # 露出を締めて、帯の外の空を黒く保つ。暗い所ほど青みを残す。
    level = np.maximum(px.mean(-1, keepdims=True), 1e-5)
    px = px * (level / .85) ** 1.25 * (1 + np.exp(-level * 4.5) * np.array([-.16, .0, .34])) * np.array([.82, .95, 1.30])
    spot = np.zeros(px.shape[:2], 'f4')
    for ra, dec, size, power in nebulae:
        a, d = math.radians(ra), math.radians(dec)
        c = equatorial @ np.array([math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d)])
        gap = np.degrees(np.sqrt(np.maximum(2 - 2 * rays @ c, 0)))
        near = gap < size * 3
        if near.any():
            v = rays[near] * 260
            n = np.array([_noise(*p, 77) * .6 + _noise(*(p * 2.3), 78) * .4 for p in v])
            spot[near] += power * np.exp(-(gap[near] / size) ** 1.5 * 1.7) * (.25 + 1.5 * np.clip(n - .22, 0, 1))
    px += spot[..., None] * np.array([.34, .075, .13]) * .5
    # 望遠鏡なら1つずつに分かれる、無数の暗い星の粒。
    rng = np.random.default_rng(6)
    level = px.mean(-1)
    count = rng.poisson(np.minimum(level * .55 + .0016, .5) / scale ** 2 * min(1, scale ** 2))
    grain = count * rng.pareto(2.4, level.shape) * .055
    hue = 1 + (rng.random((*level.shape, 1)) - .5) * np.array([.55, 0, -.65])
    px = px * .72 + gaussian_filter(np.minimum(grain, .9), .55)[..., None] * hue
    np.save(out / 'space-galaxy.npy', px.astype('f4'))
    save(np.clip(px / 4, 0, 1) ** (1 / 3), out / 'space-galaxy.webp', 86)
    nature.preview(px, out / 'space-galaxy.jpg')


# ---- 1つずつ描く星 -------------------------------------------------------------
def paint_stars(out):
    """8等までは実際の星。位置、明るさ、色を8バイトに詰める。"""
    raw = json.loads((out / 'raw/stars.json').read_text())['features']
    lon, lat = np.radians(np.array([f['geometry']['coordinates'] for f in raw])).T
    mag = np.array([f['properties']['mag'] for f in raw], float)
    tint = np.array([float(f['properties']['bv'] or .6) for f in raw])
    v = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1) @ equatorial.T @ galactic()

    # それより暗い星は、天の川の濃さに合わせて散らす。
    px = np.load(out / 'space-galaxy.npy').mean(-1)
    rng = np.random.default_rng(12)
    from scipy.ndimage import zoom
    chance = zoom(px, 512 / px.shape[1], order=1) + .05
    n = look['faint']
    at = rng.choice(chance.size, n, p=(chance / chance.sum()).ravel())
    y, x = np.divmod(at, chance.shape[1])
    x = ((x + rng.random(n)) / chance.shape[1] * 2 - 1) * half
    y = high - (y + rng.random(n)) / chance.shape[0] * (high - low)
    v = np.concatenate([v, unit(np.stack([x, y, -np.ones(n)], -1))])
    mag = np.concatenate([mag, 8 + 2.2 * rng.random(n) ** .6])
    tint = np.concatenate([tint, rng.normal(.75, .45, n)])

    # 画面に入りうる向きだけを残す。
    seen = (v[:, 2] < -.35) & (np.abs(v[:, 0] / v[:, 2]) < 1.5) & (np.abs(v[:, 1] / v[:, 2]) < 1.1)
    v, mag, tint = v[seen], mag[seen], tint[seen]
    order = np.argsort(mag)
    v, mag, tint = v[order], mag[order], tint[order]
    data = np.zeros(len(v), [('at', '<i2', 3), ('mag', 'u1'), ('tint', 'u1')])
    data['at'] = np.round(v * 32767)
    data['mag'] = np.clip((mag + 2) / 14 * 255, 0, 255)
    data['tint'] = np.clip((tint + .4) / 2.4 * 255, 0, 255)
    (out / 'space-stars.bin').write_bytes(data.tobytes())
    print('stars', len(v), 'brightest', mag[:8], data.nbytes)


# ---- 映り込みと環境光 ------------------------------------------------------------
def paint_env(out):
    """選手や用具に映る光。青い地球の照り返しと、デッキを照らす作業灯。"""
    rays = clouds.sphere_rays(1024, 512)
    centre = clouds.direction(look['earth']['azimuth'], look['earth']['elevation'])
    b = rays @ centre
    edge = math.cos(math.radians(look['earth']['radius']))
    px = np.full(rays.shape, .012)
    inside = clouds.smooth(edge - .01, edge + .02, b)[..., None]
    px = px * (1 - inside) + inside * np.array([.035, .065, .13])
    rim = np.exp(-((b - edge) / .018) ** 2)[..., None]
    dawn = clouds.smooth(.2, 1, rays @ clouds.direction(look['sky']['azimuth'], -12))[..., None]
    px = px + rim * np.array([.16, .42, 1.0]) * (.25 + 3.2 * dawn ** 3)
    for azimuth, elevation, wide, tall, color in look['lamps']:
        c = clouds.direction(azimuth, elevation)
        side = unit(np.cross([0, 1, 0], c))
        up = np.cross(c, side)
        front = rays @ c
        x, y = rays @ side / np.maximum(front, .01), rays @ up / np.maximum(front, .01)
        box = clouds.smooth(wide, wide * .86, np.abs(x)) * clouds.smooth(tall, tall * .86, np.abs(y)) * (front > .1)
        px = px + box[..., None] * np.array(color)
    drop = np.where(rays[..., 1] < 0, 1.4 / np.maximum(-rays[..., 1], 1e-4), 1e9)
    x, z = rays[..., 0] * drop, rays[..., 2] * drop
    px[(np.abs(x) < nature.court['x']) & (z > nature.court['far']) & (z < 13)] = look['ground']
    np.save(out / 'space-env.npy', px.astype('f4'))
    nature.encode(px, out / 'space-env.webp', 64, 4, 90)
    white = (px * np.maximum(rays[..., 1:2], 0) * np.sqrt(np.maximum(1 - rays[..., 1:2] ** 2, 0))).sum((0, 1)) * 2 * math.pi * math.pi / px.shape[0] / px.shape[1] / math.pi
    print('上を向いた白い面の明るさ', white.round(3))


if __name__ == '__main__':
    jobs, out = sys.argv[1].split(','), Path(sys.argv[2])
    scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
    samples = int(sys.argv[4]) if len(sys.argv) > 4 else 96
    out.mkdir(parents=True, exist_ok=True)
    nature.name = 'space'
    steps = {'fetch': lambda: fetch(out / 'raw'), 'earth': lambda: paint_earth(out, scale), 'galaxy': lambda: paint_galaxy(out, scale),
             'stars': lambda: paint_stars(out), 'env': lambda: paint_env(out), 'floor': lambda: nature.paint_floor(out, scale, samples)}
    for job in steps if jobs == ['all'] else jobs:
        began = time.time()
        steps[job]()
        print(job, round(time.time() - began), 's', flush=True)
