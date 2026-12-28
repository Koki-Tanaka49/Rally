"""ネオン。ツインテールにネコ耳ヘッドホンの、夜の街のストリートプレイヤー。"""
from visage import *
from garments import *
from cloths import *
from hair import Hair, Scalp, strands
from hands import hand
from rig import Rig, smooth
from shoes import trainer
from studio import Avatar

rig = Rig(0.192)
avatar = av = Avatar('neon', rig)
big, seat_at = 1.30, (0, .004, -.012)
SKINTONE, LIP = '#eebd9f', '#d4536f'
INK, LIME = '#23242e', '#c9f31d'
PINK, CYAN = '#f0418f', '#22c4dc'

# ---- 顔 ----
face = Face(jaw=.93, chin=.95, open_=1.12, tilt=.14, nose=.82, lips=1.1)
tone = face.complexion(SKINTONE, LIP, .5)


def makeup(s):
    tone.paint(s)
    x, y, z = np.abs(s.p[:, 0]), s.p[:, 1], s.p[:, 2]
    u, v = face.uv(s.p[:, 0], y)
    top, _ = face.edges(u)
    # 目じりへ抜けるアイシャドウと、ほおの2本線
    shadow = np.clip(1 - (v - top) / .0085, 0, 1) * (v > top - .002) * np.clip((u + .012) / .03, 0, 1) * np.clip((.036 - u) / .008, 0, 1) * (z > .03)
    s.mix(shadow * .55, PINK)
    for i in range(2):
        q = np.abs((x - .063) * .96 + (y + .034 + i * .0085) * -.28) / .011
        d = np.abs((y + .034 + i * .0085) + (x - .063) * .25)
        s.mix(edge(np.maximum(d - .0018, (q - 1) * .011)) * (s.p[:, 0] > 0) * (z > .03), CYAN, rough=.3, glow=.10)


SCALP = Scalp()
bun = lambda s: np.array((s * .102, .104, -.062))
locks = Hair(10, 8)
rng = np.random.default_rng(11)
for s in (-1, 1):
    # 生え際から結び目へ、頭に沿ってなでつける
    for az, el in ((8, 60), (24, 49), (40, 40), (55, 31), (68, 22), (80, 11), (92, -2), (106, -14), (121, -23), (138, -28), (155, -30), (172, -30), (176, -8), (177, 14), (177, 36), (176, 58), (120, 82), (20, 76)):
        a = SCALP.at(s * az, el, 1.0)
        way = SCALP.over(a, bun(s), 5, 1.0, .055)
        locks.add(way, .0190, .0078, out=SCALP.out(way[2]), root=.75, tip=.5, belly=.4)
    # 顔の横に落ちる束
    for i, (x, z, end) in enumerate(((.094, .046, -.105), (.099, .028, -.140), (.101, .010, -.092))):
        locks.add([SCALP.at(s * (52 + i * 13), 36 - i * 6, 1.02), (s * (x + .006), .045, z + .016), (s * (x + .007), -.020, z + .014), (s * (x + .002), end * .7, z + .012), (s * (x - .014), end, z + .018)], .0125 - .001 * i, .0058, out=(s, 0, .55), belly=.45)
# 目にかかる前髪
for x0, x1, y1, w in ((-.062, -.082, .012, .0150), (-.044, -.060, .026, .0160), (-.026, -.036, .018, .0165), (-.008, -.013, .029, .0150), (.010, .012, .020, .0160), (.027, .035, .030, .0160), (.044, .058, .020, .0160), (.061, .081, .008, .0150)):
    az = np.rad2deg(np.arctan2(x0 * 1.1, .10))
    a = SCALP.at(az * .7, 66, 1.01)
    locks.add([a, SCALP.at(az * .95, 47, 1.10), ((x0 + x1) / 2 * 1.04, .066, .126 - 1.9 * x0 * x0 * 5), (x1, y1, .1165 - 1.75 * x1 * x1 * 5)], w, .0068, out=(x1 * 4, .35, 1), belly=.5, root=.6)
for x0, x1, y1 in ((-.034, -.022, .036), (.018, .004, .034), (.052, .046, .034)):
    locks.add([SCALP.at(x0 * 500, 60, 1.05), SCALP.at(x0 * 620, 45, 1.125), (x1, y1, .124)], .0065, .0040, out=(0, .3, 1), belly=.4)
line = lambda x, y, z: .046 - y + .50 * np.clip(z + .02, 0, 1) - 1.2 * np.clip(-z - .02, 0, .085)
cap = both(ellipsoid(tuple(SCALP.c), tuple(SCALP.R * .990)), line, k=.010)


def dyed(s):
    u, a = s.q[:, 0], s.q[:, 1]
    s.color *= (.66 + .50 * np.clip(np.sin(a), 0, 1))[:, None]
    s.mix(np.clip((u - .55) / .45, 0, 1) * .35, '#ff8dbd')


HAIR_ = Paint(PINK, .36, kind=HAIR, comb=strands(.42), paint=dyed)
VINYL = Paint('#14151d', .20)
SHELL = Paint('#e9ebf2', .22)
PINKGLOW, CYANGLOW = Paint('#ff3aa0', .4, glow=.85), Paint('#35e2ff', .4, glow=.6)

# ヘッドホン。頭の上の帯に、ネコの耳を立てる。
crown = ellipsoid((0, .040, -.012), (.121, .139, .5))
arch = both(shell(crown, .0095), lambda x, y, z: np.abs(z + .012) - .0145 + .10 * np.clip(.10 - y, 0, .1), above(.004), k=.007)
pad = both(shell(ellipsoid((0, .040, -.012), (.1155, .1335, .5)), .007), lambda x, y, z: np.abs(z + .012) - .011, above(.10), k=.005)
cup = lambda x, r, h, k: mirror(cylinder((x, .000, -.010), r, h, 'x', k))
cushion = mirror(union(torus((.1075, .000, -.010), .034, .0125, 'x'), k=.01))
house = cut(cup(.1245, .0430, .0115, .008), cup(.1375, .0290, .0050, .003), k=.002)
ringlamp = mirror(torus((.1335, .000, -.010), .0310, .0030, 'x'))
disc = cup(.1300, .0235, .0040, .002)
yokes = mirror(both(shell(ellipsoid((0, .040, -.012), (.1255, .143, .5)), .0055), lambda x, y, z: np.abs(z + .012) - .009, between(-.010, .062), k=.004))


def catear(scale, half, z=-.012):
    t = np.array([[-.030, -.004], [-.022, .034], [-.004, .062], [.004, .062], [.020, .036], [.032, -.006]]) * scale
    a = -.52
    c, s = np.cos(a), np.sin(a)
    p = [[x * c - y * s + .0720, x * s + y * c + .1540] for x, y in t]
    return mirror(polygon(p, half, .005, 'z', z))


ears = cut(catear(1.0, .0095), cut(lambda x, y, z: catear(.70, .02)(x, y - .003, z), lambda x, y, z: .0045 - np.abs(z + .012), k=.001), k=.002)
earlamp = lambda x, y, z: catear(.66, .0062)(x, y - .0035, z)

# 額に上げたゴーグル。気分を光の記号で映す。
gy = lambda y, z: y - .104 + .36 * (z - .09)
lens = both(ellipsoid((0, .046, -.010), (.121, .137, .146)), lambda x, y, z: np.abs(gy(y, z)) - .0225 + .10 * np.clip(np.abs(x) - .06, 0, 1), ahead(.028), k=.008)
frame_ = both(ellipsoid((0, .046, -.012), (.1235, .140, .145)), lambda x, y, z: np.abs(gy(y, z)) - .0305 + .12 * np.clip(np.abs(x) - .06, 0, 1), ahead(.018), k=.009)
frame_ = cut(frame_, lambda x, y, z: np.maximum(np.maximum(np.abs(gy(y, z)) - .0225 + .10 * np.clip(np.abs(x) - .06, 0, 1), .030 - z), -9), k=.003)
strap = both(shell(ellipsoid((0, .046, -.014), (.1165, .133, .138)), .0055), lambda x, y, z: np.abs(gy(y, z) + .02 * np.clip(-z, 0, .1)) - .0125, behind(.036), k=.003)
rest_ = both(shell(ellipsoid((0, .046, -.012), (.1195, .136, .142)), .009), lambda x, y, z: np.abs(gy(y, z)) - .031, ahead(.015), k=.004)
STRAP = cloth(LIME, .75, bump=total(fabric(), rib(lambda x, y, z: gy(y, z), .0042, .0005)))
ties = mirror(union(torus((.106, .106, -.064), .0165, .0085, 'x'), k=.004))
studs = mirror(union(ball((.0915, -.034, -.002), .0040), torus((.0925, -.043, -.002), .0070, .0016, 'x')))
head = [(face.skin, Paint(tone.color, .48, kind=SKIN, paint=makeup), 2.2, 1.5), (face.white, face.eyes('#25b6d8', '#0a1526'), 1.5, 2.0), (face.lashes(1.35), Paint('#170d16', .6), 2, 1),
        (face.brows(angle=.10, thick=.0034, height=.031), Paint('#9a2560', .6), 1.5, 1), (locks, HAIR_, 1, 1), (cap, Paint('#a01c58', .5, kind=HAIR), .7, .5),
        (arch, VINYL, 1.2), (pad, cloth('#2a2b36'), .8), (cushion, Paint('#1a1a22', .5, kind=LEATHER, bump=leather), 1), (house, SHELL, 1.5), (ringlamp, LAMP, 1.2), (disc, VINYL, 1.2), (yokes, SHELL, 1),
        (ears, VINYL, 1.4), (earlamp, PINKGLOW, 1), (frame_, VINYL, 1.4), (rest_, Paint('#2a2b36', .6), .8), (strap, STRAP, 1), (ties, Paint('#c9f31d', .7, kind=CLOTH, bump=fabric()), 1), (studs, GOLD, 2)]
av.part('head', *enlarged(head, big, seat_at), step=.0024, reach=.06, tex=1.2)
av.part('visor', (scaled(lens, big, seat_at), Paint('#000000', .05), 1.4, .2), step=.003, group='head')


def grown(p):
    return tuple((np.array(p) - seat_at) * big + seat_at)


tails, axes = Hair(16, 8), []
for s in (-1, 1):
    axis = [(s * .112, .108, -.066), (s * .158, .112, -.092), (s * .180, .030, -.112), (s * .178, -.075, -.112), (s * .164, -.180, -.102), (s * .150, -.285, -.088)]
    axes.append([grown(p) for p in axis])
    a = np.array(axis)
    for ring, num, rad in ((0, 9, 1.0), (1, 6, .55), (2, 5, 1.12)):
        for i in range(num):
            t = i / num * 2 * np.pi + ring * .5
            off = np.array((np.cos(t), 0, np.sin(t)))
            swell = np.array((.10, .62, 1.0, 1.06, .82, .30)) * .030 * rad
            end = rng.uniform(.70, 1.02) if ring else rng.uniform(.90, 1.06)
            if ring == 2:
                end = rng.uniform(.45, .75)
            pts = [p + off * w + (0, (.012 * np.sin(t) if j == 1 else 0), 0) for j, (p, w) in enumerate(zip(a, swell))]
            pts = curve(pts, 12)[:max(4, int(round(12 * end)))]
            flick = off * .016 * rng.uniform(.4, 1.3)
            pts[-1] = pts[-1] + flick
            tails.add(pts[::2] if len(pts) % 2 else np.vstack([pts[::2], pts[-1:]]), rng.uniform(.0165, .0225), .0085, out=off + (s * .25, 0, 0), root=.35, belly=.42, tip=.02)


def faded(s):
    dyed(s)
    y = s.p[:, 1] + .010 * noise(s.p * [3, .4, 3], 60)
    s.mix(np.clip((-.115 * big - y) / .13, 0, 1), CYAN)
    s.color *= (.75 + .4 * np.clip(np.sin(s.q[:, 1]), 0, 1))[:, None]


av.soft('twintail', 'head', axes, (tails.scaled(big, seat_at), Paint(PINK, .36, kind=HAIR, comb=strands(.42), paint=faded), 1, 1.1), spring=.05, weight=.9, reach=.05)

# ---- 大きめのパーカー ----
chest = bust(.182, .168, .120, .112, .094, 2.25, hip=.150)
hip = seat(.152, .114)
arm_body = joined(rig, upper_arm(.054), lower_arm(.045, .030))
leg_body = joined(rig, upper_leg(.086), lower_leg(.064, .040), 'leg', .04)
body = union(chest, hip, mirror(arm_body), k=.03)
big_top = loft([[-.500, .178, .142, .004], [-.44, .188, .152, .006], [-.30, .190, .156, .010], [-.12, .194, .152, .010], [.01, .196, .132, 0], [.075, .168, .108, -.004], [.13, .110, .090, 0], [.17, .09, .085, .01]], 2.3)
top = jacket(rig, 'neon-top', body, union(big_top, mirror(grow(joined(rig, upper_arm(.080), lower_arm(.07)), .012)), k=.07), hem=-.452, extra=.10, wide=.05, gravity=.5, stiff=12)
sleeve_ = sleeve(rig, 'neon-arm', union(arm_body, chest, k=.03), grow(joined(rig, upper_arm(.080), lower_arm(.074, .064)), .012), end=.040, extra=(.05, .16), wide=.03, gravity=.5, stiff=10)
slope_ = lambda x, y, z: y + .105 - .40 * x * np.sign(z + 1e-6)


def street(s):
    d = at(slope_)(s.p)
    s.mix(edge(np.abs(d) - .0190), (1, 1, 1), team=1)
    s.mix(edge(np.abs(d + .0330) - .0040), (1, 1, 1), team=1, glow=.9)
    s.mix(edge(np.abs(d - .0290) - .0022), LIME, team=0)


pocket_edge = lambda x, y, z: np.maximum(np.maximum(np.abs(x) - .125 + .42 * np.clip(y + .355, 0, 1), np.maximum(-.440 - y, y + .262)), -z)
mouth_of = lambda x, y, z: np.abs(np.abs(x) - .125 + .42 * np.clip(y + .355, 0, 1) + .006) + (z < 0)
HOODIE = lambda paint=None, bump=None: cloth(INK, .84, paint=paint, bump=total(fabric(drift=.0002), *(bump or [])))
pocket = both(grow(top, .0065), pocket_edge, k=.005)
collar = loft([[.090, .132, .108, -.006], [.130, .112, .100, .000], [.185, .100, .100, .014], [.215, .100, .104, .020]], 2.1)
vee = lambda x, y, z: np.maximum(np.abs(x) - .012 - .55 * np.clip(y - .085, 0, 1), -z + .02)
hood_out = union(both(collar, lambda x, y, z: y - .200 + .28 * np.clip(z, 0, 1), k=.014), ellipsoid((0, .098, -.108), (.120, .080, .078)), ellipsoid((0, .040, -.128), (.062, .080, .050)), k=.045)
hood_in = union(loft([[.06, .080, .078, .008], [.13, .086, .080, .006], [.24, .108, .112, .008]], 2.1), ellipsoid((0, .160, -.094), (.094, .070, .064)), k=.03)
hood = cut(cut(hood_out, hood_in, k=.012), vee, k=.010)
crease = lambda p, n: .0030 * noise(p * [1, 1.8, 1], 17) + .0011 * noise(p, 42, 3)
rib_hem = loft([[-.498, .150, .120, .000], [-.486, .166, .134, .002], [-.452, .170, .138, .003], [-.438, .158, .126, .003]], 2.3)
cords = mirror(path(curve([(.040, .118, .100), (.047, .070, .136), (.049, .010, .158), (.047, -.050, .172)], 9), .0040))
tipsc = mirror(capsule((.047, -.052, .172), (.0465, -.076, .175), .0052))
av.part('trunk', (top, HOODIE(street, [seam(lambda x, y, z: x + (z > 0) * 1, .0011, .0008)]), 1.1, 1.1), (pocket, HOODIE(None, [seam(lambda x, y, z: pocket_edge(x, y, z) + .006, .0008, .0006, .0025)]), 1, 1),
        (hood, HOODIE(None, [crease, seam(lambda x, y, z: x + (z > 0) * 1, .0011, .0008)]), 1.2), (union(chest, neckline(.043, .26), k=.02), face.complexion(SKINTONE, LIP, 0), 1),
        (rib_hem, cloth(INK, .84, bump=rib(lambda x, y, z: np.arctan2(x, z) * .15, .0066, .0012)), 1.2), (cords, cloth(LIME, .7, bump=lambda p, n: .0005 * np.sin(p[:, 1] * 1800 + p[:, 0] * 900)), 1.2), (tipsc, STEEL, 1.4),
        step=.003, reach=.10)
wm, bm = plane(rig.wrist - rig.lower * .048, rig.lower), np.linalg.inv(rig.upperArm)


def bands(s):
    y = (s.p @ bm[:3, :3].T + bm[:3, 3])[:, 1]
    s.mix(edge(np.abs(y + .030) - .0190), (1, 1, 1), team=1)
    s.mix(edge(np.abs(y + .0630) - .0040), (1, 1, 1), team=1, glow=.9)
    s.mix(edge(np.abs(y - .0010) - .0022), LIME, team=0)


def angle(m, x, y, z):
    i = np.linalg.inv(m)
    q = np.stack([x, y, z], -1) @ i[:3, :3].T + i[:3, 3]
    return np.arctan2(q[..., 0], q[..., 2])


cuff = place(both(loft([[-.216, .035, .036, 0], [-.200, .042, .043, 0], [-.176, .046, .047, 0], [-.158, .054, .055, 0]], 2.0), between(-.212, -.160), k=.006), rig.forearm)
av.part('arm', (sleeve_, HOODIE(bands), 1.1), (cuff, cloth(LIME, .8, bump=rib(lambda x, y, z: angle(rig.forearm, x, y, z) * .045, .0058, .0012)), 1.2),
        (place(both(lower_arm(.042, .030), below(-.15), k=.01), rig.forearm), face.complexion(SKINTONE, LIP, 0), 1), step=.003, reach=.08)

# ---- 半ズボンとレギンス、くしゅっとした靴下 ----
shorts = trousers(rig, 'neon-shorts', union(hip, mirror(leg_body), k=.03), union(grow(hip, .016), mirror(grow(joined(rig, upper_leg(.108), lower_leg(.09), 'leg', .04), .010)), k=.05), short=.215, extra=(.05,), wide=.05, gravity=.5, stiff=14)
short_end = plane(rig.hip + rig.thigh * .207, rig.thigh)


def trimmed(s):
    d = at(short_end)(s.p)
    s.mix(edge(-.013 - d), LIME)


tm, sm = np.linalg.inv(rig.thighs), np.linalg.inv(rig.shins)


def glowline(s):
    a, b = s.p @ tm[:3, :3].T + tm[:3, 3], s.p @ sm[:3, :3].T + sm[:3, 3]
    t = smooth(a[:, 1], -.30, -.20)[:, None]
    q = a * t + b * (1 - t)
    side = (q[:, 0] > 0)
    s.mix(edge(np.abs(q[:, 2]) - .0050) * side, LIME, glow=.55)
    s.mix(edge(np.abs(np.abs(q[:, 2]) - .0125) - .0016) * side, LIME, glow=.0)


sock = place(loft([[-.262, .046, .050, 0], [-.235, .052, .056, 0], [-.200, .054, .058, 0], [-.170, .058, .062, -.002], [-.140, .058, .062, -.004], [-.126, .052, .056, -.004]], 2.0), rig.shins)
bunch = lambda p, n: (lambda y, a: .0038 * np.abs(np.sin(y * 150 + 1.1 * np.sin(a * 2) + .7 * np.sin(a * 5 + y * 40))) ** 1.2)((p @ sm[:3, :3].T + sm[:3, 3])[:, 1], angle(rig.shins, *p.T))
sock_f = lambda x, y, z: sock(x, y, z)


def sockband(s):
    y = (s.p @ sm[:3, :3].T + sm[:3, 3])[:, 1]
    s.mix(edge(np.abs(y + .1385) - .0045), PINK)
    s.mix(edge(np.abs(y + .1520) - .0030), CYAN)


av.part('leg', (leg_body, Paint('#15161e', .46, kind=CLOTH, paint=glowline, bump=fabric()), 1, 1), (opened(shorts, short_end, .06), HOODIE(trimmed, [seam(lambda x, y, z: short_end(x, y, z) + .013, .0009, .0008)]), 1.1),
        (sock_f, cloth('#ecedf0', .85, paint=sockband, bump=bunch), 1.5, 1.1), step=.003, reach=.09)
hand(av, face.complexion(SKINTONE, LIP, 0), nail=Paint('#22c4dc', .15), big=.94)
trainer(av, chunk=2.0, lace=Paint(LIME, .7, kind=CLOTH))
