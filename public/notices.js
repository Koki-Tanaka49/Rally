import * as T from './three.module.js'
import { language, t } from './i18n.js'
import { fit, imageIn, slots, vacant } from './slots.js'

const face = px => `900 ${px}px Rally, sans-serif`
// 書体が届く前に描いた看板は、届いた後に描き直す。
let fonts = 0
document.fonts.load(face(40), vacant.title).then(() => { fonts++ }, () => {})

/** 幅 room に収めて1行を書く。 */
export function letter(c, text, x, y, size, room, color) {
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = face(size)
  const width = c.measureText(text).width
  if (width > room) c.font = face(size * room / width)
  c.fillText(text, x, y)
}

/** 受け取った絵を、広告面の比に収めて描き、右上に「広告」の札を付ける。絵がなければ false を返す。 */
export function artwork(c, { image }, x, y, w, h) {
  if (!image) return false
  const at = fit(image, w, h)
  c.drawImage(image, x + at.x, y + at.y, at.w, at.h)
  const size = Math.max(h * 0.1, Math.min(h * 0.24, w * 0.035)), wide = size * 2.6, high = size * 1.5
  c.fillStyle = '#f4f1e8'
  c.fillRect(x + w - wide, y, wide, high)
  letter(c, t('広告'), x + w - wide / 2, y + high * 0.53, size, wide * 0.86, '#14181f')
  return true
}

/** 地の色の上に、絵か、募集の見出しと一言を描く。 */
export function panel(c, notice, w, h) {
  c.fillStyle = notice.ground
  c.fillRect(0, 0, w, h)
  if (artwork(c, notice, 0, 0, w, h)) return
  c.strokeStyle = notice.mark
  c.lineWidth = h * 0.02
  c.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9)
  letter(c, t(notice.title), w / 2, h * 0.42, h * 0.27, w * 0.84, '#f2f5fa')
  letter(c, t(notice.line), w / 2, h * 0.71, h * 0.125, w * 0.8, notice.mark)
}

/** 広告面 name を描いた画像。draw(c, notice, 幅, 高さ) が絵柄を描き、notice.image には入れられた絵が入る。 */
export function poster(name, width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  let image = imageIn(name), drawn
  const board = {
    map,
    /** 毎コマ呼ぶ。絵、言語、書体が変わったときだけ描き直す。絵を替えるのは change が true の間だけ。 */
    refresh(change) {
      const next = change ? imageIn(name) : image, look = language + fonts
      if (next === image && look === drawn) return
      image = next
      drawn = look
      c.save()
      draw(c, { ...vacant, ...slots[name], image }, width, height)
      c.restore()
      map.needsUpdate = true
    },
  }
  board.refresh()
  return board
}
