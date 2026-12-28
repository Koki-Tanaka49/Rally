"""毛束。曲線に沿う刃のような断面の帯を、面のまま組む。稜線と毛筋がはっきり出る。"""
import numpy as np

from kit import F, curve


class Hair:
    """add() で束を足す。形の代わりに layers へ渡せる。画像には束ごとの (先への位置, まわりの角度, 番号) が渡る。"""
    def __init__(self, segments=10, around=8, power=1.45):
        self.segments, self.around, self.power, self.rows = segments, around, power, []

    def add(self, points, width, thick, out=(0, 0, 1), root=0.55, tip=0.02, belly=0.30, twist=0.0):
        """out は束の表が向く方。belly は最も太い位置。"""
        self.rows.append((np.array(points, float), width, thick, np.array(out, float), root, tip, belly, twist))

    def lock(self, row, segments, around):
        points, width, thick, out, root, tip, belly, twist = row
        n = segments + 1
        s = np.linspace(0, 1, n) ** .9
        p = curve(points, 60)
        at = s * 59
        i = np.minimum(at.astype(int), 58)
        p = p[i] + (at - i)[:, None] * (p[i + 1] - p[i])
        grow = np.where(s < belly, root + (1 - root) * np.sin(s / belly * np.pi / 2), np.maximum(0, 1 - np.maximum(0, (s - belly) / (1 - belly)) ** 1.9))
        grow = grow * (1 - tip) + tip
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        o = np.broadcast_to(out, p.shape)
        o = o - d * np.einsum('ij,ij->i', o, d)[:, None]
        o /= np.linalg.norm(o, axis=1, keepdims=True)
        side = np.cross(d, o)
        if twist:
            c, z = np.cos(twist * s)[:, None], np.sin(twist * s)[:, None]
            o, side = o * c + side * z, side * c - o * z
        a = np.linspace(0, 2 * np.pi, around + 1)
        x, y = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / self.power), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / self.power)
        v = p[:, None] + side[:, None] * (x * width * grow[:, None])[..., None] + o[:, None] * (y * thick * grow[:, None])[..., None]
        # 法線は断面の傾きと、先細りから求める。
        nx, ny = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .9 / width, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .9 / thick
        m = side[:, None] * nx[None, :, None] + o[:, None] * ny[None, :, None]
        m /= np.linalg.norm(m, axis=2, keepdims=True)
        dv = np.gradient(v, axis=0)
        m = m - dv * (np.einsum('ijk,ijk->ij', m, dv) / np.maximum(np.einsum('ijk,ijk->ij', dv, dv), 1e-12))[..., None]
        m /= np.maximum(np.linalg.norm(m, axis=2, keepdims=True), 1e-9)
        k = np.arange(segments)[:, None] * (around + 1) + np.arange(around)[None]
        w = around + 1
        t = np.concatenate([np.stack([k, k + 1, k + w], -1).reshape(-1, 3), np.stack([k + 1, k + w + 1, k + w], -1).reshape(-1, 3)])
        q = np.stack([np.repeat(s[:, None], w, 1), np.repeat(a[None], n, 0)], -1)
        across = np.cross(m, d[:, None])
        # 向きを外側へ揃える。
        c = np.cross(v.reshape(-1, 3)[t[:, 1]] - v.reshape(-1, 3)[t[:, 0]], v.reshape(-1, 3)[t[:, 2]] - v.reshape(-1, 3)[t[:, 0]])
        if np.einsum('ij,ij->', c, m.reshape(-1, 3)[t[:, 0]]) < 0:
            t = t[:, ::-1]
        return v.reshape(-1, 3), t, m.reshape(-1, 3), q.reshape(-1, 2), across.reshape(-1, 3), np.linalg.norm(np.diff(p, axis=0), axis=1).sum()

    def build(self, segments, around):
        V, T, N, Q, base = [], [], [], [], 0
        for i, row in enumerate(self.rows):
            v, t, n, q, across, l = self.lock(row, segments, around)
            V.append(v), T.append(t + base), N.append(n)
            Q.append(np.hstack([q, np.full((len(v), 1), i), across]))
            base += len(v)
        return [np.concatenate(a) for a in (V, T, N, Q)]

    def mesh(self):
        v, t, n, q = self.build(self.segments, self.around)
        v2, t2, n2, _ = self.build(min(self.segments, max(4, self.segments // 2)), 4)
        return (v.astype(F), t.astype(np.uint32), n.astype(F), q.astype(F)), (v2.astype(F), t2.astype(np.uint32), n2.astype(F))


def strands(amount=0.45, count=9):
    """毛筋。q は (先への位置, 角度, 束の番号)。まわりの向きの傾きを返す。"""
    def slope(q):
        u, a, k = q[:, 0], q[:, 1], np.round(q[:, 2])
        b = a + .12 * np.sin(u * 5 + k)
        return amount * (np.sin(b * count + k * 1.7) * .5 + np.sin(b * count * 2.1 + k * 3.1 + u * 3) * .35 + np.sin(b * count * 4.3 + k + u * 5) * .3) * np.clip(1.2 - u * .7, 0, 1)
    return slope


def rescaled(hair, s, at):
    import copy
    o = copy.copy(hair)
    at = np.array(at, float)
    o.rows = [(p * s + at, w * s, t * s, *more) for p, w, t, *more in hair.rows]
    return o


Hair.scaled = rescaled



class Scalp:
    """頭の丸み。毛束の通り道を、向き az（正面が0）と高さ el（度）で決める。"""
    def __init__(self, c=(0, .040, -.014), R=(.103, .118, .120)):
        self.c, self.R = np.array(c, float), np.array(R, float)

    def at(self, az, el, lift=1.0):
        a, e = np.deg2rad(az), np.deg2rad(el)
        return self.c + self.R * lift * np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])

    def out(self, p):
        q = (np.asarray(p, float) - self.c) / self.R ** 2
        return q / np.linalg.norm(q)

    def over(self, a, b, n=4, lift=1.0, rise=.03):
        """a から b へ頭の丸みに沿う道。"""
        u, v = (np.asarray(a, float) - self.c) / self.R, (np.asarray(b, float) - self.c) / self.R
        out = []
        for t in np.linspace(0, 1, n):
            w = u * (1 - t) + v * t
            r = np.linalg.norm(u) * (1 - t) + np.linalg.norm(v) * t
            out.append(self.c + self.R * w / np.linalg.norm(w) * r * (lift + rise * np.sin(t * np.pi)))
        return out
