import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from 'three'
import { detector } from './public/motion.js'
import { flight } from './public/physics.js'

const upright = (alpha) => ({ alpha, beta: 90, gamma: 0 })
const idle = { x: 0, y: 0, z: 0 }
function checkUpright(result) {
  assert.equal(result.ready, true)
  assert.equal(result.stance, 'back')
  assert.ok(new Quaternion().fromArray(result.pose).angleTo(new Quaternion()) < 1e-7)
}

function ready() {
  const d = detector()
  d.orient(upright(350))
  for (let i = 0; i < 29; i++) assert.equal(d.sample(idle, i), undefined)
  checkUpright(d.sample(idle, 29))
  return d
}

test('軽い上振りで、傾きや重力の符号にかかわらず一度だけトスできる', () => {
  for (const polarity of [-1, 1]) for (const beta of [0, 5, 25, 40, -30, 65, -65]) {
    let tosses = 0
    const d = detector(() => tosses++)
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) d.sample(idle, 16 * i, { ...idle, y: polarity * 9.81 })
    const angle = beta * Math.PI / 180
    let t = 500
    for (const strength of [0, 3.5, 4, 4, 6, 0, -5, 0, 3.5, 5]) {
      d.orient({ alpha: 0, beta, gamma: 0 })
      const up = strength * polarity
      d.sample({ x: 0, y: up * Math.sin(angle), z: up * Math.cos(angle) }, t)
      t += 16
    }
    assert.equal(tosses, 2)
  }
})

test('横に傾けて画面が垂直になってもトスできる', () => {
  for (const gamma of [-90, -76, -75, -66, -65, 65, 66, 75, 76, 90]) {
    let tosses = 0
    const d = detector(() => tosses++)
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) d.sample(idle, i)
    d.orient({ alpha: 0, beta: 0, gamma })
    const angle = gamma * Math.PI / 180
    const up = { x: -4 * Math.sin(angle), y: 0, z: 4 * Math.cos(angle) }
    for (const t of [100, 116]) d.sample(up, t)
    assert.equal(tosses, 1)
  }
})

test('斜め上への振りはトスになり、横や前への押し出しは除く', () => {
  for (const [x, y, z, expected] of [[5, 0, 4, 1], [9, 0, 4.6, 1], [10, 0, 5, 0], [10, 0, 5.1, 1], [10, 0, 7, 1], [10, 0, 7.1, 1], [0, 8, 3, 0]]) {
    let tosses = 0
    const d = detector(() => tosses++)
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) d.sample(idle, i)
    d.orient({ alpha: 0, beta: 0, gamma: 0 })
    for (const t of [100, 116, 132]) d.sample({ x, y, z }, t)
    assert.equal(tosses, expected)
  }
})

test('傾けるだけ、単発の揺れ、横振り、下振りはトスにならない', () => {
  let tosses = 0
  const d = detector(() => tosses++)
  d.orient(upright(0))
  for (let i = 0; i < 30; i++) d.sample(idle, i)
  for (const beta of [60, 30, 0]) {
    d.orient({ alpha: 0, beta, gamma: 0 })
    d.sample(idle, 100 - beta)
  }
  for (const [t, x, z] of [[120,0,8], [240,0,9], [256,0,0], [272,9,4], [288,9,4], [304,0,-8], [320,0,-8]])
    d.sample({ x, y: 0, z }, t)
  assert.equal(tosses, 0)
})

for (const beta of [90, 180]) for (const interval of [8, 16, 20]) test(`${interval}ms間隔・角度${beta}度で軽くトスし、反動のあとサーブのタイミングで横振りできる`, () => {
  let tosses = 0
  const d = detector(() => tosses++)
  d.orient(upright(0))
  for (let i = 0; i < 30; i++) d.sample(idle, i)
  d.orient({ alpha: 0, beta, gamma: 0 })
  let time = 100
  for (const up of interval === 16 ? [4, 4, -6, -6] : [4, 4, 1, -6, -6]) {
    const a = beta === 90 ? { ...idle, y: up } : { ...idle, z: -up }
    if (up < 0) a.x = interval === 8 ? -0.5 : interval === 20 ? 0.5 : 0
    d.sample(a, time += interval)
  }
  assert.equal(tosses, 1)
  d.orient(upright(0))
  for (let i = 0; i < 350 / interval; i++) d.sample({ ...idle, x: 2.5 }, time += interval)
  const hits = [8, 12, 7, 0].map(x => d.sample({ ...idle, x }, time += interval)).filter(Boolean)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].direction, 1)
})

test('傾けてトスし、手を止めずに縦へ戻してから表でも裏でも横振りできる', () => {
  for (const start of [25, 60]) for (const alpha of [0, 180]) {
    let tosses = 0
    const d = detector(() => tosses++)
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) d.sample(idle, i)
    let t = 100
    function lift(beta, strength) {
      d.orient({ alpha, beta, gamma: 0 })
      const angle = beta * Math.PI / 180
      d.sample({ x: 0, y: strength * Math.sin(angle), z: strength * Math.cos(angle) }, t += 16)
    }
    for (const v of [5, 9, 6]) lift(start, v)
    for (let i = 1; i <= 44; i++) lift(start + (90 - start) * i / 44, 2.75)
    const hits = [8, 12, 7, 0].map(x => d.sample({ ...idle, x }, t += 16)).filter(Boolean)
    assert.equal(tosses, 1)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, alpha ? 'front' : 'back')
    assert.equal(hits[0].direction, alpha ? -1 : 1)
  }
})

for (const start of [25, 60]) test(`上振りを${start}度で止めるときの横揺れが、本振りを消費しない`, () => {
  const d = ready()
  const hits = []
  let time = 100
  function move(beta, x, up) {
    d.orient({ ...upright(350), beta })
    const angle = beta * Math.PI / 180
    const hit = d.sample({ x, y: up * Math.sin(angle), z: up * Math.cos(angle) }, time += 16)
    if (hit) hits.push(hit)
  }
  for (const up of [5, 10, 8]) move(start, 0, up)
  for (let i = 0; i < 14; i++) move(start + (90 - start) * Math.min(1, i / 12), i === 10 || i === 11 ? 5 : 0, -2.5)
  for (let i = 0; i < 32; i++) move(90, 0, 2.75)
  for (const x of [8, 12, 7, 0]) move(90, x, 0)
  assert.equal(hits.length, 2)
  assert.equal(hits[0].brush, 1)
  assert.ok(Math.abs(hits[1].power - 12 / 16) < 1e-8)
})

test('構えた時の重力で加速度の符号を合わせ、表裏・前への押し・逆振りを区別する', () => {
  for (const polarity of [-1, 1]) {
    for (const [angle, face, direction] of [[0, 'back', 1], [180, 'front', -1]]) {
      for (const swing of [1, -1]) {
        const d = detector()
        d.orient(upright(0))
        for (let i = 0; i < 30; i++) d.sample(idle, i * 16, { ...idle, y: polarity * 9.81 })
        assert.equal(d.orient(upright(angle)).stance, face)
        d.sample({ x: polarity * swing * 12, y: 0, z: -polarity * direction * 9 }, 600)
        const hit = d.sample(idle, 616)
        assert.equal(hit.face, face)
        assert.equal(hit.direction, direction * swing)
        assert.ok(Math.abs(hit.aim - 0.6) < 1e-8)
      }
    }
  }
})

test('重力込みの加速度だけでも、表と裏で振る方向が合う', () => {
  for (const sign of [-1, 1]) for (const [alpha, face, direction] of [[0, 'back', 1], [180, 'front', -1]]) {
    const d = detector()
    const still = { ...idle, y: sign * 9.8 }
    assert.equal(d.sample(null, 0, still), undefined)
    d.orient(upright(0))
    for (let i = 1; i < 30; i++) d.sample(null, i * 16, still)
    checkUpright(d.sample({ x: null, y: null, z: null }, 480, still))
    d.orient(upright(alpha))
    d.sample({ x: 0, y: null, z: 0 }, 600, { ...still, x: sign * 12 })
    const hit = d.sample(null, 616, still)
    assert.equal(hit.face, face)
    assert.equal(hit.direction, direction)
    assert.equal(hit.power, 0.75)
  }
})

test('重力込みの値で傾けただけでは打たず、水平から上に振るとトスする', () => {
  let tosses = 0
  const d = detector(() => tosses++)
  d.orient({ alpha: 35, beta: 30, gamma: 0 })
  const tilted = { x: 0, y: 4.905, z: 8.496 }
  for (let i = 0; i < 29; i++) d.sample(null, i * 16, tilted)
  assert.equal(d.sample(null, 464, tilted).ready, true)
  d.orient({ alpha: 35, beta: 0, gamma: 0 })
  for (const t of [480, 496]) assert.equal(d.sample(null, t, { ...idle, z: 9.81 }), undefined)
  assert.equal(tosses, 0)
  for (const t of [512, 528]) d.sample(null, t, { ...idle, z: 14 })
  assert.equal(tosses, 1)
})

test('3軸の加速度を優先し、どちらの値も不完全なら構えない', () => {
  const d = ready()
  const raw = { x: 12, y: 9.81, z: 0 }
  for (const t of [100, 116]) assert.equal(d.sample(idle, t, raw), undefined)
  assert.equal(d.sample(idle, 132, { ...idle, y: 9.81 }), undefined)
  assert.equal(d.sample({ ...idle, x: null }, 148, { ...raw, z: null }), 'unsupported')
})

test('静止のやり直しで古い重力を捨て、傾けたiPhoneでも上振りを拾う', () => {
  const d = detector()
  d.orient(upright(0))
  for (let i = 0; i < 29; i++) d.sample(idle, i, { ...idle, y: 9.81 })
  // 端末のY軸だけでは0.5gに届かない傾き。鉛直に直してから判定する。
  d.orient({ alpha: 30, beta: 25, gamma: 0 })
  const downward = { x: 0, y: -4.146, z: -8.891 }
  for (let i = 0; i < 30; i++) d.sample(idle, 100 + i, downward)
  d.sample(downward, 200)
  const hit = d.sample(downward, 216)
  assert.equal(hit.brush, 1)
  assert.equal(hit.direction, 1)
  assert.ok(Math.abs(hit.lift + Math.cos(25 * Math.PI / 180)) < 1e-8)
})

test('両センサーと静止が必要。構えが動いたら静止を測り直す', () => {
  const d = detector()
  assert.equal(d.sample(null, 0), 'unsupported')
  assert.equal(d.orient({ ...upright(20), alpha: null }), 'unsupported')
  for (let i = 0; i < 40; i++) assert.equal(d.sample(idle, i), undefined)
  d.orient(upright(50))
  for (let i = 0; i < 29; i++) d.sample(idle, i)
  d.orient(upright(80))
  for (let i = 0; i < 29; i++) assert.equal(d.sample(idle, i), undefined)
  assert.equal(d.sample({ x: 8, y: 0, z: 0 }, 30), undefined)
  for (let i = 0; i < 29; i++) assert.equal(d.sample(idle, i + 31), undefined)
  checkUpright(d.sample(idle, 60))
  assert.equal(d.sample({ x: 0, y: 3, z: 14 }, 70), undefined)
})

test('端末の右端へ振ると、画面を自分に向けたら黒で右へ、相手に向けたら赤で左へ返る', () => {
  for (const [angle, face, direction] of [[350, 'back', 1], [170, 'front', -1]]) {
    const d = ready()
    const { pose, stance } = d.orient(upright(angle))
    const screen = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().fromArray(pose))
    assert.ok(screen.z * direction > 0.99)
    assert.equal(stance, face)
    d.sample({ ...idle, x: 12 }, 100)
    const shot = d.sample(idle, 116)
    assert.equal(shot.face, face)
    assert.equal(shot.direction, direction)
    const path = flight({ x: 0, y: 1.56, z: 2.4 }, 0, shot)
    assert.equal(path.result, 'イン')
    assert.ok(path.at(path.impact).x * direction > 0)
  }
})

test('画面が自分向きなら黒の裏、相手向きなら赤の表で打ち、プレイヤーの左右は維持', () => {
  for (const flipped of [false, true]) {
    for (const direction of [1, -1]) {
      const d = ready()
      if (flipped) assert.equal(d.orient(upright(170)).stance, 'front')
      const sign = flipped ? -1 : 1
      d.sample({ x: sign * direction * 8, y: 0, z: 0 }, 100)
      const hit = d.sample(idle, 120)
      assert.equal(hit.face, flipped ? 'front' : 'back')
      assert.equal(hit.direction, direction)
      assert.ok(Math.abs(hit.aim) < 1e-10)
      assert.ok(Math.abs(hit.power - 0.5) < 1e-10)
    }
  }
})

test('振り途中で手首を返して強く減速しても開始時の面・方向を保持し、戻りを二重検出しない', () => {
  const d = ready()
  const sample = (x, t) => d.sample({ x, y: 0, z: 0 }, t)
  assert.equal(sample(5, 90), undefined)
  assert.equal(sample(8, 106), undefined)
  d.orient(upright(170))
  const result = sample(18, 122)
  assert.equal(result.face, 'back')
  assert.equal(result.direction, 1)
  assert.equal(result.power, 0.5)
  assert.equal(sample(15, 500), undefined)
  sample(0, 510)
  assert.equal(sample(5, 525), undefined)
  assert.equal(sample(22, 575), undefined)
  for (let i = 0; i < 8; i++) assert.equal(sample(0, 600 + i * 16), undefined)
  assert.equal(sample(5, 750), undefined)
  assert.equal(sample(6, 766), undefined)
  const next = sample(22, 800)
  assert.equal(next.power, 1)
  assert.equal(next.face, 'front')
  assert.equal(next.direction, -1)
})

test('両面とも横振りのピークで前に押すほど中央寄りになる', () => {
  for (const sign of [1, -1]) {
    const strokes = [0, -6, -12].map((z) => {
      const d = ready()
      if (sign < 0) d.orient(upright(170))
      d.sample({ x: 5, y: 0, z: 0 }, 50)
      d.sample({ x: 8, y: 1, z: sign * z }, 66)
      return d.sample({ x: 6, y: 0, z: 2 }, 82)
    })
    for (const hit of strokes) {
      assert.equal(hit.face, sign === 1 ? 'back' : 'front')
      assert.equal(hit.direction, sign)
      assert.ok(Math.abs(hit.power - 0.5) < 1e-10)
    }
    assert.ok(Math.abs(strokes[1].aim - 0.6) < 1e-10)
    assert.ok(
      strokes[0].aim < strokes[1].aim && strokes[1].aim < strokes[2].aim,
    )
  }
})

test('弱い逆振りも実際の方向を保ち、面に合わせて反転させない', () => {
  for (const flipped of [false, true]) {
    const d = ready()
    if (flipped) d.orient(upright(170))
    d.sample({ x: -6, y: 0, z: 0 }, 100)
    assert.equal(d.sample({ ...idle, x: -3 }, 116), undefined)
    assert.equal(d.sample(idle, 151), undefined)
    const hit = d.sample(idle, 221)
    assert.equal(hit.face, flipped ? 'front' : 'back')
    assert.equal(hit.direction, flipped ? 1 : -1)
    assert.equal(hit.power, 0.375)
  }
})

test('弱い引きの直後に本振りがあれば、本振りの強さとコースを使う', () => {
  const d = ready()
  d.orient(upright(170))
  d.sample({ x: -6, y: 0, z: 0 }, 100)
  d.sample(idle, 116)
  d.sample({ x: 12, y: 0, z: 9 }, 132)
  const hit = d.sample({ x: 10, y: 0, z: 4 }, 150)
  assert.equal(hit.direction, -1)
  assert.ok(Math.abs(hit.power - 0.75) < 1e-10)
  assert.ok(Math.abs(hit.aim - 0.6) < 1e-10)
})

test('両面で弱く引いた後の本振りと、逆振りの減速を区別する', () => {
  for (const flipped of [false, true]) {
    for (const [wave, corrected] of [
      [[-6, -3, 0, 3, 6, 12, 8], true],
      [[-6, -3, 0, 6, 12, 0], false],
      [[-6, -3, 0, 24, 0], false],
      [[-6, -3, 0, 0, 0, 0, 0, 6, 16], false],
    ]) {
      const d = ready()
      if (flipped) d.orient(upright(170))
      const hits = [...wave, 0, 0, 0, 0].map((x, i) =>
        d.sample({ x, y: 0, z: 0 }, 100 + i * 16),
      ).filter(Boolean)
      assert.equal(hits.length, 1)
      assert.equal(hits[0].face, flipped ? 'front' : 'back')
      assert.equal(hits[0].direction, (flipped ? 1 : -1) * (corrected ? -1 : 1))
      assert.equal(hits[0].power, corrected ? 0.75 : 0.375)
    }
  }
})

test('切り返しは測定回数だけでなく加速が続いた時間で判定する', () => {
  for (const interval of [8, 20]) {
    const d = ready()
    d.orient(upright(170))
    const sample = (x, t) => d.sample({ x: -x, y: 0, z: 0 }, t)
    sample(6, 100)
    sample(3, 116)
    sample(0, 132)
    sample(-7, 132 + interval)
    sample(-10, 132 + 2 * interval)
    const hit = sample(0, 221)
    assert.equal(hit.direction, interval === 8 ? 1 : -1)
  }
})

test('最初の傾きを残し、方位が違っても上端と画面の向き、左右の判定が一致する', () => {
  for (const alpha of [23, 194]) {
    const d = detector()
    const tilted = { alpha, beta: 60, gamma: 30 }
    d.orient(tilted)
    for (let i = 0; i < 29; i++) d.sample(idle, i)
    const initial = d.sample(idle, 29)
    assert.equal(initial.stance, 'back')
    const q = new Quaternion().fromArray(initial.pose)
    const tip = new Vector3(0, 1, 0).applyQuaternion(q)
    const screen = new Vector3(0, 0, 1).applyQuaternion(q)
    assert.ok(Math.abs(tip.y - Math.sin(Math.PI / 3)) < 1e-8)
    assert.ok(tip.x > 0 && tip.z < 0)
    assert.ok(Math.abs(screen.x) < 1e-8 && screen.y > 0 && screen.z > 0)
    assert.deepEqual(d.orient(tilted).pose, initial.pose)
    d.sample({ x: 14, y: 0, z: 0 }, 100)
    assert.equal(d.sample(idle, 116).direction, 1)
    const next = d.orient({ ...tilted, beta: 70 })
    assert.equal(next.stance, 'back')
    assert.notDeepEqual(next.pose, initial.pose)
  }
})

test('水平に寝かせた状態は基準にせず、起こした後に構えが決まる', () => {
  const d = detector()
  d.orient({ alpha: 0, beta: 0, gamma: 0 })
  for (let i = 0; i < 35; i++) assert.equal(d.sample(idle, i), undefined)
  d.orient(upright(0))
  for (let i = 35; i < 64; i++) d.sample(idle, i)
  checkUpright(d.sample(idle, 64))
})

test('表裏とも加速度が最大のときの面を使い、振り抜きの回転では変えない', () => {
  for (const back of [false, true]) {
    const d = ready()
    const alpha = back ? 350 : 170
    d.orient(upright(alpha))
    d.sample({ x: 6, y: 0, z: 0 }, 100)
    d.orient(upright(alpha + 30))
    d.sample({ x: 14, y: 0, z: 0 }, 116)
    d.orient(upright(alpha - 20))
    const hit = d.sample(idle, 132)
    assert.ok(Math.abs(hit.sideTilt + 0.5) < 1e-8)
    assert.ok(Math.abs(hit.lift) < 1e-8)
  }
})

test('斜めに構えた直後の一振りと、引いてからの本振りでそれぞれの面を使う', () => {
  const d = detector()
  d.orient({ alpha: 42, beta: 60, gamma: 0 })
  for (let i = 0; i < 30; i++) d.sample(idle, i)
  d.sample({ x: 10, y: 0, z: 0 }, 100)
  const first = d.sample(idle, 116)
  assert.ok(Math.abs(first.lift + 0.5) < 1e-8)
  assert.ok(Math.abs(first.sideTilt) < 1e-8)
  const next = ready()
  next.sample({ x: -6, y: 0, z: 0 }, 100)
  next.sample(idle, 116)
  next.orient({ alpha: 350, beta: 120, gamma: 0 })
  next.sample({ x: 14, y: 0, z: 0 }, 132)
  next.orient(upright(350))
  const hit = next.sample({ x: 10, y: 0, z: 0 }, 148)
  assert.ok(Math.abs(hit.lift - 0.5) < 1e-8)
})

test('短い横振りは40ms以内の続きで確定し、途切れたら次の振りを拾う', () => {
  for (const gap of [40, 41]) {
    const d = ready()
    assert.equal(d.sample({ ...idle, x: 6 }, 100), undefined)
    const hit = d.sample({ ...idle, x: 3 }, 100 + gap)
    if (gap === 40) assert.equal(hit.power, 6 / 16)
    else {
      assert.equal(hit, undefined)
      assert.equal(d.sample({ ...idle, x: 10 }, 157), undefined)
      assert.equal(d.sample({ ...idle, x: 5 }, 173).power, 10 / 16)
    }
  }
})

test('軽い横加速が孤立していれば、静止や入力の途切れで振らない', () => {
  for (const angle of [350, 170]) for (const left of [false, true]) {
    for (const x of [4, -4, 6, -6]) for (const z of [0, 6]) for (const gap of [16, 140]) {
      const d = ready()
      d.orient(upright(angle))
      for (const time of [100, 100 + gap, 260])
        assert.equal(d.sample(time === 100 ? { x, y: 0, z } : idle, time, undefined, left), undefined)
    }
  }
  const noisy = detector()
  noisy.orient(upright(0))
  for (let i = 0; i < 30; i++) noisy.sample({ ...idle, x: 1.6 }, i)
  assert.equal(noisy.orient(upright(180)).stance, 'front')
  assert.equal(noisy.orient(upright(0)).stance, 'back')
  noisy.sample({ ...idle, x: 4.5 }, 100)
  assert.equal(noisy.sample(idle, 240), undefined)
})

test('持ち替えた直後の軽い横振りを両面で拾い、同じ面で続けて振り直せる', () => {
  for (const polarity of [-1, 1]) {
    for (const [angle, face, direction, peak] of [[0, 'back', 1, 3.6], [180, 'front', -1, 4.5]]) {
      const d = detector()
      d.orient(upright(0))
      for (let i = 0; i < 30; i++) d.sample(idle, i * 16, { ...idle, y: polarity * 9.81 })
      d.orient(upright(180 - angle))
      d.orient(upright(90))
      assert.equal(d.orient(upright(angle)).stance, face)
      const wave = [peak, peak * 0.85, 0]
      const hits = [...wave, ...Array(10).fill(0), ...wave]
        .map((x, i) => d.sample({ ...idle, x: polarity * x }, 600 + i * 16)).filter(Boolean)
      assert.equal(hits.length, 2)
      for (const hit of hits) {
        assert.equal(hit.face, face)
        assert.equal(hit.direction, direction)
        assert.ok(Math.abs(hit.power - peak / 16) < 1e-8)
      }
    }
  }
})

test('軽い引きを止めた反動は数えず、続く本振りを元の強さで拾う', () => {
  for (const [angle, peak] of [[350, 3.8], [170, 4.6]]) {
    const d = ready()
    d.orient(upright(angle))
    const hits = [-4.8, -4, 0, peak, peak - 0.3, 0, 8, 12, 6, 0]
      .map((x, i) => d.sample({ ...idle, x }, 100 + 16 * i)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].direction, angle === 350 ? 1 : -1)
    assert.equal(hits[0].power, 12 / 16)
  }
})

test('感度を上げた範囲でも、単発の揺れ、弱い逆振り、すぐ減衰する揺れは拾わない', () => {
  for (const [angle, peak] of [[350, 3.6], [170, 4.5]]) {
    for (const wave of [[peak, 0], [-peak, -peak, 0], [peak, peak - 1, -3, -peak, -3, 3, peak, peak - 1]]) {
      const d = ready()
      d.orient(upright(angle))
      for (const [i, x] of [...wave, 0, 0, 0].entries())
        assert.equal(d.sample({ ...idle, x }, 100 + 16 * i), undefined)
    }
  }
})

test('左利きの裏は右に引いて左へ振り返せる。短い制動だけでは返さない', () => {
  function replay(xs) {
    const d = ready()
    return xs.map((x, i) => d.sample({ ...idle, x }, 100 + 16 * i, undefined, true)?.direction).filter(Boolean)
  }
  assert.deepEqual(replay([6, 10, 12, 8, 3, 0, -6, -12, -16, -14, -8, 0]), [1, -1])
  assert.deepEqual(replay([6, 10, 12, 8, 3, 0, -10, -18, -14, -4]), [1])
})

test('裏の強い引きから続けて右に振れる。急停止の減速だけでは返さない', () => {
  function replay(samples) {
    const d = ready()
    return samples.map(([t, x]) => d.sample({ ...idle, x }, t)?.direction)
      .filter(Boolean)
  }
  const pause = [-6, -10, -12, -8, -3, 0, 6, 12, 16, 14, 8, 0]
  assert.deepEqual(replay(pause.map((x, i) => [100 + 16 * i, x])), [-1, 1])
  const shortBrake = [-6, -10, -12, -8, -3, 0, 10, 18, 14, 4]
  assert.deepEqual(replay(shortBrake.map((x, i) => [100 + 16 * i, x])), [-1])
  const brake = [-9,-14,-16,-12,-6,-2,0,4,9,13,10,4]
  assert.deepEqual(replay(brake.map((x,i) => [100 + 16 * i, x])), [-1])
  for (const t of [250, 490]) {
    assert.deepEqual(replay([
      [100,-10], [116,-4], [150,3], [t,12], [t+16,16], [t+32,5],
    ]), [-1, 1])
  }
})

test('静止中に小さな揺れが混ざっても次の裏振りを拾う', () => {
  const d = ready()
  d.sample({...idle,x:8},100)
  assert.equal(d.sample(idle,116).direction, 1)
  for(let i=1;i<=80;i++)
    assert.equal(d.sample({...idle,x:i%6===0?2.1:0},116+16*i),undefined)
  d.sample({...idle,x:8},1600)
  assert.equal(d.sample(idle,1616).direction, 1)
})

test('表裏とも同じ面の角度に戻して打っても、直前のひねりを左右別に拾う', () => {
  for (const back of [false, true]) {
    function turn(degrees, start = 50) {
      const d = ready()
      const angle = back ? 350 : 170
      d.orient(upright(angle + degrees))
      d.sample(idle, start)
      d.orient(upright(angle))
      d.sample({ ...idle, x: 10 }, 140)
      d.orient(upright(angle + 25))
      return d.sample(idle, 156)
    }
    const right = turn(15)
    const left = turn(-15)
    assert.equal(right.face, back ? 'back' : 'front')
    assert.equal(right.direction, back ? 1 : -1)
    assert.ok(Math.abs(right.sideTilt - left.sideTilt) < 1e-8)
    assert.ok(right.twist > 0.45 && left.twist < -0.45)
    assert.ok(turn(10).twist > 0.32 && turn(-10).twist < -0.32)
    assert.ok(Math.abs(turn(3).twist) === 0)
    assert.ok(Math.abs(turn(30, 49).twist) === 0)
  }
})

test('表裏の持ち替えはひねりに含めず、切り返した本振りのひねりを使う', () => {
  const d = ready()
  d.orient(upright(320))
  d.sample(idle, 50)
  d.orient(upright(170))
  d.sample({ ...idle, x: 10 }, 100)
  assert.ok(Math.abs(d.sample(idle, 116).twist) === 0)

  const next = ready()
  next.orient(upright(5))
  next.sample({ ...idle, x: -6 }, 100)
  next.sample(idle, 116)
  next.orient(upright(350))
  next.sample({ ...idle, x: 14 }, 132)
  next.orient(upright(10))
  const hit = next.sample({ ...idle, x: 10 }, 148)
  assert.equal(hit.direction, 1)
  assert.ok(hit.twist > 0.45)
})

test('面を振りと逆に向けた速い切り返しを拾い、短い制動は除く', () => {
  for (const back of [false, true]) {
    const replay = (wave, interval = 16) => {
      const d = ready()
      d.orient(upright(back ? 10 : 150))
      return wave.map((x, i) => d.sample({ ...idle, x }, 100 + interval * i)).filter(Boolean)
    }
    const hits = replay([-9, -5, 0, 9, 13, 11, 0, 0, 0])
    const direction = back ? 1 : -1
    assert.deepEqual(hits.map(hit => hit.direction), [-direction, direction])
    assert.equal(hits[1].face, back ? 'back' : 'front')
    assert.ok(hits[1].sideTilt * direction < -0.3)
    assert.ok(hits[1].power > 0.75)
    assert.equal(replay([-9, -5, 0, 9, 13, 0, 0, 0, 0]).length, 1)
    assert.equal(replay([-9, -12, -8, 9, 14, 9, 0, 0, 0], 8).length, 1)
  }
})

test('裏で強く引いてから右に振るとき、ピーク前後の緩やかな加速も拾う', () => {
  function replay(back, wave) {
    const d = ready()
    if (!back) d.orient(upright(170))
    return wave.map((x, i) => d.sample({ ...idle, x }, 100 + 16 * i)?.direction)
      .filter(Boolean)
  }
  const stroke = [-9, -5, 0, 7, 10, 7, 6, 5, 0]
  assert.deepEqual(replay(true, stroke), [-1, 1])
  assert.deepEqual(replay(false, stroke), [1])
  assert.deepEqual(replay(true, [-9, -5, 0, 7, 10, 0, 0, 0, 0]), [-1])
  assert.deepEqual(replay(true, [-9, -5, 0, 7, 8, 7, 7, 0, 0]), [-1])
})

test('表裏でのすくい上げは上向きの加速が続いたときだけ一度発火する', () => {
  for (const back of [false, true]) {
    const replay = (wave) => {
      const d = ready()
      if (!back) d.orient(upright(170))
      return wave.map(([x, y], i) => d.sample({ x, y, z: 0 }, 100 + 16 * i)).filter(Boolean)
    }
    const vertical = replay([[-5.2, 8], [0, 12], [0, 10], [0, 0], [0, -7]])
    assert.equal(vertical.length, 1)
    assert.equal(vertical[0].face, back ? 'back' : 'front')
    assert.equal(vertical[0].direction, back ? 1 : -1)
    assert.equal(vertical[0].brush, 1)
    assert.ok(Math.abs(vertical[0].power - 0.75) < 1e-8)
    assert.deepEqual(replay([[0, 12], [0, 0], [0, -10], [0, -8]]), [])
    const flat = replay([[10, 0], [4, 1], [0, 8], [0, 10]])
    assert.equal(flat.length, 1)
    assert.equal(flat[0].brush, 0)
    const diagonal = replay([[8, 7], [10, 9], [7, 0]])
    assert.equal(diagonal.length, 1)
    assert.ok(diagonal[0].brush >= 0.6 && diagonal[0].brush < 1)
    const wrong = replay([[-9, 10], [-11, 12], [0, 0]])
    assert.equal(wrong[0].direction, back ? -1 : 1)
  }
})

test('振り始めに少し持ち上げても強い横振りならカットにしない', () => {
  for (const back of [false, true]) {
    const d = ready()
    if (!back) d.orient(upright(170))
    const hits = [[0, 6], [5.5, 7], [16, 0], [10, 0]]
      .map(([x, y], i) => d.sample({ x, y, z: 0 }, 100 + 16 * i)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.ok(hits[0].brush > 0 && hits[0].brush < 0.2)
  }
})

test('持ち替え中の加速を振りやひねりに含めず、新しい面ですぐ打てる', () => {
  for (const start of [350, 170]) for (const sign of [1, -1]) {
    const d = ready()
    d.orient(upright(start))
    for (const [i, angle] of [60, 80, 100, 120, 150, 180].entries()) {
      d.orient(upright(start + angle))
      assert.equal(d.sample({ ...idle, z: i < 4 ? sign * 10 : 0 }, 100 + i * 16), undefined)
    }
    d.sample({ ...idle, x: 10 }, 196)
    const hit = d.sample(idle, 212)
    assert.equal(hit.face, start === 170 ? 'back' : 'front')
    assert.equal(hit.direction, start === 170 ? 1 : -1)
    assert.ok(Math.abs(hit.twist) < 1e-8)
  }
})

test('同じ面で何度でも振り直せる。手を戻して続けて振ったときも制動自体は数えない', () => {
  for (const start of [350, 170]) for (const rest of [[0, 0, 0, 0, 0, 0, 0], [0, -9, -6, 0]]) {
    const d = ready()
    d.orient(upright(start))
    const wave = [10, 14, 9].flatMap(peak => [8, peak, 6, ...rest])
    const hits = wave.map((x, i) => d.sample({ ...idle, x }, 100 + i * 16)).filter(Boolean)
    assert.deepEqual(hits.map(hit => hit.power), [10 / 16, 14 / 16, 9 / 16])
    for (const hit of hits) {
      assert.equal(hit.face, start === 350 ? 'back' : 'front')
      assert.equal(hit.direction, start === 350 ? 1 : -1)
    }
  }
})

test('ゆっくりゼロを通る減速は数えず、強い逆振り後は弱く振り直せる', () => {
  for (const start of [350, 170]) {
    const d = ready()
    d.orient(upright(start))
    const wave = [14, 6, 1, -1, -6, -9, -6, 0, 0, 0, -14, -6, 0, 0, 0, 0, 0, 0, 7, 4, 0]
    const hits = wave.map((x, i) => d.sample({ ...idle, x }, 100 + i * 16)).filter(Boolean)
    const dir = start === 350 ? 1 : -1
    assert.deepEqual(hits.map(hit => hit.direction), [dir, -dir, dir])
    assert.equal(hits[2].power, 7 / 16)
  }
})

test('振った手を戻して止める加速や、長い振りの終わりの減速では二度目を送らない', () => {
  for (const start of [350, 170]) for (const wave of [
    [8, 14, 6, -9, -6, -4, 6, 8, 0],
    [8, 14, 6, -18, -18, -6, 6, 8, 0],
    [5, 7, 9, 11, 13, 10, 6, 1, -1, -6, -9, -6, 0],
    [8, 14, 6, -9, -14, -5, -6, -4, -1, 1, 6, 4, 0],
    Array.from({ length: 40 }, (_, i) => 6 * Math.sin(Math.PI * i * 16 / 300)),
  ]) {
    const d = ready()
    d.orient(upright(start))
    const hits = wave.map((x, i) => d.sample({ ...idle, x }, 100 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].direction, start === 350 ? 1 : -1)
  }
})

test('面が切り替わった直後の横振りを、回転中でも新しい面で一度だけ拾う', () => {
  for (const start of [0, 180]) for (const rotation of [-1, 1]) for (const prior of [null, 640, 956]) {
    const d = detector()
    const point = angle => d.orient(upright(start + rotation * angle))
    const sample = (x, z, time) => d.sample({ x: -x, y: 0, z: -z }, time, { x: -x, y: -9.81, z: -z })
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) sample(0, 0, i * 16)
    point(0)
    if (prior !== null) {
      sample(10, 0, prior)
      assert.ok(sample(3, 0, prior + 16))
    }
    for (const [i, angle] of [60, 80, 95].entries()) {
      point(angle)
      assert.equal(sample(0, 10, 1052 + i * 16), undefined)
    }
    const face = start === 0 ? 'front' : 'back'
    const hits = [105, 115, 125, 180, 180].map((angle, i) => {
      assert.equal(point(angle).stance, face)
      return sample([8, 14, 6, 0, 0][i], 0, 1100 + i * 16)
    }).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, face)
    assert.equal(hits[0].direction, start === 0 ? -1 : 1)
    assert.ok(Math.abs(hits[0].power - 14 * Math.cos(65 * Math.PI / 180) / 16) < 1e-8)
    assert.equal(flight({ x: 0, y: 1.5, z: 2.2 }, 0, hits[0]).result, 'イン')
  }
})

test('前の振りから面を返し切った瞬間に、静止を挟まず次の面で振れる', () => {
  for (const start of [350, 170]) for (const rotation of [-1, 1]) for (const gap of [0, 1]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: 10 }, 100)
    assert.ok(d.sample(idle, 116))
    for (const [i, angle] of [60, 80, 105, 120, 140, 155].entries()) {
      d.orient(upright(start + rotation * angle))
      assert.equal(d.sample({ ...idle, z: 10 }, 460 + i * 16), undefined)
    }
    d.orient(upright(start + 180))
    if (gap) d.sample(idle, 556)
    const hits = [8, 14, 6, 0].map((x, i) => d.sample({ ...idle, x }, 556 + (i + gap) * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, start === 350 ? 'front' : 'back')
    assert.equal(hits[0].direction, start === 350 ? -1 : 1)
    assert.equal(hits[0].power, 14 / 16)
  }
})

test('面を返すときの横揺れや一瞬の加速だけでは打たない', () => {
  for (const start of [350, 170]) for (const rotation of [-1, 1]) for (const z of [6, 8, 10]) for (const x of [-3, 3, 14]) {
    const d = ready()
    d.orient(upright(start))
    for (const [i, angle] of [60, 80, 95, 105, 115, 125, 140, 155, 180, 180].entries()) {
      d.orient(upright(start + rotation * angle))
      const a = x === 14 ? { ...idle, x: angle === 115 ? x : 0 } : { x, y: 0, z }
      assert.equal(d.sample(a, 100 + i * 16), undefined)
    }
    for (let i = 0; i < 10; i++) assert.equal(d.sample(idle, 260 + i * 16), undefined)
  }
})

test('長い振りの後、持ち替えを伴う連続した減速を二打目にしない', () => {
  for (const start of [350, 170]) for (const delay of [96, 128, 160, 192, 224, 250, 300]) {
    const d = ready()
    d.orient(upright(start))
    const hits = [5, 7, 9, 11, 13, 10, 6].map((x, i) => d.sample({ ...idle, x }, 100 + i * 16))
    assert.equal(hits.filter(Boolean).length, 1)
    // 164msで打球。遅く面を返す場合は、先に旧面で減速し、途中から端末のZ方向に移る。
    const beforeTurn = delay === 300 ? 5 : 0
    for (let i = 0; i < beforeTurn; i++)
      assert.equal(d.sample({ ...idle, x: -8 }, 212 + i * 16), undefined)
    const count = Math.round((delay - 48) / 16) - beforeTurn
    for (let i = 0; i < count; i++) {
      d.orient(upright(start + 70 + 45 * i / (count - 1)))
      assert.equal(d.sample({ ...idle, z: -9 }, 164 + delay - (count - i) * 16), undefined)
    }
    for (const [i, x] of [6, 9, 6, 0].entries()) {
      d.orient(upright(start + (i ? 180 : 145)))
      assert.equal(d.sample({ ...idle, x }, 164 + delay + i * 16), undefined)
    }
    // 減速が切れたら、前の振りより弱い一打も受け付ける。
    d.sample({ ...idle, x: 5.5 }, 228 + delay)
    assert.equal(d.sample({ ...idle, x: 3 }, 244 + delay)?.power, 5.5 / 16)
  }
})

test('持ち替え後に前後の動きが残っていても、横振りが収まれば次の一振りを拾う', () => {
  for (const start of [350, 170]) for (const delay of [160, 400]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: 10 }, 100)
    assert.ok(d.sample(idle, 116))
    d.orient(upright(start + 90))
    d.sample({ ...idle, z: 10 }, 100 + delay - 16)
    d.orient(upright(start + 180))
    const hits = [0, 0, 8, 14, 6, 0, -10, 0]
      .map((x, i) => d.sample({ x, y: 0, z: 3 }, 100 + delay + i * 16))
      .filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, start === 350 ? 'front' : 'back')
    assert.equal(hits[0].direction, start === 350 ? -1 : 1)
    assert.equal(hits[0].power, 14 / 16)
  }
})

test('構えたまま細かく面を返して振り続けても、持ち替えをひねりに含めない', () => {
  const d = ready()
  let time = 100
  for (const start of [350, 530, 710, 890]) {
    for (let angle = 2; angle <= 180; angle += 2) {
      d.orient(upright(start + angle))
      assert.equal(d.sample({ ...idle, z: 3 }, time += 8), undefined)
    }
    d.sample({ ...idle, x: 10 }, time += 8)
    const hit = d.sample(idle, time += 8)
    assert.equal(hit.face, (start - 350) % 360 ? 'back' : 'front')
    assert.equal(Math.abs(hit.twist), 0)
  }
})

test('持ち替え中の連続した揺れでは打たず、直後の横振りだけを拾う', () => {
  for (const start of [170, 350]) for (const rotation of [-1, 1]) {
    for (const [x, z] of [[3, -10 * rotation], [6, 0]]) {
      const d = ready()
      d.orient(upright(start))
      for (const [i, angle] of [60, 90, 120, 140, 155, 170, 180].entries()) {
        d.orient(upright(start + rotation * angle))
        const a = angle === 140 || angle === 155 ? { x, y: 0, z } : idle
        assert.equal(d.sample(a, 100 + i * 16), undefined)
      }
      const hits = [10, 0, 0].map((x, i) => d.sample({ ...idle, x }, 212 + i * 16)).filter(Boolean)
      assert.equal(hits.length, 1)
      assert.equal(hits[0].face, start === 170 ? 'back' : 'front')
      assert.equal(hits[0].power, 10 / 16)
    }
  }
})

test('持ち替え終盤の奥行き方向の加速で先に発火せず、続く軽い本振りだけを拾う', () => {
  for (const start of [350, 170]) for (const sign of [1, -1]) {
    const d = ready()
    d.orient(upright(start))
    for (const [i, angle] of [60, 80, 105, 120, 140, 155, 170, 180].entries()) {
      d.orient(upright(start + angle))
      const z = angle >= 170 ? 0 : sign * (angle === 140 ? 12 : 10)
      assert.equal(d.sample({ x: 0.5, y: 0, z }, 100 + i * 16), undefined)
    }
    const power = start === 350 ? 5.5 : 4.5
    const hits = [power, 3, 0, -8, 0].map((x, i) => d.sample({ ...idle, x }, 228 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, start === 350 ? 'front' : 'back')
    assert.equal(hits[0].direction, start === 350 ? -1 : 1)
    assert.equal(hits[0].power, power / 16)
    assert.equal(hits[0].twist, 0)
  }
})

test('持ち替え直後、面がまだ30度傾いたまま前へ押す横振りも拾う', () => {
  for (const start of [350, 170]) for (const angle of [-30, 30]) {
    const d = ready()
    d.orient(upright(start))
    d.orient(upright(start + 90))
    d.orient(upright(start + 180 + angle))
    const direction = start === 350 ? -1 : 1
    // 実空間で左右に8、前に9。面の傾きによって端末のZ成分の方が大きくなる。
    const a = angle * Math.PI / 180
    const x = 8 * Math.cos(a) + direction * 9 * Math.sin(a)
    const z = 8 * Math.sin(a) - direction * 9 * Math.cos(a)
    d.sample({ x, y: 0, z }, 100)
    const hit = d.sample({ x: x / 2, y: 0, z: z / 2 }, 116)
    assert.equal(hit.direction, direction)
    assert.equal(hit.face, start === 350 ? 'front' : 'back')
    assert.ok(Math.abs(hit.aim - 9 / Math.hypot(8, 9)) < 1e-8)
    assert.equal(d.sample(idle, 132), undefined)
  }
})

test('持ち替える前の弱い引きが残っていても、新しい面の一振りを拾う', () => {
  for (const start of [350, 170]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: -6 }, 100)
    d.sample(idle, 116)
    d.orient(upright(start + 180))
    assert.equal(d.sample({ ...idle, x: 12 }, 132), undefined)
    const hit = d.sample(idle, 148)
    assert.equal(hit.face, start === 170 ? 'back' : 'front')
    assert.equal(hit.direction, start === 170 ? 1 : -1)
    assert.equal(hit.power, 0.75)
  }
})

test('送信後の持ち替えで振り抜きの減速を二重検出せず、一度構えたら次の面で打てる', () => {
  for (const start of [350, 170]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: 9 }, 100)
    assert.ok(d.sample(idle, 116))
    d.orient(upright(start + 180))
    assert.equal(d.sample(idle, 132), undefined)
    assert.equal(d.sample({ ...idle, x: 10 }, 148), undefined)
    assert.equal(d.sample(idle, 164), undefined)
    assert.equal(d.sample(idle, 240), undefined)
    d.sample({ ...idle, x: 12 }, 256)
    assert.equal(d.sample(idle, 272).face, start === 170 ? 'back' : 'front')
  }
})

test('持ち替え途中の加速で弱い引きを本振りにせず、切り替え後のひねりだけを使う', () => {
  for (const start of [350, 170]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: -6 }, 100)
    d.orient(upright(start + 70))
    d.sample({ ...idle, z: 14 }, 116)
    assert.equal(d.sample(idle, 132), undefined)
    d.orient(upright(start + 110))
    d.sample(idle, 148)
    d.orient(upright(start + 180))
    d.sample(idle, 164)
    d.orient(upright(start + 165))
    d.sample({ ...idle, x: 11 }, 180)
    const hit = d.sample(idle, 196)
    assert.equal(hit.face, start === 170 ? 'back' : 'front')
    assert.ok(hit.twist > 0.4)
  }
})

test('振り始めから120msを超えて面が返り、加速度が一瞬ゼロになっても減速で再発火しない', () => {
  for (const start of [350, 170]) {
    const d = ready()
    d.orient(upright(start))
    d.sample({ ...idle, x: 9 }, 100)
    assert.ok(d.sample(idle, 116))
    d.orient(upright(start + 100))
    d.sample(idle, 208)
    d.orient(upright(start + 180))
    assert.equal(d.sample(idle, 224), undefined)
    assert.equal(d.sample({ ...idle, x: 10 }, 240), undefined)
    assert.equal(d.sample(idle, 256), undefined)
  }
})

test('裏で軽く引いた後も、続く軽い右振りを拾い、短い減速や揺れは拾わない', () => {
  function replay(tail) {
    const d = ready()
    return [-6, -2.5, ...Array(7).fill(0), ...tail, 0]
      .map((x, i) => d.sample({ ...idle, x }, 100 + i * 16)?.direction)
      .filter(Boolean)
  }
  assert.deepEqual(replay([7, 7, 7]), [-1, 1])
  assert.deepEqual(replay([7]), [-1])
  assert.deepEqual(replay([5, 5, 5]), [-1])
})

test('面を返した直後、正方向に続く軽い振りだけを拾う', () => {
  for (const [angle, face, peak] of [[0, 'back', 3.2], [180, 'front', 4]]) {
    for (const sustained of [false, true]) {
      const d = ready()
      d.orient(upright(350 + 180 - angle))
      d.orient(upright(350 + 90))
      d.orient(upright(350 + angle))
      const hits = [peak, sustained ? peak + 0.1 : 0, 0, 0]
        .map((x, i) => d.sample({ ...idle, x }, 100 + i * 16)).filter(Boolean)
      assert.equal(hits.length, sustained ? 1 : 0)
      if (sustained) {
        assert.equal(hits[0].face, face)
        assert.equal(hits[0].direction, angle ? -1 : 1)
      }
    }
  }
})

test('面が開ききる手前に始めた軽い横振りも、一度だけ新しい面で打つ', () => {
  for (const angle of [170, 180]) for (const [start, face, x] of [[350, 'front', 7], [170, 'back', 5.6]]) {
    const d = ready()
    d.orient(upright(start))
    d.orient(upright(start + 90))
    d.orient(upright(start + 125))
    assert.equal(d.sample({ ...idle, x }, 100), undefined)
    d.orient(upright(start + angle))
    const hits = [x * 0.57, 0, 0].map((v, i) => d.sample({ ...idle, x: v }, 116 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, face)
    assert.equal(hits[0].direction, face === 'front' ? -1 : 1)
  }
})

test('面を開きながら始めた強打は次の横加速が弱くても拾う', () => {
  const d = ready()
  d.orient(upright(440))
  d.orient(upright(475))
  d.sample({ ...idle, x: 14 }, 100)
  d.orient(upright(520))
  assert.equal(d.sample({ ...idle, x: 3.05 }, 116)?.face, 'front')
})

test('持ち替え直後の強い横振りは面がさらに開いても拾う', () => {
  const d = ready()
  d.orient(upright(170))
  d.orient(upright(260))
  d.orient(upright(310))
  d.sample({ ...idle, x: 14 }, 100)
  d.orient(upright(325))
  assert.equal(d.sample(idle, 116)?.face, 'back')
})

test('小さな振りでも両面で加速が続けば拾い、一瞬の揺れは除く', () => {
  for (const [angle, x, direction] of [[350, 3, 1], [170, 3.75, -1]]) {
    for (const next of [0, x]) {
      const d = ready()
      d.orient(upright(180 + angle))
      d.orient(upright(90 + angle))
      d.orient(upright(angle))
      const hits = [x, next, 0, 0].map((v, i) => d.sample({ ...idle, x: v }, 100 + i * 16)).filter(Boolean)
      assert.deepEqual(hits.map(hit => hit.direction), next ? [direction] : [])
    }
  }
})

test('裏の小さな横揺れは除き、前に押す従来の軽打は拾う', () => {
  for (const [x, z, count] of [[2.9, 0, 0], [3, 6, 0], [3.5, 11, 1]]) {
    const d = ready()
    const hits = [100, 116, 132].map(t => d.sample(t === 132 ? idle : { x, y: 0, z }, t))
    assert.equal(hits.filter(Boolean).length, count)
  }
})

test('縦持ちで軽く引き上げた直後でも中程度のカットを拾う', () => {
  const d = ready()
  const hits = [3, 4, 0, -5, -7, -7].map((y, i) => d.sample({ ...idle, y }, 100 + i * 16)).filter(Boolean)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].brush, -1)
})

test('軽く引き上げて真下に振り、止めても表裏それぞれカット一回だけ', () => {
  for (const alpha of [0, 180]) for (const sign of [-1, 1]) for (const linear of [true, false]) {
    const d = detector()
    d.orient(upright(0))
    const sample = (y, t) => d.sample(linear ? { ...idle, y: sign * y } : null, t,
      { ...idle, y: sign * (9.81 + y) })
    for (let i = 0; i < 30; i++) sample(0, i)
    d.orient(upright(alpha))
    const hits = [3, 4, 0, -5, -10, -11, 0, 8, 9].map((y, i) => sample(y, 100 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].brush, -1)
    assert.equal(hits[0].face, alpha ? 'front' : 'back')
    assert.equal(hits[0].direction, alpha ? -1 : 1)
  }
})

test('単発の下振りや途切れた入力は無視し、斜め下のカットは横振りより優先', () => {
  const d = ready()
  for (const t of [100, 200]) assert.equal(d.sample({ ...idle, y: -9 }, t), undefined)
  d.sample(idle, 216)
  const wave = { x: -5, y: -8, z: -3 }
  assert.equal(d.sample(wave, 232), undefined)
  const hit = d.sample(wave, 248)
  assert.equal(hit.brush, -1)
  assert.equal(hit.power, 0.5)
})

test('すくいの準備でゆっくり下げた場合は上振りだけを送る', () => {
  const d = ready()
  const hits = [-5, -5, -5, 5, 10, 12].map((y, i) =>
    d.sample({ ...idle, y }, 100 + i * 16)).filter(Boolean)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].brush, 1)
})

test('表裏とも前押しの有無によらず、横から真下まで1度ずつ切ると滑らかに減速する', () => {
  for (const alpha of [350, 170]) for (const push of [0, 5]) {
    let prev
    for (let angle = 0; angle <= 90; angle++) {
      const d = ready()
      d.orient(upright(alpha))
      const rad = angle * Math.PI / 180
      const hits = [9, 12, 10, 0].map((v, i) => d.sample({
        x: v * Math.cos(rad), y: -v * Math.sin(rad), z: alpha === 350 ? -push : push,
      }, 100 + 16 * i)).filter(Boolean)
      assert.equal(hits.length, 1)
      const [hit] = hits
      assert.ok(Math.abs(hit.power - 0.75) < 0.001)
      assert.equal(hit.direction, alpha === 350 ? 1 : -1)
      const path = flight({ x: 0, y: 1.56, z: 2.4 }, 0, hit)
      assert.equal(path.result, 'イン')
      const land = path.at(path.impact)
      const speed = (land.z - path.at(path.impact + 0.05).z) / 0.05
      if (prev) {
        assert.ok(hit.brush <= prev.brush && prev.brush - hit.brush < 0.02)
        assert.ok(Math.abs(land.x - prev.x) < 0.02)
        assert.ok(speed <= prev.speed + 1e-8 && prev.speed - speed < 0.09)
      }
      prev = { brush: hit.brush, x: land.x, speed }
    }
  }
})

test('斜め下に引く準備や奥行きが主の動作で次のドライブを消費しない', () => {
  for (const prep of [{ x: -4.5, y: -5.5, z: 0 }, { x: 3, y: -7, z: -12 }]) {
    const d = ready()
    for (const t of [100, 116]) assert.equal(d.sample(prep, t), undefined)
    d.sample({ ...idle, x: 9, y: 6 }, 132)
    d.sample({ ...idle, x: 12, y: 6 }, 148)
    assert.ok(d.sample(idle, 164).brush > 0)
  }
})

test('赤は画面側、黒は背面側。軽いカットで打球面を右・左へゆっくり向けるとその側に曲がる', () => {
  for (const [alpha, face] of [[170, 'front'], [350, 'back']]) {
    for (const side of [-1, 1]) {
      const play = degrees => {
        const d = ready()
        for (let i = 0; i <= 8; i++) {
          d.orient(upright(alpha - degrees * side * i / 8))
          const hit = d.sample({ ...idle, y: i === 7 ? -3.5 : i === 8 ? -5.5 : 0 }, 100 + i * 16)
          if (i < 8) assert.equal(hit, undefined)
          else return hit
        }
      }
      assert.equal(Math.abs(play(1).twist), 0)
      const hit = play(6)
      assert.equal(hit.face, face)
      assert.equal(hit.brush, -1)
      assert.ok(hit.sideTilt * side > 0)
      assert.ok(hit.twist * side > 0.44 && hit.twist * side < play(12).twist * side)
      const p = flight({ x: 0, y: 1.56, z: 2.4 }, 0, hit)
      assert.equal(p.result, 'イン')
      assert.ok((p.at(p.impact).x / 2 - p.at(p.impact / 2).x) * side > 0.04)
    }
  }
})

test('赤い面を開くだけでは横回転を加えず、前へ押す振り下ろしも拾う', () => {
  const d = ready()
  d.orient(upright(155))
  d.sample(idle, 100)
  d.orient({ alpha: 155, beta: 60, gamma: 0 })
  const angle = Math.PI / 6
  const down = { x: 0, y: -8 * Math.cos(angle), z: -8 * Math.sin(angle) }
  d.sample(down, 116)
  const hit = d.sample(down, 132)
  assert.equal(hit.face, 'front')
  assert.ok(hit.lift > 0.4)
  assert.equal(Math.abs(hit.twist), 0)
  const push = ready()
  const wave = { x: 0, y: -5.5, z: -6 }
  push.sample(wave, 100)
  assert.equal(push.sample(wave, 116).brush, -1)
})

test('カットの引きと本振りでひねりが逆なら直前の方向を使う', () => {
  const d = ready()
  d.orient(upright(170))
  d.sample(idle, 100)
  d.orient(upright(183))
  d.sample(idle, 164)
  d.orient(upright(175))
  d.sample({ ...idle, y: -6 }, 212)
  assert.ok(d.sample({ ...idle, y: -7 }, 228).twist > 0.4)
})

test('画面の上端を右に倒して保てば右、左なら左に曲がる。表裏とも面を30度開いても方向を保つ', () => {
  for (const front of [true, false]) for (const side of [-1, 1]) {
    function cut(degrees, opening) {
      const d = ready()
      const rad = Math.PI / 180
      // 視点に対して上端を傾け、面を開く。赤は端末の画面を相手に向ける。
      const q = new Quaternion().setFromEuler(new Euler(opening * rad, 0, -side * degrees * rad))
      if (front) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI))
      const world = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 350 * rad, 'ZXY'))
      const e = new Euler().setFromQuaternion(world.multiply(q), 'ZXY')
      const pose = { alpha: e.z / rad, beta: e.x / rad, gamma: e.y / rad }
      for (let i = 0; i < 15; i++) {
        d.orient(pose)
        d.sample(idle, 100 + i * 16)
      }
      const down = new Vector3(0, -9, 0).applyQuaternion(q.invert())
      d.sample(down, 340)
      return d.sample(down, 356)
    }
    for (const opening of [0, 30]) {
      const small = flight({ x: 0, y: 1.56, z: 2.4 }, 0, cut(4, opening))
      const bend = small.at(small.impact).x / 2 - small.at(small.impact / 2).x
      assert.ok(side * bend > (opening ? 0.04 : 0.09))
      const light = cut(6, opening)
      assert.ok(side * light.twist > 0.3)
      const hit = cut(12, opening)
      assert.equal(hit.face, front ? 'front' : 'back')
      assert.ok(Math.abs(hit.sideTilt) < 1e-6)
      assert.ok(side * hit.twist > 0.55 && side * hit.twist > side * light.twist)
      const p = flight({ x: 0, y: 1.56, z: 2.4 }, 0, hit)
      assert.equal(p.result, 'イン')
      assert.ok(side * (p.at(p.impact).x / 2 - p.at(p.impact / 2).x) > 0.1)
      assert.ok(side * p.vx > 0)
    }
    assert.equal(Math.abs(cut(2, 75).twist), 0)
  }
})

test('面を大きく開いても打球面の横向きの変化はカットに残す', () => {
  const d = ready()
  const pose = { alpha: 170, beta: 20, gamma: 0 }
  d.orient(pose)
  d.orient(pose)
  d.sample(idle, 100)
  d.orient({ ...pose, alpha: 158 })
  const rad = 20 * Math.PI / 180
  const down = { x: 0, y: -8 * Math.sin(rad), z: -8 * Math.cos(rad) }
  d.sample(down, 116)
  assert.ok(d.sample(down, 132).twist > 0.75)
})

test('短いカットと軽い引き直後のカットを表裏とも一度だけ拾う', () => {
  for (const alpha of [170, 350]) {
    for (const wave of [
      [[0, -2.5], [0, -9], [0, -2.5]],
      [[-5.5, 0], [0, -6], [0, -9]],
    ]) {
      const d = ready()
      d.orient(upright(alpha))
      const hits = [...wave, [0, 0], [0, 7], [0, 8]]
        .map(([x, y], i) => d.sample({ x, y, z: 0 }, 100 + 16 * i)).filter(Boolean)
      assert.equal(hits.length, 1)
      assert.equal(hits[0].brush, -1)
      assert.equal(hits[0].direction, alpha === 170 ? -1 : 1)
    }
  }
})

test('右角の表と左角の裏は横が先行しても外向きの斜め下をカット一回として拾う', () => {
  for (const alpha of [170, 350]) for (const start of [-5, -8, -10]) {
    const d = ready()
    d.orient(upright(alpha))
    const hits = [[-10, start], [-10, -8], [-10, -9], [12, 6], [14, 6], [0, 0]]
      .map(([x, y], i) => d.sample({ x, y, z: 0 }, 100 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, alpha === 170 ? 'front' : 'back')
    assert.equal(hits[0].direction, alpha === 170 ? -1 : 1)
    assert.equal(hits[0].brush, -1)
  }
})

test('外向きでも横主体の逆振りはカットに変えない', () => {
  for (const alpha of [170, 350]) {
    const d = ready()
    d.orient(upright(alpha))
    const hits = [0.8, 1, 0.7, 0].map((s, i) =>
      d.sample({ x: -10 * s, y: -7 * s, z: 0 }, 100 + i * 16)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].direction, alpha === 170 ? 1 : -1)
  }
})

test('振りのピーク後に手首を返しても打球面と柄は同じ時点の姿勢を使う', () => {
  const d = ready()
  const pose = d.orient({ alpha: 5, beta: 80, gamma: 10 }).pose
  d.sample({ ...idle, x: 12 }, 100)
  d.orient(upright(350))
  const hit = d.sample(idle, 116)
  assert.deepEqual(hit.strikePose, pose)
  const face = new Vector3(0, 0, -1).applyQuaternion(new Quaternion().fromArray(pose))
  assert.equal(hit.sideTilt, face.x)
  assert.equal(hit.lift, face.y)
})

test('同じ面で静止後に軽く振り直せる。早すぎる再加速や引きの反動は除く', () => {
  for (const [angle, light] of [[350, 3.5], [170, 4.2]]) {
    for (const [gap, count] of [
      [Array(7).fill(0), 2], [Array(5).fill(0), 1],
      [[...Array(6).fill(0), -3], 1], [[0, 0, 0, 0, -3, 0, 0], 1],
    ]) {
      const d = ready()
      d.orient(upright(angle))
      const hits = [8, ...gap, light, light, 0].map((x, i) => d.sample({ ...idle, x }, 100 + 16 * i)).filter(Boolean)
      assert.equal(hits.length, count)
    }
  }
})

test('面を横に向ける一瞬の揺れを除き、加速が続く振りと急停止した振りは拾う', () => {
  for (const angle of [350, 170]) for (const rotation of [-1, 1]) {
    for (const [peak, next, count] of [[5.5, 0, 0], [5.5, 4, 1], [5.5, -6, 1], [10, 0, 1]]) {
      const d = ready()
      const hits = [peak, next, 0].map((x, i) => {
        d.orient(upright(angle + rotation * (i + 1) * 10))
        return d.sample({ ...idle, x }, 100 + 16 * i)
      }).filter(Boolean)
      assert.equal(hits.length, count)
    }
  }
})

test('引いた後に加速が続けば、振り抜きで面を返しても打てる', () => {
  for (const angle of [350, 170]) {
    const d = ready()
    d.orient(upright(angle))
    for (const [i, x] of [-5, 6, 7].entries()) assert.equal(d.sample({ ...idle, x }, 100 + 16 * i), undefined)
    d.orient(upright(angle + 15))
    assert.equal(d.sample(idle, 148)?.power, 7 / 16)
  }
})

test('トス後、黒い面をほぼ真上にして横から下に切ると、裏で一度だけ打てる', () => {
  for (const beta of [175, 180, -179]) for (const lateral of [0, 6]) {
    let tosses = 0
    const d = detector(() => tosses++)
    d.orient(upright(0))
    for (let i = 0; i < 30; i++) d.sample(idle, i)
    d.orient({ alpha: 0, beta: 0, gamma: 0 })
    for (const t of [100, 116]) d.sample({ ...idle, z: 4 }, t)
    assert.equal(tosses, 1)
    d.orient(upright(180))
    const hits = [0, 0, 0, 7, 9, 7, 0, 0].map((down, i) => {
      const pose = { alpha: 0, beta, gamma: i % 2 ? 1 : -1 }
      assert.equal(d.orient(pose).stance, 'back')
      const angle = beta * Math.PI / 180
      return d.sample({ x: down ? lateral : 0, y: -down * Math.sin(angle), z: -down * Math.cos(angle) }, 900 + i * 16)
    }).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, 'back')
    assert.ok(hits[0].lift > 0.95 && hits[0].brush < -0.4)
    assert.equal(hits[0].twist, 0)
  }
})

test('黒い面を上にして手首を左右に傾けたカットを拾い、面が横向きなら持ち替えとして扱う', () => {
  for (const gamma of [-25, -20, -10, 10, 20, 25, 80]) {
    const d = ready()
    const angle = gamma * Math.PI / 180
    const hits = [0, 0, 0, -7, -9, -7, 0].map((y, i) => {
      d.orient({ alpha: 350, beta: 180, gamma })
      return d.sample({ x: y * Math.sin(angle), y: 0, z: -y * Math.cos(angle) }, 800 + i * 16)
    }).filter(Boolean)
    assert.equal(hits.length, gamma === 80 ? 0 : 1)
    if (hits.length) assert.equal(hits[0].brush, -1)
  }
})

test('軽い上振りも2回続けば一度だけトスし、小さな揺れでは出ない', () => {
  let tosses = 0
  const d = detector(() => tosses++)
  d.orient(upright(0))
  for (let i = 0; i < 30; i++) d.sample(idle, i)
  d.orient({ alpha: 0, beta: 0, gamma: 0 })
  for (const t of [100, 116]) d.sample({ ...idle, z: 2.2 }, t)
  d.sample({ ...idle, z: 2.3 }, 132)
  assert.equal(tosses, 0)
  for (const t of [148, 164, 180]) d.sample({ ...idle, z: 2.5 }, t)
  assert.equal(tosses, 1)
})

test('左右の利き手で表裏の基本スイングを同じ強さで拾い、振った方向を保つ', () => {
  for (const front of [false, true]) {
    const powers = []
    for (const left of [false, true]) {
      const d = ready()
      const hits = []
      let t = 100
      for (const x of [0, 0, 8, 12, 7, 0, 0, 0]) {
        d.orient(upright(front ? 170 : 350))
        const hit = d.sample({ ...idle, x: left ? -x : x }, t += 16, undefined, left)
        if (hit) hits.push(hit)
      }
      assert.equal(hits.length, 1)
      assert.equal(hits[0].face, front ? 'front' : 'back')
      assert.equal(hits[0].direction, front === left ? 1 : -1)
      powers.push(hits[0].power)
    }
    assert.equal(powers[0], powers[1])
  }
})

test('面を保った軽打は弱い加速が続けば拾い、急な向き変更の残り揺れは除く', () => {
  for (const dt of [8, 16, 20]) for (const left of [false, true]) {
    function hits(wave, turn = 0) {
      const d = ready()
      return wave.map((x, i) => {
        if (i === 1) d.orient(upright(350 + turn))
        return d.sample({ ...idle, x: left ? -x : x }, 100 + i * dt, undefined, left)
      }).filter(Boolean).length
    }
    assert.equal(hits([3.6, 2.7, 2.5, 0]), 1)
    assert.equal(hits([3.6, 2.7, 0, 0]), 0)
    assert.equal(hits([6, 2.5, 0, 0], 25), 0)
    assert.equal(hits([6, 5, 0, 0], 25), 1)
  }
})

test('軽い振り下ろしと短い横振りを拾い、すくいの準備や減衰する横揺れは除く', () => {
  for (const dt of [8, 16, 20]) for (const alpha of [350, 170]) for (const left of [false, true]) {
    const direction = (alpha === 350 ? 1 : -1) * (left ? -1 : 1)
    function hits(axis, wave) {
      const d = ready()
      d.orient(upright(alpha))
      return wave.map((v, i) => d.sample({ ...idle, [axis]: v }, 100 + i * dt, undefined, left)).filter(Boolean)
    }
    assert.deepEqual(hits('y', [-2.5, -4, -5, 0, 7, 8]).map(h => h.brush), [-1])
    assert.deepEqual(hits('y', [-4.7, -4.9, -5.1, 5, 10, 12]).map(h => h.brush), [1])
    const scale = (left ? -1 : 1) * (alpha === 350 ? 1 : 1.25)
    assert.deepEqual(hits('x', [2.8, 3.6, 0].map(v => v * scale)).map(h => h.direction), [direction])
    assert.deepEqual(hits('x', [3.6, 2.7, 2.05, 0].map(v => v * scale)), [])
  }
})

test('外向きに斜め下へ加速する軽いカットは引きや逆振りにせず一度だけ打つ', () => {
  for (const alpha of [350, 170]) for (const hand of [1, -1]) for (const x of [4, 5, 6]) {
    const d = ready()
    d.orient(upright(alpha))
    const hits = [0.65, 1, 0.9, 0, 0, 0, 0, 0, 0, 0].map((s, i) =>
      d.sample({ x: -hand * x * s, y: -5 * s, z: 0 }, 100 + i * 16, undefined, hand < 0)).filter(Boolean)
    assert.equal(hits.length, 1)
    assert.equal(hits[0].face, alpha === 350 ? 'back' : 'front')
    assert.equal(hits[0].direction, (alpha === 350 ? 1 : -1) * hand)
    assert.equal(hits[0].brush, -1)
  }
})

test('横と下が同じ強さの45度の振りは通常のカットの境界に届く', () => {
  const d = ready()
  const hits = [4, 5, 4, 0].map((v, i) => d.sample({ x: v, y: -v, z: 0 }, 100 + i * 16)).filter(Boolean)
  assert.deepEqual(hits.map(h => h.brush), [-0.6])
})

test('手元用の小さな横振りは連続した加減速だけを拾い、本振りを妨げない', () => {
  for (const angle of [350, 170]) for (const left of [false, true]) {
    function replay(xs, dt = 16) {
      const d = ready()
      d.orient(upright(angle))
      return xs.map((x, i) => d.sample({ ...idle, x: left ? -x : x }, 100 + i * dt, undefined, left)).filter(Boolean)
    }
    const wave = [2.1, 2.8, 2.2, 0]
    const stronger = angle === 350 ? [2.1, 3.1, 2.2, 0] : [2.5, 3.8, 2.5, 0]
    for (const dt of [16, 24, 33]) assert.deepEqual(replay(stronger, dt).map(h => h.nearOnly), [true])
    assert.deepEqual(replay([2.1, 2.8, 2.2, -2.5, 0]).map(h => h.nearOnly), [true])
    const hits = replay([...wave, 6, 12, 5])
    assert.deepEqual(hits.map(h => [!!h.nearOnly, h.power]), [[true, 2.8 / 16], [false, 12 / 16]])
    assert.equal(hits[0].direction, (left ? -1 : 1) * (angle === 350 ? 1 : -1))
    assert.deepEqual(replay([2.1, 2.8, 2.2, 6, 12, 5]).map(h => h.power), [12 / 16])
    for (const noise of [[0, 0, 0, 0], [1, 1.8, 1, 0], [0, 2.8, 0, 0], [-6, ...wave]])
      assert.deepEqual(replay(noise), [])
    assert.deepEqual(replay(wave, 41), [])
  }
})

test('リズムの判定では、休みなく往復する速い振りを1つも落とさない', () => {
  for (const period of [0.2, 0.3, 0.4, 0.6, 0.8]) for (const alternate of [true, false]) {
    if (!alternate && period < 0.4) continue // 半拍の連打は、左右に振り続けて打つ。
    const d = detector(), rate = 60, count = 16
    d.tempo = true
    d.orient(upright(350))
    for (let i = 0; i < 30; i++) d.sample(idle, i * 1000 / rate)
    // 速さが山なりに増えて減る1振りを、間を空けずに並べる。片道だけ打つ人は、戻す手も同じ速さで動く。
    const speed = t => {
      const step = alternate ? period : period / 2, i = Math.floor(t / step)
      return i < 0 || t > count * period ? 0 : (i % 2 ? -1 : 1) * 1.5 * Math.sin(Math.PI * (t / step - i)) ** 2
    }
    const hits = []
    // 実際のセンサーには、わずかな偏りと手ぶれが混じる。
    let seed = 1
    const shake = () => ((seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1) * 0.8
    for (let k = 0; k < (count + 1) * period * rate; k++) {
      const t = k / rate
      d.orient(upright(350))
      const hit = d.sample({ x: (speed(t + 0.002) - speed(t - 0.002)) / 0.004 + 0.4 + shake(), y: 0.4 + shake(), z: shake() }, 1000 + t * 1000)
      if (hit) hits.push(t)
    }
    for (let i = 0; i < count; i++) {
      const middle = (i + (alternate ? 0.5 : 0.25)) * period
      const off = Math.min(...hits.map(t => Math.abs(t - middle)))
      assert.ok(off < 0.13, `${period}秒 ${alternate ? "交互" : "片道"} ${i}本目 ${off} ${hits.slice(0, 5)}`)
    }
  }
})
