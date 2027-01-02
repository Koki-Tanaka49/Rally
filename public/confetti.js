// 紙吹雪。何百枚も同時に舞うので、1枚ずつ要素にはせず、1つのキャンバスにまとめて描く。
const stamps = ['🏓', '🏆', '🥇', '🔥', '👏']
const colors = ['#ff5278', '#3fbdff', '#ffbd25', '#945cff', '#12d5ae']
const golden = ['#ffd75e', '#fff3b0', '#ffb300', '#ff5278', '#3fbdff']
const any = (from, to) => from + Math.random() * (to - from)
const pick = list => list[Math.floor(Math.random() * list.length)]

/** em は絵文字の大きさを返す関数。紙片の大きさも、これに合わせる。 */
export function confetti(canvas, em) {
  const c = canvas.getContext('2d')
  let pieces = [], frame, sprites, spriteSize

  /** 絵文字は描くのが重いので、大きさが決まったら一度だけ描いておく。 */
  function prepare(size) {
    if (spriteSize === size) return
    spriteSize = size
    sprites = stamps.map(stamp => {
      const sprite = document.createElement('canvas'), side = sprite.width = sprite.height = Math.ceil(size * 1.5)
      const pen = sprite.getContext('2d')
      pen.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillText(stamp, side / 2, side / 2)
      return sprite
    })
  }
  function draw(now) {
    const ratio = Math.min(devicePixelRatio, 1.5), w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio), unit = em() * ratio
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
    else {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, w, h)
    }
    prepare(unit)
    pieces = pieces.filter(({ born, life }) => now < born + life)
    for (const { born, life, side, travel, drift, height, spin, size, stamp, color } of pieces) {
      const t = (now - born) / life
      if (t < 0) continue
      // 左右の下隅から上がり、頂点で減速して内側に落ちる。真上に近い軌道と、最初から中央へ飛ぶ軌道の間に散らす。
      const progress = t ** 3 + (1 - (1 - t) ** 3 - t ** 3) * drift
      const turn = spin * (t - 0.25) * Math.PI / 180, cos = Math.cos(turn) * size, sin = Math.sin(turn) * size
      c.setTransform(cos, sin, -sin, cos, (50 + side * (48 - travel * progress)) * w / 100, h + (8 - 4 * height * t * (1 - t)) * h / 100)
      if (stamp === undefined) {
        c.fillStyle = color
        c.fillRect(-0.08 * unit, -0.14 * unit, 0.16 * unit, 0.28 * unit)
      } else c.drawImage(sprites[stamp], -sprites[stamp].width / 2, -sprites[stamp].height / 2)
    }
    frame = pieces.length ? requestAnimationFrame(draw) : undefined
  }
  return {
    /** count は片側の枚数、wide は内側へ届く幅、tall は高さ、late は出そろうまで、life は舞う時間(ミリ秒)。 */
    throw({ count, wide, tall, late, life, gold = false }) {
      const now = performance.now()
      for (const side of [-1, 1]) for (let i = 0; i < count; i++) {
        const stamp = i % 5 ? undefined : i / 5 % stamps.length
        pieces.push({
          side, stamp, color: pick(gold ? golden : colors), born: now + Math.random() * late, life: any(...life),
          travel: any(...wide), drift: Math.random(), height: any(...tall), spin: any(-0.5, 0.5) * (stamp === undefined ? 1080 : 180), size: any(0.68, 1.32),
        })
      }
      frame ??= requestAnimationFrame(draw)
    },
    clear() {
      cancelAnimationFrame(frame)
      frame = undefined
      pieces = []
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, canvas.width, canvas.height)
    },
  }
}
