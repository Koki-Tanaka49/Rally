import * as T from './three.module.js'
import { gripHeight } from './equipment.js'
import { unreflected } from './picture.js'

// 登場、得点、勝利で見せる決め動作。キーフレームの間をつなぎ、最後の姿勢のまま止まる。
// 位置はメートル、時刻は秒。選手は +Z を向き、右手（ラケットの手）が −X 側にある。
const { lerp, smoothstep, clamp } = T.MathUtils
const PI = Math.PI

/** 表彰と決め動作に共通する、立ち姿勢の初期値。手は胴の中心から、足は床の上の位置で書く。 */
export const stand = {
  body: [0, 1.6, 0], lean: [-0.04, 0, 0], head: [0, 0, 0], hop: 0, tuck: 0, open: 0,
  right: [-0.36, -0.42, 0.14], racket: [0.2, PI, 0.5], left: [0.38, -0.43, 0.12], palmL: [-1, 0, 0], palmR: [1, 0, 0],
  footR: [-0.27, 0], footL: [0.27, 0],
}
// 決め動作だけで使う値。turn は体ごとの回転、fly はラケットが手を離れる度合い、
// spot と whirl は手を離れたラケットの中心と向き、airR/airL は足が床を離れて legR/legL へ向かう度合い、toes はそのときつま先を下げる右、左の角度。
const extra = { turn: 0, fly: 0, spot: [0, 2, 0.4], whirl: [0, PI, 0], airR: 0, airL: 0, legR: [-0.15, -0.9, 0], legL: [0.15, -0.9, 0], toes: [0, 0] }
// 決め動作は、ラケットを体の外側へ下げた姿勢から始める。上げ下げは外側を回し、顔と胴の前を通さない。
const base = { ...stand, ...extra, right: [-0.5, -0.58, 0.12], racket: [0.12, PI, -2.6] }

const eases = {
  soft: t => t * t * (3 - 2 * t),
  out: t => 1 - (1 - t) ** 3,
  in: t => t * t * t,
  // 少し行き過ぎてから戻る。
  back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
}
// 同じ向きへ動き続ける値は、コマの節目で止めずに通り抜けさせる。折り返しと静止では速さを0にする。
function pace(before, a, b, i, key) {
  if (!before) return 0
  const of = frame => i === undefined ? frame[key] : frame[key][i]
  const h0 = a.at - before.at, h1 = b.at - a.at
  const d0 = (of(a) - of(before)) / h0, d1 = (of(b) - of(a)) / h1
  return d0 * d1 <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1)
}
const soft = frame => frame && (frame.ease ?? 'soft') === 'soft'
const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : lerp(a, b, t)
export function between(frames, s) {
  const next = frames.findIndex(frame => frame.at > s)
  if (next <= 0) {
    const { at, ease, ...rest } = frames.at(next ? -1 : 0)
    return rest
  }
  const a = frames[next - 1], b = frames[next]
  const u = (s - a.at) / (b.at - a.at)
  const p = {}
  if (!soft(b)) {
    const t = eases[b.ease](u)
    for (const key in a) if (key !== 'at' && key !== 'ease') p[key] = mix(a[key], b[key], t)
    return p
  }
  const before = soft(a) ? frames[next - 2] : undefined, after = soft(frames[next + 1]) ? frames[next + 1] : undefined
  const h = b.at - a.at, t = eases.soft(u), leave = h * u * (1 - u) ** 2, arrive = h * u * u * (u - 1)
  const curve = (key, i) => {
    const from = i === undefined ? a[key] : a[key][i], to = i === undefined ? b[key] : b[key][i]
    return lerp(from, to, t) + leave * pace(before, a, b, i, key) + (after ? arrive * pace(a, b, after, i, key) : 0)
  }
  for (const key in a) if (key !== 'at' && key !== 'ease') p[key] = Array.isArray(a[key]) ? a[key].map((_, i) => curve(key, i)) : curve(key)
  return p
}
// 前後のわずかな時間をならし、動き出しと止まり際の角を丸める。
const taps = [[-0.052, 1], [-0.026, 3], [0, 4], [0.026, 3], [0.052, 1]]
/** poseOf(秒) が返す姿勢を、数と配列の値だけ前後でならす。 */
export function rounded(poseOf, s) {
  const sum = poseOf(s)
  const shapes = taps.map(([gap, weight]) => [gap ? poseOf(s + gap) : { ...sum }, weight / 12])
  for (const key in sum) {
    // 手を離れたラケットの軌道は、離れている間だけ意味を持つので混ぜない。
    if (key === 'fly' || key === 'spot' || key === 'whirl') continue
    if (typeof sum[key] === 'number') sum[key] = shapes.reduce((total, [p, w]) => total + p[key] * w, 0)
    else if (Array.isArray(sum[key])) sum[key] = sum[key].map((_, i) => shapes.reduce((total, [p, w]) => total + p[key][i] * w, 0))
  }
  return sum
}
/** 前のコマの値を引き継ぎ、変わる値だけを書けるようにする。 */
export function chainFrames(frames, first = base) {
  let last = first
  return frames.map(({ ease, ...frame }) => {
    last = { ...last, ...frame }
    return { ...last, ease }
  })
}

const wave = (s, a, b) => clamp((s - a) / (b - a), 0, 1)

// 名前と希少さは catalog.js にある。play は最後の姿勢に入る時刻、duration は試合中に見せる長さ。
const motions = [
  {
    id: 'beckon', play: 1.75, duration: 2.3, top: 2.72,
    frames: [
      { at: 0 },
      { at: 0.16, body: [0, 1.5, 0], lean: [0.16, 0.2, 0], left: [0.4, -0.3, 0.1] },
      { at: 0.46, ease: 'back', body: [-0.05, 1.5, -0.03], lean: [-0.06, -0.72, 0], head: [-0.06, 0.06, -0.12], right: [-0.58, -0.2, 0.3], racket: [0.4, PI + 0.1, -0.7], left: [0.24, -0.06, 0.82], palmL: [0, 1, 0], open: 1, footR: [-0.36, -0.2], footL: [0.28, 0.24] },
      { at: 1.55 },
      { at: 1.75, ease: 'out', body: [-0.07, 1.52, -0.05], lean: [-0.1, -0.68, 0.04], head: [-0.12, 0.04, -0.16], left: [0.24, -0.07, 0.84], open: 0.85 },
    ],
    live(p, s) {
      const beat = Math.sin(wave(s, 0.56, 1.5) * PI * 4 - PI / 2) * 0.5 + 0.5
      const on = smoothstep(s, 0.5, 0.6) * (1 - smoothstep(s, 1.5, 1.6))
      p.open -= 0.86 * beat * on
      p.body[1] += 0.022 * beat * on
      p.head[0] -= 0.07 * beat * on
    },
  },
  {
    id: 'bow', play: 2.15, duration: 2.6, top: 2.75,
    frames: [
      { at: 0 },
      { at: 0.32, body: [0, 1.6, 0], lean: [-0.12, 0.15, 0], head: [-0.12, 0, 0], right: [-0.6, 0.14, 0.4], racket: [0.05, PI, -0.4], left: [0.66, 0.16, 0.16], palmL: [0, 0.8, 0.6], open: 0.9, footR: [-0.12, 0], footL: [0.13, 0.03] },
      { at: 0.86, body: [0, 1.46, -0.16], lean: [0.98, -0.12, 0], head: [0.98, -0.1, 0], right: [-0.76, 0.02, -0.12], racket: [0.1, PI, -1.7], left: [0.04, -0.34, 0.38], palmL: [0, 0, -1], footR: [-0.13, -0.12], footL: [0.15, 0.16] },
      { at: 1.42 },
      { at: 1.86, ease: 'out', body: [0, 1.6, 0], lean: [-0.08, 0.3, 0], head: [-0.1, -0.12, 0.05], right: [-0.66, -0.1, 0.34], racket: [0.1, PI, -0.7], left: [0.4, -0.3, 0.2], palmL: [-1, 0, 0], open: 0.25 },
      { at: 2.15, ease: 'back', body: [0.02, 1.59, 0], lean: [-0.08, 0.34, 0], head: [-0.08, -0.14, 0.08], right: [-0.68, -0.4, 0.26], racket: [0.3, PI, -1.15], left: [0.1, -0.08, 0.27], palmL: [-0.3, 0, -1], open: 0.6 },
    ],
  },
  {
    id: 'shuffle', play: 2.3, duration: 2.8, top: 2.75,
    frames: [
      { at: 0 },
      { at: 0.2, body: [0, 1.46, 0], lean: [0.12, 0, 0], right: [-0.52, -0.2, 0.3], racket: [0.3, PI, -0.7], left: [0.52, -0.2, 0.3], palmL: [-0.4, -0.9, 0] },
      { at: 1.9 },
      { at: 2.05, body: [0, 1.36, 0], lean: [0.3, 0.2, 0], head: [0.15, 0, 0] },
      { at: 2.3, ease: 'back', body: [-0.08, 1.5, 0], lean: [-0.05, 0.5, 0.14], head: [-0.05, -0.2, -0.16], right: [-0.62, 0.42, 0.28], racket: [0.1, PI + 0.2, -0.35], left: [0.36, -0.48, 0.02], palmL: [-1, 0, 0], footR: [-0.4, -0.06], footL: [0.42, 0.12] },
    ],
    live(p, s) {
      const on = smoothstep(s, 0.12, 0.3) * (1 - smoothstep(s, 1.86, 2.02))
      if (!on) return
      // 1拍ごとに支える足を替え、浮いた足を前へ蹴り出してから後ろへ滑らせる。
      const beat = (s - 0.12) * 4.6, swing = Math.sin(beat * PI)
      const side = Math.sin(beat * PI / 2 + 0.4)
      const step = i => ((beat + i) % 2 + 2) % 2
      const foot = i => {
        const t = step(i)
        return t < 0.8 ? [lerp(-0.3, 0.42, eases.out(t / 0.8)), Math.sin(t / 0.8 * PI)] : [lerp(0.42, -0.3, (t - 0.8) / 1.2), 0]
      }
      const [rz, ry] = foot(0), [lz, ly] = foot(1)
      p.footR = mix(p.footR, [-0.16 + 0.08 * side, rz], on)
      p.footL = mix(p.footL, [0.16 + 0.08 * side, lz], on)
      p.legR = [p.footR[0], ry * 0.3 - p.body[1] + 0.12, p.footR[1]]
      p.legL = [p.footL[0], ly * 0.3 - p.body[1] + 0.12, p.footL[1]]
      p.airR = on * smoothstep(ry, 0, 0.3)
      p.airL = on * smoothstep(ly, 0, 0.3)
      p.body[1] += on * (0.07 * Math.abs(swing) - 0.02)
      p.body[0] += on * 0.1 * side
      p.lean[1] += on * 0.4 * swing
      p.lean[2] -= on * 0.12 * side
      p.head[2] += on * 0.14 * side
      p.right = mix(p.right, [-0.5 + 0.16 * swing, -0.05 + 0.32 * swing, 0.32 + 0.12 * swing], on)
      p.left = mix(p.left, [0.5 + 0.16 * swing, -0.05 - 0.32 * swing, 0.32 - 0.12 * swing], on)
      p.racket[2] += on * 0.45 * swing
    },
  },
  {
    id: 'spin', play: 2.35, duration: 2.8, top: 3.2,
    frames: [
      { at: 0 },
      { at: 0.2, body: [0, 1.48, 0], lean: [0.14, -0.1, 0], right: [-0.58, -0.36, 0.34], racket: [0.1, PI, -0.5] },
      { at: 0.4, ease: 'out', body: [0, 1.6, 0], lean: [-0.06, 0.15, 0], head: [-0.3, -0.4, 0], right: [-0.62, 0.5, 0.46], racket: [-0.4, PI, 0], open: 0.35, palmR: [0, 1, 0.1], left: [0.4, -0.42, 0.02], footR: [-0.3, 0.06], footL: [0.27, -0.08] },
      { at: 1.72, right: [-0.62, 0.55, 0.45] },
      { at: 1.86, body: [0, 1.5, 0], lean: [0.05, 0.05, 0], head: [-0.44, -0.3, 0], right: [-0.62, 0.42, 0.46] },
      { at: 2.08, ease: 'out', body: [0, 1.62, 0], head: [-0.3, -0.1, 0], right: [-0.6, 0.68, 0.3], racket: [0.1, PI, -0.1] },
      { at: 2.35, ease: 'back', body: [-0.04, 1.52, 0.03], lean: [0.06, 0.62, 0], head: [0.02, -0.5, -0.06], right: [-0.52, -0.08, 0.68], racket: [-0.85, PI, -0.95], left: [0.4, -0.3, -0.16], footR: [-0.2, 0.3], footL: [0.3, -0.16] },
    ],
    live(p, s) {
      const top = p.body.map((v, i) => v + p.right[i])
      const loose = smoothstep(s, 0.3, 0.36) * (1 - smoothstep(s, 2.03, 2.09))
      if (!loose) return
      p.fly = loose
      const flat = smoothstep(s, 0.32, 0.56) * (1 - smoothstep(s, 1.94, 2.06))
      const up = 0.42 * Math.sin(wave(s, 0.3, 0.62) * PI) + 0.52 * Math.sin(wave(s, 1.84, 2.16) * PI)
      p.spot = [top[0], top[1] + lerp(0.44, 0.175, flat) + up, top[2] + 0.02]
      p.whirl = [flat * PI / 2, PI + 13 * PI * eases.out(wave(s, 0.32, 2.06)) + 0.05 * Math.sin(s * 23) * flat, 0]
    },
  },
  {
    id: 'skycatch', play: 2.0, duration: 2.6, top: 3.42,
    frames: [
      { at: 0 },
      { at: 0.3, body: [0, 1.34, 0], lean: [0.34, -0.3, 0], head: [-0.1, 0, 0], right: [-0.58, -0.5, 0.26], racket: [0.2, PI, -0.6], left: [0.5, -0.2, 0.3], footR: [-0.34, -0.05], footL: [0.32, 0.08] },
      { at: 0.5, ease: 'out', body: [0, 1.66, 0], lean: [-0.14, 0.1, 0], head: [-0.5, 0, 0], right: [-0.36, 0.72, 0.3], open: 0.8, palmR: [0, 0.6, 0.8], turn: 0 },
      { at: 0.78, right: [-0.3, -0.1, 0.36], left: [0.3, -0.1, 0.36], body: [0, 1.46, 0], lean: [0.06, 0, 0], head: [-0.1, 0, 0], turn: 0.6, footR: [-0.14, 0], footL: [0.14, 0] },
      { at: 1.26, ease: 'soft', turn: 2 * PI, body: [0, 1.5, 0] },
      { at: 1.46, body: [0, 1.62, 0], lean: [-0.12, 0.1, 0], head: [-0.55, 0, 0], right: [-0.4, 0.84, 0.16], racket: [0.06, PI + 0.2, 0.05], left: [0.44, -0.2, 0.2], footR: [-0.3, 0], footL: [0.3, 0.05] },
      { at: 1.64, ease: 'out', body: [0, 1.44, 0], lean: [0.05, 0.15, 0], head: [-0.2, 0, 0], right: [-0.42, 0.66, 0.2], open: 0 },
      { at: 2.0, ease: 'back', body: [0.02, 1.58, 0], lean: [-0.12, 0.28, -0.06], head: [-0.12, -0.04, 0.05], right: [-0.44, 0.86, 0.14], racket: [0.06, PI + 0.25, 0.14], left: [0.38, -0.46, 0], palmL: [-1, 0, 0], footR: [-0.36, 0], footL: [0.32, 0.06] },
    ],
    live(p, s) {
      p.fly = smoothstep(s, 0.45, 0.49) * (1 - smoothstep(s, 1.5, 1.54))
      if (!p.fly) return
      const t = wave(s, 0.46, 1.52)
      p.spot = [lerp(-0.36, -0.42, t), 2.8 + 3.1 * t * (1 - t) + 0.05 * t, lerp(0.3, 0.16, t)]
      p.whirl = [-6 * PI * t, PI + 0.2 * t, 0]
    },
  },
  {
    id: 'freeze', play: 2.5, duration: 3, top: 2.7,
    frames: [
      { at: 0 },
      { at: 0.24, body: [0, 1.3, 0.06], lean: [0.5, 0, 0], right: [-0.6, 0.1, 0.2], racket: [0.2, PI, -0.6], left: [0.4, -0.3, 0.5], palmL: [0, -1, 0], open: 1 },
      { at: 0.46, ease: 'in', body: [0.02, 0.9, 0.2], lean: [1.75, 0, 0.1], head: [1.2, 0, 0], left: [0.28, -0.8, 0.24], right: [-0.72, 0, 0.1], racket: [0.2, PI, -1.2], legR: [-0.2, 0.2, -0.95], legL: [0.22, -0.4, -0.75], airR: 1, airL: 0.3 },
      { at: 0.76, ease: 'out', body: [0.12, 0.99, 0.1], lean: [PI + 0.12, 0, 0.2], head: [PI - 0.5, 0, 0.1], left: [0.1, -0.88, 0.05], right: [-0.72, 0.16, 0.12], racket: [0.1, PI, -1.15], legR: [-0.72, 1.22, 0.22], legL: [0.5, 1.02, -0.38], airR: 1, airL: 1 },
      { at: 0.94, ease: 'back', body: [0.14, 0.97, 0.1], lean: [PI + 0.08, 0, 0.3], legR: [-0.94, 0.94, 0.14], legL: [0.24, 0.92, 0.5] },
      { at: 1.6, body: [0.14, 0.975, 0.1], lean: [PI + 0.08, 0, 0.27] },
      { at: 1.86, ease: 'in', body: [0.02, 0.86, 0.1], lean: [1.7, 0, 0.1], head: [1.1, 0, 0], left: [0.28, -0.74, 0.3], legR: [-0.24, -0.3, -0.62], legL: [0.24, -0.4, -0.5], racket: [0.2, PI, -1.2] },
      { at: 2.08, body: [0, 0.98, 0], lean: [0.5, 0, 0], head: [0.1, 0, 0], left: [0.4, -0.2, 0.4], right: [-0.7, 0.1, 0.24], airR: 0, airL: 0, footR: [-0.42, 0.12], footL: [0.42, 0.04], legR: [-0.42, -0.88, 0.12], legL: [0.42, -0.88, 0.04] },
      { at: 2.5, ease: 'back', body: [-0.04, 1.1, -0.03], lean: [0.22, 0.4, 0.08], head: [-0.04, -0.2, -0.14], right: [-0.7, 0.16, 0.34], racket: [0.1, PI, -0.5], left: [0.38, -0.36, 0.42], palmL: [0, -1, 0], open: 0.5, footR: [-0.46, -0.06], footL: [0.4, 0.26] },
    ],
    live(p, s) {
      const still = smoothstep(s, 0.9, 1) * (1 - smoothstep(s, 1.55, 1.65))
      p.body[0] += 0.012 * still * Math.sin(s * 11)
    },
  },
  {
    id: 'levitate', play: 1.7, duration: 3.2, top: 2.86,
    frames: [
      { at: 0 },
      { at: 0.32, body: [0, 1.52, 0], lean: [0.06, 0, 0], head: [0.05, -0.2, 0], right: [-0.6, -0.16, 0.36], racket: [0.1, PI, -0.4], left: [0.3, -0.2, 0.3], open: 0.5 },
      { at: 0.66, body: [0, 1.5, 0], lean: [0.1, 0, 0], head: [0.2, 0, 0], right: [-0.12, 0, 0.36], left: [0.12, 0, 0.36], palmR: [1, 0, 0], palmL: [-1, 0, 0], open: 0.9, footR: [-0.16, 0], footL: [0.16, 0] },
      { at: 0.8 },
      { at: 1.3, body: [0, 1.62, 0], lean: [-0.04, 0, 0], head: [0.12, 0, 0], right: [-0.5, -0.34, 0.42], left: [0.5, -0.34, 0.42], palmR: [0, 1, 0], palmL: [0, 1, 0], open: 0.7, legR: [0.2, -0.66, 0.36], legL: [-0.2, -0.6, 0.44], airR: 1, airL: 1 },
      { at: 1.7, body: [0, 1.66, 0], head: [0.04, 0, 0] },
    ],
    live(p, s) {
      p.fly = smoothstep(s, 0.32, 0.5)
      const up = smoothstep(s, 0.9, 1.7)
      p.body[1] += 0.05 * Math.sin(s * 2.1) * up
      // 傾いた軌道を回る。正面では腰の高さ、背中側では頭の高さを通り、顔を隠さない。
      const a = 1.2 + 3.1 * Math.max(0, s - 0.4)
      const r = lerp(0.78, 1.02, smoothstep(s, 0.4, 1.2))
      p.spot = [-Math.sin(a) * r, 1.62 - 0.46 * Math.cos(a) + 0.08 * up, Math.cos(a) * r]
      p.whirl = [0.25 * Math.cos(a), PI - a, 0.3 * Math.sin(s * 2.4)]
    },
  },
  {
    id: 'flash', play: 2.3, duration: 2.9, top: 2.72,
    frames: [
      { at: 0 },
      { at: 0.2, body: [0.16, 1.42, 0], lean: [0.2, 0.4, 0], right: [-0.3, -0.24, 0.64], racket: [0.5, PI - 0.25, -3.7], left: [0.42, -0.4, 0.1] },
      { at: 0.4, body: [0.34, 1.26, 0], lean: [0.42, 0.85, 0], head: [0.02, -0.2, 0], right: [0.12, -0.44, 0.56], racket: [1.15, PI - 0.5, 1 - 2 * PI], left: [0.34, -0.4, 0], palmL: [-1, 0, 0], open: 0.3, footR: [-0.02, 0.32], footL: [0.62, -0.26] },
      { at: 0.92, body: [0.36, 1.2, -0.02], lean: [0.48, 0.95, 0] },
      { at: 1.02, ease: 'out', body: [-0.5, 1.2, 0.2], lean: [0.34, -0.85, 0], head: [0.05, 0.1, 0], right: [-0.88, 0.02, 0.1], racket: [0.1, PI, -1.5], left: [0.6, -0.1, -0.3], open: 0.7, footR: [-0.98, 0.36], footL: [0.12, -0.12] },
      { at: 1.5, body: [-0.52, 1.18, 0.2], racket: [0.1, PI, -1.56] },
      { at: 1.8, body: [-0.3, 1.46, 0.08], lean: [0.02, 0.2, 0], head: [0.16, 0.1, 0], right: [-0.6, -0.36, 0.36], racket: [0.1, PI, -2.4], left: [0.42, -0.4, 0.1], footR: [-0.5, 0.14], footL: [0.02, -0.12] },
      { at: 2.02, body: [-0.24, 1.52, 0.04], right: [-0.36, -0.3, 0.6], racket: [0.5, PI - 0.3, -3.6], left: [0.4, -0.4, 0.04] },
      { at: 2.3, ease: 'out', body: [-0.2, 1.56, 0], lean: [-0.02, 0.62, 0], head: [0.2, -0.3, 0], right: [0.04, -0.44, 0.52], racket: [1.2, PI - 0.6, 0.9 - 2 * PI], left: [0.36, -0.42, 0], open: 0.2, footR: [-0.4, 0.12], footL: [0.08, -0.1] },
    ],
  },
  {
    id: 'thunder', play: 2.1, duration: 2.9, top: 2.95,
    frames: [
      { at: 0 },
      { at: 0.28, body: [0, 1.24, 0], lean: [0.5, 0, 0], head: [-0.1, 0, 0], right: [-0.66, -0.4, 0.06], racket: [0.2, PI, -1.9], left: [0.5, -0.46, -0.1], footR: [-0.3, 0], footL: [0.3, 0] },
      { at: 0.7, ease: 'out', body: [0, 1.62, 0], hop: 1.1, lean: [-0.3, -0.25, 0], head: [0.2, 0, 0], tuck: 0.75, right: [-0.46, 0.8, -0.04], racket: [0.6, PI, -0.15], left: [0.62, 0.3, 0.2], open: 0.8 },
      { at: 0.86, hop: 1.12 },
      { at: 1.05, ease: 'in', body: [-0.06, 0.86, 0.1], hop: 0, lean: [0.86, 0.1, 0], head: [0.6, 0, 0], tuck: 0, right: [-0.5, -0.5, 0.52], racket: [-1.35, PI, -0.3], left: [0.62, 0.34, -0.36], palmL: [0, 0, 1], footR: [-0.3, -0.5], footL: [0.32, 0.36] },
      { at: 1.62 },
      { at: 2.1, ease: 'out', body: [-0.03, 0.98, 0.04], lean: [0.3, 0.22, 0.04], head: [-0.16, -0.12, -0.04], right: [-0.52, -0.34, 0.44], racket: [-0.6, PI, -0.4], left: [0.34, -0.2, 0.44], palmL: [0, -1, 0], open: 0.35 },
    ],
  },
  {
    id: 'throne', play: 2.3, duration: 3.2, top: 2.85,
    frames: [
      { at: 0 },
      { at: 0.34, body: [0, 1.6, 0], lean: [-0.06, 0.1, 0], left: [0.44, 0.28, 0.34], palmL: [-0.6, 0, 0.8], open: 0.7, head: [0, 0.3, 0] },
      { at: 0.44, ease: 'out', left: [0.46, 0.22, 0.38], open: 0.05 },
      { at: 0.86, head: [0, 0, 0], left: [0.5, -0.2, 0.2], open: 0.3 },
      { at: 1.4, body: [0, 1.2, -0.12], lean: [0.06, 0, 0], head: [0.05, 0, 0], left: [0.44, -0.34, 0.3], palmL: [0, -1, 0], right: [-0.62, -0.28, 0.32], racket: [0.15, PI, -0.35], footR: [-0.2, 0.46], footL: [0.2, 0.44] },
      { at: 1.86, airL: 1, legL: [0.02, -0.36, 0.78] },
      { at: 2.3, ease: 'back', body: [0.03, 1.19, -0.14], lean: [-0.1, 0, -0.12], head: [0.03, -0.05, 0.2], left: [0.24, 0.12, 0.27], palmL: [-0.7, 0.4, -0.6], open: 0.05, right: [-0.62, -0.26, 0.36], racket: [0.3, PI + 0.15, -0.3], airL: 1, legL: [-0.1, -0.42, 0.72] },
    ],
  },
].map(emote => ({ ...emote, frames: chainFrames(emote.frames) }))

const byId = new Map(motions.map(emote => [emote.id, emote]))
export const findEmote = id => byId.get(id)

/** いつもの立ち姿。ラケットを下げ、片手を腰に当てる。 */
export function idlePose(s) {
  const breath = Math.sin(s * 1.7)
  const p = {
    ...base, body: [0.02, 1.585 + 0.007 * breath, 0], lean: [-0.03, 0.12, -0.03], head: [0.02 + 0.015 * breath, -0.08 + 0.05 * Math.sin(s * 0.6), 0.03],
    right: [-0.5, -0.58 + 0.007 * breath, 0.12], racket: [0.12, PI, -2.6], left: [0.3, -0.45, 0.1], palmL: [-1, 0, 0], open: 0.15,
    footR: [-0.22, 0.06], footL: [0.26, -0.03],
  }
  return { ...p, holdL: { palm: p.palmL }, holdR: { palm: p.palmR }, pivot: gripHeight }
}

/** 決め動作の、始まりから s 秒後の姿勢。 */
export function emotePose(id, s) {
  const { frames, live } = byId.get(id)
  const p = rounded(at => {
    const p = between(frames, Math.max(0, at))
    // 書き足す前に配列を写し、キーフレームを壊さない。
    for (const key in p) if (Array.isArray(p[key])) p[key] = [...p[key]]
    live?.(p, at)
    return p
  }, s)
  p.holdL = { palm: p.palmL }
  p.holdR = { palm: p.palmR }
  // ラケットの回転の中心は、柄ではなく打球面にある。
  p.pivot = gripHeight
  return p
}

const glow = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, side: T.DoubleSide }
// 明るい背景の上でも見えるよう、光の強さのぶんだけ後ろを隠す。
const lit = source => source.replace(/\}\s*$/, 'gl_FragColor.a = .75 * min(1., max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b))); }')
const flat = `varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const noise = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }`

/** 決め動作に重ねる光。parent は選手の立つ位置、tint は選手の色。使う分だけ初めて作る。 */
export function aura(parent, tint) {
  // 重ねると白く飛ぶので、選手の光の色より濃くしておく。
  const { h } = new T.Color(tint).getHSL({})
  const color = new T.Color().setHSL(h, 1, 0.42)
  const group = new T.Group()
  group.visible = false
  parent.add(group)
  const made = {}
  function sheet(geometry, fragment, more = {}) {
    const uniforms = { tint: { value: color }, s: { value: 0 }, level: { value: 1 }, ...more }
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      ...glow, uniforms, vertexShader: flat,
      fragmentShader: lit(`varying vec2 at; uniform vec3 tint; uniform float s, level; ${noise} ${fragment}`),
    }))
    mesh.renderOrder = 12
    unreflected(mesh)
    group.add(mesh)
    return mesh
  }
  const floor = size => new T.PlaneGeometry(size, size).rotateX(-PI / 2).translate(0, 0.012, 0)
  const parts = {
    // 床を走る衝撃波。power で割れ目の稲妻を足す。
    shock: () => sheet(floor(7), `uniform float power;
      void main() { vec2 p = (at - .5) * 7.; float r = length(p), a = atan(p.y, p.x);
        if (s < 0.) discard;
        float run = 3.3 * (1. - exp(-s * 3.2));
        float ring = smoothstep(.34, 0., abs(r - run)) * exp(-s * 3.) + .6 * smoothstep(.08, 0., abs(r - run * .72)) * exp(-s * 4.);
        float crack = pow(max(0., 1. - abs(cloud(vec2(a * 3.5, r * 1.6)) - .5) * 22.), 2.) * smoothstep(run, run - .8, r) * exp(-s * 2.1) * smoothstep(.1, .5, r);
        float base = exp(-r * r * 2.2) * exp(-s * 2.4);
        gl_FragColor = vec4((mix(tint, vec3(1.), .35) * (ring * 2.4 + base * 1.6) + mix(tint, vec3(1.), .6) * crack * 3. * power) * level * smoothstep(3.5, 2.6, r), 1.); }`, { power: { value: 1 } }),
    // 足元で回る輪。
    seal: () => sheet(floor(3), `
      void main() { vec2 p = (at - .5) * 3.; float r = length(p), a = atan(p.y, p.x);
        float thin = smoothstep(.016, 0., abs(r - 1.02)) + smoothstep(.010, 0., abs(r - .80)) + .7 * smoothstep(.008, 0., abs(r - 1.12));
        float dash = step(.35, fract((a + s * .7) * 3.8197)) * smoothstep(.022, .010, abs(r - .91));
        float tick = step(.86, fract((a - s * .35) * 9.549)) * smoothstep(.05, .035, abs(r - .72));
        gl_FragColor = vec4(mix(tint, vec3(1.), .2) * (thin + dash + tick + .22 * exp(-r * r * 2.5)) * level * 1.7, 1.); }`),
    // ラケットが切り裂いた跡。
    slash: () => {
      const mesh = sheet(new T.PlaneGeometry(3.5, 1.2), `
        void main() { if (s < 0.) discard; float x = at.x, y = (at.y - .5) * 1.2;
          float bow = .20 * (1. - pow(2. * x - 1., 2.)) - .08;
          float head = 1. - smoothstep(0., .09, s), wipe = smoothstep(1. - s / .08, 1. - s / .08 + .05, x);
          float width = .055 * sin(3.14159 * clamp(x, 0., 1.)) * exp(-s * 3.4) + .0025;
          float d = abs(y - bow), line = smoothstep(width, width * .2, d), halo = exp(-d * 16.) * .4;
          float streak = pow(cloud(vec2(x * 3., y * 60. + 9.)), 5.) * exp(-d * 9.) * 1.6;
          float fade = exp(-s * 3.1) * sin(3.14159 * x);
          gl_FragColor = vec4((vec3(1.) * line * 3.4 + tint * (halo + streak) * 2.6) * fade * wipe * level, 1.); }`)
      mesh.position.set(-0.05, 1.12, 0.72)
      mesh.rotation.z = -0.16
      return mesh
    },
    // 天から落ちる稲妻。
    bolt: () => {
      const mesh = sheet(new T.PlaneGeometry(2.2, 6).translate(0, 3, 0), `
        float path(float y, float k) { return (cloud(vec2(y * 3., k)) - .5) * .75 + (cloud(vec2(y * 11., k + 3.)) - .5) * .22 + (cloud(vec2(y * 37., k + 8.)) - .5) * .05; }
        void main() { if (s < 0. || s > .5) discard; float y = at.y * 6., x = (at.x - .5) * 2.2;
          float k = floor(s * 22.) * 7.3, root = min(1., y * .6);
          float d = abs(x - path(y, k) * root), e = abs(x - path(y * 1.3 + 20., k + 5.) * root * 1.4 - .10 * y * root * sin(k));
          float a = .016 / (d + .008) * smoothstep(.5, .1, d) + .06 * exp(-abs(x - (cloud(vec2(y * 3., k)) - .5) * .75 * root) * 7.), b = (.006 / (e + .008)) * smoothstep(.3, .05, e) * step(1.2, y) * smoothstep(4., 1.2, y);
          float flicker = .55 + .45 * step(.4, hash(vec2(k, 2.)));
          gl_FragColor = vec4((mix(tint, vec3(1.), .55) * (a + b) * 1.5) * exp(-s * 5.) * flicker * level * smoothstep(6., 4., y) * smoothstep(1.1, .7, abs(x)), 1.); }`)
      mesh.position.set(-0.3, 0, 0.55)
      return mesh
    },
    // 床から立ちのぼる光の粒。
    motes: () => {
      const count = 220, seed = new Float32Array(count * 4)
      for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
      geometry.setAttribute('seed', new T.BufferAttribute(seed, 4))
      const uniforms = { tint: { value: color }, s: { value: 0 }, level: { value: 1 }, burst: { value: 0 }, origin: { value: new T.Vector3() } }
      const mesh = new T.Points(geometry, new T.ShaderMaterial({
        ...glow, uniforms,
        vertexShader: `attribute vec4 seed; uniform float s, burst; uniform vec3 origin; varying float heat;
          void main() { float a = seed.x * 6.2832, t; vec3 p;
            if (burst > .5) { t = s; float v = 1.2 + 4.2 * seed.y; float up = 1.2 + 4.6 * seed.z;
              p = origin + vec3(cos(a) * v, up, sin(a) * v) * (1. - exp(-t * 2.4)) / 2.4 - vec3(0., 2.6 * t * t, 0.); heat = step(0., s) * step(.0, p.y) * smoothstep(.5 + .6 * seed.w, .1, t); }
            else { t = fract(s * (.24 + .3 * seed.y) + seed.z); float r = .35 + .85 * sqrt(seed.w);
              p = origin + vec3(cos(a + s * .5) * r, t * 2.1, sin(a + s * .5) * r); heat = sin(3.14159 * t); }
            vec4 view = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * view;
            gl_PointSize = heat * (burst > .5 ? 34. : 26.) * (.5 + seed.y) / -view.z; }`,
        fragmentShader: lit(`varying float heat; uniform vec3 tint; uniform float level;
          void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(tint, vec3(1.), .4) * smoothstep(1., 0., d) * (.4 + 3. * heat) * level * step(.01, heat), 1.); }`),
      }))
      mesh.frustumCulled = false
      unreflected(mesh)
      group.add(mesh)
      return mesh
    },
    // 光の玉座。輪郭と走査線で組み上がる。
    throne: () => {
      const seat = new T.Group()
      const uniforms = { tint: { value: color }, s: { value: 0 }, level: { value: 1 } }
      const material = new T.ShaderMaterial({
        ...glow, uniforms,
        vertexShader: 'varying vec3 p, n, v; void main() { vec4 q = modelViewMatrix * vec4(position, 1.); p = (modelMatrix * vec4(position, 1.)).xyz; n = normalMatrix * normal; v = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader: lit(`varying vec3 p, n, v; uniform vec3 tint; uniform float s, level;
          void main() { float rise = s * 2.6; if (p.y > rise) discard;
            float edge = pow(1. - abs(dot(normalize(n), normalize(v))), 1.6), scan = .75 + .25 * sin(p.y * 190. - s * 9.);
            float front = exp(-(rise - p.y) * 9.);
            gl_FragColor = vec4(mix(tint, vec3(1.), .12 + .5 * front) * (.10 + .34 * edge + 1.7 * front) * scan * level, 1.); }`),
      })
      const lineMaterial = new T.ShaderMaterial({
        ...glow, uniforms,
        vertexShader: 'varying float y; void main() { y = (modelMatrix * vec4(position, 1.)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: lit('varying float y; uniform vec3 tint; uniform float s, level; void main() { if (y > s * 2.6) discard; gl_FragColor = vec4(mix(tint, vec3(1.), .45) * 1.9 * level, 1.); }'),
      })
      const outline = points => new T.Shape(points.map(q => new T.Vector2(...q)))
      const slab = (points, thick, place) => {
        const geometry = new T.ExtrudeGeometry(outline(points), { depth: thick, bevelEnabled: false })
        place(geometry)
        const mesh = new T.Mesh(geometry, material)
        const edges = new T.LineSegments(new T.EdgesGeometry(geometry, 20), lineMaterial)
        mesh.renderOrder = edges.renderOrder = 12
        unreflected(mesh, edges)
        seat.add(mesh, edges)
      }
      // 背もたれは三つの峰を持つ盾の形。
      slab([[-0.44, 0.1], [-0.5, 1.7], [-0.34, 1.98], [-0.2, 1.86], [0, 2.3], [0.2, 1.86], [0.34, 1.98], [0.5, 1.7], [0.44, 0.1]], 0.07, g => g.rotateX(-0.08).translate(0, 0, -0.46))
      slab([[-0.27, 0.2], [-0.33, 1.56], [0, 1.86], [0.33, 1.56], [0.27, 0.2]], 0.02, g => g.rotateX(-0.08).translate(0, 0, -0.37))
      slab([[-0.42, 0], [-0.42, 0.5], [0.42, 0.5], [0.42, 0]], 0.62, g => g.translate(0, 0.012, -0.42))
      for (const side of [-1, 1]) slab([[-0.42, 0], [-0.42, 0.84], [0.2, 0.84], [0.32, 0.74], [0.24, 0]], 0.1, g => g.rotateY(-PI / 2).translate(side * 0.53 + 0.05, 0.012, 0))
      slab([[-0.86, -0.7], [-0.86, 0.44], [-0.56, 0.74], [0.56, 0.74], [0.86, 0.44], [0.86, -0.7]], 0.05, g => g.rotateX(-PI / 2).rotateY(PI).translate(0, 0.006, 0))
      group.add(seat)
      seat.material = { uniforms }
      return seat
    },
  }
  function show(name, s, level = 1, more = {}) {
    const mesh = made[name] ??= parts[name]()
    mesh.visible = level > 0.004
    const { uniforms } = mesh.material
    uniforms.s.value = s
    uniforms.level.value = level
    for (const key in more) {
      if (uniforms[key].value?.isVector3) uniforms[key].value.set(...more[key])
      else uniforms[key].value = more[key]
    }
  }
  // 動きに合わせて、どの光をいつ出すか。
  const scores = {
    shuffle(s, w) { if (s > 2.18) show('shock', s - 2.18, 0.5 * w, { power: 0 }) },
    spin(s, w) {
      const on = smoothstep(s, 0.45, 0.8) * (1 - smoothstep(s, 1.9, 2.05))
      if (on) show('seal', s * 6, 0.55 * on * w)
      if (s > 2.24) show('motes', s - 2.24, 0.9 * w, { burst: 1, origin: [-0.15, 1.7, 1.1] })
    },
    skycatch(s, w) { if (s > 1.52) show('motes', s - 1.52, w, { burst: 1, origin: [-0.42, 2.7, 0.16] }) },
    freeze(s, w) {
      const on = smoothstep(s, 0.5, 0.8) * (1 - smoothstep(s, 1.7, 2))
      if (on) show('seal', s * 2, on * w)
      if (s > 0.46) show('shock', s - 0.46, 0.45 * w, { power: 0 })
    },
    levitate(s, w) {
      const on = smoothstep(s, 0.4, 1.3) * w
      show('seal', s, 0.9 * on)
      show('motes', s, 0.8 * on, { burst: 0, origin: [0, 0.05, 0] })
    },
    flash(s, w) {
      if (s > 0.96) show('slash', s - 0.96, w)
      const on = smoothstep(s, 0.1, 0.5) * (1 - smoothstep(s, 0.93, 0.97))
      if (on) show('motes', s, 0.7 * on * w, { burst: 0, origin: [0.3, 0.02, 0] })
      if (s > 2.2) show('shock', s - 2.2, 0.5 * w, { power: 0 })
    },
    thunder(s, w) {
      if (s <= 1.02) return
      show('bolt', s - 1.02, w)
      show('shock', s - 1.03, w, { power: 1 })
      show('motes', s - 1.03, w, { burst: 1, origin: [-0.3, 0.05, 0.55] })
    },
    throne(s, w) {
      if (s > 0.42) show('throne', s - 0.42, w)
      if (s > 0.42) show('shock', s - 0.42, 0.4 * w, { power: 0 })
      if (s > 1.2) show('seal', s * 0.4, 0.5 * smoothstep(s, 1.2, 1.8) * w)
    },
  }
  /** 毎コマ呼ぶ。id を省くと消す。x は選手の立つ横の位置。 */
  return (id, s = 0, weight = 1) => {
    for (const mesh of Object.values(made)) mesh.visible = false
    const play = weight > 0.01 && scores[id]
    group.visible = !!play
    if (play) play(s, weight)
    return group
  }
}
