import test from 'node:test'
import assert from 'node:assert/strict'
import { draw, advance } from './public/tournament.js'

const entries = Array.from({ length: 9 }, (_, i) => ({ name: '選手' + i, left: i % 2 === 0 }))
test('空白、同名、長すぎる名前、人数の範囲外は抽選しない', () => {
  for (const name of [' ', ' 選手0 ', '123456789'])
    assert.equal(draw([entries[0], { name }]), undefined)
  for (const n of [0, 1, 9]) assert.equal(draw(entries.slice(0, n)), undefined)
})

for (let n = 2; n <= 8; n++) test(n + '人で全員出場し、初戦のみ不戦勝、重複進行なし', () => {
  const rounds = draw(entries.slice(0, n))
  const lost = new Set()
  for (const match of rounds.flat()) {
    if (match.winner) {
      assert.ok(rounds[0].includes(match))
      continue
    }
    const [a, b] = match.pair
    assert.ok(a && b && a !== b && !lost.has(a) && !lost.has(b))
    advance(rounds, match, 1)
    advance(rounds, match, 0)
    assert.equal(match.winner, b)
    lost.add(a)
  }
  assert.equal(lost.size, n - 1)
  assert.deepEqual([...lost, rounds.at(-1)[0].winner].sort((a, b) => a.name.localeCompare(b.name)), entries.slice(0, n))
})
