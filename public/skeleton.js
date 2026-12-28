import * as T from './three.module.js'

// 体型。長さは選手の座標のメートルで、size はその全体の倍率。art/avatars の Rig と揃える。
// arm と leg は上下それぞれの骨の長さ、head は首の付け根から頭の中心、skull は頭の半径、girth は手が入り込まない胴の横と前後の半径、loft は掲げた手をさらに上げる高さ、apart は太い脚であぐらを組むときに足を左右へ離しておく幅。
export const standard = { size: 1, shoulder: [0.204, 0.035], hip: [0.112, -0.516], arm: 0.46, leg: 0.52, head: [0, 0.335, 0.064], skull: 0.21 }
/** 標準の体で書いた姿勢を、ほかの体型に移すための比率を添える。 */
export function shaped(look) {
  const form = { ...standard, ...look }
  form.reach = form.arm / standard.arm
  form.stride = form.leg / standard.leg
  /** 標準の体で胴の中心が y にあるときの高さ。立っているときは脚、逆立ちでは腕の長さで決まる。 */
  form.height = (y, tilt = 0) => {
    const up = (y + standard.hip[1] - ankle) * form.stride + ankle - form.hip[1]
    return T.MathUtils.lerp(up, (y - 0.1) * form.reach + 0.1, T.MathUtils.smoothstep(-Math.cos(tilt), 0, 0.9))
  }
  form.drop = 1.44 - form.height(1.44)
  // 立ち姿の頭頂が、標準の体より低い分。表彰のカメラを下げるのに使う。
  const crown = (f, y) => (y + f.head[1] + f.skull) * f.size
  form.lower = Math.max(0, crown(standard, 1.6) - crown(form, form.height(1.6)))
  return form
}
const ankle = 0.108

// 継ぎ目のない服と肌を、手足の骨に沿わせる。基準の姿勢は art/avatars/rig.py と揃える。
const unit = (...v) => new T.Vector3(...v).normalize()
const upper = unit(0.60, -0.80, -0.02), lower = unit(0.44, -0.72, 0.42), thigh = unit(0.13, -0.98, 0.10), shin = unit(0.05, -0.985, -0.15)
const flip = new T.Matrix4().makeScale(-1, 1, 1)

function frame(start, way, length, hinge) {
  const y = way.clone().negate(), x = hinge.clone().addScaledVector(y, -hinge.dot(y)).normalize()
  return new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)).setPosition(start.clone().addScaledVector(way, length / 2))
}
/** 左の腕か脚の、基準の姿勢での2本の骨。 */
function bind(kind, { shoulder, hip, arm, leg }) {
  const [a, b, length, start] = kind === 'arm' ? [upper, lower, arm, new T.Vector3(...shoulder, 0)] : [thigh, shin, leg, new T.Vector3(...hip, 0)]
  const hinge = new T.Vector3().crossVectors(a, b).normalize()
  if (kind === 'arm') hinge.negate()
  return [frame(start, a, length, hinge), frame(start.clone().addScaledVector(a, length), b, length, hinge)]
}

/** 肩と股の回り込みを受け持つ補助の骨。swing は胴から振れた分だけ、half はねじれの半分だけ回る。 */
export function hinge(root, kind, right) {
  const swing = new T.Group(), half = new T.Group()
  root.add(swing, half)
  const way = (kind === 'arm' ? upper : thigh).clone(), rest = new T.Quaternion()
  if (right) way.x *= -1
  const first = bind(kind, standard)[0]
  if (right) first.premultiply(flip).multiply(flip)
  rest.setFromRotationMatrix(first)
  const from = new T.Vector3(), to = new T.Vector3(), turn = new T.Quaternion()
  return {
    swing, half,
    draw(body, link) {
      from.copy(way).applyQuaternion(body.quaternion)
      to.set(0, -1, 0).applyQuaternion(link.quaternion)
      swing.quaternion.copy(rest).premultiply(body.quaternion).premultiply(turn.setFromUnitVectors(from, to))
      half.quaternion.copy(swing.quaternion).slerp(link.quaternion, 0.5)
      for (const bone of [swing, half]) {
        bone.position.copy(link.position)
        bone.scale.copy(link.scale)
      }
    },
  }
}

/** 部品 name（trunk、arm、leg）の皮を作る。limbs は hinge() と上下の骨の組で、右、左の順。 */
export function skinned(name, geometry, material, body, limbs, form, right) {
  const bones = [body], inverses = [new T.Matrix4()]
  const inverse = (matrix, side) => {
    const m = matrix.clone()
    if (side) m.premultiply(flip).multiply(flip)
    return m.invert()
  }
  if (name === 'trunk') {
    for (const kind of ['arm', 'leg']) for (const side of [1, 0]) {
      bones.push(limbs[kind][side].swing)
      inverses.push(inverse(bind(kind, form)[0], !side))
    }
  } else {
    const { swing, half, upper: first, lower: second } = limbs[name][right ? 0 : 1]
    const [a, b] = bind(name, form)
    bones.push(swing, half, first, second)
    inverses.push(inverse(a), inverse(a), inverse(a), inverse(b))
    // 左として作った形を、右では裏返して使う。
    if (right) for (const m of inverses) m.premultiply(flip)
  }
  const mesh = new T.SkinnedMesh(geometry, material)
  if (right) mesh.scale.x = -1
  mesh.bind(new T.Skeleton(bones, inverses), new T.Matrix4())
  mesh.frustumCulled = false
  return mesh
}
