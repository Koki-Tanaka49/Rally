import test from 'node:test'
import assert from 'node:assert/strict'
import { Duel } from './public/duel.js'
import { flight } from './public/physics.js'

const back = { face: 'back', direction: 1, power: 0.6, aim: 0.375, brush: 0, lift: 0, sideTilt: 0, twist: 0 }
const front = { ...back, face: 'front', direction: -1 }
function start(match, time = 0, shot = back) {
  const server = match.server
  match.toss(server, time)
  match.swing(server, shot, time + 1060)
  assert.equal(match.phase, 'flight')
}

test('サーバーだけがトス可能。空振りは無失点、早めの正しいサーブは1回だけ打つ', () => {
  const hits = []
  const game = new Duel({ hit: slot => hits.push(slot) })
  game.toss(1, 0)
  assert.equal(game.phase, 'idle')
  game.toss(0, 10)
  game.swing(1, back, 1050)
  game.swing(0, { ...back, direction: -1 }, 1060)
  game.advance(1300)
  assert.equal(game.phase, 'idle')
  assert.deepEqual(game.score, [0, 0])
  game.toss(0, 1500)
  game.swing(0, front, 2270)
  assert.equal(game.phase, 'toss')
  game.advance(2550)
  game.swing(0, back, 2560)
  assert.deepEqual(hits, [0])
  assert.equal(game.path.result, 'イン')
  assert.ok(game.ball.x < 0)
})

test('2人から同じ1球が逆側に見え、同じ人は連打できず、打ち返しても球の位置が飛ばない', () => {
  let contacts = 0, bounces = 0
  const game = new Duel({ hit: () => contacts++, bounce: () => bounces++ })
  start(game)
  for (let i = 0; i < 8; i++) {
    const hitter = i % 2, receiver = 1 - hitter
    const at = game.since + game.path.receiveAt * 1000
    game.advance(at)
    const a = game.position(hitter), b = game.position(receiver)
    assert.ok(a.z < 0 && b.z > 0)
    assert.equal(a.y, b.y)
    assert.equal(a.x, -b.x)
    if (i === 0) assert.ok(a.x > 0 && b.x < 0)
    game.swing(hitter, front, at)
    assert.equal(contacts, i + 1)
    game.swing(receiver, i % 2 ? back : front, at)
    assert.deepEqual(game.position(hitter), a)
    assert.deepEqual(game.position(receiver), b)
    assert.equal(game.source, receiver)
    assert.equal(game.path.result, 'イン')
    assert.equal(bounces, i + 2)
  }
  assert.deepEqual(game.score, [0, 0])
})

test('面を返した側の早めの振りは自陣のバウンドで1度だけ有効。別の面への変更で解除', () => {
  for (const cancel of [false, true]) {
    const game = new Duel()
    start(game)
    const at = game.since + game.path.impact * 1000
    game.turn(1, 'front')
    game.swing(1, { ...front, direction: 1 }, at - 85)
    game.swing(1, front, at - 65)
    if (cancel) game.turn(1, 'back')
    game.advance(at - 10)
    assert.equal(game.source, 0)
    game.advance(at + 8)
    assert.equal(game.source, cancel ? 0 : 1)
    if (cancel) game.swing(1, back, at + 56)
    assert.equal(game.source, 1)
  }
})

test('レットは同じ人がやり直し、ネットとアウトは打った人の失点、切断時の再開は点数を維持', () => {
  const game = new Duel()
  start(game, 0, { ...back, power: 0.25, lift: -0.85 })
  assert.equal(game.path.result, 'レット')
  game.advance(2100)
  game.advance(3300)
  assert.deepEqual(game.score, [0, 0])
  start(game, 3400, { ...back, power: 0.25, lift: -1 })
  assert.equal(game.path.result, 'ネット')
  game.advance(5300)
  assert.deepEqual(game.score, [0, 1])
  game.resetBall()
  start(game, 5500)
  game.swing(1, { ...back, power: 1, sideTilt: 1 }, game.since + game.path.receiveAt * 1000)
  assert.equal(game.path.result, 'アウト')
  game.advance(9000)
  assert.deepEqual(game.score, [1, 1])
  game.resetBall()
  assert.equal(game.server, 1)
  start(game, 9500)
  game.resetBall()
  game.advance(15000)
  assert.deepEqual(game.score, [1, 1])
  assert.equal(game.source, 1)
  assert.equal(game.phase, 'idle')
})

test('2バウンド目が台上ならその時点で決着、台外では球が落ち、遅めの上振りで拾える', () => {
  const game = new Duel()
  game.phase = 'flight'
  game.since = 0
  game.path = flight({x: 0, y: 1.12, z: 0.8}, 0, { ...back, power: 0.25, lift: -0.75, brush: 1, aim: 0 })
  const end = game.path.second * 1000
  game.advance(end - 5)
  assert.equal(game.phase, 'flight')
  game.advance(end + 5)
  assert.deepEqual(game.score, [1, 0])
  game.resetBall()
  start(game, 4000)
  const path = game.path
  assert.ok(path.at(path.second + 0.08).y < 1.113)
  const late = game.since + 1000 * (path.receiveAt + 0.24)
  game.swing(1, front, late)
  assert.equal(game.source, 0)
  game.swing(1, { ...front, brush: 1 }, late + 5)
  assert.equal(game.source, 1)
  assert.equal(game.path.result, 'イン')
})

test('サーブ交代、デュース、2点差で決着、リスタートまで両側の得点は1回ずつ', () => {
  const game = new Duel()
  let now = 0
  for (let i = 0; i < 22; i++) {
    const server = i < 20 ? Math.floor(i / 2) % 2 : i % 2
    assert.equal(game.server, server)
    start(game, now)
    if (i === 21) game.swing(0, front, game.since + game.path.receiveAt * 1000)
    game.advance(now + 4000)
    game.advance(now + 4010)
    assert.equal(game.score[0] + game.score[1], i + 1)
    game.advance(now + 5200)
    if (i === 19) assert.deepEqual(game.score, [10, 10])
    assert.equal(game.over, i === 21)
    now += 5500
  }
  assert.deepEqual(game.score, [12, 10])
  game.toss(0, now)
  assert.equal(game.phase, 'point')
  game.restart()
  assert.deepEqual(game.score, [0, 0])
  assert.equal(game.server, 0)
  assert.equal(game.phase, 'idle')
})

test('持ち替え直後は両面とも120ms早く振れるが、140ms前は早すぎる', () => {
  for (const shot of [front, back]) for (const lead of [120, 140]) {
    const game = new Duel()
    start(game)
    const at = game.since + game.path.impact * 1000
    game.turn(1, shot.face)
    game.swing(1, shot, at - lead)
    assert.equal(game.source, 0)
    game.advance(at + 5)
    assert.equal(game.source, lead === 120 ? 1 : 0)
  }
})

test('手元を抜けた深い球は表裏のカットだけで拾え、見送ると失点する', () => {
  for (const shot of [front, back, null]) {
    const game = new Duel()
    game.phase = 'flight'
    game.since = 0
    game.path = flight({ x: 0, y: 1.6, z: 2.4 }, 0, { ...back, aim: 0 })
    const late = 1000 * (game.path.impact + 0.65)
    game.advance(late)
    assert.ok(-game.ball.z > 4.8 && -game.ball.z < 5.3)
    if (!shot) {
      game.advance(late + 100)
      assert.deepEqual(game.score, [1, 0])
      continue
    }
    for (const brush of [0, 1, -0.1]) {
      game.swing(1, { ...shot, brush }, late)
      assert.equal(game.source, 0)
    }
    game.swing(1, { ...shot, brush: -1 }, late)
    assert.equal(game.source, 1)
    assert.equal(game.path.result, 'イン')
  }
})

test('落ちた球は切る量に応じて拾える高さが変わる', () => {
  const game = new Duel()
  game.ball = { x: 0, y: 0.59, z: -3 }
  assert.equal(game.canReach(1, { ...back, brush: -0.01 }), false)
  assert.equal(game.canReach(1, { ...back, brush: -0.7 }), true)
  game.ball.y = 0.49
  assert.equal(game.canReach(1, { ...back, brush: -1 }), false)
})

test('得点通知は1Pと2Pを区別し、レットは勝者なしで伝える', () => {
  const events = []
  const match = new Duel({ point: (winner, time) => events.push([winner, time]) })
  for (const [winner, now] of [[0, 10], [null, 20], [1, 30]]) {
    match.resetBall()
    match.point(winner, now)
  }
  assert.deepEqual(events, [[0, 10], [null, 20], [1, 30]])
  assert.deepEqual(match.score, [1, 1])
})

test('ラリーチャレンジはサーブを除くインだけを数え、11回を超えても続き、ミスで記録が確定する', () => {
  const counts = []
  const game = new Duel({ count: n => counts.push(n) })
  game.challenge = true
  game.restart()
  start(game)
  for (let i = 0; i < 13; i++) {
    const at = game.since + game.path.receiveAt * 1000
    game.advance(at)
    game.advance(at)
    assert.equal(game.streak, i)
    assert.equal(game.over, false)
    if (i < 12) game.swing(1 - game.source, i % 2 ? back : front, at)
  }
  assert.deepEqual(counts, Array.from({ length: 13 }, (_, i) => i))
  game.advance(30000)
  game.advance(32000)
  game.resetBall()
  assert.equal(game.over, true)
  assert.equal(game.streak, 12)
  game.restart()
  assert.equal(game.streak, 0)
  assert.equal(game.server, 0)
  assert.equal(game.over, false)
})

test('ラリーチャレンジはレットなら再開し、最初の返球がアウトなら0回で終了する', () => {
  const game = new Duel()
  game.challenge = true
  start(game, 0, { ...back, power: 0.25, lift: -0.85 })
  game.advance(2100)
  game.advance(3300)
  assert.equal(game.phase, 'idle')
  start(game, 3400)
  game.swing(1, { ...back, power: 1, sideTilt: 1 }, game.since + game.path.receiveAt * 1000)
  assert.equal(game.path.result, 'アウト')
  game.advance(game.since + game.path.impact * 1000 + 1)
  assert.equal(game.over, true)
  assert.equal(game.streak, 0)
})
