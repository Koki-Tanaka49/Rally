const encoder = new TextEncoder()

// 接続ごとの乱数と実際のスマホIDに結び付け、鍵そのものは送信しない。
export async function pairingProof(secret, phoneId, challenge) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  const payload = role => encoder.encode([role, phoneId, challenge].join('|'))
  return {
    async sign(role) {
      const bytes = await crypto.subtle.sign('HMAC', key, payload(role))
      return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    },
    async verify(role, proof) {
      if (typeof proof !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(proof)) return false
      const bytes = Uint8Array.from(atob(proof), c => c.charCodeAt(0))
      return crypto.subtle.verify('HMAC', key, bytes, payload(role))
    },
  }
}

// 署名を確認した鍵で、現在の席に入れるかを判定する。
export function phoneAccess(seat, key, browser) {
  if (seat.disabled || !key) return
  const now = Date.now()
  if (!seat.link && key === seat.key && now < seat.expires) return 'new'
  const session = seat.session
  if (!session || now >= session.until) return
  if (key === session.resume) return 'resume'
  if (key !== session.key) return
  if (browser === session.browser) return 'transfer'
  if (seat.link && now < session.expires) return 'confirm'
}
