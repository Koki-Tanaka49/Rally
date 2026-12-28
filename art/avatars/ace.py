"""エース。逆立てた髪とスポーツグラス、ジャージの卓球選手。"""
from kit import *

avatar = av = Avatar('ace')
SKINTONE = mat('#c98d6b', 0.52, grain=SKIN)
LIP = mat('#a8604f', 0.42, grain=SKIN)
DARKHAIR = mat('#2a1a14', 0.42, grain=HAIR)
TIPS = mat('#e39a35', 0.42, grain=HAIR)
JERSEY = cloth('#e9ebee', 0.74)
NAVYCLOTH = cloth('#10141f')

skin = head_skin()
rng = np.random.default_rng(4)


def spikes(scale=1.0, seed=4):
    """前から後ろへ流れる、束のはっきりした短髪。"""
    rng = np.random.default_rng(seed)
    locks = []
    for row, (h, count, long) in enumerate([(0.075, 9, .10), (0.110, 8, .125), (0.135, 7, .145), (0.148, 5, .15)]):
        for i in range(count):
            a = (i + .5 * (row % 2)) / count * 2 * np.pi
            out = np.array([np.sin(a), 0, np.cos(a)])
            r = np.sqrt(max(0.02, 1 - ((h - .04) / .125) ** 2))
            root = np.array([0.090 * r * out[0], h, -0.014 + 0.110 * r * out[2]])
            if out[2] > .55 and h < .1:
                continue
            up = 0.55 + .35 * row / 3
            d = out * (1 - up * .75) + np.array([0, up, -0.15 - .25 * (out[2] < 0)])
            d = d / np.linalg.norm(d) + rng.normal(0, .10, 3)
            l = long * scale * rng.uniform(.85, 1.2)
            mid = root + d * l * .55 + np.array([0, .012, 0])
            tip = root + d * l + np.array([0.0, -.012, -0.03])
            locks.append(lock([root - d * .02, mid, tip], 0.026, n=6, tip=0.02))
    # 額にかかる前髪
    for x, tx, ty in ((-0.05, -0.075, 0.050), (-0.022, -0.045, 0.034), (0.008, -0.004, 0.040), (0.036, 0.040, 0.052), (0.060, 0.082, 0.056)):
        locks.append(lock([(x, 0.128, 0.060), (x * 1.1 + .004, 0.120, 0.112), ((x + tx) / 2 + .002, 0.090, 0.130), (tx, ty, 0.122)], 0.021, n=7, tip=0.02))
    return union(*locks, k=0.006)


cap = both(ellipsoid((0, 0.046, -0.020), (0.107, 0.116, 0.126)), lambda x, y, z: 0.010 - y + 0.9 * np.clip(z + 0.03, 0, 1) - 0.35 * np.clip(-z - .03, 0, 1), k=0.012)
band = both(shell(grow(union(ellipsoid((0, 0.040, -0.014), (0.1085, 0.115, 0.129)), k=.01), 0.0), 0.006), lambda x, y, z: np.abs(y - 0.066 + 0.18 * z) - 0.016, k=0.004)
lens = both(ellipsoid((0, 0.010, 0.0), (0.106, 0.050, 0.136)), cut(lambda x, y, z: 0.012 - z, ellipsoid((0, -0.032, 0.14), (0.020, 0.026, 0.05)), k=0.008), lambda x, y, z: np.abs(y - 0.010 - 0.10 * np.abs(x)) - 0.0265 + 0.05 * np.abs(x), cut(lambda x, y, z: y * 0 - 1, ellipsoid((0, 0.010, 0.0), (0.099, 0.049, 0.128)), k=0.002), k=0.006)
frame = both(ellipsoid((0, 0.010, 0.0), (0.108, 0.052, 0.138)), ahead(-0.02), lambda x, y, z: np.abs(y - 0.036 - 0.07 * np.abs(x)) - 0.0065, cut(lambda x, y, z: y * 0 - 1, ellipsoid((0, 0.010, 0.0), (0.099, 0.049, 0.128)), k=0.002), k=0.003)
brow = mirror(lock([(0.012, 0.048, 0.116), (0.040, 0.056, 0.110), (0.072, 0.048, 0.086)], 0.0075, n=5))
av.part('head', (skin, SKINTONE, 1.7), (lips, LIP, 2), (union(cap, spikes(), k=0.012), DARKHAIR, 1.25),
        (band, TEAMCLOTH), (lens, mat('#120a06', 0.06), 1.6), (frame, mat('#f2f2f2', 0.25), 1.6), (brow, DARKHAIR), step=0.0032)

# 胴。立ち襟のジャージ。前を開けて、中のシャツを見せる。
torso = bust(shoulder=0.206, chest=0.190, waist=0.140, depth=0.126, belly=0.108)
jacket = folds(grow(torso, 0.014), 0.0045, 40, 1.2, 0.5, -0.5, -0.02)
opening = lambda x, y, z: np.maximum(np.abs(x) - 0.018 - 0.34 * np.clip(y + 0.10, 0, 1), -z)
collar = both(shell(loft([[0.10, 0.108, 0.100, 0.004], [0.155, 0.088, 0.086, 0.014], [0.225, 0.092, 0.092, 0.020]], 2.1), 0.009), above(0.115), below(0.215), cut(lambda x, y, z: y * 0 - 1, opening, k=0.004), k=0.005)
zipper = both(grow(torso, 0.025), lambda x, y, z: np.abs(np.abs(x) - 0.021 - 0.34 * np.clip(y + 0.10, 0, 1)) - 0.0032, ahead(0.0), between(-0.47, 0.10), k=0.002)
yoke = lambda x, y, z: 0.020 - y + 0.50 * np.abs(np.abs(x) - 0.12)
av.part('torso',
        (cut(jacket, opening, k=0.008), JERSEY, 1.0),
        (both(cut(grow(jacket, 0.0075), opening, k=0.008), yoke, k=0.004), TEAMCLOTH, 1.0),
        (both(grow(jacket, 0.0105), lambda x, y, z: np.abs(yoke(x, y, z) - 0.014) - 0.005, cut(lambda x, y, z: y * 0 - 1, opening, k=0.008), k=0.003), NAVYCLOTH, .8),
        (folds(grow(torso, 0.002), 0.003, 50, 1, 2), NAVYCLOTH, .7),
        (neckline(0.052), SKINTONE), (collar, TEAMCLOTH, 1.2), (zipper, STEEL, .8),
        (both(grow(torso, 0.032), between(-0.505, -0.450), k=0.010), NAVYCLOTH, .8))
hips = seat(0.166, 0.122)
av.part('pelvis', (folds(grow(hips, 0.006), 0.005, 46, 1.2, 1.1), NAVYCLOTH))


def striped(body, base, wide=0.013, seed=0.0, k=1.0):
    """外側に2本の線が走る袖とすそ。"""
    side = lambda x, y, z: np.maximum(np.abs(np.abs(z - 0.002) - 0.017) - wide * .5, 0.01 - x)
    return ((body, base, k), (both(grow(body, 0.0055), side, between(-0.25, 0.25), k=0.002), TEAMCLOTH if base is not TEAMCLOTH else JERSEY, k))


sleeve_u = folds(grow(upper_arm(0.070), 0.008), 0.0065, 52, 1.6, 0.3, -0.30, -0.06)
sleeve_l = folds(grow(lower_arm(0.058, 0.041), 0.008), 0.0065, 52, 1.6, 1.3, 0.02, 0.4)
sleeve_l = folds(sleeve_l, 0.004, 80, 1.0, .3, -0.21, -0.10)
av.part('upperArm', *striped(sleeve_u, JERSEY))
av.part('forearm', *striped(cut(sleeve_l, below(-0.178), k=0.01), JERSEY),
        (both(grow(lower_arm(0.058, 0.041), 0.010), between(-0.196, -0.165), k=0.006), NAVYCLOTH), (lower_arm(0.05, 0.033), SKINTONE))
pants_u = folds(grow(upper_leg(0.098), 0.008), 0.0075, 42, 1.6, 0.3, -0.35, -0.08)
pants_l = folds(folds(grow(lower_leg(0.080, 0.056), 0.010), 0.0065, 46, 1.6, 2.1, 0.05, 0.4), 0.006, 60, 1.4, 1, -0.26, -0.10)
av.part('thigh', *striped(pants_u, NAVYCLOTH, 0.015))
av.part('shin', *striped(pants_l, NAVYCLOTH, 0.013), (both(grow(lower_leg(0.080, 0.056), 0.013), between(-0.235, -0.205), k=0.006), cloth('#1b2130')))
glove(av, SKINTONE, SKINTONE)
sneaker(av, TEAM, WHITE, WHITE, mat('#f4f4f4', 0.7, grain=CLOTH))
