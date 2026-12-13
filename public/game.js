import { gripLength, gripHeight, paddleHeight, rubberDepth, rubberOffset, paddle, titleArt } from './equipment.js'
import { Duel } from './duel.js'
import { athlete } from './athlete.js'
import * as T from './three.module.js'
import {
  bounceAt, cpuAim, cpuLevels, cpuReceive, cpuRecoveryX, cpuStrokeDuration,
  cutFloor, cutLimit, scoopLimit, flight, gameOver, paddleRadius, playerServes, racketPitch, serve, toss, turnLeadMs, withinReach,
} from './physics.js'
const $ = (s) => document.querySelector(s)
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(20, 1, 0.1, 80)
const renderer = new T.WebGLRenderer({ canvas: $('canvas'), antialias: true, alpha: true })
const title = titleArt()
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
scene.background = new T.Color(0x050b18)
scene.add(new T.HemisphereLight(0xffffff, 0x7d97d2, 1.6))
const sun = new T.DirectionalLight(0xfff5eb, 2.25)
sun.position.set(-3, 8, 4)
scene.add(sun)
const rim = new T.DirectionalLight(0x82eaff, 3)
rim.position.set(2, 3, -5)
scene.add(rim)
function mesh(geometry, color, x, y, z, parent = scene, alpha = 1) {
  const m = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      color,
      transparent: alpha < 1,
      opacity: alpha,
    }),
  )
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function box(w, h, d, ...args) {
  return mesh(new T.BoxGeometry(w, h, d), ...args)
}
function oval(w, h, d, ...args) {
  const obj = mesh(new T.SphereGeometry(1, 40, 24), ...args)
  obj.scale.set(w, h, d)
  return obj
}
const ink = 0x061320,
  white = 0xe9ffff
// グリッドと照明の反射は静止した室内のテクスチャにまとめる。
function surface(w, h, x, y, z, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = Math.round(1536 * Math.min(1, h / w))
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width / w, canvas.height / h)
  draw(ctx)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }))
  plane.position.set(x, y, z)
  scene.add(plane)
  return plane
}
function glow(ctx, x, y, size, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  ctx.fillStyle = g
  ctx.fillRect(x - size, y - size, 2 * size, 2 * size)
}
function grid(ctx) {
  ctx.fillStyle = '#91d5fe22'
  for (let i = 0; i < 12; i += 0.75) {
    ctx.fillRect(i, 0, 0.008, 12)
    ctx.fillRect(0, i, 12, 0.008)
  }
}
function strip(ctx, x, y, w, h, color) {
  ctx.shadowBlur = 24
  ctx.shadowColor = color
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
  ctx.shadowBlur = 0
}
// コート外周の光帯。台と選手の近くは光量を落とす。
function track(c, radius, width, color, segments = []) {
  c.save()
  c.strokeStyle = color
  c.lineWidth = width
  c.setLineDash(segments)
  c.beginPath()
  c.arc(6, 4.5, radius, 0, 2 * Math.PI)
  c.stroke()
  c.restore()
}
surface(12, 12, 0, 0, 1.5, (c) => {
  c.fillStyle = '#050918'
  c.fillRect(0, 0, 12, 12)
  glow(c, 6, 4.5, 6, '#204974')
  track(c, 3.89, 0.23, '#020817aa')
  track(c, 3.76, 0.012, '#8fb5ed4f')
  track(c, 4.05, 0.014, '#739eef6b')
  track(c, 3.82, 0.03, '#87cbff73', [0.011, 0.06])
  c.shadowBlur = 14
  c.shadowColor = '#00cfff'
  track(c, 3.93, 0.027, '#73edff', [1.76, 0.1, 0.12, 0.078])
  c.shadowBlur = 0
  grid(c)
  for (const s of [-1, 1]) {
    const x = 6 + s * 3.1
    c.save()
    c.translate(x, 0.05)
    c.scale(0.5, 1)
    glow(c, 0, 0, 3.65, '#0869ffe0')
    glow(c, -s * 0.4, 0, 2.2, '#2edcffe6')
    c.restore()
    for (const z of [2.25, 4.5, 6.75]) {
      glow(c, 6 + s * 4.38, z, 1.25, '#2653f27a')
      strip(c, 6 + s * 4.22, z, s * 0.27, 0.018, '#86f8ff')
    }
    for (const z of [2.36, 6.64])
      glow(c, 6 + s * 1.3, z, 0.42, '#020717e8')
  }
  c.save()
  c.translate(6, 4.5)
  c.scale(1, 1.5)
  glow(c, 0, 0, 2.8, '#000715')
  c.restore()
}).rotation.x = -Math.PI / 2
function wall(c) {
  c.fillStyle = '#060b1b'
  c.fillRect(0, 0, 12, 12)
  glow(c, 6, 12, 4.8, '#142746')
  grid(c)
  // 遠い客席を三段の暗い帯にし、間接照明の点を間引いて置く。
  for (let row = 0; row < 3; row++) {
    const y = 10.09 + row * 0.47
    const band = c.createLinearGradient(0, y, 0, y + 0.45)
    band.addColorStop(0, '#030718ad')
    band.addColorStop(1, '#23337694')
    c.fillStyle = band
    c.fillRect(0, y, 12, 0.45)
    for (let i = 0; i < 185; i++) {
      const x = i * 0.065
      if (Math.abs(x - 6) < 1.49 + (11.56 - y) * 0.38) continue
      for (let j = 0; j < 4; j++) {
        const a = Math.sin(i * 127.1 + j * 293.5 + row * 17.1)
        if (a < -0.12) continue
        c.fillStyle = a > 0.997 ? '#acfafa' : a > 0.85 ? '#478ced8a' : '#4682ee38'
        c.fillRect(x, y + 0.08 + j * 0.082, 0.022, 0.029)
      }
    }
    c.fillStyle = '#34598a'
    c.fillRect(0, y + 0.444, 12, 0.008)
  }
  for (const s of [-1, 1]) {
    c.save()
    c.translate(6, 11.56)
    c.scale(s, 1)
    glow(c, 3.15, -1.8, 2.35, '#155aff9c')
    c.save()
    c.transform(1, 0, -0.38, 1, 0, 0)
    for (const x of [1.48, 3.58]) {
      c.fillStyle = '#071228'
      c.fillRect(x - 0.075, -5, 0.15, 5)
      strip(c, x, -4, 0.026, 3.96, '#4b85fe')
      strip(c, x - 0.052, -0.93, 0.016, 0.89, '#46ebed')
    }
    c.restore()
    strip(c, 1.5, -0.04, 2.09, 0.025, '#49dffa')
    for (let i = 0; i < 6; i++) {
      const x = 2.54 + i * 0.218
      strip(c, x, -1.88, 0.165, 0.055, '#d2faff')
      c.fillStyle = '#7deafb'
      c.fillRect(x, -1.78, 0.165, 0.026)
      glow(c, x + 0.08, -1.85, 0.56, '#2587ff62')
    }
    c.restore()
  }
  c.fillStyle = '#080f23'
  c.fillRect(0, 11.57, 12, 0.43)
  strip(c, 0, 11.97, 12, 0.023, '#2778da')
  for (const s of [-1, 1]) {
    glow(c, 6 + s * 3, 11.98, 1.8, '#0c99ff88')
    strip(c, 6 + s * 1.9, 11.947, s * 2.3, 0.033, '#73efff')
  }
}
const backWall = surface(12, 12, 0, 6, -4.5, wall)
for (const s of [-1, 1]) {
  const sideWall = backWall.clone()
  sideWall.position.set(s * 4.5, 6, 1.5)
  sideWall.rotation.y = (-s * Math.PI) / 2
  scene.add(sideWall)
  for (const z of [-1, 1]) {
    box(0.105, 0.89, 0.135, 0x1d3547, s * 1.3, 0.49, z * 2.14)
    box(0.108, 0.025, 0.14, 0x72ecdf, s * 1.3, 0.15, z * 2.14)
    box(0.2, 0.08, 0.23, ink, s * 1.3, 0.04, z * 2.14)
    box(0.065, 0.62, 0.08, 0x172e40, s * 1.083, 0.665, z * 2.14).rotation.z = s * 0.79
  }
  box(0.075, 0.072, 4.26, ink, s * 1.3, 0.43, 0)
}
box(3.2, 0.135, 5, 0x0b202f, 0, 0.91, 0)
box(3.21, 0.015, 5.01, 0x5cefd4, 0, 0.962, 0)
box(3.2, 0.045, 5, 0x087892, 0, 0.997, 0)
surface(3.2, 5, 0, 1.021, 0, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 5)
  g.addColorStop(0, '#139ea7')
  g.addColorStop(0.48, '#075c81')
  g.addColorStop(0.5, '#05374f')
  g.addColorStop(0.58, '#055075')
  g.addColorStop(1, '#097f9c')
  c.fillStyle = g
  c.fillRect(0, 0, 3.2, 5)
  glow(c, 1.3, 4.5, 2, '#2fced63d')
}).rotation.x = -Math.PI / 2
for (const s of [-1, 1]) {
  box(0.029, 0.004, 5, white, 1.576 * s, 1.022, 0)
  box(3.18, 0.004, 0.03, white, 0, 1.022, 2.476 * s)
  box(0.063, 0.47, 0.085, ink, 1.73 * s, 1.16, 0)
  box(0.074, 0.025, 0.09, 0x72ecdf, 1.73 * s, 1.31, 0)
  box(0.185, 0.06, 0.085, ink, 1.64 * s, 0.96, 0)
}
box(0.012, 0.004, 5, white, 0, 1.022, 0)
// ネットの縦糸と横糸を1枚にまとめる。
const net = surface(3.46, 0.34, 0, 1.195, 0, (c) => {
  c.fillStyle = '#03152699'
  c.fillRect(0, 0, 3.46, 0.34)
  c.fillStyle = '#020a12'
  for (let i = 0; i < 77; i++) c.fillRect(i * 0.045, 0, 0.007, 0.34)
  for (let i = 0; i < 8; i++) c.fillRect(0, i * 0.045, 3.46, 0.007)
})
net.material.transparent = true
net.material.depthWrite = false
box(3.52, 0.028, 0.042, white, 0, 1.38, 0)
// 台の高さに柄の断面の半対角ぶんを加える。
const gripFloor = 1.02 + Math.hypot(0.135, 0.105) / 2
// 表の構えでは相手側（−Z）が赤、手前（+Z）が黒。
const court = new T.Group(), cpuSide = new T.Group()
scene.add(court, cpuSide)
const cpu = paddle(-2.52)
// 接地影は足元と一緒に移動させる。
const footShadow = surface(2.4, 1.6, 0, 0.004, 0, (c) => {
  c.scale(1, 0.62)
  glow(c, 1.2, 1.29, 1.18, '#010514fc')
  for (const x of [0.65, 1.75]) glow(c, x, 1.28, 0.48, '#000312')
})
footShadow.rotation.x = -Math.PI / 2
footShadow.material.transparent = true
footShadow.material.depthWrite = false
const cpuShadow = footShadow.clone()
cpuSide.add(cpu, cpuShadow)
const cpuBody = athlete(cpuSide, false, cpu, gripHeight, cpuShadow)
const pitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), racketPitch)
const inversePitch = pitch.clone().invert()
function human(slot) {
  const side = new T.Group()
  side.rotation.y = slot * Math.PI
  court.add(side)
  const player = paddle(2.52)
  const feet = slot ? footShadow.clone() : footShadow
  side.add(player, feet)
  const body = athlete(side, true, player, gripHeight, feet, slot === 0)
  return {
    side, player, body, pose: pitch.clone(), wrist: pitch.clone(),
    swingCenter: new T.Vector3(), contactRotation: new T.Quaternion(),
    hitAt: -Infinity, strikeGripX: 0, gripAngle: 0, swingBrush: 0, backhand: 0, stanceX: 0, stanceZ: 0,
  }
}
const players = [human(0), human(1)]
const home = players[0]
let mode = 'menu'
const ball = oval(0.093, 0.093, 0.093, 0xff8d06, 0, 1.6, -2.35)
ball.material.emissive.setHex(0xff7300)
const shadow = oval(0.11, 0.002, 0.11, ink, 0, 1.03, 0, scene, 0.42)
court.add(ball, shadow)
function resize() {
  const split = mode === 'duel'
  if (mode === 'menu') title.resize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight / (split ? 2 : 1)
  // 奥に飛ぶ球が画面中央へ戻って見えないよう、遠くから狭い画角で撮る。
  camera.position.set(0, 10.5, 20)
  camera.lookAt(0, 0.52, 0)
  camera.fov = Math.max(
    18.6,
    (2 * Math.atan((split ? 0.18 : 0.21) / camera.aspect) * 180) / Math.PI,
  )
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight, false)
}
resize()
addEventListener('resize', resize)
const handZ = 2.4
// 手元を過ぎてからも、台の後ろで球が腰の高さまで落ちる間は拾える。
function scoopFar() {
  // t=1.5 でバウンド後の高さは0.82。速い球はその前に画面手前の限界に達する。
  return Math.min(scoopLimit, T.MathUtils.lerp(startZ, handZ, 1.5))
}
function cutFar() {
  // サーブはラリーと異なる放物線で落ちる。床付近では延長しない。
  if (cpuServe) return ball.position.y < cutFloor ? scoopFar() : cutLimit
  return Math.min(cutLimit, T.MathUtils.lerp(startZ, handZ, 1.56))
}
const points = $('#points')
const result = $('#result')
const restart = $('#restart')
const difficulty = $('#difficulty')
const selectedLevel = () => cpuLevels[difficulty.querySelector(':checked').value]
// クリック後はすぐに↑とスペースで打てる。Tabで選択中はラジオボタンのキー操作を優先。
difficulty.onclick = e => {
  if (e.detail && e.target.matches('input')) e.target.blur()
}
const music = $('#music')
const audio = $('audio')
audio.volume = 0.42
music.onclick = async () => {
  if (!audio.paused) return audio.pause()
  try {
    await audio.play()
  } catch (error) {
    if (error.name !== 'AbortError') console.error('BGMを再生できません', error)
  }
}
audio.onplaying = () => music.setAttribute('aria-pressed', 'true')
audio.onpause = audio.onerror = () => music.setAttribute('aria-pressed', 'false')

// contacts.wav はラケット3打、台3打の順で各0.2秒。同じ音が続かないように鳴らす。
const sound = new AudioContext()
const clipLength = 0.2
let contacts
async function loadContacts() {
  const response = await fetch('/contacts.wav')
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const buffer = await sound.decodeAudioData(await response.arrayBuffer())
  // 音声出力の周波数に変換する際の丸めで、末尾の無音が1サンプルずれることがある。
  if (Math.abs(buffer.length - Math.round(6 * clipLength * buffer.sampleRate)) > 1)
    throw new Error('打音のデータ長が正しくありません')
  contacts = buffer
}
loadContacts().catch(error => console.warn('効果音を読み込めません', error))

function contactSound(first) {
  let next = 0
  return (rate = 1, volume = 1) => {
    // 接触した瞬間だけ発音し、再生許可や読み込みを待った音は後から流さない。
    if (!contacts || sound.state !== 'running') return
    const source = sound.createBufferSource()
    source.buffer = contacts
    source.playbackRate.value = rate
    const gain = sound.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(sound.destination)
    source.start(0, (first + next) * clipLength, clipLength)
    next = (next + 1) % 3
  }
}
const rubberHit = contactSound(0)
const tableHit = contactSound(3)
function hitBall(power) {
  rubberHit(0.97 + power * 0.09, 0.64 + power * 0.36)
}
function enableSound() {
  if (sound.state === 'suspended' || sound.state === 'interrupted')
    sound.resume().catch(error => console.warn('効果音を開始できません', error))
}
addEventListener('pointerdown', enableSound)
addEventListener('keydown', enableSound)

let score = 0,
  losses = 0,
  phase = 'idle',
  since = 0
let path, cpuServe, pointAt, bounced, firstBounce, windup
let switchedFace, earlyReturn
let startZ, startY, from, to = 0
// 移動や打球判定は球の中心を基準にし、ラケットの厚さや振り抜きの分は描画時にずらす。
const cpuPoint = new T.Vector3(), cpuStart = new T.Vector3()
let cpuLevel, receive, cpuFront, startFront
function feed(now, origin, service) {
  phase = 'in'
  earlyReturn = undefined
  bounced = firstBounce = false
  rubberHit(0.98, 0.78)
  path = undefined
  cpuServe = service
  startZ = origin.z
  startY = origin.y
  from = origin.x
  cpuPoint.copy(origin)
  to = service ? service.at(service.impact).x : cpuAim(cpuLevel, from, Math.random())
  since = now
}
function showScore() {
  const vs = mode === 'duel'
  const [a, b] = vs ? duel.score : [score, losses]
  const over = gameOver(a, b)
  const mine = playerServes(a, b)
  $('#score').textContent = a
  $('#losses').textContent = b
  points.dataset.server = over ? '' : mine ? 'player' : 'cpu'
  points.dataset.winner = !over ? '' : a > b ? 'player' : 'cpu'
  result.hidden = !over
  if (over) {
    $('#outcome').textContent = vs ? (a > b ? '1P WIN' : '2P WIN') : (a > b ? 'WIN' : 'LOSE')
    $('#final-score').textContent = a + '  –  ' + b
  }
  const server = vs ? (mine ? '1P' : '2P') : (mine ? '自分' : 'CPU')
  const status = over ? $('#outcome').textContent : server + 'のサーブ'
  points.setAttribute('aria-label', status + '・やり直し')
}
function readyForServe(now) {
  phase = 'idle'
  since = now
  path = cpuServe = windup = receive = undefined
  switchedFace = earlyReturn = undefined
  to = 0
  home.hitAt = -Infinity
  home.strikeFace = undefined
  const mine = playerServes(score, losses)
  // CPUは自分のサーブごとに表と裏を交互に使う。レットなら同じ面でやり直す。
  const total = score + losses
  const firstServe = total < 20 ? total % 2 === 0 : total % 4 === 1
  cpuFront = !mine && firstServe ? 1 : 0
  cpuPoint.set(mine ? 0 : cpuFront ? -0.55 : 0.55, 1.55, -toss.z)
  ball.position.set(0, toss.height(0), mine ? toss.z : -toss.z)
}
function begin() {
  restart.blur()
  cpuBody.reset()
  for (const rig of players) rig.body.reset()
  if (mode === 'duel') duel.restart()
  else {
    score = losses = 0
    readyForServe(performance.now())
  }
  showScore()
  pairing()

}
points.onclick = begin
restart.onclick = begin
function point(now, winner) {
  phase = 'point'
  earlyReturn = undefined
  pointAt = now
  if (winner === 'player') score++
  if (winner === 'cpu') losses++
  showScore()
}
function throwBall(now) {
  if (!playerServes(score, losses)) cpuLevel = selectedLevel()
  phase = 'toss'
  since = now
  home.hitAt = -Infinity
}
function requestToss() {
  if (phase === 'idle' && playerServes(score, losses)) throwBall(performance.now())
}
function positionToss(now) {
  const mine = playerServes(score, losses)
  const t = toss.time((now - since) / 1000, mine)
  ball.position.y = toss.height(t)
  if (!mine) {
    const move = T.MathUtils.smoothstep(t, 0.73, 1)
    cpuPoint.x = (cpuFront ? -0.55 : 0.55) * (1 - move)
    cpuPoint.y = T.MathUtils.lerp(1.55, toss.height(1), move)
    if (t >= 1) {
      const service = serve(toss.height(1), {
        direction: cpuFront ? 1 : -1,
        power: cpuLevel.power + Math.random() * Math.min(0.15, 1 - cpuLevel.power),
        sideTilt: Math.random() * 0.7 - 0.35, aim: 0.3, twist: 0, lift: 0,
      })
      ball.position.y = toss.height(1)
      feed(now, ball.position, service)
    }
  } else if (t > toss.end) {
    readyForServe(now)
  } else if (windup && t >= toss.reach) {
    ball.position.y = toss.height(toss.reach)
    strike(now, windup.shot, windup.rotation)
    windup = undefined
  }
  return t
}
const turnOver = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI)
const normal = new T.Vector3()
// 一振りの途中で柄を逃がす方向が反転しないよう、打点で角度を決める。
function gripRoll(y, rotation) {
  const maxUp = Math.max(0, (y - gripFloor) / (gripHeight + gripLength / 2))
  head.copy(up).applyQuaternion(rotation)
  if (head.y <= maxUp) return 0
  right.set(1, 0, 0).applyQuaternion(rotation)
  const limit = Math.acos(maxUp / Math.hypot(head.y, right.y))
  // すでに傾けていればその側へ、直立なら右手側へ柄を倒す。
  const side = Math.abs(right.y) > 0.25 ? Math.sign(right.y) : Math.sign(right.x)
  return side * limit - Math.atan2(right.y, head.y)
}
function bounceTime() {
  return cpuServe?.impact ?? cpuLevel.duration * bounceAt
}
function swing(shot) {
  const { wrist } = home
  const now = performance.now()
  const { face, direction } = shot
  const correct = direction === (face === 'front' ? -1 : 1)
  const serving = phase === 'toss'
  let tossAge
  if (serving) {
    if (!playerServes(score, losses) || windup || Math.abs(shot.brush) >= 0.85) return
    tossAge = positionToss(now)
    if (phase !== 'toss') return
    // 落下中に少し早く振ったら、引きから打点に合わせて振り抜く。
    if (correct && tossAge >= toss.start && tossAge < toss.reach) {
      windup = { shot, rotation: wrist.clone(), start: tossAge }
      return
    }
  } else {
    if (phase !== 'in') return
    earlyReturn = undefined
    if (correct) {
      positionIncoming(now - since)
      // 持ち替えて振り始めたら、球を止めずに自陣のバウンドまで引く。
      const contact = since + bounceTime() * 1000
      if (!bounced && face === switchedFace && contact - now <= turnLeadMs) {
        earlyReturn = { shot, rotation: wrist.clone(), start: now, contact }
        home.hitAt = -Infinity
        return
      }
    }
  }
  animateSwing(home, shot, now)
  if (!correct) return
  if (serving) {
    if (tossAge < toss.reach) return
  } else if (!bounced || !withinReach(shot, ball.position.z, switchedFace, scoopFar(), cutFar())) return
  strike(now, shot, wrist)
}
function strike(now, shot, rotation) {
  switchedFace = earlyReturn = undefined
  contactPose(home, now, shot, rotation, ball.position)
  returnBall(now, shot)
}
function animateSwing(rig, shot, now) {
  rig.strikeFace = shot.face
  rig.hitAt = now
  rig.swingBrush = shot.brush
}
function contactPose(rig, now, shot, rotation, position) {
  animateSwing(rig, shot, now)
  const { player, swingCenter, contactRotation } = rig
  normal.copy(localZ).applyQuaternion(rotation)
  if (normal.z < 0) normal.negate()
  swingCenter.copy(position).addScaledVector(normal, ball.scale.x + rubberOffset + rubberDepth)
  // 台すれすれの球は面の下側で受ける。球は動かさず、面に沿って中心を上げる。
  const aboveTable = 1 - T.MathUtils.smoothstep(swingCenter.z, 2.8, 2.95)
  const rise = (1.02 + paddleHeight - swingCenter.y) * aboveTable
  if (rise > 0) {
    head.copy(up).addScaledVector(normal, -normal.y).normalize()
    const offset = head.y > 0 ? Math.min(paddleHeight - ball.scale.x, rise / head.y) : 0
    swingCenter.addScaledVector(head, offset)
    // 縁に近づくほどラバーが薄くなる分だけ球に寄せる。
    const thickness = rubberDepth * Math.sqrt(1 - (offset / paddleRadius) ** 2)
    swingCenter.addScaledVector(normal, thickness - rubberDepth)
  }
  rig.gripAngle = gripRoll(swingCenter.y, rotation) * aboveTable
  // 打点の握り位置を固定し、打った後の手首の回転は柄を支点にする。
  contactRotation.copy(rotation).multiply(roll.setFromAxisAngle(localZ, rig.gripAngle))
  // 強いひねりで面が先に返っても、振り始めの面で捉える。柄の軸は動かさない。
  normal.copy(localZ).applyQuaternion(contactRotation)
  if ((normal.z >= 0) !== (shot.face === 'front')) contactRotation.multiply(turnOver)
  head.copy(player.children[0].position).applyQuaternion(contactRotation)
  rig.strikeGripX = swingCenter.x - head.x
}
function returnBall(now, shot) {
  hitBall(shot.power)
  if (phase === 'toss') {
    path = serve(ball.position.y, shot, { keepIn: true })
  } else {
    // CPUのサーブでは2バウンド目を基準に、実際の軌道から打球タイミングを取る。
    const hand = cpuServe?.receiveAt ?? cpuLevel.duration
    const bounce = bounceTime()
    const timing = T.MathUtils.clamp((hand - (now - since) / 1000) / (hand - bounce), -1, 1)
    const incomingX = cpuServe?.vx ?? (to - from) / hand
    path = flight(ball.position, incomingX, shot, timing)
  }
  firstBounce = false
  cpuServe = undefined
  since = now
  phase = 'out'
  from = ball.position.x
  // ここから次に自分が打つまで、途中で強さを変更しても球速や守備範囲を変えない。
  cpuLevel = selectedLevel()
  cpuStart.copy(cpuPoint)
  startFront = cpuFront
  receive = path.result === 'イン' ? cpuReceive(cpuLevel, cpuStart.x, path) : undefined
}
function serveBounce(service, t) {
  if (!firstBounce && t >= service.first) {
    firstBounce = true
    tableHit(0.98, 0.86)
  }
}
function outgoing(now, seconds) {
  if (path.first !== undefined) serveBounce(path, seconds)
  const t = Math.min(seconds, path.catchAt)
  ball.position.copy(path.at(t))
  if (phase === 'out' && seconds >= path.impact) {
    if (['イン', '自陣に落下', 'レット'].includes(path.result)) tableHit(1.03)
    if (path.result === 'レット') return point(now, 'let')
    if (path.result !== 'イン') return point(now, 'cpu')
    phase = 'bounce'
  }
  if (!receive) return
  const { contact, forehand, reachable, x } = receive
  const progress = T.MathUtils.smoothstep(t, cpuLevel.reaction, path.catchAt)
  cpuFront = T.MathUtils.lerp(startFront, Number(forehand), T.MathUtils.smoothstep(progress, 0, 0.54))
  cpuPoint.set(
    T.MathUtils.lerp(cpuStart.x, x, progress),
    T.MathUtils.lerp(cpuStart.y, contact.y, progress),
    T.MathUtils.lerp(cpuStart.z, contact.z, progress),
  )
  if (seconds >= path.catchAt) {
    if (!reachable) return point(now, 'player')
    feed(now, contact)
  }
}
function positionIncoming(elapsed) {
  if (cpuServe) {
    const t = elapsed / 1000
    serveBounce(cpuServe, t)
    ball.position.copy(cpuServe.at(t))
    ball.position.z *= -1
    if (!bounced && t >= cpuServe.impact) {
      bounced = true
      tableHit()
    }
    return
  }
  // 球の始点は固定し、描画時もスイング受信時も同じ位置から次の球を追う。
  cpuPoint.x = cpuRecoveryX(cpuLevel, from, elapsed / 1000)
  // 描画より先にスイングが届いた場合も、バウンド音は一球につき一度だけ。
  const t = elapsed / (cpuLevel.duration * 1000)
  if (!bounced && t >= bounceAt) {
    bounced = true
    tableHit()
  }
  // t=1で手元に到達。通過後も同じ軌道を延長する。
  const u = t / bounceAt
  const bounce = (t - bounceAt) / (1 - bounceAt)
  const y = t < bounceAt
    ? startY + (1.12 - startY) * u + 2.35 * u * (1 - u)
    : 1.12 + 0.44 * bounce + 0.27 * bounce * (1 - bounce)
  ball.position.set(
    T.MathUtils.lerp(from, to, t),
    Math.max(0.093, y),
    T.MathUtils.lerp(startZ, handZ, t),
  )
}
function incoming(now, elapsed) {
  positionIncoming(elapsed)
  if (earlyReturn && bounced) {
    const { shot, rotation, contact } = earlyReturn
    earlyReturn = undefined
    // 描画が止まった後、既に通り過ぎた球を打たない。
    if (now - contact <= 50 && withinReach(shot, ball.position.z, switchedFace, scoopFar(), cutFar()))
      return strike(now, shot, rotation)
  }
  if (ball.position.z > cutFar()) point(now, 'cpu')
}
let shiftHeld = false
addEventListener('keyup', (e) => { shiftHeld = e.shiftKey })
addEventListener('blur', () => { shiftHeld = false })
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') return menu()
  if (mode === 'menu') return
  if (mode === 'duel') {
    if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) begin()
    return
  }
  shiftHeld = e.shiftKey
  if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) begin()
  if (e.target.name === 'cpu' || e.target === restart) return
  if (e.code === 'ArrowUp' && !e.repeat) {
    e.preventDefault()
    requestToss()
  }
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat && phase !== 'idle')
      swing({
        power: 0.6,
        brush: e.altKey ? 1 : 0,
        face: e.shiftKey ? 'back' : 'front',
        direction: e.shiftKey ? 1 : -1,
        aim: 0.375,
        twist: 0,
        sideTilt: 0,
        lift: 0,
      })
  }
})
const roll = new T.Quaternion()
const localZ = new T.Vector3(0, 0, 1)
const right = new T.Vector3()
const head = new T.Vector3()
const up = new T.Vector3(0, 1, 0)
const duel = new Duel({
  hit(slot, shot, pos, now) {
    contactPose(players[slot], now, shot, shot.rotation, pos)
    hitBall(shot.power)
  },
  miss(slot, shot, now) { animateSwing(players[slot], shot, now) },
  bounce: () => tableHit(),
  point: showScore,
  reset() {
    for (const rig of players) {
      rig.hitAt = -Infinity
      rig.strikeFace = undefined
    }
  },
})
const bothReady = () => players.every(rig => rig.stance)
const cards = document.querySelectorAll('#pairing article')
function pairing() {
  $('#qr').hidden = mode !== 'solo' || !!home.stance
  $('#pairing').hidden = mode !== 'duel' || bothReady() || duel.over
  cards.forEach((card, slot) => {
    card.querySelector('img').hidden = !!players[slot].stance
    card.querySelector('strong').hidden = !players[slot].stance
  })
}
function choose(next) {
  mode = next
  document.body.dataset.mode = next
  const split = next === 'duel'
  $('#menu').hidden = next !== 'menu'
  $('#back').hidden = next === 'menu'
  points.hidden = next === 'menu'
  difficulty.hidden = next !== 'solo'
  $('#hits-label').textContent = split ? '1P' : '自分'
  $('#misses-label').textContent = split ? '2P' : 'CPU'
  cpuSide.visible = !split
  players[1].side.visible = split
  home.body.opacity.value = 0.38
  court.rotation.y = 0
  renderer.setScissorTest(split)
  shiftHeld = false
  resize()
  begin()
}
function menu() { choose('menu') }
$('#solo').onclick = () => choose('solo')
$('#versus').onclick = () => choose('duel')
$('#back').onclick = menu

const ws = new WebSocket('ws://' + location.host + '/ws')
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  const rig = players[msg.slot]
  if (msg.toss || 'power' in msg) {
    if (mode === 'solo' && rig === home) return msg.toss ? requestToss() : swing(msg)
    if (mode !== 'duel' || !bothReady()) return
    const now = performance.now()
    if (msg.toss) duel.toss(msg.slot, now)
    else duel.swing(msg.slot, { ...msg, rotation: rig.wrist.clone() }, now)
    return
  }
  if (msg.ready) {
    // スマホの画面（端末の +Z）に赤いラバー（モデルの −Z）を合わせる。
    rig.pose.fromArray(msg.pose).normalize().multiply(turnOver).premultiply(pitch)
    if (!rig.stance) rig.wrist.copy(rig.pose)
    if (rig.stance === msg.stance) return
  }
  if (mode === 'duel') {
    if (rig.stance && !msg.ready) {
      if (bothReady()) duel.advance(performance.now())
      duel.resetBall()
    } else if (rig.stance) duel.turn(msg.slot, msg.stance)
  } else if (mode === 'solo' && rig === home) {
    if (!msg.ready && rig.stance && phase === 'toss' && playerServes(score, losses))
      readyForServe(performance.now())
    switchedFace = rig.stance && msg.stance
    earlyReturn = undefined
  }
  rig.stance = msg.stance
  pairing()
}
ws.onclose = () => {
  if (mode === 'solo' && phase === 'toss') readyForServe(performance.now())
  if (mode === 'duel') duel.resetBall()
  for (const rig of players) rig.stance = undefined
  switchedFace = earlyReturn = undefined
  $('#reload').hidden = false
  document.body.classList.add('offline')
  pairing()
}
let previousFrame = performance.now()
function frame(now) {
  const dt = Math.max(0, now - previousFrame) / 1000
  previousFrame = now
  if (mode === 'menu') return title.draw(renderer, now)
  if (mode === 'duel') return drawDuel(now, dt)
  const elapsed = Math.max(0, now - since)
  if (phase === 'point') {
    if (now - pointAt >= 1100 && !gameOver(score, losses)) {
      readyForServe(now)
    } else if (path) {
      ball.position.copy(path.at(Math.min(elapsed / 1000, path.impact + 0.75)))
    } else if (ball.position.y > ball.scale.x) {
      ball.position.y = Math.max(ball.scale.x, ball.position.y - 6 * dt)
      ball.position.z += 3 * dt
    }
  } else if (phase === 'idle') {
    if (!playerServes(score, losses) && elapsed >= 550) throwBall(now)
  } else if (phase === 'toss') {
    positionToss(now)
  } else if (path) {
    outgoing(now, elapsed / 1000)
  } else {
    incoming(now, elapsed)
  }
  const mine = playerServes(score, losses)
  const tossAge = phase === 'idle' ? 0 : phase === 'toss' ? toss.time(elapsed / 1000, mine) : undefined
  let targetX = path ? from : to
  if (phase === 'in')
    targetX = bounced ? ball.position.x : cpuServe ? to : T.MathUtils.lerp(from, to, bounceAt)
  const pull = windup ? T.MathUtils.smoothstep(tossAge, windup.start, toss.reach)
    : earlyReturn ? T.MathUtils.smoothstep(now, earlyReturn.start, earlyReturn.contact) : 0
  drawHuman(home, now, dt, { returning: !!path, targetX, tracking: phase === 'in' && bounced,
    pull, tossAge: mine ? tossAge : undefined })
  updateShadow()
  // 奥から見たフォアは画面左から右へ。柄を軸に返し、選んだラバーを手前に向ける。
  const side = 2 * cpuFront - 1
  const follow = phase === 'in' ? Math.min(1, (now - since) / (cpuStrokeDuration * 1000)) : 1
  const finish = Math.sin(Math.PI * follow)
  const draw = path && receive && phase !== 'point'
    ? Math.sin(Math.PI * T.MathUtils.smoothstep(elapsed / 1000, cpuLevel.reaction, path.catchAt)) : 0
  const pitchAngle = 0.18
  cpu.rotation.set(pitchAngle, Math.PI * cpuFront + side * 0.36 * finish,
    side * (1.06 + 0.18 * draw - 0.68 * finish), 'XZY')
  const gap = ball.scale.x + rubberOffset + rubberDepth
  cpu.position.copy(cpuPoint)
  cpu.position.x += side * (0.52 * finish - 0.28 * draw)
  cpu.position.y += gap * Math.sin(pitchAngle) + 0.31 * finish - 0.09 * draw
  cpu.position.z += -gap * Math.cos(pitchAngle) + 0.24 * finish - 0.18 * draw
  cpuBody.update(now, dt, mine ? undefined : tossAge, 1 - cpuFront, finish)
  // 奥側のトスも画面内に収め、インパクトまでに通常の画角へ戻す。
  const followToss = !mine && phase === 'toss' ? Math.sin(Math.PI * tossAge) ** 2 : 0
  camera.lookAt(0, 0.52 + 1.18 * followToss, 0)
  renderer.render(scene, camera)
}
function drawHuman(rig, now, dt, { returning, targetX, tracking, pull, tossAge }) {
  const { player, body, wrist, pose, stance, strikeFace, hitAt, swingBrush, gripAngle,
    strikeGripX, swingCenter, contactRotation } = rig
  let { backhand, stanceX } = rig
  const progress = T.MathUtils.clamp((now - hitAt) / 420, 0, 1)
  // 振り抜きで手首が返っても、最初の140msは体とラケットを打った側に揃える。
  const contactEnd = 1 / 3
  const keepStroke = stance ? returning && progress < contactEnd : progress < 1
  const face = keepStroke ? strikeFace : (stance ?? (shiftHeld ? 'back' : 'front'))
  if (!stance)
    pose.setFromAxisAngle(up, face === 'back' ? Math.PI : 0)
      .premultiply(pitch)
  wrist.slerp(pose, 1 - Math.exp(-32 * dt))
  // 面を返したら、前の振り抜きを解く。インパクトでは必ず面を球に合わせる。
  backhand = T.MathUtils.damp(backhand, face === 'back' ? 1 : 0, 24, dt)
  const change = strikeFace === 'back' ? 1 - backhand : backhand
  const followThrough = 1 - change * T.MathUtils.smoothstep(progress, 0, 0.25)
  const stroke = Math.sin(Math.PI * progress) * followThrough
  const reach = returning ? (1 - T.MathUtils.smoothstep(progress, 0.3, 1)) * followThrough : 0
  player.quaternion.copy(wrist)
  // 表の引きでラケットの先を右に倒す。すでに右に傾けている分は引く。
  const ready = (1 - backhand) * (1 - reach)
  const tilt = head.copy(up).applyQuaternion(wrist).x
  const backswing = 0.26 * ready * (1 - T.MathUtils.smoothstep(tilt, 0, 0.92))
  player.quaternion.multiply(roll.setFromAxisAngle(localZ, gripAngle * reach - backswing))
  // インパクト後は実際の手首の向きへ滑らかに戻す。
  if (returning && progress < 0.6)
    player.quaternion.slerp(contactRotation, 1 - T.MathUtils.smoothstep(progress, contactEnd, 0.6))
  head.copy(player.children[0].position).applyQuaternion(player.quaternion)
  if (tossAge !== undefined)
    targetX = (0.82 + 0.22 * backhand) * (1 - T.MathUtils.smoothstep(tossAge, 0.18, 0.72))
  stanceX = T.MathUtils.damp(stanceX, targetX, tracking ? 38 : 10, dt)
  const restX = stanceX + T.MathUtils.lerp(0.47, -0.5, backhand)
  const handX = T.MathUtils.lerp(restX, strikeGripX, reach) + pull * (0.12 - 0.24 * backhand)
  const forehand = strikeFace === 'front'
  // 横振りの空振りは前上方へ抜き、見送る球の通り道を横切らない。
  const sweep = returning ? (forehand ? -0.33 : 0.4) : (forehand ? -0.07 : 0.04)
  player.position.x = handX + sweep * stroke * (1 - Math.abs(swingBrush))
  player.position.y =
    T.MathUtils.lerp(1.22 + 0.06 * ready, swingCenter.y - head.y, reach) +
    stroke * (0.2 + swingBrush * (swingBrush < 0 ? 0.66 : 0.5)) + pull * 0.52
  // 実際の打球面が上を向くほど下がる。打点では従来どおり球の位置を優先。
  const opening = normal.copy(localZ).applyQuaternion(pose).applyQuaternion(inversePitch).y *
    (stance === 'front' ? -1 : 1)
  const step = stance && tossAge === undefined
    ? 0.64 * T.MathUtils.smoothstep(opening, 0.06, 0.65) - 0.1 * T.MathUtils.smoothstep(-opening, 0.06, 0.55)
    : 0
  rig.stanceZ = T.MathUtils.damp(rig.stanceZ, step, 9, dt)
  player.position.z =
    T.MathUtils.lerp(2.95 + rig.stanceZ, swingCenter.z - head.z, reach) - stroke * 0.35
  // 振り抜いて構えに戻る間も柄の下端を台の上に保つ。
  const minY = Math.max(
    gripFloor + gripLength / 2 * Math.abs(head.y / gripHeight),
    1.02 + paddleHeight - head.y,
  )
  const aboveTable = 1 - T.MathUtils.smoothstep(player.position.z, 2.8, 2.95)
  player.position.y += aboveTable * Math.max(0, minY - player.position.y)
  rig.stanceX = stanceX
  rig.backhand = backhand
  body.update(now, dt, tossAge, backhand, stroke, stanceX, handX, reach)
}
function updateShadow() {
  shadow.visible = Math.abs(ball.position.x) <= 1.6 && Math.abs(ball.position.z) <= 2.5
  shadow.position.x = ball.position.x
  shadow.position.z = ball.position.z
}
function drawDuel(now, dt) {
  if (bothReady()) duel.advance(now)
  const { source, phase, bounced, path, pending } = duel
  const age = phase === 'idle' ? 0 : phase === 'toss' ? toss.time((now - duel.since) / 1000, true) : undefined
  ball.position.copy(duel.position(0))
  updateShadow()
  for (const [slot, rig] of players.entries()) {
    const mine = slot === source
    const receiving = !mine && phase === 'flight'
    const tracking = receiving && bounced
    let targetX = 0
    if (receiving) targetX = tracking ? duel.position(slot).x : -path.at(path.impact).x
    if (mine && path) targetX = path.at(0).x
    const pull = pending?.slot === slot ? T.MathUtils.smoothstep(now, pending.start, pending.contact) : 0
    drawHuman(rig, now, dt, {
      returning: mine && !!path, targetX, tracking, pull, tossAge: mine ? age : undefined,
    })
  }
  // 同じ球と2人を両側から見る。背景の壁と照明は両画面で揃える。
  const half = Math.floor(innerWidth / 2)
  for (let slot = 0; slot < 2; slot++) {
    const width = slot ? innerWidth - half : half
    renderer.setViewport(slot * half, 0, width, innerHeight)
    renderer.setScissor(slot * half, 0, width, innerHeight)
    court.rotation.y = slot * Math.PI
    players[slot].body.opacity.value = 0.38
    players[1 - slot].body.opacity.value = 1
    const follow = source !== slot && phase === 'toss' ? Math.sin(Math.PI * age) ** 2 : 0
    camera.lookAt(0, 0.52 + 1.18 * follow, 0)
    renderer.render(scene, camera)
  }
}

menu()
renderer.setAnimationLoop(frame)
