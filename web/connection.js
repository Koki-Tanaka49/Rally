import { pairingProof } from './proof.js'
import { Peer } from 'peerjs'
import QRCode from 'qrcode'
import { controllerInput, screenFeedback } from '../public/input.js'

export const countMatches = CLOUDFLARE

let relayExpiring = false
async function connectionOptions() {
  try {
    const response = await fetch('/api/turn', { method: 'POST', signal: AbortSignal.timeout(6000) })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const { iceServers, ttl } = await response.json()
    if (!Array.isArray(iceServers) || !iceServers.length || !Number.isFinite(ttl))
      throw new Error('Invalid TURN response')
    for (const hint of document.querySelectorAll('.wifi')) hint.textContent = 'スマホのカメラで読み取ってください'
    const reload = document.querySelector('#reload')
    if (reload) setTimeout(() => {
      relayExpiring = true
      reload.textContent = '中継期限が近いため再読込'
      reload.hidden = false
    }, (ttl - 300) * 1000)
    return { secure: true, config: { iceServers } }
  } catch (error) {
    console.warn('中継を利用できないため直接接続します', error.message)
    return { secure: true, config: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] } }
  }
}

const options = await connectionOptions()
const timeout = 15000

function watchLink(link) {
  link.on('error', () => link.close())
  link.on('iceStateChanged', state => {
    if (['disconnected', 'failed', 'closed'].includes(state)) link.close()
  })
}

const lifetime = 3 * 60 * 1000
function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2, '0')).join('')
}

export function connectScreen(receive, offline) {
  const peer = new Peer(crypto.randomUUID(), options)
  const seats = Array.from(document.querySelectorAll('#pairing img'), (image, slot) => ({
    slot, images: slot ? [image] : [image, document.querySelector('#qr')],
  }))
  const buttons = document.querySelectorAll('#connections button')
  function release(seat) {
    buttons[seat.slot].hidden = true
    seat.link = undefined
    seat.ready = false
    seat.resumeUntil = Date.now() + lifetime
    invite(seat)
    receive({ slot: seat.slot, ready: false })
  }
  function disconnect(seat) {
    const link = seat.link
    if (!link) return
    seat.resume = undefined
    release(seat)
    link.send('disconnect')
    // スマホが通知を受けて閉じる。応答しない端末も席を占有させない。
    const timer = setTimeout(() => link.close(), timeout)
    link.on('close', () => clearTimeout(timer))
  }
  seats.forEach(seat => {
    buttons[seat.slot].onclick = () => disconnect(seat)
  })
  async function invite(seat) {
    clearTimeout(seat.timer)
    if (seat.disabled || peer.disconnected || seat.link) return
    const key = secret()
    seat.key = key
    seat.expires = Date.now() + lifetime
    const url = new URL('/phone.html', location.origin)
    url.hash = new URLSearchParams({ id: peer.id, key })
    try {
      const src = await QRCode.toDataURL(url.href, { margin: 3, scale: 6 })
      if (seat.key !== key || peer.disconnected) return
      for (const img of seat.images) img.src = src
      seat.timer = setTimeout(() => invite(seat), lifetime)
    } catch {
      peer.destroy()
    }
  }
  document.body.classList.add('offline')
  function reconnect() {
    if (!peer.destroyed && peer.disconnected) peer.reconnect()
  }
  window.addEventListener('online', reconnect)
  let registered = false
  peer.on('open', () => {
    registered = true
    seats.forEach(invite)
    document.body.classList.remove('offline')
    document.querySelector('#reload').hidden = !relayExpiring
  })
  peer.on('close', offline)
  peer.on('disconnected', () => {
    // 仲介だけが切れた場合、プレイ中の直接通信を維持する。
    document.body.classList.add('offline')
    document.querySelector('#reload').hidden = false
    if (registered) {
      registered = false
      queueMicrotask(reconnect)
    }
  })
  peer.on('connection', link => {
    if (link.serialization !== 'raw' || !link.reliable) return link.close()
    watchLink(link)
    let seat, challenge, checking = false
    link.on('open', () => {
      challenge = secret()
      link.send(challenge)
    })
    const timer = setTimeout(() => link.close(), timeout)
    link.on('close', () => {
      clearTimeout(timer)
      if (seat?.link !== link) return
      release(seat)
    })
    async function authenticate(data) {
      for (const candidate of seats) {
        if (candidate.disabled || candidate.link) continue
        for (const [field, expiry] of [['key', 'expires'], ['resume', 'resumeUntil']]) {
          const key = candidate[field]
          if (!key || Date.now() >= candidate[expiry]) continue
          const proof = await pairingProof(key, link.peer, challenge)
          if (!await proof.verify('phone', data)) continue
          const reply = await proof.sign('pc')
          const resume = await proof.sign('resume')
          // 検証中の別端末の接続、QR更新、通信断を反映してから席を確定。
          if (!link.open || candidate.link || candidate[field] !== key ||
              Date.now() >= candidate[expiry]) break
          seat = candidate
          clearTimeout(timer)
          clearTimeout(seat.timer)
          seat.key = undefined
          seat.resume = resume
          seat.link = link
          buttons[seat.slot].hidden = false
          seat.ready = false
          for (const img of seat.images) img.removeAttribute('src')
          receive({ slot: seat.slot, ready: false })
          link.send(reply)
          return
        }
      }
      link.close()
    }
    link.on('data', data => {
      if (!seat) {
        if (checking || !challenge || typeof data !== 'string' || data.length !== 44) return link.close()
        checking = true
        authenticate(data).catch(() => link.close())
        return
      }
      if (seat.link !== link) return
      if (data === 'disconnect') return disconnect(seat)
      const msg = controllerInput(data, seat.ready)
      if (!msg) return link.close()
      if (msg.ready !== undefined) seat.ready = msg.ready
      receive({ slot: seat.slot, ...msg })
    })
  })
  function sendFeedback(feedback) {
    const seat = seats[feedback.slot]
    if (seat.ready && seat.link?.open) seat.link.send(JSON.stringify(feedback))
  }
  sendFeedback.singleSeat = enabled => {
    const seat = seats[1]
    seat.disabled = enabled
    if (!enabled) return invite(seat)
    disconnect(seat)
    clearTimeout(seat.timer)
    seat.key = seat.resume = undefined
    seat.images[0].removeAttribute('src')
  }
  return sendFeedback
}

// 再接続用の鍵はこのページを閉じるまでメモリにだけ保持する。
let resumeKey
export function connectPhone(fragment, connected, closed, receive) {
  const params = new URLSearchParams(fragment)
  const id = params.get('id'), key = params.get('key')
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{48}$/.test(key)) return
  history.replaceState(null, '', location.pathname)
  const phoneId = crypto.randomUUID()
  const peer = new Peer(phoneId, options)
  let link, open = false, ended = false
  let timer = setTimeout(() => finish('通信を確認・再接続'), timeout)
  function finish(message) {
    if (ended) return
    const released = open && !resumeKey
    ended = true
    open = false
    clearTimeout(timer)
    peer.destroy()
    closed(released ? 'QRを読み直す' : message, released)
  }
  peer.on('error', () => {
    if (!open) finish('QRと通信を確認・再接続')
  })
  peer.on('close', () => finish('再接続'))
  peer.on('connection', other => other.close())
  peer.on('open', () => {
    link = peer.connect(id, { reliable: true, serialization: 'raw' })
    watchLink(link)
    link.on('close', () => finish(open ? '再接続' : '最新のQRを確認・再接続'))
    let proof, checking = false
    async function authenticate(message) {
      if (!proof) {
        if (typeof message !== 'string' || !/^[a-f0-9]{48}$/.test(message)) return finish('QRを読み直す')
        proof = await pairingProof(resumeKey ?? key, phoneId, message)
        const reply = await proof.sign('phone')
        if (!ended) link.send(reply)
        return
      }
      if (!await proof.verify('pc', message)) return finish('QRを読み直す')
      const next = await proof.sign('resume')
      if (ended) return
      resumeKey = next
      clearTimeout(timer)
      open = true
      connected()
    }
    link.on('data', async message => {
      if (ended) return
      if (open) {
        if (message === 'disconnect') {
          resumeKey = undefined
          return finish()
        }
        const feedback = screenFeedback(message)
        if (!feedback) return finish('QRを読み直す')
        return receive(feedback)
      }
      if (checking) return finish('QRを読み直す')
      checking = true
      try {
        await authenticate(message)
      } catch {
        finish('接続失敗・再接続')
      } finally {
        checking = false
      }
    })
  })
  return {
    get open() { return open },
    disconnect() {
      resumeKey = undefined
      timer = setTimeout(() => finish(), timeout)
      link.send('disconnect')
    },
    send: data => link.send(data),
  }
}

// スマホ用の鍵・接続とは独立した、1試合用のPC間通信。
export function remoteMatch(fragment, available, joined, receive, lost) {
  const maxLag = 100
  const guest = !!fragment
  const params = new URLSearchParams(fragment)
  const host = params.get('match')
  let key = guest ? params.get('key') : secret()
  const peer = new Peer(crypto.randomUUID(), options)
  let active, deadline, ended = false
  let probe, sentAt, rtt
  const ping = document.querySelector('#ping')
  function measure() {
    if (!active?.open || sentAt !== undefined) return
    sentAt = performance.now()
    active.send('ping')
  }
  const timer = setTimeout(fail, timeout)

  function close() {
    ended = true
    clearTimeout(timer)
    clearTimeout(deadline)
    clearInterval(probe)
    ping.hidden = true
    peer.destroy()
  }
  function fail() {
    if (ended) return
    close()
    lost()
  }
  peer.on('error', () => { if (!active) fail() })
  peer.on('disconnected', () => { if (!active) fail() })
  peer.on('close', fail)
  peer.on('open', () => {
    if (guest) {
      if (!/^[a-f0-9-]{36}$/.test(host) || !/^[a-f0-9]{48}$/.test(key)) return fail()
      attach(peer.connect(host, { reliable: true, serialization: 'raw' }))
    } else {
      clearTimeout(timer)
      available()
    }
  })
  peer.on('connection', link => {
    if (guest || active || !deadline || link.serialization !== 'raw' || !link.reliable) return link.close()
    attach(link)
  })

  function attach(link) {
    watchLink(link)
    const expires = setTimeout(() => link.close(), timeout)
    link.on('close', () => {
      clearTimeout(expires)
      if (guest || active === link) fail()
    })
    const challenge = secret()
    let proof, checking
    link.on('open', () => { if (!guest) link.send(challenge) })
    async function authenticate(data) {
      if (guest && !proof) {
        if (!/^[a-f0-9]{48}$/.test(data)) return link.close()
        proof = await pairingProof(key, peer.id, data)
        return link.send(await proof.sign('guest'))
      }
      if (!guest) proof = await pairingProof(key, link.peer, challenge)
      if (!await proof.verify(guest ? 'host' : 'guest', data)) return link.close()
      const reply = guest ? null : await proof.sign('host')
      if (ended || active || !link.open) return link.close()
      active = link
      clearTimeout(expires)
      clearTimeout(timer)
      clearTimeout(deadline)
      key = undefined
      if (!guest) link.send(reply)
      joined()
      measure()
      probe = setInterval(measure, 2000)
    }

    const ready = [false, false]
    link.on('data', async data => {
      if (ended) return
      if (typeof data !== 'string' || data.length > 1024) return link.close()
      // ホストの署名直後に届く構えは、署名検証の完了後に受信順で処理する。
      if (guest && checking) await checking
      if (ended || !link.open) return
      if (link !== active) {
        if (checking || active) return link.close()
        checking = authenticate(data).catch(() => link.close())
        await checking
        checking = undefined
        return
      }
      if (data === 'ping') return link.send('pong')
      if (data === 'pong') {
        if (sentAt === undefined) return
        const sample = performance.now() - sentAt
        sentAt = undefined
        rtt = rtt === undefined ? sample : 0.75 * rtt + 0.25 * sample
        ping.textContent = 'Ping ' + Math.round(rtt) + ' ms'
        ping.hidden = false
        return
      }
      // ゲストからは操作だけを受け取り、席と時刻はホストが決める。
      let slot = 1, now, lag, input = data
      if (guest) {
        let event
        try { event = JSON.parse(data) } catch { return fail() }
        if (!Number.isFinite(event?.now) || event.now < 0) return fail()
        now = event.now
        lag = event.lag
        if (lag !== undefined && (!Number.isFinite(lag) || lag < 0 || lag > maxLag)) return fail()
        if (!event.msg) return receive(undefined, now)
        slot = event.msg.slot
        if (slot !== 0 && slot !== 1) return fail()
        input = JSON.stringify(event.msg)
      }
      const msg = controllerInput(input, true)
      if (!msg) return fail()
      if (msg.ready !== undefined) ready[slot] = msg.ready
      else if (!ready[slot]) return
      receive({ slot, ...msg }, now, lag)
    })
  }
  return {
    close,
    invite() {
      if (!deadline) deadline = setTimeout(fail, lifetime)
      const url = new URL('/', location.origin)
      url.hash = new URLSearchParams({ match: peer.id, key })
      return url.href
    },
    get delay() { return Math.min(maxLag, (rtt ?? 0) / 2) },
    send(msg, now, lag) {
      if (!active?.open) return
      if (active.dataChannel.bufferedAmount > 65536) return fail()
      active.send(JSON.stringify(guest ? msg : { now, msg, lag }))
    },
  }
}
