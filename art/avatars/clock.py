"""クロック卿。文字盤の顔と山高のシルクハット、燕尾服の時計紳士。"""
from kit import *

avatar = av = Avatar('clock')
VELVET = cloth('#33183f', 0.70)
SATIN = mat('#0e0c12', 0.33, grain=LEATHER)
IVORY = cloth('#e9e2d2', 0.66)
BRASS = mat((0.86, 0.52, 0.20), 0.24, 1.0)
COPPER = mat((0.80, 0.34, 0.18), 0.30, 1.0)
FELT = cloth('#17121c', 0.75)


def gear(c, r, teeth, half, axis='z', hole=.3):
    pts = []
    for i in range(teeth):
        for q, t in ((.84, .0), (.84, .22), (1, .32), (1, .68), (.84, .78)):
            a = (i + t) / teeth * 2 * np.pi
            pts.append([c[0] + r * q * np.sin(a), c[1] + r * q * np.cos(a)])
    f = polygon(pts, half, .002, axis, c[2])
    holes = [cylinder((c[0] + r * .52 * np.sin(a), c[1] + r * .52 * np.cos(a), c[2]) if axis == 'z' else (c[2], c[0] + r * .52 * np.sin(a), c[1] + r * .52 * np.cos(a)), r * .16, half * 2, axis, .001) for a in np.arange(5) * 2 * np.pi / 5]
    return cut(f, *holes, k=.002)


case = cylinder((0, 0.020, 0.0), 0.168, 0.072, 'z', 0.030)
bezel = union(torus((0, 0.020, 0.070), 0.158, 0.017, 'z'), torus((0, 0.020, 0.086), 0.146, 0.006, 'z'), k=.004)
studs = union(*[ball((0.158 * np.sin(a), 0.020 + 0.158 * np.cos(a), 0.087), 0.0055) for a in np.arange(12) * np.pi / 6])
back = union(torus((0, 0.020, -0.070), 0.120, 0.009, 'z'), gear((0, 0.020, -0.080), 0.085, 16, .008), k=.002)
glasscut = cylinder((0, 0.020, 0.072), 0.1465, 0.008, 'z', 0.004)
crownwheel = mirror(union(cylinder((0.176, 0.020, 0), 0.026, 0.016, 'x', .004), cylinder((0.194, 0.020, 0), 0.034, 0.010, 'x', .004)))
crownwheel = (lambda f: lambda x, y, z: f(x, y, z) + .0016 * np.cos(np.arctan2(y - .02, z) * 18))(crownwheel)
moustache = mirror(lock([(0.004, -0.050, 0.094), (0.036, -0.066, 0.100), (0.080, -0.060, 0.098), (0.108, -0.030, 0.092), (0.100, -0.012, 0.090)], 0.0125, n=12, tip=.05))
hat = turn(union(loft([[0.150, 0.118, 0.126, 0], [0.200, 0.112, 0.120, 0], [0.32, 0.114, 0.122, 0], [0.420, 0.132, 0.140, 0]], 2.0), k=.01), 'z', -0.10, (0, .16, 0))
brimshape = turn(lambda x, y, z: length(np.maximum(length(x / .205, z / .220) - 1, 0) * .2, np.maximum(np.abs(y - .165 - .9 * np.clip(np.abs(x) - .10, 0, 1) ** 1.35) - .004, 0)) - .005, 'z', -0.10, (0, .16, 0))
hatband = turn(both(loft([[0.150, 0.127, 0.135, 0], [0.225, 0.121, 0.129, 0]], 2.0), between(.166, .218), k=.004), 'z', -.10, (0, .16, 0))
g1 = turn(turn(gear((0.050, 0.225, 0.132), 0.046, 12, .007), 'y', .38, (0, 0, 0)), 'z', -.10, (0, .16, 0))
g2 = turn(turn(gear((0.112, 0.262, 0.128), 0.030, 9, .007), 'y', .55, (0, 0, 0)), 'z', -.10, (0, .16, 0))
feather = turn(ribbon([(-0.105, 0.20, 0.060), (-0.150, 0.31, 0.030), (-0.160, 0.42, -0.030), (-0.130, 0.49, -0.100)], .032, .003, up=(1, 0, .5), n=10, taper=([0, .3, .8, 1], [.3, 1, .8, .1])), 'z', -.10, (0, .16, 0))
av.part('head', (cut(case, glasscut, k=.002), BRASS, 1.2), (bezel, BRASS, 1.4), (studs, COPPER, 1.4), (back, COPPER, 2.6), (crownwheel, BRASS, 2.6), (moustache, mat('#120b08', .3, grain=HAIR), 1.6),
        (hat, FELT, 1.0), (brimshape, FELT, 1.2), (hatband, TEAMCLOTH, 1.0), (g1, BRASS, 5), (g2, COPPER, 5), (feather, TEAMCLOTH, 2.2),
        (union(capsule((0, -0.150, 0), (0, -0.215, -0.02), .030, .038), torus((0, -.160, 0), .034, .010, 'y'), torus((0, -.186, -.01), .037, .010, 'y')), DARKSTEEL), step=0.0036)
av.part('visor', (cylinder((0, 0.020, 0.074), 0.1462, 0.0050, 'z', 0.0025), mat('#000000', .05), 1.4))

body = bust(0.192, 0.180, 0.134, 0.120, 0.104, 2.3)
coat = folds(grow(body, 0.016), 0.0025, 40, 1.4, .8, -.6, -.2)
vee = lambda x, y, z: np.maximum(np.abs(x) - 0.024 - 0.42 * np.clip(y + 0.190, 0, 1), -z)
cutaway = lambda x, y, z: np.maximum(-0.265 - y + 1.1 * np.abs(x) * 0, -z - 0.02)
vest = both(grow(body, 0.008), above(-0.47), k=.01)
quilt = lambda x, y, z: vest(x, y, z) - .0025 * np.abs(np.sin((x + y) * 70) * np.sin((x - y) * 70)) ** .5
lapel = both(grow(body, 0.026), lambda x, y, z: np.abs(vee(x, y, z) - .026 - .10 * np.clip(y + .10, 0, .1)) - .026 - .1 * np.clip(y + .10, 0, .10), above(-0.205), below(.130), ahead(.0), k=.006)
buttons = mirror(union(*[ellipsoid((0.030 + .012 * i, -0.225 - .062 * (2 - i) + .02, 0.128), (.012, .012, .010)) for i in range(3)]))
shirt = both(grow(body, .012), lambda x, y, z: np.abs(x) - .30 * np.clip(y + .125, 0, 1), ahead(0), k=.005)
cravat = tiers(union(ellipsoid((0, .125, .100), (.052, .040, .040)), ellipsoid((0, .060, .128), (.046, .060, .026)), k=.02), .036, .005)
stand = both(shell(loft([[.10, .100, .096, .004], [.215, .080, .082, .020]], 2.0), .012), above(.11), below(.225), lambda x, y, z: z - .055 - .3 * np.abs(x), k=.006)
chain = union(*[torus((x, y, z), .0085, .0024, 'z' if i % 2 else 'y') for i, (x, y, z) in enumerate(curve([(0.020, -0.255, 0.128), (0.060, -0.300, 0.130), (0.105, -0.285, 0.110)], 11))])
epaul = mirror(union(turn(ellipsoid((.205, .098, 0), (.080, .020, .076)), 'z', .35, (.205, .098, 0))))
fringe = mirror(union(*[capsule((.205 + .078 * np.cos(a), .070 - .01, .074 * np.sin(a)), (.212 + .080 * np.cos(a), .020, .078 * np.sin(a)), .0075) for a in np.linspace(-1.5, 1.5, 13)]))
shouldergear = turn(gear((0, 0, .117), .062, 14, .007, 'y'), 'z', .0)
av.part('torso', (cut(coat, vee, cutaway, k=.006), VELVET, .9), (quilt, TEAMCLOTH, .9), (lapel, SATIN, 1.0), (buttons, BRASS, 1.6), (shirt, IVORY, .9), (cravat, IVORY, 1.2), (ellipsoid((0, .098, .146), (.013, .016, .010)), LAMP, 1.6), (stand, VELVET, 1.0), (chain, BRASS, 1.0), (epaul, BRASS, 1.0), (fringe, BRASS, .8),
        (both(grow(body, .021), lambda x, y, z: np.abs(vee(x, y, z) - .004) - .003, above(-.265), below(-.19), k=.002), BRASS, .7), step=.0042)
hips = seat(.156, .114)
TROUSER = cloth('#22202a')
av.part('pelvis', (grow(hips, .006), TROUSER))
# 燕尾。左右に分かれて膝裏まで下がる。
tails, cols = [], []
for s in (-1, 1):
    pts = [(s * .080, -.300, -.120), (s * .092, -.440, -.158), (s * .098, -.580, -.182), (s * .098, -.720, -.196), (s * .090, -.860, -.206), (s * .080, -.990, -.210)]
    cols.append(pts)
    tails.append(ribbon(pts, .088, .0062, up=(s * .55, 0, -1), n=12, taper=([0, .3, .75, 1], [.95, 1, .78, .25])))
coattail = union(*tails)
av.soft('tails', 'body', cols, (coattail, VELVET, 1.0), (both(grow(coattail, .006), between(-.955, -.935), k=.002), BRASS, .7), (mirror(ellipsoid((.082, -.345, -.152), (.014, .014, .010))), BRASS, 1.4), step=.0045, spring=.05, weight=1.1)
sl, fl = upper_arm(.064), lower_arm(.055, .040)
av.part('upperArm', (folds(grow(sl, .010), .0045, 46, 1.4, 0), VELVET, .9))
av.part('forearm', (folds(grow(fl, .010), .003, 46, 1.4, 1, 0, .4), VELVET, .9), (both(grow(fl, .022), between(-.170, -.080), k=.006), SATIN, 1.0), (both(grow(fl, .026), between(-.092, -.078), k=.003), BRASS, .8), (both(grow(fl, .015), between(-.200, -.160), k=.004), IVORY, .9),
        (union(*[ellipsoid((.066, -.150 + i * .024, 0), (.008, .008, .008)) for i in range(3)]), BRASS, 1.4))
stripe = lambda f: both(grow(f, .0055), lambda x, y, z: np.abs(z) - .009, lambda x, y, z: .02 - x, between(-.25, .25), k=.002)
tl, sh = folds(grow(upper_leg(.088), .006), .004, 40, 1.4, 0, -.4, -.08), folds(grow(lower_leg(.070, .054), .008), .004, 40, 1.4, 1)
av.part('thigh', (tl, TROUSER, .9), (stripe(tl), SATIN, .8))
av.part('shin', (sh, TROUSER, .9), (stripe(sh), SATIN, .8))
glove(av, IVORY, IVORY)
boot(av, mat('#0b090c', .12), mat('#3b2413', .5), None, .05, .054, None)
