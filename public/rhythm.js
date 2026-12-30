import { handZ, radius } from './physics.js'

// リズムスマッシュの譜面、判定、球の道のり。時刻はすべて拍で数え、音と画は同じ数字から作る。
// 球が弾む瞬間と打つ瞬間を必ず拍の上に置くので、球の音がそのまま曲の打楽器になる。

export const song = {
  bpm: 150, beats: 192,
  // 区切りの拍。art/beat.py も同じ値から曲を作る。
  parts: { count: 0, intro: 8, verse: 24, rise: 56, drop: 72, rest: 104, climb: 120, peak: 136, end: 184 },
  // 1小節に1つずつ、4小節で一巡りする和音。値はMIDIの音の高さ。
  chords: [[48, 55, 64, 67], [50, 57, 62, 66], [47, 54, 62, 66], [52, 59, 64, 67]],
  // 盛り上がりの主旋律。[16分音符の位置, 音の高さ] を小節ごとに並べる。
  hook: [
    [[0, 76], [3, 79], [6, 81], [8, 83], [11, 81], [14, 79]],
    [[0, 81], [3, 81], [6, 79], [8, 78], [11, 79], [14, 81]],
    [[0, 83], [3, 86], [6, 83], [8, 81], [11, 78], [14, 74]],
    [[0, 76], [4, 79], [6, 81], [8, 83], [12, 86], [14, 88]],
  ],
}
export const beatMs = 60000 / song.bpm
export const drops = [song.parts.drop, song.parts.peak, song.parts.end]
/** その拍が曲のどの部分か。 */
export function partAt(beat) {
  let found = 'count'
  for (const [name, from] of Object.entries(song.parts)) if (beat >= from) found = name
  return found
}
export const loud = beat => ['drop', 'peak'].includes(partAt(beat))

// 小節ごとの打つ拍。並びを順に使い、最後まで行ったら先頭に戻る。
const one = [0], two = [0, 2], trio = [0, 1, 2], tail = [0, 2, 3], skip = [0, 1.5, 3], run = [0, 1, 2, 3]
const burst = [0, 0.5, 1, 2, 3], chase = [0, 1, 2, 2.5, 3]
// roll と coda は、落とす拍から逆に数えた連打。最後の2拍だけ、相手が高い球を上げて間が空く。
// turn は表と裏を替えるのに必要な間(拍)、sides は半小節ごとに打つ面(F が表、B が裏)。
export const levels = {
  easy: {
    name: 'かんたん', turn: 2, sides: 'FFFFBBBB', roll: [8, 6, 5, 4, 3, 2], coda: [4, 2],
    intro: [one], verse: [one, two], rise: [two], drop: [two], rest: [one, two], climb: [two], peak: [two, two, two, trio],
  },
  normal: {
    name: 'ふつう', turn: 2, sides: 'FFBB', roll: [8, 7, 6, 5, 4, 3.5, 3, 2.5, 2], coda: [4, 3, 2.5, 2],
    intro: [one], verse: [two, trio], rise: [trio], drop: [trio, two, trio, trio], rest: [two], climb: [trio], peak: [trio, trio, run, trio],
  },
  hard: {
    name: 'むずかしい', turn: 1, sides: 'FBFFBFBB', roll: [8, 7, 6.5, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2], coda: [4, 3.5, 3, 2.5, 2],
    intro: [two], verse: [tail, skip, run], rise: [run], drop: [run, skip, run, burst], rest: [tail], climb: [run], peak: [burst, run, chase, skip],
  },
}
const side = 0.62

// 最初の2小節は数えるだけなので、和音の一巡りは3小節目から始める。
const round = beat => (Math.floor(beat / 4) + 2) % 4
/** 拍に合う和音。最後の一打だけは、落ち着く和音で終える。 */
export const chordAt = beat => song.chords[beat >= song.parts.end ? 3 : round(beat)]
/** 打ったときに重ねる音の高さ。主旋律がある所では、その拍で鳴っている音にする。 */
export function toneAt(beat) {
  if (beat >= song.parts.end) return 88
  const bar = song.hook[round(beat)], step = beat % 4 * 4
  return bar.findLast(([at]) => at <= step + 1e-6)[1]
}

/**
 * 難しさに応じた譜面。at が打つ拍、from が相手の打つ拍、bounce が自分の台で弾む拍、land が相手の台に落ちる拍。
 * 卓球のルールどおり、球は返すたびに相手の台で1回だけ弾む。細かい所は、弾ませる代わりに打つ回数を増やす。
 * onward は、返した球を相手が打って出す次の球。1拍より細かい連打だけ、2つの球が交互に行き来する。
 * left は左利き。表は利き手の側、裏はその反対側へ球が来る。
 */
export function chart(level, left = false) {
  const { turn, sides, roll, coda, ...bars } = levels[level], { parts } = song, names = Object.keys(parts)
  const hits = new Map()
  for (const [i, name] of names.entries()) {
    if (!bars[name]) continue
    // 落とす前の2小節と、最後の一打の前の1小節は、連打に譲る。
    const until = parts[names[i + 1]] - (['rise', 'climb'].includes(name) ? 8 : name === 'peak' ? 4 : 0)
    for (let bar = parts[name], n = 0; bar < until; bar += 4) for (const at of bars[name][n++ % bars[name].length]) hits.set(bar + at, {})
  }
  for (const drop of drops) {
    const leads = drop === parts.end ? coda : roll
    for (const [i, lead] of leads.entries()) hits.set(drop - lead, { roll: true, step: i - leads.length })
    hits.set(drop, { drop: true })
  }
  const all = [...hits].sort(([a], [b]) => a - b)
  let face
  const notes = all.map(([at, { roll = false, step, drop = false }], i) => {
    const gap = at - (all[i - 1]?.[0] ?? -8), smash = drop || (loud(at) && at % 16 === 0)
    // 2度目のためだけは裏で連打し、間を使って表のスマッシュに持ち替える。替える間がない所では、同じ面のまま打つ。
    // 構えたときは背面が相手を向いているので、最初の1球は裏から始める。
    const wish = !i ? 'back' : roll ? (partAt(at) === 'climb' ? 'back' : 'front') : smash || sides[at / 2 % sides.length | 0] === 'F' ? 'front' : 'back'
    if (!face || gap >= turn) face = wish
    // 1往復を半分に分け、相手が打ってから届くまでと、返してから相手に届くまでを同じ速さにする。
    const travel = drop ? 1.5 : Math.min(2, Math.max(0.5, gap / 2))
    return {
      index: i, at, face, roll, drop, smash, last: at === parts.end,
      tone: roll ? climb.at(step) : toneAt(at),
      x: (face === 'front' ? 1 : -1) * (left ? -1 : 1) * (side + [0, 0.16, -0.08][i % 3]),
      from: at - travel, bounce: at - Math.max(0.25, quarter(travel / 2)), land: at + 0.5,
    }
  })
  for (const next of notes) {
    const source = notes.findLast(note => note.at < next.from && note.onward === undefined)
    if (!source || next.from - source.at > 2) continue
    source.onward = next.index
    source.land = source.at + Math.max(0.25, quarter((next.from - source.at) / 2))
  }
  return notes
}
// 連打は打つたびに音が上がり、最後はいちばん高い音で終わる。
const climb = [64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88]
const quarter = beats => Math.floor(beats * 4) / 4

// ---- 判定 ----
// 判定の広さ(ミリ秒)、点、達成率への重み。スマホの振りは指で押すより散らばるので、広めに取る。
export const grades = {
  perfect: { within: 60, points: 1000, worth: 1 },
  great: { within: 110, points: 600, worth: 0.75 },
  good: { within: 170, points: 300, worth: 0.4 },
  miss: { within: Infinity, points: 0, worth: 0 },
}
export const reachMs = grades.good.within
export const feverAt = 20
/** コンボの段階。20コンボごとに1つ上がり、音、球、光、揺れ、点の倍率が増す。100コンボで最後の段階になる。 */
export const stageNames = ['', 'FEVER!', 'SUPER FEVER!', 'HYPER FEVER!', 'ULTRA FEVER!', 'LEGEND!!']
export const stageOf = combo => Math.min(stageNames.length - 1, Math.floor(combo / feverAt))
/** 点の倍率。1コンボごとに少しずつ上がり、100コンボで3倍になる。 */
export const multiplierOf = combo => 1 + Math.min(combo, 100) / 50
/** 続けて打つたびに上がっていく音。段階が上がる20コンボ目でいちばん高くなり、次の段階でまた下から上る。 */
export const ladderAt = combo => climb[Math.floor(((combo - 1) % feverAt) / 2)] + (combo % feverAt ? 0 : 2)
export const gradeOf = error => Object.keys(grades).find(name => Math.abs(error) <= grades[name].within)
/** 示された面と逆の面で打ったか。 */
export const wrongFace = (note, shot) => !!note.face && !!shot?.face && shot.face !== note.face
/** 面が逆でも球は返り、コンボも続く。そのかわりGOODより上にはならない。 */
export function gradeFor(note, error, shot) {
  const grade = gradeOf(error)
  return wrongFace(note, shot) && grade !== 'miss' ? 'good' : grade
}

/**
 * 振りを音符に割り当てる。時刻は曲の先頭からのミリ秒。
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
  // 振りかぶりを先に拾ったときは、すぐ後に来た本当の振りで評価し直す。音は拍で鳴らし終えている。
  function regrade(now, shot) {
    const raw = now - early.note.at * beatMs, error = raw - offset, grade = gradeFor(early.note, error, shot)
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
      if (early && now - early.note.at * beatMs < 120) {
        const better = regrade(now, shot)
        if (better) return better
      }
      if (!note) return
      const raw = now - note.at * beatMs, error = raw - offset
      if (Math.abs(error) > reachMs) return
      if (raw < 0) {
        const off = Math.abs(error) + (wrongFace(note, shot) ? reachMs : 0)
        if (!held || off < held.off) held = { raw, error, off, shot }
        return
      }
      if (held) return
      learn(raw)
      return settle(error, shot)
    },
    /** 曲を進める。拍に届いた早めの振りと、見送った音符を返す。 */
    advance(now) {
      const done = []
      for (let note = notes[next]; note; note = notes[next]) {
        const late = now - note.at * beatMs
        if (held && late >= 0) {
          learn(held.raw)
          done.push(early = settle(held.error, held.shot))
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
const fall = beats => gravity * (beats * beatMs / 1000) ** 2 / 8

/** 来る球の位置。台で1回だけ弾み、打たれなければ、そのまま後ろへ抜けて落ちる。 */
export function incomingAt(note, beat) {
  const from = feedFrom(note), hand = spotOf(note), lead = note.at - note.bounce
  const z = lead < 0.5 ? 1.15 : 1.05
  const touch = { x: mix(from.x, note.x, (z - cpuZ) / (handZ - cpuZ)), y: table, z }
  // ネットを越える高さは、速い球でも残す。落とす前の一球は高く上げ、振りかぶる間を作る。
  if (beat <= note.bounce) return arc(from, touch, (beat - note.from) / (note.bounce - note.from), Math.max(note.drop ? 1.5 : 0.36, fall(note.bounce - note.from)))
  const u = (beat - note.bounce) / lead
  if (u <= 1) return arc(touch, hand, u, Math.max(note.drop ? 0.55 : 0.1, fall(lead)))
  const past = (beat - note.at) * beatMs / 1000, speed = Math.min(5, (hand.z - z) / (lead * beatMs / 1000))
  return { x: hand.x, y: Math.max(radius, hand.y + 0.4 * past - gravity * past * past / 2), z: hand.z + speed * past }
}

/** 打ち返した球の位置。contact は打った場所と拍、landing は着地する左右。onward は、その球を相手が打って出す次の音符。 */
export function returnAt(note, contact, landing, beat, onward) {
  const spot = { x: landing, y: table, z: note.smash ? -1.9 : -1.45 }
  const u = (beat - contact.beat) / (note.land - contact.beat)
  if (u <= 1) return arc(contact, spot, Math.max(0, u), Math.max(note.smash ? 0.1 : 0.3, fall(note.land - contact.beat)))
  if (onward) {
    const span = onward.from - note.land
    if (beat >= onward.from) return
    return arc(spot, feedFrom(onward), (beat - note.land) / span, Math.max(0.08, fall(span)))
  }
  const past = (beat - note.land) * beatMs / 1000
  if (past > 0.7) return
  const speed = note.smash ? 9 : 5
  return { x: landing * (1 + 0.5 * past), y: Math.max(radius, table + 3.4 * past - gravity * past * past / 2), z: spot.z - speed * past }
}

/** 振った向きから、返球の落ちる左右を決める。 */
export const landingOf = shot => (shot?.direction < 0 ? -1 : 1) * (0.35 + 0.65 * Math.min(1, shot?.power ?? 0.5))

/** 曲の音に重ねる、台と相手の打球の音の一覧。打てたときだけ鳴る音は含めない。 */
export function drumline(notes) {
  const sounds = []
  // 最初の4拍は、拍子木のような音で速さを伝える。
  for (let beat = 0; beat < 4; beat++) sounds.push({ beat, kind: 'count', tone: [76, 76, 76, 83][beat], volume: 0.9 })
  for (const [i, note] of notes.entries()) {
    // 自分が打つ拍と重なる相手の打球音は、控えめにする。
    const covered = notes.some(({ at }) => at === note.from), chord = chordAt(note.at - 0.01)
    sounds.push({ beat: note.from, kind: 'rubber', volume: covered ? 0.25 : 0.6, index: i })
    sounds.push({ beat: note.bounce, kind: 'table', index: i, volume: 0.95, tone: 12 + chord[1 + i % 3] })
  }
  return sounds.sort((a, b) => a.beat - b.beat)
}
