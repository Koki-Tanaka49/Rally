import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { avatars, ballFor, balls, emotes, motionFor, owned, pack, plain, scenes, unpack } from './public/catalog.js'
import { controllerInput } from './public/input.js'

// 動きの定義はブラウザ用なので、three は node_modules のもの、描画に使う部品は代わりのものを渡す。
const stand = {
  './three.module.js': 'three',
  './equipment.js': 'data:text/javascript,export const gripHeight = 0.1',
  './picture.js': 'data:text/javascript,export const unreflected = 1',
}
registerHooks({ resolve: (name, context, next) => next(stand[name] ?? name, context) })
const { emotePose, findEmote } = await import('./public/emotes.js')
const { signaturePose } = await import('./public/poses.js')
const { effects } = await import('./public/trail.js')
const finite = value => typeof value !== 'object' || value === null
  ? typeof value !== 'number' || Number.isFinite(value) : Object.values(value).every(finite)

test('ロボットのほかに10体、動きが10個、球が11種類あり、造形・絵・動きがそろっている', () => {
  assert.equal(avatars.length, 11)
  assert.equal(emotes.length, 10)
  assert.equal(balls.length, 11)
  const ids = [...avatars.map(({ id }) => id), ...emotes.map(({ id }) => id), ...balls.map(({ id }) => 'ball-' + id)]
  assert.equal(new Set([...ids, 'auto', 'none']).size, ids.length + 2)
  assert.deepEqual(balls.map(({ id }) => id).sort(), effects.toSorted())
  for (const id of [...ids, 'ball-none']) assert.ok(readFileSync(`public/avatars/${id}.webp`).length)
  for (const { id } of avatars.slice(1)) assert.ok(readFileSync(`public/avatars/${id}.bin`).length)
  for (const { id } of emotes) assert.ok(findEmote(id), id)
})

test('どの動きも、最初から最後まで姿勢の値が壊れない', () => {
  for (const { id } of emotes) for (let s = 0; s <= findEmote(id).play + 1; s += 1 / 60)
    assert.ok(finite(emotePose(id, s)), `${id} ${s}`)
})

test('動きの途中で、体と手足の位置が1コマで大きく飛ばない', () => {
  const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
  for (const { id } of emotes) {
    let last
    for (let s = 0; s <= findEmote(id).play; s += 1 / 60) {
      const { body } = emotePose(id, s)
      if (last) assert.ok(gap(body.slice(0, 3), last) < 0.45, `${id} ${s.toFixed(2)} ${gap(body.slice(0, 3), last)}`)
      last = body.slice(0, 3)
    }
  }
})

test('選んだ組み合わせは、保存と通信を通しても変わらない', () => {
  for (const { id: avatar } of avatars.filter(({ id }) => owned(id))) for (const { id } of emotes) {
    const style = { avatar, intro: id, point: 'none', win: id, ball: 'rainbow' }
    const look = pack(style)
    assert.deepEqual(unpack(look), style)
    const pose = { ready: true, stance: 'back', pose: [0, 0, 0, 1], look }
    assert.deepEqual(controllerInput(JSON.stringify(pose), false), pose)
  }
})

test('知らない見た目は標準に戻し、形の崩れたものは受け取らない', () => {
  for (const text of [undefined, null, '', 'nobody,nothing,nowhere,never,nil', 'constructor,x,y,z,w'])
    assert.deepEqual(unpack(text), plain)
  assert.deepEqual(unpack('robot,bow,sleep,none,ice'), { avatar: 'robot', intro: 'bow', point: 'auto', win: 'auto', ball: 'ice' })
  for (const { id } of avatars) assert.equal(unpack(id + ',bow,bow,bow,ice').avatar, owned(id) ? id : 'robot')
  for (const look of [1, {}, 'ace', 'ace,bow,bow,bow,<b>', 'ace,bow,bow,bow', 'ace,bow,bow,bow,ice,ice', 'a'.repeat(13) + ',bow,bow,bow,ice'])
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

test('球は、アバターに合わせるか、選んだものになる。標準の球には何も付けない', () => {
  assert.equal(ballFor(plain), undefined)
  assert.equal(ballFor({ avatar: 'jinrai', ball: 'none' }), undefined)
  assert.equal(ballFor({ avatar: 'jinrai', ball: 'rainbow' }), 'rainbow')
  for (const { id } of avatars.slice(1)) assert.ok(ballFor({ avatar: id, ball: 'auto' }), id)
})

test('決め動作では、ラケットを顔の高さで正面に出さない', () => {
  // 打球面の中心を正面から見て、頭から半径0.3m以内に来ないこと。体格はどのアバターも同じ骨格。
  for (const { id } of emotes) for (let s = 0; s <= findEmote(id).play + 1; s += 1 / 30) {
    const p = emotePose(id, s)
    const [tilt, , roll] = p.racket
    const at = p.fly > 0.5 ? p.spot : [
      p.body[0] + p.right[0] + 0.46 * Math.sin(roll),
      p.body[1] + p.right[1] + 0.46 * Math.cos(roll) * Math.cos(tilt),
      p.body[2] + p.right[2] - 0.46 * Math.cos(roll) * Math.sin(tilt),
    ]
    const up = new Vector3(0, 0.335, 0.064).applyEuler(new Euler(...p.lean, 'YXZ')).add(new Vector3(...p.body))
    if (at[2] > up.z) assert.ok(Math.hypot(at[0] - up.x, at[1] - up.y) > 0.3, `${id} ${s.toFixed(2)}`)
  }
})

test('どのアバターにも、顔にラケットがかからない決めポーズがある', () => {
  for (const { id } of avatars) for (let s = 0; s <= 8; s += 1 / 30) {
    const p = signaturePose(id, s)
    assert.ok(finite(p), `${id} ${s.toFixed(2)}`)
    const blade = new Vector3(0, 0.46, 0).applyEuler(new Euler(...p.racket, 'YXZ')).add(new Vector3(...p.right)).add(new Vector3(...p.body))
    const face = new Vector3(0, 0.335, 0.064).applyEuler(new Euler(...p.lean, 'YXZ')).add(new Vector3(...p.body))
    if (blade.z > face.z) assert.ok(Math.hypot(blade.x - face.x, blade.y - face.y) > 0.45, `${id} ${s.toFixed(2)}`)
  }
})
