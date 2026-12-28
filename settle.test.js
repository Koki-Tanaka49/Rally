import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { registerHooks } from 'node:module'

registerHooks({ resolve: (name, context, next) => next(name === './three.module.js' ? 'three' : name, context) })
const { settle, settleTurn } = await import('./public/settle.js')
const dt = 1 / 60, limit = 120, omega = 24

test('なめらかな動きは、遅れずにそのまま通る', () => {
  const step = settle()
  for (let i = 0; i < 120; i++) {
    const want = new Vector3(1 - Math.cos(i * dt * 3), Math.cos(i * dt * 2), 0)
    assert.ok(step(want.clone(), dt, limit, omega).distanceTo(want) < 1e-6, i)
  }
})

test('急な飛びは何コマかに分けて動き、0.4秒以内に目標へ追いつく', () => {
  const step = settle(), last = new Vector3()
  let fastest = 0, now
  for (let i = 0; i < 60; i++) {
    now = step(new Vector3(i < 10 ? 0 : 1, 0, 0), dt, limit, omega)
    fastest = Math.max(fastest, now.distanceTo(last))
    last.copy(now)
    if (i === 34) assert.ok(Math.abs(now.x - 1) < 0.03, now.x)
  }
  assert.ok(fastest < 0.3, fastest)
  assert.ok(Math.abs(now.x - 1) < 1e-3)
})

test('大きく離れた瞬間移動と reset のあとは、すぐに目標へ移る', () => {
  const step = settle(2)
  step(new Vector3(), dt, limit, omega)
  assert.equal(step(new Vector3(5, 0, 0), dt, limit, omega).x, 5)
  step.reset()
  assert.equal(step(new Vector3(4, 0, 0), dt, limit, omega).x, 4)
})

test('向きの急な変化もならし、同じ向きに落ち着く', () => {
  const step = settleTurn(), up = new Vector3(0, 1, 0), last = new Quaternion(), goal = new Quaternion().setFromAxisAngle(up, 2)
  let fastest = 0, now
  for (let i = 0; i < 90; i++) {
    now = step(i < 10 ? new Quaternion() : goal.clone(), dt, limit, omega)
    assert.ok(Number.isFinite(now.x + now.y + now.z + now.w))
    fastest = Math.max(fastest, now.angleTo(last))
    last.copy(now)
  }
  assert.ok(fastest < 0.6, fastest)
  assert.ok(now.angleTo(goal) < 1e-2)
})
