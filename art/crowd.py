"""観客の造形。座面の中心を原点、正面を +Z とする。1単位は約0.75m。"""
import multiprocessing
import pickle
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from sdf import *

M = 1.34


def person(build, pose):
    """部位ごとの距離関数。build は体格と髪型、pose は sit / lean / clap / arms / stand / wave / fist。"""
    wide = [1.0, 0.88, 1.12, 0.94][build]
    up = pose in ('stand', 'arms', 'fist')
    lean = {'lean': 0.16, 'sit': -0.05, 'clap': 0.05, 'wave': 0.02}.get(pose, 0.02)
    hip = 0.42 if up else 0.08
    top = hip + 0.50
    chest = lean
    m = lambda f: (lambda x, y, z: f(x / M, y / M, z / M) * M)
    trunk = loft([[hip - 0.10, 0.165 * wide, 0.115, 0], [hip + 0.05, 0.165 * wide, 0.12, chest * 0.15], [hip + 0.25, 0.170 * wide, 0.112, chest * 0.5],
                  [hip + 0.42, 0.205 * wide, 0.108, chest * 0.9], [top, 0.13, 0.08, chest], [top + 0.04, 0.062, 0.06, chest]], 2.4)
    hx, hy, hz = 0.0, top + 0.17, chest + 0.03
    skull = union(ellipsoid((hx, hy + 0.02, hz), (0.077, 0.105, 0.095)), ellipsoid((hx, hy - 0.045, hz + 0.022), (0.056, 0.065, 0.066)), k=0.04)
    nose = capsule((0, hy + 0.01, hz + 0.092), (0, hy - 0.022, hz + 0.104), 0.008, 0.013)
    neck = capsule((0, top - 0.02, chest), (0, hy - 0.04, hz - 0.01), 0.052, 0.050)
    cap = grow(ellipsoid((hx, hy + 0.024, hz - 0.004), (0.080, 0.108, 0.098)), 0.010 + 0.006 * (build % 2))
    fringe = lambda x, y, z: (hy + 0.045 - y) + 1.4 * np.maximum(z - hz - 0.02, 0) * 0.35 - 0.9 * np.maximum(hz - 0.0 - z, 0)
    hair = both(cap, fringe, k=0.012)
    if build in (1, 3):
        hair = union(hair, both(ellipsoid((0, hy - 0.05, hz - 0.045), (0.098, 0.19 if build == 1 else 0.12, 0.075)), lambda x, y, z: z - hz + 0.0, k=0.02), k=0.03)
    shirt, skin = [trunk], [skull, neck, nose]
    for s in (-1, 1):
        a = (s * 0.185 * wide, top - 0.065, chest)
        elbow, hand = {
            'sit': ((s * 0.235 * wide, top - 0.33, chest + 0.03), (s * 0.075, hip + 0.10, 0.27)),
            'lean': ((s * 0.25 * wide, top - 0.30, chest + 0.12), (s * 0.05, top - 0.24, chest + 0.30)),
            'clap': ((s * 0.24 * wide, top - 0.28, chest + 0.11), (s * 0.035, top - 0.10, chest + 0.29)),
            'arms': ((s * 0.27, top + 0.18, chest + 0.03), (s * 0.22, top + 0.45, chest + 0.06)),
            'stand': ((s * 0.24 * wide, top - 0.27, chest + 0.12), (s * 0.035, top + 0.02, chest + 0.27)),
            'wave': ((s * 0.24, top - (0.28 if s < 0 else -0.14), chest + 0.06), (s * (0.08 if s < 0 else 0.27), top - (0.2 if s < 0 else -0.40), chest + (0.26 if s < 0 else 0.05))),
            'fist': ((s * 0.25, top - (0.29 if s > 0 else -0.16), chest + 0.06), (s * (0.18), top - (0.10 if s > 0 else -0.44), chest + (0.25 if s > 0 else 0.07))),
        }[pose]
        shirt.append(capsule(a, elbow, 0.062, 0.050))
        long = build in (0, 3)
        (shirt if long else skin).append(capsule(elbow, hand, 0.045 if long else 0.036, 0.036 if long else 0.029))
        tip = np.array(hand) + (np.array(hand) - np.array(elbow)) * 0.24
        skin.append(capsule(hand, tip, 0.034, 0.030))
    pants, shoes = [], []
    for s in (-1, 1):
        knee = (s * 0.10, hip - 0.42, 0.06) if up else (s * 0.115, 0.10, 0.42)
        foot = (s * 0.10, -0.42, 0.02 if up else 0.40)
        pants += [capsule((s * 0.085, hip - 0.04, 0), knee, 0.085, 0.064), capsule(knee, foot, 0.062, 0.050)]
        shoes.append(capsule((foot[0], -0.44, foot[2]), (foot[0], -0.45, foot[2] + 0.15), 0.048, 0.042))
    folds = lambda f: (lambda x, y, z: f(x, y, z) + 0.004 * np.sin(38 * y + 17 * x) * np.sin(23 * x + 9 * z + build))
    return [('shirt', m(folds(union(*shirt, k=0.05))), 900), ('skin', m(union(*skin, k=0.012)), 800), ('hair', m(hair), 380),
            ('pants', m(union(*pants, k=0.03)), 420), ('shoes', m(union(*shoes)), 100)]


poses = ['sit', 'lean', 'clap', 'arms', 'stand', 'wave', 'fist']


def make(key):
    return key, [(slot, *mesh(f, (-.6, -.75, -.4), (.6, 1.9, .95), 0.021, keep)) for slot, f, keep in person(*key)]


if __name__ == '__main__':
    with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
        out = dict(pool.map(make, [(b, p) for b in range(4) for p in poses]))
    (Path(__file__).parent / 'crowd.pkl').write_bytes(pickle.dumps(out))
    print(len(out), sum(len(t) for v in out.values() for _, _, t, _ in v))
