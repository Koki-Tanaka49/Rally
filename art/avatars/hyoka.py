"""氷華。氷の結晶を冠とマントにした、極北の騎士。"""
from kit import *
from magma import crystal

avatar = av = Avatar('hyoka')
PLATE = mat((0.62, 0.70, 0.80), 0.20, 1.0)
NAVYPLATE = mat((0.10, 0.15, 0.27), 0.28, 1.0)
SILVER = mat((0.82, 0.86, 0.92), 0.16, 1.0)
ICE = mat('#6db9e6', 0.07, grain=CRYSTAL)
DEEPICE = mat('#4fa7dd', 0.08, glow=.10, grain=CRYSTAL)
MAIL = mat((0.22, 0.25, 0.30), 0.42, 1.0, grain=SCALES)
CAPE = cloth('#e8eef6', .62)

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
av.part('head', (helm, PLATE, 1.7), (cut(ridge, slit, k=.003), SILVER, 1.4), (glowing, LAMP, .6), (both(breaths, grow(skull, .0015), k=.001), BLACK, .8), (wings, SILVER, 1.2), (crown, ICE, 1.2), (band, GOLD, 1.0), (ellipsoid((0, .104, .150), (.013, .020, .010)), LAMP, 1.4), (gorget, NAVYPLATE, 1.0), step=.0036)

body = bust(.194, .184, .126, .128, .100, 2.3, hip=.150)
breast = union(grow(body, .014), mirror(ellipsoid((.082, -.050, .108), (.082, .078, .050))), k=.03)
breast = both(breast, above(-.245), lambda x, y, z: y - .095 + 1.4 * np.clip(np.abs(x) - .13, 0, 1), k=.012)
keel = lambda x, y, z: np.abs(x) - .0035
breast2 = groove(groove(breast, lambda x, y, z: y + .165 - .55 * np.abs(x), .0026, .007), lambda x, y, z: np.abs(x) - .006, .002, .005)
trim = both(grow(breast, .006), lambda x, y, z: np.abs(y + .165 - .55 * np.abs(x) + .017) - .0052, k=.003)
abdomen = tiers(both(grow(body, .008), between(-.440, -.215), k=.010), .052, .008, -.215, .55)
bloom = union(*[turn(ellipsoid((0, .040, .172), (.0085, .030, .012)), 'z', a, (0, -.002, 0)) for a in np.arange(6) * np.pi / 3], *[turn(ellipsoid((0, .026, .170), (.005, .018, .010)), 'z', a + np.pi / 6, (0, -.002, 0)) for a in np.arange(6) * np.pi / 3], k=.002)
bloom = move(bloom, (0, -.052, .006))
collar = both(shell(loft([[.085, .150, .130, -.010], [.215, .148, .140, -.012]], 2.1), .009), lambda x, y, z: y - .150 - .10 * np.clip(-z, 0, 1) * 4, above(.09), lambda x, y, z: z - .040, k=.006)
brooch = mirror(union(ellipsoid((.150, .100, .070), (.026, .026, .016))))
av.part('torso', (breast2, PLATE, 1.2), (trim, GOLD, .9), (abdomen, NAVYPLATE, .9), (grow(body, .002), MAIL, .6), (bloom, ICE, 1.4), (ball((0, -.054, .182), .012), LAMP, 1.6), (collar, SILVER, 2.0), (brooch, GOLD, 1.2), (both(grow(body, .020), between(-.480, -.435), k=.006), TEAM, .9), step=.0042)
hips = seat(.160, .120)


def fauld(a, h):
    return turn(turn(polygon([[-.060, -.440], [.060, -.440], [.072, -.550], [0, -.550 - h], [-.072, -.550]], .006, .004, 'z', .152), 'x', -.26, (0, -.44, .15)), 'y', -a)


fa = [fauld(a, h) for a, h in ((.75, .07), (-.75, .07), (1.75, .08), (-1.75, .08))]
av.part('pelvis', (grow(hips, .004), MAIL, .8), (union(*fa), PLATE, .9), (both(union(*[grow(f, .0035) for f in fa]), lambda x, y, z: np.abs(y + .465) - .005, k=.002), GOLD, .6), (mirror(crystal((.140, -.450, .02), (.205, -.560, .03), .018)), ICE, 1.0))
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
av.soft('cape', 'body', cols, (sheet(.0050, .0050), CAPE, .8), (sheet(.0050, -.0055), TEAMCLOTH, .7), (both(sheet(.0052, .0095), lambda x, y, z: y + .86 + .10 * np.abs(((x * 9) % 1) - .5), k=.002), DEEPICE, .7), step=.0055, spring=.02, weight=1.0, reach=.04)
arm = upper_arm(.064)


def pauldron(i):
    c = ellipsoid((.012, .215 - .052 * i, 0), (.112 - .008 * i, .078, .108 - .006 * i))
    return both(shell(c, .010), lambda x, y, z: .190 - .052 * i - y - .25 * x, lambda x, y, z: -.045 - x, k=.006)


ps = [pauldron(i) for i in range(3)]
av.part('upperArm', (arm, MAIL, .8), (ps[0], PLATE, 1.1), (ps[1], NAVYPLATE, 1.0), (ps[2], PLATE, 1.0), (union(*[both(grow(p, .003), lambda x, y, z, i=i: np.abs(.190 - .052 * i - y - .25 * x + .010) - .0045, k=.002) for i, p in enumerate(ps)]), GOLD, .7),
        (union(crystal((.075, .265, 0), (.200, .400, -.030), .028), crystal((.085, .250, .045), (.205, .320, .050), .021), crystal((.085, .250, -.050), (.190, .345, -.105), .022)), ICE, 1.1))
fl = lower_arm(.054, .038)
gaunt = both(grow(fl, .012), between(-.200, .130), k=.008)
gaunt = groove(gaunt, lambda x, y, z: y + .02 - .7 * np.abs(z), .0024, .006)
av.part('forearm', (fl, MAIL, .8), (gaunt, PLATE, 1.1), (both(grow(fl, .018), lambda x, y, z: np.abs(y - .120) - .009, k=.004), GOLD, .9), (both(grow(fl, .016), lambda x, y, z: np.abs(z) - .010, lambda x, y, z: -x, between(-.16, .08), k=.004), TEAM, .9), (crystal((.060, .05, 0), (.150, .200, 0), .017), ICE, 1.1),
        (both(shell(ellipsoid((0, .232, 0), (.076, .076, .080)), .009), lambda x, y, z: z + .012, k=.006), PLATE, .9))
ul, ll = upper_leg(.090), lower_leg(.070, .046)
cuisse = both(grow(ul, .012), lambda x, y, z: -.035 - z, between(-.200, .130), k=.010)
greave = both(grow(ll, .014), between(-.225, .160), k=.010)
greave = groove(greave, lambda x, y, z: y - .06 - .9 * np.abs(x), .0024, .007)
av.part('thigh', (ul, MAIL, .7), (groove(cuisse, lambda x, y, z: y + .06 - .7 * np.abs(x), .0026, .007), PLATE, 1.0), (both(grow(cuisse, .005), lambda x, y, z: np.abs(y + .185) - .008, k=.003), GOLD, .8))
kneecap = both(shell(union(ellipsoid((0, .240, .014), (.084, .080, .092)), ellipsoid((0, .262, .080), (.030, .060, .036)), k=.02), .012), ahead(.028), k=.008)
av.part('shin', (greave, PLATE, 1.1), (both(grow(ll, .020), lambda x, y, z: np.abs(x) - .009, ahead(.02), between(-.20, .13), k=.005), TEAM, .9), (kneecap, SILVER, 1.2), (mirror(crystal((.080, .235, .010), (.150, .310, -.020), .018)), ICE, 1.0))
outline = lambda x, y, z: (length(np.abs(x) / (.080 - .16 * np.clip(z - .10, 0, 1)), (z - .072) / .200) - 1) * .076
sab = tiers(union(both(outline, lambda x, y, z: y - (.024 - .36 * np.clip(z - .02, 0, .25)), above(-.092), k=.035), loft([[-.05, .062, .072, 0], [.06, .056, .064, 0]], 2.1), k=.03), 9, 0)
sab = (lambda f: lambda x, y, z: f(x, y, z) - .004 * np.abs(np.sin((z + .4 * y) * 62)) ** .5 * (z > .03))(sab)
av.part('shoe', (sab, PLATE, 1.1), (both(grow(outline, .005), below(-.086), above(-.108), k=.005), NAVYPLATE, .9), (both(grow(sab, .005), between(.028, .044), k=.003), GOLD, .8))
glove(av, MAIL, NAVYPLATE, PLATE)
