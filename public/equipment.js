import * as T from './three.module.js'
import { coat, rubber, shape, timber } from './models.js'
import { paintName } from './name.js'
import { paddleRadius } from './physics.js'

export const gripLength = 0.5
export const gripHeight = 0.46
export const paddleHeight = 0.37
export const rubberOffset = 0.035
export const rubberDepth = 0.047

// 隣り合う面の角度が小さい所だけ法線をならし、側面を角のない丸みに見せる。角は残す。
function rounded(geometry, limit = Math.cos(0.6)) {
  const { position, normal } = geometry.attributes, faces = new Map(), a = new T.Vector3(), b = new T.Vector3(), sum = new T.Vector3()
  const key = i => [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 1e5)).join()
  const flat = Array.from({ length: position.count }, (_, i) => a.fromBufferAttribute(normal, i).clone())
  for (let i = 0; i < position.count; i++) faces.set(key(i), [...faces.get(key(i)) ?? [], flat[i]])
  for (let i = 0; i < position.count; i++) {
    sum.set(0, 0, 0)
    for (const n of faces.get(key(i))) if (n.dot(flat[i]) > limit) sum.add(n)
    b.copy(sum).normalize()
    normal.setXYZ(i, b.x, b.y, b.z)
  }
  return geometry
}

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
    depth, bevelThickness: edge, bevelSize: edge, bevelSegments: 4, curveSegments: 56,
  }).translate(0, 0, -depth / 2)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 + (red ? -1 : 1) * position.getX(i) / (2 * paddleRadius), 0.5 + position.getY(i) / (2 * paddleHeight))
  return rounded(geometry.scale(0.9, 0.9, 1))
}
const core = blade(0, rubberOffset * 2)
const fore = blade(0.006, rubberDepth, true), back = blade(0.006, rubberDepth, false)
// 両面のラバーは全選手で共有。縁の細いラインと刻印は打球面の向きと一緒に回る。
function rubberMap(red) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  c.fillStyle = red ? '#8f0d15' : '#1c1e22'
  c.fillRect(0, 0, 1024, 1024)
  // シートの裏のツブが透ける淡い格子に、打球で擦れた跡と拭きむらを重ねる。
  c.fillStyle = red ? '#5c000830' : '#00000050'
  for (let y = 0; y < 1024; y += 9)
    for (let x = y % 18 / 2; x < 1024; x += 9) {
      c.beginPath()
      c.arc(x, y, 2.3, 0, 7)
      c.fill()
    }
  for (let i = 0; i < 130; i++) {
    c.strokeStyle = i % 3 ? '#ffffff09' : '#00000018'
    c.lineWidth = 1 + Math.random() * 5
    c.beginPath()
    c.arc(256 + Math.random() * 512, 196 + Math.random() * 524, 12 + Math.random() * 90, i, i + 0.4 + Math.random())
    c.stroke()
  }
  c.translate(512, 512)
  c.strokeStyle = '#ffffff70'
  c.lineWidth = 2
  c.strokeRect(-150, 292, 300, 74)
  c.transform(1, 0, -0.2, 1, 0, 0)
  c.fillStyle = '#ffffffd0'
  paintName(c, '900', 56, -38, 348, 240)
  for (let i = 0; i < 3; i++) c.fillRect(-62 + i * 18 - 40, 306, 11, 42)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
const redRubber = rubber(rubberMap(true), 0xd9a03c), blackRubber = rubber(rubberMap(false), 0x3a6fb0)
const wood = timber()
const fittings = coat(0x8a919c)
function piece(parent, geometry, color, z = 0, finish) {
  const obj = new T.Mesh(geometry, color.isMaterial ? color : new T.MeshPhysicalMaterial({ color, roughness: 0.6, ...finish }))
  obj.castShadow = obj.receiveShadow = true
  obj.position.z = z
  parent.add(obj)
  return obj
}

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
  ctx.textAlign = 'center'
  paintName(ctx, '900', 30, 0, 0, 180)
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
    piece(group, shape('handle'), 0x16181c, 0, { roughness: 0.55 })
    const rim = piece(group, new T.CylinderGeometry(0.325, 0.29, 0.105, 96), 0xb9bdc2, 0, { metalness: 1, roughness: 0.24 })
    rim.rotation.x = Math.PI / 2
    for (const side of [-1, 1]) {
      const disc = piece(group, new T.CircleGeometry(side > 0 ? 0.30 : 0.26, 96),
        side > 0 ? 0x111214 : 0x8d3a24, side * 0.054, side > 0 ? { roughness: 0.42 } : { metalness: 1, roughness: 0.3 })
      if (side < 0) disc.rotation.y = Math.PI
    }
    for (const x of [-0.045, 0.045]) {
      const rivet = piece(group, new T.SphereGeometry(0.016, 24, 16), 0xdddddd, 0.056, { metalness: 1, roughness: 0.25 })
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
  piece(group, shape('handle'), wood)
  piece(group, shape('lens'), fittings)
  piece(group, core, wood)
  for (const side of [-1, 1])
    piece(group, side < 0 ? fore : back, side < 0 ? redRubber : blackRubber, side * (rubberOffset + rubberDepth / 2))
  return pivot
}

// 一人称では、ラケットの向こうへ回った球が隠れないように透かす。素材は全員で共有しているので、透かす人だけ写しを持つ。
const veiled = new T.MeshBasicMaterial({ transparent: true, colorWrite: false })
export function fadePaddle(pivot, opacity) {
  pivot.children[0].traverse(part => {
    if (!part.isMesh || part.material === veiled) return
    const kept = part.userData
    if (opacity === undefined) {
      if (!kept.solid) return
      part.material = kept.solid
      kept.mask.visible = false
      part.renderOrder = 0
      return
    }
    if (!kept.solid) {
      const solid = kept.solid = part.material
      const clear = kept.clear = solid.clone()
      Object.assign(clear, { transparent: true, onBeforeCompile: solid.onBeforeCompile, customProgramCacheKey: solid.customProgramCacheKey })
      // 先に奥行きだけを描き、内側の層が透けて重ならないようにする。
      kept.mask = new T.Mesh(part.geometry, veiled)
      kept.mask.renderOrder = 10
      kept.mask.raycast = () => {}
    }
    if (!kept.mask.parent) part.add(kept.mask)
    part.material = kept.clear
    part.material.opacity = opacity
    part.renderOrder = 11
    kept.mask.visible = opacity < 1
  })
}

// 架台、ネット支柱、天板の枠。天板上面とネット上端は従来の競技寸法。
export function tableFrame(scene) {
  const finish = coat(0x123a7a)
  return ['tableRim', 'tableLegs', 'tablePosts'].map(name => piece(scene, shape(name), finish))
}
