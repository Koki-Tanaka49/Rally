"""東京・渋谷のステージを描く。

  python art/tokyo.py <fonts|slides|city|people|env|floor|all> <出力先> [解像度の倍率] [サンプル数]

街は Blender の Cycles で撮影位置から1枚に描き、ゲームでは同じ形の建物へ投影する。建物の形は tokyo-city.bin に書き出す。
大型ビジョン、人、車、信号、電車は public/tokyo.js が動かす。街の配置は特定の場所の写しではない。
看板は signs.py のオリジナル。方角はゲームと同じで、+x が右、+y が上、-z が奥。路面は y = street。
"""
import json
import math
import random
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

import clouds
import nature
import signs
from nature_sets import G, Shade

look = nature.layout['tokyo']
half, low, high, eye = nature.half, nature.low, nature.high, nature.eye
street = look['street']
here = Path(__file__).parent
storey = 4.3


class Atlas:
    """明るい絵（看板、窓、店先）を数枚の大きな画像へ詰める。"""
    size, limit = 4096, 4.0

    def __init__(self):
        self.pages, self.shelf = [], None

    def add(self, px):
        h, w = px.shape[:2]
        if self.shelf is None or self.shelf[0] + w + 2 > self.size:
            y = 0 if self.shelf is None else self.shelf[1] + self.shelf[2] + 2
            self.shelf = [0, y, 0]
        if not self.pages or self.shelf[1] + h + 2 > self.size:
            self.pages.append(np.zeros((self.size, self.size, 3), 'f'))
            self.shelf = [0, 0, 0]
        x, y, tall = self.shelf
        self.pages[-1][y:y + h, x:x + w] = px
        self.shelf = [x + w + 2, y, max(tall, h)]
        s, e = self.size, .5
        return len(self.pages) - 1, ((x + e) / s, 1 - (y + h - e) / s, (x + w - e) / s, 1 - (y + e) / s)


class City:
    def __init__(self, seed=11):
        self.rng = random.Random(seed)
        self.atlas = Atlas()
        self.solid = {}
        self.bright = []
        self.shape = []
        self.screens, self.lamps, self.signals, self.beacons = [], [], [], []
        rng = random.Random(5)
        kinds = {'office': 14, 'shop': 16, 'home': 8, 'bar': 8, 'dark': 2}
        self.rooms = {k: [self.atlas.add(signs.room(4 if k != 'shop' else 6, 3.6 if k != 'shop' else 5, rng, k, 44)) for _ in range(n)] for k, n in kinds.items()}
        self.bank = {}

    # ---- 形 ----
    def quad(self, material, points):
        v, f = self.solid.setdefault(material, ([], []))
        at = len(v)
        v += [G(*p) for p in points]
        f.append((at, at + 1, at + 2, at + 3))

    def glow(self, points, spot, power=1.0):
        """points は左下、右下、右上、左上。"""
        self.bright.append((points, spot, power))

    def block(self, material, c, a, b, d, face=None):
        """中心 c、3つの半分の辺 a、b、d の箱。"""
        c, a, b, d = (np.asarray(v, float) for v in (c, a, b, d))
        for n, u, v in ((a, b, d), (b, d, a), (d, a, b)):
            for s in (-1, 1):
                self.quad(material, [c + s * n - u - v, c + s * n + s * u - s * v + (0 if s > 0 else 0), c + s * n + u + v, c + s * n - s * u + s * v])

    def outline(self, points, kind=0):
        """ゲームで絵を投影する面。kind が1なら、またたくことのある看板。"""
        self.shape.append((kind, [tuple(p) for p in points]))

    def sign(self, w, h, calm, word=None, kind=None):
        """同じ大きさの看板は、何枚か作って使い回す。"""
        w, h = max(.8, round(w * 2) / 2), max(.8, round(h))
        key = (w, h, calm, word, kind)
        have = self.bank.setdefault(key, [])
        if len(have) < (1 if word else 3):
            have.append(self.atlas.add(signs.sign(w, h, self.rng, 40 if max(w, h) < 14 else 28, calm, word, kind)))
            return have[-1]
        return self.rng.choice(have)

    def calm(self, x, y, z):
        """球の後ろに見える場所か。"""
        far = eye[2] - z
        return abs(x) / far < .235 and -.30 < (y - eye[1]) / far < .10

    # ---- 建物 ----
    def lot(self, p, q, height, style, deep=16, blades=2, screen=None, ground=True, shut=0.0, flats=0):
        """p から q へ（外から見て左から右）の間口に、1棟を建てる。"""
        rng = self.rng
        p, q = np.array([p[0], p[1]], float), np.array([q[0], q[1]], float)
        long = np.linalg.norm(q - p)
        u = (q - p) / long
        out = np.array([-u[1], u[0]])

        def at(a, y, o=0.0):
            s = p + u * a + out * o
            return np.array([s[0], y, s[1]])
        U, N, Y = np.array([u[0], 0, u[1]]), np.array([out[0], 0, out[1]]), np.array([0, 1., 0])
        base, top = street, street + height
        wall = rng.choice(['tile', 'pale', 'dark', 'brown', 'grey']) if style != 'glass' else 'frame'
        # 躯体。横と上の面も持つ。
        self.block('body' if style == 'glass' else wall, at(long / 2, (base + top) / 2, -deep / 2 - .3), U * (long / 2 - .02), Y * height / 2, N * deep / 2)
        for a, b in (((0, 0), (long, 0)), ((long, 0), (long, -deep)), ((0, -deep), (0, 0))):
            self.outline([at(a[0], base, a[1]), at(b[0], base, b[1]), at(b[0], top, b[1]), at(a[0], top, a[1])])
        self.outline([at(0, top, 0), at(long, top, 0), at(long, top, -deep), at(0, top, -deep)])
        hole = screen and (screen[0] - screen[2] / 2, screen[0] + screen[2] / 2, screen[1] - screen[3] / 2, screen[1] + screen[3] / 2)

        def hidden(a, b, y0, y1):
            return hole and a > hole[0] - .3 and b < hole[1] + .3 and y0 > hole[2] - .5 and y1 < hole[3] + .5
        y = base
        if ground:
            # 店先。明るいガラスと、上に渡した看板。
            n = max(1, round(long / 6))
            for i in range(n):
                a, b = long * i / n + .15, long * (i + 1) / n - .15
                m = at((a + b) / 2, y)
                quiet = self.calm(*m)
                self.glow([at(a, y + .2, -.25), at(b, y + .2, -.25), at(b, y + 4.2, -.25), at(a, y + 4.2, -.25)], rng.choice(self.rooms['shop']), .45 if quiet else 1.0)
                self.block('metal', at((a + b) / 2, y + 2.2, -.05), U * .06, Y * 2, N * .1)
                self.block('metal', at(b + .15, y + 2.2, 0), U * .15, Y * 2.2, N * .22)
                self.glow([at(a, y + 4.4, .5), at(b, y + 4.4, .5), at(b, y + 5.8, .5), at(a, y + 5.8, .5)], self.sign(b - a, 1.4, quiet), 1)
                self.block('metal', at((a + b) / 2, y + 5.1, .2), U * (b - a) / 2, Y * .74, N * .28)
                if rng.random() < .5:
                    # 日よけ
                    self.block(rng.choice(['red', 'navy', 'green']), at((a + b) / 2, y + 4.15, .9), U * (b - a) / 2, Y * .06, N * .8 + Y * -.25)
            y += 6
        floors = int((top - y - .6) / storey)
        pitch = {'glass': 2.2, 'office': 2.8, 'mixed': 3.2}[style]
        bays = max(1, round((long - .6) / pitch))
        wide = (long - .6) / bays
        for k in range(floors):
            y0 = y + k * storey
            theme = rng.choice(['office', 'office', 'bar', 'home', 'shop'] if style == 'mixed' else ['office'])
            off = rng.random() < (.16 if style == 'mixed' else .24) + shut
            sill = .35 if style == 'glass' else 1.0
            for i in range(bays):
                a, b = .3 + i * wide, .3 + (i + 1) * wide
                if hidden(a, b, y0, y0 + storey):
                    continue
                kind = 'dark' if off or rng.random() < .14 else theme
                m = at((a + b) / 2, y0)
                self.glow([at(a, y0 + sill, -.28), at(b, y0 + sill, -.28), at(b, y0 + storey - .25, -.28), at(a, y0 + storey - .25, -.28)],
                          rng.choice(self.rooms[kind]), (.30 if self.calm(*m) else .62) * rng.uniform(.7, 1.2) * (.55 if style == 'glass' else 1))
            band = 'frame' if style == 'glass' else wall
            if not hidden(.3, long - .3, y0, y0 + sill):
                self.block(band, at(long / 2, y0 + (sill - .25) / 2, -.12), U * long / 2, Y * (sill + .25) / 2, N * (.10 if style == 'glass' else .16))
            # 袖の看板と、窓の上の横長の看板
            if style == 'mixed' and rng.random() < .55 and not hole:
                a = .5
                b = long * rng.choice([.55, .75, 1]) - .5
                self.glow([at(a, y0 + storey - 1.2, .22), at(b, y0 + storey - 1.2, .22), at(b, y0 + storey + .2, .22), at(a, y0 + storey + .2, .22)], self.sign(b - a, 1.4, self.calm(*at(a, y0))), 1)
                self.block('metal', at((a + b) / 2, y0 + storey - .5, .08), U * (b - a) / 2, Y * .72, N * .12)
            if style == 'mixed' and rng.random() < .6:
                # 室外機
                a = rng.uniform(1, long - 1)
                self.block('pale', at(a, y0 + .55, .35), U * .55, Y * .4, N * .28)
        for i in range(bays + 1):
            a = .3 + i * wide
            thin = .05 if style == 'glass' else .22
            if not (hole and hole[0] - .3 < a < hole[1] + .3):
                self.block('frame' if style == 'glass' else wall, at(a, (y + top) / 2, -.08), U * thin, Y * (top - y) / 2, N * (.16 if style == 'glass' else .2))
        self.block(wall, at(long / 2, top + .3, -.2), U * (long / 2), Y * .5, N * .5)
        # 屋上の設備
        for _ in range(3):
            self.block('grey', at(rng.uniform(2, max(2.1, long - 2)), top + 1.2, -rng.uniform(3, 9)), U * rng.uniform(.6, 2), Y * rng.uniform(.6, 1.6), N * 1.2)
        # 通りへ突き出した縦の看板
        spots = [.35, long - .35, long * .5][:blades]
        for a in spots:
            y0 = base + rng.uniform(6.5, 9)
            while y0 < top - 4:
                tall = min(rng.choice([5, 7, 9, 12]), top - y0)
                if tall < 4:
                    break
                w = rng.choice([1.5, 2, 2])
                quiet = self.calm(*at(a, y0 + tall / 2, 1))
                one = self.sign(w, tall, quiet)
                for s in (-1, 1):
                    c = a + s * .21
                    pts = [at(c, y0, .3 + (0 if s > 0 else w)), at(c, y0, .3 + (w if s > 0 else 0)), at(c, y0 + tall, .3 + (w if s > 0 else 0)), at(c, y0 + tall, .3 + (0 if s > 0 else w))]
                    # 外から読める向きにそろえる。
                    if s > 0:
                        pts = [pts[1], pts[0], pts[3], pts[2]]
                    self.glow(pts, one, 1)
                    self.outline(pts, 1)
                self.block('metal', at(a, y0 + tall / 2, .3 + w / 2), U * .2, Y * (tall / 2 + .06), N * (w / 2 + .05))
                self.outline([at(a - .2, y0, .35 + w), at(a + .2, y0, .35 + w), at(a + .2, y0 + tall, .35 + w), at(a - .2, y0 + tall, .35 + w)])
                y0 += tall + rng.uniform(.4, 1.4)
        if flats:
            for a in ([.2, long - 2.2] if long > 9 else [.2])[:flats]:
                y0 = base + 6.4
                while y0 < top - 5:
                    tall = min(rng.choice([6, 8, 10, 13]), top - y0)
                    if not hidden(a, a + 2, y0, y0 + tall):
                        self.flat(at, a, a + 2, y0, y0 + tall)
                    y0 += tall + rng.uniform(.4, 2)
        if screen:
            c, cy, w, h = screen[:4]
            self.block('metal', at(c, cy, .35), U * (w / 2 + .35), Y * (h / 2 + .35), N * .4)
            pts = [at(c - w / 2, cy - h / 2, .8), at(c + w / 2, cy - h / 2, .8), at(c + w / 2, cy + h / 2, .8), at(c - w / 2, cy + h / 2, .8)]
            self.screens.append((screen[4], pts))
            self.outline([at(c - w / 2 - .35, cy - h / 2 - .35, .76), at(c + w / 2 + .35, cy - h / 2 - .35, .76), at(c + w / 2 + .35, cy + h / 2 + .35, .76), at(c - w / 2 - .35, cy + h / 2 + .35, .76)])
        return at, top

    def crown(self, at, a, b, y, h, word, kind='neon', calm=False):
        """屋上の大きな看板。鉄骨で立てる。"""
        rng = self.rng
        for i in range(int((b - a) / 2) + 1):
            c = a + i * (b - a) / max(1, int((b - a) / 2))
            self.block('metal', at(c, y + (h + 1.5) / 2, -1), (at(1, 0) - at(0, 0)) * .08, np.array([0, (h + 1.5) / 2, 0]), (at(0, 0, 1) - at(0, 0)) * .08)
        pts = [at(a, y + 1.5, -.8), at(b, y + 1.5, -.8), at(b, y + 1.5 + h, -.8), at(a, y + 1.5 + h, -.8)]
        spot = self.atlas.add(signs.sign(b - a, h, rng, 36, calm, word, kind))
        self.glow(pts, spot, 1.3)
        self.outline(pts, 1)

    def flat(self, at, a, b, y0, y1, word=None, kind=None, o=.45, power=1.0):
        """壁に平らに付けた看板。正面を向いた壁は、突き出し看板では薄く見えるので、これで埋める。"""
        m = at((a + b) / 2, (y0 + y1) / 2)
        pts = [at(a, y0, o), at(b, y0, o), at(b, y1, o), at(a, y1, o)]
        self.glow(pts, self.sign(b - a, y1 - y0, self.calm(*m), word, kind), power)
        u = at(1, 0) - at(0, 0)
        self.block('metal', m + (at(0, 0, 1) - at(0, 0)) * (o - .2), u * ((b - a) / 2 + .08), np.array([0, (y1 - y0) / 2 + .08, 0]), (at(0, 0, 1) - at(0, 0)) * .16)

    def poster(self, at, a, b, y0, y1, picture, o=.6, power=1.0):
        """照明を当てた大きな広告。絵はビジョンと同じオリジナルのもの。"""
        W = round((b - a) * 34)
        H = round((y1 - y0) * 34)
        px = signs.lit(signs.linear(picture.resize((W, H), Image.LANCZOS)), 1.5 * power)
        pts = [at(a, y0, o), at(b, y0, o), at(b, y1, o), at(a, y1, o)]
        self.glow(pts, self.atlas.add(px), 1)
        u, n = at(1, 0) - at(0, 0), at(0, 0, 1) - at(0, 0)
        self.block('metal', at((a + b) / 2, (y0 + y1) / 2, o - .3), u * ((b - a) / 2 + .2), np.array([0, (y1 - y0) / 2 + .2, 0]), n * .25)

    def row(self, p, q, widths, heights, style=('mixed',), **more):
        p, q = np.array(p, float), np.array(q, float)
        long, done = np.linalg.norm(q - p), 0
        u = (q - p) / long
        while done < long - 3:
            w = min(self.rng.uniform(*widths), long - done)
            if long - done - w < 4:
                w = long - done
            self.lot(p + u * done, p + u * (done + w), self.rng.uniform(*heights), self.rng.choice(style), **more)
            done += w

    def tube(self, at, a, y0, y1, color):
        """壁を縦に走るネオン管。"""
        px = np.ones((8, 8, 3), 'f') * np.array(color) * 3.2
        self.glow([at(a, y0, .5), at(a + .22, y0, .5), at(a + .22, y1, .5), at(a, y1, .5)], self.atlas.add(px), 1)

    # ---- 通りの物 ----
    def lamp(self, x, z, turn=0.0):
        self.block('metal', (x, street + 4.6, z), (.09, 0, 0), (0, 4.6, 0), (0, 0, .09))
        self.block('metal', (x + math.cos(turn), street + 9.2, z + math.sin(turn)), (math.cos(turn), 0, math.sin(turn)), (0, .06, 0), (-math.sin(turn) * .08, 0, math.cos(turn) * .08))
        self.lamps.append((x + 1.8 * math.cos(turn), street + 9.1, z + 1.8 * math.sin(turn)))

    def signal(self, x, z, kind, turn):
        """信号機。灯はゲームで光らせるので、箱だけを描く。kind は car か walk。"""
        c, s = math.cos(turn), math.sin(turn)
        self.block('metal', (x, street + 3.6, z), (.10, 0, 0), (0, 3.6, 0), (0, 0, .10))
        if kind == 'car':
            self.block('metal', (x + 1.6 * c, street + 7.1, z + 1.6 * s), (1.6 * c, 0, 1.6 * s), (0, .06, 0), (-s * .06, 0, c * .06))
            self.block('metal', (x + 2.6 * c, street + 7.1, z + 2.6 * s), (1.15 * c, 0, 1.15 * s), (0, .42, 0), (-s * .18, 0, c * .18))
            for i in range(3):
                self.signals.append((x + (1.9 + .7 * i) * c - s * .24, street + 7.1, z + (1.9 + .7 * i) * s + c * .24, i))
        else:
            self.block('metal', (x, street + 5.2, z), (.36 * c, 0, .36 * s), (0, .75, 0), (-s * .2, 0, c * .2))
            for i in range(2):
                self.signals.append((x - s * .26, street + 5.55 - .7 * i, z + c * .26, 3 + i))


def layout(logo):
    c = City()
    r = c.rng
    one, two, three = signs.slides(here.parent / 'public', logo)
    # 左の角の大きな商業ビル
    c.row((-88, -30), (-60, -52), (12, 16), (44, 60), ('mixed', 'glass'), flats=2)
    c.row((-60, -52), (-41, -62.5), (10, 11), (34, 50), flats=2)
    at, top = c.lot((-41, -62.5), (-20.5, -71), 27, 'office', blades=0, screen=(11.6, -3.3, 15, 8.8, 0))
    c.flat(at, .3, 2.7, street + 6.4, street + 24, 'カラオケ')
    c.flat(at, 19.6, 21.6, street + 6.4, street + 19, None, 'stack')
    c.poster(at, 4.2, 19, street + 16.6, street + 25.4, one[3], power=.8)
    c.crown(at, 1.5, 20, top, 5.5, 'TOKYO')
    at, top = c.lot((-39, -76), (-21.5, -83), 50, 'glass', blades=0, ground=False)
    c.poster(at, 1.5, 17, street + 36, street + 47, two[1], power=.9)
    # 左の路地。両側に看板が重なる。
    c.row((-20.5, -71), (-15.6, -196), (7, 11), (26, 46), blades=2, deep=10)
    c.row((-7.6, -196), (-6, -75), (7, 11), (24, 44), blades=2, deep=8)
    # 二つの通りにはさまれた塔。縦長のビジョンと、上に大きなネオン。
    at, top = c.lot((-6, -74), (14.5, -74), 58, 'glass', blades=0, deep=14, screen=(10.2, -1.2, 8.6, 13.3, 2))
    c.flat(at, 5.2, 15.2, street + 23, street + 42, '東京', 'neon', power=1.7)
    c.flat(at, .3, 3.3, street + 7, street + 24, None, 'neon')
    c.flat(at, 17.2, 20.2, street + 7, street + 25, None, 'stack')
    for a in (.1, 20.4):
        c.tube(at, a, street + 6, top, (.10, .45, 1.0))
    c.tube(at, 4.2, street + 23, street + 54, (1.0, .06, .55))
    c.tube(at, 16.2, street + 23, street + 54, (1.0, .06, .55))
    # 右の大通り
    c.row((14.5, -74), (18, -170), (9, 14), (34, 58), ('mixed', 'mixed', 'office'), blades=2, deep=10)
    c.row((36, -170), (29.5, -73), (9, 14), (30, 52), ('mixed', 'mixed', 'office'), blades=2, deep=12)
    at, top = c.lot((29.5, -73), (47, -63), 26, 'office', blades=0, screen=(8.6, -3.4, 13.4, 8.6, 1))
    c.flat(at, .2, 1.6, street + 6.4, street + 19, None, 'stack')
    c.flat(at, 17.2, 19.8, street + 6.4, street + 24, 'ラーメン')
    c.poster(at, 2.2, 16, street + 16.4, street + 24.4, one[1], power=.8)
    c.crown(at, 2, 17.5, top, 5, '渋谷')
    at, top = c.lot((33, -82), (50, -76), 56, 'glass', blades=0, ground=False)
    c.poster(at, 1.5, 16.5, street + 40.5, street + 51.5, one[2], power=.9)
    c.row((47, -63), (66, -49), (9, 11), (34, 52), flats=2)
    c.row((66, -49), (92, -26), (12, 16), (44, 60), ('mixed', 'glass'), flats=2)
    # 手前の左右
    c.row((-42, 24), (-44, -18), (10, 14), (30, 50))
    c.row((44, -18), (42, 24), (10, 14), (30, 50))
    # 手前の後ろ側（映り込みにだけ出る）
    c.row((42, 34), (-42, 34), (12, 18), (28, 46), ('mixed', 'glass'))
    # 遠くの高層ビル
    for _ in range(46):
        x, z = r.uniform(-300, 300), r.uniform(-230, -420)
        w, h = r.uniform(18, 34), r.uniform(50, 135) * (1.25 if abs(x) > 60 else .8)
        c.lot((x - w / 2, z), (x + w / 2, z), h, 'office', blades=0, ground=False, deep=20, shut=.25)
        if h > 85:
            c.beacons.append((x, street + h + 2, z))
    # 街灯と信号
    for x, z, t in ((-24, -66, 0), (-4, -70.5, 1.57), (13, -70.5, 1.57), (31, -68, 3.14), (-46, -52, .6), (-30, -61, 0), (39, -60, 3.14), (50, -54, 2.6), (-37, -14, 0), (37, -14, 3.14), (-17.5, -100, 0), (-9, -120, 3.14), (17.5, -100, 0), (31, -110, 3.14), (31.5, -140, 3.14)):
        c.lamp(x, z, t)
    c.signal(13.6, -70.6, 'car', 0)
    c.signal(-37, -53, 'car', .5)
    c.signal(40, -56, 'car', 2.7)
    for x, z, t in ((-22, -66.5, .3), (-5, -70, 0), (12, -70, 0), (30.5, -68.5, -.4), (-36.5, -22, 1.3), (36.5, -22, -1.3)):
        c.signal(x, z, 'walk', t)
    # 路地の入口に渡した門
    for x in (-19.6, -7):
        c.block('metal', (x, street + 5.5, -72.6), (.3, 0, 0), (0, 5.5, 0), (0, 0, .3))
    c.block('metal', (-13.3, street + 11, -72.6), (6.6, 0, 0), (0, 1.75, 0), (0, 0, .22))
    pts = [(-19.6, street + 9.4, -72.3), (-7, street + 9.4, -72.3), (-7, street + 12.6, -72.3), (-19.6, street + 12.6, -72.3)]
    gate = [np.array(p, float) for p in pts]
    c.glow(gate, c.atlas.add(signs.sign(12.6, 3.2, random.Random(2), 48, True, 'SHIBUYA', 'neon')), 1.5)
    c.outline(pts)
    # 大通りをまたぐ高架
    c.block('grey', (24, street + 9.5, -152), (22, 0, 0), (0, .9, 0), (0, 0, 3.2))
    c.block('grey', (24, street + 10.8, -148.9), (22, 0, 0), (0, .5, 0), (0, 0, .12))
    c.outline([(2, street + 8.6, -148.8), (46, street + 8.6, -148.8), (46, street + 11.3, -148.8), (2, street + 11.3, -148.8)])
    return c


# ---- 路面 -----------------------------------------------------------------------
ground = (-90, 90, -190, 40)


def paint_road(unit=16):
    """真上から見た交差点の塗装。r は白線、g は歩道、b は黄色い点字ブロック。"""
    from PIL import ImageDraw
    x0, x1, z0, z1 = ground
    im = Image.new('RGB', (int((x1 - x0) * unit), int((z1 - z0) * unit)), 0)
    d = ImageDraw.Draw(im)
    P = lambda x, z: ((x - x0) * unit, (z - z0) * unit)
    walk = (0, 255, 0)
    for poly in ([(-90, -190), (-15, -190), (-7.6, -190), (15, -190), (15, -71), (12, -69), (-4, -69), (-21, -68), (-40, -59), (-62, -47), (-90, -25)],
                 [(35, -190), (90, -190), (90, -21), (66, -45), (46, -59), (30, -69.5), (28.4, -71)],
                 [(-90, -13), (-40, -21), (-36, -18), (-34, 40), (-90, 40)], [(90, -13), (40, -21), (36, -18), (34, 40), (90, 40)]):
        d.polygon([P(*p) for p in poly], walk)
    for a, b in (((-40, -59), (-21, -68)), ((-4, -69), (12, -69)), ((46, -59), (30, -69.5)), ((-36, -18), (-34, 40)), ((36, -18), (34, 40))):
        d.line([P(*a), P(*b)], fill=(0, 255, 255), width=int(.7 * unit))

    def zebra(a, b, wide, gap=1.15, bar=1.05):
        """a から b へ渡る横断歩道。"""
        a, b = np.array(a, float), np.array(b, float)
        u = (b - a) / np.linalg.norm(b - a)
        n = np.array([-u[1], u[0]])
        t = .6
        while t < np.linalg.norm(b - a) - 1:
            p, q = a + u * t, a + u * (t + bar)
            d.polygon([P(*(p - n * wide / 2)), P(*(q - n * wide / 2)), P(*(q + n * wide / 2)), P(*(p + n * wide / 2))], (255, 0, 0))
            t += bar + gap
    for a, b, w in look['crossings']:
        zebra(a, b, w)
    for x in (21.8, 22.2):
        d.line([P(x, -190), P(x, -78)], fill=(255, 0, 0), width=int(.2 * unit))
    d.line([P(22.6, -75), P(28.2, -75)], fill=(255, 0, 0), width=int(.8 * unit))
    return im


def build(out):
    import bpy
    bpy, scene, tree = nature.start()
    c = layout(Image.open(out / 'logo.png').convert('RGBA'))
    print('quads', sum(len(f) for _, f in c.solid.values()), 'lights', len(c.bright), 'pages', len(c.atlas.pages), flush=True)

    class Stage:
        def material(self, title, color=(.5,) * 3, rough=.6, metal=0):
            return nature.Set.material(self, title, color, rough, metal)

        def mesh(self, *a, **k):
            return nature.Set.mesh(self, *a, **k)
    stage = Stage()
    stage.bpy, stage.scene = bpy, scene

    def image(px, title, data=False):
        h, w = px.shape[:2]
        im = bpy.data.images.new(title, w, h, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        rgba = np.ones((h, w, 4), 'f')
        rgba[..., :3] = px[::-1]
        im.pixels.foreach_set(rgba.ravel())
        im.pack()
        return im

    plain = {'metal': ((.03, .032, .036), .35, .6), 'frame': ((.10, .11, .13), .3, .7), 'body': ((.03, .035, .045), .3, 0),
             'red': ((.45, .02, .03), .6, 0), 'navy': ((.02, .05, .25), .6, 0), 'green': ((.02, .18, .10), .6, 0)}
    rough = {'tile': (.33, .30, .27), 'pale': (.48, .47, .45), 'dark': (.07, .072, .08), 'brown': (.20, .10, .06), 'grey': (.25, .255, .26)}
    for title, (v, f) in c.solid.items():
        if title in plain:
            m = stage.material(title, *plain[title])
        else:
            s = Shade(stage, title, .55)
            base = rough[title]
            at = s.place((1, 1, 1))
            stain = s.noise(s.place((.7, .7, .12)), 1.0, 7, .65)
            grain = s.noise(at, 6, 5, .6)
            color = s.mix(tuple(b * .55 for b in base), base, s.ramp(stain, (.32, 0.), (.62, 1.)))
            s.finish(color, s.math('ADD', s.math('MULTIPLY', grain, .3), .3), s.bump(grain, .15, .02))
            m = s.m
        stage.mesh(title, v, f, m)

    def shine(title, im, power, gloss=.12):
        m = bpy.data.materials.new(title)
        m.use_nodes = True
        t = m.node_tree
        b = t.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (.01, .011, .013, 1)
        b.inputs['Roughness'].default_value = gloss
        tex = t.nodes.new('ShaderNodeTexImage')
        tex.image = im
        tex.extension = 'EXTEND'
        t.links.new(tex.outputs[0], b.inputs['Emission Color'])
        a = t.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'power'
        k = t.nodes.new('ShaderNodeMath')
        k.operation = 'MULTIPLY'
        k.inputs[1].default_value = power
        t.links.new(a.outputs['Fac'], k.inputs[0])
        t.links.new(k.outputs[0], b.inputs['Emission Strength'])
        return m

    def lights(title, items, material):
        v, f, uv, power = [], [], [], []
        for points, (_, (a, b, x, y)), k in items:
            at = len(v)
            v += [G(*p) for p in points]
            f.append((at, at + 1, at + 2, at + 3))
            uv += [(a, b), (x, b), (x, y), (a, y)]
            power += [k] * 4
        o = stage.mesh(title, v, f, material)
        layer = o.data.uv_layers.new(name='uv')
        layer.data.foreach_set('uv', np.array(uv, 'f').ravel())
        attr = o.data.attributes.new('power', 'FLOAT', 'POINT')
        attr.data.foreach_set('value', np.array(power, 'f'))
        return o
    for i, page in enumerate(c.atlas.pages):
        im = image(np.clip(page / Atlas.limit, 0, 1) ** (1 / 2.2), f'page{i}')
        lights(f'signs{i}', [b for b in c.bright if b[1][0] == i], shine(f'signs{i}', im, Atlas.limit * look['glow']))
    # ビジョンは1枚目の絵で街を照らす。
    pictures = np.asarray(Image.open(out / 'tokyo-screens.png').convert('RGB'), 'f') / 255
    im = image(pictures, 'screens')
    spots = {0: (0, 1 - 602 / 2048, .5, 1), 1: (0, 1 - 1642 / 2048, 682 / 2048, 1 - 1204 / 2048), 2: (0, 0, .1, .1)}
    lights('screens', [(p, (0, spots[k]), 1) for k, p in c.screens if k != 2], shine('screens', im, 2.6))
    blue = stage.material('blue', (0, 0, 0), .2)
    blue.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (.03, .13, .55, 1)
    blue.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.0
    for k, p in c.screens:
        if k == 2:
            stage.mesh('tall', [G(*q) for q in p], [(0, 1, 2, 3)], blue)

    # 濡れた路面。白線は少し盛り上がって乾き、低い所に水がたまる。
    x0, x1, z0, z1 = ground
    paint = image(np.asarray(paint_road(), 'f') / 255, 'road', True)
    s = Shade(stage, 'road')
    at = s.place((1, 1, 1))
    split = s.node('SeparateColor')
    tex = s.node('TexImage', image=paint)
    uvs = s.node('UVMap', uv_map='uv')
    s.link(uvs.outputs[0], tex.inputs[0])
    s.link(tex.outputs[0], split.inputs[0])
    grit, pool, worn = s.noise(at, 11, 4, .75), s.noise(at, .16, 5, .55), s.noise(at, 2.3, 6, .7)
    asphalt = s.mix((.012, .0125, .014), (.045, .046, .05), s.math('MULTIPLY', grit, worn))
    tile = s.node('TexBrick')
    tile.inputs['Scale'].default_value = 1.0
    tile.inputs['Color1'].default_value, tile.inputs['Color2'].default_value, tile.inputs['Mortar'].default_value = (.12, .115, .11, 1), (.085, .083, .085, 1), (.03, .03, .03, 1)
    s.link(at, tile.inputs['Vector'])
    color = s.mix(asphalt, tile.outputs['Color'], split.outputs[1])
    color = s.mix(color, (.42, .27, .03), split.outputs[2])
    color = s.mix(color, (.80, .81, .82), s.math('MULTIPLY', split.outputs[0], s.ramp(worn, (.28, .15), (.46, 1.))))
    wet = s.ramp(pool, (.40, .30), (.58, .045))
    r = s.math('ADD', wet, s.math('MULTIPLY', grit, s.math('MULTIPLY', wet, .5)))
    s.finish(color, r, s.bump(s.math('MULTIPLY', grit, wet), .45, .05))
    s.b.inputs['Specular IOR Level'].default_value = .75
    o = stage.mesh('road', [G(x0, street, z1), G(x1, street, z1), G(x1, street, z0), G(x0, street, z0)], [(0, 1, 2, 3)], s.m)
    o.data.uv_layers.new(name='uv').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    c.outline([(-260, street, 40), (260, street, 40), (260, street, -430), (-260, street, -430)])
    stage.mesh('beyond', [G(-400, street - .05, 60), G(400, street - .05, 60), G(400, street - .05, -500), G(-400, street - .05, -500)], [(0, 1, 2, 3)], stage.material('beyond', (.03, .03, .035), .3))

    # 街灯
    bulb = stage.material('bulb')
    b = bulb.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (1, .88, .72, 1), 60
    v, f = [], []
    for x, y, z in c.lamps:
        n = len(v)
        v += [G(x - .5, y, z - .25), G(x - .5, y, z + .25), G(x + .5, y, z + .25), G(x + .5, y, z - .25)]
        f.append((n, n + 1, n + 2, n + 3))
    stage.mesh('bulbs', v, f, bulb)
    # 街路樹。小さな電球を巻いた枝。
    trees(stage)

    # 街明かりに染まった夜空
    rays = clouds.sphere_rays(1024, 512)
    up = np.clip(rays[..., 1], 0, 1)[..., None]
    puff = clouds_over(rays)[..., None]
    sky = np.array([.010, .012, .030]) + np.exp(-up * 4.2) * np.array([.105, .058, .125]) * (.55 + .9 * puff) + puff * np.exp(-up * 1.5) * np.array([.030, .017, .034])
    node = tree.nodes.new('ShaderNodeTexEnvironment')
    im = bpy.data.images.new('sky', 1024, 512, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((512, 1024, 4), 'f')
    rgba[..., :3] = sky[::-1]
    im.pixels.foreach_set(rgba.ravel())
    im.pack()
    node.image = im
    turn, at = tree.nodes.new('ShaderNodeMapping'), tree.nodes.new('ShaderNodeTexCoord')
    turn.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    tree.links.new(at.outputs['Generated'], turn.inputs[0])
    tree.links.new(turn.outputs[0], node.inputs[0])
    tree.links.new(node.outputs[0], tree.nodes['Background'].inputs[0])
    write_shape(c, out)
    return bpy, scene, c


def clouds_over(rays):
    from space import _noise
    drop = 1 / np.maximum(rays[..., 1], .04)
    x, z = rays[..., 0] * drop, rays[..., 2] * drop
    out = np.zeros(x.shape)
    for f, a in ((.45, .5), (.95, .27), (2.1, .15), (4.3, .08)):
        out += a * np.vectorize(_noise)(x * f + 9, z * f * 1.4, f * 3., 4)
    return clouds.smooth(.32, .72, out)


def trees(stage):
    rng = random.Random(8)
    bark, glow = stage.material('bark', (.05, .035, .025), .8), stage.material('fairy')
    b = glow.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (.45, .62, 1, 1), 3.5
    v, f, lv, lf = [], [], [], []

    def limb(p, d, long, r, deep):
        q = p + d * long
        side = np.cross(d, [0.3, .2, 1])
        side /= np.linalg.norm(side)
        up = np.cross(d, side)
        n = len(v)
        for c, w in ((p, r), (q, r * .7)):
            v.extend(G(*(c + w * (side * a + up * e))) for a, e in ((1, 0), (0, 1), (-1, 0), (0, -1)))
        f.extend((n + i, n + (i + 1) % 4, n + 4 + (i + 1) % 4, n + 4 + i) for i in range(4))
        for _ in range(int(long * 7)):
            c = p + (q - p) * rng.random() + np.array([rng.gauss(0, r * 1.2) for _ in range(3)])
            m, k = len(lv), .035
            lv.extend(G(*(c + k * np.array(o))) for o in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)))
            lf.extend((m + i, m + j, m + e) for i, j in ((0, 1), (1, 2), (2, 3), (3, 0)) for e in (4, 5))
        if deep:
            for _ in range(3):
                e = d + np.array([rng.gauss(0, .55), rng.uniform(0, .4), rng.gauss(0, .55)])
                limb(q, e / np.linalg.norm(e), long * rng.uniform(.6, .8), r * .6, deep - 1)
    for x, z in ((-29, -63), (-36, -59.5), (36, -64), (42.5, -60), (-36.5, -8), (36.5, -8), (-52, -48), (56, -48), (16.4, -84), (16.8, -96), (30.6, -88), (31, -100), (32, -122)):
        limb(np.array([x, street, z], float), np.array([0, 1., 0]), 2.6, .16, 4)
    stage.mesh('trees', v, f, bark)
    stage.mesh('fairy', lv, lf, glow)


def write_shape(c, out):
    """投影する面と、動く物の位置。1点は x、y、z（1/64単位）と種類の int16 4つ。種類は public/tokyo.js の kinds。"""
    rows = []
    for kind, q in c.shape:
        a = np.array(q, float)
        n = np.cross(a[1] - a[0], a[3] - a[0])
        if abs(n @ (np.array(eye) - a[0])) > 1e-6 and a[:, 2].min() < eye[2] + 4 and a[:, 2].max() > -500:
            rows.append((kind, a))
    rows += [(10 + k, np.array(q, float)) for k, q in c.screens]
    rows += [(20 + kind, np.array([(x, y, z)] * 4)) for x, y, z, kind in c.signals]
    rows += [(30, np.array([p] * 4)) for p in c.beacons]
    data = np.zeros((len(rows), 4, 4), '<i2')
    for i, (kind, a) in enumerate(rows):
        data[i, :, :3] = np.clip(np.round(a * 64), -32768, 32767)
        data[i, :, 3] = kind
    (out / 'tokyo-city.bin').write_bytes(data.tobytes())
    print('faces', len(rows), data.nbytes)


def settings(scene, samples):
    c = scene.cycles
    c.samples, c.use_denoising, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, True, .03
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 4, 2, 3, 4
    c.sample_clamp_indirect, c.sample_clamp_direct = 3, 0
    c.use_light_tree = True
    c.caustics_reflective = False
    scene.render.use_persistent_data = True


def paint_city(out, scale, samples):
    bpy, scene, _ = build(out)
    settings(scene, samples)
    width = int(4096 * scale)
    height = int(width * (high - low) / (2 * half))

    class Eye:
        pass
    stage = Eye()
    stage.bpy, stage.scene = bpy, scene
    nature.Set.camera(stage, width, height, low, high)
    scene.camera.data.clip_end = 900
    px = nature.shoot(bpy, scene, width, height, out / 'city.exr')[..., :3]
    np.save(out / 'tokyo-back.npy', px.astype('f4'))
    lens = scene.camera.data
    lens.type, lens.panorama_type, lens.shift_y = 'PANO', 'EQUIRECTANGULAR', 0
    # スローリプレイは斜めを向く。画角の外は、左右と上下へ広く描いた粗い画で補う。
    wide, tall = (math.radians(v) for v in look['wide'])
    lens.longitude_min, lens.longitude_max, lens.latitude_min, lens.latitude_max = -wide, wide, -tall, tall
    across = int(3072 * scale)
    px = nature.shoot(bpy, scene, across, int(across * tall / wide), out / 'wide.exr')[..., :3]
    np.save(out / 'tokyo-wide.npy', px.astype('f4'))
    lens.longitude_min, lens.longitude_max, lens.latitude_min, lens.latitude_max = -math.pi, math.pi, -math.pi / 2, math.pi / 2
    scene.camera.location = G(0, 1.7, 0)
    scene.cycles.samples = max(32, samples)
    px = nature.shoot(bpy, scene, 1024, 512, out / 'around.exr')[..., :3]
    np.save(out / 'tokyo-around.npy', px.astype('f4'))
    finish_city(out)


def finish_city(out):
    """遠くへ行くほど、街明かりを含んだ湿った空気でかすませる。描き直さずに調整できる。"""
    from scipy.ndimage import gaussian_filter

    def misty(px, k):
        return px * .93 + sum(a * np.stack([gaussian_filter(np.minimum(px[..., c], 6), s * k) for c in range(3)], -1) for a, s in ((.055, 14), (.045, 60), (.03, 190)))
    wide = np.load(out / 'tokyo-wide.npy')
    wide = misty(wide, wide.shape[1] / math.radians(look['wide'][0] * 2) / 4096 * 1.84)
    nature.encode(wide, out / 'tokyo-wide.webp', 16, 3, 80)
    nature.preview(wide, out / 'tokyo-wide.jpg')
    px = np.load(out / 'tokyo-back.npy')
    h, w = px.shape[:2]
    px = misty(px, w / 4096)
    # 球の通る中央を、少しだけ沈める。
    x = ((np.arange(w) + .5) / w * 2 - 1) * half
    y = high - (np.arange(h) + .5) / h * (high - low)
    dim = np.exp(-(x / .24) ** 4)[None, :] * np.exp(-((y + .13) / .17) ** 4)[:, None]
    px = px * (1 - look['dim'] * dim[..., None])
    np.save(out / 'tokyo-graded.npy', px.astype('f4'))
    nature.encode(px, out / 'tokyo-back.webp', 16, 3, look['quality'])
    nature.preview(px, out / 'tokyo-back.jpg')


def paint_env(out):
    """選手や用具に映る光。街の全天球に、コートの床と手前の投光器を足す。"""
    px = np.load(out / 'tokyo-around.npy').astype(float)
    px = np.minimum(px, 14)
    rays = clouds.sphere_rays(px.shape[1], px.shape[0])
    drop = np.where(rays[..., 1] < 0, 1.6 / np.maximum(-rays[..., 1], 1e-4), 1e9)
    x, z = rays[..., 0] * drop, rays[..., 2] * drop
    px[(np.abs(x) < nature.court['x']) & (z > nature.court['far']) & (z < 13)] = look['ground']
    for azimuth, elevation, wide, tall, color in look['lamps']:
        c = clouds.direction(azimuth, elevation)
        side = np.cross([0, 1, 0], c)
        side /= np.linalg.norm(side)
        up = np.cross(c, side)
        front = rays @ c
        a, b = rays @ side / np.maximum(front, .01), rays @ up / np.maximum(front, .01)
        box = clouds.smooth(wide, wide * .86, np.abs(a)) * clouds.smooth(tall, tall * .86, np.abs(b)) * (front > .1)
        px = px + box[..., None] * np.array(color)
    np.save(out / 'tokyo-env.npy', px.astype('f4'))
    nature.encode(px, out / 'tokyo-env.webp', 64, 4, 90)
    nature.preview(px, out / 'tokyo-env.jpg')
    white = (px * np.maximum(rays[..., 1:2], 0) * np.sqrt(np.maximum(1 - rays[..., 1:2] ** 2, 0))).sum((0, 1)) * 2 * math.pi * math.pi / px.shape[0] / px.shape[1] / math.pi
    print('上を向いた白い面の明るさ', white.round(3))


# ---- 歩く人。8人の8コマを、5つの向きから1枚に描く -------------------------------------
people = [
    # 上着、下、髪、肌の見え方、持ち物
    dict(coat=(.030, .034, .050), legs=(.028, .030, .042), hair=(.012, .010, .010), hem=.80, bag='case'),
    dict(coat=(.46, .34, .22), legs=(.02, .02, .025), hair=(.030, .016, .010), hem=.42, long=True, bag='tote'),
    dict(coat=(.34, .05, .05), legs=(.05, .08, .16), hair=(.012, .010, .010), hem=.86, bag='pack', wide=1.1),
    dict(coat=(.62, .60, .58), legs=(.03, .03, .035), hair=(.05, .025, .014), hem=.55, long=True, umbrella=(.75, .82, .88)),
    dict(coat=(.03, .05, .12), legs=(.05, .05, .055), hair=(.012, .010, .010), hem=.74, umbrella=(.02, .02, .025), wide=1.05),
    dict(coat=(.10, .09, .13), legs=(.02, .02, .025), hair=(.50, .10, .28), hem=.90, long=True, wide=1.15),
    dict(coat=(.70, .72, .74), legs=(.06, .07, .09), hair=(.012, .010, .010), hem=.86, bag='pack', wide=1.2),
    dict(coat=(.06, .16, .12), legs=(.10, .08, .06), hair=(.02, .012, .010), hem=.62, long=True, umbrella=(.62, .03, .05)),
]
frames, turns = 8, 5


def walker(spec, phase):
    """1歩ごとの姿勢。単位はメートル、+z が進む向き。"""
    from sdf import ball, both, capsule, ellipsoid, loft, union
    wide = spec.get('wide', 1)
    lift = .022 * math.cos(2 * phase)
    hip, top = .90 + lift, 1.42 + lift
    P = lambda a, d, l: (a[0], a[1] - l * math.cos(d), a[2] + l * math.sin(d))
    legs, shoes, sleeves, skin = [], [], [], []
    for s in (-1, 1):
        t = phase + (math.pi if s > 0 else 0)
        swing = .44 * math.sin(t)
        bend = .10 + .95 * max(0, math.cos(t)) ** 1.6
        a = (s * .085, hip, 0)
        knee = P(a, swing + .06, .44)
        foot = P(knee, swing - bend + .04, .43)
        legs += [capsule(a, knee, .088, .062), capsule(knee, foot, .060, .044)]
        tip = -.35 * bend + .15 * max(0, swing)
        shoes.append(capsule((foot[0], foot[1] - .01, foot[2] - .03), (foot[0], foot[1] - .02 + .15 * tip, foot[2] + .15), .045, .038))
        # 腕。傘や鞄を持つ手は振らない。
        a = (s * .185 * wide, top - .055, 0)
        if spec.get('umbrella') and s > 0:
            elbow, hand = (s * .23, top - .30, .10), (s * .12, top - .10, .24)
        else:
            w = -.40 * math.sin(t)
            elbow = P((a[0] + s * .035, a[1], a[2]), w, .28)
            hand = P(elbow, w + .28, .25)
        sleeves += [capsule(a, elbow, .060 * wide, .050 * wide), capsule(elbow, hand, .048 * wide, .038)]
        skin.append(ball((hand[0], hand[1] - .03, hand[2] + .01), .040))
        if s < 0 and spec.get('bag') in ('case', 'tote'):
            carried = hand
    hem = spec['hem'] + lift
    flare = .20 if spec.get('long') else .165
    coat = loft([[hem, flare * wide, .135, 0], [hip + .06, .165 * wide, .118, 0], [hip + .28, .165 * wide, .112, 0], [top - .10, .20 * wide, .108, 0], [top, .12, .078, 0], [top + .05, .062, .058, .01]], 2.3)
    head = (0, top + .185, .03)
    skin += [ellipsoid(head, (.074, .108, .090)), capsule((0, top - .02, 0), (0, top + .1, .02), .05)]
    hair = both(ellipsoid((0, head[1] + .025, .012), (.088, .112, .108)), lambda x, y, z: (head[1] + .035 - y) - .9 * np.maximum(.055 - z, 0) * 1.6)
    if spec.get('long'):
        hair = union(hair, ellipsoid((0, top + .07, -.055), (.092, .20, .052)), k=.02)
    parts = [('coat', union(coat, *sleeves, k=.03), 1500), ('legs', union(*legs, k=.02), 700), ('shoes', union(*shoes), 200), ('skin', union(*skin), 500), ('hair', hair, 500)]
    from sdf import box
    if spec.get('bag') == 'case':
        parts.append(('bag', box((carried[0] - .02, carried[1] - .24, carried[2]), (.035, .14, .19), .02), 200))
    if spec.get('bag') == 'tote':
        parts.append(('bag', box((carried[0] - .03, carried[1] - .30, carried[2]), (.05, .17, .15), .03), 200))
    if spec.get('bag') == 'pack':
        parts.append(('bag', box((0, top - .24, -.17), (.14, .20, .075), .05), 300))
    return parts


def paint_people(out, scale, samples):
    from sdf import mesh
    bpy, scene, tree = nature.start()

    class Stage:
        pass
    stage = Stage()
    stage.bpy, stage.scene = bpy, scene
    cell = look['walker']
    kinds, wide, tall = len(people), cell['wide'], cell['tall']
    columns = frames * turns
    row = tall * 1.0
    done = {}
    paints = {}
    for k, spec in enumerate(people):
        for title, c in dict(coat=spec['coat'], legs=spec['legs'], shoes=(.05, .05, .055), skin=(.52, .33, .24), hair=spec['hair'], bag=(.05, .035, .03)).items():
            paints[k, title] = nature.Set.material(stage, f'{title}{k}', c, .62 if title != 'hair' else .4)
        if spec.get('umbrella'):
            m = paints[k, 'umbrella'] = nature.Set.material(stage, f'umbrella{k}', spec['umbrella'], .22)
            if k == 3:
                # 透明なビニール傘
                m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .38
    from mathutils import Matrix
    for k, spec in enumerate(people):
        for f in range(frames):
            made = []
            for title, field, keep in walker(spec, 2 * math.pi * f / frames):
                v, t, _n = mesh(field, (-.45, -.06, -.55), (.45, 1.85, .60), .024, keep)
                me = bpy.data.meshes.new(title)
                me.from_pydata([G(*p) for p in v.tolist()], [], t.tolist())
                me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
                me.materials.append(paints[k, title])
                made.append(me)
            if spec.get('umbrella'):
                v, t = [], []
                cx, cy, cz, r = .10, 1.60, .20, .50
                for i in range(8):
                    for j in range(5):
                        a, b = i * math.pi / 4, j / 4
                        sag = 1 - .0 * b
                        v.append(G(cx + r * b * math.cos(a) * sag, cy + .26 * math.cos(b * 1.45), cz + r * b * math.sin(a) * sag))
                for i in range(8):
                    for j in range(4):
                        t.append((i * 5 + j, i * 5 + j + 1, (i + 1) % 8 * 5 + j + 1, (i + 1) % 8 * 5 + j))
                me = bpy.data.meshes.new('umbrella')
                me.from_pydata(v, [], t)
                me.materials.append(paints[k, 'umbrella'])
                made.append(me)
                me = bpy.data.meshes.new('stick')
                q = [(cx + a, y, cz + b) for y in (1.28, 1.90) for a, b in ((-.008, -.008), (.008, -.008), (.008, .008), (-.008, .008))]
                me.from_pydata([G(*p) for p in q], [], [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)])
                me.materials.append(paints[k, 'shoes'])
                made.append(me)
            for a in range(turns):
                x = (a * frames + f + .5 - columns / 2) * wide
                y = (kinds / 2 - k - 1) * row + .10
                spin = Matrix.Rotation(math.radians(a * 45), 4, 'Z')
                pitch = Matrix.Rotation(math.radians(cell['pitch']), 4, 'X')
                for me in made:
                    o = bpy.data.objects.new('walker', me)
                    o.matrix_world = Matrix.Translation(G(x, y, 0)) @ pitch @ spin
                    scene.collection.objects.link(o)
        print('walker', k, flush=True)
    # 街の光で照らす。
    px = np.minimum(np.load(out / 'tokyo-around.npy'), 9)
    im = bpy.data.images.new('around', 1024, 512, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((512, 1024, 4), 'f')
    rgba[..., :3] = px[::-1] * .8 + px.mean() * .3
    im.pixels.foreach_set(rgba.ravel())
    im.pack()
    node = tree.nodes.new('ShaderNodeTexEnvironment')
    node.image = im
    tree.links.new(node.outputs[0], tree.nodes['Background'].inputs[0])
    lens = bpy.data.cameras.new('camera')
    lens.type, lens.ortho_scale = 'ORTHO', columns * wide
    o = bpy.data.objects.new('camera', lens)
    o.location, o.rotation_euler = G(0, 0, 20), (math.pi / 2, 0, 0)
    scene.collection.objects.link(o)
    scene.camera = o
    settings(scene, samples)
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    width = int(cell['pixels'] * columns * scale)
    height = round(width / columns / wide * row * kinds)
    px = nature.shoot(bpy, scene, width, height, out / 'people.exr')
    np.save(out / 'tokyo-people.npy', px.astype('f4'))
    finish_people(out)


def finish_people(out):
    px = np.load(out / 'tokyo-people.npy')
    alpha = np.clip(px[..., 3:], 0, 1)
    color = nature.spread(px[..., :3] / np.maximum(alpha, 1e-3), alpha) * look['walker']['gain']
    code = np.concatenate([np.clip(color / 4, 0, 1) ** (1 / 2.2), alpha], -1)
    im = Image.fromarray((code * 255).round().astype('u1'))
    im.save(out / 'tokyo-people.webp', quality=82, alpha_quality=88, method=6)
    flat = Image.new('RGB', im.size, (60, 60, 70))
    flat.paste(im, mask=im.getchannel('A'))
    flat.save(out / 'tokyo-people.jpg')
    print('people', im.size, (out / 'tokyo-people.webp').stat().st_size)


# 看板の書体。どれも SIL Open Font License 1.1。
typefaces = {'dela-gothic-one': 400, 'rocknroll-one': 400, 'reggae-one': 400, 'yusei-magic': 400, 'mochiy-pop-one': 400, 'kaisei-decol': 700, 'zen-kaku-gothic-new': 900,
             'shippori-mincho': 800, 'line-seed-jp': 800, 'bungee': 400, 'barlow-condensed': 800, 'monoton': 400}


def fetch_fonts():
    """npm の @fontsource から取り、和文と欧文を1つにまとめて art/render/fonts に置く。"""
    import io
    import tarfile
    import tempfile
    import urllib.request
    from fontTools.merge import Merger
    from fontTools.ttLib import TTFont
    signs.fonts.mkdir(parents=True, exist_ok=True)
    for name, weight in typefaces.items():
        if (signs.fonts / (name + '.ttf')).exists():
            continue
        index = json.load(urllib.request.urlopen(f'https://registry.npmjs.org/@fontsource/{name}/latest'))
        with tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(index['dist']['tarball']).read())) as pack, tempfile.TemporaryDirectory() as folder:
            have = set(pack.getnames())
            files = []
            for part in ('latin', 'japanese'):
                member = f'package/files/{name}-{part}-{weight}-normal.woff2'
                if member in have:
                    files.append(f'{folder}/{part}.woff2')
                    Path(files[-1]).write_bytes(pack.extractfile(member).read())
            font = Merger().merge(files) if len(files) > 1 else TTFont(files[0])
            font.flavor = None
            font.save(signs.fonts / (name + '.ttf'))
        print(name, flush=True)


def paint_slides(out):
    logo = Image.open(out / 'logo.png').convert('RGBA')
    im = signs.sheet(signs.slides(here.parent / 'public', logo))
    im.save(out / 'tokyo-screens.png')
    im.save(out / 'tokyo-screens.webp', quality=82, method=6)
    print('screens', (out / 'tokyo-screens.webp').stat().st_size)


if __name__ == '__main__':
    jobs, out = sys.argv[1].split(','), Path(sys.argv[2])
    scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
    samples = int(sys.argv[4]) if len(sys.argv) > 4 else 96
    out.mkdir(parents=True, exist_ok=True)
    nature.name = 'tokyo'
    steps = {'fonts': fetch_fonts, 'slides': lambda: paint_slides(out), 'city': lambda: paint_city(out, scale, samples), 'grade': lambda: finish_city(out),
             'people': lambda: paint_people(out, scale, samples), 'env': lambda: paint_env(out), 'floor': lambda: nature.paint_floor(out, scale, samples)}
    for job in [s for s in steps if s != 'grade'] if jobs == ['all'] else jobs:
        began = time.time()
        steps[job]()
        print(job, round(time.time() - began), 's', flush=True)
