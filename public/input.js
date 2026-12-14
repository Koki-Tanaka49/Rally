const encoder = new TextEncoder()

// 端末からは席番号を受け取らず、許可した項目だけをゲームへ渡す。
export function controllerInput(data, ready) {
  if (typeof data !== 'string' || data.length > 512 || encoder.encode(data).length > 512) return
  let msg
  try {
    msg = JSON.parse(data)
  } catch {
    return
  }
  if (msg?.ready === false) return { ready: false }
  if (!ready && msg?.ready !== true) return
  const { stance, pose } = msg ?? {}
  if ((stance === 'front' || stance === 'back') && Array.isArray(pose) &&
      pose.length === 4 && pose.every(Number.isFinite) && Math.abs(Math.hypot(...pose) - 1) < 1e-6)
    return { ready: true, stance, pose }
  if (!ready) return
  if (msg?.restart === true) return { restart: true }
  if (msg?.toss === true) return { toss: true }
  const { power, face, direction, aim, twist, brush, sideTilt, lift } = msg ?? {}
  if ((direction === 1 || direction === -1) && (face === 'front' || face === 'back') &&
      Number.isFinite(power) && power >= 0 && power <= 1 &&
      [aim, twist, brush].every(v => Number.isFinite(v) && Math.abs(v) <= 1) &&
      Number.isFinite(sideTilt) && Number.isFinite(lift) && Math.hypot(sideTilt, lift) <= 1 + 1e-6)
    return { power, face, direction, aim, twist, brush, sideTilt, lift }
}
