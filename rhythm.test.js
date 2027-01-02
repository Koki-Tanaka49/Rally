import test from 'node:test'
import assert from 'node:assert/strict'
import { chart, drumline, feedFrom, gradeOf, incomingAt, ladderAt, multiplierOf, rank, referee, returnAt, spotOf, stageNames, stageOf } from './public/rhythm.js'
import { levelNames, songs } from './public/songs.js'
import { radius } from './public/physics.js'

const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message}: ${a} と ${b}`)
const { bounce, burst } = songs, { beatMs } = bounce
const charts = Object.values(songs).flatMap(song => Object.keys(levelNames).map(level => [`${song.title} ${level}`, chart(song, level), song, level]))

test('打つ拍、弾む拍、相手が打つ拍は、すべて16分音符の上にある', () => {
  for (const [level, notes] of charts) for (const note of notes)
    for (const beat of [note.at, note.from, note.land, note.bounce]) assert.equal(beat * 4 % 1, 0, `${level} ${beat}`)
})
test('球は相手が打ち、台で弾み、手元に届く順に進む', () => {
  for (const [level, notes, song] of charts) for (const note of notes) {
    const order = [note.from, note.bounce, note.at, note.land]
    assert.deepEqual(order, [...order].sort((a, b) => a - b), level)
    assert.ok(note.from >= song.count.at(-1) - 1 && note.at > song.count.at(-1), '数え終わってから打つ')
  }
})
test('振る間隔は半拍より詰まらず、難しいほど打つ数が増え、ふつう以上は100コンボに届く', () => {
  for (const [name, notes, , level] of charts) for (let i = 1; i < notes.length; i++) {
    const gap = notes[i].at - notes[i - 1].at
    assert.ok(gap >= (level === 'easy' ? 1 : 0.5), `${name} ${notes[i].at}`)
  }
  for (const song of [bounce, burst]) {
    const [easy, normal, hard] = charts.filter(each => each[2] === song).map(([, notes]) => notes.length)
    assert.ok(easy < normal && normal < hard)
    assert.ok(normal > 100)
  }
})
test('落とす前は連打で盛り上げ、2拍空けてから高い球を表でスマッシュする', () => {
  for (const [level, notes, song] of charts) for (const drop of song.drops) {
    const i = notes.findIndex(({ at }) => at === drop), note = notes[i]
    assert.ok(note.drop && note.smash, level)
    assert.equal(note.face, 'front')
    // 相手が高い球を上げるのは、前の球を返して相手の台に落ちた後。
    assert.ok(note.at - notes[i - 1].at >= 2 && notes[i - 1].land < note.from)
    if (song !== bounce) continue
    const roll = notes.slice(0, i).filter(({ at, roll }) => roll && at >= drop - 8)
    assert.ok(roll.length >= 2 && roll.every(({ tone }, k) => !k || tone > roll[k - 1].tone))
  }
})
test('表と裏を混ぜ、持ち替える間があるときだけ面を替える', () => {
  for (const [name, notes, song, level] of charts) {
    const { turn } = (song.scores ?? song.levels)[level]
    const back = notes.filter(({ face }) => face === 'back').length
    assert.ok(back > notes.length * 0.3 && back < notes.length * 0.7, `${name} ${back}/${notes.length}`)
    for (let i = 1; i < notes.length; i++) if (notes[i].face !== notes[i - 1].face)
      assert.ok(notes[i].at - notes[i - 1].at >= turn, `${name} ${notes[i].at}`)
    const mirrored = chart(song, level, true)
    assert.ok(notes.every(({ x, face }, i) => x * (face === 'front' ? 1 : -1) > 0 && mirrored[i].x === -x))
  }
})
test('1拍以上空く所では1つの球が行き来し、同じ球を2度打ち返さない', () => {
  for (const [level, notes] of charts) {
    const onward = notes.map(note => note.onward).filter(next => next !== undefined)
    assert.equal(new Set(onward).size, onward.length)
    for (const [i, note] of notes.entries()) {
      if (note.onward !== undefined) assert.ok(note.land < notes[note.onward].from, `${level} ${note.at}`)
      const next = notes[i + 1]
      if (next && next.at - note.at >= 1 && (notes[i - 1]?.at ?? -1) <= note.at - 1) assert.equal(note.onward, next.index, `${level} ${note.at}`)
    }
  }
})
test('球は飛び飛びにならず、弾む拍でちょうど台に触れ、打つ拍で的に重なる', () => {
  for (const [level, notes] of charts) for (const note of notes) {
    assert.deepEqual(Object.values(incomingAt(note, note.from)).map(v => +v.toFixed(6)), Object.values(feedFrom(note)).map(v => +v.toFixed(6)))
    near(incomingAt(note, note.bounce).y, 1.02 + radius, 1e-9, level)
    const at = incomingAt(note, note.at), spot = spotOf(note)
    for (const axis of 'xyz') near(at[axis], spot[axis], 1e-9, level)
    let last = incomingAt(note, note.from), low = 0
    for (let beat = note.from; beat < note.at + 1; beat += 0.01) {
      const now = incomingAt(note, beat)
      assert.ok(Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z) < 0.2, `${level} ${note.at} ${beat}`)
      assert.ok(beat > note.at || now.y >= 1.02 + radius - 1e-9, '台にめり込まない')
      if (last.z < 0 && now.z >= 0) assert.ok(now.y > 1.397 + radius, `ネットを越える ${level} ${note.at}: ${now.y}`)
      if (beat < note.at && now.y < 1.02 + radius + 0.02) low ||= beat
      else if (beat < note.at && low) assert.ok(beat - low < 0.2 || now.y > 1.02 + radius, '弾むのは1度だけ')
      last = now
    }
  }
})
test('返した球は、打った場所から始まり、相手の台に拍で着く。遅れて打っても同じ拍に着く', () => {
  for (const [level, notes] of charts) for (const note of notes) for (const late of [0, 0.15]) {
    const contact = { ...incomingAt(note, note.at + late), beat: note.at + late }, onward = notes[note.onward]
    const start = returnAt(note, contact, 0.5, contact.beat, onward), land = returnAt(note, contact, 0.5, note.land, onward)
    for (const axis of 'xyz') near(start[axis], contact[axis], 1e-9, level)
    near(land.y, 1.02 + radius, 1e-9, level)
    assert.ok(land.z < 0)
  }
})
test('予約する音は時刻の順に並び、来る球はどれも1回だけ弾んで鳴る', () => {
  for (const [, notes, song] of charts) {
    const sounds = drumline(notes, song)
    assert.ok(sounds.every((sound, i) => !i || sound.beat >= sounds[i - 1].beat))
    assert.equal(sounds.filter(({ kind }) => kind === 'table').length, notes.length)
    assert.ok(sounds.every(({ kind, tone }) => kind === 'rubber' || Number.isFinite(tone)))
  }
})

const three = [{ at: 4 }, { at: 6 }, { at: 8 }].map((note, index) => ({ ...note, index, beatMs }))
const at = (beat, ms = 0) => beat * beatMs + ms
test('早い振りは拍まで待って決まり、遅い振りはその場で決まる', () => {
  const judge = referee(three)
  assert.equal(judge.swing(at(4, -50), 'a'), undefined)
  assert.deepEqual(judge.advance(at(4, -1)), [])
  const [first] = judge.advance(at(4, 2))
  assert.equal(first.grade, 'perfect')
  assert.equal(first.shot, 'a')
  assert.equal(judge.swing(at(6, 90), 'b').grade, 'great')
  assert.equal(judge.combo, 2)
})
test('振りかぶりを先に拾っても、拍に近い本当の振りで評価する', () => {
  const judge = referee(three)
  judge.swing(at(4, -160), 'pull')
  judge.swing(at(4, -20), 'swing')
  const [hit] = judge.advance(at(4))
  assert.equal(hit.shot, 'swing')
  assert.equal(hit.grade, 'perfect')
  judge.swing(at(6, -165), 'pull')
  assert.equal(judge.advance(at(6))[0].grade, 'good')
  const better = judge.swing(at(6, 15), 'swing')
  assert.ok(better.again)
  assert.equal(better.grade, 'perfect')
  const { perfect, good, best } = judge.tally
  assert.deepEqual({ perfect, good, best }, { perfect: 2, good: 0, best: 2 })
})
test('音符のない所の振りは無視し、見送りだけがコンボを切る', () => {
  const judge = referee(three)
  assert.equal(judge.swing(at(2)), undefined)
  assert.deepEqual(judge.advance(at(2)), [])
  judge.swing(at(4, 5))
  const [missed] = judge.advance(at(6, 200))
  assert.equal(missed.grade, 'miss')
  assert.equal(judge.combo, 0)
  assert.equal(judge.tally.miss, 1)
})
test('いつも同じだけ遅れる人のズレを覚え、PERFECTに近づける', () => {
  for (const habit of [-110, 90]) {
    const notes = chart(bounce, 'normal'), judge = referee(notes)
    const got = notes.map(note => judge.swing(at(note.at, habit), {}) ?? judge.advance(at(note.at, 1))[0])
    assert.equal(got.at(-1).grade, 'perfect', habit)
    near(judge.offset, habit, 25, 'ズレ')
    assert.equal(judge.tally.miss, 0)
  }
})
test('逆の面で打つと、拍ちょうどでもMISSになり、コンボが切れる', () => {
  const judge = referee([{ at: 4, index: 0, face: 'front' }, { at: 6, index: 1, face: 'back' }, { at: 8, index: 2, face: 'back' }].map(note => ({ ...note, beatMs })))
  assert.equal(judge.swing(at(4, 5), { face: 'front' }).combo, 1)
  const late = judge.swing(at(6, 5), { face: 'front' })
  assert.deepEqual([late.grade, late.wrong, late.combo], ['miss', true, 0])
  judge.swing(at(8, -5), { face: 'front' })
  judge.swing(at(8, -30), { face: 'back' })
  assert.equal(judge.advance(at(8))[0].grade, 'perfect')
  const early = referee([{ at: 4, index: 0, face: 'front', beatMs }])
  early.swing(at(4, -10), { face: 'back' })
  const [missed] = early.advance(at(4))
  assert.deepEqual([missed.grade, missed.wrong], ['miss', true])
  assert.equal(early.swing(at(4, 30), { face: 'front' }), undefined)
})
test('スマホでは、逆の面に見えた振りかぶりのすぐ後に正しい面で振れば、その振りで決まる', () => {
  const notes = [{ at: 4, index: 0, face: 'front' }, { at: 6, index: 1, face: 'front' }].map(note => ({ ...note, beatMs }))
  const judge = referee(notes)
  judge.swing(at(4, -40), { slot: 0, face: 'back' })
  assert.deepEqual(judge.advance(at(4, 20)), [])
  assert.deepEqual((({ grade, combo }) => [grade, combo])(judge.swing(at(4, 40), { slot: 0, face: 'front' })), ['perfect', 1])
  // 正しい面で振り直さなければ、待った後にMISSで決まる。
  assert.equal(judge.swing(at(6, 10), { slot: 0, face: 'back' }), undefined)
  assert.deepEqual(judge.advance(at(6, 100)), [])
  assert.deepEqual(judge.advance(at(6, 121)).map(({ grade, wrong }) => [grade, wrong]), [['miss', true]])
})
test('面が合っていれば、少しのずれでもGOODで返り、コンボが続く', () => {
  const judge = referee([4, 6].map((at, index) => ({ at, index, face: 'front', beatMs })))
  assert.equal(judge.swing(at(4, 100), { face: 'front' }).grade, 'good')
  judge.swing(at(6, -165), { face: 'front' })
  assert.deepEqual(judge.advance(at(6)).map(({ grade, combo }) => [grade, combo]), [['good', 2]])
})
test('点と評価は、うまいほど上がる', () => {
  assert.equal(gradeOf(-60), 'perfect')
  assert.equal(gradeOf(61), 'great')
  assert.equal(gradeOf(171), 'miss')
  const of = (perfect, great, good, miss) => rank({ perfect, great, good, miss }, 10).rank
  assert.deepEqual([of(10, 0, 0, 0), of(9, 0, 0, 1), of(6, 2, 2, 0), of(5, 1, 1, 3), of(1, 1, 1, 7)], ['SS', 'S', 'A', 'B', 'C'])
  assert.equal(bounce.beats % 4, 0)
})
test('コンボが続くほど段階と倍率が上がり、音は段階ごとに下から上り直す', () => {
  assert.deepEqual([0, 19, 20, 59, 60, 99, 100, 170].map(stageOf), [0, 0, 1, 2, 3, 4, 5, 5])
  assert.equal(stageNames.length, 6)
  assert.deepEqual([0, 50, 100, 170].map(multiplierOf), [1, 2, 3, 3])
  for (let combo = 2; combo <= 170; combo++) {
    const step = ladderAt(combo, bounce.climb) - ladderAt(combo - 1, bounce.climb)
    assert.ok(combo % 20 === 1 ? step < 0 : step >= 0, String(combo))
  }
  assert.ok(ladderAt(20, bounce.climb) > ladderAt(19, bounce.climb))
})
test('BURSTの譜面は、どの難しさも曲と同じ48小節あり、最後の一打で終わる', () => {
  for (const { bars } of Object.values(burst.scores)) {
    const rows = bars.split(/\s+/)
    assert.equal(rows.length, 48)
    assert.ok(rows.every(row => /^[-FBS]{16}$/.test(row)))
  }
  for (const [name, notes, song] of charts) {
    assert.ok(notes.at(-1).last && notes.at(-1).drop, name)
    assert.ok(notes.every(({ tone }) => tone >= 60 && tone <= 91), name)
    assert.ok(song.beats - 3 > song.parts.end)
  }
  // かんたんを全部つなぐと、最後の一打がちょうど100コンボになる。
  assert.equal(chart(burst, 'easy').length, 100)
})
test('BURSTは同じ小節の頭どうしでつなぎ、曲が途切れない', () => {
  const [first, second] = burst.cuts
  assert.equal(second.at, first.at + first.to - first.from)
  assert.equal((first.to - second.from) % 16, 0)
  assert.ok(second.at + second.to - second.from > burst.parts.end)
})
test('半拍ごとの連打で1つ見送っても、続きを正しく打てる', () => {
  const notes = [4, 4.5, 5, 5.5, 6].map((at, index) => ({ at, index, beatMs: burst.beatMs })), judge = referee(notes), got = []
  const time = beat => beat * burst.beatMs
  got.push(judge.swing(time(4), {}))
  // 2つ目を振らず、3つ目からは10ミリ秒早い。
  for (const beat of [5, 5.5, 6]) {
    const now = time(beat) - 10, passed = judge.pass(now)
    got.push(...judge.advance(now), ...passed ? [passed] : [])
    judge.swing(now, {})
    got.push(...judge.advance(time(beat)))
  }
  assert.deepEqual(got.map(({ grade }) => grade), ['perfect', 'miss', 'perfect', 'perfect', 'perfect'])
})
