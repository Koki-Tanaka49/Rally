import * as T from './three.module.js'
import { toss } from './physics.js'

const sphere = new T.SphereGeometry(1, 24, 16)
const up = new T.Vector3(0, 1, 0)
const depth = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: true })

// 下から順に高さと半径。輪郭を全選手で共有し、関節間の長さだけを毎フレーム合わせる。
function profile(points) {
  return new T.LatheGeometry(points.map(([y, r]) => new T.Vector2(r, y)), 24)
}
const shirt = profile([
  [-0.51, 0.01], [-0.51, 0.219], [-0.49, 0.224], [-0.34, 0.19], [-0.2, 0.208],
  [-0.065, 0.258], [0.04, 0.275], [0.113, 0.236], [0.16, 0.106], [0.161, 0.07],
])
const face = profile([
  [-0.176, 0.025], [-0.153, 0.077], [-0.082, 0.119], [-0.013, 0.139],
  [0.093, 0.136], [0.16, 0.094], [0.176, 0.01],
])
const hair = profile([
  [0, 0.111], [0.007, 0.148], [0.059, 0.156], [0.137, 0.129], [0.183, 0.071], [0.189, 0.001],
])
const sleeve = profile([[-0.5, 0.09], [-0.22, 0.105], [0.38, 0.088], [0.5, 0.09], [0.5, 0.06]])
const arm = profile([[-0.5, 0.076], [-0.15, 0.079], [0.36, 0.059], [0.5, 0.058]])
const forearm = profile([[-0.5, 0.054], [-0.32, 0.063], [-0.12, 0.06], [0.32, 0.04], [0.5, 0.041]])
const shorts = profile([[-0.5, 0.129], [-0.25, 0.145], [0.41, 0.131], [0.5, 0.134], [0.5, 0.09]])
const thigh = profile([[-0.5, 0.113], [-0.22, 0.108], [0.32, 0.08], [0.5, 0.075]])
const calf = profile([[-0.5, 0.071], [-0.3, 0.079], [-0.15, 0.08], [0.34, 0.049], [0.5, 0.047]])

// 選手の正面をローカルの+Zに揃える。右手は-X側。
export function athlete(scene, near, racket, gripHeight, shadow, blue = near) {
  const root = new T.Group()
  scene.add(root)
  const sign = near ? -1 : 1
  if (near) root.rotation.y = Math.PI
  // 分割表示では同じ選手を両側から描く。全パーツの透け具合を一緒に切り替える。
  const opacity = { value: near ? 0.38 : 1 }
  function fabric(color, isShirt = false) {
    return new T.ShaderMaterial({
      transparent: near,
      depthWrite: !near,
      uniforms: {
        fill: { value: new T.Color(color) },
        rim: { value: new T.Color(blue ? 0x96eaff : 0xffb9a3) },
        alpha: opacity,
        jersey: { value: isShirt },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vEye;
        varying vec2 local;
        void main() {
          #include <begin_vertex>
          #include <project_vertex>
          vNormal = normalMatrix * normal;
          vEye = -mvPosition.xyz;
          local = position.xy;
        }`,
      fragmentShader: `
        uniform vec3 fill, rim;
        uniform float alpha;
        uniform bool jersey;
        varying vec3 vNormal;
        varying vec3 vEye;
        varying vec2 local;
        void main() {
          vec3 n = normalize(vNormal);
          float edge = pow(1.0 - clamp(dot(n, normalize(vEye)), 0.0, 1.0), 3.0);
          float light = edge * (0.34 + 0.29 * n.y);
          float key = dot(n, vec3(-0.56, 0.76, 0.33));
          vec3 tone = fill * (0.63 + 0.48 * key) + rim * 0.052 * smoothstep(0.55, 1.0, key);
          if (jersey) {
            float seam = abs(local.x) - 0.22 - 0.16 * local.y;
            tone *= 1.0 - 0.64 * smoothstep(-0.01, 0.01, seam);
            tone *= 0.26 + 0.74 * smoothstep(-0.5, -0.2, local.y);
            tone = mix(tone, rim, 0.65 * (1.0 - smoothstep(0.004, 0.012, abs(seam))));
          }
          gl_FragColor = vec4(mix(tone, rim, light), mix(alpha, 1.0, light * 0.7));
          #include <colorspace_fragment>
        }`,
    })
  }
  const teamColor = blue ? 0x1476ff : 0xff1c35
  const team = fabric(teamColor), jersey = fabric(teamColor, true)
  const skin = fabric(blue ? 0x7498bc : 0xbd7962)
  const dark = fabric(blue ? 0x09182d : 0x22192a)
  const trim = fabric(blue ? 0xa6f2ff : 0xffd2b5)
  function part(parent, geometry, material, x, y, z, w = 1, h = 1, d = 1) {
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    if (near) {
      // 背景を描いた後に選手の最前面だけを残し、部位の重なりで濃くなるのを防ぐ。
      const mask = new T.Mesh(geometry, depth)
      mask.renderOrder = 10
      m.renderOrder = 11
      m.add(mask)
    }
    parent.add(m)
    return m
  }
  const oval = (p, ...args) => part(p, sphere, ...args)
  const body = new T.Group(), head = new T.Group()
  root.add(body)
  body.add(head)
  head.position.set(0, 0.362, 0.109)
  head.scale.set(0.86, 0.91, 0.93)
  part(body, shirt, jersey, 0, 0, 0, 1, 1, 0.66)
  oval(body, dark, 0, -0.545, 0, 0.242, 0.146, 0.162)
  oval(body, skin, 0, 0.2, 0.052, 0.093, 0.154, 0.096).rotation.x = 0.28
  oval(body, dark, 0, 0.149, 0, 0.126, 0.037, 0.102)
  part(head, face, skin, 0, 0, 0, 1, 1, 1.11).rotation.x = -0.13
  part(head, hair, dark, 0, -0.007, -0.014, 1, 1, 1.11).rotation.set(-0.66, 0, 0.13)
  oval(head, dark, -0.029, 0.12, 0.063, 0.134, 0.061, 0.121).rotation.z = -0.24
  oval(head, skin, 0, -0.041, 0.142, 0.023, 0.044, 0.031)
  for (const side of [-1, 1]) {
    oval(head, dark, side * 0.054, -0.005, 0.14, 0.041, 0.011, 0.009).rotation.z = side * 0.18
    oval(head, skin, side * 0.135, -0.031, -0.003, 0.02, 0.038, 0.025)
    // 肩から袖へ続く細いパイピング。
    oval(body, trim, side * 0.174, 0.136, 0, 0.088, 0.012, 0.032).rotation.z = -side * 0.36
  }
  const delta = new T.Vector3()
  function limb(shape, material) {
    const m = part(root, shape, material, 0, 0, 0)
    return (a, b) => {
      delta.subVectors(b, a)
      m.position.lerpVectors(a, b, 0.5)
      m.scale.y = delta.length()
      m.quaternion.setFromUnitVectors(up, delta.normalize())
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
    const shoulder = new T.Vector3(),
      joint = new T.Vector3(),
      cuff = new T.Vector3()
    const sleevePart = limb(sleeve, team), upperArm = limb(arm, skin), lowerArm = limb(forearm, skin)
    const cap = oval(root, team, 0, 0, 0, 0.098, 0.095, 0.102)
    const elbow = oval(root, skin, 0, 0, 0, 0.056, 0.056, 0.056)
    const hand = oval(root, skin, 0, 0, 0, 0.089, 0.11, 0.081)
    const thumb = oval(root, skin, 0, 0, 0, 0.046, 0.044, 0.053)
    const bend = new T.Vector3()
    arms.push((target, cross = 0) => {
      shoulder
        .set(side * shoulderX, 0.035, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      cap.position.copy(shoulder)
      hand.position.copy(target)
      thumb.position.copy(target)
      thumb.position.y += 0.071
      thumb.position.x -= side * 0.054
      // 上腕と前腕の長さを揃え、遠い球では肘を伸ばし切って柄に合わせる。
      delta.subVectors(target, shoulder)
      const half = delta.length() / 2
      delta.normalize()
      bend.set(side * 0.72, -1, -0.35 + cross * 1.32)
      bend.addScaledVector(delta, -bend.dot(delta)).normalize()
      joint
        .lerpVectors(shoulder, target, 0.5)
        .addScaledVector(bend, Math.sqrt(Math.max(0, (armLength / 2) ** 2 - half ** 2)))
      elbow.position.copy(joint)
      sleevePart(shoulder, cuff.lerpVectors(shoulder, joint, 0.46))
      upperArm(cuff, joint)
      lowerArm(joint, target)
    })
    const hip = new T.Vector3(),
      knee = new T.Vector3()
    const foot = new T.Vector3()
    const shortLeg = limb(shorts, dark), upperLeg = limb(thigh, skin), lowerLeg = limb(calf, skin)
    const kneecap = oval(root, skin, 0, 0, 0, 0.075, 0.075, 0.075)
    const shoe = new T.Group()
    root.add(shoe)
    shoe.rotation.y = side * 0.36
    oval(shoe, trim, 0, 0.029, 0.074, 0.106, 0.033, 0.236)
    oval(shoe, team, 0, 0.079, 0.074, 0.104, 0.066, 0.224).rotation.x = 0.12
    oval(shoe, dark, 0, 0.114, -0.029, 0.096, 0.079, 0.119)
    const index = legs.length
    legs.push((lift) => {
      // 急に遠い球へ踏み込んだ時だけ接地位置を脚の届く範囲に制限する。
      const plant = plants[index]
      delta.subVectors(plant, root.position).clampLength(0, 0.54)
      plant.addVectors(root.position, delta)
      const rise = moving === index ? lift : 0
      foot.set(side * 0.44 + sign * delta.x, 0.14 + rise * 0.1, side * 0.1 + sign * delta.z)
      shoe.position.set(foot.x, foot.y - 0.14, foot.z)
      shoe.rotation.x = -0.13 * rise
      hip
        .set(side * 0.119, -0.54, 0)
        .applyQuaternion(body.quaternion)
        .add(body.position)
      knee.lerpVectors(hip, foot, 0.5)
      knee.x += side * 0.075
      knee.z += 0.23 + (1.46 - body.position.y) * 0.24 + 0.05 * rise
      kneecap.position.copy(knee)
      shortLeg(hip, cuff.lerpVectors(hip, knee, 0.53))
      upperLeg(cuff, knee)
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
    head.rotation.x = -0.27 - lean * 0.31
    head.rotation.y = -body.rotation.y - 0.05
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
  return { update, reset, opacity }
}
