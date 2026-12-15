export const sound = new AudioContext()
const clipLength = 0.2
let contacts
export async function loadSound(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return sound.decodeAudioData(await response.arrayBuffer())
}
async function loadContacts() {
  const buffer = await loadSound('/contacts.wav')
  // 音声出力の周波数に変換する際の丸めで、末尾の無音が1サンプルずれることがある。
  if (Math.abs(buffer.length - Math.round(6 * clipLength * buffer.sampleRate)) > 1)
    throw new Error('打音のデータ長が正しくありません')
  contacts = buffer
}
loadContacts().catch(error => console.warn('効果音を読み込めません', error))

function contactSound(first) {
  let next = 0
  return (rate = 1, volume = 1, delay = 0) => {
    // 接触した瞬間だけ発音し、再生許可や読み込みを待った音は後から流さない。
    if (!contacts || sound.state !== 'running') return
    const source = sound.createBufferSource()
    source.buffer = contacts
    source.playbackRate.value = rate
    const gain = sound.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(sound.destination)
    source.start(sound.currentTime + delay, (first + next) * clipLength, clipLength)
    next = (next + 1) % 3
  }
}
export const rubberHit = contactSound(0)
export const tableHit = contactSound(3)
export function hitBall(power, smash, handheld = false) {
  if (!contacts || sound.state !== 'running') return
  const now = sound.currentTime
  function accent(from, to, volume, duration) {
    const tone = sound.createOscillator()
    const gain = sound.createGain()
    tone.frequency.setValueAtTime(from, now)
    tone.frequency.setTargetAtTime(to, now, 0.018)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    tone.connect(gain).connect(sound.destination)
    tone.start(now)
    tone.stop(now + duration)
  }
  if (!smash) {
    rubberHit(0.97 + power * 0.09, 0.64 + power * 0.36)
    if (handheld) accent(420, 185, 0.08 + power * 0.12, 0.085)
    return
  }
  // 鋭い打音の直後に少し低い音を重ね、短い余韻を残す。
  rubberHit(1.32, 0.88)
  rubberHit(0.72, 0.54, 0.012)
  accent(270, 110, 0.15, 0.12)
  accent(1840, 1440, 0.085, 0.2)
}
export function enableSound() {
  if (sound.state === 'suspended' || sound.state === 'interrupted')
    sound.resume().catch(error => console.warn('効果音を開始できません', error))
}
