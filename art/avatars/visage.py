"""部品の並びをまとめて大きくする道具。頭を体より少し大きく見せるのに使う。"""
from kit import *
from studio import Paint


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
