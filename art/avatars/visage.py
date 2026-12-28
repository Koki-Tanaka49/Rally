"""人の顔。大きな目を持つ、少し誇張した造形。座標は頭の中心が原点で、顔は +Z。"""
from kit import *
from studio import Paint


def lerp(x, pts):
    a = np.array(pts, F)
    return np.interp(x, a[:, 0], a[:, 1]).astype(F)


class Face:
    """jaw はあごの幅、chin はあごの長さ、eye は目の高さと大きさ、tilt は目じりの上がり方。"""
    def __init__(self, jaw=1.0, chin=1.0, eye=1.0, open_=1.0, tilt=0.10, nose=1.0, brow=1.0, lips=1.0):
        self.eye, self.open, self.tilt, self.c = eye, open_, tilt, (0.0395, 0.002)
        head = loft([[-0.127 * chin, 0.018 * jaw, 0.016, 0.066], [-0.119 * chin, 0.032 * jaw, 0.034, 0.058], [-0.100, 0.053 * jaw, 0.056, 0.042], [-0.070, 0.0715 * jaw, 0.076, 0.026],
                     [-0.035, 0.0825, 0.091, 0.012], [0.005, 0.089, 0.101, 0.002], [0.045, 0.095, 0.110, -0.006], [0.085, 0.092, 0.107, -0.012], [0.120, 0.070, 0.082, -0.014], [0.146, 0.030, 0.036, -0.014]], 2.12)
        f = union(head, mirror(ellipsoid((0.050, -0.030, 0.062), (0.026, 0.022, 0.024))), k=0.04)
        f = union(f, ellipsoid((0, -0.112 * chin, 0.074), (0.018 * jaw, 0.012, 0.014)), k=0.03)
        # 眉の張りと、目のくぼみ
        f = union(f, mirror(capsule((0.012, 0.030, 0.099), (0.060, 0.036, 0.078), 0.010, 0.007)), k=0.030)
        f = cut(f, mirror(ellipsoid((0.0400, 0.000, 0.1135), (0.030, 0.0195, 0.0165))), k=0.022)
        # 鼻
        f = union(f, capsule((0, 0.020, 0.0985), (0, -0.026, 0.1115 + .004 * nose), 0.0055, 0.0072 * nose), k=0.022)
        f = union(f, mirror(ellipsoid((0.0085 * nose, -0.0300, 0.1065), (0.0072, 0.0060, 0.0085))), k=0.009)
        f = cut(f, mirror(ellipsoid((0.0058, -0.0362, 0.1100), (0.0032, 0.0022, 0.0045))), k=0.004)
        # 口もと
        f = union(f, ellipsoid((0, -0.066, 0.0900), (0.026, 0.020, 0.0135)), k=0.022)
        f = cut(f, capsule((0, -0.043, 0.1095), (0, -0.054, 0.1080), 0.0022), k=0.007)
        line = lambda x, y, z: length(np.maximum(np.abs(x) - 0.0205, 0), y + 0.0655 - 3.5 * x * x, np.maximum(0.088 - z, 0)) - 0.0010
        up = both(ellipsoid((0, -0.0612, 0.0985), (0.0205, 0.0058, 0.0068 * lips)), lambda x, y, z: -0.0655 + 3.5 * x * x - y, k=.002)
        low = both(ellipsoid((0, -0.0716, 0.0975), (0.0175, 0.0064, 0.0078 * lips)), lambda x, y, z: y + 0.0655 - 3.5 * x * x, k=.002)
        f = union(f, up, low, k=0.0035)
        self.f0 = cut(f, line, k=0.0040)
        self.ball = mirror(ball((self.c[0] * 1.0, self.c[1], 0.0655), 0.0320))
        self.lid = 0.0030
        slit = lambda x, y, z: np.maximum(self.slit(x, y), 0.03 - z)
        fold = lambda x, y, z: np.maximum(np.abs(self.slit(x, y) - .0052) - .0004, np.maximum(-(np.abs(y) * 0 + self.uv(x, y)[1]), .05 - z))
        socket = cut(cut(self.f0, fold, k=.0016), slit, k=0.0022)
        ear = cut(ellipsoid((0.0925, -0.004, -0.010), (0.011, 0.030, 0.019)), ellipsoid((0.1035, 0.000, -0.004), (0.0075, 0.020, 0.0115)), k=0.005)
        ear = union(ear, capsule((0.0965, 0.010, 0.002), (0.0965, -0.012, -0.004), 0.0024), k=0.004)
        self.ears = mirror(turn(ear, 'x', 0.18, (0.09, 0, -0.01)))
        self.skin = union(socket, self.ears, k=0.010)
        self.white = both(self.ball, slit_grow(slit, 0.004), grow(self.f0, -.0012), k=0.0008)

    def uv(self, x, y):
        """目を中心にした座標。u は目頭 -1 から目じり +1。"""
        x, y = (np.abs(x) - self.c[0]) / self.eye, (y - self.c[1]) / self.eye
        c, s = np.cos(self.tilt), np.sin(self.tilt)
        return x * c + y * s, y * c - x * s

    def edges(self, u):
        t = np.clip(u / 0.0235, -1, 1)
        top = 0.0138 * self.open * (1 - np.abs(t + .10 * (1 - t * t)) ** 3.0) ** .70 * (1 + .16 * t)
        low = -0.0118 * self.open * (1 - np.abs(t) ** 2.6) ** .80 * (1 + .22 * t)
        return top, low

    def slit(self, x, y):
        u, v = self.uv(x, y)
        top, low = self.edges(u)
        side = np.abs(u) - 0.0235
        return np.maximum(np.maximum(v - top, low - v) * .8, side) * self.eye

    def lashes(self, thick=1.0):
        """上まぶたの縁と、目じりではねるまつ毛。"""
        def f(x, y, z):
            u, v = self.uv(x, y)
            t = u / 0.0235
            top, _ = self.edges(u)
            w = 0.0016 * thick * (0.50 + .80 * np.clip(t + .5, 0, 1.6))
            wing = 0.0075 * np.clip(t - .82, 0, 1)
            lid = np.maximum(np.abs(v - top - w * .55 - wing) - w, np.maximum(-t - .86, t - 1.20) * .02)
            return np.maximum(np.maximum(lid, np.abs(self.f0(x, y, z) + .0005) - 0.0032), 0.02 - z)
        return f

    def brows(self, thick=0.0050, height=0.030, angle=0.18, length_=0.030):
        def f(x, y, z):
            u = (np.abs(x) - self.c[0] - .001) / length_
            v = y - height - angle * .03 * u + 0.0075 * (u - .35) ** 2
            w = thick * np.clip(1.05 - .75 * np.clip(u, -1, 1) - .3, .12, 1)
            return np.maximum(np.maximum(np.abs(v) - w, (np.abs(u) - 1) * length_), np.maximum(np.abs(self.f0(x, y, z) - .0008) - 0.0022, 0.02 - z))
        return f

    def eyes(self, iris, dark, glow=0.10):
        """白目、虹彩、瞳、映り込み。"""
        def paint(s):
            x, y = np.abs(s.p[:, 0]), s.p[:, 1]
            side = np.sign(s.p[:, 0])
            u, v = (x - self.c[0] + .0012) / self.eye, (y - self.c[1] - .0008) / self.eye
            r = np.hypot(u, v * .93)
            _, top = self.uv(s.p[:, 0], y)
            e, _ = self.edges(self.uv(s.p[:, 0], y)[0])
            s.mix(np.clip((top - e + .0065) / .0065, 0, 1) * .55, (.20, .22, .30))
            R = 0.0142
            k = lambda a, b: np.clip((b - r) / (b - a), 0, 1)
            a = np.arctan2(v, u)
            s.mix(k(R - .0006, R + .0005), dark)
            fibre = .75 + .25 * np.sin(a * 23 + 2 * np.sin(a * 7)) * np.sin(a * 41)
            light = np.array(Paint(iris).color, F)[None] * (fibre * np.clip(.62 - v / R * .95, .16, 1.7))[:, None]
            w = k(R - .0026, R - .0010)
            s.color += (light - s.color) * w[:, None]
            s.mix(k(.0056, .0064), dark)
            # 映り込みは両目とも同じ側から
            g = np.hypot(u * side - .0042, v - .0052)
            s.mix(np.clip((.0034 - g) / .0006, 0, 1), (1, 1, 1), glow=.22)
            g = np.hypot(u * side + .0046, v + .0050)
            s.mix(np.clip((.0017 - g) / .0006, 0, 1) * .8, (1, 1, 1), glow=.12)
        return Paint((.80, .81, .83), .06, paint=paint)

    def complexion(self, tone, lip, blush=0.35, shade=None):
        """血色。ほお、鼻先、耳、唇に赤みを差す。"""
        base = np.array(Paint(tone).color, F)
        red = base * np.array((1.12, .62, .56), F)

        def paint(s):
            x, y, z = np.abs(s.p[:, 0]), s.p[:, 1], s.p[:, 2]
            soft = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2))
            s.mix(blush * soft((.054, -.032, .080), (.022, .015, .03)), red)
            s.mix(blush * .7 * soft((0, -.030, .118), (.012, .010, .014)), red)
            s.mix(blush * np.clip((x - .092) / .006, 0, 1) * (z < .02), red)
            # まぶたの縁
            s.mix(np.clip((.0030 - self.slit(s.p[:, 0], y)) / .0030, 0, 1) * (z > .05) * .45, red * .75)
            up = (y > -.0655 + 3.5 * x * x)
            d = np.where(up, ((x / .0205) ** 2 + ((y + .0612) / .0062) ** 2), ((x / .0178) ** 2 + ((y + .0716) / .0068) ** 2))
            w = np.clip((1.02 - d) / .35, 0, 1) * (z > .08)
            s.mix(w * .75, lip, rough=.34)
            hole = np.hypot((x - .0060) / .0040, (y + .0352) / .0026)
            s.mix(np.clip((1.25 - hole) / .5, 0, 1) * (z > .095), base * .18, rough=.9)
            line = np.clip((.0016 - np.abs(y + .0655 - 3.5 * x * x)) / .0010, 0, 1) * (x < .0225) * (z > .08)
            s.mix(line * .8, np.array(Paint(lip).color) * .22)
        return Paint(tone, .50, kind=SKIN, paint=paint)


def slit_grow(f, r):
    return lambda x, y, z: f(x, y, z) - r


def scaled(f, s, at=(0, 0, 0)):
    return lambda x, y, z: f((x - at[0]) / s, (y - at[1]) / s, (z - at[2]) / s) * s


def resized(m, s, at=(0, 0, 0)):
    """scaled() した形に、もとの大きさで書いた素材を合わせる。"""
    at = np.array(at, F)
    o = m.but()
    if m.paint:
        def paint(q):
            p = q.p
            q.p = (p - at) / F(s)
            m.paint(q)
            q.p = p
        o.paint = paint
    if m.bump:
        o.bump = lambda p, n: m.bump((p - at) / F(s), n) * s
    return o


def enlarged(layers, s, at=(0, 0, 0)):
    """部品の並びを、まとめて大きくする。"""
    from cloths import painted
    out = []
    for f, m, *more in layers:
        out.append((f.scaled(s, at), painted(m), *more) if hasattr(f, 'mesh') else (scaled(f, s, at), resized(painted(m), s, at), *more))
    return out
