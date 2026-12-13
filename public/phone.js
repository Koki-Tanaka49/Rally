import { detector } from './motion.js'
const button = document.querySelector('#calibrate')
const restart = document.querySelector('#restart-match')
restart.onclick = () => {
  if (!restart.hidden && socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify({ restart: true }))
}
const key = location.hash.slice(1)
let socket, detect, timer, stance, sentAt, screenLock
async function keepScreenOn(session) {
  if (!navigator.wakeLock || document.hidden) return
  try {
    const lock = await navigator.wakeLock.request('screen')
    if (detect !== session || document.hidden) await lock.release()
    else screenLock = lock
  } catch (error) {
    console.warn('自動消灯を防止できませんでした', error)
  }
}
function stop(message) {
  restart.hidden = true
  clearTimeout(timer)
  detect = undefined
  screenLock?.release()
  screenLock = undefined
  window.removeEventListener('devicemotion', sample)
  window.removeEventListener('deviceorientation', orient)
  button.textContent = message
  button.disabled = false
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !detect) return
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ ready: false }))
  stop('構え直す')
})
function connect() {
  if (!/^[a-f0-9]{48}$/.test(key)) {
    button.textContent = 'QRを読み直す'
    return
  }
  button.disabled = true
  button.textContent = '接続中…'
  socket = new WebSocket('wss://' + location.host + '/ws', key)
  socket.onopen = () => {
    stop('構える')
    button.onclick = start
  }
  socket.onclose = (e) => {
    stop(e.code === 4001 ? '別端末が使用中・再接続' : '再接続')
    button.onclick = connect
  }
}
async function start() {
  const current = socket
  if (current.readyState !== WebSocket.OPEN || document.hidden) return
  stop('静止…')
  button.disabled = true
  current.send(JSON.stringify({ ready: false }))
  if (!window.DeviceMotionEvent || !window.DeviceOrientationEvent)
    return stop('センサー非対応です')
  const session = detector(() => current.send(JSON.stringify({ toss: true })))
  detect = session
  try {
    const permissions = Promise.all(
      [DeviceMotionEvent, DeviceOrientationEvent]
        .filter((sensor) => typeof sensor.requestPermission === 'function')
        .map((sensor) => sensor.requestPermission()),
    )
    // ユーザー操作が必要なセンサー許可を先に要求する。
    if (document.fullscreenEnabled && !document.fullscreenElement)
      document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        .catch(error => console.warn('全画面表示に切り替えられませんでした', error))
    const results = await permissions
    if (results.some((permission) => permission !== 'granted')) throw Error()
  } catch {
    if (detect === session) stop('動作を許可して再試行')
    return
  }
  if (detect !== session || current.readyState !== WebSocket.OPEN || document.hidden) return
  stance = undefined
  window.addEventListener('deviceorientation', orient)
  window.addEventListener('devicemotion', sample)
  timer = setTimeout(() => stop('立てて再試行'), 8000)
}
function orient(e) {
  if (socket.readyState !== WebSocket.OPEN) return
  const result = detect.orient(e)
  if (result === 'unsupported') {
    socket.send(JSON.stringify({ ready: false }))
    stop('向き未取得・再試行')
  } else if (result) {
    if (stance === result.stance && e.timeStamp - sentAt < 32) return
    stance = result.stance
    sentAt = e.timeStamp
    socket.send(JSON.stringify(result))
  }
}
function sample(e) {
  if (socket.readyState !== WebSocket.OPEN) return
  const result = detect.sample(e.acceleration, e.timeStamp, e.accelerationIncludingGravity)
  if (result === 'unsupported') {
    socket.send(JSON.stringify({ ready: false }))
    stop('加速度未取得・再試行')
  }
  if (result?.ready) {
    stance = result.stance
    sentAt = e.timeStamp
    clearTimeout(timer)
    button.textContent = '構え直す'
    button.disabled = false
    socket.send(JSON.stringify(result))
    restart.hidden = false
    keepScreenOn(detect)
  }
  if (result?.face) socket.send(JSON.stringify(result))
}
connect()
