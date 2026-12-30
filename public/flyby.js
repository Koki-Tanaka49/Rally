const speed = 5, start = -19, end = 23, pause = 12
/** 相手の後ろを抜けきった位置。ここより先なら、球を打ち始めてもまっすぐ飛び去る。 */
const clear = 7

/**
 * 旗を引く飛行機の通り道。点が入ってから次の球が出るまでの間（rest）だけ左から入り、右へ抜ける。
 * 途中で球を打ち始めたら、相手の後ろに残らないよう上へ逃げる。
 */
export function flyby() {
  let ready = 0
  const state = {
    shown: false, x: start, lift: 0, climb: 0,
    /** 飛び始めたコマで true を返す。 */
    step(now, dt, rest) {
      const launch = !state.shown && rest && dt > 0 && now >= ready
      if (launch) Object.assign(state, { shown: true, x: start, lift: 0, climb: 0 })
      if (!state.shown) return false
      const away = state.climb > 0 || !rest && state.x < clear
      if (away) state.climb += (1 - state.climb) * (1 - Math.exp(-1.8 * dt))
      state.x += speed * dt
      state.lift += speed * state.climb * dt
      if (state.x > end || state.lift > 9) {
        state.shown = false
        ready = now + pause
      }
      return launch
    },
  }
  return state
}
