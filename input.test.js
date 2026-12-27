import test from 'node:test'
import assert from 'node:assert/strict'
import { controllerInput, screenFeedback } from './public/input.js'

const pose = { stance: 'back', pose: [0, 0, 0, 1] }
const swing = { power: 0.6, face: 'back', direction: 1, aim: 0, twist: 0, brush: 0, sideTilt: 0, lift: 0 }

test('構えの前は操作できず、端末から送った席番号や追加項目は無視する', () => {
  for (const msg of [pose, swing, { restart: true }, { appeal: 'flip' }, { appeal: 'dance' }, { appeal: 'sleep' }, { appeal: 'shrug' }, { toss: true }]) {
    assert.equal(controllerInput(JSON.stringify(msg), false), undefined)
    assert.deepEqual(controllerInput(JSON.stringify({ ...msg, slot: 1 }), true),
      msg === pose ? { ...pose, ready: true } : msg)
  }
  const ready = { ...pose, ready: true }
  assert.deepEqual(controllerInput(JSON.stringify(ready), false), ready)
  assert.deepEqual(controllerInput('{"ready":false,"restart":true}', true), { ready: false })
})

test('ポインターの操作は構えた後だけ受け取り、決まった形だけを通す', () => {
  for (const msg of [{ press: true }, { press: false }, { center: true }]) {
    assert.equal(controllerInput(JSON.stringify(msg), false), undefined)
    assert.deepEqual(controllerInput(JSON.stringify({ ...msg, slot: 1 }), true), msg)
  }
  for (const msg of [{ press: 1 }, { center: false }]) assert.equal(controllerInput(JSON.stringify(msg), true), undefined)
  for (const pointer of ['menu', 'result', 'off'])
    assert.deepEqual(screenFeedback(JSON.stringify({ slot: 0, pointer })), { slot: 0, pointer })
  assert.deepEqual(screenFeedback('{"slot":1,"tick":true}'), { slot: 1, tick: true })
  for (const msg of [{ slot: 0, pointer: 'all' }, { slot: 0, tick: 1 }]) assert.equal(screenFeedback(JSON.stringify(msg)), undefined)
})

test('不正な姿勢・振り・バイナリ・壊れたJSON・UTF-8で512バイト超の入力を拒否する', () => {
  for (const msg of [null, { appeal: true }, { appeal: 'unknown' }, { ...pose, pose: [1, 1, 1, 1] }, { ...swing, power: -1 },
    { ...swing, direction: 0 }, { ...swing, sideTilt: 1, lift: 1 }, { ...swing, twist: '1' }])
    assert.equal(controllerInput(JSON.stringify(msg), true), undefined)
  for (const data of ['{', new ArrayBuffer(1), JSON.stringify({ toss: true, x: 'あ'.repeat(168) })])
    assert.equal(controllerInput(data, true), undefined)
  assert.deepEqual(controllerInput('{"toss":true}'.padEnd(512), true), { toss: true })
})

test('QRの認証は相手・役割・接続ごとに異なり、別の席や過去の応答を受け付けない', async () => {
  const { pairingProof } = await import('./web/proof.js')
  const phone = await pairingProof('seat1', 'phone1', 'nonce1')
  const pc = await pairingProof('seat1', 'phone1', 'nonce1')
  const response = await phone.sign('phone:browser1')
  assert.equal(await pc.verify('phone:browser2', response), false)
  assert.ok(await pc.verify('phone:browser1', response))
  assert.ok(await phone.verify('pc', await pc.sign('pc')))
  assert.equal(await phone.sign('resume'), await pc.sign('resume'))
  assert.equal(await phone.verify('pc', response), false)
  assert.equal(await phone.verify('phone:browser1', await pc.sign('resume')), false)
  for (const [key, id, nonce] of [['seat2', 'phone1', 'nonce1'], ['seat1', 'phone2', 'nonce1'], ['seat1', 'phone1', 'nonce2']]) {
    const other = await pairingProof(key, id, nonce)
    assert.equal(await other.verify('phone:browser1', response), false)
  }
})

test('使用済みQRは同一ブラウザに引き継ぎ、別ブラウザは接続中かつ発行期限内だけ確認する', async () => {
  const { phoneAccess } = await import('./web/proof.js')
  const session = { key: 'qr', browser: 'A', resume: 'current', expires: Infinity, until: Infinity }
  const seat = { link: {}, session }
  assert.equal(phoneAccess(seat, 'qr', 'A'), 'transfer')
  assert.equal(phoneAccess(seat, 'qr', 'B'), 'confirm')
  assert.equal(phoneAccess(seat, 'other', 'A'), undefined)
  session.expires = 0
  assert.equal(phoneAccess(seat, 'qr', 'B'), undefined)
  assert.equal(phoneAccess(seat, 'qr', 'A'), 'transfer')
  assert.equal(phoneAccess(seat, 'current', 'A'), 'resume')
  seat.disabled = true
  assert.equal(phoneAccess(seat, 'current', 'A'), undefined)
  assert.equal(phoneAccess(seat, 'qr', 'A'), undefined)
})

test('通信断からの復帰は有効な席だけ。解除や期限切れ後は新しいQRが必要', async () => {
  const { phoneAccess } = await import('./web/proof.js')
  const session = { key: 'qr', browser: 'A', resume: 'current', expires: Infinity, until: Infinity }
  const seat = { session, key: 'fresh', expires: Infinity }
  assert.equal(phoneAccess(seat, 'qr', 'B'), undefined)
  assert.equal(phoneAccess(seat, 'qr', 'A'), 'transfer')
  assert.equal(phoneAccess(seat, 'current', 'A'), 'resume')
  session.until = 0
  for (const state of [seat, { ...seat, session: undefined }]) {
    assert.equal(phoneAccess(state, 'qr', 'A'), undefined)
    assert.equal(phoneAccess(state, 'current', 'A'), undefined)
    assert.equal(phoneAccess(state, 'fresh', 'B'), 'new')
  }
})

test('打球時の姿勢も単位四元数に限る', () => {
  const hit = { ...swing, strikePose: pose.pose }
  assert.deepEqual(controllerInput(JSON.stringify(hit), true), hit)
  for (const strikePose of [null, [], [0, 0, 0, 2], [0, '0', 0, 1]])
    assert.equal(controllerInput(JSON.stringify({ ...hit, strikePose }), true), undefined)
})

test('打球通知は席・強さ・スマッシュ判定を検証し、他の操作を含めない', () => {
  for (const slot of [0, 1]) {
    const hit = { slot, power: slot, smash: slot === 1 }
    assert.deepEqual(screenFeedback(JSON.stringify({ ...hit, restart: true })), hit)
    for (const gear of ['slipper', 'pan', 'hand'])
      assert.deepEqual(screenFeedback(JSON.stringify({ ...hit, gear })), { ...hit, gear })
    for (const invalid of [{ gear: 'unknown' }, { gear: 1 }, { slot: 2 }, { slot: '0' }, { power: -1 }, { power: 1.1 }, { smash: 1 }])
      assert.equal(screenFeedback(JSON.stringify({ ...hit, ...invalid })), undefined)
  }
  for (const data of ['{', 'null', '{}', JSON.stringify(swing), null])
    assert.equal(screenFeedback(data), undefined)
})

test('利き手は構えと一緒に対戦相手へ伝え、スマホへの打球通知とは区別する', () => {
  const leftPose = { ...pose, ready: true, left: true }
  assert.deepEqual(controllerInput(JSON.stringify(leftPose), false), leftPose)
  assert.equal(controllerInput(JSON.stringify({ ...leftPose, left: 'true' }), false), undefined)
  for (const left of [true, false]) {
    const hand = { slot: 1, left }
    assert.deepEqual(screenFeedback(JSON.stringify(hand)), hand)
    assert.equal(screenFeedback(JSON.stringify({ ...hand, power: 1, smash: false })), undefined)
  }
  assert.equal(screenFeedback('{"slot":0,"left":1}'), undefined)
})

test('遠隔対戦の構えで選んだラケットだけを伝える', () => {
  for (const gear of ['slipper', 'pan', 'hand'])
    assert.deepEqual(controllerInput(JSON.stringify({ ...pose, gear }), true), { ready: true, ...pose, gear })
  for (const gear of ['', 'other', 1])
    assert.equal(controllerInput(JSON.stringify({ ...pose, gear }), true), undefined)
  assert.deepEqual(controllerInput(JSON.stringify({ ...swing, gear: 'pan' }), true), swing)
})

test('手元限定の目印を中継し、不正な値を通常の振りに変換しない', () => {
  const touch = { ...swing, power: 0.175, nearOnly: true }
  assert.deepEqual(controllerInput(JSON.stringify(touch), true), touch)
  assert.equal(controllerInput(JSON.stringify({ ...touch, nearOnly: 'true' }), true), undefined)
})

test('構えた端末だけが自分のラケットを変更し、既定にも戻せる', () => {
  for (const changeGear of ['', 'slipper', 'pan', 'hand']) {
    const data = JSON.stringify({ changeGear, slot: 1 })
    assert.equal(controllerInput(data, false), undefined)
    assert.deepEqual(controllerInput(data, true), { changeGear })
  }
  for (const gear of ['pan', 'hand', 'slipper']) {
    const feedback = { slot: 0, left: false, gear }
    assert.deepEqual(screenFeedback(JSON.stringify(feedback)), feedback)
  }
  for (const gear of [null, 'other', 0, true]) {
    assert.equal(controllerInput(JSON.stringify({ changeGear: gear }), true), undefined)
    assert.equal(screenFeedback(JSON.stringify({ slot: 0, left: true, gear })), undefined)
  }
})
