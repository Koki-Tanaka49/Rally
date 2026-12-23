"""選手ロボット、ラケット、卓球台、フェンスの造形。結果は public/models.bin に書き出す。

  python art/robot.py [部品名 ...]   名前を渡すと、その部品だけ作り直す（確認用）
  python art/robot.py --full         キービジュアル用に、面を減らさない形を full.pkl に書き出す
"""
import json
import multiprocessing
import pickle
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from sdf import *

here = Path(__file__).parent
# 質感: 色、粗さ、金属、発光、チームカラーの割合
WHITE = ((0.66, 0.675, 0.69), 0.28, 0.0, 0, 0)
TEAM = ((1, 1, 1), 0.27, 0.0, 0, 1)
CARBON = ((0.030, 0.032, 0.036), 0.42, 0.0, 0, 0)
RUBBER = ((0.022, 0.022, 0.024), 0.78, 0.0, 0, 0)
STEEL = ((0.60, 0.61, 0.63), 0.27, 1.0, 0, 0)
DARKSTEEL = ((0.20, 0.205, 0.215), 0.36, 1.0, 0, 0)
GLASS = ((0.006, 0.007, 0.009), 0.05, 0.0, 0, 0)
LIGHT = ((1, 1, 1), 0.4, 0.0, 1, 0)
parts = {}


def part(name, step, *components, reach=0.09):
    parts[name] = (step, components, reach)


def screws(points, r=0.007):
    return union(*[cut(ball(p, r), ball((p[0], p[1], p[2]), r * 0.45), k=0.001) for p in points])


# ---- 頭 -------------------------------------------------------------------
skull = loft([[-0.165, 0.080, 0.095, 0.02], [-0.14, 0.132, 0.14, 0.012], [-0.09, 0.172, 0.174, 0.004],
              [-0.02, 0.193, 0.192, 0], [0.06, 0.190, 0.192, -0.004], [0.12, 0.160, 0.166, -0.008],
              [0.165, 0.106, 0.114, -0.01], [0.187, 0.040, 0.046, -0.01]], 2.25)
face = both(ellipsoid((0, -0.012, 0.13), (0.172, 0.112, 0.16)), lambda x, y, z: 0.02 - z, k=0.01)
nape = box((0, -0.03, -0.2), (0.052, 0.105, 0.08), 0.03)
crown = lambda x, y, z: np.abs(x) - 0.060 + 0.08 * y
helmet = groove(groove(cut(shell(grow(skull, -0.012), 0.022), face, nape, k=0.012), crown, 0.0022, 0.012),
                lambda x, y, z: y + 0.092 + 0.22 * z, 0.0022, 0.012)
part('head', 0.004,
     (helmet, WHITE, (-.2, -.18, -.21), (.2, .2, .21), 9000),
     (grow(skull, -0.016), CARBON, (-.2, -.18, -.2), (.2, .2, .2), 2600),
     (both(groove(shell(grow(skull, 0.004), 0.010), lambda x, y, z: z + 0.02, 0.0022), lambda x, y, z: np.abs(x) - 0.034, lambda x, y, z: 0.02 - y,
           lambda x, y, z: z - 0.115, k=0.006), TEAM, (-.05, 0, -.23), (.05, .23, .2), 5000),
     (union(*[box((0, -0.115 + i * 0.027, -0.158 + 0.06 * abs(-0.115 + i * 0.027 + .02)), (0.043, 0.0065, 0.030), 0.004) for i in range(7)]), DARKSTEEL,
      (-.06, -.14, -.21), (.06, .08, -.1), 2400),
     (mirror(cut(cylinder((0.196, -0.012, -0.012), 0.070, 0.019, 'x', 0.008), torus((0.216, -0.012, -0.012), 0.050, 0.007, 'x'), k=0.004)), TEAM,
      (-.23, -.1, -.1), (.23, .08, .08), 4400),
     (mirror(cylinder((0.212, -0.012, -0.012), 0.034, 0.008, 'x', 0.004)), DARKSTEEL, (-.23, -.06, -.06), (.23, .04, .04), 1200),
     (mirror(torus((0.2145, -0.012, -0.012), 0.050, 0.0035, 'x')), LIGHT, (-.23, -.08, -.08), (.23, .06, .06), 1500),
     (union(*[torus((0, -0.158 - i * 0.017, -0.004 - i * .006), 0.062 + 0.004 * (i % 2), 0.011, 'y') for i in range(6)], cylinder((0, -0.2, -0.015), 0.058, 0.06, 'y'), k=0.004), RUBBER,
      (-.09, -.27, -.11), (.09, -.13, .08), 3200),
     (torus((0, -0.146, 0.004), 0.083, 0.010, 'y'), DARKSTEEL, (-.11, -.17, -.11), (.11, -.12, .11), 1300))
visor = both(grow(skull, 0.0015), grow(face, -0.0045), k=0.014)
part('visor', 0.004, (visor, GLASS, (-.2, -.14, 0), (.2, .12, .21), 3600))

# ---- 胴。幅は肩の取付位置（±0.204）に合わせる ------------------------------
trunk = loft([[-0.33, 0.128, 0.104, 0.004], [-0.24, 0.140, 0.112, 0.008], [-0.14, 0.186, 0.134, 0.006], [-0.04, 0.226, 0.148, 0.0],
              [0.05, 0.226, 0.136, -0.004], [0.11, 0.176, 0.112, 0.004], [0.155, 0.098, 0.086, 0.028]], 2.5)
sleeve = mirror(cylinder((0.215, 0.035, 0), 0.094, 0.10, 'x', 0.03))
waist = loft([[-0.47, 0.142, 0.112, -0.01], [-0.38, 0.128, 0.102, 0], [-0.31, 0.122, 0.098, 0.004], [-0.22, 0.132, 0.106, 0.006]], 2.3)
ribs = lambda x, y, z: waist(x, y, z) - 0.0055 * np.cos((y + 0.02 * np.abs(x) * 6) * 2 * np.pi / 0.0275)
plate = cut(shell(grow(trunk, 0.002), 0.022), sleeve, k=0.014)
front = both(plate, lambda x, y, z: 0.028 - z, lambda x, y, z: -0.225 - y + 0.55 * np.abs(x), k=0.012)
back = both(plate, lambda x, y, z: z + 0.012, lambda x, y, z: -0.235 - y + 0.42 * np.abs(x), k=0.012)
spine = lambda x, y, z: np.abs(x) - 0.030 - 0.10 * np.maximum(y - 0.02, 0)
slots = mirror(union(*[turn(box((0.108, -0.118 + i * 0.026, -0.15), (0.030, 0.0058, 0.05), 0.005), 'z', -0.30, (0.108, -0.09, 0)) for i in range(4)]))
lamp = mirror(turn(box((0.094, 0.040, -0.146), (0.0085, 0.050, 0.05), 0.008), 'z', 0.42, (0.094, 0.04, 0)))
upper = lambda x, y, z: y - 0.012 + 0.55 * np.abs(x) - 0.05
part('torso', 0.0045,
     (grow(trunk, -0.012), CARBON, (-.24, -.34, -.16), (.24, .16, .16), 3000),
     (ribs, RUBBER, (-.16, -.48, -.13), (.16, -.2, .13), 9000),
     (groove(groove(cut(front, lambda x, y, z: np.abs(x) - 0.022, k=0.01), lambda x, y, z: y + 0.035 - 0.5 * np.abs(x), 0.0024, 0.014),
             lambda x, y, z: np.abs(x) - 0.15 + 0.25 * y, 0.0022, 0.012), TEAM, (-.26, -.26, 0), (.26, .18, .18), 8000),
     (both(groove(cut(back, spine, slots, grow(lamp, 0.006), k=0.01), upper, 0.0024, 0.014), lambda x, y, z: upper(x, y, z), k=0.004), WHITE,
      (-.26, -.27, -.18), (.26, .18, .02), 8000),
     (both(cut(back, spine, grow(lamp, 0.006), k=0.01), lambda x, y, z: -upper(x, y, z) + 0.004, k=0.004), TEAM,
      (-.26, -.27, -.18), (.26, .18, .02), 7000),
     (both(lamp, grow(trunk, 0.016), k=0.004), LIGHT, (-.15, -.03, -.18), (.15, .11, -.05), 1500),
     (union(*[both(box((0, -0.215 + i * 0.034, -0.12), (0.021, 0.0125, 0.06), 0.006), grow(trunk, 0.018), k=0.006) for i in range(10)]), DARKSTEEL,
      (-.03, -.25, -.19), (.03, .13, -.05), 9000),
     (both(box((0, -0.06, 0.12), (0.013, 0.12, 0.06), 0.006), grow(trunk, 0.010), k=0.006), DARKSTEEL, (-.02, -.2, .05), (.02, .08, .18), 700),
     (torus((0, 0.158, 0.034), 0.080, 0.013, 'y'), DARKSTEEL, (-.1, .14, -.07), (.1, .18, .14), 1400),
     (mirror(torus((0.176, 0.035, 0), 0.080, 0.011, 'x')), STEEL, (-.2, -.06, -.1), (.2, .14, .1), 2600),
     (mirror(both(screws([(0.176, 0.0, -0.126), (0.055, 0.108, -0.098), (0.055, -0.19, -0.128)], 0.008), grow(trunk, 0.030))), STEEL, (-.2, -.21, -.16), (.2, .13, -.08), 1500))

hips = loft([[-0.60, 0.050, 0.062, -0.005], [-0.555, 0.090, 0.098, -0.008], [-0.50, 0.156, 0.122, -0.010], [-0.45, 0.168, 0.124, -0.006], [-0.415, 0.150, 0.114, -0.004]], 2.6)
sockets = mirror(ball((0.112, -0.545, 0), 0.098))
belt = cut(shell(grow(hips, 0), 0.018), sockets, k=0.012)
part('pelvis', 0.0045,
     (grow(hips, -0.008), CARBON, (-.18, -.61, -.14), (.18, -.41, .14), 2400),
     (cut(belt, lambda x, y, z: np.abs(x) - 0.040, k=0.01), TEAM, (-.2, -.61, -.16), (.2, -.4, .16), 6000),
     (both(shell(grow(hips, -0.004), 0.014), lambda x, y, z: np.abs(x) - 0.031, k=0.006), WHITE, (-.05, -.62, -.16), (.05, -.4, .16), 2400),
     (mirror(cylinder((0.164, -0.462, -0.004), 0.033, 0.018, 'x', 0.006)), STEEL, (-.19, -.51, -.05), (.19, -.42, .05), 1200))


# ---- 手足。+Y が胴側、X がヒンジ軸 -----------------------------------------
def joint(r, w):
    """関節のアクチュエーター。両端に金属のキャップ、中央にゴムの受け。"""
    return ((cylinder((0, 0, 0), r, w * 0.62, 'x', 0.010), CARBON, (-w, -r, -r), (w, r, r), 1500),
            (mirror(cut(cylinder((w * 0.80, 0, 0), r * 0.93, w * 0.19, 'x', 0.007), cylinder((w, 0, 0), r * 0.52, w * 0.09, 'x', 0.004), k=0.003)), DARKSTEEL, (-w, -r, -r), (w, r, r), 2600),
            (mirror(torus((w * 0.965, 0, 0), r * 0.73, 0.0045, 'x')), TEAM, (-w - .01, -r, -r), (w + .01, r, r), 1500),
            (mirror(cylinder((w * 0.95, 0, 0), r * 0.40, w * 0.07, 'x', 0.004)), STEEL, (-w - .01, -r, -r), (w + .01, r, r), 800))


part('shoulder', 0.004, *joint(0.076, 0.078),
     (cut(shell(ellipsoid((0, 0.004, 0), (0.090, 0.092, 0.094)), 0.013), lambda x, y, z: y + 0.018, k=0.008), TEAM, (-.12, -.04, -.12), (.12, .12, .12), 4200))
part('elbow', 0.004, *joint(0.061, 0.066))
part('knee', 0.004, *joint(0.080, 0.080),
     (both(shell(ellipsoid((0, 0, 0.006), (0.066, 0.092, 0.099)), 0.013), lambda x, y, z: 0.045 - z, k=0.008), WHITE, (-.08, -.1, .02), (.08, .1, .12), 2600))
part('hip', 0.004, *joint(0.088, 0.084))


def limb(name, core, body, gap, colors, extra=(), box_=0.14, h=0.27):
    lo, hi = (-box_, -h, -box_), (box_, h, box_)
    skin = shell(grow(body, -0.012), 0.014)
    # 点検口のような斜めの合わせ目と、両端を留めるねじ。
    skin = groove(skin, lambda x, y, z: y - 0.052 + 0.5 * np.abs(x) - 0.25 * z, 0.0026, 0.007)
    skin = groove(skin, lambda x, y, z: y + 0.074 - 0.3 * np.abs(x), 0.0026, 0.007)
    front, back = colors
    part(name, 0.004,
         (core, DARKSTEEL, lo, hi, 1800),
         (both(cut(skin, lambda x, y, z: np.abs(gap(x, y, z)) - 0.0035, k=0.006), lambda x, y, z: -gap(x, y, z), k=0.004), front, lo, hi, 9500),
         (both(cut(skin, lambda x, y, z: np.abs(gap(x, y, z)) - 0.0035, k=0.006), gap, k=0.004), back, lo, hi, 9500),
         (grow(body, -0.016), CARBON, lo, hi, 1600), *extra)


ends = lambda y0, y1: (lambda x, y, z: np.maximum(y0 - y, y - y1))
arm_u = both(loft([[-0.19, 0.050, 0.052, 0], [-0.10, 0.060, 0.064, 0], [0.02, 0.070, 0.076, 0], [0.12, 0.073, 0.078, 0], [0.19, 0.060, 0.066, 0]], 2.5), ends(-0.165, 0.150), k=0.014)
limb('upperArm', cylinder((0, 0, 0), 0.036, 0.23, 'y'), arm_u, lambda x, y, z: z + 0.012 + 0.10 * y, (CARBON, WHITE),
     ((torus((0, -0.176, 0), 0.043, 0.010, 'y'), STEEL, (-.07, -.2, -.07), (.07, -.15, .07), 900),
      (both(shell(grow(arm_u, 0.0), 0.006), ends(-0.128, -0.106), k=0.004), TEAM, (-.1, -.14, -.1), (.1, -.09, .1), 1200)), 0.10, 0.24)
arm_l = both(loft([[-0.20, 0.036, 0.040, 0], [-0.12, 0.043, 0.049, 0.002], [0.0, 0.058, 0.067, 0.004], [0.10, 0.070, 0.079, 0.004], [0.17, 0.060, 0.069, 0]], 2.5), ends(-0.178, 0.152), k=0.014)
limb('forearm', cylinder((0, 0, 0), 0.027, 0.23, 'y'), arm_l, lambda x, y, z: 0.012 - z - 0.18 * y, (WHITE, CARBON),
     ((torus((0, -0.190, 0), 0.031, 0.009, 'y'), STEEL, (-.06, -.21, -.06), (.06, -.17, .06), 800),
      (both(shell(grow(arm_l, 0), 0.007), ends(-0.155, -0.118), k=0.004), TEAM, (-.09, -.17, -.09), (.09, -.1, .09), 1400)), 0.10, 0.24)
leg_u = both(loft([[-0.22, 0.066, 0.072, 0.0], [-0.12, 0.080, 0.092, 0.010], [0.02, 0.096, 0.114, 0.014], [0.12, 0.102, 0.118, 0.008], [0.20, 0.084, 0.098, 0]], 2.5), ends(-0.178, 0.170), k=0.018)
limb('thigh', cylinder((0, 0, 0), 0.046, 0.26, 'y'), leg_u, lambda x, y, z: 0.022 - z + 0.12 * y, (WHITE, CARBON),
     ((torus((0, -0.194, 0), 0.054, 0.013, 'y'), STEEL, (-.08, -.22, -.08), (.08, -.17, .08), 1000),
      (mirror(both(shell(grow(leg_u, 0.0), 0.007), lambda x, y, z: np.abs(z - 0.012 + 0.10 * y) - 0.011, ends(-0.12, 0.11), lambda x, y, z: 0.03 - x, k=0.004)), TEAM, (-.13, -.14, -.08), (.13, .13, .1), 1800)), 0.14, 0.27)
leg_l = both(loft([[-0.22, 0.046, 0.052, 0.002], [-0.13, 0.053, 0.064, 0.0], [0.0, 0.070, 0.088, -0.010], [0.10, 0.080, 0.100, -0.012], [0.18, 0.068, 0.080, 0]], 2.5), ends(-0.196, 0.158), k=0.018)
limb('shin', cylinder((0, 0, 0), 0.036, 0.26, 'y'), leg_l, lambda x, y, z: 0.018 - z, (WHITE, CARBON),
     ((torus((0, -0.210, 0), 0.040, 0.011, 'y'), STEEL, (-.07, -.23, -.07), (.07, -.18, .07), 900),
      (both(shell(grow(leg_l, 0), 0.007), lambda x, y, z: 0.03 - z, lambda x, y, z: np.abs(x) - 0.017 - 0.06 * y, ends(-0.13, 0.12), k=0.004), TEAM, (-.05, -.15, 0), (.05, .14, .12), 1500)), 0.12, 0.27)

# ---- 靴。足首が原点、つま先が +Z、底は y=-0.108 ------------------------------
outline = lambda x, y, z: (length(np.abs(x) / 0.088, (z - 0.072) / 0.186) - 1) * 0.086
wedge = lambda x, y, z: y - (0.010 - 0.30 * np.clip(z - 0.03, 0, 0.2) + 0.06 * np.clip(-z, 0, .1))
shoe_body = both(outline, wedge, lambda x, y, z: -0.080 - y, k=0.045)
tread = lambda x, y, z: np.maximum(np.abs(((z * 1.0 + 1) % 0.030) - 0.015) - 0.0035, y + 0.101)
part('shoe', 0.004,
     (cut(both(grow(outline, 0.010), lambda x, y, z: y + 0.072 - 0.10 * np.clip(z - .17, 0, .1), lambda x, y, z: -0.106 - y + 0.18 * np.clip(z - 0.17, 0, 0.1), k=0.014), tread, k=0.002), WHITE, (-.12, -.12, -.14), (.12, -.04, .29), 5200),
     (both(grow(outline, 0.004), lambda x, y, z: y + 0.098, lambda x, y, z: -0.1075 - y + 0.18 * np.clip(z - 0.17, 0, 0.1), k=0.003), RUBBER, (-.12, -.12, -.14), (.12, -.08, .29), 1500),
     (groove(groove(cut(shoe_body, box((0, 0.02, -0.005), (0.050, 0.05, 0.062), 0.03), k=0.012), lambda x, y, z: z - 0.150 - 0.5 * np.abs(x), 0.0022, 0.006), lambda x, y, z: z + 0.035 + 0.35 * y, 0.0022, 0.006), TEAM, (-.11, -.09, -.13), (.11, .03, .28), 7000),
     (both(grow(shoe_body, 0.004), lambda x, y, z: np.abs(x) - 0.030, lambda x, y, z: np.abs(z - 0.115) - 0.046, k=0.006), CARBON, (-.05, -.09, .05), (.05, .03, .18), 1500),
     (union(*[both(grow(shoe_body, 0.0075), lambda x, y, z, i=i: np.abs(z - 0.084 - i * 0.021) - 0.0048, lambda x, y, z: np.abs(x) - 0.037, k=0.004) for i in range(4)]), WHITE, (-.05, -.09, .05), (.05, .03, .18), 2200),
     (union(cylinder((0, 0.0, 0), 0.040, 0.052, 'x', 0.008), cylinder((0, 0.03, 0), 0.034, 0.045, 'y', 0.008), k=0.01), DARKSTEEL, (-.06, -.05, -.05), (.06, .08, .05), 1600),
     (torus((0, 0.004, -0.004), 0.053, 0.012, 'y'), RUBBER, (-.08, -.02, -.08), (.08, .03, .08), 1200))

# ---- 手。手首が原点、指は +Z へ伸びる ---------------------------------------
part('palm', 0.003,
     (both(box((0, 0, 0.0), (0.064, 0.029, 0.062), 0.020), k=0.004), CARBON, (-.07, -.04, -.07), (.07, .04, .07), 2400),
     (groove(both(shell(box((0, 0, 0.0), (0.064, 0.029, 0.058), 0.020), 0.007), lambda x, y, z: y + 0.004, k=0.005), lambda x, y, z: z - 0.022, 0.0018, 0.006), WHITE, (-.08, -.05, -.08), (.08, .01, .08), 3000),
     (union(*[cylinder(((i - 1.5) * 0.031, 0, 0.060), 0.014, 0.0125, 'x', 0.004) for i in range(4)]), STEEL, (-.07, -.02, .04), (.07, .02, .08), 2000),
     (cylinder((0, 0, -0.066), 0.032, 0.014, 'z', 0.006), DARKSTEEL, (-.04, -.04, -.09), (.04, .04, -.04), 700), reach=0.05)


def phalanx(name, length_, r, tip=False):
    seg = []
    for i in range(4):
        x = (i - 1.5) * 0.031
        l = length_ * (1 if i in (1, 2) else 0.92)
        seg.append(both(capsule((x, 0, 0.012), (x, 0, l - (0 if tip else 0.010)), r, r * 0.92), k=0.003))
    lo, hi = (-.065, -.02, -.02), (.065, .02, length_ + .02)
    shellside = both(union(*[lambda x, y, z, s=s: s(x, y, z) - 0.0025 for s in seg]), lambda x, y, z: y + 0.002, lambda x, y, z: z - length_ * 0.86, k=0.003)
    comps = [(union(*seg), RUBBER, lo, hi, 2200), (shellside, WHITE, lo, hi, 2200)]
    if not tip:
        comps.append((union(*[cylinder(((i - 1.5) * 0.031, 0, length_), r * 0.92, r * 0.98, 'x', 0.003) for i in range(4)]), DARKSTEEL, lo, hi, 1500))
    part(name, 0.0025, *comps, reach=0.03)


phalanx('finger0', 0.050, 0.0130)
phalanx('finger1', 0.036, 0.0122)
phalanx('finger2', 0.030, 0.0115, True)
part('thumb', 0.0025,
     (capsule((0, 0, 0), (0, 0, 0.048), 0.0155, 0.0135), RUBBER, (-.02, -.02, -.02), (.02, .02, .07), 700),
     (both(shell(capsule((0, 0, 0.004), (0, 0, 0.040), 0.0155, 0.014), 0.003), lambda x, y, z: y + 0.001, k=0.003), WHITE, (-.02, -.02, -.02), (.02, .02, .07), 700),
     (cylinder((0, 0, 0.056), 0.0128, 0.0130, 'x', 0.003), DARKSTEEL, (-.02, -.02, .03), (.02, .02, .08), 500), reach=0.03)
part('thumbTip', 0.0025, (capsule((0, 0, 0.004), (0, 0, 0.034), 0.0130, 0.0115), RUBBER, (-.02, -.02, -.02), (.02, .02, .05), 700), reach=0.03)


# ---- 卓球台。寸法は判定に使う従来の値のまま -----------------------------------
NAVY = ((0.020, 0.036, 0.075), 0.40, 0.0, 0, 0)
BLACK = ((0.018, 0.019, 0.022), 0.46, 0.0, 0, 0)
GREY = ((0.30, 0.31, 0.33), 0.34, 1.0, 0, 0)
EDGE = ((0.78, 0.79, 0.78), 0.45, 0.0, 0, 0)
rails = lambda x, w, h, z, d, y: [((sx * x, y, sz * z), (w, h, d)) for sx in ((-1, 1) if x else (0,)) for sz in ((-1, 1) if z else (0,))]
part('tableRim', 0.01,
     (rails(1.505, 0.025, 0.062, 0, 2.43, 0.915) + rails(0, 1.53, 0.062, 2.405, 0.025, 0.915), BLACK, None, None, 0),
     (rails(0, 1.48, 0.030, 1.7, 0.022, 0.92) + rails(0, 1.48, 0.030, 0.85, 0.022, 0.92) + rails(0, 1.48, 0.030, 0.1, 0.022, 0.92), GREY, None, None, 0), reach=0.3)
wing = polygon([[0.93, 0.87], [1.40, 0.87], [1.20, 0.70], [0.86, 0.43], [0.98, 0.36], [1.16, 0.115], [0.80, 0.115], [0.62, 0.40], [0.70, 0.52]], 0.070, 0.022)
twoends = lambda f: (lambda x, y, z: f(np.abs(x), y, np.abs(z)))
part('tableLegs', 0.0085,
     (twoends(cut(move(wing, (0, 0, 1.85)), move(polygon([[0.80, 0.52], [1.08, 0.78], [1.0, 0.80], [0.78, 0.58]], 0.2, 0.01), (0, 0, 1.85)), k=0.01)), NAVY, (-1.45, .1, -2), (1.45, .9, 2), 7000),
     (twoends(union(box((0.98, 0.075, 1.85), (0.34, 0.030, 0.165), 0.022), box((0.98, 0.112, 1.85), (0.25, 0.022, 0.105), 0.014))), BLACK, (-1.4, .03, -2.1), (1.4, .15, 2.1), 5200),
     (twoends(union(cylinder((0.72, 0.026, 1.85), 0.042, 0.026, 'y', 0.006), cylinder((1.25, 0.026, 1.85), 0.042, 0.026, 'y', 0.006))), RUBBER, (-1.3, 0, -1.9), (1.3, .06, 1.9), 2000),
     (twoends(cut(cylinder((0.745, 0.43, 1.85), 0.078, 0.094, 'z', 0.012), cylinder((0.745, 0.43, 1.95), 0.040, 0.02, 'z', 0.006), k=0.004)), GREY, (-.9, .3, -2), (.9, .56, 2), 4200),
     (mirror(box((0.745, 0.43, 0), (0.044, 0.044, 1.80), 0.014)), GREY, (-.8, .37, -1.85), (.8, .5, 1.85), 1600), reach=0.22)
post = polygon([[1.60, 0.93], [1.60, 1.07], [1.662, 1.10], [1.672, 1.385], [1.722, 1.385], [1.742, 1.05], [1.728, 0.93]], 0.036, 0.010)
part('tablePosts', 0.004,
     (mirror(post), BLACK, (-1.76, .9, -.06), (1.76, 1.4, .06), 6000),
     (mirror(union(cylinder((1.695, 1.392, 0), 0.026, 0.014, 'y', 0.005), cylinder((1.66, 0.906, 0), 0.034, 0.02, 'y', 0.004))), GREY, (-1.75, .87, -.05), (1.75, 1.42, .05), 2400),
     (mirror(union(box((1.60, 0.955, 0), (0.075, 0.016, 0.075), 0.006), box((1.60, 1.030, 0), (0.030, 0.007, 0.052), 0.004))), GREY, (-1.7, .92, -.09), (1.7, 1.05, .09), 2600), reach=0.08)

# ---- ラケット。ブレードと柄は木目を貼るので UV を面から投影する --------------------
WOOD = ((1, 1, 1), 0.52, 0.0, 0, 0)
grip = loft([[-0.70, 0.056, 0.043, 0], [-0.66, 0.053, 0.041, 0], [-0.52, 0.043, 0.037, 0], [-0.40, 0.042, 0.037, 0], [-0.315, 0.050, 0.039, 0], [-0.285, 0.053, 0.036, 0]], 2.8)
handle = cut(both(grip, ends(-0.697, -0.300), k=0.012), both(lambda x, y, z: np.abs(z) - 0.024, ends(-0.32, -0.2), k=0.004), k=0.004)
part('handle', 0.0035, (groove(handle, lambda x, y, z: np.abs(z) - 0.0255, 0.0010, 0.0025), WOOD, (-.07, -.71, -.06), (.07, -.29, .06), 4200), reach=0.02)
part('lens', 0.0025,
     (mirror(lambda x, y, z: ellipsoid((0, -0.655, 0), (0.0205, 0.014, 0.052))(x, y, z)), STEEL, (-.03, -.68, -.06), (.03, -.63, .06), 900), reach=0.02)


full = '--full' in sys.argv


def build(job):
    """'部品名' は見える面、'部品名.lite' は影と映り込みに使う軽い形。"""
    name, _, lite = job.partition('.')
    step, components, reach = parts[name]
    # 広いつや面の多い胴は、粗いと照り返しが波打つ。
    if full:
        detail = 1.0
    elif lite:
        detail = 0.05 if name.startswith('table') else 0.03
    else:
        detail = 0.3 if name.startswith('table') or name == 'torso' else 0.17
    everything = union(*[c[0] if callable(c[0]) else union(*[box(*b) for b in c[0]]) for c in components])
    out = dict(position=[], normal=[], color=[], surface=[], index=[])
    base = 0
    for f, (color, rough, metal, glow, team), lo, hi, keep in components:
        v, t, n = mesh(f, lo, hi, step, max(60 if lite else 160, int(keep * detail))) if callable(f) else bricks(f, 0.006)
        ao = occlusion(everything, v, n, reach)
        one = np.ones((len(v), 1), F)
        out['position'].append(v)
        out['normal'].append(n)
        # 色は sRGB の符号化で 8bit に収める。4番目はチームカラーの割合。
        out['color'].append(np.hstack([one * np.array(color, F) ** (1 / 2.2), one * team]))
        out['surface'].append(np.hstack([one * rough, one * metal, one * glow, ao[:, None]]))
        out['index'].append(t + base)
        base += len(v)
    return job, {k: np.concatenate(v) for k, v in out.items()}


if __name__ == '__main__':
    if full:
        with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
            (here / 'full.pkl').write_bytes(pickle.dumps(dict(pool.map(build, parts))))
        sys.exit()
    cache = here / 'cache.pkl'
    want = sys.argv[1:]
    done = pickle.loads(cache.read_bytes()) if want and cache.exists() else {}
    with ProcessPoolExecutor(4, multiprocessing.get_context('fork')) as pool:
        for name, m in pool.map(build, [k + lite for k in parts if not want or k in want for lite in ('', '.lite')]):
            done[name] = m
            print(name, len(m['position']), len(m['index']), np.round(m['position'].min(0), 3), np.round(m['position'].max(0), 3), flush=True)
    cache.write_bytes(pickle.dumps(done))
    head, chunks, at = {}, [], 0
    for name in [k + lite for k in parts for lite in ('', '.lite')]:
        if name not in done:
            continue
        m = done[name]
        lo, hi = m['position'].min(0), m['position'].max(0)
        entry = dict(lo=lo.tolist(), size=(hi - lo).tolist(), vertices=len(m['position']), triangles=len(m['index']), at=at)
        blocks = [np.round((m['position'] - lo) / (hi - lo) * 65535).astype('<u2'), np.round(m['normal'] * 127).astype('i1'),
                  np.round(m['color'] * 255).astype('u1'), np.round(m['surface'] * 255).astype('u1'), m['index'].astype('<u4' if len(m['position']) > 65535 else '<u2')]
        for b in blocks:
            raw = b.tobytes()
            raw += b'\0' * (-len(raw) % 4)
            chunks.append(raw)
            at += len(raw)
        head[name] = entry
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    (here.parent / 'public/models.bin').write_bytes(np.array([len(text)], '<u4').tobytes() + text + b''.join(chunks))
    print('models.bin', 4 + len(text) + at)
