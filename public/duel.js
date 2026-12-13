import { cutReach, cutLimit, cutFloor, scoopLimit, flight, gameOver, playerServes, serve, toss, turnLeadMs, withinReach } from './physics.js'

// 球は最後に打った人の座標で1個だけ進める。相手から見ると左右も奥行きも逆になる。
export class Duel {
  constructor(events = {}) {
    this.challenge = false
    this.events = events
    this.restart()
  }

  restart() {
    this.score = [0, 0]
    this.resetBall()
  }

  get over() { return this.challenge ? this.score.some(Boolean) : gameOver(...this.score) }
  get server() { return playerServes(...this.score) ? 0 : 1 }

  resetBall() {
    if (this.over) return
    this.streak = 0
    if (this.challenge) this.events.count?.(this.streak)
    this.phase = 'idle'
    this.source = this.server
    this.ball = { x: 0, y: toss.height(0), z: toss.z }
    this.switched = [null, null]
    this.path = this.pending = undefined
    this.bounced = this.firstBounce = false
    this.events.reset?.()
  }

  position(slot) {
    const { x, y, z } = this.ball
    return slot === this.source ? this.ball : { x: -x, y, z: -z }
  }

  turn(slot, face) {
    this.switched[slot] = face
    if (this.phase === 'flight' && this.pending?.slot === slot) this.pending = undefined
  }

  toss(slot, now) {
    if (this.phase !== 'idle' || slot !== this.server) return
    this.phase = 'toss'
    this.since = now
  }

  swing(slot, shot, now) {
    this.advance(now)
    const serving = this.phase === 'toss'
    if (serving) {
      if (slot !== this.server || this.pending || Math.abs(shot.brush) >= 0.85) return
    } else if (this.phase !== 'flight' || slot === this.source) return
    this.pending = undefined
    const correct = shot.direction === (shot.face === 'front' ? -1 : 1)
    if (correct && serving) {
      const age = toss.time((now - this.since) / 1000, true)
      if (age >= toss.reach) return this.hit(slot, shot, now)
      if (age >= toss.start) {
        const contact = this.since + 1000 * toss.reach / toss.time(1, true)
        this.pending = { slot, shot, start: now, contact }
        return
      }
    } else if (correct && this.path?.result === 'イン') {
      if (this.bounced && this.canReach(slot, shot)) return this.hit(slot, shot, now)
      const contact = this.since + this.path.impact * 1000
      if (!this.bounced && shot.face === this.switched[slot] && contact - now <= turnLeadMs) {
        this.pending = { slot, shot, start: now, contact }
        return
      }
    }
    this.events.miss?.(slot, shot, now)
  }

  canReach(slot, shot) {
    const minY = 0.7 + cutReach(shot.brush) * (cutFloor - 0.7)
    return this.ball.y >= minY && withinReach(shot, -this.ball.z, this.switched[slot], scoopLimit)
  }

  hit(slot, shot, now) {
    const pos = this.position(slot)
    if (this.phase === 'toss') {
      this.path = serve(pos.y, shot, { keepIn: true })
    } else {
      const { impact, receiveAt, vx } = this.path
      const timing = (receiveAt - (now - this.since) / 1000) / (receiveAt - impact)
      this.path = flight(pos, -vx, shot, Math.max(-1, Math.min(1, timing)))
    }
    this.phase = 'flight'
    this.ball = pos
    this.source = slot
    this.since = now
    this.firstBounce = this.bounced = false
    this.switched[slot] = this.pending = undefined
    this.events.hit?.(slot, shot, pos, now)
  }

  point(winner, now) {
    this.phase = 'point'
    this.pending = undefined
    this.pointAt = now
    if (winner !== null) this.score[winner]++
    this.events.point?.(winner, now)
  }

  advance(now) {
    if (this.phase === 'idle') return
    const t = Math.max(0, (now - this.since) / 1000)
    if (this.phase === 'point') {
      if (!this.over && now - this.pointAt >= 1100) return this.resetBall()
      this.ball = this.path.at(Math.min(t, (this.pointAt - this.since) / 1000 + 0.45))
      return
    }
    if (this.phase === 'toss') {
      const age = toss.time(t, true)
      if (age > toss.end) return this.resetBall()
      this.ball.y = toss.height(age)
      if (this.pending && age >= toss.reach) {
        this.ball.y = toss.height(toss.reach)
        this.hit(this.source, this.pending.shot, now)
      }
      return
    }

    const p = this.path
    this.ball = p.at(t)
    if (!this.firstBounce && p.first !== undefined && t >= p.first) {
      this.firstBounce = true
      this.events.bounce?.()
    }
    if (t < p.impact) return
    if (!this.bounced) {
      this.bounced = true
      if (['イン', 'レット', '自陣に落下'].includes(p.result)) this.events.bounce?.()
      if (p.result === 'レット') return this.point(null, now)
      if (p.result !== 'イン') return this.point(1 - this.source, now)
      // サーブだけは相手コートに届く前に自陣でバウンドする。
      if (this.challenge && !this.firstBounce) {
        this.streak++
        this.events.count?.(this.streak)
      }
    }
    // 描画が飛んでも2バウンド目の位置で台に入ったか判定する。
    if (t >= p.second) {
      const next = p.at(p.second)
      if (Math.abs(next.z) <= 2.5 && Math.abs(next.x) <= 1.6) {
        this.events.bounce?.()
        return this.point(this.source, now)
      }
    }
    if (-this.ball.z > cutLimit || Math.abs(this.ball.x) > 3.5 || this.ball.y < cutFloor)
      return this.point(this.source, now)
    if (this.pending) {
      const { slot, shot, contact } = this.pending
      this.pending = undefined
      if (now - contact <= 50 && this.canReach(slot, shot)) this.hit(slot, shot, now)
    }
  }
}
