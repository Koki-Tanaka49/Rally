import { hitFeedback } from './input.js'

export function connectScreen(receive, offline) {
  const socket = new WebSocket('ws://' + location.host + '/ws')
  socket.onmessage = e => receive(JSON.parse(e.data))
  socket.onclose = offline
  document.querySelector('#qr').src = '/qr.svg'
  document.querySelectorAll('#pairing img').forEach((img, slot) => {
    img.src = slot ? '/qr2.svg' : '/qr.svg'
  })
  return hit => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(hit))
  }
}

export function connectPhone(key, connected, closed, receive) {
  if (!/^[a-f0-9]{48}$/.test(key)) return
  const socket = new WebSocket('wss://' + location.host + '/ws', key)
  socket.onopen = connected
  socket.onmessage = e => {
    const hit = hitFeedback(e.data)
    if (hit) receive(hit)
    else socket.close(4002)
  }
  socket.onclose = e => closed(e.code === 4001 ? '別端末が使用中・再接続' : '再接続')
  return {
    get open() { return socket.readyState === WebSocket.OPEN },
    send: data => socket.send(data),
  }
}
