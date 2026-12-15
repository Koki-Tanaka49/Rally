import * as T from './three.module.js'

// 座面を原点、台の方向を +Z とする。全ポーズで断面の頂点順を揃える。
export function spectator(outfit, style, detailed) {
  const [shirt, skin, hair] = outfit.map(hex => new T.Color(hex))
  const pants = new T.Color(0x28374c), trim = new T.Color(0xc4d1de)
  const colors = [], indices = []
  const sides = detailed ? 12 : 8
  const V = T.Vector3

  function pose(action) {
    const vertices = []
    const turn = action === 'track' ? 0.86 : 0
    const tilt = (style % 4 - 1) * 0.048 + (action === 'lean' ? 0.21 : 0)
    const lift = action === 'raise'
    const spread = action === 'open' ? 0.092 : 0
    const headZ = 0.064 + tilt * 0.52
    const yaw = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), turn)
    // 各断面の中心と横幅・奥行き。腕と脚だけは骨の方向に合わせて回す。
    function rings(color, rows, n = sides, axis, head = false) {
      const start = vertices.length / 3
      rows.forEach(([y, w, d, z = 0, x = 0], row) => {
        for (let i = 0; i < n; i++) {
          const angle = i * 2 * Math.PI / n
          const p = new V(w * Math.sin(angle), 0, d * Math.cos(angle))
          if (axis) p.applyQuaternion(axis)
          p.x += x
          p.y += y
          p.z += z
          if (head) {
            p.applyQuaternion(yaw)
            p.z += headZ
          }
          vertices.push(p.x, p.y, p.z)
          if (action) continue
          colors.push(color.r, color.g, color.b)
          if (!row) continue
          const a = start + (row - 1) * n
          const b = a + (i + 1) % n
          indices.push(a + i, b, a + i + n, b, b + n, a + i + n)
        }
      })
    }
    function limb(color, a, b, width, end = width) {
      const dir = b.clone().sub(a).normalize()
      const z = new V(1, 0, 0).cross(dir).normalize()
      const axis = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(dir.clone().cross(z), dir, z),
      )
      const section = (t, radius) => {
        const p = a.clone().lerp(b, t)
        return [p.y, radius, radius, p.z, p.x]
      }
      rings(color, [section(-0.16, 0), section(0, width), section(0.95, end), section(1.16, 0)],
        detailed ? 8 : 5, axis)
    }
    const broad = style % 3 === 0 ? 0.126 : 0.112
    const chest = 0.036 + tilt * 0.32
    rings(shirt, [[0, 0.08, 0.06], [0.073, 0.105, 0.078], [0.19, 0.094, 0.068, chest / 2],
      [0.29, broad, 0.077, chest], [0.343, broad, 0.056, chest], [0.377, 0.054, 0.044, chest]])
    rings(skin, [[0.36, 0.039, 0.037, chest], [0.455, 0.038, 0.04, headZ]])
    rings(style % 2 ? trim : pants, [[0.366, 0.069, 0.05, chest], [0.379, 0.05, 0.044, chest]])
    // 下顎、頬、こめかみ、頭頂。前髪の下から額を出す。
    rings(skin, [[0.408, 0, 0, 0.035], [0.424, 0.044, 0.054, 0.02], [0.469, 0.066, 0.073, 0.01],
      [0.524, 0.069, 0.079], [0.569, 0.055, 0.066], [0.597, 0, 0]], sides, null, true)
    const long = style % 3 === 1
    const part = style % 2 ? -0.014 : 0.015
    rings(hair, [[long ? 0.332 : 0.44, long ? 0.092 : 0.059, 0.039, -0.058],
      [0.495, 0.078, 0.069, -0.028], [0.544, 0.079, 0.094, -0.004],
      [0.584, 0.066, 0.081, 0, part], [0.607, 0.039, 0.049, -0.004, part],
      [0.615, 0, 0, 0, part]], sides, null, true)
    rings(skin, [[0.46, 0.011, 0.004, 0.08], [0.47, 0.012, 0.011, 0.081],
        [0.505, 0.006, 0.004, 0.075]], 6, null, true)
    rings(new T.Color(0x90453c), [[0.439, 0, 0, 0.079], [0.445, 0.02, 0.004, 0.079],
        [0.449, 0, 0, 0.078]], 6, null, true)
    for (const side of [-1, 1]) {
      const eye = side * 0.029
      rings(pants, [[0.487, 0, 0, 0.075, eye], [0.493, 0.009, 0.006, 0.075, eye],
        [0.499, 0, 0, 0.075, eye]], 6, null, true)
      if (detailed) {
        rings(hair, [[0.506, 0.014, 0.004, 0.072, eye], [0.51, 0.012, 0.004, 0.072, eye]], 6, null, true)
        rings(skin, [[0.449, 0, 0, 0, side * 0.068], [0.474, 0.012, 0.015, 0, side * 0.068],
          [0.495, 0, 0, 0, side * 0.068]], 6, null, true)
      }
      const knee = new V(side * (0.071 + style % 3 * 0.012), 0.04, 0.225)
      const ankle = new V(side * 0.089, -0.25, 0.174 + side * 0.034)
      limb(pants, new V(side * 0.058, 0.055, 0), knee, 0.066, 0.049)
      limb(pants, knee, ankle, 0.049, 0.033)
      limb(trim, ankle, new V(ankle.x, -0.278, ankle.z + 0.102), 0.039, 0.033)
      const shoulder = new V(side * (broad - 0.008), 0.32, chest)
      const elbow = lift ? new V(side * 0.148, 0.392, 0.17) :
        new V(side * 0.142, 0.137, chest + 0.042 + tilt * 0.27)
      const hand = lift ? new V(side * 0.026, 0.534, 0.232) :
        new V(side * (0.032 + style % 3 * 0.03 + spread), 0.108 + tilt * 0.05, 0.208 + tilt * 0.27)
      const sleeve = shoulder.clone().lerp(elbow, 0.59)
      rings(shirt, [[0.288, 0.043, 0.044, chest, shoulder.x], [0.32, 0.053, 0.059, chest, shoulder.x],
        [0.35, 0.039, 0.044, chest, shoulder.x], [0.365, 0, 0, chest, shoulder.x]], 8)
      limb(shirt, shoulder, sleeve, 0.052, 0.045)
      const arm = style % 2 ? shirt : skin
      limb(arm, sleeve, elbow, 0.037, 0.032)
      limb(arm, elbow, hand, 0.033, 0.021)
      limb(skin, hand.clone().lerp(elbow, 0.11), hand.clone().lerp(elbow, -0.18), 0.026, 0.023)
    }
    return vertices
  }
  const geometry = new T.BufferGeometry()
  const base = pose()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(base, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = ['track', 'lean', 'raise', 'open'].map(action => {
    const delta = pose(action).map((value, i) => value - base[i])
    const attribute = new T.Float32BufferAttribute(delta, 3)
    attribute.name = action
    return attribute
  })
  return geometry
}
