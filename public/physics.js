// 台の奥行き5を基準にしたゲーム内の単位。時刻は秒。
export const racketPitch = -10 * Math.PI / 180
export const scoopThreshold = 0.6
const gravity = 17
export const radius = 0.093
const tableY = 1.02 + radius
const netY = 1.397 + radius
const smashHeight = netY + 0.65
export const paddleRadius = 0.328
export const handZ = 2.4
// 自陣で弾んでから、手元の前後ラケット約1枚分で小さな横振りを受け付ける。
export const nearHand = z => Math.abs(z - handZ) <= 2 * paddleRadius
export const returnLeadMs = 200
export const balkMs = 450
export const cueLeadMs = 200
export const smashLeadMs = 80

// 台の左端を1、右端を10とし、台外の打点は最寄りの端として扱う。
const tableHalfWidth = 1.6
const onTableX = x => Math.max(-tableHalfWidth, Math.min(tableHalfWidth, x))
export function edgeRoll(from, to, threshold = 8.5 / 9) {
  const dx = onTableX(to) - onTableX(from)
  return Math.abs(dx) >= 2 * tableHalfWidth * threshold ? Math.sign(dx) : 0
}

export const reachDirection = (from, to) => edgeRoll(from, to, 0.8)

// 通常対戦は台の2から10、協力は1.5から10に相当する距離で飛び込む。
export function playerRoll(from, to, challenge, path) {
  if (path?.smashAt !== undefined) return 0
  return edgeRoll(from, to, (challenge ? 8.5 : 8) / 9)
}

const rollLimitX = 2 * tableHalfWidth - 0.1
export function rollMiss(from, to, path) {
  return path?.smashAt === undefined && Math.abs(onTableX(to) - onTableX(from)) > rollLimitX
}

export function isWideSave(from, to, challenge) {
  return challenge ? edgeRoll(from, to, 0.99) !== 0 : Math.abs(onTableX(to) - onTableX(from)) >= rollLimitX - 0.16
}

export const reverseSwing = shot => shot.direction !== (shot.face === 'front' ? -1 : 1) * (shot.left ? -1 : 1)

// 着台から手元までの2割だけ引きつける。遅い浮き球でも待ちすぎない。
export function contactTime(shot, now, bounce, hand) {
  const earliest = bounce + Math.min(45, Math.max(0, hand - bounce) * 0.2)
  // 強い引きの直後は手元に来るまで本振りを優先する。
  return reverseSwing(shot) ? Math.max(earliest, Math.min(now + 120, hand)) : earliest
}

// 着台直前の横振りも予約できる。球に当たるのは着台後。
export function smashInput(pending, bounce) {
  return !pending || (pending.start >= bounce - smashLeadMs && !reverseSwing(pending.shot))
}

// 白い輪が球に合う時刻。深いサーブでも着台前には重ねない。
export const perfectWindowMs = 50
export function perfectTimeMs(bounce, hand, second = Infinity) {
  // 手元を中心に、受付が着台から2バウンドまでに収まるようにする。
  return Math.min(second * 1000 - perfectWindowMs, Math.max(bounce * 1000 + perfectWindowMs, hand * 1000))
}

export function perfectReturn(shot, inputAt, since, bounce, hand, second) {
  return strongDrive(shot) && !reverseSwing(shot) &&
    Math.abs(inputAt - (since + perfectTimeMs(bounce, hand, second))) <= perfectWindowMs
}

export const scoopLimit = 4.8
export const cutLimit = 5.3
export const cutFloor = 0.5

// 斜め下に切った段階で、真下のカットに近い範囲まで拾える。
export function cutReach(brush, assist = false) {
  const slice = Math.max(0, -brush)
  return 1 - (1 - slice) ** (assist ? 3 : 2)
}

// 通常の横振りは裏の方が体の近くまで引きつけられる。持ち替え時は面の端でも拾う。
export function withinReach(shot, z, switchedFace, scoopFar, cutFar = cutLimit, margin = 0) {
  if (shot.brush >= scoopThreshold) return z <= scoopFar
  const far = shot.face === 'front' ? 3.05 + paddleRadius : 3.7 + paddleRadius / 2
  const extra = shot.face === switchedFace ? paddleRadius + radius + 0.2 : paddleRadius / 2
  const reach = Math.min(far + extra + margin, scoopFar)
  const cut = cutReach(shot.brush, margin > 0)
  return z <= reach + cut * (cutFar - reach)
}

// CPUが反応するまでの秒数、横移動速度、返球が手元に届く秒数、狙う幅、サーブの最低出力。
// steady は、打点での苦しさ（cpuFault）がこれを超えると返球を外す境目。最強は外さない。
export const cpuLevels = {
  easy:   { reaction: 0.075, speed: 1.93, duration: 0.89, width: 1.34, power: 0.68, lobRate: 0.45, steady: 0.75 },
  normal: { reaction: 0.037, speed: 2.94, duration: 0.67, width: 1.53, power: 0.87, lobRate: 0.35, steady: 0.85 },
  hard:   { reaction: 0.021, speed: 3.72, duration: 0.56, width: 1.86, power: 0.95, lobRate: 0.30,
    cornerRate: 0.68, fast: 0.50, slow: 0.79, diveReach: 1.85, steady: 1.25 },
  expert: { reaction: 0.018, speed: 3.90, duration: 0.54, width: 1.98, power: 0.99, lobRate: 0.25,
    cornerRate: 0.85, fast: 0.46, slow: 0.76, diveReach: 2.05, smashDrive: 0.90, rollSmashDrive: 0.75 },
}
export function challengeLevel(streak) {
  if (streak < 15) return cpuLevels.easy
  if (streak < 30) return cpuLevels.normal
  if (streak < 50) return cpuLevels.hard
  return cpuLevels.expert
}

export const bounceAt = 0.75
export const cpuStrokeDuration = 0.39

export const rollLimit = 4

// 振り抜きの後半から、追走よりゆっくりした足運びで中央に戻る。
export function cpuRecoveryX(level, from, seconds, rollStreak = 0) {
  const step = level.speed * (rollStreak === rollLimit ? 0.16 : 0.55) * Math.max(0, seconds - cpuStrokeDuration / 2)
  return Math.sign(from) * Math.max(0, Math.abs(from) - step)
}

// 最強戦の追走は従来の人間（9.6）とCPU（3.9）の中間。復帰は両者ともcpuRecoveryXを使う。
const matchSpeed = 6.75
const matchLimit = 3.5 // 人間の3.1と最強の代表的なスマッシュ守備3.9の中間

export function matchStep(from, to, dt) {
  const step = matchSpeed * dt
  return from + Math.max(-step, Math.min(step, to - from))
}

// プレイヤー側。従来の人間が拾えた台内距離は常に保証し、4連続の直後だけ台外への追加分を使わない。
export function matchReceive(from, to, seconds, path, streak = 0) {
  const distance = Math.abs(to - from)
  const tired = streak === rollLimit
  const reachable = !rollMiss(from, to, path) || (!tired && distance <= matchLimit)
  const run = matchSpeed * Math.max(0, seconds - cpuLevels.expert.reaction)
  const far = playerRoll(from, to, false, path)
  const rollDirection = reachable && distance > run ? far : 0
  return {
    reachable, rollDirection, missRoll: reachable ? 0 : far,
    rollStreak: rollDirection ? (tired ? 1 : streak + 1) : 0,
    closeSave: !!rollDirection && (tired ? isWideSave(from, to, false) : distance > matchLimit - 0.16),
  }
}

// 最強CPUが飛び込みで届く距離。横転するたびに縮み、4回目からmatchLimitを下回る。
const diveLimits = [4.2, 3.9, 3.6, 3.4, 3.2]
const restDistance = 2

// 走力はプレイヤーと同じ。左右に大きく走らされている間は体力が戻らない。
function expertReceive(from, to, seconds, path, fatigue) {
  const distance = Math.abs(to - from)
  const limit = diveLimits[fatigue]
  const run = matchSpeed * Math.max(0, seconds - cpuLevels.expert.reaction)
  const far = playerRoll(from, to, false, path)
  const reachable = !far || distance <= limit
  const rollDirection = reachable && distance > Math.min(run, matchLimit) ? far : 0
  return {
    reachable, rollDirection, missRoll: reachable ? 0 : far,
    rollStreak: rollDirection ? Math.min(rollLimit, fatigue + 1)
      : distance < restDistance ? Math.max(0, fatigue - 1) : fatigue,
    closeSave: !!rollDirection && distance > limit - 0.16,
  }
}

// CPUの通常返球。始点と手元を結び、途中の0.75で弾む。人が打つ球と同じ形の球筋にして返す。
export function drivePath(from, to, startZ, startY, duration) {
  const point = t => {
    const u = t / bounceAt, bounce = (t - bounceAt) / (1 - bounceAt)
    const y = t < bounceAt
      ? startY + (1.12 - startY) * u + 2.35 * u * (1 - u)
      : 1.12 + 0.44 * bounce + 0.27 * bounce * (1 - bounce)
    return { x: from + (to - from) * t, y: Math.max(radius, y), z: startZ + (handZ - startZ) * t }
  }
  return {
    result: 'イン', impact: bounceAt * duration, receiveAt: duration, catchAt: duration,
    second: (bounceAt + (1 - bounceAt) * 0.71 / 0.27) * duration, vx: (to - from) / duration, isSmash: false,
    at(t) {
      const { x, y, z } = point(t / duration)
      return { x, y, z: -z }
    },
  }
}

// 弱・中・強が返球を外す場面。乱数は使わず、走らされた距離、スマッシュの威力、切れたカット、横回転を足した苦しさで決める。
// 守備範囲の6割までに来た普通の球は、どれだけ続いても外さない。
export function cpuFault(level, path, dx, reach) {
  if (!level.steady || path.smashAt !== undefined) return
  const run = Math.max(0, Math.abs(dx) / reach - 0.6) / 0.4
  const smash = path.isSmash ? 0.55 : 0
  const cut = 0.6 * Math.min(1, path.slice ?? 0)
  const curl = 0.45 * Math.min(1, Math.abs(path.spin ?? 0) / 0.9)
  if (run + smash + cut + curl <= level.steady) return
  // 走らされた側へ腕を伸ばす。スマッシュは振り遅れた側へ、強い横回転は曲がった側へ流れて台を外れる。
  // カットと、遠くでやっと触った球は、持ち上げきれずネットにかかる。
  const lean = run ? Math.sign(dx) : 0
  if (smash) return { side: Math.sign(dx) || 1, lean }
  return { side: curl > Math.max(run, cut) ? Math.sign(path.spin) : 0, lean }
}

// 外れる返球。ネットにかかるか、台の横へ流れる。
function faultPath({ x, y, z }, side) {
  if (!side) return netPath(x, y, -z)
  const hit = gust => flight({ x, y, z: -z }, 0, {
    power: 0.5, direction: x > 0 ? -1 : 1, aim: 0.5, brush: 0, lift: 0.2, sideTilt: 0, twist: 0,
  }, 0, undefined, 0, gust)
  const straight = hit(0)
  return hit(side * (tableHalfWidth + 0.35) - straight.at(straight.impact).x)
}

// 打点からネットの上端の少し下に当たり、手前に落ちる。
function netPath(x, y, z) {
  const impact = z / 6.2, targetX = x * 0.7, hitY = netY - 0.14
  const vy = (hitY - y) / impact + gravity * impact / 2
  return {
    result: 'ネット', impact, receiveAt: impact + 0.6, catchAt: impact + 0.6, second: impact + 1, vx: (targetX - x) / impact, isSmash: false,
    at(t) {
      const after = t - impact
      if (after >= 0) return { x: targetX, y: Math.max(tableY, hitY - gravity * after * after / 2), z: radius + 0.3 * after }
      return { x: x + (targetX - x) * t / impact, y: y + vy * t - gravity * t * t / 2, z: z + (radius - z) * t / impact }
    },
  }
}

export function cpuReceive(level, startX, path, rollStreak = 0, challenge = false, spare = 0) {
  const contact = path.at(path.catchAt)
  const reaction = level.reaction + (path.isSmash ? 0.08 : 0)
  // spare は、風で流された球にもCPUが追いつけるように足す距離。
  const reach = 0.52 + spare + level.speed * Math.max(0, path.catchAt - reaction)
  const dx = contact.x - startX
  const distance = Math.abs(dx)
  // 攻撃に移る余裕は従来の難易度ごとに判断する。
  const stretched = distance > reach - 0.72
  const high = path.smashAt !== undefined
  let missDistance = distance - 0.38
  let defense
  if (level === cpuLevels.expert && !challenge) {
    defense = expertReceive(startX, contact.x, path.catchAt, path, rollStreak)
    // 疲れているほど手前で落ち、ラケットが球に重ならない。
    missDistance = Math.min(diveLimits[rollStreak] - 0.5, missDistance)
  } else {
    const canDive = level.diveReach !== undefined
    const limit = reach + (canDive && rollStreak !== rollLimit ? level.diveReach : 0)
    missDistance = Math.min(limit, missDistance)
    const reachable = distance <= limit
    const far = high ? 0 : edgeRoll(startX, contact.x, (canDive ? 8 : 8.5) / 9)
    const rollDirection = reachable && (canDive ? distance > reach : stretched) ? far : 0
    defense = {
      reachable, rollDirection, missRoll: reachable ? 0 : far,
      closeSave: !!rollDirection && limit - distance < 0.16,
      rollStreak: canDive && rollDirection ? rollStreak + 1 : 0,
    }
  }
  const { reachable, rollDirection, missRoll } = defense
  const stretch = reachable && !high && !rollDirection && stretched ? reachDirection(startX, contact.x) : 0
  // 横転して届いた球は、今までどおり高く浮かせて返す。
  const fault = reachable && !rollDirection && !challenge ? cpuFault(level, path, dx, reach) : undefined
  // 奥の右利きの選手から見ると画面左がフォア。中央の球だけ直前の位置で持ち替える。
  const center = Math.max(-0.25, Math.min(0.25, startX * 0.4))
  return {
    reaction,
    forehand: contact.x < center,
    ...defense, stretch: fault ? fault.lean : stretch, stretched, fault,
    x: reachable ? contact.x : startX + Math.sign(dx) * (missRoll ? missDistance : reach),
    contact,
  }
}

export function cpuReturn(level, receive, path, challenge, random, smashOnly = false, rolled = false) {
  const { contact, reachable, stretched, rollDirection } = receive
  if (receive.fault) return faultPath(contact, receive.fault.side)
  const expert = level === cpuLevels.expert
  const attacking = expert || (challenge && level === cpuLevels.hard)
  const loose = attacking && contact.y >= 1.8 && Math.abs(contact.x) < 0.85
  const attack = !stretched && path.first === undefined && !path.isSmash && path.smashAt === undefined &&
    (loose || (expert && rolled) || random >= (expert ? 0.75 : 0.9))
  const high = smashWindow(path, path.catchAt) && (expert || (!stretched && contact.y >= smashHeight))
  const ready = !rollDirection && !receive.stretch
  if (reachable && (smashOnly || (ready && (!challenge || attacking) && (attack || high)))) {
    // 相手が中央に戻っても直前の打点を覚えておき、空いた側へ打ち込む。
    const side = attacking || smashOnly ? Math.sign(path.at(0).x) : 0
    const direction = -side || (contact.x > 0 ? -1 : 1)
    const smash = sideTilt => flight({ ...contact, z: -contact.z }, path.vx, {
      power: 1, direction, aim: 0.5, brush: 0, lift: 0, sideTilt, twist: 0,
    }, 0, 'smash')
    const aimed = smash(attacking || smashOnly ? direction * (expert || smashOnly ? 0.43 : 0.29) : 0)
    if (aimed.result === 'イン') return aimed
    if (smashOnly || high) return smash(0)
  }
  if (path.smashAt !== undefined) return
  if (expert && ready && !stretched && !path.isSmash && path.first === undefined) return
  return cpuLob(level, receive, challenge, random, path.isSmash)
}

// 球の左右は画面のまま、奥行きだけCPUから見た向きにする。
export function cpuLob(level, receive, challenge, random, smash = false) {
  if (!receive.reachable || (challenge && !receive.rollDirection && !receive.stretch)) return
  const practice = level === cpuLevels.easy || level === cpuLevels.normal
  // 最強は横転しながらでもスマッシュを低く返せる。腕が伸びきったときは必ず浮く。
  const lob = level === cpuLevels.expert && smash && !challenge && !receive.stretch
    ? random >= (receive.rollDirection ? level.rollSmashDrive : level.smashDrive)
    : receive.rollDirection || receive.stretch || (practice && receive.stretched) || random < level.lobRate
  if (!lob) return
  const { x, y, z } = receive.contact
  return flight({ x, y, z: -z }, 0, {
    power: 0.5, direction: x > 0 ? -1 : 1, aim: 0.5, brush: 0, lift: 0, sideTilt: 0, twist: 0,
  }, 0, 'lob', receive.rollDirection ? 1 : 0)
}

export function smashWindow(path, seconds) {
  return path?.smashAt !== undefined && seconds >= path.impact && seconds < path.second
}

// 浮き球は斜め下約39度からカットを優先し、実際のこすり量はそのまま使う。
export function isCut(shot, path) {
  return shot.brush <= (path?.smashAt !== undefined ? -0.5 : -scoopThreshold)
}

export function strongDrive(shot) {
  return shot.power >= 0.25 && Math.abs(shot.brush) < scoopThreshold
}

export function smashPreview(path, seconds, margin = 0) {
  if (path?.smashAt === undefined || seconds >= path.second) return false
  return withinReach({ face: 'front', brush: 0 }, -path.at(path.smashAt).z, null, scoopLimit, cutLimit, margin)
}

// 通常返球は打つ瞬間にコースと到達時刻を一度だけ決める。
export function cpuDrive(level, from, receiverX, challenge, aim, pace, corner, { lastX = receiverX, lastDuration, counter, rolled } = {}) {
  const expert = level === cpuLevels.expert
  const tactical = expert || (challenge && level === cpuLevels.hard)
  let duration = level.duration
  if (level.cornerRate) {
    // 緩い球で待たせた後や、相手のスマッシュ・横転の直後は速い返球を優先する。
    const press = tactical && (lastDuration === level.slow || rolled || counter)
    if (press || pace < 0.4) duration = level.fast
    else if (pace >= 0.7) duration = level.slow
    if (press) corner = 0
  }
  const position = tactical ? receiverX || lastX : receiverX
  const rate = level.cornerRate ?? (challenge && level === cpuLevels.normal ? 0.32 : 0)
  if (rate && (position || tactical)) {
    // 戻り始めた相手には、ときどき直前と同じ側を突く。
    const repeat = expert && Math.abs(lastX) > 0.8 && (challenge || Math.abs(receiverX) < Math.abs(lastX)) && corner >= rate
    if (corner < rate || repeat) {
      const right = repeat ? lastX > 0 : position ? position < 0 : aim >= 0.5
      const inset = aim * 0.14
      aim = right ? 1 - inset : inset
    }
  }
  return { duration, x: cpuAim(level, from, aim) }
}

export function cpuAim(level, from, random) {
  // 強・最強は中央も狙いつつ、左右の端へ打ち分ける頻度を上げる。
  const u = 2 * random - 1
  const target = (level.cornerRate ? u * (1.5 - 0.5 * u * u) : u) * level.width
  // 台の外で拾ったときも、手元までの75%の位置で台に弾むコースに収める。
  const offset = from * (1 - bounceAt)
  return Math.max((-1.55 - offset) / bounceAt, Math.min((1.55 - offset) / bounceAt, target))
}

// 1ゲームのシングルス。プレイヤーが先攻、デュースでは1点ごとに交替。
export function playerServes(score, cpuScore) {
  const total = score + cpuScore
  return (total < 20 ? Math.floor(total / 2) : total) % 2 === 0
}

export function gameOver(score, cpuScore) {
  return Math.max(score, cpuScore) >= 11 && Math.abs(score - cpuScore) >= 2
}

// エンドラインの後ろで、手のひらから毎回同じ初速で真上に投げる。
const release = 1.62
const tossSpeed = 9
function descendingAt(y) {
  return (tossSpeed + Math.sqrt(tossSpeed ** 2 - 2 * gravity * (y - release))) / gravity
}
const tossRate = 0.9
const reach = descendingAt(2.58)
export const toss = {
  // トスの上振りと手を下ろす動きは除き、黒い面を上に向けたカットは受け付ける。
  canHit: ({ face, brush, lift }) => Math.abs(brush) < 0.85 || (face === 'back' && brush < 0 && lift > 0.42),
  z: 2.72,
  // 早振りは従来の打点まで待ち、そこを過ぎた球だけゆっくり落とす。
  time(seconds, player) {
    if (!player) return seconds
    const age = seconds * tossRate
    return age <= reach ? age : reach + (age - reach) * 0.4
  },
  height: t => Math.max(radius, release + tossSpeed * t - gravity * t * t / 2),
  start: 0.35 * tossRate,
  reachMs: 1000 * reach / tossRate,
  reach,
  end: descendingAt(tableY),
}

// 端を狙うサーブだけ、強さや傾きの差を残しつつ台の内側に収める。
function softenEdge(value, start, margin) {
  return value <= start ? value : start + margin * Math.tanh((value - start) / margin)
}

// サーバー側を+Zとして、打点→自陣→相手コートを重力の等しい放物線でつなぐ。
export function serve(y, { direction, power, aim, sideTilt, twist, lift }, { keepIn = false } = {}) {
  const firstZ = 1.25 + 0.25 * power
  const speed = 4.95 + 1.55 * power + 0.35 * aim - 0.42 * lift
  const first = (toss.z - firstZ) / speed
  const forward = speed * 0.89
  const targetDepth = 1.18 + 0.8 * power + 0.24 * aim + 0.25 * lift +
    Math.max(0, lift - 0.5) - Math.max(0, -lift - 0.46)
  const depth = keepIn ? softenEdge(targetDepth, 2.1, 0.25) : targetDepth
  const net = first + firstZ / forward
  const land = net + depth / forward
  // 人のサーブはラリーと同じ感度で左右を狙い、両端で滑らかに抑える。
  const targetX = direction * (0.64 + 0.42 * power - 0.25 * aim) +
    (keepIn ? 4.1 : 0.78) * sideTilt
  const vx = (keepIn ? Math.sign(targetX) * softenEdge(Math.abs(targetX), 1.2, 0.3) : targetX) / land
  // 自陣のバウンド後に曲がり、狙った位置で着台してから横に抜ける。
  const curve = twist * 0.42
  const reboundX = vx + curve / (land - first)
  function horizontal(t) {
    if (t <= first) return vx * t
    if (t >= land) return vx * land + reboundX * (t - land)
    const u = (t - first) / (land - first)
    return vx * t + curve * u * (u - 1)
  }
  const arc = t => tableY + gravity * (t - first) * (land - t) / 2
  const inBounds = depth <= 2.5 && Math.abs(vx * land) <= tableHalfWidth
  const touches = arc(net) <= netY
  // ネット上端をかすめて台に入る場合だけレット。深く当たればネットで落ちる。
  const blocked = arc(net) < netY - 0.035
  const result = blocked ? 'ネット' : !inBounds ? 'アウト' : touches ? 'レット' : 'イン'
  const impact = blocked ? net : land
  const rebound = gravity * (land - first) * 0.38
  const receiveAt = land + (handZ - depth) / forward
  const catchAt = Math.max(land + 0.1, receiveAt)
  function at(t) {
    if (t < first) return {
      x: vx * t,
      y: y + (tableY - y) * t / first + gravity * t * (first - t) / 2,
      z: toss.z - speed * t,
    }
    if (blocked && t >= net) return {
      x: horizontal(net), y: Math.max(tableY, arc(net) - gravity * (t - net) ** 2 / 2), z: radius,
    }
    const after = t - land
    const z = firstZ - forward * (t - first)
    let h = arc(t)
    if (after >= 0 && inBounds) h = tableY + rebound * after - gravity * after ** 2 / 2
    else if (touches && t > net && t < land) h += (t - net) * (land - t)
    const x = horizontal(t)
    const above = Math.abs(z) <= 2.5 && Math.abs(x) <= tableHalfWidth
    return { x, y: Math.max(above && inBounds ? tableY : radius, h), z }
  }
  const second = land + 2 * rebound / gravity
  return { result, first, impact, receiveAt, catchAt, second, vx: reboundX, at }
}

// 伸びきった腕では面を伏せても上に弾く。
export function stretchLob(pos, incomingX, shot, timing, gust) {
  return flight(pos, incomingX, { ...shot, lift: Math.max(-0.5, shot.lift) }, timing, 'lob', 0, gust)
}

// 面をこれより横へ向けると、着地点が台の外へ伸び始める。
// 中央から、または端から逆の角へは、強くひねらない限りほぼ台に収まる。端から同じ側へは早めに外れる。
// 面と同じ向きにひねるほど、どこからでも外れやすくなる。
function sideLimit(x, sideTilt, twist) {
  const u = x * sideTilt > 0 ? Math.max(0, Math.min(1, (Math.abs(x) - 0.5) / 0.8)) : 0
  const outward = u * u * (3 - 2 * u)
  const curl = Math.max(0, twist * Math.sign(sideTilt))
  return 0.9 - 0.28 * outward - (0.06 + 0.06 * outward) * curl
}

// gust は横風で着地点が流される距離。進むほど強く曲がる。
export function flight({ x, y, z }, incomingX, shot, timing = 0, stroke, strain = 0, gust = 0) {
  const { direction, power, aim, sideTilt, twist } = shot
  // スマッシュ成立時は斜めの振りでも横振りと同じ速さで弾ませる。
  const brush = stroke === 'smash' ? 0 : (shot.brush ?? 0)
  // 打ち始めの面を維持し、打球面は相手側（-Z）として既定の前傾を加える。
  const facing = Math.sqrt(Math.max(0, 1 - shot.lift ** 2 - sideTilt ** 2))
  const lift = shot.lift * Math.cos(racketPitch) + facing * Math.sin(racketPitch)
  // 面を伏せると速く、開くと山なり。普通の構えではネットに余裕を持たせる。
  const driveSpeed = Math.max(3.75, 3.9 + 2.1 * power + 0.6 * aim - 1.35 * lift)
  const driveDepth = 1.12 + 0.78 * power + 0.25 * aim + 1.02 * lift
  // すくい上げは、後ろからでも台に届くよう滞空時間から前進速度を決める。
  const up = Math.max(0, brush)
  const slice = Math.max(0, -brush)
  const scoop = Math.min(1, up / scoopThreshold)
  const vertical = scoop + slice
  const cutDepth = 1.05 + 0.65 * power + 0.25 * aim + 0.48 * lift
  const cutTime = 0.83 + 0.09 * up + 0.08 * lift - 0.04 * aim
  const drive = driveSpeed * (1 + 0.06 * timing)
  // 切るほど前進を抑える。後ろで拾う時は台に届く速さを確保する。
  const sliceSpeed = Math.max(drive * 0.68, (z + cutDepth) / Math.min(1.01, cutTime + 0.18))
  const maxDepth = 2.48
  const netClearance = netY + (stroke === 'smash' ? 0.025 : 0.055)
  let speed = drive * (1 - vertical) + (z + cutDepth) / cutTime * scoop + sliceSpeed * slice
  // 走りながらの返球は前進が弱まり、同じ深さまで少し高い弧で運ぶ。
  speed *= 1 - 0.1 * strain
  if (stroke === 'lob') speed = (z + 1.35) / (1.02 + 0.10 * strain)
  if (stroke === 'smash') {
    // 打点と台の奥を結ぶ直線に、ネットを越すための高さを放物線で加える。
    // 低い打点では先に前進速度を制限し、上向きに打ち上げすぎないようにする。
    const gap = netClearance - (y * maxDepth + tableY * z) / (z + maxDepth)
    speed = gap > 0 ? Math.min(14.4, Math.sqrt(gravity * z * maxDepth / (2 * gap))) : 14.4
  }
  const netTime = z / speed
  const targetDepth = stroke === 'lob' ? 1.35 : stroke === 'smash' ? 1.9 : driveDepth * (1 - vertical) + cutDepth * vertical
  const time = (z + targetDepth) / speed
  // 台より低い位置からは、持ち上げる高さの分だけ初速に余裕を持たせる。
  const launchLimit = stroke === 'lob' ? Infinity : 6.95 + (0.65 + Math.max(0, tableY - y) * 3) * vertical + 1.05 * slice
  const launch = Math.min(launchLimit, (tableY - y) / time + gravity * time / 2)
  const clearance = (netClearance - y) / netTime + gravity * netTime / 2
  // 大きく伏せたときだけ徐々に補助を外す。
  const closed = Math.max(0, -shot.lift - 0.5)
  const vy = Math.max(launch, clearance) - 9 * closed * closed
  const height = (t) => y + vy * t - gravity * t * t / 2
  const down = Math.sqrt(vy * vy + 2 * gravity * (y - tableY))
  const land = (vy + down) / gravity
  // 奥に出る球だけ前進速度を抑える。高さと横回転は打ったときのまま。
  const forwardSpeed = Math.min(speed, (z + maxDepth) / land)
  const net = z / forwardSpeed
  const depth = forwardSpeed * land - z

  // 狙うコースは面を基準にする。打点の左右や滞空時間で狙いがずれすぎないようにする。
  const sweep = direction * (0.38 + 0.38 * power + 0.24 * timing * (1 - vertical)) * (0.85 - 0.5 * aim) * (1 - Math.abs(brush))
  // 軽い横振りにも回転を残し、低い速球で最も強く曲げる。
  const apex = height(Math.max(0, vy) / gravity)
  const fast = Math.max(0, Math.min(1, (Math.min(slice > 0 ? drive : speed, driveSpeed) - 4.9) / 0.48))
  const low = Math.max(0, Math.min(1, (2.75 + 1.1 * slice - apex) / 0.3))
  // 高く浮いたカットでも、横にこすった分は曲げる。
  const spin = twist * (low * (0.25 + 0.75 * fast) * (1 - vertical) + 0.56 * power * slice)
  const rawX = x * 0.28 + incomingX * 0.08 + sweep + sideTilt * 4.1
  // 端の打点ほど、普通の構えの狙いを台の内側に寄せる。
  const edge = Math.max(0, Math.min(2.1, Math.abs(x)) - 0.9)
  const width = 1.54 - 0.05 * edge
  const wide = Math.max(0, Math.abs(sideTilt) - sideLimit(x, sideTilt, twist))
  const landingX = width * Math.tanh(rawX / width) + 7.5 * wide * wide / (1 + 3 * wide) * Math.sign(sideTilt) + gust
  // カットは弱い振りでも手首で横にこすれる。着地点を保ち、空中の弧と着台時の進行方向に反映する。
  // 小さなひねりには敏感に、強くひねるほど増加を緩やかにする。
  const curve = 1.1 * (spin + slice * 2.45 * twist / (1 + 1.2 * Math.abs(twist)))
  const horizontal = (t) => {
    const u = t / land
    return x + (landingX - x) * u + (curve + gust) * u * (u - 1)
  }
  // 描画間隔にかかわらず、ネット通過時と着地時の位置で判定する。
  const netHit = net <= land && Math.abs(horizontal(net)) <= 1.76 + radius &&
    height(net) <= netY
  const onTable = Math.abs(depth) <= 2.5 && Math.abs(landingX) <= tableHalfWidth
  const inside = onTable && depth > 0
  const result = netHit ? 'ネット' : inside ? 'イン' : onTable ? '自陣に落下' : 'アウト'
  const impact = netHit ? net : land
  // 一度弾んだ球をCPUが迎える。浅い球は前に出て取る。
  // 斜め上のドライブは着台後に伸び、すくい上げと下回転は失速する。
  const topspin = power * scoop * (1 - scoop)
  const reboundSpeed = forwardSpeed * (stroke === 'lob' ? 0.6 : 1 + topspin - 0.36 * up - (0.17 + 0.32 * power) * slice)
  const reboundY = down * (stroke === 'lob' ? 0.78 : 0.78 - 0.16 * Math.abs(brush) - 0.08 * lift)
  const reboundX = 0.65 * (landingX - x + curve + gust) / land + spin * 0.85
  // 横に切れる球は、コートの外へ飛び出す前にCPUが迎える。
  const sideTime = (2.2 - Math.sign(reboundX) * landingX) / Math.abs(reboundX)
  const catchAt = land + Math.min(
    0.34, Math.max(0.14, (handZ - depth) / reboundSpeed),
    reboundY * 1.8 / gravity, Math.max(sideTime, (1.36 - depth) / reboundSpeed),
  )
  const receiveAt = land + Math.max(0.05, (handZ - depth) / reboundSpeed)
  const second = land + 2 * reboundY / gravity
  const peak = land + reboundY / gravity
  const peakY = tableY + reboundY ** 2 / (2 * gravity)
  const smashAt = result === 'イン' && peakY >= smashHeight ? peak : undefined
  function at(t) {
    const after = t - impact
    if (after >= 0 && netHit) {
      return {
        x: horizontal(net),
        y: Math.max(tableY, height(net) - gravity * after * after / 2),
        z: radius + 0.3 * after,
      }
    }
    const bounced = after >= 0 && onTable
    let h = bounced
      ? tableY + reboundY * after - gravity * after * after / 2
      : height(t)
    // 浮き球は頂点付近の落差を抑え、着台時の高さと速度は保つ。
    if (smashAt !== undefined && bounced && t < second) {
      const u = (t - peak) / (peak - land)
      h += (peakY - h) * 0.8 * Math.max(0, 1 - u * u) ** 3
    }
    const forward = bounced ? -depth - reboundSpeed * after : z - forwardSpeed * t
    const lateral = bounced ? landingX + reboundX * after : horizontal(t)
    const above = Math.abs(forward) <= 2.5 && Math.abs(lateral) <= tableHalfWidth
    return {
      x: lateral,
      y: Math.max(bounced && above ? tableY : radius, h),
      z: onTable && depth <= 0 ? Math.max(radius, forward) : forward,
    }
  }
  return { result, impact, catchAt, at, spin, slice, receiveAt, second, vx: reboundX, smashAt, isSmash: stroke === 'smash' }
}
