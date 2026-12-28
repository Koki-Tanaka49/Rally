"""布、革、金属などの素材と、縫い目や編み目の凹凸。"""
from kit import *
from studio import Paint


def noise(p, scale, seed=0):
    """滑らかな乱れ。-1〜1。"""
    q = p * F(scale) + F(seed * 17.31)
    i = np.floor(q)
    f = q - i
    f = f * f * (3 - 2 * f)
    i = i.astype(np.int64)

    def h(a, b, c):
        k = (i[:, 0] + a) * 73856093 ^ (i[:, 1] + b) * 19349663 ^ (i[:, 2] + c) * 83492791
        k = (k ^ (k >> 13)) * 1274126177 & 0x7fffffff
        return (k % 65536).astype(F) / 32767.5 - 1
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * h(a, b, c)
    return out


def fabric(amount=0.00006, drift=0.0):
    """布のざらつき。織り目は画素より細かいので、うっすらとだけ見せる。"""
    def bump(p, n):
        return amount * 1.8 * noise(p, 330) + drift * noise(p, 34)
    return bump


def total(*fs):
    return lambda p, n: sum(f(p, n) for f in fs)


def at(f):
    """形の道具と同じ (x, y, z) の式を、点の並びで受ける。"""
    return lambda p: f(p[:, 0], p[:, 1], p[:, 2])


def seam(line, width=0.0012, deep=0.0011, stitch=None, gap=0.0046, along=None):
    """line=0 に沿う縫い合わせの溝。stitch を渡すと、その距離だけ離れて並縫いの糸が走る。"""
    line = at(line)
    along = at(along) if along else (lambda p: p[:, 1])

    def bump(p, n):
        d = np.abs(line(p))
        h = -deep * np.exp(-(d / width) ** 2)
        h = h + deep * .5 * np.exp(-((d - width * 2.6) / (width * 2)) ** 2)
        if stitch:
            t = along(p) / gap
            t = np.abs(t - np.round(t)) * 2
            h = h + .0008 * np.exp(-((d - stitch) / .0008) ** 2) * np.clip((.72 - t) * 5, 0, 1) - .0005 * np.exp(-((d - stitch) / .0018) ** 2)
        return h
    return bump


def sewn(f, m):
    """素材 m の模様と縫い目を、しわになる前の布の位置で描く。f は布の計算で作った形。"""
    o = m.but()
    if m.paint:
        def paint(s):
            p = s.p
            s.p = f.flat(p)
            m.paint(s)
            s.p = p
        o.paint = paint
    if m.bump:
        o.bump = lambda p, n: m.bump(f.flat(p), n)
    return o


def rib(way, pitch=0.0052, amp=0.0011):
    """way の角度で回る、ゴム編みの縦うね。"""
    way = at(way)
    return lambda p, n: amp * np.abs(np.sin(way(p) * np.pi / pitch)) ** .7


def cloth(color, rough=0.82, bump=None, **k):
    return Paint(color, rough, kind=CLOTH, bump=bump or fabric(), **k)


def edge(d, soft=0.0006):
    """境目がくっきりした塗り分けの重み。d<0 が内側。"""
    return np.clip(.5 - d / soft / 2, 0, 1)


STEEL = Paint((0.60, 0.61, 0.63), 0.27, 1.0)
DARKSTEEL = Paint((0.18, 0.185, 0.20), 0.36, 1.0)
GOLD = Paint((0.95, 0.60, 0.20), 0.24, 1.0)
RUBBER = Paint((0.022, 0.022, 0.024), 0.78)
WHITE = Paint((0.74, 0.75, 0.76), 0.30)
BLACK = Paint((0.020, 0.021, 0.025), 0.30)
TEAM = Paint((1, 1, 1), 0.27, team=1)
LAMP = Paint((1, 1, 1), 0.4, glow=1, team=1)


# ---- kit.py の mat() で書いた素材を、焼き込み用に読み替える ----------------------
def flat(p, n):
    """面に沿った2つの座標。水平と、それに直交する向き。"""
    h = np.stack([n[:, 2], np.zeros(len(n), F), -n[:, 0]], 1)
    l = np.linalg.norm(h, axis=1)
    top = l < .35
    a = np.where(np.abs(n[:, 2]) >= np.abs(n[:, 0]), p[:, 0], p[:, 2])
    return np.where(top, p[:, 0], a), np.where(top, p[:, 2], p[:, 1])


def cells(p, scale, seed=0):
    """近い種の点への2つの距離（ひび、氷、岩の割れ目）。"""
    q = p * F(scale)
    i = np.floor(q).astype(np.int64)
    a = np.full(len(p), 9., F)
    b = a.copy()
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + (dx, dy, dz)
                k = c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ seed * 97531
                r = np.stack([((k * m & 0x7fffffff) >> 7) % 1000 / 1000 for m in (1274126177, 1911520717, 2654435761)], 1)
                d = np.linalg.norm(c + r - q, axis=1).astype(F)
                b = np.where(d < a, a, np.minimum(b, d))
                a = np.minimum(a, d)
    return a, b


def leather(p, n):
    a, b = cells(p, 240)
    return .00028 * np.clip((b - a) * 3, 0, 1) + .0006 * noise(p, 40)


def fur(p, n):
    q = p * [1, .22, 1]
    return .0009 * noise(q + .0025 * noise(p, 30)[:, None], 330) + .0011 * noise(q, 150, 2)


def rock(p, n):
    a, b = cells(p, 34)
    return .0030 * noise(p, 26) + .0016 * noise(p, 70, 1) + .0009 * noise(p, 190, 2) + .0018 * np.clip((b - a) * 4, 0, 1)


def scale_at(p, n, w=.026, h=.019):
    """うろこ。互い違いに重なる段の中での位置。"""
    u, v = flat(p, n)
    best, who = np.full(len(p), -9., F), np.zeros(len(p), F)
    for k in (0, 1):
        r = np.floor(v / h / 2 - k * .5)
        x = (u / w - k * .5) % 1 - .5
        y = v / h / 2 - k * .5 - r  # 0 が先、1 が根元
        d = np.hypot(x * 1.05, np.minimum(y - .62, 0) / 1.25)
        inside = np.clip((.52 - d) * 9, 0, 1)
        height = inside * (1.15 - .85 * y)
        who = np.where(height > best, r * 2 + k + np.floor(u / w - k * .5) * 7, who)
        best = np.maximum(best, height)
    return best, who


def scales(p, n):
    return .0020 * scale_at(p, n)[0]


def mail(p, n, w=.0100):
    """鎖かたびら。互い違いに連なる輪。"""
    u, v = flat(p, n)
    h = 0
    for k in (0, 1):
        x, y = (u / w + .5 * k) % 1 - .5, (v / w * 1.25 + .5 * k) % 1 - .5
        d = np.hypot(x, y * .9) - .33
        h = np.maximum(h, np.exp(-(d / .11) ** 2) * (.75 + .5 * x * (1 - 2 * k)))
    return .0017 * h


def mail_paint(s):
    s.color *= np.clip(.30 + .85 * mail(s.p, s.n) / .0015, .2, 1.1)[:, None]


def hammered(p, n):
    a, _ = cells(p, 62)
    return .0011 * a * a + .0003 * noise(p, 160)


def lace_at(p, n, w=.0150, h=.0255):
    """小札を縦に綴じる組紐。"""
    u, v = flat(p, n)
    x, y = np.abs(u / w % 1 - .5), np.abs(v / h % 1 - .5)
    cord = np.clip((.31 - x) * 9, 0, 1) * np.clip((.475 - y) * 14, 0, 1)
    return cord, x, u, v


def laced(p, n):
    cord, x, u, v = lace_at(p, n)
    braid = np.abs(np.sin((v + .55 * np.abs(u / .0150 % 1 - .5) * .015 * 2) * np.pi / .0042))
    return cord * (.0021 * np.sqrt(np.clip(1 - (x / .33) ** 2, 0, 1)) + .0005 * braid)


def laced_paint(s):
    cord, x, u, v = lace_at(s.p, s.n)
    s.mix(1 - np.clip(cord * 1.5, 0, 1), (.035, .035, .040), rough=.22)
    s.color *= (.72 + .28 * np.abs(np.sin((v + np.abs(u / .0150 % 1 - .5) * .0165) * np.pi / .0042)))[:, None]


def scales_paint(s):
    h, k = scale_at(s.p, s.n)
    s.color *= (np.clip(.30 + .75 * h, .25, 1.1) * (.88 + .24 * (np.sin(k * 12.9898) * 43758.5453 % 1)))[:, None]


def rock_paint(s):
    s.color *= np.clip(.75 + .5 * noise(s.p, 30) + .35 * noise(s.p, 120, 3), .25, 1.6)[:, None]


def fur_paint(s):
    s.color *= np.clip(.90 + .16 * noise(s.p * [1, .22, 1], 330), .5, 1.1)[:, None]


def hairy(p, n):
    q = p * [1, .07, 1]
    return .0012 * noise(q, 420) + .0010 * noise(q, 170, 1)


def ice(p, n):
    a, b = cells(p, 42)
    return .0010 * np.clip((b - a) * 2, 0, 1)


def ice_paint(s):
    a, b = cells(s.p, 30)
    s.mix(np.clip(1 - (b - a) * 7, 0, 1) * .5, (.75, .93, 1))
    s.color *= (.65 + .5 * np.clip(noise(s.p, 18), -.5, 1))[:, None]


grains = {CLOTH: (fabric(), None, CLOTH), LEATHER: (leather, None, LEATHER), HAIR: (hairy, None, HAIR), ROCK: (rock, rock_paint, ROCK), FUR: (fur, fur_paint, FUR),
          SCALES: (scales, scales_paint, SCALES), HAMMERED: (hammered, None, HAMMERED), CRYSTAL: (ice, ice_paint, CRYSTAL), SKIN: (None, None, SKIN), LACED: (laced, laced_paint, LACED)}


def painted(m):
    if isinstance(m, Paint):
        return m
    color, rough, metal, glow, team, grain = m
    bump, paint, kind = grains.get(grain, (None, None, PLAIN))
    return Paint(color, rough, metal, glow, team, kind, bump, paint)
