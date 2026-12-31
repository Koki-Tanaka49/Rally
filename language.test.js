import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { english } from './public/english.js'
import { named } from './public/name.js'
import { screenFeedback } from './public/input.js'

const japanese = /[ぁ-んァ-ヶ一-龠]/
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
// 画面に出ない、打球の判定結果
const internal = ['イン', 'レット', '自陣に落下']

function htmlLines(file) {
  const html = named(read(file)).replace(/<!--.*?-->|<svg.*?<\/svg>/gs, '')
  return [...html.matchAll(/>([^<]+)|(?:aria-label|title|alt|placeholder)="([^"]*)"/g)].map(m => (m[1] ?? m[2]).trim())
}
function scriptLines(file) {
  const code = read(file).replace(/^\s*(\/\/|\/\*\*).*$/gm, '').replace(/^.*(console\.|new Error).*$/gm, '')
  const lines = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map(m => m[1].replaceAll('\\n', '\n'))
  // スマホの丸いボタンでは「・」の位置で改行する。
  return lines.map(line => /再接続$|再試行$|接続中$/.test(line) && !(line in english) ? line.replace('・', '\n') : line)
}
const used = [
  ...['public/index.html', 'public/phone.html'].flatMap(htmlLines),
  ...['public/game.js', 'public/catalog.js', 'public/locker.js', 'public/practice.js', 'public/rhythm.js', 'public/songs.js', 'public/gimmicks.js', 'public/notices.js', 'public/slots.js', 'public/phone.js', 'public/welcome.js', 'public/connection.js', 'web/connection.js'].flatMap(scriptLines),
].filter(line => japanese.test(line) && line !== '日本語' && !internal.includes(line))

test('画面に出る日本語には、すべて英訳がある', () => {
  assert.deepEqual([...new Set(used)].filter(line => !(line in english)), [])
})
test('持ち方の説明にも、すべて英訳がある', () => {
  const missing = read('public/guide.js').replace(/^\s*\/\/.*$/gm, '').split(/['`<>]|\$\{.*?\}|"/)
    .map(line => line.trim()).filter(line => japanese.test(line) && !(line in english))
  assert.deepEqual(missing, [])
})
test('英訳には日本語が残らず、値の入る場所が原文とそろう', () => {
  for (const [source, line] of Object.entries(english)) {
    assert.doesNotMatch(line, japanese, source)
    assert.deepEqual((line.match(/\{\d\}/g) ?? []).sort(), (source.match(/\{\d\}/g) ?? []).sort(), source)
  }
})
test('PCからスマホへは、決まった言語と消音の指定だけを通す', () => {
  const pass = message => screenFeedback(JSON.stringify(message))
  assert.deepEqual(pass({ slot: 1, lang: 'en', extra: 1 }), { slot: 1, lang: 'en' })
  assert.equal(pass({ slot: 0, lang: 'fr' }), undefined)
  const hit = { slot: 0, power: 0.5, smash: false }
  assert.deepEqual(pass({ ...hit, mute: true }), { ...hit, mute: true })
  assert.deepEqual(pass(hit), hit)
  assert.equal(pass({ ...hit, mute: 'yes' }), undefined)
  assert.deepEqual(pass({ slot: 0, tempo: true, power: 1 }), { slot: 0, tempo: true })
  assert.equal(pass({ slot: 0, tempo: 1 }), undefined)
})
