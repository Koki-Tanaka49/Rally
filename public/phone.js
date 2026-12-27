import { swingGuide } from './guide.js'
import { t, say, setLanguage, onLanguage } from './i18n.js'
import { buttonClick, enableSound, hitBall } from './sound.js'
import { connectPhone } from './connection.js'
import { detector } from './motion.js'
const button = document.querySelector('#calibrate')
const guide = document.querySelector('#grip-guide')
const openGuide = document.querySelector('#open-guide')
const picker = document.querySelector('#phone-gear')
picker.onchange = () => {
  if (!picker.hidden && socket.open) socket.send(JSON.stringify({ changeGear: picker.value }))
}
const appeal = document.querySelector('#appeal')
for (const action of appeal.querySelectorAll('button')) {
  action.onclick = () => {
    if (!appeal.hidden && socket.open) socket.send(JSON.stringify({ appeal: action.value }))
  }
}
for (const control of document.querySelectorAll('button')) control.addEventListener('click', buttonClick)
const controls = document.querySelector('.controls')
const select = document.querySelector('#select')
const center = document.querySelector('#center')
const send = message => { if (socket.open) socket.send(JSON.stringify(message)) }
// PCでメニューが出ている間だけ、ラケットの操作をポインターの操作に入れ替える。
let pointer = 'off', settle
function showPointer(next) {
  if (next === pointer) return
  const racket = next === 'off'
  pointer = next
  if (racket) press(false)
  document.querySelector('#aim-guide').hidden = select.hidden = center.hidden = racket
  button.hidden = !racket
  appeal.hidden = next === 'menu'
  // 決定に続けて触れた指が、入れ替わったボタンを押さないようにする。
  controls.inert = true
  clearTimeout(settle)
  settle = setTimeout(() => { controls.inert = false }, racket ? 700 : 250)
}
let pressed = false
function press(down) {
  if (down === pressed) return
  pressed = down
  select.classList.toggle('down', down)
  send({ press: down })
}
select.onpointerdown = event => {
  select.setPointerCapture(event.pointerId)
  navigator.vibrate?.(12)
  press(true)
}
select.onpointerup = select.onpointercancel = select.onlostpointercapture = () => press(false)
select.onclick = event => {
  // 読み上げ機能やキーボードからは、押した合図だけが届く。
  if (event.detail) return
  press(true)
  press(false)
}
center.onclick = () => send({ center: true })
const hitIndicator = document.querySelector('#hit-indicator')
const hitSwitch = document.querySelector('#hit-switch')
const useSwitch = typeof navigator.vibrate !== 'function' && hitSwitch.switch
const hitCounts = document.querySelector('#hit-counts')
// 丸いボタンに収まるよう、「・」の位置で改行する。
function show(message) {
  const line = message.replace('・', '\n')
  say(button, line)
  button.classList.toggle('short', t(line).length < 6)
}
onLanguage(() => button.classList.toggle('short', button.textContent.length < 6))
let received, sounds, switchFailures
function showHitCounts(mute) {
  if (mute && !switchFailures) say(hitCounts, '打球受信 {0}', received)
  else if (switchFailures) say(hitCounts, '打球受信 {0}・発音処理 {1}・切替失敗 {2}', received, sounds, switchFailures)
  else say(hitCounts, '打球受信 {0}・発音処理 {1}', received, sounds)
}
const key = location.hash.slice(1)
// カメラが同じタブを再利用した場合も、新しいQRで接続を開始する。
window.addEventListener('hashchange', () => {
  if (location.hash) location.reload()
})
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
  showPointer('off')
  controls.inert = false
  openGuide.hidden = false
  guide.hidden = !['構える', '向きを合わせ直す', 'そのまま\n動かさずに…', '立てて再試行'].includes(message)
  picker.hidden = appeal.hidden = true
  resetDisconnect()
  hitIndicator.hidden = true
  clearTimeout(timer)
  detect = undefined
  screenLock?.release()
  screenLock = undefined
  window.removeEventListener('devicemotion', sample)
  window.removeEventListener('deviceorientation', orient)
  show(message)
  button.disabled = false
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !detect) return
  if (socket.open) socket.send(JSON.stringify({ ready: false }))
  stop('向きを合わせ直す')
})
let leftHanded
// 振動APIがない場合は、毎回ONにするクリックを1回だけ送る。実際に振動するかはSafariによる。
function flick() {
  hitSwitch.checked = false
  hitIndicator.click()
}
function onFeedback({ power, smash, left, gear, lang, mute, pointer: next, tick }) {
  if (lang) return setLanguage(lang)
  if (next) {
    if (detect && leftHanded !== undefined) showPointer(next)
    return
  }
  if (tick) {
    if (pointer === 'off' || document.hidden) return
    if (useSwitch) flick()
    else navigator.vibrate?.(6)
    return
  }
  if (left !== undefined) {
    if (!detect || !stance) return
    const first = leftHanded === undefined
    picker.value = gear ?? ''
    leftHanded = left
    if (!first) return
    clearTimeout(timer)
    show('向きを合わせ直す')
    button.disabled = false
    guide.hidden = true
    picker.hidden = appeal.hidden = false
    if (useSwitch) {
      received = sounds = switchFailures = 0
      showHitCounts()
      hitIndicator.hidden = false
    }
    keepScreenOn(detect)
    return
  }
  if (leftHanded === undefined || !detect || document.hidden) return
  if (useSwitch) {
    flick()
    if (!hitSwitch.checked) switchFailures++
  } else if (navigator.vibrate?.(15) === false) console.warn('打球時の振動が拒否されました')
  // PCの画面側で鳴らす設定では、スマホは振動と光だけにする。
  const source = !mute && hitBall(power, smash, gear, true)
  if (useSwitch) {
    received++
    if (source) sounds++
    showHitCounts(mute)
  }
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches)
    document.body.animate([
      { boxShadow: 'inset 0 0 70px 16px #ffe2b4' },
      { boxShadow: 'inset 0 0 0 0 transparent' },
    ], { duration: 150, easing: 'ease-out' })
}
const disconnect = document.querySelector('#disconnect')
let disarm
function resetDisconnect() {
  clearTimeout(disarm)
  disarm = undefined
  say(disconnect, '接続を切る')
}
disconnect.onclick = () => {
  // 握り直した指が触れても試合が切れないよう、操作中は2回押したときだけ切断する。
  if (detect && leftHanded !== undefined && !disarm) {
    say(disconnect, 'もう1回押して切断')
    disarm = setTimeout(resetDisconnect, 3000)
    return
  }
  disconnect.hidden = true
  stop('解除中…')
  button.disabled = true
  socket.disconnect()
}
let canResume = false
function resume() {
  if (canResume && !document.hidden && navigator.onLine) connect()
}
window.addEventListener('online', resume)
document.addEventListener('visibilitychange', resume)
function connect() {
  canResume = false
  button.disabled = true
  show('接続中…')
  socket = connectPhone(key, () => {
    disconnect.hidden = false
    stop('構える')
    button.onclick = start
  }, (message, released, retry) => {
    disconnect.hidden = true
    swingGuide.close()
    stop(message)
    button.disabled = !!released
    button.onclick = connect
    canResume = !!retry
    if (retry) resume()
  }, onFeedback, () => show('PCで切り替えを\n許可してください'))
  if (!socket) show('QRを読み直す')
}
async function start() {
  const current = socket
  if (!current.open || document.hidden) return
  enableSound()
  stop('そのまま\n動かさずに…')
  stance = leftHanded = undefined
  button.disabled = true
  current.send(JSON.stringify({ ready: false }))
  if (!window.DeviceMotionEvent || !window.DeviceOrientationEvent)
    return stop('センサー非対応です')
  const session = detector(() => current.send(JSON.stringify({ toss: true })))
  openGuide.hidden = true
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
    if (detect === session) stop('動作を許可して\n再試行')
    return
  }
  if (detect !== session || !current.open || document.hidden) return
  window.addEventListener('deviceorientation', orient)
  window.addEventListener('devicemotion', sample)
  timer = setTimeout(() => {
    if (stance && current.open) current.send(JSON.stringify({ ready: false }))
    stop(stance ? '通信を確認・再試行' : '立てて再試行')
  }, 8000)
}
function orient(e) {
  if (!socket.open) return
  const result = detect.orient(e)
  if (result === 'unsupported') {
    socket.send(JSON.stringify({ ready: false }))
    stop('向き未取得・再試行')
  } else if (result) {
    if (stance === result.stance && e.timeStamp - sentAt < (pointer === 'off' ? 32 : 14)) return
    stance = result.stance
    sentAt = e.timeStamp
    socket.send(JSON.stringify(result))
  }
}
function sample(e) {
  if (!socket.open) return
  // 構えを送ってから利き手が届くまでは、逆の手でスイングを判定しない。
  if (stance && leftHanded === undefined) return
  const result = detect.sample(e.acceleration, e.timeStamp, e.accelerationIncludingGravity, leftHanded)
  if (result === 'unsupported') {
    socket.send(JSON.stringify({ ready: false }))
    stop('加速度未取得・再試行')
  }
  if (result?.ready) {
    stance = result.stance
    sentAt = e.timeStamp
    socket.send(JSON.stringify(result))
  }
  if (result?.face) socket.send(JSON.stringify(result))
}
connect()
