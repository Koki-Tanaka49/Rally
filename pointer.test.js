import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion } from 'three'
import { aim, heading } from './public/pointer.js'

const rad = Math.PI / 180
// yaw は右、pitch は上、roll は持ち手のひねり。0, 0 で画面を上にして先を正面に向ける。
const pose = (yaw, pitch, roll = 0) => new Quaternion().setFromEuler(new Euler(0, -yaw * rad, 0))
  .multiply(new Quaternion().setFromEuler(new Euler((pitch - 90) * rad, 0, 0)))
  .multiply(new Quaternion().setFromEuler(new Euler(0, roll * rad, 0))).toArray()
/** 60Hzで同じ向きを送り続け、最後の位置を返す。 */
function hold(pointer, clock, ms, ...angles) {
  let spot
  for (let t = 0; t < ms; t += 16) spot = pointer.update(pose(...angles), clock.now += 16)
  return spot
}
const near = (actual, expected, margin = 0.02) => assert.ok(Math.abs(actual - expected) < margin, `${actual} ≠ ${expected}`)

test('スマホの先の向きを読み、持ち手をひねっても変わらない', () => {
  for (const roll of [0, 60, -90]) {
    const { yaw, pitch } = heading(pose(12, -8, roll))
    near(yaw, 12)
    near(pitch, -8)
  }
})
test('立てている間は出さず、画面に向けて止まった所を中央にする', () => {
  const pointer = aim(), clock = { now: 0 }
  assert.equal(hold(pointer, clock, 500, 0, 85), undefined)
  const spot = hold(pointer, clock, 400, 20, 15)
  near(spot.x, 0)
  near(spot.y, 0)
  const moved = hold(pointer, clock, 1500, 28.5, 18.4)
  near(moved.x, 0.5)
  near(moved.y, -0.2)
  assert.equal(hold(pointer, clock, 100, 28.5, 80), undefined)
  near(hold(pointer, clock, 400, -30, 0).x, 0)
})
test('ボタンで中央に戻し、端を越えて振った後もすぐに戻せる', () => {
  const pointer = aim(), clock = { now: 0 }
  hold(pointer, clock, 400, 0, 0)
  assert.equal(hold(pointer, clock, 1500, 50, 0).x, 1)
  // 端から9度だけ遊びがあり、そこから戻すと動き出す。
  near(hold(pointer, clock, 1500, 24, 0).x, 0)
  hold(pointer, clock, 800, 30, 5)
  pointer.recenter()
  near(hold(pointer, clock, 200, 30, 5).x, 0)
})
test('真後ろをまたいでも飛ばず、手ぶれを抑えて速い動きに付いていく', () => {
  const pointer = aim(), clock = { now: 0 }
  hold(pointer, clock, 400, 178, 0)
  near(hold(pointer, clock, 1500, -176, 0).x, 6 / 17)
  const still = aim(), time = { now: 0 }
  hold(still, time, 400, 0, 0)
  let widest = 0
  for (let i = 0; i < 120; i++) widest = Math.max(widest, Math.abs(still.update(pose(i % 2 ? 0.3 : -0.3, 0), time.now += 16).x))
  assert.ok(widest < 0.012, String(widest))
  near(hold(still, time, 100, 17, 0).x, 1, 0.12)
})
