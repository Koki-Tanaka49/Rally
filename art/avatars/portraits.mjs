// 一覧に並べるアバター、決め動作、球の絵を、ゲームと同じ描画で public/avatars/<名前>.webp に書き出す。
// 球の名前には ball- を付ける。
//   node art/avatars/portraits.mjs [名前…]    （playwright が必要）
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { avatars, balls, emotes } from '../../public/catalog.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = new URL('../../', import.meta.url)
const types = { js: 'text/javascript', webp: 'image/webp' }
const page = `<!doctype html><canvas></canvas><script type="module">
import * as T from '/three.module.js'
import { camera as film } from '/picture.js'
import { surroundings } from '/stage.js'
import { finale } from '/finale.js'
import { outfit } from '/looks.js'
import { trail } from '/trail.js'
const canvas = document.querySelector('canvas'), scene = new T.Scene()
const renderer = new T.WebGLRenderer({ canvas, preserveDrawingBuffer: true })
const lens = film(renderer, scene)
renderer.shadowMap.enabled = true
renderer.toneMappingExposure = 1.35
renderer.setSize(480, 600, false)
scene.add(new T.HemisphereLight(0xdfe9ff, 0x5a2a26, 0.5))
const sun = new T.DirectionalLight(0xfff6ea, 2.6), rim = new T.DirectionalLight(0xa9d2ff, 3)
sun.position.set(-2.4, 7, 6)
rim.position.set(4.6, 5.2, -9)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.012
scene.add(sun, rim)
const group = new T.Group()
scene.add(group)
const show = finale(group, true)
const back = document.createElement('canvas')
back.width = 240
back.height = 300
scene.background = new T.CanvasTexture(back)
scene.background.colorSpace = T.SRGBColorSpace
window.ready = new Promise(done => surroundings(renderer, map => { scene.environment = map; done() }))
function backdrop(rank) {
  const c = back.getContext('2d'), tone = ['#7389a8', '#1f7fd6', '#8a41d8', '#d98a12'][rank]
  const glow = c.createRadialGradient(120, 160, 0, 120, 160, 190)
  glow.addColorStop(0, tone)
  glow.addColorStop(1, '#0a1226')
  c.fillStyle = glow
  c.fillRect(0, 0, 240, 300)
  scene.background.needsUpdate = true
}
function develop(view) {
  view.updateProjectionMatrix()
  view.updateMatrixWorld()
  lens.shoot(view, 480, 600, performance.now())
  const small = document.createElement('canvas')
  small.width = 320
  small.height = 400
  small.getContext('2d').drawImage(canvas, 0, 0, 320, 400)
  return small.toDataURL('image/webp', 0.82)
}
let ball, flair
window.serve = (id, rank) => {
  backdrop(rank)
  group.visible = false
  ball ??= new T.Mesh(new T.SphereGeometry(1, 40, 24), new T.MeshPhysicalMaterial({ color: 0xff8005, emissive: 0x4a1c00, roughness: 0.45 }))
  ball.scale.setScalar(0.107)
  scene.add(ball)
  flair ??= trail(scene, ball)
  flair.wear()
  flair.wear(id)
  // 左上から右下へ、奥から手前に弧を描かせる。
  for (let i = 0, now = 1000 * (rank + 1); i <= 40; i++, now += 12) {
    const t = i / 40
    ball.position.set(-0.85 + 1.13 * t, 0.62 + 0.3 * t - 1.1 * t * t, 0.6 * t)
    flair.step(now, true)
  }
  flair.draw()
  // 標準の球は、尾を付けずに真ん中へ置く。
  if (id === 'none') ball.position.set(0.02, 0.14, 0.3)
  const view = new T.PerspectiveCamera(15, 0.8, 0.1, 80)
  view.position.set(0, 0.25, 5.2)
  view.lookAt(0.03, 0.0, 0)
  return develop(view)
}
const frames = {
  robot: [-0.2, 1.88, 20], ace: [-0.3, 1.72, 21], panda: [-0.14, 1.85, 24], comet: [-0.15, 1.85, 24], neon: [-0.24, 1.82, 22], kitsune: [-0.14, 1.85, 23],
  clock: [0.1, 1.9, 19], magma: [-0.12, 1.5, 22], jinrai: [0.22, 1.42, 20], hyoka: [0, 1.6, 21], ryuga: [-0.12, 1.6, 21],
}
window.shoot = async (id, rank, moving) => {
  backdrop(rank)
  // 決め動作は、いちばん絵になる瞬間を、ロボットで見せる。
  const at = { beckon: 1.3, bow: 1.2, shuffle: 0.95, spin: 1.2, skycatch: 2.2, freeze: 1.25, levitate: 2.8, flash: 1.04, thunder: 1.12, throne: 2.6 }[id]
  const look = { seat: 0, outfit: await outfit(moving ? 'robot' : id), motion: moving ? id : undefined, signature: moving ? undefined : id, open: true }
  let view
  for (let s = moving ? at - 0.3 : 0; s <= (at ?? 1.6); s += 1 / 90) view = show.portrait(look, s, s * 1000, 0.8)
  group.traverse(mesh => { if (mesh.geometry?.type === 'PlaneGeometry' && mesh.position.y === 0.006) mesh.visible = false })
  if (!moving) {
    // 顔を大きく保ちながら、決めポーズの腕とラケットが分かる範囲を切り取る。値は中心の横、縦、画角。
    const [x, y, fov] = frames[id]
    view.position.set(x - 0.5, 1.95, 5.2)
    view.fov = fov
    view.lookAt(x, y, 0)
  } else view.fov = id === 'thunder' ? 26 : 23
  return develop(view)
}
</script>`
const server = createServer(async (req, res) => {
  if (req.url === '/') return res.setHeader('Content-Type', 'text/html').end(page)
  try {
    const file = req.url.startsWith('/three.') ? 'node_modules/three/build' + req.url : 'public' + req.url
    const body = await readFile(new URL(file, root))
    res.setHeader('Content-Type', types[req.url.split('.').at(-1)] ?? 'application/octet-stream').end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(0)
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const tab = await browser.newPage()
tab.on('pageerror', error => console.error(error))
await tab.goto('http://localhost:' + server.address().port)
await tab.waitForFunction(() => window.ready)
await tab.evaluate(() => window.ready)
const want = process.argv.slice(2)
const shots = [
  ...avatars.map(({ id, rank }) => [id, 'shoot', id, rank, false]),
  ...emotes.map(({ id, rank }) => [id, 'shoot', id, rank, true]),
  ...[{ id: 'none', rank: 0 }, ...balls].map(({ id, rank }) => ['ball-' + id, 'serve', id, rank]),
]
for (const [id, take, ...args] of shots) {
  if (want.length && !want.includes(id)) continue
  const url = await tab.evaluate(([take, args]) => window[take](...args), [take, args])
  const data = Buffer.from(url.split(',')[1], 'base64')
  await writeFile(new URL(`public/avatars/${id}.webp`, root), data)
  console.log(id, data.length)
}
await browser.close()
server.close()
