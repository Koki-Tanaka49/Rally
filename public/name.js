/** ゲーム名。ここを変えると、題名、ロゴ、日英の文言、共有の表示、会場や用具の文字に反映される。画像に写る名前は art/README.md の手順で描き直す。 */
export const gameName = 'FUNKY SMASH'
/** 共有の画像を読み込むときの公開先。 */
export const site = 'https://rally.playpong.workers.dev'

// 立体のロゴは画像なので、どの名前で描いたかをファイル名に入れる。今の名前の画像がなければ文字のロゴを使う。
const slug = gameName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
/** 題名画面の会場に立つ文字と、ほかの画面で使うロゴ。art/README.md の「キービジュアル」で描く。 */
export const paintings = [`sign-${slug}.webp`, `logo-${slug}.webp`]

// 文字のロゴは、最後の1語だけ色を変える。1語の名前では色を変えない。
const words = gameName.split(' ')
const last = words.length > 1 ? words.pop() : ''
const width = gameName.length * 56
const lettering = `<svg class="logo" viewBox="0 0 ${width} 80" aria-hidden="true"><text x="8" y="75" textLength="${width - 16}">${words.join(' ')}${last && ` <tspan>${last}</tspan>`}</text></svg>`

/** HTMLの中の {{name}} などを置き換える。painted は paintings がそろっているか。 */
export function named(html, painted) {
  const [sign, logo] = paintings
  const values = {
    name: gameName, site,
    logo: painted ? `<img class="logo" src="/${logo}" alt="" />` : lettering,
    sign: painted ? `<img class="sign" data-scene="title" src="/${sign}" alt="" />` : '',
  }
  return html.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
}

/** 会場や用具に名前を書く。長い名前は幅に収まるまで小さくし、文字の中心の高さを保つ。書いた幅を返す。 */
export function paintName(c, style, size, x, y, room) {
  const set = px => { c.font = `${style} ${px}px Arial, sans-serif` }
  set(size)
  const scale = Math.min(1, room / c.measureText(gameName).width)
  set(size * scale)
  c.fillText(gameName, x, y - size * (1 - scale) * 0.36)
  return c.measureText(gameName).width
}
