import { swingGuide } from './guide.js'
import { buttonClick, enableSound, hitBall, previewHit } from './sound.js'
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
const trySound = document.querySelector('#try-sound')
const tuning = document.querySelector('#tuning')
const status = tuning.querySelector('#sound-status')
const hint = status.textContent
let selected = tuning.querySelector('[aria-pressed="true"]')
trySound.onclick = () => tuning.showModal()
document.querySelector('#finish-tuning').onclick = () => tuning.close()
const samples = tuning.querySelectorAll('.tones button, #try-smash')
for (const control of document.querySelectorAll('button')) {
  if (![...samples].includes(control)) control.addEventListener('click', buttonClick)
}
for (const sample of samples) {
  sample.onclick = async () => {
    for (const item of samples) item.disabled = true
    try {
      await enableSound()
      if (!tuning.open || document.hidden) return
      const smash = sample.id === 'try-smash'
      const choice = smash ? selected : sample
      const source = previewHit(Number(choice.value), smash)
      if (!source) {
        status.textContent = '試聴できません。接続と音声の設定を確認してください。'
        return
      }
      status.textContent = hint
      selected.setAttribute('aria-pressed', 'false')
      selected = choice
      selected.setAttribute('aria-pressed', 'true')
      await new Promise(resolve => { source.onended = resolve })
    } finally {
      for (const item of samples) item.disabled = false
    }
  }
}
const hitIndicator = document.querySelector('#hit-indicator')
const hitSwitch = document.querySelector('#hit-switch')
const useSwitch = typeof navigator.vibrate !== 'function' && hitSwitch.switch
const hitCounts = document.querySelector('#hit-counts')
// 丸いボタンに収まるよう、「・」の位置で改行する。
function label(message) {
  button.textContent = message.replace('・', '\n')
  button.classList.toggle('short', message.length < 5)
}
let received, sounds, switchFailures
function showHitCounts() {
  hitCounts.textContent = `打球受信 ${received}・発音処理 ${sounds}` +
    (switchFailures ? `・切替失敗 ${switchFailures}` : '')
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
  openGuide.hidden = false
  guide.hidden = !['構える', '向きを合わせ直す', 'そのまま\n動かさずに…', '立てて再試行'].includes(message)
  picker.hidden = appeal.hidden = true
  resetDisconnect()
  hitIndicator.hidden = true
  trySound.hidden = !socket?.open
  clearTimeout(timer)
  detect = undefined
  screenLock?.release()
  screenLock = undefined
  window.removeEventListener('devicemotion', sample)
  window.removeEventListener('deviceorientation', orient)
  label(message)
  button.disabled = false
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !detect) return
  if (socket.open) socket.send(JSON.stringify({ ready: false }))
  stop('向きを合わせ直す')
})
let leftHanded
function onFeedback({ power, smash, left, gear }) {
  if (left !== undefined) {
    if (!detect || !stance) return
    const first = leftHanded === undefined
    picker.value = gear ?? ''
    leftHanded = left
    if (!first) return
    clearTimeout(timer)
    button.textContent = '向きを合わせ直す'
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
  if (appeal.hidden || document.hidden) return
  if (useSwitch) {
    // 毎回ONにするクリックを1回だけ送る。実際に振動するかはSafariによる。
    hitSwitch.checked = false
    hitIndicator.click()
    if (!hitSwitch.checked) switchFailures++
  } else if (navigator.vibrate?.(15) === false) console.warn('打球時の振動が拒否されました')
  const source = hitBall(power, smash, Number(selected.value), gear)
  if (useSwitch) {
    received++
    if (source) sounds++
    showHitCounts()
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
  disconnect.textContent = '接続を切る'
}
disconnect.onclick = () => {
  // 握り直した指が触れても試合が切れないよう、操作中は2回押したときだけ切断する。
  if (!appeal.hidden && !disarm) {
    disconnect.textContent = 'もう1回押して切断'
    disarm = setTimeout(resetDisconnect, 3000)
    return
  }
  disconnect.hidden = true
  stop('解除中…')
  button.disabled = true
  trySound.hidden = true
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
  button.textContent = '接続中…'
  socket = connectPhone(key, () => {
    disconnect.hidden = false
    stop('構える')
    button.onclick = start
  }, (message, released, retry) => {
    disconnect.hidden = true
    tuning.close()
    swingGuide.close()
    stop(message)
    button.disabled = !!released
    button.onclick = connect
    canResume = !!retry
    if (retry) resume()
  }, onFeedback, () => { button.textContent = 'PCで切り替えを\n許可してください' })
  if (!socket) button.textContent = 'QRを読み直す'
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
  trySound.hidden = true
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
    if (stance === result.stance && e.timeStamp - sentAt < 32) return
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
