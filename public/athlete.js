import * as T from './three.module.js'
import { radius, toss } from './physics.js'

const up = new T.Vector3(0, 1, 0)
const depth = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: true })
const ballJoint = new T.SphereGeometry(1, 20, 12)
const panel = new T.BoxGeometry()
const shell = new T.LatheGeometry([
  [0, -0.5], [0.88, -0.5], [1, -0.42], [0.86, 0.41], [0.76, 0.5], [0, 0.5],
].map(([x, y]) => new T.Vector2(x, y)), 16)
function casing(profile) {
  return new T.LatheGeometry(profile.map(([height, radius]) => new T.Vector2(radius, height)), 24)
}
const chest = casing([[-0.5, 0], [-0.5, 0.57], [-0.24, 0.72], [0.16, 0.99], [0.32, 1], [0.44, 0.8], [0.5, 0.41], [0.5, 0]])
const helmet = casing([[-0.52, 0], [-0.47, 0.68], [-0.2, 0.96], [0.17, 1], [0.35, 0.88], [0.47, 0.61], [0.52, 0.28], [0.53, 0]])
const bearing = new T.TorusGeometry(0.061, 0.009, 6, 24)
const headPivot = new T.Vector3(0, 0.31, 0.064)

// 正は画面右への横転。選手とラケットで一周の進み方を揃える。
export function rollAngle(phase) {
  const dive = 0.92 * T.MathUtils.smoothstep(phase, 0, 0.09)
  return T.MathUtils.lerp(dive, 2 * Math.PI, T.MathUtils.smoothstep(phase, 0.09, 0.76))
}

export function athlete(scene, near, racket, gripHeight, blue = near) {
  const root = new T.Group()
  scene.add(root)
  const sign = near ? -1 : 1
  if (near) root.rotation.y = Math.PI
  const paint = (color, metalness, roughness) => new T.MeshStandardMaterial({
    color, metalness, roughness, transparent: near, depthWrite: !near,
  })
  const armor = paint(blue ? 0x127aff : 0xff223c, 0.56, 0.21)
  const carbon = paint(0x192438, 0.48, 0.34)
  const steel = paint(0xc5d1df, 0.78, 0.2)
  const glass = paint(0x040a17, 0.51, 0.095)
  const strip = new T.MeshBasicMaterial({ color: blue ? 0x88faff : 0xffdfac, transparent: near, depthWrite: !near })
  const finishes = [armor, carbon, steel, glass, strip]
  function setOpacity(value) {
    for (const finish of finishes) finish.opacity = value
  }
  setOpacity(near ? 0.38 : 1)
  function part(parent, geometry, material, x, y, z, w, h, d) {
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = material !== strip
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    if (near) {
      const mask = new T.Mesh(geometry, depth)
      mask.renderOrder = 10
      mesh.renderOrder = 11
      mesh.add(mask)
    }
    parent.add(mesh)
    return mesh
  }
  const body = new T.Group(), head = new T.Group()
  root.add(body, head)
  part(body, shell, carbon, 0, -0.33, 0, 0.14, 0.43, 0.116)
  part(body, chest, armor, 0, -0.055, 0, 0.28, 0.35, 0.169)
  part(body, shell, carbon, 0, -0.501, 0, 0.188, 0.134, 0.13)
  part(body, shell, steel, 0, 0.163, 0.028, 0.072, 0.16, 0.071)
  part(head, helmet, armor, 0, 0.02, 0, 0.152, 0.263, 0.164)
  part(head, shell, carbon, 0, -0.078, 0.035, 0.116, 0.074, 0.129)
  for (const y of [-0.38, -0.315, -0.25]) {
    part(body, shell, steel, 0, y, 0, 0.139, 0.029, 0.12)
  }
  part(head, ballJoint, glass, 0, 0.015, 0.058, 0.155, 0.089, 0.137)
  part(head, panel, strip, 0, 0.023, 0.193, 0.151, 0.022, 0.012)
  part(head, panel, carbon, 0, 0.005, -0.156, 0.16, 0.067, 0.024)
  part(head, panel, strip, 0, 0.005, -0.17, 0.102, 0.014, 0.008)
  for (const side of [-1, 1]) {
    part(head, shell, steel, side * 0.136, 0.012, 0, 0.057, 0.041, 0.057).rotation.z = side * Math.PI / 2
    part(body, ballJoint, armor, side * 0.252, 0.049, 0, 0.117, 0.107, 0.122)
    part(body, bearing, steel, side * 0.35, 0.048, 0, 1, 1, 1).rotation.y = Math.PI / 2
    part(body, panel, steel, side * 0.143, 0.043, 0.129, 0.134, 0.022, 0.022).rotation.z = side * 0.38
    part(body, panel, carbon, 0, -0.023, side * 0.131, 0.108, 0.205, 0.054)
    part(body, panel, strip, 0, -0.018, side * 0.164, 0.029, 0.139, 0.009)
    part(body, panel, steel, side * 0.127, 0.057, -0.146, 0.154, 0.028, 0.023).rotation.z = side * 0.22
  }
  const delta = new T.Vector3()
  // リンクだけを伸縮し、両端の関節は一定の径に保つ。
  function limb(radius, distal) {
    const pivot = part(root, ballJoint, carbon, 0, 0, 0, radius, radius, radius)
    const link = new T.Group()
    root.add(link)
    part(link, shell, steel, 0, 0, 0, radius * 0.64, 1, radius * 0.64)
    part(link, shell, distal ? armor : carbon, 0, -0.048, 0, radius, 0.67, radius)
    part(link, shell, steel, 0, 0.288, 0, radius * 0.84, 0.064, radius * 0.84)
    part(link, shell, distal ? carbon : armor, 0, -0.3, 0, radius * 1.06, 0.17, radius * 1.06)
    return (a, b) => {
      pivot.position.copy(a)
      link.position.lerpVectors(a, b, 0.5)
      link.scale.y = delta.subVectors(b, a).length()
      link.quaternion.setFromUnitVectors(up, delta.normalize())
    }
  }
  const armLength = 0.92
  const shoulderX = 0.252
  // 各足を下ろした時の基準位置を root.parent 座標で保持。分割画面の視点回転は含めない。
  const plants = [new T.Vector3(), new T.Vector3()]
  const start = new T.Vector3()
  let planted = false, moving = -1, progress = 0
  // 得点やトスのやり直しからは滑らかに構え、投げ上げ後は球の時刻に合わせる。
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
  function footwork(dt) {
    if (!planted) {
      for (const plant of plants) plant.copy(root.position)
      planted = true
    }
    if (moving < 0) {
      const left = root.position.distanceTo(plants[0])
      const right = root.position.distanceTo(plants[1])
      if (Math.max(left, right) < 0.16) return 0
      // 最初は進行側を開き、次に取り残された足を寄せる。
      const lead = sign * (root.position.x - plants[0].x) > 0 ? 1 : 0
      moving = Math.abs(left - right) < 0.04 ? lead : left > right ? 0 : 1
      start.copy(plants[moving])
      progress = 0
    }
    progress = Math.min(1, progress + dt / 0.12)
    plants[moving].lerpVectors(start, root.position, T.MathUtils.smoothstep(progress, 0, 1))
    if (progress === 1) moving = -1
    return Math.sin(progress * Math.PI)
  }
  const palmHeight = 0.044
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const index = legs.length
    const shoulder = new T.Vector3(), joint = new T.Vector3()
    const upperArm = limb(0.087, false), lowerArm = limb(0.076, true)
    const hand = part(root, ballJoint, carbon, 0, 0, 0, 0.079, 0.096, 0.078)
    const bend = new T.Vector3()
    arms.push((target, cross = 0, open = 0) => {
      hand.scale.set(0.079 + 0.024 * open, T.MathUtils.lerp(0.096, palmHeight, open), 0.078 + 0.069 * open)
      shoulder
        .set(side * shoulderX, 0.035, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      // 上腕と前腕の長さを揃え、遠い球では肘を伸ばし切って柄に合わせる。
      delta.subVectors(target, shoulder)
      const half = delta.length() / 2
      delta.normalize()
      bend.set(side * 0.72, -1, -0.35 + cross * 1.32)
      bend.addScaledVector(delta, -bend.dot(delta)).normalize()
      joint
        .lerpVectors(shoulder, target, 0.5)
        .addScaledVector(bend, Math.sqrt(Math.max(0, (armLength / 2) ** 2 - half ** 2)))
      upperArm(shoulder, joint)
      lowerArm(joint, target)
      hand.position.copy(target)
    })
    const hip = new T.Vector3(), knee = new T.Vector3()
    const shoe = new T.Group(), foot = shoe.position
    root.add(shoe)
    part(shoe, shell, carbon, 0, -0.043, 0.067, 0.114, 0.12, 0.218)
    part(shoe, shell, armor, 0, 0.018, 0.053, 0.098, 0.081, 0.17)
    const upperLeg = limb(0.108, false), lowerLeg = limb(0.091, true)
    shoe.rotation.y = side * 0.28
    legs.push((lift, setup, tuck) => {
      // 急に遠い球へ踏み込んだ時だけ接地位置を脚の届く範囲に制限する。
      const plant = plants[index]
      delta.subVectors(plant, root.position).clampLength(0, 0.54)
      plant.addVectors(root.position, delta)
      const rise = moving === index ? lift : 0
      foot.set(side * (0.44 - 0.085 * setup) + sign * delta.x, 0.108 + rise * 0.1,
        side * (0.1 + 0.108 * setup) + sign * delta.z)
      shoe.rotation.x = -0.13 * rise
      if (tuck) {
        // 腰の下に両脚を畳み、胴体と一緒に回す。
        delta.set(side * 0.24, -0.63, -0.17).applyQuaternion(body.quaternion).add(body.position)
        foot.lerp(delta, tuck)
      }
      shoe.rotation.z = body.rotation.z
      hip
        .set(side * 0.119, -0.54, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      knee.lerpVectors(hip, foot, 0.5)
      knee.x += side * 0.075
      knee.z += 0.23 + (1.46 - body.position.y) * 0.24 + 0.05 * rise
      if (tuck) {
        delta.set(side * 0.28, -0.45, 0.34).applyQuaternion(body.quaternion).add(body.position)
        knee.lerp(delta, tuck)
      }
      upperLeg(hip, knee)
      lowerLeg(knee, foot)
    })
  }
  const axes = new T.Vector3(sign, 1, sign)
  const grip = new T.Vector3(),
    free = new T.Vector3()
  function update(time, dt, tossAge, cross, stroke, targetX, handX, reach = 0, tumble = 0) {
    grip
      .set(0, near ? 0 : -gripHeight, 0)
      .applyQuaternion(racket.quaternion)
      .add(racket.position)
    const offset = near ? T.MathUtils.lerp(-0.36, 0.2, cross) : T.MathUtils.lerp(0.46, 0.14, cross)
    const lift = setup ? T.MathUtils.smoothstep(tossAge, 0, 0.22) : 0
    // 左手を球の真下に置ける位置に立つ。面を返しても軸足を動かさない。
    const x = T.MathUtils.lerp(near ? targetX + offset : grip.x + offset, -sign * 0.41, setup)
    if (near) root.position.x = x
    else {
      const nextX = T.MathUtils.damp(root.position.x, x, 10, dt)
      // 飛び込みではラケットだけ先に届かせ、打球後に腰が追いつく。
      const lag = 0.51 + 0.4 * T.MathUtils.smoothstep(Math.abs(tumble), 0, 0.18)
      root.position.x = T.MathUtils.lerp(T.MathUtils.clamp(nextX, x - lag, x + lag), x, setup)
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
    const liftFoot = footwork(dt)
    grip.sub(root.position).multiply(axes)
    const lean = T.MathUtils.clamp(grip.z - 0.7, 0, 1)
    const breath = Math.sin(time * 0.003 + sign) * 0.026
    let leanX = T.MathUtils.clamp((grip.x + offset) * 0.42, -0.45, 0.45)
    if (near) {
      // 右構えの打点は右斜め前、左構えは正面。振り抜きには胸を追従させない。
      const readyGap = T.MathUtils.lerp(0.69, -0.42, cross)
      const hitGap = T.MathUtils.lerp(0.64, -0.08, cross)
      const target = root.position.x - handX + T.MathUtils.lerp(readyGap, hitGap, reach)
      const shift = T.MathUtils.damp(body.position.x, target, 22, dt)
      const forwardShift = Math.max(shift, offset + 0.3 * reach)
      const front = T.MathUtils.clamp(forwardShift, grip.x + 0.38, grip.x + 0.78)
      const back = T.MathUtils.clamp(shift, grip.x - 0.48, grip.x + 0.32)
      leanX = T.MathUtils.clamp(T.MathUtils.lerp(front, back, cross), -0.52, 0.52)
    }
    // 構えでは膝を緩め、踏み込みで重心を落とし、振り抜きで伸びる。
    const height = 1.44 + T.MathUtils.clamp((grip.y - 1.3) * 0.24, -0.18, 0.18)
      - 0.055 * reach + 0.065 * stroke - 0.035 * liftFoot
    body.position.set(
      T.MathUtils.lerp(leanX, 0.045 - 0.115 * lift, setup),
      T.MathUtils.damp(body.position.y || height, T.MathUtils.lerp(height, 1.425 + 0.12 * lift, setup) + breath, 14, dt),
      T.MathUtils.lerp(0.09 + lean * 0.43, 0.11 - 0.06 * lift, setup),
    )
    body.rotation.x = T.MathUtils.lerp(0.36 + lean * 0.32 - 0.08 * stroke, 0.51 - 0.34 * lift, setup)
    // 右肩を引いて右足に乗り、インパクトから腰を左へ戻す。
    const forehandTurn = -0.34 + 0.28 * reach + 0.55 * stroke
    const turn = near
      ? T.MathUtils.lerp(forehandTurn, 0.85 - stroke * 0.54, cross)
      : T.MathUtils.lerp(-0.31 + stroke * 0.52, 0.42 - stroke * 0.47, cross)
    body.rotation.y = T.MathUtils.damp(body.rotation.y, T.MathUtils.lerp(turn, -0.54 - 0.18 * lift, setup), 18, dt)
    if (near) {
      // 台の奥で打つときは腕を引き伸ばさず、右肩ごと前に出る。
      const shoulder = free.set(-shoulderX, 0.035, 0).applyQuaternion(body.quaternion).add(body.position)
      const lateral = (grip.x - shoulder.x) ** 2 + (grip.y - shoulder.y) ** 2
      const forward = Math.sqrt(Math.max(0, armLength ** 2 - lateral))
      body.position.z += Math.max(0, grip.z - shoulder.z - forward)
    }
    // 手前の選手はローカルの +X が画面左。肩から入り、両足を下ろして復帰。
    const phase = Math.abs(tumble)
    const tuck = T.MathUtils.smoothstep(phase, 0.08, 0.28) * (1 - T.MathUtils.smoothstep(phase, 0.61, 0.78))
    // 大きく飛び込み、丸まって一回転。着地で沈んだ後に小さく跳ねる。
    head.scale.setScalar(1 + 0.38 * tuck)
    body.rotation.z = 0
    if (tumble) {
      const launch = T.MathUtils.smoothstep(phase, 0, 0.09)
      body.rotation.z = Math.sign(tumble) * rollAngle(phase)
      const dive = launch * (1 - T.MathUtils.smoothstep(phase, 0.09, 0.32))
      const land = Math.max(0, 1 - Math.abs(phase - 0.76) / 0.12)
      const spring = Math.max(0, 1 - Math.abs(phase - 0.9) / 0.10)
      body.rotation.y *= 1 - tuck
      body.rotation.x = T.MathUtils.lerp(body.rotation.x, 0.22, tuck)
      body.position.x = T.MathUtils.lerp(body.position.x, 0, tuck) - Math.sign(tumble) * (0.34 * dive + 0.52 * T.MathUtils.smoothstep(phase, 0.09, 0.76) * (1 - phase))
      body.position.y = T.MathUtils.lerp(height - 0.33 * dive, 0.69 + 0.18 * Math.cos(body.rotation.z) ** 2, tuck)
        - 0.36 * land + 0.16 * spring
    }
    head.position.copy(headPivot).applyQuaternion(body.quaternion).add(body.position)
    const gaze = tossAge === undefined ? 0 : Math.sin(Math.PI * Math.min(tossAge, 1))
    head.rotation.set(T.MathUtils.lerp(0.12 + lean * 0.09, 0.24, setup) - 0.86 * gaze, -0.05 + 0.53 * setup, body.rotation.z)
    arms[0](grip, cross)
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
    if (tuck) {
      delta.set(0.26, -0.24, 0.32).applyQuaternion(body.quaternion).add(body.position)
      free.lerp(delta, tuck)
    }
    arms[1](free, 0, open)
    for (const leg of legs) leg(liftFoot, setup, tuck)
  }
  return { update, reset, setOpacity, servePose }
}
