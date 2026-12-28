"""靴。足首が原点、つま先が +Z、底は y=-0.108。左足として作り、外側が +X。"""
from cloths import *

# つま先までの各位置での、外側と内側のふくらみ、甲の高さ
stations = np.array([
    [-.112, .004, .004, -.050], [-.104, .022, .021, -.012], [-.085, .034, .032, .014], [-.050, .040, .037, .022], [.000, .041, .037, .020], [.040, .043, .037, .004],
    [.080, .049, .041, -.018], [.125, .054, .047, -.038], [.165, .051, .049, -.052], [.198, .040, .043, -.061], [.222, .024, .031, -.069], [.236, .005, .012, -.080]], F)


def outline(z, wide=1.0):
    from scipy.interpolate import PchipInterpolator
    z = np.clip(z, stations[0, 0], stations[-1, 0])
    return [PchipInterpolator(stations[:, 0], stations[:, i] * k)(z).astype(F) for i, k in ((1, wide), (2, wide), (3, 1))]


def last(wide=1.0, raise_=0.0, floor=-.100):
    """足の輪郭に沿った、木型の丸み。"""
    def f(x, y, z):
        out, inn, top = outline(z, wide)
        c, w = (out - inn) / 2, (out + inn) / 2
        top = top + raise_
        h, m = (top - floor) / 2, (top + floor) / 2
        # 底は平ら、甲は丸い。
        u, v = np.abs(x - c) / w, (y - m) / h
        k = np.where(v > 0, (u ** 2.3 + np.abs(v) ** 2.0 + 1e-9) ** (1 / 2.15), (u ** 2.6 + np.abs(v) ** 5 + 1e-9) ** (1 / 2.6))
        d = (k - 1) * np.minimum(w, h)
        return smax_(smax_(d, z - stations[-1, 0], .008), stations[0, 0] - z, .008) * .85
    return f


def smax_(a, b, k):
    return -smin(-a, -b, k)


def footprint(wide=1.0, grow_=0.0):
    """真上から見た輪郭。"""
    def f(x, z):
        out, inn, _ = outline(z, wide)
        c, w = (out - inn) / 2, (out + inn) / 2
        d = np.abs(x - c) - w
        return smax_(smax_(d, z - stations[-1, 0], .012), stations[0, 0] - z, .012) - grow_
    return f


def trainer(av, upper=None, accent=None, sole=None, lace=None, chunk=1.0, band=None):
    """卓球用の低い靴。甲の網目、当て革、かかとの受け、段のある底。"""
    up_ = .008 * (chunk - 1)
    body = last(1.0, 0, -.098)
    ankle = loft([[-.050, .036, .052, -.030], [-.010, .036, .050, -.032], [.030, .038, .052, -.034], [.048, .036, .049, -.036]], 2.2)
    body = union(body, ankle, k=.034)
    top_line = lambda x, y, z: y - .030 - .22 * np.clip(-z - .050, 0, .1) - .18 * np.clip(z + .01, 0, .1) + .35 * np.clip(np.abs(x) - .018, 0, .1)
    body = both(body, top_line, k=.012)
    hole = loft([[-.036, .027, .040, -.030], [.000, .029, .042, -.032], [.060, .034, .050, -.036]], 2.2)
    shoe = cut(body, hole, k=.008)
    net = lambda p, n: -.0006 * np.clip(np.sin((p[:, 0] + .6 * p[:, 1]) * 1050) * np.sin((p[:, 2] + p[:, 1]) * 1050) * 2, 0, 1)
    ridge = lambda z: outline(np.asarray(z, F))[2]
    toe = lambda x, y, z: .186 - z + 6.5 * x * x - .55 * (y + .07)
    foxing = lambda x, y, z: y + .083 - .30 * np.clip(z - .13, 0, .1) - .25 * np.clip(-z - .04, 0, .1)
    eye = lambda x, y, z: np.maximum(np.abs(np.abs(x - .002) - .0190 - .06 * (z - .05)) - .0072, np.abs(z - .078) - .050)
    heel = lambda x, y, z: z + .058 + .55 * (y + .02)
    bar = lambda k, w: lambda x, y, z: np.maximum(np.abs(z - .020 - k + .85 * (y + .045)) - w, .014 - np.abs(x))

    def paint(s):
        x, y, z = s.p.T
        for f in (toe, eye, heel, foxing):
            s.mix(edge(f(x, y, z)), (1, 1, 1), team=1, rough=.34)
        for k, w in ((0, .0100), (.022, .0036)):
            s.mix(edge(bar(k, w)(x, y, z)), (.06, .07, .10), team=0, rough=.32)
    patches = (toe, eye, heel, foxing, bar(0, .0100), bar(.022, .0036))
    crease = lambda p, n: .0010 * np.sin(p[:, 2] * 420 + 40 * np.abs(p[:, 0])) * np.exp(-((p[:, 2] - .128) / .018) ** 2) * np.clip(n[:, 1], 0, 1)
    UP = upper or Paint((.80, .81, .83), .72, kind=CLOTH, paint=paint, bump=total(
        lambda p, n: net(p, n) * np.clip(np.min([at(f)(p) for f in patches], 0) / .002, 0, 1), crease,
        *[lambda p, n, f=f: .0010 * edge(at(f)(p), .0012) for f in patches],
        *[seam(lambda x, y, z, f=f: f(x, y, z) + .0030, .0005, .0005) for f in patches[:4]]))
    # 底。つま先とかかとが少し反り、側面に段と溝を持つ。
    print_ = footprint(1.0, .0035 + .004 * (chunk - 1))
    rise = lambda z: 1.9 * np.clip(z - .150, 0, .1) ** 2 + 1.6 * np.clip(-z - .070, 0, .1) ** 2
    wall = lambda x, y, z: print_(x, z) - .0035 * np.cos(np.clip((y + .094) / .026, -1, 1) * 1.6) + .0035
    base = both(wall, lambda x, y, z: y + .079 - up_ - rise(z) - .06 * np.clip(-z, 0, .1), lambda x, y, z: -.1035 + rise(z) - y, k=.007)
    grooves = lambda p, n: -.0011 * np.exp(-((p[:, 1] + .0915 - rise(p[:, 2])) / .0012) ** 2) - .0007 * (np.sin(p[:, 2] * 420) > .75) * (p[:, 1] - rise(p[:, 2]) < -.0915)
    under = both(lambda x, y, z: print_(x, z) + .0015, lambda x, y, z: y + .0995 - rise(z), lambda x, y, z: -.108 + rise(z) - y, k=.0025)
    tread = lambda p, n: -.0022 * (np.sin(p[:, 2] * 300 + 180 * np.abs(p[:, 0])) > .5) * (n[:, 1] < -.5)
    laces = []
    for i in range(6):
        z = .036 + i * .0155
        y, y2 = float(ridge(z)) + .0022, float(ridge(z + .008)) + .0022
        for s in (-1, 1):
            laces.append(path(curve([(s * .0215, y - .0050, z), (s * .010, y + .0012, z + .003), (-s * .010, y2 + .0012, z + .008), (-s * .0220, y2 - .0050, z + .011)], 7), .0024))
    y = float(ridge(.030)) + .007
    for s in (-1, 1):
        laces.append(path(curve([(0, y, .034), (s * .014, y + .007, .028), (s * .029, y + .001, .034), (s * .014, y - .001, .040), (0, y, .036)], 9), .0022))
        laces.append(path(curve([(0, y, .036), (s * .016, y - .001, .048), (s * .026, y - .012, .058)], 6), .0022))
    tongue = both(grow(union(last(.62, .003), ankle, k=.03), .0005), lambda x, y, z: np.abs(x) - .021, lambda x, y, z: .012 - z, lambda x, y, z: y - .048 + .5 * np.clip(z - .02, 0, .1), lambda x, y, z: z - .10, k=.004)
    lining = both(shell(grow(hole, .001), .006), lambda x, y, z: y - .034 - .22 * np.clip(-z - .050, 0, .1), above(-.02), k=.004)
    sock = loft([[-.03, .027, .040, -.030], [.03, .030, .042, -.028], [.085, .036, .044, -.020]], 2.1)
    tab = both(box((0, .030, -.090), (.011, .020, .006), .004), k=.002)
    av.part('shoe', (shoe, UP, 1.6, 1.2), (base, sole or Paint((.84, .85, .86), .42, bump=grooves), 1.3, 1), (under, Paint((.03, .03, .035), .75, bump=tread), 1, .7),
            (union(*laces), lace or Paint((.88, .89, .90), .8, kind=CLOTH), 1.5, .8), (tongue, accent or Paint((1, 1, 1), .7, team=1, kind=CLOTH, bump=fabric()), 1.2, .8), (lining, cloth('#1b2338', .85), 1, .6), (tab, accent or Paint((1, 1, 1), .7, team=1, kind=CLOTH), 1.2, .6),
            (sock, band or cloth('#e9ebee', .8, bump=rib(lambda x, y, z: np.arctan2(x, z) * .04, .0045, .0006)), 1, .6), step=.0024, reach=.05)


def greaved(av, leather_=None, plates=None, trim=None, sole=None, steps=6):
    """革の足袋に、甲の板を重ねた具足の靴。"""
    body = last(1.0, .002, -.098)
    ankle = loft([[-.050, .038, .054, -.030], [.000, .038, .052, -.032], [.060, .040, .054, -.028], [.110, .044, .056, -.020]], 2.2)
    foot = union(body, ankle, k=.034)
    fold_ = lambda p, n: .0016 * noise(p * [1, 2.4, 1], 34) + leather(p, n)
    print_ = footprint(1.0, .0025)
    base = both(lambda x, y, z: print_(x, z), lambda x, y, z: y + .092 - 1.6 * np.clip(z - .150, 0, .1) ** 2, lambda x, y, z: -.108 + 1.6 * np.clip(z - .150, 0, .1) ** 2 - y, k=.004)
    # 甲の板は足首側が上に重なる。
    lames = []
    for i in range(steps):
        a, b = .030 + i * .030, .068 + i * .030
        way = lambda x, y, z: z - .55 * (y + .05) + 2.2 * x * x
        lames.append(both(grow(foot, .0095 - i * .0006), lambda x, y, z, a=a, b=b: np.maximum(a - way(x, y, z), way(x, y, z) - b), lambda x, y, z: -.076 - y + .05 * np.clip(.1 - z, 0, .1), k=.0025))
        lames[-1] = both(lames[-1], lambda x, y, z, b=b, i=i: -(foot(x, y, z)) - .001, k=.001)
    toe = both(grow(foot, .0070), lambda x, y, z: .205 - z - .3 * (y + .07), lambda x, y, z: -.090 - y, k=.004)
    edges = union(*[both(grow(f, .0012), lambda x, y, z, b=.068 + i * .030: np.abs(z - .55 * (y + .05) + 2.2 * x * x - b + .003) - .0024, k=.001) for i, f in enumerate(lames)])
    av.part('shoe', (foot, (leather_ or Paint('#17151a', .6, kind=LEATHER)).but(bump=fold_), 1.3, 1), (union(*lames), plates, 1.4, 1.1), (toe, plates, 1.3, 1), (edges, trim, 1.2, .8), (base, sole or Paint('#3a2d20', .8), 1, .8), step=.0025, reach=.05)


def dress(av, leather_, sole, spat=None, button=None, high=.10):
    """磨いた革靴。土踏まずの浮いた底、かかと、つま先の一文字飾り。spat を渡すと足首に脚絆を巻く。"""
    foot = last(.94, .002, -.092)
    collar = loft([[-.050, .036, .052, -.030], [-.005, .037, .051, -.032], [.030, .039, .052, -.032], [high, .043, .053, -.022]], 2.2)
    upper = union(foot, collar, k=.034)
    cap = lambda x, y, z: .152 - z + 5.0 * x * x - .30 * (y + .07)
    quarter = lambda x, y, z: z - .050 - .9 * np.clip(y + .06, 0, .1) + 3 * x * x
    holes = lambda p, n: -.0007 * np.exp(-((np.abs(at(cap)(p)) - .0045) / .0012) ** 2) * (np.sin(p[:, 0] * 900) > .2)
    gloss = leather_.but(bump=total(lambda p, n: .0005 * noise(p, 26) + .0010 * np.sin(p[:, 2] * 380) * np.exp(-((p[:, 2] - .118) / .016) ** 2) * np.clip(n[:, 1], 0, 1),
                                    seam(cap, .0008, .0009), seam(quarter, .0008, .0009), holes))
    print_ = footprint(.94, .0035)
    lift = lambda z: 1.7 * np.clip(z - .150, 0, .1) ** 2
    welt = both(lambda x, y, z: print_(x, z), lambda x, y, z: y + .0885 - lift(z), lambda x, y, z: -.0970 + lift(z) + .0 * x - y, k=.0025)
    heel = both(lambda x, y, z: footprint(.94, .0015)(x, z), lambda x, y, z: z + .038 - 6 * x * x, below(-.094), above(-.108), k=.0025)
    front = both(lambda x, y, z: footprint(.94, .0005)(x, z), lambda x, y, z: .045 - z, lambda x, y, z: y + .095 - lift(z), lambda x, y, z: -.106 + lift(z) - y, k=.0025)
    stitch = lambda p, n: -.0007 * (np.sin(p[:, 2] * 1100 + p[:, 0] * 1100) > .3) * (n[:, 1] > .5)
    layers = [(upper, gloss, 1.5, 1.2), (welt, sole.but(bump=stitch), 1.2, 1), (union(heel, front), sole, 1.1, .8)]
    if spat:
        over = lambda x, y, z: z - .075 + .55 * (y + .02) + 3.5 * x * x
        gaiter = both(grow(upper, .0055), over, lambda x, y, z: -.060 - y - .22 * np.clip(z, 0, .1), k=.004)
        side = lambda x, y, z: z + .012 + .25 * y
        layers.append((gaiter, spat.but(bump=total(fabric(), lambda p, n: seam(side, .0010, .0012, .0040)(p, n) * (p[:, 0] > 0), seam(lambda x, y, z: over(x, y, z) + .006, .0006, .0005, .0022))), 1.4, 1))
        dots = []
        for i in range(5):
            y = -.040 + i * .026
            z = -.012 - .25 * y + .008
            x = max(np.linspace(.02, .08, 121), key=lambda q: -abs(float(gaiter(*[np.array([v], F) for v in (q, y, z)])[0])))
            dots.append(ellipsoid((x + .001, y, z), (.0035, .0050, .0050)))
        layers.append((union(*dots), button, 1.6, .8))
        layers.append((both(grow(upper, .0040), lambda x, y, z: np.abs(z + .010 + .1 * y) - .0075, below(-.050), above(-.096), k=.002), leather_, 1.2, .8))
    av.part('shoe', *layers, step=.0024, reach=.05)


def tabi(av, sock, sole, strap, top_=.075, edge_=None):
    """指先の割れた足袋と、鼻緒の付いた草履。"""
    foot = last(.94, .001, -.082)
    split = lambda x, y, z: np.maximum(np.abs(x + .013 - .10 * np.clip(z - .12, 0, .1)), .135 - z)
    foot = groove(foot, split, .0042, .016)
    leg = loft([[-.050, .036, .052, -.030], [-.005, .036, .050, -.032], [.030, .038, .051, -.030], [top_, .043, .053, -.022]], 2.2)
    body = union(foot, leg, k=.034)
    back = lambda x, y, z: x + (z > -.03) * 1
    crease = lambda p, n: .0012 * noise(p * [1, 2.2, 1], 36) + .0008 * np.sin(p[:, 1] * 330 + 3 * p[:, 2]) * np.clip((p[:, 1] + .02) / .04, 0, 1)
    rise = lambda z: .9 * np.clip(z - .150, 0, .1) ** 2
    print_ = footprint(1.0, .0055)
    slab = both(lambda x, y, z: print_(x, z), lambda x, y, z: y + .0800 - rise(z), lambda x, y, z: -.108 + rise(z) - y, k=.005)
    layer = lambda p, n: -.0012 * (np.exp(-((p[:, 1] + .0885 - rise(p[:, 2])) / .0011) ** 2) + np.exp(-((p[:, 1] + .0975 - rise(p[:, 2])) / .0011) ** 2))
    ridge = lambda x, z: max(np.linspace(-.08, .04, 241), key=lambda y: -abs(float(body(*[np.array([v], F) for v in (x, y, z)])[0])))
    ropes = []
    for a, b in ((-.046, .012), (.052, .000)):
        pts = [(-.012, ridge(-.012, .142) + .001, .142)]
        for t in (.25, .5, .75):
            x, z = -.012 + (a + .012) * t ** .8, .142 + (b - .142) * t
            pts.append((x, ridge(x, z) + .004, z))
        pts.append((a, -.076, b))
        ropes.append(path(curve(pts, 22), .0074))
    ropes.append(capsule((-.0125, ridge(-.012, .142) + .001, .142), (-.0125, -.080, .150), .0046))
    av.part('shoe', (body, sock.but(bump=total(crease, seam(back, .0009, .0009))), 1.5, 1.1), (slab, sole.but(bump=layer), 1.2, 1), (union(*ropes, k=.004), strap, 1.4, .9),
            *([(both(grow(leg, .003), between(top_ - .018, top_ - .006), k=.003), edge_, 1.2, .8)] if edge_ else []), step=.0024, reach=.05)
