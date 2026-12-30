import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fit, imageIn, place, slots } from './public/slots.js'

test('絵を入れた広告面だけが替わり、省くと元に戻る', () => {
  const image = { width: 10, height: 10 }
  place('arena', image)
  assert.equal(imageIn('arena'), image)
  assert.equal(imageIn('space-ufo'), undefined)
  place('arena')
  assert.equal(imageIn('arena'), undefined)
  assert.throws(() => place('moon', image), /Unknown slot/)
})
test('絵は比を保ったまま、広告面からはみ出さない', () => {
  assert.deepEqual(fit({ width: 200, height: 100 }, 100, 100), { x: 0, y: 25, w: 100, h: 50 })
  assert.deepEqual(fit({ naturalWidth: 50, naturalHeight: 100, width: 1, height: 1 }, 300, 200), { x: 100, y: 0, w: 100, h: 200 })
})
test('一覧にある広告面は、すべて会場のどこかに使われている', () => {
  const code = ['stage', 'tokyo', 'carriers'].map(file => readFileSync(`public/${file}.js`, 'utf8')).join()
  for (const name of Object.keys(slots)) assert.ok(code.includes(`'${name}'`), name)
})
