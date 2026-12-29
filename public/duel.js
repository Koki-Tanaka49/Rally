import { nearHand, reverseSwing, cueLeadMs, perfectTimeMs, perfectReturn, playerRoll, rollMiss, reachDirection, stretchLob, isWideSave, smashLeadMs, contactTime, smashInput, paddleRadius, scoopThreshold, smashPreview, smashWindow, isCut, strongDrive, cutReach, cutLimit, cutFloor, scoopLimit, flight, gameOver, playerServes, serve, toss, returnLeadMs, balkMs, withinReach } from './physics.js'

const duelMargin = 0.36
const lobSlack = 0.32
const armReach = shot => 1.08 + paddleRadius * cutReach(shot.brush)

// 球は最後に打った人の座標で1個だけ進める。相手から見ると左右も奥行きも逆になる。
export class Duel {
  constructor(events = {}) {
    this.challenge = false
    this.trial = undefined // ラリーチャレンジで発動中のギミック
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
    this.receiverX = 0
    this.streak = this.whiffs = 0
    this.balkUntil = undefined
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
  }

  toss(slot, now) {
    if (this.phase !== 'idle' || slot !== this.server) return
    this.phase = 'toss'
    this.since = now
    this.events.toss?.()
  }

  // 前の打点から相手の打球後に移動できた距離。残りは腕を伸ばして拾う。
  stance(target, now) {
    if (this.challenge || this.path?.smashAt !== undefined) return target
    const step = 3.4 * Math.max(0, (now - this.since) / 1000 - 0.04)
    return this.receiverX + Math.max(-step, Math.min(step, target - this.receiverX))
  }

  rollDirection(x, at = this.pending?.contact ?? this.since + this.path?.receiveAt * 1000) {
    if (!this.challenge && Math.abs(x - this.stance(x, at)) <= lobSlack) return 0
    return playerRoll(this.receiverX, x, this.challenge, this.path)
  }

  smashPreview(now) {
    if (this.challenge || this.phase !== 'flight' ||
        !smashPreview(this.path, (now - this.since) / 1000, duelMargin)) return false
    const x = -this.path.at(this.path.smashAt).x
    return Math.abs(x - this.stance(x, this.since + this.path.smashAt * 1000)) <= lobSlack
  }

  // スマッシュの合図は表・裏どちらの横振りでも強打できる位置だけに出す。
  smashCue(now, receiver = this.position(1 - this.source)) {
    if (this.phase !== 'flight' || this.challenge) return false
    const bounce = this.since + this.path.impact * 1000
    if (now < bounce) {
      if (now < bounce - smashLeadMs || this.path.smashAt === undefined) return false
      const contact = contactTime({ face: 'front', direction: -1 }, now, bounce, this.since + this.path.receiveAt * 1000)
      const { x, z } = this.path.at((contact - this.since) / 1000)
      return Math.abs(-x - this.stance(-x, contact)) <= lobSlack &&
        withinReach({ face: 'front', brush: 0 }, -z, null, scoopLimit, cutLimit, duelMargin)
    }
    if (!this.smashWindow(now)) return false
    const { x, z } = receiver
    const descending = (now - this.since) / 1000 >= this.path.smashAt && this.smashPreview(now)
    return Math.abs(x - this.stance(x, now)) <= lobSlack && (descending
      ? z <= scoopLimit
      : withinReach({ face: 'front', brush: 0 }, z, null, scoopLimit, cutLimit, duelMargin))
  }

  smashWindow(now) {
    return !this.challenge && this.phase === 'flight' && smashWindow(this.path, (now - this.since) / 1000)
  }

  queueSwing(slot, shot, now, contact, start = now) {
    // 再入力は、腕の動きだけを継続する。
    const motionStart = this.pending?.motionStart ?? now
    this.pending = { slot, shot, start, motionStart, contact }
  }

  get perfectAt() {
    const { impact, receiveAt, second } = this.path
    return this.since + perfectTimeMs(impact, receiveAt, second)
  }

  swing(slot, shot, now, lag = 0) {
    this.advance(now)
    if (shot.nearOnly) {
      if (this.phase !== 'flight' || slot === this.source || !this.bounced || this.pending) return
      const age = (now - lag - this.since) / 1000
      if (age < this.path.impact || !nearHand(-this.path.at(age).z) || !this.canReach(slot, shot, now)) return
    }
    const serving = this.phase === 'toss'
    if (serving) {
      if (slot !== this.server || !toss.canHit(shot)) return
    } else if (this.phase !== 'flight' || slot === this.source) return
    if (serving) {
      const age = toss.time((now - this.since) / 1000, true)
      if (age >= toss.reach) return this.hit(slot, shot, now)
      if (age >= toss.start) {
        const contact = this.since + toss.reachMs
        this.queueSwing(slot, shot, now, contact)
        return
      }
    } else if (this.path.result === 'イン') {
      const bounce = this.since + this.path.impact * 1000
      // 高く跳ねて打ち返せる球は、スマッシュのチャンスを最後まで残す。
      const fastSmash = !this.challenge && this.path.isSmash && this.path.smashAt === undefined
      const extra = this.alignedSmashReturn(shot) ? 40 : 0
      const { trial } = this
      const lead = fastSmash ? cueLeadMs + extra : trial?.window.lead ?? returnLeadMs
      // 通信分は振ったタイミングにだけ反映し、球・足・確定済みの得点は戻さない。
      const inputAt = now - lag
      const late = trial && inputAt > this.since + this.path.receiveAt * 1000 + trial.window.late
      if (trial && now < this.balkUntil) return
      if (!late && inputAt >= bounce - lead && (!fastSmash || inputAt <= this.perfectAt + 120 + extra)) {
        const contact = contactTime(shot, now, bounce, this.since + this.path.receiveAt * 1000)
        if (!this.bounced || contact > now) {
          this.queueSwing(slot, shot, now, contact, inputAt)
          return
        }
        this.pending = undefined
        return this.hit(slot, shot, now, inputAt)
      }
    }
    if (shot.nearOnly) return
    // ギミック中に振り回し続けても当たらないよう、2度目の空振りからは構え直す時間を取る。
    if (this.trial && !serving && ++this.whiffs > 1) this.balkUntil = now + balkMs
    this.events.miss?.(slot, shot, now)
  }

  alignedSmashReturn(shot) {
    return !this.challenge && this.path.isSmash && this.path.smashAt === undefined && !reverseSwing(shot)
  }

  get canSmashInput() {
    return smashInput(this.pending, this.since + this.path.impact * 1000)
  }

  canReach(slot, shot, now) {
    const minY = 0.7 + cutReach(shot.brush) * (cutFloor - 0.7)
    const x = this.position(slot).x
    return Math.abs(x - this.stance(x, now)) <= armReach(shot) && this.ball.y >= minY &&
      (withinReach(shot, -this.ball.z, this.switched[slot], scoopLimit, cutLimit, this.challenge ? 0 : duelMargin) ||
        (!isCut(shot, this.path) && this.canSmashInput && strongDrive(shot) && this.smashCue(now)))
  }

  hit(slot, shot, now, inputAt = this.pending?.start ?? now) {
    const pos = this.position(slot)
    let rollDirection = 0, stretch = 0, closeSave = false
    const cut = isCut(shot, this.path)
    if (this.phase === 'toss') {
      this.path = serve(pos.y, shot, { keepIn: true })
    } else {
      const { impact, receiveAt, vx } = this.path
      const timing = (receiveAt - (now - this.since) / 1000) / (receiveAt - impact)
      const dx = pos.x - this.stance(pos.x, now)
      const gap = Math.abs(dx)
      const beyond = gap - armReach(shot)
      const roll = this.rollDirection(pos.x, now)
      // 台外の打点にも届く範囲は、横転を見せる距離と分ける。
      const limit = this.alignedSmashReturn(shot) ? 1.83 : 1.58
      if (beyond > limit || (roll && !this.challenge && rollMiss(this.receiverX, pos.x, this.path))) {
        this.pending = undefined
        const shortfall = Math.max(0.38, beyond - limit)
        this.events.miss?.(slot, shot, now, roll, roll ? pos.x - roll * shortfall : undefined)
        return this.point(this.source, now)
      }
      const stretched = gap > lobSlack && !cut
      const rescue = !this.canReach(slot, shot, now) || stretched
      const smash = !cut && this.canSmashInput && this.smashWindow(now) && strongDrive(shot)
      const lifting = shot.brush >= scoopThreshold || shot.lift > 0.45
      const soft = shot.power < 0.25
      // 低い球をすくう、浮いた球に当てるだけ、強打に押される場合は高く返る。
      const mistimed = !cut && this.path.smashAt === undefined && (
        inputAt < this.since + impact * 1000 - 150 ||
        inputAt > this.perfectAt + 100
      )
      const pressured = this.path.smashAt !== undefined || this.path.isSmash
      const floats = !this.challenge && !(cut && this.path.smashAt !== undefined) && (
        mistimed || (pressured && (soft || lifting)) ||
        (lifting && pos.y < 1.35)
      )
      const defensive = !cut && (!smash || rescue || floats)
      if (beyond > 0 || defensive)
        rollDirection = roll
      if (!rollDirection && defensive && stretched && this.path.smashAt === undefined)
        stretch = reachDirection(this.receiverX, pos.x)
      closeSave = !!rollDirection && (beyond > limit - 0.16 || isWideSave(this.receiverX, pos.x, this.challenge))
      const perfect = !this.challenge && this.path.smashAt === undefined &&
        perfectReturn(shot, inputAt, this.since, impact, receiveAt, this.path.second)
      const stroke = rescue || floats || rollDirection ? 'lob' : smash || perfect ? 'smash' : undefined
      // 打点まで足が届かない分だけ減速する。カットは腕を伸ばして勢いを保てる。
      const strain = rollDirection ? 1 : stroke === 'lob' ? Math.min(1, gap / armReach(shot))
        : Math.min(1, gap / lobSlack) * (1 - cutReach(shot.brush))
      this.receiverX = this.path.at(0).x
      const offset = Math.max(-1, Math.min(1, timing))
      const gust = this.trial?.gust(slot), aimed = this.trial?.aim(shot, pos.x, -vx) ?? shot
      this.path = stretch ? stretchLob(pos, -vx, aimed, offset, gust) : flight(pos, -vx, aimed, offset, stroke, strain, gust)
      if (this.trial) this.path = this.trial.incoming(this.trial.judge(slot, this.path))
    }
    this.phase = 'flight'
    this.ball = pos
    this.source = slot
    this.since = now
    this.firstBounce = this.bounced = false
    this.whiffs = 0
    this.balkUntil = undefined
    this.switched[slot] = this.pending = undefined
    this.events.hit?.(slot, shot, pos, now, rollDirection, cut, closeSave, stretch)
  }

  point(winner, now) {
    if (this.pending) this.events.miss?.(this.pending.slot, this.pending.shot, now)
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
      if (!this.firstBounce) {
        this.streak++
        if (this.challenge) this.events.count?.(this.streak, this.source)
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
    if (this.pending && now >= this.pending.contact) {
      const { slot, shot } = this.pending
      this.hit(slot, shot, now)
    }
  }
}
