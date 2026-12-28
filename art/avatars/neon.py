"""ネオン。発光ゴーグルとヘッドホンの、夜の街のストリートプレイヤー。"""
from kit import *

avatar = av = Avatar('neon')
SKINTONE = mat('#dda98a', 0.50, grain=SKIN)
LIP = mat('#c04a63', 0.35, grain=SKIN)
PINK = mat('#e8348f', 0.40, grain=HAIR)
CYAN = mat('#18c7d8', 0.40, grain=HAIR)
HOODIE = cloth('#1c1d26', 0.86)
LIME = cloth('#c9f31d', 0.75)
LIMEGLOW = mat('#c9f31d', .4, glow=.75)
VINYL = mat('#111218', 0.16)
PINKGLOW = mat('#ff3aa0', .4, glow=.9)

skin = head_skin(0.90, 0.9)
base = both(union(ellipsoid((0, 0.044, -0.018), (0.112, 0.120, 0.130)), k=.01), lambda x, y, z: 0.026 - y + 1.05 * np.clip(z + 0.045, 0, 1) - 0.55 * np.clip(-z - .04, 0, 1), k=0.014)
bangs = []
for x0, x1, y1, z1 in ((-0.070, -0.100, -0.045, 0.070), (-0.052, -0.074, 0.030, 0.108), (-0.026, -0.040, 0.038, 0.128), (0.002, -0.004, 0.030, 0.136), (0.028, 0.034, 0.038, 0.130), (0.052, 0.072, 0.028, 0.110), (0.070, 0.100, -0.050, 0.070)):
    bangs.append(lock([(x0 * .5, 0.158, 0.020), (x0, 0.140, 0.088), ((x0 + x1) / 2 * 1.05, 0.088, z1 + 0.010), (x1, y1, z1)], 0.0215, n=9, tip=0.03))
hair = union(base, *bangs, k=0.007)
buns = mirror(union(ball((0.110, 0.118, -0.060), 0.036), torus((0.110, 0.118, -0.060), 0.030, 0.010, 'x'), k=0.01))
goggles = both(ellipsoid((0, 0.012, 0.004), (0.114, 0.056, 0.142)), ahead(0.022), lambda x, y, z: np.abs(y - 0.012) - 0.036 + 0.10 * np.clip(np.abs(x) - .06, 0, 1), k=0.010)
rimgog = both(ellipsoid((0, 0.012, 0.002), (0.117, 0.062, 0.142)), ahead(0.016), lambda x, y, z: np.abs(np.abs(y - 0.012) - 0.040 + 0.10 * np.clip(np.abs(x) - .06, 0, 1)) - 0.0055, k=0.004)
strap = both(shell(ellipsoid((0, 0.030, -0.014), (0.115, 0.125, 0.134)), 0.007), lambda x, y, z: np.abs(y - 0.014) - 0.014, behind(0.04), k=0.004)
arch = both(shell(ellipsoid((0, 0.020, -0.012), (0.126, 0.150, 0.5)), 0.012), lambda x, y, z: np.abs(z + 0.012) - 0.016, above(0.0), k=0.006)
cup = mirror(cylinder((0.130, -0.004, -0.012), 0.050, 0.024, 'x', 0.012))
ring = mirror(torus((0.155, -0.004, -0.012), 0.036, 0.0048, 'x'))
fin = mirror(turn(polygon([[-0.040, 0.0], [0.034, 0.0], [0.050, 0.120], [0.012, 0.078]], 0.010, 0.005, 'x', 0.108), 'z', -0.16, (0.108, 0.09, 0)))
fin = move(fin, (0, 0.118, -0.012))
swapped = lambda f: (lambda x, y, z: f(x, y, z))
finglow = both(grow(fin, 0.003), lambda x, y, z: np.abs(y - 0.158 - 0.5 * (z + .01)) - 0.0055, k=0.002)
av.part('head', (skin, SKINTONE, 1.6), (lips, LIP, 2), (hair, PINK, 1.3), (buns, VINYL, 1.2), (rimgog, VINYL, 1.6), (strap, LIME, .9), (arch, VINYL, 1.2), (cup, VINYL, 1.2), (ring, LAMP, 1.3), (fin, VINYL, 1.3), (finglow, PINKGLOW, 1.2),
        (mirror(ball((0.099, -0.045, -0.004), 0.0062)), GOLD, 2), step=0.0034)
av.part('visor', (goggles, mat('#000000', .05), 1.4), step=0.0034)


def tail(s, n=5):
    rng = np.random.default_rng(7)
    axis = [(s * 0.128, 0.122, -0.070), (s * 0.196, 0.110, -0.110), (s * 0.222, 0.000, -0.130), (s * 0.214, -0.130, -0.128), (s * 0.196, -0.270, -0.118), (s * 0.178, -0.400, -0.100)]
    locks = []
    for i in range(n):
        a = i / n * 2 * np.pi
        r = 0.026
        end = rng.uniform(.82, 1.0)
        pts = [np.array(p) + np.array([np.cos(a), 0, np.sin(a)]) * r * w for p, w in zip(axis, (.2, 1, 1.25, 1.1, .8, .2))]
        pts[-1] = pts[-2] + (pts[-1] - pts[-2]) * end
        locks.append(lock(pts, 0.031, n=13, tip=0.04))
    return axis, union(*locks, k=0.012)


axis_l, left = tail(1)
axis_r, right = tail(-1)
tails = union(left, right)
split = lambda x, y, z: y + 0.150 + 0.018 * np.sin(x * 140 + z * 90)
av.soft('twintail', 'head', [axis_l, axis_r], (both(tails, lambda x, y, z: -split(x, y, z), k=0.001), PINK, 1.0), (both(tails, split, k=0.001), CYAN, 1.0), step=0.0045, spring=0.05, weight=0.9)

# 大きめのパーカー
body = bust(0.200, 0.186, 0.170, 0.132, 0.132, 2.25, hip=0.180)
hood = union(shell(ellipsoid((0, 0.150, -0.085), (0.128, 0.080, 0.092)), 0.022), k=.01)
hood = both(hood, lambda x, y, z: y - 0.185 - 0.5 * (z + 0.1), k=0.016)
collarh = both(shell(loft([[0.08, 0.124, 0.112, 0.0], [0.200, 0.094, 0.094, 0.022]], 2.0), 0.018), between(0.10, 0.185), lambda x, y, z: -0.028 + z - np.abs(x) * 1.6, k=0.01)
loose = folds(folds(grow(body, 0.020), 0.008, 26, 1.8, 0.3, -0.6, -0.12), 0.004, 60, 1, 1, -.5, .1)
pocket = both(grow(body, 0.036), lambda x, y, z: np.abs(x) - 0.130 + 0.45 * np.clip(y + 0.32, 0, 1), between(-0.430, -0.240), ahead(0.03), k=0.010)
hem = tiers(both(grow(body, 0.018), between(-0.520, -0.470), k=0.010), 9, 0)
stripe = both(grow(body, 0.0335), lambda x, y, z: np.abs(y + 0.105 - 0.42 * x) - 0.017, k=0.005)
thin = both(grow(body, 0.0345), lambda x, y, z: np.abs(y + 0.150 - 0.42 * x) - 0.0055, k=0.003)
cords = mirror(path(curve([(0.040, 0.130, 0.108), (0.048, 0.060, 0.146), (0.046, -0.030, 0.162)], 7), 0.0048))
av.part('torso', (loose, HOODIE, .9), (hood, HOODIE, .9), (collarh, HOODIE, .9), (pocket, HOODIE, .9), (hem, HOODIE), (stripe, TEAM, .9), (thin, LAMP, .9), (cords, LIME, 1.2), (mirror(cylinder((0.046, -0.042, 0.163), 0.0062, 0.014, 'y', 0.003)), STEEL, 1.4), (neckline(0.046), SKINTONE), step=0.0045)
hips = seat(0.162, 0.122)
shorts = folds(grow(hips, 0.012), 0.005, 40, 1.4, 1)
av.part('pelvis', (shorts, HOODIE, .9), (both(grow(hips, 0.024), between(-0.470, -0.436), k=0.008), LIME, .8), (box((0.110, -0.485, 0.130), (0.030, 0.040, 0.020), 0.008), VINYL))
up = folds(grow(upper_arm(0.076), 0.014), 0.009, 40, 2.0, 0.4)
low = folds(grow(lower_arm(0.074, 0.056), 0.014), 0.009, 42, 2.0, 1.2)
band = lambda f, y, h: both(grow(f, 0.020), between(y - h, y + h), k=0.006)
av.part('upperArm', (up, HOODIE, .9), (band(upper_arm(0.076), -0.02, 0.020), TEAM, .9), (band(upper_arm(0.076), -0.060, 0.006), LAMP, .9))
av.part('forearm', (low, HOODIE, .9), (both(grow(lower_arm(0.074, 0.050), 0.006), between(-0.215, -0.165), k=0.008), LIME, .9), (lower_arm(0.045, 0.030), SKINTONE, .8))
leg = upper_leg(0.088)
leggings = mat('#14151c', 0.42, grain=CLOTH)
av.part('thigh', (leg, leggings, .9), (both(folds(grow(leg, 0.022), 0.005, 40, 1.4, 1), above(0.060), k=0.010), HOODIE, .9), (both(grow(leg, 0.030), between(0.056, 0.074), k=0.006), LIME, .8),
        (both(grow(leg, 0.0055), lambda x, y, z: np.abs(z) - 0.0065, lambda x, y, z: 0.02 - x, between(-0.21, 0.04), k=0.002), LIMEGLOW, 1.0))
sh = lower_leg(0.070, 0.044)
av.part('shin', (sh, leggings, .9), (both(grow(sh, 0.0055), lambda x, y, z: np.abs(z + .01) - 0.0065, lambda x, y, z: 0.02 - x, between(-0.10, 0.21), k=0.002), LIMEGLOW, 1.0),
        (folds(folds(both(grow(sh, 0.016), between(-0.250, -0.110), k=0.012), 0.007, 95, .5, 0), 0, 1), cloth('#e8e8ea'), .9), (both(grow(sh, 0.020), between(-0.136, -0.122), k=0.005), PINK, .7))
sneaker(av, mat('#efeff2', 0.32), VINYL, TEAM, LIME, high=0.070, chunky=2.0)
glove(av, mat('#15161c', .5, grain=LEATHER), SKINTONE)
