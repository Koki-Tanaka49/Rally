"""靴。足首が原点、つま先が +Z、底は y=-0.108。"""
from cloths import *


def last(wide=1.0, long=1.0):
    """足の輪郭。内側がまっすぐで、外側がふくらむ。"""
    def f(x, y, z):
        t = (z - .066) / (.182 * long)
        mid = .006 * np.sin(np.clip(t, -1, 1) * 1.7)
        w = (.0545 + .0210 * np.clip(t + .15, -.3, .75) - .012 * np.clip(.1 - t, 0, 1)) * wide
        k = np.sqrt(((x - mid) / w) ** 2 + np.abs(t) ** 2.6 + 1e-9)
        return (k - 1) * .055
    return f


def trainer(av, upper=None, accent=None, sole=None, lace=None, chunk=1.0):
    """卓球用の低い靴。甲の網目、当て革、かかとの受け、段のある底。"""
    out = last()
    ridge = lambda z: .030 - .36 * np.clip(z - .015, 0, .13) - .10 * np.clip(z - .145, 0, .2) - .10 * np.clip(-z - .02, 0, .1) * -1
    body = both(out, lambda x, y, z: y - ridge(z) - .05 * (.03 - np.abs(x)).clip(0, .03) + 5.2 * x * x, above(-.090), k=.040)
    body = union(body, loft([[-.05, .050, .066, -.008], [.014, .043, .056, -.010], [.034, .046, .060, -.012]], 2.2), k=.030)
    hole = loft([[-.03, .034, .046, -.010], [.05, .038, .052, -.012]], 2.2)
    shoe = cut(body, hole, k=.007)
    mesh_ = lambda p, n: -.0007 * np.clip(np.sin((p[:, 0] + .6 * p[:, 1]) * 1050) * np.sin((p[:, 2] + p[:, 1]) * 1050) * 2, 0, 1)
    toe = lambda x, y, z: .150 - z + 2.2 * np.abs(x) - .5 * (y + .06)
    eye = lambda x, y, z: np.maximum(np.abs(np.abs(x) - .024 - .02 * (z - .08)) - .0085, np.abs(z - .083) - .052)
    heel = lambda x, y, z: z + .040 + .55 * (y + .02)
    swoop = lambda x, y, z: np.maximum(np.abs(z - .010 + 1.15 * (y + .035) - 4 * (y + .035) ** 2) - .0125 + .10 * (y + .02), .020 - np.abs(x))

    def paint(s):
        x, y, z = s.p.T
        for f in (toe, eye, heel):
            s.mix(edge(f(x, y, z)), (1, 1, 1), team=1, rough=.34)
        s.mix(edge(swoop(x, y, z)), (.90, .91, .92), team=0, rough=.30)
    UP = Paint((.80, .81, .83), .72, kind=CLOTH, paint=paint, bump=total(
        lambda p, n: mesh_(p, n) * np.clip(np.minimum(np.minimum(at(toe)(p), at(eye)(p)), np.minimum(at(heel)(p), at(swoop)(p))) / .002, 0, 1),
        *[lambda p, n, f=f: .0011 * edge(at(f)(p), .0012) for f in (toe, eye, heel, swoop)],
        *[seam(lambda x, y, z, f=f: f(x, y, z) + .0030, .0005, .0005) for f in (toe, eye, heel)]))
    base = both(grow(out, .0075), lambda x, y, z: y + .072 - .10 * np.clip(-z, 0, .1) - .10 * np.clip(z - .17, 0, .1), lambda x, y, z: -.103 - y + .20 * np.clip(z - .165, 0, .1), k=.010)
    grooves = lambda p, n: -.0013 * np.exp(-((p[:, 1] + .0885) / .0014) ** 2) - .0010 * (np.sin(p[:, 2] * 330) > .6) * (p[:, 1] < -.0885)
    under = both(grow(out, .0045), below(-.099), lambda x, y, z: -.108 - y + .20 * np.clip(z - .165, 0, .1), k=.003)
    tread = lambda p, n: -.0022 * (np.sin(p[:, 2] * 300 + 9 * np.abs(p[:, 0]) * 20) > .5) * (n[:, 1] < -.5)
    laces = []
    for i in range(6):
        z = .046 + i * .0155
        y = ridge(z) + .0035
        laces.append(path([(-.026, y - .006, z - .003), (-.012, y + .0005, z), (.012, y + .0005, z + .002), (.026, y - .006, z + .006)], .0036))
    y = ridge(.040) + .008
    bow = [curve([(0, y, .040), (s * .016, y + .008, .034), (s * .030, y + .002, .040), (s * .014, y - .001, .046), (0, y, .042)], 9) for s in (-1, 1)]
    laces += [path(list(b), .0026) for b in bow]
    tongue = both(box((0, .034, .036), (.024, .034, .006), .005), lambda x, y, z: y - .060, k=.004)
    tongue = turn(tongue, 'x', -.50, (0, .02, .040))
    av.part('shoe', (shoe, UP, 1.5, 1.1), (base, sole or Paint((.84, .85, .86), .42, bump=grooves), 1.2, 1), (under, Paint((.03, .03, .035), .75, bump=tread), 1, .8),
            (union(*laces), lace or Paint((.88, .89, .90), .8, kind=CLOTH), 1.5, .8), (tongue, Paint((1, 1, 1), .7, team=1, kind=CLOTH), 1, .7),
            (cylinder((0, .02, -.010), .036, .05, 'y', .01), cloth('#e9ebee', .8), .6, .5), step=.0026, reach=.05)
