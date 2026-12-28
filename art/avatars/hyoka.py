"""氷華。氷の結晶を冠とマントにした、極北の騎士。"""
from kit import *
from garments import *
from cloths import *
from hands import hand
from human import body
from rig import Rig, local, place
from shoes import greaved
from physique import Physique
from studio import Avatar

rig = Rig(.200)
avatar = av = Avatar('hyoka', rig, detail=0.65)
av.physique = Physique(rig, Rig(.190, .050, hip=.106, seat=-.525, arm=.50, leg=.635), wide={-.34: .88}, deep={-.34: .90, 0: .97}, arm=(.95, .92, .94), leg=(.95, .92, .92), head=.95)
brushed = lambda p, n: .00022 * noise(p * [1, .12, 1], 380) + .0002 * noise(p, 60)


def frosted(s):
    """上を向いた面ほど白く、陰は青く沈む。"""
    s.mix(np.clip(s.n[:, 1] * .8, 0, 1) * .5, (.86, .93, 1.0))
    s.mix(np.clip(-s.n[:, 1] * .8 + .1, 0, 1) * .5, (.30, .42, .62))


PLATE = Paint((.66, .76, .88), .30, .42, bump=brushed, paint=frosted)
NAVYPLATE = Paint((.055, .095, .20), .30, .50, bump=brushed)
SILVER = Paint((.84, .89, .95), .24, .75, bump=brushed)
GOLD = Paint((.92, .72, .38), .24, 1.0)


def clear(s):
    """面の向きごとに濃さの変わる、澄んだ氷。内側に淡いひびが走る。"""
    f = np.sin(s.n @ np.array((12.9, 7.2, 9.7), F)) * .5 + .5
    s.color *= (.62 + .55 * f)[:, None]
    s.mix(np.clip(s.n[:, 1] * .9, 0, 1) * .5, '#e6f6ff')
    a, b = cells(s.p + .012 * noise(s.p, 30)[:, None], 22)
    s.mix(np.clip(1 - (b - a) * 9, 0, 1) * .28, '#ffffff')
    s.mix(np.clip(noise(s.p, 55, 4) - .25, 0, 1) * .6, '#d8f0ff')


ICE = Paint('#5fb0e2', .08, kind=CRYSTAL, paint=clear, bump=lambda p, n: .0006 * noise(p, 60))
DEEPICE = ICE.but(color='#6fbdea')
MAIL = Paint((.24, .27, .33), .40, 1.0, kind=SCALES, bump=mail, paint=mail_paint)
SUIT = cloth('#1b2133', .75)

# ---- 兜 ----
skull = union(ellipsoid((0, 0.030, -0.006), (0.118, 0.138, 0.140)), ellipsoid((0, -0.070, 0.036), (0.078, 0.078, 0.096)), k=.06)
ridge = both(grow(skull, .012), lambda x, y, z: np.abs(x) - .010 - .05 * np.clip(.16 - y, 0, 1) * (z > 0) * .3, above(.030), k=.010)
slit = union(turn(box((.040, .012, .15), (.046, .0085, .10), .004), 'z', .20, (.0, .012, 0)), k=.002)
slit = union(mirror(slit), box((0, -.040, .15), (.0052, .060, .08), .002))
helm = cut(skull, slit, k=.004)
helm = groove(helm, lambda x, y, z: y + .036 - .75 * np.abs(x) + .3 * np.clip(-z, 0, 1), .0024, .007)
breaths = mirror(union(*[turn(box((.044 + .012 * i, -.066 - .016 * i, .12), (.013, .0026, .06), .001), 'z', .45, (.044, -.07, 0)) for i in range(3)]))
glowing = both(grow(skull, -.012), ahead(.05), between(-.085, .05), k=.004)
wing = [mirror(both(turn(polygon([[-.03, 0], [.020, -.012], [.150 + .030 * i, .055 + .055 * i], [.060, .040 + .012 * i]], .0050, .003, 'x', .124 + .006 * i), 'y', 0), k=.001)) for i in range(3)]
wings = union(*[mirror(turn(polygon([[.0, .006 * i], [-.018, .032 + .010 * i], [-.165 - .012 * i, .066 + .062 * i], [-.105, .020 + .040 * i]], .0050, .003, 'x', 0) if False else plume, 'z', 0)) for i, plume in enumerate(
    [(lambda i: lambda x, y, z: turn(ellipsoid((.128 + .004 * i, .040 + .020 * i, -.105 - .012 * i), (.0085, .020, .105 + .012 * i)), 'x', .42 + .24 * i, (.128, .030, -.010))(x, y, z))(i) for i in range(4)])], k=.003)
crown = union(*[crystal((.092 * np.sin(a), .105, -.02 + .098 * np.cos(a)), (.150 * np.sin(a) * s, .105 + .175 * s, -.03 + .15 * np.cos(a) * s), .018 * s) for a, s in ((0, 1.0), (.62, .78), (-.62, .78), (1.25, .92), (-1.25, .92), (2.0, .8), (-2.0, .8), (2.75, 1.05), (-2.75, 1.05))])
band = both(shell(grow(skull, .001), .012), lambda x, y, z: np.abs(y - .094 - .25 * z) - .011, k=.004)
plume = None
gorget = tiers(loft([[-.225, .118, .112, .004], [-.12, .080, .088, .016]], 2.0), .034, .006, -.12)
av.part('head', (helm, PLATE, 1.7), (cut(ridge, slit, k=.003), SILVER, 1.4), (glowing, LAMP, .6), (both(breaths, grow(skull, .0015), k=.001), BLACK, .8), (wings, SILVER, 1.2), (crown, ICE, 1.2), (band, GOLD, 1.0), (ellipsoid((0, .104, .150), (.013, .020, .010)), LAMP, 1.4), (gorget, NAVYPLATE, 1.0), step=.0030, reach=.07)

# ---- 体と、鎧の下に着るもの ----
B = body(rig, muscle=.60, vshape=.5, leg=.97)
U, L, T, S = (local(B, m, r) for m, r in ((rig.upperArm, .09), (rig.forearm, .075), (rig.thighs, .13), (rig.shins, .095)))
barrel = loft([[-.500, .164, .132, .002], [-.44, .152, .124, .004], [-.36, .140, .118, .008], [-.24, .158, .132, .014], [-.10, .180, .148, .014], [.0, .172, .130, .004], [.08, .118, .09, .0]], 2.3)
torso = union(both(grow(B, .009), below(.17), above(-.52), lambda x, y, z: np.abs(x) - .195, k=.02), barrel, k=.05)
side = rig.shoulder[0] + .024
av.part('trunk', (both(grow(B, .004), above(-.52), below(.20), lambda x, y, z: np.abs(x) - side - .004, k=.003), MAIL, .9, .9), step=.0032, reach=.10)
av.part('arm', (both(grow(B, .004), lambda x, y, z: side - .004 - x, union(capsule(rig.shoulder, rig.elbow, .16, .12), capsule(rig.elbow, rig.wrist, .11, .06)), plane(rig.wrist + rig.lower * .012, rig.lower), k=.003), limbwise(rig, MAIL), .9, .9), step=.0032, reach=.08)
pants_tube = union(both(grow(B, .010), below(-.34), k=.01), loft([[-.58, .10, .10, .0], [-.50, .156, .122, .0], [-.40, .150, .116, .0]], 2.3), k=.04)
av.part('leg', (both(pants_tube, lambda x, y, z: -x, below(-.40), union(capsule(rig.hip, rig.knee, .17, .12), capsule(rig.knee, rig.ankle, .12, .09)), plane(rig.ankle - rig.shin * .02, rig.shin), k=.004), limbwise(rig, MAIL, 'leg'), .9, .9), step=.0032, reach=.10)

# ---- 胸当て。中央に稜線が立ち、脇へ筋が流れる ----
arch = lambda x, y, z: y - .062 + 1.9 * np.clip(np.abs(x) - .105, 0, 1) - .3 * np.clip(-z, 0, .1)
waistcut = lambda x, y, z: -.262 - .10 * np.clip(.10 - np.abs(x), 0, .1) * (z > 0) - y
keel = lambda x, y, z: .012 * np.exp(-(x / .030) ** 2) * (z > 0) * np.clip((y + .30) / .1, 0, 1)
breast = both(lambda x, y, z: torso(x, y, z) - .012 - keel(x, y, z), arch, waistcut, k=.010)
flute = lambda x, y, z: y + .150 - .62 * np.abs(x) + 1.1 * x * x
breast = groove(groove(breast, flute, .0024, .006), lambda x, y, z: flute(x, y, z) - .030, .0018, .005)
rimmed = lambda line, y0, y1: both(lambda x, y, z: torso(x, y, z) - .0155 - keel(x, y, z), lambda x, y, z: np.abs(line(x, y, z) + .005) - .0048, between(y0, y1), k=.003)
edge1, edge2 = rimmed(arch, -.24, .2), rimmed(waistcut, -.30, -.2)
inlay = both(lambda x, y, z: torso(x, y, z) - .0145 - keel(x, y, z), lambda x, y, z: np.abs(flute(x, y, z) - .015) - .0050, arch, lambda x, y, z: np.abs(x) - .150, k=.002)
PITCH = .052
part_ = lambda x, y, z: ((y + .47 + .30 * np.abs(x) * 0) / PITCH) % 1
lame = both(lambda x, y, z: (torso(x, y, z) - .0050 - .0065 * (1 - part_(x, y, z))) * .9, between(-.470, -.235), k=.005)
lame_rim = both(lambda x, y, z: torso(x, y, z) - .0125, lambda x, y, z: np.abs(part_(x, y, z) - .09) * PITCH - .0022, between(-.468, -.262), k=.0012)


def petal(l, w, a, off=0.0):
    c, s = np.cos(a), np.sin(a)
    return lambda x, y, z: (lambda u, v: np.maximum(np.abs(u) * l / w + np.abs(v - l * .55) - l * .52, 0 * u - 1) * w / l * .9)(x * c + (y + .052) * s, -x * s + (y + .052) * c)


face_ = lambda h: lambda x, y, z: torso(x, y, z) - h - keel(x, y, z)
flake = both(face_(.0210), union(*[petal(.056, .013, a) for a in np.arange(6) * np.pi / 3], *[petal(.036, .008, a + np.pi / 6) for a in np.arange(6) * np.pi / 3]), ahead(0), k=.003)
heart = onto(face_(.018), 0, -.052, .002)
sash = both(grow(torso, .0120), between(-.505, -.452), k=.007)
buckle = both(grow(torso, .0180), lambda x, y, z: np.abs(x) + np.abs(y + .478) * 1.1 - .036, ahead(0), k=.004)
collar = both(shell(loft([[.070, .150, .124, -.010], [.120, .124, .116, -.008], [.200, .140, .136, -.014]], 2.1), .0065), lambda x, y, z: y - .135 - .42 * np.clip(-z + .02, 0, .12), above(.072), lambda x, y, z: z - .078 - .4 * np.abs(x), k=.005)
collar_rim = both(shell(loft([[.070, .150, .124, -.010], [.120, .124, .116, -.008], [.200, .140, .136, -.014]], 2.1), .0088), lambda x, y, z: np.abs(y - .131 - .42 * np.clip(-z + .02, 0, .12)) - .0036, lambda x, y, z: z - .074 - .4 * np.abs(x), k=.002)
brooch = mirror(ellipsoid(onto(torso, .118, .060, .014), (.019, .019, .011)))
av.part('torso', (breast, PLATE, 1.3, 1.1), (edge1, GOLD, 1.1, .8), (edge2, GOLD, 1.1, .8), (inlay, TEAM, 1.2, .8), (lame, NAVYPLATE, 1.1), (lame_rim, SILVER, 1, .7), (flake, ICE, 1.5), (ball(heart, .0105), LAMP, 1.6), (sash, TEAM.but(rough=.55, kind=LEATHER, bump=leather), 1.1), (buckle, GOLD, 1.4),
        (collar, SILVER, 1.4), (collar_rim, GOLD, 1.1, .7), (brooch, GOLD, 1.4), step=.0029, reach=.08)

# ---- 草摺。腰から開く、花びらのような板 ----
hipline = union(both(grow(B, .022), between(-.70, -.42), lambda x, y, z: np.abs(x) - .30, k=.01), loft([[-.66, .212, .176, .0], [-.56, .196, .160, 0], [-.46, .172, .142, 0]], 2.3), k=.05)
around = lambda x, z, mid: np.abs(np.angle(np.exp(1j * (np.arctan2(x / .19, z / .155) - mid)))).astype(F)


def fauld(mid, w, y1, y0, h):
    out = lambda x, y, z: (around(x, z, mid) - w * (1 - .55 * np.clip((y1 - .050 - y) / (y1 - y0), 0, 1) ** 2.2)) * .17
    return both(shell(grow(hipline, h), .0045), lambda x, y, z: y - y1, lambda x, y, z: y0 - y, out, k=.004), out


sheets, rims_ = [], []
for mid, w, y0, h in ((.62, .50, -.640, .010), (-.62, .50, -.640, .010), (1.62, .52, -.660, .003), (-1.62, .52, -.660, .003), (2.62, .50, -.630, .010), (-2.62, .50, -.630, .010)):
    f, out = fauld(mid, w, -.468, y0, h)
    sheets.append(groove(f, lambda x, y, z, m=mid: around(x, z, m) * .17 - .0012, .0014, .004))
    rims_.append(both(shell(grow(hipline, h), .0062), lambda x, y, z, o=out, y0=y0: np.abs(np.maximum(o(x, y, z), y0 - y) + .0035) - .0034, below(-.475), k=.0015))
av.part('pelvis', (union(*sheets), PLATE, 1.1), (union(*rims_), GOLD, 1, .7), step=.0030, reach=.08)
# 雪の結晶のように先が割れたマント。
cols = [[(x, .070, -.140), (x * 1.15, -.110, -.200), (x * 1.32, -.300, -.235), (x * 1.5, -.500, -.258), (x * 1.7, -.700, -.275), (x * 1.9, -.900, -.290), (x * 2.0, -1.10, -.300)] for x in (-.150, 0, .150)]


def sheet(thick, off=0.0):
    def f(x, y, z):
        t = np.clip(-(y - .075) / 1.18, 0, 1)
        half = .190 + .150 * t
        zc = -.142 - .165 * t ** .6 + .055 * np.clip(np.abs(x) - .10, 0, 1) * 3 - .012 * np.cos(x / half * 14) * t - off
        edge = .5 * np.abs((x / half * 3.0 + 10.5) % 1 - .5)
        hem = -1.135 + .26 * edge * 1.1 - y + .25 * (np.abs(x) / half) ** 2 * .3
        return np.maximum(np.maximum(np.abs(z - zc) * .82 - thick, np.abs(x) - half), np.maximum(hem, y - .080)) * .8
    return f


front = sheet(.0052)


def snow(s):
    """背に大きな雪の結晶、裾へ向けて散る雪。"""
    x, y = s.p[:, 0], s.p[:, 1] + .46
    a, r = np.arctan2(x, y), np.hypot(x, y)
    k = np.abs((a / (np.pi / 3) + .5) % 1 - .5) * np.pi / 3
    u, v = r * np.cos(k), r * np.sin(k)
    d = np.maximum(v - .0055, u - .165)
    for at_, l in ((.052, .030), (.090, .042), (.126, .026)):
        t = np.clip(((u - at_) * .5 + v * .866), 0, l)
        d = np.minimum(d, np.hypot(u - at_ - t * .5, v - t * .866) - .0045)
    s.mix(edge(d, .0015), (1, 1, 1), team=1)
    low = np.clip((-s.p[:, 1] - .55) / .5, 0, 1)
    s.mix(low * .55, '#9fd0ee')
    a_, b_ = cells(s.p * [1, 1, 0], 26)
    s.mix(np.clip((.16 - a_) * 14, 0, 1) * np.clip(low * 2 - .3, 0, 1), '#ffffff')


CAPE = cloth('#e8eef6', .60, paint=snow, bump=total(fabric(), lambda p, n: .0016 * noise(p * [3, .5, 1], 14)))
LINING = Paint((1, 1, 1), .58, team=1, kind=CLOTH, bump=fabric())
av.soft('cape', 'body', cols, (sheet(.0050, .0050), CAPE, .9), (sheet(.0050, -.0055), LINING, .8), (both(sheet(.0052, .0095), lambda x, y, z: y + .86 + .10 * np.abs(((x * 9) % 1) - .5), k=.002), DEEPICE, .7), step=.0038, spring=.02, weight=1.0, reach=.04)
# ---- 肩当てと籠手 ----
def pauldron(i):
    c = ellipsoid((-.004, .205 - .046 * i, 0), (.098 - .006 * i, .074, .096 - .005 * i))
    line = lambda x, y, z: .196 - .046 * i - y - .30 * x
    return both(shell(c, .0055), line, lambda x, y, z: -.030 - x, k=.004), both(shell(c, .0072), lambda x, y, z: np.abs(line(x, y, z) + .004) - .0036, lambda x, y, z: -.026 - x, k=.002)


ps = [pauldron(i) for i in range(4)]
rerebrace = both(shell(grow(U, .010), .0045), between(-.165, .02), lambda x, y, z: -.010 - x, k=.004)
av.part('upperArm', (ps[0][0], PLATE, 1.3, 1.1), (ps[1][0], NAVYPLATE, 1.1), (ps[2][0], PLATE, 1.1), (ps[3][0], NAVYPLATE, 1.1), (union(*[p[1] for p in ps]), GOLD, 1, .8), (rerebrace, PLATE, 1.1),
        (union(crystal((.060, .250, 0), (.176, .385, -.028), .026), crystal((.070, .236, .040), (.180, .310, .046), .019), crystal((.070, .236, -.046), (.166, .330, -.098), .020)), ICE, 1.3), step=.0028, reach=.07)
sleeve_ = lambda h: loft([[-.225, .058, .060, 0], [-.170, .049, .051, 0], [-.05, .053, .056, 0], [.06, .060, .063, .0], [.150, .062, .066, .0]], 2.05)
cuff = both(shell(union(grow(L, .010), sleeve_(0), k=.01), .0055), between(-.215, .140), k=.004)
cuff = groove(cuff, lambda x, y, z: y + .030 - .8 * np.abs(z), .0020, .005)
cuff_rim = both(shell(union(grow(L, .010), sleeve_(0), k=.01), .0072), lambda x, y, z: np.minimum(np.abs(y + .209), np.abs(y - .134)) - .0050, k=.002)
stripe_ = both(shell(union(grow(L, .010), sleeve_(0), k=.01), .0070), lambda x, y, z: np.abs(z) - .0080, lambda x, y, z: -x, between(-.17, .10), k=.002)
cop = both(shell(union(grow(L, .014), ellipsoid((0, .226, -.012), (.060, .062, .064)), k=.03), .0055), lambda x, y, z: length(x, y - .222, (z + .06) * .55) - .064, lambda x, y, z: z - .012, k=.004)
cop_rim = both(grow(cop, .0014), lambda x, y, z: np.abs(length(x, y - .222, (z + .06) * .55) - .061) - .0032, k=.001)
av.part('forearm', (cuff, PLATE, 1.3, 1.1), (cuff_rim, GOLD, 1.1, .8), (stripe_, TEAM, 1.1, .8), (cop, SILVER, 1.3), (cop_rim, GOLD, 1, .7), (crystal((.052, .035, 0), (.142, .175, 0), .0165), ICE, 1.2), step=.0028, reach=.07)

# ---- 腿当て、膝当て、すね当て ----
cuisse = both(shell(grow(T, .017), .0055), lambda x, y, z: -.020 - z - .10 * np.abs(x), between(-.215, .110), k=.006)
cuisse = groove(cuisse, lambda x, y, z: y + .06 - .8 * np.abs(x), .0022, .006)
cuisse_rim = both(shell(grow(T, .017), .0072), lambda x, y, z: -.014 - z - .10 * np.abs(x), lambda x, y, z: np.minimum(np.abs(y + .210), np.abs(y - .105)) - .0045, k=.002)
av.part('thigh', (cuisse, PLATE, 1.2, 1.1), (cuisse_rim, GOLD, 1, .8), step=.0029, reach=.08)
calf = union(grow(S, .012), ellipsoid((0, .240, .030), (.056, .062, .054)), k=.035)
greave = both(shell(calf, .0060), between(-.215, .185), k=.005)
greave = groove(groove(greave, lambda x, y, z: y - .06 - .9 * np.abs(x), .0022, .006), lambda x, y, z: np.maximum(np.abs(z + .010), 0 * x - 1), .0014, .004)
greave_rim = both(shell(calf, .0078), lambda x, y, z: np.minimum(np.abs(y + .209), np.abs(y - .180)) - .0050, k=.002)
shinline = both(shell(calf, .0078), lambda x, y, z: np.abs(x) - .0075, ahead(.0), between(-.19, .150), k=.002)
poleyn = both(shell(grow(calf, .008), .0060), lambda x, y, z: length(x / .070, (y - .240) / .068, 0 * z) * .068 - .068, lambda x, y, z: .000 - z, k=.005)
poleyn_rim = both(shell(grow(calf, .008), .0076), lambda x, y, z: np.abs(length(x / .070, (y - .240) / .068, 0 * z) * .068 - .0645) - .0034, lambda x, y, z: .000 - z, k=.002)
av.part('shin', (greave, PLATE, 1.2, 1.1), (greave_rim, GOLD, 1, .8), (shinline, TEAM, 1.1, .8), (poleyn, SILVER, 1.3), (poleyn_rim, GOLD, 1, .8), (mirror(crystal((.066, .240, .010), (.122, .315, -.012), .0155)), ICE, 1.1), step=.0029, reach=.08)
hand(av, SUIT, back=PLATE)
greaved(av, leather_=Paint('#1b2133', .6, kind=LEATHER), plates=PLATE, trim=GOLD, sole=Paint('#20242e', .7))
