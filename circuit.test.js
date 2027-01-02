import test from 'node:test'
import assert from 'node:assert/strict'
import { circuit, span } from './public/circuit.js'

test('周回路は途切れず、左右の端の内側を回り続ける', () => {
  for (const [left, right] of [[-16, 11], [-9, 5]]) {
    const at = circuit(left, right, -26, 3.5), step = 0.05
    let last = at(0), lowest = 99, highest = -99
    for (let d = step; d < 200; d += step) {
      const here = at(d), moved = Math.hypot(here.x - last.x, here.z - last.z)
      assert.ok(Math.abs(moved - step) < 1e-3, `${d}: ${moved}`)
      // 向きは、いつも進んだ方を向く。
      assert.ok(here.dx * (here.x - last.x) + here.dz * (here.z - last.z) > 0.99 * step)
      lowest = Math.min(lowest, here.x)
      highest = Math.max(highest, here.x)
      last = here
    }
    assert.ok(lowest >= left - 1e-9 && lowest < left + 0.01)
    assert.ok(highest <= right + 1e-9 && highest > right - 0.01)
  }
})
test('画面に収まる範囲は、縦長の画面でも空かない', () => {
  for (const aspect of [0.46, 0.75, 1, 1.78, 2.2, 3]) for (const z of [-6, -15, -27, -36]) {
    const [left, right] = span(z, aspect)
    assert.ok(left < -2 && right > 2, `${aspect} ${z}: ${left} ${right}`)
  }
})
