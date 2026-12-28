"""素手と手袋。指は3節で、付け根、しわ、爪まで作る。"""
from kit import *
from studio import Paint

rows = (('finger0', .050, .0136, .0126), ('finger1', .036, .0126, .0116), ('finger2', .030, .0117, .0096))


def hand(av, skin, nail=None, back=None, seam=None, big=1.0, pad=None, gauntlet=None):
    """skin は手のひらと指、nail を渡すと爪、back を渡すと甲と指に載せる当て革や装甲。"""
    from cloths import painted
    skin, nail, back = (m and painted(m) for m in (skin, nail, back))
    b = big
    # 親指の付け根と小指側のふくらみ、甲の丸み。甲は -Y、手のひらは +Y。
    palm = union(loft_z([[-.082, .031, .022, 0], [-.055, .040, .024, 0], [-.020, .055, .0235, 0], [.020, .0625, .0215, 0], [.050, .0620, .0185, 0], [.064, .057, .0140, 0]], b),
                 *[ball(((i - 1.5) * .0305 * b, -.004, .052), .0168 * b) for i in range(4)], k=.012)
    palm = union(palm, ellipsoid((-.034 * b, .012, -.022), (.022 * b, .014, .038)), ellipsoid((.036 * b, .010, -.026), (.018 * b, .012, .040)), k=.018)
    palm = cut(palm, capsule((-.05 * b, .030, .030), (.05 * b, .030, .024), .0085), k=.012)
    tendons = lambda p, n: sum(.0010 * np.exp(-((p[:, 0] - (i - 1.5) * (.0305 + .10 * (p[:, 2] - .05)) * b) / .0045) ** 2) for i in range(4)) * np.clip(-n[:, 1], 0, 1) * np.clip((p[:, 2] + .05) / .06, 0, 1)
    from cloths import noise, total
    pores = lambda p, n: .00016 * noise(p, 420) + .0003 * noise(p, 90)
    layers = [(palm, skin.but(bump=total(tendons, skin.bump or pores) if not seam else total(tendons, seam)), 1.6, 1.1)]
    if back:
        layers.append((both(grow(palm, .005), below(-.006), lambda x, y, z: np.abs(z - .004) - .044, lambda x, y, z: np.abs(x) - .050 * b, k=.007), back, 1.6, 1))
        layers.append((union(*[ellipsoid(((i - 1.5) * .0305 * b, -.0165, .054), (.0135 * b, .0085, .0125)) for i in range(4)]), back, 1.6, 1))
    if gauntlet:
        # 手首を曲げても袖口とのすき間が見えないよう、手袋の筒を袖の中まで伸ばす。
        layers += [(f, painted(m), 1.3, 1) for f, m in gauntlet]
    av.part('palm', *layers, step=.0024, reach=.05)
    for name, l, r0, r1 in rows:
        tip = name == 'finger2'
        fingers, nails, plates = [], [], []
        for i in range(4):
            x, m = (i - 1.5) * .0305 * b, l * (1 if i in (1, 2) else .93)
            q0, q1 = r0 * b * (1 if i != 3 else .93), r1 * b * (1 if i != 3 else .93)
            f = capsule((x, 0, -.001), (x, -.0005, m - (q1 * .35 if tip else 0)), q0, q1)
            if not tip:
                f = union(f, ball((x, -.0012, m), q1 * 1.03), k=.006)
            fingers.append(f)
            nails.append(both(ellipsoid((x, -q1 * .62, m - q1 * .45), (q1 * .78, q1 * .52, q1 * 1.05)), grow(f, .0011), k=.0012))
            plates.append(both(grow(f, .0034), below(-.003), lambda x, y, z, m=m: np.abs(z - m * .48) - m * .33, k=.003))
        f = union(*fingers)
        lines = lambda p, n, l=l: -.0008 * sum(np.exp(-((p[:, 2] - l * k) / .0011) ** 2) for k in ((.02, .10, .95, 1.03) if not tip else (.02, .10)))
        layers = [(f, skin.but(bump=total(lines, skin.bump or pores) if not seam else lines), 1.8, 1)]
        if tip and nail:
            layers.append((union(*nails), nail, 2, 1))
        if back:
            layers.append((union(*plates), back, 1.6, 1))
        av.part(name, *layers, step=.0021, reach=.03)
    av.part('thumb', (union(capsule((0, 0, -.004), (0, 0, .050), .0185 * b, .0142 * b), ball((0, -.001, .054), .0146 * b), k=.006), skin, 1.8, 1),
            *([(both(grow(capsule((0, 0, 0), (0, 0, .052), .0165 * b, .0145 * b), .004), below(-.003), lambda x, y, z: np.abs(z - .026) - .017, k=.003), back, 1.6, 1)] if back else []), step=.0021, reach=.03)
    t = capsule((0, 0, 0), (0, -.0005, .030), .0142 * b, .0112 * b)
    av.part('thumbTip', (t, skin, 1.8, 1), *([(both(ellipsoid((0, -.0075 * b, .028), (.0092 * b, .0062 * b, .0125 * b)), grow(t, .0011), k=.0012), nail, 2, 1)] if nail else []), step=.0021, reach=.03)


def loft_z(rows_, b=1.0):
    """手首から指先へ、断面をつなぐ。"""
    f = loft([[z, w * b, d, c] for z, w, d, c in rows_], 2.5)
    return lambda x, y, z: f(x, z, y)
