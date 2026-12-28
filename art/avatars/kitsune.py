"""白狐。狐面と白い長髪、三つの尾。"""
from kit import *
from garments import *
from cloths import *
from hair import Hair, Scalp, strands
from hands import hand
from human import body
from rig import Rig
from shoes import tabi
from physique import Physique
from studio import Avatar
from visage import enlarged

rig = Rig(.186)
avatar = av = Avatar('kitsune', rig, detail=0.72)
av.physique = Physique(rig, Rig(.158, .030, hip=.104, seat=-.500, arm=.43, leg=.50), wide={-.34: .88}, deep={-.34: .90, 0: .94}, arm=(.92, .94, 1), leg=(.96, .98, 1), head=1.02, foot=.96)
big, seat_at = 1.10, (0, .004, -.010)
PORCELAIN = Paint('#f1ebe1', .15)
VERMILION = Paint('#b3161a', .25)
KIMONO = cloth('#f0ebe0', .66)
INKCLOTH = cloth('#1b1a24', .70)
BRASS = Paint((.90, .58, .20), .26, 1.0)
FOXFIRE = Paint((1, 1, 1), .5, glow=.30, team=1)
rng = np.random.default_rng(3)

# ---- 狐面 ----
# 面。ほおから鼻先へ絞り、口もとはわずかに笑う。
mask = union(ellipsoid((0, 0.020, 0.040), (0.104, 0.112, 0.092)), ellipsoid((0, -0.040, 0.086), (0.056, 0.060, 0.078)), k=0.05)
mask = union(mask, ellipsoid((0, -0.040, 0.156), (0.024, 0.021, 0.038)), k=0.045)
mask = union(mask, mirror(ellipsoid((0.044, 0.050, 0.112), (0.034, 0.012, 0.018))), k=0.03)
slit = mirror(turn(ellipsoid((0.042, 0.020, 0.13), (0.027, 0.0090, 0.05)), 'z', 0.42, (0.042, 0.020, 0)))
mask = both(mask, lambda x, y, z: 0.030 - z + 0.12 * np.abs(y), k=0.010)
grin = lambda x, y, z: np.abs(y + 0.063 - 0.55 * np.abs(x)) - 0.0022
carved = groove(cut(mask, slit, k=0.005), lambda x, y, z: np.maximum(np.abs(y + 0.063 - 0.55 * np.abs(x)), np.maximum(np.abs(x) - 0.052, 0.05 - z)) , 0.0018, 0.005)
paint = lambda shape, h=0.0042: both(grow(mask, h), shape, ahead(0.03), k=0.002)
cheek = union(*[mirror(turn(ellipsoid((0.066, -0.020 - i * 0.021, 0.09), (0.028 - .004 * i, 0.0042, 0.08)), 'z', 0.30 - .1 * i, (0.066, -0.02 - i * .021, 0))) for i in range(3)])
liner = mirror(cut(turn(ellipsoid((0.044, 0.021, 0.12), (0.036, 0.0165, 0.06)), 'z', 0.42, (0.044, 0.021, 0)), grow(slit, 0.0012), k=0.001))
flame = union(ellipsoid((0, 0.082, 0.1), (0.0095, 0.026, 0.06)), mirror(turn(ellipsoid((0.017, 0.074, 0.1), (0.0055, 0.017, 0.06)), 'z', -0.45, (0.017, 0.074, 0))))
ear = polygon([[0.026, 0.092], [0.100, 0.066], [0.098, 0.218]], 0.013, 0.009, 'z', 0.030)
ears = mirror(turn(ear, 'y', 0.25, (0.06, 0.1, 0.03)))
inner = mirror(turn(polygon([[0.046, 0.108], [0.088, 0.092], [0.090, 0.182]], 0.0050, 0.003, 'z', 0.043), 'y', 0.25, (0.06, 0.1, 0.03)))
eyes = mirror(ellipsoid((0.042, 0.020, 0.094), (0.021, 0.013, 0.012)))

# ---- 頭巾と、面を結ぶひも ----
cap = union(ellipsoid((0, .042, -.018), (.108, .118, .126)), ellipsoid((0, -.040, .000), (.080, .080, .086)), k=.05)
cap = both(cap, lambda x, y, z: z - .066 - .3 * np.clip(y - .06, 0, 1), k=.012)
throat = both(loft([[-.230, .060, .062, -.022], [-.120, .066, .074, -.012], [-.05, .078, .088, -.004]], 2.0), below(-.03), k=.004)
cord = both(shell(ellipsoid((0, .030, -.012), (.1255, .137, .1450)), .0050), lambda x, y, z: np.abs(np.abs(y - .020) - .0062) - .0050, behind(.052), k=.003)
bow = union(ellipsoid((0, .022, -.162), (.017, .015, .013)), mirror(path(curve([(.004, .022, -.162), (.036, .054, -.172), (.074, .046, -.168), (.066, .016, -.166), (.030, .012, -.164), (.004, .022, -.162)], 26), .0068)), k=.004)
ends = mirror(path(curve([(.006, .018, -.164), (.020, -.030, -.182), (.030, -.090, -.196), (.034, -.150, -.206)], 16), .0056))
tassel = mirror(union(ellipsoid((.0345, -.158, -.2065), (.010, .011, .010)), capsule((.035, -.168, -.2068), (.0365, -.206, -.206), .0095, .0125), k=.002))
bells = mirror(cut(union(ball((.121, -.046, .058), .0165), torus((.121, -.046, .058), .0158, .0024, 'y')), both(lambda x, y, z: np.abs(x - .121) - .0016, below(-.052), k=.0005), k=.001))

# ---- 髪 ----
scalp = Scalp((0, .042, -.018), (.112, .122, .130))
crown = Hair(12, 8)
for ring, (top_el, end_el, num, w) in enumerate(((60, -34, 17, .029), (78, 0, 13, .031), (84, 34, 9, .030))):
    for i in range(num):
        az = np.linspace(62, 298, num)[i] + rng.uniform(-4, 4)
        a, b = scalp.at(180 + (az - 180) * .45, top_el), scalp.at(az, end_el + rng.uniform(-6, 6))
        pts = scalp.over(a, b, 6, lift=1.0 + .018 * ring, rise=.030)
        crown.add(pts, w * rng.uniform(.9, 1.1), .0095, out=scalp.out(pts[3]), root=.5, belly=.5, tip=.04)
for s in (-1, 1):
    # 面の両脇へ垂れる長い束と、額の分け目から流れる前髪。
    for i in range(5):
        k = i / 4
        end = -.235 - .055 * np.sin(k * 3) - .02 * i
        pts = [(s * .006, .160 - .010 * i, .034 - .026 * i), (s * .072, .148 - .006 * i, .046 - .024 * i), (s * (.112 + .004 * i), .070, .054 - .024 * i), (s * (.118 + .004 * i), -.050, .050 - .022 * i), (s * (.112 + .006 * i), end * .72, .060 - .024 * i), (s * (.096 + .008 * i), end, .076 - .026 * i)]
        crown.add(pts, .0165 + .003 * (i % 2), .0085, out=(s * 1, .15, .55 - .25 * i), root=.5, belly=.45, tip=.03)
    for i in range(3):
        pts = [(s * .004, .163, .026), (s * (.026 + .016 * i), .166 - .006 * i, .066), (s * (.052 + .020 * i), .140 - .012 * i, .092 - .006 * i), (s * (.076 + .016 * i), .102 - .02 * i, .090 - .012 * i)]
        crown.add(pts, .0165, .0070, out=(s * .3, .6, .8), root=.4, belly=.45, tip=.03)


for i in range(9):
    t = (i - 4) / 4
    h = .100 + .012 * abs(t) - .020 * (i % 2)
    pts = [(t * .012, .163, -.010), (t * .034, .172 - .010 * abs(t), .040), (t * .058, .152 - .012 * abs(t), .092 - .016 * abs(t)), (t * .072, h + .012, .121 - .030 * abs(t)), (t * .070, h - .012, .131 - .034 * abs(t))]
    crown.add(pts, .0150, .0062, out=(t * .4, .5, 1), root=.5, belly=.4, tip=.03)


def silver(s):
    u, a = s.q[:, 0], s.q[:, 1]
    s.color *= (.60 + .52 * np.clip(np.sin(a), 0, 1))[:, None]
    s.mix(np.clip((u - .72) / .28, 0, 1) * .55, (1, 1, 1), team=.8)


MANE = Paint('#dfe2ec', .34, kind=HAIR, comb=strands(.40), paint=silver)
under = Paint('#8d91a3', .5, kind=HAIR, bump=hairy)
head = [(carved, PORCELAIN, 1.8, 1.5), (paint(cheek), VERMILION, 1.8, 1.2), (paint(liner), VERMILION, 2.0, 1.2), (paint(flame), TEAM, 1.8, 1.2), (paint(ellipsoid((0, -.029, .19), (.011, .009, .02)), .005), BLACK, 2),
        (ears, PORCELAIN, 1.6, 1.2), (inner, VERMILION, 1.4), (eyes, FOXFIRE, 1.6), (cap, under, .8, .7), (throat, INKCLOTH, .8, .6), (cord, VERMILION, 1.0), (bow, VERMILION, 1.5), (ends, VERMILION, 1.1, .7), (tassel, VERMILION, 1.3, .7), (bells, BRASS, 1.6), (crown, MANE, 1, 1)]
av.part('head', *enlarged(head, big, seat_at), step=.0028, reach=.06, tex=1.1)


def grown(p):
    return tuple((np.array(p) - seat_at) * big + seat_at)


axis = [[(x, .040, -.128), (x * 1.5, -.060, -.172), (x * 2.0, -.200, -.184), (x * 2.3, -.340, -.178), (x * 2.2, -.500, -.168), (x * 1.8, -.660, -.160)] for x in (-.036, .036)]
long_ = Hair(20, 8)
for layer, num in ((0, 11), (1, 9), (2, 6)):
    for i in range(num):
        t = np.linspace(-1, 1, num)[i]
        l = rng.uniform(.88, 1.03) * (1 - .20 * abs(t)) * (1, .90, .72)[layer]
        o, wav = -.012 * layer, rng.uniform(-.008, .008)
        pts = [(t * .066, .066 - .02 * abs(t), -.112 + .030 * abs(t) + o * .6), (t * .088, -.040, -.150 + .034 * abs(t) + o), (t * .102 + wav, -.190 * l, -.172 + .030 * abs(t) + o), (t * .106 - wav, -.350 * l, -.170 + .024 * abs(t) + o), (t * .094 + wav, -.520 * l, -.162 + .014 * abs(t) + o * .7), (t * .062, -.700 * l, -.150)]
        long_.add(pts, rng.uniform(.021, .028), .0105, out=(t * .5, 0, -1), root=.45, belly=.40, tip=.02)
av.soft('hair', 'head', [[grown(p) for p in c] for c in axis], (long_.scaled(big, seat_at), MANE, 1, 1), spring=.03, weight=1.0, reach=.05)

# ---- 小袖。胸で重なる襟、手首へ広がる袖 ----
B = body(rig, muscle=.42, leg=.94, arm=.94)
waistline = loft([[-.52, .158, .124, .0], [-.42, .150, .120, .004], [-.32, .140, .116, .010], [-.20, .156, .126, .014], [-.08, .172, .132, .012], [.02, .156, .112, .0], [.08, .110, .08, 0]], 2.3)
bell = mirror(union(capsule(rig.shoulder, rig.elbow, .068, .072), capsule(rig.elbow, rig.wrist - rig.lower * .02, .076, .128), k=.03))
tube = union(both(grow(B, .015), above(-.56), below(.20), k=.01), waistline, bell, k=.045)
robe, sleeve_, whole = top(rig, 'kitsune-top', B, tube, hem=-.440, neck=.160, end=.045, extra=.035, wide=.02, sleeve=(.03, .03), arm_wide=.03, gravity=.35, stiff=20)
lie = lambda s: lambda x, y, z: (s * x - .285 * y - .026) / 1.04
vee = lambda x, y, z: np.maximum(np.abs(x) - .285 * y - .020, -z)
outer = cut(robe, vee, k=.004)
inner_ = both(grow(robe, -.0085), above(-.20), below(.150), k=.004)


def band(s, lift, w=.0190, off=.0):
    return both(grow(robe, lift), lambda x, y, z: np.abs(lie(s)(x, y, z) - off) - w, lambda x, y, z: -.012 - z, between(-.32, .150), k=.004)


white = [both(grow(robe, .0010), lambda x, y, z, s=s: np.abs(lie(s)(x, y, z) + .0225) - .0060, lambda x, y, z: -.012 - z, between(-.14, .152), k=.003) for s in (1, -1)]
nape = both(shell(loft([[.080, .128, .106, -.012], [.120, .100, .098, -.004], [.170, .090, .094, .004]], 2.1), .0075), above(.092), lambda x, y, z: y - .160 + .7 * np.clip(z, 0, 1), lambda x, y, z: z - .015, k=.005)
obi = both(grow(robe, .0120), between(-.425, -.262), k=.007)


def woven(s):
    """帯の織り。金の青海波。"""
    a, y = np.arctan2(s.p[:, 0], s.p[:, 2]) * .155, s.p[:, 1]
    w, h = .026, .013
    line = np.zeros(len(a), F)
    done = np.zeros(len(a), bool)
    for k in range(3):
        r = np.floor(y / h) - k + 1
        x = (a / w + .5 * (r % 2)) % 1 - .5
        d = np.hypot(x * w, y - r * h + .0)
        mine = (d < w / 2) & ~done & (y >= r * h - 1e-6)
        ring_ = np.clip(1.4 - np.abs((d / (w / 2) * 3) % 1 - .85) * 8, 0, 1)
        line = np.where(mine, ring_, line)
        done |= mine
    s.mix(line * .85, (.80, .52, .20), rough=.38, metal=.85)
    s.mix(edge(np.minimum(y + .418, -.269 - y) - .0040), (.80, .52, .20), rough=.38, metal=.85)


OBI = Paint('#1d1b2b', .52, kind=CLOTH, paint=woven, bump=fabric())
sash = both(grow(obi, .0050), lambda x, y, z: np.abs(y + .346) - .0075, k=.004)
tie = union(ellipsoid((0, -.346, .152), (.018, .014, .012)), mirror(path(curve([(.004, -.346, .152), (.034, -.330, .154), (.052, -.348, .148), (.030, -.360, .152), (.004, -.346, .152)], 18), .0052)), k=.004)
drum = both(lambda x, y, z: length(np.maximum(np.abs(x) - .085, 0), y + .325, (z + .160) * 1.25) - .062, k=.004)
drum = union(drum, mirror(turn(ellipsoid((.112, -.262, -.158), (.060, .040, .020)), 'z', .42, (.09, -.28, 0))), k=.012)
hang = both(ribbon([(0, -.345, -.196), (0, -.420, -.206), (0, -.505, -.200)], .072, .0062, up=(0, 0, 1), n=20), k=.002)
pleat_ = lambda p, n: .0016 * noise(p * [1, 3, 1], 24)
av.part('trunk', (outer, sewn(robe, KIMONO), 1.1, 1.1), (inner_, INKCLOTH, .8, .6), (union(*white), Paint('#f6f2ea', .5, kind=CLOTH), 1.1, .8), (band(-1, .0055), TEAM.but(kind=CLOTH, rough=.62, bump=fabric()), 1.2), (band(1, .0095), TEAM.but(kind=CLOTH, rough=.62, bump=fabric()), 1.2), (nape, TEAM.but(kind=CLOTH, rough=.62, bump=fabric()), 1.1),
        (obi, OBI, 1.2, 1.2), (sash, VERMILION.but(rough=.6, bump=lambda p, n: .0009 * np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2]) * 60 + p[:, 1] * 420))), 1.2), (tie, VERMILION.but(rough=.6), 1.5), (drum, OBI.but(paint=None, bump=total(fabric(), pleat_)), 1.1), (hang, OBI.but(paint=None), 1), step=.0030, reach=.10)

# ---- 袖。口の内側は朱の裏地 ----
mouth = plane(rig.wrist - rig.lower * .048, rig.lower)
flare = opened(sleeve_, mouth, .075, .0050)


def lined(s):
    d = at(mouth)(s.p)
    deep = at(sleeve_)(s.p) < -.0030
    s.mix(edge(-.024 - d), (1, 1, 1), team=1)
    s.mix(edge(np.abs(d + .029) - .0020), (.80, .52, .20), team=0, metal=.85, rough=.38)
    s.mix(deep, '#8f1216', team=0, metal=0)


fm = rig.forearm
wound = lambda p, n: .0016 * np.abs(np.sin((inside(fm, p)[:, 1] + .010 * np.sin(angle(fm, *p.T))) * np.pi / .017)) ** .5
av.part('arm', (flare, sewn(sleeve_, KIMONO.but(paint=None)).but(paint=lined), 1.2, 1), (both(grow(B, .003), capsule(rig.wrist - rig.lower * .085, rig.wrist, .06), plane(rig.wrist + rig.lower * .012, rig.lower), k=.004), INKCLOTH.but(bump=wound), .9, .8), step=.0030, reach=.10)

# ---- 袴。腰からすそまで一枚の布で、ひだが通る ----
legs = mirror(union(capsule(rig.hip + (0, .02, 0), rig.knee, .112, .128), capsule(rig.knee, rig.ankle, .128, .156), k=.03))
hips_tube = union(both(grow(B, .014), below(-.34), above(-.62), k=.02), legs, loft([[-.60, .16, .14, .0], [-.50, .172, .136, .0], [-.42, .154, .122, .0], [-.36, .146, .114, .0]], 2.3), k=.05)


def pleated(x, y, z):
    x, y, z = np.broadcast_arrays(x, y, z)
    q = limb_axis(rig, np.stack([np.abs(x), y, z], -1).reshape(-1, 3)).reshape(*x.shape, 3)
    a = np.arctan2(q[..., 0], q[..., 2])
    return hips_tube(x, y, z) - .0190 * smooth(-y, .46, .75).astype(F) * (np.abs(np.cos(a * 6)) ** .7 - .5).astype(F)


hakama = trousers(rig, 'kitsune-leg', B, pleated, waist=-.405, end=.090, extra=(.005, -.01), wide=.01, gravity=.30, stiff=20, edge=.0100, step=.0036)


def fold_(p, n):
    """ひだの折り目。"""
    q = limb_axis(rig, p)
    a = (np.arctan2(q[:, 0], q[:, 2]) * 6 / np.pi) % 1
    return fabric()(p, n) + .0034 * smooth(-p[:, 1], .44, .60) * a ** 1.5 * np.clip((1 - a) / .06, 0, 1)


leg_end = plane(rig.ankle - rig.shin * .098, rig.shin)


def bordered(s):
    d = at(leg_end)(s.p)
    s.mix(edge(np.abs(d + .030) - .0055), (.80, .52, .20), team=0, metal=.85, rough=.38)
    s.mix(edge(np.abs(d + .044) - .0016), (.80, .52, .20), team=0, metal=.85, rough=.38)
    s.mix(at(hakama)(s.p) < -.0030, '#14121c', team=0, metal=0)


av.part('leg', (opened(hakama, leg_end, .16, .0050), sewn(hakama, cloth((1, 1, 1), .70, team=1, bump=fold_)).but(paint=bordered), 1.1, 1), (both(grow(B, .003), capsule(rig.knee + rig.shin * .12, rig.ankle, .08), plane(rig.ankle - rig.shin * .005, rig.shin), k=.004), KIMONO, .8, .6), step=.0030, reach=.10)
hand(av, INKCLOTH, back=VERMILION, big=.96)
tabi(av, cloth('#f0ebe0', .7), Paint('#2a1216', .35), VERMILION.but(rough=.6), edge_=TEAM.but(kind=CLOTH, rough=.6))

# ---- 三つの尾 ----
chains, tufts = [], []
for s, spread, lift in ((-1, .30, .06), (1, .30, .06), (0, 0, .26)):
    p = [(s * .03, -.480, -.130), (s * .10, -.520 + lift * .3, -.260), (s * (.10 + spread * .5), -.480 + lift, -.400), (s * (.12 + spread * .8), -.340 + lift * 1.6, -.500), (s * (.12 + spread), -.170 + lift * 1.9, -.530), (s * (.12 + spread * .9), -.020 + lift * 2.0, -.490)]
    chains.append(p)
    q = curve(p, 26)
    r = np.interp(np.linspace(0, 1, 26), [0, .10, .30, .56, .80, .93, 1], [.016, .026, .048, .066, .054, .026, .006])
    tufts.append(path(q, list(r), k=.02))
ends_ = np.array([curve(p, 26)[-1] for p in chains])


def flame_(s):
    d = np.min([np.linalg.norm(s.p - e, axis=1) for e in ends_], 0) + .016 * noise(s.p * [1, .6, 1], 60) + .006 * noise(s.p, 160)
    s.mix(edge(d - .150, .020), (1, 1, 1), team=1)
    s.color *= np.clip(.93 + .14 * noise(s.p * [1, .22, 1], 330), .6, 1.1)[:, None]
    s.mix(1, metal=np.clip(1.15 - d * .8, .55, 1).astype(F))


av.soft('tails', 'body', chains, (union(*tufts), Paint('#efece8', .8, kind=FUR, paint=flame_, bump=fur, fur=(.040, (0, .55, -.1))), .9, .8), step=.0045, spring=.10, weight=.15)
