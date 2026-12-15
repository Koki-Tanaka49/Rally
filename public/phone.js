import { contactsReady, enableSound, hitBall, previewHit } from './sound.js'
import { connectPhone } from './connection.js'
import { detector } from './motion.js'
const button = document.querySelector('#calibrate')
const restart = document.querySelector('#restart-match')
restart.onclick = () => {
  if (!restart.hidden && socket.open)
    socket.send(JSON.stringify({ restart: true }))
}
const trySound = document.querySelector('#try-sound')
const tuning = document.querySelector('#tuning')
const status = tuning.querySelector('#sound-status')
const hint = status.textContent
let selected = tuning.querySelector('[aria-pressed="true"]')
trySound.onclick = () => tuning.showModal()
document.querySelector('#finish-tuning').onclick = () => tuning.close()
const samples = tuning.querySelectorAll('.tones button, #try-smash')
for (const sample of samples) {
  sample.onclick = async () => {
    for (const item of samples) item.disabled = true
    try {
      await Promise.all([enableSound(), contactsReady])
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
// Safariの実験用。スイッチの状態から実際の振動の有無は判定できない。
const useHaptic = document.querySelector('#use-haptic')
const hitIndicator = document.querySelector('#hit-indicator')
const testSwitch = document.querySelector('#test-switch')
const tryHaptic = document.querySelector('#try-haptic')
const hapticStatus = document.querySelector('#haptic-status')
const hapticHint = hapticStatus.textContent
let hapticTimer
function resetHapticTest() {
  clearTimeout(hapticTimer)
  tryHaptic.disabled = false
  hapticStatus.textContent = hapticHint
}
tuning.addEventListener('close', resetHapticTest)
tryHaptic.onclick = () => {
  tryHaptic.disabled = true
  hapticStatus.textContent = '画面から指を離して6秒お待ちください。'
  hapticTimer = setTimeout(() => {
    resetHapticTest()
    if (!tuning.open || document.hidden) return
    const before = testSwitch.checked
    testSwitch.labels[0].click()
    hapticStatus.textContent = testSwitch.checked !== before
      ? '自動で切り替わりました。振動を感じましたか？'
      : '自動で切り替わりませんでした。'
  }, 6000)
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
  hitIndicator.hidden = true
  trySound.hidden = !socket?.open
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
  if (!document.hidden) return
  resetHapticTest()
  if (!detect) return
  if (socket.open) socket.send(JSON.stringify({ ready: false }))
  stop('構え直す')
})
function onHit({ power, smash }) {
  if (restart.hidden || document.hidden) return
  hitBall(power, smash, Number(selected.value))
  if (useHaptic.checked) hitIndicator.click()
  else navigator.vibrate?.(15)
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches)
    document.body.animate([
      { boxShadow: 'inset 0 0 42px 8px #ffedb5' },
      { boxShadow: 'inset 0 0 0 0 transparent' },
    ], { duration: 150, easing: 'ease-out' })
}
function connect() {
  button.disabled = true
  button.textContent = '接続中…'
  socket = connectPhone(key, () => {
    stop('構える')
    button.onclick = start
  }, message => {
    stop(message)
    button.onclick = connect
  }, onHit)
  if (!socket) button.textContent = 'QRを読み直す'
}
async function start() {
  const current = socket
  if (!current.open || document.hidden) return
  enableSound()
  stop('静止…')
  button.disabled = true
  current.send(JSON.stringify({ ready: false }))
  if (!window.DeviceMotionEvent || !window.DeviceOrientationEvent)
    return stop('センサー非対応です')
  const session = detector(() => current.send(JSON.stringify({ toss: true })))
  trySound.hidden = true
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
  if (detect !== session || !current.open || document.hidden) return
  stance = undefined
  window.addEventListener('deviceorientation', orient)
  window.addEventListener('devicemotion', sample)
  timer = setTimeout(() => stop('立てて再試行'), 8000)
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
    hitIndicator.hidden = !useHaptic.checked
    keepScreenOn(detect)
  }
  if (result?.face) socket.send(JSON.stringify(result))
}
connect()
