import assert from 'node:assert/strict'
import test from 'node:test'
import { eyes, eyeField, eyeHeight, pullBack, stepBack } from './public/eyes.js'

const wide = 16 / 9
const frames = (eye, count, foot, ball, turn, aspect = wide) => {
  let seen
  for (let i = 0; i < count; i++) seen = eye.step(1 / 60, foot, ball, turn, aspect)
  return seen
}
/** 球が画面のどこに映るか。端が1。 */
function place({ x, y, z, pitch, yaw, field }, ball, aspect) {
  const dx = ball.x - x, dy = ball.y - y, dz = ball.z - z
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw), ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw)
  const up = dy * Math.cos(pitch) - ahead * Math.sin(pitch), deep = ahead * Math.cos(pitch) + dy * Math.sin(pitch)
  const tan = Math.tan(field * Math.PI / 360)
  return { x: right / deep / tan / aspect, y: up / deep / tan, deep }
}

test('一人称の目は選手の後ろに立ち、体が上下しても高さを変えない', () => {
  const eye = eyes()
  const seen = frames(eye, 60, { x: 0.4, y: 0.7, z: 3.4 }, { x: 0, y: 1.3, z: -2 }, {})
  assert.equal(seen.y, eyeHeight)
  assert.ok(seen.z > 3.4 && seen.z < 4.2)
  assert.ok(Math.abs(seen.yaw) < 0.12)
})

test('台のどこへ来た球も、打つまで視界に残る', () => {
  for (const aspect of [wide, 0.89]) for (const x of [-1.6, 0, 1.6]) for (const z of [-2, 0, 1.5, 2.4, 3]) {
    const ball = { x, y: 1.35, z }
    const seen = frames(eyes(), 60, { x: x * 0.6, z: 3.3 }, ball, { chasing: true }, aspect)
    const at = place(seen, ball, aspect)
    assert.ok(at.deep > 0.5 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1, JSON.stringify({ aspect, x, z, at }))
  }
})

test('自分のトスは、いちばん高い所でも視界に残る', () => {
  for (const aspect of [wide, 0.89]) {
    const eye = eyes(), foot = { x: 0.4, z: 3.5 }
    frames(eye, 60, foot, { x: 0, y: 1.62, z: 2.72 }, { serving: true }, aspect)
    const top = { x: 0, y: 4, z: 2.72 }
    const at = place(frames(eye, 26, foot, top, { serving: true, tossing: true }, aspect), top, aspect)
    assert.ok(at.y > 0 && at.y < 1, JSON.stringify(at))
  }
})

test('通り過ぎた球と決着のついた球は追わず、相手のコートへ視線を戻す', () => {
  const eye = eyes(), foot = { x: 0, z: 3.3 }
  frames(eye, 30, foot, { x: 1, y: 1.2, z: 2.5 }, { chasing: true })
  const seen = frames(eye, 90, foot, { x: 4, y: 0.1, z: 6 }, { over: true })
  assert.ok(Math.abs(seen.yaw) < 0.05 && Math.abs(seen.pitch + 13 * Math.PI / 180) < 0.02)
})

test('細い画面では画角を広げる', () => {
  assert.equal(eyeField(wide), 60)
  assert.ok(eyeField(0.89) > 70)
  assert.ok(eyeField(0.4) <= 78)
})

test('決め動作では体の後ろへなめらかに離れ、終わると目の位置へ戻る', () => {
  const leave = stepBack(), path = []
  for (let i = 0; i < 90; i++) path.push(leave.step(1 / 60, { showing: true }))
  for (let i = 0; i < 90; i++) path.push(leave.step(1 / 60, { showing: false }))
  assert.equal(path[89], 1)
  assert.equal(path.at(-1), 0)
  for (let i = 1; i < path.length; i++) assert.ok(i < 90 ? path[i] >= path[i - 1] : path[i] <= path[i - 1])
  // 動き出しでも途中でも、1コマで飛ばない。
  for (let i = 1; i < path.length; i++) assert.ok(Math.abs(path[i] - path[i - 1]) < 0.06)
  assert.ok(path[0] < 0.02)
})

test('球が来たら、離れた途中からでもすぐ目の位置へ戻る', () => {
  const leave = stepBack()
  for (let i = 0; i < 25; i++) leave.step(1 / 60, { showing: true })
  let at
  for (let i = 0; i < 27; i++) at = leave.step(1 / 60, { showing: false, hurry: true })
  assert.ok(at < 0.02, String(at))
})

test('離れた視点には、宙返りの頂点から足元まで全身が映る', () => {
  for (const aspect of [wide, 0.89, 0.46]) for (const x of [-1.6, 0, 1.6]) {
    const foot = { x, z: 3.6 }, seen = frames(eyes(), 1, foot, { x: 0, y: 1.3, z: -2 }, {}, aspect)
    assert.equal(pullBack(seen, foot, 0, aspect), seen)
    for (const [dx, y] of [[0, 0], [0, 3.4], [-0.9, 1.8], [0.9, 1.8]]) {
      const at = place(pullBack(seen, foot, 1, aspect), { x: x + dx, y, z: foot.z }, aspect)
      assert.ok(Math.abs(at.x) < 1 && Math.abs(at.y) < 1, JSON.stringify({ aspect, x, dx, y, at }))
    }
  }
})
