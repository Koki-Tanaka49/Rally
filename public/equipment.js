import * as T from './three.module.js'
import { plate } from './model.js'
import { paddleRadius } from './physics.js'

export const gripLength = 0.5
export const gripHeight = 0.46
export const paddleHeight = 0.37
export const rubberOffset = 0.035
export const rubberDepth = 0.047

// 柄へ絞り込むブレード。表は−Z。判定寸法と厚みは保ち、描画する面だけ縦横を縮める。
function blade(inset, thickness, red) {
  const edge = 0.004
  const w = paddleRadius - edge - inset, h = paddleHeight - edge - inset
  const outline = new T.Shape()
  outline.moveTo(0, h)
  outline.bezierCurveTo(0.65 * w, h, w, 0.6 * h, w, 0.08 * h)
  outline.bezierCurveTo(w, -0.53 * h, 0.62 * w, -0.75 * h, 0.25 * w, -h)
  outline.lineTo(-0.25 * w, -h)
  outline.bezierCurveTo(-0.62 * w, -0.75 * h, -w, -0.53 * h, -w, 0.08 * h)
  outline.bezierCurveTo(-w, 0.6 * h, -0.65 * w, h, 0, h)
  const depth = thickness - edge * 2
  const geometry = new T.ExtrudeGeometry(outline, {
    depth, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 16,
  }).translate(0, 0, -depth / 2)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 + (red ? -1 : 1) * position.getX(i) / (2 * paddleRadius), 0.5 + position.getY(i) / (2 * paddleHeight))
  return geometry.scale(0.9, 0.9, 1)
}
const core = blade(0, rubberOffset * 2)
const ply = blade(-0.0004, 0.012)
const fore = blade(0.006, rubberDepth, true), back = blade(0.006, rubberDepth, false)
// 両面のラバーは全選手で共有。縁の細いラインと刻印は打球面の向きと一緒に回る。
function rubberMap(red) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  const sheen = c.createLinearGradient(0, 0, 0, 512)
  sheen.addColorStop(0, red ? '#e5242d' : '#343f47')
  sheen.addColorStop(0.52, red ? '#d2161f' : '#212a32')
  sheen.addColorStop(1, red ? '#bb0d18' : '#15191e')
  c.fillStyle = sheen
  c.fillRect(0, 0, 512, 512)
  // 粒の模様の上に、打球で擦れた薄い跡を重ねる。
  c.fillStyle = '#ffffff1c'
  for (let y = 0; y < 512; y += 6)
    for (let x = y % 12 / 2; x < 512; x += 6) c.fillRect(x, y, 2, 2)
  for (let i = 0; i < 80; i++) {
    c.strokeStyle = i % 2 ? '#ffffff0a' : '#04091312'
    c.beginPath()
    c.arc(128 + Math.random() * 256, 98 + Math.random() * 262, 5 + Math.random() * 36, i, i + 1.2)
    c.stroke()
  }
  c.strokeStyle = '#ffffff55'
  c.lineWidth = 3
  c.beginPath()
  c.moveTo(78, 388)
  c.bezierCurveTo(-44, 260, 18, 22, 256, 22)
  c.bezierCurveTo(494, 22, 556, 260, 434, 388)
  c.stroke()
  c.translate(256, 256)
  c.transform(1, 0, -0.2, 1, 0, 0)
  c.fillStyle = '#ffffffcd'
  c.font = '900 37px Arial'
  c.fillText('RALLY', -31, 178)
  for (let i = 0; i < 3; i++) c.fillRect(-73 + i * 13, 152, 8, 26)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
const redRubber = rubberMap(true), blackRubber = rubberMap(false)
function piece(parent, geometry, color, z = 0) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.66 }))
  obj.castShadow = true
  obj.position.z = z
  parent.add(obj)
  return obj
}
const handle = plate([
  [-0.054, -0.69], [-0.04, -0.47], [-0.059, -0.313], [0, -0.29],
  [0.059, -0.313], [0.04, -0.47], [0.054, -0.69], [0.046, -0.70], [-0.046, -0.70],
], 0.10, 0.008)
const inlay = plate([[-0.023, -0.69], [-0.008, -0.39], [0.012, -0.36], [0.024, -0.69]], 0.105, 0.002)
const endCap = new T.BoxGeometry(0.123, 0.019, 0.104)

// つま先は半楕円。かかと側を細く絞り、底と中敷きの輪郭を揃える。
function slipper(group) {
  const outline = new T.Shape()
  outline.moveTo(-0.23, 0.1)
  outline.absellipse(0, 0.1, 0.23, 0.25, Math.PI, 0, true)
  outline.bezierCurveTo(0.23, -0.12, 0.15, -0.27, 0.15, -0.46)
  outline.bezierCurveTo(0.15, -0.66, -0.15, -0.66, -0.15, -0.46)
  outline.bezierCurveTo(-0.15, -0.27, -0.23, -0.12, -0.23, 0.1)
  const sole = new T.ExtrudeGeometry(outline, {
    depth: 0.032, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 4,
  })
  piece(group, sole, 0x241e2c, -0.062)
  piece(group, sole, 0x95172d, -0.022).scale.set(0.99, 0.99, 1)

  // 甲の後端は開いたままにし、アーチに沿って縁取りを縫い付ける。
  const segments = 40
  const cover = new T.SphereGeometry(1, segments, 32, 0, Math.PI, 0, Math.PI / 2)
  const v = cover.attributes.position
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i), z = v.getZ(i)
    const back = (1 - y) ** 3
    v.setXYZ(i, x * (0.226 - 0.03 * back), 0.1 + 0.25 * y - back * (0.238 - 0.045 * z), 0.012 + 0.19 * z)
  }
  cover.computeVertexNormals()
  const upper = piece(group, cover, 0xffffff).material
  upper.side = T.DoubleSide
  upper.roughness = 0.39
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const tint = ctx.createLinearGradient(0, 0, 0, 256)
  tint.addColorStop(0, '#f12a40')
  tint.addColorStop(0.8, '#ce102b')
  tint.addColorStop(1, '#91172a')
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#ffcb8f'
  for (let x = 5; x < 512; x += 14) ctx.fillRect(x, 234, 8, 3)
  ctx.translate(256, 192)
  ctx.transform(1, 0, -0.22, 1, 0, 0)
  ctx.fillStyle = '#fff0d4'
  ctx.font = '900 30px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('RALLY', 0, 0)
  upper.map = new T.CanvasTexture(canvas)
  upper.map.colorSpace = T.SRGBColorSpace

  const edge = []
  for (let i = v.count - segments - 1; i < v.count; i++) edge.push(new T.Vector3().fromBufferAttribute(v, i))
  piece(group, new T.TubeGeometry(new T.CatmullRomCurve3(edge), 48, 0.014, 8), 0x851729)

  // 裏返して打つときにも靴底が分かるよう、かかとと前足部に滑り止めを付ける。
  for (const y of [-0.51, -0.45, -0.39, -0.08, -0.02, 0.04, 0.1, 0.16, 0.22]) {
    const tread = piece(group, new T.BoxGeometry(y < -0.3 ? 0.195 : 0.31, 0.021, 0.008), 0x433544, -0.078)
    tread.position.y = y
  }
}

function accessory(kind) {
  const group = new T.Group()
  if (kind === 'pan') {
    piece(group, handle, 0x212b36)
    const rim = piece(group, new T.CylinderGeometry(0.325, 0.29, 0.105, 48), 0xc5d3de)
    rim.rotation.x = Math.PI / 2
    for (const side of [-1, 1]) {
      const disc = piece(group, new T.CircleGeometry(side > 0 ? 0.30 : 0.26, 48),
        side > 0 ? 0x252935 : 0x953623, side * 0.054)
      if (side < 0) disc.rotation.y = Math.PI
    }
    for (const x of [-0.045, 0.045]) {
      const rivet = piece(group, new T.SphereGeometry(0.016, 24, 16), 0xdddddd, 0.056)
      rivet.position.x = x
      rivet.position.y = -0.24
      rivet.scale.z = 0.625
    }
  } else slipper(group)
  return group
}

export function selectPaddle(pivot, kind) {
  const mount = pivot.children[0]
  // 素手では手首の位置がそのまま打点の中心になる。
  pivot.visible = kind !== 'hand'
  mount.position.y = pivot.visible ? gripHeight : 0
  if (!pivot.visible) return
  if (kind && !mount.getObjectByName(kind)) {
    const model = accessory(kind)
    model.name = kind
    mount.add(model)
  }
  for (const part of mount.children) part.visible = part.name === kind
}

export function paddle(z) {
  const pivot = new T.Group()
  const group = new T.Group()
  pivot.add(group)
  pivot.position.set(0, 1.55, z)
  if (z > 0) group.position.y = gripHeight
  piece(group, handle, 0x5b3824)
  piece(group, inlay, 0xd39a60)
  piece(group, endCap, 0x4f6679).position.y = -0.699
  piece(group, core, 0xffcf91).material.roughness = 0.81
  piece(group, ply, 0x6b3621)
  for (const side of [-1, 1]) {
    const rubber = piece(group, side < 0 ? fore : back, 0xffffff, side * (rubberOffset + rubberDepth / 2))
    rubber.material.map = side < 0 ? redRubber : blackRubber
    rubber.material.roughness = 0.57
  }
  return pivot
}

// 両端のV字架台を中央の桁でつなぐ。天板上面とネット上端は従来の競技寸法。
export function tableFrame(scene) {
  const support = plate([[-1.48, 0.86], [-0.86, 0.45], [-0.84, 0.39], [-0.87, 0.33], [-1.18, 0.11], [-0.88, 0.11],
    [-0.43, 0.32], [-0.41, 0.39], [-0.44, 0.46], [-1.05, 0.86]], 0.19, 0.018)
  const trim = plate([[-1.39, 0.82], [-0.737, 0.404], [-0.635, 0.404], [-1.25, 0.82]], 0.016, 0.004)
  const foot = plate([[-1.37, 0.016], [-1.31, 0.118], [-0.71, 0.118], [-0.63, 0.016]], 0.37, 0.012)
  const pivot = new T.CylinderGeometry(0.093, 0.093, 0.228, 24).rotateX(Math.PI / 2)
  const strut = new T.BoxGeometry(0.135, 0.145, 3.72)
  const tower = plate([[1.63, 0.875], [1.63, 1.059], [1.695, 1.13], [1.7, 1.38],
    [1.755, 1.38], [1.78, 0.96], [1.72, 0.875]], 0.107, 0.008)
  const clamp = new T.BoxGeometry(0.18, 0.038, 0.168)
  const bolt = new T.CylinderGeometry(0.029, 0.029, 0.14, 8).rotateX(Math.PI / 2)
  for (const side of [-1, 1]) {
    const half = new T.Group()
    half.scale.x = side
    scene.add(half)
    piece(half, tower, 0x133356)
    piece(half, clamp, 0x849aaf).position.set(1.62, 0.956, 0)
    piece(half, bolt, 0xc2e5ed).position.set(1.719, 1.039, 0)
    piece(half, strut, 0x091321).position.set(-0.59, 0.39, 0)
    for (const end of [-1, 1]) {
      const z = end * 1.85
      piece(half, support, 0x143057, z)
      piece(half, trim, 0x9facbb, z + end * 0.10).material.metalness = 0.7
      piece(half, foot, 0x111b2c, z)
      const hub = piece(half, pivot, 0xb0baca, z)
      hub.material.metalness = 0.78
      hub.material.roughness = 0.31
      hub.position.set(-0.59, 0.41, z)
    }
  }
}
