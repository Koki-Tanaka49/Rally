"""体型の作り替え。標準に近い体で作り込んだ服や鎧を、体ごと別の体型へ移す。

形も模様も焼き終えてから頂点だけを動かすので、縫い目や飾りは体に付いたままになる。
胴は高さごとの幅と厚み、手足は骨の長さと、付け根・中ほど・先の太さで決める。
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

from rig import along, outward, smooth, unit


def profile(stops):
    """高さや位置ごとの倍率。間はなめらかにつなぎ、外は端の値のままにする。"""
    at, value = np.array(sorted(stops.items() if isinstance(stops, dict) else enumerate(stops)), float).T
    f = PchipInterpolator(at, value)
    return lambda t: f(np.clip(t, at[0], at[-1]))


class Physique:
    def __init__(self, old, new, wide=None, deep=None, arm=(1, 1, 1), leg=(1, 1, 1), head=1.0, foot=1.0):
        """old は作ったときの Rig、new は移した先の Rig。wide と deep は、もとの高さごとの胴の幅と厚みの倍率。
        肩と股の高さの幅は、関節の幅の比から決まる。"""
        self.old, self.new, self.head, self.foot = old, new, head, foot
        a, b = old.hip[1], old.shoulder[1]
        wide, deep = dict(wide or {}), dict(deep or {0: 1})
        wide[a], wide[b] = new.hip[0] / old.hip[0], new.shoulder[0] / old.shoulder[0]
        self.wide, self.deep = profile(wide), profile(deep) if len(deep) > 1 else lambda t: np.full(np.shape(t), next(iter(deep.values())))
        # 腰から下は脚の伸びに、肩から上はもとの長さに合わせる。
        low, tall = new.leg / old.leg, (new.shoulder[1] - new.hip[1]) / (b - a)
        ys = np.array([a - .8, a - .4, a - .12, a, (a + b) / 2, b, b + .08, b + .3])
        to = np.array([new.hip[1] - .8 * low, new.hip[1] - .4 * low, new.hip[1] - .12 * (low + tall) / 2, new.hip[1], (new.hip[1] + new.shoulder[1]) / 2, new.shoulder[1], new.shoulder[1] + .08, new.shoulder[1] + .3])
        rise = PchipInterpolator(ys, to)
        self.rise = lambda y: rise(np.clip(y, ys[0], ys[-1])) + np.minimum(y - ys[0], 0) * low + np.maximum(y - ys[-1], 0)
        self.arm, self.leg = profile(arm), profile(leg)

    def torso(self, p):
        return np.stack([p[:, 0] * self.wide(p[:, 1]), self.rise(p[:, 1]), p[:, 2] * self.deep(p[:, 1])], 1)

    def link(self, name, q):
        """手足の部品の座標。"""
        arm = name in ('upperArm', 'forearm')
        a, b = (self.old.arm, self.new.arm) if arm else (self.old.leg, self.new.leg)
        r = (self.arm if arm else self.leg)(.5 - q[:, 1] / a + (name in ('forearm', 'shin')))
        return np.stack([q[:, 0] * r, q[:, 1] * b / a, q[:, 2] * r], 1)

    def bone(self, name, p):
        key = dict(thigh='thighs', shin='shins').get(name, name)
        a, b = getattr(self.old, key), getattr(self.new, key)
        q = self.link(name, (p - a[:3, 3]) @ a[:3, :3])
        return q @ b[:3, :3].T + b[:3, 3]

    def limb(self, kind, p):
        """左の腕か脚。関節の前後は、上下の骨の動きを混ぜる。"""
        o = self.old
        first, second, at, way = ('upperArm', 'forearm', o.elbow, unit(o.upper + o.lower)) if kind == 'arm' else ('thigh', 'shin', o.knee, unit(o.thigh + o.shin))
        t = smooth((p - at) @ way, -.09, .09)[:, None]
        return self.bone(first, p) * (1 - t) + self.bone(second, p) * t

    def cloth(self, p, kind=None):
        """胴の座標で書いた、胴、腕、脚。つなぎ目がずれないよう、どれも同じ重みで混ぜる。"""
        o = self.old
        q = np.abs(p) * [1, 0, 0] + p * [0, 1, 1]
        t, _ = along(q, o.hip, o.knee)
        foot = smooth(t, -.16, .26) * (1 if kind == 'leg' else smooth(q[:, 0], -.05, .05))
        hand = outward(o, q) * smooth(q[:, 1], -.30, -.12)
        if kind == 'arm':
            t, _ = along(q, o.shoulder, o.elbow)
            hand, foot = np.maximum(outward(o, q), smooth(t, .45, .6)), 0 * foot
        elif kind == 'leg':
            hand = 0 * hand
        rest = np.maximum(0, 1 - hand - foot)
        total = (rest + hand + foot)[:, None]
        out = (self.torso(q) * rest[:, None] + self.limb('arm', q) * hand[:, None] + self.limb('leg', q) * foot[:, None]) / total
        if kind == 'leg':
            # 股の縫い目が左右で行き違わないよう、内側は中央からの距離の比で決める。
            near = 1 - smooth(q[:, 0], .01, .07)
            out[:, 0] += near * (q[:, 0] * self.wide(o.hip[1]) - out[:, 0]) * smooth(q[:, 1], o.hip[1] - .30, o.hip[1] - .12)
        out[:, 0] *= np.where(p[:, 0] < 0, -1, 1)
        return out

    def move(self, name, p, anchor=None):
        p = np.asarray(p, float)
        if name in ('head', 'visor') or anchor == 'head':
            return p * self.head
        if anchor:
            return self.torso(p)
        if name in ('trunk', 'torso', 'pelvis', 'arm', 'leg'):
            return self.cloth(p, name)
        if name in ('upperArm', 'forearm', 'thigh', 'shin'):
            return self.link(name, p)
        if name == 'shoe':
            floor = np.array((0, -.108, 0))
            return (p - floor) * self.foot + floor
        return p

    def turn(self, name, p, n, anchor=None):
        """動かしたあとの面の向き。"""
        p, h = np.asarray(p, float), .003
        j = np.stack([(self.move(name, p + e, anchor) - self.move(name, p - e, anchor)) / (2 * h) for e in np.eye(3) * h], 2)
        m = np.linalg.solve(np.swapaxes(j, 1, 2) + np.eye(3) * 1e-9, np.asarray(n, float)[:, :, None])[:, :, 0]
        return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
