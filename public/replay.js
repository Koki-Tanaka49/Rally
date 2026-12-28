// 決着の1球のスローリプレイ。試合中の姿勢を数秒分覚え、2つのカメラで見せ直す。
// 時刻はどれも試合の時計（ミリ秒）で、描画には依存しない。

const clamp = (v, low, high) => Math.max(low, Math.min(high, v))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const stride = 10, frames = 320
// 画面の更新が速い端末でも、同じ長さを覚えられる間隔。
const spacing = 11
/** 渡した物とその子の位置・向き・大きさを、直近の約3.5秒分だけ上書きしながら覚える。 */
export function recorder() {
  let nodes = [], poses = new Float32Array(0), count = 0
  const times = new Float64Array(frames), balls = new Float64Array(frames * 3)
  const slot = i => i % frames
  const oldest = () => Math.max(0, count - frames)
  function watch(roots) {
    nodes = []
    for (const root of roots) root.traverse(node => nodes.push(node))
    const size = nodes.length * stride * frames
    if (poses.length < size) poses = new Float32Array(size)
    count = 0
  }
  function record(now, ball) {
    if (count && now - times[slot(count - 1)] < spacing) return
    const i = slot(count++)
    times[i] = now
    ball.toArray(balls, i * 3)
    let at = i * nodes.length * stride
    for (const { position, quaternion, scale } of nodes) {
      position.toArray(poses, at)
      quaternion.toArray(poses, at + 3)
      scale.toArray(poses, at + 7)
      at += stride
    }
  }
  /** 時刻をはさむ2コマと、その間の割合。 */
  function find(now) {
    let b = count - 1
    while (b > oldest() && times[slot(b - 1)] > now) b--
    const a = Math.max(oldest(), b - 1)
    const from = times[slot(a)], to = times[slot(b)]
    return [slot(a), slot(b), to > from ? clamp((now - from) / (to - from), 0, 1) : 1]
  }
  /** 覚えた姿勢を物に戻す。コマの間は補間する。 */
  function pose(now) {
    const [a, b, t] = find(now)
    let p = a * nodes.length * stride, q = b * nodes.length * stride
    const mix = i => lerp(poses[p + i], poses[q + i], t)
    for (const { position, quaternion, scale } of nodes) {
      position.set(mix(0), mix(1), mix(2))
      // 同じ向きを表す符号違いの組では、近い側へ回す。
      let dot = 0
      for (let i = 3; i < 7; i++) dot += poses[p + i] * poses[q + i]
      const turn = i => lerp(poses[p + i], dot < 0 ? -poses[q + i] : poses[q + i], t)
      quaternion.set(turn(3), turn(4), turn(5), turn(6)).normalize()
      scale.set(mix(7), mix(8), mix(9))
      p += stride
      q += stride
    }
  }
  /** 打つ前の球。打点までの最後の隙間は、打点へまっすぐつなぐ。 */
  function ball(now, hit, contact) {
    let [a, b, t] = find(now)
    const point = i => ({ x: balls[i * 3], y: balls[i * 3 + 1], z: balls[i * 3 + 2] })
    const from = point(a)
    let to = point(b)
    if (times[b] > hit) {
      to = contact
      t = clamp((now - times[a]) / Math.max(1, hit - times[a]), 0, 1)
    }
    return { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t), z: lerp(from.z, to.z, t) }
  }
  return {
    watch, record, pose, ball,
    get start() { return count ? times[slot(oldest())] : Infinity },
    get end() { return count ? times[slot(count - 1)] : -Infinity },
  }
}

const lead = 400, tail = 380, longest = 2100
/** 打球の前後を最も遅くし、球が飛ぶ間は少し速める進み方。長い滞空でも全体を約5秒に収める。 */
export function timeline({ start, end, hit, point }) {
  const from = Math.max(start, hit - lead), to = Math.max(hit + 120, Math.min(end, point + tail))
  const flying = clamp((to - hit) / longest, 0.4, 1)
  function speed(t) {
    if (t < hit) return lerp(0.55, 0.055, smoothstep(t, hit - 230, hit - 15))
    return lerp(0.055, flying, smoothstep(t, hit + 12, hit + 110))
  }
  const step = 5, marks = [from]
  let t = from
  while (t < to) marks.push(t = Math.min(to, t + step * speed(t)))
  const at = ms => {
    const i = clamp(ms / step, 0, marks.length - 1), low = Math.floor(i)
    return lerp(marks[low], marks[Math.min(low + 1, marks.length - 1)], i - low)
  }
  // 打点を越える最初の目盛りを、画面と音の合図にそろえる。
  const when = time => step * Math.max(0, marks.findIndex(mark => mark >= time))
  return { at, when, from, to, duration: step * (marks.length - 1), hitAt: when(hit), cutAt: when(hit + 34) }
}

/**
 * カメラの位置・注視点・画角。どちらのカットでも背景の正面（−Z）を向く。
 * 1つ目は打った人の正面、2つ目は打った人の側から球と相手を追う。座標はその向きに回した後の値。
 */
export function shot(front, { ms, cut, hit, duration, contact, ball, hitter, receiver, fault }) {
  if (front) {
    const push = smoothstep(ms, 0, hit), kick = ms > hit ? Math.exp(-(ms - hit) / 110) : 0
    const side = contact.x > hitter.x ? -1 : 1
    const x = lerp(hitter.x, contact.x, 0.55)
    // ネットが手前にかぶらないよう、打った人の側のコートから見る。前で打つほど画角を広げる。
    const z = Math.min(-0.22, contact.z + 2.25), near = clamp((2.25 - (z - contact.z)) / 1.2, 0, 1)
    return {
      eye: [x + side * 0.75, lerp(1.62, 1.38, push), lerp(Math.min(-0.16, z + 0.8), z, push) - 0.12 * kick],
      aim: [x, lerp(1.42, clamp(contact.y, 1.3, 1.7), push), contact.z - 0.35],
      fov: lerp(41, 36, push) + 10 * near - 3 * kick, shake: kick,
    }
  }
  const t = clamp((ms - cut) / (duration - cut), 0, 1), glide = t * (2 - t)
  const side = receiver.x > contact.x ? -1 : 1
  // ネットを越えない球は、ラケットの横まで下がって斜めから映す。
  if (fault && fault !== 'OUT!') return {
    eye: [contact.x + side * lerp(1.25, 1.05, glide), lerp(1.85, 1.65, glide), 2.1],
    aim: [lerp(contact.x, ball.x, 0.8), 1.2, 0], fov: lerp(44, 36, glide), shake: 0,
  }
  // ミスの球は、落ちる所がわかるように球を追い続ける。
  const focus = fault ? 0.2 : lerp(0.35, 0.86, glide)
  return {
    // 振り抜くラケットより前に出て、横を抜けた球を追う。
    eye: [fault ? lerp(contact.x, ball.x, 0.65) : lerp(contact.x, receiver.x, 0.3) + side * lerp(0.6, 0.45, glide), lerp(1.95, 1.7, glide), lerp(clamp(contact.z - 0.45, 0.8, 2.3), 0.62, glide)],
    aim: [lerp(ball.x, receiver.x, focus), lerp(clamp(ball.y, 1, 2.3), 1.25, focus), lerp(Math.min(ball.z, 0), receiver.z, focus)],
    fov: lerp(42, fault ? 38 : 27, glide), shake: 0,
  }
}
