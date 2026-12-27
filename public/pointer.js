// スマホの先を画面に向けて、PCの画面を指す。

const degree = 180 / Math.PI
const halfWidth = 17 // 画面の中央から左右の端までに振る角度
const slack = 9 // 端を越えてこの角度まで振っても、中央の位置はずらさない
const enter = 40, leave = 56 // 立てて構えている間はポインターを出さない

/** スマホの上端が向く方向。左右は右、上下は上を正とする角度で返す。持ち手のひねりは影響しない。 */
export function heading([x, y, z, w]) {
  const up = 1 - 2 * (x * x + z * z)
  return {
    yaw: Math.atan2(2 * (x * y - w * z), -2 * (y * z + w * x)) * degree,
    pitch: Math.asin(Math.max(-1, Math.min(1, up))) * degree,
  }
}
const turn = angle => ((angle + 540) % 360) - 180

// ゆっくり動かすときは手ぶれを抑え、速く動かすほど遅れを減らす（1€フィルター）。
function steady() {
  let value, speed = 0
  const blend = (cutoff, dt) => 1 - Math.exp(-2 * Math.PI * cutoff * dt)
  return (next, dt) => {
    if (value === undefined) return value = next
    speed += ((next - value) / dt - speed) * blend(3, dt)
    return value += (next - value) * blend(1.3 + 0.32 * Math.abs(speed), dt)
  }
}

/** 姿勢を画面上の位置に変える。位置は中央が0、左右の端が±1。上下も同じ縮尺で、下を正とする。 */
export function aim() {
  let center, last, since, calm, smoothX, smoothY
  function settle(yaw, pitch) {
    center = { yaw, pitch }
    smoothX = steady()
    smoothY = steady()
  }
  function reset() {
    center = last = since = calm = undefined
  }
  function update(pose, now, tall = 9 / 16) {
    const { yaw, pitch } = heading(pose)
    if (Math.abs(pitch) > (center ? leave : enter)) return reset()
    const dt = Math.min(0.1, Math.max(0.004, (now - (last?.now ?? now - 16)) / 1000))
    const moved = last ? Math.hypot(turn(yaw - last.yaw), pitch - last.pitch) / dt : Infinity
    last = { yaw, pitch, now }
    if (!center) {
      // 画面に向けて手が落ち着いた所を中央にする。動かし続けていても0.8秒で出す。
      since ??= now
      if (moved > 30) calm = undefined
      else calm ??= now
      if (now - since < 800 && !(now - calm >= 160)) return
      settle(yaw, pitch)
    }
    // 端を大きく越えたら中央を引き寄せ、戻し始めたときにすぐ動くようにする。
    const pull = (angle, limit) => angle - Math.max(-limit, Math.min(limit, angle))
    center.yaw += pull(turn(yaw - center.yaw), halfWidth + slack)
    center.pitch += pull(pitch - center.pitch, halfWidth * tall + slack)
    const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value))
    return {
      x: clamp(smoothX(turn(yaw - center.yaw), dt) / halfWidth, 1),
      y: clamp(-smoothY(pitch - center.pitch, dt) / halfWidth, tall),
    }
  }
  return {
    update, reset,
    recenter() { if (center && last) settle(last.yaw, last.pitch) },
  }
}

const controls = 'button, select, label:has(input), input:not([type="radio"])'
const magnet = 34 // ボタンの外側でも、この距離までは吸い付く
const grip = 16 // 選んだボタンからは、この距離だけ余分に離れるまで外さない
const usable = control => !(control.control ?? control).matches(':disabled')

function distance({ left, right, top, bottom }, x, y) {
  return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
}

/** 画面に出すポインター。選んだボタンが変わると tick を呼ぶ。 */
export function screenPointer(tick) {
  const node = document.querySelector('#pointer')
  const tracker = aim()
  let goal, spot, target, held, layer

  // 確認画面などが重なっているときは、いちばん手前だけを操作する。
  function front() {
    const open = [...document.querySelectorAll('dialog[open]')]
    return open.find(dialog => {
      const { left, top, width, height } = dialog.getBoundingClientRect()
      return dialog.contains(document.elementFromPoint(left + width / 2, top + height / 2))
    }) ?? open.at(-1) ?? document.body
  }
  function control(x, y, scope) {
    const found = document.elementFromPoint(x, y)?.closest(controls)
    return found && scope.contains(found) && usable(found) ? found : undefined
  }
  function find(scope) {
    const { x, y } = spot
    const direct = control(x, y, scope)
    if (direct) return direct
    let best, nearest = magnet
    for (const item of scope.querySelectorAll(controls)) {
      if (!usable(item) || !item.checkVisibility({ visibilityProperty: true })) continue
      const box = item.getBoundingClientRect()
      const gap = distance(box, x, y) - (item === target ? grip : 0)
      if (gap >= nearest || control(box.left + box.width / 2, box.top + box.height / 2, scope) !== item) continue
      nearest = gap
      best = item
    }
    return best
  }
  function choose(next) {
    if (next === target) return
    target?.classList.remove('aimed')
    target = next
    node.classList.toggle('on', !!target)
    if (!target) return
    target.classList.add('aimed')
    // モードとステージは、マウスと同じように指した項目を選択中にする。
    if (target.closest('#menu, #stages, #levels')) target.focus({ preventScroll: true })
    tick()
  }
  function slide() {
    const { left, width } = held.getBoundingClientRect(), knob = 20
    const ratio = Math.max(0, Math.min(1, (spot.x - left - knob / 2) / (width - knob)))
    const value = String(Math.round(Number(held.min) + ratio * (held.max - held.min)))
    if (held.value === value) return
    held.value = value
    held.dispatchEvent(new Event('input', { bubbles: true }))
  }
  function release() {
    if (!held) return
    held.dispatchEvent(new Event('change', { bubbles: true }))
    held = undefined
  }
  function hide() {
    release()
    choose()
    goal = spot = layer = undefined
    if (node.matches(':popover-open')) node.hidePopover()
  }
  return {
    get shown() { return !!spot },
    move(pose, now) {
      goal = tracker.update(pose, now, innerHeight / innerWidth)
      if (!goal) hide()
    },
    recenter: tracker.recenter,
    press(down) {
      node.classList.toggle('down', down)
      if (!down) return release()
      if (!spot || !target?.isConnected) return
      if (target.type === 'range') {
        held = target
        return slide()
      }
      if (target.tagName === 'SELECT') {
        // 選択肢の一覧はスマホから開けないので、押すたびに次へ進める。
        target.selectedIndex = (target.selectedIndex + 1) % target.length
        target.dispatchEvent(new Event('change', { bubbles: true }))
      } else if (target.tagName === 'INPUT') target.focus()
      else target.click()
    },
    draw(dt) {
      if (!goal) return
      const x = (1 + goal.x) * innerWidth / 2, y = innerHeight / 2 + goal.y * innerWidth / 2
      // 受信の間隔が揺れても、画面の更新ごとに滑らかに動かす。
      const follow = 1 - Math.exp(-dt / 0.016)
      spot = spot ? { x: spot.x + (x - spot.x) * follow, y: spot.y + (y - spot.y) * follow } : { x, y }
      const scope = front()
      if (layer !== scope || !node.matches(':popover-open')) {
        // 後から開いた画面よりも手前に出し直す。
        if (node.matches(':popover-open')) node.hidePopover()
        node.showPopover()
        layer = scope
      }
      node.style.translate = `${spot.x}px ${spot.y}px`
      if (held) slide()
      else choose(find(scope))
    },
    stop() {
      tracker.reset()
      hide()
      node.classList.remove('down')
    },
  }
}
