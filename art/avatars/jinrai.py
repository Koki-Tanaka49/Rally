"""迅雷。稲妻の前立てを立てた、漆黒の鎧武者。"""
from garments import *
from garments import sleeve as sleeve_cloth
from cloths import *
from kit import *
from visage import enlarged
from hands import hand
from rig import Rig
from studio import Avatar

rig = Rig()
avatar = av = Avatar('jinrai', rig)
LACQUER = mat('#0d0c10', 0.20)
CRIMSON = mat('#5e0d12', 0.20)
MASK = mat('#86141b', 0.24)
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
top = union(cylinder((0, 0.184, -0.016), 0.020, 0.008, 'y', 0.004), cylinder((0, 0.194, -0.016), 0.011, 0.010, 'y', 0.004))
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
eyes = mirror(turn(ellipsoid((0.037, 0.017, 0.104), (0.017, 0.0052, 0.010)), 'z', 0.24, (0.037, 0.017, 0.1)))
throat = tiers(both(loft([[-0.215, 0.086, 0.092, 0.020], [-0.10, 0.072, 0.080, 0.020]], 2.0), ahead(0.0), k=0.006), 0.026, 0.005, -0.10)
head = [(helm, LACQUER, 1.6), (rim, BRASS), (brim, CRIMSON, 1.2), *[(guard(i), CORD if i % 2 == 0 else LACQUER, .8) for i in range(3)],
        *[(both(grow(guard(i), 0.0022), lambda x, y, z, i=i: y - (0.036 - i * 0.040) + 0.042, k=0.002), BRASS, .7) for i in range(3)],
        (wing, CORD), (both(grow(wing, 0.0018), cut(lambda x, y, z: y * 0 - 1, mirror(turn(box((0.158, 0.022, 0.052), (0.029, 0.027, 0.02), 0.005), 'y', -0.55, (0.13, 0.022, 0.045))), k=0.002), k=0.002), BRASS),
        (crest, GOLD, 1.6), (boss, GOLD, 1.5), (top, BRASS), (plate, MASK, 2.0), (teeth, BRASS, 1.5), (fangs, BRASS, 2), (tuft, mat('#d8d2c4', 0.6, grain=HAIR), 1.4),
        (dark, mat('#050507', 0.8)), (eyes, EYE, 2), (throat, CRIMSON, .8)]
av.part('head', *enlarged(head, 1.14, (0, .006, -.006)), step=0.0032, tex=1.15)

# ---- 胴 ----
torso = bust(0.196, 0.190, 0.146, 0.128, 0.116, 2.6)
breast = both(grow(torso, 0.018), lambda x, y, z: y - 0.060 + 1.9 * np.clip(np.abs(x) - 0.115, 0, 1) , above(-0.420), k=0.014)
bands = lambda x, y, z: breast(x, y, z) - 0.0045 * np.clip(1 - np.abs(((y + 0.42) / 0.052) % 1 - .5) * 2.6, 0, 1)
upper = both(grow(torso, 0.026), lambda x, y, z: y - 0.066 + 1.9 * np.clip(np.abs(x) - 0.110, 0, 1), above(-0.075), k=0.010)
strap = mirror(both(grow(torso, 0.026), lambda x, y, z: np.abs(x - 0.118) - 0.026, above(0.02), k=0.006))
thunder = polygon([[0.012, 0.030], [-0.040, -0.042], [-0.008, -0.036], [-0.022, -0.100], [0.036, -0.018], [0.004, -0.024]], 0.010, 0.002, 'z', 0.166)
crestplate = both(grow(torso, 0.032), cylinder((0, -0.030, 0.13), 0.062, 0.08, 'z', 0.004), k=0.004)
sash = both(folds(grow(torso, 0.024), 0.006, 90, .5, 0), between(-0.480, -0.415), k=0.012)
knot = union(ellipsoid((0.0, -0.452, 0.142), (0.034, 0.026, 0.026)), mirror(ellipsoid((0.050, -0.450, 0.134), (0.040, 0.020, 0.016))), k=0.008)
back = both(grow(torso, 0.030), lambda x, y, z: np.abs(x) - 0.030 - .1 * np.clip(y, 0, 1), behind(-0.02), between(-0.40, 0.06), k=0.006)
# 背中に交差させた二本の指物。体と一緒に動く短い棒と雷の紋。
rims = both(grow(bands, .0012), lambda x, y, z: np.abs(((y + 0.42) / 0.052) % 1 - .06) * .052 - .0022, below(-.072), k=.0015)
av.part('torso', (bands, LACQUER, 1.0), (rims, BRASS, 1), (upper, CORD, .8), (both(grow(upper, 0.003), between(-0.080, -0.062), k=.002), BRASS, .8), (strap, CRIMSON), (crestplate, BRASS, 1.1), (thunder, LACQUER, 1.2),
        (grow(torso, 0.004), SILK, .5), (neckline(0.056), SILK), (sash, TEAMCLOTH, 1.0), (knot, TEAMCLOTH, 1.2), (tiers(back, 0.05, 0.006), CRIMSON, .8),
        (mirror(cylinder((0.118, 0.030, 0.118), 0.013, 0.008, 'z', 0.004)), BRASS))
av.soft('sash', 'body', [[(0.03, -0.45, 0.135), (0.05, -0.55, 0.17), (0.06, -0.65, 0.19), (0.065, -0.75, 0.20)], [(-0.03, -0.45, 0.135), (-0.045, -0.54, 0.17), (-0.05, -0.62, 0.185), (-0.055, -0.70, 0.195)]],
        (union(ribbon([(0.02, -0.45, 0.14), (0.05, -0.55, 0.17), (0.065, -0.77, 0.20)], 0.026, 0.005), ribbon([(-0.02, -0.45, 0.14), (-0.045, -0.54, 0.17), (-0.055, -0.72, 0.195)], 0.024, 0.005)), TEAMCLOTH, 1.0), weight=1.4)
# 腰の草摺は短くまとめ、太ももの佩楯へつなぐ。
hips = seat(0.166, 0.124)


def tasset(a, w=0.075, h=0.150, r=0.176):
    p = turn(tiers(both(box((0, -0.520, r), (w, h / 2, 0.007), 0.006), k=.004), 0.050, 0.006, -0.445), 'x', -0.24, (0, -0.445, r - .02))
    return turn(p, 'y', -a)


tassets = union(*[tasset(a) for a in (0.62, -0.62, 1.72, -1.72, 2.6, -2.6)])
av.part('pelvis', (tassets, CORD, .9), (union(*[turn(turn(box((0, -0.596, 0.180), (0.076, 0.006, 0.010), 0.003), 'x', -0.24, (0, -0.445, 0.156)), 'y', -a) for a in (0.62, -0.62, 1.72, -1.72, 2.6, -2.6)]), BRASS, .9))

# ---- 腕。外側（+X）に大袖 ----


def sode(i):
    y = 0.200 - i * 0.052
    flare = 0.103 + i * 0.010
    curved = both(shell(cylinder((0.0, 0, 0), flare, 0.4, 'y', .01), 0.0065), lambda x, y, z: 0.022 - x, lambda x, y, z: np.abs(z) - 0.102, between(y - 0.032, y + 0.030), k=0.005)
    return curved


av.part('upperArm', *[(sode(i), CORD if i else LACQUER, .8) for i in range(5)],
        *[(both(grow(sode(i), 0.002), between(0.200 - i * 0.052 - 0.034, 0.200 - i * 0.052 - 0.025), k=.002), BRASS, .6) for i in range(5)],
        (both(grow(sode(0), 0.0025), between(0.216, 0.232), k=.002), BRASS))
arm = lower_arm(0.056, 0.038)
splint = union(*[both(grow(arm, 0.013), turn(box((0.0, 0.0, -0.06), (0.0085, 0.150, 0.06), 0.006), 'y', a), k=0.004) for a in (-.95, -.32, .32, .95)])
av.part('forearm', (splint, LACQUER, 1.1), (union(*[both(grow(arm, 0.011), between(y - .008, y + .008), k=.004) for y in (-0.150, 0.0, 0.140)]), CRIMSON, .8),
        (cut(shell(ellipsoid((0, 0.236, 0), (0.074, 0.074, 0.078)), 0.008), lambda x, y, z: z + 0.012, k=.006), LACQUER, .9))
leg = upper_leg(0.100)
apron = tiers(both(grow(leg, 0.030), lambda x, y, z: 0.030 - z - .55 * np.clip(x, 0, 1), between(-0.170, 0.140), lambda x, y, z: np.abs(x - .012) - 0.092, k=0.006), 0.062, 0.006, 0.14)
av.part('thigh', (apron, CORD, .8), (both(grow(apron, 0.0025), lambda x, y, z: np.abs(((y - .14) / .062) % 1 - .10) * .062 - .005, k=.002), BRASS, .5))
low = lower_leg(0.074, 0.048)
greave = both(grow(low, 0.014), lambda x, y, z: -0.006 - z, between(-0.215, 0.150), k=0.008)
knee = both(shell(ellipsoid((0, 0.238, 0.012), (0.086, 0.088, 0.096)), 0.010), lambda x, y, z: 0.030 - z, k=0.008)
av.part('shin', (groove(greave, lambda x, y, z: np.abs(x) - 0.030, 0.003, 0.006), LACQUER, 1.0), (both(grow(greave, 0.004), lambda x, y, z: np.abs(np.abs(y + .03) - 0.168) - 0.009, k=.003), BRASS, .8),
        (knee, LACQUER), (star((0, 0.238, 0.112), 0.030, 6, 0.014, 0.006), BRASS), (union(*[both(grow(low, 0.010), between(y - .009, y + .009), k=.004) for y in (-0.12, 0.09)]), TEAMCLOTH))

# 鎧の下の袖と袴。布の計算でしわを作る。
arm_body = joined(rig, upper_arm(.062), lower_arm(.052, .036))
leg_body = joined(rig, upper_leg(.092), lower_leg(.070, .046), 'leg', .04)
under = sleeve_cloth(rig, 'jinrai-arm', union(arm_body, torso, k=.03), grow(joined(rig, upper_arm(.066), lower_arm(.055, .040)), .010), end=.030, extra=(.08, .06), wide=.03, gravity=.35, stiff=10)
hakama = trousers(rig, 'jinrai-leg', union(hips, mirror(leg_body), k=.03),
                  union(grow(hips, .012), mirror(grow(joined(rig, upper_leg(.102), lower_leg(.082, .052), 'leg', .05), .016)), k=.06), end=.455, extra=(.10, .16), wide=.06, gravity=.5, stiff=14)
SILKY = cloth('#2b2540', .62)
av.part('arm', (under, SILKY, 1.1), step=.003, reach=.08)
av.part('leg', (hakama, SILKY, 1.1), (place(both(grow(low, .003), between(-.235, .13), k=.01), rig.shins), cloth('#17141f', .8), .8), step=.003, reach=.1)
hand(av, mat('#1d1918', 0.6, grain=LEATHER), back=LACQUER)
boot(av, mat('#141216', 0.55, grain=LEATHER), mat('#4a3b28', 0.8), BRASS, 0.075, 0.060, LACQUER)
