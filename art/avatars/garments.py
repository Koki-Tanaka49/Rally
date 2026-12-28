"""布の計算で作る袖、ズボン、上着。どれも基準の姿勢（rig.py）の胴の座標で返す。"""
from drape import drape
from kit import *
from rig import along, place, smooth, unit


def flip_x(p):
    q = p.copy()
    q[:, 0] = np.abs(p[:, 0])
    return q


def joined(rig, f_upper, f_lower, kind='arm', k=0.03):
    a, b = (rig.upperArm, rig.forearm) if kind == 'arm' else (rig.thighs, rig.shins)
    return union(place(f_upper, a), place(f_lower, b), k=k)


def plane(at, way):
    """at を通り、way の先が正になる平面。"""
    way = unit(way)
    return lambda x, y, z: (x - at[0]) * F(way[0]) + (y - at[1]) * F(way[1]) + (z - at[2]) * F(way[2])


def beside(p, at, way):
    return (p - at) @ unit(way)


def stretch(p, stops, more, wide, centre):
    """折れ線 stops に沿って、丈を more、周りを wide だけ増やした裁断の寸法。"""
    out = p.copy()
    shift = np.zeros_like(p)
    near = np.full(len(p), np.inf)
    done = 0.0
    for a, b, m in zip(stops, stops[1:], more):
        t, r = along(p, a, b)
        t = np.clip(t, 0, 1)
        q = a + t[:, None] * (b - a)
        d = np.linalg.norm(p - q, axis=1)
        hit = d < near
        near = np.where(hit, d, near)
        s = done * 1.0 + 0 * t
        base = np.array(shift_at(stops, more, a))
        v = base + (t * m)[:, None] * (b - a) + (p - q) * wide
        shift[hit] = v[hit]
    return out + shift


def shift_at(stops, more, at):
    out = np.zeros(3)
    for a, b, m in zip(stops, stops[1:], more):
        if np.allclose(a, at):
            return out
        out = out + m * (b - a)
    return out


def sleeve(rig, name, body, tube, end=0.055, extra=(0.10, 0.12), wide=0.05, start=-0.20, **k):
    """袖。body は腕の形、tube は袖の始まりの形。肩口と袖口を留める。end は手首から袖口までの長さ。"""
    top = rig.shoulder + rig.upper * start * rig.arm
    hem = rig.wrist - rig.lower * end
    stops = [top, rig.elbow, hem]
    k = dict(dict(edge=0.0105, stiff=5, gravity=.7, frames=45), **k)
    f, m = drape(name, tube, body, lambda p: stretch(p, stops, extra, wide, None),
                 lambda p: np.maximum(smooth(-beside(p, top, rig.upper), -.05, -.02), smooth(beside(p, hem, rig.lower), -.035, -.015)),
                 lambda p: (beside(p, top, rig.upper) < 0) | (beside(p, hem, rig.lower) > 0),
                 lo=(-.06, -.95, -.35), hi=(.95, .35, .55), **k)
    back = plane(top + rig.upper * .012, -rig.upper)
    return both(f, plane(hem - rig.lower * .008, rig.lower), back, k=.004)


def trousers(rig, name, body, tube, end=0.07, extra=(0.07, 0.13), wide=0.04, waist=-0.40, both_legs=False, short=None, **k):
    """ズボンの左半分。body と tube は左右そろった形で渡し、中央の縫い目で切る。short を渡すと、股からその長さの半ズボンになる。"""
    hem, way = (rig.hip + rig.thigh * short, rig.thigh) if short else (rig.ankle - rig.shin * end, rig.shin)
    stops = [np.array((0.10, waist, 0)), rig.hip, *([] if short else [rig.knee]), hem]
    extra = extra[:1] if short else extra
    k = dict(dict(edge=0.012, stiff=5, gravity=.6, frames=45), **k)

    def rest(p):
        q = stretch(flip_x(p), stops, (0.03, *extra), wide, None)
        q[:, 0] *= np.sign(p[:, 0])
        return q
    f, m = drape(name, tube, body, rest,
                 lambda p: np.maximum(smooth(p[:, 1], waist - .05, waist - .02), smooth(beside(flip_x(p), hem, way), -.035, -.015)),
                 lambda p: (p[:, 1] > waist) | (beside(flip_x(p), hem, way) > 0),
                 lo=(-.45, -1.75, -.4), hi=(.45, .1, .4), **k)
    if both_legs:
        return f
    flat = f.flat
    half = both(f, plane(hem - way * .008, way), below(waist - .008), k=.004)
    one = lambda x, y, z: np.maximum(half(x, y, z), -x)
    one.flat = flat
    return one


def jacket(rig, name, body, tube, hem=-0.47, neck=0.125, extra=0.10, wide=0.05, hold=None, plug=None, **k):
    """上着の胴。腕の穴、えり、すそを留める。"""
    k = dict(dict(edge=0.0115, stiff=5, gravity=.5, frames=45), **k)
    arm, out = rig.shoulder + np.array((.014, 0, 0)), unit((1, .12, 0))

    def rest(p):
        q = p * [1 + wide, 1, 1 + wide]
        q[:, 1] = p[:, 1] * (1 + extra)
        return q

    def pin(p):
        q = flip_x(p)
        w = np.maximum(smooth(p[:, 1], neck - .05, neck - .015), smooth(-p[:, 1], -hem - .035, -hem - .012))
        w = np.maximum(w, smooth(beside(q, arm, out), -.03, -.008))
        return np.maximum(w, hold(p)) if hold else w
    f, m = drape(name, tube, body, rest, pin,
                 lambda p: (p[:, 1] > neck) | (p[:, 1] < hem) | (beside(flip_x(p), arm, out) > 0),
                 lo=(-1, -.75, -.4), hi=(1, .35, .5), **k)
    side = plane(arm - out * .004, out)
    return both(f, below(neck - .006), above(hem + .008), mirror(side), k=.004)


def top(rig, name, body, tube, hem=-0.47, neck=0.14, end=0.04, extra=0.08, sleeve=(0.05, 0.08), wide=0.04, arm_wide=0.04, **k):
    """胴と両袖を1枚で仕立てた上着。返すのは (胴, 左袖, 全体)。肩は縫い目なしでつながる。"""
    k = dict(dict(edge=0.0085, stiff=12, gravity=.6, frames=50, step=.0034), **k)
    cuff = rig.wrist - rig.lower * end
    stops = [rig.shoulder, rig.elbow, cuff]

    def rest(p):
        q = flip_x(p)
        trunk = q * [1 + wide, 1 + extra, 1 + wide] - q
        t, _ = along(q, rig.shoulder, rig.elbow)
        w = smooth(t, -.10, .30)[:, None]
        far = trunk_at = rig.shoulder * [1 + wide, 1 + extra, 1 + wide] - rig.shoulder
        q = q + trunk * (1 - w) + (stretch(q, stops, sleeve, arm_wide, None) - q + far) * w
        q[:, 0] *= np.sign(p[:, 0])
        return q

    def pin(p):
        q = flip_x(p)
        t, _ = along(q, rig.shoulder, rig.elbow)
        w = np.maximum(smooth(p[:, 1], neck - .035, neck - .012), smooth(-p[:, 1], -hem - .030, -hem - .012) * (t < .3))
        return np.maximum(w, smooth(beside(q, cuff, rig.lower), -.030, -.014))

    def gone(p):
        q = flip_x(p)
        t, _ = along(q, rig.shoulder, rig.elbow)
        return ((p[:, 1] > neck) | ((p[:, 1] < hem) & (q[:, 0] < .30)) | (beside(q, cuff, rig.lower) > 0))
    f, _ = drape(name, tube, body, rest, pin, gone, lo=(-.95, -.95, -.35), hi=(.95, .35, .55), **k)
    # 胴と袖は、脇の外の縦の面で分ける。重みは面の両側で同じになる（rig.outward）。
    side = rig.shoulder[0] + .024
    line = lambda x, y, z: x - side
    reach = union(capsule(rig.shoulder, rig.elbow, .16, .13), capsule(rig.elbow, rig.wrist, .12, .056))
    # 切り口は袖の中へ少し重ねる。
    arm = both(f, plane(cuff - rig.lower * .012, rig.lower), lambda x, y, z: -.004 - line(x, y, z), reach, k=.002)
    trunk = both(f, below(neck - .006), above(hem + .008), lambda x, y, z: np.abs(x) - side - .004, k=.002)
    trunk.flat = arm.flat = f.flat
    return trunk, arm, f


def opened(f, end, depth=0.05, wall=0.006):
    """すそや袖口の内側をくり抜く。end は口の平面（外が正）。"""
    return cut(f, both(grow(f, -wall), lambda x, y, z: -depth - end(x, y, z), k=.002), k=.002)


def wreath(head, height, r, turns=14, depth=.16, lobes=2, sink=.35):
    """頭に巻いた、ねじった布。height(x, z) は巻く高さ。"""
    a = np.linspace(-np.pi, np.pi, 181)
    rho = np.full(len(a), .05)
    for _ in range(60):
        x, z = np.sin(a) * rho, np.cos(a) * rho
        rho = rho + np.maximum(-head(x.astype(F), height(x, z).astype(F), z.astype(F)), .0002) * (head(x.astype(F), height(x, z).astype(F), z.astype(F)) < 0)
    Y = height(np.sin(a) * rho, np.cos(a) * rho)
    rho = rho + r * (1 - sink)

    def f(x, y, z):
        t = np.arctan2(x, z)
        d, e = np.sqrt(x * x + z * z) - np.interp(t, a, rho).astype(F), y - np.interp(t, a, Y).astype(F)
        q = np.sqrt(d * d + e * e + 1e-9)
        return (q - r * (1 - depth + depth * np.abs(np.cos(lobes * .5 * np.arctan2(e, d) - turns * t / 2 * lobes)) ** .7 * 1.6)) * .7
    f.at = lambda t: np.array([np.sin(t) * np.interp(t, a, rho), np.interp(t, a, Y), np.cos(t) * np.interp(t, a, rho)])
    return f


def inside(m, p):
    """胴の座標の点 p を、手足の部品の座標で見る。"""
    i = np.linalg.inv(m)
    return np.asarray(p) @ i[:3, :3].T + i[:3, 3]


def angle(m, x, y, z):
    """手足の軸まわりの向き。"""
    q = inside(m, np.stack([x, y, z], -1))
    return np.arctan2(q[..., 0], q[..., 2])


def limb_axis(rig, p):
    """ももからすねまで、滑らかにつながる脚の座標。"""
    a, b = inside(rig.thighs, p), inside(rig.shins, p)
    t = smooth(a[:, 1], -.30, -.20)[:, None]
    return a * t + b * (1 - t)


def onto(f, x, y, lift=0.0, back=False):
    """正面（back なら背中）から見て (x, y) にある、f の面の上の点。"""
    z = np.linspace(.30, .0, 601) * (-1 if back else 1)
    d = f(np.full(601, x, F), np.full(601, y, F), z.astype(F))
    return np.array((x, y, z[np.argmax(d < 0)] + (-lift if back else lift)))


def straight(rig, p, n, kind='arm'):
    """手足をまっすぐ伸ばしたときの点と向き。うろこや模様を、手足に沿って並べる。"""
    a, b = (rig.upperArm, rig.forearm) if kind == 'arm' else (rig.thighs, rig.shins)
    long = np.linalg.norm(rig.elbow - rig.shoulder) if kind == 'arm' else np.linalg.norm(rig.knee - rig.hip)
    p = np.asarray(p)
    q, r = inside(a, p), inside(b, p) - (0, long, 0)
    t = smooth(q[:, 1], -.30, -.16)[:, None]
    return (q * t + r * (1 - t)).astype(F), (n @ a[:3, :3] * t + n @ b[:3, :3] * (1 - t)).astype(F)


def limbwise(rig, m, kind='arm'):
    """素材 m を、手足に沿った座標で描く。"""
    o = m.but()
    if m.paint:
        def paint(s):
            p, n = s.p, s.n
            s.p, s.n = straight(rig, p, n, kind)
            m.paint(s)
            s.p, s.n = p, n
        o.paint = paint
    if m.bump:
        o.bump = lambda p, n: m.bump(*straight(rig, p, n, kind))
    return o
