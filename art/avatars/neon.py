"""ネオン。ネコ耳のヘルメットに感情を映す、夜の街のストリートプレイヤー。"""
from visage import *
from garments import *
from cloths import *
from hair import Hair, strands
from hands import hand
from human import body
from rig import Rig, smooth
from shoes import trainer
from studio import Avatar

rig = Rig(0.160, hip=.104, arm=.42, leg=.50)
# 手足の部品の座標で、手首と足首の側へずらす量。
wrist_, ankle_ = .23 - rig.arm / 2, .26 - rig.leg / 2
avatar = av = Avatar('neon', rig, detail=0.88)
big, seat_at = 1.36, (0, .004, -.012)
INK, LIME = '#353849', '#c9f31d'
PINK, CYAN = '#f0418f', '#22c4dc'
rng = np.random.default_rng(11)

B = body(rig, sex='female', muscle=.42, arm=.90, leg=.92)

# ---- ネコ耳のヘルメット ----
form = union(ellipsoid((0, .036, -.014), (.127, .142, .146)), ellipsoid((0, -.050, .012), (.094, .078, .100)), k=.075)
pane = lambda x, y, z: (((np.abs(x) / .122) ** 2.8 + (np.abs(y - .020 + .10 * x * x / .12) / .063) ** 2.8) ** (1 / 2.8) - 1) * .060
lens = both(grow(form, -.0005), pane, ahead(-.005), k=.005)
bezel = both(grow(form, .0045), lambda x, y, z: np.abs(pane(x, y, z) - .0062) - .0052, ahead(-.012), k=.004)


def catear(scale, half, z=-.006, lift=0):
    t = np.array([[-.040, -.020], [-.031, .024], [-.010, .060], [-.002, .064], [.006, .061], [.028, .030], [.040, -.020]]) * scale
    a = -.50
    c, s = np.cos(a), np.sin(a)
    p = [[x * c - y * s + .0745, x * s + y * c + .150 + lift] for x, y in t]
    return mirror(polygon(p, half, .008, 'z', z))


ears = cut(catear(1.0, .0190), cut(catear(.72, .05, lift=.002), behind(.004), k=.002), k=.004)
earlamp = both(catear(.70, .05, lift=.002), lambda x, y, z: np.abs(z - .0015) - .0035, k=.002)
shell_ = union(form, ears, k=.016)
shell_ = cut(shell_, both(grow(form, .03), lambda x, y, z: pane(x, y, z) - .0070, ahead(-.012), k=.004), k=.003)
jawline = lambda x, y, z: y + .062 - .55 * np.clip(np.abs(x) - .03, 0, 1) ** 1.2
shell_ = groove(shell_, lambda x, y, z: np.maximum(np.abs(jawline(x, y, z)), -z - .03), .0014, .005)
shell_ = groove(shell_, lambda x, y, z: np.maximum(np.abs(z + .052 + .10 * y), .02 - y + 0 * x), .0013, .004)
# 口元は、ネコの口の形の溝と、両脇の空気穴。
def lip(t):
    x = np.linspace(0, .027, 8)
    y = -.088 - .0105 * np.sin(x / .027 * np.pi)
    z = [max(np.linspace(.05, .16, 221), key=lambda q: -abs(float(form(*[np.array([v], F) for v in (a, b, q)])[0]))) for a, b in zip(x, y)]
    return path(np.stack([x, y, z], 1), t, k=.0004)


shell_ = cut(shell_, mirror(union(lip(.0024), capsule((0, -.074, .118), (0, -.088, .112), .0022, .0022), k=.0004)), k=.0015)
vents = mirror(union(*[turn(box((.060, -.090 + i * .0110, .070), (.0105, .0024, .06), .002), 'z', .30, (.060, -.090 + i * .011, .08)) for i in range(3)]))
shell_ = cut(shell_, vents, k=.002)
crest = both(grow(form, .0032), lambda x, y, z: np.abs(x) - .0150 - .02 * np.clip(-z, 0, .2), above(.088), k=.003)
pin = both(grow(form, .0022), lambda x, y, z: np.abs(np.abs(x) - .0230 - .02 * np.clip(-z, 0, .2)) - .0018, above(.088), k=.0015)
cup = lambda x, r, h, k: mirror(cylinder((x, .006, -.030), r, h, 'x', k))
pod = cut(cup(.1230, .0400, .0125, .007), cup(.1370, .0270, .0055, .003), k=.002)
ringlamp = mirror(torus((.1335, .006, -.030), .0295, .0028, 'x'))
disc = cup(.1290, .0215, .0040, .002)
ports = mirror(union(torus((.100, .098, -.080), .0215, .0075, 'x'), k=.004))
nape = both(loft([[-.200, .066, .068, -.020], [-.100, .074, .080, -.014], [-.06, .080, .086, -.012]], 2.0), below(-.05), k=.004)


def pearl(s):
    """見る向きで色の変わる塗装を、丸みに沿った色の移り変わりで描く。"""
    a = np.clip(.5 + .5 * s.n[:, 1], 0, 1)
    s.mix(.55 * (1 - a), '#c9b6ee')
    s.mix(.40 * np.clip(-s.n[:, 2], 0, 1), '#ffc2de')


PEARL = Paint('#f1ecf7', .19, paint=pearl)
VINYL = Paint('#14151d', .20)
PINKGLOW = Paint('#ff3aa0', .4, glow=.85)
head = [(shell_, PEARL, 1.7, 1.4), (bezel, VINYL, 1.4, 1), (earlamp, PINKGLOW, 1), (crest, TEAM, 1.4, 1), (pin, Paint(LIME, .35), 1.2, 1),
        (pod, VINYL, 1.4), (ringlamp, LAMP, 1.2), (disc, Paint(LIME, .35), 1.2), (ports, Paint('#1a1a22', .45, kind=LEATHER, bump=leather), 1.2),
        (nape, cloth(INK, .86, bump=rib(lambda x, y, z: np.arctan2(x, z) * .07, .0042, .0006)), .8, .6)]
av.part('head', *enlarged(head, big, seat_at), step=.0024, reach=.06, tex=1.2)
av.part('visor', (scaled(lens, big, seat_at), Paint('#000000', .05), 1.6, .2), step=.0026, group='head')


def dyed(s):
    u, a = s.q[:, 0], s.q[:, 1]
    s.color *= (.66 + .50 * np.clip(np.sin(a), 0, 1))[:, None]
    s.mix(np.clip((u - .55) / .45, 0, 1) * .35, '#ff8dbd')


def grown(p):
    return tuple((np.array(p) - seat_at) * big + seat_at)


tails, axes = Hair(16, 8), []
for s in (-1, 1):
    axis = [(s * .098, .098, -.078), (s * .150, .124, -.108), (s * .190, .048, -.132), (s * .184, -.075, -.132), (s * .172, -.180, -.120), (s * .160, -.285, -.104)]
    axes.append([grown(p) for p in axis])
    a = np.array(axis)
    for ring, num, rad in ((0, 9, 1.0), (1, 6, .55), (2, 5, 1.12)):
        for i in range(num):
            t = i / num * 2 * np.pi + ring * .5
            off = np.array((np.cos(t), 0, np.sin(t)))
            swell = np.array((.10, .62, 1.0, 1.06, .82, .30)) * .030 * rad
            end = rng.uniform(.70, 1.02) if ring else rng.uniform(.90, 1.06)
            if ring == 2:
                end = rng.uniform(.45, .75)
            pts = [p + off * w + (0, (.012 * np.sin(t) if j == 1 else 0), 0) for j, (p, w) in enumerate(zip(a, swell))]
            pts = curve(pts, 12)[:max(4, int(round(12 * end)))]
            flick = off * .016 * rng.uniform(.4, 1.3)
            pts[-1] = pts[-1] + flick
            tails.add(pts[::2] if len(pts) % 2 else np.vstack([pts[::2], pts[-1:]]), rng.uniform(.0165, .0225), .0085, out=off + (s * .25, 0, 0), root=.35, belly=.42, tip=.02)


def faded(s):
    dyed(s)
    y = s.p[:, 1] + .010 * noise(s.p * [3, .4, 3], 60)
    s.mix(np.clip((-.115 * big - y) / .13, 0, 1), CYAN)
    s.color *= (.75 + .4 * np.clip(np.sin(s.q[:, 1]), 0, 1))[:, None]


av.soft('twintail', 'head', axes, (tails.scaled(big, seat_at), Paint(PINK, .36, kind=HAIR, comb=strands(.42), paint=faded), 1, 1.1), spring=.05, weight=.9, reach=.05)

# ---- 大きめのパーカー ----
puffy = loft([[-.500, .164, .134, .004], [-.44, .178, .146, .006], [-.30, .176, .148, .010], [-.12, .166, .140, .010], [.01, .152, .120, 0], [.075, .122, .096, -.004], [.13, .092, .086, 0]], 2.2)
sleeves = mirror(union(capsule(rig.shoulder, rig.elbow, .072, .070), capsule(rig.elbow, rig.wrist - rig.lower * .05, .070, .062), k=.03))
tube = union(both(grow(B, .018), above(-.56), below(.20), k=.01), puffy, sleeves, k=.05)
shirt, sleeve_, whole = top(rig, 'neon-top', B, tube, hem=-.458, neck=.165, end=.050, extra=.07, wide=.03, sleeve=(.05, .15), arm_wide=.03, gravity=.55)
slope_ = lambda x, y, z: y + .105 - .40 * x * np.sign(z + 1e-6)


def street(s):
    d = at(slope_)(s.p)
    s.mix(edge(np.abs(d) - .0190), (1, 1, 1), team=1)
    s.mix(edge(np.abs(d + .0330) - .0040), (1, 1, 1), team=1, glow=.9)
    s.mix(edge(np.abs(d - .0290) - .0022), LIME, team=0)


pocket_edge = lambda x, y, z: np.maximum(np.maximum(np.abs(x) - .125 + .42 * np.clip(y + .355, 0, 1), np.maximum(-.440 - y, y + .262)), -z)
mouth_of = lambda x, y, z: np.abs(np.abs(x) - .125 + .42 * np.clip(y + .355, 0, 1) + .006) + (z < 0)
HOODIE = lambda paint=None, bump=None: cloth(INK, .84, paint=paint, bump=total(fabric(drift=.0002), *(bump or [])))
pocket = both(grow(shirt, .0065), pocket_edge, k=.005)
stretched = lambda f: lambda x, y, z: f(x * F(1.10), y, z)
collar = loft([[.090, .132, .108, -.006], [.130, .112, .100, .000], [.185, .100, .100, .014], [.215, .100, .104, .020]], 2.1)
vee = lambda x, y, z: np.maximum(np.abs(x) - .012 - .55 * np.clip(y - .085, 0, 1), -z + .02)
hood_out = union(both(stretched(collar), lambda x, y, z: y - .200 + .28 * np.clip(z, 0, 1), k=.014), ellipsoid((0, .098, -.108), (.120, .080, .078)), ellipsoid((0, .040, -.128), (.062, .080, .050)), k=.045)
hood_in = union(loft([[.06, .080, .078, .008], [.13, .086, .080, .006], [.24, .108, .112, .008]], 2.1), ellipsoid((0, .160, -.094), (.094, .070, .064)), k=.03)
hood = cut(cut(hood_out, hood_in, k=.012), vee, k=.010)
crease = lambda p, n: .0030 * noise(p * [1, 1.8, 1], 17) + .0011 * noise(p, 42, 3)
rib_hem = loft([[-.498, .150, .120, .000], [-.486, .166, .134, .002], [-.452, .170, .138, .003], [-.438, .158, .126, .003]], 2.3)
cords = mirror(path(curve([(.040, .118, .100), (.047, .070, .136), (.049, .010, .158), (.047, -.050, .172)], 9), .0040))
tipsc = mirror(capsule((.047, -.052, .172), (.0465, -.076, .175), .0052))
av.part('trunk', (shirt, sewn(shirt, HOODIE(street, [seam(lambda x, y, z: x + (z > 0) * 1, .0011, .0008)])), 1.1, 1.1), (pocket, HOODIE(None, [seam(lambda x, y, z: pocket_edge(x, y, z) + .006, .0008, .0006, .0025)]), 1, 1),
        (hood, HOODIE(None, [crease, seam(lambda x, y, z: x + (z > 0) * 1, .0011, .0008)]), 1.2), (both(grow(B, .002), above(.03), below(.165), lambda x, y, z: np.abs(x) - .12, k=.004), cloth(INK, .86, bump=rib(lambda x, y, z: np.arctan2(x, z) * .07, .0042, .0006)), .9, .7),
        (rib_hem, cloth(INK, .84, bump=rib(lambda x, y, z: np.arctan2(x, z) * .15, .0066, .0012)), 1.2), (cords, cloth(LIME, .7, bump=lambda p, n: .0005 * np.sin(p[:, 1] * 1800 + p[:, 0] * 900)), 1.2), (tipsc, STEEL, 1.4),
        step=.003, reach=.10)
wm, bm = plane(rig.wrist - rig.lower * .048, rig.lower), np.linalg.inv(rig.upperArm)


def bands(s):
    y = (s.p @ bm[:3, :3].T + bm[:3, 3])[:, 1]
    s.mix(edge(np.abs(y + .030) - .0190), (1, 1, 1), team=1)
    s.mix(edge(np.abs(y + .0630) - .0040), (1, 1, 1), team=1, glow=.9)
    s.mix(edge(np.abs(y - .0010) - .0022), LIME, team=0)


def angle(m, x, y, z):
    i = np.linalg.inv(m)
    q = np.stack([x, y, z], -1) @ i[:3, :3].T + i[:3, 3]
    return np.arctan2(q[..., 0], q[..., 2])


cuff = place(both(loft([[y + wrist_, a, b, 0] for y, a, b in ((-.216, .035, .036), (-.200, .042, .043), (-.176, .046, .047), (-.158, .054, .055))], 2.0), between(-.212 + wrist_, -.160 + wrist_), k=.006), rig.forearm)
av.part('arm', (sleeve_, sewn(sleeve_, HOODIE(bands)), 1.1), (cuff, cloth(LIME, .8, bump=rib(lambda x, y, z: angle(rig.forearm, x, y, z) * .045, .0058, .0012)), 1.2),
        (both(grow(B, .001), capsule(rig.wrist - rig.lower * .09, rig.wrist, .05), plane(rig.wrist + rig.lower * .01, rig.lower), k=.004), cloth(INK, .7), .8), step=.003, reach=.08)

# ---- 半ズボンとレギンス、くしゅっとした靴下 ----
hips_tube = union(both(grow(B, .026), below(-.34), above(-.86), k=.02), mirror(capsule(rig.hip, rig.knee, .112, .104)), loft([[-.60, .12, .12, .0], [-.52, .176, .140, .0], [-.42, .168, .132, .0], [-.36, .155, .120, .0]], 2.3), k=.05)
shorts = trousers(rig, 'neon-shorts', B, hips_tube, waist=-.415, short=.225, extra=(.06,), wide=.05, gravity=.55, stiff=14, edge=.0095, step=.0036)
short_end = plane(rig.hip + rig.thigh * .217, rig.thigh)


def trimmed(s):
    d = at(short_end)(s.p)
    s.mix(edge(-.013 - d), LIME)


tm, sm = np.linalg.inv(rig.thighs), np.linalg.inv(rig.shins)


def glowline(s):
    a, b = s.p @ tm[:3, :3].T + tm[:3, 3], s.p @ sm[:3, :3].T + sm[:3, 3]
    t = smooth(a[:, 1], -.30, -.20)[:, None]
    q = a * t + b * (1 - t)
    side = (q[:, 0] > 0)
    s.mix(edge(np.abs(q[:, 2]) - .0050) * side, LIME, glow=.55)
    s.mix(edge(np.abs(np.abs(q[:, 2]) - .0125) - .0016) * side, LIME, glow=.0)


sock = place(loft([[y + ankle_, a, b, c] for y, a, b, c in ((-.262, .046, .050, 0), (-.235, .052, .056, 0), (-.200, .054, .058, 0), (-.170, .058, .062, -.002), (-.140, .058, .062, -.004), (-.126, .052, .056, -.004))], 2.0), rig.shins)
bunch = lambda p, n: (lambda y, a: .0038 * np.abs(np.sin(y * 150 + 1.1 * np.sin(a * 2) + .7 * np.sin(a * 5 + y * 40))) ** 1.2)((p @ sm[:3, :3].T + sm[:3, 3])[:, 1], angle(rig.shins, *p.T))
sock_f = lambda x, y, z: sock(x, y, z)


def sockband(s):
    y = (s.p @ sm[:3, :3].T + sm[:3, 3])[:, 1] - ankle_
    s.mix(edge(np.abs(y + .1385) - .0045), PINK)
    s.mix(edge(np.abs(y + .1520) - .0030), CYAN)


av.part('leg', (both(grow(B, .002), lambda x, y, z: -x, below(-.43), union(capsule(rig.hip, rig.knee, .16, .11), capsule(rig.knee, rig.ankle, .11, .09)), plane(rig.ankle - rig.shin * .02, rig.shin), k=.004), Paint('#222430', .5, kind=CLOTH, paint=glowline, bump=fabric()), 1, 1), (opened(shorts, short_end, .06), HOODIE(trimmed, [seam(lambda x, y, z: short_end(x, y, z) + .013, .0009, .0008)]), 1.1),
        (sock_f, cloth('#ecedf0', .85, paint=sockband, bump=bunch), 1.5, 1.1), step=.003, reach=.09)
hand(av, Paint(INK, .6, kind=CLOTH, bump=fabric()), back=Paint(LIME, .42, kind=LEATHER, bump=leather), big=.96)
trainer(av, chunk=2.0, lace=Paint(LIME, .7, kind=CLOTH))
