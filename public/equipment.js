import * as T from './three.module.js'
import { paddleRadius } from './physics.js'

export const gripLength = 0.5
export const gripHeight = 0.46
export const paddleHeight = 0.37
export const rubberOffset = 0.035
export const rubberDepth = 0.047

// 表はローカルの−Z。試合では打点補正に使う楕円をそのまま描く。
const face = new T.SphereGeometry(1, 48, 32)
const graphite = 0x152031
function piece(parent, geometry, color, z = 0) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.66 }))
  obj.position.z = z
  parent.add(obj)
  return obj
}
const grip = new T.Shape()
grip.moveTo(-0.059, -0.695)
grip.bezierCurveTo(-0.042, -0.52, -0.057, -0.39, -0.059, -0.325)
grip.quadraticCurveTo(0, -0.287, 0.059, -0.325)
grip.bezierCurveTo(0.057, -0.39, 0.042, -0.52, 0.059, -0.695)
grip.quadraticCurveTo(0, -0.709, -0.059, -0.695)
const handle = new T.ExtrudeGeometry(grip, {
  depth: 0.08, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 4, curveSegments: 8,
}).center()
const stripe = new T.BoxGeometry(0.014, 0.373, 0.105)
function addHandle(group) {
  piece(group, handle, 0x142439).position.y = -0.505
  for (const s of [-1, 1])
    piece(group, stripe, 0xba8751).position.set(s * 0.029, -0.505, 0)
}

export function paddle(z) {
  const pivot = new T.Group()
  const group = new T.Group()
  pivot.add(group)
  pivot.position.set(0, 1.55, z)
  if (z > 0) group.position.y = gripHeight
  addHandle(group)
  piece(group, face, 0xffc886).scale.set(paddleRadius, paddleHeight, 0.065)
  for (const side of [-1, 1]) {
    const rubber = piece(group, face, side < 0 ? 0xf12c29 : graphite, side * rubberOffset)
    rubber.scale.set(0.321, 0.36, rubberDepth)
  }
  return pivot
}

// タイトル用の近景。斜めから見える合板とラバー、グリップのラインを描き分ける。
function rubberTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  const shade = ctx.createRadialGradient(320, -120, 50, 460, -70, 1140)
  shade.addColorStop(0, '#ff9d79')
  shade.addColorStop(0.35, '#f42627')
  shade.addColorStop(0.7, '#c60813')
  shade.addColorStop(1, '#500011')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 1024, 1024)
  for (let y = 0; y < 1024; y += 6) {
    for (let x = y % 12 ? 3 : 0; x < 1024; x += 6) {
      ctx.fillStyle = '#34000634'
      ctx.fillRect(x, y, 3, 3)
      ctx.fillStyle = '#ffdfcc40'
      ctx.fillRect(x, y + 3, 3, 1)
    }
  }
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 54px Arial, sans-serif'
  ctx.fillStyle = '#5906107d'
  ctx.fillText('RALLY', 512, 837)
  ctx.fillStyle = '#ff8a8052'
  ctx.fillText('RALLY', 512, 839)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function titleArt() {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 20)
  camera.position.z = 5
  const display = new T.Group(), blade = new T.Group()
  scene.add(display)
  display.add(blade)
  const light = new T.DirectionalLight(0xfff1df, 3.4)
  light.position.set(-2, 4, 3)
  const rim = new T.DirectionalLight(0xb8ecff, 4.8)
  rim.position.set(2, 1, -2)
  scene.add(new T.HemisphereLight(0xfff6fc, 0xd0a585, 1.8), light, rim)
  const disk = new T.CylinderGeometry(1, 1, 1, 112).rotateX(Math.PI / 2)
  function layer(z, thickness, color, radius = paddleRadius) {
    const part = piece(blade, disk, color, z)
    part.scale.set(radius, radius * paddleHeight / paddleRadius, thickness)
    return part
  }
  layer(-0.026, 0.012, 0x121924, 0.325)
  layer(0, 0.014, 0xf3ba7d)
  for (const s of [-1, 1]) {
    layer(s * 0.008, 0.002, 0x754126)
    layer(s * 0.012, 0.006, 0xecaf65)
    layer(s * 0.016, 0.002, 0x653423)
    layer(s * 0.0185, 0.003, 0xfac583)
  }
  layer(0.024, 0.008, 0xf5935f, 0.325)
  const rubber = layer(0.036, 0.016, 0xdb191e, 0.325)
  const top = piece(blade, new T.CircleGeometry(1, 112), 0xffffff, 0.0441)
  top.scale.copy(rubber.scale)
  top.material.map = rubberTexture()
  top.material.roughness = 0.75
  addHandle(blade)
  const badge = piece(blade, disk, 0xe5b577, 0.055)
  badge.scale.set(0.025, 0.025, 0.006)
  badge.position.y = -0.632
  const pin = piece(blade, disk, 0x103142, 0.059)
  pin.scale.set(0.018, 0.018, 0.003)
  pin.position.y = badge.position.y
  blade.position.set(0.075, 0.105, 0)
  blade.rotation.set(-0.29, -0.54, -0.6, 'ZYX')
  const ball = piece(display, face, 0xff9c19, 0.42)
  ball.material.emissive.setHex(0xe05b00)
  ball.material.roughness = 0.55
  ball.scale.setScalar(0.082)
  ball.position.x = -0.324
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    resize(w, h) {
      camera.left = -w / (2 * h)
      camera.right = w / (2 * h)
      camera.updateProjectionMatrix()
      const stacked = w / h < 1
      display.scale.setScalar(stacked ? Math.min(w / h * 0.92, 0.45) : Math.min(w / h * 0.56, 0.86))
      display.position.set(stacked ? 0 : w / h * 0.211, stacked ? 0.241 : 0, 0)
    },
    draw(renderer, now) {
      const t = motion.matches ? 0 : Math.sin(now * 0.0014)
      ball.position.y = 0.278 + t * 0.019
      blade.rotation.y = -0.54 + t * 0.045
      renderer.render(scene, camera)
    },
  }
}
