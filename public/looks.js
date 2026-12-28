import * as T from './three.module.js'
import { costume } from './models.js'
import { shaped } from './skeleton.js'

// 体ごとの寸法。form は体型(skeleton.js の shaped)、face は画面になっている顔の明るさと、絵を映す高さ・幅・縦の長さ。
const builds = {
  ace: { form: shaped({ size: 0.95, shoulder: [0.206, 0.035], hip: [0.110, -0.516], arm: 0.47, leg: 0.575, head: [0, 0.327, 0.064], skull: 0.20 }) },
  panda: { form: shaped({ size: 0.90, apart: 0.17, shoulder: [0.190, 0.015], hip: [0.128, -0.440], arm: 0.33, leg: 0.25, head: [0, 0.325, 0.060], skull: 0.32, loft: 0.27, girth: [0.36, 0.36] }) },
  comet: { form: shaped({ size: 0.95, shoulder: [0.252, 0.010], hip: [0.150, -0.450], arm: 0.4, leg: 0.39, head: [0, 0.327, 0.064], skull: 0.24, girth: [0.27, 0.22], loft: 0.22 }) },
  neon: { form: shaped({ size: 0.82, shoulder: [0.160, 0.035], hip: [0.104, -0.516], arm: 0.42, leg: 0.50, head: [0, 0.368, 0.050], skull: 0.26, loft: 0.12 }), face: { light: 2.4, at: [0.022, 0.387, 0.193] } },
  kitsune: { form: shaped({ size: 0.90, shoulder: [0.158, 0.030], hip: [0.104, -0.500], arm: 0.43, leg: 0.5, head: [0, 0.306, 0.056], skull: 0.21, loft: 0.08 }) },
  clock: { form: shaped({ size: 0.98, shoulder: [0.176, 0.050], hip: [0.094, -0.500], arm: 0.525, leg: 0.635, head: [0, 0.362, 0.060], skull: 0.23 }), face: { light: 1.5, at: [0.022, 0.330, 0.330] } },
  magma: { form: shaped({ size: 1.08, shoulder: [0.335, 0.020], hip: [0.168, -0.500], arm: 0.53, leg: 0.43, head: [0, 0.245, 0.185], girth: [0.40, 0.30] }) },
  jinrai: { form: shaped({ size: 1.06, shoulder: [0.272, 0.030], hip: [0.156, -0.480], arm: 0.48, leg: 0.445, head: [0, 0.342, 0.070], skull: 0.24, girth: [0.31, 0.27], loft: 0.12 }) },
  hyoka: { form: shaped({ size: 1.04, shoulder: [0.190, 0.050], hip: [0.106, -0.525], arm: 0.5, leg: 0.635, head: [0, 0.344, 0.060], skull: 0.20 }) },
  ryuga: { form: shaped({ size: 1.08, shoulder: [0.282, 0.030], hip: [0.130, -0.470], arm: 0.54, leg: 0.475, head: [0, 0.349, 0.100], skull: 0.24 }) },
}

function screen(paint, w = 768, h = 384) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, w, h)
  paint(c, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
// ゴーグルの内側に並ぶ発光素子。感情を記号で映す。
function goggles(mood) {
  return screen((c, w, h) => {
    const shade = c.createLinearGradient(0, 0, w, 0)
    shade.addColorStop(0, '#ff2f9e')
    shade.addColorStop(0.5, '#b45cff')
    shade.addColorStop(1, '#19d9f0')
    c.strokeStyle = shade
    c.lineWidth = 34
    c.lineCap = c.lineJoin = 'round'
    for (const side of [-1, 1]) {
      c.save()
      c.translate(w / 2 + side * 172, h / 2)
      c.scale(side, 1)
      c.beginPath()
      if (mood === 'happy') {
        c.moveTo(-62, 44)
        c.lineTo(0, -48)
        c.lineTo(62, 44)
      } else if (mood === 'sad') {
        c.moveTo(-54, -48)
        c.lineTo(54, 48)
        c.moveTo(54, -48)
        c.lineTo(-54, 48)
      } else if (mood === 'tired') {
        c.moveTo(-66, 0)
        c.lineTo(66, 22)
      } else {
        // つり目の中に、縦長の瞳を抜く。
        c.moveTo(-74, 34)
        c.quadraticCurveTo(-28, -58, 80, -58)
        c.quadraticCurveTo(74, 52, -10, 56)
        c.quadraticCurveTo(-52, 56, -74, 34)
        c.closePath()
        c.lineWidth = 12
        c.fillStyle = shade
        c.fill()
        c.stroke()
        c.fillStyle = '#000'
        c.beginPath()
        c.ellipse(8, 0, 15, 44, 0.12, 0, 7)
        c.fill()
        c.beginPath()
      }
      c.stroke()
      c.restore()
    }
    c.fillStyle = '#000000b8'
    for (let x = 0; x < w; x += 12) c.fillRect(x, 0, 4, h)
    for (let y = 0; y < h; y += 12) c.fillRect(0, y, w, 4)
  })
}
// 文字盤。針の形で機嫌を表す。喜ぶと10時10分、落ち込むと8時20分。
function dial(mood) {
  return screen((c, w) => {
    const r = w / 2
    c.translate(r, r)
    const face = c.createRadialGradient(0, 0, 0, 0, 0, r)
    face.addColorStop(0, '#d9b778')
    face.addColorStop(0.72, '#a87a3a')
    face.addColorStop(1, '#4a2c0e')
    c.fillStyle = face
    c.beginPath()
    c.arc(0, 0, r, 0, 7)
    c.fill()
    c.strokeStyle = c.fillStyle = '#160b04'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `700 ${r * 0.21}px Georgia, 'Times New Roman', serif`
    ;['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((text, i) => {
      c.save()
      c.rotate(i * Math.PI / 6)
      c.fillText(text, 0, -r * 0.70)
      c.restore()
    })
    for (let i = 0; i < 60; i++) {
      c.save()
      c.rotate(i * Math.PI / 30)
      c.fillRect(-r * 0.006, -r * 0.90, r * (i % 5 ? 0.012 : 0.026), r * 0.055)
      c.restore()
    }
    c.lineWidth = r * 0.012
    for (const q of [0.55, 0.86]) {
      c.beginPath()
      c.arc(0, 0, r * q, 0, 7)
      c.stroke()
    }
    const [hour, minute] = { ready: [11.5, 3], happy: [10.15, 1.85], sad: [8.3, 4.0], tired: [6.4, 5.4] }[mood]
    for (const [at, long, wide] of [[hour, 0.46, 0.085], [minute, 0.66, 0.055]]) {
      c.save()
      c.rotate(at * Math.PI / 6)
      c.beginPath()
      c.moveTo(0, -r * long)
      c.quadraticCurveTo(r * wide, -r * long * 0.62, r * 0.022, -r * long * 0.42)
      c.lineTo(r * 0.03, r * 0.12)
      c.lineTo(-r * 0.03, r * 0.12)
      c.lineTo(-r * 0.022, -r * long * 0.42)
      c.quadraticCurveTo(-r * wide, -r * long * 0.62, 0, -r * long)
      c.fill()
      c.restore()
    }
    c.beginPath()
    c.arc(0, 0, r * 0.06, 0, 7)
    c.fill()
  }, 768, 768)
}

function project(geometry, [middle, width, height]) {
  if (geometry.userData.faced) return
  geometry.userData.faced = true
  const { position } = geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = 0.5 + position.getX(i) / width
    uv[2 * i + 1] = 0.5 + (position.getY(i) - middle) / height
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
}

const closet = new Map()
/** 着せ替えに使う一式を読み込む。robot なら undefined（標準の体）を返す。 */
export function outfit(id) {
  if (!builds[id]) return Promise.resolve()
  if (!closet.has(id)) {
    const loading = dress(id)
    closet.set(id, loading)
    loading.catch(() => closet.delete(id))
  }
  return closet.get(id)
}
async function dress(id) {
  const look = builds[id]
  const { shapes, chains, maps } = await costume(id)
  const visor = shapes.visor
  if (!visor) return { id, look, shapes, chains, maps }
  const paint = id === 'clock' ? dial : goggles
  for (const geometry of [visor, shapes['visor.lite']]) project(geometry, look.face.at)
  return { id, look, shapes, chains, maps, faces: Object.fromEntries(['ready', 'happy', 'sad', 'tired'].map(mood => [mood, paint(mood)])) }
}
