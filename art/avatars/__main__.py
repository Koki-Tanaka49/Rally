"""アバターの部品を作り、public/avatars/<名前>.bin に書き出す。

  python art/avatars            すべて
  python art/avatars ace neon   名前を渡したものだけ
"""
import importlib
import json
import multiprocessing
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from kit import *

here = Path(__file__).parent
out = here.parent.parent / 'public/avatars'
names = ['ace', 'panda', 'comet', 'neon', 'kitsune', 'clock', 'magma', 'jinrai', 'hyoka', 'ryuga']
density = 6800  # 1平方メートルあたりの三角形


def bounds(f):
    """粗い格子で形のある範囲を探す。"""
    s = 0.02
    a = np.arange(-1.4, 1.0, s, F)
    near = np.broadcast_to(f(*np.meshgrid(a, a, a, indexing='ij', sparse=True)), (len(a),) * 3) < s * 1.3
    if not near.any():
        raise ValueError('形がない')
    spans = [np.flatnonzero(near.any(axis=tuple({0, 1, 2} - {i}))) for i in range(3)]
    return [a[k[0]] - s for k in spans], [a[k[-1]] + s for k in spans]


def weights(chains, v):
    """頂点を、近い列の前後2節へ割り当てる。"""
    spots, owner = [], []
    for c, chain in enumerate(chains):
        for i, p in enumerate(chain[:-1]):
            q = chain[i + 1]
            a, b = np.array(p, F), np.array(q, F)
            t = np.clip((v - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            spots.append((np.linalg.norm(v - a - t[:, None] * (b - a), axis=1), t))
            owner.append((c, i))
    size = [len(chain) - 1 for chain in chains]
    first = np.cumsum([0] + size)
    dist = np.array([s[0] for s in spots])
    along = np.array([s[1] for s in spots])
    # 列ごとに最も近い節を選び、近い2列を距離で混ぜる。
    per = []
    for c in range(len(chains)):
        block = dist[first[c]:first[c + 1]]
        i = block.argmin(0)
        per.append((block.min(0), i, along[first[c] + i, np.arange(len(v))]))
    d = np.array([p[0] for p in per])
    order = np.argsort(d, 0)
    index, weight = np.zeros((len(v), 4), int), np.zeros((len(v), 4), F)
    n = np.arange(len(v))
    pick = order[:2] if len(chains) > 1 else order[:1]
    total = sum(1 / (d[c, n] ** 2 + 1e-5) for c in pick)
    for j, c in enumerate(pick):
        share = 1 / (d[c, n] ** 2 + 1e-5) / total
        i = np.array([p[1] for p in per])[c, n]
        t = np.array([p[2] for p in per])[c, n]
        last = np.array(size)[c] - 1
        # 節の骨は付け根側にあるので、節の中ほどを境に前後へ混ぜる。
        other = np.clip(np.where(t > .5, i + 1, i - 1), 0, last)
        w = np.abs(t - .5)
        base = first[c]
        index[:, 2 * j], index[:, 2 * j + 1] = base + i, base + other
        weight[:, 2 * j], weight[:, 2 * j + 1] = share * (1 - w), share * w
    return index, weight


def build(job):
    who, name, lite = job
    av = importlib.import_module(who).avatar
    step, components, reach = av.parts[name]
    if lite:
        step *= 1.6
    everything = union(*[c[0] for c in components])
    got = dict(position=[], normal=[], color=[], surface=[], grain=[], index=[])
    base = 0
    for i, (f, (color, rough, metal, glow, team, grain), fine) in enumerate(components):
        try:
            lo, hi = bounds(f)
            # 面積に応じて三角形を配る。
            a, t = raw(f, lo, hi, step * (1 if lite else 1.5))
        except ValueError as error:
            if lite:
                continue  # 影では見えない細さ
            raise ValueError(f'{who} の {name} の {i} 番目: {error}')
        area = np.linalg.norm(np.cross(a[t[:, 1]] - a[t[:, 0]], a[t[:, 2]] - a[t[:, 0]]), axis=1).sum() / 2
        keep = int(max(40, area * density * .16)) if lite else int(max(110, area * density * fine))
        v, t, n = mesh(f, lo, hi, step, keep)
        ao = occlusion(everything, v, n, reach)
        one = np.ones((len(v), 1), F)
        rgb = color(v) if callable(color) else one * np.array(color, F)
        got['position'].append(v)
        got['normal'].append(n)
        got['color'].append(np.hstack([np.clip(rgb, 0, 1) ** (1 / 2.2), one * team]))
        got['surface'].append(np.hstack([one * rough, one * metal, one * glow, ao[:, None]]))
        got['grain'].append(one * grain)
        got['index'].append(t + base)
        base += len(v)
    m = {k: np.concatenate(v) for k, v in got.items()}
    if name in av.chains:
        m['bones'], m['weights'] = weights(av.chains[name]['chains'], m['position'])
    return job, m


def raw(f, lo, hi, step):
    lo, hi = np.array(lo, F) - 2 * step, np.array(hi, F) + 2 * step
    axes = [np.arange(a, b, step, F) for a, b in zip(lo, hi)]
    grid = np.array(np.broadcast_to(f(*np.meshgrid(*axes, indexing='ij', sparse=True)), [len(a) for a in axes]), F)
    if grid.min() > 0:
        raise ValueError('形がない')
    v, t, _, _ = marching_cubes(grid, 0, spacing=(step,) * 3)
    return v, t


def pack(av, done):
    head, chunks, at = {}, [], 0
    for name in av.parts:
        for lite in (False, True):
            m = done[av.name, name, lite]
            lo, hi = m['position'].min(0), m['position'].max(0)
            entry = dict(lo=np.round(lo, 5).tolist(), size=np.round(hi - lo, 5).tolist(), vertices=len(m['position']), triangles=len(m['index']), at=at)
            blocks = [np.round((m['position'] - lo) / (hi - lo) * 65535).astype('<u2'), np.round(m['normal'] * 127).astype('i1'),
                      np.round(m['color'] * 255).astype('u1'), np.round(m['surface'] * 255).astype('u1'), m['index'].astype('<u4' if len(m['position']) > 65535 else '<u2'),
                      m['grain'].astype('u1')]
            if 'bones' in m:
                entry['soft'] = True
                blocks += [m['bones'].astype('u1'), np.round(m['weights'] * 255).astype('u1')]
            for b in blocks:
                data = b.tobytes()
                data += b'\0' * (-len(data) % 4)
                chunks.append(data)
                at += len(data)
            head[name + ('.lite' if lite else '')] = entry
    if av.chains:
        head[''] = av.chains
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    out.mkdir(exist_ok=True)
    (out / (av.name + '.bin')).write_bytes(np.array([len(text)], '<u4').tobytes() + text + b''.join(chunks))
    print(av.name, sum(done[av.name, n, False]['index'].shape[0] for n in av.parts), '三角形', (4 + len(text) + at) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    want = sys.argv[1:] or names
    looks = {n: importlib.import_module(n).avatar for n in want}
    jobs = [(n, p, lite) for n in want for p in looks[n].parts for lite in (False, True)]
    done = {}
    with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
        for job, m in pool.map(build, jobs):
            done[job] = m
            if len([1 for j in done if j[0] == job[0]]) == 2 * len(looks[job[0]].parts):
                pack(looks[job[0]], done)
