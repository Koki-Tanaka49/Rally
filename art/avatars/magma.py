"""マグマ。割れた岩の下で溶岩が脈打つ巨人。"""
from kit import *
from garments import *
from cloths import *
from hands import hand
from visage import enlarged
from rig import Rig, unit
from studio import Avatar

rig = Rig(.335, .020, hip=.168, seat=-.500, arm=.53, leg=.43, flank=.03)
avatar = av = Avatar('magma', rig, detail=.52, quality=(62, 70, 62))


def shard(s):
    """面ごとに濃さの違う結晶。根元は暗く沈む。"""
    f = np.sin(s.n @ np.array((12.9, 7.2, 9.7), F)) * .5 + .5
    s.color *= (.55 + .60 * f)[:, None]
    a, b = cells(s.p + .012 * noise(s.p, 30)[:, None], 24)
    s.mix(np.clip(1 - (b - a) * 9, 0, 1) * .35, (1, 1, 1), team=.55)


SHARD = Paint((1, 1, 1), .10, team=1, glow=.12, kind=CRYSTAL, paint=shard, bump=lambda p, n: .0006 * noise(p, 60))
IRON = mat('#4a4340', .5, 1.0, grain=HAMMERED)


def heat(s):
    """奥ほど白熱し、表に近いところは赤く冷める。"""
    n = np.clip(.5 + .6 * noise(s.p, 34) + .35 * noise(s.p, 90, 1), 0, 1)
    s.color[:] = np.stack([np.full(len(n), .90), .060 + .22 * n ** 2, .004 + .030 * n ** 4], 1)
    # 冷えて固まりかけた皮が、ところどころに浮く。
    a, b = cells(s.p + .010 * noise(s.p, 40)[:, None], 34, 5)
    s.mix(np.clip((b - a) * 7 - .75 + .5 * noise(s.p, 50, 7), 0, 1) * .96, '#241c1a', glow=0)


LAVA = Paint((.9, .1, .01), .6, glow=.52, paint=heat, bump=lambda p, n: .0014 * noise(p, 70))


def scorched(f):
    """割れ目に近いほど焼けて赤くにじむ岩肌。f は rocks() の形。"""
    def paint(s):
        rock_paint(s)
        d = f.crack(*s.p.T)
        s.color *= np.clip(.55 + d * 40, .5, 1.12)[:, None]
        hot = np.exp(-np.maximum(d - .0020, 0) / .0017) * np.clip(.62 + .7 * noise(s.p, 26, 5), 0, 1)
        s.mix(hot * .92, (.85, .10, .008), glow=.42)
        # 細いひび。
        a, b = cells(s.p + .010 * noise(s.p, 60)[:, None], 46, 3)
        thin = np.clip(1 - (b - a) * 22, 0, 1) * np.clip(noise(s.p, 15, 8) * 3 - .5, 0, 1)
        s.mix(thin * .85, (.80, .09, .008), glow=.36)
        # 上を向いた面には灰が積もる。
        s.mix(np.clip(s.n[:, 1] * 1.2 - .45 + .5 * noise(s.p, 60), 0, 1) * (1 - hot) * .30, '#8d8580')
    return Paint('#453d3a', .86, kind=ROCK, paint=paint, bump=craggy)


def craggy(p, n):
    a, b = cells(p + .006 * noise(p, 40)[:, None], 60, 1)
    return .0020 * noise(p, 40) + .0012 * noise(p, 110, 1) + .0006 * noise(p, 260, 2) + .0016 * np.clip((b - a) * 3, 0, 1)


def ashen(s):
    rock_paint(s)
    a, b = cells(s.p + .006 * noise(s.p, 60)[:, None], 58, 3)
    s.mix(np.clip(1 - (b - a) * 9, 0, 1) * .9, (.85, .12, .010), glow=.45)


BASALT = Paint('#453d3a', .86, kind=ROCK, paint=rock_paint, bump=craggy)
DARKROCK = Paint('#2a2525', .82, kind=ROCK, paint=rock_paint, bump=craggy)


def rocks(f, seed, count, lo, hi, gap=.0016, rise=.012, skin=.013):
    """ボロノイの境目で岩を割り、かけらごとに高さを変える。"""
    rng = np.random.default_rng(seed)
    pts = (rng.uniform(0, 1, (count, 3)) * (np.array(hi) - lo) + lo).astype(F)
    lift = rng.uniform(-.4, 1, count).astype(F)
    tilt = rng.normal(0, .35, (count, 3)).astype(F)

    def split(x, y, z):
        x, y, z = np.broadcast_arrays(x, y, z)
        # 割れ目をまっすぐにしない。
        x, y, z = x + F(.0055) * np.sin(y * 71 + z * 43), y + F(.0055) * np.sin(z * 67 + x * 39), z + F(.0055) * np.sin(x * 73 + y * 41)
        one = np.full(x.shape, 9, F)
        two = one.copy()
        high = np.zeros(x.shape, F)
        for p, l, t in zip(pts, lift, tilt):
            d = length(x - p[0], y - p[1], z - p[2])
            near = d < one
            two = np.where(near, one, np.minimum(two, d))
            high = np.where(near, l * rise + t[0] * (x - p[0]) + t[1] * (y - p[1]) + t[2] * (z - p[2]), high)
            one = np.where(near, d, one)
        return (two - one) / 2, high

    def g(x, y, z):
        edge, high = split(x, y, z)
        d = f(x, y, z)
        # 見えない奥は作らない。
        return np.maximum(smax(d - skin - np.clip(high, -.006, .022), gap - edge, .005), -.006 - d)
    g.crack = lambda x, y, z: split(x, y, z)[0]
    return g


def stone(name, f, seed, count, lo, hi, *extra, **k):
    r = rocks(f, seed, count, lo, hi, **k)
    av.part(name, (r, scorched(r), 1.0, 1.1), (f, LAVA, .4, .7), *extra, step=.0036, reach=.05)


head = union(ellipsoid((0, -0.010, 0.0), (0.118, 0.128, 0.122)), box((0, -0.080, 0.050), (0.090, 0.050, 0.075), 0.030), k=.05)
brow = union(turn(box((0.052, 0.034, 0.112), (0.066, 0.020, 0.030), 0.014), 'z', .26, (0.052, .034, 0)), k=.01)
brow = mirror(brow)
eyes = mirror(turn(ellipsoid((0.050, 0.004, 0.124), (0.030, 0.0125, 0.024)), 'z', .28, (0.050, 0, 0)))
jaw = both(box((0, -0.105, 0.078), (0.084, 0.036, 0.062), 0.016), k=.004)
fang = mirror(union(capsule((0.050, -0.090, 0.138), (0.054, -0.044, 0.146), .013, .003), capsule((0.020, -0.086, 0.142), (0.021, -0.062, 0.148), .009, .002)))
horn = union(*[crystal(b, t, r) for b, t, r in (((.0, .08, -.02), (0, .275, -.075), .036), ((.052, .072, -.02), (.110, .235, -.065), .030), ((-.052, .072, -.02), (-.110, .220, -.065), .030), ((.030, .05, -.09), (.060, .200, -.185), .026), ((-.030, .05, -.09), (-.060, .190, -.185), .026))])
skull = grow(head, .008)
skull.crack = rocks(head, 5, 30, (-.14, -.16, -.14), (.14, .15, .14)).crack
av.part('head', *enlarged([(cut(skull, grow(eyes, .006), k=.004), scorched(skull), 1.3, 1.3), (brow, DARKROCK, 1.5), (eyes, mat((1, .62, .16), .4, glow=1), 1.6), (jaw, DARKROCK, 1.4), (fang, Paint('#c9b9a0', .5, bump=lambda p, n: .0008 * noise(p * [1, .2, 1], 160)), 1.6), (horn, SHARD, 1.2)], 1.22, (0, 0, .01)), step=.0042, reach=.05)
# 肩と背中が盛り上がり、腰へ向かって細くなる、逆三角の大きな胴。首は岩に埋もれる。
body = union(loft([[-0.52, 0.205, 0.165, 0.004], [-0.42, 0.216, 0.176, 0.010], [-0.28, 0.244, 0.200, 0.014], [-0.12, 0.326, 0.236, 0.006], [0.02, 0.352, 0.232, -0.020], [0.13, 0.290, 0.200, -0.050], [0.22, 0.180, 0.150, -0.080], [0.28, 0.08, 0.08, -0.09]], 2.3),
             mirror(ellipsoid((0.150, -0.060, 0.158), (0.150, 0.112, 0.086))), mirror(ellipsoid((.200, .130, -.050), (.140, .100, .130))), ellipsoid((0, -.02, -.170), (.230, .200, .100)), k=.05)
hump = union(crystal((.13, .10, -.20), (.27, .37, -.33), .064), crystal((-.13, .10, -.20), (-.25, .33, -.35), .060), crystal((0, .06, -.23), (.01, .27, -.44), .054), crystal((.22, -.05, -.18), (.40, .09, -.34), .044), crystal((-.22, -.05, -.18), (-.40, .07, -.35), .046), crystal((.06, -.16, -.22), (.10, -.09, -.41), .038), crystal((-.08, -.14, -.22), (-.15, -.05, -.40), .036))
core = union(ball((0, -.095, .262), .060), k=.01)
ring = union(torus((0, -.095, .268), .074, .020, 'z'), k=.01)
stone('torso', body, 11, 92, (-.38, -.54, -.28), (.38, .28, .26), (hump, SHARD, .9), (core, LAMP, 1.2), (ring, IRON, 1.2))
hips = union(seat(.250, .186), mirror(ellipsoid((.13, -.50, 0), (.150, .120, .165))), k=.06)
belt = both(grow(hips, .030), between(-.470, -.410), k=.010)
stone('pelvis', hips, 7, 30, (-.29, -.65, -.2), (.29, -.36, .2), (belt, IRON, 1.0), (box((0, -.440, .214), (.056, .046, .020), .008), TEAM, 1.2))
# 手足の部品は、まんなかが原点で、+Y が胴側。
up, low = rig.arm / 2, rig.leg / 2
boulder = union(ellipsoid((.030, up - .030, 0), (.195, .175, .190)), ellipsoid((.004, -.03, .012), (.128, .190, .132)), capsule((0, up, 0), (0, -up, 0), .105), k=.05)
stone('upperArm', boulder, 3, 46, (-.18, -.30, -.2), (.24, .42, .2), (union(crystal((.12, up + .06, 0), (.25, up + .26, -.03), .044), crystal((.16, up + .02, .08), (.34, up + .13, .10), .034), crystal((.16, up + .02, -.08), (.33, up + .15, -.13), .036)), SHARD, 1.0))
# 岩の籠手のような、太い前腕。手首で少しくびれる。
fore = union(ellipsoid((0, .035, 0), (.158, .205, .162)), capsule((0, up, 0), (0, -up + .02, 0), .108, .064), k=.05)
wrist = capsule((0, up, 0), (0, -up + .02, 0), .150, .064)
band = lambda more, a, b, k: both(grow(wrist, more), between(a, b), k=k)
stone('forearm', fore, 9, 42, (-.18, -.28, -.18), (.18, .30, .18), (band(.027, -.205, -.150, .008), IRON, .9), (band(.033, -.185, -.170, .004), LAMP, .8), (union(crystal((.10, .09, -.05), (.235, .20, -.09), .034), crystal((.12, .01, -.03), (.225, .07, -.06), .024)), SHARD, 1.0))
# 脚は短く太い柱。
column = union(capsule((0, low, 0), (0, -low, 0), .150, .122), ellipsoid((0, .03, .012), (.156, .17, .160)), k=.04)
stone('thigh', column, 21, 32, (-.18, -.28, -.18), (.18, .28, .18))
pillar = union(capsule((0, low, 0), (0, -low + .02, 0), .118, .122), ellipsoid((0, low - .03, .052), (.108, .105, .092)), ellipsoid((0, -low + .05, 0), (.150, .11, .150)), k=.04)
stone('shin', pillar, 23, 32, (-.17, -.26, -.17), (.17, .29, .17), (both(grow(pillar, .030), between(-.080, -.036), k=.008), IRON, .8))
outline = lambda x, y, z: (length(np.abs(x) / .158, (z - .060) / .225) - 1) * .15
foot = union(both(outline, lambda x, y, z: y - (.046 - .26 * np.clip(z, 0, .25)), above(-.098), k=.04), k=.01)
stone('shoe', foot, 31, 18, (-.17, -.11, -.18), (.17, .07, .30))
hand(av, BASALT.but(paint=ashen), back=DARKROCK, big=1.28)
