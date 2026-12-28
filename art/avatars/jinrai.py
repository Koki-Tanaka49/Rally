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
av.physique = Physique(rig, Rig(.240, .020, hip=.142, seat=-.470, arm=.47, leg=.43), wide={-.25: 1.26}, deep={-.4: 1.26, 0: 1.18}, arm=(1.34, 1.18, 1.10), leg=(1.18, 1.18, 1.14), head=1.10, foot=1.14)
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
    y1 = 0.036 - level * 0.040
    w = 0.140 + level * 0.024
    cone = loft([[y1 - 0.060, w + 0.030, w + 0.040, -0.030], [y1 + 0.012, w - 0.004, w + 0.006, -0.020]], 2.0)
    return both(shell(cone, 0.007), between(y1 - 0.050, y1), lambda x, y, z: z - 0.030 + level * 0.012, k=0.004)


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
head = [(helm, LACQUER, 1.6), (rim, BRASS), (brim, CRIMSON, 1.2), *[(guard(i), CORD if i % 2 == 0 else LACQUER, .8) for i in range(3)],
        *[(both(grow(guard(i), 0.0022), lambda x, y, z, i=i: y - (0.036 - i * 0.040) + 0.042, k=0.002), BRASS, .7) for i in range(3)],
        (wing, CORD), (both(grow(wing, 0.0018), cut(lambda x, y, z: y * 0 - 1, mirror(turn(box((0.158, 0.022, 0.052), (0.029, 0.027, 0.02), 0.005), 'y', -0.55, (0.13, 0.022, 0.045))), k=0.002), k=0.002), BRASS),
        (crest, GOLD, 1.6), (boss, GOLD, 1.5), (finial, BRASS), (plate, MASK, 2.0), (teeth, BRASS, 1.5), (fangs, BRASS, 2), (tuft, mat('#d8d2c4', 0.6, grain=HAIR), 1.4),
        (dark, mat('#050507', 0.8)), (eyes, EYE, 2), *[(t, CORD, .6) for t in throat], *[(both(grow(t, .002), lambda x, y, z, i=i: np.abs(y + .126 + i * .034) - .0030, k=.001), BRASS, .8) for i, t in enumerate(throat)], (loft([[-.24, .054, .054, -.004], [-.16, .060, .062, -.004], [-.08, .070, .080, .0]], 2.0), mat('#0a090c', .8), .6)]
av.part('head', *enlarged(head, 1.14, (0, .006, -.006)), step=0.0032, tex=1.15)

# ---- 体に沿う胴 ----
B = body(rig, muscle=.80, vshape=.8, leg=.98)
U, L, T, S = (local(B, m, r) for m, r in ((rig.upperArm, .09), (rig.forearm, .075), (rig.thighs, .13), (rig.shins, .095)))
barrel = loft([[-.500, .172, .140, .002], [-.44, .160, .132, .004], [-.36, .150, .126, .008], [-.24, .164, .138, .014], [-.10, .184, .150, .014], [.0, .176, .134, .004], [.08, .120, .09, .0]], 2.35)
torso = union(both(grow(B, .010), below(.17), above(-.52), lambda x, y, z: np.abs(x) - .20, k=.02), barrel, k=.05)
sideline = lambda x, y, z: y - .040 + 1.5 * np.clip(np.abs(x) - .110 - .035 * (z < 0), 0, 1) - .25 * np.clip(-z, 0, 1)
PITCH = .050
step_at = lambda y: ((y + .43) / PITCH) % 1
lame = both(grow(torso, .006), below(-.055), above(-.430), k=.006)
bands = lambda x, y, z: (lame(x, y, z) - .0062 * (1 - step_at(y))) * .9
rims = both(lambda x, y, z: bands(x, y, z) - .0013, lambda x, y, z: np.abs(step_at(y) - .075) * PITCH - .0026, between(-.429, -.056), k=.0012)
upper = both(grow(torso, .016), sideline, above(-.078), k=.008)
upper_rim = both(grow(torso, .0185), lambda x, y, z: np.abs(sideline(x, y, z) + .004) - .0050, above(-.076), k=.003)
belt_rim = both(grow(torso, .0185), lambda x, y, z: np.abs(y + .072) - .0055, k=.003)
strap = mirror(both(grow(B, .017), lambda x, y, z: np.abs(x - .100 + .10 * y) - .024, between(.005, .128), lambda x, y, z: -(sideline(x, y, z) + .035), k=.006))
strap_rim = mirror(both(grow(B, .0185), lambda x, y, z: np.abs(np.abs(x - .100 + .10 * y) - .0215) - .0032, between(.005, .128), lambda x, y, z: -(sideline(x, y, z) + .030), k=.002))
crestplate = both(grow(torso, 0.0225), cylinder((0, -0.022, 0.13), 0.050, 0.09, 'z', 0.004), k=0.004)
ring_ = both(grow(torso, 0.0250), lambda x, y, z: np.abs(np.hypot(x, y + .022) - .046) - .0040, ahead(0), k=0.003)
thunder_ = polygon([[0.010, 0.012], [-0.031, -0.030], [-0.006, -0.026], [-0.017, -0.066], [0.028, -0.012], [0.003, -0.015]], 0.2, 0.002, 'z', 0.1)
thunder = both(grow(torso, .0262), thunder_, k=.0015)
sash = both(folds(grow(torso, 0.015), 0.005, 90, .5, 0), between(-0.478, -0.420), k=0.012)
knot = union(ellipsoid((0.0, -0.450, 0.160), (0.026, 0.022, 0.022)), mirror(turn(ellipsoid((0.046, -0.446, 0.152), (0.036, 0.018, 0.015)), 'z', .3, (.03, -.446, 0))), k=0.007)
back = both(grow(torso, 0.024), lambda x, y, z: np.abs(x) - 0.024 - .10 * np.clip(y + .1, 0, 1), behind(-0.02), between(-0.415, 0.030), k=0.006)
arm_body, leg_body = B, B
under_top, under, _ = top(rig, 'jinrai-top', B, union(both(grow(B, .012), above(-.56), below(.27), k=.01), barrel, k=.05), hem=-.44, neck=.205, end=.035, extra=.02, wide=.01, sleeve=(.05, .05), arm_wide=.04, gravity=.6)
under = both(under, union(capsule(rig.shoulder, rig.elbow, .16, .13), capsule(rig.elbow, rig.wrist, .12, .040)), k=.004)
SILKY = Paint('#2d2745', .60, kind=CLOTH, bump=fabric())
over = both(shell(loft([[.075, .150, .122, -.012], [.115, .112, .106, .000], [.150, .094, .096, .008], [.210, .088, .092, .012]], 2.1), .009), above(.090), lambda x, y, z: y - .186 + 1.2 * np.clip(z - .02, 0, .1), k=.005)
av.part('trunk', (under_top, SILKY, 1), (both(grow(B, .003), above(.08), below(.22), lambda x, y, z: np.abs(x) - .11, k=.004), mat('#0e0c12', .8), .8, .6), (over, cloth('#5e1218', .7), 1.2))
av.part('torso', (bands, LACQUER, 1.1), (rims, BRASS, 1), (upper, CORD, .6), (upper_rim, BRASS, .6), (belt_rim, BRASS, .6), (strap, LACQUER), (strap_rim, BRASS), (crestplate, LACQUER, 1.2), (ring_, GOLD, 1.3), (thunder, GOLD, 1.4),
        (sash, TEAMCLOTH, 1.0), (knot, TEAMCLOTH, 1.2), (tiers(back, 0.045, 0.005), CRIMSON, .9), (mirror(both(cylinder((0.098, 0.018, 0.125), 0.010, 0.030, 'z', 0.004), grow(torso, .030), k=.003)), GOLD), step=.0029)
av.soft('sash', 'body', [[(0.02, -0.45, 0.160), (0.035, -0.54, 0.19), (0.045, -0.64, 0.205), (0.05, -0.75, 0.21)], [(-0.02, -0.45, 0.160), (-0.032, -0.54, 0.185), (-0.04, -0.62, 0.20), (-0.045, -0.70, 0.205)]],
        (union(ribbon([(0.012, -0.45, 0.165), (0.035, -0.55, 0.19), (0.05, -0.77, 0.21)], 0.022, 0.0045), ribbon([(-0.012, -0.45, 0.165), (-0.032, -0.54, 0.185), (-0.045, -0.72, 0.205)], 0.021, 0.0045)), TEAMCLOTH, 1.0), weight=1.4)

# ---- 腰の草摺。胴のすそから、少しずつ外へ開く ----
hipline = union(both(grow(B, .024), between(-.70, -.40), lambda x, y, z: np.abs(x) - .30, k=.01), loft([[-.66, .205, .168, .0], [-.56, .196, .160, 0], [-.44, .172, .144, 0]], 2.3), k=.05)
gaps = (0, 1.05, 2.1)


def panel(i, k):
    """6枚に分かれた板。i は向き、k は段。"""
    mid = [0.0, 1.02, 2.08, 3.1416, -2.08, -1.02][i]
    around = lambda x, z: np.abs(np.angle(np.exp(1j * (np.arctan2(x / .19, z / .155) - mid)))).astype(F)
    y1 = -.452 - k * .044
    return both(shell(grow(hipline, .004 + .003 * k), .0045), between(y1 - .050, y1), lambda x, y, z: (around(x, z) - .46) * .17, k=.003)


skirt = [union(*[panel(i, k) for i in range(6)]) for k in range(4)]
skirt_rim = [both(grow(s, .0016), lambda x, y, z, k=k: np.abs(y + .452 + k * .044 + .047) - .0030, k=.001) for k, s in enumerate(skirt)]
av.part('pelvis', (union(*skirt), CORD, .6), (union(*skirt_rim), BRASS, .6), step=.0029)

# ---- 腕。外側（+X）に大袖 ----


def sode(i):
    y = 0.236 - i * 0.047
    arc = both(shell(cylinder((-.012, 0, 0), .098 + i * .006, .5, 'y', .01), .0050), lambda x, y, z: .030 - x, lambda x, y, z: np.abs(z) - .086 - .003 * i, k=.004)
    return both(arc, between(y - .052, y), k=.003)


cap = both(shell(ellipsoid((-.005, .205, 0), (.108, .070, .104)), .0060), lambda x, y, z: .020 - x, above(.222), k=.004)
plates = [sode(i) for i in range(5)]
av.part('upperArm', (cap, LACQUER, 1.2), (both(grow(cap, .0016), lambda x, y, z: np.abs(y - .226) - .0040, k=.001), BRASS, 1), (union(*plates), CORD, .6),
        (union(*[both(grow(f, .0016), lambda x, y, z, i=i: np.abs(y - .236 + i * .047 + .049) - .0030, k=.001) for i, f in enumerate(plates)]), BRASS, .6), step=.0028)
fore = grow(L, .009)
splint = union(*[both(grow(L, .0135), turn(box((0, .000, .08), (.0085, .128, .08), .005), 'y', a), k=.003) for a in (-1.0, -.50, 0, .50, 1.0)])
hoops = [both(grow(L, .0125), lambda x, y, z, y0=y0: np.abs(y - y0) - .0060, k=.003) for y0 in (-.128, .0, .128)]
cop = both(shell(union(grow(L, .016), ellipsoid((0, .225, -.012), (.064, .064, .066)), k=.03), .0055), lambda x, y, z: length(x, y - .222, (z + .06) * .55) - .064, lambda x, y, z: z - .012, k=.004)
av.part('forearm', (splint, LACQUER, 1.2), (union(*hoops), BRASS, 1), (cop, LACQUER, 1.1), (both(grow(cop, .0014), lambda x, y, z: np.abs(length(x, y - .222, (z + .06) * .55) - .061) - .0032, k=.001), BRASS, .6), (both(cylinder((0, .222, -.09), .014, .05, 'z', .004), grow(cop, .004), k=.002), GOLD, 1.2), step=.0028)

# ---- 佩楯とすね当て ----
apron = lambda k: both(shell(grow(T, .020 + .002 * k), .0045), between(.112 - k * .046 - .052, .112 - k * .046), lambda x, y, z: (np.abs(np.arctan2(x - .012, z)) - 1.15) * .10, k=.003)
aprons = [apron(k) for k in range(5)]
av.part('thigh', (union(*aprons), CORD, .6), (union(*[both(grow(f, .0016), lambda x, y, z, k=k: np.abs(y - .112 + k * .046 + .049) - .0030, k=.001) for k, f in enumerate(aprons)]), BRASS, .8), step=.0029)
calf = union(grow(S, .0100), ellipsoid((0, .236, .030), (.056, .066, .056)), k=.035)
front = lambda x, y, z: .010 - z - .22 * np.clip(y - .10, 0, .2)
greave = both(shell(calf, .0070), front, between(-.205, .288), k=.006)
ridge_ = both(grow(calf, .0065), front, between(-.200, .165), lambda x, y, z: np.abs(np.abs(x) - .030 - .05 * y) - .0050, k=.004)
kneecap = both(grow(calf, .0100), lambda x, y, z: length(x / .046, (y - .232) / .052, 0 * z) * .046 - .046, front, k=.005)
greave_rim = both(grow(calf, .0055), front, lambda x, y, z: np.minimum(np.abs(y + .198), np.abs(y - .282)) - .0055, k=.002)
star_ = both(grow(calf, .0135), star((0, .232, .09), .026, 6, .012, .2), front, k=.002)
cords_ = union(*[both(grow(S, .0085), lambda x, y, z, y0=y0: np.abs(y - y0) - .0070, k=.004) for y0 in (-.120, .060)])
av.part('shin', (greave, LACQUER, 1.2), (ridge_, LACQUER, 1), (kneecap, LACQUER, 1.2), (greave_rim, BRASS, 1), (star_, GOLD, 1.2), (cords_, TEAMCLOTH, 1), step=.0028)
hips_tube = union(both(grow(B, .018), below(-.34), k=.01), loft([[-.60, .11, .11, .0], [-.52, .172, .134, .0], [-.42, .160, .124, .0], [-.36, .150, .114, .0]], 2.3), k=.04)
hakama = trousers(rig, 'jinrai-leg', B, hips_tube, end=.300, extra=(.05, .05), wide=.04, gravity=.6, stiff=14, edge=.0095, step=.0036)
av.part('arm', (under, SILKY, 1.1), (both(grow(B, .002), capsule(rig.wrist - rig.lower * .11, rig.wrist, .055), plane(rig.wrist + rig.lower * .012, rig.lower), k=.004), mat('#1d1918', .6, grain=LEATHER), .8), step=.003, reach=.08)
av.part('leg', (hakama, SILKY, 1.1), (both(grow(B, .003), lambda x, y, z: -x, plane(rig.ankle - rig.shin * .01, rig.shin), lambda x, y, z: -plane(rig.knee + rig.shin * .06, rig.shin)(x, y, z), k=.006), cloth('#17141f', .8), .9), step=.003, reach=.1)
hand(av, mat('#1d1918', 0.6, grain=LEATHER), back=LACQUER)
greaved(av, plates=LACQUER, trim=BRASS)
