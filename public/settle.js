import * as T from './three.module.js'

// 姿勢の飛びを消す。目標が急に動いた分だけを「ずれ」として預かり、ばねで短い時間に返す。
// 目標がなめらかな間は何も遅らせないので、打点に合わせた動きはそのまま残る。
const e = 1e-9
const drop = (offset, speed, omega, dt) => {
  const decay = Math.exp(-omega * dt)
  // 臨界減衰。行き過ぎず、止まるときも速さが切れない。
  const push = speed.clone().addScaledVector(offset, omega)
  offset.addScaledVector(push, dt).multiplyScalar(decay)
  speed.addScaledVector(push, -omega * dt).multiplyScalar(decay)
}

/** 位置や角度の組をならす。limit は許す加速度、omega はずれを返す速さ。leap を超える飛びは、瞬間移動として扱う。 */
export function settle(leap = 2.6) {
  const last = new T.Vector3(), velocity = new T.Vector3(), offset = new T.Vector3(), speed = new T.Vector3(), jump = new T.Vector3()
  let live = false
  function step(value, dt, limit, omega) {
    if (!live || dt > 0.2) {
      last.copy(value)
      for (const v of [velocity, offset, speed]) v.set(0, 0, 0)
      live = true
      return value
    }
    if (dt < e) return value.add(offset)
    jump.copy(value).sub(last).addScaledVector(velocity, -dt)
    const size = jump.length(), allowed = limit * dt * dt
    if (size > leap) {
      live = false
      return step(value, dt, limit, omega)
    }
    jump.multiplyScalar(size > allowed ? 1 - allowed / size : 0)
    offset.sub(jump)
    velocity.copy(value).sub(last).sub(jump).divideScalar(dt)
    last.copy(value)
    drop(offset, speed, omega, dt)
    return value.add(offset)
  }
  step.reset = () => { live = false }
  return step
}

const axis = new T.Vector3()
function toTurn(q, out) {
  const sign = q.w < 0 ? -1 : 1, s = Math.hypot(q.x, q.y, q.z)
  return out.set(q.x, q.y, q.z).multiplyScalar(s < e ? 2 * sign : sign * 2 * Math.atan2(s, Math.abs(q.w)) / s)
}
function fromTurn(v, out) {
  const angle = v.length()
  return angle < e ? out.identity() : out.setFromAxisAngle(axis.copy(v).divideScalar(angle), angle)
}

/** settle の向き版。limit は角加速度。 */
export function settleTurn() {
  const last = new T.Quaternion(), clean = new T.Quaternion(), turn = new T.Quaternion(), back = new T.Quaternion()
  const velocity = new T.Vector3(), offset = new T.Vector3(), speed = new T.Vector3(), jump = new T.Vector3()
  let live = false
  function step(value, dt, limit, omega) {
    if (!live || dt > 0.2) {
      last.copy(value)
      for (const v of [velocity, offset, speed]) v.set(0, 0, 0)
      live = true
      return value
    }
    if (dt >= e) {
      // このまま回り続けたときの向きと比べ、超えた分をずれへ移す。
      fromTurn(jump.copy(velocity).multiplyScalar(dt), clean).multiply(last)
      toTurn(turn.copy(value).multiply(back.copy(clean).invert()), jump)
      const size = jump.length(), allowed = limit * dt * dt
      if (size > allowed) {
        fromTurn(jump.multiplyScalar(allowed / size), turn)
        clean.premultiply(turn)
      } else clean.copy(value)
      toTurn(fromTurn(offset, turn).multiply(clean).multiply(back.copy(value).invert()), offset)
      toTurn(turn.copy(clean).multiply(back.copy(last).invert()), velocity).divideScalar(dt)
      last.copy(value)
      drop(offset, speed, omega, dt)
    }
    return value.premultiply(fromTurn(offset, turn))
  }
  step.reset = () => { live = false }
  return step
}
