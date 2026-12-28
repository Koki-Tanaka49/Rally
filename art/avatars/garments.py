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
    top = rig.shoulder + rig.upper * start * 0.46
    hem = rig.wrist - rig.lower * end
    stops = [top, rig.elbow, hem]
    k = dict(dict(edge=0.0105, stiff=5, gravity=.7, frames=45), **k)
    f, m = drape(name, tube, body, lambda p: stretch(p, stops, extra, wide, None),
                 lambda p: np.maximum(smooth(-beside(p, top, rig.upper), -.05, -.02), smooth(beside(p, hem, rig.lower), -.035, -.015)),
                 lambda p: (beside(p, top, rig.upper) < 0) | (beside(p, hem, rig.lower) > 0),
                 lo=(-.06, -.95, -.35), hi=(.95, .35, .55), **k)
    back = plane(top + rig.upper * .012, -rig.upper)
    return both(f, plane(hem - rig.lower * .008, rig.lower), back, k=.004)


def trousers(rig, name, body, tube, end=0.07, extra=(0.07, 0.13), wide=0.04, waist=-0.40, both_legs=False, **k):
    """ズボンの左半分。body と tube は左右そろった形で渡し、中央の縫い目で切る。"""
    hem = rig.ankle - rig.shin * end
    crotch = np.array((0.112, -0.50, 0))
    stops = [np.array((0.10, waist, 0)), rig.hip, rig.knee, hem]
    k = dict(dict(edge=0.012, stiff=5, gravity=.6, frames=45), **k)

    def rest(p):
        q = stretch(flip_x(p), stops, (0.03, *extra), wide, None)
        q[:, 0] *= np.sign(p[:, 0])
        return q
    f, m = drape(name, tube, body, rest,
                 lambda p: np.maximum(smooth(p[:, 1], waist - .05, waist - .02), smooth(beside(flip_x(p), hem, rig.shin), -.035, -.015)),
                 lambda p: (p[:, 1] > waist) | (beside(flip_x(p), hem, rig.shin) > 0),
                 lo=(-.45, -1.75, -.4), hi=(.45, .1, .4), **k)
    if both_legs:
        return f
    half = both(f, plane(hem - rig.shin * .008, rig.shin), below(waist - .008), k=.004)
    return lambda x, y, z: np.maximum(half(x, y, z), -x)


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
