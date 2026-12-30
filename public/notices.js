import * as T from './three.module.js'
import { language, t } from './i18n.js'

/**
 * 会場の看板や乗り物に出す告知。順に入れ替わる。
 * お金や商品を受け取って載せるものには paid: true を付ける。「広告」の表示が入る。
 * 球が見えにくくなるので、地の色はオレンジと白を避けて暗くする。文字を足したら art/fonts.py で書体を作り直す。
 */
export const notices = [
  { title: 'ラリーチャレンジ', line: '何回続く？', ground: '#122a63', mark: '#8fe3ee' },
  { title: '友だちと対戦', line: '招待URLを送ろう', ground: '#5c1230', mark: '#ffc2cf' },
  { title: 'アバター', line: '好きな選手で打とう', ground: '#0c4a45', mark: '#a5f0cf' },
  { title: 'トーナメント', line: '2〜8人で勝ち抜き戦', ground: '#3a1c66', mark: '#d9c2ff' },
  { title: '打ち方の練習', line: '1球ずつ確かめる', ground: '#17405e', mark: '#ffe08a' },
]

const face = px => `900 ${px}px Rally, sans-serif`
// 書体が届く前に描いた看板は、届いた後に描き直す。
let fonts = 0
document.fonts.load(face(40), notices[0].title).then(() => { fonts++ }, () => {})

/** 幅 room に収めて1行を書く。書いた幅を返す。 */
export function letter(c, text, x, y, size, room, color) {
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.font = face(size)
  const width = c.measureText(text).width
  if (width > room) c.font = face(size * room / width)
  c.fillText(text, x, y)
  return Math.min(width, room)
}

/** 有料の告知に付ける「広告」の札。中心を x、y に置く。 */
export function paidTag(c, notice, x, y, size) {
  if (!notice.paid) return
  const w = size * 2.6, h = size * 1.5
  c.save()
  c.fillStyle = '#f4f1e8'
  c.fillRect(x - w / 2, y - h / 2, w, h)
  c.textAlign = 'center'
  letter(c, t('広告'), x, y + size * 0.04, size, w * 0.86, '#14181f')
  c.restore()
}

/** 地の色の上に、見出しと一言を中央へ書く。 */
export function panel(c, notice, x, y, w, h) {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = notice.ground
  c.fillRect(x, y, w, h)
  c.strokeStyle = notice.mark
  c.lineWidth = h * 0.02
  c.strokeRect(x + h * 0.05, y + h * 0.05, w - h * 0.1, h * 0.9)
  c.textAlign = 'center'
  letter(c, t(notice.title), x + w / 2, y + h * 0.42, h * 0.27, w * 0.84, '#f2f5fa')
  letter(c, t(notice.line), x + w / 2, y + h * 0.71, h * 0.125, w * 0.8, notice.mark)
  paidTag(c, notice, x + w - h * 0.25, y + h * 0.17, h * 0.1)
  c.restore()
}

/** 告知を1つ描いた画像。draw(c, notice, 幅, 高さ) が絵柄を描く。 */
export function poster(width, height, index, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  let drawn
  const state = {
    map, index,
    /** 毎コマ呼ぶ。告知、言語、書体が変わったときだけ描き直す。 */
    refresh() {
      const now = `${state.index} ${language} ${fonts}`
      if (now === drawn) return
      drawn = now
      c.save()
      draw(c, notices[state.index % notices.length], width, height)
      c.restore()
      map.needsUpdate = true
    },
    next() {
      state.index = (state.index + 1) % notices.length
      state.refresh()
    },
  }
  state.refresh()
  return state
}
