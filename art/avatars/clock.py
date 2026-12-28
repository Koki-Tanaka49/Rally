"""クロック卿。文字盤の顔と山高のシルクハット、燕尾服の時計紳士。"""
from kit import *
from garments import *
from cloths import *
from hands import hand
from human import body
from rig import Rig
from shoes import dress
from physique import Physique
from studio import Avatar

rig = Rig(.196)
avatar = av = Avatar('clock', rig, detail=0.85)
av.physique = Physique(rig, Rig(.176, .050, hip=.094, seat=-.500, arm=.525, leg=.635), wide={-.32: .82}, deep={-.32: .86, 0: .92}, arm=(.86, .86, .92), leg=(.88, .84, .88), head=1.10)
VELVET = cloth('#3a1c49', .66, bump=fabric(drift=.0002))
SATIN = Paint('#121018', .30, bump=lambda p, n: .0004 * noise(p, 30))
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
feather = turn(ribbon([(-0.105, 0.20, 0.060), (-0.150, 0.31, 0.030), (-0.160, 0.42, -0.030), (-0.130, 0.49, -0.100)], .032, .003, up=(1, 0, .5), n=26, taper=([0, .3, .8, 1], [.3, 1, .8, .1])), 'z', -.10, (0, .16, 0))
av.part('head', (cut(case, glasscut, k=.002), BRASS, 1.2), (bezel, BRASS, 1.4), (studs, COPPER, 1.4), (back, COPPER, 2.6), (crownwheel, BRASS, 2.6), (moustache, mat('#120b08', .3, grain=HAIR), 1.6),
        (hat, FELT, 1.0), (brimshape, FELT, 1.2), (hatband, TEAMCLOTH, 1.0), (g1, BRASS, 5), (g2, COPPER, 5), (feather, TEAMCLOTH, 2.2),
        (union(capsule((0, -0.150, 0), (0, -0.215, -0.02), .030, .038), torus((0, -.160, 0), .034, .010, 'y'), torus((0, -.186, -.01), .037, .010, 'y')), DARKSTEEL), step=0.0036)
av.part('visor', (cylinder((0, 0.020, 0.074), 0.1462, 0.0050, 'z', 0.0025), mat('#000000', .05), 1.4))


# ---- 体と、中に着るもの ----
B = body(rig, muscle=.50, leg=.96)
waistline = loft([[-.52, .160, .124, .0], [-.42, .156, .124, .004], [-.32, .142, .118, .010], [-.20, .158, .128, .014], [-.08, .176, .134, .012], [.02, .160, .112, .0], [.08, .110, .08, 0]], 2.3)
# 上着を先に縫い、中の服はその内側に収める。
tube = union(both(grow(B, .016), above(-.56), below(.20), k=.01), waistline, k=.04)
coat, sleeve_, whole = top(rig, 'clock-coat', B, tube, hem=-.455, neck=.150, end=.052, extra=.020, wide=.012, sleeve=(.03, .06), arm_wide=.03, gravity=.5)
chest = both(grow(coat, -.0125), below(.140), above(-.450), k=.006)
vneck = lambda x, y, z: np.maximum(np.abs(x) - .30 * np.clip(y + .070, 0, 1), -z)
point = lambda x, y, z: -.432 + .0 * z - y - .30 * np.clip(.055 - np.abs(np.abs(x) - .040), 0, 1) * (z > 0)
vest = both(cut(grow(chest, .0068), vneck, k=.004), point, below(.120), k=.005)
diamond = lambda p, n: .0016 * np.minimum(np.abs(np.sin((p[:, 0] + p[:, 1]) * 62)), np.abs(np.sin((p[:, 0] - p[:, 1]) * 62))) ** .5
front = lambda x, y, z: x + (z < 0) * 1
QUILT = cloth((1, 1, 1), .58, team=1, bump=total(diamond, seam(front, .0012, .0012), seam(lambda x, y, z: vneck(x, y, z) - .007, .0008, .0007)))


buttons = union(*[ellipsoid(onto(vest, .012, -.115 - .060 * i), (.0092, .0092, .0050)) for i in range(5)])
shirt = both(chest, lambda x, y, z: np.abs(x) - .11, above(-.13), ahead(.0), below(.13), k=.004)
collar_ = both(shell(loft([[.080, .098, .088, .004], [.130, .076, .078, .008], [.205, .072, .078, .018]], 2.0), .0055), lambda x, y, z: y - .196 + .9 * np.clip(.045 - np.abs(x), 0, 1) * (z > 0), above(.095), k=.004)
necktube = both(grow(B, .002), above(.05), below(.165), lambda x, y, z: np.abs(x) - .10, k=.004)
# 幅広の絹のタイ。結び目の下で左右に重なり、胸へ流れる。
knot_ = onto(chest, 0, .100, .010)
puff = lambda p, n: .0022 * np.sin(p[:, 0] * 330 + 6 * np.sin(p[:, 1] * 26)) + .0008 * noise(p * [3, 1, 1], 40)
fall = both(union(*[turn(ellipsoid(onto(chest, s * .013, .030, .012), (.036, .066, .013)), 'z', s * .16, (0, .10, 0)) for s in (-1, 1)], k=.004), below(.095), k=.004)
wings_ = mirror(turn(ellipsoid(knot_ + (.036, .012, -.012), (.036, .021, .015)), 'z', .22, tuple(knot_)))
cravat = union(ellipsoid(knot_ + (0, .006, .002), (.021, .023, .015)), wings_, k=.006)
SILK_ = Paint('#efe8d8', .42, kind=CLOTH, bump=puff)
pin = onto(fall, 0, .052)
gem = [(torus(tuple(pin + (0, 0, .001)), .0125, .0032, 'z'), BRASS, 1.6), (ellipsoid(pin + (0, 0, .002), (.0105, .0105, .0062)), LAMP, 1.6)]

# ---- 燕尾服 ----
gap = lambda x, y, z: np.maximum(np.abs(x) - .016 - .33 * np.clip(y + .185, 0, 1) - 1.5 * np.clip(-.225 - y, 0, 1) ** 1.12, -z - .01)
back_ = lambda x, y, z: x + (z > 0) * 1
panel = lambda x, y, z: np.abs(x) - .060 - .30 * np.clip(y + .33, 0, 1) ** 1.3 + (z > 0) * 1
COAT = VELVET.but(bump=total(VELVET.bump, seam(back_, .0011, .0010), seam(panel, .0011, .0009)))
body_ = cut(coat, gap, k=.004)
# 襟は、肩から前の合わせまで細くなる一枚の絹。刻みを入れる。
wide_ = lambda y: .020 + .22 * np.clip(y + .19, 0, .20)
notch = lambda x, y, z: np.abs(y - .052 - .25 * (np.abs(x) - .10)) - .0055 - .10 * np.clip(np.abs(x) - .118, 0, 1)
lapel = both(grow(coat, .0065), lambda x, y, z: np.abs(gap(x, y, z) - wide_(y)) - wide_(y), above(-.190), below(.146), lambda x, y, z: -z, k=.004)
lapel = cut(lapel, both(notch, lambda x, y, z: .112 - np.abs(x), k=.002), k=.003)
piping = both(grow(coat, .0035), lambda x, y, z: np.abs(gap(x, y, z) - .0035) - .0030, above(-.44), ahead(-.005), lambda x, y, z: (y + .190), k=.0015)
collar = both(shell(loft([[.090, .140, .108, -.010], [.125, .106, .098, .000], [.180, .094, .094, .010]], 2.1), .0085), above(.095), lambda x, y, z: y - .172 + .9 * np.clip(z - .0, 0, 1), lambda x, y, z: z - .050 - .35 * np.clip(np.abs(x) - .07, 0, 1), k=.006)
fasten = mirror(ellipsoid(onto(coat, .034, -.208), (.0110, .0110, .0060)))
# 肩章。上着の丸みに沿う板。
board = mirror(both(grow(whole, .0075), lambda x, y, z: np.maximum(np.abs(z + .008) - .031, np.maximum(.122 - x, x - .214)), between(.02, .125), k=.006))
board_rim = mirror(both(grow(whole, .0100), lambda x, y, z: np.abs(np.maximum(np.abs(z + .008) - .0275, np.maximum(.1255 - x, x - .2100))) - .0028, between(.02, .125), k=.002))
link = curve([tuple(onto(vest, .012, -.235, .006)), tuple(onto(vest, .050, -.290, .008)), tuple(onto(vest, .092, -.262, .007))], 15)
chain = union(*[torus(tuple(p), .0062, .0017, 'z' if i % 2 else 'y') for i, p in enumerate(link)])
fob = [(cylinder(tuple(link[-1] + (.004, -.016, .001)), .0165, .0050, 'z', .003), BRASS, 1.5)]
av.part('trunk', (body_, sewn(coat, COAT), 1.1, 1.1), (vest, QUILT, 1.1, 1), (buttons, BRASS, 1.6), (shirt, cloth('#eee7d8', .7), .8, .7), (collar_, Paint('#f2ecdf', .5, kind=CLOTH), 1.2, .8), (necktube, cloth('#17131c', .8), .7, .5),
        (fall, SILK_, 1.4, 1.1), (cravat, SILK_, 1.6, 1.1), *gem, (lapel, SATIN, 1.3, 1.1), (piping, BRASS, 1.2, .8), (collar, VELVET, 1.2, 1), (fasten, BRASS, 1.6), (board, SATIN, 1.2), (board_rim, BRASS, 1.2), (chain, BRASS, 1.4, .7), *fob, step=.0030, reach=.10)

# 燕の尾。腰の丸みから続く一枚が、裾へ向けて細くなり、中央で割れる。
around = loft([[-1.05, .150, .222, -.02], [-.90, .168, .214, -.016], [-.72, .182, .198, -.010], [-.56, .186, .176, -.004], [-.48, .180, .156, .0], [-.40, .164, .140, .002], [-.34, .152, .128, .006]], 2.2)


def swallow(x, y, z):
    a = np.abs(np.arctan2(x, -(z + .0) + 1e-6))
    t = np.clip((-.40 - y) / .60, 0, 1)
    edge_ = (a - np.interp(t, [0, .25, .7, 1], [1.62, 1.25, .78, .46]).astype(F)) * .17
    slit = .0035 + .030 * np.clip(t - .1, 0, 1) - np.abs(x)
    tip_ = -1.000 + 2.2 * np.clip(np.abs(np.abs(x) - .055) - .0, 0, 1) ** 1.6 - y
    return smax(smax(smax(edge_, slit, .006), tip_, .010), y + .372, .004)


wavy = lambda x, y, z: around(x, y, z) - .010 * np.clip((-.50 - y) / .4, 0, 1) * np.cos(np.arctan2(x, -z) * 9)
tail = both(shell(wavy, .0036), swallow, k=.003)
hem_ = both(shell(wavy, .0052), swallow, lambda x, y, z: -.0075 - swallow(x, y, z), lambda x, y, z: y + .46, k=.002)
cols = [[(s * .070, y, z) for y, z in ((-.375, -.130), (-.480, -.155), (-.620, -.182), (-.760, -.202), (-.890, -.214), (-1.000, -.220))] for s in (-1, 1)]
av.soft('tails', 'body', cols, (tail, VELVET, 1.2, 1), (hem_, BRASS, 1, .7), (mirror(ellipsoid((.062, -.398, -.136), (.0115, .0115, .008))), BRASS, 1.4), step=.0030, spring=.05, weight=1.1)

# ---- 袖 ----
turnup = place(both(shell(loft([[-.205, .064, .066, 0], [-.160, .062, .064, 0], [-.105, .060, .062, 0]], 2.0), .0060), between(-.182, -.108), k=.005), rig.forearm)
turnup_rim = place(both(shell(loft([[-.205, .064, .066, 0], [-.160, .062, .064, 0], [-.105, .060, .062, 0]], 2.0), .0078), lambda x, y, z: np.abs(y + .116) - .0032, k=.002), rig.forearm)
linen = place(both(loft([[-.225, .047, .048, 0], [-.150, .046, .047, 0]], 2.0), between(-.208, -.155), k=.005), rig.forearm)
studs_ = place(union(*[ellipsoid((.0655, -.132 - i * .020, 0), (.0050, .0075, .0075)) for i in range(3)]), rig.forearm)
av.part('arm', (sleeve_, sewn(sleeve_, VELVET), 1.1, 1), (turnup, SATIN, 1.2, 1), (turnup_rim, BRASS, 1, .7), (linen, Paint('#f2ecdf', .5, kind=CLOTH), 1.1, .8), (studs_, BRASS, 1.5, .8), step=.0030, reach=.08)

# ---- 細身のズボン。脇に絹の帯が通る ----
hips_tube = union(both(grow(B, .013), below(-.34), k=.01), loft([[-.60, .10, .10, .0], [-.52, .158, .124, .0], [-.42, .154, .120, .0], [-.36, .146, .112, .0]], 2.3), k=.04)
pants = trousers(rig, 'clock-leg', B, hips_tube, waist=-.415, end=.060, extra=(.018, .035), wide=.018, gravity=.7, stiff=14, edge=.0095, step=.0036)


def braid(s):
    q = limb_axis(rig, s.p)
    s.mix(edge(np.abs(q[:, 2]) - .0105) * (q[:, 0] > 0), '#08070b', rough=.25)
    s.mix(edge(np.abs(np.abs(q[:, 2]) - .0135) - .0016) * (q[:, 0] > 0), BRASS[0], rough=.35, metal=1)


av.part('leg', (pants, sewn(pants, cloth('#26222f', .78, paint=braid)), 1, 1.1), step=.0030, reach=.09)
hand(av, Paint('#f0eadc', .62, kind=CLOTH, bump=lambda p, n: .0006 * noise(p, 60) + .00015 * noise(p, 420)))
dress(av, Paint('#0c0a0e', .13), Paint('#4a2c18', .5), spat=cloth('#e9e2d2', .72), button=BRASS)
