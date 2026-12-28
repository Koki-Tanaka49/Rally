"""コメット。金色のバイザーに会場が映り込む、重装備の宇宙飛行士。"""
from kit import *

avatar = av = Avatar('comet')
SUIT = cloth('#dcdcd8', 0.72)
SHELL = mat('#e6e8ea', 0.25)
GREY = mat('#3a3f47', 0.45)
GOLDVISOR = mat((1.0, 0.52, 0.12), 0.045, 1.0)
AMBER = mat('#ffb347', .4, glow=1)
GREEN = mat('#58ff9c', .4, glow=.7)

globe = ellipsoid((0, 0.030, 0.0), (0.198, 0.200, 0.205))
window = both(lambda x, y, z: length(x / 0.158, (y - 0.030) / 0.122) * 0.13 - 0.13, ahead(0.02), k=0.004)
helmet = cut(shell(grow(globe, 0), 0.020), window, k=0.012)
visor = both(ellipsoid((0, 0.030, 0.0), (0.200, 0.202, 0.208)), lambda x, y, z: length(x / 0.160, (y - 0.030) / 0.124) * 0.13 - 0.13, ahead(0.02), k=0.006)
bezel = both(shell(grow(globe, 0.010), 0.018), lambda x, y, z: np.abs(length(x / 0.158, (y - 0.030) / 0.122) * 0.13 - 0.134) - 0.008, ahead(0.02), k=0.006)
crest = both(shell(grow(globe, 0.020), 0.010), lambda x, y, z: np.abs(x) - 0.030, above(0.09), k=0.006)
lampbox = mirror(union(box((0.214, 0.110, 0.060), (0.026, 0.030, 0.052), 0.012), k=.01))
lens = mirror(cylinder((0.214, 0.110, 0.114), 0.019, 0.008, 'z', 0.005))
ear = mirror(cylinder((0.214, 0.010, -0.020), 0.056, 0.022, 'x', 0.010))
collar = union(torus((0, -0.150, 0.0), 0.150, 0.026, 'y'), torus((0, -0.186, -0.004), 0.156, 0.020, 'y'), k=0.006)
antenna = union(capsule((-0.214, 0.03, -0.05), (-0.236, 0.235, -0.085), 0.0052, 0.0035), k=.01)
av.part('head', (helmet, SHELL, 1.1), (visor, GOLDVISOR, 1.6), (bezel, GREY, 1.1), (crest, TEAM, 1.0), (lampbox, SHELL, 1.2), (lens, LAMP, 1.4), (ear, GREY, 1.0),
        (mirror(torus((0.236, 0.010, -0.020), 0.040, 0.005, 'x')), LAMP, 1.0), (collar, GREY, 1.0), (antenna, DARKSTEEL, 1), (ball((-0.236, 0.238, -0.085), 0.011), AMBER, 1.5), step=0.0045)


def padded(f, pitch=0.060, amp=0.010, axis=1, offset=0.0):
    """空気で張った布に、縫い目を等間隔で入れる。"""
    return lambda x, y, z: f(x, y, z) - amp * (np.abs(np.sin(np.pi * ((x, y, z)[axis] + offset) / pitch)) ** 0.55 - .6)


body = loft([[-0.52, 0.176, 0.150, 0], [-0.40, 0.184, 0.158, 0.004], [-0.22, 0.206, 0.166, 0.006], [-0.05, 0.226, 0.170, 0.002], [0.06, 0.214, 0.158, -0.004], [0.125, 0.156, 0.140, 0], [0.165, 0.13, 0.13, 0.03]], 2.5)
hard = both(shell(grow(body, 0.004), 0.018), above(-0.200), k=0.02)
hard = groove(groove(hard, lambda x, y, z: np.abs(x) - 0.130, 0.0024, 0.008), lambda x, y, z: y + 0.150, 0.0024, 0.008)
console = box((0, -0.060, 0.196), (0.092, 0.062, 0.030), 0.012)
dials = union(*[cylinder((x, -0.080, 0.230), 0.013, 0.009, 'z', 0.003) for x in (-0.060, -0.024)])
screen = box((0.040, -0.074, 0.226), (0.036, 0.024, 0.003), 0.002)
leds = union(*[box((-0.066 + i * 0.022, -0.030, 0.226), (0.007, 0.006, 0.004), 0.002) for i in range(5)])
pack = union(box((0, -0.140, -0.250), (0.178, 0.215, 0.080), 0.045), mirror(cylinder((0.118, -0.140, -0.318), 0.050, 0.180, 'y', 0.040)), k=0.02)
pack = groove(pack, lambda x, y, z: y + 0.040, 0.003, 0.008)
nozzle = mirror(cut(cylinder((0.118, -0.372, -0.305), 0.040, 0.030, 'y', 0.006), cylinder((0.118, -0.41, -0.305), 0.030, 0.03, 'y', 0.004), k=0.003))
burn = mirror(cylinder((0.118, -0.378, -0.305), 0.028, 0.006, 'y', 0.003))
stripe = both(grow(pack, 0.005), lambda x, y, z: np.abs(np.abs(x) - 0.046) - 0.014, behind(-0.26), k=0.004)
hose = mirror(path(curve([(0.060, -0.098, 0.214), (0.120, -0.190, 0.236), (0.226, -0.190, 0.120), (0.236, -0.150, -0.060), (0.170, -0.130, -0.200)], 14), 0.0145))
ribbed = lambda x, y, z: hose(x, y, z) - 0.0022 * np.sin((x + z * 1.3 + y) * 520)
belt = both(grow(body, 0.018), between(-0.335, -0.285), k=0.008)
av.part('torso', (padded(body, 0.055, 0.009), SUIT, .8), (hard, SHELL, .9), (console, GREY, 1.2), (dials, STEEL, 1.3), (screen, GREEN), (leds, AMBER, 1.5), (pack, SHELL, .7), (stripe, TEAM, .8),
        (nozzle, DARKSTEEL), (burn, LAMP), (ribbed, GREY, 1.0), (belt, TEAM, .8), step=0.005)
hips = seat(0.182, 0.150)
av.part('pelvis', (padded(grow(hips, 0.010), 0.052, 0.008), SUIT, .8), (both(grow(hips, 0.022), between(-0.450, -0.415), k=0.008), GREY, .8), (mirror(box((0.196, -0.500, 0.0), (0.020, 0.050, 0.050), 0.010)), SHELL), step=0.005)


def sleeve(f, rings, band, pitch=0.058):
    return ((padded(f, pitch, 0.010), SUIT, .75), (union(*[torus((0, y, 0), r, 0.013, 'y') for y, r in rings]), GREY, .9), (both(grow(f, 0.013), between(*band), k=0.006), TEAM, .9))


av.part('upperArm', *sleeve(upper_arm(0.088, 2.2), [(-0.215, 0.076)], (0.020, 0.064)), (union(cut(shell(ellipsoid((0.004, 0.225, 0), (0.118, 0.110, 0.120)), 0.016), below(0.185), k=.01)), SHELL, .9))
av.part('forearm', *sleeve(lower_arm(0.078, 0.062, 2.2), [(-0.165, 0.074), (-0.190, 0.070)], (-0.150, -0.118)), (box((0.075, 0.02, 0.0), (0.020, 0.080, 0.045), 0.012), SHELL), (box((0.096, 0.02, 0.0), (0.003, 0.050, 0.028), 0.002), GREEN))
av.part('thigh', *sleeve(upper_leg(0.120, 2.2), [(-0.235, 0.098)], (-0.02, 0.026)), step=0.005)
av.part('shin', *sleeve(lower_leg(0.104, 0.078, 2.2), [(-0.200, 0.094)], (-0.165, -0.125)), (both(shell(ellipsoid((0, 0.235, 0.010), (0.112, 0.105, 0.124)), 0.016), ahead(0.040), k=0.01), SHELL, .8), step=0.005)
outline = lambda x, y, z: (length(np.abs(x) / 0.100, (z - 0.062) / 0.196) - 1) * 0.098
upper = union(both(outline, lambda x, y, z: y - (0.034 - 0.36 * np.clip(z - 0.03, 0, 0.2)), above(-0.080), k=0.05), cylinder((0, 0.045, -0.006), 0.092, 0.060, 'y', 0.02), k=0.04)
sole = both(grow(outline, 0.012), below(-0.066), above(-0.108), k=0.008)
sole = cut(sole, lambda x, y, z: np.maximum(np.abs(((z + 1) % 0.040) - 0.020) - 0.006, y + 0.090), k=0.003)
av.part('shoe', (upper, SHELL, 1.0), (sole, GREY, 1.0), (union(*[both(grow(upper, 0.007), lambda x, y, z, c=c: np.abs(y + 0.35 * z - c) - 0.011, k=0.004) for c in (0.030, 0.072)]), TEAM, .9))
glove(av, SUIT, GREY, SHELL, big=1.14)
