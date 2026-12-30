import { sound, airSound, loadSound, rubberHit, tableHit } from './sound.js'
import { beatMs } from './rhythm.js'

// リズムスマッシュの曲と、曲に重ねる球の音。
// 音は早めに予約して拍ちょうどに鳴らし、画と判定は「いま耳に届いている位置」に合わせる。

// 曲の頭は、音声ファイルの先頭に置いた目印の音から数える（art/beat.py と同じ値）。
const markToSong = 0.3
const lookahead = 0.14
const toneHz = note => 440 * 2 ** ((note - 69) / 12)
// 打音の山は、音声の始まりから約3ミリ秒後に来る。
const onset = 0.003

function songStart(buffer) {
  const wave = buffer.getChannelData(0), until = Math.min(wave.length, Math.round(0.3 * buffer.sampleRate))
  let at = 0
  for (let i = 0; i < until; i++) if (Math.abs(wave[i]) > Math.abs(wave[at])) at = i
  if (Math.abs(wave[at]) < 0.2) throw new Error('曲の目印が見つかりません')
  return at / buffer.sampleRate + markToSong
}

let loading
function load() {
  return loading ??= Promise.all(['/beat.mp3', '/beat-hype.mp3'].map(async url => {
    const buffer = await loadSound(url)
    return { buffer, head: songStart(buffer) }
  })).catch(error => {
    loading = undefined
    throw error
  })
}

function voice(type, note, when, length, volume, to, bright) {
  const tone = sound.createOscillator(), gain = sound.createGain()
  tone.type = type
  tone.frequency.value = toneHz(note)
  gain.gain.setValueAtTime(0, when)
  gain.gain.linearRampToValueAtTime(volume, when + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.0005, when + length)
  if (bright) {
    const filter = sound.createBiquadFilter()
    filter.frequency.setValueAtTime(bright, when)
    filter.frequency.exponentialRampToValueAtTime(700, when + length)
    tone.connect(filter).connect(gain)
  } else tone.connect(gain)
  gain.connect(to)
  tone.start(when)
  tone.stop(when + length)
}

export function player() {
  const music = sound.createGain(), hush = sound.createBiquadFilter(), layer = sound.createGain()
  hush.type = 'lowpass'
  hush.frequency.value = 18000
  layer.gain.value = 0
  layer.connect(hush)
  hush.connect(music).connect(sound.destination)
  let tracks, sources = [], origin, drift, level = 0.5
  let queue = [], queued = 0, crowd = 0, clapped = 0

  function stop() {
    for (const source of sources) source.stop()
    sources = []
    origin = undefined
  }
  /** 拍を、音を鳴らす時計の時刻に直す。 */
  const when = beat => origin + beat * beatMs / 1000
  return {
    load: async () => { tracks = await load() },
    get ready() { return !!tracks },
    get playing() { return origin !== undefined },
    set volume(value) {
      level = value
      music.gain.setTargetAtTime(level, sound.currentTime, 0.02)
    },
    /** beat の位置から鳴らす。lead は鳴り始めるまでの秒数。 */
    start(sounds, beat = 0, lead = 0.12) {
      stop()
      origin = sound.currentTime + lead - beat * beatMs / 1000
      drift = undefined
      clapped = Math.ceil(beat)
      queue = sounds
      queued = sounds.findIndex(each => each.beat >= beat - 1e-6)
      if (queued < 0) queued = sounds.length
      sources = tracks.map(({ buffer, head }, i) => {
        const source = sound.createBufferSource()
        source.buffer = buffer
        source.connect(i ? layer : hush)
        source.start(sound.currentTime + lead, head + beat * beatMs / 1000)
        return source
      })
      layer.gain.cancelScheduledValues(0)
      layer.gain.value = 0
      hush.frequency.cancelScheduledValues(0)
      hush.frequency.value = 18000
      music.gain.value = level
    },
    stop,
    /** now(ミリ秒)に耳へ届いている曲の位置。ミリ秒で返す。 */
    position(now) {
      // currentTime は飛び飛びに進むので、画面の時計との差をならして使う。
      const heard = (sound.currentTime - (sound.outputLatency || sound.baseLatency || 0)) * 1000 - performance.now()
      drift = drift === undefined || Math.abs(heard - drift) > 40 ? heard : drift + 0.06 * (heard - drift)
      return now + drift - origin * 1000
    },
    /** これから鳴る球の音を予約する。画面が止まって過ぎてしまった音は、後から鳴らさない。 */
    feed() {
      if (origin === undefined || sound.state !== 'running') return
      // 段階が上がると、観客の手拍子が裏の拍に、さらに上では毎拍に入る。
      for (; when(clapped) < sound.currentTime + lookahead; clapped++) {
        const at = when(clapped)
        if (crowd < 2 || (crowd < 4 && clapped % 2 === 0) || at < sound.currentTime) continue
        for (const [late, strength] of [[0, 1], [0.011, 0.7], [0.024, 0.8]]) airSound(1900, 1200, 0.002, (0.2 + 0.07 * crowd) * strength, 0.07, at + late)
      }
      while (queued < queue.length && when(queue[queued].beat) < sound.currentTime + lookahead) {
        const { beat, kind, volume, tone } = queue[queued++], at = when(beat)
        if (at < sound.currentTime - 0.03) continue
        const start = Math.max(sound.currentTime, at - onset)
        if (kind === 'rubber') rubberHit(0.98, volume, start)
        else {
          if (kind === 'table') tableHit(1, volume, start)
          this.bell(tone, at, (kind === 'count' ? 0.34 : 0.13) * volume)
        }
      }
    },
    when: beat => Math.max(sound.currentTime, when(beat) - onset),
    /** 台で弾む音に重ねる、鉄琴のような短い音。 */
    bell(note, at, volume) {
      const start = Math.max(sound.currentTime, at)
      voice('triangle', note, start, 0.22, volume, sound.destination)
      voice('sine', note + 24, start, 0.07, volume * 0.5, sound.destination)
    },
    /** 打てたときに重ねる、旋律の一音。 */
    stab(notes, at, volume) {
      const start = Math.max(sound.currentTime, at)
      for (const note of notes) for (const detune of [-0.07, 0.07]) voice('sawtooth', note + detune, start, 0.26, volume / notes.length, sound.destination, 6500)
      // 打音を前に出すため、曲を一瞬だけ下げる。
      music.gain.cancelScheduledValues(start)
      music.gain.setTargetAtTime(level * 0.72, start, 0.004)
      music.gain.setTargetAtTime(level, start + 0.05, 0.05)
    },
    /** 観客の盛り上がり。コンボの段階(0〜5)を渡す。 */
    set crowd(value) { crowd = value },
    /** 続けて打つたびに上る音。段階が上がるほど、上の音、こだま、低い響きが加わる。 */
    ladder(note, stage, at) {
      const start = Math.max(sound.currentTime, at), step = beatMs / 4000
      const ring = (pitch, volume, late = 0) => {
        voice('triangle', pitch, start + late, 0.2, volume, sound.destination)
        voice('sine', pitch + 12, start + late, 0.12, volume * 0.6, sound.destination)
      }
      ring(note + 12, 0.13 + 0.014 * stage)
      if (stage >= 1) ring(note + 24, 0.035 + 0.01 * stage)
      for (let i = 1; i <= Math.min(3, stage - 1); i++) ring(note + 12 + (i % 2 ? 12 : 0), 0.075 * 0.62 ** i, i * step)
      if (stage >= 4) voice('sine', 33, start, 0.24, 0.3, sound.destination)
    },
    /** 段階が上がった合図。和音を16分音符で駆け上がる。 */
    fanfare(chord, stage, at) {
      const count = 4 + 2 * stage
      for (let i = 0; i < count; i++) {
        const note = chord[1 + i % 3] + 12 * (1 + Math.floor(i / 3) % 3)
        voice('sawtooth', note, at + i * beatMs / 4000, 0.16, 0.07, sound.destination, 7000)
        voice('triangle', note + 12, at + i * beatMs / 4000, 0.2, 0.08, sound.destination)
      }
      airSound(700, 7000, 0.3, 0.35, 0.42, at)
    },
    /** 裏で打ったときに重ねる、表より高く乾いた音。 */
    rim(at, volume) {
      const start = Math.max(sound.currentTime, at)
      voice('square', 91, start, 0.045, 0.16 * volume, sound.destination, 5200)
      voice('triangle', 86, start, 0.09, 0.4 * volume, sound.destination)
    },
    /** 続いているほど上の層を重ね、見送ると曲がこもる。打てばすぐに開く。 */
    mood(heat, missed) {
      const now = sound.currentTime
      layer.gain.setTargetAtTime(missed ? 0 : heat, now, missed ? 0.03 : 0.12)
      hush.frequency.setTargetAtTime(missed ? 650 : 18000, now, missed ? 0.03 : 0.06)
    },
  }
}
