"""布を体に着せて垂らし、しわのついた形を距離の格子として返す。

体より大きめに裁った布を、すそや襟だけ留めて重力で落とす。
余った丈がひじ、ひざ、足首にたまり、手で彫ったのでは出ない自然なしわになる。
"""
import hashlib
import pickle
from pathlib import Path

import numpy as np
from numba import njit

from kit import *

cache = Path(__file__).parent.parent / 'render/drape'


def grid_field(grid, lo, step):
    """距離の格子を、滑らかに補間する形に戻す。"""
    from scipy.ndimage import map_coordinates, spline_filter
    smooth = spline_filter(grid.astype(np.float32), 3, output=np.float32)
    top = np.array(grid.shape) - 1

    def f(x, y, z):
        x, y, z = np.broadcast_arrays(x, y, z)
        q = [(a - b) / step for a, b in zip((x, y, z), lo)]
        inside = [np.clip(a, 0, t) for a, t in zip(q, top)]
        out = length(*((a - b) * step for a, b in zip(q, inside)))
        d = map_coordinates(smooth, [a.ravel() for a in inside], order=3, prefilter=False, mode='nearest', output=np.float32)
        return d.reshape(x.shape) + out
    return f


def shape(f, lo, hi, step):
    lo, hi = np.array(lo, F), np.array(hi, F)
    axes = [np.arange(a, b, step, F) for a, b in zip(lo, hi)]
    grid = np.array(np.broadcast_to(f(*np.meshgrid(*axes, indexing='ij', sparse=True)), [len(a) for a in axes]), F)
    v, t, _, _ = marching_cubes(grid, 0, spacing=(step,) * 3)
    return (v + lo).astype(np.float64), t[:, ::-1].astype(np.int64)


def weave(garment, lo, hi, edge, gone):
    """形の表面を、ほぼ正方形の目の布にする。"""
    import bpy
    import bmesh
    bpy.ops.wm.read_factory_settings(use_empty=True)
    v, t = shape(garment, lo, hi, 0.007)
    m = bpy.data.meshes.new('cloth')
    m.from_pydata(v.tolist(), [], t.tolist())
    o = bpy.data.objects.new('cloth', m)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    m.remesh_voxel_size = edge
    m.use_remesh_fix_poles = True
    bpy.ops.object.voxel_remesh()
    b = bmesh.new()
    b.from_mesh(o.data)
    b.verts.ensure_lookup_table()
    bad = gone(np.array([q.co for q in b.verts]))
    bmesh.ops.delete(b, geom=[b.verts[i] for i in np.flatnonzero(bad)], context='VERTS')
    bmesh.ops.delete(b, geom=[q for q in b.verts if not q.link_faces], context='VERTS')
    # 離れ小島は布ではない。
    b.verts.ensure_lookup_table()
    left, best = set(b.verts), []
    while left:
        stack, seen = [next(iter(left))], set()
        while stack:
            q = stack.pop()
            if q in seen:
                continue
            seen.add(q)
            stack += [e.other_vert(q) for e in q.link_edges if e.other_vert(q) not in seen]
        left -= seen
        if len(seen) > len(best):
            best = seen
    bmesh.ops.delete(b, geom=[q for q in b.verts if q not in best], context='VERTS')
    b.verts.index_update()
    b.verts.ensure_lookup_table()
    p = np.array([q.co for q in b.verts], np.float64)
    faces = [[q.index for q in f.verts] for f in b.faces]
    edges = np.array([[q.index for q in e.verts] for e in b.edges])
    cross = np.array([[f[0], f[2]] for f in faces if len(f) == 4] + [[f[1], f[3]] for f in faces if len(f) == 4])
    # 曲げは、辺を共有する面の向かい合う点の距離で抑える。
    far = []
    for q in b.verts:
        ways = [(e.other_vert(q), e) for e in q.link_edges]
        for i, (r, e) in enumerate(ways):
            best_, pick = -0.6, None
            for r2, _ in ways[i + 1:]:
                c = (r.co - q.co).normalized().dot((r2.co - q.co).normalized())
                if c < best_:
                    best_, pick = c, r2
            if pick:
                far.append([r.index, pick.index])
    tri = np.array([t_ for f in faces for t_ in [(f[0], f[i], f[i + 1]) for i in range(1, len(f) - 1)]])
    b.free()
    return p, tri, edges, cross, np.array(far)


@njit(fastmath=True, cache=True)
def solve(x, v, inv, home, pairs, length, soft, dt, steps, gravity, drag):
    n = len(x)
    old = x.copy()
    for _ in range(steps):
        for i in range(n):
            for a in range(3):
                old[i, a] = x[i, a]
                if inv[i] > 0:
                    v[i, a] *= drag
                    if a == 1:
                        v[i, a] -= gravity * dt
                    x[i, a] += v[i, a] * dt
        for k in range(len(pairs)):
            i, j = pairs[k]
            w = inv[i] + inv[j]
            if w == 0:
                continue
            dx, dy, dz = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]
            d = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
            s = -(d - length[k]) / (w + soft[k] / (dt * dt)) / d
            a, b = s * inv[i], s * inv[j]
            x[i, 0] += a * dx; x[i, 1] += a * dy; x[i, 2] += a * dz
            x[j, 0] -= b * dx; x[j, 1] -= b * dy; x[j, 2] -= b * dz
        for i in range(n):
            for a in range(3):
                v[i, a] = min(3.0, max(-3.0, (x[i, a] - old[i, a]) / dt))


@njit(fastmath=True, cache=True)
def spread(x, inv, near, gap):
    """折り重なった布どうしを、厚みの分だけ離す。"""
    for k in range(len(near)):
        i, j = near[k]
        w = inv[i] + inv[j]
        if w == 0:
            continue
        dx, dy, dz = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]
        d = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
        if d < gap:
            s = (gap - d) / d / w * .5
            x[i, 0] += s * inv[i] * dx; x[i, 1] += s * inv[i] * dy; x[i, 2] += s * inv[i] * dz
            x[j, 0] -= s * inv[j] * dx; x[j, 1] -= s * inv[j] * dy; x[j, 2] -= s * inv[j] * dz


def simulate(cloth, body, rest, pin, edge, frames, stiff, gravity):
    from scipy.spatial import cKDTree
    p, tri, edges, cross, far = cloth
    r = rest(p)
    inv = np.where(pin(p) > .5, 0.0, 1.0)
    pairs = np.concatenate([edges, cross, far])
    length = np.linalg.norm(r[pairs[:, 0]] - r[pairs[:, 1]], axis=1)
    soft = np.concatenate([np.full(len(edges), 1e-8), np.full(len(cross), 2e-6), np.full(len(far), 1e-5 / stiff)])
    # 並びの偏りがしわの向きに出ないよう、解く順を混ぜる。
    rng = np.random.default_rng(3)
    order = rng.permutation(len(pairs))
    pairs, length, soft = pairs[order], length[order], soft[order]
    x, v = p + rng.normal(0, 2e-4, p.shape) * inv[:, None], np.zeros_like(p)
    dt = 1 / 60 / 12
    skin = 0.003
    ring = set(map(tuple, np.sort(pairs, 1)))
    for frame in range(frames):
        # 余った丈は少しずつ伸ばして、急に暴れるのを防ぐ。
        part = min(1, (frame + 1) / (frames * .4))
        start = np.linalg.norm(p[pairs[:, 0]] - p[pairs[:, 1]], axis=1)
        now = start + (length - start) * part
        if frame % 2 == 0:
            near = cKDTree(x).query_pairs(edge * .8, output_type='ndarray')
            near = near[np.linalg.norm(p[near[:, 0]] - p[near[:, 1]], axis=1) > edge * 1.6] if len(near) else np.zeros((0, 2), np.int64)
        for _ in range(3):
            solve(x, v, inv, p, pairs, now, soft, dt, 4, 9.8 * gravity, .992)
            spread(x, inv, near, edge * .7)
            f = x.astype(F)
            d = body(*f.T)
            hit = np.flatnonzero((d < skin) & (inv > 0))
            if len(hit):
                q, e = f[hit], 0.002
                g = np.stack([body(*(q + np.eye(3, dtype=F)[a] * F(e)).T) - body(*(q - np.eye(3, dtype=F)[a] * F(e)).T) for a in range(3)], 1).astype(float)
                g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
                x[hit] += g * (skin - d[hit])[:, None]
                # 体に触れた布は滑りにくい。
                v[hit] *= .6
    return p, x, tri


def relax(v, t, n=1, k=0.5):
    """格子の細かなぎざつきだけをならす。"""
    import scipy.sparse as sp
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    a = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2)
    a.data[:] = 1
    d = np.asarray(a.sum(1)).ravel()
    for i in range(2 * n):
        v = v + (k if i % 2 == 0 else -k * 1.04) * ((a @ v) / d[:, None] - v)
    return v


def distance(v, t, lo, hi, step, soft=0.9):
    """三角形の面までの距離の格子。soft は格子の段をならす強さ。"""
    import bpy  # noqa: F401  mathutils を使えるようにする
    from mathutils.bvhtree import BVHTree
    from scipy.spatial import cKDTree
    # 面を細かく分けて点で近似し、距離は最も近い面の平面で補正する。
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    n = np.cross(b - a, c - a)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    vn = np.zeros_like(v)
    for i in range(3):
        np.add.at(vn, t[:, i], n)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    pts, nrm = [v], [vn]
    for w in ((1/3, 1/3, 1/3), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (.66, .17, .17), (.17, .66, .17), (.17, .17, .66)):
        pts.append(a * w[0] + b * w[1] + c * w[2])
        m = vn[t[:, 0]] * w[0] + vn[t[:, 1]] * w[1] + vn[t[:, 2]] * w[2]
        nrm.append(m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12))
    pts, nrm = np.concatenate(pts), np.concatenate(nrm)
    # 面の近くの格子だけを調べる。
    from scipy.ndimage import binary_dilation, distance_transform_edt
    size = tuple(int(np.ceil((q - p) / step)) for p, q in zip(lo, hi))
    block = 4
    coarse = np.zeros([n // block + 2 for n in size], bool)
    coarse[tuple(((pts - lo) / step / block).astype(int).T)] = True
    coarse = binary_dilation(coarse, np.ones((3, 3, 3)))
    fine = np.repeat(np.repeat(np.repeat(coarse, block, 0), block, 1), block, 2)[:size[0], :size[1], :size[2]]
    at = np.argwhere(fine).astype(np.float32)
    g = at * F(step) + np.array(lo, F)
    d, i = cKDTree(pts).query(g, workers=1)
    off = g - pts[i]
    dot = np.einsum('ij,ij->i', off, nrm[i])
    side = np.sqrt(np.maximum(d ** 2 - dot ** 2, 0))
    # 離れた所の内と外は、粗い格子で最も近い面の向きから決める。
    from scipy.ndimage import zoom
    rough = [np.arange(n // block + 2) * step * block + p for n, p in zip(size, lo)]
    c = np.stack(np.meshgrid(*rough, indexing='ij'), -1).reshape(-1, 3)
    e, j = cKDTree(pts).query(c, workers=1)
    far = (e * np.where(np.einsum('ij,ij->i', c - pts[j], nrm[j]) > 0, 1, -1)).reshape([len(r) for r in rough])
    # 点の位置が合うように、間を直線で埋める。
    from scipy.ndimage import map_coordinates
    out = np.empty(size, np.float32)
    y, x = np.meshgrid(np.arange(size[1]) / block, np.arange(size[2]) / block, indexing='ij')
    for i in range(size[0]):
        out[i] = map_coordinates(far, [np.full(y.size, i / block), y.ravel(), x.ravel()], order=1, mode='nearest').reshape(y.shape)
    # 面のすぐそばでは平面までの距離、離れると点までの距離。
    out[fine] = np.where(side < 0.004, dot, d * np.where(dot > 0, 1, -1))
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(out, soft) if soft else out


def drape(name, garment, body, rest, pin, seams, edge=0.012, frames=45, stiff=4.0, gravity=1.0, thick=0.0, step=0.0035,
          lo=(-.8, -1.7, -.4), hi=(.8, .4, .4), fresh=False, smooth=2, salt=''):
    """garment は布の始まりの形、body は体。rest は裁断の寸法、pin は留める強さ、seams は切り開く所。
    thick=0 なら布の内側を中身とみなす形、正なら厚みを持つ1枚の布を返す。"""
    cache.mkdir(parents=True, exist_ok=True)
    pts = np.random.default_rng(1).uniform(lo, hi, (4000, 3)).astype(F)
    sign = hashlib.sha1()
    for a in (garment(*pts.T), body(*pts.T), rest(pts.astype(float)), pin(pts.astype(float)), seams(pts.astype(float)), np.array([edge, frames, stiff, gravity])):
        sign.update(np.round(np.asarray(a, float), 4).tobytes())
    file = cache / f'{name}-{sign.hexdigest()[:12]}{salt}.pkl'
    if fresh or not file.exists():
        file.write_bytes(pickle.dumps(simulate(weave(garment, lo, hi, edge, seams), body, rest, pin, edge, frames, stiff, gravity)))
    p, v, t = pickle.loads(file.read_bytes())
    if np.abs(v - p).max() > 0.5:
        raise ValueError(f'{name}: 布が暴れた {np.abs(v - p).max():.2f}')
    v = relax(v, t, smooth)
    a, b = v.min(0) - 0.03, v.max(0) + 0.03
    field = distance(v, t, a, b, step)
    f = grid_field(np.abs(field) - thick / 2 if thick else field, a, step)
    f.flat = unfold(p, v)
    return f, (p, v, t)


def unfold(p, v):
    """しわになった布の上の点を、垂らす前の位置に戻す。模様や切り替えの線を布に沿わせるために使う。"""
    from scipy.spatial import cKDTree
    tree = cKDTree(v)

    def flat(q):
        d, i = tree.query(np.asarray(q, float), k=6)
        w = 1 / (d ** 2 + 1e-6)
        w /= w.sum(1, keepdims=True)
        return (np.asarray(q, float) + np.einsum('ij,ijk->ik', w, (p - v)[i])).astype(F)
    return flat
