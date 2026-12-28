"""パンパン。はっぴ姿の、もふもふのパンダ。"""
from visage import *
from garments import *
from cloths import *
from hands import hand
from rig import Rig, smooth
from studio import Avatar

rig = Rig(.190, .015, hip=.128, seat=-.440, arm=.33, leg=.25, flank=.14)
big, seat_at = 1.40, (0, .010, -.010)
avatar = av = Avatar('panda', rig)
SNOW, COAL = '#e9e3d6', '#2c2930'

# ---- 頭 ----
skull = union(ellipsoid((0, 0.055, -0.006), (0.226, 0.198, 0.200)), mirror(ellipsoid((0.122, -0.022, 0.050), (0.110, 0.092, 0.112))), k=0.09)
skull = union(skull, mirror(ellipsoid((.082, .118, .130), (.05, .03, .05))), k=.05)
muzzle = union(ellipsoid((0, -0.004, 0.186), (0.070, 0.044, 0.060)), mirror(ellipsoid((.030, -.026, .196), (.042, .034, .048))), k=.03)
head = union(skull, muzzle, k=0.040)
head = cut(head, mirror(ellipsoid((.078, .064, .222), (.036, .036, .020))), k=.022)
curl = curve([(0, -0.030, 0.2445), (0.010, -0.0415, 0.2450), (0.030, -0.0450, 0.2400), (0.050, -0.0340, 0.2300), (.0585, -.022, .2200)], 12)
mouth = mirror(path([p for p in curl], .0022))
mouth = union(mouth, capsule((0, -0.030, 0.2475), (0, 0.002, 0.250), 0.0018))
head_fur = cut(head, mouth, k=.006)
patch = mirror(turn(ellipsoid((0.086, 0.056, 0.17), (0.046, 0.063, 0.14)), 'z', 0.56, (0.086, 0.056, 0)))
ears = mirror(cut(union(ball((0.166, 0.220, -0.020), 0.072), ball((0.148, 0.186, -0.02), 0.05), k=.03), ellipsoid((0.180, 0.232, 0.052), (.050, .050, .042)), k=0.014))


def coat(s):
    p = s.p
    d = at(patch)(p) + .004 * noise(p * [1, .5, 1], 190) + .003 * noise(p, 70)
    s.mix(edge(np.maximum(d, -p[:, 2]), .003), COAL)
    d = at(mouth)(p) - .0005
    s.mix(edge(d, .0012), '#2a1c1c', rough=.6)
    # 毛の長さ。鼻先と目のまわりは短く、ほおと後頭部は長い。
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    long = np.clip(.42 + .6 * np.clip((.19 - z) / .16, 0, 1) + .35 * np.clip((x - .13) / .06, 0, 1), 0, 1)
    long *= np.clip((np.sqrt((x - .076) ** 2 + (y - .066) ** 2 + ((z - .19) * .5) ** 2) - .026) / .05, .10, 1)
    long *= np.clip((np.sqrt(x ** 2 + (y + .012) ** 2 + (z - .25) ** 2) - .030) / .07, .12, 1)
    long *= np.clip(np.abs(y - tilt(x, z)) / .03 - .3, .15, 1)
    long *= np.clip(at(mouth)(p) / .010, 0, 1)
    s.mix(1, metal=long.astype(F))
    warm = np.exp(-((np.abs(p[:, 0]) - .135) / .035) ** 2 - ((p[:, 1] + .030) / .024) ** 2) * (p[:, 2] > .05)
    s.mix(warm * .42, '#e58f86')
    fur_paint(s)


FURRY = Paint(SNOW, .80, kind=FUR, paint=coat, bump=fur, fur=(.034, (0, -.45, 0), ((0, .02, .26), .9)))


def INK(c=COAL, long=.018, comb=(0, -.9, 0), where=None):
    def paint(s):
        fur_paint(s)
        if where:
            s.mix(1, metal=where(s))
    return Paint(c, .80, 1, kind=FUR, bump=fur, paint=paint, fur=(long, comb))


def eye_paint(s):
    x, y = np.abs(s.p[:, 0]) - .0755, s.p[:, 1] - .0660
    side = np.sign(s.p[:, 0])
    r = np.hypot(x, y)
    s.mix(np.clip((.0205 - r) / .002, 0, 1), '#2b1409')
    s.mix(np.clip((.0195 - r) / .006, 0, 1) * np.clip(.55 - y / .02, 0, 1), '#8a4a1e')
    s.mix(np.clip((.0125 - r) / .001, 0, 1), '#020202')
    for dx, dy, q, w in ((-.0066, .0090, .0062, 1), (.0070, -.0080, .0030, .85), (.0035, .0125, .0018, .8)):
        s.mix(np.clip((q - np.hypot(x * side - dx, y - dy)) / .0007, 0, 1) * w, (1, 1, 1), glow=.28)


eye = mirror(ball((0.0755, 0.066, 0.1870), 0.0262))
lid = mirror(both(shell(ball((0.0755, 0.066, 0.1862), 0.0285), .004), lambda x, y, z: .0700 + .35 * (x - .0755) - y + .012 + 6 * (x - .0755) ** 2 * -1, k=.003))
nose = union(ellipsoid((0, 0.016, 0.2475), (0.0255, 0.0150, 0.0150)), ellipsoid((0, .006, .249), (.013, .012, .012)), k=0.012)
nose = cut(nose, mirror(ellipsoid((.0105, .0085, .2620), (.0050, .0032, .006))), k=.004)
tilt = lambda x, z: .150 - .13 * z
wrap = wreath(skull, tilt, .0215, 15, .13)
TRIM = cloth('#f3efe6', .85)
SPIRAL = cloth('#f3efe6', .85, bump=lambda p, n: fabric()(p, n) + .0006 * noise(p * [1, 1, 1], 130))


def folded(p, n):
    return fabric()(p, n) + .0011 * noise(p * [3, 1, 1], 45)


k0 = wrap.at(.42)
knot = union(turn(ellipsoid(k0 + (0, .002, .012), (.024, .030, .021)), 'z', .3, k0), k=.004)
wingtip = lambda pts, w, t: ribbon([k0 + np.array(q) for q in pts], w, t, up=(.3, .1, 1), taper=((0, .25, 1), (.45, 1, .92)), n=10)
tails = union(wingtip([(.004, .004, .010), (.034, .036, .018), (.066, .058, .008), (.094, .092, -.004)], .019, .0065), wingtip([(-.002, .008, .010), (-.012, .044, .020), (-.040, .076, .014), (-.050, .112, .002)], .018, .0065))
av.part('head', *enlarged([(head_fur, FURRY, 1.1, 1.2), (ears, INK(long=.020, comb=(0, .3, 0)), 1.0), (eye, Paint('#060505', .05, paint=eye_paint), 1.6, 2.0), (lid, INK('#121014'), 1.6),
        (nose, Paint('#120d0e', .30, bump=lambda p, n: .4 * leather(p, n)), 1.6, 1.5), (wrap, SPIRAL, 1.4, 1.1), (knot, cloth('#f3efe6', .85, bump=folded), 1.4, 1.2), (tails, cloth('#f3efe6', .85, bump=folded), 1.4, 1.2)], big, seat_at), step=.0040, reach=.09)

# ---- 体 ----
HEM = -.350
belly = loft([[-.58, .10, .10, .01], [-.52, .215, .195, .012], [-.43, .286, .258, .026], [-.31, .312, .288, .040], [-.18, .292, .256, .034], [-.06, .246, .200, .016], [.04, .204, .160, .004], [.12, .172, .140, .006], [.19, .150, .130, .022], [.27, .10, .10, .05]], 2.05)
hips = mirror(ball((.128, -.470, 0), .150))
arm_body = joined(rig, upper_arm(.088, long=rig.arm), lower_arm(.086, .080, long=rig.arm))
leg_body = joined(rig, upper_leg(.142, long=rig.leg), lower_leg(.132, .110, long=rig.leg), 'leg', .06)
body = union(belly, hips, k=.06)
all_ = union(body, mirror(arm_body), k=.05)
stub = ball((0, -.42, -.262), .062)
# はっぴの胴。丸い体には布が沿うので、垂らさずに、体を一回り大きくした形へしわを寄せる。
yoke = mirror(capsule((.11, .035, 0), rig.shoulder + rig.upper * .035, .118, .116))


def loose(x, y, z):
    a, low = np.arctan2(x, z), np.clip((.02 - y) / .37, 0, 1.1)
    d = np.minimum(np.abs(np.abs(x) - .19), 1)
    hang = np.sin(a * 9 + 1.3 * np.sin(a * 2 + .6) + y * 2.2) * .5 + np.sin(a * 15 + 2.1 + y * 3) * .22
    pull = np.sin((np.abs(x) * .75 + y * 1.25) * 62 + 1.2 * np.sin(a * 3)) * np.exp(-((y + .07) / .085) ** 2 - (d / .10) ** 2)
    sag = np.sin(y * 48 + np.abs(x) * 16 + .8 * np.sin(x * 11)) * np.exp(-((y + .235) / .08) ** 2) * (.5 + .5 * np.sin(a * 2 + .9))
    return (.018 + .016 * low ** 2 + .0105 * hang * low ** 1.5 + .0045 * pull + .0032 * sag).astype(F)


shape = union(belly, yoke, k=.07)
coat_ = both(lambda x, y, z: shape(x, y, z) - loose(x, y, z), below(.129), above(HEM + .008), k=.004)
gap = lambda x, y, z: np.maximum(np.abs(x) - .050 - .30 * np.clip(-y - .02, 0, 1) - .16 * np.clip(y - .02, 0, 1), -z)
front = lambda x, y, z: np.where(z > -.02, gap(x, y, z), .1)


def crest(x, y):
    """背の大紋。輪の中に、ラケットと球。"""
    ring = np.abs(np.hypot(x, y) - .098) - .0085
    ring2 = np.abs(np.hypot(x, y) - .083) - .0022
    c, s = np.cos(.62), np.sin(.62)
    u, v = x * c + y * s, -x * s + y * c
    blade = np.hypot(u / 1.0, (v - .016) / 1.08) - .043
    neck_ = np.maximum(np.abs(u) - .0085 - .10 * np.clip(-.018 - v, 0, .01), np.maximum(v + .02, -.070 - v))
    line = np.maximum(np.abs(v + .0165) - .0022, blade)
    ball_ = np.hypot(x + .048, y - .046) - .0125
    return np.minimum(np.minimum(np.minimum(ring, ring2), np.maximum(np.minimum(blade, neck_), -line)), ball_)


def happi(s):
    x, y, z = s.p.T
    back = z < 0
    s.mix(edge(crest(-x, y + .125)) * back, '#f3efe6', team=0)
    # すその市松
    a = np.arctan2(x, z) * .22
    i, j = np.floor(a / .024), np.floor((y - HEM - .008) / .024)
    band = (y < HEM + .056)
    s.mix(((i + j) % 2 == 0) * band, '#f3efe6', team=0)
    s.mix(edge(np.abs(y - HEM - .062) - .0030), '#f3efe6', team=0)


HAPPI = cloth((1, 1, 1), .80, team=1, paint=happi, bump=total(fabric(), seam(lambda x, y, z: x + (z > 0) * 1, .0010, .0009), seam(lambda x, y, z: y - HEM - .012, .0008, .0006, .003, along=lambda x, y, z: np.arctan2(x, z) * .22)))


def eri(s):
    d = at(gap)(s.p)
    for k in (.006, .036):
        s.mix(edge(np.abs(d - k) - .0016), '#1b2338')
    # 襟のうろこ紋
    v = (s.p[:, 1] + .45) / .030
    i = v - np.floor(v)
    m = edge(np.abs(d - .021) - .0105 * (1 - i)) * (i > .06) * (s.p[:, 2] > -.02)
    s.mix(m, '#1b2338')


lapel = both(grow(coat_, .0065), lambda x, y, z: np.abs(gap(x, y, z) - .021) - .021, lambda x, y, z: -.02 - z, above(HEM + .006), k=.005)
nape = both(shell(loft([[.095, .186, .150, .004], [.150, .166, .138, .014], [.19, .152, .132, .024]], 2.0), .009), between(.095, .146), behind(.03), k=.006)
KNOT = -.215
f_ = lambda x, y, lift=.010: onto(union(coat_, body), x, y, lift)
c_ = f_(0, KNOT - .025, .016)
rope = union(*[path(curve([f_(s * .125, KNOT, .014), f_(s * .070, KNOT - .018, .016), c_], 7), .0075) for s in (1, -1)],
             *[path(curve([c_, c_ + (s * .024, .022, .008), c_ + (s * .048, .006, .000), c_ + (s * .024, -.010, .004), c_], 9), .0058) for s in (1, -1)], ball(c_ + (0, 0, .004), .0125))
tassel = union(*[union(path([c_, c_ + (s * .014, -.036, .006), c_ + (s * .021, -.066, .004)], .0046), capsule(c_ + (s * .021, -.066, .004), c_ + (s * .026, -.116, .000), .0080, .0120)) for s in (1, -1)])
GOLDEN = Paint('#d79a35', .55, kind=CLOTH, bump=lambda p, n: .0007 * np.abs(np.sin((p[:, 0] + p[:, 1] + p[:, 2]) * 700)))

av.part('trunk', (union(body, stub, k=.03), INK(SNOW, .026, where=lambda s: np.clip(np.where((s.p[:, 1] < HEM) | (s.p[:, 1] > .138), 1, np.clip((-.006 - at(front)(s.p)) / .02, 0, 1)), 0, 1)), .9),
        (cut(opened(grow(coat_, .002), lambda x, y, z: HEM - y, .05), front, k=.004), HAPPI, 1.0, 1.1), (lapel, cloth('#f3efe6', .82, paint=eri, bump=total(fabric(), seam(lambda x, y, z: gap(x, y, z) - .021, .0007, .0005))), 1.2, 1.2), (nape, TRIM, 1),
        (rope, GOLDEN, 1.4), (tassel, Paint('#d79a35', .6, kind=HAIR, bump=hairy), 1.2), step=.0034, reach=.10)

# ---- 袖、腕、脚 ----
hem = rig.wrist - rig.lower * .215
mouth_ = plane(hem - rig.lower * .008, rig.lower)
pipe = union(capsule(rig.shoulder + rig.upper * .010, rig.elbow, .114, .108), capsule(rig.elbow, hem + rig.lower * .05, .108, .128), k=.05)


def slack(x, y, z):
    """袖のしわ。ひじの内側へ集まり、袖口は広がって波打つ。"""
    x, y, z = np.broadcast_arrays(x, y, z)
    p = np.stack([x, y, z], -1).reshape(-1, 3).astype(float)
    t = ((p - rig.elbow) @ rig.upper)
    a = np.arctan2(p[:, 2], (p - rig.elbow) @ unit((.8, .6, 0)))
    inner = .5 + .5 * np.cos(a - 1.2)
    fold = np.sin(t * 74 + 1.1 * np.sin(a * 2 + .5) + a * .8) * np.exp(-(t / .11) ** 2) * (.35 + .65 * inner)
    wave = np.sin(a * 5 + 1.4 * np.sin(a * 2) + t * 9) * smooth(t, -.06, .12)
    return (.006 + .0085 * fold + .0060 * wave).reshape(np.shape(x)).astype(F)


wide_arm = both(lambda x, y, z: pipe(x, y, z) - slack(x, y, z), mouth_, k=.004)


def cuff(s):
    d = at(mouth_)(s.p)
    s.mix(edge(-.030 - d), '#f3efe6', team=0)
    s.mix(edge(np.abs(d + .037) - .0020), '#f3efe6', team=0)


av.part('arm', (arm_body, INK(comb=tuple(rig.lower * .9), where=lambda s: np.clip((at(mouth_)(s.p) + .020) / .02, 0, 1) * np.clip((.18 - at(mouth_)(s.p)) / .05, .25, 1)), .8, .8), (opened(grow(wide_arm, .0075), mouth_, .09), cloth((1, 1, 1), .80, team=1, paint=cuff, bump=total(fabric(), seam(lambda x, y, z: mouth_(x, y, z) + .031, .0009, .0009))), 1.1, 1.1), step=.0032, reach=.09)
av.part('leg', (leg_body, INK(comb=tuple(rig.shin * .9), long=.020), .8, .8), step=.0034, reach=.1)
foot = union(ellipsoid((0, -0.040, 0.060), (0.104, 0.074, 0.160)), ellipsoid((0, 0.02, -0.010), (0.092, 0.090, 0.092)), *[ellipsoid((x, -.052, z), (.030, .046, .040)) for x, z in ((-.062, .168), (-.021, .196), (.021, .196), (.062, .168))], k=0.030)
foot = both(foot, above(-0.106), k=0.02)
pads = union(ellipsoid((0, -0.104, 0.050), (0.052, 0.008, 0.052)), *[ellipsoid((x, -0.090, z), (0.017, 0.014, 0.018)) for x, z in ((-0.062, 0.176), (-0.021, 0.206), (0.021, 0.206), (0.062, 0.176))])
claws = union(*[capsule((x, -.070, z), (x * 1.04, -.088, z + .022), .0085, .003) for x, z in ((-.062, .192), (-.021, .222), (.021, .222), (.062, .192))])
toes = 1.16
av.part('shoe', *enlarged([(foot, INK('#1d1b20', long=.016, comb=(0, -.3, .8), where=lambda s: np.clip((s.p[:, 1] + .095) / .03, 0, 1)), .9), (pads, Paint('#a5636c', .6, bump=leather)), (claws, Paint('#57504f', .35), 1.4)], toes, (0, -.108, 0)), step=.003, reach=.06)
hand(av, INK(long=.009, comb=(0, 0, .8), where=lambda s: np.clip(-s.n[:, 1] * 1.6, 0, 1)), nail=Paint('#57504f', .35), big=1.16)
