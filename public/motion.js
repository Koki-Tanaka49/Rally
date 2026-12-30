import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

const fullPower = 16
const pullWindow = 120
const quiet = 2
const screenUp = 0.42 // 画面が水平から約65度まで傾いても上向きとする。
const twistDeadzone = 0.07
const gravity = 9.81
const hasAxes = v => v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
// 画面の外向きが端末の +Z。赤は画面と同じ向き、黒はその反対。
const rubberSign = (face) => face === 'front' ? 1 : -1

export function detector(onToss) {
  const attitude = new Quaternion()
  const relative = new Quaternion()
  const acceleration = new Vector3()
  const earthToDevice = new Quaternion()
  const estimated = new Vector3()
  const screenRight = new Vector3()
  const normal = new Vector3(0, 0, 1)
  // 打球直前の横向きの変化。持ち替えをひねりに含めない。
  const turns = []
  let turning = false, opening = false, settling = false
  let turnQuiet = 0, turnBrake = 0, depthOnly = false, confirmSwing
  let sentFace, sentAt, sentLift
  let lastPullAt = -Infinity
  let lastToss = -Infinity
  let liftSamples = 0, lastTossSample = -Infinity, lastLift = -Infinity
  let quietSince, still = 0, braking = 0, impulse = 0
  let peakTwist = 0, peakVertical = 0
  let lastUp = -Infinity, previousToward = 0, previousY = 0, previousTime = -Infinity
  let smallRise = false, smallPeak = 0, smallPeakAt = -Infinity
  let downStart = 0, driveStart = 0
  function measureTurn(time) {
    if (turning || settling || Math.abs(normal.z) < 0.2) return 0
    const x = rubberSign(face) * normal.x
    while (turns.length && time - turns[0].time > 150) turns.shift()
    // 画面の法線が赤。黒では反転し、面を開く動きと左右のひねりを分ける。
    turns.push({ time, x, yaw: Math.atan2(x, Math.abs(normal.z)) })
    const delta = x - turns.find(sample => time - sample.time <= 90).x
    return Math.sign(delta) * MathUtils.clamp((Math.abs(delta) - twistDeadzone) / 0.31, 0, 1)
  }
  const peakPose = new Quaternion()
  const pullPose = new Quaternion()
  const tilt = new Vector3()
  let calibrated = false,
    reference,
    count = 0,
    gravitySum = 0,
    accelerationSign = 1,
    noiseFloor = 0
  // 構え直しは画面を自分に向けるので、最初に球を受けるのは背面の黒。
  let face = 'back',
    strikeFace,
    pull,
    direction,
    forward,
    peak = 0,
    last = -Infinity

  function orient({ alpha, beta, gamma }) {
    if (![alpha, beta, gamma].every(Number.isFinite)) return 'unsupported'
    const rad = MathUtils.degToRad
    attitude.setFromEuler(new Euler(rad(beta), rad(gamma), rad(alpha), 'ZXY'))
    if (!calibrated) {
      if (!reference || reference.angleTo(attitude) > rad(5)) {
        reference = attitude.clone()
        count = 0
        noiseFloor = 0
      }
      return
    }
    // 初期姿勢では画面が自分側。右が +X、相手側が -Z。
    relative.multiplyQuaternions(reference, attitude).normalize()
    const previousX = normal.x, previousZ = normal.z
    normal.set(0, 0, 1).applyQuaternion(relative)
    const facing = Math.abs(normal.z)
    const change = Math.abs(normal.z - previousZ)
    // 黒い面を水平に構えたときは、わずかな傾きで表裏やひねりを変えない。
    const backUp = facing < 0.2 && normal.y < -Math.SQRT1_2
    const next = !backUp && normal.z < 0 ? 'front' : 'back'
    if (backUp) turns.length = 0
    // 真横を通過して、新しい面が相手に向かって開いていく区間を区別する。
    turning = (facing < 0.2 && !backUp) || (facing < 0.65 && change > 0.06)
    opening = facing >= 0.2 && (next !== face || facing > Math.abs(previousZ))
    if (turning || next !== face) {
      turns.length = 0
      lastPullAt = -Infinity
      smallRise = false
      smallPeak = 0
      driveStart = previousToward = previousY = downStart = 0
      settling ||= turning || facing < 0.95
      braking = impulse = 0
      if (still < 2) still = 0
      // まだ送っていない弱い引きだけ破棄し、本振りは開始面で確定させる。
      if (pull && peak > 0 && peak < fullPower / 2) {
        peak = 0
      }
      pull = undefined
    }
    if (facing >= 0.2 || backUp) face = next
    // 正面付近ではZがほとんど変化しない。横向きの変化も止まるまで持ち替えに含める。
    if (!turning && (Math.abs(normal.x) <= twistDeadzone || Math.hypot(normal.x - previousX, change) < 0.015))
      settling = false
    return { stance: face, pose: relative.toArray() }
  }
  function shot(time, hitFace, direction, strength, push, pose, twist, brush) {
    const data = shotData(hitFace, direction, strength, push, pose, twist, brush)
    sentFace = hitFace
    sentAt = time
    still = braking = impulse = turnQuiet = turnBrake = 0
    // カット自体は抑えず、上振り直後の反動で次の横振りが消えないようにする。
    sentLift = (brush === 1 && data.lift * rubberSign(hitFace) >= screenUp) ||
      (Math.abs(brush) >= 0.85 && time - lastToss < pullWindow)
    return data
  }
  function shotData(hitFace, direction, strength, push, pose, twist, brush) {
    tilt.set(0, 0, 1).applyQuaternion(pose)
    const sign = rubberSign(hitFace)
    return {
      power: Math.min(1, strength / fullPower), face: hitFace, direction,
      aim: push / Math.hypot(strength, push), twist, brush,
      strikePose: pose.toArray(), sideTilt: sign * tilt.x, lift: sign * tilt.y,
    }
  }
  // 横と下の合成加速度を強さに使い、下向きの割合を負の値で渡す。
  function stroke(time, hitFace, direction, lateral, vertical, push, pose, twist) {
    const strength = Math.hypot(lateral, vertical)
    const ratio = vertical / strength
    if (vertical >= 0) {
      const brush = ratio * MathUtils.smoothstep(ratio, 0.3, 0.6)
      return shot(time, hitFace, direction, lateral, push, pose, twist, brush)
    }
    // 斜め下でも切りやすくし、真横と真下の強さは保つ。
    // 45度で平方根の丸めによってカット境界の0.6を下回らないようにする。
    const down = vertical ** 2 / (lateral ** 2 + vertical ** 2)
    const slice = down + 0.4 * down * (1 - down)
    if (hitFace === face && turns.length && !turning && !settling) {
      const yaw = turns.at(-1).yaw
      const recent = yaw - turns.find(sample => time - sample.time <= 90).yaw
      // 引いてから逆にひねったときは、打つ直前の向きを優先する。
      const total = yaw - turns[0].yaw
      const delta = Math.abs(recent) > 0.035 && recent * total <= 0 ? recent : total
      // 小さな揺れを除き、約2〜9度のひねりで横回転を調整する。
      const cutTwist = Math.sign(delta) * MathUtils.clamp((Math.abs(delta) - 0.035) / 0.125, 0, 1)
      // 自分から見て上端が右なら両面とも右回転。倒したままでも効かせる。
      // 面が水平に近いときは端末の左右軸で回転を判別しない。
      const bank = rubberSign(face) * screenRight.set(1, 0, 0).applyQuaternion(pose).y
      const roll = Math.sign(bank) * MathUtils.clamp((Math.abs(bank) - 0.035) / 0.145, 0, 1)
      const weight = MathUtils.smoothstep(Math.abs(bank), 0.035, 0.085) *
        MathUtils.smoothstep(Math.abs(tilt.set(0, 0, 1).applyQuaternion(pose).z), 0.2, 0.5)
      const spin = MathUtils.lerp(cutTwist, roll, weight)
      twist = MathUtils.lerp(twist, spin, slice)
    }
    return shot(time, hitFace, direction, strength, push, pose, twist, -slice)
  }
  // 逆向きの制動で、先に検出した縦振りの向きを変えない。
  function verticalPeak(peak, value) {
    return peak * value >= 0 && Math.abs(value) > Math.abs(peak) ? value : peak
  }
  function read(a, time, includingGravity, left = false) {
    const linear = hasAxes(a)
    if (!linear && !hasAxes(includingGravity)) return 'unsupported'
    if (!reference) return
    if (!linear) {
      // 重力込みの値しか届かない場合、鉛直方向を端末座標に戻して重力を除く。
      estimated.set(0, 0, 1).applyQuaternion(earthToDevice.copy(attitude).invert())
      const sign = calibrated ? accelerationSign : (estimated.dot(includingGravity) < 0 ? -1 : 1)
      a = estimated.multiplyScalar(-sign * gravity).add(includingGravity)
    }
    acceleration.copy(a).applyQuaternion(relative).multiplyScalar(accelerationSign)
    const speed = Math.abs(acceleration.x)
    if (!calibrated) {
      if (acceleration.length() > 2) {
        count = 0
        noiseFloor = 0
        return
      }
      noiseFloor = Math.max(noiseFloor, speed * 3)
      // 静止中の重力を地球座標の鉛直軸で測る。端末を傾けて構えても符号は変わらない。
      if (!count) gravitySum = 0
      if (hasAxes(includingGravity)) {
        gravitySum += acceleration.copy(includingGravity).sub(a).applyQuaternion(attitude).z
      }
      if (++count === 30) {
        // 方位だけを合わせ、端末の傾きは残す。水平に寝かせると方位が決まらない。
        normal.set(0, 0, 1).applyQuaternion(attitude)
        if (Math.hypot(normal.x, normal.y) < 0.2) {
          count = 0
          return
        }
        const heading = Math.atan2(normal.x, -normal.y)
        reference.setFromEuler(new Euler(Math.PI / 2, 0, heading, 'ZXY')).invert()
        relative.multiplyQuaternions(reference, attitude).normalize()
        normal.set(0, 0, 1).applyQuaternion(relative)
        // iPhone等で重力が下向きに報告される場合、手の加速とセンサーの値は逆向き。
        accelerationSign = gravitySum / count < -gravity / 2 ? -1 : 1
        calibrated = true
        return { ready: true, stance: face, pose: relative.toArray() }
      }
      return
    }
    // 赤い面が天井を向くと表裏の境界になる。持ち替え判定より先に鉛直の動きを拾う。
    const y = acceleration.y
    const horizontal = Math.hypot(acceleration.x, acceleration.z)
    // カットの誤検出を防ぐ制動判定は、鉛直が主の持ち上げに限る。
    if (normal.y >= screenUp && y >= 2.3 && y > horizontal && time > lastLift) lastLift = time
    // 画面の向きにかかわらず、斜め上への振りもトスとして拾う。
    const lifting = y >= 2.3 && y > 0.5 * horizontal
    if (!lifting || time - lastTossSample > 50) liftSamples = 0
    if (lifting && time > lastTossSample) {
      lastTossSample = time
      if (++liftSamples === 2) {
        lastToss = time
        onToss?.()
      }
    }
    const hand = left ? -1 : 1
    const cross = -rubberSign(face) * hand
    const backhand = face === 'back' && acceleration.x * hand > 0
    const base = backhand ? 4 : 5
    const threshold = Math.max(base, noiseFloor)
    // 前後に強く動く持ち替えでは、小さな横揺れを軽打にしない。
    const lateral = Math.abs(a.x) >= Math.abs(a.z)
    const lightThreshold = Math.max(base * (lateral ? 0.74 : 0.78), noiseFloor)
    const plane = Math.hypot(a.x, a.y)
    const toward = cross * acceleration.x
    // 真横では端末の奥行きがゲーム内の左右になる。回転中から端末面内の静けさを数える。
    if (sentFace) {
      // 旧面での減速が横から端末の奥行き方向に移っても、ゲーム座標で追い続ける。
      const brakingSpeed = rubberSign(sentFace) * acceleration.x * hand
      if (brakingSpeed <= quiet) turnBrake = 0
      else if (face === sentFace && !settling) turnBrake = brakingSpeed
      else if (settling && plane < quiet && (turnBrake || time - sentAt < pullWindow))
        turnBrake = Math.max(turnBrake, brakingSpeed)

      if (settling && plane < quiet) turnQuiet++
      else if (face === sentFace || turnQuiet < 2) turnQuiet = 0
      if (face !== sentFace && turnQuiet >= 2 && time - sentAt >= pullWindow &&
          (!turnBrake || Math.abs(a.x) > turnBrake + quiet)) sentFace = undefined
    }

    // 回転中から続く奥行きの加速に小さな横揺れが乗っても、振り始めにしない。
    depthOnly = (turning || depthOnly) && settling && Math.abs(a.z) >= threshold && plane < threshold
    // 軽い横振りはピークの前後どちらかにも動きが必要。強い一振りは短くても拾う。
    const alongPeak = direction * acceleration.x
    if (confirmSwing === 'single' && (time <= last || time - last > 40 || (alongPeak < quiet && alongPeak > -threshold))) {
      peak = 0
      pull = undefined
      confirmSwing = undefined
    }
    // 持ち替え終盤は奥行きの加速も強い横振りに見える。面が開き続けたら今の標本から測り直す。
    if (confirmSwing && time - last <= 40) {
      const startX = tilt.set(0, 0, 1).applyQuaternion(peakPose).x
      // ピーク後も横振りが続いていれば、開ききる前でも拾う。
      const sustained = lateral && toward >= (peak < threshold ? lightThreshold : quiet) && toward <= peak
      if (settling && !sustained && Math.abs(startX) - Math.abs(normal.x) > 2 * twistDeadzone) {
        peak = 0
        confirmSwing = undefined
      }
      // 面を素早く向けた瞬間だけの横揺れを除く。逆向きの強い制動は振り抜きとして残す。
      if ((confirmSwing === 'rotation' || confirmSwing === 'single') && speed < lightThreshold &&
          Math.abs(normal.x - startX) > 2 * twistDeadzone) peak = 0
      if (!peak) pull = undefined
    }
    if (confirmSwing === 'tail') {
      if (face !== strikeFace || turning || settling || time - last > 40 ||
          toward < Math.max(quiet, peak * 2 / 3) || plane < quiet)
        peak = 0
    } else if (confirmSwing === 'drive') {
      // 軽い振りはすぐに勢いが落ちる細かな揺れと区別する。
      const minimum = peak < threshold ? base * (lateral ? 0.72 : 0.75) : quiet
      // 軽打の減衰と一瞬の揺れが紛らわしい場合だけ、もう1標本で確かめる。
      if (peak < threshold && toward >= quiet && toward < minimum && plane >= quiet &&
          !turning && !settling && face === strikeFace && time - last < 40) {
        // 通常の軽打が成立しなくても、手元での短い加減速は残す。
        if (smallRise && lateral && toward > Math.abs(y) && toward < peak) {
          smallPeak = peak
          smallPeakAt = time
        }
        confirmSwing = 'tail'
        return
      }
      if (face !== strikeFace || (turning && !opening) || time - last > 40 ||
          toward < minimum || plane < quiet || depthOnly)
        peak = 0
      else peakPose.copy(relative)
    }
    confirmSwing = undefined
    if (turning && !peak && !(opening && toward >= lightThreshold && Math.abs(a.x) >= lightThreshold)) return
    const twist = measureTurn(time)
    // 構え直しの一瞬の揺れを除き、画面座標の上向き加速を測る。
    const interval = Math.min(time - previousTime, 32)
    const continuous = time > previousTime && time - previousTime <= 40
    const rising = continuous && previousY >= 5 && y >= 5
    const rise = rising ? Math.max(previousY, y) : 0
    // 持ち上げを止める反動は除き、前に押しながらでも鉛直が主ならカットを優先。
    if (y >= 5) lastUp = time
    const falling = !turning && time - lastUp >= pullWindow && time - lastLift >= pullWindow && y < -0.25
    const fall = falling && previousY < 0 && continuous
      ? -Math.min(previousY, y) : 0
    const vertical = rise - fall
    const descending = falling && y <= -quiet && -y > speed
    const downSamples = falling && y <= -quiet && previousY <= -quiet && fall > 0 && Math.abs(acceleration.z) <= fall * 1.2
    // 右角の表・左角の裏では外へ伸ばす横成分を引きと誤認しやすい。
    // 振り下ろしが十分強ければ、横が先に加速していてもカットを優先する。
    // 軽い外向きのカットは横と下が一緒に強まる。一定の速さで引く準備とは区別する。
    const diagonalSpeed = Math.hypot(speed, fall)
    const diagonal = previousToward <= -quiet && toward < previousToward && y < previousY &&
      fall >= 4 && diagonalSpeed >= 6 && diagonalSpeed - Math.hypot(previousToward, previousY) >= quiet
    const outwardCut = toward < -quiet && (fall >= 6 || diagonal) && fall >= 0.75 * Math.max(speed, peak)
    const confirmedDown = downSamples && (descending || outwardCut)
    const pullingBack = Math.min(toward, previousToward) < -quiet
    const lateralPeak = Math.max(0, toward, previousToward)
    // 軽いカットは、すくいの準備と区別できる強まりが3標本にわたる場合だけ拾う。
    const buildingDown = downSamples && descending && y < previousY
    const lightCut = buildingDown && !pullingBack && fall >= 5 && downStart <= -quiet && downStart - y >= quiet
    downStart = buildingDown ? previousY : 0
    // ピークの前に同じ面で加速していれば、短く止めた軽打にも横振りの根拠がある。
    const sideways = !turning && !settling && lateral && toward > Math.abs(y)
    const buildingDrive = continuous && sideways && driveStart >= Math.max(base * 0.65, noiseFloor) && toward > driveStart
    // 通常の振りに届かない小さな山だけを拾う。減速の次に再加速すれば本振りを優先。
    const free = !sentFace && !peak && !pull && !turning && !settling &&
      time - lastPullAt >= pullWindow && time - lastLift >= pullWindow && time - lastUp >= pullWindow
    const small = free && continuous && sideways && toward >= Math.max(quiet, noiseFloor) && toward < threshold
    // 振り終わりの静止か、弱い逆向きの制動まで確認する。
    const touch = free && time > smallPeakAt && time - smallPeakAt <= 40 &&
      toward < quiet && toward > -lightThreshold && Math.abs(y) < quiet ? smallPeak : 0
    smallPeak = small && smallRise && toward < driveStart ? driveStart : 0
    if (smallPeak) smallPeakAt = time
    smallRise = small && driveStart >= quiet && toward >= Math.max(2.6, driveStart + 0.4)
    driveStart = sideways ? toward : 0
    const continued = continuous && previousToward * Math.sign(toward) >= quiet
    previousToward = toward
    previousY = y < 0 && !falling ? 0 : y
    previousTime = time
    if (!peak && toward <= -quiet) lastPullAt = time
    // 手元用の候補では送信済みの面を更新せず、次の本振りを通す。
    if (touch) return { ...shotData(face, cross, touch, 0, relative, twist, 0), nearOnly: true }
    const lightDrive = time - lastPullAt >= pullWindow && toward >= lightThreshold
    if (sentFace && !peak) {
      const sameFace = !pull && face === sentFace
      const drive = sameFace && toward >= threshold
      // 戻した手を止めるだけでも打つ方向に加速する。制動分を超えてから次の振りとする。
      if (sameFace && toward <= -threshold) braking++
      else if (braking < 2) braking = 0
      impulse = braking ? impulse + toward * interval : 0
      // 加速から減速への移り目も一瞬静かになる。同じ面で制動と区別しにくい
      // 動きだけは静けさが続いたか確認し、持ち替えや再加速はすぐ拾う。
      const separate = !sameFace || rise >= 7 || descending || (braking >= 2 ? toward <= -threshold : drive || lightDrive)
      const rested = still >= 2 && time - (separate ? last : quietSince) >= pullWindow
      // トスの制動中は横揺れを無視し、上下の加速が収まれば静止を挟まず横振りを通す。
      const afterLift = sentLift && time - sentAt >= pullWindow && speed >= threshold && Math.abs(y) < quiet
      if (rested || afterLift || (drive && braking >= 2 && impulse > 0)) {
        sentFace = pull = undefined
      } else {
        if (speed < quiet && Math.abs(y) < quiet) {
          if (!still) quietSince = time
          still++
        } else still = 0
        if (!pull) return
      }
    }
    // 横に軽く引いた直後の振り下ろしは、未送信の引きより優先する。
    if (pull && peak > 0 && confirmedDown && (outwardCut || (peak < fullPower / 2 && fall >= 6))) {
      peak = 0
      pull = undefined
    }
    if (peak > 0 || pull) {
      let along = direction * acceleration.x
      // 逆振りを送信した後も、静止するまで本振りへの切り返しを測る。
      if (pull) {
        const dt = Math.min(time - pull.time, 32)
        if (pull.time === last) pull.impulse = pull.initial * dt
        pull.time = time
        if (along >= 0) {
          pull.max = Math.max(pull.max, along)
          pull.impulse += along * dt
          pull.drive = pull.peak = pull.vertical = 0
        } else {
          pull.drive -= along * dt
          pull.vertical = verticalPeak(pull.vertical, vertical)
          if (speed > pull.peak) {
            pull.twist = twist
            pullPose.copy(relative)
            pull.peak = speed
            pull.forward = -acceleration.z
          }
        }
        const weak = peak > 0 && peak < fullPower / 2 && time - last <= pullWindow
        // 強く引いた後でも、引きより強い加速が続き、減速分を超えたら振り直し。
        const strongPull = !peak && pull.max >= fullPower / 2
        // 裏で強く引いた後は、右振りのピーク前後も連続した加速に含める。
        const driveThreshold = backhand && !peak
          ? (strongPull ? 6 : threshold)
          : fullPower / 2
        pull.samples = -along >= (weak ? threshold : driveThreshold) ? pull.samples + 1 : 0
        // 引き始めから120ms以内は、短い制動と区別できる連続した加速だけ拾う。
        const retry = !peak && (time - last >= pullWindow || (strongPull && pull.samples >= 3))
        const required = pull.impulse * (strongPull ? 1.35 : 2)
        if (
          (weak || retry) &&
          pull.samples >= 2 &&
          pull.peak > pull.max &&
          pull.drive > required
        ) {
          direction = -direction
          peakTwist = pull.twist
          peakVertical = pull.vertical
          peakPose.copy(pullPose)
          peak = pull.peak
          forward = pull.forward
          pull = undefined
          along = -along
          last = time
        }
      }
      if (!peak) return
      if (face === strikeFace && along > 0) peakVertical = verticalPeak(peakVertical, vertical)
      if (along > peak) {
        peakTwist = face === strikeFace ? twist : 0
        peakPose.copy(relative)
        peak = along
        forward = -acceleration.z
      }
      if (pull && peak < fullPower / 2 && time - last < pullWindow) return
      if (along >= peak && time - last < 50) return
      const hit = stroke(time, strikeFace, direction, peak, peakVertical, forward, peakPose, peakTwist)
      peak = 0
      return hit
    }
    if (descending || confirmedDown) {
      if (!confirmedDown) return
      if (!lightCut && !outwardCut && fall < (pullingBack ? 6 : 5.3) && lateralPeak < lightThreshold) return
      last = time
      return stroke(time, face, cross, lateralPeak, -fall, -acceleration.z, relative, twist)
    }
    // ほぼ縦にすくう時は、わずかな横揺れで面を取り違えない。
    if (rise >= 7 && speed < threshold && Math.abs(normal.z) >= 0.2) {
      last = time
      return shot(time, face, cross, rise, -acceleration.z, relative, twist, 1)
    }
    if (y >= 7 && speed < 6 && !rising) return
    // 面を返し終わる前は、端末の奥行きだけの加速も左右の動きに見える。
    // 画面に沿った動きがあれば、前へ押しながらの横振りもその場で拾う。
    // 引きを止めた反動を除き、正方向の軽い横振りも次の測定まで続いたら拾う。
    if ((speed >= threshold || lightDrive) && !depthOnly && !(settling && plane < quiet)) {
      if (turning || (speed < threshold && !buildingDrive)) confirmSwing = 'drive'
      else if (!vertical && !continued && speed < fullPower / 2) confirmSwing = 'single'
      else if (toward > 0 && ((settling && !lateral) || speed < fullPower / 2) && !vertical) confirmSwing = 'rotation'
      peakTwist = twist
      peakPose.copy(relative)
      strikeFace = face
      direction = Math.sign(acceleration.x)
      peakVertical = vertical
      pull =
        direction !== cross
          ? { time, initial: speed, max: speed, drive: 0, vertical: 0, samples: 0, peak: 0 }
          : undefined
      forward = -acceleration.z
      last = time
      peak = speed
    }
  }
  // リズムスマッシュ用。ふだんの判定は、振った後に手が静まるまで次を待つ。速い往復ではその静けさがないので、
  // 手の速さそのものを追い、向きが切り替わるたびに1振りと数える。戻す手も数えるが、拍から外れた振りは画面側が無視する。
  let tempo = false, tempoAt, armed = true, surge = 0, topPower = 0, topSpeed = 0, countedSpeed = 0, swungAt = -Infinity
  const drift = new Vector3(), velocity = new Vector3(), lastWay = new Vector3()
  function resetTempo() {
    drift.set(0, 0, 0)
    velocity.set(0, 0, 0)
    tempoAt = undefined
    armed = true
    surge = topPower = topSpeed = 0
    swungAt = -Infinity
  }
  function track(time) {
    const dt = Math.min(0.05, Math.max(0, time - (tempoAt ?? time)) / 1000)
    tempoAt = time
    // センサーのわずかな偏りも、足し続けると大きな速さに化ける。長い平均を引き、古い分は忘れていく。
    drift.lerp(acceleration, 1 - Math.exp(-dt / 3))
    velocity.addScaledVector(acceleration, dt).addScaledVector(drift, -dt).multiplyScalar(Math.exp(-dt / 0.7))
    const speed = velocity.length()
    if (!armed) {
      topSpeed = Math.max(topSpeed, speed)
      // 忘れた分の反動で小さく早く数えることがある。そのあと本当の振りで速さが伸びたら、もう一度数える。
      if (speed > 0.5 * topSpeed && speed < 1.35 * countedSpeed && velocity.dot(lastWay) > 0) return
      armed = true
      surge = topPower = 0
    }
    // 打点は手がいちばん速い瞬間に近い。加速が山を越えたところで数え、遅れも早すぎもしないようにする。
    const along = speed ? acceleration.dot(velocity) / speed : 0
    surge = Math.max(surge, along)
    topPower = Math.max(topPower, acceleration.length())
    if (speed < 0.42 || surge < 2 || along > 0.5 * surge || time - swungAt < 150) return
    armed = false
    topSpeed = countedSpeed = speed
    lastWay.copy(velocity)
    swungAt = time
    return shotData(face, Math.sign(velocity.x) || 1, Math.min(fullPower, topPower), Math.max(0, -acceleration.z), relative, 0, 0)
  }
  function sample(a, time, includingGravity, left) {
    const result = read(a, time, includingGravity, left)
    if (!tempo || !calibrated || !reference || result === 'unsupported' || result?.ready) return result
    return track(time)
  }
  return {
    orient, sample,
    /** 拍に合わせて速く振り続けるモードかどうか。 */
    set tempo(on) {
      tempo = on
      resetTempo()
    },
  }
}
