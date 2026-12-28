"""人の体の形。服の下の体、手袋や鎧の土台に使う。

human.npz は MakeHuman / MPFB2 の標準の体（CC0）から、若い男女の体形、筋肉の付き方、骨ごとの重みだけを抜き出したもの。
これを rig.py の基準の姿勢と寸法に合わせ、胴の座標の距離の格子にする。
"""
import hashlib
import pickle
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from drape import cache, distance, grid_field, relax
from rig import frame, unit

data = np.load(Path(__file__).parent / 'human.npz')
faces, seg, names = data['t'].astype(int), list(data['seg']), list(data['joints'])
other = cKDTree(data['v']).query(data['v'] * [-1, 1, 1])[1]


def figure(sex='male', muscle=.5, **more):
    """体形を決めた頂点と関節。more は shoulder=1 など、部分ごとの筋肉の強さ。"""
    v, j = data['v'].astype(float), data['joint'].astype(float)
    parts = {sex: 1, f'{sex}_average': 1 - abs(muscle * 2 - 1), f'{sex}_max': max(0, muscle * 2 - 1), f'{sex}_min': max(0, 1 - muscle * 2), **{'+' + k: a for k, a in more.items()}}
    for k, a in parts.items():
        v, j = v + a * data['d_' + k], j + a * data['j_' + k]
    v = (v + v[other] * [-1, 1, 1]) / 2
    return v, {str(k): p for k, p in zip(names, j)}


def fit(rig, sex='male', muscle=.5, girth=1.0, arm=1.0, leg=1.0, depth=1.0, waist=1.0, **more):
    """rig の姿勢に合わせた頂点。girth、arm、leg は太さ、depth は胴の厚み、waist は腰まわりの倍率。"""
    v, j = figure(sex, muscle, **more)
    S, H = j['l-shoulder'], j['l-upper-leg']
    ky = (rig.shoulder[1] - rig.hip[1]) / (S[1] - H[1])
    k = ky * girth
    left = v * [1, 1, 1]
    left[:, 0] = np.abs(left[:, 0])
    out = np.zeros_like(v)
    W = data['w'].astype(float) / 255
    side = v[:, 0] >= 0
    W = np.where(side[:, None], W, W[other])
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)

    def put(name, p):
        out[:] += W[:, seg.index(name)][:, None] * p
    # 胴。肩と股の位置が rig と重なるように、高さごとに幅を合わせる。
    y = left[:, 1]
    t = np.clip((y - H[1]) / (S[1] - H[1]), -.3, 1.4)
    wide = (rig.hip[0] / H[0]) * (1 - t) + rig.shoulder[0] / S[0] * t
    # 首と頭は幅を広げすぎない。
    up = np.clip((y - S[1] - .1) / .6, 0, 1)
    wide = wide * (1 - up) + k * up
    waisted = 1 + (waist - 1) * np.exp(-((t - .38) / .22) ** 2)
    trunk = np.stack([left[:, 0] * wide * waisted, (y - S[1]) * ky + rig.shoulder[1], (left[:, 2] - (S[2] + H[2]) / 2) * k * depth * waisted], 1)
    # 首は rig の頭の付け根へ、少し前に傾ける。
    trunk[:, 2] += .20 * np.clip(trunk[:, 1] - .10, 0, .2)
    put('trunk', trunk)
    put('head', trunk)

    def limb(name, a, b, hinge, A, B, turn, r):
        m = frame(a, b, hinge)
        M = frame(A, B, turn)
        q = (left - a) @ m[:3, :3]
        q[:, 1] *= np.linalg.norm(A - B) / np.linalg.norm(a - b)
        q[:, [0, 2]] *= r
        put(name, q @ M[:3, :3].T + A)
    e, w = j['l-elbow'], j['l-hand']
    h, h2 = -np.cross(unit(e - S), unit(w - e)), -np.cross(rig.upper, rig.lower)
    limb('upper', S, e, h, rig.shoulder, rig.elbow, h2, k * arm)
    limb('lower', e, w, h, rig.elbow, rig.wrist, h2, k * arm)
    n, f = j['l-knee'], j['l-ankle']
    x, x2 = np.array((1., 0, 0)), np.cross(rig.thigh, rig.shin)
    limb('thigh', H, n, x, rig.hip, rig.knee, x2, k * leg)
    limb('shin', n, f, x, rig.knee, rig.ankle, x2, k * leg)
    fore = frame(e, w, h)
    for name in seg:
        if name == 'hand' or name.startswith('finger'):
            put(name, (left - w) @ fore[:3, :3] * k @ rig.forearm[:3, :3].T + rig.wrist)
    put('foot', (left - f) * k + rig.ankle)
    out[~side, 0] *= -1
    return out


def body(rig, step=.004, soft=.0065, **k):
    """体の距離の形。soft の幅でならして、もとの面の角を消す。"""
    v = fit(rig, **k)
    file = cache / f"body-{hashlib.sha1(np.round(v, 5).tobytes()).hexdigest()[:12]}.pkl"
    cache.mkdir(parents=True, exist_ok=True)
    if not file.exists():
        # 目と口の中まで続く面を避け、頭の上半分は使わない。
        t = faces[(v[faces][:, :, 1] < .40).all(1)]
        used, t = np.unique(t, return_inverse=True)
        p, t = relax(v, faces)[used], t.reshape(-1, 3)
        a, b = p.min(0) - .03, p.max(0) + .03
        file.write_bytes(pickle.dumps((distance(p, t, a, b, step), a)))
    grid, lo = pickle.loads(file.read_bytes())
    from scipy.ndimage import gaussian_filter
    return grid_field(gaussian_filter(grid, soft / step), lo, step)
