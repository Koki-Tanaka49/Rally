import test from 'node:test'
import assert from 'node:assert/strict'
import { recorder, shot, timeline } from './public/replay.js'

// 描画ライブラリーを使わずに、覚える側が必要とする形だけをまねる。
function tuple(...names) {
  return {
    set(...values) { names.forEach((name, i) => { this[name] = values[i] }); return this },
    toArray(out, at = 0) { names.forEach((name, i) => { out[at + i] = this[name] }) },
    normalize() {
      const size = Math.hypot(...names.map(name => this[name]))
      for (const name of names) this[name] /= size
      return this
    },
  }
}
const node = () => ({
  position: tuple('x', 'y', 'z').set(0, 0, 0), quaternion: tuple('x', 'y', 'z', 'w').set(0, 0, 0, 1), scale: tuple('x', 'y', 'z').set(1, 1, 1),
  traverse(visit) { visit(this) },
})
const near = (a, b, slack = 1e-4) => assert.ok(Math.abs(a - b) < slack, `${a} ≠ ${b}`)
const point = (x, y, z) => tuple('x', 'y', 'z').set(x, y, z)

test('覚えた姿勢をコマの間も補間して戻す', () => {
  const part = node(), tape = recorder()
  tape.watch([part])
  for (let i = 0; i <= 10; i++) {
    part.position.set(i, 2 * i, 0)
    part.quaternion.set(0, Math.sin(i / 20), 0, Math.cos(i / 20))
    tape.record(1000 + 20 * i, point(i, 0, 0))
  }
  tape.pose(1050)
  near(part.position.x, 2.5)
  near(part.position.y, 5)
  near(2 * Math.asin(part.quaternion.y), 0.25)
  near(Math.hypot(part.quaternion.y, part.quaternion.w), 1)
})
test('同じ向きを表す符号違いの姿勢の間で、逆回りしない', () => {
  const part = node(), tape = recorder()
  tape.watch([part])
  tape.record(0, point(0, 0, 0))
  part.quaternion.set(0, 0, 0, -1)
  tape.record(20, point(0, 0, 0))
  tape.pose(10)
  near(Math.abs(part.quaternion.w), 1)
})
test('長い試合でも、直近の3秒以上だけを残す', () => {
  for (const interval of [4, 7, 1000 / 60, 34]) {
    const tape = recorder()
    tape.watch([node()])
    for (let now = 0; now < 20000; now += interval) tape.record(now, point(now, 0, 0))
    assert.ok(tape.end > 19900)
    assert.ok(tape.end - tape.start > 3000 && tape.end - tape.start < 12000)
    near(tape.ball(19000, Infinity).x, 19000, 0.01)
  }
})
test('打つ直前の球は、次のコマではなく打点へつながる', () => {
  const tape = recorder()
  tape.watch([node()])
  tape.record(0, point(0, 0, 0))
  tape.record(20, point(-5, 0, 0))
  near(tape.ball(10, 10, point(1, 0, 0)).x, 1)
  near(tape.ball(5, 10, point(1, 0, 0)).x, 0.5)
})
test('リプレイは打点で最も遅く、滞空が長くても6秒以内に終わる', () => {
  for (const flight of [250, 700, 1300, 2200]) {
    const hit = 5000, time = timeline({ start: 0, end: 60000, hit, point: hit + flight })
    assert.ok(time.duration > 3000 && time.duration < 6000, `${flight}: ${time.duration}`)
    assert.ok(time.from < hit && time.to > hit + flight)
    assert.ok(time.hitAt < time.cutAt && time.cutAt < time.duration)
    near(time.at(time.hitAt), hit, 1)
    near(time.at(time.duration + 500), time.to)
    const speed = ms => time.at(ms + 10) - time.at(ms)
    assert.ok(speed(time.hitAt) < 1)
    for (let ms = 0; ms < time.duration - 10; ms += 10) assert.ok(speed(ms) > 0 && speed(ms) < 10.001)
  }
})
test('カメラは背景のある奥を向き、ネットと打った人のラケットを避ける', () => {
  for (const x of [-1.8, 0, 1.8]) for (const z of [1.3, 2.4, 4.4]) for (const ms of [0, 1500, 2000, 4000]) {
    const front = ms <= 1500
    const contact = { x, y: 1.4, z: front ? -z : z }, hitter = { x: x * 0.7, z: contact.z - 0.5 }
    const { eye, aim, fov } = shot(front, { ms, cut: 1600, hit: 1500, duration: 4000, contact, ball: { x, y: 1.2, z: -1 }, hitter, receiver: { x: -x, y: 0, z: -3.2 } })
    assert.ok(eye[2] - aim[2] > 1, '奥を向く')
    assert.ok(Math.abs(eye[0] - aim[0]) < (eye[2] - aim[2]) * 1.3, '横を向きすぎない')
    assert.ok(front ? eye[2] < -0.1 : eye[2] < Math.max(0.81, z - 0.4))
    assert.ok(eye[1] > 1.2 && fov > 20 && fov < 60)
  }
})
