import { say } from './i18n.js'
import { avatars, balls, emotes, motionFor, owned, pack, plain, ranks } from './catalog.js'

const $ = s => document.querySelector(s)
const auto = { id: 'auto', name: 'おまかせ', line: '出番のたびに違う動きを見せる' }
const none = { id: 'none', name: 'なし', line: 'この場面では動きを見せない' }
const matching = { id: 'auto', name: 'アバターに合わせる', line: '選んだアバターと同じ雰囲気の球になる' }
const standard = { id: 'none', name: '標準', picture: true, line: 'いつものオレンジ色の球' }

/**
 * 着せ替えの画面。左に選んだ姿を立体で映し、右の一覧から選ぶ。選ぶとその場で保存する。
 * styles は席ごとの組み合わせで、書き換えたら change(席) を呼ぶ。
 */
export function locker({ styles, remember, change, closed }) {
  const dialog = $('#locker'), grid = $('#locker-items'), sceneTabs = $('#locker-scenes')
  const title = $('#locker-name'), line = $('#locker-line'), rank = $('#locker-rank')
  let seat = 0, tab = 'avatar', scene = 'win', shown, startedAt = 0, turns = 0
  // 指やマウスで回した角度と、その勢い。
  let spin = 0, speed = 0, held
  const checked = name => dialog.querySelector(`[name="${name}"]:checked`).value

  // いまの一覧で選ぶ項目の名前。
  const key = () => tab === 'motion' ? scene : tab

  function card(item) {
    const button = document.createElement('button')
    button.type = 'button'
    button.value = item.id
    if (item.rank !== undefined) button.dataset.rank = item.rank
    if (item.picture || item.rank !== undefined) {
      const img = new Image()
      img.src = `/avatars/${tab === 'ball' ? 'ball-' : ''}${item.id}.webp`
      img.alt = ''
      img.loading = 'lazy'
      button.append(img)
    } else button.append(document.createElement('i'))
    const name = document.createElement('span')
    say(name, item.name)
    button.append(name)
    button.disabled = !owned(item.id)
    button.onfocus = () => preview(item)
    button.onpointermove = () => { if (document.activeElement !== button) button.focus({ preventScroll: true }) }
    button.onclick = () => {
      styles[seat][key()] = item.id
      remember('look.' + seat, pack(styles[seat]))
      mark()
      change(seat)
      preview(item, true)
    }
    return button
  }
  function mark() {
    const pick = styles[seat][key()]
    for (const button of grid.children) button.setAttribute('aria-pressed', button.value === pick)
    for (const input of sceneTabs.querySelectorAll('input')) {
      const id = styles[seat][input.value]
      say(input.parentElement.querySelector('small'), [auto, none, ...emotes].find(item => item.id === id).name)
    }
  }
  function preview(item, again) {
    if (shown === item && !again) return
    shown = item
    startedAt = undefined
    turns++
    say(title, item.name)
    say(line, item.line)
    say(rank, ranks[item.rank] ?? '')
    rank.dataset.rank = item.rank ?? ''
  }
  function fill() {
    sceneTabs.hidden = tab !== 'motion'
    grid.dataset.tab = tab
    grid.replaceChildren(...(tab === 'avatar' ? avatars.filter(({ id }) => owned(id)) : tab === 'ball' ? [matching, standard, ...balls] : [auto, ...(scene === 'win' ? [] : [none]), ...emotes]).map(card))
    mark()
    shown = undefined
    const now = grid.querySelector('[aria-pressed="true"]') ?? grid.firstChild
    now.focus({ preventScroll: true })
    grid.scrollTop = 0
    now.scrollIntoView({ block: 'nearest' })
  }
  dialog.onchange = () => {
    seat = Number(checked('locker-seat'))
    tab = checked('locker-tab')
    scene = checked('locker-scene')
    fill()
  }
  dialog.addEventListener('keydown', event => {
    const at = [...grid.children].indexOf(document.activeElement)
    if (at < 0) return
    const columns = [...grid.children].filter(({ offsetTop }) => offsetTop === grid.children[0].offsetTop).length
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.code]
    if (!step) return
    event.preventDefault()
    grid.children[at + step]?.focus()
  })
  const view = $('#locker-view')
  view.onpointerdown = event => {
    view.setPointerCapture(event.pointerId)
    held = event.clientX
    speed = 0
  }
  view.onpointermove = event => {
    if (held === undefined) return
    speed = (event.clientX - held) * 0.011
    spin += speed
    held = event.clientX
  }
  view.onpointerup = view.onpointercancel = () => { held = undefined }
  $('#locker-back').onclick = () => dialog.close()
  dialog.onclose = closed

  return {
    get open() { return dialog.open },
    close() { dialog.close() },
    /** single は、遠隔対戦などで自分の席だけを選ばせるとき。 */
    show(slot = 0, single = false) {
      seat = slot
      spin = speed = 0
      $('#locker-seats').hidden = single
      dialog.querySelector(`[name="locker-seat"][value="${slot}"]`).checked = true
      dialog.showModal()
      fill()
    },
    /** いま映す姿。動きは最後の姿勢を少し見せてから繰り返す。 */
    scene(now) {
      startedAt ??= now
      if (held === undefined) {
        spin += speed
        speed *= 0.94
        // 手を離すと、ゆっくり正面へ戻る。
        if (Math.abs(speed) < 0.002) spin += (Math.round(spin / (2 * Math.PI)) * 2 * Math.PI - spin) * 0.02
      }
      const wearing = tab === 'avatar'
      const id = shown?.id
      return {
        seat, spin, wide: innerWidth / innerHeight > 1.05,
        avatar: wearing ? id : styles[seat].avatar,
        signature: wearing ? id : undefined,
        motion: tab !== 'motion' || id === 'none' ? undefined : id === 'auto' ? motionFor(plain, scene, turns) : id,
        ball: tab === 'ball' ? { avatar: styles[seat].avatar, ball: id } : undefined,
        time: (now - startedAt) / 1000,
        again() { startedAt = now; if (id === 'auto') turns++ },
      }
    },
  }
}
