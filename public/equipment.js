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

// 取付位置と当たり判定を固定し、見た目だけを切り替える。
function accessory(kind) {
  const group = new T.Group()
  function oval(x, y, z, w, h, depth, color) {
    const part = piece(group, new T.SphereGeometry(1, 24, 16), color)
    part.position.set(x, y, z)
    part.scale.set(w, h, depth)
    return part
  }
  if (kind === 'pan') {
    piece(group, handle, 0x212b36)
    const rim = piece(group, new T.CylinderGeometry(0.325, 0.29, 0.105, 48), 0xc5d3de)
    rim.rotation.x = Math.PI / 2
    for (const side of [-1, 1]) {
      const disc = piece(group, new T.CircleGeometry(side > 0 ? 0.30 : 0.26, 48),
        side > 0 ? 0x252935 : 0x953623, side * 0.054)
      if (side < 0) disc.rotation.y = Math.PI
    }
    for (const x of [-0.045, 0.045]) oval(x, -0.24, 0.056, 0.016, 0.016, 0.01, 0xdddddd)
  } else if (kind === 'slipper') {
    oval(0, -0.105, 0, 0.235, 0.53, 0.052, 0xffe0aa)
    oval(0, -0.105, -0.03, 0.237, 0.535, 0.04, 0xef6635)
    oval(0, 0.13, 0.05, 0.245, 0.29, 0.137, 0xff782d)
    oval(0, -0.055, 0.105, 0.205, 0.085, 0.082, 0xffe7bc)
    oval(0, -0.073, 0.11, 0.18, 0.066, 0.08, 0x872e29)
  } else {
    const skin = 0xffb275
    oval(0, -0.335, 0, 0.107, 0.205, 0.075, skin)
    oval(0, -0.08, 0, 0.205, 0.246, 0.089, skin)
    oval(-0.212, -0.055, 0.025, 0.065, 0.172, 0.058, skin).rotation.z = 0.72
    for (const [i, length] of [0.17, 0.20, 0.18, 0.14].entries()) {
      const finger = oval((i - 1.5) * 0.103, length, 0, 0.052, length, 0.049, skin)
      finger.rotation.z = (1.5 - i) * 0.105
    }
  }
  return group
}

export function selectPaddle(pivot, kind) {
  const mount = pivot.children[0]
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
