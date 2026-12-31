"""リズムスマッシュの曲を作る。すべての音をここで合成し、録音や他の曲は使わない。

    .venv/bin/python art/beat.py

速さ、区切り、和音、主旋律は public/rhythm.js から読む。書き出すのは2つの音声で、
public/beat.mp3 がいつも鳴る土台(ドラム、低音、和音)、public/beat-hype.mp3 がコンボが続くと
重なる層(主旋律、分散和音、金物)。どちらも numpy、scipy、Node.js、ffmpeg(libmp3lame)が要る。
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

here = Path(__file__).resolve().parent
rate = 44100
song = json.loads(subprocess.check_output(
    ['node', '--input-type=module', '-e', "import { songs } from './public/songs.js'; const song = songs.bounce; console.log(JSON.stringify({ ...song, bars: Array.from({ length: song.beats / 4 }, (_, i) => song.chordAt(i * 4)) }))"],
    cwd=here.parent))
beat = 60 / song['bpm']
parts, total = song['parts'], song['beats']
length = int((total * beat + 1.5) * rate)
random = np.random.default_rng(7)
# 符号化で前に入る無音の長さは再生側で変わる。目印の一瞬の音を置き、鳴らすときにそこから頭をそろえる。
mark, lead = 0.1, 0.4


def tone(note):
    return 440 * 2 ** ((note - 69) / 12)


def seconds(duration):
    return np.arange(int(duration * rate)) / rate


def band(x, low=None, high=None, order=2):
    kind, edge = ('bandpass', [low, high]) if low and high else ('highpass', low) if low else ('lowpass', high)
    return sosfilt(butter(order, edge, kind, fs=rate, output='sos'), x, axis=0)


def saw(f, t, phase=0.0):
    """折り返し雑音を抑えたのこぎり波。"""
    step = f / rate
    p = (f * t + phase) % 1
    y = 2 * p - 1
    low, high = p < step, p > 1 - step
    y[low] -= -(p[low] / step - 1) ** 2
    y[high] -= (((p[high] - 1) / step) + 1) ** 2
    return y


def shape(t, attack, hold, release):
    return np.minimum(1, t / attack) * np.where(t < hold, 1, np.exp(-np.maximum(0, t - hold) / release))


def wide(note, duration, voices=7, spread=0.16, release=0.05, bright=6500):
    """わずかにずらしたのこぎり波を重ねた、広がりのある音。"""
    t = seconds(duration + release * 5)
    out = np.zeros((len(t), 2))
    for i in range(voices):
        off = (i / (voices - 1) * 2 - 1) if voices > 1 else 0
        y = saw(tone(note + off * spread), t, random.random())
        pan = 0.5 + 0.42 * off * (-1) ** i
        out += y[:, None] * [np.sqrt(1 - pan), np.sqrt(pan)]
    return band(out / np.sqrt(voices), high=bright) * shape(t, 0.004, duration, release)[:, None]


def pluck(note, duration=0.16, bright=5200):
    t = seconds(duration * 3)
    y = saw(tone(note), t) * 0.6 + np.sign(np.sin(2 * np.pi * tone(note) * t)) * 0.25
    return band(y, high=bright) * np.exp(-t / duration) * np.minimum(1, t / 0.002)


class Track:
    def __init__(self):
        self.x = np.zeros((length, 2))

    def add(self, at, y, volume=1.0, pan=0.0):
        """at は拍。"""
        i = round(at * beat * rate)
        if i < 0:
            y, i = y[-i:], 0
        if y.ndim == 1:
            y = y[:, None] * [np.sqrt(0.5 - pan / 2) * 1.414, np.sqrt(0.5 + pan / 2) * 1.414]
        y = y[:length - i]
        self.x[i:i + len(y)] += y * volume


def kick():
    t = seconds(0.36)
    sweep = 47 + 150 * np.exp(-t / 0.022) + 420 * np.exp(-t / 0.004)
    body = np.sin(2 * np.pi * np.cumsum(sweep) / rate) * shape(t, 0.0008, 0.10, 0.07)
    click = band(random.standard_normal(len(t)), low=2500) * np.exp(-t / 0.003) * 0.25
    return np.tanh(2.1 * (body + click)) * 0.9


def clap():
    t = seconds(0.32)
    n = random.standard_normal((len(t), 2))
    burst = sum(np.where(t >= d, np.exp(-(t - d) / 0.006), 0) for d in (0, 0.009, 0.019))
    env = burst * 0.5 + np.where(t >= 0.024, np.exp(-(t - 0.024) / 0.075), 0)
    snap = np.sin(2 * np.pi * 205 * t) * np.exp(-t / 0.05) * 0.5
    return band(n, 1100, 7800) * env[:, None] * 0.8 + snap[:, None]


def hat(decay):
    t = seconds(decay * 6)
    return band(random.standard_normal((len(t), 2)), low=8200) * np.exp(-t / decay)[:, None]


def crash():
    t = seconds(2.6)
    return band(random.standard_normal((len(t), 2)), low=3800) * (np.exp(-t / 0.75) * np.minimum(1, t / 0.002))[:, None]


def boom():
    t = seconds(1.6)
    f = 34 + 70 * np.exp(-t / 0.16)
    return np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / rate) * np.exp(-t / 0.55))


def riser(beats):
    """だんだん明るく、速く、大きくなる雑音。"""
    t = seconds(beats * beat)
    u = t / t[-1]
    noise = random.standard_normal((len(t), 2))
    layers = [band(noise, low, low * 2.2) for low in (500, 1100, 2400, 5000)]
    out = sum(layer * np.exp(-((u - (i + 0.5) / 4) / 0.24) ** 2)[:, None] for i, layer in enumerate(layers))
    pitch = 180 * 2 ** (2.4 * u)
    siren = band(saw(1, np.cumsum(pitch) / rate), high=3500)
    return (out * 0.7 + siren[:, None] * 0.16) * (u ** 1.7)[:, None]


def echo(x, delay, feedback, mix, dark=4200):
    out, wet = x.copy(), x
    n = round(delay * rate)
    for i in range(1, 6):
        wet = band(np.vstack([np.zeros((n, 2)), wet[:-n]]), high=dark)[:, ::-1] * feedback
        out += wet * mix
    return out


def room(x, size, mix):
    t = seconds(size)
    tail = random.standard_normal((len(t), 2)) * np.exp(-t / (size / 5))[:, None]
    tail = band(band(tail, low=320), high=7000)
    n = len(x) + len(tail)
    n = 2 ** int(np.ceil(np.log2(n)))
    wet = np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(tail, n, axis=0), n, axis=0)[:len(x)]
    return x + wet * mix / np.sqrt((tail ** 2).sum(0).mean())


drums, low, chords, extra = Track(), Track(), Track(), Track()     # いつも鳴る土台
hook, sparkle, metal = Track(), Track(), Track()                   # コンボで重なる層
KICK, CLAP, CLOSED, OPEN, CRASH, BOOM = kick(), clap(), hat(0.018), hat(0.075), crash(), boom()
kicks = []


def span(name, until=None):
    names = list(parts)
    end = until or (parts[names[names.index(name) + 1]] if name != 'end' else total)
    return range(parts[name], end)


def hit_kick(at, volume=1.0):
    kicks.append(at)
    drums.add(at, KICK, volume)


def chord_of(b):
    return song['bars'][int(b // 4)]


for b in span('intro'):
    hit_kick(b, 0.8)
    drums.add(b + 0.5, CLOSED, 0.10)
for b in span('verse'):
    hit_kick(b, 0.92)
    if b % 2:
        drums.add(b, CLAP, 0.6)
    drums.add(b + 0.5, OPEN, 0.10)
    for q in (0.25, 0.75):
        drums.add(b + q, CLOSED, 0.07, 0.3)
for name in ('drop', 'peak'):
    for b in span(name):
        hit_kick(b)
        if b % 2:
            drums.add(b, CLAP, 0.85)
        drums.add(b + 0.5, OPEN, 0.3)
        # 4小節ごとの終わりに小さな連打を入れる。
        if (b - parts[name]) % 16 == 15:
            for q in (0.25, 0.5, 0.75):
                drums.add(b + q, CLAP, 0.16 + 0.2 * q)
    drums.add(parts[name], CRASH, 0.34)
    extra.add(parts[name], BOOM, 0.75)
    if name == 'peak':
        for more in (16, 32):
            drums.add(parts[name] + more, CRASH, 0.24)
for name in ('rise', 'climb'):
    start, end = parts[name], parts['drop' if name == 'rise' else 'peak']
    for b in range(start, end - 8):
        if name == 'rise' or b % 2 == 0:
            hit_kick(b, 0.85)
        if b % 2:
            drums.add(b, CLAP, 0.45)
    # 最後の2小節は球の弾む音に主役を譲り、下で小さく刻む。最後の半拍は何も鳴らさない。
    for i in range(30):
        b = end - 8 + i / 4
        if i < 16 and i % 2:
            continue
        drums.add(b, band(CLAP, low=300 + 40 * i), 0.05 + 0.006 * i)
    rise = riser(15.5)
    extra.add(end - 16, rise, 0.42)
    reverse = CRASH[::-1][-int(2 * beat * rate):]
    extra.add(end - 2.5, reverse * np.linspace(0, 1, len(reverse))[:, None] ** 2, 0.16)
for i, b in enumerate(np.arange(parts['end'] - 4, parts['end'] - 0.5, 0.5)):
    drums.add(b, band(CLAP, low=400), 0.08 + 0.02 * i)
extra.add(parts['end'] - 4, riser(3.5), 0.4)
kicks.append(parts['end'])
drums.add(parts['end'], KICK, 1.0)
drums.add(parts['end'], CRASH, 0.5)
extra.add(parts['end'], BOOM, 1.0)


def bass(note, duration, bite=1.0):
    t = seconds(duration + 0.05)
    f = tone(note)
    y = saw(f, t) * 0.55 + saw(f * 1.006, t, 0.3) * 0.45
    y = band(y, high=260 + 1500 * bite) * 0.7 + np.sin(2 * np.pi * f * t) * 0.75
    return np.tanh(1.5 * y) * shape(t, 0.003, duration, 0.015)


roots = {48: 36, 50: 38, 47: 35, 52: 40}
for name in ('verse', 'rise', 'climb', 'drop', 'peak'):
    strong = name in ('drop', 'peak')
    for b in span(name):
        if name in ('rise', 'climb') and b >= parts['drop' if name == 'rise' else 'peak'] - 8:
            continue
        root = roots[chord_of(b)[0]]
        steps = (0.25, 0.5, 0.75) if strong else (0.5,)
        for q in steps:
            jump = 12 if strong and q == 0.75 and b % 2 else 0
            low.add(b + q, bass(root + jump, (0.2 if strong else 0.42) * beat, 1 if strong else 0.35), 0.52 if strong else 0.42)
for b in span('intro'):
    if b % 4 == 0:
        low.add(b, bass(roots[chord_of(b)[0]], 3.6 * beat, 0.05), 0.24)
for b in range(parts['rest'], parts['climb'], 4):
    low.add(b, bass(roots[chord_of(b)[0]], 3.7 * beat, 0.03), 0.3)
low.add(parts['end'], bass(40, 4 * beat, 0.2) * np.exp(-seconds(4 * beat + 0.05) / 0.8), 0.6)

# 和音。盛り上がりでは拍の裏を短く刻み、静かな所では長く伸ばす。
for b in range(parts['intro'], parts['end'], 4):
    notes = chord_of(b)
    loud = parts['drop'] <= b < parts['rest'] or parts['peak'] <= b
    rolling = parts['drop'] - 8 <= b < parts['drop'] or parts['peak'] - 8 <= b < parts['peak']
    if parts['end'] - 4 == b:
        rolling = True
    if loud and not rolling:
        for q in (0, 0.75, 1.5, 2.5, 3.25):
            for note in notes[1:]:
                chords.add(b + q, wide(note, 0.32 * beat, 5, 0.12, 0.04, 4200), 0.075)
    else:
        for note in notes[1:]:
            chords.add(b, wide(note, 3.7 * beat, 5, 0.10, 0.12, 1100 if b < parts['verse'] else 2100), 0.055 if rolling else 0.075)
for note in (52, 59, 64, 67, 71, 76):
    chords.add(parts['end'], wide(note, 2.2 * beat, 7, 0.14, 0.5, 5200), 0.10)

# 主旋律。盛り上がりだけで鳴らし、あとの山では1オクターブ上も重ねる。
for name in ('drop', 'peak'):
    until = parts['rest'] if name == 'drop' else parts['end'] - 4
    for bar in range(parts[name], until, 4):
        line = song['hook'][(bar // 4 + 2) % 4]
        for i, (step, note) in enumerate(line):
            ends = line[i + 1][0] if i + 1 < len(line) else 16
            hold = min(0.62, (ends - step) / 4 * 0.86) * beat
            hook.add(bar + step / 4, wide(note, hold, 7, 0.15, 0.05, 7600), 0.16)
            hook.add(bar + step / 4, wide(note - 12, hold, 3, 0.08, 0.05, 3600), 0.09)
            if name == 'peak':
                hook.add(bar + step / 4, wide(note + 12, hold, 5, 0.12, 0.05, 9000), 0.045)
# 静かな所では、同じ旋律をはじいた音で小さく先に聞かせる。
for name in ('verse', 'rest'):
    until = parts['rise'] if name == 'verse' else parts['climb']
    for bar in range(parts[name], until, 4):
        if name == 'verse' and bar < parts[name] + 16:
            continue
        for step, note in song['hook'][(bar // 4 + 2) % 4]:
            hook.add(bar + step / 4, pluck(note, 0.12, 3600), 0.15)
# 16分音符の分散和音。
for name in ('intro', 'verse', 'rise', 'drop', 'rest', 'climb', 'peak'):
    loud = name in ('drop', 'peak')
    for i, at in enumerate(np.arange(parts[name], span(name).stop, 0.25)):
        if name in ('rise', 'climb') and at >= span(name).stop - 8 or at >= parts['end'] - 4:
            continue
        notes = chord_of(at)
        order = [0, 2, 1, 3, 2, 3, 1, 2]
        note = notes[order[i % 8]] + (24 if i % 16 >= 8 else 12)
        sparkle.add(at, pluck(note, 0.07, 6000 if loud else 3000), 0.07 if loud else 0.06, 0.6 * (-1) ** i)
for name in ('drop', 'peak'):
    for at in np.arange(parts[name], span(name).stop, 0.25):
        if at < parts['end'] - 4:
            metal.add(at, CLOSED, 0.10 if at % 0.5 else 0.06, 0.4 if at % 1 == 0.25 else -0.4)
    for b in span(name):
        if b % 4 == 3 and b < parts['end'] - 4:
            metal.add(b + 0.5, CLAP, 0.14)

# キックが鳴るたびに、ほかの音を沈めて跳ねさせる。
duck = np.ones(length)
for at in kicks:
    i = round(at * beat * rate)
    t = seconds(0.95 * beat)
    curve = 1 - 0.78 * np.exp(-(t / 0.125) ** 2.2)
    n = min(len(curve), length - i)
    duck[i:i + n] = np.minimum(duck[i:i + n], curve[:n])
duck = duck[:, None]


def hollow(x):
    """球の「コン」が抜けて聞こえるよう、同じ高さの帯域を少し空ける。"""
    return x - 0.42 * band(x, 620, 1050, 1)


chords_mix = room(chords.x * duck, 1.4, 0.16)
base = drums.x * 0.52 + hollow(low.x * duck * 0.62 + chords_mix * 3.1 + room(extra.x, 1.8, 0.08) * (0.35 + 0.65 * duck))
lead_mix = room(echo(hook.x * (0.35 + 0.65 * duck), 0.75 * beat, 0.42, 0.42), 1.6, 0.14)
hype = hollow(lead_mix * 3.0 + echo(sparkle.x * duck, 0.75 * beat, 0.5, 0.5) * 5.5) + metal.x * 1.6


def finish(x, level, name):
    x = band(x, low=28)
    fade = np.minimum(1, (length - np.arange(length)) / (1.2 * rate))[:, None]
    x = x * fade
    x = np.tanh(x * level) * 0.86
    out = np.zeros((int(lead * rate) + len(x), 2))
    out[int(mark * rate)] = 0.95
    out[int(lead * rate):] = x
    raw = out.astype('<f4').tobytes()
    target = here.parent / 'public' / name
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '2', '-i', '-',
                    '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', str(target)], input=raw, check=True)
    print(name, f'{target.stat().st_size / 1e6:.2f} MB', 'peak', round(float(np.abs(x).max()), 2), 'rms', round(float(20 * np.log10(np.sqrt((x ** 2).mean()))), 1), 'dB')


if __name__ == '__main__':
    finish(base, 1.05, 'beat.mp3')
    finish(hype, 1.0, 'beat-hype.mp3')
