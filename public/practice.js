import {
  flight, isCut, perfectTimeMs, perfectWindowMs, reverseSwing, smashLeadMs, strongDrive, toss,
} from './physics.js'

// 毎回同じ球を出す。x は右利きから見た着球の左右で、左利きでは反転する。
// how と tip は [原文, ...値] の形で、画面側が今の言語にする。
export const lessons = {
  fore: { name: 'フォア', face: 'front', x: 0.85, duration: 0.84 },
  back: { name: 'バック', face: 'back', x: -0.85, duration: 0.84 },
  smash: { name: 'スマッシュ|練習', x: 0.45, duration: 0.76, how: ['輪が球に重なる瞬間に、横へ振る'], done: 'スマッシュ成功！' },
  lob: { name: '浮き球', lob: true, how: ['白い輪が出ている間に、横へ強打する'], done: 'スマッシュ成功！' },
  cut: { name: 'カット', x: 0.45, duration: 0.84, how: ['上から下へ、切るように振る'], done: 'ナイスカット！' },
  curve: { name: 'カーブ', x: 0.3, duration: 0.84, how: ['打つ直前に手首をひねりながら、横へ振る'], done: 'ナイスカーブ！' },
}

const across = direction => [direction < 0 ? '右から左へ' : '左から右へ']

/** 選んだ打ち方の一言説明。 */
export function howTo({ face, how }, left) {
  if (!face) return how
  const direction = (face === 'front' ? -1 : 1) * (left ? -1 : 1)
  return [face === 'front' ? '画面を相手に向け、{0}振る' : '画面を自分に向け、{0}振る', across(direction)]
}

/** 相手がトスした球から、練習用の1球を作る。通常の球は drive、浮き球は trajectory で返す。 */
export function lessonBall({ lob, x, duration }, left) {
  if (!lob) return { drive: { x: left ? -x : x, duration } }
  return { trajectory: flight({ x: 0, y: toss.height(1), z: toss.z }, 0, {
    power: 0.5, direction: left ? -1 : 1, aim: 0.5, brush: 0, lift: 0, sideTilt: 0, twist: 0,
  }, 0, 'lob') }
}

// 試合で白い輪が示す時刻と同じ基準で測る。
function timingOf(at, { bounce, hand, second, smashAt }) {
  const center = perfectTimeMs(bounce, hand, second)
  const [open, close] = smashAt === undefined ? [center - perfectWindowMs, center + perfectWindowMs]
    : [bounce * 1000 - smashLeadMs, second * 1000]
  const over = at < open ? at - open : at > close ? at - close : 0
  const slight = Math.abs(over) <= 80
  const word = !over ? 'ぴったり' : over < 0 ? (slight ? '少し早い' : '早い') : (slight ? '少し遅い' : '遅い')
  // 目盛りの中央2割を「ぴったり」の範囲にし、外は250ミリ秒で端に届く。
  const place = over ? Math.sign(over) * (0.2 + 0.8 * Math.min(1, Math.abs(over) / 250))
    : 0.2 * (2 * (at - open) / (close - open) - 1)
  return { over, slight, word, place }
}

const wait = lesson => [lesson.lob ? '白い輪が出てから振ろう' : '輪が球に重なるまで待とう']
const timingTip = (lesson, over) => over < 0 ? wait(lesson) : ['もう少し早めに振ろう']
const minSpin = 0.25

function drill(name, lesson, shot, path, incoming, { over, slight }) {
  const cut = isCut(shot, incoming)
  const flat = Math.abs(shot.brush) < 0.6 && !cut
  if (name === 'cut') return cut ? { good: true } : { tip: ['上から下へ振ろう'] }
  if (name === 'curve') {
    if (Math.abs(path.spin) >= minSpin) return { good: true }
    return { tip: [Math.abs(shot.twist) < 0.3 ? '打つ直前に手首をひねろう' : '面を少し伏せて、強めに振ろう'] }
  }
  if (lesson.face) {
    if (shot.face !== lesson.face) return { tip: [lesson.face === 'front' ? '画面を相手に向けて打とう' : '画面を自分に向けて打とう'] }
    if (!flat) return { tip: ['真横に振ろう'] }
    return { good: slight, tip: over ? timingTip(lesson, over) : undefined }
  }
  if (path.isSmash) return { good: true }
  if (!flat) return { tip: ['真横に振ろう'] }
  if (reverseSwing(shot)) return { tip: ['{0}振ろう', across(-shot.direction)] }
  if (!strongDrive(shot)) return { tip: ['もう少し強く振ろう'] }
  return { tip: timingTip(lesson, over) }
}

/** 打った1球を評価する。at は球が出てから振りを受け取るまでのミリ秒。 */
export function judge(name, { shot, at, incoming, path }) {
  const lesson = lessons[name]
  const timing = timingOf(at, incoming)
  const { word, place } = timing
  // 入らなかった球の理由は、落ちた時に伝える。
  if (path.result !== 'イン') return { word, place, good: false }
  const { good = false, tip } = drill(name, lesson, shot, path, incoming, timing)
  return { word, place, good, perfect: good && !timing.over, tip: tip ?? [lesson.done ?? 'ナイスショット！'] }
}

/** 台に入らなかった球の理由と、次に試すこと。 */
export function fault(result) {
  if (result === 'アウト') return { word: 'アウト', tip: ['面を相手の正面へ向けよう'] }
  return { word: result === 'ネット' ? 'ネット' : '届かない', tip: ['面を少し上へ向けよう'] }
}

/** 球に当たらなかったとき。swung は early・late、振らなければ undefined。 */
export function missed(name, swung, left) {
  const lesson = lessons[name]
  if (swung === 'early') return { word: '早すぎ', place: -1, tip: wait(lesson) }
  if (swung === 'late') return { word: '遅すぎ', place: 1, tip: timingTip(lesson, 1) }
  return { word: '見送り', tip: howTo(lesson, left) }
}
