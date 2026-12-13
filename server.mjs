import http from 'node:http'
import https from 'node:https'
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { WebSocketServer } from 'ws'
import QRCode from 'qrcode'
import { credentials } from './tls.mjs'

const addresses = networkInterfaces()[process.env.WIFI_IFACE || 'en0'] ?? []
const ip = addresses.find(
  (a) =>
    a.family === 'IPv4' &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
)?.address
if (!ip)
  throw Error(
    'Wi-FiのプライベートIPv4が必要です。WIFI_IFACE を確認してください。',
  )
const phone = 'https://' + ip + ':8443'
const screen = 'http://127.0.0.1:4173'
// 操作する側はMacのQRで決める。端末のメッセージからは選べない。
const seats = await Promise.all(['qr.svg', 'qr2.svg'].map(async (file, slot) => {
  const token = randomBytes(24).toString('hex')
  const qr = await QRCode.toString(phone + '/#' + token, { type: 'svg', margin: 3 })
  return { file, slot, token, qr }
}))
const types = {
  html: 'text/html',
  json: 'application/json',
  jpg: 'image/jpeg',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
}
function pages(origin, files) {
  const routes = new Map(
    files.map((file) => [
      file.endsWith('.html') ? '/' : '/' + file,
      [
        types[file.split('.').at(-1)],
        seats.find(s => s.file === file)?.qr ??
          readFileSync((file.startsWith('three.') ? 'node_modules/three/build/' : 'public/') + file),
      ],
    ]),
  )
  return (req, res) => {
    const entry = routes.get(req.url)
    if (req.headers.host !== new URL(origin).host || !entry)
      return res.writeHead(404).end()
    res
      .writeHead(200, {
        'Content-Type': entry[0].startsWith('text/') ? entry[0] + '; charset=utf-8' : entry[0],
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      })
      .end(entry[1])
  }
}
const mac = http.createServer(
  pages(screen, [
    'index.html',
    'matchpoint.jpg',
    'cheer.mp3',
    'spectator.json',
    'arena.js',
    'game.js',
    'duel.js',
    'rally.mp3',
    'contacts.wav',
    'equipment.js',
    'athlete.js',
    'physics.js',
    'style.css',
    ...seats.map(s => s.file),
    'three.module.js',
    'three.core.js',
  ]),
)
const mobile = https.createServer(
  credentials(ip),
  pages(phone, [
    'phone.html',
    'phone.js',
    'motion.js',
    'style.css',
    'three.core.js',
  ]),
)
const sockets = new WebSocketServer({ noServer: true, maxPayload: 512 })
const screens = new Set()
function broadcast(seat, value) {
  const payload = JSON.stringify({ slot: seat.slot, ...value })
  for (const client of screens) client.send(payload)
}
function clearSeat(seat) {
  seat.stance = seat.pose = undefined
  broadcast(seat, { ready: false })
}
for (const [server, origin] of [
  [mac, screen],
  [mobile, phone],
]) {
  server.on('upgrade', (req, socket, head) => {
    const seat = seats.find(s => s.token === req.headers['sec-websocket-protocol'])
    if (
      req.headers.host !== new URL(origin).host ||
      req.headers.origin !== origin ||
      req.url !== '/ws' ||
      (server === mobile && !seat)
    )
      return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (client) => {
      client.on('error', (err) => console.warn(err.message))
      client.alive = true
      client.on('pong', () => (client.alive = true))
      if (server === mac) {
        screens.add(client)
        for (const { slot, stance, pose } of seats)
          client.send(JSON.stringify({ slot, ready: !!stance, stance, pose }))
        client.on('close', () => screens.delete(client))
        return
      }
      seat.controller?.close(4001)
      seat.controller = client
      clearSeat(seat)
      client.on('close', () => {
        if (seat.controller !== client) return
        seat.controller = null
        clearSeat(seat)
      })
      client.on('message', (data, binary) => {
        if (seat.controller !== client) return
        let msg
        try {
          msg = JSON.parse(data.toString())
        } catch {
          return client.close(1008)
        }
        if (binary) return client.close(1008)
        if (msg?.ready === false) {
          clearSeat(seat)
        } else if (
          (msg?.ready === true || seat.stance) &&
          (msg?.stance === 'front' || msg?.stance === 'back') &&
          Array.isArray(msg.pose) &&
          msg.pose.length === 4 &&
          msg.pose.every(Number.isFinite) &&
          Math.abs(Math.hypot(...msg.pose) - 1) < 1e-6
        ) {
          seat.stance = msg.stance
          seat.pose = msg.pose
          broadcast(seat, { ready: true, stance: seat.stance, pose: seat.pose })
        } else if (seat.stance && msg?.restart === true) {
          broadcast(seat, { restart: true })
        } else if (seat.stance && msg?.toss === true) {
          broadcast(seat, { toss: true })
        } else if (
          seat.stance &&
          (msg?.direction === 1 || msg?.direction === -1) &&
          (msg?.face === 'front' || msg?.face === 'back') &&
          Number.isFinite(msg.power) &&
          msg.power >= 0 &&
          msg.power <= 1 &&
          Number.isFinite(msg.aim) &&
          Math.abs(msg.aim) <= 1 &&
          Number.isFinite(msg.brush) &&
          Math.abs(msg.brush) <= 1 &&
          Number.isFinite(msg.twist) &&
          Math.abs(msg.twist) <= 1 &&
          Number.isFinite(msg.sideTilt) &&
          Number.isFinite(msg.lift) &&
          Math.hypot(msg.sideTilt, msg.lift) <= 1 + 1e-6
        ) {
          broadcast(seat, {
            power: msg.power,
            face: msg.face,
            direction: msg.direction,
            aim: msg.aim,
            twist: msg.twist,
            brush: msg.brush,
            sideTilt: msg.sideTilt,
            lift: msg.lift,
          })
        } else client.close(1008)
      })
    })
  })
}
setInterval(() => {
  for (const client of sockets.clients) {
    if (!client.alive) client.terminate()
    else {
      client.alive = false
      client.ping()
    }
  }
}, 10000)
mobile.listen(8443, ip, () =>
  mac.listen(4173, '127.0.0.1', () => console.log(screen, phone)),
)
