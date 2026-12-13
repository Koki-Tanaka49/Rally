import * as T from './three.module.js'
import { toss } from './physics.js'

const model = await new T.BufferGeometryLoader().loadAsync('/player.json').catch(error => {
  document.querySelector('#menu').textContent = '選手を読み込めませんでした。再読み込みしてください。'
  throw error
})
model.computeVertexNormals()
const joints = model.userData.joints.map(p => new T.Vector3(...p))
const depth = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: true })

// 頂点とウェイトは全員で共有し、ユニフォームの配色だけを分ける。
function uniform(red) {
  const geometry = new T.BufferGeometry().setIndex(model.index)
  for (const [key, attr] of Object.entries(model.attributes)) geometry.setAttribute(key, attr)
  const colors = model.attributes.color.clone()
  const color = new T.Color()
  for (let i = 0; i < colors.count; i++) {
    color.fromBufferAttribute(colors, i)
    if (red && color.b === 1 && color.r === 0) color.setRGB(1, 0.1, 0.18)
    color.convertSRGBToLinear()
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  return geometry.setAttribute('color', colors)
}
const blueKit = uniform(false), redKit = uniform(true)

export function athlete(scene, near, racket, gripHeight, shadow, blue = near) {
  const root = new T.Group()
  scene.add(root)
  const sign = near ? -1 : 1
  if (near) root.rotation.y = Math.PI
  const bones = joints.map(() => new T.Bone())
  root.add(...bones)
  const skeleton = new T.Skeleton(bones, joints.map(p => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z)))
  const material = new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.83, transparent: near, depthWrite: !near, opacity: near ? 0.38 : 1,
  })
  function skinned(surface, order) {
    const mesh = new T.SkinnedMesh(blue ? blueKit : redKit, surface)
    mesh.bind(skeleton, new T.Matrix4())
    mesh.frustumCulled = false
    mesh.renderOrder = order
    root.add(mesh)
  }
  if (near) skinned(depth, 10)
  skinned(material, near ? 11 : 0)
  const [body, head] = bones
  const delta = new T.Vector3()
  // 各骨は独立。隣の関節の伸縮を引き継がずに手首と足首を合わせる。
  function limb(index, end) {
    const bone = bones[index]
    const rest = end.clone().sub(joints[index])
    const length = rest.length()
    const align = new T.Quaternion().setFromUnitVectors(rest.normalize(), new T.Vector3(0, 1, 0))
    const inverse = align.clone().invert()
    const toAxis = new T.Matrix4().makeRotationFromQuaternion(align)
    const stretch = new T.Matrix4()
    bone.matrixAutoUpdate = false
    return (a, b) => {
      delta.subVectors(b, a)
      stretch.makeScale(1, delta.length() / length, 1)
      bone.quaternion.setFromUnitVectors(rest, delta.normalize()).multiply(inverse)
      bone.matrix.makeRotationFromQuaternion(bone.quaternion).multiply(stretch)
        .multiply(toAxis).setPosition(a)
      bone.matrixWorldNeedsUpdate = true
    }
  }
  const armLength = 0.92
  const shoulderX = 0.252
  // 各足を下ろした時の基準位置を root.parent 座標で保持。分割画面の視点回転は含めない。
  const plants = [new T.Vector3(), new T.Vector3()]
  const start = new T.Vector3()
  let planted = false, moving = -1, progress = 0
  function reset() {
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
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const index = legs.length
    const base = 2 + index * 5
    const shoulder = new T.Vector3(), joint = new T.Vector3()
    const upperArm = limb(base, joints[base + 1])
    const lowerArm = limb(base + 1, new T.Vector3(side * 0.634, -0.39, 0.31))
    const bend = new T.Vector3()
    arms.push((target, cross = 0) => {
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
    })
    const hip = new T.Vector3(), knee = new T.Vector3()
    const shoe = bones[base + 4], foot = shoe.position
    const upperLeg = limb(base + 2, joints[base + 3])
    const lowerLeg = limb(base + 3, joints[base + 4])
    shoe.rotation.y = side * 0.28
    legs.push((lift) => {
      // 急に遠い球へ踏み込んだ時だけ接地位置を脚の届く範囲に制限する。
      const plant = plants[index]
      delta.subVectors(plant, root.position).clampLength(0, 0.54)
      plant.addVectors(root.position, delta)
      const rise = moving === index ? lift : 0
      foot.set(side * 0.44 + sign * delta.x, 0.108 + rise * 0.1, side * 0.1 + sign * delta.z)
      shoe.rotation.x = -0.13 * rise
      hip
        .set(side * 0.119, -0.54, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      knee.lerpVectors(hip, foot, 0.5)
      knee.x += side * 0.075
      knee.z += 0.23 + (1.46 - body.position.y) * 0.24 + 0.05 * rise
      upperLeg(hip, knee)
      lowerLeg(knee, foot)
    })
  }
  const axes = new T.Vector3(sign, 1, sign)
  const grip = new T.Vector3(),
    free = new T.Vector3()
  function update(time, dt, tossAge, cross, stroke, targetX, handX, reach = 0) {
    grip
      .set(0, near ? 0 : -gripHeight, 0)
      .applyQuaternion(racket.quaternion)
      .add(racket.position)
    const offset = near ? T.MathUtils.lerp(-0.36, 0.2, cross) : T.MathUtils.lerp(0.46, 0.14, cross)
    const x = near ? targetX + offset : grip.x + offset
    if (near) root.position.x = x
    else {
      const nextX = T.MathUtils.damp(root.position.x, x, 10, dt)
      root.position.x = T.MathUtils.clamp(nextX, x - 0.51, x + 0.51)
    }
    const clearance = near ? T.MathUtils.lerp(0.29, 0.59, cross) : 0.59
    const step = Math.max(3.12, -sign * grip.z + clearance)
    root.position.z =
      -sign *
      Math.max(
        step - 0.42,
        T.MathUtils.damp(Math.max(3.12, Math.abs(root.position.z)), step, 15, dt),
      )
    const liftFoot = footwork(dt)
    shadow.position.set(root.position.x, 0.004, root.position.z)
    grip.sub(root.position).multiply(axes)
    const lean = T.MathUtils.clamp(grip.z - 0.7, 0, 1)
    const breath = Math.sin(time * 0.003 + sign) * 0.026
    let leanX = T.MathUtils.clamp((grip.x + offset) * 0.42, -0.45, 0.45)
    if (near) {
      // 表の打点は右斜め前、裏は正面。振り抜きには胸を追従させない。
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
      leanX,
      T.MathUtils.damp(body.position.y || height, height + breath, 14, dt),
      0.09 + lean * 0.43,
    )
    body.rotation.x = 0.36 + lean * 0.32 - 0.08 * stroke
    // 右肩を引いて右足に乗り、インパクトから腰を左へ戻す。
    const forehandTurn = -0.34 + 0.28 * reach + 0.55 * stroke
    const turn = near
      ? T.MathUtils.lerp(forehandTurn, 0.85 - stroke * 0.54, cross)
      : T.MathUtils.lerp(-0.31 + stroke * 0.52, 0.42 - stroke * 0.47, cross)
    body.rotation.y = T.MathUtils.damp(body.rotation.y, turn, 18, dt)
    if (near) {
      // 台の奥で打つときは腕を引き伸ばさず、右肩ごと前に出る。
      const shoulder = free.set(-shoulderX, 0.035, 0).applyQuaternion(body.quaternion).add(body.position)
      const lateral = (grip.x - shoulder.x) ** 2 + (grip.y - shoulder.y) ** 2
      const forward = Math.sqrt(Math.max(0, armLength ** 2 - lateral))
      body.position.z += Math.max(0, grip.z - shoulder.z - forward)
    }
    head.position.copy(joints[1]).applyQuaternion(body.quaternion).add(body.position)
    head.rotation.set(0.12 + lean * 0.09, -0.05, 0)
    arms[0](grip, cross)
    // 空いている手は胸の前に保ち、振り抜きに合わせて引く。
    free.set(0.48 + 0.16 * cross + 0.08 * stroke, -0.08 + 0.11 * stroke,
      0.53 - 0.31 * cross - 0.21 * stroke).add(body.position)
    if (tossAge !== undefined && tossAge < 0.42) {
      // 手のひらを球の下に置き、放したら少し持ち上げて脇に戻す。
      const lift = 0.26 * T.MathUtils.smoothstep(tossAge, 0, 0.12)
      const hand = delta.set(-root.position.x * sign, toss.height(0) - 0.21 + lift, Math.abs(root.position.z) - toss.z)
      free.lerp(hand, 1 - T.MathUtils.smoothstep(tossAge, 0.12, 0.42))
    }
    arms[1](free)
    for (const leg of legs) leg(liftFoot)
  }
  return { update, reset, material }
}
