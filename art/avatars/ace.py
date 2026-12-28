"""エース。フードを深くかぶり、黒いガラスの面をつけた卓球選手。"""
from visage import *
from garments import *
from cloths import *
from drape import drape
from hands import hand
from human import body
from rig import Rig, smooth
from shoes import trainer
from physique import Physique
from studio import Avatar, Paint

rig = Rig(0.198)
avatar = av = Avatar('ace', rig)
av.physique = Physique(rig, Rig(.206, .035, hip=.110, arm=.47, leg=.575), wide={-.34: .93}, arm=(1.02, 1, .97), leg=(1.02, .95, .95), head=.93)
big = 1.14  # 頭の大きさ
seat_at = (0, 0.004, -0.012)
JERSEY, NAVY = '#e6e8ec', '#1b2338'

B = body(rig, muscle=.68, leg=.93, vshape=.5)

# ---- 黒いガラスの面 ----
form = loft([[-.150, .020, .020, .070], [-.138, .042, .048, .056], [-.110, .066, .078, .036], [-.070, .0830, .0970, .020], [-.020, .0950, .1090, .008], [.040, .1010, .1160, .000], [.095, .0960, .1100, -.006], [.140, .0700, .0820, -.012], [.168, .024, .030, -.014]], 2.15)
form = union(form, capsule((0, .060, .098), (0, -.118, .092), .012, .010), k=.075)
half = lambda x, y, z: y + .034 - .34 * np.abs(x) - .9 * np.clip(np.abs(x) - .050, 0, 1)  # ガラスとあごの当て物の境
glass = both(grow(form, .001), lambda x, y, z: -half(x, y, z), ahead(-.01), k=.004)
guard = both(grow(form, .0035), half, ahead(-.02), k=.005)
guard = groove(guard, lambda x, y, z: np.abs(np.abs(x) - .034 - .10 * (y + .10)) - .0002, .0018, .004)
vent = mirror(union(*[turn(box((.056, -.088 + i * .0135, .080), (.013, .0030, .05), .0025), 'z', .42, (.056, -.088 + i * .0135, .08)) for i in range(3)]))
guard = cut(guard, vent, k=.002)
seal = both(grow(form, .0022), lambda x, y, z: np.abs(half(x, y, z)) - .0055, ahead(-.02), k=.003)


def slits(s):
    """ガラスの奥で光る、切れ長の目。"""
    x, y, z = np.abs(s.p[:, 0]), s.p[:, 1], s.p[:, 2]
    u, v = x - .046, y - .024 - .30 * (x - .046)
    d = np.hypot(np.maximum(np.abs(u) - .021, 0), v) - .0062 * np.clip(1.15 + u / .05, .4, 1.4)
    s.mix(edge(d, .0010) * (z > 0), (1, 1, 1), glow=1, team=1)
    s.mix(np.clip(1 - np.maximum(d, 0) / .012, 0, 1) ** 2 * .10 * (d > 0) * (z > 0), (1, 1, 1), glow=.12, team=1)


GLASS = Paint((.004, .005, .008), .05, paint=slits)
GRAPHITE = Paint('#22252e', .42, bump=lambda p, n: .00010 * noise(p, 420))
mark = both(grow(form, .0062), lambda x, y, z: np.abs(x) - .0065, below(-.060), above(-.128), ahead(.05), k=.003)

# ---- 頭にかぶったフード ----
opening = lambda x, y, z: .044 + 3.4 * np.where(y > .02, y - .02, 0) ** 2 + 2.6 * np.where(y < -.02, y + .02, 0) ** 2 - z
skull = union(form, ellipsoid((0, .040, -.030), (.108, .124, .118)), k=.03)
neck_ = loft([[-.240, .060, .060, .004], [-.150, .066, .062, -.002], [-.06, .080, .090, -.020]], 2.0)
shell_ = union(ellipsoid((0, .054, -.018), (.131, .152, .166)), ellipsoid((0, .100, -.095), (.070, .080, .085)), loft([[-.260, .076, .068, .000], [-.200, .078, .070, -.001], [-.160, .083, .077, -.004], [-.110, .103, .112, -.016], [0, .122, .138, -.015]], 2.1), k=.05)
under = union(skull, neck_, grow(shell_, -.015), k=.02)  # 裏地の張りで、頭から少し浮く
hood, _ = drape('ace-hood', shell_, under, lambda p: p * [1.04, 1.075, 1.045],
                lambda p: np.maximum(smooth(-at(opening)(p), -.050, -.030), smooth(-p[:, 1], .150, .172)),
                lambda p: (at(opening)(p) < 0) | (p[:, 1] < -.205), edge=.0065, frames=50, stiff=9, gravity=.8, step=.0026, lo=(-.2, -.32, -.26), hi=(.2, .26, .2))
cavity = union(both(grow(form, .001), lambda x, y, z: opening(x, y, z) - .055), both(grow(form, .016), lambda x, y, z: opening(x, y, z) + .004), k=.004)
hood = both(hood, above(-.192), opening_ := lambda x, y, z: -opening(x, y, z) - .002, k=.003)
hood = cut(hood, cavity, k=.004)
rim = cut(both(grow(shell_, .0030), lambda x, y, z: np.abs(opening(x, y, z) + .009) - .0095, above(-.112), k=.004), cavity, k=.003)
JERSEY_ = lambda paint=None, *bump: cloth(JERSEY, .74, paint=paint, bump=total(fabric(), *bump))


def lining(s):
    q = s.p - np.array((0, .02, -.02), F)
    s.mix(np.clip(-np.einsum('ij,ij->i', q, s.n) / .02, 0, 1), NAVY, team=0)


middle = lambda x, y, z: np.where(y + z * .2 > -.1, x, 1)
head = [(glass, GLASS, 1.8, 1.6), (guard, GRAPHITE, 1.6, 1.3), (seal, RUBBER, 1.3, 1), (mark, TEAM, 1.4, 1),
        (hood, JERSEY_(lining, seam(middle, .0011, .0010, .0042, along=lambda x, y, z: y + z)), 1.3, 1.2),
        (rim, cloth((1, 1, 1), .78, team=1, paint=lining, bump=total(fabric(), seam(lambda x, y, z: opening(x, y, z) - .012, .0007, .0006, .0024, along=lambda x, y, z: y))), 1.5, 1.2)]
av.part('head', *enlarged(head, big, seat_at), step=.0025, reach=.06, tex=1.2)

# ---- 体 ----
tube = union(both(grow(B, .016), above(-.56), below(.27), k=.01), loft([[-.50, .166, .126, .0], [-.40, .174, .134, .004], [-.25, .180, .140, .012], [-.10, .188, .142, .012], [.0, .172, .122, 0], [.06, .12, .08, 0]], 2.3), k=.05)
shirt, sleeve_, whole = top(rig, 'ace-top', B, tube, hem=-.468, neck=.205, end=.052, extra=.045, wide=.02, sleeve=(.03, .075), arm_wide=.03, gravity=.6)
hips_tube = union(both(grow(B, .014), below(-.34), k=.01), loft([[-.60, .10, .10, .0], [-.52, .160, .126, .0], [-.42, .158, .122, .0], [-.36, .150, .114, .0]], 2.3), k=.04)
pants = trousers(rig, 'ace-leg', B, hips_tube, waist=-.425, end=.080, extra=(.022, .050), wide=.025, gravity=.7, stiff=14, edge=.0095, step=.0036)


# 上着。肩に切り替え、中央にファスナー。
def yoke(x, y, z):
    return .036 - y + .42 * np.abs(np.abs(x) - .105) + .10 * np.abs(z)


arm_side = np.linalg.inv(rig.upperArm)


def top_paint(s):
    d = yoke(*s.p.T)
    s.mix(edge(d), (1, 1, 1), team=1)
    s.mix(edge(np.abs(d - .009) - .0028), NAVY, team=0)
    back = s.p[:, 2] < 0
    for k, w in ((0, .0110), (.030, .0040)):
        s.mix(edge(np.abs(s.p[:, 1] + .30 + k - .55 * np.abs(s.p[:, 0])) - w) * back * (np.abs(s.p[:, 0]) < .105), (1, 1, 1), team=1)


open_ = lambda x, y, z: np.maximum(np.abs(x) - .0015, -z - .02)
TOP = JERSEY_(top_paint, seam(yoke, .0012, .0012, .0040, along=lambda x, y, z: x), seam(lambda x, y, z: yoke(x, y, z) - .018, .0012, .0010, along=lambda x, y, z: x))
collar_line = loft([[.080, .150, .118, -.014], [.120, .124, .112, -.002], [.165, .113, .118, .010], [.205, .113, .124, .020], [.24, .113, .126, .024]], 2.1)
collar = both(shell(collar_line, .011), above(.095), lambda x, y, z: y - .200 + .10 * np.clip(z, 0, 1), k=.006)
zip_at = lambda x, y, z: np.abs(np.abs(x) - .0035)


def teeth(p, n):
    return .0011 * (np.sin(p[:, 1] * 2 * np.pi / .0052) > 0) * (np.abs(at(zip_at)(p)) < .0026)


zipper = lambda f: both(grow(f, .0022), lambda x, y, z: zip_at(x, y, z) - .0042, ahead(.0), k=.002)
pull = union(box((0, .096, .137), (.0045, .008, .0022), .0015), box((0, .078, .143), (.0032, .014, .0016), .0014), k=.002)
hem_rib = both(grow(shirt, .0065), below(-.425), k=.005)
pockets = mirror(lambda x, y, z: length(np.maximum(np.abs((y + .345) * .92 + (x - .105) * .40) - .046, 0), (x - .105) * .92 - (y + .345) * .40))
av.part('trunk',
        (shirt, sewn(shirt, TOP.but(bump=total(TOP.bump, seam(lambda x, y, z: pockets(x, y, z) + (z < 0), .0022, .0022)))), 1.1),
        (zipper(both(shirt, below(.100))), Paint((.30, .31, .33), .34, 1, bump=teeth), 1.4),
        (collar, cloth((1, 1, 1), .78, team=1, bump=total(fabric(), rib(lambda x, y, z: np.arctan2(x, z) * .095, .0060, .0007))), 1.4), (pull, STEEL, 1.4, 1),
        (both(grow(B, .001), above(.05), below(.215), lambda x, y, z: np.abs(x) - .11, k=.004), cloth(NAVY, .86), .8, .6),
        (hem_rib, cloth(NAVY, .84, bump=rib(lambda x, y, z: np.arctan2(x, z) * .15, .0066, .0012)), 1.2),
        step=.003, reach=.10)


# ---- 袖とズボン ----
def striped(kind, base):
    m = np.linalg.inv(rig.upperArm if kind == 'arm' else rig.thighs)
    w = np.linalg.inv(rig.forearm if kind == 'arm' else rig.shins)

    def side(p):
        """体の外側の中心線からの距離。上下の骨の座標をなめらかに混ぜる。"""
        a, b = p @ m[:3, :3].T + m[:3, 3], p @ w[:3, :3].T + w[:3, 3]
        t = smooth(a[:, 1], -.32, -.14)
        q = a * t[:, None] + b * (1 - t)[:, None]
        return q[:, 2] - .004, q[:, 0]

    def paint(s):
        if kind == 'arm':
            top_paint(s)
        z, x = side(s.p)
        x = (x > 0) * (edge(.022 - yoke(*s.p.T)) if kind == 'arm' else 1)
        s.mix(edge(np.abs(z + .008) - .0125) * x, (1, 1, 1), team=1)
        s.mix(edge(np.abs(z - .0150) - .0030) * x, (1, 1, 1), team=1)
    extra = [seam(yoke, .0012, .0012, .0040, along=lambda x, y, z: x)] if kind == 'arm' else []
    return cloth(base, .76, paint=paint, bump=total(fabric(), *extra, lambda p, n: seam(lambda x, y, z: side(np.stack([x, y, z], 1))[0] + .055, .0011, .0009)(p, n)))


wrist_frame, ankle_frame = rig.forearm, rig.shins
cuff = place(both(loft([[-.214, .0365, .0365, 0], [-.196, .0420, .0420, 0], [-.170, .0430, .0430, 0], [-.150, .0480, .0480, 0]], 2.0), between(-.210, -.158), k=.006), wrist_frame)
RIBS = lambda f, r: cloth(NAVY, .84, bump=rib(lambda x, y, z: angle(f, x, y, z) * r, .0058, .0013))


def angle(m, x, y, z):
    i = np.linalg.inv(m)
    q = np.stack([x, y, z], -1) @ i[:3, :3].T + i[:3, 3]
    return np.arctan2(q[..., 0], q[..., 2])


av.part('arm', (sleeve_, sewn(sleeve_, striped('arm', JERSEY)), 1.1), (cuff, RIBS(wrist_frame, .042), 1.2), (both(B, capsule(rig.wrist - rig.lower * .09, rig.wrist, .05), plane(rig.wrist + rig.lower * .01, rig.lower), k=.004), cloth(NAVY, .7), .8), step=.003, reach=.08)
ankle_cuff = place(both(loft([[-.206, .054, .057, -.002], [-.180, .057, .060, -.002], [-.150, .066, .069, -.002]], 2.0), between(-.200, -.156), k=.006), ankle_frame)
av.part('leg', (pants, sewn(pants, striped('leg', NAVY)), 1.1), (ankle_cuff, RIBS(ankle_frame, .058), 1.2),
        (place(both(lower_leg(.052, .040), below(-.16), k=.01), ankle_frame), cloth('#e9ebee', .8, bump=rib(lambda x, y, z: angle(ankle_frame, x, y, z) * .04, .0045, .0006)), 1), step=.003, reach=.10)
hand(av, Paint(NAVY, .6, kind=CLOTH, bump=fabric()), back=Paint((1, 1, 1), .42, team=1, kind=LEATHER, bump=leather))
trainer(av)
