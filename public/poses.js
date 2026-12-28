import * as T from './three.module.js'
import { gripHeight } from './equipment.js'
import { between, chainFrames, rounded } from './emotes.js'

// アバターを選ぶ画面で見せる、それぞれの決めポーズ。値の意味は emotes.js のキーフレームと同じ。
const { smoothstep } = T.MathUtils
const PI = Math.PI

/** hold は決めた姿勢、windup はその直前のため。live は決めたあとの小さな動きで、t は経った秒、on は0から1へ立ち上がる。 */
const signatures = {
  // 片手を腰に当て、ラケットを高く掲げる。
  robot: {
    windup: { body: [0, 1.46, 0], lean: [0.16, 0.2, 0], head: [0.1, 0, 0], right: [-0.62, -0.3, 0.34], racket: [0.1, PI, -1.2], left: [0.5, -0.4, 0.1] },
    hold: { body: [0.04, 1.58, 0], lean: [-0.08, 0.2, -0.08], head: [-0.1, -0.12, 0.14], right: [-0.6, 0.5, 0.26], racket: [0.05, PI + 0.15, -0.4], left: [0.35, -0.38, 0], palmL: [-1, 0, 0], open: 0.1, footR: [-0.32, 0.04], footL: [0.3, 0.1] },
    live(p, t, on) {
      p.right[1] += 0.03 * on * Math.sin(t * 2.6)
      p.racket[2] += 0.1 * on * Math.sin(t * 2.6 - 0.5)
      p.head[2] += 0.05 * on * Math.sin(t * 1.3)
    },
  },
  // 足を開いてラケットを横へ突き出し、胸の前で拳を握る。
  ace: {
    windup: { body: [0.06, 1.42, 0], lean: [0.2, 0.5, 0], right: [-0.4, -0.3, 0.44], racket: [0.2, PI, -1.5], left: [0.4, -0.3, 0.3] },
    hold: { body: [0.03, 1.46, 0], lean: [0.02, 0.46, 0.06], head: [0.04, -0.4, -0.04], right: [-0.74, 0.14, 0.38], racket: [-0.1, PI + 0.2, -0.95], left: [0.26, -0.06, 0.42], palmL: [-0.5, 0, -1], open: 0, footR: [-0.44, 0.16], footL: [0.42, -0.14] },
    live(p, t, on) {
      const beat = Math.max(0, Math.sin(t * 2.4)) ** 3
      p.left[1] += 0.05 * on * beat
      p.body[1] -= 0.012 * on * beat
    },
  },
  // 片足で立ち、両腕を鶴のように広げる。
  panda: {
    windup: { body: [0, 1.4, 0], lean: [0.2, 0, 0], right: [-0.6, -0.3, 0.3], racket: [0.1, PI, -1.3], left: [0.55, -0.3, 0.3] },
    hold: { body: [0.1, 1.58, 0], lean: [0.02, 0.1, 0.08], head: [0, -0.06, -0.12], right: [-0.7, 0.44, 0.14], racket: [0.1, PI, -0.5], left: [0.72, 0.26, 0.2], palmL: [0.2, -1, 0.4], open: 0.8, footR: [-0.14, 0.1], footL: [0.12, 0], airR: 1, legR: [-0.52, -0.56, 0.24] },
    live(p, t, on) {
      const sway = on * Math.sin(t * 1.9)
      p.lean[2] += 0.05 * sway
      p.right[1] += 0.06 * sway
      p.left[1] -= 0.06 * sway
      p.legR[1] += 0.03 * on * Math.sin(t * 3.8)
    },
  },
  // 無重力に身を任せて浮き、手を差し伸べる。
  comet: {
    windup: { body: [0, 1.38, 0], lean: [0.2, 0, 0], right: [-0.6, -0.4, 0.2], left: [0.55, -0.4, 0.2] },
    hold: { body: [0, 1.62, 0], hop: 0.3, lean: [0.1, 0.3, -0.2], head: [-0.06, -0.24, 0.08], right: [-0.78, 0.1, 0.16], racket: [0.1, PI, -0.95], left: [0.74, 0.3, 0.3], palmL: [0.2, -0.2, 1], open: 0.8, airR: 1, airL: 1, legR: [-0.38, -1.28, -0.36], legL: [0.42, -1.18, 0.36], toes: [0.7, 0.12] },
    live(p, t, on) {
      p.hop += 0.06 * on * Math.sin(t * 1.3)
      p.lean[2] += 0.07 * on * Math.sin(t * 0.8)
      p.lean[0] += 0.04 * on * Math.sin(t * 1.1 + 1)
      p.legR[2] += 0.07 * on * Math.sin(t * 1.3 + 0.8)
      p.legL[1] += 0.05 * on * Math.sin(t * 1.3 + 2)
      p.left[1] += 0.05 * on * Math.sin(t * 1.3 - 0.8)
    },
  },
  // 腰を片側へ入れ、ラケットを肩に担いで指を差す。
  neon: {
    windup: { body: [0.1, 1.44, 0], lean: [0.12, -0.3, 0.1], right: [-0.6, -0.2, 0.34], racket: [0.1, PI, -1], left: [0.4, -0.3, 0.3] },
    hold: { body: [-0.08, 1.53, 0], lean: [-0.06, 0.34, 0.14], head: [0.04, -0.3, -0.2], right: [-0.44, 0.1, 0.34], racket: [0.75, PI + 0.3, -0.75], left: [0.66, 0.5, 0.2], palmL: [0, 0, 1], open: 0.6, footR: [-0.2, 0], footL: [0.44, 0.2] },
    live(p, t, on) {
      const beat = Math.abs(Math.sin(t * 3.4))
      p.body[1] -= 0.03 * on * beat
      p.body[0] += 0.02 * on * Math.sin(t * 3.4)
      p.head[2] += 0.07 * on * Math.sin(t * 3.4)
      p.left[1] += 0.03 * on * beat
    },
  },
  // 舞の途中のように身をひねり、扇に見立てたラケットを横へ流す。
  kitsune: {
    windup: { body: [0, 1.5, 0], lean: [0.1, 0.3, 0], right: [-0.6, -0.4, 0.3], racket: [0.1, PI, -1.9], left: [0.55, -0.1, 0.4]},
    hold: { body: [0.04, 1.54, 0], lean: [-0.06, -0.34, -0.12], head: [0.06, 0.22, 0.16], right: [-0.74, 0, 0.34], racket: [0.1, PI, -1.3], left: [0.4, 0.76, 0.14], palmL: [-0.6, -0.8, 0.2], open: 0.75, footR: [-0.12, -0.16], footL: [0.16, 0.22] },
    live(p, t, on) {
      p.racket[2] += 0.16 * on * Math.sin(t * 1.5)
      p.right[1] += 0.035 * on * Math.sin(t * 1.5 - 0.6)
      p.lean[1] += 0.05 * on * Math.sin(t * 0.75)
      p.left[0] += 0.03 * on * Math.sin(t * 1.5 + 1)
    },
  },
  // ラケットを杖のように突き、足を交差させて帽子のつばに手をやる。
  clock: {
    windup: { body: [0, 1.56, 0], lean: [0.12, 0.1, 0], right: [-0.62, -0.5, 0.26], racket: [0, PI, -2.7], left: [0.5, -0.1, 0.3] },
    hold: { body: [0.02, 1.58, 0], lean: [-0.04, 0.2, -0.05], head: [0.08, -0.12, 0.12], right: [-0.5, -0.7, 0.2], racket: [0, PI, -3.05], left: [0.33, 0.56, 0.24], palmL: [-0.8, -0.5, 0], open: 0.25, footR: [-0.02, 0.02], footL: [0.16, 0.2] },
    live(p, t, on) {
      // 秒針のように、1秒ごとに頭を小さく傾ける。
      const tick = Math.floor(t) + smoothstep(t % 1, 0, 0.12)
      p.head[2] += 0.045 * on * Math.sin(tick * PI / 2)
      p.left[1] += 0.012 * on * Math.sin(t * 1.6)
    },
  },
  // 腰を落とし、両腕を張って威圧する。
  magma: {
    windup: { body: [0, 1.58, -0.04], lean: [-0.2, 0, 0], head: [-0.2, 0, 0], right: [-0.72, 0.1, 0.1], racket: [0.1, PI, -1.2], left: [0.72, 0.1, 0.1] },
    hold: { body: [0, 1.36, 0.04], lean: [0.3, 0.1, 0], head: [-0.06, -0.06, 0], right: [-0.52, -0.2, 0.44], racket: [0.15, PI, -0.42], left: [0.66, -0.2, 0.42], palmL: [-1, 0, -0.4], open: 0.1, footR: [-0.5, 0], footL: [0.5, 0.06] },
    live(p, t, on) {
      const heave = on * Math.sin(t * 2)
      p.body[1] += 0.022 * heave
      p.lean[0] -= 0.05 * heave
      p.right[0] -= 0.03 * heave
      p.left[0] += 0.03 * heave
    },
  },
  // 腰を落とし、左腰のラケットを刀のように抜く寸前で止まる。
  jinrai: {
    windup: { body: [0.06, 1.4, 0], lean: [0.2, 0.4, 0], right: [-0.3, -0.26, 0.64], racket: [0.5, PI - 0.25, -3.7], left: [0.42, -0.4, 0.1]},
    hold: { body: [0.04, 1.26, 0], lean: [0.34, 0.72, 0], head: [0.02, -0.44, 0], right: [0.12, -0.44, 0.56], racket: [1.05, PI - 0.5, 1 - 2 * PI], left: [0.34, -0.4, 0], palmL: [-1, 0, 0], open: 0.3, footR: [-0.34, 0.32], footL: [0.4, -0.26] },
    live(p, t, on) {
      // 息を詰め、抜く寸前の力をためる。
      p.body[1] += 0.012 * on * Math.sin(t * 1.4)
      p.lean[1] += 0.035 * on * Math.sin(t * 0.9)
      p.head[1] -= 0.035 * on * Math.sin(t * 0.9)
    },
  },
  // 剣を立てる騎士のように、正面へ突いた柄に両手を重ねる。
  hyoka: {
    windup: { body: [0, 1.6, 0], lean: [-0.08, 0, 0], head: [-0.12, 0, 0], right: [-0.4, -0.36, 0.56], racket: [0, PI, -2.9], left: [0.4, -0.3, 0.4] },
    hold: { body: [0, 1.56, -0.04], lean: [0.06, 0, 0], head: [0.06, 0, 0], right: [-0.05, -0.66, 0.44], racket: [0.05, PI, -PI], left: [0.07, -0.6, 0.45], palmL: [-0.7, -0.7, 0], open: 0.15, footR: [-0.34, 0], footL: [0.34, 0] },
    live(p, t, on) {
      p.head[1] += 0.12 * on * Math.sin(t * 0.7)
      p.lean[0] -= 0.012 * on * Math.sin(t * 1.5)
    },
  },
  // 深く踏み込み、爪を前へ出してラケットを背の側へ振りかぶる。
  ryuga: {
    windup: { body: [-0.1, 1.42, -0.06], lean: [0.1, -0.2, 0], right: [-0.6, -0.1, 0.3], racket: [0.1, PI, -1.2], left: [0.4, -0.2, 0.4] },
    hold: { body: [0.06, 1.22, 0.06], lean: [0.28, -0.5, 0.1], head: [-0.06, 0.36, 0], right: [-0.72, 0.42, -0.06], racket: [0.3, PI - 0.2, -0.8], left: [0.5, 0.1, 0.62], palmL: [0, -0.4, 1], open: 0.55, footR: [-0.6, -0.2], footL: [0.44, 0.34] },
    live(p, t, on) {
      const breath = on * Math.sin(t * 1.7)
      p.body[1] += 0.016 * breath
      p.left[1] += 0.03 * on * Math.sin(t * 1.7 - 0.6)
      p.open += 0.2 * breath
      p.right[1] += 0.02 * breath
    },
  },
}
const landed = 0.62
const byId = Object.fromEntries(Object.entries(signatures).map(([id, { windup, hold, live }]) =>
  [id, { live, frames: chainFrames([{ at: 0 }, { at: 0.2, ...windup }, { at: landed, ease: 'back', ...hold }]) }]))

/** 動きを減らす設定のときに見せる、決まった瞬間。 */
export const settled = landed + 0.1

/** アバターを選んでから s 秒後の、そのアバターの決めポーズ。 */
export function signaturePose(id, s) {
  const { frames, live } = byId[id]
  const p = rounded(at => {
    const p = between(frames, Math.max(0, at))
    // 書き足す前に配列を写し、キーフレームを壊さない。
    for (const key in p) if (Array.isArray(p[key])) p[key] = [...p[key]]
    const t = at - landed, on = smoothstep(t, 0.1, 1.2)
    p.body[1] += 0.006 * on * Math.sin(t * 1.7)
    live(p, t, on)
    return p
  }, s)
  return { ...p, holdL: { palm: p.palmL }, holdR: { palm: p.palmR }, pivot: gripHeight }
}
