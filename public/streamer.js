import * as T from './three.module.js'

// マント、長い髪、尾、帯。付け根から先へ並ぶ節を振り子のように揺らし、皮をその動きに沿わせる。
const step = 1000 / 90
const down = new T.Vector3(0, -7.5, 0)

/**
 * anchor（頭か胴）に付け根を留めた帯を作る。節の動きは選手の親の座標で解くので、走ると後ろへなびく。
 * 節の向きは普通の物の回転として持つため、スローリプレイの記録にもそのまま残る。
 */
export function streamer(root, anchor, body, { chains, spring, drag, weight }, geometry, material) {
  const bones = [], inverses = []
  const strands = chains.map(points => {
    const rest = points.map(p => new T.Vector3(...p))
    return {
      rest, now: rest.map(p => p.clone()), last: rest.map(p => p.clone()),
      spans: rest.slice(1).map((p, i) => p.distanceTo(rest[i])),
      bones: rest.slice(1).map((p, i) => {
        const bone = new T.Bone()
        bone.position.copy(rest[i])
        inverses.push(new T.Matrix4().makeTranslation(-rest[i].x, -rest[i].y, -rest[i].z))
        bones.push(bone)
        root.add(bone)
        return bone
      }),
      aims: rest.slice(1).map((p, i) => p.clone().sub(rest[i]).normalize()),
    }
  })
  const mesh = new T.SkinnedMesh(geometry, material)
  mesh.bind(new T.Skeleton(bones, inverses), new T.Matrix4())
  mesh.frustumCulled = false

  const place = new T.Matrix4(), trunk = new T.Matrix4(), intoTrunk = new T.Matrix4(), intoRoot = new T.Matrix4()
  const goal = new T.Vector3(), move = new T.Vector3(), spot = new T.Vector3(), aim = new T.Vector3()
  const turn = new T.Quaternion(), bend = new T.Quaternion(), back = new T.Quaternion()
  let clock

  function settle() {
    for (const { rest, now, last } of strands) rest.forEach((p, i) => last[i].copy(now[i].copy(p).applyMatrix4(place)))
  }
  // 胴を楕円の筒とみなし、内側に入った節を外へ押し出す。
  function clear(p, rest) {
    spot.copy(p).applyMatrix4(intoTrunk)
    if (spot.y > 0.1 || spot.y < -1.35) return
    const wide = spot.y < -0.5 ? 0.25 : 0.215, deep = spot.y < -0.5 ? 0.17 : 0.15
    const inside = Math.hypot(spot.x / wide, spot.z / deep)
    let moved = false
    if (inside < 1 && spot.y > -0.75) {
      spot.x /= Math.max(inside, 0.05)
      spot.z /= Math.max(inside, 0.05)
      moved = true
    }
    // 背中に下げたものは、前へ回り込ませない。
    if (rest.z < -0.1 && spot.z > -0.12) {
      spot.z = -0.12
      moved = true
    }
    if (moved) p.copy(spot.applyMatrix4(trunk))
  }
  function swing() {
    const size = root.scale.x
    for (const { rest, now, last, spans } of strands) {
      now[0].copy(rest[0]).applyMatrix4(place)
      for (let i = 1; i < now.length; i++) {
        const p = now[i]
        move.subVectors(p, last[i]).multiplyScalar(1 - drag).clampLength(0, 0.12)
        last[i].copy(p)
        p.add(move).addScaledVector(down, weight * (step / 1000) ** 2)
        goal.copy(rest[i]).applyMatrix4(place)
        p.lerp(goal, spring * (1 - 0.65 * i / now.length))
        clear(p, rest[i])
        move.subVectors(p, now[i - 1]).setLength(spans[i - 1] * size)
        p.copy(now[i - 1]).add(move)
      }
    }
  }
  /** 時刻はミリ秒。間が空いたときや立ち位置が飛んだときは、垂らした形からやり直す。 */
  function draw(time) {
    root.updateMatrix()
    anchor.updateMatrix()
    body.updateMatrix()
    place.multiplyMatrices(root.matrix, anchor.matrix)
    trunk.multiplyMatrices(root.matrix, body.matrix)
    intoTrunk.copy(trunk).invert()
    const gap = time - clock
    goal.copy(strands[0].rest[0]).applyMatrix4(place)
    if (!(gap >= 0 && gap < 250) || goal.distanceTo(strands[0].now[0]) > 0.9) {
      clock = time
      settle()
      for (let i = 0; i < 40; i++) swing()
    }
    for (; clock + step <= time; clock += step) swing()
    intoRoot.copy(root.matrix).invert()
    turn.multiplyQuaternions(root.quaternion, anchor.quaternion)
    back.copy(root.quaternion).invert()
    for (const { rest, now, bones: links, aims } of strands) {
      // 付け根だけは毎コマ体に合わせ、すき間を見せない。
      now[0].copy(rest[0]).applyMatrix4(place)
      links.forEach((bone, i) => {
        aim.copy(aims[i]).applyQuaternion(turn)
        bend.setFromUnitVectors(aim, move.subVectors(now[i + 1], now[i]).normalize())
        bone.position.copy(now[i]).applyMatrix4(intoRoot)
        bone.quaternion.copy(back).multiply(bend).multiply(turn)
      })
    }
  }
  return { mesh, bones, draw }
}
