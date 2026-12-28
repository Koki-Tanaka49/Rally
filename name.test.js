import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gameName, named, paintings, paintName } from './public/name.js'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

test('画面の題名はすべて name.js の名前になる', () => {
  for (const file of ['public/index.html', 'public/phone.html']) {
    assert.ok(!read(file).includes(gameName), file)
    for (const painted of [true, false]) {
      const page = named(read(file), painted)
      assert.doesNotMatch(page, /\{\{|undefined/)
      assert.match(page, new RegExp(`<title>${gameName} • `))
      assert.equal(paintings.some(name => page.includes(name)), painted)
    }
  }
  for (const file of ['athlete.js', 'english.js', 'equipment.js', 'game.js', 'stage.js'])
    assert.ok(!read('public/' + file).includes(`'${gameName}'`), file)
})
test('会場や用具に書く名前は、決めた幅に収まる', () => {
  const drawn = []
  const canvas = {
    measureText(text) { return { width: text.length * parseFloat(/([\d.]+)px/.exec(this.font)[1]) * 0.7 } },
    fillText(...args) { drawn.push(args) },
  }
  assert.ok(paintName(canvas, '900', 50, 0, 100, 1e4) > 120)
  assert.ok(Math.abs(paintName(canvas, '900', 50, 0, 100, 120) - 120) < 1e-6)
  assert.deepEqual(drawn[0], [gameName, 0, 100])
  assert.ok(drawn[1][2] < 100)
})
