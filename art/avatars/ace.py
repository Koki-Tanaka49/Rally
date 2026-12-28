"""エース。逆立てた髪にヘッドバンド、ジャージの卓球選手。"""
from visage import *
from garments import *
from cloths import *
from hair import Hair, strands
from hands import hand
from rig import Rig, smooth
from shoes import trainer
from studio import Avatar

rig = Rig(0.198)
avatar = av = Avatar('ace', rig)
big = 1.30  # 頭の大きさ
seat_at = (0, 0.004, -0.012)
SKINTONE, LIP = '#e4b18e', '#c07667'
JERSEY, NAVY = '#e6e8ec', '#1b2338'

# ---- 顔 ----
face = Face(open_=.95, tilt=.10, jaw=1.03)
c, R = np.array((0, .040, -.014)), np.array((.103, .118, .120))
rng = np.random.default_rng(5)
D = np.deg2rad


def on(az, el, lift=1.0):
    return c + R * lift * np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)])


locks = Hair()


def sweep(az, el, rise, back, long, width, thick, wide=0.0, up=.014):
    """頭から立ち上がり、後ろへ流れる束。"""
    a = on(az, el, .97)
    n = (a - c) / np.linalg.norm(a - c)
    d = n * .75 + np.array([np.sin(az) * wide, rise, -back])
    d /= np.linalg.norm(d)
    locks.add([a - n * .016 - d * .010, a + n * up + d * long * .34, a + n * (up + .006) + d * long * .70, a + n * up * .4 + d * long * 1.04], width, thick, out=n)


# えり足から頭頂へ、下の段ほど寝かせて重ねる。
for i in range(9):
    az = D(180 + (i - 4) * 23)
    sweep(az, D(-22), -1.35, -.05, .062, .024, .009, up=.004)
for i in range(9):
    az = D(180 + (i - 4) * 26 + rng.normal(0, 3))
    sweep(az, D(-2), -.95, .25, .078, .029, .011, up=.008)
for el, num, span, long, rise, back, w in ((13, 7, 214, .098, -.55, .60, .036), (31, 7, 240, .120, -.10, .95, .038), (50, 6, 250, .142, .25, 1.05, .040), (70, 5, 270, .150, .50, 1.05, .040)):
    for i in range(num):
        az = D(180 + (i - (num - 1) / 2) * span / num + rng.normal(0, 4))
        sweep(az, D(el + rng.normal(0, 2)), rise, back, long * rng.uniform(.90, 1.16), w, .0145, wide=.05, up=.012)
# 生え際から立ち上がり、後ろへなびく束
for x, y, long, lean in ((-58, 26, .100, -.12), (-42, 36, .128, -.16), (-24, 40, .160, -.12), (-6, 41, .178, -.02), (12, 40, .172, .08), (30, 37, .150, .14), (48, 31, .120, .14), (62, 24, .092, .10)):
    a = on(D(x), D(y), .97)
    s = np.sin(D(x))
    locks.add([a - (0, .012, .012), a + (lean * .10 + s * .010, long * .30, .012), a + (lean * .32 + s * .010, long * .50, -long * .20), a + (lean * .60, long * .62, -long * .66)], .031, .0135, out=(s, .6, 1), belly=.38)
# 額に落ちる細い前髪
for x0, x1, y1, w in ((-.046, -.076, .036, .0135), (-.026, -.040, .024, .0145), (.022, .036, .034, .0125), (.050, .074, .028, .0135)):
    locks.add([(x0, .124, .070), (x0 * 1.15, .116, .108), ((x0 + x1) / 2 * 1.05, .078, .122), (x1, y1, .106)], w, .0062, out=(x1 * 3, .2, 1), belly=.4)
for s in (-1, 1):
    locks.add([(s * .088, .072, .032), (s * .100, .044, .038), (s * .099, .012, .040), (s * .090, -.022, .046)], .013, .0055, out=(s, 0, .3))
    locks.add([(s * .092, .070, .004), (s * .106, .040, .002), (s * .1045, .010, .000), (s * .097, -.016, -.004)], .018, .007, out=(s, 0, 0))
line = lambda x, y, z: .052 - y + .45 * np.clip(z + .02, 0, 1) - 1.15 * np.clip(-z - .02, 0, .085)
cap = both(ellipsoid(tuple(c), tuple(R * .985)), line, k=.010)


def tips(s):
    if s.q is None:
        return
    u, a = s.q[:, 0], s.q[:, 1]
    s.mix(np.clip((u - .45) / .55, 0, 1) ** 1.4 * .55, '#b8652c')
    s.color *= (.72 + .42 * np.clip(np.sin(a), 0, 1))[:, None]


HAIR_ = Paint('#38200f', .40, kind=HAIR, comb=strands(), paint=tips)
crown = union(face.f0, ellipsoid(tuple(c), tuple(R * .985)), k=.004)
belt = lambda x, y, z: y - .060 + .10 * z


def banded(s):
    y = belt(*s.p.T)
    s.mix(edge(np.abs(np.abs(y) - .0082) - .0011), (1, 1, 1), team=0)


band = both(shell(grow(crown, .001), .0055), lambda x, y, z: np.abs(belt(x, y, z)) - .0135, k=.003)
BAND = Paint((1, 1, 1), .8, team=1, kind=CLOTH, paint=banded, bump=total(fabric(), seam(lambda x, y, z: np.abs(belt(x, y, z)) - .0105, .0006, .0005)))
head = [(face.skin, face.complexion(SKINTONE, LIP), 2.2, 1.5), (face.white, face.eyes('#d98a26', '#1a0d08'), 1.5, 2.0),
        (face.lashes(), Paint('#1a100c', .6), 2, 1), (face.brows(angle=.12, thick=.0046), Paint('#2a160e', .6), 1.5, 1),
        (locks, HAIR_, 1, 1), (cap, Paint('#24140b', .5, kind=HAIR), .7, .5), (band, BAND, 1.2, 1.2)]

av.part('head', *enlarged(head, big, seat_at), step=.0024, reach=.06, tex=1.25)

# ---- 体 ----
arm_body = joined(rig, upper_arm(.060), lower_arm(.050, .034))
leg_body = joined(rig, upper_leg(.088), lower_leg(.068), 'leg', .04)
chest = bust(shoulder=.196, chest=.180, waist=.134, depth=.116, belly=.100)
hip = seat(.158, .116)
sleeve_ = sleeve(rig, 'ace-arm', union(arm_body, chest, k=.03), grow(joined(rig, upper_arm(.063), lower_arm(.055, .043)), .013), end=.052,
                 extra=(.06, .15), wide=.02, gravity=.35, stiff=12)
pants = trousers(rig, 'ace-leg', union(hip, mirror(leg_body), k=.03),
                 union(grow(hip, .012), mirror(grow(joined(rig, upper_leg(.090), lower_leg(.074, .056), 'leg', .04), .012)), k=.05),
                 end=.085, extra=(.03, .10), wide=.03, gravity=.4, stiff=14)
shirt = jacket(rig, 'ace-top', union(chest, hip, mirror(arm_body), k=.03),
               union(grow(bust(shoulder=.198, chest=.186, waist=.158, depth=.124, belly=.120, hip=.158), .016), mirror(grow(joined(rig, upper_arm(.064), lower_arm(.05)), .014)), k=.05),
               hem=-.462, extra=.055, wide=.02, gravity=.4, stiff=14)


# 上着。肩に切り替え、中央にファスナー。
def yoke(x, y, z):
    return .030 - y + .55 * np.abs(np.abs(x) - .115) + .10 * np.abs(z)


def top_paint(s):
    d = yoke(*s.p.T)
    s.mix(edge(d), (1, 1, 1), team=1)
    s.mix(edge(np.abs(d - .009) - .0028), NAVY)
    # 背の下に入る斜めの線
    back = s.p[:, 2] < 0
    for k in (0, .020, .040):
        s.mix(edge(np.abs(s.p[:, 1] + .30 + k - .55 * np.abs(s.p[:, 0])) - .0052) * back * (np.abs(s.p[:, 0]) < .105), (1, 1, 1), team=1)


open_ = lambda x, y, z: np.maximum(np.abs(x) - .0015 - .50 * np.clip(y + .010, 0, 1) ** 1.1, -z - .02)
TOP = cloth(JERSEY, .74, paint=top_paint, bump=total(fabric(), seam(yoke, .0012, .0012, .0040, along=lambda x, y, z: x), seam(lambda x, y, z: yoke(x, y, z) - .018, .0012, .0010, along=lambda x, y, z: x)))
collar_line = loft([[.095, .098, .092, -.002], [.140, .0775, .080, .010], [.215, .0815, .085, .018]], 2.1)
collar = both(shell(collar_line, .010), above(.098), lambda x, y, z: y - .205 + .10 * np.clip(z, 0, 1), cut(lambda x, y, z: y * 0 - 1, open_, k=.003), k=.005)
zip_at = lambda x, y, z: np.abs(np.abs(x) - .0035 - .50 * np.clip(y + .010, 0, 1) ** 1.1)


def teeth(p, n):
    return .0011 * (np.sin(p[:, 1] * 2 * np.pi / .0052) > 0) * (np.abs(at(zip_at)(p)) < .0026)


neck_skin = union(neckline(.050, .25), ellipsoid((0, .115, .000), (.090, .050, .070)), k=.03)
tee = both(grow(union(chest, neckline(.056, .155), k=.03), -.001), below(.150), k=.004)
ring = lambda f, y0, y1, g: both(grow(f, g), between(y0, y1), k=.006)
hem_rib = loft([[-.492, .163, .128, .000], [-.474, .170, .134, .000], [-.446, .172, .136, .000], [-.436, .160, .126, .000]], 2.35)
av.part('trunk',
        (cut(grow(shirt, .0025), open_, k=.006), TOP, 1.1),
        (both(shirt_zip := grow(shirt, .0047), lambda x, y, z: zip_at(x, y, z) - .0042, ahead(.0), between(-.445, .118), k=.002), Paint((.30, .31, .33), .34, 1, bump=teeth), 1.4),
        (collar, cloth((1, 1, 1), .78, team=1, bump=total(fabric(), rib(lambda x, y, z: np.arctan2(x, z) * .085, .0060, .0007))), 1.4),
        (tee, cloth(NAVY, .86, bump=total(fabric(), seam(lambda x, y, z: y - .138, .0008, .0007))), 1),
        (neck_skin, face.complexion(SKINTONE, LIP, 0), 1),
        (hem_rib, cloth(NAVY, .84, bump=rib(lambda x, y, z: np.arctan2(x, z) * .15, .0066, .0012)), 1.2),
        step=.003, reach=.10)


# ---- 袖とズボン ----
def striped(kind, base):
    m = np.linalg.inv(rig.upperArm if kind == 'arm' else rig.thighs)
    w = np.linalg.inv(rig.forearm if kind == 'arm' else rig.shins)

    def side(p):
        """体の外側の中心線からの距離。上下の骨の座標をなめらかに混ぜる。"""
        a, b = p @ m[:3, :3].T + m[:3, 3], p @ w[:3, :3].T + w[:3, 3]
        t = smooth(a[:, 1], -.30, -.16)
        q = a * t[:, None] + b * (1 - t)[:, None]
        return q[:, 2] - .004, q[:, 0]

    def paint(s):
        z, x = side(s.p)
        for k in (-.0175, 0, .0175):
            s.mix(edge(np.abs(z - k) - .0050) * (x > 0), (1, 1, 1), team=1)
    return cloth(base, .76, paint=paint, bump=total(fabric(), lambda p, n: seam(lambda x, y, z: side(np.stack([x, y, z], 1))[0] + .055, .0011, .0009)(p, n)))


wrist_frame, ankle_frame = rig.forearm, rig.shins
cuff = place(both(loft([[-.214, .0365, .0365, 0], [-.196, .0420, .0420, 0], [-.170, .0430, .0430, 0], [-.150, .0480, .0480, 0]], 2.0), between(-.210, -.158), k=.006), wrist_frame)
RIBS = lambda f, r: cloth(NAVY, .84, bump=rib(lambda x, y, z: angle(f, x, y, z) * r, .0058, .0013))


def angle(m, x, y, z):
    i = np.linalg.inv(m)
    q = np.stack([x, y, z], -1) @ i[:3, :3].T + i[:3, 3]
    return np.arctan2(q[..., 0], q[..., 2])


av.part('arm', (sleeve_, striped('arm', JERSEY), 1.1), (cuff, RIBS(wrist_frame, .042), 1.2),
        (place(both(lower_arm(.045, .031), below(-.15), k=.01), wrist_frame), face.complexion(SKINTONE, LIP, 0), 1), step=.003, reach=.08)
ankle_cuff = place(both(loft([[-.200, .056, .058, -.002], [-.176, .058, .060, -.002], [-.150, .066, .068, -.002]], 2.0), between(-.196, -.156), k=.006), ankle_frame)
av.part('leg', (pants, striped('leg', NAVY), 1.1), (ankle_cuff, RIBS(ankle_frame, .058), 1.2),
        (place(both(lower_leg(.052, .038), below(-.16), k=.01), ankle_frame), cloth('#e9ebee', .8, bump=rib(lambda x, y, z: angle(ankle_frame, x, y, z) * .04, .0045, .0006)), 1), step=.003, reach=.10)
hand(av, face.complexion(SKINTONE, LIP, 0), nail=Paint('#e2b39a', .3, kind=SKIN))
trainer(av)
