import * as T from './three.module.js'
import { circuit, span } from './circuit.js'
import { artwork, letter, panel, poster } from './notices.js'
import { unreflected } from './picture.js'
import { t } from './i18n.js'
import { slots } from './slots.js'

// 屋外のステージで広告を運ぶ物。空は旗を引く飛行機と飛行船、海はヨットと競技のブイ、宇宙はUFOと補給船、森は木の案内板。
const water = -1.45
const V = (x, y, z) => new T.Vector3(x, y, z)
const paintOf = (color, more) => new T.MeshStandardMaterial({ color, roughness: 0.5, side: T.DoubleSide, ...more })
const glowing = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
const box = (x, y, z) => new T.BoxGeometry(x, y, z)
const tube = (top, bottom, height, sides = 32, open = false) => new T.CylinderGeometry(top, bottom, height, sides, 1, open)
const lathe = (points, sides) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), sides)

function add(group, geometry, material, [x, y, z] = [0, 0, 0], [a, b, c] = [0, 0, 0]) {
  const mesh = new T.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(a, b, c)
  group.add(mesh)
  return mesh
}
function rod(group, from, to, radius, material) {
  const along = to.clone().sub(from)
  const mesh = add(group, tube(radius, radius, along.length(), 6), material, from.clone().addScaledVector(along, 0.5).toArray())
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), along.normalize())
}
function shape(positions, indices, uvs) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  if (uvs) geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
/** 断面をつないだ胴体。sections は [z, 半幅, 半高, 中心の高さ]。power が小さいほど角ばる。 */
function loft(sections, power = 1, sides = 24) {
  const positions = [], indices = [], round = v => Math.sign(v) * Math.abs(v) ** power
  for (const [z, w, h, y = 0] of sections) for (let i = 0; i <= sides; i++) {
    const a = i / sides * 2 * Math.PI
    positions.push(round(Math.cos(a)) * w, y + round(Math.sin(a)) * h, z)
  }
  for (let j = 0; j < sections.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, b = a + sides + 1
    indices.push(a, b, a + 1, b, b + 1, a + 1)
  }
  return shape(positions, indices)
}
/** +x へ伸びる翼。root と tip は弦の長さ、sweep は後退。 */
function wing(span, root, tip, sweep, thick) {
  const section = [[0, 0], [0.04, 0.35], [0.15, 0.8], [0.3, 1], [0.6, 0.7], [1, 0.04], [0.6, -0.35], [0.3, -0.45], [0.1, -0.35]]
  const positions = [], indices = [], n = section.length, rows = 7
  for (let j = 0; j < rows; j++) {
    const u = j / (rows - 1), chord = (root + (tip - root) * u) * (u > 0.9 ? 0.8 : 1)
    for (const [a, b] of section) positions.push(u * span, b * thick * chord, sweep * u + (a - 0.3) * chord)
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n
    indices.push(a, a + n, b, b, a + n, b + n)
  }
  const end = (rows - 1) * n
  for (let i = 1; i < n - 1; i++) indices.push(end, end + i, end + i + 1)
  return shape(positions, indices)
}

/** 動かない部品を材質ごとに1つのメッシュへまとめ、描画の回数を減らす。keep に入れた部品は残す。 */
function fuse(group, ...keep) {
  for (const node of keep) if (!node.parent) group.add(node)
  group.updateMatrixWorld(true)
  const sets = new Map(), merged = []
  const visit = node => {
    if (keep.includes(node)) return
    if (node.isMesh) {
      if (!sets.has(node.material)) sets.set(node.material, [])
      sets.get(node.material).push(node)
    }
    node.children.forEach(visit)
  }
  visit(group)
  const p = V(0, 0, 0), normalMatrix = new T.Matrix3()
  for (const [material, meshes] of sets) {
    const positions = [], normals = [], uvs = [], indices = []
    for (const { geometry, matrixWorld } of meshes) {
      const { position, normal, uv } = geometry.attributes, first = positions.length / 3
      normalMatrix.getNormalMatrix(matrixWorld)
      for (let i = 0; i < position.count; i++) {
        positions.push(...p.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).toArray())
        normals.push(...p.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize().toArray())
        uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
      }
      // 左右を反転した部品は面の向きも裏返る。
      const turned = matrixWorld.determinant() < 0, { index } = geometry
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => first + index.getX(i + k))
        indices.push(a, ...turned ? [c, b] : [b, c])
      }
      geometry.dispose()
    }
    const whole = shape(positions, indices, uvs)
    whole.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    merged.push(new T.Mesh(whole, material))
  }
  // 残す部品は、まとめた後も同じ場所に置く。
  for (const node of keep) node.matrixWorld.decompose(node.position, node.quaternion, node.scale)
  group.clear()
  group.add(...merged, ...keep)
  return group
}

/**
 * 遠くの物を空気の色へ少し寄せ、決着の場面では背景と一緒に暗くする。
 * floor より低い所は水面に隠れる。wind を持つ材質は布としてはためく。
 */
function weather(group, { air = new T.Color(), thick = 0, floor = -99, dim }) {
  const shared = { air: { value: air }, thick: { value: thick }, cut: { value: floor }, dim }
  group.traverse(({ material }) => {
    if (!material || material.isShaderMaterial) return
    const { wind } = material.userData
    if (wind) material.defines = { ...material.defines, CLOTH: '' }
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared, wind)
      shader.vertexShader = `varying float tall;
        #ifdef CLOTH
          uniform float wind; uniform vec2 flap;
          // flap は布の長さと、はためきの大きさ。引かれる側の端はほとんど動かない。
          float sway(vec2 p) {
            float k = (.12 + .88 * smoothstep(0., .5, clamp(p.x / flap.x, 0., 1.))) * flap.y;
            return k * (sin(p.x * .85 - wind * 5.2 + p.y * .25) + .45 * sin(p.x * 1.9 - wind * 8.3 - p.y * .7) + .16 * sin(p.x * 4.3 - wind * 15. + p.y * 1.6));
          }
        #endif
        ` + shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #ifdef CLOTH
            vec3 objectNormal = normalize(vec3(
              sway(position.xy - vec2(.04, 0.)) - sway(position.xy + vec2(.04, 0.)),
              sway(position.xy - vec2(0., .04)) - sway(position.xy + vec2(0., .04)), .08));
          #else
            #include <beginnormal_vertex>
          #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef CLOTH
            transformed.z += sway(position.xy);
            transformed.y += .35 * sin(position.x * .22 - wind * 1.4) * smoothstep(0., 12., position.x);
          #endif`)
        .replace('#include <project_vertex>', '#include <project_vertex>\n tall = (modelMatrix * vec4(transformed, 1.)).y;')
      shader.fragmentShader = 'uniform vec3 air; uniform float thick, cut, dim; varying float tall;\n' + shader.fragmentShader
        .replace('#include <opaque_fragment>', `if (tall < cut) discard;
          outgoingLight = mix(outgoingLight, air, thick) * mix(.45, 1., smoothstep(cut, cut + .22, tall)) * dim;
          #include <opaque_fragment>`)
    }
  })
}
/** 泡、影、光。 */
const sheer = (uniforms, vertexShader, fragmentShader, more) => new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, ...more })
const flat = 'varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
const noise = `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float field(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }`

/** 風にはためく布。x=0 の端を引かれて +x へなびく。裏から見ても文字は正しく読める。 */
function cloth(long, high, map, wave, glow) {
  const group = new T.Group(), wind = { wind: { value: 0 }, flap: { value: new T.Vector2(long, wave) } }
  for (const back of [false, true]) {
    const geometry = new T.PlaneGeometry(long, high, Math.round(long * 5), 8).translate(long / 2, 0, 0)
    const { uv } = geometry.attributes
    if (back) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
    const material = paintOf(0xffffff, { map, roughness: 0.85, side: back ? T.BackSide : T.FrontSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow })
    material.userData.wind = wind
    add(group, geometry, material)
  }
  group.userData.wind = wind.wind
  return group
}

// ---- 空 ----

/** 高翼の小型機。機首は -z、長さは約8。 */
function airplane(time) {
  const group = new T.Group()
  const white = paintOf(0xf1efe8, { roughness: 0.28 }), red = paintOf(0xb3141f, { roughness: 0.3 }), dark = paintOf(0x16181c)
  const glass = paintOf(0x0d1822, { roughness: 0.08, metalness: 0.4 })
  add(group, loft([[-3.7, 0.1, 0.1], [-3.62, 0.36, 0.38], [-3.1, 0.52, 0.52], [-2.2, 0.6, 0.62, 0.02], [-1.5, 0.64, 0.82, 0.16], [-0.4, 0.66, 0.92, 0.24],
    [0.6, 0.6, 0.82, 0.22], [1.6, 0.42, 0.52, 0.16], [3, 0.22, 0.28, 0.16], [4.1, 0.08, 0.16, 0.22]], 0.82), white)
  add(group, loft([[-1.86, 0.4, 0.1, 0.62], [-1.5, 0.6, 0.3, 0.66], [-0.4, 0.672, 0.36, 0.68], [0.5, 0.6, 0.28, 0.66], [0.95, 0.4, 0.1, 0.62]], 0.7), glass)
  add(group, loft([[-3.5, 0.44, 0.1, -0.12], [-2.2, 0.612, 0.1, -0.12], [-0.4, 0.668, 0.11, -0.1], [1.6, 0.43, 0.08, 0.06], [3.4, 0.18, 0.05, 0.16]], 0.6), red)
  for (const s of [-1, 1]) {
    add(group, wing(5.4, 1.55, 1.1, 0.1, 0.12), white, [0, 1.16, -0.6]).scale.x = s
    add(group, wing(1.1, 1.13, 1.04, 0.02, 0.135), red, [s * 4.32, 1.16, -0.52]).scale.x = s
    add(group, wing(1.7, 0.95, 0.6, 0.2, 0.1), white, [0, 0.3, 3.6]).scale.x = s
    rod(group, V(s * 0.55, -0.35, -0.6), V(s * 2.6, 1.12, -0.6), 0.05, white)
    rod(group, V(s * 0.4, -0.5, -0.3), V(s * 1.05, -1.15, -0.2), 0.05, white)
    add(group, tube(0.27, 0.27, 0.18, 18), dark, [s * 1.08, -1.2, -0.2], [0, 0, Math.PI / 2])
  }
  add(group, wing(1.6, 1.25, 0.7, 0.55, 0.1), red, [0, 0.3, 3.5], [0, 0, Math.PI / 2])
  add(group, new T.SphereGeometry(0.2, 16, 12), red, [0, 0, -3.78]).scale.z = 1.4
  const propeller = add(group, new T.PlaneGeometry(2.3, 2.3), sheer({ time }, flat, `varying vec2 p; uniform float time;
    void main() {
      vec2 q = p * 2. - 1.;
      float blade = pow(abs(cos(atan(q.y, q.x) + mod(time * 17.3, 6.2831853))), 14.);
      gl_FragColor = vec4(vec3(.09), (.10 + .34 * blade) * (1. - smoothstep(.94, 1., length(q))));
    }`, { side: T.DoubleSide }), [0, 0, -3.9])
  return fuse(group, propeller)
}

/** 綱の先に広告の旗を引く飛行機。 */
function tow(time) {
  const group = new T.Group(), line = paintOf(0x2b2b2b), long = 14, high = 2.6
  const board = poster('sky-plane', 1680, 312, (c, notice, w, h) => {
    c.fillStyle = notice.ground
    c.fillRect(0, 0, w, h)
    c.fillStyle = notice.mark
    c.fillRect(0, h * 0.04, w, h * 0.03)
    c.fillRect(0, h * 0.93, w, h * 0.03)
    if (artwork(c, notice, 0, h * 0.07, w, h * 0.86)) return
    letter(c, t(notice.title), w * 0.33, h * 0.53, h * 0.5, w * 0.56, '#f6f3ea')
    letter(c, t(notice.line), w * 0.8, h * 0.53, h * 0.34, w * 0.34, notice.mark)
  })
  const plane = airplane(time), flag = cloth(long, high, board.map, 0.3, 0.1), rig = new T.Group(), rope = new T.Group()
  flag.position.x = 1.9
  for (const y of [1.25, -1.25]) rod(rig, V(0, 0, 0), V(1.9, y, 0), 0.02, line)
  rod(rig, V(1.88, 1.28, 0), V(1.88, -1.28, 0), 0.06, line)
  fuse(rig).add(flag)
  rod(rope, V(0, 0, 0), V(0, 0, 1), 0.01, line)
  for (const part of [plane, rig]) part.scale.setScalar(0.44)
  group.add(plane, rig, rope)
  const tail = V(0, 0, 0), hook = V(0, 0, 0)
  return {
    group, board, wind: flag.userData.wind,
    /** 道のり travel の所を飛ぶ。旗は通った跡をたどって付いていくので、曲がるときも遅れて回る。 */
    fly(way, travel, height, now) {
      const level = lag => height + 0.09 * Math.sin(now * 0.9 - lag * 0.3)
      const here = way(travel), yaw = Math.atan2(-here.dx, -here.dz)
      // 曲がり始めと終わりは、機体をゆっくり傾ける。
      const before = way(travel - 1.2), after = way(travel + 1.2), bend = before.dx * after.dz - before.dz * after.dx
      plane.position.set(here.x, level(0), here.z)
      plane.rotation.set(0.03 * Math.cos(now * 0.9), yaw, -0.75 * bend + 0.03 * Math.sin(now * 1.1), 'YXZ')
      const head = way(travel - 4.2), end = way(travel - 11.2)
      rig.position.set(head.x, level(4.2) - 0.2, head.z)
      rig.rotation.y = Math.atan2(head.z - end.z, end.x - head.x)
      plane.updateMatrix()
      tail.set(0, 0.1, 4).applyMatrix4(plane.matrix)
      rope.position.copy(tail)
      rope.scale.z = tail.distanceTo(rig.position)
      rope.lookAt(hook.copy(rig.position))
    },
  }
}

/** 飛行船。機首は -x、長さは22。 */
function airship() {
  const group = new T.Group(), radius = 3, half = 11
  const board = poster('sky-airship', 1024, 512, (c, notice, w, h) => {
    c.fillStyle = '#dfe2e6'
    c.fillRect(0, 0, w, h)
    c.fillStyle = notice.ground
    c.fillRect(0, 0, w, h * 0.1)
    c.fillRect(0, h * 0.9, w, h * 0.1)
    // 横が胴の周り、縦が前後。左右の横腹に、縦横の比を戻して書く。
    for (const [x, turn] of [[0.25, 1], [0.75, -1]]) {
      c.save()
      c.translate(w * x, h / 2)
      c.rotate(turn * Math.PI / 2)
      c.scale(1, w / h * half / (Math.PI * radius))
      if (!artwork(c, notice, -180, -50, 360, 100)) letter(c, t(notice.title), 0, 0, 66, 330, notice.ground)
      c.restore()
    }
    c.fillStyle = '#28323c22'
    for (let i = 0; i < 12; i++) c.fillRect(i * w / 12, 0, 1.5, h)
  })
  const hull = []
  for (let i = 0; i <= 40; i++) {
    const u = i / 40
    hull.push([Math.max(0.001, radius * Math.sin(Math.PI * u ** 0.82) ** 0.72), half * (2 * u - 1)])
  }
  const skin = add(group, lathe(hull, 64), paintOf(0xffffff, { map: board.map, roughness: 0.42 }))
  skin.quaternion.setFromAxisAngle(V(0, 0, 1), Math.PI / 2).multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.PI / 2))
  const blue = paintOf(0x24405f, { roughness: 0.45 }), dark = paintOf(0x20262e, { roughness: 0.2 })
  const upright = new T.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0))
  for (let i = 0; i < 4; i++) {
    const turn = new T.Group()
    turn.rotation.x = (i + 0.5) * Math.PI / 2
    add(turn, wing(2.7, 3, 1.9, 0.9, 0.06), blue, [7.4, 1.5, 0]).quaternion.setFromRotationMatrix(upright)
    group.add(turn)
  }
  add(group, loft([[-1.7, 0.1, 0.1], [-1.5, 0.5, 0.4], [0, 0.62, 0.46], [1.4, 0.5, 0.36], [1.7, 0.1, 0.1]], 0.7, 20), paintOf(0xdfe2e6, { roughness: 0.3 }), [-1.6, -3.25, 0], [0, Math.PI / 2, 0])
  add(group, box(2.4, 0.3, 1.27), dark, [-1.7, -3.18, 0])
  const propellers = [-1, 1].map(s => {
    rod(group, V(0.6, -2.6, s * 1.2), V(0.6, -3, s * 2.3), 0.09, dark)
    add(group, new T.CapsuleGeometry(0.32, 1.1, 6, 16), blue, [0.6, -3, s * 2.3], [0, 0, Math.PI / 2])
    const hub = new T.Group()
    for (let i = 0; i < 3; i++) {
      const a = i * 2 * Math.PI / 3
      add(hub, box(0.07, 1.15, 0.2), dark, [0, 0.58 * Math.cos(a), 0.58 * Math.sin(a)], [a, 0, 0])
    }
    fuse(hub)
    hub.position.set(1.55, -3, s * 2.3)
    group.add(hub)
    return hub
  })
  fuse(group, ...propellers)
  return { group, board, spin(time) { propellers.forEach((hub, i) => { hub.rotation.x = (i ? 17 : -17) * time }) } }
}

function sky(group, dim) {
  const time = { value: 0 }, plane = tow(time), ship = airship()
  ship.group.scale.setScalar(0.38)
  group.add(plane.group, ship.group)
  const air = new T.Color(0.62, 0.52, 0.42)
  weather(plane.group, { air, thick: 0.06, dim })
  weather(ship.group, { air, thick: 0.1, dim })
  return {
    boards: [plane.board, ship.board],
    arrange(edges, lift) {
      plane.height = lift - 1.1
      ship.height = lift - 0.9
      const [left, right] = edges(-27), [from, to] = edges(-33)
      plane.way = circuit(left + 1.5, right - 1.5, -27, 3.5)
      ship.way = circuit(from + 2, to - 2, -33, 2)
    },
    step(now) {
      time.value = plane.wind.value = now
      // 2つが重なって文字を隠さないよう、同じ周期で、いつも半周ずらして回る。
      const travel = 2 * now
      plane.fly(plane.way, travel, plane.height, now)
      const { group } = ship, { x, z, dx, dz } = ship.way((travel / plane.way.whole + 0.5) * ship.way.whole)
      group.position.set(x, ship.height + 0.16 * Math.sin(now * 0.7), z)
      group.rotation.set(0.03 * Math.sin(now * 0.8), Math.atan2(dz, -dx), 0.025 * Math.sin(now * 0.7 + 1))
      ship.spin(now)
    },
  }
}

// ---- 海 ----

/** 船首は -z、長さは約8。 */
function yacht(name, number, time) {
  const group = new T.Group(), hue = slots[name].ground
  const white = paintOf(0xf4f3ef, { roughness: 0.2 }), trim = paintOf(hue, { roughness: 0.3 }), wood = paintOf(0x9a6b3f, { roughness: 0.6 })
  const alloy = paintOf(0xc9ced4, { metalness: 0.8, roughness: 0.3 })
  add(group, loft([[-4.2, 0.03, 0.3, 0.42], [-3.4, 0.42, 0.48, 0.34], [-2, 0.92, 0.6, 0.26], [0, 1.22, 0.66, 0.2], [2, 1.12, 0.6, 0.22], [3.6, 0.86, 0.48, 0.3], [3.7, 0.02, 0.02, 0.3]], 0.8), white)
  add(group, loft([[-4.21, 0.05, 0.05, 0.62], [-3.4, 0.455, 0.06, 0.62], [-2, 0.95, 0.06, 0.62], [0, 1.24, 0.06, 0.62], [2, 1.14, 0.06, 0.62], [3.6, 0.88, 0.06, 0.62]], 0.6), trim)
  add(group, loft([[-3.6, 0.2, 0.04, 0.82], [-2, 0.8, 0.05, 0.82], [0, 1.08, 0.05, 0.82], [2, 1, 0.05, 0.82], [3.6, 0.78, 0.05, 0.78]], 0.5), wood)
  add(group, loft([[-1.9, 0.1, 0.05, 0.95], [-1.4, 0.5, 0.22, 0.98], [0.3, 0.62, 0.3, 1], [0.7, 0.5, 0.1, 0.95]], 0.7), white)
  add(group, box(0.95, 0.18, 1.5), paintOf(0x10202c, { roughness: 0.1 }), [0, 1.1, -0.4])
  add(group, tube(0.05, 0.075, 11.5, 10), alloy, [0, 6.55, -0.8])
  const skin = paintOf(0xd9a27c), cap = paintOf(0xe4e4e0)
  for (const [x, z, color] of [[-0.6, 1.9, 0x24303c], [0.55, 2.4, 0x7d1a22], [0.7, 1.2, 0x173a7a]]) {
    add(group, new T.CapsuleGeometry(0.2, 0.42, 4, 10), paintOf(color), [x, 1.25, z])
    add(group, new T.SphereGeometry(0.15, 12, 10), skin, [x, 1.72, z])
    add(group, new T.SphereGeometry(0.16, 12, 6, 0, 2 * Math.PI, 0, 1.5), cap, [x, 1.75, z])
  }
  const board = poster(name, 512, 1024, (c, notice, w, h) => {
    c.fillStyle = '#ebe8df'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#46505a2e'
    c.lineWidth = 1.5
    for (let i = 1; i < 9; i++) {
      c.beginPath()
      c.moveTo(0, i * h / 9)
      c.lineTo(w, i * h / 9 - h * 0.03)
      c.stroke()
    }
    c.fillStyle = hue
    c.fillRect(0, h * 0.68, w, h * 0.25)
    letter(c, number, w * 0.27, h * 0.59, w * 0.166, w * 0.34, hue)
    c.translate(w / 2, h * 0.805)
    // 帆の縦横の比に合わせて、縦へつぶす。
    c.scale(1, 0.66)
    if (!artwork(c, notice, -185, -194, 370, 388)) letter(c, t(notice.title), 0, 0, w * 0.2, w * 0.66, notice.mark)
  })
  // 三角の帆。a が前の下、b が上、c が後ろの下。表と裏の両方に文字を入れる。
  function sail(rig, a, b, c, belly, map) {
    const n = 18
    for (const back of [false, true]) {
      const positions = [], uvs = [], indices = []
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const v = j / n, u = i / n, p = a.clone().lerp(b, v).lerp(c.clone().lerp(b, v), u)
        p.x += belly * Math.sin(Math.PI * u ** 0.75) * (1 - v) ** 0.8 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v + 0.25)))
        p.z += 0.35 * u * Math.sin(Math.PI * v)
        positions.push(p.x, p.y, p.z)
        uvs.push(back ? 1 - u : u, v)
        if (i === n || j === n) continue
        const k = j * (n + 1) + i
        indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
      }
      add(rig, shape(positions, indices, uvs), paintOf(map ? 0xffffff : 0xebe8df, { map, roughness: 0.8, side: back ? T.BackSide : T.FrontSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: map ? 0.14 : 0.1 }))
    }
  }
  const main = new T.Group(), jib = new T.Group()
  main.position.z = -0.75
  sail(main, V(0, 1.75, 0.05), V(0, 12.2, -0.05), V(0, 1.75, 4.35), 0.3, board.map)
  rod(main, V(0, 1.68, 0), V(0, 1.68, 4.4), 0.06, alloy)
  jib.position.z = -4.05
  sail(jib, V(0, 1.1, 0), V(0, 10.4, 3.2), V(0, 1.2, 3.55), 0.3, null)
  fuse(group, main, jib)

  const hull = group, afloat = new T.Group()
  const foam = add(afloat, new T.PlaneGeometry(16, 30).rotateX(-Math.PI / 2), sheer({ time }, flat, `varying vec2 p; uniform float time; ${noise}
    void main() {
      float x = (p.x - .5) * 16., z = (1. - p.y) * 30.;
      vec2 q = vec2(x, z - time * 3.);
      float n = field(q * 1.6) * .6 + field(q * 4.1) * .4;
      // 船首から広がる2本の波と、船尾の泡
      float arm = exp(-pow((abs(x) - .19 * z - .1) / (.22 + z * .035), 2.)) * exp(-z * .085) * smoothstep(0., .6, z);
      float churn = exp(-pow(x / (.55 + max(0., z - 7.) * .05), 2.)) * smoothstep(6.6, 7.8, z) * exp(-(z - 7.) * .13);
      float a = smoothstep(.30, .85, n + .30 * (arm + churn)) * (arm * .95 + churn * 1.1);
      gl_FragColor = vec4(.82, .90, .92, clamp(a * 1.3, 0., .9) * smoothstep(0., .08, p.y));
    }`), [0, 0.06, 10.6])
  const shade = add(afloat, new T.PlaneGeometry(9, 14).rotateX(-Math.PI / 2), sheer({}, flat,
    'varying vec2 p; void main() { gl_FragColor = vec4(0., .06, .08, .62 * (1. - smoothstep(.2, 1., length((p * 2. - 1.) * vec2(1.7, 1.2))))); }'), [0.5, 0.03, 0])
  foam.renderOrder = shade.renderOrder = 6
  afloat.add(hull)
  afloat.scale.setScalar(0.62)
  return {
    group: afloat, board,
    /** コートの真後ろを避けて、沖で楕円を描いて回る。 */
    sail(now, [x, z, wide, deep], phase, turn) {
      const a = phase + turn * now * 0.1
      const dx = -turn * wide * Math.sin(a), dz = turn * deep * Math.cos(a)
      afloat.position.set(x + wide * Math.cos(a), water, z + deep * Math.sin(a))
      afloat.rotation.y = Math.atan2(-dx, -dz)
      // 風は手前から吹く。向きを変えると、傾きと帆の張り出す側も入れ替わる。
      const side = Math.sin(afloat.rotation.y)
      hull.rotation.set(0.025 * Math.sin(now * 1.3 + phase), 0, 0.17 * side + 0.03 * Math.sin(now * 0.9 + phase))
      hull.position.y = 0.1 * Math.sin(now * 1.3 + phase + 1)
      main.rotation.y = -0.14 * side
      jib.rotation.y = -0.2 * side
    },
  }
}

function buoy(time) {
  const group = new T.Group()
  const board = poster('sea-buoy', 1024, 384, (c, notice, w, h) => {
    c.fillStyle = '#d9b000'
    c.fillRect(0, 0, w, h)
    c.fillStyle = notice.ground
    c.fillRect(0, h * 0.27, w, h * 0.46)
    for (let i = 0; i < 3; i++) {
      if (artwork(c, notice, w * (i + 0.5) / 3 - 160, h * 0.28, 320, h * 0.44)) continue
      letter(c, t(notice.title), w * (i + 0.5) / 3, h * 0.5, h * 0.2, w * 0.26, '#f6f3ea')
    }
  })
  const float = add(group, lathe([[0.001, 0], [1.35, 0], [1.6, 0.18], [1.62, 0.5], [1.58, 1.4], [1.62, 2.3], [1.58, 3.1], [1.35, 3.4], [0.001, 3.45]], 48), paintOf(0xffffff, { map: board.map, roughness: 0.32 }))
  const ring = add(group, new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), sheer({ time }, flat, `varying vec2 p; uniform float time;
    void main() {
      vec2 q = (p - .5) * vec2(9., -9.);
      float r = length(q), ripple = .5 + .5 * sin(r * 6. - time * 3.);
      float shade = .6 * (1. - smoothstep(1.4, 2.8, length(q - vec2(.5, .3))));
      float foam = (1. - smoothstep(0., .4, abs(r - 1.75))) * (.5 + .5 * sin(atan(q.y, q.x) * 9. + time * 2.));
      gl_FragColor = mix(vec4(0., .07, .09, shade * (.7 + .3 * ripple)), vec4(.8, .88, .9, .7), foam * .8);
    }`), [0, 0.05, 0])
  ring.renderOrder = 6
  group.scale.setScalar(0.5)
  return {
    group, board,
    bob(now) {
      float.position.y = -0.5 + 0.1 * Math.sin(now * 1.3)
      // 3か所ある文字の1つを、コートの側へ向けておく。
      float.rotation.set(0.05 * Math.sin(now * 1.1), Math.PI - 0.35 + 0.1 * Math.sin(now * 0.3), 0.06 * Math.sin(now * 0.9 + 1))
    },
  }
}

function sea(group, dim) {
  const time = { value: 0 }
  const red = yacht('sea-left', 'JPN 7', time), blue = yacht('sea-right', 'JPN 21', time), mark = buoy(time)
  group.add(red.group, blue.group, mark.group)
  weather(group, { air: new T.Color(0.62, 0.7, 0.74), thick: 0.05, floor: water + 0.05, dim })
  return {
    boards: [red.board, blue.board, mark.board],
    arrange(edges) {
      // 船体の長さの半分を空けて、画面の左右の端に寄せる。
      const [left, other] = edges(-18.5), right = edges(-22)[1], wide = Math.min(3, (other - left) * 0.11)
      red.course = [left + 2.7 + wide, -18.5, wide, 0.9]
      blue.course = [right - 2.7 - wide, -22, wide, 0.9]
      mark.group.position.set(Math.min(9.6, edges(-15)[1] - 1.1), water, -15)
    },
    step(now) {
      time.value = now
      // 2艇が同時に向きを変えて、両方の文字が見えなくならないよう、時期をずらす。
      red.sail(now, red.course, 3.9, 1)
      blue.sail(now, blue.course, 3.4, -1)
      mark.bob(now)
    },
  }
}

// ---- 宇宙 ----

/** 半球の窓の中で、緑の宇宙人が手を振る円盤。半径は約3.7。 */
function saucer() {
  const group = new T.Group()
  const steel = paintOf(0xaab2bd, { metalness: 1, roughness: 0.26 }), dark = paintOf(0x2a3038, { metalness: 0.9, roughness: 0.4 })
  const green = paintOf(0x6fae4a), eye = paintOf(0x050607, { roughness: 0.08 })
  add(group, lathe([[0.001, -0.62], [0.9, -0.62], [1.5, -0.5], [2.9, -0.2], [3.62, -0.03], [3.7, 0.04], [3.6, 0.12], [2.7, 0.36], [1.7, 0.62], [1.4, 0.7]], 96), steel)
  add(group, new T.TorusGeometry(3.66, 0.07, 10, 96), dark, [0, 0.04, 0], [Math.PI / 2, 0, 0])
  add(group, new T.TorusGeometry(1.42, 0.09, 10, 60), dark, [0, 0.7, 0], [Math.PI / 2, 0, 0])
  add(group, tube(0.75, 0.85, 0.14, 40), glowing(0.7, 2.2, 2.6), [0, -0.66, 0])
  add(group, new T.SphereGeometry(0.38, 24, 18), green, [0, 1.2, 0]).scale.y = 1.12
  add(group, new T.CapsuleGeometry(0.19, 0.3, 4, 12), green, [0, 0.67, 0])
  for (const s of [-1, 1]) add(group, new T.SphereGeometry(0.126, 14, 10), eye, [s * 0.16, 1.21, 0.3], [0, 0, s * 0.5]).scale.set(0.75, 1.2, 0.5)
  const arm = new T.Group()
  add(arm, new T.CapsuleGeometry(0.063, 0.42, 4, 8), green, [0, 0.25, 0])
  arm.position.set(0.23, 0.78, 0.05)
  const dome = add(group, new T.SphereGeometry(1.36, 40, 20, 0, 2 * Math.PI, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.2, envMapIntensity: 2.4, depthWrite: false }), [0, 0.7, 0])
  dome.renderOrder = 7
  const count = 16, bulbs = new T.InstancedMesh(new T.SphereGeometry(0.13, 12, 8), new T.MeshBasicMaterial(), count)
  const matrix = new T.Matrix4(), color = new T.Color()
  for (let i = 0; i < count; i++) {
    const a = i / count * 2 * Math.PI
    bulbs.setMatrixAt(i, matrix.makeTranslation(3.05 * Math.cos(a), 0.28, 3.05 * Math.sin(a)))
    bulbs.setColorAt(i, color)
  }
  fuse(group, arm, dome, bulbs)
  return {
    group,
    step(now) {
      for (let i = 0; i < count; i++) {
        const k = (0.5 + 0.5 * Math.cos(now * 3.2 - i / count * 4 * Math.PI)) ** 4
        bulbs.setColorAt(i, color.setRGB(0.1 + 1.2 * k, 0.5 + 2.3 * k, 0.55 + 2.5 * k))
      }
      bulbs.instanceColor.needsUpdate = true
      arm.rotation.z = -0.55 + (Math.sin(now * 0.9) > -0.2 ? 0.4 * Math.sin(now * 7) : 0)
      group.rotation.y = 0.12 * Math.sin(now * 0.4)
    },
  }
}

/** 光で照らしながら、広告の旗を2本の綱で下げたUFO。 */
function ufo(time) {
  const group = new T.Group(), craft = saucer(), hang = new T.Group(), ropes = new T.Group()
  const wide = 6.4, high = 3.4, drop = 2
  const board = poster('space-ufo', 1024, 544, panel)
  const flag = cloth(wide, high, board.map, 0.15, 0.5)
  flag.position.set(-wide / 2, -drop - high / 2, 0)
  const metal = paintOf(0xc9ced4, { metalness: 1, roughness: 0.3 })
  rod(ropes, V(-wide / 2 - 0.15, -drop, 0), V(wide / 2 + 0.15, -drop, 0), 0.07, metal)
  for (const s of [-1, 1]) rod(ropes, V(s * 1.3, 0.1, 0), V(s * (wide / 2 - 0.3), -drop, 0), 0.025, metal)
  fuse(ropes)
  const reach = drop + high + 0.4
  const beam = add(hang, tube(0.8, 3.5, reach, 48, true).translate(0, -reach / 2 - 0.1, 0), sheer({ time },
    'varying vec2 p; varying vec3 n, v; void main() { p = uv; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); v = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
    `varying vec2 p; varying vec3 n, v; uniform float time;
      void main() {
        float soft = pow(abs(dot(normalize(n), v)), 1.6) * (.8 + .2 * sin(p.y * 40. + time * 5.));
        gl_FragColor = vec4(vec3(.10, .42, .50) * soft * pow(p.y, 1.5) * .55, 1.);
      }`, { blending: T.AdditiveBlending, side: T.DoubleSide }))
  beam.renderOrder = 7
  hang.position.y = -0.5
  hang.add(ropes, flag)
  group.add(craft.group, hang)
  group.scale.setScalar(0.5)
  return {
    group, board, home: -7,
    step(now) {
      craft.step(now)
      flag.userData.wind.value = now * 0.35
      hang.rotation.set(0.04 * Math.sin(now * 0.8), 0, 0.055 * Math.sin(now * 1.15 + 0.6))
      group.position.set(this.home + 0.5 * Math.sin(now * 0.45), 1.75 + 0.14 * Math.sin(now * 0.9), -16 + 0.4 * Math.sin(now * 0.3))
      group.rotation.set(0.1, 0.25, 0.05 * Math.sin(now * 0.7))
    },
  }
}

/** 円筒形の補給船。進む向きは -x。 */
function freighter() {
  const group = new T.Group()
  const foil = paintOf(0xd2d4d7, { roughness: 0.42, metalness: 0.15 }), dark = paintOf(0x23272d, { metalness: 0.6 }), gold = paintOf(0xb98a3a, { metalness: 0.9, roughness: 0.35 })
  const across = [0, 0, Math.PI / 2]
  add(group, tube(1.6, 1.6, 6, 48), foil, [0, 0, 0], across)
  add(group, tube(0.9, 1.6, 0.9, 48), foil, [-3.45, 0, 0], across)
  add(group, tube(0.7, 0.7, 0.4), dark, [-4.05, 0, 0], across)
  add(group, tube(1.5, 1.5, 0.8, 48), gold, [3.4, 0, 0], across)
  add(group, tube(0.75, 0.35, 0.9, 32, true), dark, [4.2, 0, 0], across)
  for (const x of [-2.75, -0.9, 0.95, 2.8]) add(group, new T.TorusGeometry(1.61, 0.025, 6, 48), dark, [x, 0, 0], [0, Math.PI / 2, 0])
  const board = poster('space-cargo', 1024, 384, (c, notice, w, h) => {
    c.fillStyle = '#d6d8da'
    c.fillRect(0, 0, w, h)
    c.fillStyle = notice.ground
    c.fillRect(0, h * 0.84, w, h * 0.08)
    if (artwork(c, notice, 50, h * 0.06, 900, 270)) return
    letter(c, t(notice.title), w * 0.46, h * 0.44, h * 0.42, w * 0.8, '#1b2536')
  })
  // 船体に沿って曲げた塗装を、左右の両側に貼る。
  const label = paintOf(0xffffff, { map: board.map, roughness: 0.45 })
  for (const turn of [0, Math.PI]) {
    const arc = 1.15, side = new T.Group(), geometry = new T.CylinderGeometry(1.615, 1.615, 5.4, 32, 1, true, -arc / 2, arc)
    const { uv } = geometry.attributes
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i))
    add(side, geometry, label, [0, 0, 0], across)
    side.rotation.y = turn
    group.add(side)
  }
  const cells = document.createElement('canvas')
  cells.width = 512
  cells.height = 128
  const c = cells.getContext('2d')
  c.fillStyle = '#b9bec6'
  c.fillRect(0, 0, 512, 128)
  for (let i = 0; i < 20; i++) for (let j = 0; j < 4; j++) {
    c.fillStyle = (i + j) % 3 ? '#122a5e' : '#17336f'
    c.fillRect(i * 25.6 + 1.5, j * 32 + 2, 22.6, 28)
  }
  const map = new T.CanvasTexture(cells)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const cell = paintOf(0xffffff, { metalness: 0.5, roughness: 0.25, map })
  for (const s of [-1, 1]) {
    add(group, box(7, 0.05, 1.8), cell, [2.3, 0, s * 5.4], [0.35, Math.PI / 2, 0])
    rod(group, V(2.3, 0, s * 1.4), V(2.3, 0, s * 2), 0.08, dark)
  }
  fuse(group)
  group.scale.setScalar(0.56)
  return { group, board }
}

function space(group, dim) {
  const time = { value: 0 }, visitor = ufo(time), cargo = freighter()
  group.add(visitor.group, cargo.group)
  weather(group, { dim })
  return {
    boards: [visitor.board, cargo.board],
    arrange(edges, lift) {
      cargo.height = lift - 0.5
      const [left, right] = edges(-26)
      cargo.way = circuit(left + 2, right - 2, -26, 2.5)
      visitor.home = Math.max(-7, edges(-16)[0] + 2.5)
    },
    step(now) {
      time.value = now
      visitor.step(now)
      const { x, z, dx, dz } = cargo.way(0.8 * now)
      cargo.group.position.set(x, cargo.height + 0.1 * Math.sin(now * 0.3), z)
      // 文字のある横腹を、少し上へ向けて飛ぶ。
      cargo.group.rotation.set(0.35 * -dx + 0.03 * Math.sin(now * 0.2), Math.atan2(dz, -dx), 0, 'YXZ')
    },
  }
}

// ---- 森 ----

/** 登山道にあるような、木の案内板。 */
function signpost(name, wide, high) {
  const group = new T.Group(), bark = paintOf(0x5a4028, { roughness: 0.95 })
  const board = poster(name, 768, Math.round(768 * high / wide), (c, notice, w, h) => {
    c.fillStyle = '#6d4c2e'
    c.fillRect(0, 0, w, h)
    const planks = 3
    for (let i = 0; i < 260; i++) {
      // 木目。毎回同じ模様にする。
      const n = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, y = (i * 0.618 % 1) * h
      c.fillStyle = i % 2 ? '#2c1a0c26' : '#b98d5a1f'
      c.fillRect(n * w * 0.7, y, w * (0.2 + 0.5 * n), 1 + 2 * n)
    }
    c.fillStyle = '#21130a'
    for (let i = 1; i < planks; i++) c.fillRect(0, i * h / planks - 2, w, 4)
    for (const x of [0.17, 0.83]) for (let i = 0; i < planks; i++) {
      c.beginPath()
      c.arc(w * x, (i + 0.16) * h / planks, 5, 0, 7)
      c.fill()
    }
    if (artwork(c, notice, (w - 660) / 2, (h - 320) / 2, 660, 320)) return
    letter(c, t(notice.title), w / 2, h * 0.4, h * 0.27, w * 0.86, '#f0e3c4')
    letter(c, t(notice.line), w / 2, h * 0.73, h * 0.16, w * 0.8, '#e2cfa4')
  })
  add(group, box(wide, high, 0.07), bark, [0, 1.1, -0.04])
  add(group, new T.PlaneGeometry(wide, high), paintOf(0xffffff, { map: board.map, roughness: 0.9, side: T.FrontSide }), [0, 1.1, 0])
  for (const s of [-1, 1]) add(group, tube(0.055, 0.065, 1.75, 10), bark, [s * wide * 0.33, 0.8, -0.13])
  for (const mesh of fuse(group).children) mesh.castShadow = mesh.receiveShadow = true
  return { group, board }
}

function forest(group, dim) {
  const left = signpost('forest-left', 1.75, 0.82), right = signpost('forest-right', 1.5, 0.72)
  left.group.rotation.y = 0.3
  right.group.rotation.y = -0.26
  group.add(left.group, right.group)
  weather(group, { dim })
  return {
    boards: [left.board, right.board],
    arrange(edges) {
      left.group.position.set(Math.max(-4.5, edges(-6.2)[0] + 1), 0, -6.2)
      right.group.position.set(Math.min(4.7, edges(-6.6)[1] - 0.9), 0, -6.6)
    },
    step() {},
  }
}

/** 縦長の画面では空が広く見えるので、選手の後ろに隠れないよう高く飛ばす。 */
const lift = aspect => Math.min(3, Math.max(0, 4 * (1.3 - aspect)))

const builders = { sky, sea, space, forest }
/** 広告を運ぶ物がないステージでは undefined。 */
export function carriers(name, dim) {
  if (!builders[name]) return
  const group = new T.Group(), { boards, arrange, step } = builders[name](group, dim)
  group.traverse(part => {
    if (part.isMesh) unreflected(part)
  })
  let shape
  return {
    group,
    /** seconds は時刻。rest は、点が入ってから次の球が出るまでの間。aspect は画面の縦横比で、広告がいつも画面に収まる場所を選ぶ。 */
    step(seconds, rest, aspect) {
      if (aspect !== shape) arrange(z => span(z, aspect), lift(aspect))
      shape = aspect
      for (const board of boards) board.refresh(rest)
      step(seconds)
    },
  }
}
