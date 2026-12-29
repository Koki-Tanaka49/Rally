import * as T from './three.module.js'
import { coat, fluff, shape, tailored } from './models.js'
import { paintName } from './name.js'
import { hinge as gusset, shaped, skinned, standard } from './skeleton.js'
import { settle } from './settle.js'
import { streamer } from './streamer.js'
import { fadePaddle } from './equipment.js'
import { radius, toss } from './physics.js'
import { unreflected } from './picture.js'
import { aura, emotePose, findEmote } from './emotes.js'

export const palmHeight = 0.044
const depth = new T.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: true })

// バイザーの奥で光る表情。粗い発光素子で描き、消えた部分は黒いガラスに見せる。
function drawFace(happy, tired) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 480
  const c = canvas.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, 768, 480)
  c.save()
  c.translate(384, 236)
  c.lineCap = 'round'
  c.lineWidth = 30
  c.strokeStyle = happy === false ? '#7cc4ff' : '#dff4ff'
  for (const side of [-1, 1]) {
    c.save()
    c.translate(side * 122, -14)
    c.scale(side, 1)
    c.beginPath()
    if (happy) {
      c.moveTo(-46, 22)
      c.quadraticCurveTo(0, -62, 46, 22)
    } else if (happy === false) {
      c.moveTo(-46, -26)
      c.quadraticCurveTo(-16, 14, 46, 18)
    } else if (tired) {
      // まぶたが落ちて、目尻が下がる。
      c.moveTo(-42, -4)
      c.lineTo(40, 22)
      c.lineWidth = 40
    } else {
      c.moveTo(-7, -38)
      c.lineTo(7, 38)
      c.lineWidth = 44
    }
    c.stroke()
    c.restore()
  }
  if (happy !== undefined) {
    c.beginPath()
    c.moveTo(-46, happy ? 74 : 104)
    c.quadraticCurveTo(0, happy ? 132 : 66, 46, happy ? 74 : 104)
    c.lineWidth = 18
    c.stroke()
  }
  c.restore()
  c.fillStyle = '#000000a8'
  for (let i = 0; i < 768; i += 8) c.fillRect(i, 0, 2.4, 480)
  for (let i = 0; i < 480; i += 8) c.fillRect(0, i, 768, 2.4)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  return texture
}
{
  for (const geometry of [shape('visor'), shape('visor.lite')]) {
    const { position } = geometry.attributes
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i++) {
      uv[2 * i] = 0.5 + position.getX(i) / 0.36
      uv[2 * i + 1] = 0.5 + (position.getY(i) + 0.012) / 0.225
    }
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
}
// 背中の装甲に入れる印刷。両脇の点検表示は細かな文字でそれらしく見せる。
function backPrint(number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  c.fillStyle = '#f4f7fa'
  c.textAlign = 'center'
  paintName(c, 'italic 900', 62, 308, 372, 260)
  c.font = '900 84px Arial, sans-serif'
  c.fillText(number, 716, 380)
  c.fillStyle = '#23282f'
  c.font = '700 19px Arial, sans-serif'
  c.fillText('SERVO UNIT', 372, 590)
  c.fillText('R-' + number, 650, 590)
  c.font = '500 13px Arial, sans-serif'
  c.fillText('DO NOT OPEN IN PLAY', 372, 610)
  c.fillText('TABLE TENNIS SYSTEM', 650, 610)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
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
// 屋外では、体が空の光をさえぎるぶんだけ、足元の広い範囲をやわらかく暗くする。
const around = new T.PlaneGeometry(2.5, 2.1).rotateX(-Math.PI / 2)
const veil = new T.MeshBasicMaterial({ map: footShadow, transparent: true, depthWrite: false, visible: false })
export function shadeAround(strength) {
  veil.opacity = strength
  veil.visible = strength > 0
}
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
const firstPrint = backPrint('01'), secondPrint = backPrint('02')
const faces = { ready: drawFace(), happy: drawFace(true), sad: drawFace(false), tired: drawFace(undefined, true) }
const robot = shaped()

export function athlete(scene, near, racket, gripHeight, blue = near) {
  const root = new T.Group()
  scene.add(root)
  const sign = near ? -1 : 1
  if (near) root.rotation.y = Math.PI
  const options = { transparent: near, depthWrite: !near }
  const team = blue ? 0x0b3fa8 : 0xa80d18
  const lamp = blue ? 0x5fc8ff : 0xff6a4a
  const skin = () => coat(team, { glow: lamp, ...options })
  const armor = skin()
  const plated = () => coat(team, { glow: lamp, decal: blue ? firstPrint : secondPrint, ...options })
  // 画面上で球に重なる部位だけを薄くする。分割画面では視点ごとに投影し直す。
  const panels = [], furs = []
  const target = new T.Vector3(), center = new T.Vector3(), ballAt = new T.Vector3(), eye = new T.Vector3()
  /** ラケットの向こうに球があるほど小さくなる、不透明さ。 */
  function clearance(camera) {
    racket.children[0].getWorldPosition(center)
    const near = center.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)), far = ballAt.distanceTo(eye)
    const span = 0.42 / near / Math.tan(camera.fov * Math.PI / 360) * camera.zoom
    center.project(camera)
    const apart = Math.hypot((center.x - target.x) * camera.aspect, center.y - target.y) / span
    return 1 - 0.72 * (1 - T.MathUtils.smoothstep(apart, 0.85, 1.25)) * T.MathUtils.smoothstep(far - near, 0.1, 0.5)
  }
  /** own は、この選手の目から見ているとき1。胴と頭は影だけ残し、腕とラケットを見せる。目が体から離れるほど0に近づき、全身が現れる。 */
  function focus(camera, ball, foreground, own = 0) {
    if (foreground) target.copy(ball.getWorldPosition(ballAt)).project(camera)
    // 決め動作では体が目の前を横切るので、腕もラケットも見せない。
    const away = own && busy
    const whole = 1 - T.MathUtils.smoothstep(own, 0.62, 0.93)
    if (racket) {
      racket.children[0].visible = !away || whole > 0
      fadePaddle(racket, own ? away ? whole : T.MathUtils.lerp(clearance(camera), 1, whole) : undefined)
    }
    glowing.visible = doze.visible = whole > 0.5
    for (const mesh of panels) {
      let opacity = 1
      if (foreground && !(racket && !racket.visible && mesh.userData.striking)) {
        (mesh.userData.bone ?? mesh).getWorldPosition(center).project(camera)
        const distance = Math.hypot((center.x - target.x) * camera.aspect, center.y - target.y)
        // 目の前の腕は大きく映るので、早めに透かし始める。
        opacity = 0.22 + 0.78 * T.MathUtils.smoothstep(distance, 0.13 - 0.045 * whole, 0.36 - 0.13 * whole)
      }
      if (own && (away || !mesh.userData.arm)) opacity *= whole
      mesh.material.opacity = opacity
      // 胴のない所に肩だけが浮かないよう、つながった腕は肘から先だけにする。
      if (mesh.material.userData.bare) mesh.material.userData.bare.value = away ? 0 : 1 - whole
      // 奥行きの下描きが要るのは透けている間だけ。
      mesh.material.depthWrite = opacity === 1
      // ほとんど見えない体が、その奥のラケットを切り抜かないようにする。
      mesh.children[0].visible = opacity > 0.2 && opacity < 1
    }
  }
  // 部品を取り付ける台座。着ているアバターの部品をここへ載せ替える。
  const slots = []
  function part(parent, name, x = 0, y = 0, z = 0, paint) {
    const mount = new T.Group()
    mount.position.set(x, y, z)
    mount.userData.arm = /^(forearm|elbow|palm|finger|thumb)/.test(name)
    parent.add(mount)
    slots.push({ mount, name, paint })
    return mount
  }
  function cover(mount, mesh, bone) {
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData = { ...mount.userData, bone }
    if (mount.userData.quiet) {
      mesh.castShadow = false
      unreflected(mesh)
    }
    if (near) {
      panels.push(mesh)
      const mask = mesh.isSkinnedMesh ? new T.SkinnedMesh(mesh.geometry, depth) : new T.Mesh(mesh.geometry, depth)
      if (bone) {
        mask.bind(mesh.skeleton, new T.Matrix4())
        mask.frustumCulled = false
      }
      mask.renderOrder = 10
      mesh.renderOrder = 11
      mesh.add(mask)
    }
    if (outfit?.maps) for (const hair of fluff(mesh, team, outfit.maps, lamp)) {
      unreflected(hair)
      if (near) hair.renderOrder = 12
      mesh.add(hair)
      furs.push(hair)
    }
    mount.add(mesh)
  }
  const suits = new T.Group(), limbs = { arm: [], leg: [] }
  root.add(suits)
  let outfit, streamers = [], glass, fabric, form = robot
  /** 見た目を着替える。outfit は looks.js の outfit() が返すもので、省くと標準のロボットになる。 */
  function wear(next) {
    if (outfit === next && panels.dressed) return
    outfit = next
    for (const { mount } of slots) {
      for (const mesh of mount.children) if (mesh.isMesh && mesh.material !== armor) mesh.material.dispose()
      mount.clear()
    }
    for (const { mesh, bones } of streamers) {
      root.remove(mesh, ...bones)
      mesh.skeleton.dispose()
      if (mesh.material !== fabric) mesh.material.dispose()
    }
    for (const { children: [mesh] } of suits.children) {
      mesh.skeleton.dispose()
      if (mesh.material !== fabric) mesh.material.dispose()
    }
    suits.clear()
    fabric?.dispose()
    for (const hair of furs) {
      hair.geometry.dispose()
      hair.material.dispose()
    }
    furs.length = 0
    panels.length = 0
    panels.dressed = true
    streamers = []
    const look = outfit?.look
    // 大きさが違っても、ラケットを握る手だけは同じ大きさに保つ。
    form = look?.form ?? robot
    root.scale.setScalar(form.size)
    for (const hand of hands) hand.scale.set(-1, 1, 1).divideScalar(form.size)
    // 手前の選手は部位ごとに透けるので、材質も部位ごとに持つ。
    const dye = () => tailored(team, outfit.maps, { glow: lamp, ...options })
    fabric = outfit && dye()
    glass = new T.MeshPhysicalMaterial({
      color: 0x030405, roughness: 0.09, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveIntensity: look?.face?.light ?? 2.6, ...options,
    })
    for (const { mount, name, paint } of slots) {
      const geometry = outfit ? outfit.shapes[name] : shape(name)
      if (!geometry) continue
      const material = name === 'visor' ? glass : outfit ? (near ? dye() : fabric) : paint?.() ?? (near ? skin() : armor)
      const mesh = new T.Mesh(geometry, material)
      // アバターの手足は左側として作ってある。
      if (outfit && mount.userData.right) mesh.scale.x = -1
      cover(mount, mesh)
    }
    // 継ぎ目のない服と肌。腕と脚は左の形を裏返して右にも使う。
    for (const name of ['trunk', 'arm', 'leg']) for (const right of name === 'trunk' ? [false] : [false, true]) {
      const geometry = outfit?.shapes[name]
      if (!geometry) continue
      const mesh = skinned(name, geometry, near ? dye() : fabric, body, limbs, form, right)
      const mount = new T.Group()
      mount.userData.arm = name === 'arm'
      mount.userData.striking = name === 'arm' && right
      suits.add(mount)
      cover(mount, mesh, name === 'trunk' ? body : limbs[name][right ? 0 : 1].lower)
    }
    if (outfit) for (const [name, chain] of Object.entries(outfit.chains)) {
      const strip = streamer(root, chain.anchor === 'head' ? head : body, body, chain, outfit.shapes[name], near ? dye() : fabric)
      cover(root, strip.mesh, strip.bones[strip.bones.length >> 1])
      streamers.push(strip)
    }
    express()
  }
  const body = new T.Group(), head = new T.Group(), hands = []
  const snooze = new T.Sprite(sleepMaterial)
  snooze.visible = false
  const doze = new T.Group(), glowing = new T.Group()
  doze.add(snooze)
  scene.add(glowing)
  let busy = false
  root.add(body, head, doze)
  part(head, 'head')
  part(head, 'visor')
  function express(won, tired) {
    // 常にマップを割り当て、初得点でシェーダーを作り直さない。
    const mood = won === undefined ? (tired ? 'tired' : 'ready') : won ? 'happy' : 'sad'
    glass.emissiveMap = (outfit?.faces ?? faces)[mood]
    // 顔に画面のないアバターは、目や紋の光の強さで感情を見せる。
    if (!outfit) return
    const heat = { ready: 1, happy: 1.7, sad: 0.25, tired: 0.5 }[mood]
    for (const material of near ? panels.map(mesh => mesh.material) : [fabric]) if (material.userData.heat) material.userData.heat.value = heat
  }
  part(body, 'torso', 0, 0, 0, plated)
  part(body, 'pelvis')
  const delta = new T.Vector3()
  const basis = new T.Matrix4(), along = new T.Vector3(), outward = new T.Vector3()
  // +Y は肩または腰側、+X はヒンジ軸。関節は胴側の端に付ける。
  function limb(cover, hinged, kind, right) {
    const link = new T.Group()
    root.add(link)
    const joint = part(link, hinged), shell = part(link, cover)
    joint.userData.right = shell.userData.right = right
    const move = (a, b, hinge) => {
      link.position.lerpVectors(a, b, 0.5)
      const span = along.subVectors(a, b).length()
      // 打点が腕の長さを超える一瞬は、関節を離さず部品を伸ばす。
      link.scale.y = Math.max(1, span / form[kind])
      joint.position.y = span / 2 / link.scale.y
      along.normalize()
      outward.crossVectors(hinge, along).normalize()
      link.quaternion.setFromRotationMatrix(basis.makeBasis(hinge, along, outward))
    }
    move.link = link
    return move
  }
  const direction = new T.Vector3(), pole = new T.Vector3()
  // ひじとひざの向きを、前のコマからどれだけ残すか。手が肩のそばを通るときに、関節が一瞬で反転するのを防ぐ。
  let keep = 0, drawnAt
  function flow(time) {
    const gap = (time - drawnAt) / 1000
    keep = gap >= 0 && gap < 0.2 ? Math.exp(-gap * 26) : 0
    drawnAt = time
  }
  // 2本の等長リンクで目標に届く曲げ量を求める。伸び切っても曲げ面の法線は保つ。
  function chain([proximal, joint], [distal, middle], right, kind) {
    const upper = limb(proximal, joint, kind, right)
    const lower = limb(distal, middle, kind, right)
    const mid = new T.Vector3(), hinge = new T.Vector3(1, 0, 0)
    const axis = new T.Vector3(), before = new T.Vector3()
    const bones = gusset(root, kind, right)
    bones.upper = upper.link
    bones.lower = lower.link
    limbs[kind].push(bones)
    const settled = new T.Vector3(), heading = new T.Vector3(), aimed = new T.Vector3(), carried = new T.Vector3(), swung = new T.Quaternion()
    let solvedAt
    return (start, end, bend) => {
      if (solvedAt !== drawnAt) {
        before.copy(settled)
        aimed.copy(heading)
      }
      solvedAt = drawnAt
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
      if (keep && before.lengthSq()) {
        // 手足の向きが変わった分だけ前の曲げ向きも回してから、新しい向きへ寄せる。
        carried.copy(before).applyQuaternion(swung.setFromUnitVectors(aimed, direction))
        const turn = Math.atan2(delta.crossVectors(carried, pole).dot(direction), carried.dot(pole))
        pole.copy(carried).applyAxisAngle(direction, turn * (1 - keep))
      }
      settled.copy(pole)
      heading.copy(direction)
      mid.lerpVectors(start, end, 0.5).addScaledVector(pole, Math.sqrt(Math.max(0, form[kind] ** 2 - half ** 2)))
      axis.crossVectors(direction, pole).normalize()
      // 前後のあるアバターの手足は、ひじの内側とひざを必ず曲がる向きに合わせる。
      if (outfit ? kind === 'leg' : axis.dot(hinge) < 0) axis.negate()
      hinge.copy(axis)
      upper(start, mid, hinge)
      lower(mid, end, hinge)
      if (suits.children.length) bones.draw(body, bones.upper)
      return mid
    }
  }
  // 踏み替える足だけを動かす。接地点はコート座標に保存する。
  const plants = [new T.Vector3(), new T.Vector3()]
  const goals = [new T.Vector3(), new T.Vector3()]
  const start = new T.Vector3()
  let planted = false, moving = -1, progress = 0, stride = 0.135
  const balance = new T.Vector3()
  let setup = 1
  function servePose(age, dt) {
    const target = age === undefined ? 0 : 1 - T.MathUtils.smoothstep(age, 0.28, 0.74)
    setup = target > setup ? T.MathUtils.damp(setup, target, 18, dt) : target
    return setup
  }
  // 立ち位置、腰、体のひねり、首、空いた手の順に、急な動きをならす。
  const ground = new T.Vector3(), posture = new T.Vector3(), gaze = new T.Vector3()
  const easeGround = settle(), easeHips = settle(), easePosture = settle(), easeGaze = settle(), easeFree = settle()
  function reset() {
    for (const ease of [easeGround, easeHips, easePosture, easeGaze, easeFree]) ease.reset()
    setup = 1
    planted = false
    moving = -1
  }
  function footwork(dt, phase, direction) {
    const pace = form.size * form.stride
    // 空中で着地点を決め、踏み込んだ足は腰が沈みきるまでコートに固定する。
    if (phase >= 0.55 && phase < 0.89) {
      moving = -1
      if (phase < 0.76) {
        for (let i = 0; i < 2; i++) {
          const side = 2 * i - 1
          const lead = side === -direction
          plants[i].set(root.position.x + pace * sign * side * (lead ? 0.56 : 0.39), 0,
            root.position.z + pace * sign * (lead ? 0.19 : -0.29))
        }
      }
      return 0
    }
    for (let i = 0; i < 2; i++) {
      const side = (2 * i - 1) * sign
      // 足は腰の真下を挟む位置へ置き直す。上体だけが横へ流れた立ち方を続けない。
      goals[i].set(root.position.x + sign * form.size * balance.x + pace * side * (0.425 - 0.085 * setup), 0,
        root.position.z + sign * form.size * balance.z + pace * side * (0.1 + 0.108 * setup))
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
      // 大きく走る一歩は速く、立ち位置を整える小さな一歩はゆっくり運ぶ。
      stride = T.MathUtils.lerp(0.2, 0.135, T.MathUtils.smoothstep(Math.max(left, right), 0.16, 0.42))
    }
    progress = Math.min(1, progress + dt / stride)
    plants[moving].lerpVectors(start, goals[moving], T.MathUtils.smootherstep(progress, 0, 1))
    if (progress === 1) moving = -1
    return Math.sin(progress * Math.PI) ** 2
  }
  const spin = new T.Quaternion(), carry = new T.Quaternion()
  const depthAxis = new T.Vector3(0, 0, 1)
  const lateralAxis = new T.Vector3(1, 0, 0)
  const fold = new T.Euler(0, 0, 0, 'YXZ')
  const rod = new T.Vector3()
  const gear = () => racket.children[0].children.find(part => part.visible)?.name
  let leanTo = 0, yaw = 0, pitch = 0, turnY = 0, stanceHeight = 0, weary = 0, pant = 0
  // 決め動作の間は、ラケットの向きを選手の座標で扱う。
  let acting = false
  const arms = [], legs = []
  const shaft = new T.Vector3(), reachOut = new T.Vector3(), palmSide = new T.Vector3(), wristEnd = new T.Vector3()
  const sleepSide = blue && !near ? 1 : -1
  for (const side of [-1, 1]) {
    const index = legs.length
    const shoulder = new T.Vector3(), bend = new T.Vector3()
    const arm = chain(['upperArm', 'shoulder'], ['forearm', 'elbow'], side < 0, 'arm')
    const hand = new T.Group()
    root.add(hand)
    hands.push(hand)
    // 手の部品は左右が逆に作られているので、親指が正しい側へ来るよう鏡映する。
    hand.scale.x = -1
    part(hand, 'palm')
    // 指は3節。根元から順に曲げ、柄を巻き込む。
    const fingers = [0.060, 0.050, 0.036].reduce((chain, z, i) => {
      const row = new T.Group()
      row.position.z = z
      ;(chain.at(-1) ?? hand).add(row)
      part(row, 'finger' + i)
      return [...chain, row]
    }, [])
    const thumb = new T.Group(), tip = new T.Group()
    thumb.position.set(-side * 0.058, 0.002, 0.004)
    tip.position.z = 0.056
    hand.add(thumb)
    thumb.add(tip)
    part(thumb, 'thumb')
    part(tip, 'thumbTip')
    // 指の影と映り込みは手のひらに紛れて見分けがつかない。
    for (const digit of [fingers[0], thumb]) digit.traverse(mount => { mount.userData.quiet = true })
    if (side < 0) hand.traverse(mount => { mount.userData.striking = true })
    const twirl = new T.Quaternion()
    let grasped = 0
    // 前腕の延長に手首を置き、棒を持つ手は手のひらと指のあいだに棒を通す。
    function grasp({ palm, reach, pull = 0.7, rod, radius = 0, follow = 0, flat, about }) {
      // 手の長さぶん手前に手首を仮置きし、前腕の来る向きを見積もる。
      const scale = 1 / form.size
      wristEnd.subVectors(shoulder, hand.position).setLength(scale * (flat ? 0.3 : follow ? 0.1 : 0)).add(hand.position)
      const mid = arm(shoulder, wristEnd, bend)
      reachOut.subVectors(hand.position, mid).normalize()
      if (reach) reachOut.lerp(delta.set(...reach), pull).normalize()
      palmSide.set(...palm)
      let tilt = 0
      if (rod) {
        shaft.copy(rod)
        palmSide.addScaledVector(shaft, -palmSide.dot(shaft)).normalize()
        // 親指が棒の先を向く握り。棒と前腕の角度は、斜めに握る分と手首の曲げで分け合う。
        delta.crossVectors(palmSide, shaft).multiplyScalar(-side)
        // 柄をまわり込む向きから腕が来るときは、手首を返しきらず握る位置を回す。
        if (follow && !flat) {
          delta.addScaledVector(reachOut, follow).addScaledVector(shaft, -follow * reachOut.dot(shaft)).normalize()
          // 柄を握り直す回転も、前のコマから少しずつ進める。
          twirl.copy(about).invert()
          delta.applyQuaternion(twirl)
          const aim = Math.atan2(delta.x, delta.z)
          grasped = keep ? grasped + Math.atan2(Math.sin(aim - grasped), Math.cos(aim - grasped)) * (1 - keep) : aim
          delta.set(Math.sin(grasped), 0, Math.cos(grasped)).applyQuaternion(twirl.invert())
          palmSide.crossVectors(shaft, delta).multiplyScalar(-side)
        }
        const slant = T.MathUtils.clamp(0.5 * Math.atan2(reachOut.dot(shaft), Math.max(0, reachOut.dot(delta))), -0.4, 0.4)
        if (flat) {
          // 指は面に沿わせたまま、面へ斜めに来る腕に合わせて手のひらを起こす。
          const steep = palmSide.dot(reachOut)
          reachOut.addScaledVector(palmSide, -steep).addScaledVector(shaft, 0.35)
          tilt = T.MathUtils.clamp(0.55 * Math.atan2(steep, reachOut.length()), -0.8, 0.8)
          reachOut.normalize()
          hand.position.addScaledVector(palmSide, -0.037 * scale).addScaledVector(reachOut, -0.16 * scale)
          delta.copy(palmSide)
          palmSide.multiplyScalar(Math.cos(tilt)).addScaledVector(reachOut, -Math.sin(tilt))
          reachOut.multiplyScalar(Math.cos(tilt)).addScaledVector(delta, Math.sin(tilt))
          hand.position.addScaledVector(reachOut, -0.06 * scale)
        }
        else reachOut.copy(delta).multiplyScalar(Math.cos(slant)).addScaledVector(shaft, Math.sin(slant))
      } else palmSide.addScaledVector(reachOut, -palmSide.dot(reachOut)).normalize()
      shaft.crossVectors(palmSide, reachOut)
      hand.quaternion.setFromRotationMatrix(basis.makeBasis(shaft, palmSide, reachOut))
      // 握るほど、親指を外側から指の上へ寄せる。
      thumb.rotation.y -= side * 0.86 * thumb.rotation.x
      if (!rod) return
      if (flat) {
        // 幅の広いスリッパは、かかとを4本の指と親指で挟む。
        fingers[0].rotation.x = 0.04 + tilt
        fingers[1].rotation.x = fingers[2].rotation.x = -0.04
        thumb.position.set(-side * 0.036, 0.05, 0.03)
        thumb.scale.z = 1.3
        thumb.rotation.set(-1.2 + tilt, side * 0.1, 0)
        tip.rotation.x = 1.15
        return
      }
      const thick = radius > 0.03
      if (thick) hand.position.addScaledVector(rod, 0.06 * scale)
      hand.position.addScaledVector(palmSide, scale * (thick ? -0.06 : -0.03 - radius)).addScaledVector(reachOut, scale * (thick ? -0.016 : -0.045))
      if (!thick) return
      // 太い柄は、指の付け根を起こして側面を越え、指先と親指を正面へ回す。
      fingers[0].position.y = 0.014
      fingers[0].rotation.x = -1.25
      fingers[1].rotation.x = -0.25
      fingers[2].rotation.x = -1.55
      fingers[2].scale.z = 1.35
      thumb.position.set(-side * 0.056, 0.048, -0.037)
      thumb.rotation.set(-1.45, 0, 0)
      tip.rotation.x = 1.3
      tip.scale.z = 1.35
    }
    arms.push((target, cross, open, tuck, sleep, hold) => {
      const armed = side < 0 && racket && !hold
      shoulder.set(side * form.shoulder[0], form.shoulder[1], 0).applyQuaternion(body.quaternion).add(body.position)
      // 面を返す途中はひじを外へ張り、腕と曲げ向きが一直線になって裏返るのを避ける。
      const across = 4 * cross * (1 - cross)
      bend.set(side * (0.72 + 0.7 * across), -1 + 0.8 * across, -0.35 + cross * 1.32)
      if (tuck) bend.lerp(delta.set(side, -0.55, -0.2).applyQuaternion(body.quaternion), tuck)
      if (sleep) bend.lerp(delta.set(sleepSide, 0.08, 0.58), sleep)
      const curl = 1 - open
      // 用具を持ち替えたときに、前の握りの形を残さない。
      fingers[0].position.y = 0
      fingers[2].scale.z = thumb.scale.z = tip.scale.z = 1
      thumb.position.set(-side * 0.058, 0.002, 0.004)
      fingers[0].rotation.x = -0.12 - 1.05 * curl
      fingers[1].rotation.x = -0.10 - 1.42 * curl
      fingers[2].rotation.x = -0.08 - 0.92 * curl
      thumb.rotation.set(-0.95 * curl, -side * (0.72 - 0.30 * curl), 0)
      tip.rotation.x = -0.12 - 0.85 * curl
      hand.position.copy(target)
      if (armed) {
        hand.quaternion.copy(racket.quaternion)
        if (near && !acting) hand.quaternion.premultiply(root.quaternion)
        if (racket.visible) {
          rod.set(0, 1, 0).applyQuaternion(hand.quaternion)
          const palm = delta.set(0, 0, -1).applyQuaternion(hand.quaternion).toArray()
          grasp({ palm, rod, radius: 0.036, follow: 2.5, flat: gear() === 'slipper', about: hand.quaternion })
        } else hand.rotateX(-Math.PI / 2)
      } else grasp(hold)
      wristEnd.set(0, 0, -0.082 / form.size).applyQuaternion(hand.quaternion).add(hand.position)
      arm(shoulder, armed && !racket.visible ? target : wristEnd, bend)
    })
    const hip = new T.Vector3(), leg = chain(['thigh', 'hip'], ['shin', 'knee'], side < 0, 'leg')
    const shoe = new T.Group(), foot = shoe.position
    root.add(shoe)
    const contact = new T.Mesh(sole, new T.MeshBasicMaterial({
      map: footShadow, transparent: true, depthWrite: false,
    }))
    root.add(contact)
    const hull = index ? undefined : new T.Mesh(around, veil)
    if (hull) root.add(hull)
    part(shoe, 'shoe').userData.right = side < 0
    legs.push((lift, tuck, sleep, air = 0, airborne, loose = 0, toes) => {
      const plant = plants[index]
      const rise = moving === index ? lift : 0
      hip.set(side * form.hip[0], form.hip[1], 0).applyQuaternion(body.quaternion).add(body.position)
      foot.subVectors(plant, root.position).multiply(axes).divideScalar(form.size)
      foot.y = 0.108 + rise * 0.115
      // 急な切り返しで脚が届かなくなるときだけ、接地点を腰側へ引き寄せる。
      const reach = Math.sqrt(Math.max(0, (2 * form.leg) ** 2 - (foot.y - hip.y) ** 2))
      delta.set(foot.x - hip.x, 0, foot.z - hip.z)
      if (!tuck && delta.lengthSq() > reach ** 2) {
        delta.setLength(reach)
        foot.x = hip.x + delta.x
        foot.z = hip.z + delta.z
        plant.set(foot.x, 0, foot.z).multiply(axes).multiplyScalar(form.size).add(root.position).setY(0)
      }
      if (tuck) {
        if (sleep) delta.set(side * 0.125, -1.22 + side * 0.045, 0.09)
        else delta.set(side * 0.19, -0.81 + side * 0.11, 0.22 + side * 0.17)
        legwise(side, delta).applyQuaternion(body.quaternion).add(body.position)
        foot.lerp(delta, tuck)
      }
      // 床を離れた足は、胴の中心からの位置へ運ぶ。
      // 脚の太い体であぐらをかくと、すねが重なって埋まる。足を交差させず、ひざを外へ開いて座る。
      const sit = air && form.apart && loose * T.MathUtils.smoothstep(-side * airborne[0], -0.02, 0.12) * T.MathUtils.smoothstep(airborne[2], 0.1, 0.3)
      if (air) {
        delta.set(...airborne)
        if (sit) delta.x = T.MathUtils.lerp(delta.x, side * Math.max(side * delta.x, form.apart), sit)
        foot.lerp(legwise(side, delta).add(body.position), air)
      }
      shoe.rotation.set(-0.19 * rise, side * 0.22, 0)
      if (tuck) shoe.quaternion.slerp(body.quaternion, tuck)
      if (air) shoe.quaternion.slerp(body.quaternion, 0.75 * air).multiply(carry.setFromAxisAngle(lateralAxis, toes[index] * air))
      contact.position.set(foot.x, 0.004 - scene.position.y / form.size, foot.z + 0.055)
      contact.material.opacity = (1 - Math.max(tuck, air)) * (0.9 - 0.45 * rise)
      hull?.position.set(body.position.x, 0.003 - scene.position.y / form.size, body.position.z)
      bend.set(side * (0.36 * (1 - sleep) + 2.2 * (sit || 0)), 0, 1)
      if (tuck) bend.lerp(delta.copy(bend).applyQuaternion(body.quaternion), tuck)
      leg(hip, foot, bend)
    })
  }
  const axes = new T.Vector3(sign, 1, sign)
  // 標準の体で書いた手足の位置を、付け根からの距離の比で、いまの体型に移す。
  const socket = new T.Vector3(), upright = new T.Quaternion()
  function legwise(side, at) {
    if (form === robot) return at
    return at.sub(socket.set(side * standard.hip[0], standard.hip[1], 0)).multiplyScalar(form.stride).add(socket.set(side * form.hip[0], form.hip[1], 0))
  }
  /** at は胴の中心からの位置。turned は胴の回転で、at がすでに胴の向きなら省く。 */
  function armwise(side, at, turned = upright) {
    if (form === robot) return at
    at.sub(socket.set(side * standard.shoulder[0], standard.shoulder[1], 0).applyQuaternion(turned)).multiplyScalar(form.reach)
    // 頭の大きい体では、掲げた手をまっすぐ上へ伸ばして、頭の上へ逃がす。
    const raised = form.loft && T.MathUtils.smoothstep(at.y, 0.12, 0.32)
    if (raised) at.set(at.x * (1 - 0.35 * raised), at.y + form.loft * raised, at.z * (1 - 0.45 * raised))
    at.add(socket.set(side * form.shoulder[0], form.shoulder[1], 0).applyQuaternion(turned))
    if (!form.girth) return at
    // 太い胴の内側に入った手は、表面まで押し出す。
    carry.copy(turned).invert()
    at.applyQuaternion(carry)
    const inside = Math.hypot(at.x / form.girth[0], at.z / form.girth[1])
    if (inside < 1 && at.y < form.shoulder[1] && at.y > form.hip[1] - 0.12) {
      if (at.z > -0.02) at.z = Math.max(at.z, form.girth[1] * Math.sqrt(1 - Math.min(1, (at.x / form.girth[0]) ** 2)))
      else at.x = side * form.girth[0] * Math.sqrt(1 - Math.min(1, (at.z / form.girth[1]) ** 2))
    }
    return at.applyQuaternion(turned)
  }
  // 背丈や頭の大きさが違うと、同じ振り付けでもラケットが床や頭に当たる。当たる分だけ手をよける。
  const middle = new T.Vector3(), across = new T.Vector3(), gap = new T.Vector3()
  function shun(at, nearest, thick, w) {
    const way = nearest.sub(head.position)
    // 顔の前に来た分は、離れていても正面から見ると顔を隠すので、横や上へ逃がす。
    if (way.z > 0) way.z *= 0.45
    const far = way.length(), short = form.skull + thick - far
    if (short > 0 && far > 1e-3) at.addScaledVector(way, (short / far) * w)
  }
  function dodge(at, turn, w = 1) {
    if (form === robot || !racket.visible) return at
    const blade = 0.31 / form.size
    rod.set(0, gripHeight / form.size, 0).applyQuaternion(turn)
    across.set(0, 0, 1).applyQuaternion(turn)
    // 柄の線と面の円で、頭の中心に最も近い点を頭の半径まで離す。
    const along = T.MathUtils.clamp(gap.copy(head.position).sub(at).dot(rod) / rod.lengthSq(), -0.52, 0.4)
    shun(at, gap.copy(at).addScaledVector(rod, along), 0.04, w)
    middle.copy(at).add(rod)
    gap.copy(head.position).sub(middle)
    shun(at, gap.addScaledVector(across, -gap.dot(across)).clampLength(0, blade).add(middle), 0.03, w)
    middle.copy(at).add(rod)
    const butt = at.y - 0.52 * rod.y
    const low = Math.min(middle.y - blade * Math.sqrt(1 - across.y * across.y), butt)
    at.y += Math.max(0, 0.04 - low) * w
    return at
  }
  const stand = foot => delta.set((Math.abs(foot[0]) < 1e-6 ? 0 : foot[0]) * form.stride, 0, foot[1] * form.stride)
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
    point.lerp(armwise(side, delta).applyQuaternion(body.quaternion).add(body.position), dance || shrug || tuck)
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
  function update(time, dt, ball, tossAge, cross, stroke, targetX, handX, reach = 0, tumble = 0, load = 0, finish = 0, stretch = 0, appeal, fatigue = 0) {
    // 疲れるほど腰が落ちて前かがみになり、肩で息をする。
    flow(time)
    root.rotation.y = facing
    weary = T.MathUtils.damp(weary, fatigue, 5, dt)
    pant = (pant + dt * 9) % (2 * Math.PI)
    grip
      .set(0, near ? 0 : -gripHeight, 0)
      .applyQuaternion(racket.quaternion)
      .add(racket.position)
    // 腕の短い体は、そのぶん打点の近くに立つ。
    const { size, reach: far } = form, arm = size * far
    const offset = arm * (near ? T.MathUtils.lerp(-0.36, 0.2, cross) : T.MathUtils.lerp(0.46, 0.14, cross))
    const lift = setup ? T.MathUtils.smoothstep(tossAge, 0, 0.22) : 0
    // 左手を球の真下に置ける位置に立つ。面を返しても軸足を動かさない。
    const x = T.MathUtils.lerp((targetX ?? grip.x) + offset, -sign * 0.41 * arm, setup)
    const hipsX = x - 0.42 * stretch
    if (targetX !== undefined) ground.x = hipsX
    else {
      const nextX = T.MathUtils.damp(ground.x, hipsX, 10, dt)
      // 飛び込みではラケットだけ先に届かせ、打球後に腰が追いつく。
      const lag = 0.51 + 0.4 * T.MathUtils.smoothstep(Math.abs(tumble), 0, 0.18)
      ground.x = T.MathUtils.lerp(T.MathUtils.clamp(nextX, hipsX - lag, hipsX + lag), hipsX, setup)
    }
    const clearance = arm * (near ? T.MathUtils.lerp(0.29, 0.59, cross) : 0.59)
    const step = Math.max(3.12, -sign * grip.z + clearance)
    ground.z =
      -sign *
      Math.max(
        step - 0.42,
        T.MathUtils.damp(Math.max(3.12, Math.abs(ground.z)), step, 15, dt),
      )
    ground.z = T.MathUtils.lerp(ground.z, -sign * (toss.z + 0.81 * arm), setup)
    // 飛び込みは回転と同じ時間で進むので、遅らせない。
    const rush = tumble ? 600 : 70
    easeGround(root.position.copy(ground), dt, rush, 15)
    const pose = poseAt(time, appeal, tumble)
    const { flipping, phase, dance, shrug, sleep, tuck, land } = pose
    const direction = flipping ? 0 : Math.sign(tumble)
    const liftFoot = footwork(dt, phase, direction)
    grip.sub(root.position).multiply(axes).divideScalar(size)
    const lean = T.MathUtils.clamp(grip.z - 0.7 * far, 0, 1)
    const breath = Math.sin(time * 0.003 + sign) * 0.026 + weary * (0.055 * Math.sin(pant) - 0.17)
    let leanX = T.MathUtils.clamp((grip.x + offset / size) * 0.42, -0.45, 0.45)
    if (near) {
      // 右構えの打点は右斜め前、左構えは正面。振り抜きには胸を追従させない。
      const readyGap = T.MathUtils.lerp(0.75, -0.47, cross)
      const hitGap = T.MathUtils.lerp(0.64, -0.08, cross)
      const target = (ground.x - handX) / size + far * T.MathUtils.lerp(readyGap, hitGap, reach)
      const shift = leanTo = T.MathUtils.damp(leanTo, target, 22, dt)
      const forwardShift = Math.max(shift, offset / size + 0.3 * reach)
      const front = T.MathUtils.clamp(forwardShift, grip.x + 0.38 * far, grip.x + 0.78 * far)
      const back = T.MathUtils.clamp(shift, grip.x - 0.48 * far, grip.x + 0.32 * far)
      leanX = T.MathUtils.clamp(T.MathUtils.lerp(front, back, cross), -0.52, 0.52)
    }
    // 構えでは膝を緩め、踏み込みで重心を落とし、振り抜きで伸びる。
    const height = 1.44 - form.drop + 0.045 * Math.abs(load) - 0.24 * Math.abs(finish) + T.MathUtils.clamp((grip.y + form.drop - 1.3) * 0.24, -0.18, 0.18)
      - 0.055 * reach + 0.065 * stroke - 0.035 * liftFoot
    stanceHeight = T.MathUtils.damp(stanceHeight || height,
      T.MathUtils.lerp(height, 1.425 - form.drop + 0.12 * lift, setup) + breath, 14, dt)
    body.position.set(
      T.MathUtils.lerp(leanX - 0.13 * load + 0.08 * finish, 0.045 - 0.115 * lift, setup),
      stanceHeight,
      T.MathUtils.lerp(0.09 + lean * 0.43, 0.11 - 0.06 * lift, setup),
    )
    easeHips(body.position, dt, rush, 16)
    let leanForward = T.MathUtils.lerp(0.36 + lean * 0.32 - 0.08 * stroke, 0.51 - 0.34 * lift, setup) + 0.34 * weary
    // 右肩を引いて右足に乗り、インパクトから腰を左へ戻す。
    const forehandTurn = -0.34 + 0.28 * reach + 0.55 * stroke
    const turn = near
      ? T.MathUtils.lerp(forehandTurn, 0.85 - stroke * 0.54, cross)
      : T.MathUtils.lerp(-0.31 + stroke * 0.52, 0.42 - stroke * 0.47, cross)
    turnY = T.MathUtils.damp(turnY, T.MathUtils.lerp(turn - 0.64 * load + 0.28 * finish, -0.54 - 0.18 * lift, setup), 18, dt)
    // 台を見ながら肩を斜めに入れ、腰を遅らせて回り込む。
    let bank = moving < 0 ? 0 : (moving === 0 ? -1 : 1) * 0.055 * liftFoot
    easePosture(posture.set(leanForward, turnY, bank), dt, 260, 17)
    const twist = posture.y
    leanForward = posture.x
    bank = posture.z
    body.rotation.set(leanForward, twist, bank - sign * stretch * 0.48, 'XYZ')
    body.position.y -= 0.14 * Math.abs(stretch)
    if (!tumble) {
      // 遠い打点では腕を引き伸ばさず、肩ごと打点へ運ぶ。伸び切る少し前から体を寄せ始める。
      const shoulder = free.set(-form.shoulder[0], form.shoulder[1], 0).applyQuaternion(body.quaternion).add(body.position)
      const span = delta.subVectors(grip, shoulder).length(), soft = 0.09
      const over = span - 2 * form.arm + soft
      if (over > 0) body.position.addScaledVector(delta, (over < 2 * soft ? over * over / (4 * soft) : over - soft) / span)
    }
    if (dance || shrug || sleep || flipping) {
      moveBody(pose, time)
      moveHand(grip, -1, pose)
      racket.position.copy(grip).multiply(axes).multiplyScalar(size).add(root.position)
    } else if (tumble) {
      const dive = T.MathUtils.smoothstep(phase, 0, 0.26) * (1 - T.MathUtils.smoothstep(phase, 0.66, 1))
      const roll = -direction * (0.82 - 1.14 * T.MathUtils.smoothstep(phase, 0.26, 0.78))
      const angle = 2 * Math.PI * T.MathUtils.smoothstep(phase, 0.065, 0.81)
      spin.setFromAxisAngle(depthAxis, direction * angle)
      const curl = 0.16 + 0.46 * Math.sin(phase * Math.PI) ** 2
      body.rotation.set(T.MathUtils.lerp(leanForward, curl, dive),
        T.MathUtils.lerp(twist, roll, dive), bank * (1 - dive), 'YXZ')
      body.rotation.x = T.MathUtils.lerp(body.rotation.x, 0.87, land)
      body.rotation.z += direction * 0.26 * land
      body.quaternion.premultiply(spin)
      body.position.x = T.MathUtils.lerp(body.position.x, direction * (0.22 - 0.89 * phase), dive)
      body.position.y = T.MathUtils.lerp(body.position.y, 0.95 - 0.7 * form.drop + 0.36 * Math.cos(angle), tuck)
      body.position.lerp(delta.set(-direction * 0.35, 0.95 - form.drop, 0.35), land)

      // 肩が倒れる途中で外へ払い、面を巻き込んでから着地に合わせて開く。
      const sweep = T.MathUtils.smoothstep(phase, 0.07, 0.27) * (1 - T.MathUtils.smoothstep(phase, 0.28, 0.46))
      const wrap = T.MathUtils.smoothstep(phase, 0.28, 0.46) * (1 - T.MathUtils.smoothstep(phase, 0.64, 0.88))
      grip.lerp(armwise(-1, delta.set(-0.39, -0.13, 0.36)).applyQuaternion(body.quaternion).add(body.position), wrap)
      grip.lerp(delta.set(-direction * 0.65, 0.88 - phase * 3, 0.42).multiplyScalar(far).add(body.position), sweep)
      const shoulder = free.set(-form.shoulder[0], form.shoulder[1], 0).applyQuaternion(body.quaternion).add(body.position)
      grip.lerp(armwise(-1, delta.set(-0.82, 0.075, 0.09)).add(body.position), land)
      grip.sub(shoulder).clampLength(0, 2 * form.arm).add(shoulder)
      // 面をたたむ動きと一周の回転を分け、最短経路の切り替わりで裏返るのを防ぐ。
      fold.set(curl, roll, 0)
      carry.setFromEuler(fold)
      racket.quaternion.premultiply(root.quaternion)
      racket.quaternion.slerp(carry, wrap)
      carry.setFromAxisAngle(depthAxis, 2.91 * wrap)
      racket.quaternion.multiply(carry).premultiply(spin).premultiply(root.quaternion)
      carry.setFromAxisAngle(depthAxis, sign * 1.28 * land)
      racket.quaternion.premultiply(carry)
      carry.setFromAxisAngle(lateralAxis, -sign * 0.95 * land)
      racket.quaternion.premultiply(carry)
      racket.position.copy(grip).multiply(axes).multiplyScalar(size).add(root.position)
      if (!near) racket.position.add(delta.set(0, gripHeight, 0).applyQuaternion(racket.quaternion))
    }
    balance.set(body.position.x, 0, body.position.z - 0.12).multiplyScalar(tumble ? 0 : 0.8 * (1 - setup))
    head.position.set(...form.head).applyQuaternion(body.quaternion).add(body.position)
    // 追視は左右の描画前に一度だけ更新し、浮き球も首の可動範囲に収める。
    root.worldToLocal(ball.getWorldPosition(delta)).sub(head.position)
    const forward = Math.max(0.42, delta.z)
    const lookY = T.MathUtils.clamp(Math.atan2(delta.x, forward), -0.82, 0.82)
    const lookX = T.MathUtils.clamp(-Math.atan2(delta.y, Math.hypot(forward, delta.x)), -0.69, 0.51)
    pitch = T.MathUtils.damp(pitch, lookX, 14, dt)
    yaw = T.MathUtils.damp(yaw, lookY, 16, dt)
    easeGaze(gaze.set(pitch + 0.16 * weary, yaw, 0), dt, 160, 16)
    head.rotation.set(gaze.x, gaze.y, bank)
    moveHead(pose, time)
    const act = emoting(appeal, time)
    acting = !!act
    busy = act?.w > 0.02 || Math.max(pose.dance, pose.shrug, pose.sleep) > 0.02 || pose.flipping
    if (act) {
      const { p, w } = act
      body.position.lerp(delta.set(...p.body).setY(form.height(p.body[1], p.lean[0]) + p.hop), w)
      body.quaternion.slerp(spin.setFromEuler(fold.set(...p.lean, 'YXZ')), w)
      head.position.set(...form.head).applyQuaternion(body.quaternion).add(body.position)
      head.quaternion.slerp(spin.setFromEuler(fold.set(...p.head, 'YXZ')), w)
      const held = reachFrom(-1, p.right, grip, w)
      // ラケットは選手の外にあるので、選手の向きに直してから混ぜ、体の回転を足して戻す。
      if (near) racket.quaternion.premultiply(root.quaternion)
      racket.quaternion.slerp(spin.setFromEuler(fold.set(...p.racket, 'YXZ')), w)
      dodge(grip, racket.quaternion, w * (1 - (p.fly || 0)))
      rod.set(0, near ? 0 : gripHeight / size, 0).applyQuaternion(racket.quaternion)
      racket.position.copy(grip).add(rod)
      if (p.fly) release(p, w, near ? p.pivot : 0, held)
    }
    arms[0](grip, cross, act?.p.fly ? act.p.open : racket.visible ? 0 : 1, tuck, sleep, act?.p.fly > 0.5 ? act.p.holdR : undefined)
    // 空いている手は胸の前に保ち、振り抜きに合わせて引く。
    free.set(0.48 + 0.16 * cross + 0.08 * stroke, -0.08 + 0.11 * stroke,
      0.53 - 0.31 * cross - 0.21 * stroke)
    armwise(1, free).add(body.position)
    // 張った手のひらで球を支え、投げ上げた腕を左脇に引いて打球空間を空ける。
    const open = tossAge === undefined ? 0 : 1 - T.MathUtils.smoothstep(tossAge, 0.18, 0.51)
    if (open) {
      const rise = 0.54 * (1 - (1 - Math.min(tossAge / 0.2, 1)) ** 2)
      const hand = delta.set(-root.position.x * sign, toss.height(0) - radius - palmHeight + rise,
        Math.abs(root.position.z) - toss.z).divideScalar(size)
      free.lerp(hand, open)
    }
    easeFree(free.sub(body.position), dt, open ? 500 : 80, 18)
    free.add(body.position)
    moveHand(free, 1, pose)
    // 空いた手とラケットを反対に開いて着地の勢いを受け止める。
    if (land) free.lerp(armwise(1, delta.set(0.32, -0.58, 0.32)).add(body.position), land)
    // 空いた手は力を抜いて内側へ向け、トスでは手のひらに球を載せ、着地では床へ向ける。
    const lay = Math.max(open, shrug)
    if (act) reachFrom(1, act.p.left, free, act.w)
    arms[1](free, 0, T.MathUtils.lerp(Math.max(0.45, open, land, shrug), act?.p.open ?? 0, act?.w ?? 0), Math.max(tuck, act ? act.p.tuck * act.w : 0), sleep,
      act?.w > 0.5 ? act.p.holdL : { palm: [lay - 1, lay - land - 0.25 * (1 - lay), 0], reach: [0, 0, 1], pull: Math.max(open, 0.6 * land) })
    for (let i = 0; i < legs.length; i++) {
      const trailing = 2 * i - 1 === direction
      const foldLeg = trailing && phase > 0.63 ? 1 - T.MathUtils.smoothstep(phase, 0.66, 0.82) : tuck
      if (act) {
        const { p, w } = act, foot = i ? p.footL : p.footR
        start.copy(plants[i])
        plants[i].lerp(stand(foot).multiply(axes).multiplyScalar(size).add(root.position).setY(0), w)
        legs[i](liftFoot, Math.max(foldLeg, p.tuck * w), sleep, w * (i ? p.airL : p.airR), i ? p.legL : p.legR, w * Math.min(p.airR, p.airL), p.toes)
        plants[i].copy(start)
      } else legs[i](liftFoot, foldLeg, sleep)
    }
    face(act)
    for (const strip of streamers) strip.draw(time)
  }
  // 試合中の決め動作。始めと終わりは試合の構えへ溶け込ませ、打つときは weight に従って譲る。
  let light, shown = false
  const facing = root.rotation.y
  function emoting(appeal, time) {
    const emote = appeal && findEmote(appeal.kind)
    if (!emote) return
    const s = (time - appeal.start) / 1000 * (appeal.speed ?? 1), left = (appeal.start + appeal.duration - time) / 1000
    if (s < 0 || left <= 0) return
    const w = appeal.weight * T.MathUtils.smoothstep(s, 0, 0.22) * T.MathUtils.smoothstep(left, 0, 0.32)
    return w > 0.001 ? { p: emotePose(emote.id, s), id: emote.id, s, w } : undefined
  }
  // 手の目標を、肩から腕の届く範囲に収めて混ぜる。
  const joint = new T.Vector3(), wanted = [new T.Vector3(), new T.Vector3()]
  const fitted = (side, at) => armwise(side, wanted[side < 0 ? 0 : 1].set(...at), body.quaternion)
  function reachFrom(side, at, point, w) {
    joint.set(side * form.shoulder[0], form.shoulder[1], 0).applyQuaternion(body.quaternion).add(body.position)
    const moved = fitted(side, at)
    point.lerp(delta.copy(moved).add(body.position), w)
    if (w) point.sub(joint).clampLength(0, 2 * form.arm + 0.05 * form.reach).add(joint)
    return moved
  }
  // 手を離れたラケットは、打球面の中心を決まった軌道に乗せる。
  function release({ fly, spot, whirl, pivot, hop, body: from, right }, w, offset, held) {
    spin.setFromEuler(fold.set(...whirl, 'YXZ'))
    racket.quaternion.slerp(spin, fly * w)
    delta.set(...spot).sub(rod.set(from[0] + right[0], from[1] + right[1], from[2] + right[2])).add(held).add(body.position)
    if (form === robot) delta.set(...spot).setY(spot[1] + hop)
    delta.sub(rod.set(0, offset / form.size, 0).applyQuaternion(spin))
    racket.position.lerp(delta, fly * w)
  }
  // 体ごとの回転を、選手とラケットの両方に掛ける。手前の選手は得点を客席へ向けて見せる。
  function face(act) {
    const turn = act ? act.p.turn * act.w + (near ? Math.PI * act.w : 0) : 0
    root.rotation.y = facing + turn
    if (act) {
      racket.quaternion.premultiply(root.quaternion)
      racket.position.multiplyScalar(form.size).applyQuaternion(root.quaternion).add(root.position)
    }
    lightUp(act?.id, act?.s, act?.w, root.position, turn - (act?.p.turn ?? 0) * (act?.w ?? 0))
  }
  function lightUp(id, s, w, place, turn = 0) {
    if (!id && !shown) return
    if (!id) {
      shown = false
      return light()
    }
    light ??= aura(glowing, lamp)
    shown = true
    glowing.position.set(place.x, -scene.position.y, place.z)
    glowing.rotation.y = facing + turn
    light(id, s, w)
  }
  // 表彰の姿勢。手の位置は胴からの相対、足は原点からの位置で受け取り、アピールの動きを重ねる。
  function strike(p, time, appeal) {
    const pose = poseAt(time, appeal)
    const tuck = Math.max(pose.tuck, p.tuck)
    const loose = p.fly > 0.5
    flow(time)
    express(p.won)
    body.position.set(...p.body).setY(form.height(p.body[1], p.lean[0]))
    body.rotation.set(...p.lean, 'YXZ')
    if (racket) racket.rotation.set(...p.racket, 'YXZ')
    moveBody(pose, time)
    head.position.set(...form.head).applyQuaternion(body.quaternion).add(body.position)
    head.rotation.set(...p.head, 'YXZ')
    moveHead(pose, time)
    for (const [i, arm] of arms.entries()) {
      const dir = i * 2 - 1
      const foot = i ? p.footL : p.footR
      plants[i].copy(stand(foot)).multiplyScalar(form.size)
      legs[i](0, tuck, pose.sleep, (i ? p.airL : p.airR) || 0, i ? p.legL : p.legR, Math.min(p.airR, p.airL) || 0, p.toes)
      free.set(dir * form.shoulder[0], form.shoulder[1], 0).applyQuaternion(body.quaternion).add(body.position)
      const held = fitted(dir, i ? p.left : p.right)
      grip.copy(held).add(body.position)
      // 宙返りの登場では、ラケットが頭にかからないよう腕を開いたまま回る。
      if (!i && appeal?.wide) grip.lerp(armwise(-1, delta.set(...p.right)).applyQuaternion(body.quaternion).add(body.position), pose.tuck)
      else moveHand(grip, dir, pose)
      // 腕が伸び切る手前で止め、手首が前腕から離れないようにする。
      grip.sub(free).clampLength(0, 2 * form.arm + (p.stowed ? 0.11 : 0.05) * form.reach).add(free)
      if (!i && racket) {
        if (!p.stowed) dodge(grip, racket.quaternion, 1 - (p.fly || 0))
        racket.position.copy(grip)
        if (p.fly) release({ ...p, hop: 0 }, 1, p.pivot, held)
        racket.position.multiplyScalar(form.size)
      }
      const armed = !i && racket && !p.stowed && !loose
      let hold = i ? p.holdL : p.holdR
      if (armed) {
        const palm = delta.set(0, 0, -1).applyQuaternion(racket.quaternion).toArray()
        rod.set(0, 1, 0).applyQuaternion(racket.quaternion)
        // 素手では、ラケットの面と同じ向きに手を開く。
        hold = racket.visible ? { palm, rod, radius: 0.036, follow: 2.5, flat: gear() === 'slipper', about: racket.quaternion } : { palm, reach: rod.toArray() }
      }
      arm(grip, 0, armed ? (racket.visible ? 0 : 1) : Math.max(pose.shrug, p.open), Math.max(pose.tuck, p.turn === undefined ? 0 : p.tuck), pose.sleep, hold)
    }
    root.rotation.y = facing + (p.turn ?? 0)
    if (racket && p.turn) {
      racket.quaternion.premultiply(root.quaternion)
      racket.position.applyQuaternion(root.quaternion)
    }
    lightUp(p.glow, p.s, 1, root.position)
    for (const strip of streamers) strip.draw(time)
    // 両手で持つ物は、手の間隔に合わせて大きさを変える。
    return { y: (body.position.y + wanted[0].y) * form.size, z: wanted[0].z * form.size, wide: wanted[0].x / p.right[0] * form.size }
  }
  wear()
  return { root, update, reset, focus, servePose, express, strike, wear, dim: () => lightUp() }
}
