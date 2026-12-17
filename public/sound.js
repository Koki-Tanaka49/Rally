export const sound = new AudioContext()
const clipLength = 0.2
const smashOffset = 6 * clipLength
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

function contactSound(first) {
  let next = 0
  return (rate = 1, volume = 1) => {
    // 接触した瞬間だけ発音し、再生許可や読み込みを待った音は後から流さない。
    if (!contacts || sound.state !== 'running') return
    const source = sound.createBufferSource()
    source.buffer = contacts
    source.playbackRate.value = rate
    const gain = sound.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(sound.destination)
    source.start(sound.currentTime, (first + next) * clipLength, clipLength)
    next = (next + 1) % 3
    return source
  }
}
export const rubberHit = contactSound(0)
export const tableHit = contactSound(3)
// 試聴は毎回同じ打音を使い、重ねる音だけを比べる。
export function previewHit(frequency, smash) {
  return hitBall(0.8, smash, frequency, contactSound(0))
}

// 周波数が未指定ならMac、0ならスマホの標準音。
export function hitBall(power, smash, frequency, play = rubberHit) {
  if (!contacts || sound.state !== 'running') return
  const now = sound.currentTime
  if (frequency !== undefined) {
    // 打音のピークを避けて低音を立ち上げる。
    const tone = sound.createOscillator()
    const gain = sound.createGain()
    // 振動APIがない場合は低音を一定にし、打音本体で強弱を表す。
    const peak = smash || typeof navigator.vibrate !== 'function' ? 0.42 : 0.26 + power * 0.24
    // スマホの標準音は音量を上げずに低音の響きを25ms延ばす。
    const release = now + (smash ? 0.055 : 0.045) + (frequency === 0 ? 0.025 : 0)
    if (frequency === 0) {
      tone.frequency.setValueAtTime(smash ? 820 : 420, now)
      tone.frequency.setTargetAtTime(smash ? 240 : 185, now, 0.018)
    } else tone.frequency.value = frequency
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(peak, now + (smash ? 0.016 : 0.010))
    gain.gain.setValueAtTime(peak, release)
    gain.gain.linearRampToValueAtTime(0, release + 0.05)
    tone.connect(gain).connect(sound.destination)
    tone.start(now)
    tone.stop(release + 0.05)
  }
  if (!smash) return play(0.97 + power * 0.09, 0.64 + power * 0.36)
  const source = sound.createBufferSource()
  source.buffer = contacts
  source.connect(sound.destination)
  source.start(now, smashOffset)
  return source
}

export function rollSaveSound() {
  if (sound.state !== 'running') return
  const now = sound.currentTime
  const tone = sound.createOscillator()
  const gain = sound.createGain()
  tone.frequency.setValueAtTime(440, now)
  tone.frequency.linearRampToValueAtTime(1320, now + 0.12)
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(0.16, now + 0.018)
  gain.gain.linearRampToValueAtTime(0, now + 0.18)
  tone.connect(gain).connect(sound.destination)
  tone.start(now)
  tone.stop(now + 0.18)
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
