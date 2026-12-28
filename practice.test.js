import test from 'node:test'
import assert from 'node:assert/strict'
import { flight, handZ, smashPreview, bounceAt } from './public/physics.js'
import { fault, judge, lessonBall, lessons, missed } from './public/practice.js'

const duration = 0.8
const incoming = { bounce: duration * bounceAt, hand: duration }
const forehand = { power: 0.6, face: 'front', direction: -1, aim: 0.2, twist: 0, brush: 0, sideTilt: 0, lift: 0 }
function hit(name, at, change, stroke, ball = incoming) {
  const shot = { ...forehand, ...change }
  return judge(name, { shot, at, incoming: ball, path: flight({ x: 0.5, y: 1.5, z: handZ }, 0, shot, 0, stroke) })
}

test('白い輪が重なる時刻から、早い・遅いを段階で伝える', () => {
  const words = [600, 700, 800, 900, 1000].map(at => hit('fore', at).word)
  assert.deepEqual(words, ['早い', '少し早い', 'ぴったり', '少し遅い', '遅い'])
  assert.equal(hit('fore', 750).word, 'ぴったり')
  assert.equal(hit('fore', 749).word, '少し早い')
  assert.equal(hit('fore', 800).place, 0)
  assert.ok(hit('fore', 740).place < -0.2 && hit('fore', 0).place === -1)
})
test('フォアとバックは、面とタイミングが合えば成功にする', () => {
  assert.equal(hit('fore', 800).perfect, true)
  assert.deepEqual([hit('fore', 700).good, hit('fore', 700).perfect], [true, false])
  assert.equal(hit('fore', 600).good, false)
  assert.equal(hit('back', 800).good, false)
  assert.equal(hit('back', 800, { face: 'back', direction: 1 }).good, true)
})
test('スマッシュは、振りの強さと向きの理由を伝える', () => {
  assert.equal(hit('smash', 800, {}, 'smash').good, true)
  assert.deepEqual(hit('smash', 800, { power: 0.1 }).tip, ['もう少し強く振ろう'])
  assert.deepEqual(hit('smash', 800, { direction: 1 }).tip, ['{0}振ろう', ['右から左へ']])
  assert.deepEqual(hit('smash', 700).tip, ['輪が球に重なるまで待とう'])
})
test('カットとカーブは、技が出たかで成功を決める', () => {
  assert.equal(hit('cut', 800, { brush: -0.8 }).good, true)
  assert.equal(hit('cut', 800).good, false)
  assert.equal(hit('curve', 800, { twist: 0.8 }).good, true)
  assert.deepEqual(hit('curve', 800).tip, ['打つ直前に手首をひねろう'])
})
test('台に入らない球は、成功にせず理由を後で伝える', () => {
  const shot = { ...forehand, lift: -0.8 }
  const path = flight({ x: 0.5, y: 1.5, z: handZ }, 0, shot)
  assert.equal(path.result, 'ネット')
  const verdict = judge('fore', { shot, at: 800, incoming, path })
  assert.deepEqual([verdict.good, verdict.tip], [false, undefined])
  assert.equal(fault('ネット').word, 'ネット')
})
test('練習の球は毎回同じで、浮き球は左右どちらの利き手でもスマッシュできる', () => {
  for (const lesson of Object.values(lessons)) for (const left of [false, true]) {
    const { drive, trajectory } = lessonBall(lesson, left)
    if (drive) assert.equal(Math.sign(drive.x), Math.sign(lesson.x) * (left ? -1 : 1))
    else {
      assert.equal(trajectory.result, 'イン')
      assert.ok(smashPreview(trajectory, 0))
      const lob = { bounce: trajectory.impact, hand: trajectory.receiveAt, second: trajectory.second, smashAt: trajectory.smashAt }
      assert.equal(hit('lob', trajectory.smashAt * 1000, {}, 'smash', lob).perfect, true)
      assert.equal(hit('lob', trajectory.impact * 1000 - 120, {}, undefined, lob).word, '少し早い')
    }
  }
})
test('振らなかった球では、利き手に合わせて打ち方を伝える', () => {
  assert.deepEqual(missed('fore', undefined, false).tip[1], ['右から左へ'])
  assert.deepEqual(missed('fore', undefined, true).tip[1], ['左から右へ'])
  assert.equal(missed('fore', 'early').word, '早すぎ')
})
