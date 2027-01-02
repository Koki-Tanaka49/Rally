import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeLevel, matchStep, matchReceive, cpuReturn, perfectTimeMs, perfectReturn, radius, edgeRoll, playerRoll, rollMiss, stretchLob, reachDirection, contactTime, bounceAt, cpuDrive, cpuAim, cpuLob, smashWindow, smashPreview, strongDrive, cpuLevels, cpuReceive, cpuRecoveryX, flight, gameOver, playerServes, serve, toss, withinReach } from './public/physics.js'

const center = { x: 0, y: 1.56, z: 2.4 }
const shot = { twist: 0, power: 0.6, direction: 1, aim: 0.375, sideTilt: 0, lift: 0 }

test('奥の右利きCPUは画面左を表、右を裏で拾い、中央だけは立ち位置で判断する', () => {
  const { normal } = cpuLevels
  const left = flight(center, 0, { ...shot, direction: -1 })
  const right = flight(center, 0, shot)
  for (const start of [-0.8, 0, 0.8]) {
    assert.equal(cpuReceive(normal, start, left).forehand, true)
    assert.equal(cpuReceive(normal, start, right).forehand, false)
  }
  const middle = flight(center, 0, { ...shot, brush: 1 })
  assert.equal(cpuReceive(normal, -0.8, middle).forehand, false)
  assert.equal(cpuReceive(normal, 0.8, middle).forehand, true)
})

test('弱・中・強の順に速く広く攻める', () => {
  const { easy, normal, hard } = cpuLevels
  assert.deepEqual(normal, { reaction: 0.037, speed: 2.94, duration: 0.67, width: 1.53, power: 0.87, lobRate: 0.35, steady: 0.85 })
  assert.equal(easy.duration, 0.89)
  assert.equal(hard.duration, 0.56)
  assert.ok(hard.reaction < normal.reaction && hard.speed > normal.speed)
  assert.ok(hard.power > normal.power && hard.power <= 1)
  assert.ok(cpuAim(hard, 0, 1) > cpuAim(normal, 0, 1))
})

test('最強は両端へ速く振り、同じ打ち方でも返球がより外へ流れる', () => {
  const { hard, expert } = cpuLevels
  assert.equal(expert.duration, 0.54)
  assert.ok(expert.power > hard.power && expert.power <= 1)
  assert.equal(cpuAim(expert, 0, 0.5), 0)
  for (const r of [0.125, 0.25, 0.375]) {
    assert.equal(cpuAim(expert, 0, r), -cpuAim(expert, 0, 1 - r))
  }
  const wide = level => Array.from({ length: 100 }, (_, i) => cpuAim(level, 0, (i + 0.5) / 100))
    .filter(x => Math.abs(x * bounceAt) > 1).length
  assert.ok(wide(hard) >= 45 && wide(expert) >= 48 && wide(expert) > wide(hard))
  for (const direction of [-1, 1]) {
    const returned = level => {
      const x = cpuAim(level, 0, direction < 0 ? 0 : 1)
      const path = flight({ ...center, x }, x / level.duration, { ...shot, direction })
      assert.equal(path.result, 'イン')
      return direction * path.at(path.impact).x
    }
    assert.ok(returned(expert) > returned(hard))
  }
})

test('普通の球は全段階で返せ、最強は逆を突かれた速球にも飛び込める', () => {
  for (const direction of [-1, 1]) {
    const levels = [cpuLevels.easy, cpuLevels.normal, cpuLevels.hard, cpuLevels.expert]
    const catches = (path, start = 0) => levels.map(level => cpuReceive(level, start, path).reachable)
    const drive = tilt => flight(center, 0, { ...shot, direction, power: 1, sideTilt: direction * tilt })
    assert.deepEqual(catches(flight(center, 0, { ...shot, direction })), [true, true, true, true])
    assert.deepEqual(catches(drive(0.30)), [true, true, true, true])
    assert.deepEqual(catches(drive(0.50)), [true, true, true, true])
    // CPUが逆側に寄ったところへ、実際の横速度を持つ球を端へ打ち返す。
    function crossCourt(distance) {
      const start = -direction * distance
      const x = direction * 0.6
      return levels.map(level => {
        const vx = (x - start) / level.duration
        const path = flight({ ...center, x }, vx, { ...shot, direction, power: 1, sideTilt: direction * 0.5 })
        assert.equal(path.result, 'イン')
        return cpuReceive(level, start, path).reachable
      })
    }
    assert.deepEqual(crossCourt(0.5), [false, true, true, true])
    assert.deepEqual(crossCourt(0.9), [false, true, true, true])
    assert.deepEqual(crossCourt(1.35), [false, false, true, true])
    assert.deepEqual(crossCourt(1.65), [false, false, true, true])
    assert.deepEqual(crossCourt(1.85), [false, false, true, true])
    assert.deepEqual(crossCourt(2.1), [false, false, true, true])
    assert.deepEqual(crossCourt(3.0), [false, false, true, false])
  }
})

test('CPUは打った直後の位置を保ち、中央に戻って逆側の速球に追いつく', () => {
  for (const direction of [-1, 1]) {
    for (const [level, distance, stroke] of [
      [cpuLevels.easy, 0.5], [cpuLevels.normal, 1.35], [cpuLevels.hard, 2.2, 'smash'], [cpuLevels.expert, 2.6, 'smash'],
    ]) {
      const start = -direction * distance
      const x = direction * 0.6
      const path = flight({ ...center, x, y: stroke ? 2.4 : center.y }, (x - start) / level.duration,
        { ...shot, direction, power: 1, sideTilt: direction * 0.5 }, 0, stroke)
      assert.equal(path.result, 'イン')
      assert.equal(cpuRecoveryX(level, start, 0.18), start)
      const ready = cpuRecoveryX(level, start, level.duration)
      assert.ok(Math.abs(ready) < distance && ready * start >= 0)
      assert.equal(Math.abs(cpuRecoveryX(level, start, 2)), 0)
      assert.equal(cpuReceive(level, start, path).reachable, false)
      assert.equal(cpuReceive(level, ready, path).reachable, true)
    }
  }
})

test('最強も疲れて中央への戻りが遅れると台外に曲がる球には届かない', () => {
  const level = cpuLevels.expert
  const start = -2.15
  const path = flight({ x: -0.0875, y: 1.12, z: 1.2 }, 2.75 / level.duration,
    { ...shot, power: 1, sideTilt: 0.5, twist: 0.7 }, 1)
  assert.equal(path.result, 'イン')
  const ready = cpuRecoveryX(level, start, level.duration * bounceAt)
  assert.equal(cpuReceive(level, ready, path).reachable, true)
  assert.equal(cpuReceive(level, ready, path, 4).reachable, false)
})

test('CPUは左右の外から端を狙っても台の内側でバウンドさせる', () => {
  for (const level of Object.values(cpuLevels)) for (const x of [-2.5, 0, 2.5]) {
    for (const edge of [0, 1]) {
      const target = cpuAim(level, x, edge)
      const bounce = x + (target - x) * bounceAt
      assert.ok(Math.abs(bounce) < 1.6)
      assert.ok(edge ? target > 0 : target < 0)
    }
  }
})

test('先攻から2点ずつサーブが交代し、10対10からは1点ずつ、2点差で決着する', () => {
  assert.deepEqual([[0,0], [0,1], [1,1], [1,2], [1,3], [9,9], [9,10], [10,10], [11,10], [11,11], [11,12]]
    .map(pair => playerServes(...pair)), [true, true, false, false, true, false, false, true, false, true, false])
  for (const [a, b] of [[10, 0], [10, 10], [11, 10], [19, 18]]) assert.equal(gameOver(a, b), false)
  for (const [a, b] of [[11, 9], [0, 11], [12, 10], [18, 20]]) assert.equal(gameOver(a, b), true)
})

test('エンドラインの外で頭より高くトスし、落下中に打点を通る', () => {
  assert.ok(toss.z > 2.5 && toss.height(0) > 1.02)
  assert.ok(toss.height(0.53) > 3.9 && toss.height(0.53) < 4.1)
  assert.ok(toss.reach > 0.53 && toss.end > toss.reach)
  assert.ok(toss.height(toss.reach) < 2.6 && toss.height(toss.end) > 1.02)
  for (let t = toss.reach; t < toss.end; t += 0.01) assert.ok(toss.height(t + 0.01) < toss.height(t))
})

test('自分のサーブは上昇中の0.35秒から落下中の1.52秒まで振れ、トスの高さとCPUのテンポは変わらない', () => {
  const age = seconds => toss.time(seconds, true)
  assert.ok(age(0.349) < toss.start && age(0.35) >= toss.start)
  assert.ok(age(1.04) < toss.reach && age(1.05) > toss.reach)
  assert.ok(age(1.52) < toss.end && age(1.53) > toss.end)
  assert.ok(toss.height(age(0.60)) < toss.height(age(0.59)))
  assert.ok(Math.abs(toss.height(age(0.59)) - 4) < 0.01)
  assert.equal(toss.time(1, false), 1)
  assert.equal(toss.time(1.4, false), 1.4)
})

test('サーブは振った側へ進み、自陣に弾んでネットを越え、相手の台に弾んでから受けられる', () => {
  for (const direction of [-1, 1]) for (const power of [0.25, 0.6, 1])
    for (const t of [toss.reach, 1, toss.end]) {
      const y = toss.height(t)
      const path = serve(y, { ...shot, direction, power, sideTilt: -direction * 0.35, twist: -direction * 0.3 })
      assert.equal(path.result, 'イン')
      assert.deepEqual(path.at(0), { x: direction * 0, y, z: toss.z })
      const own = path.at(path.first), far = path.at(path.impact)
      assert.ok(own.z > 0 && own.z < 2.5 && far.z < 0 && far.z > -2.5)
      assert.ok(direction * own.x > 0 && direction * far.x > 0 && Math.abs(far.x) < 1.6)
      for (const at of [path.first, path.impact]) {
        assert.ok(Math.abs(path.at(at).y - 1.113) < 1e-6)
        assert.ok(path.at(at - 0.001).y > 1.113 && path.at(at + 0.001).y > 1.113)
      }
      const net = path.at(path.first + (path.impact - path.first) * own.z / (own.z - far.z))
      assert.ok(Math.abs(net.z) < 1e-6 && net.y > 1.49)
      assert.ok(path.catchAt > path.impact && path.at(path.catchAt).y > 1.113)
      assert.ok(Math.abs(path.at(path.receiveAt).z + 2.4) < 1e-6)
    }
})

test('CPUのサーブは強さと左右の傾きが設定範囲の端でも相手の台に入る', () => {
  for (const direction of [-1, 1]) for (const power of [0.65, 0.8, 0.85, 0.9, 0.93, 0.97, 1])
    for (const sideTilt of [-0.35, 0.35]) {
      const path = serve(toss.height(1), { ...shot, direction, power, sideTilt, aim: 0.3 })
      assert.equal(path.result, 'イン')
      const land = path.at(path.impact)
      assert.ok(land.z < 0 && land.z >= -2.5 && Math.abs(land.x) <= 1.6)
    }
})

test('サーブの強さ、角度、ネット、レット、アウトを区別する', () => {
  const normal = serve(1.6, shot)
  assert.ok(serve(1.6, { ...shot, power: 1 }).first < normal.first)
  const wide = serve(1.6, { ...shot, sideTilt: 0.4 })
  assert.ok(wide.at(wide.impact).x > normal.at(normal.impact).x)
  assert.equal(serve(1.6, { ...shot, power: 0.25, lift: -1 }).result, 'ネット')
  assert.equal(serve(1.6, { ...shot, power: 0.25, lift: -0.85 }).result, 'レット')
  assert.equal(serve(1.6, { ...shot, power: 1, lift: 1 }).result, 'アウト')
})

test('自分のサーブは強くひねっても自陣から相手の台に入り、端付近も打ち分けられる', () => {
  const assisted = change => serve(1.6, { ...shot, power: 1, ...change }, { keepIn: true })
  for (const direction of [-1, 1]) {
    for (const aim of [-1, 0, 1]) for (const lift of [0, 0.6, 1]) {
      const sideTilt = direction * Math.sqrt(1 - lift ** 2)
      const p = assisted({ direction, aim, lift, sideTilt, twist: direction })
      assert.equal(p.result, 'イン')
      const own = p.at(p.first), far = p.at(p.impact)
      assert.ok(own.z > 0 && own.z < 2.5 && Math.abs(own.x) < 1.6)
      assert.ok(far.z < 0 && far.z > -2.5 && Math.abs(far.x) < 1.6)
      assert.ok(direction * far.x > 0)
    }
  }
  const landing = p => p.at(p.impact)
  assert.ok(landing(assisted({ sideTilt: 0.95 })).x > landing(assisted({ sideTilt: 0.85 })).x)
  assert.ok(landing(assisted({ lift: 1 })).z < landing(assisted({ lift: 0.8 })).z)
  assert.deepEqual(landing(assisted({})), landing(serve(1.6, { ...shot, power: 1 })))
  assert.equal(assisted({ power: 0.25, lift: -1 }).result, 'ネット')
  assert.equal(assisted({ power: 0.25, lift: -0.85 }).result, 'レット')
})

test('標準の振りと軽い裏は、バウンド直後から受付の最後までネットを越えて台に入る', () => {
  for (const [y, z] of [
    [1.12, 1.2], [1.2626, 1.463], [1.3069, 1.556], [1.3633, 1.686],
    [1.377, 1.72], [1.4, 1.8], [1.425, 1.85],
    [1.56, 2.4], [1.56, 2.656], [1.56, 2.76], [1.56, 2.812],
    [1.56, 2.904], [1.573, 3.05], [1.559, 3.16], [1.5511, 3.214], [1.5308, 3.324],
    [1.5101, 3.417],
  ]) {
    for (const swing of [shot, { ...shot, direction: -1 }, { ...shot, power: 0.25, aim: 0 }]) {
      const path = flight({ x: 0, y, z }, 0, swing)
      assert.equal(path.result, 'イン')
      const land = path.at(path.impact)
      assert.ok(land.z < 0 && land.z >= -2.5 && Math.abs(land.x) <= 1.6)
      assert.ok(path.at(path.impact + 0.05).y > land.y)
    }
  }
})

test('同じ振りで左右に打ち分けられ、押す力、入射方向、加速度で軌道が変わる', () => {
  for (const direction of [-1, 1]) {
    const point = (params, incoming = 0) =>
      flight(center, incoming, { ...shot, direction, ...params }).at(0.3)
    assert.ok(point({ sideTilt: -0.45 }).x < 0)
    assert.ok(point({ sideTilt: 0.45 }).x > 0)
    assert.ok(point({}).x * direction > 0)
    assert.ok(point({}, 1).x > point({}, -1).x)
    assert.ok(point({ power: 1 }).z < point({ power: 0.4 }).z)
    assert.ok(point({ aim: 0.8 }).z < point({ aim: 0 }).z)
    assert.ok(point({ lift: 0.3 }).y > point({ lift: -0.3 }).y)
  }
})

const degrees = value => Math.sin(value * Math.PI / 180)
// side の側へ面を angle 度向け、同じ側へ twist だけひねって x から打つ。
const angled = (x, side, angle, twist = 0, params = {}, stroke) => flight({ ...center, x }, x / 0.54,
  { ...shot, direction: side, sideTilt: side * degrees(angle), twist: side * twist, ...params }, 0, stroke)

test('台の中央からは、面を大きく横に向けて強くひねったときだけ外れる', () => {
  for (const side of [-1, 1]) for (const direction of [-1, 1]) for (const x of [-0.5, 0, 0.5]) {
    for (const stroke of [undefined, 'smash', 'lob']) for (const power of [0.25, 0.6, 1]) for (const brush of [-0.8, 0]) {
      const play = (angle, twist) => angled(x, side, angle, twist, { direction, power, brush }, stroke)
      for (const angle of [30, 50, 65]) for (const twist of [-1, 0, 1]) {
        const p = play(angle, twist)
        assert.equal(p.result, 'イン')
        assert.ok(p.at(p.impact).x * side > 0)
      }
      assert.equal(play(80, 0).result, 'イン')
      assert.equal(play(80, 1).result, 'アウト')
    }
  }
})

test('端から同じ側へ面を向けると外れ、同じ向きにひねるほど小さな角度で外れる', () => {
  for (const side of [-1, 1]) for (const edge of [1.4, 1.6, 2]) {
    const out = (angle, twist) => angled(edge * side, side, angle, twist).result === 'アウト'
    for (const twist of [-1, 0, 1]) assert.ok(!out(30, twist))
    assert.ok(!out(45, 0))
    assert.ok(out(45, 1))
    assert.ok(out(55, 0))
    // 内側へのひねりは助けにも不利にもならない。
    assert.ok(!out(45, -1))
    assert.ok(out(55, -1))
  }
})

test('端から中央や逆の角へは、大きく面を向けてひねっても返せる', () => {
  for (const side of [-1, 1]) for (const edge of [1.4, 1.6, 2]) {
    const cross = (angle, twist) => angled(-edge * side, side, angle, twist)
    for (const angle of [30, 50, 70]) for (const twist of [-1, 0, 1]) {
      const p = cross(angle, twist)
      assert.equal(p.result, 'イン')
      assert.ok(p.at(p.impact).x * side > 0)
    }
    assert.equal(angled(edge * side, side, 0).result, 'イン')
  }
})

test('打つ位置と面の角度に応じて、着地点はなめらかに外へ伸びる', () => {
  const landing = p => p.at(p.impact).x
  for (const twist of [0, 1]) {
    for (let angle = 0; angle < 80; angle++) {
      const step = landing(angled(1.5, 1, angle + 1, twist)) - landing(angled(1.5, 1, angle, twist))
      assert.ok(step > 0 && step < 0.12)
    }
    for (let x = 0; x < 1.6; x += 0.02)
      assert.ok(Math.abs(landing(angled(x + 0.02, 1, 45, twist)) - landing(angled(x, 1, 45, twist))) < 0.05)
  }
})

test('奥へのオーバーだけ防ぎ、サイドアウト、ネット、自陣バウンドは残す', () => {
  const play = (params) => flight(center, 0, { ...shot, ...params })
  const wide = play({ sideTilt: 0.99, twist: 1 })
  assert.equal(wide.result, 'アウト')
  assert.ok(wide.at(wide.impact).x > 1.6)
  const long = play({ power: 1, lift: 0.7, aim: 0.8 })
  assert.equal(long.result, 'イン')
  const end = long.at(long.impact)
  assert.ok(end.z >= -2.5 && end.z < -2.4)
  assert.ok(long.at(long.impact + 0.01).y > end.y)
  assert.ok(Math.abs(long.at(long.impact - 0.001).z - end.z) < 0.01)
  const net = flight({ x: 0, y: 1.12, z: 1.2 }, 0, { ...shot, lift: -0.9 })
  assert.equal(net.result, 'ネット')
  assert.ok(net.at(net.impact + 0.1).z > 0)
  assert.equal(play({ power: 0.25, aim: -0.8, lift: -1 }).result, '自陣に落下')
})

test('日常的な傾きで台の端からでも返せ、面を伏せると速くなる', () => {
  for (const direction of [-1, 1]) {
    const origin = { ...center, x: direction * 0.92 }
    const play = (lift, sideTilt) => flight(origin, direction, { ...shot, direction, lift, sideTilt })
    for (const tilt of [-0.5, 0, 0.5]) {
      const low = play(-0.45, tilt)
      const high = play(0.45, tilt)
      assert.equal(low.result, 'イン')
      assert.equal(high.result, 'イン')
      assert.ok(low.at(0.25).z + 0.2 < high.at(0.25).z)
    }
    const a = play(-0.499, 0.499)
    const b = play(-0.501, 0.501)
    assert.ok(Math.abs(a.at(a.impact).x - b.at(b.impact).x) < 0.02)
    assert.ok(Math.abs(a.at(a.impact).z - b.at(b.impact).z) < 0.02)
  }
})

test('表裏ともひねりで着地点を変えずに曲がり、立てた構えで以前より速く返せる', () => {
  for (const direction of [-1, 1]) {
    const play = (twist) => flight(center, 0, { ...shot, direction, twist, aim: 0 })
    const straight = play(0)
    const neutral = straight.at(straight.impact).x
    assert.ok(straight.at(0.2).z < 1.368 - 0.03)
    for (const side of [-1, 1]) {
      const path = play(side * 0.5)
      assert.equal(path.result, 'イン')
      const x = path.at(path.impact).x
      assert.ok(Math.abs(x - neutral) < 1e-8)
      assert.ok(side * (neutral / 2 - path.at(path.impact / 2).x) > 0.05)
    }
  }
})

test('遅い打点でのすくい上げは弱打でも台に届き、着地後に減速する', () => {
  for (const [direction, z] of [[-1, 3.694], [1, 3.897]]) {
    for (const power of [0.25, 0.8]) for (const lift of [0, 0.35]) {
      const p = flight({ x: 0, y: 1.34, z }, 0, { ...shot, power, direction, lift, brush: 1 })
      assert.equal(p.result, 'イン')
      const land = p.at(p.impact)
      assert.ok(land.z < -0.7 && land.z >= -2.5)
      assert.ok(Math.abs(land.x) < 1e-8)
      assert.ok(p.at(p.impact / 2).y > 2.7)
      assert.ok(land.z - p.at(p.impact + 0.05).z < p.at(p.impact - 0.05).z - land.z)
    }
  }
})

test('端からでも面で逆側を狙え、ひねりは飛行中とバウンド後の横移動に効く', () => {
  for (const direction of [-1, 1]) {
    const edge = { ...center, x: direction * 0.9 }
    for (const z of [1.7, 2.4, 3.2]) {
      const p = flight({ ...edge, z }, direction, { ...shot, direction, sideTilt: -direction * 0.3 })
      assert.ok(p.at(p.impact).x * direction < -0.3)
    }
    const p = flight(center, 0, { ...shot, direction, twist: direction * 0.7 })
    const land = p.at(p.impact)
    const mid = p.at(p.impact / 2)
    assert.ok((land.x / 2 - mid.x) * direction > 0.1)
    assert.ok((p.at(p.impact + 0.08).x - land.x) * direction > 0.1)
    assert.ok(Math.abs(p.at(p.impact - 0.00001).x - land.x) < 0.001)
  }
})

test('台の後ろで落ちた球を打点からすくい、手前の縁を越して返せる', () => {
  const point = { x: 0.45, y: 0.82, z: 4.8 }
  for (const aim of [-1, 0, 1]) for (const lift of [-1, 0, 0.35]) {
    for (const brush of [0.6, 1]) {
      const p = flight(point, 0, { ...shot, power: 0.25, aim, lift, brush })
      assert.deepEqual(p.at(0), point)
      const speed = point.z - p.at(0.01).z
      assert.ok(p.at((point.z - 2.5) * 0.01 / speed).y > 1.113)
      if (lift >= 0) assert.equal(p.result, 'イン')
    }
  }
})

test('同じひねりでも速球だけが大きく曲がり、遅球は弱く曲がり、浮き球・後方からのすくいは直進する', () => {
  for (const twist of [-1, 1]) {
    for (const [params, fast, point = center] of [
      [{ power: 1, lift: -0.2 }, true],
      [{ power: 0.25 }, false],
      [{ power: 1, lift: 0.55 }, false],
      [{ brush: 1 }, false, { x: 0, y: 0.82, z: 4.8 }],
    ]) {
      const play = turn => flight(point, 0, { ...shot, ...params, twist: turn })
      const p = play(twist)
      const base = play(0)
      const t = p.impact
      const bend = (p.at(t).x / 2 - p.at(t / 2).x) * twist
      assert.equal(p.result, 'イン')
      if (fast) {
        assert.ok(Math.abs(bend - 0.275) < 0.001)
        const half = play(twist / 2)
        const halfBend = (half.at(t).x / 2 - half.at(t / 2).x) * twist
        assert.ok(Math.abs(halfBend - 0.1375) < 0.001)
        assert.ok((p.vx - half.vx) * twist > 0)
      } else if (params.power === 0.25) {
        assert.ok(bend > 0 && bend < 0.125)
        assert.ok((p.vx - base.vx) * twist > 0)
      } else {
        assert.ok(Math.abs(bend) < 0.01)
        assert.ok(Math.abs(p.at(t + 0.1).x - base.at(t + 0.1).x) < 0.05)
      }
    }
  }
})

test('早打ちは速く振った側へ、遅い打点は正面寄りに返り、すくいは変わらない', () => {
  for (const direction of [-1, 1]) {
    const paths = [1, 0, -1].map(timing => flight(center, 0, { ...shot, direction }, timing))
    for (const [a, b] of [[0, 1], [1, 2]]) {
      assert.ok(paths[a].at(0.1).z < paths[b].at(0.1).z)
      const x = p => p.at(p.impact).x * direction
      assert.ok(x(paths[a]) > x(paths[b]))
    }
  }
  const cut = { ...shot, brush: 1 }
  assert.deepEqual(flight(center, 0, cut, 1).at(0.3), flight(center, 0, cut, -1).at(0.3))
})

test('表も裏もバウンド直後と遅い打点で、普通の振りと軽い振りが相手の台に届く', () => {
  for (const [direction, z, y, timing] of [
    [-1, 1.2, 1.12, 1], [-1, 3.378, 1.5192, -0.815],
    [1, 1.2, 1.12, 1], [1, 3.7, 1.43, -1], [1, 3.864, 1.3655, -1],
    [-1, 3.799, 1.391, -1], [1, 4.285, 1.16, -1],
  ]) {
    for (const power of [0.25, 0.6]) {
      const p = flight({ x: 0, y, z }, 0, { ...shot, direction, power, aim: 0, twist: 1 }, timing)
      assert.equal(p.result, 'イン')
      if (power === 0.25) assert.ok(p.spin >= 0 && p.spin <= 0.25)
    }
  }
})

test('少し遅い横振りは持ち替えた面だけ届き、上振りの限界は越えない', () => {
  for (const [face, z] of [['front', 3.95], ['back', 4.45]]) {
    const stroke = { face, brush: 0 }
    assert.equal(withinReach(stroke, z, face, 4.8), true)
    assert.equal(withinReach(stroke, z, undefined, 4.8), false)
    assert.equal(withinReach(stroke, z, face, z - 0.01), false)
  }
})

test('振り下ろしはすくいより高く、強く切るほど着台時に減速し、手首で左右に切れる', () => {
  const play = (power, twist = 0, brush = -1) =>
    flight(center, 0, { ...shot, brush, power, twist })
  const strong = play(1)
  const scoop = play(1, 0, 1)
  const ratio = p => {
    const z = t => p.at(p.impact + t).z
    return (z(0) - z(0.05)) / (z(-0.05) - z(0))
  }
  assert.ok(strong.at(strong.impact / 2).y > 3.15)
  assert.ok(strong.at(strong.impact / 2).y > scoop.at(scoop.impact / 2).y)
  assert.ok(ratio(strong) < ratio(play(0.4)))
  assert.equal(strong.vx, 0)
  for (const side of [-1, 1]) {
    const p = play(1, side)
    assert.equal(p.result, 'イン')
    const curve = side * (p.at(p.impact).x / 2 - p.at(p.impact / 2).x)
    assert.ok(curve > 0.45 && curve < 0.47)
    assert.ok(side * p.vx > 0)
  }
})

test('斜め上はバウンド後に伸び、斜め下は減速し、横回転も段階的に変わる', () => {
  const play = brush => flight(center, 0, { ...shot, power: 1, twist: 1, brush })
  const speed = p => (p.at(p.impact).z - p.at(p.impact + 0.1).z) / 0.1
  const flat = play(0), half = play(-0.5), full = play(-1)
  assert.ok(speed(play(0.14)) > speed(flat))
  assert.ok(speed(flat) > speed(half) && speed(half) > speed(full))
  assert.ok(flat.spin > half.spin && half.spin > full.spin && full.spin > 0)
})

test('後ろの低い打点でもカットは台に届き、高く浮いた球もひねりに応じて曲がる', () => {
  for (const side of [-1, 1]) {
    const play = twist => flight({ x: 0, y: 0.7, z: 4.8 }, 0,
      { ...shot, brush: -1, twist: side * twist, lift: 0.35 })
    const full = play(1)
    assert.equal(full.result, 'イン')
    assert.ok(full.at(full.impact).z < -1.3)
    assert.ok(full.at(full.impact / 2).y > 2.5)
    assert.equal(Math.abs(play(0).spin), 0)
    assert.ok(side * full.spin > side * play(0.5).spin)
    assert.ok(side * play(0.5).spin > 0)
  }
})

test('軽いカットもひねりに応じて左右に曲がり、着台後も同じ側に抜ける', () => {
  for (const side of [-1, 1]) {
    let previous = 0
    for (const amount of [0, 0.25, 0.5, 1]) {
      const p = flight(center, 0, { ...shot, power: 0.4, brush: -1, twist: side * amount })
      const end = p.at(p.impact)
      const curve = side * (end.x / 2 - p.at(p.impact / 2).x)
      assert.equal(p.result, 'イン')
      assert.ok(cpuReceive(cpuLevels.normal, 0, p).reachable)
      if (amount === 0) assert.equal(Math.abs(curve), 0)
      else {
        assert.ok(curve > previous)
        assert.ok(side * (p.at(p.impact + 0.1).x - end.x) > 0)
      }
      previous = curve
    }
    assert.ok(previous > 0.16)
  }
})

test('小さなひねりでもカットは高く曲がり、着台後に相手の打点まで届く', () => {
  for (const power of [0.4, 1]) for (const side of [-1, 1]) {
    const p = flight(center, 0, { ...shot, power, brush: -1, twist: side * 0.16 })
    const mid = p.at(p.impact / 2)
    const end = p.at(p.impact)
    assert.equal(p.result, 'イン')
    assert.ok(mid.y > 3.15 && mid.y < 3.5)
    assert.ok(side * (end.x / 2 - mid.x) > 0.085)
    assert.ok(cpuReceive(cpuLevels.normal, 0, p).reachable)
    const receive = p.at(p.receiveAt)
    assert.ok(Math.abs(receive.x) < 3.5 && receive.y > 0.7)
  }
})

test('斜めのカットでも後ろの球を拾え、落下による受付上限は越えない', () => {
  for (const face of ['front', 'back']) {
    const cut = { face, brush: -0.6 }
    assert.equal(withinReach(cut, 4.8, null, 4.8), true)
    assert.equal(withinReach(cut, 4.8, null, 4.8, 5.088), true)
    assert.equal(withinReach(cut, 4.8, null, 4.3, 4.528), false)
    assert.equal(withinReach({ face, brush: 0 }, 4.8, null, 4.8), false)
  }
})

test('余裕のあるサーブレシーブは各難易度の基本確率で浮く', () => {
  const path = serve(1.6, shot)
  assert.equal(path.result, 'イン')
  assert.equal(smashWindow(path, path.catchAt), false)
  for (const level of Object.values(cpuLevels)) {
    const receive = cpuReceive(level, 0, path)
    assert.equal(receive.reachable, true)
    assert.equal(receive.stretched, false)
    assert.equal(receive.rollDirection, 0)
    assert.ok(cpuReturn(level, receive, path, false, level.lobRate - 0.0001).smashAt)
    assert.equal(cpuReturn(level, receive, path, false, level.lobRate), undefined)
  }
})

test('弱・中は苦しい返球が浮く。協力では抽選しない', () => {
  for (const [level, rate] of [[cpuLevels.easy, 0.45], [cpuLevels.normal, 0.35]]) {
    const receive = cpuReceive(level, 0, flight(center, 0, shot))
    assert.ok(cpuLob(level, receive, false, rate - 0.0001))
    assert.equal(cpuLob(level, receive, false, rate), undefined)
    const wide = { ...receive, stretched: true }
    assert.equal(cpuLob(level, wide, true, 0), undefined)
    assert.equal(cpuLob(level, wide, false, 0.99).result, 'イン')
  }
})

test('強は30%、最強は25%の境界で浮き球を判定し、協力と届かない球を除く', () => {
  for (const [level, rate] of [[cpuLevels.hard, 0.30], [cpuLevels.expert, 0.25]]) {
    for (const stretched of [false, true]) {
      const receive = { contact: { ...center, z: -2.4 }, reachable: true, stretched }
      assert.equal(cpuLob(level, receive, false, rate - 0.0001).result, 'イン')
      assert.equal(cpuLob(level, receive, false, rate), undefined)
      assert.equal(cpuLob(level, receive, true, 0), undefined)
      assert.equal(cpuLob(level, { ...receive, reachable: false }, false, 0), undefined)
    }
  }
})

test('CPUの浮き球は左右・浅深で台に入り、頂点で強打できる', () => {
  for (const x of [-2.2, 0, 2.2]) for (const z of [-0.8, -2.4, -3.5]) for (const y of [1.12, 2.2]) {
    const path = cpuLob(cpuLevels.normal, { contact: { x, y, z }, reachable: true }, false, 0)
    assert.equal(path.result, 'イン')
    assert.ok(smashPreview(path, 0))
    assert.equal(smashWindow(path, path.impact - 0.001), false)
    assert.ok(smashWindow(path, path.impact))
    assert.ok(smashWindow(path, path.impact + 0.001))
    assert.ok(smashWindow(path, path.impact + 0.08))
    assert.ok(smashWindow(path, path.smashAt))
    assert.ok(smashPreview(path, path.smashAt + 0.13))
    assert.ok(smashPreview(path, path.smashAt + 0.24))
    assert.ok(smashWindow(path, path.second - 0.001))
    assert.equal(smashWindow(path, path.second), false)
    assert.equal(smashPreview(path, path.second), false)
    const peak = path.at(path.smashAt)
    const smash = flight({ ...peak, z: -peak.z }, path.vx, { ...shot, power: 1 }, 0, 'smash')
    assert.equal(smash.result, 'イン')
    assert.ok(smash.receiveAt < 0.6)
    const drive = flight({ ...peak, z: -peak.z }, path.vx, { ...shot, power: 1 })
    assert.ok(smash.receiveAt < drive.receiveAt)
    assert.equal(drive.isSmash, false)
    assert.equal(smash.isSmash, true)
  }
  assert.ok(strongDrive({ power: 0.7, brush: 0 }))
  assert.ok(strongDrive({ power: 1, brush: 0.4 }))
  for (const sign of [-1, 1]) {
    assert.ok(strongDrive({ power: 0.25, brush: sign * 0.59 }))
    assert.equal(strongDrive({ power: 1, brush: sign * 0.6 }), false)
    const peak = { ...center, y: 2.4 }
    const flat = flight(peak, 0, shot, 0, 'smash')
    const angled = flight(peak, 0, { ...shot, brush: sign * 0.59 }, 0, 'smash')
    assert.deepEqual(angled.at(angled.impact), flat.at(flat.impact))
    assert.equal(angled.receiveAt, flat.receiveAt)
  }
})

test('浮き球は頂点付近をゆっくり通り、上下に揺り返さずCPUも同じ高さで返せる', () => {
  const level = cpuLevels.normal
  const path = cpuLob(level, { contact: { x: 0, y: 1.35, z: -2.4 }, reachable: true }, false, 0)
  const { impact, smashAt, second, at } = path
  const floor = at(impact).y
  const top = at(smashAt).y
  assert.ok(Math.abs(at(second).y - floor) < 1e-9)
  assert.ok(Math.abs(top - 2.53114) < 0.00001)
  for (const sign of [-1, 1]) {
    let previous = top
    for (let i = 1; i <= 40; i++) {
      const y = at(smashAt + sign * (smashAt - impact) * i / 40).y
      assert.ok(y < previous)
      previous = y
    }
    // 頂点から150ms離れても、球の直径の半分以内に留まる。
    assert.ok(top - at(smashAt + sign * 0.15).y < radius)
  }
  const receive = cpuReceive(level, 0, path)
  assert.ok(top - receive.contact.y < 0.02)
  assert.equal(cpuLob(level, receive, false, 0).result, 'イン')
})

test('頂点からのスマッシュは前進速度14.4で約0.34秒で手元に届く', () => {
  const path = flight({ x: 0, y: 2.5, z: 2.3 }, 0, shot, 0, 'smash')
  assert.equal(path.result, 'イン')
  assert.ok(Math.abs(path.receiveAt - 0.34167) < 0.001)
})

test('弱・中では守備範囲の限界に近づくと、届く球でも浮く', () => {
  for (const [level, start] of [[cpuLevels.easy, 1.8], [cpuLevels.normal, 2.69]]) {
    const receive = cpuReceive(level, start, flight(center, 0, shot))
    assert.ok(receive.reachable)
    assert.ok(cpuLob(level, receive, false, 0.99))
  }
})

test('着台直後の低いスマッシュもネットを越え、同じ打点の通常強打より早く届く', () => {
  for (const z of [0.6, 1, 1.35, 1.9, 2.4]) {
    const contact = { x: 0, y: 1.113, z }
    const drive = flight(contact, 0, { ...shot, power: 1 }, 1)
    const smash = flight(contact, 0, { ...shot, power: 1 }, 1, 'smash')
    assert.equal(smash.result, 'イン')
    assert.ok(smash.receiveAt < drive.receiveAt, '打点 z=' + z)
  }
})

test('深い斜めカットは通常戦で拾え、協力と限界を越えた球は従来どおり', () => {
  const cut = { face: 'front', brush: -0.5 }
  assert.equal(withinReach(cut, 5, null, 4.8, 5.3, 0.25), true)
  assert.equal(withinReach(cut, 5, null, 4.8, 5.3), false)
  assert.equal(withinReach(cut, 5.31, null, 4.8, 5.3, 0.25), false)
})

test('逆角スマッシュで最強の1回目の上限と強の従来上限を判定する', () => {
  const smash = flight({ ...center, y: 2.4 }, 0, { ...shot, brush: 0, sideTilt: 0.5 }, 0, 'smash')
  assert.equal(smash.result, 'イン')
  const x = smash.at(smash.catchAt).x
  for (const [offset, hard, expert] of [[0, true, true], [1.7, true, true], [3.5, true, true], [3.51, true, true], [3.7, false, true], [4.19, false, true], [4.21, false, false]]) {
    assert.equal(cpuReceive(cpuLevels.hard, x - offset, smash).reachable, hard)
    assert.equal(cpuReceive(cpuLevels.expert, x - offset, smash).reachable, expert)
  }
})

test('左右どちらに振っても面を30度向けた側にサーブと返球を打ち分けられる', () => {
  for (const direction of [-1, 1]) for (const sideTilt of [-0.5, 0.5]) {
    const hit = { ...shot, direction, sideTilt }
    for (const p of [serve(1.6, hit, { keepIn: true }), flight(center, 0, hit)]) {
      assert.equal(p.result, 'イン')
      assert.ok(p.at(p.impact).x * sideTilt > 0)
    }
  }
})

test('床に近い深い両角でも救済の浮き球が台に入る', () => {
  for (const x of [-3.5, 3.5]) for (const brush of [-1, 0, 1]) {
    const p = flight({ x, y: 0.5, z: 5.3 }, 0, { ...shot, brush }, -1, 'lob')
    assert.equal(p.result, 'イン')
    assert.ok(p.smashAt)
  }
})

test('面で左右を狙い、逆向きに強くひねっても着地点を保つ。着台後の速度は回転に従う', () => {
  for (const side of [-1, 1]) for (const service of [false, true]) {
    const play = twist => {
      const hit = { ...shot, direction: -side, power: 1, sideTilt: side * 0.5, twist }
      return service ? serve(1.6, hit, { keepIn: true }) : flight(center, 0, hit)
    }
    const straight = play(0)
    const t = straight.impact
    const target = straight.at(t).x
    assert.ok(target * side > 0.5)
    for (const twist of [-1, 1]) {
      const p = play(twist)
      assert.equal(p.result, 'イン')
      assert.ok(Math.abs(p.at(t).x - target) < 1e-8)
      const mid = ((p.first ?? 0) + t) / 2
      assert.ok((straight.at(mid).x - p.at(mid).x) * twist > 0.09)
      assert.ok((p.vx - straight.vx) * twist > 0)
      assert.ok(Math.abs(p.at(t + 0.1).x - target - p.vx * 0.1) < 1e-8)
      for (const at of [p.first, t].filter(Number.isFinite))
        assert.ok(Math.abs(p.at(at + 1e-6).x - p.at(at - 1e-6).x) < 0.0001)
    }
  }
})

test('両端にひねったサーブでも中央から各難易度のCPUが受けられる', () => {
  for (const direction of [-1, 1]) for (const twist of [-1, 1]) {
    const p = serve(1.6, { ...shot, direction, sideTilt: direction * 0.5, twist }, { keepIn: true })
    for (const level of Object.values(cpuLevels)) assert.ok(cpuReceive(level, 0, p).reachable)
  }
})

test('打点は両方向とも着台から手元までの2割、最大45msだけ待ち、逆振りの猶予も保つ', () => {
  for (const direction of [-1, 1]) {
    const hit = { face: 'back', direction }
    assert.equal(contactTime(hit, 700, 1000, 1150), 1030)
    assert.equal(contactTime(hit, 700, 1000, 1500), 1045)
    assert.equal(contactTime(hit, 700, 1000, 990), 1000)
    assert.equal(contactTime(hit, 1010, 1000, 1150), direction === 1 ? 1030 : 1130)
  }
})

test('移動の余裕が減るにつれ通常球の弧が高くなり、左右の打点でも台に入る', () => {
  for (const x of [-1.4, 0, 1.4]) for (const power of [0.6, 1]) {
    let previous = 0
    for (const strain of [0, 0.25, 0.5, 0.75, 1]) {
      const path = flight({ ...center, x }, 0, { ...shot, power }, 0, undefined, strain)
      assert.equal(path.result, 'イン')
      const peak = path.at((path.impact + path.second) / 2).y
      assert.ok(peak > previous)
      assert.equal(path.smashAt, undefined)
      previous = peak
    }
  }
})

test('台の1〜10で8.5以上離れたときだけ横転。台の外へはみ出しても距離を増やさない', () => {
  const x = n => (n - 1) * 3.2 / 9 - 1.6
  for (const [a, b, direction] of [
    [0.5, 9.5, 1], [1, 9.5, 1], [1.5, 10, 1], [1, 10, 1], [1, 9.49, 0], [1.51, 10, 0],
    [1, 9, 0], [2, 10, 0], [0.5, 9.49, 0],
    [1, 8, 0], [5, 10, 0], [9, 10, 0], [-1, 8, 0], [3, 12, 0],
  ]) {
    assert.equal(edgeRoll(x(a), x(b)), direction)
    assert.equal(edgeRoll(x(b), x(a)), direction ? -1 : 0)
  }
})

test('CPUは届く大きな横移動で確率によらず高く返し、協力でも横転する', () => {
  for (const d of [-1, 1]) {
    const level = cpuLevels.normal
    const fast = flight(center, 0, { ...shot, direction: d, sideTilt: 0.45 * d })
    const previous = cpuReceive(level, fast.at(fast.catchAt).x - d * 2.85, fast)
    assert.equal(previous.reachable, true)
    assert.equal(previous.rollDirection, 0)
    const path = flight(center, 0, { ...shot, direction: d, power: 0.36, sideTilt: 0.4 * d })
    const x = path.at(path.catchAt).x
    for (const distance of [1.8, 3.02, 3.03, 6]) {
      const receive = cpuReceive(level, x - d * distance, path)
      assert.equal(receive.rollDirection, distance === 3.03 ? d : 0)
      for (const challenge of [true, false]) {
        const lob = cpuLob(level, receive, challenge, 1)
        if (distance === 3.03) {
          assert.ok(lob.smashAt)
          assert.equal(lob.result, 'イン')
        } else if (distance === 3.02) {
          // 腕を伸ばす返球は協力でも浮き、横転より早く着台する。
          assert.equal(receive.stretch, d)
          assert.ok(lob.smashAt)
          assert.ok(Math.abs(lob.impact - 1.02) < 1e-9)
        } else assert.equal(lob, undefined)
      }
    }
  }
})

test('人は中央から左右の台端へ走り、台外の打点も台端からの距離で判定する', () => {
  for (const sign of [-1, 1]) {
    assert.equal(playerRoll(0, sign * 1.43, false), 0)
    assert.equal(playerRoll(-sign * 1.6 / 9, sign * 1.6, false), 0)
    assert.equal(playerRoll(-sign * 1.24, sign * 1.6, false), 0)
    assert.equal(playerRoll(-sign * 1.25, sign * 1.6, false), sign)
    assert.equal(playerRoll(-sign * 1.6, sign * 1.6, false, { smashAt: 1 }), 0)
    assert.equal(rollMiss(-sign * 1.6, sign * 1.6, { smashAt: 1 }), false)
    assert.equal(playerRoll(0, sign * 1.6, true), 0)
    assert.equal(rollMiss(0, sign * 3.2), false)
    assert.equal(rollMiss(-sign * 1.5, sign * 2), false)
    assert.equal(rollMiss(-sign * 1.51, sign * 2), true)
  }
})

test('CPUは通常ラリーで余裕があるときだけ最強25%、他は10%でスマッシュを打つ', () => {
  const path = flight(center, 0, shot)
  for (const level of Object.values(cpuLevels)) {
    const receive = cpuReceive(level, 0, path)
    const threshold = level === cpuLevels.expert ? 0.75 : 0.9
    assert.equal(cpuReturn(level, receive, path, false, threshold - 0.0001), undefined)
    const smash = cpuReturn(level, receive, path, false, threshold)
    assert.equal(smash.isSmash, true)
    assert.equal(smash.result, 'イン')
    const rally = cpuReturn(level, receive, path, true, 0.95)
    if (level.cornerRate) assert.ok(rally.isSmash && rally.result === 'イン')
    else assert.equal(rally, undefined)
    for (const ball of [serve(1.6, shot), smash])
      assert.ok(!cpuReturn(level, cpuReceive(level, 0, ball), ball, false, 0.95)?.isSmash)
    for (const condition of [{ stretched: true }, { stretch: 1 }, { rollDirection: -1 }, { reachable: false }])
      assert.ok(!cpuReturn(level, { ...receive, ...condition }, path, false, 0.95)?.isSmash)
  }
})

test('最強は頂点前の低い打点でも浮き球をスマッシュで台に収める', () => {
  for (const direction of [-1, 1]) {
    const path = flight({ ...center, y: 1.9 }, 0, { ...shot, power: 0.15, direction })
    assert.ok(path.catchAt < path.smashAt)
    for (const level of [cpuLevels.hard, cpuLevels.expert]) {
      const receive = cpuReceive(level, 0, path)
      const reply = cpuReturn(level, receive, path, false, 0)
      if (level === cpuLevels.hard) assert.equal(reply, undefined)
      else assert.ok(reply.isSmash && reply.result === 'イン')
    }
  }
})

test('CPUは余裕を持って打てる高い浮き球を、ロブの抽選より優先してスマッシュする', () => {
  for (const level of Object.values(cpuLevels)) for (const direction of [-1, 1]) {
    const path = flight(center, 0, { ...shot, direction }, 0, 'lob')
    const receive = cpuReceive(level, 0, path)
    for (const random of [0, 1]) {
      const smash = cpuReturn(level, receive, path, false, random)
      assert.equal(smash.isSmash, true)
      assert.equal(smash.result, 'イン')
      assert.ok(smash.receiveAt < 0.5)
      assert.deepEqual(smash.at(0), { ...receive.contact, z: -receive.contact.z })
      const rally = cpuReturn(level, receive, path, true, random)
      if (level.cornerRate) assert.ok(rally.isSmash && rally.result === 'イン')
      else assert.equal(rally, undefined)
    }
    for (const conditions of [{ reachable: false }, { stretched: true }, { contact: { ...receive.contact, y: 1.6 } }]) {
      const reply = cpuReturn(level, { ...receive, ...conditions }, path, false, 0)
      if (level === cpuLevels.expert && conditions.reachable !== false) assert.ok(reply.isSmash && reply.result === 'イン')
      else assert.equal(reply, undefined)
    }
    for (const conditions of [{ rollDirection: 1 }, { stretch: 1 }]) {
      assert.equal(cpuReturn(level, { ...receive, ...conditions }, path, false, 0), undefined)
    }
    const drive = flight(center, 0, shot)
    assert.ok(!cpuReturn(level, cpuReceive(level, 0, drive), drive, false, 0)?.isSmash)
  }
})

test('通常のCPU球は各難易度で手元を狙える。深いサーブと短い球ではバウンド間に収める', () => {
  for (const { duration } of Object.values(cpuLevels)) {
    assert.ok(perfectReturn({ ...shot, face: 'back', brush: 0 }, duration * 1000, 0, duration * bounceAt, duration))
  }
  assert.equal(perfectTimeMs(0.8, 0.81, 1.1), 850)
  assert.equal(perfectTimeMs(0.8, 1.3, 1.1), 1050)
})

test('浮き玉は全難易度で逆端でも横転も腕伸ばしもせず、届けばスマッシュか通常球', () => {
  for (const level of Object.values(cpuLevels)) for (const d of [-1, 1]) {
    const path = flight(center, 0, { ...shot, direction: d, sideTilt: d * 0.45 }, 0, 'lob')
    const x = path.at(path.catchAt).x
    const limit = 0.52 + level.speed * (path.catchAt - level.reaction) + (level.diveReach ?? 0)
    for (const distance of [3.2, limit - 0.01, limit + 0.01]) {
      const r = cpuReceive(level, x - d * distance, path, 2)
      assert.equal(r.reachable, level === cpuLevels.expert || distance <= limit)
      assert.equal(cpuReceive(level, x - d * distance, path, 2, true).reachable, distance <= limit)
      assert.deepEqual([r.rollDirection, r.missRoll, r.stretch, r.rollStreak], [0, 0, 0, level === cpuLevels.expert ? 2 : 0])
      for (const random of [0, 1]) {
        const reply = cpuReturn(level, r, path, false, random)
        if (r.reachable && (level === cpuLevels.expert || !r.stretched)) {
          assert.ok(reply.isSmash)
          assert.equal(reply.result, 'イン')
        } else assert.equal(reply, undefined)
      }
    }
  }
})

test('最強は中央から走り、逆端にだけ横転し、速いスマッシュも飛び込みで拾いロブを選んだ場合は高く返す', () => {
  for (const d of [-1, 1]) {
    const path = flight({ ...center, y: 2.4 }, 0, { ...shot, direction: d, brush: 0, sideTilt: d * 0.5 }, 0, 'smash')
    const x = path.at(path.catchAt).x
    for (const distance of [1.59, 1.61, 2.25, 2.8, 3.19, 3.21, 3.50, 3.51, 3.89, 4.19, 4.21]) {
      const receive = cpuReceive(cpuLevels.expert, x - d * distance, path)
      assert.equal(receive.rollDirection, distance >= 3.19 && distance <= 4.2 ? d : 0)
      assert.equal(receive.reachable, distance <= 4.2)
      if (!receive.rollDirection) continue
      assert.equal(receive.x, x)
      const lob = cpuReturn(cpuLevels.expert, receive, path, false, 1)
      assert.equal(lob.result, 'イン')
      assert.ok(lob.smashAt)
    }
    const fast = { isSmash: true, catchAt: 0.30, at: () => ({ x: 0 }) }
    for (const distance of [1.4, 1.5, 1.6, 2.1])
      assert.equal(cpuReceive(cpuLevels.expert, -d * distance, fast).rollDirection, 0)
  }
})

test('最強の4連続横転直後は早い逆角で得点でき、頂点まで待つと中央へ戻って届く', () => {
  const level = cpuLevels.expert
  for (const d of [-1, 1]) {
    const attack = { ...shot, direction: d, power: 1, sideTilt: d * 0.6, brush: 0 }
    const first = flight({ ...center, y: 2.4 }, 0, attack, 0, 'smash')
    assert.equal(first.result, 'イン')
    const dive = cpuReceive(level, -d * 1.3, first, 3)
    assert.equal(dive.rollStreak, 4)
    const lob = cpuReturn(level, dive, first, false, 1)
    for (const t of [lob.impact + 0.055, lob.smashAt]) {
      const start = cpuRecoveryX(level, dive.x, t, dive.rollStreak)
      const origin = lob.at(t)
      origin.z *= -1
      const timing = (lob.receiveAt - t) / (lob.receiveAt - lob.impact)
      if (t < lob.smashAt) {
        const cut = { ...attack, direction: -d, sideTilt: -0.7 * d, twist: -d, brush: -0.55 }
        const path = flight(origin, lob.vx, cut, timing)
        assert.equal(path.result, 'イン')
        assert.equal(cpuReceive(level, start, path, dive.rollStreak).reachable, false)
      }
      for (const side of [-1, 0, 1]) {
        const hit = { ...attack, direction: side * d || d, sideTilt: side * d * 0.6 }
        const path = flight(origin, lob.vx, hit, timing, 'smash')
        assert.equal(path.result, 'イン')
        const next = cpuReceive(level, start, path, dive.rollStreak)
        assert.equal(next.reachable, side !== -1 || t === lob.smashAt)
      }
    }
  }
})

test('最強が逆端で拾っても、浮き玉の間に中央に戻れば次のスマッシュには横転しない', () => {
  for (const d of [-1, 1]) {
    const level = cpuLevels.expert
    const hit = { ...shot, direction: d, power: 1, sideTilt: d * 0.6 }
    const first = flight({ ...center, y: 2.4 }, 0, hit, 0, 'smash')
    const dive = cpuReceive(level, -d * 1.5, first)
    assert.equal(dive.rollStreak, 1)
    const lob = cpuReturn(level, dive, first, false, 1)
    const start = cpuRecoveryX(level, dive.x, lob.smashAt, dive.rollStreak)
    assert.equal(Math.abs(start), 0)
    const origin = lob.at(lob.smashAt)
    const timing = (lob.receiveAt - lob.smashAt) / (lob.receiveAt - lob.impact)
    const next = flight({ ...origin, z: -origin.z }, lob.vx, { ...hit, direction: -d, sideTilt: -d * 0.6 }, timing, 'smash')
    assert.equal(next.result, 'イン')
    const r = cpuReceive(level, start, next, dive.rollStreak)
    assert.ok(r.reachable)
    assert.equal(r.rollDirection, 0)
    assert.equal(r.rollStreak, 0)
  }
})

test('最強は続けて横転するほど届く距離が縮み、4回目から従来の3.5を下回る', () => {
  const level = cpuLevels.expert
  const limits = [4.2, 3.9, 3.6, 3.4, 3.2]
  for (const d of [-1, 1]) {
    const path = flight({ ...center, y: 2.4 }, 0, { ...shot, direction: d, power: 1, sideTilt: d * 0.6 }, 0, 'smash')
    const x = path.at(path.catchAt).x
    for (const [streak, limit] of limits.entries()) {
      const save = cpuReceive(level, x - d * (limit - 0.01), path, streak)
      assert.deepEqual([save.reachable, save.rollDirection, save.rollStreak], [true, d, Math.min(4, streak + 1)])
      const miss = cpuReceive(level, x - d * (limit + 0.01), path, streak)
      assert.deepEqual([miss.reachable, miss.rollDirection, miss.missRoll], [false, 0, d])
      // 疲れているほど手前に落ちる。
      assert.ok(Math.abs(Math.abs(miss.x - x) - 0.51) < 1e-9)
    }
  }
})

test('同じ角へ振り続けると最強は途中で届かなくなり、近い球で休むと1段ずつ戻る', () => {
  const level = cpuLevels.expert
  const saves = distance => {
    for (let streak = 0, i = 0; i < 20; i++) {
      const path = { isSmash: true, catchAt: 0.3, at: () => ({ ...center, x: 1.9 }) }
      const r = cpuReceive(level, 1.9 - distance, path, streak)
      if (!r.reachable) return i
      streak = r.rollStreak
    }
    return Infinity
  }
  assert.deepEqual([4.3, 4, 3.85, 3.5, 3.3, 3.2].map(saves), [0, 1, 2, 3, 4, Infinity])
  const next = (distance, streak) =>
    cpuReceive(level, 0, { catchAt: 0.6, at: () => ({ ...center, x: distance }) }, streak).rollStreak
  assert.deepEqual([4, 3, 1, 0].map(streak => next(1.9, streak)), [3, 2, 0, 0])
  // 大きく走らされている間は戻らない。
  assert.equal(next(2.1, 3), 3)
})

test('走りで届く逆端は横転せず、強は連続回数が切れ、最強は疲れが残り、走力を超える速球にだけ飛び込む', () => {
  for (const level of [cpuLevels.hard, cpuLevels.expert]) {
    const path = { catchAt: 1.2, at: () => ({ ...center, x: 1.6 }) }
    for (const streak of [0, 3, 4]) {
      const r = cpuReceive(level, -1.6, path, streak)
      assert.equal(r.rollDirection, 0)
      assert.equal(r.rollStreak, level === cpuLevels.expert ? streak : 0)
      assert.equal(r.stretch, 0)
    }
    const time = level === cpuLevels.expert ? 3.2 / 6.75 + 0.018 : (3.2 - 0.52) / level.speed + level.reaction
    for (const delta of [-0.001, 0.001]) {
      const r = cpuReceive(level, -1.6, { ...path, catchAt: time + delta })
      assert.equal(r.rollDirection, delta < 0 ? 1 : 0)
    }
  }
})

test('左利きは表の右振りと裏の左振りを待たずに返し、逆向きの引きだけ待つ', () => {
  for (const [face, direction] of [['front', 1], ['back', -1]]) {
    const left = { ...shot, face, direction, left: true }
    assert.equal(contactTime(left, 1000, 1000, 1250), 1045)
    assert.equal(contactTime({ ...left, direction: -direction }, 1000, 1000, 1250), 1120)
    assert.equal(contactTime({ ...left, left: false }, 1000, 1000, 1250), 1120)
  }
})

test('CPUは守備範囲ぎりぎりで横転して返したときだけ歓声を出す', () => {
  for (const [level, origin, power, sideTilt, stroke, start] of [
    [cpuLevels.normal, center, 0.3, 0.45, undefined, -1.5],
    [cpuLevels.hard, { ...center, y: 2.4 }, 0.6, 0.55, 'smash', -1.65],
    [cpuLevels.expert, { ...center, y: 2.4 }, 0.6, 0.55, 'smash', -2.30],
  ]) {
    const path = flight(origin, 0, { ...shot, power, sideTilt, brush: 0 }, 0, stroke)
    assert.equal(path.result, 'イン')
    assert.equal(cpuReceive(level, start, path).closeSave, true)
    assert.equal(cpuReceive(level, start + 0.2, path).closeSave, false)
    const miss = cpuReceive(level, start - 0.2, path)
    assert.equal(miss.reachable, false)
    assert.equal(miss.closeSave, false)
    assert.equal(miss.missRoll, 1)
    assert.ok(miss.contact.x - miss.x >= 0.379)
    assert.equal(cpuReturn(level, miss, path, false, 0), undefined)
  }
})

test('強・最強の通常返球だけ緩急があり、直前の打点の逆角を狙っても台に収まる', () => {
  for (const [level, rate, durations] of [
    [cpuLevels.easy, 0], [cpuLevels.normal, 0],
    [cpuLevels.hard, 0.68, [0.50, 0.56, 0.79]], [cpuLevels.expert, 0.85, [0.46, 0.54, 0.76]],
  ]) for (const d of [-1, 1]) for (const from of [-2.5, 0, 2.5]) {
    for (const [i, pace] of [0, 0.4, 0.7].entries()) {
      const drive = cpuDrive(level, from, d, false, 0.5, pace, Math.max(0, rate - 0.01))
      const rally = cpuDrive(level, from, d, true, 0.5, pace, 0)
      if (level === cpuLevels.easy) assert.deepEqual(rally, { duration: level.duration, x: 0 })
      else {
        assert.ok(rally.x * d < -1.2)
        assert.equal(rally.duration, rate ? durations[i] : level.duration)
        assert.ok(Math.abs(from * (1 - bounceAt) + rally.x * bounceAt) <= 1.551)
      }
      if (!rate) assert.deepEqual(drive, { duration: level.duration, x: 0 })
      else {
        assert.equal(drive.duration, durations[i])
        assert.ok(drive.x * d < -1.2)
        assert.ok(Math.abs(from * (1 - bounceAt) + drive.x * bounceAt) <= 1.551)
        assert.equal(cpuDrive(level, from, d, false, 0.5, pace, rate).x, 0)
      }
    }
  }
})

test('腕を伸ばして上がった浮き玉を最強CPUは立ったまま打ち返す', () => {
  for (const d of [-1, 1]) {
    assert.equal(reachDirection(-d, d * 1.5), 0)
    assert.equal(reachDirection(-d * 1.1, d * 1.5), d)
    const lob = stretchLob({ ...center, x: 1.5 * d, y: 0.7 }, 0, { ...shot, lift: -1 }, 0)
    assert.ok(lob.smashAt)
    const level = cpuLevels.expert
    const x = lob.at(lob.catchAt).x
    const receive = cpuReceive(level, x - d * 1.4, lob)
    assert.equal(receive.stretch, 0)
    assert.equal(receive.rollDirection, 0)
    assert.ok(cpuReturn(level, receive, lob, false, 1).isSmash)
  }
})

test('5から10への通常球は全難易度で走って打てる', () => {
  for (const d of [-1, 1]) for (const level of Object.values(cpuLevels)) {
    const path = flight(center, 0, { ...shot, direction: d, power: 0.7, sideTilt: d * 0.45 })
    const r = cpuReceive(level, -d * 1.6 / 9, path)
    assert.ok(r.reachable)
    assert.deepEqual([r.rollDirection, r.missRoll, r.stretch], [0, 0, 0])
    if (level === cpuLevels.expert) assert.equal(cpuReturn(level, r, path, false, 0.6), undefined)
  }
})

test('最強のスマッシュ守備は通常姿勢で90%、横転で75%を通常返球にし、伸ばしは必ず浮く', () => {
  for (const d of [-1, 1]) {
    const attack = flight({ ...center, y: 2.4 }, 0,
      { ...shot, power: 1, direction: d, sideTilt: d * 0.6, brush: 0 }, 0, 'smash')
    const x = attack.at(attack.catchAt).x
    const level = cpuLevels.expert
    for (const [distance, rate] of [[0.4, 0.9], [1.4, 0.9], [1.8, 0.9], [3, 0], [3.3, 0.75]]) {
      const receive = cpuReceive(level, x - d * distance, attack)
      assert.equal(receive.reachable, true)
      const reply = random => cpuReturn(level, receive, attack, false, random)
      if (rate) assert.equal(reply(rate - 0.0001), undefined)
      assert.ok(reply(rate).smashAt)
      assert.ok(reply(1).smashAt)
      assert.equal(!!cpuReturn(level, receive, attack, true, 0)?.smashAt, distance >= 2.8)
    }
    const hard = cpuReceive(cpuLevels.hard, x, attack)
    assert.ok(cpuReturn(cpuLevels.hard, hard, attack, false, 0.19).smashAt)
  }
})

test('最強戦のプレイヤーの守備範囲は変わらず、走りと横転の境目は両者で一致する', () => {
  for (const d of [-1, 1]) for (const [to, seconds, streak, reachable, roll, cpuReachable] of [
    [1.6, 0.46, 0, true, 1, true], [1.6, 0.54, 0, true, 0, true], [1.6, 0.76, 3, true, 0, true],
    [1.2, 0.30, 0, true, 0, true], [1.9, 0.46, 0, true, 1, true], [1.91, 0.46, 0, false, 0, true],
    [1.5, 0.46, 4, true, 1, true], [1.51, 0.46, 4, false, 0, true],
  ]) {
    const start = -1.6 * d
    const path = { catchAt: seconds, at: () => ({ x: to * d }) }
    const human = matchReceive(start, to * d, seconds, path, streak)
    assert.equal(human.reachable, reachable)
    assert.equal(human.rollDirection, roll ? d : 0)
    assert.equal(human.rollStreak, roll ? 1 : 0)
    assert.equal(human.missRoll, reachable ? 0 : d)
    const cpu = cpuReceive(cpuLevels.expert, start, path, streak)
    assert.equal(cpu.reachable, cpuReachable)
    if (reachable) assert.equal(cpu.rollDirection, human.rollDirection)
  }
})

test('最強戦でも従来の人間の守備範囲と浮き球を保証する', () => {
  for (const from of [-2.2, -1.6, -1.5, 0, 1.5, 1.6, 2.2]) {
    for (const to of [-2.2, -1.6, -1.5, 0, 1.5, 1.6, 2.2]) {
      if (!rollMiss(from, to)) assert.ok(matchReceive(from, to, 0.3, undefined, 4).reachable)
      const high = matchReceive(from, to, 0.3, { smashAt: 0.3 }, 4)
      assert.ok(high.reachable)
      assert.equal(high.rollDirection, 0)
    }
  }
})

test('最強戦の走行は左右とも同速で目標を通り過ぎない', () => {
  for (const fps of [30, 60, 120]) for (const d of [-1, 1]) {
    let x = 0
    for (let i = 0; i < fps / 5; i++) x = matchStep(x, 1.4 * d, 1 / fps)
    assert.ok(Math.abs(x - 1.35 * d) < 1e-9)
    assert.equal(matchStep(x, 1.4 * d, 1 / fps), 1.4 * d)
  }
})

test('ラリーは15・30・50回で昇格し、50回以降は最強を保つ', () => {
  const { easy, normal, hard, expert } = cpuLevels
  for (const [start, end, level] of [[0, 14, easy], [15, 29, normal], [30, 49, hard], [50, 70, expert]]) {
    assert.equal(challengeLevel(start), level)
    assert.equal(challengeLevel(end), level)
  }
})

test('スマッシュ連打中は低い球や飛び込みでも届けばスマッシュだけを返す', () => {
  for (const level of Object.values(cpuLevels)) for (const brush of [-1, 0, 1]) {
    const path = flight(center, 0, { ...shot, brush })
    const receive = cpuReceive(level, 0, path, 0, true)
    assert.ok(receive.reachable)
    for (const start of [0, -1.9, 1.9]) {
      const attempt = cpuReceive(level, start, path, 0, true)
      const reply = cpuReturn(level, attempt, path, true, 0, true)
      if (!attempt.reachable) assert.equal(reply, undefined)
      else {
        assert.ok(reply.isSmash)
        assert.equal(reply.result, 'イン')
        assert.deepEqual(reply.at(0), { ...attempt.contact, z: -attempt.contact.z })
      }
    }
  }
})

test('最強は中央へ戻る相手の逆角と同じ側を使い分け、遅球・横転・スマッシュの後は速攻する', () => {
  const { expert, hard, normal } = cpuLevels
  for (const challenge of [true, false]) for (const d of [-1, 1]) {
    const lastX = d * 1.5
    const drive = (corner, context) => cpuDrive(expert, 0, challenge ? lastX : 0, challenge, 0.5, 0.9, corner, { lastX, ...context })
    const slow = drive(0.2)
    assert.equal(slow.duration, 0.76)
    assert.ok(slow.x * d < -1.6)
    assert.ok(drive(0.95).x * d > 1.6)
    for (const situation of [{ lastDuration: slow.duration }, { counter: true }, { rolled: true }]) {
      const next = drive(0.95, situation)
      assert.equal(next.duration, 0.46)
      assert.ok(next.x * d < -1.6)
    }
  }
  assert.equal(cpuDrive(normal, 0, 1, true, 0.5, 0, 0.4).x, 0)
  for (const challenge of [false, true])
    assert.equal(cpuDrive(hard, 0, 1, challenge, 0.5, 0.9, 0.5, { lastDuration: 0.79 }).duration, challenge ? 0.5 : 0.79)
})

test('最強は中央に甘く浮いた球と横転直後の返球を相手の逆側に打ち込む', () => {
  for (const challenge of [false, true]) for (const d of [-1, 1]) for (const rolled of [false, true]) {
    const path = flight({ ...center, x: d * 1.4 }, 0, { ...shot, brush: rolled ? 0 : 0.6, direction: -d })
    const receive = cpuReceive(cpuLevels.expert, 0, path, 0, challenge)
    const reply = cpuReturn(cpuLevels.expert, receive, path, challenge, 0.5, false, rolled)
    assert.ok(reply.isSmash)
    assert.equal(reply.result, 'イン')
    assert.ok(reply.at(reply.impact).x * d < -1)
  }
})

test('最強は余裕のある通常球を浮かせず攻め、サーブや苦しい打点ではロブを残す', () => {
  const level = cpuLevels.expert
  const path = flight(center, 0, shot)
  const receive = cpuReceive(level, 0, path)
  assert.equal(cpuReturn(level, receive, path, false, 0.2), undefined)
  assert.ok(cpuReturn(level, { ...receive, stretched: true }, path, false, 0.2).smashAt)
  const service = serve(1.6, shot)
  assert.ok(cpuReturn(level, cpuReceive(level, 0, service), service, false, 0.2).smashAt)
})

const { easy: weak, normal: medium, hard: strong, expert: best } = cpuLevels
const chase = (level, path, ratio, d = 1, challenge) => {
  const { x } = path.at(path.catchAt)
  const reach = 0.52 + level.speed * (path.catchAt - level.reaction - (path.isSmash ? 0.08 : 0))
  return cpuReceive(level, x - d * ratio * reach, path, 0, challenge)
}
const plain = flight(center, 0, shot)
const attack = flight({ ...center, y: 2.4 }, 0, shot, 0, 'smash')
const slice = twist => flight(center, 0, { ...shot, brush: -0.95, twist })

test('弱・中・強は守備範囲の6割までの普通の球と、正面のスマッシュやカットを外さない', () => {
  for (const level of [weak, medium, strong]) {
    for (const ratio of [0, 0.3, 0.6]) assert.equal(chase(level, plain, ratio).fault, undefined)
    for (const path of [attack, slice(0)]) assert.equal(chase(level, path, 0).fault, undefined)
  }
})

test('走らされるほど外しやすく、同じ球なら弱・中・強の順に崩れる', () => {
  const limit = (level, path) => {
    for (let ratio = 0; ratio < 1; ratio += 0.01) if (chase(level, path, ratio).fault) return ratio
    return 1
  }
  for (const path of [plain, attack, slice(0), slice(1)]) assert.ok(limit(weak, path) < limit(medium, path))
  for (const path of [plain, attack, slice(0), slice(1)]) assert.ok(limit(medium, path) < limit(strong, path))
  // 強が外すのは、走らされたスマッシュと、切れて曲がるカットだけ。
  assert.equal(limit(strong, plain), 1)
  for (const path of [attack, slice(1)]) assert.ok(limit(strong, path) < 1)
  for (const level of [weak, medium]) {
    assert.ok(limit(level, attack) < limit(level, plain))
    assert.ok(limit(level, slice(1)) < limit(level, plain))
  }
})

test('苦しい返球は乱数によらず同じ外れ方をし、最強とラリーチャレンジでは外さない', () => {
  for (const path of [plain, attack, slice(1)]) for (const d of [-1, 1]) {
    for (const level of [weak, medium]) {
      const receive = chase(level, path, 0.97, d)
      assert.ok(receive.reachable && receive.fault)
      assert.equal(receive.stretch, d)
      const results = [0, 0.5, 0.99].map(random => cpuReturn(level, receive, path, false, random).result)
      assert.deepEqual(new Set(results).size, 1)
      assert.notEqual(results[0], 'イン')
      assert.equal(chase(level, path, 0.97, d, true).fault, undefined)
    }
    assert.equal(!!chase(strong, path, 0.97, d).fault, path !== plain)
    assert.equal(chase(strong, path, 0.97, d, true).fault, undefined)
    assert.equal(chase(best, path, 0.97, d).fault, undefined)
  }
})

test('外れる返球は、どの打点からもネットか台の横へ途切れず飛ぶ', () => {
  for (const x of [-2.4, 0, 2.4]) for (const y of [0.5, 1.4, 2.6]) for (const z of [-1.4, -3.2]) for (const side of [-1, 0, 1]) {
    const contact = { x, y, z }
    const path = cpuReturn(weak, { contact, reachable: true, fault: { side } }, plain, false, 0)
    assert.equal(path.result, side ? 'アウト' : 'ネット')
    const start = path.at(0), before = path.at(path.impact - 1e-6), after = path.at(path.impact + 1e-6)
    for (const axis of ['x', 'y']) {
      assert.ok(Math.abs(start[axis] - contact[axis]) < 1e-9)
      assert.ok(Math.abs(before[axis] - after[axis]) < 1e-3)
    }
    assert.ok(Math.abs(start.z + z) < 1e-9)
    if (side) assert.ok(side * path.at(path.impact).x > 1.6)
    assert.ok(Number.isFinite(path.at(path.receiveAt).x))
  }
})
