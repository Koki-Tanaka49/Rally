"""龍牙。翡翠のうろこ、黄金の角、長い尾を持つ龍人の武闘家。"""
from kit import *
from garments import *
from cloths import *
from hair import Hair, strands
from hands import hand
from human import body
from rig import Rig
from physique import Physique
from studio import Avatar

rig = Rig(.220)
avatar = av = Avatar('ryuga', rig, detail=0.80)
av.physique = Physique(rig, Rig(.282, .030, hip=.130, seat=-.470, arm=.54, leg=.475), wide={-.34: 1.24, -.1: 1.25}, deep={-.45: 1.14, -.26: 1.24, -.06: 1.10, .1: 1.2}, arm=(1.40, 1.34, 1.16), leg=(1.14, 1.08, 1.02), head=1.16, foot=1.24)
rng = np.random.default_rng(2)


def shaded(s):
    """うろこの一枚ずつの濃淡と、背から腹への色の移り変わり。"""
    scales_paint(s)
    s.mix(np.clip(-s.n[:, 2] * .8 - .1, 0, .6), '#0a4a45')
    s.mix(np.clip(s.n[:, 2] * .5 - .1, 0, .35), '#3aa67a')


JADE = Paint('#0f7a5c', .32, kind=SCALES, bump=scales, paint=shaded)
DEEP = Paint('#0a4a45', .36, kind=SCALES, bump=scales, paint=scales_paint)
PLAINJADE = Paint('#0c6350', .38, bump=lambda p, n: .0010 * noise(p, 70) + .0004 * noise(p, 260))
BELLY = Paint('#d8b46a', .36, bump=lambda p, n: .0005 * noise(p * [1, 3, 1], 40) + .0002 * noise(p, 240))
HORN = Paint((.92, .60, .24), .26, 1.0, bump=lambda p, n: .0004 * noise(p, 120))
IVORY = Paint('#e9dcc0', .35)
WRAP = cloth('#ded3bd', .85)
PANTS = cloth('#1f1c27', .72)
EYE = Paint('#ffc531', .3, glow=1)


def flowing(s):
    u, a = s.q[:, 0], s.q[:, 1]
    s.color *= (.55 + .55 * np.clip(np.sin(a), 0, 1))[:, None]


MANE = Paint((1, 1, 1), .42, team=1, kind=HAIR, comb=strands(.42), paint=flowing)

# ---- 竜の頭 ----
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
# 耳のひれ。金の骨の間に膜を張り、縁は波打つ。
rays = [(np.deg2rad(a), l) for a, l in ((58, .098), (32, .128), (6, .140), (-20, .122), (-46, .090))]
rim = []
for i, (a, l) in enumerate(rays):
    rim.append((a, l))
    if i < 4:
        b, m = rays[i + 1]
        rim += [(a * (1 - t) + b * t, (l * (1 - t) + m * t) * (1 - .24 * np.sin(t * np.pi) ** .7)) for t in np.linspace(.12, .88, 7)]
fan = polygon([[-.030 + .016, -.022]] + [[-.030 + .016, .030]] + [[-.030 - np.cos(a) * l, .004 + np.sin(a) * l] for a, l in rim], .0022, .0015, 'x', .100)
fins = mirror(turn(fan, 'y', -.55, (.100, 0, -.03)))
finrays = mirror(turn(union(*[capsule((.100, .004, -.028), (.100, .004 + np.sin(a) * l * 1.03, -.030 - np.cos(a) * l * 1.03), .0062, .0016) for a, l in rays], ball((.099, .004, -.026), .012), k=.003), 'y', -.55, (.100, 0, -.03)))
whisker = mirror(path(curve([(.040, .004, .205), (.090, -.010, .235), (.135, -.075, .225), (.160, -.165, .180), (.200, -.215, .160)], 44), list(np.linspace(.0074, .0014, 44))))
beard, crest = Hair(10, 8), Hair(12, 8)
for i, x in enumerate(np.linspace(-.046, .046, 9)):
    l = 1.15 - 6 * abs(x) + rng.uniform(-.1, .1)
    z = .176 - 1.3 * abs(x)
    beard.add([(x * .72, -.056, z), (x * 1.0, -.062 - .050 * l, z + .012), (x * 1.0, -.062 - .110 * l, z - .012), (x * .75, -.062 - .165 * l, z - .046)], .0115, .0080, out=(x * 6, 0, 1), root=.6, belly=.35, tip=.02)
for i in range(5):
    for x in np.linspace(-.055, .055, 6 - i % 2):
        l = rng.uniform(.85, 1.15)
        crest.add([(x * .7, .136 - .020 * i, .036 - .044 * i), (x * 1.1, .176 - .020 * i, -.012 - .048 * i), (x * 1.6, .184 - .034 * i, -.075 * l - .046 * i), (x * 2.2, .150 - .050 * i, -.140 * l - .040 * i)], .0190, .0100, out=(x * 5, 1, .1), root=.5, belly=.40, tip=.02)
gullet = path(curve([(0, -.02, -.055), (0, -.12, -.050), (0, -.21, -.040), (0, -.27, -.036)], 14), list(np.linspace(.078, .088, 14)), k=.02)
av.part('head', (union(upper, k=.01), JADE, 1.7), (jaw, DEEP, 1.4), (mouth, Paint('#5a1013', .3), 1.0), (teeth, IVORY, 1.5), (eye, EYE, 1.8), (pupil, BLACK, 2), (horns, HORN, 2.2), (prong, HORN, 2), (small, HORN, 1.4), (fins, mat((1, 1, 1), .42, team=1, grain=LEATHER), 1.0), (finrays, HORN, 1.2), (whisker, HORN, 2.4), (beard, MANE, 1), (crest, MANE, 1), (gullet, JADE, .9),
        (both(grow(gullet, .010), lambda x, y, z: .030 - z - .0 * y, lambda x, y, z: np.abs(((y + .3) / .034) % 1 - .5) * .034 - .0145, k=.004), BELLY, 1.0), step=.0030, reach=.07)
mane = Hair(18, 8)
for layer, num in ((0, 11), (1, 8)):
    for i in range(num):
        t = np.linspace(-1, 1, num)[i]
        l, w = rng.uniform(.80, 1.08) * (1, .78)[layer], rng.uniform(-.012, .012)
        o = -.016 * layer
        mane.add([(t * .062, .085 - .05 * abs(t), -.112 + .03 * abs(t)), (t * .092, .0, -.168 + .034 * abs(t) + o), (t * .104 + w, -.135 * l, -.205 + .034 * abs(t) + o), (t * .098 - w, -.270 * l, -.215 + .02 * abs(t) + o), (t * .070 + w, -.390 * l, -.200)], rng.uniform(.020, .027), .0115, out=(t * .5, 0, -1), root=.5, belly=.40, tip=.02)
av.soft('mane', 'head', [[(0, .060, -.130), (0, -.060, -.190), (0, -.200, -.212), (0, -.390, -.205)]], (mane, MANE, 1, 1), spring=.10, weight=.9, reach=.05)

# ---- うろこに覆われた、鍛えた体 ----
B = body(rig, muscle=1.0, vshape=1, leg=1.02, arm=1.04)
neck_ = loft([[.02, .130, .100, -.010], [.08, .118, .096, -.012], [.14, .098, .092, -.010], [.20, .088, .088, .000], [.235, .080, .080, .006]], 2.1)
side = rig.shoulder[0] + .024
torso = both(union(grow(B, .003), neck_, k=.04), above(-.52), below(.215), lambda x, y, z: np.abs(x) - side - .004, k=.003)
belly_w = lambda x, y, z: np.abs(x) - .062 - .11 * np.clip(y + .16, 0, 1) + .25 * np.clip(y - .06, 0, 1)
PITCH = .047
row = lambda y: ((y + 1 + .0) / PITCH) % 1
# 上の板が下の板に重なる。下の縁ほど厚い。
plates = both(lambda x, y, z: torso(x, y, z) - .0030 - .0085 * (lambda u: np.where(u < .12, u / .12, (1 - u) / .88))(row(y + 1.6 * x * x)), belly_w, ahead(.01), below(.165), above(-.46), k=.007)
spikes = union(*[capsule(onto(torso, 0, y, -.012, back=True), onto(torso, 0, y, .0, back=True) + (0, .030, -.066 + .010 * abs(i - 3) * .6), .018, .0015) for i, y in enumerate(np.linspace(.085, -.375, 8))])
gem_at = onto(plates, 0, -.030, .008)
strand_ = [onto(union(plates, torso), x, y, .012) for x, y in ((.026, -.012), (.060, .030), (.092, .080))] + [np.array((.112, .142, .040)), np.array((.104, .172, -.040))]
beads = union(*[mirror(ball(p, .0155)) for p in curve(strand_, 9)])
hip_ = lambda x, y, z: length(np.maximum(np.abs(y + .425) - .0, 0)) - .040
sash = both(grow(torso, .0220), hip_, k=.012)
crease = lambda p, n: .0042 * noise(p * [.35, 1.6, .35], 42) + .0016 * noise(p * [.5, 2.4, .5], 80, 2)
SASH = Paint((1, 1, 1), .62, team=1, kind=CLOTH, bump=crease)
FALL = Paint((1, 1, 1), .62, team=1, kind=CLOTH, bump=lambda p, n: .0016 * noise(p * [5, .8, 5], 30))
knot = onto(sash, .092, -.425)
bundle = union(ellipsoid(knot, (.026, .030, .022)), turn(ellipsoid(knot + (.030, .012, -.006), (.030, .020, .016)), 'z', .5, tuple(knot)), turn(ellipsoid(knot + (-.028, .010, .002), (.028, .019, .016)), 'z', -.5, tuple(knot)), k=.008)
av.part('trunk', (torso, JADE, 1.1, 1.1), (plates, BELLY, 1.3, 1), (spikes, HORN, 1.2, .8), (beads, Paint('#5b2212', .20), 1.6, .8), (ellipsoid(gem_at, (.022, .029, .014)), LAMP, 1.5), (torus(tuple(gem_at - (0, 0, .003)), .029, .0075, 'z'), HORN, 1.4),
        (sash, SASH, 1.2, 1), (bundle, SASH, 1.3, 1), step=.0030, reach=.10)
av.soft('sash', 'body', [[tuple(knot), (.12, -.56, .185), (.13, -.70, .195), (.135, -.83, .190)]], (union(ribbon([tuple(knot), (.108, -.56, .185), (.106, -.69, .196), (.098, -.82, .188)], .029, .0042, n=26), ribbon([tuple(knot), (.142, -.55, .172), (.162, -.64, .180), (.172, -.735, .178)], .027, .0042, n=24)), FALL, 1.1), weight=1.3, step=.0026)
# 翼膜を持つ小さな翼。指骨の間に膜を張る。
wcols = [[(s * .070, .040, -.140), (s * .170, .130, -.230), (s * .310, .220, -.290), (s * .450, .260, -.330)] for s in (-1, 1)]
bones, webs = [], []
for s in (1,):
    root, wrist = (.070, .040, -.140), (.250, .245, -.270)
    tipsw = [(.500, .290, -.345), (.480, .070, -.360), (.380, -.110, -.340), (.230, -.200, -.280)]
    bones += [path(curve([root, (.150, .175, -.205), wrist], 22), list(np.linspace(.021, .014, 22)))] + [path(curve([wrist, tuple((np.array(wrist) + t) / 2 + np.array([.012, .030, -.012])), t], 22), list(np.linspace(.0115, .0028, 22))) for t in tipsw]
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
av.soft('wings', 'body', wcols, (mirror(union(*bones, k=.012)), PLAINJADE, 1.6), (mirror(union(*webs)), mat((1, 1, 1), .5, team=1, grain=LEATHER), .8), (mirror(capsule((.250, .245, -.270), (.262, .315, -.262), .013, .002)), HORN, 1.2), step=.0045, spring=.45, weight=.05)
tailpts = [(0, -.500, -.090), (0, -.600, -.240), (0, -.730, -.400), (.02, -.860, -.560), (.07, -.930, -.730), (.15, -.930, -.890), (.24, -.870, -1.02), (.30, -.780, -1.10)]
q = curve(tailpts, 22)
tailr = np.interp(np.linspace(0, 1, 22), [0, .2, .8, 1], [.105, .086, .034, .014])
fin = union(*[capsule(q[i], q[i] + np.array([0, .055 + .02 * (i % 2 == 0), -.030]), .014, .002) for i in range(3, 20, 2)])
flame = Hair(12, 8)
for i in range(13):
    a = i * 2.39996
    d = np.array((np.cos(a), np.sin(a), 0)) * (.018 + .030 * ((i * .618) % 1))
    flame.add([q[18] + d * .3, q[20] + d * 1.2, q[21] + d * 1.9 + (.01, .030, -.050), q[21] + d * 1.4 + (.03, .085, -.120)], .0190, .0100, out=d + (0, .01, 0), root=.4, belly=.4, tip=.02)
av.soft('tail', 'body', [tailpts], (path(q, list(tailr), k=.02), JADE, .9), (fin, HORN, .9), (flame, MANE, 1.0), step=.0045, spring=.16, weight=.12)

# ---- 腕 ----
arm = both(grow(B, .003), lambda x, y, z: side - .004 - x, union(capsule(rig.shoulder, rig.elbow, .16, .12), capsule(rig.elbow, rig.wrist, .11, .06)), plane(rig.wrist + rig.lower * .012, rig.lower), k=.003)


def armguard(s):
    """外側ほど濃く、大きなうろこにする。"""
    shaded(s)
    s.mix(np.clip(s.n[:, 0] * .9, 0, .55), '#08403c')


fm, um = rig.forearm, rig.upperArm
wound = lambda p, n: (lambda q: .0020 * (((q[:, 1] + .013 * np.arctan2(q[:, 0], q[:, 2])) / .024) % 1) ** .8 + .0004 * noise(p, 90))(inside(fm, p))
wrap = both(grow(B, .0085), place(between(-.212, -.020), fm), capsule(rig.elbow, rig.wrist, .11, .06), k=.004)
ringband = lambda y, w, h: both(grow(B, h), place(lambda x, yy, z: np.abs(yy - y) - w, fm), capsule(rig.elbow, rig.wrist, .11, .07), k=.004)
hornring = both(grow(B, .0115), place(lambda x, y, z: np.abs(y + .060) - .013, um), lambda x, y, z: side + .01 - x, capsule(rig.shoulder, rig.elbow, .14, .11), k=.005)
spur = place(union(*[path(curve([(.040, .045 + .055 * i, -.026), (.074 - .004 * i, .075 + .055 * i, -.050), (.096 - .008 * i, .125 + .055 * i, -.066)], 10), list(np.linspace(.0150, .0012, 10))) for i in range(3)]), fm)
SKIN_ = limbwise(rig, JADE.but(paint=armguard))
av.part('arm', (arm, SKIN_, 1.1, 1.1), (wrap, WRAP.but(bump=wound), 1.2, 1), (ringband(-.020, .012, .0135), SASH, 1.1, .8), (ringband(-.196, .009, .0125), HORN, 1.1, .8), (hornring, HORN, 1.2, .8), (spur, HORN, 1.2, .8), step=.0030, reach=.08)

# ---- 裾をしぼった、ゆったりしたズボン ----
knee_out = rig.shin * .52
legs = mirror(union(capsule(rig.hip, rig.knee, .112, .122), capsule(rig.knee, rig.knee + rig.shin * .22, .122, .112), capsule(rig.knee + rig.shin * .22, rig.ankle - rig.shin * .13, .112, .070), k=.03))
hips_tube = union(both(grow(B, .014), below(-.34), above(-.62), k=.02), legs, loft([[-.60, .15, .14, .0], [-.52, .176, .140, .0], [-.42, .158, .124, .0], [-.36, .148, .114, .0]], 2.3), k=.05)
baggy = trousers(rig, 'ryuga-leg', B, hips_tube, waist=-.405, end=.150, extra=(.03, .055), wide=.02, gravity=.55, stiff=15, edge=.0100, step=.0036)


def trimmed(s):
    q = limb_axis(rig, s.p)
    s.mix(edge(np.abs(q[:, 2]) - .0170) * (q[:, 0] > 0), (1, 1, 1), team=1)
    s.mix(edge(np.abs(np.abs(q[:, 2]) - .0215) - .0020) * (q[:, 0] > 0), (.90, .58, .22), rough=.35, metal=.9)


sm = rig.shins
bound = lambda p, n: (lambda q: .0022 * (((q[:, 1] + .015 * np.arctan2(q[:, 0], q[:, 2])) / .026) % 1) ** .8 + .0004 * noise(p, 90))(inside(sm, p))
gaiter = both(grow(B, .0085), place(between(-.262, -.098), sm), lambda x, y, z: -x, capsule(rig.knee, rig.ankle, .13, .08), k=.004)
tiedown = place(lambda x, y, z: np.sqrt((np.sqrt(x * x + z * z * .86) - .064) ** 2 * .7 + (y + .106) ** 2) - .0125, sm)
av.part('leg', (baggy, sewn(baggy, PANTS.but(paint=trimmed)), 1.1, 1.1), (gaiter, WRAP.but(bump=bound), 1.2, .9), (tiedown, SASH, 1.2, .8), step=.0030, reach=.10)

# ---- かぎ爪の手足 ----
foot = union(ellipsoid((0, -.052, .040), (.066, .052, .108)), ellipsoid((0, -.010, -.014), (.054, .072, .062)), ellipsoid((0, -.066, -.058), (.046, .040, .042)), *[path(curve([(x * .6, -.040, .080), (x, -.044, .140 - abs(x) * .4), (x * 1.08, -.074, .196 - abs(x) * .5)], 9), list(np.interp(np.linspace(0, 1, 9), [0, .5, 1], [.034, .031, .024]))) for x in (-.052, 0, .052)], k=.024)
foot = both(foot, above(-.106), k=.012)
claws = union(*[path(curve([(x * 1.06, -.070, .196 - abs(x) * .5), (x * 1.10, -.078, .232 - abs(x) * .5), (x * 1.12, -.103, .258 - abs(x) * .5)], 10), list(np.linspace(.0165, .0015, 10))) for x in (-.052, 0, .052)], path(curve([(0, -.070, -.090), (0, -.078, -.118), (0, -.102, -.136)], 8), list(np.linspace(.014, .0015, 8))))
av.part('shoe', (foot, JADE, 1.3, 1.1), (claws, HORN, 1.4, .8), step=.0026, reach=.05)
hand(av, PLAINJADE, nail=HORN, big=1.05)
