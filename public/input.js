const encoder = new TextEncoder()

const validPose = pose => Array.isArray(pose) && pose.length === 4 &&
  pose.every(Number.isFinite) && Math.abs(Math.hypot(...pose) - 1) < 1e-6

function parse(data) {
  if (typeof data !== 'string' || data.length > 512 || encoder.encode(data).length > 512) return
  try {
    return JSON.parse(data)
  } catch {
    return
  }
}

const validGear = gear => gear === undefined || ['slipper', 'pan', 'hand'].includes(gear)

export function screenFeedback(data) {
  const { slot, power, smash, left, gear, lang, mute, pointer, tick } = parse(data) ?? {}
  if (slot !== 0 && slot !== 1) return
  if (lang !== undefined) return lang === 'ja' || lang === 'en' ? { slot, lang } : undefined
  if (pointer !== undefined) return ['menu', 'result', 'off'].includes(pointer) ? { slot, pointer } : undefined
  if (tick !== undefined) return tick === true ? { slot, tick } : undefined
  if (!validGear(gear)) return
  if (left !== undefined) {
    if (typeof left === 'boolean' && power === undefined && smash === undefined) return { slot, left, ...(gear && { gear }) }
    return
  }
  if (Number.isFinite(power) && power >= 0 && power <= 1 &&
      typeof smash === 'boolean' && (mute === undefined || mute === true))
    return { slot, power, smash, ...(gear && { gear }), ...(mute && { mute }) }
}

// 端末からは席番号を受け取らず、許可した項目だけをゲームへ渡す。
export function controllerInput(data, ready) {
  const msg = parse(data)
  if (msg?.ready === false) return { ready: false }
  if (!ready && msg?.ready !== true) return
  const { stance, pose, left, gear } = msg ?? {}
  if (left !== undefined && typeof left !== 'boolean') return
  if ((stance === 'front' || stance === 'back') && validPose(pose) && validGear(gear))
    return { ready: true, stance, pose, ...(left && { left }), ...(gear && { gear }) }
  if (!ready) return
  if (msg?.changeGear === '' || (msg?.changeGear && validGear(msg.changeGear)))
    return { changeGear: msg.changeGear }
  if (msg?.restart === true) return { restart: true }
  if (['flip', 'dance', 'sleep', 'shrug'].includes(msg?.appeal)) return { appeal: msg.appeal }
  if (msg?.toss === true) return { toss: true }
  // メニューのポインター。押す・離すと、今の向きを画面の中央にする操作。
  if (typeof msg?.press === 'boolean') return { press: msg.press }
  if (msg?.center === true) return { center: true }
  const { strikePose, nearOnly } = msg ?? {}
  if (nearOnly !== undefined && nearOnly !== true) return
  if (strikePose !== undefined && !validPose(strikePose)) return
  const { power, face, direction, aim, twist, brush, sideTilt, lift } = msg ?? {}
  if ((direction === 1 || direction === -1) && (face === 'front' || face === 'back') &&
      Number.isFinite(power) && power >= 0 && power <= 1 &&
      [aim, twist, brush].every(v => Number.isFinite(v) && Math.abs(v) <= 1) &&
      Number.isFinite(sideTilt) && Number.isFinite(lift) && Math.hypot(sideTilt, lift) <= 1 + 1e-6)
    return { ...(nearOnly && { nearOnly }), ...(strikePose && { strikePose }), power, face, direction, aim, twist, brush, sideTilt, lift }
}
