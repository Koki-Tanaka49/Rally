// ラリーチャレンジのギミック。画面・球・台の3系統に分け、同時発動では別の系統を重ねる。
//   screen: 球が見えにくくなる　ball: 球の動きと飛んでくる時刻が変わる　table: 返す場所を狙わせる
// 台に狙いを定める table 以外では、打つ目安の白い輪も消える。
// lead と late は打てる時間。見えにくいものほど長く、見えるものほど短くして難しさをそろえる。
export const gimmicks = {
  beat: { name: 'ビートズーム', hint: '揺れに負けず球を追え', kind: 'screen', lead: 75, late: 60 },
  mirror: { name: '左右反転', hint: '1球ごとに裏返る', kind: 'screen', lead: 65, late: 45 },
  spin: { name: '大回転', hint: '回る台についていけ', kind: 'screen', lead: 70, late: 50 },
  dark: { name: '大停電', hint: '音とリズムで打て', kind: 'screen', lead: 110, late: 95 },
  ink: { name: 'インクまみれ', hint: 'すき間から球を見ろ', kind: 'screen', lead: 75, late: 60 },
  glitch: { name: '画面バグ', hint: '飛び飛びの球を読め', kind: 'screen', lead: 85, late: 75 },
  wave: { name: 'ぐにゃぐにゃ', hint: 'ゆがみにだまされるな', kind: 'screen', lead: 75, late: 60 },
  decoys: { name: '分身', hint: '影のある球が本物', kind: 'ball', lead: 90, late: 80 },
  smash: { name: 'スマッシュ連打', hint: '炎の連続強打を返せ', kind: 'ball', cpu: true, lead: 120, late: 60 },
  vanish: { name: '消える魔球', hint: '弾む瞬間に現れる', kind: 'ball', lead: 95, late: 145 },
  freeze: { name: '時間停止', hint: '動き出すまで我慢', kind: 'ball', lead: 70, late: 88 },
  zigzag: { name: 'ジグザグ魔球', hint: '急に曲がって加速する', kind: 'ball', lead: 75, late: 60 },
  wind: { name: '暴風', hint: '風と逆に打て', kind: 'table', lead: 120, late: 120 },
  lava: { name: '溶岩', hint: '緑の側へ返せ', kind: 'table', lead: 120, late: 120 },
}
// 球がまったく見えなくなる組み合わせは避ける。
const clash = [['dark', 'decoys'], ['dark', 'vanish'], ['glitch', 'vanish'], ['ink', 'vanish']]

/** 続く数。ラリーの1回は、どちらかの返球1本。 */
export const trialLength = 8
export const trialRate = { solo: 0.6, duel: 0.3 }
const duelFrom = 5
/** 溶岩の端。台の中央より少し外から先が燃える。素直に打てば届く側に余裕を残す。 */
export const lavaEdge = 0.3
const gale = 1.4

export function trialSize(streak, solo = true) {
  return streak < 30 ? 1 : streak < 50 || !solo ? 2 : 3
}

/**
 * 返球が弾んだときに、始めるギミックを決める。始めないときは undefined。
 * recent は最近出た名前。出そろうまで同じものを繰り返さないようにする。
 */
export function drawTrial(streak, { solo = true, recent = [], random = Math.random } = {}) {
  if (!solo && streak < duelFrom) return
  if (random() >= (solo ? trialRate.solo : trialRate.duel)) return
  const names = []
  for (let i = trialSize(streak, solo); i > 0; i--) {
    const open = Object.keys(gimmicks).filter(id => (solo || !gimmicks[id].cpu) &&
      !names.some(name => gimmicks[name].kind === gimmicks[id].kind || clash.some(pair => pair.includes(name) && pair.includes(id))))
    const fresh = open.filter(id => !recent.includes(id))
    const pool = fresh.length ? fresh : open
    names.push(pool[Math.floor(random() * pool.length)])
  }
  return new Trial(names, streak + trialLength, random)
}

/** 発動中のギミック。判定に関わる値だけを持ち、見た目は mayhem.js が受け持つ。 */
export class Trial {
  constructor(names, until, random = Math.random) {
    this.names = names
    this.until = until
    this.random = random
    const side = () => random() < 0.5 ? -1 : 1
    // 溶岩の側は打つ人から見た左右、風は1Pから見た左右。
    this.sides = [side(), side()]
    this.breeze = side()
    this.landings = [0, 0]
  }

  has(name) { return this.names.includes(name) }

  /** 白い輪を出してよいか。 */
  get guided() { return this.names.every(name => gimmicks[name].kind === 'table') }

  /** 受け付ける時間。着台の lead ミリ秒前から、手元に届いた late ミリ秒後まで。重なったときは長いほうに合わせる。 */
  get window() {
    const longest = key => Math.max(...this.names.map(name => gimmicks[name][key]))
    return { lead: longest('lead'), late: longest('late') }
  }

  gust(slot) { return this.has('wind') ? (slot ? -1 : 1) * this.breeze * gale : 0 }

  /**
   * 台に狙いを定めるギミックでは、打点の左右と来た球の勢いで流れる分を抑える。
   * 振る向きと面の向きが着地点を決め、端に振られても、正しい側へ振れば届く。
   */
  aim(shot, x, incomingX) {
    if (!this.has('wind') && !this.has('lava')) return shot
    return { ...shot, sideTilt: shot.sideTilt - 0.7 * (x * 0.28 + incomingX * 0.08) / 4.1 }
  }

  /** 溶岩に落ちた返球は失敗になる。 */
  judge(slot, path) {
    if (!this.has('lava') || path.result !== 'イン') return path
    if (path.at(path.impact).x * this.sides[slot] <= lavaEdge) return path
    return { ...path, result: 'アウト', burnt: true }
  }

  /** 人が受ける球の、進み方と横揺れを変える。弾む場所は変えない。 */
  incoming(path) {
    const { random } = this
    const { impact } = path
    if (this.has('freeze')) {
      // ネットの前後で止め、溜めてから一気に落とす。
      const at = impact * (0.45 + 0.3 * random()), hold = 0.28 + 0.42 * random(), rush = 1.7
      const landed = at + hold + (impact - at) / rush
      const bent = bend(path, t => t < at ? t : t < at + hold ? at : t < landed ? at + (t - at - hold) * rush : impact + t - landed)
      return { ...bent, frozen: [at, at + hold] }
    }
    if (this.has('zigzag')) {
      const turns = 2 + Math.floor(random() * 2), side = random() < 0.5 ? -1 : 1
      const pace = tempo(impact, 0.85 + 0.35 * random()), period = impact / pace / turns
      // 角で溜め、直線で加速する。
      const pulse = 0.6 * period / (2 * Math.PI)
      const bent = bend(path, t => pace * (t - pulse * Math.sin(2 * Math.PI * t / period)), s => {
        if (s <= 0 || s >= impact) return 0
        const wave = s / impact * turns * 2 % 2
        return side * 1.05 * (1 - Math.abs(wave - 1)) * (Math.floor(s / impact * turns) % 2 ? -1 : 1)
      })
      return bent
    }
    if (this.has('vanish')) {
      const pace = tempo(impact, 0.82 + 0.4 * random())
      const bent = bend(path, t => pace * t)
      return { ...bent, hidden: [bent.impact * 0.28, bent.impact - 0.03] }
    }
    if (this.has('decoys')) {
      const pace = tempo(impact, 0.9 + 0.25 * random())
      return bend(path, t => pace * t)
    }
    return path
  }

  /** CPUの球も横風に流す。着台する場所は同じ。 */
  blown(path) {
    if (!this.has('wind')) return path
    const { impact } = path
    return bend(path, t => t, s => s > 0 && s < impact ? this.breeze * gale * (s / impact) * (s / impact - 1) : 0)
  }

  /** slot の返球が弾んだ。危ない側は2球ごとに、次に打つまでの余裕があるうちに入れ替える。 */
  land(slot, solo) {
    if (++this.landings[slot] % 2) return
    this.sides[slot] *= -1
    if (solo) this.breeze *= -1
  }
}

// 速い球をさらに速めても、着台まで0.26秒は残す。
const tempo = (impact, rate) => Math.min(rate, Math.max(1, impact / 0.26))

/** 時刻の進み方 clock と横揺れ sway を重ねた球筋。各時刻は新しい進み方に合わせて求め直す。 */
export function bend(path, clock, sway) {
  const when = s => {
    if (!Number.isFinite(s)) return s
    let low = 0, high = 8
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2
      if (clock(middle) < s) low = middle
      else high = middle
    }
    return high
  }
  const times = Object.fromEntries(['impact', 'receiveAt', 'catchAt', 'second', 'smashAt']
    .filter(name => path[name] !== undefined).map(name => [name, when(path[name])]))
  return { ...path, ...times, at(t) {
    const s = clock(t), point = path.at(s)
    return sway ? { ...point, x: point.x + sway(s) } : point
  } }
}
