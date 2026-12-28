import { say } from './i18n.js'

/** つなぐPCがないままスマホで開いた人に、遊び方の映像とPCへリンクを送る手段を見せる。 */
export function showWelcome() {
  const welcome = document.querySelector('#welcome'), $ = selector => welcome.querySelector(selector)
  // ロゴはトップと同じものを使う。
  const logo = document.querySelector('#menu h1')
  welcome.prepend(logo)
  document.body.className = 'welcome'
  document.body.replaceChildren(welcome)
  welcome.hidden = document.body.hidden = false

  // 遠隔対戦の招待は、鍵を含むリンクのままPCへ渡す。
  const invited = location.hash.startsWith('#match=')
  const url = location.origin + '/' + (invited ? location.hash : '')
  $('#invited').hidden = $('#hurry').hidden = !invited
  $('#pitch').hidden = $('#address').hidden = invited
  $('#address b').textContent = location.host

  const video = $('video')
  video.poster = '/welcome.webp'
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches && !navigator.connection?.saveData) {
    // 属性だけでは、後から始めた再生が消音とみなされないブラウザがある。
    video.muted = true
    video.src = '/welcome.mp4'
    // 省電力モードなどで止められたときは、静止画のままにする。
    video.play().catch(() => {})
  }

  const send = $('#send'), copy = $('#copy')
  send.hidden = !navigator.share
  send.onclick = () => navigator.share({ title: document.title, url }).catch(error => {
    if (error.name !== 'AbortError') copyLink()
  })
  copy.onclick = copyLink
  let restore
  async function copyLink() {
    clearTimeout(restore)
    try {
      await navigator.clipboard.writeText(url)
      say(copy, 'コピーしました')
      restore = setTimeout(() => say(copy, 'リンクをコピー'), 2500)
    } catch {
      // アプリ内ブラウザなどでコピーできないときは、選んだ状態のリンクを見せる。
      say($('#address span'), '長押ししてコピーしてください')
      $('#address b').textContent = url
      $('#address').hidden = false
      getSelection().selectAllChildren($('#address b'))
    }
  }
}
