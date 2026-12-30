export const sound = new AudioContext()
const clipLength = 0.2
const strongHitPower = 0.9
const smashOffset = 8 * clipLength
const smashLength = 0.42
let contacts
export async function loadSound(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return sound.decodeAudioData(await response.arrayBuffer())
}
async function loadContacts() {
  const buffer = await loadSound('/contacts.wav')
  // 音声出力の周波数に変換する際の丸めで、末尾の無音が1サンプルずれることがある。
  if (Math.abs(buffer.length - Math.round((smashOffset + smashLength) * buffer.sampleRate)) > 1)
    throw new Error('打音のデータ長が正しくありません')
  contacts = buffer
}
let contactsReady
function prepareContacts() {
  return contactsReady ??= loadContacts().catch(error => {
    contactsReady = undefined
    console.warn('効果音を読み込めません', error)
  })
}
prepareContacts()

function contactSound(first, count = 3) {
  let next = 0
  return (rate = 1, volume = 1, when = sound.currentTime) => {
    // 接触した瞬間だけ発音し、再生許可や読み込みを待った音は後から流さない。
    if (!contacts || sound.state !== 'running') return
    const source = sound.createBufferSource()
    source.buffer = contacts
    source.playbackRate.value = rate
    const gain = sound.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(sound.destination)
    source.start(when, (first + next) * clipLength, clipLength)
    next = (next + 1) % count
    return source
  }
}
const strongHit = contactSound(6, 1)
export const rubberHit = contactSound(0)
export const tableHit = contactSound(3)

/** 打球音を鳴らす。スマホで打った球には、どちらの機器から鳴らすときも、音程の下がる低音を重ねる。when を渡すと、その時刻ちょうどに鳴らす。 */
export function hitBall(power, smash, gear, swung = false, when = 0) {
  if (!contacts || sound.state !== 'running') return
  const now = Math.max(when, sound.currentTime)
  if (swung) {
    // 打音のピークを避けて低音を立ち上げる。
    const tone = sound.createOscillator()
    const gain = sound.createGain()
    // 振動APIがない場合は低音を一定にし、打音本体で強弱を表す。
    const peak = smash || typeof navigator.vibrate !== 'function' ? 0.42 : 0.26 + power * 0.24
    const release = now + (smash ? 0.080 : 0.070)
    tone.frequency.setValueAtTime(smash ? 820 : 420, now)
    tone.frequency.setTargetAtTime(smash ? 240 : 185, now, 0.018)
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(peak, now + (smash ? 0.016 : 0.010))
    gain.gain.setValueAtTime(peak, release)
    gain.gain.linearRampToValueAtTime(0, release + 0.05)
    tone.connect(gain).connect(sound.destination)
    tone.start(now)
    tone.stop(release + 0.05)
  }
  const level = smash ? 1 : 0.65 + power * 0.25
  if (gear === 'pan') {
    chirp(now, 2530, 2490, 0.24, 0.18 * level)
    chirp(now, 1360, 1345, 0.36, 0.25 * level)
    return chirp(now, 690, 682, 0.52, 0.36 * level)
  }
  if (gear === 'slipper') {
    airSound(1250, 240, 0.004, 1.25 * level, 0.12, now)
    chirp(now + 0.045, 285, 92, 0.09, 0.32 * level)
    return chirp(now, 380, 78, 0.15, 0.45 * level)
  }
  if (gear === 'hand') {
    airSound(3600, 920, 0.002, 1.5 * level, 0.075, now)
    return chirp(now, 770, 260, 0.09, 0.32 * level)
  }
  if (!smash) {
    const strike = power >= strongHitPower ? strongHit : rubberHit
    return strike(0.97 + power * 0.09, 0.64 + power * 0.36, now)
  }
  const source = sound.createBufferSource()
  source.buffer = contacts
  source.connect(sound.destination)
  source.start(now, smashOffset)
  return source
}

const air = sound.createBuffer(1, Math.round(sound.sampleRate * 0.42), sound.sampleRate)
const noise = air.getChannelData(0)
for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1

export const missSound = contactSound(7, 1)

export function airSound(from, to, attack, peak, duration, now = sound.currentTime) {
  if (sound.state !== 'running') return
  const source = sound.createBufferSource()
  source.buffer = air
  const filter = sound.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(from, now)
  filter.frequency.exponentialRampToValueAtTime(to, now + duration)
  const gain = sound.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(peak, now + attack)
  gain.gain.linearRampToValueAtTime(0, now + duration)
  source.connect(filter).connect(gain).connect(sound.destination)
  source.start(now, 0, duration)
}

function chirp(start, from, to, duration, volume) {
  const tone = sound.createOscillator()
  const gain = sound.createGain()
  tone.frequency.setValueAtTime(from, start)
  tone.frequency.exponentialRampToValueAtTime(to, start + duration * 0.65)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration)
  tone.connect(gain).connect(sound.destination)
  tone.start(start)
  tone.stop(start + duration)
  return tone
}

export function beatSound(clap) {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  chirp(now, 165, 48, 0.36, 0.55)
  chirp(now, 90, 52, 0.46, 0.32)
  if (clap) airSound(2400, 1050, 0.008, 0.65, 0.18)
  else airSound(8200, 5600, 0.004, 0.28, 0.065)
}

// ギミックの発動を告げる警報。重なるほど音を増やす。
export function alarmSound(count) {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  chirp(now, 210, 40, 0.7, 0.6)
  airSound(700, 4200, 0.12, 0.55, 0.42)
  for (let i = 0; i < 2 + count; i++) {
    chirp(now + 0.08 + i * 0.13, 880, 660, 0.12, 0.13)
    chirp(now + 0.08 + i * 0.13, 1320, 990, 0.12, 0.07)
  }
}
export function thunderSound() {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  airSound(5200, 900, 0.003, 0.7, 0.2)
  airSound(420, 70, 0.05, 1.5, 0.42)
  chirp(now + 0.03, 95, 30, 1.1, 0.5)
}
/** 時間が止まる音と、動き出す音。 */
export function haltSound(stopped) {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  if (!stopped) return void chirp(now, 160, 1500, 0.16, 0.22)
  chirp(now, 1500, 120, 0.4, 0.3)
  for (let i = 0; i < 3; i++) chirp(now + 0.1 + i * 0.13, 2300, 2200, 0.05, 0.1)
}
/** 球が消える音と、現れる音。 */
export function puffSound(gone) {
  if (sound.state !== 'running') return
  if (gone) airSound(2600, 500, 0.01, 0.55, 0.2)
  else chirp(sound.currentTime, 500, 1300, 0.12, 0.16)
}
export function burnSound() {
  if (sound.state !== 'running') return
  chirp(sound.currentTime, 150, 36, 0.8, 0.6)
  airSound(6400, 2600, 0.02, 0.85, 0.42)
}

// 結果画面の場面転換、名前が出る衝撃、成績が並ぶ音。
export function wipeSound() {
  airSound(500, 5200, 0.26, 0.5, 0.42)
}
export function slamSound() {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  chirp(now, 190, 38, 0.6, 0.75)
  chirp(now, 96, 46, 0.8, 0.45)
  airSound(1900, 260, 0.004, 1.1, 0.36)
}
/** 決着のリプレイで、遅く見せる打球に重ねる重い響き。 */
export function boomSound(smash) {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  chirp(now, smash ? 240 : 190, 34, 0.95, smash ? 0.7 : 0.5)
  chirp(now, 74, 40, 1.2, 0.36)
  airSound(1500, 180, 0.01, smash ? 0.8 : 0.45, 0.42)
}
export function rowSound(step) {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  airSound(2600, 900, 0.006, 0.4, 0.12)
  chirp(now, 620 * 1.26 ** step, 640 * 1.26 ** step, 0.16, 0.12)
}

export function tossSound() {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  airSound(320, 1250, 0.16, 0.16, 0.42)
  chirp(now, 310, 820, 0.24, 0.19)
  chirp(now + 0.105, 660, 1175, 0.29, 0.12)
}

export function rollSound() {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  airSound(1450, 280, 0.055, 0.48, 0.4)
  // 床に触れるたびに音を低くし、回転がほどけるように間隔を広げる。
  chirp(now, 360, 115, 0.13, 0.22)
  chirp(now + 0.06, 300, 105, 0.13, 0.19)
  chirp(now + 0.135, 255, 95, 0.14, 0.17)
  chirp(now + 0.23, 220, 85, 0.15, 0.15)
  chirp(now + 0.35, 175, 70, 0.14, 0.12)
}

function resumeSound() {
  if (sound.state === 'suspended' || sound.state === 'interrupted')
    return sound.resume().catch(error => console.warn('効果音を開始できません', error))
}

// 一度再生できた後の割り込みでは、スマホ操作だけでも復帰を試す。
// 再開できない間に状態が変わっても、同じ割り込みで繰り返し要求しない。
let wasRunning = sound.state === 'running'
sound.addEventListener('statechange', () => {
  const stopped = wasRunning && sound.state !== 'running'
  wasRunning = sound.state === 'running'
  if (stopped && !document.hidden) resumeSound()
})

export function enableSound() {
  return Promise.all([resumeSound(), prepareContacts()])
}

export async function buttonClick() {
  if (sound.state !== 'running') {
    const pressed = performance.now()
    await resumeSound()
    if (sound.state !== 'running' || document.hidden || performance.now() - pressed > 100) return
  }
  const now = sound.currentTime
  const tone = sound.createOscillator()
  const gain = sound.createGain()
  tone.frequency.setValueAtTime(740, now)
  tone.frequency.linearRampToValueAtTime(1110, now + 0.025)
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(0.12, now + 0.003)
  gain.gain.linearRampToValueAtTime(0, now + 0.065)
  tone.connect(gain).connect(sound.destination)
  tone.start(now)
  tone.stop(now + 0.065)
}
