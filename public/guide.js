import { localize } from './i18n.js'

const steps = [
  ['grip', '構える', '画面を自分に向け、縦に握る', '親指は右のふちに、残りの指は背面に。'],
  ['toss', 'トス', '画面を上に向け、軽く振り上げる', 'スマホを離さず、握ったまま上げます。'],
  ['fore', 'フォア', '画面を少し伏せ、右から左へ', ''],
  ['back', 'バック', '背面を少し伏せ、左から右へ', ''],
]
const cards = steps.map(([image, name, cue, detail], i) => `
  <span class="guide-card">
    <b><span>${i + 1}</span>${name}</b>
    <img src="/guide-${image}.webp" width="1208" height="604" alt="" />
    <span>${cue}</span>
    ${detail ? `<small>${detail}</small>` : '<small class="phases"><span>振り始め</span><span>打点</span><span>振り抜き</span></small>'}
  </span>`).join('')

const open = document.querySelector('#open-guide')
if (document.body.classList.contains('court')) {
  open.insertAdjacentHTML('beforeend', `<span>右手の例　拡大する ＋</span><span class="guide-cards">${cards}</span>`)
}
export const swingGuide = document.createElement('dialog')
swingGuide.id = 'guide'
swingGuide.setAttribute('aria-labelledby', 'guide-title')
swingGuide.innerHTML = `
  <header><h2 id="guide-title">スマホの持ち方・振り方</h2><button type="button">閉じる</button></header>
  <p>右手の例です。左手の場合は左右を逆にします。<br>③ ④ は斜め後ろから見た動きです。オレンジの矢印に沿って振ります。</p>
  <div class="guide-cards">${cards}</div>`
document.body.append(swingGuide)
localize(open)
localize(swingGuide)
open.onclick = () => {
  swingGuide.showModal()
  swingGuide.scrollTop = 0
}
swingGuide.querySelector('button').onclick = () => swingGuide.close()
