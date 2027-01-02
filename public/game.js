import { swingGuide } from './guide.js'
import { settle, settleTurn } from './settle.js'
import { say, label, language, setLanguage } from './i18n.js'
import { sound, loadSound, buttonClick, enableSound, beatSound, rubberHit, tableHit, hitBall, missSound, tossSound, rollSound, wipeSound, slamSound, rowSound, boomSound, alarmSound, thunderSound, haltSound, puffSound, burnSound } from './sound.js'
import { connectScreen, remoteMatch, countMatches } from './connection.js'
import { camera as filmCamera, unreflected } from './picture.js'
import { paintName } from './name.js'
import { stage, surroundings, picture } from './stage.js'
import { gripLength, gripHeight, paddleHeight, rubberDepth, rubberOffset, paddle, selectPaddle, tableFrame } from './equipment.js'
import { draw, advance } from './tournament.js'
import { Duel } from './duel.js'
import { avatars, ballFor, motionFor, pack, plain, unpack } from './catalog.js'
import { findEmote } from './emotes.js'
import { settled } from './poses.js'
import { locker } from './locker.js'
import { outfit } from './looks.js'
import { confetti } from './confetti.js'
import { athlete, palmHeight, shadeAround } from './athlete.js'
import { player } from './beat.js'
import { lights } from './lights.js'
import {
  chart, drumline, feedFrom, feverAt, gradeFor, incomingAt, ladderAt, landingOf, multiplierOf, referee, returnAt, spotOf, stageNames, stageOf, wrongFace,
} from './rhythm.js'
import { songs, levelNames as tempos } from './songs.js'
import { fault, howTo, judge, lessonBall, lessons, missed } from './practice.js'
import { finale, slamAt, tableAt, doneAt } from './finale.js'
import { trail } from './trail.js'
import { eyes, pullBack, stepBack } from './eyes.js'
import { drawTrial, gimmicks } from './gimmicks.js'
import { mayhem } from './mayhem.js'
import { recorder, timeline, shot as replayShot } from './replay.js'
import * as T from './three.module.js'
import {
  handZ, nearHand, matchReceive, matchStep, rollLimit, playerRoll, rollMiss, reachDirection, stretchLob, isWideSave, perfectReturn, perfectTimeMs, perfectWindowMs, smashLeadMs, bounceAt, cpuDrive, cpuReturn, challengeLevel, drivePath, balkMs, smashPreview, smashWindow, isCut, strongDrive, cpuLevels, cpuReceive, cpuRecoveryX, cpuStrokeDuration,
  cutFloor, cutLimit, scoopLimit, flight, gameOver, playerServes, radius, racketPitch, serve, toss, contactTime, smashInput, cueLeadMs, returnLeadMs, withinReach,
} from './physics.js'
const $ = (s) => document.querySelector(s)
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(20, 1, 0.1, 80)
const renderer = new T.WebGLRenderer({ canvas: $('canvas'), antialias: false, alpha: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
const film = filmCamera(renderer, scene)
const stadium = new T.Group()
// 選ばれている間だけ組み立てる、森・海・空・宇宙・東京のステージ。
let outdoors
scene.add(stadium)
// 会場の全天球画像は後から届く。それまでは直接光だけで描く。
let indoors
surroundings(renderer, map => {
  indoors = map
  if (!outdoors) scene.environment = map ?? null
  film.warm(camera)
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.shadowMap.autoUpdate = false
const fill = new T.HemisphereLight(0xdfe9ff, 0x5a2a26)
scene.add(fill)
// 真上の面光源のうち、影を落とす分。客席側から差す青い光は輪郭だけを拾う。
const sun = new T.DirectionalLight(0xfff6ea)
sun.position.set(-2.4, 10, 3.2)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6.5, bottom: -6.5, near: 1, far: 18 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.012
sun.shadow.bias = -0.0004
sun.shadow.radius = 4
scene.add(sun)
const rim = new T.DirectionalLight(0xa9d2ff)
rim.position.set(4.6, 5.2, -9)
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
  const part = mesh(new T.BoxGeometry(w, h, d), ...args)
  part.castShadow = true
  return part
}
function oval(w, h, d, ...args) {
  const obj = mesh(new T.SphereGeometry(1, 40, 24), ...args)
  obj.scale.set(w, h, d)
  return obj
}
const ink = 0x061320,
  white = 0xe9ffff

function surface(w, h, x, y, z, draw, finish, parent = scene) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = Math.round(1536 * Math.min(1, h / w))
  const ctx = canvas.getContext('2d')
  ctx.scale(canvas.width / w, canvas.height / h)
  draw(ctx)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const material = finish ? new T.MeshStandardMaterial({ map, ...finish }) : new T.MeshBasicMaterial({ map })
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
  plane.receiveShadow = !!finish
  plane.position.set(x, y, z)
  parent.add(plane)
  return plane
}
function glow(ctx, x, y, size, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  ctx.fillStyle = g
  ctx.fillRect(x - size, y - size, 2 * size, 2 * size)
}
const crowd = stage(stadium, film.surface)
function drawCrowd(now, elapsed, loud, dim, soft) {
  // 点が入ってから次の球が出るまでの間。広告の絵は、球を追っていないこの間だけ入れ替える。
  const rest = !['toss', 'flight', 'out', 'in', 'bounce'].includes(mode === 'duel' ? duel.phase : phase)
  if (outdoors) outdoors.draw(now, dim, rest, camera.aspect)
  else crowd(now, elapsed, loud, dim, soft, rest)
}
const tableParts = tableFrame(scene)

// 天板。白線は地色と同じ画像に描き、縁の厚みと小口の印字は別に付ける。
const paint = document.createElement('canvas')
paint.width = 1310
paint.height = 2048
{
  const c = paint.getContext('2d')
  c.scale(1310 / 3.2, 2048 / 5)
  c.fillStyle = '#194a84'
  c.fillRect(0, 0, 3.2, 5)
  // 球の跡と手のひらの拭き跡
  for (let i = 0; i < 260; i++) {
    c.fillStyle = i % 4 ? '#ffffff07' : '#00102c12'
    c.beginPath()
    c.ellipse(Math.random() * 3.2, Math.random() * 5, 0.02 + Math.random() * (i % 9 ? 0.03 : 0.3), 0.02 + Math.random() * 0.05, i, 0, 7)
    c.fill()
  }
  c.fillStyle = '#f1f3f2'
  c.fillRect(0, 0, 3.2, 0.036)
  c.fillRect(0, 4.964, 3.2, 0.036)
  c.fillRect(0, 0, 0.036, 5)
  c.fillRect(3.164, 0, 0.036, 5)
  c.fillRect(1.5945, 0, 0.011, 5)
}
const paintMap = new T.CanvasTexture(paint)
paintMap.colorSpace = T.SRGBColorSpace
paintMap.anisotropy = 16
const top = film.surface(3.2, 5, { light: picture('light-table.webp'), paint: paintMap, gloss: 0.55, blur: 1.6, grit: 0.35, glare: 0.7, height: 1.021 })
top.rotation.x = -Math.PI / 2
top.position.y = 1.021
scene.add(top)
const slab = box(3.2, 0.04, 5, 0x123b74, 0, 1.0005, 0)
slab.material.roughness = 0.5
tableParts.push(slab)
surface(3.06, 0.12, 0, 0.915, 2.4315, c => {
  c.fillStyle = '#0b0d11'
  c.fillRect(0, 0, 3.06, 0.12)
  c.translate(1.53, 0.06)
  c.scale(0.002, 0.002)
  c.textAlign = 'center'
  c.fillStyle = '#e9edf2'
  paintName(c, 'italic 900', 44, 0, 16, 700)
}, { roughness: 0.42 })
// ネットの網目。糸はよりの明暗をつけ、離れても縞にならないよう縮小画像を持つ。
const net = surface(3.4, 0.345, 0, 1.196, 0, (c) => {
  c.fillStyle = '#0a0c0f'
  for (let i = 0; i < 122; i++) c.fillRect(i * 0.028, 0, 0.0062, 0.345)
  for (let i = 0; i < 13; i++) c.fillRect(0, i * 0.028, 3.4, 0.0062)
}, { roughness: 0.9 })
net.material.transparent = true
net.material.side = T.DoubleSide
net.material.forceSinglePass = true
net.material.depthWrite = false
const tape = box(3.4, 0.034, 0.016, 0xf2f2ee, 0, 1.379, 0)
tape.material.roughness = 0.85
const hem = box(3.4, 0.012, 0.010, 0x14161a, 0, 1.030, 0)
hem.material.roughness = 0.85

const studio = new T.Group()
const grid = new T.GridHelper(80, 100, 0xbac9d7, 0xbac9d7)
const gridShadow = new T.Mesh(new T.PlaneGeometry(16, 16), new T.ShadowMaterial({ opacity: 0.18 }))
gridShadow.rotation.x = -Math.PI / 2
gridShadow.receiveShadow = true
studio.add(grid, gridShadow)
scene.add(studio)

// メニューと準備画面の背景。最初の1枚以外は、読み込みの邪魔をしないよう後から取りに行く。
const scenery = document.querySelectorAll('.scene img')
function loadScene(img) {
  if (!img.src) img.src = img.dataset.src
}
function showScene(name) {
  document.body.dataset.scene = name
  for (const img of scenery) if (img.dataset.scene === name) loadScene(img)
}
const loadScenery = () => setTimeout(() => scenery.forEach(loadScene), 1500)
if (document.readyState === 'complete') loadScenery()
else addEventListener('load', loadScenery, { once: true })

const notice = $('#notice')
let answer
notice.onclose = () => {
  if (!notice.open) answer?.(notice.returnValue === 'ok')
}
/** ゲーム内の確認画面。文言は日本語の原文で渡す。cancel を省くと知らせるだけになる。 */
function ask({ title, text, ok = 'OK', cancel, copy }) {
  answer?.(false)
  say($('#notice-title'), title)
  say($('#notice-text'), text)
  const [no, yes] = notice.querySelectorAll('button')
  no.hidden = !cancel
  say(no, cancel ?? '')
  say(yes, ok)
  const field = $('#notice-copy')
  field.hidden = !copy
  field.value = copy ?? ''
  notice.returnValue = ''
  if (!notice.open) notice.showModal()
  if (copy) field.select()
  else (cancel ? no : yes).focus()
  return new Promise(resolve => { answer = resolve })
}

const settings = $('#settings')
function recall(name) {
  try {
    return localStorage.getItem('rally.' + name)
  } catch {
    // サイトデータが制限されていても初期設定で遊べる。
    $('#storage-note').hidden = false
  }
}
function remember(name, value) {
  try {
    localStorage.setItem('rally.' + name, value)
  } catch {
    $('#storage-note').hidden = false
  }
}
const venues = [...document.querySelectorAll('#stages button')].map(card => card.value)
const isNature = value => venues.includes(value) && value !== 'arena' && value !== 'grid'
// 天板を照らす光。屋内は焼き込んだ画像、屋外は一様な日なたにする。
const tableLight = top.material.uniforms.lit.value
const daylight = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
daylight.needsUpdate = true
const lamp = { at: sun.position.clone(), color: sun.color.clone(), sky: fill.color.clone(), ground: fill.groundColor.clone() }
function dressVenue(value) {
  const light = value === 'grid', place = isNature(value) ? outdoors?.place : undefined
  stadium.visible = value === 'arena'
  studio.visible = light
  scene.background = place ? place.backdrop : new T.Color(light ? 0xffffff : 0x020306)
  scene.fog = light ? new T.Fog(scene.background, 15, 34) : null
  scene.environment = (place ? outdoors.light : indoors) ?? null
  film.studio = light
  // アリーナの床には台の影が焼き込んである。
  for (const part of tableParts) part.castShadow = value !== 'arena'
  scene.environmentIntensity = place ? place.ambient ?? 1 : light ? 0.75 : 0.95
  renderer.toneMappingExposure = place ? place.exposure : light ? 1 : 1.24
  fill.intensity = place ? 0 : light ? 0.9 : 0.22
  sun.intensity = place ? Math.PI : light ? 1.7 : 2.5
  sun.color.copy(place ? place.sun : lamp.color)
  sun.position.copy(place ? place.at : lamp.at)
  if (place) sun.position.multiplyScalar(14)
  // 森では、葉の影を映す投光器が太陽の代わりになる。
  sun.visible = !outdoors?.lamp || !place
  sun.shadow.camera.far = place ? 30 : 18
  sun.shadow.camera.updateProjectionMatrix()
  rim.intensity = place ? 0 : light ? 0.5 : 1.7
  rim.color.setHex(0xa9d2ff)
  shadeAround(place ? 0.5 : 0)
  const { lit, gain, shade, leaves, slant } = top.material.uniforms
  const dappled = place && outdoors.leaves
  if (!!dappled !== ('LEAVES' in top.material.defines)) {
    if (dappled) top.material.defines.LEAVES = ''
    else delete top.material.defines.LEAVES
    top.material.needsUpdate = true
  }
  leaves.value = dappled || null
  // 焼き付けた面より天板が高いぶん、日の当たる場所を太陽の向きへずらす。
  if (dappled) slant.value.set(place.at.x, place.at.z).multiplyScalar(-(1.02 - 0.9) / place.at.y)
  lit.value = place ? daylight : tableLight
  if (place) {
    const high = place.sun.clone().multiplyScalar(place.at.y).add(place.sky)
    shade.value.setRGB(place.sky.r / high.r, place.sky.g / high.g, place.sky.b / high.b, T.LinearSRGBColorSpace)
    gain.value.copy(high).multiplyScalar((place.table ?? 1) / 4)
  } else {
    shade.value.setScalar(0.42)
    gain.value.setScalar(1)
  }
}
let natureCode
function selectVenue(value) {
  if (!venues.includes(value)) value = 'arena'
  if (document.body.dataset.venue === value) return
  document.body.dataset.venue = value
  outdoors?.dispose()
  outdoors = undefined
  if (!isNature(value)) return dressVenue(value)
  // 屋外の素材は大きいので、選ばれたときに初めて読み込む。
  natureCode ??= import('./nature.js')
  natureCode.then(({ nature }) => {
    if (document.body.dataset.venue !== value || outdoors) return
    outdoors = nature(value, { film, renderer, ready() {
      dressVenue(value)
      if (finalists.visible) showStage(true)
      film.warm(camera)
      if (mode !== 'menu') prepareFinale()
    } })
    scene.add(outdoors.group)
    dressVenue(value)
  })
}
// 屋外のステージは、選択画面で選び直すまで読み込まない。
selectVenue(isNature(recall('venue')) ? 'arena' : recall('venue'))

// 台の高さに柄の断面の半対角ぶんを加える。
const gripFloor = 1.02 + Math.hypot(0.135, 0.105) / 2
// 表の構えでは相手側（−Z）が赤、手前（+Z）が黒。
const court = new T.Group(), cpuSide = new T.Group(), finalists = new T.Group()
finalists.position.z = 4
scene.add(court, cpuSide, finalists)
const cpu = paddle(-2.52)
cpuSide.add(cpu)
const cpuBody = athlete(cpuSide, false, cpu, gripHeight)
const pitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), racketPitch)
const inversePitch = pitch.clone().invert()
const appealDuration = { flip: 900, dance: 2000, sleep: 2800, shrug: 1600 }
function human(slot) {
  const side = new T.Group()
  side.rotation.y = slot * Math.PI
  court.add(side)
  const player = paddle(2.52)
  side.add(player)
  const body = athlete(side, true, player, gripHeight, slot === 0)
  return {
    side, player, body, eyes: eyes(), leave: stepBack(), aside: 0, pose: pitch.clone(), wrist: pitch.clone(),
    swingCenter: new T.Vector3(), contactRotation: new T.Quaternion(),
    move: settle(), turn: settleTurn(), hitAt: -Infinity, lean: 0, shownStretch: 0, strikeGripX: 0, gripAngle: 0, swingBrush: 0, backhand: 0, stanceX: 0, stanceZ: 0,
  }
}
const players = [human(0), human(1)]
const home = players[0]
let mode = 'menu'
let hostReceived, queuedPose, localSwing, guestClock
let room, guest = false, linked = false, hostTime = 0, localPose
const ballColor = 0xff8005, ballGlow = 0x4a1c00
const ball = oval(radius, radius, radius, ballColor, 0, 1.6, -2.35)
ball.material.emissive.setHex(ballGlow)
// 球の継ぎ目と刻印。球面の u=0.25 が手前を向く。
{
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1024, 512)
  c.fillStyle = '#b9967a'
  c.fillRect(0, 300, 1024, 2)
  c.fillStyle = '#3b2412'
  c.textAlign = 'center'
  for (const x of [276, 788]) {
    paintName(c, 'italic 900', 44, x, 236, 220)
    c.font = '700 20px Arial'
    c.fillText('★★★  40+', x, 266)
  }
  ball.material.map = new T.CanvasTexture(canvas)
  ball.material.map.colorSpace = T.SRGBColorSpace
  ball.material.map.anisotropy = 8
}
ball.castShadow = true
const shadow = oval(0.11, 0.002, 0.11, ink, 0, 1.03, 0, scene, 0.42)
const ripple = new T.Mesh(
  new T.RingGeometry(0.84, 1, 48),
  new T.MeshBasicMaterial({ color: 0x89faff, toneMapped: false, transparent: true, depthWrite: false }),
)
ripple.rotation.x = -Math.PI / 2
court.add(ripple)
const cueInner = 1.42
const normalRing = new T.RingGeometry(cueInner, 1.62, 48)
const perfectRing = new T.RingGeometry(cueInner, 1.88, 48)
const cue = new T.Mesh(
  normalRing,
  new T.MeshBasicMaterial({ color: white, toneMapped: false, side: T.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }),
)
const pulse = new T.Mesh(normalRing, cue.material.clone())
pulse.material.color.setHex(0x82edff)
cue.add(pulse)
ball.add(cue)
court.add(ball, shadow)
unreflected(cue, pulse, ripple, shadow)
// 光源は常に1個。台すれすれの球と打点付近のラバーだけを暖色で照らす。
const spill = new T.PointLight(0xff6214, 0.036, 0.82)
ball.add(spill)
const spark = document.createElement('canvas')
spark.width = spark.height = 256
const rays = spark.getContext('2d')
rays.translate(128, 128)
glow(rays, 0, 0, 115, '#ff611b9c')
glow(rays, 0, 0, 49, '#ffdf87')
rays.globalCompositeOperation = 'lighter'
for (let i = 0; i < 8; i++) {
  rays.rotate(Math.PI / 8)
  rays.save()
  rays.scale(1, 0.035)
  glow(rays, 0, 0, i % 2 ? 125 : 76, '#ffefbb')
  rays.restore()
}
const sparkMap = new T.CanvasTexture(spark)
sparkMap.colorSpace = T.SRGBColorSpace
const impact = new T.Sprite(new T.SpriteMaterial({
  map: sparkMap, blending: T.AdditiveBlending, depthWrite: false,
}))
impact.renderOrder = -1
court.add(impact)

// 白い輪は振り始めの目安。手元を過ぎても届く間は打てる。
const cueShrinkMs = 180
function returnCue(now, start, bounce, hand, incoming, challenge) {
  const elapsed = now - start
  if (challenge || incoming?.smashAt !== undefined) {
    const lead = challenge ? 130 : cueLeadMs
    return elapsed >= bounce * 1000 - lead && elapsed <= hand * 1000
  }
  const target = start + perfectTimeMs(bounce, hand, incoming?.second)
  if (now < target - cueShrinkMs) return false
  // ぴったりの瞬間に輪の内側が球の外周に重なる。
  const distanceMs = Math.abs(now - target)
  cue.scale.setScalar((1 + 1.2 * Math.min(1, distanceMs / cueShrinkMs)) / cueInner)
  if (distanceMs <= perfectWindowMs) {
    cue.geometry = perfectRing
    cue.material.opacity = 1
    const progress = (now - target + perfectWindowMs) / (2 * perfectWindowMs)
    pulse.visible = true
    pulse.scale.setScalar((1.3 + 0.8 * progress) / cue.scale.x)
    pulse.material.opacity = 0.85 * (1 - progress)
  }
  return now <= Math.max(start + hand * 1000, target + perfectWindowMs)
}
// 過去の球の位置をつなぐ。両側から同じカーブが見えるよう、断面を細い円にする。
function ballTrail() {
  const count = 32, sides = 8
  const tint = new T.Color()
  const ember = new T.Color(0xeb0902), flame = new T.Color(0xffb543)
  const samples = Array.from({ length: count }, () => ({ time: 0, point: new T.Vector3() }))
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(count * sides * 3), 3)
  const colors = new T.BufferAttribute(new Float32Array(count * sides * 4), 4)
  const indices = []
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides
      indices.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const trail = new T.Mesh(geometry, new T.MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  }))
  trail.renderOrder = 2
  court.add(trail)
  unreflected(trail)
  const direction = new T.Vector3(), across = new T.Vector3(), vertical = new T.Vector3()
  let length = 0, wasSmash = false, lifetime
  function sampleTrail(now, active, smash = false) {
    lifetime = smash ? 210 : 205
    if (!active || smash !== wasSmash || now - samples[0].time > lifetime) length = 0
    wasSmash = smash
    if (active) {
      // コマの間隔が短いスロー中は先頭だけを動かし、尾の長さを保つ。
      const close = length > 1 && now - samples[1].time < 6
      const sample = close ? samples.shift() : samples.pop()
      sample.time = now
      sample.point.copy(ball.position)
      samples.unshift(sample)
      if (!close) length = Math.min(count, length + 1)
      while (length && now - samples[length - 1].time > lifetime) length--
    }
    trail.visible = length > 1
  }
  function drawTrail(sizeAt) {
    if (!trail.visible) return
    const now = samples[0].time
    const smash = wasSmash
    for (let i = 0; i < length; i++) {
      const { point, time } = samples[i]
      const strength = 1 - (now - time) / lifetime
      direction.subVectors(samples[Math.max(0, i - 1)].point, samples[Math.min(length - 1, i + 1)].point).normalize()
      across.set(0, direction.z, -direction.y).normalize()
      vertical.crossVectors(direction, across)
      const size = sizeAt(point.z)
      for (let j = 0; j < sides; j++) {
        const angle = j * Math.PI * 2 / sides
        // 炎は球のすぐ後ろで広がり、赤い尾の先に向かって細くなる。
        let width = 0.056 * Math.sqrt(strength)
        if (smash) {
          const flicker = Math.sin(3 * angle + time / 17)
          const flare = Math.min(1, (1 - strength) * 6)
          width = radius * strength * (0.84 + flare * (0.9 + 0.52 * flicker))
          tint.lerpColors(ember, flame, strength ** 5 * (0.68 - 0.32 * flicker))
        }
        width *= size
        const x = Math.cos(angle) * width, y = Math.sin(angle) * width
        positions.setXYZ(i * sides + j, point.x + vertical.x * y,
          point.y + across.y * x + vertical.y * y, point.z + across.z * x + vertical.z * y)
        if (smash) colors.setXYZW(i * sides + j, tint.r, tint.g, tint.b, 0.9 * Math.sqrt(strength))
        else colors.setXYZW(i * sides + j, 1, 0.41 + 0.35 * strength, 0.13, 0.34 * strength ** 1.5)
      }
    }
    geometry.setDrawRange(0, (length - 1) * sides * 6)
    positions.needsUpdate = colors.needsUpdate = true
    geometry.computeBoundingSphere()
  }
  return { sampleTrail, drawTrail }
}
const plainTrail = ballTrail(), flair = trail(court, ball, matchMedia('(prefers-reduced-motion: reduce)').matches)
const chaos = mayhem({ court, film, calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  sounds: { thunder: thunderSound, halt: haltSound, puff: puffSound } })
const emberLight = new T.Color(0xff6214)
// ギミックによっては、誰が打っても同じエフェクトの球になる。
const trialBalls = { smash: 'lava', zigzag: 'bolt', freeze: 'ice', wind: 'gale' }
/** 球を、最後に打った選手のエフェクトに替える。CPUの球は標準のままにする。 */
function wearBall(slot) {
  const forced = trial && Object.keys(trialBalls).find(name => trial.has(name))
  flair.wear(forced ? trialBalls[forced] : mode === 'duel' || !slot ? ballFor(styleOf(slot)) : undefined)
  if (flair.on) spill.color.setHex(flair.tint)
  else spill.color.copy(emberLight)
}
function sampleTrail(now, active, smash) {
  plainTrail.sampleTrail(now, active && !flair.on, smash)
  flair.step(now, active, smash)
}
function drawTrail(sizeAt) {
  plainTrail.drawTrail(sizeAt)
  flair.draw(sizeAt)
}

function depthSize(side, z) {
  const depth = T.MathUtils.inverseLerp(-2.5, 2.5, side * z)
  // 一人称では遠近がじゅうぶんに付くので、手前の球を大きく描かない。
  const far = T.MathUtils.lerp(0.88, 1.42, T.MathUtils.clamp(depth, 0, 1))
  return firstPerson ? T.MathUtils.lerp(T.MathUtils.lerp(1.2, 0.9, T.MathUtils.clamp(depth, 0, 1)), far, players[side === 1 ? 0 : 1].aside) : far
}

let landed, launched
// 描画フレーム間に弾んでも、波紋は球を追わず着地点に残す。
function drawRipple(state, t) {
  ripple.visible = false
  if (state === 'idle' || state === 'toss') return
  const vs = mode === 'duel'
  const trajectory = vs ? duel.path : path ?? cpuPath
  let contact
  if (trajectory) {
    const { first, impact, second, result } = trajectory
    if (t < impact) contact = first
    else if (['イン', '自陣に落下', 'レット'].includes(result))
      contact = t >= second ? second : impact
  } else if (!vs && state === 'in') contact = driveDuration * bounceAt
  if (contact === undefined || t < contact) return
  const progress = (t - contact) / 0.2
  if (progress >= 1) return
  const { x, z } = trajectory ? trajectory.at(contact) : drivePosition(bounceAt, ripple.position)
  if (Math.abs(x) > 1.6 || Math.abs(z) > 2.5) return
  const side = vs && duel.source ? -1 : 1
  ripple.position.set(side * x, 1.035, !vs && cpuPath ? -z : side * z)
  ripple.material.color.setHex(flair.tint ?? 0x89faff)
  // 同じ着台では1度だけ散らす。
  const landing = contact + (vs ? duel.since : since)
  if (landing !== landed) {
    landed = landing
    flair.burst(ripple.position, 0.7)
  }
  ripple.scale.setScalar(0.13 + 0.27 * progress)
  ripple.material.opacity = 0.95 * (1 - progress)
  ripple.visible = true
}

/** 飛んでいる球の道のり。コートの向きにそろえて渡す。 */
function flying(now) {
  const vs = mode === 'duel'
  if (vs ? !duel.challenge || duel.phase !== 'flight' : !soloChallenge || !['in', 'out', 'bounce'].includes(phase)) return
  const route = vs ? duel.path : path ?? cpuPath
  if (!route) return
  const flipX = vs && duel.source ? -1 : 1, flipZ = vs ? flipX : path ? 1 : -1
  return {
    t: (now - (vs ? duel.since : since)) / 1000,
    impact: route.impact, second: route.second, hidden: route.hidden, frozen: route.frozen, smash: route.isSmash,
    at(t) {
      const { x, y, z } = route.at(t)
      return { x: flipX * x, y, z: flipZ * z }
    },
  }
}
const serverTag = $('#server-tag')
let pan = 0, closeUp = 1
function trackBall(now, dt, state, age, smash, chance) {
  // 構え中はサーバーの手が離れる間だけ球を隠し、光源の数は保つ。
  const server = mode === 'duel' ? players[duel.server] : homeServes() ? home : undefined
  const appeal = server?.appeal
  ball.material.visible = state !== 'idle' || !appeal || now >= appeal.start + appeal.duration
  chaos.step(now, dt, flying(now), ball)
  updateBallMarkers(chance, smash)
  const hideServer = state !== 'idle' || practice || (mode === 'duel' && !bothReady())
  if (serverTag.hidden !== hideServer) serverTag.hidden = hideServer
  if (!hideServer) {
    const opponent = mode === 'duel' ? duel.server === (guest ? 0 : 1) : !homeServes()
    serverTag.classList.toggle('opponent', opponent)
  }
  const started = mode === 'duel' ? duel.since : since, elapsed = now - started
  const struck = state === 'out' || state === 'in' || state === 'flight'
  if (struck || state === 'toss' || state === 'idle')
    wearBall(mode === 'duel' ? (state === 'flight' ? duel.source : duel.server) : state === 'out' ? 0 : state === 'in' ? 1 : Number(!homeServes()))
  if (struck && launched !== started) {
    launched = started
    flair.burst(impact.position, smash ? 1.6 : 1)
  }
  drawRipple(state, elapsed / 1000)
  const fade = state === 'out' || state === 'in' || state === 'flight'
    ? 1 - T.MathUtils.clamp(elapsed / (smash ? 205 : 145), 0, 1) : 0
  impact.visible = fade > 0 && !flair.on
  impact.scale.setScalar((smash ? 1.85 : 1.05) * (1 - 0.62 * fade))
  impact.material.opacity = fade
  spill.intensity = ball.material.visible ? 0.036 + (smash ? 0.29 : 0.12) * fade * fade : 0
  const moving = state !== 'idle' && state !== 'toss' && state !== 'point'
  sampleTrail(now, ball.visible && (moving || state === 'toss'), smash)
  pan = T.MathUtils.damp(pan, moving ? T.MathUtils.clamp(ball.position.x, -1.6, 1.6) : 0, 4, dt)
  const ready = age === undefined ? 0 : 1 - T.MathUtils.smoothstep(age, 0, 0.78)
  closeUp = ready > closeUp ? T.MathUtils.damp(closeUp, ready, 7, dt) : ready
}
// 高い球を追い始める前後だけ、視線と画角の変化を緩やかにする。
function lobLift(height) {
  const excess = height - 3.1
  const width = 0.3
  if (excess <= -width) return 0
  if (excess >= width) return excess
  return (excess + width) ** 2 / (4 * width)
}
let beatStart, lastBeat, beatHue
function beatZoom(now) {
  if (!trial?.has('beat') || reducedMotion.matches) return 0
  beatStart ??= now
  const time = (now - beatStart) / 560
  const beat = Math.floor(time)
  if (beat !== lastBeat) {
    lastBeat = beat
    beatSound(beat % 2 === 1)
    throwConfetti(true)
    beatHue = beat
  }
  const progress = time - beat
  // 低音の立ち上がりで大きく傾き、短い揺り戻しを重ねて中央へ戻す。
  const pulse = 1 - T.MathUtils.smoothstep(progress, 0, 0.92)
  const shake = Math.cos(progress * Math.PI * 6) * (1 - progress) ** 3
  chaos.beat(pulse, beatHue)
  return (beat % 2 ? 1 : -1) * (0.68 * pulse + 0.32 * shake)
}
const footing = new T.Vector3(), sighted = new T.Vector3()
/** 自分のアバターの目の位置から、相手のコートを見る。決め動作のあいだだけ、体の後ろへ離れて全身を見せる。 */
function seeThrough(rig, dt, turn, beat) {
  rig.body.root.getWorldPosition(footing)
  ball.getWorldPosition(sighted)
  rig.aside = rig.leave.step(dt, { showing: rig.showing, hurry: rig.hurry, still: reducedMotion.matches })
  const { x, y, z, pitch, yaw, field } = pullBack(rig.eyes.step(dt, footing, sighted, turn, camera.aspect), footing, rig.aside, camera.aspect)
  camera.position.set(x, y, z)
  camera.rotation.set(pitch, yaw, 0.3 * beat, 'YXZ')
  camera.fov = field
  camera.zoom = 1 + 0.3 * Math.abs(beat)
}
function frameCourt(side, dt, age, serving, turn, beat = 0) {
  if (firstPerson) seeThrough(players[side === 1 ? 0 : 1], dt, { ...turn, serving: serving && age !== undefined, tossing: serving && age > 0 }, beat)
  else overlook(side, age, serving, beat)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  // 対戦では同じ球を反対側から見るため、視点ごとに手前の球を大きく描く。
  const size = depthSize(side, ball.position.z)
  drawTrail(z => depthSize(side, z))
  ball.scale.setScalar(radius * size)
  const height = Math.max(0, ball.position.y - 1.02 - radius)
  shadow.material.opacity = 0.88 / (1 + 0.85 * height)
  shadow.scale.x = shadow.scale.z = size * (0.14 + height * 0.038)
  chaos.frame(camera, ball, z => depthSize(side, z), firstPerson ? Math.max(1, camera.position.distanceTo(sighted)) : undefined)
  if (groove) dressGroove()
  home.body.focus(camera, ball, side === 1, firstPerson && side === 1 ? 1 - home.aside : 0)
  if (mode === 'duel') players[1].body.focus(camera, ball, side === -1, firstPerson && side === -1 ? 1 - players[1].aside : 0)
  renderCourt(camera)
}
/** 選手の後ろの高い所から、コート全体を見下ろす。 */
function overlook(side, age, serving, beat) {
  // 対戦は両視点で同じ打点に戻す。CPUのトスだけは1秒で打つ。
  const contact = mode === 'duel' || serving ? toss.reach : 1
  const rise = age === undefined ? 0 : Math.sin(Math.PI * Math.min(1, age / contact)) ** 2
  const x = side * pan
  // レシーブでは構えから少し引き、トス頂点を画角に収めて視線の上下動を抑える。
  const zoom = serving ? closeUp : 0.62 * closeUp
  const aim = serving ? 0.81 * zoom + 0.57 * rise : 1.03 * zoom + 0.68 * rise
  const field = serving ? 4.4 * zoom : 6 * zoom + 1.8 * rise
  camera.position.set(1.12 * x + 1.48 * zoom, 4.45 - 1.95 * zoom, 10.8 + 1.65 * zoom)
  // 横転で高く上がった球が画面上端に切れないよう、頂点付近だけ少し見上げる。
  const lob = age === undefined ? lobLift(ball.position.y) : 0
  camera.lookAt(0.11 * x + 0.62 * beat, 0.82 + 0.30 * Math.abs(beat) + aim + 0.55 * lob, 0)
  camera.fov = Math.max(30 - 8.4 * zoom + field + 3 * lob, 2 * Math.atan((0.30 - 0.084 * zoom) / camera.aspect) * 180 / Math.PI)
  camera.zoom = 1 + 0.55 * Math.abs(beat) * Math.min(1, camera.aspect)
  if (beat) camera.rotateZ(0.52 * beat)
}
// 準備画面が全面を覆う間は、シェーダーを用意する最初の数十コマのあと、描画をほぼ止める。
let hiddenFrames = 0
function covered() {
  return mode === 'duel' ? !$('#pairing').hidden
    : !$('#qr').hidden && $('#qr').hasAttribute('src') && document.body.classList.contains('solo-pairing') &&
      !document.body.classList.contains('offline')
}
function renderCourt(view) {
  if (!covered()) hiddenFrames = 0
  else if (++hiddenFrames > 40 && hiddenFrames % 60) return
  const split = mode === 'duel' && !room && !finalists.visible && !show?.replay
  film.shoot(view, innerWidth / (split ? 2 : 1), innerHeight, previousFrame)
}
function resize() {
  const split = mode === 'duel' && !room
  camera.aspect = innerWidth / innerHeight / (split ? 2 : 1)
  renderer.setSize(innerWidth, innerHeight, false)
}
resize()
addEventListener('resize', resize)
// 手元を過ぎてからも、台の後ろで球が腰の高さまで落ちる間は拾える。
function scoopFar() {
  // t=1.5 でバウンド後の高さは0.82。速い球はその前に画面手前の限界に達する。
  return Math.min(scoopLimit, T.MathUtils.lerp(startZ, handZ, 1.5))
}
function cutFar() {
  // サーブと浮き球は通常のラリーと異なる放物線で落ちる。床付近では延長しない。
  if (cpuPath) return ball.position.y < cutFloor ? scoopFar() : cutLimit
  return Math.min(cutLimit, T.MathUtils.lerp(startZ, handZ, 1.56))
}
const points = $('#points')
const pointBoard = $('#point-board')
pointBoard.onanimationend = event => {
  if (event.target === pointBoard) pointBoard.hidden = true
}
const result = $('#result')
const restart = $('#restart')
for (const button of document.querySelectorAll('button')) button.addEventListener('click', buttonClick)
const difficulty = $('#difficulty')
const levelBadge = $('#challenge-level')
const levelNames = { easy: '弱', normal: '中', hard: '強', expert: '最強' }
const levelName = level => [levelNames[Object.keys(levelNames).find(name => cpuLevels[name] === level)]]
function showLevel(streak) {
  say(levelBadge, 'CPU {0}', levelName(challengeLevel(streak)))
}
const selectedLevel = (streak = soloStreak) => practice ? cpuLevels.easy : soloChallenge ? challengeLevel(streak) : cpuLevels[difficulty.querySelector(':checked').value]
// クリック後はすぐに↑とスペースで打てる。Tabで選択中はラジオボタンのキー操作を優先。
difficulty.onclick = e => {
  if (e.detail && e.target.matches('input')) e.target.blur()
}
const audio = $('audio')
let tune // リズムスマッシュの曲。モードを選んだときに用意する。
const volume = $('#volume')
const level = $('#music-level output')
function setVolume() {
  audio.volume = volume.valueAsNumber / 100
  level.value = volume.value + '%'
  volume.style.setProperty('--level', volume.value + '%')
  if (tune) tune.volume = volume.valueAsNumber / 100
}
volume.value = recall('volume') ?? volume.value
setVolume()
volume.oninput = setVolume
// ブラウザによる中断と、設定で止めた場合を区別する。
let musicOn = recall('music') === 'on'
// リズムスマッシュの曲が鳴る間は、BGMを止めておく。
let hushed = false
function selectMusic(track) {
  hushed = !track
  if (hushed) return audio.pause()
  const src = './' + track + '.mp3'
  if (audio.getAttribute('src') === src) return restoreMusic()
  audio.src = src
  if (musicOn && !document.hidden) playMusic()
}
async function playMusic() {
  if (audio.error) audio.load()
  try {
    await audio.play()
  } catch (error) {
    // 前回オンにしていた場合は、ページを開いて最初の操作から鳴らす。
    if (!['AbortError', 'NotAllowedError'].includes(error.name)) console.error('BGMを再生できません', error)
  }
}
let hitsFrom = recall('hits') === 'screen' ? 'screen' : 'phone'
settings.querySelector(`[name="hits"][value="${hitsFrom}"]`).checked = true
// リズムスマッシュで遊んでいる間だけ true。
let groove = false
function showMusic() {
  settings.querySelector(`[name="music"][value="${musicOn ? 'on' : 'off'}"]`).checked = true
  volume.disabled = !musicOn && !groove
}
showMusic()
// 遠隔対戦では、それぞれのPCの設定で自分の画面だけが変わる。
let firstPerson
function resetEyes() {
  for (const rig of players) {
    rig.eyes.reset()
    rig.leave.reset()
    rig.aside = 0
  }
}
function setView(first) {
  firstPerson = first
  document.body.dataset.view = first ? 'first' : 'standard'
  resetEyes()
}
setView(recall('view') === 'first')
settings.querySelector(`[name="view"][value="${document.body.dataset.view}"]`).checked = true
settings.querySelector(`[name="language"][value="${language}"]`).checked = true
$('#open-settings').onclick = () => settings.showModal()
settings.onclose = () => {
  // 試合中のスペースキーで、設定がまた開かないようにする。
  if (mode !== 'menu') $('#open-settings').blur()
}
settings.onchange = ({ target }) => {
  if (target.name === 'language') return setLanguage(target.value)
  if (target === volume) return remember('volume', volume.value)
  if (target.name === 'view') {
    setView(target.value === 'first')
    return remember('view', target.value)
  }
  if (target.name === 'hits') {
    hitsFrom = target.value
    remember('hits', hitsFrom)
    if (hitsFrom === 'screen') hitBall(0.8, false, undefined, true)
    return
  }
  musicOn = target.value === 'on'
  remember('music', target.value)
  showMusic()
  if (musicOn) {
    enableSound()
    restoreMusic()
  } else audio.pause()
}

function restoreMusic() {
  if (musicOn && !hushed && !document.hidden && audio.paused && !audio.error) playMusic()
}
function restoreAudio(event) {
  if (document.hidden) return
  enableSound()
  restoreMusic()
}
sound.addEventListener('statechange', () => {
  if (sound.state === 'running') restoreMusic()
})
document.addEventListener('visibilitychange', restoreAudio)
addEventListener('pointerdown', restoreAudio)
addEventListener('keydown', restoreAudio)

const voices = {}
let voiceSource
for (const name of ['win', 'lose', 'p1', 'p2']) {
  loadSound('/' + name + '.mp3').then(buffer => { voices[name] = buffer })
    .catch(error => console.warn('勝敗ボイスを読み込めません', name, error))
}

function announceResult(name) {
  if (!voices[name] || sound.state !== 'running') return
  voiceSource = sound.createBufferSource()
  voiceSource.buffer = voices[name]
  voiceSource.connect(sound.destination)
  voiceSource.start()
}

let cheerClip, cheerSource
let cheerAt = -Infinity, ovation = false
loadSound('/cheer.mp3').then(buffer => { cheerClip = buffer })
  .catch(error => console.warn('歓声を読み込めません', error))

function celebrate(now, streak, smash) {
  ovation = !soloChallenge && !duel.challenge && (streak >= 10 || !!smash)
  cheerAt = now
  cheerSound()
}
function cheerSound(volume = 0.72) {
  if (!cheerClip || sound.state !== 'running') return
  cheerSource?.stop()
  cheerSource = sound.createBufferSource()
  cheerSource.buffer = cheerClip
  cheerSource.playbackRate.value = 0.96 + Math.random() * 0.08
  const gain = sound.createGain()
  gain.gain.value = volume
  cheerSource.connect(gain).connect(sound.destination)
  cheerSource.start(sound.currentTime + 0.07)
}

// 結果画面に並べる成績。席ごとの値は 1P・自分が先。
let tally
function resetTally() {
  tally = { from: undefined, longest: 0, smashes: [0, 0], runs: [0, 0], run: 0, last: undefined }
}
resetTally()
function record(winner, streak, smash) {
  tally.longest = Math.max(tally.longest, streak)
  if (smash) tally.smashes[winner]++
  tally.run = tally.last === winner ? tally.run + 1 : 1
  tally.last = winner
  tally.runs[winner] = Math.max(tally.runs[winner], tally.run)
}

let score = 0,
  losses = 0,
  phase = 'idle',
  since = 0
let path, cpuPath, pointAt, bounced, firstBounce, windup
let switchedFace, earlyReturn
let startZ, startY, from, receiverX, to = 0
// 移動や打球判定は球の中心を基準にし、ラケットの厚さや振り抜きの分は描画時にずらす。
const cpuPoint = new T.Vector3(), cpuStart = new T.Vector3()
let cpuLevel, driveDuration, lastPace, receive, cpuFront, startFront
let homeRollStreak = 0, cpuStanceX = 0, cpuFatigue = 0
const expertMatch = () => mode === 'solo' && !soloChallenge && cpuLevel === cpuLevels.expert

function homeDefense(x) {
  return matchReceive(receiverX, x, cpuPath?.receiveAt ?? driveDuration, cpuPath, homeRollStreak)
}

function soloRoll(x) {
  if (!expertMatch()) return playerRoll(receiverX, x, soloChallenge, cpuPath)
  const defense = homeDefense(x)
  return defense.rollDirection || defense.missRoll
}

function feed(now, origin, trajectory, given) {
  phase = 'in'
  earlyReturn = undefined
  bounced = firstBounce = false
  impact.position.copy(origin)
  if (trajectory?.isSmash) hitBall(1, true)
  else rubberHit(0.98, 0.78)
  const lastX = path?.at(0).x ?? 0
  receiverX = lastX
  if (expertMatch() && path)
    receiverX = cpuRecoveryX(cpuLevel, receiverX, path.catchAt, homeRollStreak)
  whiffs = 0
  balkUntil = undefined
  startZ = origin.z
  startY = origin.y
  from = origin.x
  cpuPoint.copy(origin)
  let drive
  if (!trajectory) {
    drive = given ?? cpuDrive(cpuLevel, from, receiverX, soloChallenge, Math.random(), Math.random(), Math.random(),
      { lastX, lastDuration: lastPace, counter: path?.isSmash, rolled: home.rollDirection })
    // ギミック中は通常の返球も球筋にして、進み方を変えられるようにする。
    if (trial) trajectory = drivePath(from, drive.x, startZ, startY, drive.duration)
  }
  lastPace = drive?.duration
  if (trial && trajectory.first === undefined) trajectory = trial.blown(trial.incoming(trajectory))
  cpuPath = trajectory
  if (trajectory) {
    driveDuration = undefined
    to = trajectory.at(trajectory.impact).x
  } else {
    driveDuration = drive.duration
    to = drive.x
  }
  path = undefined
  chaos.hit(trajectory?.isSmash, true)
  since = now
}
let soloChallenge, soloStreak
function soloOver() {
  return !soloChallenge ? gameOver(score, losses) : score + losses > 0
}
// 練習は soloChallenge と同じく1人用の一種。CPUが同じ球を出し続け、点数は数えない。
let practice = false
const homeServes = () => !practice && !groove && playerServes(score, losses)
const practicePanel = $('#practice'), lessonPicker = $('#lessons'), verdictBoard = $('#verdict')
for (const [value, { name }] of Object.entries(lessons)) {
  const option = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span')
  Object.assign(input, { type: 'radio', name: 'lesson', value, autocomplete: 'off', checked: value === 'fore' })
  say(text, name)
  option.append(input, text)
  lessonPicker.append(option)
}
const lessonName = () => lessonPicker.querySelector(':checked').value
let hit = false, whiffed, combo = 0, byKey = false
function showLesson() {
  const lesson = lessons[lessonName()]
  say($('#lesson-name'), lesson.name)
  say($('#lesson-how'), ...howTo(lesson, home.side.scale.x < 0))
}
lessonPicker.onchange = () => {
  showLesson()
  combo = 0
  verdictBoard.hidden = true
  readyForServe(performance.now())
}
lessonPicker.onclick = e => {
  if (e.detail && e.target.matches('input')) e.target.blur()
}
// スマホの準備ができるまで球を出さない。キーボードでは ↑ で始める。
const drillReady = now => home.stance ? now >= (goAt ?? 0) + 500 : byKey
function startByKey() {
  if (home.stance || phase !== 'idle') return
  byKey = true
  selectMusic('rally')
}
function nextBall() {
  hit = false
  whiffed = undefined
  verdictBoard.hidden = true
}
function whiff(kind) {
  whiffed = kind
  combo = 0
  showNote(missed(lessonName(), kind))
}
function swungLate(shot, now) {
  if (!practice || phase !== 'point' || hit || whiffed || shot.nearOnly || now - pointAt > 500) return
  whiff('late')
  missSwing(home, shot, now)
}
function showVerdict(verdict) {
  hit = true
  combo = verdict.good ? combo + 1 : 0
  showNote(verdict)
  if (!verdict.good) return
  rowSound(Math.min(combo, 5))
  if (combo % 5) return
  celebrate(performance.now())
  if (!reducedMotion.matches) throwConfetti(true)
}
// 打った球は落ちた所で、打てなかった球は通り過ぎた所で終える。
function finishBall() {
  if (!hit) {
    if (whiffed) return
    combo = 0
    showNote(missed(lessonName(), undefined, home.side.scale.x < 0))
  } else if (path.result !== 'イン') showNote(fault(path.result))
}
function showNote({ word, place, good, perfect, tip }) {
  verdictBoard.hidden = true
  void verdictBoard.offsetWidth // 同じ言葉が続いても、毎回出し直す。
  verdictBoard.dataset.grade = perfect ? 'perfect' : good ? 'good' : 'retry'
  say(verdictBoard.querySelector('strong'), word)
  const meter = verdictBoard.querySelector('.meter')
  meter.hidden = place === undefined
  meter.style.setProperty('--place', place ?? 0)
  say(verdictBoard.querySelector('p'), ...(tip ?? ['']))
  const run = verdictBoard.querySelector('small')
  run.hidden = combo < 2
  say(run, '{0}回連続', combo)
  verdictBoard.hidden = false
}
// 返した球が体を通り抜けないよう、CPUは着地点の反対側へよける。
function stepAside(dt) {
  const { x } = path.at(path.impact)
  cpuPoint.x = T.MathUtils.damp(cpuPoint.x, x > -0.2 ? -1.15 : 0.75, 7, dt)
}
// ラリーチャレンジで発動中のギミック。
let trial, recentTrials = [], whiffs = 0, balkUntil
const trialBanner = $('#gimmick')
function setTrial(next) {
  if (!next && !trial) return
  trial = duel.trial = next
  beatStart = lastBeat = undefined
  beatConfetti.clear()
  chaos.versus = mode === 'duel'
  chaos.set(next)
  trialBanner.hidden = true
  const names = next?.names.map(name => [gimmicks[name].name]) ?? []
  const line = ['', '{0}', '{0} × {1}', '{0} × {1} × {2}'][names.length]
  say($('#score small'), line, ...names)
  if (!next) {
    delete document.body.dataset.effect
    return
  }
  document.body.dataset.effect = next.names.join(' ')
  // 14種類のうち直近の9つは出さない。
  recentTrials = [...next.names, ...recentTrials].slice(0, 9)
  void trialBanner.offsetWidth // 続けて出るときも、毎回出し直す。
  trialBanner.dataset.size = names.length
  say(trialBanner.querySelector('strong'), line, ...names)
  // 重なったときは、返し方の決まりがあるものを優先して教える。
  const lead = next.names.find(name => gimmicks[name].kind === 'table') ?? next.names.find(name => gimmicks[name].kind === 'ball') ?? next.names[0]
  say(trialBanner.querySelector('small'), gimmicks[lead].hint)
  trialBanner.hidden = false
  alarmSound(names.length)
}
trialBanner.onanimationend = event => {
  if (event.target === trialBanner) trialBanner.hidden = true
}
// slot は返した人。CPUの返球は undefined で、次に人が打つ直前になるため、そこでは始めない。
function trialCount(streak, slot) {
  if (trial && streak >= trial.until) return setTrial()
  if (trial) {
    if (slot !== undefined) trial.land(slot, mode === 'solo')
    return chaos.land()
  }
  if (slot === undefined) return
  const next = drawTrial(streak, { solo: mode === 'solo', recent: recentTrials })
  if (next) setTrial(next)
}
function challengeCount(streak, slot) {
  $('#score b').textContent = streak
  if (!streak) return setTrial()
  trialCount(streak, slot)
}
function countReturn(slot) {
  soloStreak++
  if (!soloChallenge) return
  $('#score b').textContent = soloStreak
  if (challengeLevel(soloStreak) !== challengeLevel(soloStreak - 1)) showLevel(soloStreak)
  trialCount(soloStreak, slot)
}
let matchRequest
async function updateMatchTotal(method) {
  if (method === 'GET' && matchRequest) return
  const signal = AbortSignal.timeout(6000)
  matchRequest = signal
  const badge = $('#match-total')
  try {
    const response = await fetch('/api/matches', { method, keepalive: method === 'POST', signal })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const { total } = await response.json()
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid match total')
    if (matchRequest !== signal) return
    badge.querySelector('strong').firstChild.data = (total + 1000).toLocaleString('ja-JP')
    badge.hidden = false
  } catch (error) {
    if (matchRequest === signal) badge.hidden = true
    console.warn('Match counter', error)
  } finally {
    if (matchRequest === signal) matchRequest = undefined
  }
}

function showScore() {
  const vs = mode === 'duel'
  const [a, b] = vs ? duel.score : [score, losses]
  const over = vs ? duel.over : soloOver()
  const mine = vs ? duel.server === 0 : playerServes(a, b)
  if (over && result.hidden) {
    if (match) advance(rounds, match, a > b ? 0 : 1)
    if (countMatches && !guest && !soloChallenge && !duel.challenge) updateMatchTotal('POST')
    for (const rig of players) rig.appeal = undefined
    startFinale(a, b)
  }
  result.hidden = !over
  if (!over) stopFinale()
  if (duel.challenge || soloChallenge) {
    const streak = vs ? duel.streak : soloStreak
    $('#score b').textContent = streak
    if (soloChallenge) showLevel(streak)
    points.dataset.server = points.dataset.winner = ''
    label(points, 'aria-label', '連続返球数・やり直し')
    if (over) setTrial()
    return
  }
  $('#score b').textContent = a
  $('#losses b').textContent = b
  points.dataset.server = over ? '' : mine ? 'player' : 'cpu'
  points.dataset.winner = !over ? '' : a > b ? 'player' : 'cpu'
  if (over) {
    if (match) say($('#restart span'), rounds.at(-1)[0].winner ? '最終結果' : '次の試合へ')
  }
  if (over) label(points, 'aria-label', '{0}・やり直し', $('#headline').textContent)
  else label(points, 'aria-label', '{0}のサーブ・やり直し', vs ? (mine ? '1P' : '2P') : [mine ? '自分' : 'CPU'])
}
function readyForServe(now) {
  pointBoard.hidden = true
  home.body.express()
  cpuBody.express()
  phase = 'idle'
  soloStreak = 0
  driveDuration = undefined
  since = now
  homeRollStreak = cpuFatigue = 0
  path = cpuPath = windup = receive = undefined
  switchedFace = earlyReturn = undefined
  to = 0
  home.hitAt = -Infinity
  home.missX = undefined
  home.rollDirection = 0
  home.strikeFace = undefined
  const mine = homeServes()
  // CPUは自分のサーブごとに表と裏を交互に使う。レットなら同じ面でやり直す。
  const total = score + losses
  const firstServe = total < 20 ? total % 2 === 0 : total % 4 === 1
  cpuFront = !mine && firstServe ? 1 : 0
  cpuPoint.set(mine ? 0 : cpuFront ? -0.55 : 0.55, mine ? 1.23 : 1.55, -toss.z)
  ball.position.set(0, toss.height(0), mine ? toss.z : -toss.z)
}
const between = (low, size, high) => Math.min(high, Math.max(low, size * Math.min(innerWidth, innerHeight) / 100))
const winConfetti = confetti($('#confetti'), () => between(24, 5.8, 76)), beatConfetti = confetti($('#beat-confetti'), () => between(16, 3.8, 42))
// kind は true がビートズームの小さな紙吹雪、'combo' と 'grand' がリズムスマッシュのコンボの区切り。省くと勝利の紙吹雪。
function throwConfetti(kind = false) {
  const { layer = beatConfetti, ...flight } = {
    true: { count: 22, wide: [14, 43], tall: [48, 105], late: 45, life: [560, 800] },
    combo: { count: 160, wide: [0, 24], tall: [48, 105], late: 420, life: [1350, 1950] },
    grand: { count: 110, wide: [0, 60], tall: [48, 128], late: 160, life: [1350, 1950], gold: true },
    // 結果画面では両脇に収め、中央の勝者と名前にかけない。
    false: { layer: winConfetti, count: 160, wide: [0, 24], tall: [48, 105], late: 420, life: [1350, 1950] },
  }[kind]
  layer.throw(flight)
}

function reactToPoint(left) {
  if (duel.challenge || soloChallenge) return
  const totals = mode === 'duel' ? duel.score : [score, losses]
  for (const [i, side] of Array.from(pointBoard.children).entries()) {
    const scored = i === (left ? 0 : 1)
    side.classList.toggle('scored', scored)
    say(side.querySelector('span'), ...sideName(i))
    const number = side.querySelector('b')
    number.dataset.previous = totals[i] - Number(scored)
    number.textContent = totals[i]
  }
  pointBoard.hidden = false
  if (!result.hidden) return
  cheerPoint(left ? 0 : 1, totals[0] + totals[1])
  home.body.express(left)
  const opponent = mode === 'duel' ? players[1].body : cpuBody
  opponent.express(!left)
  say($('#score-announcement'), '{0} {1} – {2} {3}', sideName(0), totals[0], sideName(1), totals[1])
}
const intro = $('#intro')
// 遠隔対戦では両画面ともホストが入力に付けた時刻で開始を判定する。
let goAt
function drawIntro(now) {
  const show = Number.isFinite(goAt) && now >= goAt - 1000 && now < goAt + 450
  intro.hidden = !show
  if (!show) return
  const go = now >= goAt
  const text = go ? 'GO!' : 'READY'
  if (intro.textContent !== text) intro.textContent = text
  intro.classList.toggle('go', go)
}
function begin(now = performance.now()) {
  goAt = undefined
  recentTrials = []
  setTrial()
  chaos.clear()
  document.body.classList.toggle('solo-pairing', mode === 'solo')
  say($('#score-announcement'), '')
  localSwing = undefined
  pan = 0
  closeUp = 1
  sampleTrail(0, false)
  cheerAt = -Infinity
  ovation = false
  cheerSource?.stop()
  cheerSource = undefined
  voiceSource?.stop()
  voiceSource = undefined
  restart.blur()
  cpuBody.reset()
  for (const rig of players) {
    rig.appeal = undefined
    rig.body.reset()
  }
  resetTally()
  footage.watch(mode === 'duel' ? players.map(rig => rig.side) : [home.side, cpuSide])
  combo = 0
  // キーボードで遊んでいた曲は、やり直すとすぐに始める。
  byKey = groove && session?.device === 'key'
  nextBall()
  if (practice) showLesson()
  stopGroove()
  if (mode === 'duel') duel.restart()
  else {
    score = losses = 0
    readyForServe(performance.now())
  }
  showScore()
  pairing(now)
}
function requestRestart() {
  if (match?.winner) return
  if (!room) return begin()
  if (bothReady()) localInput({ slot: 0, restart: true })
}
points.onclick = requestRestart
restart.onclick = () => match?.winner ? showBracket() : requestRestart()
function finishDive(rig, endX, now) {
  const direction = mode === 'duel' ? duel.rollDirection(endX) : soloRoll(endX)
  if (!direction || rig.missX !== undefined) return
  rig.hitAt = now
  rig.rollStart = rig.lean
  rig.rollDirection = direction
  rig.stretch = 0
  rig.missX = endX - direction * 0.38
  rollSound()
}
function point(now, winner) {
  if (earlyReturn) missSwing(home, earlyReturn.shot, now)
  if (phase === 'in' && winner === 'cpu')
    finishDive(home, cpuPath ? cpuPath.at(cpuPath.receiveAt).x : to, now)
  phase = 'point'
  earlyReturn = undefined
  pointAt = now
  if (practice) return finishBall()
  if (winner === 'player') score++
  if (winner === 'cpu') losses++
  if (winner !== 'let') record(winner === 'player' ? 0 : 1, soloStreak, winner === 'player' ? path?.isSmash : cpuPath?.isSmash)
  if (winner !== 'let') celebrate(now, soloStreak, winner === 'player' ? path?.isSmash : cpuPath?.isSmash)
  showScore()
  if (winner !== 'let') reactToPoint(winner === 'player')
}
function throwBall(now) {
  tally.from ??= performance.now()
  if (practice) verdictBoard.hidden = true // トスの間は相手の手元を見せる。
  tossSound()
  document.body.classList.remove('solo-pairing')
  if (!homeServes()) cpuLevel = selectedLevel()
  phase = 'toss'
  since = now
  home.hitAt = -Infinity
}
function requestToss() {
  if (groove) return grooveByKey()
  if (practice) return startByKey()
  if (phase !== 'idle' || !homeServes() || performance.now() < goAt) return
  if (!home.stance) selectMusic('rally')
  throwBall(performance.now())
}
function positionToss(now) {
  const mine = homeServes()
  const t = toss.time((now - since) / 1000, mine)
  ball.position.y = toss.height(t)
  if (!mine) {
    const move = T.MathUtils.smoothstep(t, 0.73, 1)
    cpuPoint.x = (cpuFront ? -0.55 : 0.55) * (1 - move)
    cpuPoint.y = T.MathUtils.lerp(1.55, toss.height(1), move)
    if (t >= 1 && practice) {
      ball.position.y = toss.height(1)
      const { drive, trajectory } = lessonBall(lessons[lessonName()], home.side.scale.x < 0)
      feed(now, ball.position, trajectory, drive)
      nextBall()
    } else if (t >= 1) {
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
  return cpuPath?.impact ?? driveDuration * bounceAt
}
function cpuSmashCue(seconds) {
  return !soloChallenge && smashPreview(cpuPath, seconds) &&
    seconds >= cpuPath.impact - smashLeadMs / 1000 && ball.position.z <= scoopFar()
}
function swing(shot) {
  if (groove) return grooveSwing(shot)
  if (shot.nearOnly && (phase !== 'in' || earlyReturn)) return
  const rotation = shot.rotation ?? home.wrist.clone()
  const now = performance.now()
  if (phase === 'toss') {
    if (!homeServes() || !toss.canHit(shot)) return
    const age = positionToss(now)
    if (phase !== 'toss') return
    if (age < toss.start) return missSwing(home, shot, now, false)
    if (age < toss.reach) {
      windup = { shot, rotation, start: windup?.start ?? age }
      return
    }
  } else {
    if (phase === 'in') incoming(now, now - since)
    if (phase !== 'in') return swungLate(shot, now)
    if (shot.nearOnly && (!bounced || !nearHand(ball.position.z) || !canReturn(shot))) return
    const bounce = since + bounceTime() * 1000
    const hand = since + (cpuPath?.receiveAt ?? driveDuration) * 1000
    const { lead, late } = trial?.window ?? { lead: returnLeadMs, late: Infinity }
    if (now < balkUntil) return
    if (bounce - now > lead || now - hand > late) {
      if (practice) whiff('early')
      // ギミック中に振り回し続けても当たらないよう、2度目の空振りからは構え直す時間を取る。
      if (trial && ++whiffs > 1) balkUntil = now + balkMs
      return missSwing(home, shot, now)
    }
    const contact = contactTime(shot, now, bounce, hand)
    if (!bounced || contact > now) {
      // 再入力で腕を引き直さない。判定には直近の入力時刻を使う。
      const motionStart = earlyReturn?.motionStart ?? now
      earlyReturn = { shot, rotation, start: now, motionStart, contact }
      home.hitAt = -Infinity
      return
    }
    earlyReturn = undefined
  }
  strike(now, shot, rotation)
}
function strike(now, shot, rotation) {
  const defense = phase === 'in' && expertMatch() ? homeDefense(ball.position.x) : undefined
  if (phase === 'in' && !soloChallenge && (defense ? !defense.reachable : rollMiss(receiverX, ball.position.x, cpuPath))) {
    earlyReturn = switchedFace = undefined
    const direction = Math.sign(ball.position.x - receiverX)
    missSwing(home, shot, now)
    home.rollDirection = direction
    home.missX = ball.position.x - direction * 0.38
    rollSound()
    return point(now, 'cpu')
  }
  contactPose(home, now, shot, rotation, ball.position)
  returnBall(now, shot, defense)
  switchedFace = undefined
  earlyReturn = undefined
}
function missSwing(rig, shot, now, audible = true) {
  animateSwing(rig, shot, now)
  if (audible) missSound()
}
function animateSwing(rig, shot, now) {
  rig.rollStart = rig.lean
  rig.rollDirection = rig.stretch = 0
  rig.swingDirection = shot.direction
  rig.strikeFace = shot.face
  rig.hitAt = now
  rig.swingBrush = shot.brush
}
function contactPose(rig, now, shot, rotation, position) {
  rig.lastHit = shot
  animateSwing(rig, shot, now)
  placePaddle(rig, shot, rotation, position)
}
// 手の中心から指先まで約0.15。指が下を向くほど台から離す。
function handClearance(rotation) {
  const down = Math.max(0, -head.copy(up).applyQuaternion(rotation).y)
  return 0.115 + 0.055 * down
}
function placePaddle(rig, shot, rotation, position) {
  const { player, swingCenter, contactRotation } = rig
  normal.copy(localZ).applyQuaternion(rotation)
  if (normal.z < 0) normal.negate()
  swingCenter.copy(position)
  swingCenter.x *= rig.side.scale.x
  // 裏打ちでは手の甲の装甲、スリッパでは膨らんだ甲の高さに合わせる。
  let surfaceDepth = rubberOffset + rubberDepth
  if (!player.visible) surfaceDepth = shot.face === 'front' ? palmHeight : 0.055
  else if (shot.face === 'back' && player.getObjectByName('slipper')?.visible) surfaceDepth = 0.2
  swingCenter.addScaledVector(normal, radius + surfaceDepth)
  // 台すれすれの球は面の下側で受ける。球は動かさず、面に沿って中心を上げる。
  const aboveTable = 1 - T.MathUtils.smoothstep(swingCenter.z, 2.8, 2.95)
  const clearance = player.visible ? paddleHeight : handClearance(rotation)
  const rise = (1.02 + clearance - swingCenter.y) * aboveTable
  if (rise > 0) {
    head.copy(up).addScaledVector(normal, -normal.y).normalize()
    const offset = head.y > 0 ? Math.min(player.visible ? paddleHeight - radius : 0.06, rise / head.y) : 0
    swingCenter.addScaledVector(head, offset)
  }
  rig.gripAngle = player.visible ? gripRoll(swingCenter.y, rotation) * aboveTable : 0
  // 打点の握り位置を固定し、打った後の手首の回転は柄を支点にする。
  contactRotation.copy(rotation).multiply(roll.setFromAxisAngle(localZ, rig.gripAngle))
  // 強いひねりで面が先に返っても、振り始めの面で捉える。柄の軸は動かさない。
  normal.copy(localZ).applyQuaternion(contactRotation)
  if ((normal.z >= 0) !== (shot.face === 'front')) contactRotation.multiply(turnOver)
  head.copy(player.children[0].position).applyQuaternion(contactRotation)
  rig.strikeGripX = swingCenter.x - head.x
}
function returnBall(now, shot, defense) {
  if (phase === 'toss') {
    path = serve(ball.position.y, shot, { keepIn: true })
  } else {
    // CPUのサーブと浮き球では自陣のバウンドを基準に、実際の軌道から打球タイミングを取る。
    const hand = cpuPath?.receiveAt ?? driveDuration
    const bounce = bounceTime()
    const timing = T.MathUtils.clamp((hand - (now - since) / 1000) / (hand - bounce), -1, 1)
    const incomingX = cpuPath?.vx ?? (to - from) / hand
    const cut = isCut(shot, cpuPath)
    home.cut = cut
    const smash = !cut && !soloChallenge && smashInput(earlyReturn, since + bounce * 1000) &&
      smashWindow(cpuPath, (now - since) / 1000) && strongDrive(shot)
    const rescue = !canReturn(shot) && !(smash && cpuSmashCue((now - since) / 1000))
    if (!cut && cpuPath?.smashAt === undefined) {
      home.rollDirection = defense?.rollDirection ?? playerRoll(receiverX, ball.position.x, soloChallenge)
      if (soloChallenge && !home.rollDirection) home.stretch = reachDirection(receiverX, ball.position.x)
    }
    homeRollStreak = home.rollDirection && defense ? defense.rollStreak : 0
    if (home.rollDirection) {
      rollSound()
      if (defense?.closeSave ?? isWideSave(receiverX, ball.position.x, soloChallenge)) celebrate(now)
    }
    const perfect = !soloChallenge && cpuPath?.smashAt === undefined &&
      perfectReturn(shot, earlyReturn?.start ?? now, since, bounce, hand, cpuPath?.second)
    const stroke = rescue || home.rollDirection ? 'lob' : smash || perfect ? 'smash' : undefined
    const gust = trial?.gust(0), aimed = trial?.aim(shot, ball.position.x, incomingX) ?? shot
    path = home.stretch ? stretchLob(ball.position, incomingX, aimed, timing, gust)
      : flight(ball.position, incomingX, aimed, timing, stroke, home.rollDirection ? 1 : 0, gust)
    if (trial) path = trial.judge(0, path)
    chaos.hit(false, false)
    if (practice) showVerdict(judge(lessonName(), {
      shot, at: (earlyReturn?.start ?? now) - since, path,
      incoming: { bounce, hand, second: cpuPath?.second, smashAt: cpuPath?.smashAt },
    }))
  }
  impact.position.copy(ball.position)
  if (shot.slot === undefined) hitBall(shot.power, path.isSmash, selectedGear(0))
  else phoneHit(shot.slot, shot.power, !!path.isSmash)
  firstBounce = false
  cpuPath = undefined
  since = now
  phase = 'out'
  from = ball.position.x
  // ここから次に自分が打つまで、途中で強さを変更しても球速や守備範囲を変えない。
  const previousLevel = cpuLevel
  // 返球は着台時にカウントされるため、CPUはその時点の強さで迎えに行く。
  cpuLevel = selectedLevel(path.first === undefined ? soloStreak + 1 : soloStreak)
  if (!expertMatch()) homeRollStreak = 0
  cpuStart.copy(cpuPoint)
  startFront = cpuFront
  receive = path.result === 'イン' && !practice ? cpuReceive(cpuLevel, cpuStart.x, path, previousLevel === cpuLevel ? receive?.rollStreak : 0, soloChallenge, trial?.has('wind') ? 1.1 : 0) : undefined
}
function serveBounce(service, t) {
  if (!firstBounce && t >= service.first) {
    firstBounce = true
    tableHit(0.98, 0.86)
  }
}
function outgoing(now, seconds) {
  if (path.first !== undefined) serveBounce(path, seconds)
  const t = practice ? seconds : Math.min(seconds, path.catchAt)
  ball.position.copy(path.at(t))
  if (phase === 'out' && seconds >= path.impact) {
    if (['イン', '自陣に落下', 'レット'].includes(path.result)) tableHit(1.03)
    if (path.burnt) burnBall()
    if (path.result === 'レット') return point(now, 'let')
    if (practice || path.result !== 'イン') return point(now, 'cpu')
    if (!firstBounce) countReturn(0)
    phase = 'bounce'
  }
  if (!receive) return
  const { contact, forehand, reachable, x } = receive
  const progress = T.MathUtils.smoothstep(t, receive.reaction, path.catchAt)
  cpuFront = T.MathUtils.lerp(startFront, Number(forehand), T.MathUtils.smoothstep(progress, 0, 0.54))
  // 遠い角へは小さく足を運び、届かない残りの距離を最後の飛び込みで詰める。
  const approach = receive.rollDirection || receive.missRoll
    ? 0.38 * progress + 0.62 * T.MathUtils.smoothstep(t, path.catchAt - diveMs / 1000, path.catchAt) ** 2
    : progress
  cpuPoint.set(
    T.MathUtils.lerp(cpuStart.x, x, approach),
    T.MathUtils.lerp(cpuStart.y, contact.y, progress),
    T.MathUtils.lerp(cpuStart.z, contact.z, progress),
  )
  if (seconds >= path.catchAt) {
    if (receive.rollDirection || receive.missRoll) rollSound()
    if (!reachable) {
      missSound()
      return point(now, 'player')
    }
    if (receive.closeSave) celebrate(now)
    cpuFatigue = expertMatch() ? receive.rollStreak / rollLimit : 0
    cpuBody.express(undefined, cpuFatigue >= 0.5 || !!receive.fault)
    const smashOnly = !!trial?.has('smash')
    feed(now, contact, cpuReturn(cpuLevel, receive, path, soloChallenge, Math.random(), smashOnly, home.rollDirection))
  }
}
function burnBall() {
  chaos.burn()
  burnSound()
  flair.wear('lava')
  flair.burst(ball.position, 2.6)
}
function positionIncoming(elapsed) {
  if (cpuPath?.first === undefined) cpuPoint.x = cpuRecoveryX(cpuLevel, from, elapsed / 1000, receive?.rollStreak)
  if (cpuPath) {
    const t = elapsed / 1000
    if (cpuPath.first !== undefined) serveBounce(cpuPath, t)
    ball.position.copy(cpuPath.at(t))
    ball.position.z *= -1
    if (!bounced && t >= cpuPath.impact) {
      bounced = true
      if (cpuPath.first === undefined && cpuPath.result === 'イン') countReturn()
      tableHit()
    }
    return
  }
  // 球の始点は固定し、描画時もスイング受信時も同じ位置から次の球を追う。
  // 描画より先にスイングが届いた場合も、バウンド音は一球につき一度だけ。
  const t = elapsed / (driveDuration * 1000)
  if (!bounced && t >= bounceAt) {
    bounced = true
    countReturn()
    tableHit()
  }
  // t=1で手元に到達。通過後も同じ軌道を延長する。
  drivePosition(t, ball.position)
}
function drivePosition(t, position) {
  const u = t / bounceAt
  const bounce = (t - bounceAt) / (1 - bounceAt)
  const y = t < bounceAt
    ? startY + (1.12 - startY) * u + 2.35 * u * (1 - u)
    : 1.12 + 0.44 * bounce + 0.27 * bounce * (1 - bounce)
  return position.set(
    T.MathUtils.lerp(from, to, t),
    Math.max(radius, y),
    T.MathUtils.lerp(startZ, handZ, t),
  )
}
function canReturn(shot) {
  return withinReach(shot, ball.position.z, switchedFace, scoopFar(), cutFar(), !soloChallenge ? 0.25 : 0)
}
function incoming(now, elapsed) {
  positionIncoming(elapsed)
  if (cpuPath && cpuPath.first === undefined) {
    if (elapsed >= cpuPath.impact * 1000 && cpuPath.result !== 'イン') return point(now, 'player')
    if (elapsed >= cpuPath.second * 1000) {
      const next = cpuPath.at(cpuPath.second)
      if (Math.abs(next.z) <= 2.5 && Math.abs(next.x) <= 1.6) return point(now, 'cpu')
    }
    if (ball.position.y < cutFloor) return point(now, 'cpu')
  }
  if (ball.position.z > cutFar()) return point(now, 'cpu')
  if (earlyReturn && bounced && now >= earlyReturn.contact)
    strike(now, earlyReturn.shot, earlyReturn.rotation)
}
// ---- アバターと決め動作 ----
// 席ごとの選択。1Pは CPU戦と、遠隔対戦の自分にも使う。
const styles = [0, 1].map(slot => unpack(recall('look.' + slot)))
/** コートに立つ選手の選択。遠隔対戦の相手の分は、構えと一緒に届く。 */
function styleOf(slot) {
  if (match) return { ...plain, avatar: match.pair[slot].avatar ?? 'robot' }
  if (room) return slot === Number(guest) ? styles[0] : unpack(players[slot].look)
  return styles[slot]
}
async function dress(slot) {
  const rig = players[slot]
  const { avatar } = styleOf(slot)
  rig.avatar = avatar
  try {
    const next = await outfit(avatar)
    if (rig.avatar !== avatar || rig.outfit === next) return
    rig.outfit = next
    rig.body.wear(next)
  } catch (error) {
    // 通信が切れたときは、いま着ているもので試合を続ける。
    return console.warn('アバターを読み込めません', avatar, error)
  }
  if (mode === 'menu') return
  // 部品が入れ替わったので、リプレイの記録を取り直す。
  footage.watch(mode === 'duel' ? players.map(rig => rig.side) : [home.side, cpuSide])
  film.warm(camera)
}
// 選んである見た目は、試合が始まる前に静かに取りに行く。
addEventListener('load', () => setTimeout(() => styles.forEach(({ avatar }) => outfit(avatar).catch(() => {})), 2500), { once: true })
const wardrobe = locker({
  styles, remember,
  change(slot) {
    if (mode !== 'menu' && !(room && slot)) dress(room ? Number(guest) : slot)
  },
  closed() {
    showBall()
    showStage(false)
    if (mode === 'menu') $('#open-locker').focus({ preventScroll: true })
  },
})
$('#open-locker').onclick = () => {
  resize()
  stageShow ??= finale(finalists, reducedMotion.matches)
  wardrobe.show(0, !!room || mode === 'solo')
}
// 着せ替え中に見せる一式。読み込みが終わるまでは、前の姿のままにする。
let tryOn, tryOnId = 'robot', tryOnReady = true
function drawWardrobe(now) {
  const { seat, spin, wide, avatar, motion, signature, time, again, ball: sample } = wardrobe.scene(now)
  if (avatar !== tryOnId) {
    tryOnId = avatar
    // 名前と違う姿を見せないよう、読み込みが済むまで舞台を空けておく。
    tryOnReady = false
    const show = next => { if (tryOnId === avatar) [tryOn, tryOnReady] = [next, true] }
    outfit(avatar).then(show, error => {
      console.warn('アバターを読み込めません', avatar, error)
      show()
    })
  }
  if (!finalists.visible) showStage(true, 'blue')
  if (motion && time > findEmote(motion).play + 1.3) again()
  // 決めポーズは、姿が現れてから始める。
  if (signature && !tryOnReady) again()
  film.pace(now)
  drawCrowd(now, 9, false, outdoors ? 0.7 : 0.4)
  const s = !reducedMotion.matches ? time : motion ? findEmote(motion).play : settled
  const view = stageShow.portrait({ seat, away: !tryOnReady, outfit: tryOn, motion, signature, open: !!outdoors }, s, now, innerWidth / innerHeight,
    { spin, ...(wide ? { shift: 0.23 } : { rise: 0.24 }) })
  showBall(sample, now)
  shootStage(view)
}
// 着せ替えでは、選んだ球を選手の周りに回して見せる。
let sampleBall, sampleFlair, lap
function showBall(style, now) {
  if (!style) {
    if (sampleBall?.visible) {
      sampleBall.visible = false
      sampleFlair.wear()
      sampleFlair.step(now, false)
    }
    return
  }
  if (!sampleBall) {
    sampleBall = new T.Mesh(ball.geometry, ball.material)
    sampleBall.scale.setScalar(radius * 1.15)
    sampleBall.castShadow = true
    finalists.add(sampleBall)
    sampleFlair = trail(finalists, sampleBall, reducedMotion.matches)
  }
  sampleBall.visible = ball.material.visible = true
  sampleFlair.wear(ballFor(style))
  const turn = now / (reducedMotion.matches ? 520 : 260)
  sampleBall.position.set(1.02 * Math.sin(turn), 1.32 + 0.4 * Math.sin(turn * 0.5 + 1), 1.02 * Math.cos(turn))
  sampleFlair.step(now, true)
  // 正面を通るたびに、打ったときの光も見せる。
  const round = Math.floor(turn / (4 * Math.PI))
  if (round !== lap) {
    lap = round
    sampleFlair.burst(sampleBall.position)
  }
  sampleFlair.draw()
}
function shootStage(view) {
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.setScissor(0, 0, innerWidth, innerHeight)
  film.shoot(view, innerWidth, innerHeight, previousFrame)
}

// 最初の構えがそろったら、READY の前に選手を1人ずつ見せる。
const entranceCard = $('#entrance')
let entrance, entrancePending = false
/** 見せる長さをミリ秒で返す。遠隔対戦では両画面で同じ長さになるよう、画面ごとの設定に左右されない値にする。 */
function openEntrance() {
  if (!entrancePending) return 0
  entrancePending = false
  const slots = mode === 'duel' ? [0, 1] : [0]
  const acts = slots.map(slot => {
    const motion = motionFor(styleOf(slot), 'intro', match ? slot + match.pair[slot].name.length : slot + Math.floor(goSeed()))
    return motion && { slot, motion, length: findEmote(motion).play * 1000 + 450 }
  }).filter(Boolean)
  const total = acts.reduce((sum, act) => sum + act.length, 0)
  if (!total || (reducedMotion.matches && !room)) return 0
  stageShow ??= finale(finalists, reducedMotion.matches)
  entrance = { acts, from: performance.now(), until: performance.now() + total }
  return total
}
// CPU戦では毎回変え、遠隔対戦では両画面でそろうよう固定する。
const goSeed = () => room ? 0 : performance.now() / 1000
function closeEntrance() {
  if (!entrance) return
  entrance = undefined
  entranceCard.hidden = true
  document.body.classList.remove('entering')
  showStage(false)
}
function drawEntrance(now) {
  if (!entrance) return false
  if (now >= entrance.until) {
    closeEntrance()
    return false
  }
  // 待っている間も、遠隔対戦の時計と姿勢は送り続ける。
  if (room) flushPose()
  if (room && !guest && bothReady()) room.send(undefined, now)
  let t = Math.max(0, now - entrance.from), i = 0
  while (i < entrance.acts.length - 1 && t >= entrance.acts[i].length) t -= entrance.acts[i++].length
  const { slot, motion } = entrance.acts[i]
  if (entrance.shown !== i) {
    entrance.shown = i
    showStage(true, slot ? 'red' : 'blue')
    document.body.classList.add('entering')
    entranceCard.hidden = true
    void entranceCard.offsetWidth
    entranceCard.hidden = false
    entranceCard.dataset.side = slot ? 'red' : 'blue'
    say(entranceCard.children[0], ...sideName(slot))
    say(entranceCard.children[1], avatars.find(({ id }) => id === styleOf(slot).avatar).name)
    wipeSound()
  }
  drawCrowd(now, t / 1000, true, outdoors ? 0.78 : 0.42)
  const rig = players[slot], { play } = findEmote(motion)
  shootStage(stageShow.portrait({ seat: slot, outfit: rig.outfit, gear: gearOf(rig), left: rig.side.scale.x < 0, motion, open: !!outdoors },
    reducedMotion.matches ? play : t / 1000, now, innerWidth / innerHeight, { push: T.MathUtils.smoothstep(t, 0, play * 1000) }))
  return true
}
function skipEntrance() {
  if (!entrance || room) return
  goAt = performance.now() + 1000
  closeEntrance()
}
addEventListener('pointerdown', skipEntrance)
/** 得点した選手の決め動作。相手の球が来たら、すぐ構えに戻る。 */
function cheerPoint(slot, seed) {
  if ((mode === 'solo' && slot) || reducedMotion.matches) return
  const kind = motionFor(styleOf(slot), 'point', seed)
  if (kind) players[slot].appeal = { kind, auto: true, start: undefined, duration: findEmote(kind).duration * 800, speed: 1.25, weight: 0 }
}

const menuItems = [...document.querySelectorAll('#menu button, #stages button')]
function moveSelection(event) {
  const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[event.code]
  if (!step) return
  event.preventDefault()
  const shown = menuItems.filter(button => button.checkVisibility())
  const at = shown.indexOf(document.activeElement)
  // ステージは2段に並ぶので、上下では同じ列の別の段へ移る。
  const card = stageCards.indexOf(document.activeElement)
  if (card >= 0 && /Up|Down/.test(event.code)) {
    const row = stageCards.filter(({ offsetTop }) => offsetTop === stageCards[0].offsetTop).length
    // 下の段は枚数が少ない。真下にカードがなければ、下の段の端へ移る。
    return (stageCards[card + step * row] ?? (step > 0 && card < row ? stageCards.at(-1) : undefined))?.focus()
  }
  shown.at(at < 0 ? 0 : (at + step) % shown.length).focus()
}
for (const button of menuItems) button.addEventListener('pointermove', () => {
  if (document.activeElement !== button) button.focus({ preventScroll: true })
})
$('#safety').addEventListener('close', () => {
  if (mode === 'menu') menuItems.find(button => !button.hidden)?.focus({ preventScroll: true })
})
let shiftHeld = false
addEventListener('keyup', (e) => { shiftHeld = e.shiftKey })
addEventListener('blur', () => { shiftHeld = false })
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.code === 'Escape') return leave()
  if (mode === 'menu') return moveSelection(e)
  if (mode === 'duel') {
    if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) requestRestart()
    return
  }
  shiftHeld = e.shiftKey
  if (e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) begin()
  if (e.target.tagName === 'SELECT' || e.target.type === 'radio' || e.target === restart) return
  if (e.code === 'ArrowUp' && !e.repeat) {
    e.preventDefault()
    requestToss()
  }
  const face = groove && { KeyF: 'front', KeyJ: 'front', KeyD: 'back', KeyK: 'back' }[e.code]
  if (e.code === 'Space' || (face && !e.metaKey && !e.ctrlKey && !e.altKey)) {
    if (e.target === $('#open-guide')) return
    e.preventDefault()
    const back = face ? face === 'back' : e.shiftKey
    if (!e.repeat && (groove || phase !== 'idle'))
      swing({
        power: phase === 'in' && !e.altKey && smashWindow(cpuPath, (performance.now() - since) / 1000) ? 1 : 0.6,
        brush: e.altKey ? 1 : 0,
        face: back ? 'back' : 'front',
        left: home.side.scale.x < 0,
        direction: (back ? 1 : -1) * home.side.scale.x,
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
  toss() {
    tally.from ??= performance.now()
    tossSound()
  },
  hit(slot, shot, pos, now, rollDirection, cut, closeSave, stretch) {
    players[slot].cut = cut
    impact.position.copy(duel.position(0))
    contactPose(players[slot], now, shot, shot.rotation, pos)
    players[slot].rollDirection = rollDirection
    players[slot].stretch = stretch
    if (rollDirection) rollSound()
    if (closeSave) celebrate(now)
    chaos.hit(false, true)
    if (!room || slot === Number(guest))
      phoneHit(room ? 0 : slot, shot.power, !!duel.path.isSmash)
  },
  miss(slot, shot, now, direction = 0, landingX) {
    const rig = players[slot]
    missSwing(rig, shot, now, duel.phase !== 'toss')
    rig.rollDirection = direction
    rig.missX = landingX
    if (direction) rollSound()
  },
  bounce: () => tableHit(),
  count: challengeCount,
  point(winner, now) {
    if (duel.path?.burnt) burnBall()
    if (winner === duel.source && duel.path?.result === 'イン')
      finishDive(players[1 - winner], -duel.path.at(duel.path.receiveAt).x, now)
    if (winner !== null) record(winner, duel.streak, winner === duel.source && duel.path?.isSmash)
    if (winner !== null) celebrate(now, duel.streak, winner === duel.source && duel.path?.isSmash)
    showScore()
    if (winner !== null) reactToPoint(winner === 0)
  },
  reset() {
    pointBoard.hidden = true
    for (const rig of players) {
      rig.body.express()
      rig.hitAt = -Infinity
      rig.rollDirection = rig.stretch = 0
      rig.missX = undefined
      rig.strikeFace = undefined
    }
  },
})
const bothReady = () => players.every(rig => rig.stance)
const cards = document.querySelectorAll('#pairing article')
const hands = [...document.querySelectorAll('.hand')]
function gearPicker(owner, value, change) {
  const select = document.createElement('select')
  select.className = 'gear'
  label(select, 'aria-label', '{0}のラケット', owner)
  for (const [id, name] of Object.entries({ '': 'ラケット', slipper: 'スリッパ', pan: 'フライパン', hand: '手' })) {
    const option = new Option('', id)
    say(option, name)
    select.add(option)
  }
  select.value = value
  select.onchange = () => {
    change(select.value)
    hitBall(0.8, false, select.value || undefined)
  }
  return select
}
const gearPickers = hands.map((hand, slot) => gearPicker((slot + 1) + 'P', '', value => {
  selectPaddle(players[guest ? 1 : slot].player, value)
}))
function selectedGear(slot) {
  return (match ? match.pair[slot].gear : gearPickers[slot].value) || undefined
}
/** 大会では、選手ごとに見た目を選ぶ。動きはおまかせにする。 */
function avatarPicker(player) {
  const select = document.createElement('select')
  select.className = 'gear'
  label(select, 'aria-label', '{0}のアバター', player.name)
  for (const { id, name } of avatars) {
    const option = new Option('', id)
    say(option, name)
    select.add(option)
  }
  select.value = player.avatar ?? 'robot'
  select.onchange = () => { player.avatar = select.value }
  return select
}
const leftSelected = hand => hand.querySelector('[value="left"]').checked
function setHand(rig, left) {
  const sign = left ? -1 : 1
  if (rig.side.scale.x === sign) return
  // 選手を鏡映し、ラバーの文字は元の向きに戻す。
  rig.side.scale.x = rig.player.scale.x = sign
  rig.stanceX *= -1
  rig.hitAt = -Infinity
  rig.lean = rig.shownStretch = rig.rollDirection = rig.stretch = 0
  if (practice) showLesson()
}
hands.forEach((hand, slot) => {
  hand.onchange = e => setHand(players[guest ? 1 : slot], e.target.value === 'left')
})
function musicTrack() {
  // 決着の1球を見せる間は試合の曲を続け、勝者が映る瞬間に切り替える。
  if (show && finalists.visible) return 'result'
  if (groove && result.hidden && (home.stance || grooving())) return
  const ready = mode === 'solo' ? home.stance || !document.body.classList.contains('solo-pairing') : mode === 'duel' && bothReady()
  return ready || !result.hidden ? 'rally' : 'menu'
}
function pairing(now = performance.now()) {
  const phoneReady = mode === 'solo' ? home.stance : mode === 'duel' && bothReady()
  if (!phoneReady && now < goAt) {
    goAt = undefined
    if (entrance) {
      closeEntrance()
      entrancePending = true
    }
  }
  const preparing = mode === 'duel' || document.body.classList.contains('solo-pairing')
  if (phoneReady && goAt === undefined && preparing && result.hidden) goAt = now + 1000 + openEntrance()
  if (swingGuide.open && (phoneReady || !preparing || document.body.classList.contains('offline'))) swingGuide.close()
  if (phoneReady) drawIntro(now)
  else intro.hidden = true
  selectMusic(musicTrack())

  $('#qr').hidden = mode !== 'solo' || !!home.stance
  $('#pairing').hidden = mode !== 'duel' || bothReady() || duel.over
  if (linked) say($('#match-status'), players[guest ? 0 : 1].stance ? '相手は準備完了です' : '相手の準備を待っています')
  cards.forEach((card, slot) => {
    if (room && slot === 1) return
    if (guest) slot = 1
    card.querySelector('img').hidden = !!players[slot].stance
    card.querySelector('strong').hidden = !players[slot].stance
    const picker = card.querySelector('.cup-gear')
    if (picker) picker.disabled = !!players[slot].stance
  })
}
/** 得点板などに出す名前。say に渡す形で返す。 */
function sideName(slot) {
  if (match) return ['{0}', match.pair[slot].name]
  if (mode === 'duel') return [slot ? '2P' : '1P']
  return [slot ? 'CPU' : '自分']
}
function choose(next, challenge = false, drills = false, beats = false) {
  practice = drills
  groove = beats
  openGroove()
  duel.challenge = next === 'duel' && challenge
  soloChallenge = next === 'solo' && challenge
  $('#losses').hidden = challenge
  points.setAttribute('aria-describedby', challenge ? 'score' : 'hits-label score misses-label losses')
  mode = next
  // CPU戦と対人戦の1台目は同じスマホを使う。
  const first = next === 'solo' ? $('#solo-card') : cards[0]
  first.querySelector('.paired').after(hands[0], gearPickers[0])
  hands[1].after(gearPickers[1])
  label(gearPickers[0], 'aria-label', '{0}のラケット', guest ? '2P' : '1P')
  players.forEach((rig, slot) => {
    const value = room ? (slot === Number(guest) ? selectedGear(0) : undefined) : selectedGear(slot)
    selectPaddle(rig.player, value ?? '')
  })
  if (localPose) {
    localPose.gear = selectedGear(0)
    localPose.left = match ? match.pair[0].left : leftSelected(hands[0])
  }
  label(hands[0], 'aria-label', guest ? '2Pの利き手' : '1Pの利き手')
  if (!room) hands.forEach((hand, slot) => setHand(players[slot], match ? match.pair[slot].left : leftSelected(hand)))
  else setHand(players[Number(guest)], leftSelected(hands[0]))
  serverTag.hidden = true
  document.body.dataset.mode = next
  if (next !== 'menu') showScene(next === 'duel' ? 'versus' : challenge ? 'rally' : 'title')
  const split = next === 'duel'
  $('#menu').hidden = next !== 'menu'
  stages.hidden = true
  $('#navigation').hidden = next === 'menu'
  points.hidden = next === 'menu' || practice || groove
  difficulty.hidden = next !== 'solo' || challenge || practice || groove
  practicePanel.hidden = lessonPicker.hidden = !practice
  levelBadge.hidden = !soloChallenge
  say($('#hits-label'), ...sideName(0))
  say($('#misses-label'), ...sideName(1))
  if (!room) cards.forEach((card, i) => {
    const player = match?.pair[i]
    if (player) say(card.querySelector('h2'), '{0}P　{1}（{2}）', i + 1, player.name, [player.left ? '左' : '右'])
    else say(card.querySelector('h2'), i ? '2P' : '1P')
    hands[i].hidden = gearPickers[i].hidden = !!player
    card.querySelector('.cup-gear')?.remove()
    if (player) {
      const picker = gearPicker(player.name, player.gear ?? '', value => {
        player.gear = value
        if (players[i].stance) sendFeedback({ slot: i, left: player.left, gear: selectedGear(i) })
        selectPaddle(players[i].player, value)
      })
      picker.classList.add('cup-gear')
      hands[i].after(picker)
    }
  })
  for (const i of [0, 1]) label(points.children[i], 'data-name', ...(challenge ? [''] : sideName(i)))
  players[1].side.visible = split
  court.rotation.y = 0
  ball.material.roughness = split ? 0.26 : 0.38
  renderer.setScissorTest(split && !room)
  shiftHeld = false
  resize()
  entrancePending = next !== 'menu' && !practice && !groove
  closeEntrance()
  if (next !== 'menu') {
    prepareFinale()
    for (const slot of split ? [0, 1] : [0]) dress(slot)
  }
  resetEyes()
  begin()
}
const cup = $('#tournament')
const register = $('#register')
const entries = $('#entries')
let rounds, match
for (let i = 1; i <= 8; i++) {
  const row = document.createElement('div')
  const name = document.createElement('input')
  label(name, 'placeholder', '選手{0}', i)
  label(name, 'aria-label', '選手{0}', i)
  name.maxLength = 8
  name.autocomplete = 'off'
  const hand = document.createElement('select')
  label(hand, 'aria-label', '{0}の利き手', ['選手{0}', i])
  for (const [value, side] of [['right', '右'], ['left', '左']]) {
    const option = new Option('', value)
    say(option, side)
    hand.add(option)
  }
  row.append(name, hand)
  entries.append(row)
}
function openCup() {
  register.reset()
  register.hidden = false
  $('#bracket').hidden = true
  say($('#cup-title'), 'トーナメント')
  say($('#entry-error'), '')
  say($('#leave-cup'), '戻る')
  cup.classList.remove('finished')
  cup.showModal()
}
register.onsubmit = event => {
  event.preventDefault()
  const players = [...entries.children].map(row => ({
    name: row.firstChild.value.trim(), left: row.lastChild.value === 'left',
  })).filter(p => p.name)
  rounds = draw(players)
  if (!rounds) {
    say($('#entry-error'), '異なる名前を2人分以上入力してください（各8文字まで）。')
    return
  }
  showBracket()
}

function showBracket() {
  register.hidden = true
  $('#bracket').hidden = false
  const next = rounds.flat().find(game => !game.winner)
  const board = $('#rounds')
  board.replaceChildren()
  rounds.forEach((row, index) => {
    const column = document.createElement('section')
    const title = document.createElement('h3')
    say(title, ['決勝', '準決勝', '1回戦'][rounds.length - index - 1])
    column.append(title)
    for (const game of row) {
      const cell = document.createElement('div')
      cell.classList.toggle('next', game === next)
      for (const slot of [0, 1]) {
        const player = game.pair[slot]
        const line = document.createElement('span')
        if (player) say(line, '{0}', player.name)
        else say(line, index ? '―' : '不戦勝')
        if (player && player === game.winner) line.className = 'won'
        cell.append(line)
      }
      column.append(cell)
    }
    board.append(column)
  })
  if (next) say($('#cup-title'), '対戦表')
  else say($('#cup-title'), '優勝　{0}', rounds.at(-1)[0].winner.name)
  cup.classList.toggle('finished', !next)
  say($('#next-pair'), next ? '次の選手にスマホを渡し、ラケットを選んでください。' : '全試合終了')
  const choices = $('#match-gear')
  choices.replaceChildren()
  next?.pair.forEach((player, slot) => {
    const choice = document.createElement('label')
    choice.append((slot + 1) + 'P　' + player.name, gearPicker(player.name, player.gear ?? '', value => { player.gear = value }), avatarPicker(player))
    choices.append(choice)
  })
  $('#play-match').hidden = !next
  say($('#leave-cup'), next ? '大会を終了' : 'トップに戻る')
  $('#play-match').onclick = () => {
    match = next
    cup.close()
    match.pair.forEach(({ left }, slot) => {
      if (players[slot].stance) sendFeedback({ slot, left, gear: selectedGear(slot) })
    })
    choose('duel')
  }
  if (!cup.open) cup.showModal()
  if (next) $('#play-match').focus()
}
function leaveCup() {
  if (rounds) leave()
  else cup.close()
}
$('#leave-cup').onclick = leaveCup
cup.oncancel = event => {
  event.preventDefault()
  leaveCup()
}

// モードを決めた後に、試合をするステージを選ぶ。戻るときも同じ選択に戻れるよう覚えておく。
const stages = $('#stages')
const stageCards = [...stages.querySelectorAll('button')]
let stagePick
function showStages(pick) {
  stagePick = pick
  say($('#stage-mode'), pick.title)
  $('#menu').hidden = true
  stages.hidden = $('#navigation').hidden = false
  showKeys('←', '→')
  stageCards.find(card => card.value === (recall('venue') ?? 'arena'))?.focus({ preventScroll: true })
}
for (const card of stageCards) card.onclick = () => {
  clearTimeout(glance)
  selectVenue(card.value)
  remember('venue', card.value)
  stagePick.start()
}
// 屋外のカードで少し止まったら、選ばれる前に画像を取りに行く。試合がすぐ始まっても景色が間に合う。
let glance
for (const card of stageCards) card.addEventListener('focus', () => {
  clearTimeout(glance)
  if (isNature(card.value)) glance = setTimeout(async () => {
    natureCode ??= import('./nature.js')
    ;(await natureCode).fetchAhead(card.value)
  }, 600)
})
function showKeys(...keys) {
  $('#keys').querySelectorAll('kbd').forEach((cap, i) => { if (i < 2) cap.textContent = keys[i] })
}
function showMenu() {
  stages.hidden = true
  $('#menu').hidden = false
  for (const button of [...songButtons, ...tempoButtons]) button.hidden = true
  showKeys('↑', '↓')
}
function showOpponents(challenge) {
  showMenu()
  $('#single').hidden = $('#cup').hidden = true
  $('#near').hidden = $('#far').hidden = true
  $('#solo').hidden = $('#versus').hidden = false
  say($('#challenge-title'), 'ラリーチャレンジ')
  $('#challenge-title').hidden = !challenge
  $('#challenge').hidden = $('#drills').hidden = $('#groove').hidden = challenge
  say($('#solo span'), challenge ? 'CPU' : 'CPU戦')
  say($('#versus span'), challenge ? '対人' : '対人戦')
  const title = challenge ? 'ラリーチャレンジ' : 'CPU戦'
  const back = challenge ? showChallenge : menu
  $('#solo').onclick = () => showStages({ title, start: () => choose('solo', challenge), back })
  $('#versus').onclick = challenge ? () => showStages({ title, start: () => choose('duel', true), back }) : () => showVersus()
  say($('#solo small'), challenge ? 'スマホ1台でCPUとつなぐ' : '4段階の強さから相手を選ぶ')
  say($('#versus small'), challenge ? 'スマホ2台で力を合わせる' : '近くでも、遠くでも。大会も開ける')
  $('#navigation').hidden = !challenge
  showScene(challenge ? 'rally' : 'title')
}
function showVersus(single = false) {
  showMenu()
  showScene('versus')
  $('#solo').hidden = $('#versus').hidden = $('#challenge').hidden = $('#drills').hidden = $('#groove').hidden = true
  say($('#challenge-title'), single ? '1回勝負' : '対人戦')
  $('#challenge-title').hidden = $('#navigation').hidden = false
  $('#single').hidden = $('#cup').hidden = single
  $('#near').hidden = $('#far').hidden = !single
  $(single ? '#near' : '#single').focus({ preventScroll: true })
}
const songButtons = [...document.querySelectorAll('#menu .song')], tempoButtons = [...document.querySelectorAll('#menu .tempo')]
/** リズムスマッシュは、曲、難しさの順に始める前に選ぶ。遊んでいる間は変えられない。 */
function showGroove(buttons, chosen, title) {
  showMenu()
  showScene('rally')
  $('#solo').hidden = $('#versus').hidden = $('#challenge').hidden = $('#drills').hidden = $('#groove').hidden = true
  for (const button of buttons) button.hidden = false
  say($('#challenge-title'), title)
  $('#challenge-title').hidden = $('#navigation').hidden = false
  buttons.find(({ value }) => value === chosen).focus({ preventScroll: true })
}
const showSongs = () => showGroove(songButtons, songName(), 'リズムスマッシュ')
const showTempos = () => showGroove(tempoButtons, tempoName(), songs[songName()].title)
$('#single').onclick = () => showVersus(true)
$('#cup').onclick = () => showStages({ title: 'トーナメント', start: openCup, back: () => showVersus() })
$('#near').onclick = () => showStages({ title: '近くの人と対戦', start: () => choose('duel'), back: () => showVersus(true) })
$('#far').onclick = () => {
  if (!remoteMatch) return void ask({ title: '遠くの人と対戦', text: '遠隔対戦はWeb版で遊べます。' })
  showStages({ title: '遠くの人と対戦', start: () => startRemote(), back: () => showVersus(true) })
}
const invite = $('#invite'), matchStatus = $('#match-status')
const localButton = $('#connections button')

function startRemote(fragment) {
  guest = !!fragment
  // 招待された側も、招待した人が選んだステージで遊ぶ。
  const stage = new URLSearchParams(fragment).get('stage')
  if (stage) selectVenue(stage)
  hostTime = 0
  guestClock = 0
  sendFeedback.singleSeat(true)
  players.forEach(rig => { rig.stance = undefined })
  document.body.dataset.remote = guest ? 'guest' : 'host'
  say(cards[0].querySelector('h2'), guest ? '2P' : '1P')
  $('#rival h2').textContent = guest ? '1P' : '2P'
  say(localButton, guest ? '2P 接続解除' : '1P 接続解除')
  matchStatus.hidden = false
  say(matchStatus, '対戦相手との接続を準備中…')
  room = remoteMatch(fragment, () => {
    invite.hidden = false
    say(matchStatus, '招待URLを相手に送り、PCで開いてもらってください')
  }, () => {
    linked = true
    invite.hidden = true
    pairing()
    queuedPose = localPose
    flushPose()
  }, (msg, now, lag) => {
    if (!guest) return hostInput(msg)
    hostTime = now
    hostReceived = performance.now()
    if (msg) receiveInput(msg, now, lag)
    else if (bothReady()) duel.advance(now)
  }, () => {
    const text = linked ? '対戦相手との接続が切れました。新しい招待URLで再度お試しください。'
      : '招待の有効期限が切れたか、通信できませんでした。新しい招待URLで再度お試しください。'
    menu()
    ask({ title: '対戦を終了しました', text })
  })
  choose('duel')
  if (!guest && localPose) receiveInput(localPose)
}

invite.onclick = async () => {
  const current = room
  const url = current.invite(document.body.dataset.venue)
  try {
    await navigator.clipboard.writeText(url)
    if (current === room && !linked) say(matchStatus, 'コピーしました。最初の発行から3分以内に相手のPCで開いてください')
  } catch {
    if (current === room && !linked) ask({ title: '招待URLをコピー', text: '下のURLを選んでコピーし、相手に送ってください。最初の発行から3分間有効です。', copy: url })
  }
}

async function leave() {
  if (rounds && !rounds.at(-1)[0].winner && !await ask({
    title: 'トーナメントを終了しますか？', text: 'ここまでの試合結果は消えます。', ok: '終了する', cancel: '続ける',
  })) return false
  menu()
  return true
}
function menu() {
  cup.close()
  rounds = match = undefined
  stagePick = undefined
  say($('#restart span'), 'リスタート')
  hands.forEach((hand, slot) => {
    if (hand.hidden && players[slot].stance) sendFeedback({ slot, left: leftSelected(hand), gear: selectedGear(slot) })
  })
  if (countMatches) updateMatchTotal('GET')
  if (room) {
    queuedPose = localSwing = hostReceived = undefined
    room.close()
    room = undefined
    guest = linked = false
    delete document.body.dataset.remote
    invite.hidden = matchStatus.hidden = true
    say(cards[0].querySelector('h2'), '1P')
    say(localButton, '1P 接続解除')
    sendFeedback.singleSeat(false)
    players.forEach(rig => { rig.stance = rig.look = undefined })
    if (localPose) receiveInput(localPose)
  }
  choose('menu')
  showOpponents(false)
  $('#solo').focus({ preventScroll: true })
}
function showChallenge() {
  showOpponents(true)
  $('#solo').focus({ preventScroll: true })
}
$('#challenge').onclick = showChallenge
$('#drills').onclick = () => showStages({ title: '打ち方の練習', start: () => choose('solo', false, true), back: menu })
$('#groove').onclick = showSongs
for (const button of songButtons) button.onclick = () => {
  remember('song', button.value)
  showTempos()
}
for (const button of tempoButtons) button.onclick = () => {
  remember('tempo', button.value)
  showStages({ title: 'リズムスマッシュ', start: () => choose('solo', false, false, true), back: showTempos })
}
$('#home').onclick = $('#quit').onclick = leave
$('#back').onclick = async () => {
  if (!stages.hidden) return stagePick.back()
  // 試合や準備からはステージ選択へ、大会からは対戦の選択へ戻る。
  const pick = mode !== 'menu' && !rounds && stagePick
  if (mode === 'menu' && !tempoButtons[0].hidden) return showSongs()
  const versus = !!rounds || (mode === 'menu' && !$('#near').hidden)
  if (!await leave()) return
  if (pick) showStages(pick)
  else if (versus) showVersus()
}

function racketRotation(pose, rig) {
  const q = new T.Quaternion().fromArray(pose).normalize().multiply(turnOver).premultiply(pitch)
  // 反転した選手の座標系に移し、画面上では実際の端末と同じ向きにする。
  q.y *= rig.side.scale.x
  q.z *= rig.side.scale.x
  return q
}
const sendFeedback = connectScreen(localInput, offline)
// スマホで打った音は、設定した側だけで鳴らす。振動と光はどちらでもスマホに伝える。
function phoneHit(slot, power, smash) {
  const gear = selectedGear(slot), mute = hitsFrom === 'screen'
  if (mute) hitBall(power, smash, gear, true)
  sendFeedback({ slot, power, smash, gear, ...(mute && { mute }) })
}
function localInput(msg) {
  const hand = hands[msg.slot]
  if (msg.changeGear !== undefined) {
    const { slot, changeGear } = msg
    if (room && slot) return
    const picker = match ? cards[slot].querySelector('.cup-gear') : gearPickers[slot]
    picker.value = changeGear
    if (match) match.pair[slot].gear = changeGear
    selectPaddle(players[guest ? 1 : slot].player, changeGear)
    if (!slot && localPose) {
      localPose.gear = selectedGear(0)
      if (room && linked) {
        queuedPose = localPose
        flushPose()
      }
    }
    return
  }
  if (msg.ready) {
    msg.gear = selectedGear(msg.slot)
    if (room) msg.look = pack(styles[0])
    msg.left = match ? match.pair[msg.slot].left : leftSelected(hand)
    // 構え直しや再接続のたびにスマホ側の判定も合わせる。
    if (!hand.disabled) {
      sendFeedback({ slot: msg.slot, left: msg.left, gear: msg.gear })
      sendFeedback({ slot: msg.slot, tempo: groove })
    }
  }
  if (msg.ready !== undefined) hand.disabled = gearPickers[msg.slot].disabled = msg.ready
  const previous = localPose
  if (!msg.slot && msg.ready !== undefined) localPose = msg.ready ? msg : undefined
  if (!room) return receiveInput(msg)
  if (msg.slot || (!bothReady() && msg.ready === undefined)) return
  // 同じ面の姿勢更新だけをまとめ、面の切替や打球との順序は保つ。
  if (msg.ready && previous?.stance === msg.stance) {
    if (msg.pose.every((value, i) => value === previous.pose[i])) return
    queuedPose = msg
    return
  }
  if (msg.ready === false) queuedPose = localSwing = undefined
  flushPose()
  if (guest && !msg.nearOnly && 'power' in msg) localSwing = { at: performance.now(), direction: msg.direction }
  if (guest) room.send(msg)
  else hostInput(msg)
}
function flushPose() {
  if (!queuedPose) return
  const pose = queuedPose
  queuedPose = undefined
  if (guest) room.send(pose)
  else hostInput(pose)
}

// 画面更新と操作を同じ順序・同じ時計で両方のDuelに適用する。
function hostInput(msg) {
  const now = performance.now()
  const lag = msg.slot === 1 && 'power' in msg ? room.delay : undefined
  room.send(msg, now, lag)
  receiveInput(msg, now, lag)
}
function receiveInput(msg, now = performance.now(), lag) {
  if (guest && (msg.ready === false || (msg.slot === 1 && !msg.nearOnly && 'power' in msg))) localSwing = undefined
  const rig = players[msg.slot]
  if (msg.restart) {
    if (match?.winner) return
    if (mode === 'duel' || (mode === 'solo' && rig === home)) begin(now)
    return
  }
  if (msg.appeal) {
    const playing = mode === 'solo' ? rig === home && rig.stance : mode === 'duel' && bothReady()
    const current = rig.appeal
    if (playing && (result.hidden || result.dataset.act === 'done') && now >= (goAt ?? 0) && (!current || current.auto || now >= current.start + current.duration))
      rig.appeal = { kind: msg.appeal, start: now, duration: appealDuration[msg.appeal], weight: finalists.visible ? 1 : 0 }
    return
  }
  if (msg.toss || 'power' in msg) {
    const solo = mode === 'solo' && rig === home
    if (!solo && !(mode === 'duel' && bothReady())) return
    if (now < goAt) return
    if (msg.toss) return solo ? requestToss() : duel.toss(msg.slot, now)
    const rotation = msg.strikePose ? racketRotation(msg.strikePose, rig) : rig.pose.clone()
    const shot = { ...msg, left: rig.side.scale.x < 0, rotation }
    if (solo) swing(shot)
    else duel.swing(msg.slot, shot, now, lag)
    return
  }
  if (msg.ready) {
    setHand(rig, msg.left)
    if (room) {
      selectPaddle(rig.player, msg.gear ?? '')
      if (msg.look && msg.look !== rig.look) {
        rig.look = msg.look
        dress(msg.slot)
      }
    }
    rig.pose.copy(racketRotation(msg.pose, rig))
    if (!rig.stance) rig.wrist.copy(rig.pose)
    if (rig.stance === msg.stance) return
  }
  if (mode === 'duel') {
    if (rig.stance && !msg.ready) {
      if (bothReady()) duel.advance(now)
      duel.resetBall()
    } else if (rig.stance) duel.turn(msg.slot, msg.stance)
  } else if (mode === 'solo' && rig === home) {
    if (!msg.ready && rig.stance && phase === 'toss' && homeServes())
      readyForServe(performance.now())
    switchedFace = rig.stance && msg.stance
    if (!msg.ready) earlyReturn = undefined
  }
  if (!msg.ready) rig.appeal = undefined
  else if (wardrobe.open) wardrobe.close()
  rig.stance = msg.stance
  pairing(now)
}
function offline() {
  localPose = undefined
  if (room) menu()
  if (mode === 'solo' && phase === 'toss') readyForServe(performance.now())
  if (mode === 'duel') duel.resetBall()
  for (const rig of players) rig.stance = undefined
  switchedFace = earlyReturn = undefined
  $('#reload').hidden = false
  document.body.classList.add('offline')
  pairing()
}
let previousFrame = performance.now()
// 振り抜きの頂点までは元の速さを保ち、構えに戻る瞬間に速度をゼロにする。
function swingArc(t) {
  const recovery = Math.max(0, 2 * t - 1)
  return Math.sin(Math.PI * (t + recovery ** 2 * (1 - t)))
}

// 決着から結果までの流れ。得点板、画面の切り替わり、勝者の決めポーズ、名前、成績と進む。
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const wipe = $('#wipe'), headline = $('#headline'), outcome = $('#outcome')
const wipeFor = 420, nameAt = slamAt - 0.14
let stageShow, show
function gearOf({ player }) {
  if (!player.visible) return 'hand'
  return player.children[0].children.find(part => part.visible).name
}
function clock(ms) {
  const seconds = Math.round(ms / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
// 表彰の舞台は、作る手間も初めて描く手間も大きい。決着の前後で画面が止まらないよう、最初の1球の前に一度だけ描いておく。
let rehearsal, rehearsedAt
const stageKey = () => document.body.dataset.venue + !!outdoors
function prepareFinale() {
  if (practice || rehearsedAt === stageKey()) return
  stageShow ??= finale(finalists, reducedMotion.matches)
  const mine = rehearsal = { ready: false, until: performance.now() + 6000 }
  film.warm(stageShow.camera).then(() => { mine.ready = true })
}
/** 直後に試合の画を描くので、ここで描いた画は表に出ない。 */
function rehearseFinale() {
  if (!rehearsal?.ready || show || (mode === 'duel' ? duel.phase : phase) !== 'idle') return
  rehearsal = undefined
  rehearsedAt = stageKey()
  stageShow.start({ winner: 0, kind: 'cup', seed: 0, pair: true, outdoors: !!outdoors, glad: true, gear: [], left: [] })
  showStage(true)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.setScissor(0, 0, innerWidth, innerHeight)
  const view = stageShow.draw(slamAt + 0.4, previousFrame, innerWidth / innerHeight, innerHeight, [])
  film.shoot(view, innerWidth, innerHeight, previousFrame - 1)
  showStage(false)
}
function startFinale(a, b) {
  const vs = mode === 'duel', rally = duel.challenge || soloChallenge || groove
  const winner = rally || a > b ? 0 : 1
  const cup = !!match && !!rounds.at(-1)[0].winner
  const kind = rally ? 'rally' : cup ? 'cup' : !vs && winner ? 'lose' : 'win'
  const done = groove ? grooveTally() : undefined
  const streak = done ? done.score : vs ? duel.streak : soloStreak
  show = {
    winner, kind, streak, seed: done ? done.best : rally ? streak : a + b, pair: rally && vs, outdoors: !!outdoors, glad: done ? done.rank !== 'C' : !rally || streak >= 5,
    gear: [gearOf(home), vs ? gearOf(players[1]) : ''],
    outfits: [home.outfit, vs ? players[1].outfit : undefined],
    motions: [motionFor(styleOf(0), 'win', a + b), vs ? motionFor(styleOf(1), 'win', a + b) : undefined],
    left: [home.side.scale.x < 0, vs && players[1].side.scale.x < 0],
    voice: rally ? undefined : vs ? (winner ? 'p2' : 'p1') : (winner ? 'lose' : 'win'),
    // 得点板が消えるのに合わせて切り替える。ラリーチャレンジには得点板がない。
    cutAt: rally || reducedMotion.matches ? previousFrame + (groove ? 0 : rally ? 450 : 950) + wipeFor : Infinity,
    replayAt: rally || reducedMotion.matches ? Infinity : previousFrame + 950 + swishFor,
  }
  stageShow ??= finale(finalists, reducedMotion.matches)
  stageShow.start(show)
  for (const { body } of players) body.dim()
  // 決め動作が長いときは、名前が出る瞬間を動きの決まる時刻まで待たせる。
  const motion = findEmote(show.motions[winner])
  show.lead = motion && kind !== 'cup' && !show.pair && show.glad ? Math.max(slamAt, motion.play) : slamAt
  rehearsal = undefined

  result.dataset.act = 'board'
  result.dataset.kind = kind
  result.toggleAttribute('data-beat', !!done)
  result.dataset.side = cup ? 'gold' : winner ? 'red' : 'blue'
  if (done) say($('#kicker'), done.record ? '自己ベスト更新！' : 'スコア')
  else if (vs || rally) say($('#kicker'), rally ? '連続ラリー' : cup ? '優勝' : 'WINNER')
  else say($('#kicker'), winner ? 'CPU {0} の勝ち' : 'CPU {0} に勝利', levelName(cpuLevel ?? selectedLevel()))
  const title = rally ? String(streak) : match ? match.winner.name : vs ? `${winner + 1}P WIN` : winner ? 'YOU LOSE' : 'YOU WIN'
  outcome.replaceChildren(...Array.from(title, (letter, i) => {
    const span = document.createElement('span')
    span.textContent = letter
    span.style.setProperty('--i', i)
    return span
  }))
  // 和文は1文字を1、欧文と数字は半分ほどの幅として、段に収まる大きさを決める。
  const length = Array.from(title).reduce((sum, letter) => sum + (letter > '\u00ff' ? 1.02 : letter === ' ' ? 0.24 : letter === 'W' ? 0.66 : 0.47), 0)
  outcome.style.setProperty('--length', Math.max(1.6, length + 0.5))
  if (done) $('#final-score').textContent = done.full ? 'FULL COMBO  ' + done.rank : 'RANK  ' + done.rank
  else if (rally) say($('#final-score'), '')
  else say($('#final-score'), '{0}対{1}', a, b)
  headline.style.transform = ''

  const standings = $('#standings')
  standings.hidden = rally
  standings.replaceChildren(...(rally ? [] : [winner, 1 - winner]).map((slot, rank) => {
    const row = document.createElement('li')
    row.dataset.side = slot ? 'red' : 'blue'
    const add = (tag, line, parent = row) => {
      const cell = document.createElement(tag)
      if (line) say(cell, ...line)
      parent.append(cell)
      return cell
    }
    // 名前と「あなた」は別の要素に置き、言語を切り替えても両方残す。
    const place = add('b')
    add('i', [String(rank + 1)], place)
    add('small', [rank ? '位|2' : '位|1'], place)
    const name = add('strong')
    add('i', sideName(slot), name)
    if (room && slot === Number(guest)) add('small', ['あなた'], name)
    for (const [title, value] of [['スマッシュ', tally.smashes[slot]], ['最大連続得点', tally.runs[slot]]]) {
      const cell = add('span')
      add('small', [title], cell)
      cell.append(value)
    }
    add('em', [String(slot ? b : a)])
    return row
  }))
  const time = clock(performance.now() - (tally.from ?? performance.now()))
  const facts = done ? done.facts : !rally ? [['最長ラリー', tally.longest, '回'], ['試合時間', time]]
    : [...(vs ? [] : [['到達した強さ', ['CPU {0}', levelName(challengeLevel(streak))]]]), ['続いた時間', time]]
  $('#record').replaceChildren(...facts.map(([title, value, unit]) => {
    const pair = document.createElement('div')
    const term = document.createElement('dt'), detail = document.createElement('dd')
    say(term, title)
    if (Array.isArray(value)) say(detail, ...value)
    else detail.textContent = value
    if (unit) say(detail.appendChild(document.createElement('small')), unit)
    pair.append(term, detail)
    return pair
  }))
}

// 決着の1球の見せ直し。打った人の正面で打点を見せ、打った人の側から行方を追う。
const footage = recorder()
const replay = $('#replay'), replayWord = replay.querySelector('strong')
const replayCamera = new T.PerspectiveCamera(36, 1, 0.1, 80)
const swishFor = 240
/** 最後に打った人と、その球の軌道。位置は1P・自分から見たコートの座標で返す。 */
function lastFlight() {
  const vs = mode === 'duel'
  const flown = vs ? duel.path : path ?? cpuPath
  const hitter = vs ? duel.source : path ? 0 : 1
  const hit = vs ? duel.since : since
  // 2度目に弾んだ後は、判定用の軌道にない小さな跳ね返りを足す。
  const last = flown?.result === 'イン' ? flown.at(flown.second) : undefined
  const again = last && Math.abs(last.x) <= 1.6 && Math.abs(last.z) <= 2.5 ? flown.second : Infinity
  function at(now) {
    const t = Math.max(0, now - hit) / 1000
    if (!flown) {
      const { x, y, z } = drivePosition(t / driveDuration, predictedPoint)
      return { x, y, z }
    }
    let { x, y, z } = flown.at(t)
    if (t > again) {
      const above = Math.abs(x) <= 1.6 && Math.abs(z) <= 2.5
      y = Math.max(above ? last.y : radius, last.y + 1.9 * (t - again) - 6 * (t - again) ** 2)
    }
    // 2Pの球は左右と奥行き、CPUの球は奥行きだけを、打った側から見た向きで計算している。
    return hitter ? { x: vs ? -x : x, y, z: -z } : { x, y, z }
  }
  const landings = [flown ? flown.first : undefined, flown ? (last || flown.result === '自陣に落下' ? flown.impact : undefined) : driveDuration * bounceAt, again]
  return {
    hitter, hit, at, smash: !!flown?.isSmash, fault: { ネット: 'NET!', アウト: 'OUT!', 自陣に落下: 'SHORT!' }[flown?.result],
    landAt: flown ? hit + flown.impact * 1000 : Infinity, service: flown?.first !== undefined,
    bounces: landings.filter(Number.isFinite).map(t => hit + t * 1000),
  }
}
// 選手の立つ位置。2Pの側は半回転した座標で動いている。
function inCourt({ root }) {
  const turned = root.parent.rotation.y && root.parent !== cpuSide ? -1 : 1
  const { x, z } = root.position
  return { x: root.parent.position.x + turned * root.parent.scale.x * x, y: 0, z: turned * z }
}
// 判定では届かなかった球も、近くで遅く見るとラケットに重なることがある。球がラケットの外側を抜けて見えるまで、体ごと離す幅を返す。
const blade = new T.Vector3(), torso = new T.Vector3()
function missGap(rig, { hit, at }, end) {
  let closest = Infinity, shift = 0
  for (let moment = hit + 60; moment < end; moment += 8) {
    footage.pose(moment)
    const ball = at(moment)
    rig.player.children[0].getWorldPosition(blade)
    const depth = Math.abs(blade.z - ball.z)
    if (depth >= closest) continue
    closest = depth
    rig.body.root.getWorldPosition(torso)
    const outward = Math.sign(blade.x - torso.x), past = outward * (ball.x - blade.x)
    const room = Math.sqrt(Math.max(0, 0.54 ** 2 - (blade.y - ball.y) ** 2))
    // 体の反対側を抜ける球は、もともと離れて見える。
    shift = past < room && outward * (ball.x - torso.x) > -0.45 ? outward * (past - room) : 0
  }
  return closest < 0.3 ? shift : 0
}
function openReplay(local) {
  show.replayAt = Infinity
  const shot = lastFlight(), point = mode === 'duel' ? duel.pointAt : pointAt
  // 画面を隠していたなどで打点の姿勢が残っていなければ、そのまま決めポーズへ進む。
  if (!(footage.start < shot.hit - 60 && footage.end > shot.hit + 60)) {
    show.cutAt = local + wipeFor
    return
  }
  const time = timeline({ start: footage.start, end: footage.end, hit: shot.hit, point })
  const bodies = [home.body, mode === 'duel' ? players[1].body : cpuBody]
  const rigs = [home, mode === 'duel' ? players[1] : { side: cpuSide, player: cpu, body: cpuBody }]
  const loser = rigs[1 - shot.hitter]
  court.rotation.y = 0
  const gap = shot.hitter === show.winner ? missGap(loser, shot, time.to) : 0
  show.replay = { ...shot, time, loser: loser.side, gap, bodies, startAt: local, pointAt: time.when(point), landAt: time.when(shot.landAt), bounces: shot.bounces.map(time.when), contact: shot.at(shot.hit) }
  show.cutAt = local + time.duration + 60
  result.dataset.act = 'replay'
  replayWord.textContent = shot.fault ?? (shot.service ? 'SERVICE ACE!' : shot.smash ? 'SMASH!!' : 'FINISH!')
  for (const body of bodies) body.express()
  wearBall(1 - show.replay.hitter)
  sampleTrail(0, false)
  updateBallMarkers(false, shot.smash)
  ball.material.visible = true
  cue.visible = false
  serverTag.hidden = true
}
function closeReplay() {
  replay.hidden = true
  delete replay.dataset.beat
  delete replay.dataset.word
  if (!show?.replay) return
  show.replay.loser.position.x = 0
  show.replay = undefined
  court.rotation.y = cpuSide.rotation.y = 0
}
function drawReplay(local, now) {
  const { time, hitter, hit, smash, bodies, startAt, contact, at, bounces } = show.replay
  const ms = local - startAt, moment = time.at(ms)
  if (ms >= time.hitAt && !replay.dataset.beat) {
    replay.dataset.beat = 'hit'
    wearBall(hitter)
    flair.burst(contact, smash ? 1.6 : 1)
    hitBall(1, smash, show.gear[hitter])
    boomSound(smash)
  }
  if (ms >= (show.replay.fault ? show.replay.landAt : time.hitAt)) replay.dataset.word = 'on'
  if (bounces.length && ms >= bounces[0]) {
    bounces.shift()
    tableHit(0.6, 0.7)
  }
  if (ms >= show.replay.pointAt) {
    show.replay.pointAt = Infinity
    bodies.forEach((body, slot) => body.express(slot === show.winner))
  }
  footage.pose(moment)
  ball.position.copy(moment < hit ? footage.ball(moment, hit, contact) : at(moment))

  // 会場の景色は奥だけにあるので、カメラではなくコートごと回して、見せたい側を奥に置く。
  const front = ms < time.cutAt
  const spin = front === (hitter === 0)
  if (!front) show.replay.loser.position.x = show.replay.gap
  court.rotation.y = cpuSide.rotation.y = spin ? Math.PI : 0
  const seen = ({ x, y, z }) => spin ? { x: -x, y, z: -z } : { x, y, z }
  const { eye, aim, fov, shake } = replayShot(front, {
    ms, cut: time.cutAt, hit: time.hitAt, duration: time.duration, contact: seen(contact), ball: seen(ball.position),
    hitter: seen(inCourt(bodies[hitter])), receiver: seen(inCourt(bodies[1 - hitter])), fault: show.replay.fault,
  })
  replayCamera.position.set(...eye)
  replayCamera.position.x += 0.03 * shake * Math.sin(ms * 0.21)
  replayCamera.position.y += 0.04 * shake * Math.sin(ms * 0.29)
  replayCamera.lookAt(...aim)
  replayCamera.aspect = innerWidth / innerHeight
  // 縦長の窓でも、左右が同じだけ入る画角まで広げる。
  replayCamera.fov = Math.min(80, T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(fov / 2)) * Math.max(1, 1.25 / replayCamera.aspect))))
  replayCamera.updateProjectionMatrix()
  replayCamera.updateMatrixWorld()

  const size = 1.12, after = (moment - hit) / 1000
  ball.scale.setScalar(radius * size)
  sampleTrail(moment, !front, smash)
  // 尾がカメラのすぐ横を通るときは、画面を覆わないよう細くする。
  drawTrail(z => Math.min(size, 0.36 * Math.abs(replayCamera.position.z - (spin ? -z : z))))
  updateBallMarkers(false, smash && moment >= hit)
  const height = Math.max(0, ball.position.y - 1.02 - radius)
  shadow.material.opacity = 0.88 / (1 + 0.85 * height)
  shadow.scale.x = shadow.scale.z = size * (0.14 + height * 0.038)
  drawRipple(mode === 'duel' || path || cpuPath ? 'point' : 'in', after)
  // 光は打点の遅さに合わせて、見ている時間で消す。
  const lit = ms - time.hitAt, fade = lit < 0 ? 0 : Math.max(0, 1 - lit / 520)
  impact.position.copy(contact)
  impact.visible = fade > 0 && !flair.on
  impact.scale.setScalar((smash ? 2 : 1.3) * (1 - 0.55 * fade))
  impact.material.opacity = fade
  spill.intensity = 0.036 + (smash ? 0.29 : 0.16) * fade * fade
  for (const body of bodies) body.focus(replayCamera, ball, false)
  // 打点へ近づくほど客席を沈め、選手と球を浮き立たせる。
  const dark = T.MathUtils.smoothstep(ms, 0, time.hitAt) * (1 - T.MathUtils.smoothstep(lit, 260, 700))
  drawCrowd(now, lit < 0 ? 9 : lit / 1000, true, 1 - 0.6 * dark)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.setScissor(0, 0, innerWidth, innerHeight)
  renderCourt(replayCamera)
}
function stopFinale() {
  closeReplay()
  show = undefined
  delete result.dataset.act
  wipe.hidden = true
  winConfetti.clear()
  showStage(false)
}
function showStage(on, side = result.dataset.side) {
  finalists.visible = on
  court.visible = !on
  cpuSide.visible = !on && mode !== 'duel'
  // 球を隠しても点光源の数を変えず、切替時のシェーダー再生成を避ける。
  if (on) {
    finalists.add(spill)
    spill.intensity = 0
  } else ball.add(spill)
  // 屋外では選んだ場所のまま、屋内では照明を落としたアリーナで表彰する。
  const { venue } = document.body.dataset
  dressVenue(on && !outdoors ? 'arena' : venue)
  if (on && outdoors) fill.intensity = 0.8 // 逆光で沈む顔を起こす、撮影用の弱い補助光。
  if (!on || outdoors) return
  rim.color.set({ blue: 0x4c94ff, red: 0xff5a48, gold: 0xffc161 }[side])
  rim.intensity = 5
  sun.intensity = 2.3
  scene.environmentIntensity = 0.75
}
// 名前は成績の段に置いたまま、登場のあいだだけ画面の下寄りへ大きく移す。
function enlargeHeadline() {
  const { left, top, width, height } = headline.getBoundingClientRect()
  const scale = Math.min(innerWidth * 0.86 / width, innerHeight * 0.29 / height)
  const x = innerWidth / 2 - left - width / 2, y = innerHeight * 0.8 - top - height / 2
  headline.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
}
function enterAct(act, live) {
  const last = result.dataset.act
  if (act === last) return
  if (act === 'name') enlargeHeadline()
  result.dataset.act = act
  if (act === 'name' && live) {
    slamSound()
    if (show.glad && show.kind !== 'lose') throwConfetti()
    if (show.glad) cheerSound(show.kind === 'cup' ? 1 : 0.85)
    if (show.voice) announceResult(show.voice)
  }
  if (act !== 'table' && act !== 'done') return
  if (last === 'name' && !reducedMotion.matches)
    headline.animate([{ transform: headline.style.transform }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.6, 0, .15, 1)' })
  headline.style.transform = ''
  if (act === 'table' && live) for (let i = 0; i < $('#standings').children.length; i++)
    setTimeout(() => { if (result.dataset.act) rowSound(i) }, 320 + i * 130)
}
/** 結果の画を描いたら true。得点板を見せている間は、試合の画を描き続ける。 */
function drawFinale(now) {
  if (!show) return false
  const local = previousFrame
  if (local >= show.replayAt - swishFor && replay.hidden) {
    replay.hidden = false
    wipeSound()
  }
  if (local >= show.replayAt) openReplay(local)
  if (wipe.hidden && !reducedMotion.matches && local >= show.cutAt - wipeFor && local < show.cutAt) {
    wipe.hidden = false
    wipeSound()
  }
  if (local < show.cutAt) {
    if (show.replay) drawReplay(local, now)
    return !!show.replay
  }
  if (!finalists.visible) {
    closeReplay()
    // 決着の直前に着替え終わった分も、舞台に反映する。
    show.outfits = [home.outfit, mode === 'duel' ? players[1].outfit : undefined]
    stageShow.start(show)
    showStage(true)
    selectMusic('result')
  }
  if (!wipe.hidden && local > show.cutAt + 700) wipe.hidden = true
  const beat = reducedMotion.matches ? doneAt + 4 : (local - show.cutAt) / 1000
  const s = beat < show.lead ? beat * slamAt / show.lead : beat - show.lead + slamAt
  enterAct(s >= doneAt ? 'done' : s >= tableAt ? 'table' : s >= nameAt ? 'name' : 'pose', s < doneAt)
  if (show.kind === 'rally') countUp(s)

  // 勝者が決まった直後と名前が出る瞬間に客席を沸かせ、その後も波を続ける。
  const wave = show.glad && show.kind !== 'lose' ? (s < slamAt ? s + 0.4 : (s - slamAt) % 4.4) : 9
  // 屋外は日中の明るさを残し、勝者と文字が浮き立つ程度に背景を抑える。
  drawCrowd(now, wave, true, outdoors ? 0.78 : 0.42)
  const view = stageShow.draw(s, now, innerWidth / innerHeight, innerHeight, players.map(rig => rig.appeal), beat)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.setScissor(0, 0, innerWidth, innerHeight)
  renderCourt(view)
  return true
}
function countUp(s) {
  const t = T.MathUtils.clamp((s - nameAt) / 0.9, 0, 1)
  const digits = String(Math.round(show.streak * (1 - (1 - t) ** 3))).padStart(outcome.children.length, ' ')
  Array.from(outcome.children).forEach((span, i) => { if (span.textContent !== digits[i]) span.textContent = digits[i] })
}
// 演出は1回押すと成績まで進む。リプレイ中なら、先に決めポーズへ移る。
function skipFinale() {
  if (show?.replay) show.cutAt = Math.min(show.cutAt, previousFrame + wipeFor)
  if (!show || !finalists.visible) return
  show.cutAt = Math.min(show.cutAt, previousFrame - (tableAt + show.lead - slamAt) * 1000)
}
result.addEventListener('pointerdown', event => { if (!event.target.closest('button')) skipFinale() })
addEventListener('keydown', event => {
  if (event.code === 'Enter' && !event.repeat && !document.querySelector('dialog[open]')) {
    skipEntrance()
    skipFinale()
  }
})

// ---- リズムスマッシュ ----
// 曲の位置だけで球の場所が決まる。ラリーの物理は使わず、選手の動きと会場はふだんの試合と同じものを使う。
let session, stageLights
const grooveBoard = $('#groove-board')
const judgeWord = $('#judge'), chain = $('#chain'), shout = $('#shout')
const tempoName = () => recall('tempo') in tempos ? recall('tempo') : 'normal'
const songName = () => recall('song') in songs ? recall('song') : 'bounce'
let song = songs[songName()]
const grooving = () => !!session && !session.over
function openGroove() {
  grooveBoard.hidden = !groove
  if (groove) {
    song = songs[songName()]
    say($('#groove-song'), song.title)
    say($('#groove-level'), tempos[tempoName()])
  }
  showMusic()
  stageLights?.show(false, performance.now())
  for (const { slot, rig } of players.map((rig, slot) => ({ slot, rig })))
    if (rig.stance && !room) sendFeedback({ slot, tempo: groove })
  if (!groove) return
  tune ??= player()
  tune.volume = volume.valueAsNumber / 100
  tune.load(song).catch(error => {
    console.error('曲を読み込めません', error)
    if (!groove) return
    menu()
    ask({ title: '曲を読み込めませんでした', text: '通信を確かめて、もう一度選んでください。' })
  })
  film.warmRush()
  stageLights ??= lights({ court, ball, shadow, calm: reducedMotion.matches })
  stageLights.show(true)
  updateBallMarkers(false, false)
}
function stopGroove() {
  if (session?.referee.next) remember('sync.' + session.device, Math.round(session.referee.offset))
  tune?.stop()
  session = undefined
  grooveBoard.dataset.state = 'wait'
  if (tune) setStage(0)
  dressBoard(0, 0)
  delete document.body.dataset.fever
  for (const part of [judgeWord, chain, shout]) part.hidden = true
  drawLane(0)
  chaos.rush(0, 0)
}
function startGroove(device) {
  const level = tempoName(), notes = chart(song, level, home.side.scale.x < 0), sounds = drumline(notes, song)
  session = {
    notes, sounds, device, level, referee: referee(notes, Number(recall('sync.' + device)) || 0),
    done: [], bounces: sounds.filter(({ kind }) => kind === 'table'), bounced: 0, fed: -1, punch: 0,
  }
  document.body.classList.remove('solo-pairing')
  tally.from = performance.now()
  phase = 'in'
  receiverX = 0
  selectMusic()
  tune.start(sounds)
  grooveBoard.dataset.state = 'play'
  $('#groove-score').textContent = '0'
}
// 画面を離れたり、スマホが切れたりしたら曲を止め、戻ったら1小節手前から続ける。
function holdGroove(now = performance.now()) {
  // 最後の一打まで決まっていれば、もう止めない。打ち終えてスマホを下ろしても、結果まで進む。
  if (!grooving() || !tune.playing || played()) return
  session.heldAt = tune.position(now) / song.beatMs
  tune.stop()
  grooveBoard.dataset.state = 'hold'
}
const played = () => session.referee.next >= session.notes.length
/** 最後の一打が決まったら、終わりを知らせて結果へ移る。曲が途中で鳴りやんでも、結果は必ず出す。 */
function closeGroove(beat, now) {
  if (session.over || !played()) return
  session.playedAt ??= now
  const since = now - session.playedAt
  if (since >= 350 && !session.told) {
    session.told = true
    if (shout.hidden) announce(session.referee.tally.full ? 'FULL COMBO!' : 'FINISH!')
  }
  if (beat < song.beats - 3 && since < 2400) return
  session.over = true
  startFinale(0, 0)
  result.hidden = false
}
document.addEventListener('visibilitychange', () => { if (document.hidden) holdGroove() })
function grooveByKey() {
  if (home.stance || session || !result.hidden) return
  byKey = true
}
function grooveSwing(shot) {
  if (!grooving() || !tune.playing) return
  const now = performance.now(), { referee, notes } = session
  shot.rotation ??= home.wrist.clone()
  const at = tune.position(now), passed = referee.pass(at)
  if (passed) grooveHit(passed, now)
  const before = referee.held, hit = referee.swing(at, shot)
  if (hit) return grooveHit(hit, now)
  const { held } = referee
  if (held === before) {
    // 音符のない所で振っても減点しない。ラケットだけを動かす。
    if (!shot.nearOnly && now - home.hitAt > 250 && !held) missSwing(home, shot, now, false)
    return
  }
  // 早い振りは、音だけ先に予約して拍ちょうどに鳴らす。
  if (!before) session.heldFrom = now
  if (session.sounded !== referee.next && !wrongFace(notes[referee.next], shot)) {
    soundHit(notes[referee.next], shot, gradeFor(notes[referee.next], held.error, shot))
  }
}
function soundHit(note, shot, grade) {
  const at = tune.when(note.at), chord = song.chordAt(note.at)
  session.sounded = note.index
  hitBall(note.smash ? 1 : Math.max(0.55, shot.power), note.smash, selectedGear(0), true, at)
  tune.stab(grade === 'perfect' ? [note.tone, note.tone - 12, chord[2] + 12] : grade === 'great' ? [note.tone, note.tone - 12] : [note.tone - 12],
    at, grade === 'perfect' ? 0.42 : 0.3)
  // 表は低く太く、裏は高く乾いた音で打ち分ける。
  if (shot.face === 'back') tune.rim(at, grade === 'perfect' ? 1 : 0.7)
  const combo = session.referee.combo + (session.referee.next === note.index ? 1 : 0)
  tune.ladder(ladderAt(combo, song.climb), stageOf(combo), at)
  // 打てた球は、相手の台でも拍に乗って弾む。
  const land = tune.when(note.land)
  tableHit(1.03, 0.95, land)
  tune.bell(12 + chord[3], land, 0.1)
}
function grooveHit({ note, grade, error, shot, combo, wrong, index, again }, now) {
  const { referee, done } = session
  if (!again) {
    if (grade === 'miss') {
      done[index] = { missed: true }
      // 逆の面で打ったときは、空振りにする。
      if (shot) missSwing(home, shot, now)
      setStage(0)
    } else {
      if (session.sounded !== index) soundHit(note, shot, grade)
      const beat = Math.max(note.at, tune.position(now) / song.beatMs), at = incomingAt(note, beat)
      done[index] = { contact: { ...at, beat: Math.min(beat, note.land - 0.1) }, landing: landingOf(shot) }
      predictedPoint.copy(at)
      home.struckX = at.x
      contactPose(home, now, shot, shot.rotation, predictedPoint)
      const stage = setStage(combo)
      stageLights.hit(at, note, grade, now)
      session.punch = (note.smash ? 1 : grade === 'perfect' ? 0.4 : 0.2) * (1 + 0.24 * stage)
      if (stage >= 3) cheerAt = now
      if (stage >= 4 && grade === 'perfect' && !reducedMotion.matches) throwConfetti(true)
      if (shot.slot !== undefined) sendFeedback({ slot: shot.slot, power: shot.power, smash: note.smash, gear: selectedGear(0), mute: true })
      if (note.smash) {
        if (note.drop) celebrate(now)
      }
      laneHit(note, grade)
      if (combo % 20 === 0) milestone(combo, now)
    }
    tune.mood(Math.min(1, combo / feverAt), grade === 'miss')
  }
  judgeWord.dataset.grade = grade
  judgeWord.children[0].textContent = grade.toUpperCase()
  say(judgeWord.children[1], wrong ? '面が逆' : grade === 'miss' || grade === 'perfect' ? '' : error < 0 ? '早い' : '遅い')
  replayMotion(judgeWord)
  chain.hidden = combo < 2
  if (!again) {
    const [number, ghost, , gauge] = chain.children, stage = stageOf(combo)
    number.textContent = ghost.textContent = number.dataset.copy = combo
    // 最後の段階では、打つたびに色が虹のように移る。
    for (const [name, light] of [['--hot', 62], ['--hotter', 84]])
      chain.style.setProperty(name, stage === 5 ? `hsl(${combo * 24 % 360} 100% ${light}%)` : '')
    chain.querySelector('em').textContent = '×' + multiplierOf(combo).toFixed(1)
    // 次の段階までの残り。20コンボ目でいっぱいになる。
    gauge.style.setProperty('--fill', combo ? (combo - 1) % feverAt / feverAt + 1 / feverAt : 0)
    if (!reducedMotion.matches) {
      number.animate([{ scale: 1.45 + 0.04 * stage }, { scale: 1 }], { duration: 180 + 20 * stage, easing: 'cubic-bezier(.2, .8, .3, 1)' })
      if (stage >= 2) ghost.animate([{ scale: 1, opacity: 0.7 }, { scale: 1.5 + 0.12 * stage, opacity: 0 }], { duration: 330, easing: 'ease-out' })
    }
  }
  $('#groove-score').textContent = referee.score.toLocaleString('en-US')
}
const stageTrails = ['gale', 'rainbow', 'bolt', 'lava', 'stardust', 'dragon']
/** コンボの段階を、球、光、手拍子、画面の縁へ伝える。 */
function setStage(combo) {
  const stage = stageOf(combo)
  stageLights.stage = tune.crowd = stage
  stageLights.wear(!stage && combo >= feverAt / 2 ? 'neon' : stageTrails[stage])
  if (grooveBoard.dataset.stage !== String(stage)) grooveBoard.dataset.stage = stage
  document.body.toggleAttribute('data-fever', stage > 0)
  return stage
}
/** 20コンボごとに勝利の紙吹雪を飛ばす。100コンボごとは、金色を混ぜて何度も重ねる。 */
function milestone(combo, now) {
  const grand = combo % 100 === 0, stage = stageOf(combo)
  announce(combo > 100 ? combo + ' COMBO!' : stageNames[stage], grand)
  tune.fanfare(song.chordAt(Math.max(0, grooveBeat)), stage, tune.when(Math.ceil(grooveBeat * 4) / 4 + 0.25))
  cheerAt = now
  if (grand) {
    celebrate(now)
    session.punch = 1
    stageLights.salute(now)
    grooveBoard.animate([{ background: '#fff3b090' }, { background: '#fff3b000' }], { duration: reducedMotion.matches ? 0 : 420, easing: 'ease-out' })
  }
  if (reducedMotion.matches) return
  throwConfetti('combo')
  if (grand) session.volleys = [1, 2, 3].map(beats => Math.ceil(grooveBeat) + beats)
}
function announce(word, grand = false) {
  shout.dataset.size = grand ? 'grand' : ''
  shout.textContent = shout.dataset.copy = word
  replayMotion(shout)
}
/** 出したままの文字でも、現れる動きを最初から見せる。 */
function replayMotion(part) {
  if (part.hidden) part.hidden = false
  else for (const motion of part.getAnimations({ subtree: true })) {
    motion.cancel()
    motion.play()
  }
}
shout.onanimationend = () => { shout.hidden = true }
function grooveTally() {
  const level = session.level, { best, score, rate, full, rank, perfect, great, good, miss } = session.referee.tally
  const before = Number(recall(`${song.id === 'bounce' ? 'beat' : song.id}.${level}`)) || 0, record = score > before
  if (record) remember(`${song.id === 'bounce' ? 'beat' : song.id}.${level}`, score)
  return {
    score, best, rank, full, record,
    facts: [['曲', song.title], ['難しさ', [tempos[level]]], ['達成率', Math.floor(rate * 100) + '%'], ['最大コンボ', best],
      ['PERFECT', perfect], ['GREAT', great], ['GOOD', good], ['MISS', miss]],
  }
}
const airborne = [], aims = [], sinceFeed = new T.Vector3()
let grooveBeat = 0
// 裏では、球を利き手と反対側に置いて立つ。
const backStand = -0.75
/** 見えている球をすべて並べる。打った球は相手の台へ、見送った球は後ろへ抜ける。 */
function gatherBalls(beat) {
  airborne.length = aims.length = 0
  const { notes, done, referee } = session
  for (const note of notes) {
    if (note.from > beat + 2) break
    if (note.at < beat - 6) continue
    const { contact, landing, missed } = done[note.index] ?? {}
    const at = contact ? returnAt(note, contact, landing, beat, notes[note.onward])
      : beat >= note.from && beat < note.at + (missed ? 1.6 : 1) ? incomingAt(note, beat) : undefined
    if (at) airborne.push({ index: note.index, at, smash: note.smash, coming: !contact })
    if (note.index >= referee.next && note.at - beat < 2 && aims.length < 3) aims.push({ note, remain: note.at - beat, spot: spotOf(note) })
  }
}
function drawGroove(now, dt) {
  if (session?.heldAt !== undefined) {
    if (!document.hidden && (session.device === 'key' || home.stance)) {
      tune.start(session.sounds, Math.max(0, Math.floor((session.heldAt - song.bar0) / 4) * 4 - 4 + song.bar0), 0.5)
      session.bounced = session.bounces.findIndex(({ beat }) => beat >= session.heldAt)
      session.fed = -1
      session.heldAt = undefined
      grooveBoard.dataset.state = 'play'
      selectMusic()
    }
  } else if (session && session.device === 'phone' && !home.stance) holdGroove(now)
  // 結果の舞台を描く用意まで済ませてから始め、曲が終わった後に待たせない。
  const staged = !rehearsal || now > rehearsal.until
  if (!session && staged && tune.ready && sound.state === 'running' && result.hidden && (home.stance ? now >= goAt : byKey)) startGroove(home.stance ? 'phone' : 'key')
  if (tune.playing) grooveBeat = tune.position(now) / song.beatMs
  else if (!session) grooveBeat = 0
  const beat = grooveBeat
  airborne.length = aims.length = 0
  let next, held
  if (session) {
    tune.feed()
    if (tune.playing) for (const outcome of session.referee.advance(beat * song.beatMs)) grooveHit(outcome, now)
    gatherBalls(beat)
    held = session.referee.held
    next = session.notes[session.referee.next]
    runBounces(beat, now)
    closeGroove(beat, now)
    drawLane(beat)
    if (beat >= session.volleys?.[0]) {
      session.volleys.shift()
      throwConfetti('grand')
    }
    grooveLine.style.transform = `scaleX(${Math.max(0, Math.min(1, beat / song.parts.end)).toFixed(4)})`
  }
  if (drawFinale(now)) return chaos.clear()
  // キーボードでは、次に打つ面を選手に先に構えさせる。
  if (session?.device === 'key') shiftHeld = next?.face === 'back'
  feedPose(beat, now, dt)
  const recent = now - home.hitAt < 330 && session?.done[session.referee.next - 1]?.contact
  const pull = held ? T.MathUtils.smoothstep(now, session.heldFrom - 20, session.heldFrom + (next.at - beat) * song.beatMs) : 0
  drawHuman(home, now, dt, {
    incomingPoint: held ? predictedPoint.copy(spotOf(next)) : undefined, incomingRotation: held?.shot.rotation, pendingShot: held?.shot, pull,
    // 球と的が体に隠れないよう、ラケットを持つ手の側に球を置いて立つ。
    returning: !!recent, service: false, targetX: (recent && now - home.hitAt < 160 ? home.struckX : next ? next.x : 0.3) - (next?.face === 'back' ? backStand : 0.95) * home.side.scale.x, tracking: true,
    highBall: next?.smash ? prepareHighBall(spotOf(next).y, (next.at - beat) * song.beatMs / 1000) : 0,
  })
  drawCrowd(now, (now - cheerAt) / 1000, 'fever' in document.body.dataset, undefined, firstPerson)
  const focus = airborne.find(({ coming }) => coming)?.at ?? { x: next?.x ?? 0, y: 1.5, z: handZ }
  ball.position.set(focus.x, focus.y, focus.z)
  cue.visible = impact.visible = ripple.visible = shadow.visible = false
  ball.visible = true
  sampleTrail(now, false)
  spill.intensity = 0.036
  pan = T.MathUtils.damp(pan, 0.35 * focus.x, 3, dt)
  closeUp = T.MathUtils.damp(closeUp, 0, 4, dt)
  if (session) session.punch = T.MathUtils.damp(session.punch, 0, 11, dt)
  chaos.step(now, dt, undefined, ball)
  const sway = grooveSway(beat)
  frameCourt(1, dt, undefined, false, { chasing: true, over: false }, sway)
}
/**
 * ビートズームを曲に合わせる。盛り上がりでは2拍ごとに左右へ大きく傾けて寄り、頭の1小節がいちばん強い。
 * ためでは1拍ごとの小さな傾きがだんだん深くなり、最後の2拍で正面に戻ってスマッシュを待つ。
 */
function grooveSway(beat) {
  if (reducedMotion.matches || !session || !tune.playing) return 0
  const until = song.drops.find(drop => drop > beat) - beat, phrase = (beat - song.bar0) % 16
  const building = song.buildAt(beat) && until <= 8 && until > 2
  const strong = song.loudAt(beat) && beat < song.parts.end - 4
  if (!building && !strong) return chaos.rush(0, 0) ?? 0
  const every = building ? 1 : 2, turns = (beat - song.bar0) / every, turn = Math.floor(turns), progress = turns - turn
  const size = building ? 0.12 + 0.05 * (8 - until) : (phrase < 4 ? 0.7 : 0.34) + 0.05 * stageOf(session.referee.combo)
  const pulse = 1 - T.MathUtils.smoothstep(progress, 0, 0.92), shake = Math.cos(progress * Math.PI * 6) * (1 - progress) ** 3
  // 色と流れを重ねるのは、いちばん強い小節と、ためだけ。続けると球が見えにくい。
  chaos.rush(size > 0.5 && (building || phrase < 4) ? 0.5 * pulse : 0, turn)
  return (turn % 2 ? 1 : -1) * size * (0.68 * pulse + 0.32 * shake)
}
// 縦のバー。奥から手前へ来る球と同じ向きに、上から下へ流す。いちばん下の輪が打つ瞬間。
// 毎コマ動かす所は、その要素の位置と濃さだけを書き換える。CSSの変数を介すと、中の要素まで毎回計算し直しになる。
const lane = $('#lane'), laneBeats = 4, grooveLine = $('#groove-line i')
const descend = (mark, part, aside = 0) => {
  mark.style.transform = `translate(${aside}%, calc(${-part.toFixed(4)} * var(--run)))`
  // 上の端では、薄く現れる。
  mark.style.opacity = Math.min('missed' in mark.dataset ? 0.3 : 1, Math.max(0, (1.02 - part) * 8)).toFixed(2)
}
const display = (mark, on) => { if ((mark.style.display !== 'none') !== on) mark.style.display = on ? '' : 'none' }
// 丸の代わりにラケットを流す。色は、球に当てる面の色。表なら赤、裏なら黒。
const laneNotes = Array.from({ length: 24 }, () => {
  const mark = lane.appendChild(document.createElement('b'))
  mark.innerHTML = '<svg><use href="#bat-icon"/></svg>'
  return mark
})
const laneBars = Array.from({ length: 2 }, () => lane.insertBefore(document.createElement('i'), lane.firstChild))
function drawLane(beat) {
  laneBars.forEach((bar, i) => {
    const at = (Math.floor((beat - song.bar0) / 4) + i + 1) * 4 + song.bar0 - beat
    display(bar, !!session && at <= laneBeats)
    descend(bar, at / laneBeats)
  })
  const { notes = [], done = [], referee } = session ?? {}
  let used = 0
  for (let i = Math.max(0, (referee?.next ?? 0) - 2); i < notes.length && notes[i].at - beat < laneBeats; i++) {
    const { at, face, smash } = notes[i], missed = done[i]?.missed
    if (i < referee.next && !missed || at - beat < -0.5 || used >= laneNotes.length) continue
    const mark = laneNotes[used++]
    display(mark, true)
    if (mark.dataset.face !== face) mark.dataset.face = face
    mark.toggleAttribute('data-smash', smash)
    mark.toggleAttribute('data-missed', !!missed)
    descend(mark, (at - beat) / laneBeats, -5)
    mark.style.zIndex = 100 - used
  }
  for (let i = used; i < laneNotes.length; i++) display(laneNotes[i], false)
}
function laneHit(note, grade) {
  const goal = lane.querySelector('u')
  goal.dataset.face = note.smash ? 'gold' : note.face
  goal.getAnimations({ subtree: true }).forEach(each => each.cancel())
  if (reducedMotion.matches) return
  const timing = { duration: note.smash ? 420 : 200, easing: 'ease-out' }
  goal.animate([{ scale: grade === 'perfect' ? 1.55 : 1.25 }, { scale: 1 }], timing)
  goal.firstChild.animate([{ opacity: 1 }, { opacity: 0 }], timing)
}
/** frameCourt がカメラを決めた後に呼ぶ。拍とヒットで画を弾ませ、球と光を描く。 */
function dressGroove() {
  const dt = Math.min(0.05, (previousFrame - (dressGroove.last ?? previousFrame)) / 1000), beat = grooveBeat
  dressGroove.last = previousFrame
  // もとの球は光源と視線の基準としてだけ使い、見せる球は別に描く。
  ball.scale.setScalar(1e-4)
  const pulse = session ? (1 - (beat % 1 + 1) % 1) ** 2 : 0
  const fever = Math.min(1, (session?.referee.combo ?? 0) / feverAt)
  if (!reducedMotion.matches && session) {
    camera.zoom *= 1 + 0.035 * session.punch + (song.loudAt(beat) ? 0.012 : 0.004) * pulse
    camera.updateProjectionMatrix()
  }
  dressBoard(reducedMotion.matches ? 0 : pulse, beat)
  stageLights.draw(previousFrame, dt, { flying: airborne, aims, pulse, fever, beat }, z => depthSize(1, z))
}
const glows = [...grooveBoard.querySelectorAll('.glow')], grows = [1, 1.04, 1.06, 1.09, 1.12, 1.15]
/** 拍に合わせて、画面の縁の光とコンボの数字を弾ませる。最後の段階では、2色の光が入れ替わる。 */
function dressBoard(pulse, beat) {
  const stage = session ? stageOf(session.referee.combo) : 0, lit = 0.4 + 0.6 * pulse
  const other = stage === 5 && !reducedMotion.matches ? 0.5 - 0.5 * Math.cos(beat * Math.PI / 4) : 0
  for (const [i, glow] of glows.entries()) glow.style.opacity = stage ? (lit * [1 - other, other, 1][i]).toFixed(3) : 0
  chain.style.transform = `scale(${(grows[stage] + 0.06 * pulse).toFixed(4)}) rotate(-4deg)`
}
function runBounces(beat, now) {
  const { bounces, notes } = session
  while (bounces[session.bounced]?.beat <= beat) {
    const { index, beat: at } = bounces[session.bounced++]
    if (beat - at > 0.4) continue
    stageLights.bounce(incomingAt(notes[index], at), notes[index], now, notes[index].drop ? 1.3 : 0.8)
  }
  for (const [index, each] of session.done.entries()) {
    if (!each?.contact || each.landed || beat < notes[index].land) continue
    each.landed = true
    stageLights.bounce({ x: each.landing, y: 0, z: notes[index].smash ? -1.9 : -1.45 }, notes[index], now, notes[index].smash ? 2 : 1)
  }
}
/** 相手は、次に出す球の場所へ動き、出す拍で振る。 */
function feedPose(beat, now, dt) {
  const notes = session?.notes ?? []
  const upcoming = notes.findIndex(({ from }) => from > beat), last = (upcoming < 0 ? notes.length : upcoming) - 1
  if (session && last !== session.fed) {
    session.fed = last
    if (last >= 0) since = now - (beat - notes[last].from) * song.beatMs
    cpuPoint.copy(last >= 0 ? feedFrom(notes[last]) : sinceFeed.set(0, 1.55, -2.42))
    startFront = cpuFront
  }
  if (!session) {
    since = -Infinity
    cpuPoint.set(0.4, 1.4, -2.6)
  }
  const goal = notes[upcoming]
  if (goal && last >= 0) {
    // 振り抜いてから、次の場所へ寄る。
    const from = feedFrom(notes[last]), to = feedFrom(goal)
    const u = T.MathUtils.smoothstep(beat, notes[last].from + 0.35, goal.from - 0.1)
    cpuPoint.x = T.MathUtils.lerp(from.x, to.x, u)
    cpuFront = T.MathUtils.lerp(startFront, Number(to.x < 0), u)
  }
  path = cpuPath = receive = undefined
  poseCpu(now, dt, now - since, false, undefined)
}

function frame(now) {
  const dt = Math.max(0, now - previousFrame) / 1000
  previousFrame = now
  if (wardrobe.open) return drawWardrobe(now)
  if (mode === 'menu') return
  film.pace(now)
  if (!intro.hidden || goAt > now) drawIntro(guest ? hostTime : now)
  if (drawEntrance(now)) return
  rehearseFinale()
  if (mode === 'duel') {
    flushPose()
    return drawDuel(now, dt)
  }
  if (groove) return drawGroove(now, dt)
  const elapsed = Math.max(0, now - since)
  if (phase === 'point') {
    if (now - pointAt >= (practice && hit ? 900 : 1100) && !soloOver()) {
      readyForServe(now)
    } else if (path) {
      ball.position.copy(path.at(Math.min(elapsed / 1000, path.impact + 0.75)))
    } else if (ball.position.y > radius) {
      ball.position.y = Math.max(radius, ball.position.y - 6 * dt)
      ball.position.z += 3 * dt
    }
  } else if (phase === 'idle') {
    if (practice ? elapsed >= 300 && drillReady(now) : !homeServes() && elapsed >= 550) throwBall(now)
  } else if (phase === 'toss') {
    positionToss(now)
  } else if (path) {
    outgoing(now, elapsed / 1000)
  } else {
    incoming(now, elapsed)
  }
  if (drawFinale(now)) return chaos.clear()
  if (practice && path) stepAside(dt)
  const mine = homeServes()
  // CPUのトス開始フレームでは throwBall が待機開始時刻を更新している。
  const tossAge = phase === 'idle' ? 0 : phase === 'toss' ? toss.time(Math.max(0, now - since) / 1000, mine) : undefined
  let targetX = path ? from : home.missX ?? to
  if (path && expertMatch()) targetX = cpuRecoveryX(cpuLevel, from, Math.min((now - since) / 1000, path.catchAt), homeRollStreak)
  let approach, highBall
  if (phase === 'in') {
    targetX = bounced ? ball.position.x : cpuPath ? to : T.MathUtils.lerp(from, to, bounceAt)
    const contactAge = earlyReturn ? (earlyReturn.contact - since) / 1000 : cpuPath?.receiveAt ?? driveDuration
    const contact = cpuPath?.at(contactAge)
    if (contact) highBall = prepareHighBall(contact.y, contactAge - (now - since) / 1000)
    const aimX = contact ? contact.x : T.MathUtils.lerp(from, to, contactAge / driveDuration)
    if (expertMatch() && elapsed <= contactAge * 1000) targetX = aimX
    approach = approachEdge(receiverX, aimX, (now - since) / 1000, earlyReturn)
  }
  const pull = windup ? T.MathUtils.smoothstep(tossAge, windup.start, toss.reach)
    : earlyReturn ? T.MathUtils.smoothstep(now, earlyReturn.motionStart, earlyReturn.contact) : 0
  let incomingPoint
  if (earlyReturn && !approach) {
    const time = (earlyReturn.contact - since) / 1000
    if (cpuPath) {
      incomingPoint = predictedPoint.copy(cpuPath.at(time))
      incomingPoint.z *= -1
    } else incomingPoint = drivePosition(time / driveDuration, predictedPoint)
  }
  drawHuman(home, now, dt, {
    incomingPoint, incomingRotation: (windup ?? earlyReturn)?.rotation, returning: !!path, service: path?.first !== undefined,
    targetX, approach, highBall, tracking: phase === 'in' && bounced,
    advance: phase === 'in' ? stepIn(elapsed / 1000, bounceTime(), ball.position.z) : 0,
    pull, pendingShot: (windup ?? earlyReturn)?.shot, tossAge: mine ? tossAge : undefined })
  const smash = phase === 'in' ? cpuPath?.isSmash : (phase === 'out' || phase === 'bounce') && path?.isSmash
  drawCrowd(now, (now - cheerAt) / 1000, ovation, undefined, firstPerson)
  const preview = !soloChallenge && phase === 'in' && !earlyReturn && smashPreview(cpuPath, (now - since) / 1000)
  const chance = phase === 'in' && !earlyReturn && cpuSmashCue((now - since) / 1000)
  trackBall(now, dt, phase, tossAge, smash, chance)
  poseCpu(now, dt, elapsed, mine, tossAge)
  if (!soloChallenge && !practice) footage.record(now, ball.position)
  cue.visible = (mine && tossAge >= toss.start && !windup) ||
    (phase === 'in' && !earlyReturn && (!trial || trial.guided) && (chance || !preview && returnCue(now, since, bounceTime(), cpuPath?.receiveAt ?? driveDuration, cpuPath, soloChallenge)))
  frameCourt(1, dt, tossAge, mine, { chasing: phase === 'in', over: phase === 'point' }, beatZoom(now))
}
/** 相手の選手を、球を追って打つ姿勢にする。 */
function poseCpu(now, dt, elapsed, mine, tossAge) {
  // 奥から見たフォアは画面左から右へ。柄を軸に返し、選んだラバーを手前に向ける。
  const side = 2 * cpuFront - 1
  const follow = phase === 'in' ? Math.min(1, (now - since) / (cpuStrokeDuration * 1000)) : 1
  const finish = swingArc(follow)
  const draw = path && receive && phase !== 'point'
    ? Math.sin(Math.PI * T.MathUtils.smoothstep(elapsed / 1000, receive.reaction, path.catchAt)) : 0
  const cpuToss = mine ? undefined : tossAge
  const setup = cpuBody.servePose(cpuToss, dt)
  const pitchAngle = 0.18
  cpu.rotation.set(pitchAngle, Math.PI * cpuFront + side * 0.36 * finish,
    side * (1.06 + 0.18 * draw - 0.68 * finish - 0.78 * setup * (1 - cpuFront)), 'XZY')
  const gap = radius + rubberOffset + rubberDepth
  cpu.position.copy(cpuPoint)
  cpu.position.x += side * (0.52 * finish - 0.28 * draw)
  cpu.position.y += gap * Math.sin(pitchAngle) + 0.31 * finish - 0.09 * draw
  cpu.position.z += -gap * Math.cos(pitchAngle) + 0.24 * finish - 0.18 * draw
  cpu.position.x = T.MathUtils.lerp(cpu.position.x, cpuFront ? -1.03 : -0.93, setup)
  cpu.position.y += 0.12 * setup
  const urge = follow < 1 ? 95 : 45
  cpuMove(cpu.position, dt, 260, urge)
  cpuTurn(cpu.quaternion, dt, 900, urge)
  // 打点を時刻0にそろえ、返球でフェーズが変わっても飛び込みを続ける。
  const relativeMs = phase === 'in' ? now - since
    : path && (phase !== 'point' || receive?.missRoll) ? now - since - path.catchAt * 1000 : -Infinity
  const tumble = rollProgress(receive?.rollDirection || receive?.missRoll, relativeMs + diveMs)
  if (expertMatch()) {
    const chasing = path && receive && phase !== 'point'
    const direction = receive?.rollDirection || receive?.missRoll
    const goal = chasing && direction && !tumble
      ? receive.x - Math.sign(receive.x - cpuStart.x) * cpuDive
      : chasing ? receive.x : cpuPoint.x
    cpuStanceX = matchFootX(cpuStanceX, goal, chasing ? chaseTime(now, dt) : dt, Math.abs(tumble), Math.abs(tumble) - dt * 1000 / rollMs, 0.02, 0.44)
  } else cpuStanceX = cpuPoint.x
  cpuBody.update(now, dt, ball, cpuToss, 1 - cpuFront, finish, expertMatch() ? cpuStanceX : undefined, 0, 0, -tumble, 0, 0, stretchPose(receive?.stretch, relativeMs), undefined, cpuFatigue)
}
const rollMs = 720
const cpuMove = settle(), cpuTurn = settleTurn()
const rollContact = 0.28
const diveMs = rollContact * rollMs
const cpuDive = 1.3 // 最強CPUは、飛び込みで残したい距離まで先に走り込む。
// 打点で腕が伸びきり、逆へ少し揺り戻して構えに戻る。
function stretchPose(direction, ms) {
  if (!direction || ms < -160 || ms >= 520) return 0
  if (ms < 0) return direction * T.MathUtils.smoothstep(ms, -160, 0)
  return direction * Math.cos(ms * Math.PI / 340) * (1 - T.MathUtils.smoothstep(ms, 0, 520))
}
function rollProgress(direction, elapsed) {
  // 接地後は膝を伸ばす時間を取り、返球と回転の速さは維持する。
  const contact = rollMs * 0.76
  const phase = elapsed < contact ? elapsed / rollMs : 0.76 + (elapsed - contact) * 0.24 / 310
  return direction && phase > 0 && phase < 1 ? direction * phase : 0
}

// 打球直後のフレームでは、準備時間を過ぎた分だけ足を動かす。
function chaseTime(now, dt) {
  return T.MathUtils.clamp((now - since) / 1000 - cpuLevels.expert.reaction, 0, dt)
}

// 横転中は回転に合わせて移動し、予約から実打に切り替わっても残りの距離だけ進む。
function matchFootX(x, goal, dt, phase, previous, start = 0.04, end = 0.52) {
  if (expertMatch() && (!phase || previous >= 0.52)) return matchStep(x, goal, dt)
  const moved = T.MathUtils.smoothstep(previous, start, end)
  if (phase <= previous || moved >= 1) return x
  const travel = T.MathUtils.smoothstep(phase, start, end)
  return T.MathUtils.lerp(x, goal, (travel - moved) / (1 - moved))
}

function diveStep(startX, direction, seconds) {
  return startX + direction * 0.38 * Math.min(1, seconds * 1.8)
}

// 逆端へは小さく一歩だけ踏み出し、残りは横転しながら進む。
function approachEdge(startX, endX, seconds, pending) {
  const direction = mode === 'duel' ? duel.rollDirection(endX) : soloRoll(endX)
  if (!direction) return
  if (pending && isCut(pending.shot, mode === 'duel' ? duel.path : cpuPath)) return
  const challenge = mode === 'duel' ? duel.challenge : soloChallenge
  if (!challenge)
    return { x: diveStep(startX, direction, seconds), endX, direction, contact: pending?.contact }
  return { x: T.MathUtils.lerp(startX, endX, 0.50 * Math.min(1, seconds * 1.8)), direction, contact: pending?.contact }
}

// 高い球は打点に届く前に肘を上げる。横振りと面の向きは入力に従う。
function prepareHighBall(height, remaining) {
  const ready = 1 - T.MathUtils.smoothstep(remaining, 0.02, 0.29)
  const release = T.MathUtils.smoothstep(remaining, -0.25, -0.04)
  return T.MathUtils.clamp(height - 1.74, 0, 0.94) * ready * release
}

// 相手の球が来る間に台へ寄り、手元まで来る球には下がって合わせる。どこで打っても、最後の一歩が短く済む。
function stepIn(seconds, bounce, depth) {
  return 0.42 * T.MathUtils.smoothstep(seconds, 0.1, bounce) * (1 - T.MathUtils.smoothstep(depth, 1.5, 2.7))
}

const predictedPoint = new T.Vector3(), cutGrip = new T.Vector3()
function drawHuman(rig, now, dt, { returning, service, targetX, tracking, pull, pendingShot, tossAge, approach, highBall = 0,
  incomingPoint, incomingRotation, advance = 0 }) {
  // 予約中は球が到達する位置へ先に腕を伸ばす。実際の打点は打球時に再計算する。
  if (pendingShot && tossAge !== undefined)
    incomingPoint = predictedPoint.set(0, toss.height(toss.reach), toss.z)
  if (incomingPoint) placePaddle(rig, pendingShot, incomingRotation, incomingPoint)
  const hand = rig.side.scale.x
  const { player, body, wrist, stance, strikeFace, hitAt, swingBrush, gripAngle,
    strikeGripX, swingCenter, contactRotation } = rig
  let { backhand, stanceX } = rig
  // 2Pの手元だけはホストから戻る前の姿勢を描画。判定用のrig.poseは変更しない。
  const local = guest && rig === players[1] && stance && localPose
  const pose = local ? racketRotation(local.pose, rig) : rig.pose
  const progress = T.MathUtils.clamp((now - hitAt) / 420, 0, 1)
  // カットは引きの頂点から打点へ加速し、膝が沈みきった後で構えに戻す。
  const preparing = incomingPoint && tossAge === undefined && isCut(pendingShot, mode === 'duel' ? duel.path : cpuPath)
  const cutting = returning && !service && rig.cut && progress < 1 && !rig.rollDirection
  const load = preparing ? Math.sin(Math.PI * pull) : 0
  const finish = cutting ? Math.sin(Math.PI * (1 - (1 - progress) ** 2)) : 0
  const contactEnd = 1 / 3
  const face = progress < 1 ? strikeFace : (shiftHeld ? 'back' : 'front')
  if (!stance)
    pose.setFromAxisAngle(up, face === 'back' ? Math.PI : 0)
      .premultiply(pitch)
  wrist.slerp(pose, 1 - Math.exp(-32 * dt))
  const tilt = head.copy(up).applyQuaternion(wrist).x
  let targetBackhand = face === 'back' ? 1 : 0
  if (stance) {
    // 上端が右なら右構え。面を返すだけでは手と体を反対側に移さない。
    targetBackhand = 1 - T.MathUtils.smoothstep(tilt, -0.5, 0.5)
    // 横振りでは振り出す側に引き、打球後140msはその側で球を捉える。
    if (pendingShot || (returning && progress < contactEnd)) {
      const direction = pendingShot?.direction ?? rig.swingDirection
      const brush = pendingShot?.brush ?? swingBrush
      const weight = (pendingShot ? pull : 1) * (1 - Math.abs(brush))
      targetBackhand = T.MathUtils.lerp(targetBackhand, direction * hand > 0 ? 1 : 0, weight)
    }
  }
  backhand = T.MathUtils.damp(backhand, targetBackhand, 24, dt)
  const change = strikeFace === 'back' ? 1 - backhand : backhand
  const followThrough = stance ? 1 : 1 - change * T.MathUtils.smoothstep(progress, 0, 0.25)
  // スマホの通常返球では強い横振りほど腕と上体を早く振り抜く。構えに戻る時刻は共通。
  const trackWrist = stance && returning && !service && !rig.rollDirection && !cutting
  const speedup = trackWrist ? rig.lastHit.power * (1 - Math.abs(swingBrush)) : 0
  const swingProgress = progress + 0.6 * speedup * progress * (1 - progress)
  const stroke = !returning && rig.rollDirection ? 0 : swingArc(swingProgress) * followThrough
  // 飛び込むときは腕だけを先に伸ばさない。
  const mayRoll = incomingPoint && tossAge === undefined &&
    (mode === 'duel' ? duel.rollDirection(incomingPoint.x) : soloRoll(incomingPoint.x))
  const extend = incomingPoint && !preparing && !mayRoll ? pull : 0
  const reach = returning && !rig.rollDirection ? (1 - T.MathUtils.smoothstep(progress, 0.3, 1)) * followThrough : extend
  player.quaternion.copy(wrist)
  // 表の引きでラケットの先を右に倒す。すでに右に傾けている分は引く。
  const ready = (1 - backhand) * (1 - reach)
  const backswing = stance ? 0 : 0.26 * ready * (1 - T.MathUtils.smoothstep(tilt, 0, 0.92))
  player.quaternion.multiply(roll.setFromAxisAngle(localZ, gripAngle * reach - backswing))
  // インパクト後は実際の手首の向きへ滑らかに戻す。
  if (returning && !rig.rollDirection && progress < 0.6) {
    const release = trackWrist ? T.MathUtils.smoothstep(now - hitAt, 0, 100)
      : T.MathUtils.smoothstep(progress, contactEnd, 0.6)
    player.quaternion.slerp(contactRotation, 1 - release)
  }
  const approachCut = preparing ? T.MathUtils.smoothstep(pull, 0.32, 1) : 0
  if (preparing || extend) player.quaternion.slerp(contactRotation, preparing ? approachCut : extend)
  const cutSide = (preparing ? pendingShot.face : strikeFace) === 'back' ? -1 : 1
  if (load || finish) {
    player.quaternion.premultiply(roll.setFromAxisAngle(localZ, cutSide * (0.32 * load - 0.93 * finish)))
    player.quaternion.premultiply(roll.setFromAxisAngle(right.set(1, 0, 0), 0.32 * finish))
  }
  head.copy(player.children[0].position).applyQuaternion(player.quaternion)
  const setup = body.servePose(tossAge, dt)
  if (tossAge !== undefined) targetX = 0
  // 横転は打点へ飛び込み、回りながら着地点まで進む。
  // 予約中に進んだ分から回転を続ける。直前入力のときはその場から入る。
  const start = rig.rollDirection ? Math.max(0, rig.rollStart * rig.rollDirection * hand) : 0
  const tumble = rollProgress(rig.rollDirection * hand, now - hitAt + start * rollMs)
  const previousLean = rig.lean
  // 球が端に向かうだけでは回らない。予約取消時は約120msで踏み込みを戻す。
  if (tumble || returning) rig.lean = 0
  else {
    const lead = approach?.contact === undefined ? 0 :
      approach.direction * hand * T.MathUtils.clamp((now - approach.contact + diveMs) / rollMs, 0, rollContact)
    const limit = dt * rollContact / (lead ? 0.16 : 0.12)
    rig.lean += T.MathUtils.clamp(lead - rig.lean, -limit, limit)
  }
  // 打球後は予測打点が消えるので、直前の踏み込みに合わせて横転を続ける。
  const rolling = tumble || (rig.rollDirection && now <= hitAt)
  if (!rolling) rig.crossCourt = approach?.endX !== undefined
  else if (expertMatch()) rig.crossCourt = true
  if (rig.crossCourt && (rolling || rig.lean)) {
    // 回転と同じ時間軸で進む。予約から打球に切り替わっても、残りの移動分だけを補間する。
    const phase = Math.abs(tumble || rig.lean)
    const previous = tumble ? Math.max(start, phase - dt * 1000 / rollMs) : Math.abs(previousLean)
    stanceX = matchFootX(stanceX, (rolling ? targetX : approach.endX) * hand, dt, phase, previous)
  } else if (expertMatch()) {
    stanceX = matchStep(stanceX, (approach?.x ?? targetX) * hand, phase === 'in' ? chaseTime(now, dt) : dt)
  } else {
    const footX = approach && !rig.crossCourt ? T.MathUtils.lerp(approach.x, targetX, 0.32 * pull ** 2)
      : approach?.x ?? targetX
    const nextX = T.MathUtils.damp(stanceX, footX * hand, tumble ? 8 : tracking ? 38 : 10, dt)
    // 通常の対人戦は従来の歩速を維持。ほかは台幅3.2を約1/3秒で走る速さを上限にする。
    const duelWalk = mode === 'duel' && !duel.challenge
    const stepX = (duelWalk ? 4.8 : 9.6) * dt
    stanceX = !duelWalk && (tumble || rig.lean)
      ? nextX
      : T.MathUtils.clamp(nextX, stanceX - stepX, stanceX + stepX)
  }
  const restX = T.MathUtils.lerp(stanceX + T.MathUtils.lerp(0.47, -0.5, backhand),
    Math.max(1.06 - head.x, 1.02 - 0.06 * backhand), setup)
  const handX = T.MathUtils.lerp(restX + pull * (0.12 - 0.24 * backhand), strikeGripX, reach)
  const forehand = stance ? rig.swingDirection * hand < 0 : strikeFace === 'front'
  // 横振りの空振りは前上方へ抜き、見送る球の通り道を横切らない。
  const sweep = (rig.swingDirection ?? 1) * hand * (returning ? (forehand ? 0.33 : 0.4) : (forehand ? 0.07 : 0.04))
  player.position.x = handX + sweep * stroke * (1 - Math.abs(swingBrush))
  if (local && localSwing && !pendingShot) {
    const weight = 1 - T.MathUtils.smoothstep(performance.now() - localSwing.at, 0, 200)
    player.position.x -= localSwing.direction * hand * weight * 0.12
  }
  if (tossAge !== undefined) highBall = prepareHighBall(toss.height(toss.reach), toss.reach - tossAge)
  const windupHeight = tumble ? start / rollContact * (1 - T.MathUtils.smoothstep(progress, 0, 0.3)) : pull
  const readyY = T.MathUtils.lerp(1.22 + 0.06 * ready, 1.34, setup) + Math.max(highBall, windupHeight * 0.52)
  player.position.y = T.MathUtils.lerp(readyY, swingCenter.y - head.y, reach) +
    stroke * (0.2 + swingBrush * (swingBrush < 0 ? 0.66 : 0.5))
  // 実際の打球面が上を向くほど下がる。打点では従来どおり球の位置を優先。
  const opening = normal.copy(localZ).applyQuaternion(pose).applyQuaternion(inversePitch).y *
    (stance === 'front' ? -1 : 1)
  const step = stance && tossAge === undefined
    ? 0.64 * T.MathUtils.smoothstep(opening, 0.06, 0.65) - 0.1 * T.MathUtils.smoothstep(-opening, 0.06, 0.55)
    : 0
  rig.stanceZ = T.MathUtils.damp(rig.stanceZ, step - advance, 9, dt)
  player.position.z =
    T.MathUtils.lerp(2.95 + rig.stanceZ + 0.095 * setup, swingCenter.z - head.z, reach) - stroke * 0.35
  if (preparing || cutting) {
    const weight = preparing ? approachCut : reach
    player.position.set(restX, 1.22 + 0.06 * ready + highBall, 2.95 + rig.stanceZ)
      .lerp(cutGrip.copy(swingCenter).sub(head), weight)
    player.position.x += cutSide * (0.25 * load - 0.09 * finish)
    player.position.y += 0.44 * load - 0.84 * finish
    player.position.z += 0.48 * load - 0.23 * finish
    // 台から離れたカットは、台の縁より手前で膝の高さまで振り抜く。
    if (cutGrip.z > 2.95) player.position.z = Math.max(player.position.z, 2.95)
    player.position.y = Math.max(player.position.y, 0.22, player.visible ? paddleHeight - head.y : 0)
  }
  // 振り抜いて構えに戻る間も柄の下端を台の上に保つ。
  const minY = player.visible ? Math.max(
    gripFloor + gripLength / 2 * Math.abs(head.y / gripHeight),
    1.02 + paddleHeight - head.y,
  ) : 1.02 + handClearance(player.quaternion)
  const aboveTable = 1 - T.MathUtils.smoothstep(player.position.z, 2.8, 2.95)
  player.position.y += aboveTable * Math.max(0, minY - player.position.y)
  rig.stanceX = stanceX
  rig.backhand = backhand
  // 打つ瞬間に決まる打点へ、ラケットを飛ばさず振り抜いて届かせる。球が出る時刻と音は変えない。
  const urge = returning && now - hitAt < 160 ? 1 : pull
  rig.move(player.position, dt, T.MathUtils.lerp(120, 420, urge), T.MathUtils.lerp(24, 95, urge))
  rig.turn(player.quaternion, dt, T.MathUtils.lerp(500, 1600, urge), T.MathUtils.lerp(26, 95, urge))
  const stretching = (mode === 'duel' || soloChallenge) && incomingPoint && tossAge === undefined && !preparing && !mayRoll &&
    (mode === 'duel' ? duel.path : cpuPath)?.smashAt === undefined
    ? reachDirection(mode === 'duel' ? duel.receiverX : receiverX, incomingPoint.x) * pull
    : stretchPose(rig.stretch, now - hitAt)
  rig.shownStretch = T.MathUtils.damp(rig.shownStretch, stretching, 25, dt)
  // アピール中もトス・打球・飛び込みの姿勢を優先する。
  const { appeal } = rig
  rig.showing = rig.hurry = false
  if (appeal && !(now >= appeal.start + appeal.duration)) {
    const live = mode === 'duel' ? duel.phase === 'flight' : !['idle', 'toss', 'point'].includes(phase)
    // 一人称では、球が来たら自分で選んだアピールも切り上げ、目の位置へ戻って構える。
    const incoming = firstPerson && (mode === 'duel' ? live && players[duel.source] !== rig : phase === 'in')
    const playingShot = (appeal.auto && live) || incoming || tossAge > 0 || pendingShot || incomingPoint || progress < 1 || tumble || rig.lean || (local && localSwing)
    if (appeal.kind !== 'flip') {
      appeal.start ??= now + 140
      appeal.weight = T.MathUtils.damp(appeal.weight, playingShot ? 0 : 1, 28, dt)
      // 一度プレーに戻ったら、途中から踊り直さない。
      if (appeal.auto && playingShot && appeal.weight < 0.02) rig.appeal = undefined
    }
    rig.showing = !playingShot
    rig.hurry = !!playingShot
  } else rig.hurry = mode === 'duel' ? duel.phase === 'flight' : phase === 'in'
  body.update(now, dt, ball, tossAge, backhand, stroke, stanceX, preparing ? player.position.x : handX,
    preparing ? approachCut : reach, tumble || rig.lean, cutSide * load, cutSide * finish,
    rig.shownStretch * hand, appeal)
}
function updateBallMarkers(chance, smash) {
  ball.material.color.setHex(smash ? 0xffab36 : ballColor)
  ball.material.emissive.setHex(smash ? 0xff4506 : ballGlow)
  pulse.visible = false
  cue.geometry = normalRing
  cue.material.opacity = 0.9
  cue.scale.setScalar(chance ? 1.25 : 1)
  shadow.visible = ball.material.visible && ball.visible && Math.abs(ball.position.x) <= 1.6 && Math.abs(ball.position.z) <= 2.5
  shadow.position.x = ball.position.x
  shadow.position.z = ball.position.z
}
function drawDuel(now, dt) {
  if (guest) {
    // 受信した球筋の上だけで先読みする。判定は受信イベントでのみ進む。
    const elapsed = hostReceived === undefined ? 0 : Math.max(0, now - hostReceived)
    // 通信間隔が揺れても軌跡のサンプル時刻を逆転させない。
    guestClock = Math.max(guestClock, hostTime + room.delay + Math.min(50, elapsed))
    now = guestClock
  } else if (bothReady()) {
    room?.send(undefined, now)
    duel.advance(now)
  }
  if (drawFinale(now)) return chaos.clear()
  const { source, phase, bounced, path, pending } = duel
  const age = phase === 'idle' ? 0 : phase === 'toss' ? toss.time((now - duel.since) / 1000, true) : undefined
  ball.position.copy(duel.position(0))
  let receiver
  if (guest && phase === 'flight') {
    const t = (now - duel.since) / 1000
    const { x, y, z } = path.at(t)
    receiver = { x: -x, y, z: -z }
    ball.position.set(source ? -x : x, y, source ? -z : z)
  } else if (guest && phase === 'toss') ball.position.y = toss.height(Math.min(age, toss.end))
  const smash = phase === 'flight' && path.isSmash
  const chance = duel.smashCue(now, receiver)
  const preview = !pending && duel.smashPreview(now)
  trackBall(now, dt, phase, age, smash, chance)
  for (const [slot, rig] of players.entries()) {
    const mine = slot === source
    const receiving = !mine && phase === 'flight'
    const tracking = receiving && bounced
    let targetX = 0
    if (receiving) targetX = duel.stance(tracking ? (receiver ?? duel.position(slot)).x : -path.at(path.impact).x, now)
    if (mine && path) targetX = path.at(0).x
    if (phase === 'point' && rig.missX !== undefined) targetX = rig.missX
    const pull = pending?.slot === slot ? T.MathUtils.smoothstep(now, pending.motionStart, pending.contact) : 0
    const queued = pending?.slot === slot ? pending : undefined
    const contactAge = queued ? (queued.contact - duel.since) / 1000 : path?.receiveAt
    const contact = receiving ? path.at(contactAge) : undefined
    const highBall = receiving ? prepareHighBall(contact.y, contactAge - (now - duel.since) / 1000) : 0
    const approach = receiving ? approachEdge(duel.receiverX, -contact.x, (now - duel.since) / 1000, queued) : undefined
    drawHuman(rig, now, dt, {
      incomingPoint: queued && !approach && contact && predictedPoint.set(-contact.x, contact.y, -contact.z),
      incomingRotation: queued?.shot.rotation,
      returning: mine && !!path, service: path?.first !== undefined, targetX, highBall, tracking, pull,
      pendingShot: queued?.shot, approach, tossAge: mine ? age : undefined,
      advance: receiving ? stepIn((now - duel.since) / 1000, path.impact, -path.at((now - duel.since) / 1000).z) : 0,
    })
  }
  if (!duel.challenge) footage.record(now, ball.position)
  // 同じ球と2人を両側から見る。背景の壁と照明は両画面で揃える。
  const half = Math.floor(innerWidth / 2), beat = beatZoom(now)
  for (let slot = 0; slot < 2; slot++) {
    if (room && slot !== Number(guest)) continue
    const width = room ? innerWidth : slot ? innerWidth - half : half
    const x = room ? 0 : slot * half
    renderer.setViewport(x, 0, width, innerHeight)
    renderer.setScissor(x, 0, width, innerHeight)
    court.rotation.y = slot * Math.PI
    drawCrowd(now, (now - cheerAt) / 1000, ovation, undefined, firstPerson)
    cue.visible = !pending && (source === slot
      ? age >= toss.start
      : phase === 'flight' && path.result === 'イン' && (!trial || trial.guided) && (chance ||
        !preview && returnCue(now, duel.since, path.impact, path.receiveAt, path, duel.challenge)))
    frameCourt(slot ? -1 : 1, dt, age, source === slot, { chasing: phase === 'flight' && source !== slot, over: phase === 'point' }, beat)
  }
}

menu()
if (remoteMatch && location.hash.startsWith('#match=')) {
  const fragment = location.hash.slice(1)
  history.replaceState(null, '', location.pathname)
  startRemote(fragment)
}
renderer.setAnimationLoop(frame)
