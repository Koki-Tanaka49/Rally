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
  game.swing(0, { ...back, direction: -1 }, 100)
  game.advance(1550)
  assert.equal(game.phase, 'idle')
  assert.deepEqual(game.score, [0, 0])
  game.toss(0, 1600)
  game.swing(0, front, 2370)
  assert.equal(game.phase, 'toss')
  game.advance(2650)
  game.swing(0, back, 2660)
  assert.deepEqual(hits, [0])
  assert.equal(game.path.result, 'イン')
  assert.ok(game.ball.x < 0)
})

test('トス直後の振りは除き、早振りは打点で、遅振りはその場で一度だけ打つ', () => {
  for (const time of [349, 350, 550, 1050, 1250, 1500, 1530]) {
    const hits = []
    const game = new Duel({ hit: slot => hits.push(slot) })
    game.toss(0, 0)
    game.swing(0, front, time)
    if (time < 1040) {
      game.advance(1040)
      assert.deepEqual(hits, [])
      game.advance(1050)
    }
    if (time === 349 || time === 1530) {
      game.advance(1550)
      assert.equal(game.phase, 'idle')
      assert.deepEqual(game.score, [0, 0])
      assert.deepEqual(hits, [])
    } else {
      assert.equal(game.phase, 'flight')
      assert.equal(game.path.result, 'イン')
      game.swing(0, back, Math.max(1060, time + 10))
      assert.deepEqual(hits, [0])
    }
  }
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

test('早めの振りは自陣のバウンドで1度だけ有効。別の面への変更でも維持', () => {
  for (const turn of [false, true]) {
    const game = new Duel()
    start(game)
    const at = game.since + game.path.impact * 1000
    game.turn(1, 'front')
    game.swing(1, { ...front, direction: 1 }, at - 85)
    game.swing(1, front, at - 65)
    if (turn) game.turn(1, 'back')
    game.advance(at - 10)
    assert.equal(game.source, 0)
    game.advance(at + 8)
    assert.equal(game.source, 0)
    game.advance(at + 25)
    assert.equal(game.source, 1)
    assert.ok(game.ball.z > 1.87 && game.ball.z < 1.90)
    if (turn) game.swing(1, back, at + 56)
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
  game.swing(1, { ...back, power: 1, sideTilt: 1, twist: 1 }, game.since + game.path.receiveAt * 1000)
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
  const late = game.since + 1000 * (path.receiveAt + 0.30)
  game.advance(late)
  assert.equal(game.canReach(1, front, late), false)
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

test('持ち替えの有無によらず両面で200ms前から振れ、描画が遅れても一度だけ返す', () => {
  for (const shot of [front, back]) for (const turn of [false, true]) {
    for (const lead of [10, 120, 130, 131, 140, 170, 171, 200, 201, 300, 350, 351]) for (const delay of [5, 65]) {
      const hits = []
      const game = new Duel({ hit: slot => hits.push(slot) })
      start(game)
      const at = game.since + game.path.impact * 1000
      if (turn) game.turn(1, shot.face)
      game.swing(1, shot, at - lead)
      assert.equal(game.source, 0)
      game.advance(at + delay)
      if (delay === 5) assert.deepEqual(hits, [0])
      game.advance(at + delay + 25)
      assert.deepEqual(hits, lead <= 200 ? [0, 1] : [0])
    }
  }
})

test('早すぎる一振りはその場で空振りになり、振り直せば一度だけ返る', () => {
  const misses = [], hits = []
  const game = new Duel({ miss: slot => misses.push(slot), hit: slot => hits.push(slot) })
  start(game)
  const bounce = game.since + game.path.impact * 1000
  game.swing(1, back, bounce - 280)
  assert.deepEqual(misses, [1])
  assert.equal(game.pending, undefined)
  game.swing(1, front, bounce - 60)
  game.advance(bounce + 60)
  assert.deepEqual(hits, [0, 1])
})

test('早振りしても、床近くまで落ちた球、台で2回弾んだ球は返せない', () => {
  for (const [shot, delay] of [[front, 620], [{ ...back, brush: 1 }, 720]]) {
    const game = new Duel()
    start(game)
    const at = game.since + game.path.impact * 1000
    game.swing(1, shot, at - 80)
    game.advance(at + delay)
    assert.equal(game.source, 0)
    assert.equal(game.pending, undefined)
  }
  const game = new Duel()
  game.phase = 'flight'
  game.since = 0
  game.path = flight({x: 0, y: 1.12, z: 0.8}, 0, { ...back, power: 0.25, lift: -0.75, brush: 1, aim: 0 })
  game.swing(1, back, game.path.impact * 1000 - 80)
  game.advance(game.path.second * 1000 + 5)
  assert.deepEqual(game.score, [1, 0])
})

test('遅れたサーブレシーブは表裏とも届く範囲でも浮き、深い球も拾える', () => {
  for (const [shot, delay] of [[front, 280], [back, 370]]) {
    for (const extra of [0, 20]) {
      const game = new Duel()
      start(game)
      const now = game.since + game.path.receiveAt * 1000 + delay + extra
      game.advance(now)
      assert.equal(game.canReach(1, shot, now), !extra)
      game.swing(1, shot, now)
      assert.equal(game.source, 1)
      assert.ok(game.path.smashAt)
    }
  }
})

test('手元を抜けた深い球は表裏のカットなら浮かさず拾え、見送ると失点する', () => {
  for (const shot of [front, back, null]) for (const brush of [0, 1, -0.1, -1]) {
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
    game.swing(1, { ...shot, brush }, late)
    assert.equal(!!game.path.smashAt, brush !== -1)
    assert.equal(game.source, 1)
    assert.equal(game.path.result, 'イン')
  }
})

test('落ちた球は切る量に応じて拾える高さが変わる', () => {
  const game = new Duel()
  game.since = 0
  game.ball = { x: 0, y: 0.59, z: -3 }
  assert.equal(game.canReach(1, { ...back, brush: -0.01 }, 500), false)
  assert.equal(game.canReach(1, { ...back, brush: -0.7 }, 500), true)
  game.ball.y = 0.49
  assert.equal(game.canReach(1, { ...back, brush: -1 }, 500), false)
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
  game.swing(1, { ...back, power: 1, sideTilt: 1, twist: 1 }, game.since + game.path.receiveAt * 1000)
  assert.equal(game.path.result, 'アウト')
  game.advance(game.since + game.path.impact * 1000 + 1)
  assert.equal(game.over, true)
  assert.equal(game.streak, 0)
})

function corner(previousX, challenge = false, shot = back) {
  const game = new Duel()
  game.challenge = challenge
  game.phase = 'flight'
  game.since = 0
  game.receiverX = previousX
  game.path = flight({ x: 0, y: 1.6, z: 2.4 }, 0, { ...back, power: 1, sideTilt: 0.55 })
  game.swing(1, shot, game.path.impact * 1000 + 1)
  game.advance(game.pending.contact)
  return game
}

test('角で横振りだと浮く球も斜めカットで拾え、浮き球にならない', () => {
  assert.ok(corner(1.9).path.smashAt)
  const cut = corner(1.9, false, { ...back, brush: -0.7, twist: 0.2 })
  assert.ok(cut.path.spin > 0)
  assert.equal(cut.source, 1)
  assert.equal(cut.path.smashAt, undefined)
  assert.equal(cut.path.result, 'イン')
  assert.ok(corner(2.2, false, { ...back, brush: -1 }).path.smashAt)
})

test('逆を突かれると遠い球も浮き球で返せる。協力では制限しない', () => {
  assert.equal(corner(0).source, 1)
  assert.equal(corner(-0.2).path.smashAt, undefined)
  const coop = corner(2.2, true)
  assert.equal(coop.source, 1)
  assert.ok(coop.path.smashAt)
  assert.equal(coop.smashPreview(coop.since), false)
  assert.equal(coop.smashWindow(coop.since + coop.path.smashAt * 1000), false)
  const streak = coop.streak
  coop.advance(coop.since + coop.path.impact * 1000 + 1)
  assert.equal(coop.streak, streak + 1)
  const lob = corner(1.5)
  assert.equal(lob.source, 1)
  assert.ok(lob.path.at(lob.path.smashAt).y > 2.3)
  const wide = corner(2.2)
  assert.equal(wide.source, 1)
  assert.ok(wide.path.smashAt)
  assert.equal(wide.path.result, 'イン')
})

test('浮き球は頂点の前後でも普通の横振りでスマッシュでき、ごく弱い振りは再び浮く', () => {
  for (const [power, offset, smash, delay = 0] of [[1, 0, true], [0.5, 0, true], [0.37, 0, true], [0.249, 0, false], [0.25, 0, true], [0.6, -220, true], [0.6, 220, true], [1, -240, true, 60], [1, 240, true]]) {
    const game = corner(1.5)
    game.swing(0, { ...front, power }, game.since + game.path.smashAt * 1000 + offset)
    assert.equal(game.source, 0)
    assert.equal(game.path.result, 'イン')
    assert.equal(game.path.receiveAt < 0.6, smash)
    assert.equal(game.path.isSmash, smash)
    if (!smash) assert.ok(game.path.smashAt)
    if (smash) {
      // 新たに強打できる早い打点では、逆側の受け手が追いつくまで少し引きつける。
      game.swing(1, back, game.since + game.path.receiveAt * 1000 + delay)
      assert.equal(game.source, 1)
      // 逆側も走って間に合えばジャスト入力で打ち返せる。
      assert.equal(game.path.isSmash, offset <= 0 && !delay)
    }
  }
})

test('頂点で表の横振りが届かないほど深い球には白い輪を出さない', () => {
  const game = new Duel()
  game.phase = 'flight'
  game.since = 0
  game.path = flight({ x: 0, y: 2, z: 2.4 }, 0, { ...back, power: 0.7, lift: 0.6 })
  const now = game.path.smashAt * 1000
  game.advance(now)
  assert.ok(game.smashWindow(now))
  assert.equal(game.canReach(1, front, now), false)
  assert.equal(game.smashCue(now), false)
  assert.equal(game.smashPreview(now - 500), false)
  const lob = corner(1.5)
  const peak = lob.since + lob.path.smashAt * 1000
  assert.ok(lob.smashPreview(peak - 500))
  assert.ok(lob.smashPreview(peak + 150))
  assert.ok(lob.smashPreview(peak + 240))
  lob.advance(peak)
  assert.ok(lob.smashCue(peak))
})

test('協力でも200ms前から振れ、遅い球は浮く', () => {
  for (const shot of [front, back]) for (const extra of [0, 1]) {
    const game = new Duel()
    game.challenge = true
    start(game)
    const bounce = game.since + game.path.impact * 1000
    game.swing(1, shot, bounce - 200 - extra)
    game.advance(bounce + 5)
    assert.equal(game.source, 0)
    game.advance(bounce + 25)
    assert.equal(game.source, extra ? 0 : 1)
    game.restart()
    start(game)
    const delay = shot === front ? 200 : 300
    const at = game.since + game.path.receiveAt * 1000 + delay + extra * 20
    game.advance(at)
    assert.equal(game.canReach(1, shot, at), !extra)
    game.swing(1, shot, at)
    assert.equal(game.source, 1)
    assert.equal(game.path.result, 'イン')
    if (extra) assert.ok(game.path.smashAt)
  }
})

test('浮き球は再着台の1ms前までスマッシュでき、台上で2度弾むと失点する', () => {
  for (const z of [0.8, 4]) for (const offset of [-1, 1]) {
    const game = new Duel()
    game.phase = 'flight'
    game.since = 0
    game.path = flight({ x: 0, y: 1.5, z }, 0, back, 0, 'lob')
    const now = game.path.second * 1000 + offset
    game.advance(now)
    if (z === 4) assert.ok(-game.ball.z > 3.76)
    assert.equal(game.smashCue(now), offset < 0)
    game.swing(1, front, now)
    if (offset < 0) {
      assert.equal(game.source, 1)
      assert.ok(game.path.isSmash)
      assert.equal(game.path.result, 'イン')
    } else if (z === 0.8) {
      assert.deepEqual(game.score, [1, 0])
    } else {
      assert.equal(game.source, 1)
      assert.ok(game.path.smashAt)
      assert.equal(game.path.isSmash, false)
    }
  }
})

test('中央から角へは通常返球、逆側からなら浮く。先行入力は描画が遅れても返球', () => {
  assert.ok(corner(1.1).path.smashAt)
  assert.equal(corner(0).path.smashAt, undefined)
  const game = corner(1.5)
  const bounce = game.since + 1000 * game.path.impact
  game.swing(0, front, bounce - 81)
  game.advance(bounce + 110)
  assert.equal(game.source, 0)
  assert.equal(game.path.isSmash, false)
})

test('受付開始直後のスマッシュは台に入り、深い球への先行入力は浮く', () => {
  const early = corner(1.5)
  early.swing(0, front, early.since + early.path.impact * 1000 + 1)
  assert.equal(early.source, 1)
  const contact = early.pending.contact
  early.advance(contact - 1)
  assert.equal(early.source, 1)
  early.advance(contact)
  assert.equal(early.source, 0)
  assert.ok(early.path.isSmash)
  assert.equal(early.path.result, 'イン')
  const game = new Duel()
  game.phase = 'flight'
  game.since = 0
  game.path = flight({ x: 0, y: 1.5, z: 4 }, 0, back, 0, 'lob')
  game.swing(1, front, game.path.impact * 1000 - 81)
  assert.ok(game.pending)
  game.advance(game.path.second * 1000 - 1)
  assert.equal(game.source, 1)
  assert.ok(game.path.smashAt)
  assert.equal(game.pending, undefined)
})

test('引きだけでも返せ、続けて本振りを検出したらその方向で一度だけ打つ', () => {
  for (const retry of [false, true]) {
    const hits = []
    const game = new Duel({ hit: (slot, shot) => hits.push(shot) })
    start(game)
    const at = game.since + game.path.impact * 1000 + 1
    const reverse = { ...back, direction: -1, power: 0.5 }
    game.swing(1, reverse, at)
    assert.equal(game.pending.shot, reverse)
    if (retry) game.swing(1, back, at + 80)
    game.advance(at + 130)
    assert.deepEqual(hits, [back, retry ? back : reverse])
  }
})

test('サーブも表裏と逆向きの横振りを受け付ける', () => {
  const game = new Duel()
  start(game, 0, { ...back, direction: -1 })
  assert.equal(game.path.result, 'イン')
  assert.ok(game.path.at(game.path.impact).x < 0)
})

test('ラリーチャレンジは台幅の8.5/9から横転する', () => {
  const game = new Duel()
  game.challenge = true
  game.receiverX = 1.37
  assert.equal(game.rollDirection(-1.48), 0)
  game.receiverX = 1.55
  assert.equal(game.rollDirection(-1.48), -1)
})

test('中央から両端へは走り、逆端へ横転し、台外からの移動は台端基準でも時間が足りなければ空振り', () => {
  for (const sign of [-1, 1]) for (const [startX, expected, tilt = 0.55] of [
    [-0.1, 'normal'], [0, 'normal'], [1.35, 'stretch'], [1.46, 'roll'], [1.55, 'roll'],
    [1.76, 'roll'], [3.18, 'roll'], [3.20, 'roll'], [3.34, 'roll'], [3.36, 'miss'],
    [4.30, 'rescue', 0], [4.32, 'miss', 0],
  ]) {
    const hits = [], misses = []
    const game = new Duel({
      hit(slot, shot, pos, now, roll, cut, closeSave, stretch) { hits.push([roll, closeSave, stretch]) },
      miss(slot, shot, now, direction, x) { misses.push([slot, direction, x]) },
    })
    game.phase = 'flight'
    game.since = 0
    game.receiverX = sign * startX
    game.path = flight({ x: 0, y: 1.6, z: 2.4 }, 0,
      { ...back, direction: sign, power: 1, sideTilt: sign * tilt })
    game.swing(1, back, game.path.impact * 1000 - 10)
    const t = game.pending.contact
    game.advance(t)
    assert.equal(game.pending, undefined)
    game.advance(t + 16)
    if (expected === 'miss') {
      game.swing(1, back, t + 70)
      game.advance(t + 800)
      assert.deepEqual(game.score, [1, 0])
      assert.deepEqual(hits, [])
      assert.equal(misses.length, 1)
      const [slot, direction, x] = misses[0]
      assert.equal(slot, 1)
      assert.equal(direction, tilt ? -sign : 0)
      if (!tilt) assert.equal(x, undefined)
      else assert.ok((x + game.path.at(t / 1000).x) * sign >= 0.379)
    } else {
      assert.deepEqual(misses, [])
      assert.deepEqual(hits, [[expected === 'roll' ? -sign : 0, !!tilt && startX >= 1.46, expected === 'stretch' ? -sign : 0]])
      assert.equal(!!game.path.smashAt, expected !== 'normal')
      assert.equal(game.path.result, 'イン')
      if (expected === 'roll') assert.ok(game.path.impact > 1.1)
    }
  }
})

test('逆角へのスマッシュは台幅3.2のうち3.1まで横転して拾い、超えると空振り', () => {
  for (const sign of [-1, 1]) for (const [startX, returns, closeSave] of [
    [0, true, false], [1.33, true, false], [1.35, true, true], [1.5, true, true], [1.51, false], [2.37, false],
  ]) {
    const rolls = [], misses = []
    const game = new Duel({
      hit(slot, shot, pos, now, roll, cut, saved) { rolls.push([roll, saved]) },
      miss(slot, shot, now, direction) { misses.push(direction) },
    })
    game.phase = 'flight'
    game.since = 0
    game.receiverX = sign * startX
    game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0,
      { ...back, direction: sign, sideTilt: sign * 0.55 }, 0, 'smash')
    game.swing(1, back, game.perfectAt)
    assert.deepEqual(rolls, returns ? [[startX ? -sign : 0, closeSave]] : [])
    assert.deepEqual(misses, returns ? [] : [-sign])
    if (returns) assert.ok(game.path.smashAt)
    else assert.deepEqual(game.score, [1, 0])
  }
})

test('逆端の浮き球には横転せず、足を運んでスマッシュできる', () => {
  for (const d of [-1, 1]) {
    const hits = []
    const game = new Duel({ hit: (slot, shot, pos, now, roll, cut, save, stretch) => hits.push([roll, stretch]) })
    game.phase = 'flight'
    game.since = 0
    game.receiverX = d * 1.6
    game.path = flight({ x: 0, y: 1.56, z: 2.4 }, 0, { ...back, direction: d, sideTilt: d * 0.55 }, 0, 'lob')
    assert.ok(d * game.path.at(game.path.smashAt).x > 1.6)
    game.swing(1, back, game.path.smashAt * 1000)
    assert.deepEqual(hits, [[0, 0]])
    assert.ok(game.path.isSmash)
  }
})

test('浮き球をすくう・面を開く・スマッシュに当てるだけなら高く返り、踏み込めば低く返せる', () => {
  for (const [stroke, shot, floats] of [
    ['lob', { ...back, brush: 0.8 }, true], ['lob', { ...back, lift: 0.55 }, true],
    ['smash', { ...back, power: 0.2 }, true], ['smash', back, false],
  ]) {
    const game = new Duel()
    game.phase = 'flight'
    game.since = 0
    game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, front, 0, stroke)
    game.swing(1, shot, (game.path.smashAt ?? game.path.receiveAt) * 1000)
    assert.equal(game.source, 1)
    assert.equal(!!game.path.smashAt, floats)
    assert.equal(game.path.result, 'イン')
  }
})

test('スマッシュの受付の輪と先行入力は着台80ms前から。打球は着台後で逆振りは除く', () => {
  for (const lead of [81, 80, 50, 1]) for (const reverse of [false, true]) {
    const game = corner(1.5)
    const bounce = game.since + 1000 * game.path.impact
    const now = bounce - lead
    game.advance(now)
    assert.equal(game.smashCue(now), lead <= 80)
    game.swing(0, reverse ? { ...front, direction: 1 } : front, now)
    game.advance(bounce - 0.1)
    assert.equal(game.source, 1)
    assert.ok(game.pending.contact >= bounce)
    game.advance(game.pending.contact + 1)
    assert.equal(game.source, 0)
    assert.equal(game.path.isSmash, lead <= 80 && !reverse)
  }
})

test('足と腕が届かないスマッシュも横転で拾って浮き球にする', () => {
  const hits = [], misses = []
  const game = new Duel({
    hit(slot, shot, pos, now, roll) { hits.push(roll) },
    miss(slot) { misses.push(slot) },
  })
  game.phase = 'flight'
  game.since = 0
  game.receiverX = 1.25
  game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, { ...back, sideTilt: 0.55 }, 0, 'smash')
  const now = game.path.receiveAt * 1000
  game.advance(now)
  assert.equal(game.canReach(1, back, now), false)
  game.swing(1, back, now)
  assert.deepEqual(hits, [-1])
  assert.deepEqual(misses, [])
  assert.ok(game.path.smashAt)
})

test('普通の返球は輪が合う前後50msだけスマッシュ。早い予約は打点まで待っても対象外', () => {
  for (const shot of [front, back]) for (const delta of [-51, -50, 0, 50, 51]) {
    const game = new Duel()
    start(game)
    const { receiveAt } = game.path
    const target = game.since + receiveAt * 1000
    game.swing(1, shot, target + delta)
    assert.equal(game.source, 1)
    assert.equal(game.path.isSmash, Math.abs(delta) <= 50, String(delta))
    assert.equal(game.path.result, 'イン')
  }
  const game = new Duel()
  start(game)
  const { impact, receiveAt } = game.path
  game.swing(1, back, game.since + impact * 1000 - 40)
  assert.ok(game.pending)
  game.advance(game.since + receiveAt * 1000)
  assert.equal(game.source, 1)
  assert.equal(game.path.isSmash, false)
})

test('輪が合っても協力、弱打、カット、すくい、逆振りではスマッシュにならない', () => {
  for (const change of [null, { power: 0.2 }, { brush: -1 }, { brush: 1 }, { direction: -1 }]) {
    const game = new Duel()
    game.challenge = change === null
    start(game)
    const { receiveAt } = game.path
    game.swing(1, { ...back, ...change }, game.since + receiveAt * 1000)
    if (game.pending) game.advance(game.pending.contact)
    assert.equal(game.source, 1)
    assert.equal(game.path.isSmash, false)
  }
})

test('裏を上にして切るサーブは早振り・直接打球とも有効。手を下ろすだけの動きとすくいは除く', () => {
  for (const time of [350, 450, 600, 800, 1060, 1230, 1400, 1520]) {
    const hits = []
    const game = new Duel({ hit: (_, shot) => hits.push(shot) })
    game.toss(0, 0)
    game.swing(0, { ...back, brush: -1 }, time)
    game.swing(0, { ...front, brush: -1, lift: 0.91 }, time)
    game.swing(0, { ...back, brush: 1, lift: 1 }, time)
    assert.equal(game.phase, 'toss')
    assert.equal(game.pending, undefined)
    const cut = { ...back, brush: -1, lift: 1 }
    game.swing(0, cut, time)
    game.advance(Math.max(1100, time))
    assert.deepEqual(hits, [cut])
    assert.equal(game.path.result, 'イン')
  }
})

test('通常の対人戦は得点表示を変えず両者のインを数え、次のサーブでリセットする', () => {
  const game = new Duel({ count: () => assert.fail('チャレンジ専用の表示') })
  start(game)
  for (let i = 0; i <= 10; i++) {
    const at = game.since + game.path.receiveAt * 1000
    game.advance(at)
    assert.equal(game.streak, i)
    if (i < 10) game.swing(1 - game.source, { ...back, aim: 0, sideTilt: -0.2 }, at)
  }
  game.advance(30000)
  assert.equal(game.streak, 10)
  game.advance(32000)
  assert.equal(game.streak, 0)
})

test('浮き球は弱く面を開いても斜め下に切ればカットになり、浅い角度ではスマッシュできる', () => {
  for (const offset of [-200, 0, 200]) for (const brush of [-0.49, -0.5, -0.59, -0.8]) {
    const game = new Duel()
    game.phase = 'flight'
    game.since = 0
    game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, front, 0, 'lob')
    const shot = { ...back, brush, twist: 0.7 }
    if (brush === -0.8) Object.assign(shot, { power: 0.2, lift: 0.55 })
    const time = game.path.smashAt * 1000 + offset
    const pos = game.path.at(time / 1000)
    game.swing(1, shot, time)
    assert.equal(game.source, 1)
    assert.equal(game.path.result, 'イン')
    assert.equal(game.path.isSmash, brush === -0.49)
    if (!game.path.isSmash) {
      assert.ok(game.path.spin > 0)
      const cut = flight({ ...pos, x: -pos.x, z: -pos.z }, 0, shot)
      assert.ok(Math.abs(game.path.impact - cut.impact) < 0.05)
    }
  }
})

test('同じ打点への再入力は腕の動きを継続し、判定には最後の入力を使う', () => {
  const game = new Duel()
  start(game)
  const bounce = game.since + game.path.impact * 1000
  game.swing(1, back, bounce - 150)
  const contact = game.pending.contact
  game.swing(1, back, bounce - 50)
  assert.equal(game.pending.contact, contact)
  assert.equal(game.pending.motionStart, bounce - 150)
  assert.equal(game.pending.start, bounce - 50)
})

test('振り直して打点が変わっても腕の動きは最初の入力から続く', () => {
  const game = new Duel()
  start(game)
  const bounce = game.since + game.path.impact * 1000
  game.swing(1, back, bounce - 150)
  const contact = game.pending.contact
  game.swing(1, { ...back, direction: -1 }, bounce - 10)
  assert.ok(game.pending.contact > contact)
  assert.equal(game.pending.motionStart, bounce - 150)
  assert.equal(game.pending.start, bounce - 10)
})

test('低いスマッシュへの正方向の振りは着台240ms前から輪が重なる160ms後まで。早い返球は浮く', () => {
  for (const [offset, expected] of [
    [-241, 'miss'], [-240, 'lob'], [-201, 'lob'], [-200, 'lob'], [-151, 'lob'], [-150, 'drive'],
    [0, 'smash'], [120, 'lob'], [121, 'lob'], [160, 'lob'], [161, 'miss'],
  ]) {
    const misses = []
    const game = new Duel({ miss: slot => misses.push(slot) })
    game.phase = 'flight'
    game.since = 1000
    const path = game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, back, 0, 'smash')
    const bounce = game.since + path.impact * 1000
    const target = game.perfectAt
    game.swing(1, back, (offset < 0 ? bounce : target) + offset)
    if (offset < 0) game.advance(bounce + 20)
    assert.deepEqual(misses, expected === 'miss' ? [1] : [])
    assert.equal(game.source, expected === 'miss' ? 0 : 1)
    if (expected === 'miss') {
      game.advance(2000)
      assert.deepEqual(game.score, [1, 0])
    } else {
      assert.equal(game.path.result, 'イン')
      assert.equal(game.path.isSmash, expected === 'smash')
      assert.equal(!!game.path.smashAt, expected === 'lob')
    }
  }
})

test('普通の球は最後に振った時刻で浮き球を判定し、協力とカットは除外する', () => {
  for (const [offset, floats, challenge = false, brush = 0] of [
    [-190, true], [-150, false], [100, false], [101, true],
    [-190, false, true], [-190, false, false, -1],
  ]) {
    const game = new Duel()
    game.challenge = challenge
    start(game)
    const bounce = game.since + game.path.impact * 1000
    const target = game.perfectAt
    if (offset === -150) game.swing(1, back, bounce - 195)
    game.swing(1, { ...back, power: 1, brush }, (offset < 0 ? bounce : target) + offset)
    if (offset < 0) game.advance(target)
    assert.equal(game.source, 1)
    assert.equal(!!game.path.smashAt, floats, String(offset))
  }
})

test('低いスマッシュは表裏とも正方向だけ早めの入力と遠い打点を救済する', () => {
  for (const face of [front, back]) for (const reverse of [false, true]) {
    const shot = reverse ? { ...face, direction: -face.direction } : face
    for (const [offset, distance, returns] of [
      [-220, 0, !reverse], [0, 2.65, true], [0, 2.67, !reverse],
      [0, 2.90, !reverse], [0, 2.92, false],
    ]) {
      const game = new Duel()
      game.phase = 'flight'
      game.since = 0
      const path = game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, back, 0, 'smash')
      const now = game.perfectAt
      game.receiverX = -path.at(now / 1000).x + 3.4 * (now / 1000 - 0.04) + distance
      game.swing(1, shot, offset ? path.impact * 1000 + offset : now)
      if (offset) game.advance(now)
      assert.equal(game.source, returns ? 1 : 0)
    }
  }
})

test('遠隔の返球は通信時間を引いて判定し、確定した失点は戻さない', () => {
  for (const [offset, lag, expected] of [
    [60, 0, 'lob'], [60, 40, 'smash'], [180, 19, 'miss'], [180, 20, 'lob'], [200, 100, 'point'],
  ]) {
    const game = new Duel()
    game.phase = 'flight'
    game.since = 1000
    game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, back, 0, 'smash')
    const received = game.perfectAt + offset
    game.swing(1, back, received, lag)
    if (expected === 'point') {
      assert.deepEqual(game.score, [1, 0])
      assert.equal(game.phase, 'point')
    } else if (expected === 'miss') {
      assert.equal(game.source, 0)
      assert.equal(game.pending, undefined)
    } else {
      assert.equal(game.source, 1)
      assert.equal(game.since, received)
      assert.equal(game.path.isSmash, expected === 'smash')
      assert.equal(!!game.path.smashAt, expected === 'lob')
    }
  }
})

test('遠隔で予約したスイングは補正した入力時刻を保ち、両PCで同じ球になる', () => {
  const host = new Duel(), guest = new Duel()
  start(host)
  start(guest)
  const bounce = host.since + host.path.impact * 1000
  const event = { msg: { slot: 1, ...back }, now: bounce - 120, lag: 40 }
  for (const [game, { msg, now, lag }] of [[host, event], [guest, JSON.parse(JSON.stringify(event))]]) {
    game.swing(msg.slot, msg, now, lag)
    assert.equal(game.pending.start, bounce - 160)
    assert.equal(game.pending.motionStart, now)
    game.advance(bounce + 60)
    assert.equal(game.source, 1)
    assert.ok(game.path.smashAt)
  }
  assert.deepEqual(guest.path.at(0.2), host.path.at(0.2))
})

test('2人チャレンジは台の両端ぎりぎりで横転したときだけ歓声を出す', () => {
  for (const [start, brush, expected] of [[1.5, 0, false], [1.6, 0, true], [1.6, -1, false]]) {
    const saves = []
    const game = new Duel({ hit(slot, shot, pos, now, roll, cut, saved) { saves.push(saved) } })
    game.challenge = true
    game.phase = 'flight'
    game.since = 0
    game.receiverX = start
    game.path = flight({ x: 0, y: 2.4, z: 2.4 }, 0, { ...back, sideTilt: 0.55 }, 0, 'smash')
    game.swing(1, { ...back, brush }, game.path.receiveAt * 1000)
    assert.deepEqual(saves, [expected])
  }
})

test('トス音はサーバーのトス成立時だけ一度鳴る', () => {
  let count = 0
  const game = new Duel({ toss: () => count++ })
  game.toss(1, 0)
  assert.equal(count, 0)
  game.toss(0, 10)
  game.toss(0, 20)
  assert.equal(count, 1)
})

test('手元の小さな振りはサーブ・着台前・通過後に無反応、遅延時も振った位置で判定', () => {
  const touch = { ...back, power: 0.175, nearOnly: true }
  for (const challenge of [true, false]) for (const [offset, lag, hit] of [
    [-150, 0, false], [-150, 70, false], [0, 0, true], [90, 60, true], [150, 0, false],
  ]) {
    const misses = []
    const game = new Duel({ miss: slot => misses.push(slot) })
    game.challenge = challenge
    game.toss(0, 0)
    game.swing(0, touch, 1050)
    assert.equal(game.phase, 'toss')
    game.swing(0, back, 1060)
    const now = game.since + game.path.receiveAt * 1000 + offset + lag
    game.swing(1, touch, now, lag)
    assert.equal(game.source, hit ? 1 : 0)
    assert.equal(game.pending, undefined)
    assert.deepEqual(misses, [])
  }
})
