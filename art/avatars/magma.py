"""マグマ。割れた岩の下で溶岩が脈打つ巨人。"""
from kit import *

avatar = av = Avatar('magma')
BASALT = mat('#3b3431', 0.88, grain=ROCK)
DARKROCK = mat('#221e1e', 0.85, grain=ROCK)
SHARD = mat((1, 1, 1), 0.12, glow=.16, team=1)
IRON = mat('#4a4340', .5, 1.0, grain=HAMMERED)


def heat(v):
    """奥ほど白熱し、表に近いところは赤く冷める。"""
    n = np.sin(v[:, 0] * 31 + v[:, 1] * 17) * np.sin(v[:, 2] * 27 - v[:, 1] * 23) * .5 + .5
    return np.stack([np.full(len(v), .80), .055 + .13 * n, .004 + .008 * n], 1)


LAVA = (heat, .6, 0, .55, 0, PLAIN)


def rocks(f, seed, count, lo, hi, gap=.0030, rise=.012, skin=.012):
    """ボロノイの境目で岩を割り、かけらごとに高さを変える。"""
    rng = np.random.default_rng(seed)
    pts = (rng.uniform(0, 1, (count, 3)) * (np.array(hi) - lo) + lo).astype(F)
    lift = rng.uniform(-.4, 1, count).astype(F)
    tilt = rng.normal(0, .35, (count, 3)).astype(F)

    def g(x, y, z):
        x, y, z = np.broadcast_arrays(x, y, z)
        one = np.full(x.shape, 9, F)
        two = one.copy()
        high = np.zeros(x.shape, F)
        for p, l, t in zip(pts, lift, tilt):
            d = length(x - p[0], y - p[1], z - p[2])
            near = d < one
            two = np.where(near, one, np.minimum(two, d))
            high = np.where(near, l * rise + t[0] * (x - p[0]) + t[1] * (y - p[1]) + t[2] * (z - p[2]), high)
            one = np.where(near, d, one)
        edge = (two - one) / 2
        return smax(f(x, y, z) - skin - np.clip(high, -.006, .022), gap - edge, .005)
    return g


def stone(name, f, seed, count, lo, hi, *extra, **k):
    av.part(name, (rocks(f, seed, count, lo, hi, **k), BASALT, .62), (f, LAVA, .3), *extra, step=.0046, reach=.05)


def crystal(base, tip, r):
    """六角の結晶。"""
    a, b = np.array(base, F), np.array(tip, F)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0])
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    l = np.linalg.norm(b - a)

    def f(x, y, z):
        q = [x - a[0], y - a[1], z - a[2]]
        dot = lambda v: q[0] * v[0] + q[1] * v[1] + q[2] * v[2]
        t, p, s = dot(d), dot(u), dot(w)
        side = np.max(np.broadcast_arrays(*[p * np.cos(i * np.pi / 3) + s * np.sin(i * np.pi / 3) for i in range(6)]), 0)
        return np.maximum(np.maximum(side - r, side + (t - l) * (r / (l * .38)) * .9), -t) * .85
    return f


head = union(ellipsoid((0, -0.010, 0.0), (0.118, 0.128, 0.122)), box((0, -0.080, 0.050), (0.090, 0.050, 0.075), 0.030), k=.05)
brow = union(turn(box((0.052, 0.034, 0.112), (0.066, 0.020, 0.030), 0.014), 'z', .26, (0.052, .034, 0)), k=.01)
brow = mirror(brow)
eyes = mirror(turn(ellipsoid((0.050, 0.004, 0.124), (0.030, 0.0125, 0.024)), 'z', .28, (0.050, 0, 0)))
jaw = both(box((0, -0.105, 0.078), (0.084, 0.036, 0.062), 0.016), k=.004)
fang = mirror(union(capsule((0.050, -0.090, 0.138), (0.054, -0.044, 0.146), .013, .003), capsule((0.020, -0.086, 0.142), (0.021, -0.062, 0.148), .009, .002)))
horn = union(*[crystal(b, t, r) for b, t, r in (((.0, .08, -.02), (0, .275, -.075), .036), ((.052, .072, -.02), (.110, .235, -.065), .030), ((-.052, .072, -.02), (-.110, .220, -.065), .030), ((.030, .05, -.09), (.060, .200, -.185), .026), ((-.030, .05, -.09), (-.060, .190, -.185), .026))])
av.part('head', (cut(rocks(head, 5, 34, (-.14, -.16, -.14), (.14, .15, .14), gap=.0018, rise=.006, skin=.008), grow(eyes, .006), k=.004), BASALT, 1.3), (head, LAVA, .6), (brow, DARKROCK, 1.5), (eyes, mat((1, .62, .16), .4, glow=1), 1.6), (jaw, DARKROCK, 1.4), (fang, mat('#c9b9a0', .5, grain=ROCK), 1.6), (horn, SHARD, 1.2), step=.0042, reach=.05)
body = union(loft([[-0.50, 0.150, 0.130, 0], [-0.40, 0.150, 0.128, 0.004], [-0.26, 0.176, 0.146, 0.006], [-0.10, 0.232, 0.176, 0.006], [0.03, 0.246, 0.178, -0.008], [0.12, 0.190, 0.150, -0.020], [0.20, 0.10, 0.10, 0.0]], 2.3), mirror(ellipsoid((0.105, -0.045, 0.118), (0.108, 0.088, 0.070))), k=.05)
hump = union(crystal((.09, .06, -.13), (.20, .27, -.24), .046), crystal((-.09, .06, -.13), (-.19, .25, -.25), .046), crystal((0, .05, -.15), (0, .20, -.32), .040), crystal((.15, -.05, -.13), (.28, .06, -.27), .032), crystal((-.15, -.05, -.13), (-.28, .05, -.27), .032))
core = union(ball((0, -.052, .204), .044), k=.01)
ring = union(torus((0, -.052, .212), .054, .013, 'z'), k=.01)
stone('torso', body, 11, 74, (-.27, -.52, -.2), (.27, .2, .2), (hump, SHARD, .9), (core, LAMP, 1.2), (ring, IRON, 1.2))
hips = seat(.186, .146)
belt = both(grow(hips, .030), between(-.462, -.412), k=.010)
stone('pelvis', hips, 7, 26, (-.2, -.63, -.16), (.2, -.38, .16), (belt, IRON, 1.0), (box((0, -.437, .172), (.046, .040, .018), .008), TEAM, 1.2))
arm = upper_arm(.092)
boulder = union(ellipsoid((.022, .195, 0), (.150, .128, .142)), arm, k=.03)
stone('upperArm', boulder, 3, 40, (-.14, -.25, -.15), (.18, .32, .15), (union(crystal((.09, .27, 0), (.17, .42, -.02), .032), crystal((.12, .23, .06), (.24, .32, .07), .024), crystal((.12, .23, -.06), (.23, .33, -.09), .026)), SHARD, 1.0))
fore = union(lower_arm(.092, .070), ellipsoid((0, .02, 0), (.108, .150, .112)), k=.03)
stone('forearm', fore, 9, 34, (-.12, -.24, -.12), (.12, .28, .12), (both(grow(fore, .026), between(-.150, -.108), k=.008), IRON, .9), (both(grow(fore, .034), between(-.137, -.121), k=.004), LAMP, .8))
stone('thigh', upper_leg(.128), 21, 34, (-.15, -.3, -.15), (.15, .3, .16))
stone('shin', union(lower_leg(.108, .088), ellipsoid((0, .21, .05), (.09, .09, .08)), k=.03), 23, 32, (-.13, -.27, -.14), (.13, .31, .14), (both(grow(lower_leg(.108, .088), .030), between(-.150, -.108), k=.008), IRON, .8))
outline = lambda x, y, z: (length(np.abs(x) / .112, (z - .058) / .182) - 1) * .11
foot = union(both(outline, lambda x, y, z: y - (.036 - .30 * np.clip(z, 0, .2)), above(-.098), k=.04), k=.01)
stone('shoe', foot, 31, 18, (-.12, -.11, -.13), (.12, .06, .25))
glove(av, BASALT, DARKROCK, None, big=1.22)
