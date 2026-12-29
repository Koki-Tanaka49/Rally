import test from 'node:test'
import assert from 'node:assert/strict'
import { bend, drawTrial, gimmicks, Trial, trialLength, trialRate, trialSize } from './public/gimmicks.js'
import { cpuLevels, cpuReceive, drivePath, flight, handZ, toss } from './public/physics.js'
import { Duel } from './public/duel.js'

const names = Object.keys(gimmicks)
const cycle = (...values) => { let i = 0; return () => values[i++ % values.length] }
const drive = (duration = 0.67) => drivePath(0.4, -1, -2.4, 1.55, duration)
const shot = { power: 0.55, brush: 0, face: 'front', left: false, direction: -1, aim: 0.375, twist: 0, sideTilt: 0, lift: 0 }
const hitter = { x: 0, y: 1.55, z: 2.4 }

test('ギミックは初球から6割で始まり、8回続く。対人は5回から3割', () => {
  assert.equal(drawTrial(1, { random: () => trialRate.solo }), undefined)
  assert.equal(drawTrial(1, { random: cycle(0.1) }).until, 1 + trialLength)
  assert.equal(drawTrial(4, { solo: false, random: () => 0 }), undefined)
  assert.equal(drawTrial(5, { solo: false, random: () => trialRate.duel }), undefined)
  assert.ok(drawTrial(5, { solo: false, random: () => 0 }))
})

test('30回から2つ、CPU相手の50回からは3つが、別の系統から重なる', () => {
  assert.deepEqual([1, 29, 30, 49, 50].map(n => trialSize(n)), [1, 1, 2, 2, 3])
  assert.equal(trialSize(80, false), 2)
  for (let i = 0; i < 3000; i++) {
    const trial = drawTrial(60, { random: () => Math.random() * 0.999 })
    if (!trial) continue
    assert.equal(new Set(trial.names.map(name => gimmicks[name].kind)).size, 3)
    for (const pair of [['dark', 'decoys'], ['dark', 'vanish'], ['glitch', 'vanish'], ['ink', 'vanish']])
      assert.ok(!pair.every(name => trial.has(name)))
  }
})

test('最近出たものを避けて全種類が出る。スマッシュ連打はCPU相手だけ', () => {
  for (const solo of [true, false]) {
    const seen = new Set()
    let recent = []
    for (let i = 0; i < 4000; i++) {
      const trial = drawTrial(10, { solo, recent })
      if (!trial) continue
      assert.ok(!recent.includes(trial.names[0]))
      recent = [...trial.names, ...recent].slice(0, 9)
      seen.add(trial.names[0])
    }
    assert.deepEqual([...seen].sort(), names.filter(name => solo || !gimmicks[name].cpu).sort())
  }
})

test('球の動きを変えても、始点と弾む場所と手元に届く場所は変わらない', () => {
  const close = (a, b) => { for (const key of ['x', 'y', 'z']) assert.ok(Math.abs(a[key] - b[key]) < 1e-3, key) }
  for (const name of names) for (const { duration } of Object.values(cpuLevels)) for (let i = 0; i < 40; i++) {
    const plain = drive(duration), trial = new Trial([name], 9)
    const path = trial.blown(trial.incoming(plain))
    close(path.at(0), plain.at(0))
    close(path.at(path.impact), plain.at(plain.impact))
    close(path.at(path.receiveAt), plain.at(plain.receiveAt))
    assert.ok(path.impact >= 0.259 && path.impact < path.receiveAt && path.receiveAt < path.second)
    // 途中で戻らず、必ず前へ進む。
    for (let t = 0.02, z = path.at(0).z; t < path.second; t += 0.02) {
      const next = path.at(t).z
      assert.ok(next <= z + 1e-9)
      z = next
    }
  }
})

test('時間停止の間、球は同じ場所にとどまる', () => {
  const path = new Trial(['freeze'], 9).incoming(drive())
  const [from, to] = path.frozen
  assert.ok(to - from >= 0.28 && to < path.impact)
  assert.deepEqual(path.at(from + 0.01), path.at(to - 0.01))
})

test('暴風では、風下へ打つと外れ、逆へ打てば入る。基本の球筋は変わらない', () => {
  for (const breeze of [-1, 1]) {
    const trial = new Trial(['wind'], 9)
    trial.breeze = breeze
    const hit = (slot, direction, power = 0.75) => flight(hitter, 0, { ...shot, power, direction }, 0, undefined, 0, trial.gust(slot))
    assert.equal(hit(0, breeze).result, 'アウト')
    assert.equal(hit(0, -breeze).result, 'イン')
    assert.equal(hit(1, breeze).result, 'イン')
    const { x } = hit(0, -breeze).at(hit(0, -breeze).impact)
    const calm = flight(hitter, 0, { ...shot, power: 0.75, direction: -breeze })
    assert.ok(Math.abs(x - calm.at(calm.impact).x - trial.gust(0)) < 1e-6)
  }
  const level = cpuLevels.easy
  const wide = flight({ ...hitter, x: 1.4 }, 0, { ...shot, direction: -1 }, 0, undefined, 0, 1.25)
  assert.ok(cpuReceive(level, -1, wide, 0, true, 0.9).reachable)
})

test('台のギミックでは、端へ速く振られても正しい側へ振れば返る', () => {
  for (const name of ['wind', 'lava']) for (const x of [-2.1, 0, 2.1]) for (const vx of [-6, 0, 6]) for (const power of [0.4, 0.8]) {
    const trial = new Trial([name], 9)
    const good = name === 'wind' ? -Math.sign(trial.gust(0)) : -trial.sides[0]
    const swing = direction => trial.judge(0, flight({ ...hitter, x }, vx, trial.aim({ ...shot, power, direction }, x, vx), 0, undefined, 0, trial.gust(0)))
    assert.equal(swing(good).result, 'イン', `${name} ${x} ${vx} ${power}`)
    if (!x && !vx) assert.equal(swing(-good).result, 'アウト')
  }
})

test('溶岩に落ちた返球だけが失敗し、危ない側は2球ごとに入れ替わる', () => {
  const trial = new Trial(['lava'], 9)
  trial.sides = [1, -1]
  const hit = direction => flight(hitter, 0, { ...shot, direction })
  assert.equal(trial.judge(0, hit(1)).burnt, true)
  assert.equal(trial.judge(0, hit(1)).result, 'アウト')
  assert.equal(trial.judge(0, hit(-1)).result, 'イン')
  assert.equal(trial.judge(1, hit(-1)).result, 'アウト')
  trial.land(0, true)
  assert.deepEqual(trial.sides, [1, -1])
  trial.land(0, true)
  assert.deepEqual(trial.sides, [-1, -1])
})

test('ギミック中は受付が短くなり、2度目の空振りからは構え直す', () => {
  const rally = trial => {
    const duel = new Duel()
    duel.challenge = true
    duel.trial = trial
    duel.toss(0, 0)
    duel.swing(0, shot, 700)
    duel.advance(toss.reachMs + 1)
    assert.equal(duel.phase, 'flight')
    return duel
  }
  const early = duel => duel.since + duel.path.impact * 1000 - 180
  const calm = rally()
  calm.swing(1, shot, early(calm))
  assert.ok(calm.pending)
  const hard = rally(new Trial(['mirror'], 99))
  const at = early(hard)
  hard.swing(1, shot, at)
  assert.equal(hard.pending, undefined)
  hard.swing(1, shot, at + 10)
  hard.swing(1, shot, at + 180)
  assert.equal(hard.pending, undefined)
  const once = rally(new Trial(['mirror'], 99))
  once.swing(1, shot, at)
  once.swing(1, shot, at + 180)
  assert.ok(once.pending)
})

test('CPUの通常返球は、手元に向かって一度だけ弾む', () => {
  const path = drive()
  assert.equal(path.result, 'イン')
  assert.ok(Math.abs(path.at(path.receiveAt).z + handZ) < 1e-9)
  const same = bend(path, t => t)
  assert.ok(Math.abs(same.impact - path.impact) < 1e-6)
})
