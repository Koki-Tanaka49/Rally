"""体を貼り合わせずに作るための、基準の姿勢。

継ぎ目のない服や肌は、この姿勢のまま胴の座標で造形する。ゲームでは手足の骨に沿って曲がる。
数値を変えたら public/skeleton.js の値もそろえる。左側だけを作り、右側は鏡映する。
"""
import numpy as np

F = np.float32
ARM, LEG = 0.46, 0.52


def unit(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


def frame(a, b, hinge):
    """手足の部品と同じ向きの座標。+Y が胴側、+X が曲がる軸。"""
    m = np.eye(4)
    y = unit(a - b)
    x = unit(hinge - y * (hinge @ y))
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, np.cross(x, y), (a + b) / 2
    return m


class Rig:
    upper, lower = unit((0.60, -0.80, -0.02)), unit((0.44, -0.72, 0.42))
    thigh, shin = unit((0.13, -0.98, 0.10)), unit((0.05, -0.985, -0.15))

    def __init__(self, shoulder=0.204):
        self.shoulder = np.array((shoulder, 0.035, 0.0))
        self.elbow = self.shoulder + self.upper * ARM
        self.wrist = self.elbow + self.lower * ARM
        self.hip = np.array((0.112, -0.516, 0.0))
        self.knee = self.hip + self.thigh * LEG
        self.ankle = self.knee + self.shin * LEG
        bend = -np.cross(self.upper, self.lower)
        self.upperArm = frame(self.shoulder, self.elbow, unit(bend))
        self.forearm = frame(self.elbow, self.wrist, unit(bend))
        bend = np.cross(self.thigh, self.shin)
        self.thighs = frame(self.hip, self.knee, unit(bend))
        self.shins = frame(self.knee, self.ankle, unit(bend))


def place(f, m):
    """手足の座標で書いた形を、胴の座標に置く。"""
    inv = np.linalg.inv(m).astype(F)

    def g(x, y, z):
        return f(*(inv[i, 0] * x + inv[i, 1] * y + inv[i, 2] * z + inv[i, 3] for i in range(3)))
    return g


def along(p, a, b):
    """点を線分 ab に投影した位置（a で 0、b で 1。端の外にも伸びる）と、軸からの距離。"""
    d = b - a
    t = (p - a) @ d / (d @ d)
    return t, np.linalg.norm(p - a - t[:, None] * d, axis=1)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# 骨の番号。public/skeleton.js と揃える。
BODY, SWING, HALF, UPPER, LOWER = range(5)


def arm_weights(rig, p):
    """胴から肩、肩からひじへの重み。二の腕のねじれは、肩からひじまで少しずつ伝える。"""
    t, _ = along(p, rig.shoulder, rig.elbow)
    e, _ = along(p, rig.elbow, rig.wrist)
    # ひじは、上腕と前腕の二等分面からの距離で分ける。
    cut = (p - rig.elbow) @ unit(rig.upper + rig.lower)
    return limb_weights(smooth(t, -0.16, 0.20), t, smooth(cut, -0.075, 0.075))


def leg_weights(rig, p):
    t, _ = along(p, rig.hip, rig.knee)
    cut = (p - rig.knee) @ unit(rig.thigh + rig.shin)
    return limb_weights(smooth(t, -0.16, 0.26), t, smooth(cut, -0.09, 0.09))


def limb_weights(out, t, low):
    w = np.zeros((len(t), 5))
    twist = np.clip((t - 0.1) / 0.75, 0, 1) * 2
    w[:, SWING] = np.clip(1 - twist, 0, 1)
    w[:, HALF] = 1 - np.abs(twist - 1)
    w[:, UPPER] = np.clip(twist - 1, 0, 1)
    w *= ((1 - low) * out)[:, None]
    w[:, LOWER] = low * out
    w[:, BODY] = 1 - out
    return w
