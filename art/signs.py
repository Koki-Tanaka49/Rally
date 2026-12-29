"""東京のステージの看板、窓の中、店先、大型ビジョンの絵を描く。

店名やロゴはどれも実在しない。業種の言葉と、ゲームの名前だけを使う。
書体はすべて SIL Open Font License 1.1（一覧は art/README.md）。
"""
import colorsys
import math
import random
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

fonts = Path(__file__).parent / 'render' / 'fonts'
bold = ['dela-gothic-one', 'rocknroll-one', 'reggae-one', 'mochiy-pop-one', 'zen-kaku-gothic-new', 'line-seed-jp']
brush = ['yusei-magic', 'kaisei-decol', 'shippori-mincho', 'reggae-one']
latin = ['bungee', 'barlow-condensed', 'monoton']


@lru_cache(None)
def face(name, size):
    return ImageFont.truetype(str(fonts / (name + '.ttf')), size)


# 縦書きと横書きの業種の言葉。
trades = ['ラーメン', '居酒屋', '焼鳥', '寿司', '餃子酒場', '大衆酒場', '純喫茶', '卓球場', 'カラオケ', '天ぷら', 'もつ鍋', 'おでん', '立ち飲み', '焼肉', 'うなぎ',
          '古着', '古書', '時計修理', '占い', '銭湯', '蕎麦', '串カツ', '海鮮丼', '珈琲', '酒場', 'くすり', '整体', '囲碁将棋', '貸スタジオ', '楽器', 'レコード',
          'ビリヤード', 'ダーツ', 'ゲーム', '写真館', '英会話', '美容室', '眼鏡', '歯科', '夜カフェ', '定食', 'お好み焼', 'たこ焼', 'もんじゃ', '漫画喫茶', '映画館', '劇場', '鍋料理']
english = ['KARAOKE', 'SUSHI', 'RAMEN', 'BAR', 'VINTAGE', 'RECORDS', 'COFFEE', 'TABLE TENNIS', 'NIGHT MARKET', 'ARCADE', 'BILLIARDS', 'IZAKAYA', 'TOKYO', 'SHIBUYA', 'DARTS', 'CINEMA', 'GUITARS', 'SNEAKERS']
notes = ['深夜まで営業', '年中無休', '地下1階', '2階へどうぞ', '24時間営業', '学割あります', '空席あります', '個室あり', '朝5時まで', '初回無料', '全席禁煙', '駅から1分']

warm = [(230, 28, 36), (246, 178, 0), (255, 94, 20), (214, 0, 66), (255, 255, 255), (250, 240, 214)]
cool = [(16, 74, 214), (0, 160, 200), (120, 40, 210), (224, 20, 128), (0, 150, 110), (240, 246, 255)]


def text(mask, word, box, font, vertical=False, stretch=1.35):
    """box に収まる大きさで文字を白く描く。縦書きでは長音を立てる。"""
    x0, y0, x1, y1 = box
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    if vertical:
        cells = []
        for ch in word:
            glyph = Image.new('L', (220, 220), 0)
            d = ImageDraw.Draw(glyph)
            d.text((110, 110), ch, 255, face(font, 160), anchor='mm')
            if ch in 'ー〜-':
                glyph = glyph.transpose(Image.Transpose.TRANSPOSE)
            cells.append(glyph.crop((22, 22, 198, 198)))
        strip = Image.new('L', (176, 176 * len(cells)))
        for i, c in enumerate(cells):
            strip.paste(c, (0, 176 * i))
        k = min(w / strip.width, h / strip.height * stretch)
        size = max(1, round(strip.width * k)), max(1, round(min(h, strip.height * k)))
    else:
        f = face(font, 160)
        a, b, c, e = f.getbbox(word)
        strip = Image.new('L', (c - a + 8, e - b + 8), 0)
        ImageDraw.Draw(strip).text((4 - a, 4 - b), word, 255, f)
        k = min(w / strip.width * stretch, h / strip.height)
        size = max(1, round(min(w, strip.width * k))), max(1, round(strip.height * k))
    strip = strip.resize(size, Image.LANCZOS)
    mask.paste(strip, (round((x0 + x1 - size[0]) / 2), round((y0 + y1 - size[1]) / 2)))


def linear(im):
    return (np.asarray(im.convert('RGB'), 'f') / 255) ** 2.2


def lit(px, power):
    """箱の中の蛍光灯のむら。縁ほど暗い。"""
    h, w = px.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(x, w - 1 - x) / max(6, w * .12), np.minimum(y, h - 1 - y) / max(6, h * .06))
    return px * (.62 + .38 * np.clip(edge, 0, 1))[..., None] * power


def neon(mask, color, tube=5, power=3.2):
    """文字の輪郭に沿ったガラス管と、まわりへにじむ光。"""
    tube = max(3, tube | 1)
    inner = mask.filter(ImageFilter.MinFilter(tube))
    line = ImageChops.subtract(mask, inner)
    a = np.asarray(line.filter(ImageFilter.GaussianBlur(.7)), 'f') / 255
    b = np.asarray(mask.filter(ImageFilter.GaussianBlur(tube * 1.8)), 'f') / 255
    c = np.asarray(color, 'f') / 255
    c = c ** 2.2
    core = c * .75 + .25
    return a[..., None] * core * power + b[..., None] * c * power * .13 + np.array([.004, .004, .006])


def sign(w, h, rng, unit=48, calm=False, word=None, kind=None):
    """幅 w、高さ h（ゲームの単位）の看板。線形の明るさを返す。calm は球の後ろに来る場所で、寒色で暗めにする。"""
    W, H = max(24, round(w * unit)), max(24, round(h * unit))
    vertical = H > W * 1.25
    kind = kind or rng.choice(['box', 'box', 'box', 'neon', 'neon', 'stack' if vertical and H > W * 3 else 'box'])
    colors = cool if calm else warm + cool
    if kind == 'stack':
        # 階ごとに店が違う、縦に積んだ案内板。
        n = max(3, round(H / W / .62))
        out = np.zeros((H, W, 3), 'f')
        edges = np.linspace(0, H, n + 1).astype(int)
        for i in range(n):
            a, b = edges[i], edges[i + 1]
            ground = rng.choice(colors)
            ink = (255, 255, 255) if sum(ground) < 480 else rng.choice([(20, 20, 26), (190, 10, 30) if not calm else (20, 40, 130)])
            im = Image.new('RGB', (W, b - a), ground)
            mask = Image.new('L', im.size)
            text(mask, rng.choice([t for t in trades if len(t) < 5]), (W * .24, (b - a) * .16, W * .96, (b - a) * .84), rng.choice(bold))
            im.paste(ink, mask=mask)
            mask = Image.new('L', im.size)
            text(mask, f'{n - i + 1}F', (W * .03, (b - a) * .25, W * .21, (b - a) * .75), 'barlow-condensed')
            im.paste(ink, mask=mask)
            out[a:b] = lit(linear(im), 1.5)
            out[a:a + 2] = .01
        return out * (.5 if calm else 1)
    word = word or (rng.choice(trades) if vertical or rng.random() < .62 else rng.choice(english))
    roman = word.isascii()
    font = rng.choice([f for f in latin if kind != 'neon' or f != 'monoton'] if roman else bold + brush[:2] if kind == 'box' else bold[:4])
    mask = Image.new('L', (W, H))
    pad = .10
    foot = not vertical and not roman and H > 60 and rng.random() < .55
    text(mask, word, (W * pad, H * (pad if not vertical else .05), W * (1 - pad), H * (.70 if foot else 1 - pad if not vertical else .95)), font, vertical and not roman)
    if vertical and roman:
        mask = Image.new('L', (H, W))
        text(mask, word, (H * .05, W * .14, H * .95, W * .86), font)
        mask = mask.transpose(Image.Transpose.ROTATE_270)
    if kind == 'neon':
        hue = rng.choice([.93, .90, .52, .56, .62, .78] if calm else [.93, .90, .98, .52, .55, .11, .38, .78, .02])
        color = [255 * c for c in colorsys.hsv_to_rgb(hue, .86, 1)]
        px = neon(mask, color, max(3, round(min(W, H) * .045)))
        ring = Image.new('L', (W, H))
        m = max(3, min(W, H) // 18)
        ImageDraw.Draw(ring).rounded_rectangle((m, m, W - m, H - m), m * 2, 255)
        other = [255 * c for c in colorsys.hsv_to_rgb((hue + rng.choice([.38, .45, .55])) % 1 if not calm else rng.choice([.55, .88]), .85, 1)]
        px = np.maximum(px, neon(ring, other, max(3, m // 2), 2.4) * np.clip(1.15 - np.asarray(ring.filter(ImageFilter.GaussianBlur(m)), 'f')[..., None] / 255 * .75, .3, 1))
        return px * (.55 if calm else 1)
    ground = rng.choice(colors)
    pale = sum(ground) > 560
    ink = rng.choice([(200, 12, 30), (18, 40, 140), (20, 20, 24)][1 if calm else 0:]) if pale or ground[0] > 240 and ground[1] > 160 else (255, 255, 255)
    im = Image.new('RGB', (W, H), ground)
    if rng.random() < .5 and not pale:
        # 下地の色を斜めに切り替える。
        d = ImageDraw.Draw(im)
        dark = tuple(int(c * .55) for c in ground)
        d.polygon([(0, H), (0, H * .62), (W, H * .38), (W, H)], dark)
    halo = mask.filter(ImageFilter.MaxFilter(max(3, min(W, H) // 24 | 1)))
    if not pale and rng.random() < .4:
        im.paste((20, 14, 20), mask=halo)
    im.paste(ink, mask=mask)
    if foot:
        d = ImageDraw.Draw(im)
        d.rectangle((0, H * .76, W, H), (20, 20, 26) if ink != (20, 20, 24) else (190, 14, 30) if not calm else (30, 40, 160))
        m2 = Image.new('L', (W, H))
        text(m2, rng.choice(notes), (W * .08, H * .80, W * .92, H * .96), 'zen-kaku-gothic-new')
        im.paste((255, 255, 255), mask=m2)
    return lit(linear(im), rng.uniform(1.2, 2.1) * (.72 if pale else 1.25)) * (.45 if calm else 1)


def person(d, x, foot, tall, tone):
    r = tall * .075
    d.ellipse((x - r, foot - tall, x + r, foot - tall + 2.4 * r), tone)
    d.rounded_rectangle((x - r * 1.9, foot - tall * .82, x + r * 1.9, foot - tall * .40), r, tone)
    d.rectangle((x - r * 1.5, foot - tall * .45, x + r * 1.5, foot), tone)


def room(w, h, rng, kind, unit=48):
    """窓の中。office、shop、home、dark、bar。"""
    W, H = round(w * unit), round(h * unit)
    if kind == 'dark':
        g = np.linspace(.030, .010, H)[:, None, None] * np.array([.55, .8, 1.3])
        return np.broadcast_to(g, (H, W, 3)).astype('f').copy()
    tint = {'office': (222, 238, 250), 'shop': (255, 244, 226), 'home': (255, 205, 140), 'bar': rng.choice([(255, 90, 130), (150, 90, 255), (70, 170, 255)])}[kind]
    im = Image.new('RGB', (W, H), tuple(int(c * .62) for c in tint))
    d = ImageDraw.Draw(im)
    top = H * .22
    # 奥へ縮む天井、壁、床
    vx, vy = W * rng.uniform(.3, .7), H * .52
    inner = (vx - W * .33, vy - H * .24, vx + W * .33, vy + H * .20)
    d.polygon([(0, 0), (W, 0), (inner[2], inner[1]), (inner[0], inner[1])], tuple(int(c * .72) for c in tint))
    d.polygon([(0, H), (W, H), (inner[2], inner[3]), (inner[0], inner[3])], tuple(int(c * .30) for c in tint))
    d.rectangle(inner, tuple(int(c * .52) for c in tint))
    for k in range(3):
        t = (.12, .42, .72)[k]
        for side in (.28, .72):
            x = (W * side) * (1 - t) + (inner[0] + (inner[2] - inner[0]) * side) * t
            y = inner[1] * t
            half = W * .10 * (1 - t * .6)
            d.rectangle((x - half, y, x + half, y + max(1, H * .022 * (1 - t * .5))), (255, 255, 255))
    if kind == 'shop':
        for k in range(rng.randint(2, 4)):
            y = H * (.36 + .16 * k)
            x = W * .04
            while x < W * .96:
                a = W * rng.uniform(.02, .06)
                c = colorsys.hsv_to_rgb(rng.random(), rng.uniform(.05, .55), rng.uniform(.25, .95))
                b = H * rng.uniform(.06, .12)
                if rng.random() < .82:
                    d.rectangle((x, y - b, x + a, y), tuple(int(255 * v) for v in c))
                x += a * 1.15
            d.rectangle((0, y, W, y + max(1, H * .012)), (120, 110, 100))
    if kind == 'office':
        for k in range(rng.randint(2, 5)):
            x = W * rng.random()
            d.rectangle((x, H * .60, x + W * .2, H * .64), (90, 95, 100))
            d.rectangle((x + W * .04, H * .49, x + W * .13, H * .59), (150, 200, 240))
    for k in range(rng.choice([0, 1, 1, 2, 3]) if kind != 'home' else rng.choice([0, 0, 1])):
        person(d, W * rng.uniform(.08, .92), H * 1.02, H * rng.uniform(.52, .62), rng.choice([(14, 15, 20), (30, 30, 36), (44, 38, 34), (22, 26, 44), (60, 58, 56)]))
    if kind == 'home' or rng.random() < .22:
        a = rng.choice([0, W * .55])
        d.rectangle((a, 0, a + W * rng.uniform(.3, .5), H), tuple(int(c * .55) for c in tint))
    im = im.filter(ImageFilter.GaussianBlur(unit / 60))
    power = {'office': 1.1, 'shop': 2.3, 'home': .8, 'bar': 1.0}[kind] * rng.uniform(.6, 1.15)
    return linear(im) * power


# ---- 大型ビジョン ----------------------------------------------------------------
def gradient(w, h, a, b, angle=0.0):
    y, x = np.mgrid[0:h, 0:w]
    t = np.clip((x / w - .5) * math.cos(angle) + (y / h - .5) * math.sin(angle) + .5, 0, 1)[..., None]
    return Image.fromarray((np.array(a) * (1 - t) + np.array(b) * t).astype('u1'))


def put(im, word, box, font, color, vertical=False, stretch=1.35, halo=None):
    mask = Image.new('L', im.size)
    text(mask, word, tuple(round(v) for v in box), font, vertical, stretch)
    if halo:
        im.paste(halo[0], mask=mask.filter(ImageFilter.MaxFilter(halo[1] | 1)))
    im.paste(color, mask=mask)


def cutout(name, size, public):
    im = Image.open(public / f'avatars/{name}.webp').convert('RGB')
    k = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((math.ceil(im.width * k), math.ceil(im.height * k)), Image.LANCZOS)
    a = (im.width - size[0]) // 2
    return im.crop((a, 0, a + size[0], size[1]))


def rays(w, h, cx, cy, a, b, n=22):
    im = Image.new('RGB', (w, h), a)
    d = ImageDraw.Draw(im)
    far = w + h
    for i in range(n):
        p, q = 2 * math.pi * i / n, 2 * math.pi * (i + .5) / n
        d.polygon([(cx, cy), (cx + far * math.cos(p), cy + far * math.sin(p)), (cx + far * math.cos(q), cy + far * math.sin(q))], b)
    return im


def dots(im, color, step, top=0.0):
    """印刷の網点。下ほど大きい。"""
    d = ImageDraw.Draw(im)
    for j, y in enumerate(range(0, im.height + step, step)):
        r = step * .55 * max(0, (y / im.height - top) / (1 - top))
        for x in range((j % 2) * step // 2, im.width + step, step):
            if r > .6:
                d.ellipse((x - r, y - r, x + r, y + r), color)
    return im


def slides(public, logo):
    """大型ビジョン3面の絵。logo は白抜きのロゴ（RGBA）。"""
    w, h = 1024, 602
    one = []
    im = dots(gradient(w, h, (236, 22, 52), (206, 6, 60), 1.57), (160, 0, 44), 22, .30)
    ImageDraw.Draw(im).ellipse((w * .5 - 215, h * .5 - 215, w * .5 + 215, h * .5 + 215), (255, 246, 236))
    put(im, '東京', (w * .5 - 170, h * .5 - 185, w * .5 + 170, h * .5 + 60), 'dela-gothic-one', (214, 8, 40), stretch=1.1)
    put(im, 'TOKYO', (30, h * .60, w - 30, h * .96), 'bungee', (255, 255, 255), halo=((20, 6, 20), 17))
    one.append(im)
    im = gradient(w, h, (255, 0, 140), (70, 0, 190), .5)
    im.paste(cutout('neon', (470, h), public), (w - 470, 0))
    ImageDraw.Draw(im).polygon([(0, 0), (w * .66, 0), (w * .50, h), (0, h)], (250, 20, 140))
    dots_ = Image.new('RGB', (w, h), (250, 20, 140))
    dots(dots_, (190, 0, 150), 20, .3)
    m = Image.new('L', (w, h))
    ImageDraw.Draw(m).polygon([(0, 0), (w * .66, 0), (w * .50, h), (0, h)], 255)
    im.paste(dots_, mask=m)
    put(im, 'スマッシュ', (26, h * .16, w * .56, h * .54), 'dela-gothic-one', (255, 255, 255), halo=((40, 0, 70), 15))
    put(im, '渋谷を、打ち抜け。', (34, h * .66, w * .50, h * .82), 'zen-kaku-gothic-new', (255, 240, 60))
    one.append(im)
    im = dots(gradient(w, h, (10, 20, 120), (0, 150, 220), 1.2), (0, 210, 235), 20, .5)
    k = w * .88 / logo.width
    big = logo.resize((round(logo.width * k), round(logo.height * k)), Image.LANCZOS)
    im.paste(big, ((w - big.width) // 2, (h - big.height) // 2), big)
    one.append(im)
    im = rays(w, h, w * .22, h * .45, (110, 20, 190), (136, 40, 220), 26)
    im.paste(cutout('kitsune', (450, h), public), (0, 0))
    put(im, '渋谷', (w * .47, h * .06, w * .97, h * .62), 'dela-gothic-one', (255, 255, 255), stretch=1.1, halo=((60, 0, 110), 15))
    put(im, 'SHIBUYA', (w * .47, h * .66, w * .97, h * .92), 'bungee', (0, 240, 220), halo=((40, 0, 80), 11))
    one.append(im)

    w, h = 682, 438
    two = []
    im = rays(w, h, w * .5, h * .5, (255, 226, 0), (255, 200, 0))
    put(im, 'THE', (w * .05, h * .06, w * .42, h * .28), 'bungee', (230, 0, 40))
    put(im, 'TOKYO', (w * .04, h * .26, w * .96, h * .72), 'bungee', (16, 14, 30), stretch=1.5)
    put(im, '!!!', (w * .70, h * .02, w * .95, h * .28), 'bungee', (230, 0, 40))
    put(im, 'ここが世界の交差点', (w * .06, h * .76, w * .94, h * .94), 'dela-gothic-one', (230, 0, 40))
    two.append(im)
    im = dots(gradient(w, h, (0, 170, 120), (0, 90, 160), 1), (0, 210, 150), 18, .4)
    im.paste(cutout('panda', (300, h), public), (w - 300, 0))
    put(im, '一球', (w * .03, h * .06, w * .53, h * .50), 'dela-gothic-one', (255, 255, 255), stretch=1.1, halo=((0, 40, 50), 11))
    put(im, '入魂', (w * .03, h * .50, w * .53, h * .94), 'dela-gothic-one', (255, 236, 40), stretch=1.1, halo=((0, 40, 50), 11))
    two.append(im)
    im = dots(gradient(w, h, (24, 8, 24), (110, 0, 30), 1.2), (150, 0, 40), 18, .4)
    im.paste(cutout('jinrai', (300, h), public), (0, 0))
    put(im, 'SMASH', (w * .46, h * .12, w * .98, h * .48), 'bungee', (255, 255, 255), stretch=1.6, halo=((220, 0, 40), 11))
    put(im, '夜の部、開幕。', (w * .47, h * .56, w * .97, h * .76), 'dela-gothic-one', (255, 210, 40))
    two.append(im)

    # 縦長の面は、得点の表示に隠れない下のほうへ文字を置く。
    w, h = 406, 628
    three = []
    im = gradient(w, h, (0, 40, 120), (4, 14, 80), 1.57)
    im.paste(cutout('comet', (w, 480), public), (0, 0))
    ImageDraw.Draw(im).rectangle((0, 470, w, h), (6, 20, 110))
    put(im, '今夜も、', (20, 484, w * .62, 548), 'dela-gothic-one', (190, 235, 255))
    put(im, '打とう。', (w * .36, 552, w - 20, 616), 'dela-gothic-one', (190, 235, 255))
    three.append(im)
    im = gradient(w, h, (40, 0, 110), (0, 20, 90), 1.57)
    d = ImageDraw.Draw(im)
    for r in range(400, 40, -34):
        d.ellipse((w / 2 - r, h * .60 - r, w / 2 + r, h * .60 + r), outline=(60 + r // 5, 40, 210), width=7)
    k = w * .92 / logo.width
    small = logo.resize((round(logo.width * k), round(logo.height * k)), Image.LANCZOS)
    im.paste(small, ((w - small.width) // 2, round(h * .60) - small.height // 2), small)
    put(im, 'TOKYO', (40, h * .82, w - 40, h * .95), 'bungee', (150, 190, 255))
    three.append(im)
    im = cutout('hyoka', (w, h), public).convert('L').convert('RGB')
    im = ImageChops.multiply(im, Image.new('RGB', (w, h), (110, 180, 255)))
    ImageDraw.Draw(im).rectangle((0, 470, w, h), (0, 60, 120))
    put(im, '渋谷', (30, 480, w - 30, 618), 'dela-gothic-one', (210, 240, 255), stretch=1.1)
    three.append(im)
    return one, two, three


def sheet(sets):
    """3面の絵を1枚に並べる。3面目は横に倒す。"""
    one, two, three = sets
    im = Image.new('RGB', (2048, 2048))
    for i, s in enumerate(one):
        im.paste(s, (i % 2 * 1024, i // 2 * 602))
    for i, s in enumerate(two):
        im.paste(s, (i * 682, 1204))
    for i, s in enumerate(three):
        im.paste(s.transpose(Image.Transpose.ROTATE_90), (i * 628, 1642))
    return im
