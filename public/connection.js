import { screenFeedback } from './input.js'
import { language, onLanguage } from './i18n.js'

export const countMatches = false

export function connectScreen(receive, offline) {
  const socket = new WebSocket('ws://' + location.host + '/ws')
  const buttons = document.querySelectorAll('#connections button')
  buttons.forEach((button, slot) => {
    button.onclick = () => socket.send('disconnect:' + slot)
  })
  // サーバーが覚えて、後からつながるスマホにも送る。
  const shareLanguage = () => {
    if (socket.readyState === WebSocket.OPEN) for (const slot of [0, 1]) socket.send(JSON.stringify({ slot, lang: language }))
  }
  socket.onopen = shareLanguage
  onLanguage(shareLanguage)
  socket.onmessage = e => {
    const msg = JSON.parse(e.data)
    if ('connected' in msg) buttons[msg.slot].hidden = !msg.connected
    receive(msg)
  }
  socket.onclose = () => {
    buttons.forEach(button => button.hidden = true)
    offline()
  }
  for (const id of ['#qr', '#link-qr']) document.querySelector(id).src = '/qr.svg'
  document.querySelectorAll('#pairing img').forEach((img, slot) => {
    img.src = slot ? '/qr2.svg' : '/qr.svg'
  })
  return feedback => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(feedback))
  }
}

export function connectPhone(key, connected, closed, receive) {
  if (!/^[a-f0-9]{48}$/.test(key)) return
  const socket = new WebSocket('wss://' + location.host + '/ws', key)
  socket.onopen = connected
  socket.onmessage = e => {
    const feedback = screenFeedback(e.data)
    if (feedback) receive(feedback)
    else socket.close(4002)
  }
  socket.onclose = e => {
    if (e.code === 4003) return closed('QRを読み直す', true)
    closed(e.code === 4001 ? '別端末が使用中・再接続' : '再接続')
  }
  return {
    get open() { return socket.readyState === WebSocket.OPEN },
    disconnect: () => socket.close(4003),
    send: data => socket.send(data),
  }
}

// LAN版のWebSocketは同じPCに接続したスマホ専用。
export const remoteMatch = null
