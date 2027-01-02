import { handZ, radius } from './physics.js'

// リズムスマッシュの譜面、判定、球の道のり。時刻はすべて拍で数え、音と画は同じ数字から作る。
// 球が弾む瞬間と打つ瞬間を必ず拍の上に置くので、球の音がそのまま曲の打楽器になる。

/**
 * 難しさに応じた譜面。at が打つ拍、from が相手の打つ拍、bounce が自分の台で弾む拍、land が相手の台に落ちる拍。
 * 卓球のルールどおり、球は返すたびに相手の台で1回だけ弾む。細かい所は、弾ませる代わりに打つ回数を増やす。
 * onward は、返した球を相手が打って出す次の球。1拍より細かい連打だけ、2つの球が交互に行き来する。
 * left は左利き。表は利き手の側、裏はその反対側へ球が来る。
 */
export function chart(song, level, left = false) {
  const all = song.scores ? written(song, level) : patterned(song, level)
  const notes = all.map(({ at, face, smash = false, drop = false, roll = false, tone }, i) => {
    // 1往復を半分に分け、相手が打ってから届くまでと、返してから相手に届くまでを同じ速さにする。
    const travel = drop ? song.lob[0] : Math.min(2, Math.max(0.5, quarter((at - (all[i - 1]?.at ?? -8)) / 2)))
    return {
      index: i, at, face, roll, drop, smash, last: at === song.parts.end, tone: tone ?? song.toneAt(at), beatMs: song.beatMs,
      x: (face === 'front' ? 1 : -1) * (left ? -1 : 1) * (side + [0, 0.16, -0.08][i % 3]),
      from: at - travel, bounce: at - (drop ? song.lob[1] : Math.max(0.25, quarter(travel / 2))), land: at + 0.5,
    }
  })
  for (const next of notes) {
    const source = notes.findLast(note => note.at <= next.from - 0.5 && note.onward === undefined)
    if (!source || next.from - source.at > 2) continue
    source.onward = next.index
    source.land = source.at + Math.max(0.25, quarter((next.from - source.at) / 2))
  }
  return notes
}
const side = 0.62
const quarter = beats => Math.floor(beats * 4) / 4

/** 1小節ずつ書いた譜面を読む。 */
function written({ scores, bar0, drops }, level) {
  const bars = scores[level].bars.split(/\s+/), found = []
  for (const [bar, cells] of bars.entries()) for (const [cell, mark] of [...cells].entries()) {
    const at = bar0 + 4 * bar + cell / 4
    if (mark !== '-') found.push({ at, face: mark === 'B' ? 'back' : 'front', smash: mark === 'S', drop: drops.includes(at) })
  }
  return found
}
/** 部分ごとの並びを繰り返して譜面にする。連打は打つたびに音が上がり、最後はいちばん高い音で終わる。 */
function patterned({ levels, parts, drops, climb, partAt, loudAt }, level) {
  const { turn, sides, roll, coda, ...bars } = levels[level], names = Object.keys(parts)
  const hits = new Map()
  for (const [i, name] of names.entries()) {
    if (!bars[name]) continue
    // 落とす前の2小節と、最後の一打の前の1小節は、連打に譲る。
    const until = parts[names[i + 1]] - (['rise', 'climb'].includes(name) ? 8 : name === 'peak' ? 4 : 0)
    for (let bar = parts[name], n = 0; bar < until; bar += 4) for (const at of bars[name][n++ % bars[name].length]) hits.set(bar + at, {})
  }
  for (const drop of drops) {
    const leads = drop === parts.end ? coda : roll
    for (const [i, lead] of leads.entries()) hits.set(drop - lead, { roll: true, tone: climb.at(i - leads.length) })
    hits.set(drop, { drop: true })
  }
  const all = [...hits].sort(([a], [b]) => a - b)
  let face
  return all.map(([at, { roll, tone, drop }], i) => {
    const smash = drop || (loudAt(at) && at % 16 === 0)
    // 2度目のためだけは裏で連打し、間を使って表のスマッシュに持ち替える。替える間がない所では、同じ面のまま打つ。
    // 構えたときは背面が相手を向いているので、最初の1球は裏から始める。
    const wish = !i ? 'back' : roll ? (partAt(at) === 'climb' ? 'back' : 'front') : smash || sides[at / 2 % sides.length | 0] === 'F' ? 'front' : 'back'
    if (!face || at - all[i - 1][0] >= turn) face = wish
    return { at, face, smash, drop, roll, tone }
  })
}

// ---- 判定 ----
// 判定の広さ(ミリ秒)、点、達成率への重み。スマホの振りは指で押すより散らばるので、広めに取る。
export const grades = {
  perfect: { within: 60, points: 1000, worth: 1 },
  great: { within: 90, points: 600, worth: 0.75 },
  good: { within: 170, points: 300, worth: 0.4 },
  miss: { within: Infinity, points: 0, worth: 0 },
}
export const reachMs = grades.good.within
// 連打で手前を見送ったとみなす遅れ。
const slipMs = 110
export const feverAt = 20
/** コンボの段階。20コンボごとに1つ上がり、音、球、光、揺れ、点の倍率が増す。100コンボで最後の段階になる。 */
export const stageNames = ['', 'FEVER!', 'SUPER FEVER!', 'HYPER FEVER!', 'ULTRA FEVER!', 'LEGEND!!']
export const stageOf = combo => Math.min(stageNames.length - 1, Math.floor(combo / feverAt))
/** 点の倍率。1コンボごとに少しずつ上がり、100コンボで3倍になる。 */
export const multiplierOf = combo => 1 + Math.min(combo, 100) / 50
/** 続けて打つたびに上がっていく音。段階が上がる20コンボ目でいちばん高くなり、次の段階でまた下から上る。 */
export const ladderAt = (combo, climb) => climb[Math.floor(((combo - 1) % feverAt) / 2)] + (combo % feverAt ? 0 : 2)
export const gradeOf = error => Object.keys(grades).find(name => Math.abs(error) <= grades[name].within)
/** 示された面と逆の面で打ったか。 */
export const wrongFace = (note, shot) => !!note.face && !!shot?.face && shot.face !== note.face
/** 面が逆なら、タイミングが合っていても空振りになる。 */
export const gradeFor = (note, error, shot) => wrongFace(note, shot) ? 'miss' : gradeOf(error)

/**
 * 振りを音符に割り当てる。now は曲の先頭からのミリ秒。
 * 早い振りは拍まで待ってから当てるので、音は拍に乗る。拍までにもっと近い振りが来たら、そちらを採る。
 * learned は、その人と機器に固有のズレ。振りの癖と通信の遅れを足したもので、遊びながら覚える。
 */
export function referee(notes, learned = 0) {
  const counts = { perfect: 0, great: 0, good: 0, miss: 0 }
  const recent = []
  let next = 0, combo = 0, best = 0, score = 0, held, offset = learned, early
  const worth = (note, grade) => Math.round(grades[grade].points * (note.smash ? 2 : 1) * multiplierOf(combo))
  function settle(error, shot) {
    const note = notes[next++], grade = gradeFor(note, error, shot)
    counts[grade]++
    if (grade === 'miss') combo = 0
    else {
      best = Math.max(best, ++combo)
      score += worth(note, grade)
    }
    held = undefined
    return { note, grade, error, shot, combo, wrong: wrongFace(note, shot), index: next - 1 }
  }
  // スマホは、振りかぶりを逆の面の振りとして拾うことがある。MISSにする前に、本当の振りが続くのを少しだけ待つ。
  const settling = note => notes[next + 1] ? Math.min(120, (notes[next + 1].at - note.at) * note.beatMs / 2) : 120
  const patience = (note, shot) => shot?.slot !== undefined && wrongFace(note, shot) ? settling(note) : 0
  // 振りかぶりを先に拾ったときは、すぐ後に来た本当の振りで評価し直す。音は拍で鳴らし終えている。
  function regrade(now, shot) {
    const raw = now - early.note.at * early.note.beatMs, error = raw - offset, grade = gradeFor(early.note, error, shot)
    if (grades[grade].points <= grades[early.grade].points) return
    recent[recent.length - 1] = raw
    counts[early.grade]--
    counts[grade]++
    score += worth(early.note, grade) - worth(early.note, early.grade)
    const better = { ...early, error, grade, wrong: false, again: true }
    early = undefined
    return better
  }
  function learn(raw) {
    recent.push(raw)
    if (recent.length > 9) recent.shift()
    if (recent.length < 4) return
    const middle = [...recent].sort((a, b) => a - b)[recent.length >> 1]
    offset += 0.25 * (Math.max(-maxOffset, Math.min(maxOffset, middle)) - offset)
  }
  return {
    /** 振りを受け取る。拍を過ぎていればその場で決まり、結果を返す。 */
    swing(now, shot) {
      const note = notes[next]
      if (early && now - early.note.at * early.note.beatMs < Math.min(120, note ? (note.at - early.note.at) * note.beatMs / 2 : 120)) {
        const better = regrade(now, shot)
        if (better) return better
      }
      if (!note) return
      const raw = now - note.at * note.beatMs, error = raw - offset
      if (Math.abs(error) > reachMs) return
      if (raw < patience(note, shot)) {
        if (raw >= 0 && held) return
        const off = Math.abs(error) + (wrongFace(note, shot) ? reachMs : 0)
        if (!held || off < held.off) held = { raw, error, off, shot }
        return
      }
      if (held && !wrongFace(note, held.shot)) return
      if (!wrongFace(note, shot)) learn(raw)
      return settle(error, shot)
    },
    /** 速い連打で1つ見送った後の振りを、遅れた打球と取り違えない。GREATより遅く、次の音符のほうが近ければ、手前は見送りとして返す。 */
    pass(now) {
      const note = notes[next], after = notes[next + 1]
      if (!after || held) return
      const error = now - note.at * note.beatMs - offset, ahead = after.at * after.beatMs + offset - now
      if (error > slipMs && Math.abs(ahead) < error) return settle(Infinity)
    },
    /** 曲を進める。拍に届いた早めの振りと、見送った音符を返す。 */
    advance(now) {
      const done = []
      for (let note = notes[next]; note; note = notes[next]) {
        const late = now - note.at * note.beatMs
        if (held && late >= patience(note, held.shot)) {
          if (wrongFace(note, held.shot)) done.push(settle(held.error, held.shot))
          else {
            learn(held.raw)
            done.push(early = settle(held.error, held.shot))
          }
        } else if (late - offset > reachMs && late > 0) done.push(settle(Infinity))
        else break
      }
      return done
    },
    /** いま待っている音符と、拍を待っている早めの振り。 */
    get next() { return next },
    get held() { return held },
    get offset() { return offset },
    get combo() { return combo },
    get score() { return score },
    get tally() { return { ...counts, best, score, ...rank(counts, notes.length) } },
  }
}
const maxOffset = 140

/** 達成率と、その評価。 */
export function rank(counts, total) {
  const rate = Object.keys(grades).reduce((sum, name) => sum + grades[name].worth * counts[name], 0) / total
  const full = !counts.miss && total > 0
  return { rate, full, rank: rate >= 0.97 && full ? 'SS' : rate >= 0.9 ? 'S' : rate >= 0.78 ? 'A' : rate >= 0.6 ? 'B' : 'C' }
}

// ---- 球の道のり ----
const table = 1.02 + radius
const hitY = 1.56, cpuZ = -2.42, cpuY = 1.5, gravity = 17
export const spotOf = note => ({ x: note.x, y: note.smash ? 1.86 : hitY, z: handZ })
/** 相手が球を出す場所。 */
export const feedFrom = note => ({ x: note.drop ? 0 : -0.55 * note.x, y: cpuY, z: cpuZ })

const mix = (a, b, u) => a + (b - a) * u
/** 2点の間を u(0〜1) で進む放物線。lift は真ん中で持ち上がる高さ。 */
function arc(a, b, u, lift) {
  return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) + 4 * lift * u * (1 - u), z: mix(a.z, b.z, u) }
}
const fall = (beats, { beatMs }) => gravity * (beats * beatMs / 1000) ** 2 / 8

/** 来る球の位置。台で1回だけ弾み、打たれなければ、そのまま後ろへ抜けて落ちる。 */
export function incomingAt(note, beat) {
  const from = feedFrom(note), hand = spotOf(note), lead = note.at - note.bounce
  const z = lead < 0.5 ? 1.15 : 1.05
  const touch = { x: mix(from.x, note.x, (z - cpuZ) / (handZ - cpuZ)), y: table, z }
  // ネットを越える高さは、速い球でも残す。落とす前の一球は高く上げ、振りかぶる間を作る。
  if (beat <= note.bounce) return arc(from, touch, (beat - note.from) / (note.bounce - note.from), Math.max(note.drop ? 0.005 * (note.bounce - note.from) * note.beatMs : 0.36, fall(note.bounce - note.from, note)))
  const u = (beat - note.bounce) / lead
  if (u <= 1) return arc(touch, hand, u, Math.max(note.drop ? 0.55 : 0.1, fall(lead, note)))
  const past = (beat - note.at) * note.beatMs / 1000, speed = Math.min(5, (hand.z - z) / (lead * note.beatMs / 1000))
  return { x: hand.x, y: Math.max(radius, hand.y + 0.4 * past - gravity * past * past / 2), z: hand.z + speed * past }
}

/** 打ち返した球の位置。contact は打った場所と拍、landing は着地する左右。onward は、その球を相手が打って出す次の音符。 */
export function returnAt(note, contact, landing, beat, onward) {
  const spot = { x: landing, y: table, z: note.smash ? -1.9 : -1.45 }
  const u = (beat - contact.beat) / (note.land - contact.beat)
  if (u <= 1) return arc(contact, spot, Math.max(0, u), Math.max(note.smash ? 0.1 : 0.3, fall(note.land - contact.beat, note)))
  if (onward) {
    const span = onward.from - note.land
    if (beat >= onward.from) return
    return arc(spot, feedFrom(onward), (beat - note.land) / span, Math.max(0.08, fall(span, note)))
  }
  const past = (beat - note.land) * note.beatMs / 1000
  if (past > 0.7) return
  const speed = note.smash ? 9 : 5
  return { x: landing * (1 + 0.5 * past), y: Math.max(radius, table + 3.4 * past - gravity * past * past / 2), z: spot.z - speed * past }
}

/** 振った向きから、返球の落ちる左右を決める。 */
export const landingOf = shot => (shot?.direction < 0 ? -1 : 1) * (0.35 + 0.65 * Math.min(1, shot?.power ?? 0.5))

/** 曲の音に重ねる、台と相手の打球の音の一覧。打てたときだけ鳴る音は含めない。 */
export function drumline(notes, { count, ticks, chordAt }) {
  const sounds = []
  // 始まる前の4拍は、拍子木のような音で速さを伝える。
  for (const [i, beat] of count.entries()) sounds.push({ beat, kind: 'count', tone: ticks[i < 3 ? 0 : 1], volume: 0.9 })
  for (const [i, note] of notes.entries()) {
    // 自分が打つ拍と重なる相手の打球音は、控えめにする。
    const covered = notes.some(({ at }) => at === note.from), chord = chordAt(note.at - 0.01)
    sounds.push({ beat: note.from, kind: 'rubber', volume: covered ? 0.25 : 0.6, index: i })
    sounds.push({ beat: note.bounce, kind: 'table', index: i, volume: 0.95, tone: 12 + chord[1 + i % 3] })
  }
  return sounds.sort((a, b) => a.beat - b.beat)
}
