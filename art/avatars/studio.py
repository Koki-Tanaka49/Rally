"""形と素材から、ゲーム用の軽い網目と、細部を焼き込んだ画像を作る。

縫い目、織り目、彫り、色の境目は面を増やさず、2048四方の3枚の画像に焼き込む。
  色:   sRGB
  法線: 接線の向きの x, y と、遮蔽
  質感: 粗さ、金属と発光（0〜0.5 が金属、0.5〜1 が発光）、チームカラーの割合
"""
import io
import json
import time
import zlib
from pathlib import Path

import numpy as np

from kit import *
from rig import arm_weights, leg_weights, along, outward, smooth

size = 2048
density = 13000  # 1平方メートルあたりの三角形


class Paint:
    """素材。paint(s) は面の点の色や粗さを書き換え、bump(p, n) は高さ（メートル）を返す。"""
    def __init__(self, color, rough=0.5, metal=0.0, glow=0.0, team=0.0, kind=PLAIN, bump=None, paint=None, comb=None, fur=None):
        if isinstance(color, str):
            color = tuple((int(color[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))
        # comb(q) は、面のまま組んだ毛束などの、筋を横切る向きの傾き。
        self.comb = comb
        # fur=(長さ, 流れる向き[, (離れる点, 強さ)]) で、ゲームの毛並みの層を重ねる。metal がその場所の長さの割合になる。
        self.fur = fur
        self.color, self.rough, self.metal, self.glow, self.team, self.kind, self.bump, self.paint = color, rough, metal, glow, team, kind, bump, paint

    def but(self, **k):
        import copy
        o = copy.copy(self)
        for a, b in k.items():
            setattr(o, a, b)
        if isinstance(o.color, str):
            o.color = Paint(o.color).color
        return o


class Spots:
    """焼き込む点の集まり。"""
    def __init__(self, p, n, m, q=None):
        self.p, self.n, self.q = p, n, q
        k = len(p)
        self.color = np.tile(np.array(m.color, F), (k, 1))
        self.rough, self.metal, self.glow, self.team = (np.full(k, float(v), F) for v in (m.rough, m.metal, m.glow, m.team))

    def mix(self, w, color=None, **k):
        """w の割合で塗り重ねる。"""
        w = np.broadcast_to(np.clip(w, 0, 1), len(self.p)).astype(F)
        if color is not None:
            c = np.array(Paint(color).color, F) if isinstance(color, str) else np.asarray(color, F)
            self.color += (c - self.color) * w[:, None]
        for a, b in k.items():
            old = getattr(self, a)
            old += (b - old) * w


def bounds(f, lo=-1.8, hi=1.2):
    s = 0.02
    a = np.arange(lo, hi, s, F)
    near = np.zeros((len(a),) * 3, bool)
    for i in range(0, len(a), 25):
        near[i:i + 25] = np.broadcast_to(f(*np.meshgrid(a[i:i + 25], a, a, indexing='ij', sparse=True)), near[i:i + 25].shape) < s * 1.3
    if not near.any():
        raise ValueError('形がない')
    spans = [np.flatnonzero(near.any(axis=tuple({0, 1, 2} - {i}))) for i in range(3)]
    return [a[k[0]] - s for k in spans], [a[k[-1]] + s for k in spans]


def chunked(f, p, n=400000):
    return np.concatenate([np.broadcast_to(f(*p[i:i + n].T), (len(p[i:i + n]),)) for i in range(0, len(p), n)]) if len(p) else np.zeros(0, F)


def slope(f, p, e):
    g = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3, F)
        d[i] = e
        g[:, i] = chunked(f, p + d) - chunked(f, p - d)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def surface(f, step, fine, lite):
    lo, hi = bounds(f)
    lo, hi = np.array(lo, F) - 2 * step, np.array(hi, F) + 2 * step
    axes = [np.arange(a, b, step, F) for a, b in zip(lo, hi)]
    grid = np.empty([len(a) for a in axes], F)
    for i in range(0, len(axes[0]), 32):
        grid[i:i + 32] = f(*np.meshgrid(axes[0][i:i + 32], *axes[1:], indexing='ij', sparse=True))
    if grid.min() > 0:
        raise ValueError('形がない')
    v, t, _, _ = marching_cubes(grid, 0, spacing=(step,) * 3)
    v = (v + lo).astype(F)
    t = t[:, ::-1]
    # 向きは距離の増える方を外とする。
    q = v[t[:2000]]
    c = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    if np.einsum('ij,ij->', c, slope(f, q.mean(1), step * .5)) < 0:
        t = t[:, ::-1]
    # 細かな島は捨てる。
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    a = sp.csr_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (len(v),) * 2)
    _, lab = connected_components(a, False)
    count = np.bincount(lab[t[:, 0]], minlength=lab.max() + 1)
    t = t[count[lab[t[:, 0]]] > 40]
    used, t = np.unique(t, return_inverse=True)
    v, t = v[used], t.reshape(-1, 3)
    area = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1).sum() / 2

    def reduce(keep):
        a, b = fast_simplification.simplify(v, t.astype(np.int32), target_count=keep, agg=3) if len(t) > keep else (v, t)
        a = a.astype(F)
        for _ in range(2):
            a = a - slope(f, a, step * .5) * np.clip(chunked(f, a), -step, step)[:, None] * .8
        n = slope(f, a, step * .6)
        # つぶれた三角形を除く。
        c = np.cross(a[b[:, 1]] - a[b[:, 0]], a[b[:, 2]] - a[b[:, 0]])
        b = b[np.linalg.norm(c, axis=1) > 1e-9]
        return a, b.astype(np.uint32), n
    return reduce(int(max(120, area * density * fine))), reduce(int(max(40, area * density * .14))) if lite else None, area


def unwrap(meshes, weights, tries=1):
    """すべての部品を1枚に展開する。"""
    import xatlas
    atlas = xatlas.Atlas()
    for (v, t, n), w in zip(meshes, weights):
        atlas.add_mesh(v * w, t, n)
    chart, pack = xatlas.ChartOptions(), xatlas.PackOptions()
    chart.max_cost = 6.0
    chart.normal_deviation_weight = 1.2
    chart.max_iterations = 2
    pack.resolution, pack.padding, pack.bilinear, pack.create_image = size, 3, True, False
    for _ in range(14):
        atlas.generate(chart, pack)
        texels = atlas.texels_per_unit
        if atlas.atlas_count == 1 and max(atlas.width, atlas.height) <= size:
            break
        pack.texels_per_unit = float(texels * .93)
    else:
        raise RuntimeError('画像に収まらない')
    out = []
    for i in range(len(meshes)):
        index, tri, uv = atlas[i]
        out.append((index, tri.astype(np.uint32), uv * [atlas.width / size, atlas.height / size]))
    print(f'  {texels:.0f} 画素/m  {atlas.width}x{atlas.height} 展開 {atlas.chart_count}', flush=True)
    return out


from numba import njit


@njit(cache=True)
def raster(uv, tris, n, who, bary, start):
    for k in range(len(tris)):
        a, b, c = tris[k]
        ax, ay, bx, by, cx, cy = uv[a, 0] * n - .5, uv[a, 1] * n - .5, uv[b, 0] * n - .5, uv[b, 1] * n - .5, uv[c, 0] * n - .5, uv[c, 1] * n - .5
        det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(det) < 1e-9:
            continue
        for y in range(max(0, int(np.floor(min(ay, by, cy) - 1))), min(n, int(np.ceil(max(ay, by, cy) + 2)))):
            for x in range(max(0, int(np.floor(min(ax, bx, cx) - 1))), min(n, int(np.ceil(max(ax, bx, cx) + 2)))):
                v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / det
                w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det
                u = 1 - v - w
                # 端の画素も、三角形を少しはみ出して塗る。
                out = -min(u, v, w)
                if out > 0:
                    edge = max(abs(bx - ax) + abs(by - ay), abs(cx - ax) + abs(cy - ay), abs(cx - bx) + abs(cy - by))
                    if out * abs(det) / max(edge, 1e-6) > 1.0 or (who[y, x] >= 0):
                        continue
                who[y, x] = start + k
                bary[y, x, 0], bary[y, x, 1] = v, w


def tangent(p, uv, tris, n):
    """画面上の微分から作る接線の向き（three.js の getTangentFrame）と同じもの。"""
    a, b, c = (p[tris[:, i]] for i in range(3))
    ua, ub, uc = (uv[tris[:, i]] for i in range(3))
    e1, e2, s1, s2 = b - a, c - a, ub - ua, uc - ua
    return e1, e2, s1, s2


def occlusion_rays(p, n, scene, reach, rays=48, seed=0):
    rng = np.random.default_rng(seed)
    t = np.cross(n, np.where(np.abs(n[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]))
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    b = np.cross(n, t)
    dark = np.zeros(len(p), F)
    turn = rng.uniform(0, 2 * np.pi, len(p))
    for i in range(rays):
        r = np.sqrt((i + .5) / rays)
        a = i * 2.39996 + turn
        d = (t * (r * np.cos(a))[:, None] + b * (r * np.sin(a))[:, None] + n * np.sqrt(max(0, 1 - r * r))).astype(F)
        far = scene.run((p + n * 0.0012 + d * .0008).astype(F), d, dists=np.full(len(p), reach, F), query='DISTANCE')
        dark += np.where(far < reach * .999, 1 - (far / reach) ** 1.0, 0)
    return 1 - dark / rays


def pixels(i):
    return texels(i)


def bake(items, shadows):
    """items: (点, 三角形, 法線, uv, 形, 素材, 段の細かさ, 遮蔽の組)"""
    from embreex import rtcore_scene as rs
    from embreex.mesh_construction import TriangleMesh
    who = np.full((size, size), -1, np.int32)
    bary = np.zeros((size, size, 2), F)
    start, spans = 0, []
    for v, t, n, uv, *_ in items:
        raster(uv.astype(F), t.astype(np.int64), size, who, bary, start)
        spans.append((start, start + len(t)))
        start += len(t)
    color, normal, finish = (np.zeros((size, size, 3), F) for _ in range(3))
    flat = who.ravel()
    order = np.argsort(flat, kind='stable')
    keys = flat[order]
    groups = {}
    for g, meshes in shadows.items():
        s = rs.EmbreeScene()
        for v, t in meshes:
            TriangleMesh(s, v.astype(F)[t])
        groups[g] = s
    # 画素を小分けにして、手分けして計算する。
    global texels
    work = []
    for i, (a, b) in enumerate(spans):
        at = order[np.searchsorted(keys, a):np.searchsorted(keys, b)]
        work += [(i, a, c) for c in np.array_split(at, len(at) // 120000 + 1) if len(c)]
    work.sort(key=lambda w: -len(w[2]))

    def texels(job):
        i, a, at = work[job]
        v, t, n, uv, f, m, step, group, reach, extra = items[i]
        k = flat[at] - a
        w = bary.reshape(-1, 2)[at]
        w = np.stack([1 - w[:, 0] - w[:, 1], w[:, 0], w[:, 1]], 1)
        tri = t[k]
        p = np.einsum('ij,ijk->ik', w, v[tri]).astype(F)
        base = np.einsum('ij,ijk->ik', w, n[tri])
        base /= np.maximum(np.linalg.norm(base, axis=1, keepdims=True), 1e-9)
        q, more = p, None
        if extra is not None:
            f, more = None, np.einsum('ij,ijk->ik', w, extra[tri]).astype(F)
            g = base.astype(F)
        for _ in range(3 if f else 0):
            q = q - slope(f, q, step * .35) * np.clip(chunked(f, q), -step, step)[:, None]
        if f:
            g = slope(f, q, step * .30)
            # 裏へ回り込んだ点は、もとの面の向きを使う。
            g = np.where((np.einsum('ij,ij->i', g, base) < 0.1)[:, None], base, g).astype(F)
        spot = Spots(q, g, m, more)
        if m.paint:
            m.paint(spot)
        shade = occlusion_rays(p, base.astype(F), groups[group], reach)
        if m.comb:
            g = g - more[:, 3:6] * m.comb(more)[:, None]
            g /= np.linalg.norm(g, axis=1, keepdims=True)
        if m.bump:
            e = 0.0005
            x = np.cross(g, np.where(np.abs(g[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]))
            x /= np.linalg.norm(x, axis=1, keepdims=True)
            y = np.cross(g, x)
            x, y = x.astype(F), y.astype(F)
            dx = (m.bump(q + x * e, g) - m.bump(q - x * e, g)) / (2 * e)
            dy = (m.bump(q + y * e, g) - m.bump(q - y * e, g)) / (2 * e)
            g = g - x * np.clip(dx, -2, 2)[:, None] - y * np.clip(dy, -2, 2)[:, None]
            g /= np.linalg.norm(g, axis=1, keepdims=True)
        # 接線の向きに直す。
        e1, e2, s1, s2 = tangent(v, uv, t, None)
        e1, e2, s1, s2 = e1[k], e2[k], s1[k], s2[k]
        # 面内で uv が1進む向き
        det = s1[:, 0] * s2[:, 1] - s2[:, 0] * s1[:, 1]
        sign = np.sign(det)
        q1, q0 = np.cross(e2, base), np.cross(base, e1)
        T = q1 * s1[:, :1] + q0 * s2[:, :1]
        B = q1 * s1[:, 1:] + q0 * s2[:, 1:]
        far = np.maximum((T * T).sum(1), (B * B).sum(1))
        scale = np.where(far > 0, 1 / np.sqrt(np.maximum(far, 1e-30)), 0)[:, None]
        hand = np.sign(np.einsum('ij,ij->i', np.cross(e1, e2), base))[:, None]
        T, B = T * scale * hand, B * scale * hand
        # T, B, N で表す連立を解く。
        M = np.stack([T, B, base], 2)
        ok = np.abs(np.linalg.det(M)) > 1e-4
        c = np.zeros_like(g)
        c[ok] = np.linalg.solve(M[ok], g[ok][..., None])[..., 0]
        c[~ok] = (0, 0, 1)
        c[:, 2] = np.maximum(c[:, 2], 0.05)
        c /= np.linalg.norm(c, axis=1, keepdims=True)
        return (np.clip(spot.color, 0, 1) ** (1 / 2.2),
                np.stack([c[:, 0] * .5 + .5, c[:, 1] * .5 + .5, np.clip(shade, 0, 1)], 1),
                np.stack([spot.rough, np.where(spot.glow > 0.02, .5 + .5 * spot.glow, spot.metal * .5), spot.team], 1))
    from concurrent.futures import ProcessPoolExecutor
    import multiprocessing
    with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
        for (i, a, at), (c, g, r) in zip(work, pool.map(pixels, range(len(work)))):
            color.reshape(-1, 3)[at], normal.reshape(-1, 3)[at], finish.reshape(-1, 3)[at] = c, g, r
    from scipy.ndimage import distance_transform_edt
    _, near = distance_transform_edt(who < 0, return_indices=True)
    return [np.clip(m[near[0], near[1]] * 255 + .5, 0, 255).astype(np.uint8) for m in (color, normal, finish)]


def picture(a, quality):
    from PIL import Image
    f = io.BytesIO()
    Image.fromarray(a).save(f, 'AVIF', quality=quality, subsampling='4:4:4', speed=5)
    return f.getvalue()


def chain_weights(chains, v):
    """揺れる部品の頂点を、近い列の前後2節へ割り当てる。"""
    size_ = [len(c) - 1 for c in chains]
    first = np.cumsum([0] + size_)
    dist, where, part = [], [], []
    for chain in chains:
        best = None
        for i, (a, b) in enumerate(zip(chain, chain[1:])):
            a, b = np.array(a, F), np.array(b, F)
            t = np.clip((v - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            d = np.linalg.norm(v - a - t[:, None] * (b - a), axis=1)
            if best is None:
                best = [d, np.zeros(len(v), int), t]
            else:
                k = d < best[0]
                best[0][k], best[1][k], best[2][k] = d[k], i, t[k]
        dist.append(best[0]), where.append(best[1]), part.append(best[2])
    d = np.array(dist)
    pick = np.argsort(d, 0)[:2]
    n = np.arange(len(v))
    index, weight = np.zeros((len(v), 4), int), np.zeros((len(v), 4), F)
    total = sum(1 / (d[c, n] ** 2 + 1e-5) for c in pick)
    for j, c in enumerate(pick):
        share = 1 / (d[c, n] ** 2 + 1e-5) / total
        i, t = np.array(where)[c, n], np.array(part)[c, n]
        other = np.clip(np.where(t > .5, i + 1, i - 1), 0, np.array(size_)[c] - 1)
        w = np.abs(t - .5)
        index[:, 2 * j], index[:, 2 * j + 1] = first[c] + i, first[c] + other
        weight[:, 2 * j], weight[:, 2 * j + 1] = share * (1 - w), share * w
    return index, weight


def torso_weights(rig, p):
    """胴の服。肩口とすそだけが、腕と脚に引かれて動く。骨は 胴、左右の肩、左右の股。"""
    w = np.zeros((len(p), 5))
    for i, s in enumerate((1, -1)):
        q = p * [s, 1, 1]
        w[:, 1 + i] = outward(rig, q) * smooth(q[:, 1], -.30, -.12) * (q[:, 0] > 0)
        t, _ = along(q, rig.hip, rig.knee)
        w[:, 3 + i] = smooth(t, -0.16, 0.26) * smooth(q[:, 0], -0.05, 0.05)
    w[:, 0] = np.maximum(0, 1 - w[:, 1:].sum(1))
    return w / w.sum(1, keepdims=True)


skins = dict(arm=arm_weights, leg=leg_weights, trunk=torso_weights)


def packed(weights):
    """重みの大きい4本に絞り、合計を255にする。"""
    top = np.argsort(-weights, 1)[:, :4]
    w = np.take_along_axis(weights, top, 1)
    w = w / w.sum(1, keepdims=True)
    q = np.floor(w * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    return top, q


class Avatar:
    def __init__(self, name, rig=None, detail=1.0, quality=(72, 82, 72)):
        """detail は三角形の多さ。細かな凹凸は画像に焼くので、部品の多いアバターは減らして軽くする。"""
        from rig import Rig
        self.detail, self.quality = detail, quality
        self.name, self.parts, self.chains, self.rig = name, {}, {}, rig or Rig()
        # 作り終えてから別の体型へ移すときの Physique。
        self.physique = None

    def part(self, name, *layers, step=0.003, reach=0.09, tex=1.0, group=None):
        """layers は (形, 素材[, 面の細かさ[, 画像の細かさ]])。group が同じ部品どうしは影を落とし合う。"""
        from cloths import painted
        self.parts[name] = dict(step=step, layers=[(l[0], painted(l[1]), *(*l[2:], 1.0, 1.0)[:2]) for l in layers], reach=reach, tex=tex, group=group or name)

    def soft(self, name, anchor, chains, *layers, spring=0.12, drag=0.08, weight=1.0, **k):
        self.part(name, *layers, **k)
        self.chains[name] = dict(anchor=anchor, spring=spring, drag=drag, weight=weight,
                                 chains=[[[round(float(x), 5) for x in p] for p in c] for c in chains])


def shape_job(job):
    name, i, f, step, fine, who = job
    if hasattr(f, 'mesh'):
        full, lite = f.mesh()
        return full, lite, 0
    try:
        return surface(f, step, fine, True)
    except ValueError as e:
        raise ValueError(f'{who} の {name} の {i} 番目: {e}')


def make(av, out):
    from concurrent.futures import ProcessPoolExecutor
    import multiprocessing
    t0 = time.time()
    global jobs
    # 毛を重ねる面は層の数だけ描くので、粗くして軽くする。毛先に隠れて差は見えない。
    jobs = [(name, i, l[0], p['step'], l[2] * av.detail * (.32 if l[1].fur else 1), av.name) for name, p in av.parts.items() for i, l in enumerate(p['layers'])]
    with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
        shapes = list(pool.map(run, range(len(jobs))))
    print(f'{av.name}: 形 {time.time() - t0:.0f}秒', flush=True)
    lo_hi = {}
    quant = []
    for (name, *_), ((v, t, n, *_), lite, area) in zip(jobs, shapes):
        a, b = lo_hi.get(name, (v.min(0), v.max(0)))
        lo_hi[name] = np.minimum(a, v.min(0)), np.maximum(b, v.max(0))
    for (name, *_), ((v, t, n, *_), lite, area) in zip(jobs, shapes):
        lo, hi = lo_hi[name]
        v = (lo + np.round((v - lo) / (hi - lo) * 65535) / 65535 * (hi - lo)).astype(F)
        n = np.round(n * 127) / 127
        quant.append((v, t, n.astype(F)))
    weights = [av.parts[name]['tex'] * av.parts[name]['layers'][i][3] for name, i, *_ in jobs]
    charts = unwrap(quant, weights)
    items, shadows = [], {}
    for (name, i, *_), (v, t, n), (index, tri, uv) in zip(jobs, quant, charts):
        p = av.parts[name]
        shadows.setdefault(p['group'], []).append((v, t))
        extra = shapes[len(items)][0][3:]
        items.append((v[index], tri, n[index], np.round(uv * 65535) / 65535, p['layers'][i][0], p['layers'][i][1], p['step'], p['group'], p['reach'], extra[0][index] if extra else None))
    maps = bake(items, shadows)
    print(f'{av.name}: 焼き込み {time.time() - t0:.0f}秒', flush=True)
    head, chunks, at = {}, [], 0

    def put(*blocks):
        nonlocal at
        first = at
        for b in blocks:
            data = b if isinstance(b, bytes) else b.tobytes()
            data += b'\0' * (-len(data) % 4)
            chunks.append(data)
            at += len(data)
        return first
    count = 0
    for name, p in av.parts.items():
        mine = [k for k, j in enumerate(jobs) if j[0] == name]
        lo, hi = lo_hi[name]
        for lite in (False, True):
            lo, hi = lo_hi[name]
            V, N, U, I, K, base, furs = [], [], [], [], [], 0, []
            for k in mine:
                paint = p['layers'][jobs[k][1]][1]
                kind = paint.kind
                if paint.fur and not lite:
                    long, comb, away = (*paint.fur, None)[:3]
                    furs.append([sum(len(i) for i in I), len(items[k][1]), long, list(comb), [*away[0], away[1]] if away else [0, 0, 0, 0]])
                v, t, n, uv = items[k][:4] if not lite else (*shapes[k][1], None)
                if uv is None:
                    uv = np.zeros((len(v), 2))
                    # 軽い形の色は、近い頂点の場所から借りる。
                    from scipy.spatial import cKDTree
                    uv = items[k][3][cKDTree(items[k][0]).query(v)[1]]
                V.append(v), N.append(n), U.append(uv), I.append(t + base), K.append(np.full(len(v), kind, np.uint8))
                base += len(v)
            V, N, U, I, K = (np.concatenate(a) for a in (V, N, U, I, K))
            V = np.clip(V, lo, hi)
            still, anchor = V, name in av.chains and av.chains[name]['anchor']
            if av.physique:
                N = av.physique.turn(name, V, N, anchor)
                V = av.physique.move(name, V, anchor).astype(F)
                if not lite:
                    edges = V.min(0) - 1e-3, V.max(0) + 1e-3
                lo, hi = edges
                V = np.clip(V, lo, hi)
            entry = dict(lo=np.round(lo.astype(float), 5).tolist(), size=np.round((hi - lo).astype(float), 5).tolist(), vertices=len(V), triangles=len(I), uv=True)
            if furs:
                entry['fur'] = furs
            blocks = [np.round((V - lo) / (hi - lo) * 65535).astype('<u2'), np.round(N * 127).astype('i1'), np.round(U * 65535).astype('<u2'), K,
                      I.astype('<u4' if len(V) > 65535 else '<u2')]
            skin = name if name in skins else None
            if name in av.chains:
                index, w = chain_weights(av.chains[name]['chains'], still)
                entry['soft'] = True
                blocks += [index.astype('u1'), np.round(w * 255).astype('u1')]
            elif skin:
                index, w = packed(skins[skin](av.rig, still.astype(float)))
                entry['soft'] = True
                blocks += [index.astype('u1'), w.astype('u1')]
            entry['at'] = put(*blocks)
            head[name + ('.lite' if lite else '')] = entry
            count += 0 if lite else len(I) * (2 if name in ('arm', 'leg') else 1)
    names = ('color', 'normal', 'finish')
    images = {}
    for name, m, q in zip(names, maps, av.quality):
        data = picture(m, q)
        images[name] = [put(data), len(data)]
    head['maps'] = images
    if av.chains:
        head[''] = {name: dict(c, chains=[av.physique.move(name, k, c['anchor']).round(5).tolist() for k in c['chains']]) if av.physique else c for name, c in av.chains.items()}
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    out.mkdir(exist_ok=True)
    (out / (av.name + '.bin')).write_bytes(np.array([len(text)], '<u4').tobytes() + text + b''.join(chunks))
    print(f'{av.name}: {count} 三角形、画像 {[v[1] // 1024 for v in images.values()]} KB、計 {(4 + len(text) + at) // 1024} KB、{time.time() - t0:.0f}秒', flush=True)
    return maps


def run(i):
    return shape_job(jobs[i])
