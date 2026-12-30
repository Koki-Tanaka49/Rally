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
const one = [0], two = [0, 2], tail = [0, 2, 3], skip = [0, 1.5, 3], run = [0, 1, 2, 3]
export const levels = {
  easy: { name: 'かんたん', intro: [one], verse: [one, one, one, two], rise: [one], drop: [one, two], rest: [one], climb: [one], peak: [two] },
  normal: { name: 'ふつう', intro: [one], verse: [two], rise: [two], drop: [two, two, two, tail], rest: [one], climb: [two], peak: [two, tail] },
  hard: { name: 'むずかしい', intro: [two], verse: [two, tail], rise: [tail], drop: [tail, two, skip, run], rest: [two], climb: [tail], peak: [tail, skip, tail, run] },
}

// ためてから落とす。台の上で弾む間隔がだんだん詰まり、最後の半拍だけ静かになる。
const longRoll = [8, 7, 6, 5, 4, 3.5, 3, 2.5, 2, 1.75, 1.5, 1.25, 1, 0.75, 0.5]
const shortRoll = longRoll.filter(lead => lead <= 4 && lead !== 3.5 && lead !== 2.5 && lead !== 1.75 && lead !== 1.25)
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

/** 難しさに応じた譜面。at が打つ拍、from が相手の打つ拍、bounces が自分の台で弾む拍、land が相手の台に落ちる拍。 */
export function chart(level) {
  const times = [], { parts } = song, names = Object.keys(parts)
  for (const [i, name] of names.entries()) {
    const bars = levels[level][name]
    if (!bars) continue
    // 落とす前の2小節と、最後の一打の前の1小節は、弾む球に譲る。
    const until = parts[names[i + 1]] - (['rise', 'climb'].includes(name) ? 8 : name === 'peak' ? 4 : 0)
    for (let bar = parts[name], n = 0; bar < until; bar += 4) for (const at of bars[n++ % bars.length]) times.push(bar + at)
  }
  times.push(...drops)
  times.sort((a, b) => a - b)
  const all = [...new Set(times)]
  return all.map((at, i) => {
    const gap = at - (all[i - 1] ?? -8), part = partAt(at)
    const roll = drops.includes(at) ? (at === parts.end ? shortRoll : longRoll) : undefined
    // 間があれば「コン・カッ」と拍で、詰まっていれば「ココッ」と裏拍で弾ませる。
    const leads = roll ?? (gap < 4 ? [0.5] : part === 'rest' ? [1.5, 1, 0.5] : [1])
    const smash = !!roll || (loud(at) && at % 16 === 0)
    return {
      index: i, at, roll: !!roll, smash, last: at === parts.end, tone: toneAt(at),
      x: roll ? 0.85 : (i % 2 ? -1 : 1) * side,
      from: at - leads[0] - (roll ? 1 : leads.length > 1 || leads[0] === 1 ? 1 : 1.5),
      bounces: leads.map(lead => at - lead), land: at + (smash ? 0.5 : 1),
    }
  })
}

// ---- 判定 ----
// 判定の広さ(ミリ秒)、点、達成率への重み。スマホの振りは指で押すより散らばるので、広めに取る。
export const grades = {
  perfect: { within: 60, points: 1000, worth: 1 },
  great: { within: 110, points: 600, worth: 0.75 },
  good: { within: 170, points: 300, worth: 0.4 },
  miss: { within: Infinity, points: 0, worth: 0 },
}
export const reachMs = grades.good.within
export const feverAt = 16
export const gradeOf = error => Object.keys(grades).find(name => Math.abs(error) <= grades[name].within)

/**
 * 振りを音符に割り当てる。時刻は曲の先頭からのミリ秒。
 * 早い振りは拍まで待ってから当てるので、音は拍に乗る。拍までにもっと近い振りが来たら、そちらを採る。
 * learned は、その人と機器に固有のズレ。振りの癖と通信の遅れを足したもので、遊びながら覚える。
 */
export function referee(notes, learned = 0) {
  const counts = { perfect: 0, great: 0, good: 0, miss: 0 }
  const recent = []
  let next = 0, combo = 0, best = 0, score = 0, held, offset = learned, early
  const worth = (note, grade) => Math.round(grades[grade].points * (note.smash ? 2 : 1) * (1 + Math.min(combo, 50) / 50))
  function settle(error, shot) {
    const note = notes[next++], grade = gradeOf(error)
    counts[grade]++
    if (grade === 'miss') combo = 0
    else {
      best = Math.max(best, ++combo)
      score += worth(note, grade)
    }
    held = undefined
    return { note, grade, error, shot, combo, index: next - 1 }
  }
  // 振りかぶりを先に拾ったときは、すぐ後に来た本当の振りで評価し直す。音は拍で鳴らし終えている。
  function regrade(now) {
    const raw = now - early.note.at * beatMs, error = raw - offset, grade = gradeOf(error)
    if (Math.abs(error) >= Math.abs(early.error) || grade === early.grade) return
    recent[recent.length - 1] = raw
    counts[early.grade]--
    counts[grade]++
    score += worth(early.note, grade) - worth(early.note, early.grade)
    const better = { ...early, error, grade, again: true }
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
        const better = regrade(now)
        if (better) return better
      }
      if (!note) return
      const raw = now - note.at * beatMs, error = raw - offset
      if (Math.abs(error) > reachMs) return
      if (raw < 0) {
        if (!held || Math.abs(error) < Math.abs(held.error)) held = { raw, error, shot }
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
export const feedFrom = note => ({ x: note.roll ? 0.3 : -0.55 * note.x, y: cpuY, z: cpuZ })

const mix = (a, b, u) => a + (b - a) * u
/** 2点の間を u(0〜1) で進む放物線。lift は真ん中で持ち上がる高さ。 */
function arc(a, b, u, lift) {
  return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) + 4 * lift * u * (1 - u), z: mix(a.z, b.z, u) }
}
const fall = beats => gravity * (beats * beatMs / 1000) ** 2 / 8

/** 来る球の位置。打たれなければ、そのまま後ろへ抜けて落ちる。 */
export function incomingAt(note, beat) {
  const from = feedFrom(note), hand = spotOf(note)
  const last = note.bounces.length - 1
  // 弾むたびに少しずつ手前へ進む。1度だけなら、打つ直前に手元の近くで弾む。
  const touch = i => {
    const lead = note.at - note.bounces[i]
    const z = last ? mix(note.roll ? 0.55 : 0.5, 1.75, i / last) : lead < 1 ? 1.5 : 1.05
    return { x: mix(from.x, note.x, last ? 0.7 + 0.25 * i / last : (z - cpuZ) / (handZ - cpuZ)), y: table, z }
  }
  const first = note.bounces[0]
  // ネットを越える高さは、速い球でも残す。
  if (beat <= first) return arc(from, touch(0), (beat - note.from) / (first - note.from), Math.max(0.62, fall(first - note.from)))
  for (let i = 0; i < last; i++) if (beat <= note.bounces[i + 1]) {
    const span = note.bounces[i + 1] - note.bounces[i]
    return arc(touch(i), touch(i + 1), (beat - note.bounces[i]) / span, 1.7 * span * beatMs / 1000)
  }
  const span = note.at - note.bounces[last], u = (beat - note.bounces[last]) / span
  const at = arc(touch(last), hand, u, Math.max(0.1, fall(span)))
  if (u <= 1) return at
  const past = (beat - note.at) * beatMs / 1000, speed = Math.min(5, (hand.z - touch(last).z) / (span * beatMs / 1000))
  return { x: hand.x, y: Math.max(radius, hand.y + 0.4 * past - gravity * past * past / 2), z: hand.z + speed * past }
}

/** 打ち返した球の位置。contact は打った場所と拍、landing は着地する左右。次の球を相手が打つなら、その手元へ届ける。 */
export function returnAt(note, contact, landing, beat, onward) {
  const spot = { x: landing, y: table, z: note.smash ? -2 : -1.55 }
  const u = (beat - contact.beat) / (note.land - contact.beat)
  if (u <= 1) return arc(contact, spot, Math.max(0, u), Math.max(note.smash ? 0.1 : 0.34, fall(note.land - contact.beat)))
  if (onward && onward.from > note.land && onward.from - note.land <= 1.5) {
    const span = onward.from - note.land
    if (beat >= onward.from) return
    return arc(spot, feedFrom(onward), (beat - note.land) / span, fall(span))
  }
  const past = (beat - note.land) * beatMs / 1000
  if (past > 0.7) return
  const speed = note.smash ? 9 : 5
  return { x: landing * (1 + 0.5 * past), y: Math.max(radius, table + 3.4 * past - gravity * past * past / 2), z: spot.z - speed * past }
}

/** 振った向きから、返球の落ちる左右を決める。 */
export const landingOf = shot => (shot?.direction < 0 ? -1 : 1) * (0.35 + 0.65 * Math.min(1, shot?.power ?? 0.5))

/** 曲の音に重ねる、台の音の一覧。打てたときだけ鳴る音は含めない。 */
export function drumline(notes) {
  const sounds = []
  // 最初の4拍は、台の上で球をついて速さを伝える。
  for (let beat = 0; beat < 4; beat++) sounds.push({ beat, kind: 'table', tone: [76, 76, 76, 83][beat], volume: 0.9 })
  for (const [i, note] of notes.entries()) {
    // 自分が打つ拍と重なる相手の打球音は、控えめにする。
    const covered = notes.some(({ at }) => at === note.from)
    sounds.push({ beat: note.from, kind: 'rubber', volume: covered ? 0.25 : 0.6, index: i })
    const chord = chordAt(note.at - 0.01)
    note.bounces.forEach((beat, j) => sounds.push({
      beat, kind: 'table', index: i, volume: note.roll ? 0.75 + 0.35 * j / note.bounces.length : 0.95,
      // ためでは弾むたびに音が上がり、ふだんは和音の音をたどる。
      tone: note.roll ? 64 + [0, 3, 5, 7, 10, 12, 12, 15, 15, 17, 17, 19, 19, 22, 24][j + longRoll.length - note.bounces.length]
        : 12 + chord[1 + (i + j) % 3],
    }))
  }
  return sounds.sort((a, b) => a.beat - b.beat)
}
