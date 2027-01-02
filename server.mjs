import { controllerInput, screenFeedback } from './public/input.js'
import { named, logoFile } from './public/name.js'
import http from 'node:http'
import https from 'node:https'
import { networkInterfaces } from 'node:os'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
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
  png: 'image/png',
  webp: 'image/webp',
  bin: 'application/octet-stream',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  woff2: 'font/woff2',
}
const painted = existsSync('public/' + logoFile)
function pages(origin, files) {
  const routes = new Map(
    files.map((file) => [
      file.endsWith('.html') ? '/' : '/' + file,
      [
        types[file.split('.').at(-1)],
        seats.find(s => s.file === file)?.qr ??
          (file.endsWith('.html') ? named(readFileSync('public/' + file, 'utf8'), painted) :
            readFileSync((file.startsWith('three.') ? 'node_modules/three/build/' : 'public/') + file)),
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
    ...(painted ? [logoFile] : []),
    'index.html', 'name.js', 'share.jpg', 'favicon.svg', 'icon-192.png', 'apple-touch-icon.png',
    'ui.woff2', 'display.woff2', 'title.webp', 'versus.webp', 'rally.webp', 'rubber.webp', 'grip.webp', 'venue-grid.webp', 'venue-arena.webp',
    'nature.js', 'venue-forest.webp', 'venue-sea.webp', 'venue-sky.webp', 'venue-space.webp', 'venue-tokyo.webp',
    ...['far', 'mid', 'near', 'floor', 'shade', 'env', 'leaves'].map(part => `forest-${part}.webp`),
    ...['sea', 'sky'].flatMap(name => ['back', 'floor', 'shade', 'env'].map(part => `${name}-${part}.webp`)),
    ...['galaxy', 'ground', 'lights', 'floor', 'shade', 'env'].map(part => `space-${part}.webp`), 'space-stars.bin',
    ...['back', 'wide', 'floor', 'shade', 'env', 'screens', 'people'].map(part => `tokyo-${part}.webp`), 'tokyo-city.bin', 'tokyo.js',
    'win.mp3', 'lose.mp3', 'p1.mp3', 'p2.mp3',
    'cheer.mp3',
    'catalog.js', 'looks.js', 'confetti.js', 'emotes.js', 'poses.js', 'streamer.js', 'settle.js', 'skeleton.js', 'locker.js', 'trail.js',
    ...readdirSync('public/avatars').map(file => 'avatars/' + file),
    'stage.js', 'finale.js', 'practice.js', 'rhythm.js', 'songs.js', 'beat.js', 'lights.js', 'replay.js', 'gimmicks.js', 'mayhem.js', 'picture.js', 'models.js', 'models.bin',
    'stands.webp', 'stands-up.webp', 'stands-down.webp', 'surroundings.webp', 'light-court.webp', 'light-table.webp',
    'game.js',
    'safety.js', 'welcome.js', 'welcome.mp4', 'welcome.webp', 'i18n.js', 'english.js',
    'sound.js',
    'input.js',
    'duel.js', 'tournament.js',
    'menu.mp3', 'rally.mp3', 'beat.mp3', 'beat-hype.mp3',
    'contacts.wav',
    'equipment.js',
    'athlete.js',
    'physics.js',
    'style.css',
    'guide.js', 'guide-grip.webp', 'guide-toss.webp', 'guide-fore.webp', 'guide-back.webp',
    'connection.js',
    ...seats.map(s => s.file),
    'three.module.js',
    'three.core.js',
  ]),
)
const mobile = https.createServer(
  credentials(ip),
  pages(phone, [
    ...(painted ? [logoFile] : []),
    'phone.html', 'name.js', 'favicon.svg', 'icon-192.png', 'apple-touch-icon.png',
    'phone.js', 'i18n.js', 'english.js',
    'sound.js',
    'input.js',
    'contacts.wav',
    'motion.js',
    'style.css',
    'ui.woff2', 'display.woff2', 'rubber.webp', 'grip.webp',
    'guide.js', 'guide-grip.webp', 'guide-toss.webp', 'guide-fore.webp', 'guide-back.webp',
    'connection.js',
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
  broadcast(seat, { ready: false, connected: !!seat.controller })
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
        client.on('message', (data, binary) => {
          const message = !binary && data.toString()
          if (message === 'disconnect:0' || message === 'disconnect:1') {
            const slot = message === 'disconnect:0' ? 0 : 1
            return seats[slot].controller?.close(4003)
          }
          const feedback = message && screenFeedback(message)
          if (!feedback) return client.close(1008)
          const target = seats[feedback.slot]
          if (feedback.lang) {
            target.lang = feedback.lang
            return target.controller?.send(JSON.stringify(feedback))
          }
          if (target.stance) target.controller.send(JSON.stringify(feedback))
        })
        for (const { slot, stance, pose, controller } of seats)
          client.send(JSON.stringify({ slot, connected: !!controller, ready: !!stance, stance, pose }))
        client.on('close', () => screens.delete(client))
        return
      }
      seat.controller?.close(4001)
      seat.controller = client
      if (seat.lang) client.send(JSON.stringify({ slot: seat.slot, lang: seat.lang }))
      clearSeat(seat)
      client.on('close', () => {
        if (seat.controller !== client) return
        seat.controller = null
        clearSeat(seat)
      })
      client.on('message', (data, binary) => {
        if (seat.controller !== client) return
        const msg = !binary && controllerInput(data.toString(), seat.stance)
        if (!msg) return client.close(1008)
        if (msg.ready === false) return clearSeat(seat)
        if (msg.ready) {
          seat.stance = msg.stance
          seat.pose = msg.pose
        }
        broadcast(seat, msg)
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
