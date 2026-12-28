import * as T from './three.module.js'

// 継ぎ目のない服と肌を、手足の骨に沿わせる。基準の姿勢は art/avatars/rig.py と揃える。
const arm = 0.46, leg = 0.52
const unit = (...v) => new T.Vector3(...v).normalize()
const upper = unit(0.60, -0.80, -0.02), lower = unit(0.44, -0.72, 0.42), thigh = unit(0.13, -0.98, 0.10), shin = unit(0.05, -0.985, -0.15)
const flip = new T.Matrix4().makeScale(-1, 1, 1)

function frame(start, way, length, hinge) {
  const y = way.clone().negate(), x = hinge.clone().addScaledVector(y, -hinge.dot(y)).normalize()
  return new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)).setPosition(start.clone().addScaledVector(way, length / 2))
}
/** 左の腕か脚の、基準の姿勢での2本の骨。 */
function bind(kind, shoulder) {
  const [a, b, length, start] = kind === 'arm' ? [upper, lower, arm, new T.Vector3(shoulder, 0.035, 0)] : [thigh, shin, leg, new T.Vector3(0.112, -0.516, 0)]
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
  const first = bind(kind, 0.204)[0]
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
export function skinned(name, geometry, material, body, limbs, shoulder, right) {
  const bones = [body], inverses = [new T.Matrix4()]
  const inverse = (matrix, side) => {
    const m = matrix.clone()
    if (side) m.premultiply(flip).multiply(flip)
    return m.invert()
  }
  if (name === 'trunk') {
    for (const kind of ['arm', 'leg']) for (const side of [1, 0]) {
      bones.push(limbs[kind][side].swing)
      inverses.push(inverse(bind(kind, shoulder)[0], !side))
    }
  } else {
    const { swing, half, upper: first, lower: second } = limbs[name][right ? 0 : 1]
    const [a, b] = bind(name, shoulder)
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
