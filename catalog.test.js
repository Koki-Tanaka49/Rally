import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { avatars, emotes, motionFor, pack, plain, scenes, unpack } from './public/catalog.js'
import { controllerInput } from './public/input.js'

// 動きの定義はブラウザ用なので、three は node_modules のもの、描画に使う部品は代わりのものを渡す。
const stand = {
  './three.module.js': 'three',
  './equipment.js': 'data:text/javascript,export const gripHeight = 0.1',
  './picture.js': 'data:text/javascript,export const unreflected = 1',
}
registerHooks({ resolve: (name, context, next) => next(stand[name] ?? name, context) })
const { emotePose, findEmote } = await import('./public/emotes.js')

test('ロボットのほかに10体、動きも10個あり、造形・絵・動きがそろっている', () => {
  assert.equal(avatars.length, 11)
  assert.equal(emotes.length, 10)
  const ids = [...avatars, ...emotes].map(item => item.id)
  assert.equal(new Set([...ids, 'auto', 'none']).size, ids.length + 2)
  for (const id of ids) assert.ok(readFileSync(`public/avatars/${id}.webp`).length)
  for (const { id } of avatars.slice(1)) assert.ok(readFileSync(`public/avatars/${id}.bin`).length)
  for (const { id } of emotes) assert.ok(findEmote(id), id)
})

test('どの動きも、最初から最後まで姿勢の値が壊れない', () => {
  const finite = value => typeof value !== 'object' || value === null
    ? typeof value !== 'number' || Number.isFinite(value) : Object.values(value).every(finite)
  for (const { id } of emotes) for (let s = 0; s <= findEmote(id).play + 1; s += 1 / 60)
    assert.ok(finite(emotePose(id, s)), `${id} ${s}`)
})

test('選んだ組み合わせは、保存と通信を通しても変わらない', () => {
  for (const { id: avatar } of avatars) for (const { id } of emotes) {
    const style = { avatar, intro: id, point: 'none', win: id }
    const look = pack(style)
    assert.deepEqual(unpack(look), style)
    const pose = { ready: true, stance: 'back', pose: [0, 0, 0, 1], look }
    assert.deepEqual(controllerInput(JSON.stringify(pose), false), pose)
  }
})

test('知らない見た目は標準に戻し、形の崩れたものは受け取らない', () => {
  for (const text of [undefined, null, '', 'nobody,nothing,nowhere,never', 'constructor,x,y,z'])
    assert.deepEqual(unpack(text), plain)
  assert.deepEqual(unpack('ace,bow,sleep,none'), { avatar: 'ace', intro: 'bow', point: 'auto', win: 'auto' })
  for (const look of [1, {}, 'ace', 'ace,bow,bow,<b>', 'ace,bow,bow,bow,bow', 'a'.repeat(13) + ',bow,bow,bow'])
    assert.equal(controllerInput(JSON.stringify({ ready: true, stance: 'back', pose: [0, 0, 0, 1], look }), false), undefined)
})

test('おまかせは同じ種なら同じ動きになり、すべての動きが出る。「なし」では何も出ない', () => {
  for (const scene of Object.keys(scenes)) {
    const seen = new Set(Array.from({ length: emotes.length }, (_, seed) => motionFor(plain, scene, seed)))
    assert.equal(seen.size, emotes.length)
    assert.equal(motionFor(plain, scene, 4), motionFor(plain, scene, 4))
    assert.equal(motionFor({ ...plain, [scene]: 'none' }, scene, 4), undefined)
    assert.equal(motionFor({ ...plain, [scene]: 'flash' }, scene, 4), 'flash')
  }
})
