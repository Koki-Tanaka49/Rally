"""龍牙。翡翠のうろこ、黄金の角、長い尾を持つ龍人の武闘家。"""
from kit import *

avatar = av = Avatar('ryuga')
JADE = mat('#0f7a5c', 0.34, grain=SCALES)
DEEP = mat('#0a4a45', 0.36, grain=SCALES)
BELLY = mat('#d8b46a', 0.42)
HORN = mat((0.92, 0.60, 0.24), 0.26, 1.0)
IVORY = mat('#e9dcc0', 0.35)
MANE = mat((1, 1, 1), .45, team=1, grain=HAIR)
WRAP = cloth('#ded3bd', .85)
PANTS = cloth('#1c1a22')
EYE = mat('#ffc531', .3, glow=1)

skull = union(ellipsoid((0, .050, -.030), (.112, .098, .128)), ellipsoid((0, .020, .070), (.082, .062, .090)), k=.05)
snout = union(ellipsoid((0, .000, .150), (.058, .038, .090)), ellipsoid((0, .010, .215), (.044, .030, .034)), k=.035)
upper = union(skull, snout, k=.05)
upper = union(upper, mirror(turn(ellipsoid((.056, .074, .070), (.034, .018, .064)), 'y', -.25, (.056, .074, .07))), k=.022)
upper = cut(upper, mirror(ellipsoid((.062, .046, .098), (.022, .015, .026))), k=.012)
upper = cut(upper, mirror(ellipsoid((.020, .024, .246), (.008, .006, .010))), k=.005)
upper = union(upper, mirror(ellipsoid((.022, .032, .232), (.014, .010, .016))), k=.010)
jaw = union(ellipsoid((0, -.052, .110), (.048, .018, .105)), ellipsoid((0, -.052, .010), (.080, .040, .070)), k=.03)
mouth = both(ellipsoid((0, -.030, .130), (.046, .014, .100)), k=.002)
teeth = union(*[mirror(union(capsule((.050 - .0042 * i, -.018, .100 + .0245 * i), (.049 - .0042 * i, -.040, .103 + .0245 * i), .0058, .0008), capsule((.043 - .003 * i, -.042, .108 + .023 * i), (.043 - .003 * i, -.024, .110 + .023 * i), .0050, .0008))) for i in range(5)], mirror(capsule((.028, -.016, .222), (.030, -.050, .228), .0078, .001)))
eye = mirror(ellipsoid((.064, .046, .092), (.0165, .0125, .018)))
pupil = mirror(ellipsoid((.0775, .046, .101), (.0035, .0125, .0040)))
horns = mirror(path(curve([(.058, .115, -.030), (.092, .185, -.100), (.112, .235, -.200), (.128, .330, -.270), (.120, .400, -.270)], 14), list(np.linspace(.027, .003, 14)), k=.006))
horns = (lambda f: lambda x, y, z: f(x, y, z) + .0024 * np.sin(z * 210 - y * 160) * np.clip((.36 - y) * 9, 0, 1))(horns)
prong = mirror(path(curve([(.104, .215, -.160), (.150, .262, -.150), (.172, .325, -.165)], 7), list(np.linspace(.014, .002, 7)), k=.004))
small = mirror(path(curve([(.100, .030, -.060), (.150, .040, -.110), (.184, .078, -.170)], 7), list(np.linspace(.018, .002, 7)), k=.004))
fins = mirror(turn(polygon([[-.030, -.060], [-.040, .040], [-.170, .100], [-.130, .036], [-.180, .010], [-.125, -.022], [-.150, -.075]], .0045, .003, 'x', .108), 'y', -.40, (.108, 0, -.03)))
whisker = mirror(path(curve([(.040, .004, .205), (.090, -.010, .235), (.135, -.075, .225), (.160, -.165, .180), (.200, -.215, .160)], 14), list(np.linspace(.0072, .0014, 14))))
beard = union(*[lock([(x, -.060, .080 - abs(x)), (x * 1.3, -.115, .085 - abs(x)), (x * 1.2, -.180 + abs(x), .050)], .017, n=7, tip=.03) for x in (-.040, -.014, .014, .040)], k=.005)
rng = np.random.default_rng(2)
crest = union(*[lock([(x * .6, .140 - .02 * i, .030 - .050 * i), (x * 1.2, .190 - .022 * i, -.040 - .055 * i), (x * 1.9, .175 - .05 * i, -.140 - .050 * i)], .024, n=7, tip=.02) for i in range(4) for x in (-.045, 0, .045)], k=.006)
gullet = path([(0, -.03, -.06), (0, -.14, -.05), (0, -.24, -.045)], [.080, .078, .092], k=.03)
av.part('head', (union(upper, k=.01), JADE, 1.7), (jaw, DEEP, 1.4), (mouth, mat('#5a1013', .3), 1.0), (teeth, IVORY, 1.5), (eye, EYE, 1.8), (pupil, BLACK, 2), (horns, HORN, 2.2), (prong, HORN, 2), (small, HORN, 1.4), (fins, TEAM, 1.0), (whisker, HORN, 2.4), (beard, MANE, 1.1), (crest, MANE, 1.1), (gullet, JADE, .9),
        (both(grow(gullet, .010), lambda x, y, z: .030 - z - .0 * y, lambda x, y, z: np.abs(((y + .3) / .034) % 1 - .5) * .034 - .0145, k=.004), BELLY, 1.0), step=.0038)
mane = [lock([(t * .05, .060, -.130), (t * .085, -.060, -.200), (t * .10, -.200, -.225), (t * .075, -.360 + .05 * abs(t), -.215)], .030, n=10, tip=.03) for t in np.linspace(-1, 1, 7)]
av.soft('mane', 'head', [[(0, .060, -.130), (0, -.060, -.200), (0, -.200, -.225), (0, -.360, -.215)]], (union(*mane, k=.010), MANE, 1.0), step=.0048, spring=.10, weight=.9)

body = union(bust(.214, .208, .146, .138, .114, 2.3, neck=.084), mirror(ellipsoid((.088, -.030, .092), (.094, .070, .056))), k=.035)
plates = both(grow(body, .010), lambda x, y, z: np.abs(x) - .070 - .10 * np.clip(y + .15, 0, 1), ahead(.02), lambda x, y, z: np.abs(((y + 1) / .052) % 1 - .5) * .052 - .0225, below(.10), k=.008)
spikes = union(*[polygon([[-.128 - .02, .10 - .062 * i], [-.128, .055 - .062 * i], [-.128 - .066 + .004 * i, .060 - .062 * i]], .006, .003, 'x', 0) if False else capsule((0, .085 - .066 * i, -.105), (0, .110 - .066 * i, -.185 + .006 * i), .020, .002) for i in range(8)])
gem = ellipsoid((0, -.020, .172), (.024, .032, .016))
setting = union(torus((0, -.020, .168), .030, .008, 'z'), mirror(path(curve([(.032, .000, .166), (.090, .070, .140), (.110, .140, .060)], 9), .0085)))
beads = union(*[mirror(ball(p, .017)) for p in curve([(.020, .002, .170), (.080, .060, .148), (.116, .130, .070), (.112, .165, -.020)], 9)])
sash = both(folds(grow(body, .020), .006, 90, .5, 0), between(-.480, -.400), k=.012)
av.part('torso', (body, JADE, 1.0), (plates, BELLY, 1.1), (spikes, HORN, 1.0), (beads, mat('#5b2212', .22), 2.2), (gem, LAMP, 1.5), (torus((0, -.020, .168), .031, .009, 'z'), HORN, 1.4), (sash, TEAMCLOTH, 1.0), (union(ellipsoid((.10, -.445, .116), (.034, .030, .030)), k=.01), TEAMCLOTH, 1.1), step=.0044)
av.soft('sash', 'body', [[(.10, -.45, .13), (.12, -.57, .17), (.13, -.70, .185), (.135, -.83, .185)]], (union(ribbon([(.09, -.45, .13), (.105, -.57, .17), (.10, -.80, .185)], .030, .005), ribbon([(.11, -.45, .13), (.140, -.56, .165), (.165, -.72, .175)], .028, .005)), TEAMCLOTH, 1.0), weight=1.3)
# 翼膜を持つ小さな翼。指骨の間に膜を張る。
wcols = [[(s * .070, .040, -.140), (s * .170, .130, -.230), (s * .310, .220, -.290), (s * .450, .260, -.330)] for s in (-1, 1)]
bones, webs = [], []
for s in (1,):
    root, wrist = (.070, .040, -.140), (.250, .245, -.270)
    tipsw = [(.500, .290, -.345), (.480, .070, -.360), (.380, -.110, -.340), (.230, -.200, -.280)]
    bones += [path(curve([root, (.150, .175, -.205), wrist], 7), list(np.linspace(.022, .015, 7)))] + [path(curve([wrist, tuple((np.array(wrist) + t) / 2 + np.array([.012, .030, -.012])), t], 7), list(np.linspace(.013, .003, 7))) for t in tipsw]
    fan = [np.array(root, F)] + [np.array(t, F) for t in tipsw][::-1]
    w0 = np.array(wrist, F)

    def tri(a, b, c, th=.0042):
        ab, bc, ca = b - a, c - b, a - c
        n = np.cross(ab, -ca)
        n /= np.linalg.norm(n)

        def f(x, y, z):
            q = lambda o, v: (x - o[0]) * v[0] + (y - o[1]) * v[1] + (z - o[2]) * v[2]
            side = [q(o, np.cross(e, n) / np.linalg.norm(e)) for o, e in ((a, ab), (b, bc), (c, ca))]
            # 外の縁は内側へたるむ。
            mid, span = (b + c) / 2, np.linalg.norm(bc)
            sag = np.clip(1 - ((q(mid, bc / span)) / (span / 2)) ** 2, 0, 1) * span * .16
            return np.maximum(np.maximum(np.maximum(side[0], side[1] + sag), side[2]) * .8, np.abs(q(a, n)) - th)
        return f
    webs += [tri(w0, b, a) for a, b in zip(fan, fan[1:])]
av.soft('wings', 'body', wcols, (mirror(union(*bones, k=.008)), DEEP, 1.8), (mirror(union(*webs)), mat((1, 1, 1), .5, team=1, grain=LEATHER), .8), (mirror(capsule((.250, .245, -.270), (.262, .315, -.262), .013, .002)), HORN, 1.2), step=.0045, spring=.45, weight=.05)
tailpts = [(0, -.500, -.090), (0, -.600, -.240), (0, -.730, -.400), (.02, -.860, -.560), (.07, -.930, -.730), (.15, -.930, -.890), (.24, -.870, -1.02), (.30, -.780, -1.10)]
q = curve(tailpts, 22)
tailr = np.interp(np.linspace(0, 1, 22), [0, .2, .8, 1], [.105, .086, .034, .014])
fin = union(*[capsule(q[i], q[i] + np.array([0, .055 + .02 * (i % 2 == 0), -.030]), .014, .002) for i in range(3, 20, 2)])
flame = union(*[lock([q[18] + 0, q[20] + np.array([dx, dy, -.03]), q[21] + np.array([dx * 1.8, dy * 1.8 + .02, -.10])], .034, n=7, tip=.02) for dx, dy in ((0, .05), (.05, .0), (-.045, .01), (.0, -.045))], k=.006)
under = lambda f: f
av.soft('tail', 'body', [tailpts], (path(q, list(tailr), k=.02), JADE, .9), (fin, HORN, .9), (flame, MANE, 1.0), step=.0055, spring=.16, weight=.12)
hips = seat(.172, .130)
av.part('pelvis', (folds(grow(hips, .010), .006, 40, 1.6, 1), PANTS, .8))
arm = upper_arm(.080)
shoulderscale = tiers(both(grow(ellipsoid((.016, .170, 0), (.094, .110, .098)), .004), lambda x, y, z: .075 - y - .3 * x, k=.012), .040, .007, .3)
av.part('upperArm', (arm, JADE, 1.0), (shoulderscale, DEEP, 1.0), (both(grow(arm, .010), between(-.090, -.062), k=.006), HORN, .9))
fore = lower_arm(.068, .046)
wrap = tiers(both(grow(fore, .007), between(-.215, -.020), k=.008), .026, .004, 0, .35)
spur = union(*[capsule((.052, .02 + .062 * i, -.030), (.110 - .008 * i, .075 + .062 * i, -.075), .016, .002) for i in range(3)])
av.part('forearm', (fore, JADE, 1.0), (wrap, WRAP, .9), (spur, HORN, 1.0), (both(grow(fore, .014), between(-.040, -.010), k=.006), TEAMCLOTH, .8))
baggy = loft([[-.27, .108, .114, .006], [-.05, .128, .138, .006], [.14, .124, .134, 0], [.25, .108, .114, 0], [.32, .06, .06, 0]], 2.1)
low = loft([[-.120, .070, .078, 0], [-.05, .108, .118, 0], [.10, .116, .126, 0], [.24, .106, .112, 0], [.32, .06, .06, 0]], 2.1)
av.part('thigh', (folds(baggy, .010, 26, 2.4, .5), PANTS, .9), (both(grow(baggy, .004), lambda x, y, z: np.abs(z) - .012, lambda x, y, z: .02 - x, k=.003), TEAMCLOTH, .8), step=.0045)
leg = lower_leg(.076, .056)
av.part('shin', (folds(low, .010, 28, 2.4, 1.5), PANTS, .9), (tiers(both(grow(leg, .008), between(-.250, -.095), k=.008), .026, .004, 0, .35), WRAP, .9), (both(grow(leg, .020), between(-.118, -.094), k=.006), TEAMCLOTH, .8), step=.0045)
foot = union(ellipsoid((0, -.050, .050), (.078, .056, .120)), ellipsoid((0, -.010, -.010), (.062, .070, .068)), *[ellipsoid((x, -.066, .150 - abs(x) * .4), (.030, .038, .062)) for x in (-.054, 0, .054)], k=.03)
foot = both(foot, above(-.106), k=.014)
claws = union(*[path([(x, -.062, .195 - abs(x) * .4), (x * 1.06, -.074, .236 - abs(x) * .4), (x * 1.08, -.100, .262 - abs(x) * .4)], [.017, .012, .002]) for x in (-.054, 0, .054)])
av.part('shoe', (foot, JADE, 1.2), (claws, HORN, 1.3))
glove(av, DEEP, DEEP, None, big=1.06)
