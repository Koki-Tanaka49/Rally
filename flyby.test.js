import test from 'node:test'
import assert from 'node:assert/strict'
import { flyby } from './public/flyby.js'

const dt = 1 / 60
function run(plane, seconds, rest, from = 0, watch = () => {}) {
  let launches = 0
  for (let t = from; t < from + seconds; t += dt) {
    if (plane.step(t, dt, rest)) launches++
    watch(t)
  }
  return launches
}

test('飛行機は、ラリー中には飛び始めない', () => {
  const plane = flyby()
  assert.equal(run(plane, 60, false), 0)
  assert.equal(plane.shown, false)
})
test('得点の合間が長ければ、間を空けて何度も横切る', () => {
  const plane = flyby(), seen = []
  const launches = run(plane, 60, true, 0, () => plane.shown && seen.push(plane.x))
  assert.equal(launches, 3)
  assert.ok(Math.max(...seen) > 20 && plane.lift === 0)
})
test('相手の後ろに来る前に球を打ち始めたら、2秒以内に画面の上へ抜ける', () => {
  for (const before of [0.5, 2, 3.5, 5]) {
    const plane = flyby()
    run(plane, before, true)
    assert.ok(plane.shown)
    run(plane, 2, false, before)
    assert.ok(!plane.shown || plane.lift > 3.5, `${before}秒後: ${plane.lift}`)
  }
})
test('相手の後ろを過ぎていれば、まっすぐ飛び去る', () => {
  const plane = flyby()
  run(plane, 5.5, true)
  run(plane, 1, false, 5.5)
  assert.equal(plane.lift, 0)
})
