import * as T from './three.module.js'
import { plate } from './model.js'
import { radius, toss } from './physics.js'

export const palmHeight = 0.044
const depth = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: true })
const collar = new T.CylinderGeometry(0.81, 1, 1, 24)
const socket = new T.SphereGeometry(1, 24, 16)
// 下から順に [高さ、半幅、前後の半径、前後の中心、側面の持ち上げ量]。
// 周回の継ぎ目も同じ頂点を使い、ハイライトが途切れないようにする。
function shell(rows) {
  const vertices = [], faces = []
  const n = 32
  for (const [y, w, d, z = 0, rise = 0] of rows) {
    const base = vertices.length / 3
    for (let i = 0; i < n; i++) {
      const angle = i * 2 * Math.PI / n
      const x = Math.sin(angle)
      vertices.push(w * x, y + rise * x * x, z + d * Math.cos(angle))
      if (!base) continue
      const a = base + i, b = base + (i + 1) % n
      faces.push(a - n, b - n, a, a, b - n, b)
    }
  }
  const last = (rows.length - 1) * n
  for (let i = 1; i < n - 1; i++)
    faces.push(0, i + 1, i, last, last + i, last + i + 1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}
const helmet = shell([
  [-0.17, 0.072, 0.08], [-0.155, 0.149, 0.135], [-0.12, 0.2, 0.174],
  [-0.066, 0.223, 0.197], [0.018, 0.228, 0.202], [0.085, 0.214, 0.19],
  [0.142, 0.174, 0.158], [0.18, 0.112, 0.104], [0.194, 0.04, 0.04],
])
// 表情をバイザーの正面に投影する。
const visorShape = socket.clone()
const { position, uv } = visorShape.attributes
for (let i = 0; i < position.count; i++)
  uv.setXY(i, 0.5 + position.getX(i) / 2, 0.5 + position.getY(i) / 2)

function drawFace(happy) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 240
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  c.lineCap = 'round'
  c.lineWidth = 9
  c.strokeStyle = happy ? '#fff8dc' : '#c4f6ff'
  for (const side of [-1, 1]) {
    c.save()
    c.translate(96 + side * 39, 51)
    c.scale(side, 1)
    c.beginPath()
    if (happy) {
      c.moveTo(-16, 3)
      c.quadraticCurveTo(0, -27, 16, 3)
      c.fillStyle = '#ff7992'
      c.fill(new Path2D('M 2 18 a 12 6 0 1 0 24 0 a 12 6 0 1 0 -24 0'))
    } else {
      c.moveTo(-16, -7)
      c.quadraticCurveTo(-8, 7, 16, 7)
      c.fillStyle = '#45caff'
      c.fill(new Path2D('M 12 12 Q 28 31 12 32 Q -4 31 12 12'))
    }
    c.stroke()
    c.restore()
  }
  c.beginPath()
  if (happy) {
    c.moveTo(78, 70)
    c.quadraticCurveTo(96, 98, 114, 70)
  } else {
    c.moveTo(82, 85)
    c.quadraticCurveTo(96, 69, 110, 85)
  }
  c.lineWidth = 7
  c.stroke()
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
const happyFace = drawFace(true), sadFace = drawFace(false)
const torso = shell([
  [-0.535, 0.131, 0.115], [-0.478, 0.22, 0.163, -0.029],
  [-0.395, 0.207, 0.149, -0.026], [-0.326, 0.168, 0.127],
  [-0.24, 0.179, 0.141, 0.014], [-0.14, 0.247, 0.17, 0.01],
  [-0.048, 0.298, 0.186], [0.066, 0.29, 0.158], [0.118, 0.203, 0.121],
  [0.178, 0.109, 0.096, 0.04], [0.246, 0.083, 0.08, 0.059],
])
const mantle = shell([
  [-0.202, 0.199, 0.153, 0.009, 0.115], [-0.152, 0.255, 0.177, 0.009, 0.109],
  [-0.028, 0.329, 0.204, 0.002, 0.033], [0.057, 0.346, 0.188, -0.003],
  [0.096, 0.303, 0.153, 0, -0.012], [0.143, 0.137, 0.114, 0.016],
])
// 各リンクの +Y は肩・腰側。上腕と腿は付け根、前腕とすねは関節の下に厚みを持たせる。
const upperArm = shell([
  [-0.49, 0.62, 0.65], [-0.23, 0.82, 0.86], [0.02, 0.95, 1.04, 0.08],
  [0.31, 0.99, 1.13], [0.44, 0.77, 0.78],
])
const forearm = shell([
  [-0.49, 0.59, 0.69], [-0.31, 0.67, 0.74], [0.13, 1.02, 1.09, -0.08],
  [0.29, 0.98, 1.05, -0.09], [0.44, 0.84, 0.89],
])
const thigh = shell([
  [-0.48, 0.73, 0.79], [-0.29, 0.92, 1.06, 0.14], [0.11, 1.12, 1.32, 0.19],
  [0.33, 1.16, 1.25], [0.47, 0.91, 1.01],
])
const shin = shell([
  [-0.45, 0.54, 0.61], [-0.29, 0.65, 0.75], [0.078, 0.96, 1.21, -0.22],
  [0.22, 1, 1.22, -0.2], [0.38, 0.85, 0.94], [0.43, 0.65, 0.68],
])
const trainer = shell([
  [-0.099, 0.118, 0.196, 0.06], [-0.077, 0.127, 0.234, 0.076],
  [-0.038, 0.128, 0.229, 0.075], [-0.009, 0.122, 0.197, 0.053],
  [0.055, 0.107, 0.123, -0.012], [0.083, 0.087, 0.094, -0.018],
])
// 外装の前後に同じ継ぎ目を投影する。関節や球の透過用マスクは増やさない。
function panelMap(shapes, draw) {
  for (const shape of shapes) {
    shape.computeBoundingBox()
    const { min, max } = shape.boundingBox
    const { position } = shape.attributes
    const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, (position.getX(i) - min.x) / (max.x - min.x), (position.getY(i) - min.y) / (max.y - min.y))
    shape.setAttribute('uv', uv)
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 256, 256)
  c.translate(128, 0)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    c.fillStyle = '#243041'
    c.strokeStyle = '#374453'
    c.lineWidth = 3
    draw(c)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}
const helmetMap = panelMap([helmet], c => {
  c.stroke(new Path2D('M 44 0 L 65 61 L 65 82 Q 65 95 78 99 L 128 108 M 64 67 L 128 76'))
  for (let y = 34; y < 68; y += 10) c.fillRect(4, y, 24, 5)
  c.fillRect(0, 179, 128, 8)
  c.beginPath()
  c.arc(78, 86, 4, 0, 2 * Math.PI)
  c.fill()
})
const mantleMap = panelMap([mantle], c => {
  c.stroke(new Path2D('M 56 0 L 63 56 L 118 141 M 0 216 L 62 190 L 128 62'))
  c.fill(new Path2D('M 68 12 L 81 12 L 128 95 L 128 118 Z'))
  for (let i = 0; i < 3; i++) c.fillRect(4, 38 + i * 10, 26, 5)
})
const linkMap = panelMap([upperArm, thigh], c => {
  c.fillRect(0, 0, 128, 24)
  c.fillRect(0, 199, 128, 6)
  c.fillRect(0, 209, 128, 47)
  c.fill(new Path2D('M 18 17 L 33 17 L 51 118 L 18 188 L 8 188 L 34 118 Z'))
  c.fillStyle = '#9aabba'
  c.fillRect(0, 32, 128, 8)
})
const sleeveMap = panelMap([forearm, shin], c => {
  c.fillRect(0, 0, 128, 24)
  c.fillRect(0, 220, 128, 36)
  c.fillRect(0, 209, 128, 4)
  c.stroke(new Path2D('M 0 40 L 54 48 L 77 128 L 51 209'))
  c.fillStyle = '#9faebb'
  c.fill(new Path2D('M 57 55 L 105 40 L 78 200 L 57 200 L 80 128 Z'))
})
const housing = plate([[-0.95, 0.25], [-0.62, 0.5], [0.62, 0.5], [0.95, 0.25],
  [0.83, -0.24], [0.53, -0.5], [-0.53, -0.5], [-0.83, -0.24]], 1, 0.045)
const sole = new T.PlaneGeometry(0.62, 0.92).rotateX(-Math.PI / 2)
const shade = document.createElement('canvas')
shade.width = shade.height = 64
const brush = shade.getContext('2d')
const gradient = brush.createRadialGradient(32, 32, 0, 32, 32, 32)
gradient.addColorStop(0, '#000')
gradient.addColorStop(1, 'transparent')
brush.fillStyle = gradient
brush.fillRect(0, 0, 64, 64)
const footShadow = new T.CanvasTexture(shade)
const sleepMark = document.createElement('canvas')
sleepMark.width = 160
sleepMark.height = 96
const ink = sleepMark.getContext('2d')
ink.font = 'bold italic 66px sans-serif'
ink.lineWidth = 9
ink.strokeStyle = 'white'
ink.fillStyle = '#214575'
ink.strokeText('Zzz', 12, 72)
ink.fillText('Zzz', 12, 72)
const sleepMaterial = new T.SpriteMaterial({ map: new T.CanvasTexture(sleepMark), depthWrite: false })
const headPivot = new T.Vector3(0, 0.32, 0.09)

export function athlete(scene, near, racket, gripHeight, blue = near) {
  const root = new T.Group()
  scene.add(root)
  const sign = near ? -1 : 1
  if (near) root.rotation.y = Math.PI
  const paint = (color, metalness, roughness) => new T.MeshStandardMaterial({
    color, metalness, roughness, transparent: near, depthWrite: !near,
  })
  const armor = paint(blue ? 0x087dff : 0xe91830, 0.43, 0.23)
  armor.emissive.setHex(blue ? 0x001638 : 0x360008)
  const carbon = paint(0x344251, 0.68, 0.32)
  const ceramic = paint(0xe0e9ef, 0.29, 0.29)
  const glass = paint(0x07111c, 0.42, 0.14)
  const linkCover = carbon.clone()
  linkCover.map = linkMap
  const casing = ceramic.clone()
  casing.map = helmetMap
  const breastplate = armor.clone()
  breastplate.map = mantleMap
  const sleeve = ceramic.clone()
  sleeve.map = sleeveMap
  const strip = new T.MeshBasicMaterial({ color: blue ? 0x88faff : 0xffeee8, transparent: near, depthWrite: !near })
  // 画面上で球に重なる部位だけを薄くする。分割画面では視点ごとに投影し直す。
  const panels = []
  let strikingHand
  const target = new T.Vector3(), center = new T.Vector3()
  function focus(camera, ball, foreground) {
    if (foreground) ball.getWorldPosition(target).project(camera)
    for (const mesh of panels) {
      if (!foreground || (racket && !racket.visible && (mesh.parent === strikingHand || mesh.parent.parent === strikingHand))) {
        mesh.material.opacity = 1
        continue
      }
      mesh.getWorldPosition(center).project(camera)
      const distance = Math.hypot((center.x - target.x) * camera.aspect, center.y - target.y)
      mesh.material.opacity = 0.22 + 0.78 * T.MathUtils.smoothstep(distance, 0.085, 0.23)
    }
  }
  function part(parent, geometry, material, x, y, z, w = 1, h = 1, d = 1) {
    const mesh = new T.Mesh(geometry, near ? material.clone() : material)
    mesh.castShadow = !material.isMeshBasicMaterial
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    if (near) {
      panels.push(mesh)
      const mask = new T.Mesh(geometry, depth)
      mask.renderOrder = 10
      mesh.renderOrder = 11
      mesh.add(mask)
    }
    parent.add(mesh)
    return mesh
  }
  const body = new T.Group(), head = new T.Group()
  body.scale.set(0.81, 1, 0.86)
  head.scale.setScalar(0.94)
  const snooze = new T.Sprite(sleepMaterial)
  snooze.visible = false
  root.add(body, head, snooze)
  part(head, helmet, casing, 0, 0, 0)
  glass.emissiveMap = happyFace
  const visor = part(head, visorShape, glass, 0, -0.008, 0.121, 0.216, 0.137, 0.118)
  const eyes = []
  for (const side of [-1, 1]) {
    const eye = part(head, socket, strip, side * 0.078, -0.006, 0.229, 0.024, 0.057, 0.018)
    eye.rotation.z = side * 0.15
    eyes.push(eye)
    part(head, socket, armor, side * 0.214, -0.012, -0.014, 0.038, 0.093, 0.092)
  }
  function express(won) {
    const neutral = won === undefined
    for (const eye of eyes) eye.visible = neutral
    // 常にマップを割り当て、初得点でシェーダーを作り直さない。
    visor.material.emissive.setHex(neutral ? 0 : 0xffffff)
    visor.material.emissiveMap = won ? happyFace : sadFace
  }
  part(head, socket, armor, 0, -0.014, -0.161, 0.187, 0.075, 0.052)
  part(body, torso, carbon, 0, 0, 0)
  part(body, mantle, breastplate, 0, 0, 0)
  for (const side of [-1, 1])
    part(body, socket, strip, side * 0.056, -0.038, -0.195, 0.019, 0.073, 0.014).rotation.z = -0.32
  part(body, socket, armor, 0, -0.469, -0.025, 0.25, 0.123, 0.178)
  const delta = new T.Vector3()
  const basis = new T.Matrix4(), along = new T.Vector3(), outward = new T.Vector3()
  // +Y は肩または腰側、+X はヒンジ軸。伸縮するのは内部のシャフトだけ。
  function limb(radius, length, shape, distal) {
    const link = new T.Group()
    root.add(link)
    const rod = part(link, collar, carbon, 0, 0, 0, radius * 0.68, 1, radius * 0.68)
    const joint = new T.Group()
    link.add(joint)
    part(joint, socket, distal ? ceramic : carbon, 0, 0, 0, radius, radius, radius)
    part(link, shape, distal ? sleeve : linkCover, 0, 0, 0, radius, length, radius * 1.09)
    return (a, b, hinge) => {
      link.position.lerpVectors(a, b, 0.5)
      const span = along.subVectors(a, b).length()
      rod.scale.y = span
      joint.position.y = span / 2
      along.normalize()
      outward.crossVectors(hinge, along).normalize()
      link.quaternion.setFromRotationMatrix(basis.makeBasis(hinge, along, outward))
    }
  }
  const direction = new T.Vector3(), pole = new T.Vector3()
  // 2本の等長リンクで目標に届く曲げ量を求める。伸び切っても曲げ面の法線は保つ。
  function chain(radius, length, proximal, distal) {
    const upper = limb(radius, length, proximal, false)
    const lower = limb(radius * 0.94, length, distal, true)
    const mid = new T.Vector3(), hinge = new T.Vector3(1, 0, 0)
    const axis = new T.Vector3()
    return (start, end, bend) => {
      const half = direction.subVectors(end, start).length() / 2
      if (half < 1e-6) direction.set(0, -1, 0).applyQuaternion(body.quaternion)
      else direction.normalize()
      pole.copy(bend).addScaledVector(direction, -bend.dot(direction))
      if (pole.lengthSq() < 0.0001) {
        // 手が肩に近づき、曲げ方向と腕が一直線になったときも直交軸を作る。
        pole.set(0, 0, 1).applyQuaternion(body.quaternion)
        if (Math.abs(pole.dot(direction)) > 0.95) pole.set(0, 1, 0).applyQuaternion(body.quaternion)
        pole.addScaledVector(direction, -pole.dot(direction))
      }
      pole.normalize()
      mid.lerpVectors(start, end, 0.5).addScaledVector(pole, Math.sqrt(Math.max(0, length ** 2 - half ** 2)))
      axis.crossVectors(direction, pole).normalize()
      if (axis.dot(hinge) < 0) axis.negate()
      hinge.copy(axis)
      upper(start, mid, hinge)
      lower(mid, end, hinge)
    }
  }
  const armLength = 0.92, legLength = 1.04
  const shoulderX = 0.252 * body.scale.x
  // 踏み替える足だけを動かす。接地点はコート座標に保存する。
  const plants = [new T.Vector3(), new T.Vector3()]
  const goals = [new T.Vector3(), new T.Vector3()]
  const start = new T.Vector3()
  let planted = false, moving = -1, progress = 0
  let setup = 1
  function servePose(age, dt) {
    const target = age === undefined ? 0 : 1 - T.MathUtils.smoothstep(age, 0.28, 0.74)
    setup = target > setup ? T.MathUtils.damp(setup, target, 18, dt) : target
    return setup
  }
  function reset() {
    setup = 1
    planted = false
    moving = -1
  }
  function footwork(dt, phase, direction) {
    // 空中で着地点を決め、踏み込んだ足は腰が沈みきるまでコートに固定する。
    if (phase >= 0.55 && phase < 0.89) {
      moving = -1
      if (phase < 0.76) {
        for (let i = 0; i < 2; i++) {
          const side = 2 * i - 1
          const lead = side === -direction
          plants[i].set(root.position.x + sign * side * (lead ? 0.56 : 0.39), 0,
            root.position.z + sign * (lead ? 0.19 : -0.29))
        }
      }
      return 0
    }
    for (let i = 0; i < 2; i++) {
      const side = (2 * i - 1) * sign
      goals[i].set(root.position.x + side * (0.425 - 0.085 * setup), 0,
        root.position.z + side * (0.1 + 0.108 * setup))
      if (!planted) plants[i].copy(goals[i])
    }
    planted = true
    if (moving < 0) {
      const left = goals[0].distanceTo(plants[0]), right = goals[1].distanceTo(plants[1])
      if (Math.max(left, right) < 0.13) return 0
      const lead = sign * (goals[0].x - plants[0].x) > 0 ? 1 : 0
      moving = Math.abs(left - right) < 0.04 ? lead : left > right ? 0 : 1
      start.copy(plants[moving])
      progress = 0
    }
    progress = Math.min(1, progress + dt / 0.135)
    plants[moving].lerpVectors(start, goals[moving], T.MathUtils.smoothstep(progress, 0, 1))
    if (progress === 1) moving = -1
    return Math.sin(progress * Math.PI) ** 2
  }
  const spin = new T.Quaternion(), carry = new T.Quaternion()
  const depthAxis = new T.Vector3(0, 0, 1)
  const lateralAxis = new T.Vector3(1, 0, 0)
  const fold = new T.Euler(0, 0, 0, 'YXZ')
  let yaw = 0, pitch = 0, turnY = 0, stanceHeight = 0
  const arms = [], legs = []
  const sleepSide = blue && !near ? 1 : -1
  for (const side of [-1, 1]) {
    const index = legs.length
    const shoulder = new T.Vector3(), bend = new T.Vector3()
    const arm = chain(0.084, armLength / 2, upperArm, forearm)
    const hand = new T.Group()
    root.add(hand)
    if (side < 0) strikingHand = hand
    part(hand, housing, carbon, 0, 0, 0, 0.09, 0.079, 0.127)
    part(hand, housing, armor, 0, -0.036, 0, 0.079, 0.034, 0.101)
    const fingers = new T.Group()
    hand.add(fingers)
    fingers.position.z = 0.052
    for (let i = 0; i < 4; i++)
      part(fingers, housing, carbon, (i - 1.5) * 0.036, 0, 0.046, 0.016, 0.046, 0.104)
    part(hand, housing, carbon, -side * 0.075, 0.02, 0.027, 0.029, 0.049, 0.101).rotation.y = side * 0.53
    arms.push((target, cross, open, tuck, sleep) => {
      shoulder.set(side * shoulderX, 0.035, 0).applyQuaternion(body.quaternion).add(body.position)
      bend.set(side * 0.72, -1, -0.35 + cross * 1.32)
      if (tuck) bend.lerp(delta.set(side, -0.55, -0.2).applyQuaternion(body.quaternion), tuck)
      if (sleep) bend.lerp(delta.set(sleepSide, 0.08, 0.58), sleep)
      arm(shoulder, target, bend)
      hand.position.copy(target)
      fingers.rotation.x = -1.56 * (1 - open)
      if (side < 0 && racket) {
        hand.quaternion.copy(racket.quaternion)
        if (near) hand.quaternion.premultiply(root.quaternion)
        hand.rotateX(racket.visible ? Math.PI / 2 : -Math.PI / 2)
      } else hand.rotation.x = 0.52 * (1 - open)
    })
    const hip = new T.Vector3(), leg = chain(0.102, legLength / 2, thigh, shin)
    const shoe = new T.Group(), foot = shoe.position
    shoe.scale.set(0.88, 1, 0.94)
    root.add(shoe)
    const contact = new T.Mesh(sole, new T.MeshBasicMaterial({
      map: footShadow, transparent: true, depthWrite: false,
    }))
    contact.scale.copy(shoe.scale)
    root.add(contact)
    part(shoe, trainer, armor, 0, 0, 0)
    part(shoe, trainer, ceramic, 0, -0.069, 0, 1.04, 0.38, 1.04)
    legs.push((lift, tuck, sleep) => {
      const plant = plants[index]
      const rise = moving === index ? lift : 0
      hip.set(side * 0.135 * body.scale.x, -0.516, 0).applyQuaternion(body.quaternion).add(body.position)
      foot.subVectors(plant, root.position).multiply(axes)
      foot.y = 0.108 + rise * 0.115
      // 急な切り返しで脚が届かなくなるときだけ、接地点を腰側へ引き寄せる。
      const reach = Math.sqrt(Math.max(0, legLength ** 2 - (foot.y - hip.y) ** 2))
      delta.set(foot.x - hip.x, 0, foot.z - hip.z)
      if (!tuck && delta.lengthSq() > reach ** 2) {
        delta.setLength(reach)
        foot.x = hip.x + delta.x
        foot.z = hip.z + delta.z
        plant.set(root.position.x + sign * foot.x, 0, root.position.z + sign * foot.z)
      }
      if (tuck) {
        if (sleep) delta.set(side * 0.125, -1.22 + side * 0.045, 0.09)
        else delta.set(side * 0.19, -0.81 + side * 0.11, 0.22 + side * 0.17)
        delta.applyQuaternion(body.quaternion).add(body.position)
        foot.lerp(delta, tuck)
      }
      shoe.rotation.set(-0.19 * rise, side * 0.22, 0)
      if (tuck) shoe.quaternion.slerp(body.quaternion, tuck)
      contact.position.set(foot.x, 0.004 - scene.position.y, foot.z + 0.055)
      contact.material.opacity = (1 - tuck) * (0.9 - 0.45 * rise)
      bend.set(side * 0.36 * (1 - sleep), 0, 1)
      if (tuck) bend.lerp(delta.copy(bend).applyQuaternion(body.quaternion), tuck)
      leg(hip, foot, bend)
    })
  }
  const axes = new T.Vector3(sign, 1, sign)
  const grip = new T.Vector3(),
    free = new T.Vector3()
  // 試合中と表彰時で、同じ体幹・手足の動きをそれぞれの基本姿勢に重ねる。
  function poseAt(time, appeal, tumble = 0) {
    const progress = appeal ? (time - appeal.start) / appeal.duration : 1
    const kind = progress > 0 && progress < 1 ? appeal.kind : undefined
    const flipping = kind === 'flip'
    const phase = flipping ? progress : Math.abs(tumble)
    const fade = Math.min(progress, 1 - progress)
    const dance = !tumble && kind === 'dance' ? appeal.weight * T.MathUtils.smoothstep(fade, 0, 0.1) : 0
    const shrug = !tumble && kind === 'shrug' ? appeal.weight * T.MathUtils.smoothstep(fade, 0, 0.22) : 0
    const sleep = !tumble && kind === 'sleep' ? appeal.weight * T.MathUtils.smoothstep(fade, 0, 0.2) : 0
    const sway = dance ? Math.sin(4 * Math.PI * progress) : 0
    const tuck = sleep || T.MathUtils.smoothstep(phase, 0.1, 0.35) * (1 - T.MathUtils.smoothstep(phase, 0.63, 0.78))
    const land = T.MathUtils.smoothstep(phase, 0.68, 0.82) * (1 - T.MathUtils.smoothstep(phase, 0.85, 1))
    return { flipping, phase, dance, shrug, sleep, sway, tuck, land }
  }
  function moveBody({ dance, shrug, sleep, sway, flipping, phase, land }, time) {
    if (sleep) {
      const roll = sleepSide
      body.position.lerp(delta.set(-0.36 * roll, 0.28 + 0.012 * Math.sin(time * 0.006), 0), sleep)
      body.rotation.x *= 1 - sleep
      body.rotation.y = T.MathUtils.lerp(body.rotation.y, 0.48 * roll, sleep)
      body.rotation.z = T.MathUtils.lerp(body.rotation.z, roll * Math.PI / 2, sleep)
      if (racket) racket.quaternion.premultiply(carry.setFromAxisAngle(depthAxis, -roll * sleep * Math.PI / 2))
    } else if (shrug) {
      body.position.y += 0.065 * shrug
      body.rotation.x = T.MathUtils.lerp(body.rotation.x, 0.21, shrug)
      body.rotation.y *= 1 - shrug
    } else if (dance) {
      body.position.x += 0.22 * sway * dance
      body.position.y -= 0.2 * (1 - sway * sway) * dance
      body.rotation.x *= 1 - dance
      body.rotation.y += 0.36 * sway * dance
      body.rotation.z -= 0.23 * sway * dance
      if (racket) racket.quaternion.premultiply(carry.setFromAxisAngle(depthAxis, -0.55 * sway * dance))
    } else if (flipping) {
      const air = T.MathUtils.clamp((phase - 0.1) / 0.72, 0, 1)
      const angle = -2 * Math.PI * T.MathUtils.smoothstep(air, 0.12, 0.88)
      body.position.y += 4 * air * (1 - air) - 0.42 * (1 - Math.cos(angle)) - 0.15 * land
      body.quaternion.premultiply(spin.setFromAxisAngle(lateralAxis, angle))
      if (racket) racket.quaternion.premultiply(carry.setFromAxisAngle(lateralAxis, sign * angle))
    }
  }
  function moveHand(point, side, { dance, shrug, sleep, sway, tuck }) {
    // 床側の手を頬に添え、上側の腕はお腹の前へ下ろす。
    if (sleep && side !== sleepSide) delta.set(side * 0.18, 0.32, 0.16)
    else if (sleep) delta.set(side * 0.08, -0.47, 0.38)
    else if (shrug) delta.set(side * 0.63, 0.36, 0.41)
    else if (dance) delta.set(side * 0.69, 0.16 - side * 0.48 * sway, 0.24)
    else if (tuck && side < 0) delta.set(-0.46, -0.19, 0.36)
    else if (tuck) delta.set(0.26, -0.24, 0.32)
    else return
    point.lerp(delta.applyQuaternion(body.quaternion).add(body.position), dance || shrug || tuck)
  }
  function moveHead({ dance, shrug, sway, tuck, sleep }, time) {
    head.rotation.z -= 0.28 * sway * dance + 0.29 * shrug
    if (tuck) head.quaternion.slerp(body.quaternion, tuck)
    snooze.visible = sleep > 0.6
    if (snooze.visible) {
      snooze.position.copy(head.position)
      snooze.position.y += 0.48 + 0.045 * Math.sin(time * 0.006)
      snooze.scale.set(0.52, 0.31, 1).multiplyScalar((sleep - 0.6) / 0.4)
    }
  }
  function update(time, dt, ball, tossAge, cross, stroke, targetX, handX, reach = 0, tumble = 0, load = 0, finish = 0, stretch = 0, appeal) {
    grip
      .set(0, near ? 0 : -gripHeight, 0)
      .applyQuaternion(racket.quaternion)
      .add(racket.position)
    const offset = near ? T.MathUtils.lerp(-0.36, 0.2, cross) : T.MathUtils.lerp(0.46, 0.14, cross)
    const lift = setup ? T.MathUtils.smoothstep(tossAge, 0, 0.22) : 0
    // 左手を球の真下に置ける位置に立つ。面を返しても軸足を動かさない。
    const x = T.MathUtils.lerp((targetX ?? grip.x) + offset, -sign * 0.41, setup)
    const hipsX = x - 0.42 * stretch
    if (targetX !== undefined) root.position.x = hipsX
    else {
      const nextX = T.MathUtils.damp(root.position.x, hipsX, 10, dt)
      // 飛び込みではラケットだけ先に届かせ、打球後に腰が追いつく。
      const lag = 0.51 + 0.4 * T.MathUtils.smoothstep(Math.abs(tumble), 0, 0.18)
      root.position.x = T.MathUtils.lerp(T.MathUtils.clamp(nextX, hipsX - lag, hipsX + lag), hipsX, setup)
    }
    const clearance = near ? T.MathUtils.lerp(0.29, 0.59, cross) : 0.59
    const step = Math.max(3.12, -sign * grip.z + clearance)
    root.position.z =
      -sign *
      Math.max(
        step - 0.42,
        T.MathUtils.damp(Math.max(3.12, Math.abs(root.position.z)), step, 15, dt),
      )
    root.position.z = T.MathUtils.lerp(root.position.z, -sign * (toss.z + 0.81), setup)
    const pose = poseAt(time, appeal, tumble)
    const { flipping, phase, dance, shrug, sleep, tuck, land } = pose
    const direction = flipping ? 0 : Math.sign(tumble)
    const liftFoot = footwork(dt, phase, direction)
    grip.sub(root.position).multiply(axes)
    const lean = T.MathUtils.clamp(grip.z - 0.7, 0, 1)
    const breath = Math.sin(time * 0.003 + sign) * 0.026
    let leanX = T.MathUtils.clamp((grip.x + offset) * 0.42, -0.45, 0.45)
    if (near) {
      // 右構えの打点は右斜め前、左構えは正面。振り抜きには胸を追従させない。
      const readyGap = T.MathUtils.lerp(0.75, -0.47, cross)
      const hitGap = T.MathUtils.lerp(0.64, -0.08, cross)
      const target = root.position.x - handX + T.MathUtils.lerp(readyGap, hitGap, reach)
      const shift = T.MathUtils.damp(body.position.x, target, 22, dt)
      const forwardShift = Math.max(shift, offset + 0.3 * reach)
      const front = T.MathUtils.clamp(forwardShift, grip.x + 0.38, grip.x + 0.78)
      const back = T.MathUtils.clamp(shift, grip.x - 0.48, grip.x + 0.32)
      leanX = T.MathUtils.clamp(T.MathUtils.lerp(front, back, cross), -0.52, 0.52)
    }
    // 構えでは膝を緩め、踏み込みで重心を落とし、振り抜きで伸びる。
    const height = 1.44 + 0.045 * Math.abs(load) - 0.24 * Math.abs(finish) + T.MathUtils.clamp((grip.y - 1.3) * 0.24, -0.18, 0.18)
      - 0.055 * reach + 0.065 * stroke - 0.035 * liftFoot
    stanceHeight = T.MathUtils.damp(stanceHeight || height,
      T.MathUtils.lerp(height, 1.425 + 0.12 * lift, setup) + breath, 14, dt)
    body.position.set(
      T.MathUtils.lerp(leanX - 0.13 * load + 0.08 * finish, 0.045 - 0.115 * lift, setup),
      stanceHeight,
      T.MathUtils.lerp(0.09 + lean * 0.43, 0.11 - 0.06 * lift, setup),
    )
    const leanForward = T.MathUtils.lerp(0.36 + lean * 0.32 - 0.08 * stroke, 0.51 - 0.34 * lift, setup)
    // 右肩を引いて右足に乗り、インパクトから腰を左へ戻す。
    const forehandTurn = -0.34 + 0.28 * reach + 0.55 * stroke
    const turn = near
      ? T.MathUtils.lerp(forehandTurn, 0.85 - stroke * 0.54, cross)
      : T.MathUtils.lerp(-0.31 + stroke * 0.52, 0.42 - stroke * 0.47, cross)
    turnY = T.MathUtils.damp(turnY, T.MathUtils.lerp(turn - 0.64 * load + 0.28 * finish, -0.54 - 0.18 * lift, setup), 18, dt)
    body.rotation.set(leanForward, turnY, 0, 'XYZ')
    if (near) {
      // 台の奥で打つときは腕を引き伸ばさず、右肩ごと前に出る。
      const shoulder = free.set(-shoulderX, 0.035, 0).applyQuaternion(body.quaternion).add(body.position)
      const lateral = (grip.x - shoulder.x) ** 2 + (grip.y - shoulder.y) ** 2
      const forward = Math.sqrt(Math.max(0, armLength ** 2 - lateral))
      body.position.z += Math.max(0, grip.z - shoulder.z - forward)
    }
    // 台を見ながら肩を斜めに入れ、腰を遅らせて回り込む。
    const bank = moving < 0 ? 0 : (moving === 0 ? -1 : 1) * 0.055 * liftFoot
    body.rotation.z = bank - sign * stretch * 0.48
    body.position.y -= 0.14 * Math.abs(stretch)
    if (dance || shrug || sleep || flipping) {
      moveBody(pose, time)
      moveHand(grip, -1, pose)
      racket.position.copy(grip).multiply(axes).add(root.position)
    } else if (tumble) {
      const dive = T.MathUtils.smoothstep(phase, 0, 0.26) * (1 - T.MathUtils.smoothstep(phase, 0.66, 1))
      const twist = -direction * (0.82 - 1.14 * T.MathUtils.smoothstep(phase, 0.26, 0.78))
      const angle = 2 * Math.PI * T.MathUtils.smoothstep(phase, 0.065, 0.81)
      spin.setFromAxisAngle(depthAxis, direction * angle)
      const curl = 0.16 + 0.46 * Math.sin(phase * Math.PI) ** 2
      body.rotation.set(T.MathUtils.lerp(leanForward, curl, dive),
        T.MathUtils.lerp(turnY, twist, dive), bank * (1 - dive), 'YXZ')
      body.rotation.x = T.MathUtils.lerp(body.rotation.x, 0.87, land)
      body.rotation.z += direction * 0.26 * land
      body.quaternion.premultiply(spin)
      body.position.x = T.MathUtils.lerp(body.position.x, direction * (0.22 - 0.89 * phase), dive)
      body.position.y = T.MathUtils.lerp(body.position.y, 0.95 + 0.36 * Math.cos(angle), tuck)
      body.position.lerp(delta.set(-direction * 0.35, 0.95, 0.35), land)

      // 肩が倒れる途中で外へ払い、面を巻き込んでから着地に合わせて開く。
      const sweep = T.MathUtils.smoothstep(phase, 0.07, 0.27) * (1 - T.MathUtils.smoothstep(phase, 0.28, 0.46))
      const wrap = T.MathUtils.smoothstep(phase, 0.28, 0.46) * (1 - T.MathUtils.smoothstep(phase, 0.64, 0.88))
      grip.lerp(delta.set(-0.39, -0.13, 0.36).applyQuaternion(body.quaternion).add(body.position), wrap)
      grip.lerp(delta.set(-direction * 0.65, 0.88 - phase * 3, 0.42).add(body.position), sweep)
      const shoulder = free.set(-shoulderX, 0.035, 0).applyQuaternion(body.quaternion).add(body.position)
      grip.lerp(delta.set(-0.82, 0.075, 0.09).add(body.position), land)
      grip.sub(shoulder).clampLength(0, armLength).add(shoulder)
      // 面をたたむ動きと一周の回転を分け、最短経路の切り替わりで裏返るのを防ぐ。
      fold.set(curl, twist, 0)
      carry.setFromEuler(fold)
      racket.quaternion.premultiply(root.quaternion)
      racket.quaternion.slerp(carry, wrap)
      carry.setFromAxisAngle(depthAxis, 2.91 * wrap)
      racket.quaternion.multiply(carry).premultiply(spin).premultiply(root.quaternion)
      carry.setFromAxisAngle(depthAxis, sign * 1.28 * land)
      racket.quaternion.premultiply(carry)
      carry.setFromAxisAngle(lateralAxis, -sign * 0.95 * land)
      racket.quaternion.premultiply(carry)
      racket.position.copy(grip).multiply(axes).add(root.position)
      if (!near) racket.position.add(delta.set(0, gripHeight, 0).applyQuaternion(racket.quaternion))
    }
    head.position.copy(headPivot).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
    // 追視は左右の描画前に一度だけ更新し、浮き球も首の可動範囲に収める。
    root.worldToLocal(ball.getWorldPosition(delta)).sub(head.position)
    const forward = Math.max(0.42, delta.z)
    const lookY = T.MathUtils.clamp(Math.atan2(delta.x, forward), -0.82, 0.82)
    const lookX = T.MathUtils.clamp(-Math.atan2(delta.y, Math.hypot(forward, delta.x)), -0.69, 0.51)
    pitch = T.MathUtils.damp(pitch, lookX, 14, dt)
    yaw = T.MathUtils.damp(yaw, lookY, 16, dt)
    head.rotation.set(pitch, yaw, bank)
    moveHead(pose, time)
    arms[0](grip, cross, racket.visible ? 0 : 1, tuck, sleep)
    // 空いている手は胸の前に保ち、振り抜きに合わせて引く。
    free.set(0.48 + 0.16 * cross + 0.08 * stroke, -0.08 + 0.11 * stroke,
      0.53 - 0.31 * cross - 0.21 * stroke).add(body.position)
    // 張った手のひらで球を支え、投げ上げた腕を左脇に引いて打球空間を空ける。
    const open = tossAge === undefined ? 0 : 1 - T.MathUtils.smoothstep(tossAge, 0.18, 0.51)
    if (open) {
      const rise = 0.54 * (1 - (1 - Math.min(tossAge / 0.2, 1)) ** 2)
      const hand = delta.set(-root.position.x * sign, toss.height(0) - radius - palmHeight + rise,
        Math.abs(root.position.z) - toss.z)
      free.lerp(hand, open)
    }
    moveHand(free, 1, pose)
    // 空いた手とラケットを反対に開いて着地の勢いを受け止める。
    if (land) free.lerp(delta.set(0.32, -0.58, 0.32).add(body.position), land)
    arms[1](free, 0, Math.max(open, land, shrug), tuck, sleep)
    for (let i = 0; i < legs.length; i++) {
      const trailing = 2 * i - 1 === direction
      const foldLeg = trailing && phase > 0.63 ? 1 - T.MathUtils.smoothstep(phase, 0.66, 0.82) : tuck
      legs[i](liftFoot, foldLeg, sleep)
    }
  }
  // 試合後は正面を向き、勝者は外側の拳を上げ、敗者は肩を落とす。
  function finishPose(won, breath, time, appeal) {
    const pose = poseAt(time, appeal)
    const side = blue ? -1 : 1
    express(won)
    body.position.set(0, (won ? 1.58 : 1.43) + breath * 0.016, 0)
    body.rotation.set(won ? -0.08 : 0.32, -side * 0.22, won ? -side * 0.08 : 0)
    moveBody(pose, time)
    head.position.copy(headPivot).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position)
    head.rotation.set(won ? -0.055 : 0.24 + breath * 0.04, -side * 0.12, side * 0.09)
    moveHead(pose, time)
    for (const [i, arm] of arms.entries()) {
      const dir = i * 2 - 1
      plants[i].set(dir * (won ? 0.31 : 0.22), 0, 0)
      legs[i](0, pose.tuck, pose.sleep)
      if (won && dir === side) grip.set(dir * 0.56, 2.27 + breath * 0.045, 0.22)
      else if (won) grip.set(dir * 0.33, 1.17, 0.18)
      else grip.set(dir * 0.42, 0.65, 0.34)
      moveHand(grip, dir, pose)
      arm(grip, 0, pose.shrug, pose.tuck, pose.sleep)
    }
  }
  return { update, reset, focus, servePose, express, finishPose }
}
