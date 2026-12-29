// 一人称の視点。選手の頭の動きをそのまま使うと酔うので、立ち位置だけを借りて、高さと傾きは変えない。
// 目の高さは全員同じにして、アバターで台の見え方に差をつけない。
export const eyeHeight = 2.12
const back = 0.5, rest = -13
// サーブでは、高く上がるトスが見えるよう少し引いて画角を広げ、上げている間は一度だけ見上げる。
const service = { back: 1.1, field: 72, pitch: 12 }
const degrees = Math.PI / 180
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const mix = (a, b, t) => a + (b - a) * t
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt)

/** 縦の画角（度）。細い画面では、台の幅が入るまで広げる。 */
export function eyeField(aspect) {
  return clamp(2 * Math.atan(Math.tan(33 * degrees) / aspect) / degrees, 60, 78)
}

/** 選手1人ぶんの目。座標は、自分が手前（+Z）に立つ向きで受け取る。 */
export function eyes() {
  let x, z, pitch, yaw, field
  return {
    reset() { x = undefined },
    /** foot は立ち位置、ball は球。chasing は、球がまだ自分の番で飛んでいる間、serving は自分のサーブを構えてから打つまで、tossing はそのうち球が手を離れている間、
     * over は得点が決まった後。 */
    step(dt, foot, ball, { chasing, serving, tossing, over }, aspect) {
      // 手元を過ぎた球も打てるので、一緒に下がって視界に残す。
      const goalX = foot.x * 0.85
      const goalZ = Math.max(foot.z + (serving ? service.back : back), chasing ? Math.min(4.9, ball.z + 1.15) : 0)
      const fresh = x === undefined
      x = fresh ? goalX : damp(x, goalX, 9, dt)
      z = fresh ? goalZ : damp(z, goalZ, goalZ > z ? 15 : 4, dt)
      // ふだんは相手のコートを見たまま動かさず、球が視界の端へ寄った分だけ追う。
      const ahead = Math.max(0.35, z - ball.z)
      const goalField = Math.max(eyeField(aspect), serving ? service.field : 0)
      field = fresh ? goalField : damp(field, goalField, 6, dt)
      const half = field / 2
      const wide = Math.atan(Math.tan(half * degrees) * aspect) / degrees
      // 通り過ぎた球や、決着のついた球は追わない。
      const heed = over ? 0 : clamp((z - ball.z - 0.5) / 0.5, 0, 1)
      const rise = Math.atan2(ball.y - eyeHeight, ahead) / degrees, side = Math.atan2(x - ball.x, ahead) / degrees
      const restYaw = Math.atan2(x * 0.7, z + 1) / degrees
      const goalPitch = tossing ? service.pitch : mix(rest, clamp(clamp(rest, rise - half * 0.7, rise + half * 0.66), -32, 20), heed)
      const goalYaw = mix(restYaw, clamp(clamp(restYaw, side - wide * 0.6, side + wide * 0.6), -28, 28), heed)
      pitch = fresh ? goalPitch : damp(pitch, goalPitch, tossing ? 8 : 10, dt)
      yaw = fresh ? goalYaw : damp(yaw, goalYaw, 9, dt)
      return { x, y: eyeHeight, z, pitch: pitch * degrees, yaw: yaw * degrees, field }
    },
  }
}
