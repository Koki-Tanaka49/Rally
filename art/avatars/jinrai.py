"""迅雷。稲妻の前立てを立てた、漆黒の鎧武者。"""
from garments import *
from garments import sleeve as sleeve_cloth
from cloths import *
from kit import *
from visage import enlarged
from hands import hand
from human import body
from rig import Rig, along, local, place
from shoes import greaved
from physique import Physique
from studio import Avatar

rig = Rig()
avatar = av = Avatar('jinrai', rig, detail=0.68)
av.physique = Physique(rig, Rig(.272, .030, hip=.156, seat=-.480, arm=.48, leg=.445), wide={-.34: 1.36, -.1: 1.36}, deep={-.45: 1.34, -.2: 1.36, .1: 1.22}, arm=(1.36, 1.30, 1.18), leg=(1.30, 1.44, 1.46), head=1.12, foot=1.30)
LACQUER = mat('#0d0c10', 0.20)
CRIMSON = mat('#5e0d12', 0.20)
MASK = mat('#1a171c', 0.36)
CORD = mat((1, 1, 1), 0.7, team=1, grain=LACED)
SILK = cloth('#25212f')
BRASS = mat((0.90, 0.56, 0.18), 0.28, 1.0)
AGED = mat((0.33, 0.24, 0.13), 0.42, 1.0, grain=HAMMERED)
EYE = mat('#ffd36a', 0.4, glow=1)

# ---- 兜 ----
bowl = ellipsoid((0, 0.048, -0.016), (0.128, 0.134, 0.146))
ribs = lambda x, y, z: bowl(x, y, z) - 0.0045 * np.clip(np.cos(np.arctan2(x, z + 0.016) * 16), 0.55, 1) * np.clip((0.19 - y) * 12, 0, 1)
helm = both(ribs, above(0.040), k=0.008)
rim = both(shell(grow(bowl, 0.001), 0.011), lambda x, y, z: np.abs(y - 0.044) - 0.011, k=0.004)
brim = both(shell(ellipsoid((0, 0.020, 0.030), (0.142, 0.060, 0.168)), 0.007), above(0.036), ahead(0.052), k=0.005)


def guard(level):
    """首を守る錣。後ろと横を囲む、すそ広がりの段。"""
    y1 = 0.036 - level * 0.038
    w = 0.140 + level * 0.027
    cone = loft([[y1 - 0.060, w + 0.034, w + 0.036, -0.030], [y1 + 0.012, w - 0.004, w + 0.004, -0.020]], 2.0)
    return both(shell(cone, 0.0085), between(y1 - 0.050, y1), lambda x, y, z: z - 0.030 + level * 0.012, k=0.004)


wing = mirror(turn(box((0.158, 0.022, 0.052), (0.034, 0.032, 0.0055), 0.005), 'y', -0.55, (0.13, 0.022, 0.045)))
bolt = [[0.016, 0.0], [0.060, 0.085], [0.046, 0.090], [0.118, 0.185], [0.100, 0.188], [0.178, 0.330], [0.082, 0.205], [0.098, 0.200], [0.030, 0.108], [0.044, 0.102], [-0.006, 0.020]]
crest = mirror(turn(move(polygon(bolt, 0.0050, 0.003), (0.004, 0.066, 0.146)), 'x', -0.16, (0, 0.066, 0.146)))
boss = union(cylinder((0, 0.078, 0.134), 0.026, 0.014, 'z', 0.006), star((0, 0.078, 0.150), 0.020, 8, 0.010, 0.004))
finial = union(cylinder((0, 0.184, -0.016), 0.020, 0.008, 'y', 0.004), cylinder((0, 0.194, -0.016), 0.011, 0.010, 'y', 0.004))
# ---- 面頬 ----
face = head_skin(1.04, 1.1)
mask = both(grow(union(face, ellipsoid((0, -0.055, 0.050), (0.080, 0.070, 0.080)), k=.03), 0.006), lambda x, y, z: y + 0.004 - 0.18 * np.abs(x), ahead(-0.03), k=0.006)
snarl = lambda x, y, z: np.abs(y + 0.070 + 0.9 * np.abs(x) ** 1.4) - 0.0085 + 0.10 * np.abs(x)
mouth = both(grow(mask, 0.004), snarl, lambda x, y, z: np.abs(x) - 0.040, ahead(0.06), k=0.003)
wrinkle = lambda x, y, z: y + 0.030 + 0.55 * np.abs(np.abs(x) - 0.045)
plate = groove(groove(cut(mask, mouth, k=0.004), wrinkle, 0.002, 0.005), lambda x, y, z: wrinkle(x, y, z) + 0.018, 0.0016, 0.004)
teeth = both(grow(mask, -0.001), snarl, lambda x, y, z: np.abs(x) - 0.038, ahead(0.06), lambda x, y, z: 0.0010 - np.abs((x * 100 + 50) % 1 - .5) / 100, k=0.002)
fangs = mirror(union(capsule((0.026, -0.082, 0.112), (0.030, -0.056, 0.120), 0.0052, 0.0012), capsule((0.016, -0.060, 0.118), (0.017, -0.078, 0.122), 0.0045, 0.0012)))
tuft = union(*[mirror(lock([(0.010 + i * 0.006, -0.050, 0.126), (0.034 + i * 0.009, -0.056 - i * .003, 0.122), (0.074 + i * .004, -0.082 - i * 0.012, 0.106)], 0.0075, n=6)) for i in range(4)], k=0.003)
dark = grow(both(ellipsoid((0, 0.02, 0.0), (0.098, 0.10, 0.112))), 0)
eyes = mirror(turn(ellipsoid((0.037, 0.016, 0.106), (0.020, 0.0062, 0.012)), 'z', 0.24, (0.037, 0.016, 0.1)))
throat = [both(shell(loft([[-0.215, .112, .122, .010], [-0.095, .078, .092, .012]], 2.0), .006), between(-.128 - i * .034, -.090 - i * .034), lambda x, y, z: -.030 - z, lambda x, y, z, i=i: -(np.abs(x) * 0) - 1, k=.003) for i in range(3)]
head = [(helm, LACQUER, 1.6), (rim, BRASS), (brim, CRIMSON, 1.2), *[(guard(i), CORD if i % 2 == 0 else LACQUER, .8) for i in range(4)],
        *[(both(grow(guard(i), 0.0022), lambda x, y, z, i=i: y - (0.036 - i * 0.038) + 0.042, k=0.002), BRASS, .7) for i in range(4)],
        (wing, CORD), (both(grow(wing, 0.0018), cut(lambda x, y, z: y * 0 - 1, mirror(turn(box((0.158, 0.022, 0.052), (0.029, 0.027, 0.02), 0.005), 'y', -0.55, (0.13, 0.022, 0.045))), k=0.002), k=0.002), BRASS),
        (crest, GOLD, 1.6), (boss, GOLD, 1.5), (finial, BRASS), (plate, MASK, 2.0), (teeth, BRASS, 1.5), (fangs, BRASS, 2), (tuft, mat('#d8d2c4', 0.6, grain=HAIR), 1.4),
        (dark, mat('#050507', 0.8)), (eyes, EYE, 2), *[(t, CORD, .6) for t in throat], *[(both(grow(t, .002), lambda x, y, z, i=i: np.abs(y + .126 + i * .034) - .0030, k=.001), BRASS, .8) for i, t in enumerate(throat)], (loft([[-.24, .054, .054, -.004], [-.16, .060, .062, -.004], [-.08, .070, .080, .0]], 2.0), mat('#0a090c', .8), .6)]
av.part('head', *enlarged(head, 1.14, (0, .006, -.006)), step=0.0032, tex=1.15)

# ---- 体に沿う胴 ----
B = body(rig, muscle=.80, vshape=.8, leg=.98)
U, L, T, S = (local(B, m, r) for m, r in ((rig.upperArm, .09), (rig.forearm, .075), (rig.thighs, .16), (rig.shins, .095)))
barrel = loft([[-.500, .176, .146, .002], [-.44, .174, .146, .006], [-.36, .172, .150, .012], [-.24, .178, .160, .018], [-.10, .186, .162, .016], [.0, .178, .144, .006], [.08, .124, .09, .0]], 2.6)
torso = union(both(grow(B, .010), below(.17), above(-.52), lambda x, y, z: np.abs(x) - .20, k=.02), barrel, k=.05)
sideline = lambda x, y, z: y - .040 + 1.5 * np.clip(np.abs(x) - .110 - .035 * (z < 0), 0, 1) - .25 * np.clip(-z, 0, 1)
PITCH = .0535
step_at = lambda y: ((y + .43) / PITCH) % 1
lame = both(grow(torso, .006), below(-.055), above(-.430), k=.006)
bands = lambda x, y, z: (lame(x, y, z) - .0135 * (1 - step_at(y))) * .82
rims = both(lambda x, y, z: bands(x, y, z) - .0016, lambda x, y, z: np.abs(step_at(y) - .085) * PITCH - .0036, between(-.429, -.056), k=.0012)
upper = both(grow(torso, .021), sideline, above(-.078), k=.008)
upper_rim = both(grow(torso, .0240), lambda x, y, z: np.abs(sideline(x, y, z) + .004) - .0050, above(-.076), k=.003)
belt_rim = both(grow(torso, .0240), lambda x, y, z: np.abs(y + .072) - .0055, k=.003)
strap = mirror(both(grow(B, .034), lambda x, y, z: np.abs(x - .100 + .10 * y) - .030, between(.005, .128), lambda x, y, z: -(sideline(x, y, z) + .035), k=.006))
strap_rim = mirror(both(grow(B, .0365), lambda x, y, z: np.abs(np.abs(x - .100 + .10 * y) - .0272) - .0036, between(.005, .128), lambda x, y, z: -(sideline(x, y, z) + .030), k=.002))
crestplate = both(grow(torso, 0.0275), cylinder((0, -0.022, 0.13), 0.050, 0.09, 'z', 0.004), k=0.004)
ring_ = both(grow(torso, 0.0300), lambda x, y, z: np.abs(np.hypot(x, y + .022) - .046) - .0040, ahead(0), k=0.003)
thunder_ = polygon([[0.010, 0.012], [-0.031, -0.030], [-0.006, -0.026], [-0.017, -0.066], [0.028, -0.012], [0.003, -0.015]], 0.2, 0.002, 'z', 0.1)
thunder = both(grow(torso, .0315), thunder_, k=.0015)
sash = both(folds(grow(torso, 0.022), 0.006, 90, .5, 0), between(-0.478, -0.420), k=0.012)
knot = union(ellipsoid((0.0, -0.450, 0.160), (0.026, 0.022, 0.022)), mirror(turn(ellipsoid((0.046, -0.446, 0.152), (0.036, 0.018, 0.015)), 'z', .3, (.03, -.446, 0))), k=0.007)
back = both(grow(torso, 0.030), lambda x, y, z: np.abs(x) - 0.024 - .10 * np.clip(y + .1, 0, 1), behind(-0.02), between(-0.415, 0.030), k=0.006)
arm_body, leg_body = B, B
under_top, under, _ = top(rig, 'jinrai-top', B, union(both(grow(B, .012), above(-.56), below(.27), k=.01), barrel, k=.05), hem=-.44, neck=.205, end=.035, extra=.02, wide=.01, sleeve=(.05, .05), arm_wide=.04, gravity=.6)
under = both(under, union(capsule(rig.shoulder, rig.elbow, .16, .13), capsule(rig.elbow, rig.wrist, .12, .040)), k=.004)
SILKY = Paint('#2d2745', .60, kind=CLOTH, bump=fabric())
over = both(shell(loft([[.075, .150, .122, -.012], [.115, .112, .106, .000], [.150, .094, .096, .008], [.210, .088, .092, .012]], 2.1), .009), above(.090), lambda x, y, z: y - .186 + 1.2 * np.clip(z - .02, 0, .1), k=.005)
reach_ = lambda x, y, z: length(x * .80, z * 1.15) - .185
yoke = both(shell(grow(B, .017), .0065), above(.015), below(.150), reach_, k=.005)
yoke_rim = both(grow(B, .0225), above(.015), below(.150), lambda x, y, z: np.abs(reach_(x, y, z) + .005) - .0055, k=.003)
HEX = Paint((1, 1, 1), .72, team=1, kind=CLOTH, bump=lambda p, n: .0030 * (np.cos(p[:, 0] * 210) * np.cos(p[:, 2] * 210) > .35))
av.part('trunk', (yoke, HEX, 1), (yoke_rim, BRASS, .8), (under_top, SILKY, 1), (both(grow(B, .003), above(.08), below(.22), lambda x, y, z: np.abs(x) - .11, k=.004), mat('#0e0c12', .8), .8, .6), (over, cloth('#5e1218', .7), 1.2))
av.part('torso', (bands, LACQUER, 1.1), (rims, BRASS, 1), (upper, CORD, .6), (upper_rim, BRASS, .6), (belt_rim, BRASS, .6), (strap, LACQUER), (strap_rim, BRASS), (crestplate, LACQUER, 1.2), (ring_, GOLD, 1.3), (thunder, GOLD, 1.4),
        (sash, TEAMCLOTH, 1.0), (knot, TEAMCLOTH, 1.2), (tiers(back, 0.045, 0.005), CRIMSON, .9), (mirror(both(cylinder((0.098, 0.018, 0.125), 0.010, 0.030, 'z', 0.004), grow(torso, .036), k=.003)), GOLD), step=.0029)
av.soft('sash', 'body', [[(0.02, -0.45, 0.160), (0.035, -0.54, 0.19), (0.045, -0.64, 0.205), (0.05, -0.75, 0.21)], [(-0.02, -0.45, 0.160), (-0.032, -0.54, 0.185), (-0.04, -0.62, 0.20), (-0.045, -0.70, 0.205)]],
        (union(ribbon([(0.012, -0.45, 0.165), (0.035, -0.55, 0.19), (0.05, -0.77, 0.21)], 0.022, 0.0045), ribbon([(-0.012, -0.45, 0.165), (-0.032, -0.54, 0.185), (-0.045, -0.72, 0.205)], 0.021, 0.0045)), TEAMCLOTH, 1.0), weight=1.4)

# ---- 腰の草摺。胴のすそから、少しずつ外へ開く ----
KDEEP, KROWS = .054, 5


def panel(mid, k, half=.40):
    """7枚に分かれた板。mid は向き、k は段。下の段ほど外へ張り出して、上の段に重なる。"""
    around = lambda x, z: np.abs(np.angle(np.exp(1j * (np.arctan2(x / .19, z / .16) - mid)))).astype(F)
    y1 = -.440 - k * KDEEP
    out = .016 * k
    cone = loft([[y1 - KDEEP - .02, .208 + out, .182 + out, .004], [y1 + .010, .186 + out, .160 + out, .004]], 2.3)
    return both(shell(cone, .0075), between(y1 - KDEEP - .004, y1), lambda x, y, z: (around(x, z) - half) * .20, k=.004)


def hem(f, k):
    return both(grow(f, .0020), lambda x, y, z: np.abs(y + .440 + k * KDEEP + KDEEP - .001) - .0040, k=.001)


front_ = [panel(0.0, k, .40) for k in range(KROWS)]
av.part('pelvis', (union(*front_), CORD, .6), (union(*[hem(f, k) for k, f in enumerate(front_)]), BRASS, .6), step=.0029)
# 脇と後ろの板は、脚と一緒に動く。
side_ = [union(*[both(panel(mid, k, w), lambda x, y, z: .004 - x) for mid, w in ((.90, .40), (1.80, .40), (2.68, .42))]) for k in range(KROWS)]

# ---- 腕。外側（+X）に大袖 ----


ROWS, DEEP, TOP = 7, .0505, .262


def sode(i):
    """大袖。腕から浮かせた、ゆるく丸い四角の板。下の段ほど外へ張り出す。"""
    y = TOP - .020 - i * DEEP
    out = i * .0055
    tilt = lambda x, y_, z: length(x + .150 - out + .10 * (y_ - y), z) - .262
    arc = both(shell(tilt, .0070), lambda x, y_, z: .02 - x, lambda x, y_, z: np.abs(z) - .118 - .0025 * i, k=.004)
    return both(arc, between(y - DEEP - .004, y), k=.0035)


plates = [sode(i) for i in range(ROWS)]
crown_ = both(shell(lambda x, y, z: length(x + .150, z) - .264, .0100), lambda x, y, z: .02 - x, lambda x, y, z: np.abs(z) - .122, between(TOP - .030, TOP + .016), k=.006)
crown_rim = both(grow(crown_, .0020), lambda x, y, z: np.minimum(np.abs(y - TOP - .012) - .0050, np.abs(y - TOP + .026) - .0040), k=.002)
sode_rim = [both(grow(f, .0020), lambda x, y, z, i=i: np.abs(y - TOP + .020 + i * DEEP + DEEP - .001) - .0040, k=.001) for i, f in enumerate(plates)]
av.part('upperArm', (union(*plates), CORD, .6), (crown_, LACQUER, 1.1), (crown_rim, BRASS, .9), (union(*sode_rim), BRASS, .6), step=.0029)
fore = grow(L, .009)
splint = union(*[both(grow(L, .0230), turn(box((0, .000, .08), (.0125, .132, .08), .006), 'y', a), k=.003) for a in (-1.25, -.62, 0, .62, 1.25)])
hoops = [both(grow(L, .0265), lambda x, y, z, y0=y0: np.abs(y - y0) - .0080, k=.003) for y0 in (-.128, .0, .128)]
cop = both(shell(union(grow(L, .022), ellipsoid((0, .225, -.012), (.078, .078, .082)), k=.03), .0055), lambda x, y, z: length(x, y - .222, (z + .06) * .55) - .076, lambda x, y, z: z - .012, k=.004)
av.part('forearm', (splint, LACQUER, 1.2), (union(*hoops), BRASS, 1), (cop, LACQUER, 1.1), (both(grow(cop, .0014), lambda x, y, z: np.abs(length(x, y - .222, (z + .06) * .55) - .072) - .0040, k=.001), BRASS, .6), (both(cylinder((0, .222, -.09), .014, .05, 'z', .004), grow(cop, .004), k=.002), GOLD, 1.2), step=.0028)

# ---- 佩楯とすね当て ----
hips_tube = union(both(grow(B, .018), below(-.34), k=.01), loft([[-.60, .11, .11, .0], [-.52, .172, .134, .0], [-.42, .160, .124, .0], [-.36, .150, .114, .0]], 2.3), k=.04)
hakama = trousers(rig, 'jinrai-leg', B, hips_tube, end=.300, extra=(.10, .10), wide=.16, gravity=.6, stiff=14, edge=.0095, step=.0036)
# 袴のふくらみに沿わせて、ももからひざまでを覆う。
over_thigh = union(T, local(hakama, rig.thighs, .20), k=.03)
apron = lambda k: both(shell(grow(over_thigh, .014 + .005 * k), .0070), between(.010 - k * .050 - .055, .010 - k * .050), lambda x, y, z: (np.abs(np.arctan2(x - .012, z)) - 1.30) * .11, k=.004)
aprons = [apron(k) for k in range(6)]
av.part('thigh', (union(*aprons), CORD, .6), (union(*[both(grow(f, .0016), lambda x, y, z, k=k: np.abs(y - .010 + k * .050 + .051) - .0038, k=.001) for k, f in enumerate(aprons)]), BRASS, .8), step=.0029)
calf = union(grow(S, .0220), ellipsoid((0, .236, .034), (.074, .082, .070)), k=.035)
front = lambda x, y, z: .010 - z - .22 * np.clip(y - .10, 0, .2)
greave = both(shell(calf, .0095), front, between(-.205, .288), k=.006)
ridge_ = both(grow(calf, .0105), front, between(-.200, .165), lambda x, y, z: np.abs(np.abs(x) - .034 - .05 * y) - .0065, k=.004)
kneecap = both(grow(calf, .0140), lambda x, y, z: length(x / .056, (y - .232) / .062, 0 * z) * .056 - .056, front, k=.005)
greave_rim = both(grow(calf, .0080), front, lambda x, y, z: np.minimum(np.abs(y + .198), np.abs(y - .282)) - .0055, k=.002)
star_ = both(grow(calf, .0180), star((0, .232, .09), .026, 6, .012, .2), front, k=.002)
cords_ = union(*[both(grow(S, .0225), lambda x, y, z, y0=y0: np.abs(y - y0) - .0070, k=.004) for y0 in (-.120, .060)])
av.part('shin', (greave, LACQUER, 1.2), (ridge_, LACQUER, 1), (kneecap, LACQUER, 1.2), (greave_rim, BRASS, 1), (star_, GOLD, 1.2), (cords_, TEAMCLOTH, 1), step=.0028)
KUSARI = Paint((.11, .115, .15), .42, .9, kind=SCALES, bump=mail, paint=mail_paint)
av.part('arm', (under, limbwise(rig, KUSARI), 1.1), (both(grow(B, .002), capsule(rig.wrist - rig.lower * .11, rig.wrist, .055), plane(rig.wrist + rig.lower * .012, rig.lower), k=.004), mat('#1d1918', .6, grain=LEATHER), .8), step=.003, reach=.08)
av.part('leg', (union(*side_), CORD, .6), (union(*[hem(f, k) for k, f in enumerate(side_)]), BRASS, .6), (hakama, SILKY, 1.1), (both(grow(B, .003), lambda x, y, z: -x, plane(rig.ankle - rig.shin * .01, rig.shin), lambda x, y, z: -plane(rig.knee + rig.shin * .06, rig.shin)(x, y, z), k=.006), cloth('#17141f', .8), .9), step=.003, reach=.1)
hand(av, mat('#1d1918', 0.6, grain=LEATHER), back=LACQUER)
greaved(av, plates=LACQUER, trim=BRASS)
