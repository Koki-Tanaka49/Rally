"""コメット。金色のバイザーに会場が映り込む、重装備の宇宙飛行士。"""
from kit import *
from garments import *
from cloths import *
from hands import hand, loft_z
from human import body
from rig import Rig
from shoes import last, footprint
from physique import Physique
from studio import Avatar

rig = Rig(.226, flank=.06)
avatar = av = Avatar('comet', rig, detail=.36)
av.physique = Physique(rig, Rig(.252, .010, hip=.150, seat=-.450, arm=.40, leg=.39), wide={-.25: 1.16}, deep={-.5: 1.16, 0: 1.10}, arm=(1.16, 1.18, .98), leg=(1.12, 1.2, 1.2), head=1.14, foot=1.14)
SHELL = Paint('#e9ebed', .24, bump=lambda p, n: .00012 * noise(p, 90))
GREY = Paint('#343941', .48, bump=lambda p, n: .0002 * noise(p, 380))
GOLDVISOR = mat((1.0, 0.52, 0.12), 0.045, 1.0)
AMBER = mat('#ffb347', .4, glow=1)
GREEN = mat('#58ff9c', .4, glow=.7)

globe = ellipsoid((0, 0.030, 0.0), (0.198, 0.200, 0.205))
window = both(lambda x, y, z: length(x / 0.158, (y - 0.030) / 0.122) * 0.13 - 0.13, ahead(0.02), k=0.004)
helmet = cut(shell(grow(globe, 0), 0.020), window, k=0.012)
visor = both(ellipsoid((0, 0.030, 0.0), (0.200, 0.202, 0.208)), lambda x, y, z: length(x / 0.160, (y - 0.030) / 0.124) * 0.13 - 0.13, ahead(0.02), k=0.006)
bezel = both(shell(grow(globe, 0.010), 0.018), lambda x, y, z: np.abs(length(x / 0.158, (y - 0.030) / 0.122) * 0.13 - 0.134) - 0.008, ahead(0.02), k=0.006)
crest = both(shell(grow(globe, 0.020), 0.010), lambda x, y, z: np.abs(x) - 0.030, above(0.09), k=0.006)
lampbox = mirror(union(box((0.214, 0.110, 0.060), (0.026, 0.030, 0.052), 0.012), k=.01))
lens = mirror(cylinder((0.214, 0.110, 0.114), 0.019, 0.008, 'z', 0.005))
ear = mirror(cylinder((0.214, 0.010, -0.020), 0.056, 0.022, 'x', 0.010))
collar = union(torus((0, -0.150, 0.0), 0.150, 0.026, 'y'), torus((0, -0.186, -0.004), 0.156, 0.020, 'y'), k=0.006)
antenna = union(capsule((-0.214, 0.03, -0.05), (-0.236, 0.235, -0.085), 0.0052, 0.0035), k=.01)
av.part('head', (helmet, SHELL, 1.1), (visor, GOLDVISOR, 1.6), (bezel, GREY, 1.1), (crest, TEAM, 1.0), (lampbox, SHELL, 1.2), (lens, LAMP, 1.4), (ear, GREY, 1.0),
        (mirror(torus((0.236, 0.010, -0.020), 0.040, 0.005, 'x')), LAMP, 1.0), (collar, GREY, 1.0), (antenna, DARKSTEEL, 1), (ball((-0.236, 0.238, -0.085), 0.011), AMBER, 1.5), step=.0030, reach=.08)



# ---- 宇宙服。厚い布を、体に縫い目なく着せる ----
B = body(rig, muscle=.70, leg=1.06, arm=1.10)
barrel = loft([[-.54, .150, .130, 0], [-.44, .176, .148, .002], [-.32, .186, .156, .006], [-.18, .200, .164, .008], [-.04, .206, .162, .004], [.05, .186, .146, .0], [.12, .135, .120, 0], [.17, .11, .11, .02]], 2.4)
arms = mirror(union(capsule(rig.shoulder, rig.elbow, .088, .080), capsule(rig.elbow, rig.wrist - rig.lower * .03, .080, .064), k=.03))
legs = mirror(union(capsule(rig.hip, rig.knee, .118, .102), capsule(rig.knee, rig.ankle, .102, .084), k=.03))
trunkish = union(both(grow(B, .012), above(-.60), below(.19), k=.01), barrel, k=.05)
inner = union(trunkish, arms, legs, k=.04)
suit, sleeve_, whole = top(rig, 'comet-top', inner, grow(union(trunkish, arms, k=.045), .010), hem=-.455, neck=.160, end=.060, extra=.035, wide=.03, sleeve=(.09, .11), arm_wide=.03, gravity=.35, stiff=9)
pants = trousers(rig, 'comet-leg', inner, grow(union(both(trunkish, below(-.30), k=.01), legs, k=.045), .010), waist=-.415, end=.055, extra=(.050, .050), wide=.03, gravity=.35, stiff=9, edge=.0105, step=.0036)
soft_ = total(fabric(), lambda p, n: .0010 * noise(p, 30))
quilted = lambda t, pitch: .0030 * np.abs(np.sin(np.pi * t / pitch)) ** .5
SUIT = cloth('#e2e2dd', .70)
lin = lambda x, y, z: x + (z > 0) * 1


def arm_y(p):
    return straight(rig, p, np.zeros_like(p))[0]


def leg_y(p):
    return straight(rig, p, np.zeros_like(p), 'leg')[0]


def armband(s):
    q = arm_y(s.p)
    s.mix(edge(np.abs(q[:, 1] - .020) - .0240), (1, 1, 1), team=1)
    s.mix(edge(np.abs(np.abs(q[:, 1] - .020) - .0310) - .0024), '#2b2f36', team=0)
    s.mix(edge(np.abs(q[:, 1] + .565) - .0110), (1, 1, 1), team=1)


def legband(s):
    q = leg_y(s.p)
    s.mix(edge(np.abs(q[:, 1] - .010) - .0260), (1, 1, 1), team=1)
    s.mix(edge(np.abs(np.abs(q[:, 1] - .010) - .0335) - .0024), '#2b2f36', team=0)


ARMSUIT = SUIT.but(paint=armband, bump=total(soft_, lambda p, n: quilted(arm_y(p)[:, 1], .058), lambda p, n: seam(lambda x, y, z: x, .0012, .0012)(arm_y(p)[:, [2, 1, 0]], n) * (arm_y(p)[:, 0] < 0)))
LEGSUIT = SUIT.but(paint=legband, bump=total(soft_, lambda p, n: quilted(leg_y(p)[:, 1], .062), lambda p, n: seam(lambda x, y, z: x, .0012, .0012)(leg_y(p)[:, [2, 1, 0]], n) * (leg_y(p)[:, 0] > 0)))
BODYSUIT = SUIT.but(bump=total(soft_, lambda p, n: quilted(p[:, 1], .055)))


def ringed(f, m, y, high, t=.0095, folds_=2):
    """関節の輪。布の表面に沿わせ、じゃばらのように重ねる。"""
    rows = [both(grow(f, high), place(lambda x, yy, z, k=k: np.abs(yy - y - (k - (folds_ - 1) / 2) * t * 2.0) - t, m), place(lambda x, yy, z: np.sqrt(x * x + z * z) - .16, m), k=t * .8) for k in range(folds_)]
    return union(*rows, k=.0015)


def padded(f, m, where, high):
    """布の上に載せる硬い当て物と、その縁取り。where は手足の座標での輪郭（内側が負）。"""
    near = lambda x, y, z: np.maximum(where(x, y, z), np.sqrt(x * x + z * z) - .16)
    return both(grow(f, high), place(near, m), k=.009), both(grow(f, high * .72), place(lambda x, y, z: np.maximum(near(x, y, z) - .0065, -near(x, y, z) - .02), m), k=.004)


# ---- 胸の硬い胴着と、計器、背中の生命維持装置 ----
hard = both(grow(suit, .0125), above(-.215), below(.120), lambda x, y, z: np.abs(x) - .175 + .12 * np.clip(-.05 - y, 0, 1), k=.018)
hard = groove(groove(hard, lambda x, y, z: np.abs(x) - .118, .0022, .007), lambda x, y, z: y + .165, .0022, .007)
hard_rim = both(grow(suit, .0165), lambda x, y, z: np.abs(y + .205) - .0070, lambda x, y, z: np.abs(x) - .150, k=.005)
base = onto(hard, 0, -.060)[2]
console = box((0, -.060, base + .012), (.088, .058, .026), .012)
f_ = base + .038
console = cut(console, box((.034, -.070, f_ + .002), (.040, .030, .004), .003), k=.002)
dials = union(*[cylinder((x, -.082, f_ + .003), .0125, .0070, 'z', .003) for x in (-.060, -.028)])
dials = cut(dials, *[box((x, -.074, f_ + .011), (.0012, .006, .003), .0005) for x in (-.060, -.028)], k=.001)
screen = box((.034, -.070, f_ - .0015), (.037, .027, .002), .002)
leds = union(*[box((-.064 + i * .0185, -.040, f_ + .001), (.0058, .0048, .003), .002) for i in range(3)])
toggles = union(*[capsule((-.022 + i * .018, -.020, f_), (-.022 + i * .018, -.015, f_ + .011), .0034, .0042) for i in range(5)])


def readout(s):
    """画面の波形と目盛り。"""
    x, y = s.p[:, 0] - .034, s.p[:, 1] + .070
    s.mix(1, '#04140c', glow=0)
    grid = np.minimum(np.abs((x / .0115) % 1 - .5) * .0115, np.abs((y / .0115) % 1 - .5) * .0115)
    s.mix(edge(np.abs(grid - .0057) - .0003, .0004) * .5, '#1d7f52', glow=.25)
    t = x / .034
    wave = .003 * np.sin(t * 22) + .013 * np.exp(-((t - .15) / .07) ** 2) - .008 * np.exp(-((t - .32) / .05) ** 2)
    s.mix(edge(np.abs(y - wave + .002) - .0012, .001), '#6bffae', glow=.95)


back_ = onto(suit, 0, -.140, back=True)[2]
pack = union(box((0, -.130, back_ - .062), (.158, .205, .072), .045), mirror(cylinder((.108, -.130, back_ - .118), .048, .172, 'y', .040)), k=.02)
pack = groove(groove(pack, lambda x, y, z: y + .035, .0026, .008), lambda x, y, z: y + .240, .0020, .006)
pz = back_ - .118
nozzle = mirror(cut(cylinder((.108, -.330, pz), .036, .028, 'y', .006), cylinder((.108, -.366, pz), .028, .028, 'y', .004), k=.003))
burn = mirror(cylinder((.108, -.336, pz), .027, .006, 'y', .003))
stripe = both(grow(pack, .0040), lambda x, y, z: np.abs(np.abs(x) - .038) - .0125, behind(back_ - .05), k=.003)
vents = both(grow(pack, .0015), lambda x, y, z: np.abs(((y + 1) / .0125) % 1 - .5) * .0125 - .0033, lambda x, y, z: np.abs(x) - .020, between(-.215, -.075), behind(back_ - .05), k=.001)
hose = mirror(path(curve([(.055, -.098, f_ - .012), (.115, -.185, f_ + .004), (.200, -.200, .120), (.222, -.160, -.030), (.165, -.130, back_ - .040)], 48), .0135))
ribbed = lambda p, n: .0016 * np.sin((p[:, 0] + p[:, 2] * 1.3 + p[:, 1]) * 620)
belt = both(grow(whole, .0100), between(-.352, -.312), lambda x, y, z: np.abs(x) - .24, k=.006)
buckle = box(onto(belt, 0, -.332) + (0, 0, .004), (.030, .024, .007), .005)
waist_ring = union(*[both(grow(whole, .0080), lambda x, y, z, c=c: np.abs(y - c) - .0105, lambda x, y, z: np.abs(x) - .24, k=.008) for c in (-.422, -.442)], k=.0015)
av.part('trunk', (suit, sewn(suit, BODYSUIT), 1, 1), (hard, SHELL, 1.1, 1), (hard_rim, GREY, 1, .7), (console, GREY, 1.3, 1), (dials, STEEL, 1.4), (screen, Paint('#04140c', .2, paint=readout), 1.2, 1.5), (leds, AMBER, 1.4), (toggles, STEEL, 1.4), (pack, SHELL, .9, .9), (stripe, TEAM, 1, .8), (vents, GREY, 1, .8),
        (nozzle, DARKSTEEL, 1.2), (burn, LAMP), (hose, GREY.but(bump=ribbed), 1.1, .9), (belt, TEAM.but(kind=CLOTH, rough=.6, bump=lambda p, n: .0005 * np.sin(p[:, 1] * 900)), 1.1), (buckle, STEEL, 1.4), (waist_ring, GREY, 1, .8), step=.0034, reach=.10)

# ---- 腕と脚。輪と硬い当て物を重ねる ----
wrist_ring = ringed(whole, rig.forearm, -.160, .0070, .0085, 3)
collar_ring = ringed(whole, rig.upperArm, -.145, .0070, .0085, 2)
im, um = rig.forearm, rig.upperArm
cap, cap_rim = padded(whole, um, lambda x, y, z: np.maximum(.128 - y - .35 * x + .9 * np.abs(z) * .4, .012 - x), .0140)
pad, pad_rim = padded(whole, im, lambda x, y, z: np.maximum(length(x, (y - .215) * .9) - .056, z + .010), .0120)
device = place(union(box((.078, .020, 0), (.016, .066, .040), .010), box((.066, .020, 0), (.012, .076, .048), .008), k=.004), rig.forearm)
glass_ = place(box((.0945, .024, 0), (.0022, .044, .027), .002), rig.forearm)

def watch(s):
    q = inside(im, s.p)
    y, z = q[:, 1] - .024, q[:, 2]
    s.mix(1, '#04140c', glow=0)
    for k in range(4):
        w = (.021, .014, .018, .009)[k]
        s.mix(edge(np.maximum(np.abs(y - .029 + k * .0165) - .0036, np.abs(z + .021 - w) - w), .0008), '#6bffae' if k != 2 else '#ffb347', glow=.9)


side = rig.shoulder[0] + .024
av.part('arm', (sleeve_, sewn(sleeve_, SUIT).but(paint=armband, bump=ARMSUIT.bump), 1.1, 1), (wrist_ring, GREY, 1.1, .8), (collar_ring, GREY, 1.1, .8), (cap, SHELL, 1.2, 1), (cap_rim, GREY, 1.1, .8), (pad, SHELL, 1.2, .9), (device, SHELL, 1.2, .9), (glass_, Paint('#04140c', .2, paint=watch), 1.2, 1.3), step=.0032, reach=.09)
knee_ring = ringed(pants, rig.shins, -.150, .0075, .0095, 2)
thigh_ring = ringed(pants, rig.thighs, -.120, .0075, .0095, 2)
kneepad, knee_rim = padded(pants, rig.shins, lambda x, y, z: np.maximum(length(x, (y - .240) * .86) - .072, .015 - z), .0150)
av.part('leg', (pants, sewn(pants, SUIT).but(paint=legband, bump=LEGSUIT.bump), 1, 1), (knee_ring, GREY, 1, .8), (thigh_ring, GREY, 1, .8), (kneepad, SHELL, 1.1, .9), (knee_rim, GREY, 1.1, .8), step=.0034, reach=.10)

# ---- 月面を歩く長靴 ----
boot_ = union(last(1.42, .010, -.090), loft([[-.050, .062, .076, -.018], [.000, .070, .082, -.016], [.060, .080, .088, -.010], [.100, .084, .090, -.006]], 2.2), k=.05)
seams = total(lambda p, n: .0007 * noise(p, 40), seam(lambda x, y, z: z - .070 - .7 * np.clip(y + .05, 0, .2) + 2.2 * x * x, .0014, .0016), seam(lambda x, y, z: z + .050 + .2 * y, .0014, .0014))
rise = lambda z: 1.5 * np.clip(z - .150, 0, .1) ** 2
print_ = footprint(1.42, .0090)
sole = both(lambda x, y, z: print_(x, z), lambda x, y, z: y + .070 - rise(z), lambda x, y, z: -.108 + rise(z) - y, k=.008)
sole = cut(sole, lambda x, y, z: np.maximum(np.abs(((z + 1 + .25 * np.abs(x)) % .034) - .017) - .0050, y + .092 - rise(z)), k=.003)
toe = both(grow(boot_, .0060), lambda x, y, z: .150 - z - .4 * (y + .06) + 3 * x * x, above(-.080), k=.005)
way = lambda x, y, z: z - .55 * y
straps = union(*[both(grow(boot_, .0065), lambda x, y, z, c=c: np.abs(way(x, y, z) - c) - .0110, above(-.072), k=.004) for c in (.050, .092)])
clasp = union(*[both(grow(boot_, .0125), lambda x, y, z, c=c: np.maximum(np.abs(way(x, y, z) - c) - .0135, np.abs(y + .042) - .0090), lambda x, y, z: -x, k=.004) for c in (.050, .092)])
cuff = both(grow(boot_, .0100), lambda x, y, z: np.abs(y - .090) - .0095, k=.007)
av.part('shoe', (boot_, SHELL.but(rough=.42, bump=seams), 1.2, 1.1), (toe, GREY, 1.2, .9), (sole, GREY, 1.2, .9), (straps, TEAM.but(kind=CLOTH, rough=.55), 1.2, .8), (clasp, STEEL, 1.3, .7), (cuff, GREY, 1.1, .8), step=.0030, reach=.06)
hand(av, Paint('#cfd0cc', .66, kind=CLOTH, bump=lambda p, n: .0005 * noise(p, 70) + .0002 * noise(p, 420)), back=GREY, big=1.13,
     gauntlet=[(loft_z([[-.150, .050, .046, 0], [-.105, .056, .050, 0], [-.066, .056, .044, 0], [-.044, .054, .034, 0]]), Paint('#cfd0cc', .66, kind=CLOTH, bump=lambda p, n: .0011 * np.sin(p[:, 2] * 330) + .0003 * noise(p, 90))),
               (both(loft_z([[-.150, .056, .052, 0], [-.105, .0605, .0545, 0], [-.044, .0590, .0400, 0]]), lambda x, y, z: np.abs(z + .062) - .0065, k=.004), GREY)])
