"""白狐。狐面と白い長髪、三つの尾。"""
from kit import *

avatar = av = Avatar('kitsune')
PORCELAIN = mat('#efe9df', 0.16)
VERMILION = mat('#b3161a', 0.25)
SILVERHAIR = mat('#d9dce6', 0.38, grain=HAIR)
KIMONO = cloth('#ece7dc', 0.70)
INKCLOTH = cloth('#1b1a24')
FURWHITE = mat('#ece9e6', 0.80, grain=FUR)
FOXFIRE = mat((1, 1, 1), .5, glow=.26, team=1)

skin = head_skin(0.88, 0.9)
# 面。ほおから鼻先へ絞り、口もとはわずかに笑う。
mask = union(ellipsoid((0, 0.020, 0.040), (0.104, 0.112, 0.092)), ellipsoid((0, -0.040, 0.086), (0.056, 0.060, 0.078)), k=0.05)
mask = union(mask, ellipsoid((0, -0.040, 0.156), (0.024, 0.021, 0.038)), k=0.045)
mask = union(mask, mirror(ellipsoid((0.044, 0.050, 0.112), (0.034, 0.012, 0.018))), k=0.03)
slit = mirror(turn(ellipsoid((0.042, 0.020, 0.13), (0.027, 0.0090, 0.05)), 'z', 0.42, (0.042, 0.020, 0)))
mask = both(mask, lambda x, y, z: 0.030 - z + 0.12 * np.abs(y), k=0.010)
grin = lambda x, y, z: np.abs(y + 0.063 - 0.55 * np.abs(x)) - 0.0022
carved = groove(cut(mask, slit, k=0.005), lambda x, y, z: np.maximum(np.abs(y + 0.063 - 0.55 * np.abs(x)), np.maximum(np.abs(x) - 0.052, 0.05 - z)) , 0.0018, 0.005)
paint = lambda shape, h=0.0042: both(grow(mask, h), shape, ahead(0.03), k=0.002)
cheek = union(*[mirror(turn(ellipsoid((0.066, -0.020 - i * 0.021, 0.09), (0.028 - .004 * i, 0.0042, 0.08)), 'z', 0.30 - .1 * i, (0.066, -0.02 - i * .021, 0))) for i in range(3)])
liner = mirror(cut(turn(ellipsoid((0.044, 0.021, 0.12), (0.036, 0.0165, 0.06)), 'z', 0.42, (0.044, 0.021, 0)), grow(slit, 0.0012), k=0.001))
flame = union(ellipsoid((0, 0.082, 0.1), (0.0095, 0.026, 0.06)), mirror(turn(ellipsoid((0.017, 0.074, 0.1), (0.0055, 0.017, 0.06)), 'z', -0.45, (0.017, 0.074, 0))))
ear = polygon([[0.026, 0.092], [0.100, 0.066], [0.098, 0.218]], 0.013, 0.009, 'z', 0.030)
ears = mirror(turn(ear, 'y', 0.25, (0.06, 0.1, 0.03)))
inner = mirror(turn(polygon([[0.046, 0.108], [0.088, 0.092], [0.090, 0.182]], 0.0050, 0.003, 'z', 0.043), 'y', 0.25, (0.06, 0.1, 0.03)))
eyes = mirror(ellipsoid((0.042, 0.020, 0.094), (0.021, 0.013, 0.012)))
base = both(ellipsoid((0, 0.042, -0.018), (0.110, 0.120, 0.128)), lambda x, y, z: z - 0.050 - .5 * np.clip(y - .06, 0, 1), lambda x, y, z: -0.075 - y, k=0.014)
side = [mirror(lock([(0.050, 0.150, 0.030), (0.098, 0.110, 0.052), (0.116, 0.000, 0.050), (0.112, -0.120 - .03 * i, 0.055 - .02 * i), (0.100 + .01 * i, -0.215 - .05 * i, 0.075 - .03 * i)], 0.021, n=11, tip=.03)) for i in range(2)]
crown = [mirror(lock([(0.004 + .02 * i, 0.158, 0.040), (0.032 + .022 * i, 0.140, 0.088), (0.052 + .024 * i, 0.105, 0.098)], 0.018, n=7, tip=.03)) for i in range(3)]
cord = both(shell(ellipsoid((0, 0.030, -0.010), (0.119, 0.130, 0.136)), 0.006), lambda x, y, z: np.abs(y - 0.020) - 0.006, behind(0.05), k=0.003)
bow = union(ball((0, 0.075, -0.158), 0.018), mirror(torus((0.042, 0.090, -0.162), 0.024, 0.0075, 'z')), k=0.006)
bells = mirror(union(ball((0.112, -0.050, 0.070), 0.015), torus((0.112, -0.050, 0.070), 0.0145, 0.0028, 'y')))
av.part('head', (skin, mat('#e2b79b', .5, grain=SKIN), .8), (carved, PORCELAIN, 2.0), (paint(cheek), VERMILION, 1.8), (paint(liner), VERMILION, 2.0), (paint(flame), TEAM, 1.8), (paint(ellipsoid((0, -0.029, 0.19), (0.011, 0.009, 0.02)), .005), BLACK, 2),
        (ears, PORCELAIN, 1.6), (inner, VERMILION, 1.4), (eyes, FOXFIRE, 1.6), (union(base, *side, *crown, k=0.008), SILVERHAIR, 1.2), (cord, VERMILION, .9), (bow, TEAMCLOTH, 3), (bells, GOLD, 1.6), step=0.0034)
hair_axis = [[(x, 0.075, -0.125), (x * 1.6, -0.020, -0.180), (x * 2.2, -0.170, -0.190), (x * 2.5, -0.330, -0.180), (x * 2.4, -0.500, -0.170), (x * 1.9, -0.670, -0.165)] for x in (-0.036, 0.036)]
strands = []
rng = np.random.default_rng(3)
for i in range(11):
    t = (i / 10 - .5) * 2
    long = rng.uniform(.86, 1.02) * (1 - .16 * abs(t))
    strands.append(lock([(t * .030, 0.085, -0.120), (t * .064, -0.02, -0.172 - .014 * (i % 2)), (t * .088, -0.20 * long, -0.186 - .016 * (i % 2)), (t * .098, -0.42 * long, -0.178), (t * .070 + rng.normal(0, .008), -0.72 * long, -0.166)], 0.027, n=12, tip=.04))
av.soft('hair', 'head', hair_axis, (union(*strands, k=0.010), SILVERHAIR, 1.0), step=0.0048, spring=0.03, weight=1.0)

body = bust(0.190, 0.178, 0.126, 0.122, 0.098, 2.25, hip=0.156)
robe = folds(grow(body, 0.014), 0.005, 30, 1.6, .8, -.6, -.1)
over = lambda s: both(grow(body, 0.026 if s > 0 else 0.022), lambda x, y, z: np.abs((x * s) * 0.86 - (y + 0.200) * 0.36 - 0.0) - 0.022, ahead(-0.02), between(-0.33, 0.150), k=0.006)
vee = lambda x, y, z: np.maximum(np.abs(x) - 0.40 * np.clip(y + 0.075, 0, 1), -z)
obi = both(grow(body, 0.026), between(-0.420, -0.270), k=0.008)
obijime = both(grow(body, 0.036), between(-0.357, -0.335), k=0.006)
knot = union(box((0, -0.340, -0.165), (0.088, 0.070, 0.040), 0.028), mirror(turn(box((0.110, -0.300, -0.165), (0.080, 0.040, 0.020), 0.016), 'z', 0.4, (0.05, -0.32, 0))), k=0.012)
capelet = both(folds(grow(body, 0.030), 0.004, 40, 1, .2), lambda x, y, z: -0.050 - y + 0.35 * np.abs(x), below(0.115), lambda x, y, z: z - 0.055 - 0.4 * np.clip(np.abs(x) - 0.10, 0, 1), k=0.010)
av.part('torso', (cut(robe, vee, k=.006), KIMONO, .9), (grow(body, 0.004), INKCLOTH, .6), (over(1), TEAMCLOTH, 1.0), (over(-1), TEAMCLOTH, 1.0), (obi, INKCLOTH, .9), (obijime, GOLD, .9), (union(ellipsoid((0, -0.346, 0.148), (0.022, 0.022, 0.012))), VERMILION, 1.4), (knot, INKCLOTH, .9),
        (capelet, FURWHITE, .8), (neckline(0.046), mat('#050505')))
hips = seat(0.166, 0.124)
av.part('pelvis', (folds(grow(hips, 0.016), 0.006, 30, 2, 0), TEAMCLOTH, .8))
arm = upper_arm(0.066)
av.part('upperArm', (folds(grow(arm, 0.012), 0.006, 40, 1.6, 0), KIMONO, .9))
# 手首へ向けて広がる袖。口の内側は暗い裏地。
bell = loft([[-0.200, 0.126, 0.132, 0.0], [-0.06, 0.098, 0.102, 0.0], [0.10, 0.076, 0.080, 0], [0.26, 0.062, 0.064, 0]], 2.0)
flare = cut(folds(bell, 0.006, 28, 2.2, .5), loft([[-0.32, 0.128, 0.134, 0], [-0.196, 0.114, 0.120, 0.0], [-0.06, 0.082, 0.086, 0.0], [0.0, 0.03, 0.03, 0]], 2.0), k=0.005)
av.part('forearm', (flare, KIMONO, .9), (both(shell(grow(bell, 0.001), 0.007), between(-0.205, -0.165), k=.004), TEAMCLOTH, .9), (lower_arm(0.050, 0.034), INKCLOTH, .8), (both(grow(lower_arm(0.05, 0.034), 0.006), lambda x, y, z: np.abs(((y + .3) / .034) % 1 - .5) * .034 - .008, between(-.215, -.06), k=.002), VERMILION, .8))


def pleats(f, n, amp):
    return lambda x, y, z: f(x, y, z) - amp * np.abs(np.cos(np.arctan2(x, z) * n / 2)) ** 0.6


thigh = pleats(loft([[-0.27, 0.126, 0.132, 0.006], [0.0, 0.118, 0.128, 0.004], [0.24, 0.104, 0.112, 0], [0.31, 0.06, 0.06, 0]], 2.1), 14, 0.010)
shin = pleats(loft([[-0.150, 0.160, 0.166, 0.0], [0.05, 0.142, 0.148, 0.0], [0.24, 0.126, 0.132, 0], [0.33, 0.07, 0.07, 0]], 2.1), 14, 0.012)
hollow = loft([[-0.30, 0.150, 0.156, 0], [-0.146, 0.144, 0.150, 0], [0.04, 0.10, 0.10, 0]], 2.0)
av.part('thigh', (thigh, TEAMCLOTH, .9), step=0.0045)
av.part('shin', (cut(shin, hollow, k=0.004), TEAMCLOTH, .9), (both(shell(loft([[-0.150, 0.170, 0.176, 0], [-0.11, 0.166, 0.172, 0]], 2.05), 0.005), between(-0.150, -0.128), k=.002), GOLD, .5), (lower_leg(0.066, 0.046), KIMONO, .8), step=0.0045)
glove(av, INKCLOTH, INKCLOTH)
boot(av, mat('#ece7dc', .6, grain=CLOTH), mat('#1a1012', .25), VERMILION, 0.050, 0.056)

chains, tufts, tips = [], [], []
for s, spread, lift in ((-1, .30, .06), (1, .30, .06), (0, 0, .26)):
    p = [(s * .03, -0.480, -0.110), (s * .10, -0.520 + lift * .3, -0.250), (s * (.10 + spread * .5), -0.480 + lift, -0.400), (s * (.12 + spread * .8), -0.340 + lift * 1.6, -0.500), (s * (.12 + spread), -0.170 + lift * 1.9, -0.530), (s * (.12 + spread * .9), -0.020 + lift * 2.0, -0.490)]
    chains.append(p)
    q = curve(p, 12)
    r = np.interp(np.linspace(0, 1, 12), [0, .15, .55, .82, 1], [.018, .036, .070, .052, .004])
    f = path(q, list(r), k=.03)
    f = (lambda f: lambda x, y, z: f(x, y, z) - 0.007 * np.sin(x * 95 + y * 40) * np.sin(z * 90 - y * 60))(f)
    tufts.append(f)
    tips.append((q[9], q[11]))
tail = union(*tufts)
fire = union(*[capsule(a, b, .095, .08) for a, b in tips])
av.soft('tails', 'body', chains, (both(tail, lambda x, y, z: -fire(x, y, z), k=.004), FURWHITE, .8), (both(tail, fire, k=.004), FOXFIRE, .9), step=0.0055, spring=0.10, weight=0.15)
