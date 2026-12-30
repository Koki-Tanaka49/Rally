import * as T from './three.module.js'
import { panel, poster } from './notices.js'

// 夜の渋谷。街並みは撮影位置から描いた1枚を同じ形の建物へ投影し、大型ビジョン、人、車、信号、電車だけをここで動かす。
// 建物の形とビジョンや信号の位置は tokyo-city.bin。1点が x、y、z（1/64単位）と種類の int16 4つで、4点で1面。
const street = -14
const kinds = { sign: 1, screen: 10, signal: 20, beacon: 30 }
// 歩行者の青、青の点滅、車の青が、この秒数で一巡する。
const cycle = 46, walkEnds = 25, driveFrom = 29

// 街はカメラの描画範囲（80）より遠くまである。奥行きだけを無限遠までの式に置き換えて、手前の物との前後を保つ。
const reach = 'gl_Position.z = gl_Position.w - .2;'
const place = `vec4 far(vec3 p) { vec4 q = projectionMatrix * viewMatrix * vec4(p, 1.); q.z = q.w - .2; return q; }`

const shader = (uniforms, vertexShader, fragmentShader, options) => new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false, ...options })
function show(geometry, material, order = 0) {
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = order
  return mesh
}
function faces(list, more) {
  const geometry = new T.BufferGeometry(), indices = []
  geometry.setAttribute('position', new T.Float32BufferAttribute(list.flat(2), 3))
  for (const [name, size, values] of more ?? []) geometry.setAttribute(name, new T.Float32BufferAttribute(values, size))
  for (let i = 0; i < list.length; i++) indices.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3)
  geometry.setIndex(indices)
  return geometry
}
const card = () => new T.PlaneGeometry(1, 1)
function many(geometry, material, count, attributes) {
  const shape = new T.InstancedBufferGeometry()
  shape.index = geometry.index
  for (const [name, value] of Object.entries(geometry.attributes)) shape.setAttribute(name, value)
  for (const [name, size] of Object.entries(attributes)) shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage))
  shape.instanceCount = count
  return show(shape, material)
}

function read(data) {
  const at = new Int16Array(data), found = { shape: [], who: [], screens: [], signals: [], beacons: [] }
  for (let i = 0; i + 16 <= at.length; i += 16) {
    const kind = at[i + 3], quad = [0, 4, 8, 12].map(j => [at[i + j] / 64, at[i + j + 1] / 64, at[i + j + 2] / 64])
    if (kind >= kinds.beacon) found.beacons.push(quad[0])
    else if (kind >= kinds.signal) found.signals.push([...quad[0], kind - kinds.signal])
    else if (kind >= kinds.screen) found.screens[kind - kinds.screen] = quad
    else {
      found.shape.push(quad)
      // 看板には1枚ずつ違う番号を持たせ、一部だけをまたたかせる。
      const who = kind === kinds.sign ? 1 + Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 : 0
      found.who.push(who, who, who, who)
    }
  }
  return found
}

// 撮影位置から見た向き ray の画。正面の画角の外は、左右115度、上下46度まで描いた粗い画で補う。
const looking = `
  uniform sampler2D map, wide; uniform vec3 frame;
  vec3 seen(vec3 ray) {
    float ahead = max(-ray.z, .02);
    vec2 uv = vec2(.5 + ray.x / ahead / frame.x * .5, (ray.y / ahead - frame.y) / (frame.z - frame.y));
    vec2 turn = vec2(atan(ray.x, -ray.z) / 4.01426, atan(ray.y, length(ray.xz)) / 1.60570) + .5;
    vec2 rim = min(uv, 1. - uv);
    float inside = -ray.z > .05 ? smoothstep(.002, .02, min(rim.x, rim.y)) : 0.;
    vec3 c = mix(texture2D(wide, clamp(turn, .002, .998)).rgb, texture2D(map, clamp(uv, .001, .999)).rgb, inside);
    return c * c * c * 16.;
  }`

function skyline(uniforms) {
  return show(new T.SphereGeometry(40, 32, 16), shader(uniforms,
    'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position.z = gl_Position.w * .999999; }',
    `varying vec3 dir; uniform float dim; ${looking}
      void main() { gl_FragColor = vec4(seen(dir) * dim, 1.); }`, { side: T.BackSide, depthWrite: false }), 5)
}

function city({ shape, who }, uniforms) {
  return show(faces(shape, [['who', 1, who]]), shader(uniforms,
    `attribute float who; varying vec3 spot; varying float lit; uniform float time; ${place}
      void main() {
        spot = position;
        // 10枚に1枚ほどの看板が、ときどき接触の悪いネオンのようにまたたく。
        float id = fract(who * 7.31);
        float buzz = step(.5, fract(sin(floor(time * 14. + id * 50.) * 91.7) * 437.5)) * step(.86, sin(time * (.35 + id) + id * 40.));
        lit = who > 0. && id > .88 ? 1. - .7 * buzz : 1.;
        gl_Position = far(position);
      }`,
    `varying vec3 spot; varying float lit; uniform vec3 eye; uniform float dim; ${looking}
      void main() { gl_FragColor = vec4(seen(spot - eye) * lit * dim, 1.); }`, { side: T.DoubleSide }), 2)
}

// 3面の絵の並びは art/signs.py の sheet と同じ。x、y、幅、高さ（画素）と、枚数。order の -1 では告知を出す。
const sheets = [
  { at: [[0, 0], [1024, 0], [0, 602], [1024, 602]], size: [1024, 602], power: 1.5, order: [-1, 0, 2, -1, 1, 3] },
  { at: [[0, 1204], [682, 1204], [1364, 1204]], size: [682, 438], power: 1.35, order: [0, -1, 1, 2] },
  { at: [[0, 1642], [628, 1642], [1256, 1642]], size: [628, 406], power: 0.34, order: [1, 0, -1, 2], turned: true },
]
function vision(quads, picture, { time, dim }) {
  const group = new T.Group(), hold = 6.5
  let last
  quads.forEach((quad, i) => {
    const { at, size, power, order, turned } = sheets[i]
    // 縦長の面には、告知も縦長に描く。
    const [w, h] = turned ? [406, 628] : size
    const board = poster(w, h, 2 * i, (c, notice) => panel(c, notice, 0, 0, w, h))
    const chosen = j => order[j % order.length]
    // 幅が0なら告知の画像を使う。
    const spot = j => {
      if (chosen(j) < 0) return new T.Vector4()
      const [x, y] = at[chosen(j)]
      return new T.Vector4(x / 2048, 1 - (y + size[1]) / 2048, size[0] / 2048, size[1] / 2048)
    }
    const uniforms = { time, dim, sheet: { value: picture }, board: { value: board.map }, now: { value: spot(0) }, next: { value: spot(1) }, turn: { value: 0 }, age: { value: 0 }, power: { value: power }, grid: { value: new T.Vector2(turned ? 8.6 : size[0] / size[1] * 9, turned ? 13.3 : 9).multiplyScalar(9) } }
    const mesh = show(faces([quad], [['uv', 2, [0, 0, 1, 0, 1, 1, 0, 1]]]), shader(uniforms,
      `varying vec2 at; ${place} void main() { at = uv; gl_Position = far(position); }`,
      `varying vec2 at; uniform sampler2D sheet, board; uniform vec4 now, next; uniform vec2 grid; uniform float turn, age, power, time, dim;
        vec3 slide(vec4 s, vec2 p, float grow) {
          p = (p - .5) * (1. - .05 * grow) + .5;
          if (s.z == 0.) return texture2D(board, clamp(p, .004, .996)).rgb;
          ${turned ? 'p = vec2(1. - p.y, p.x);' : ''}
          p = clamp(p, .004, .996);
          return texture2D(sheet, s.xy + p * s.zw).rgb;
        }
        void main() {
          // 絵が替わるときは、斜めの帯が順にめくれる。
          float band = floor((at.x * .8 + at.y * .35) * 14.) / 14.;
          float flip = smoothstep(band * .75, band * .75 + .22, turn * 1.12);
          vec3 c = mix(slide(now, at, age), slide(next, at, 0.), flip);
          float edge = flip * (1. - flip) * 4.;
          c += edge * vec3(.5, .7, 1.);
          // 流れる光と、LEDの粒。離れて粒が画素より細かいときは消える。
          c *= 1. + .16 * smoothstep(.12, 0., abs(fract(at.x * .5 + at.y * .22 - time * .11) - .5));
          vec2 dots = at * grid, w = fwidth(dots);
          c *= mix(1., 1.7 * smoothstep(.55, .2, length(fract(dots) - .5)), 1. - smoothstep(.2, .5, max(w.x, w.y)));
          gl_FragColor = vec4(c * power * dim, 1.);
        }`, { side: T.DoubleSide }), 3)
    let s = i * 0.37, shown = 0
    mesh.userData.step = (dt, rest) => {
      // 絵が替わり始めるのは、点が入ってから次の球が出るまでの間だけ。ラリー中は今の絵で待つ。
      const turning = Math.floor(s) + 0.88
      s = rest || s > turning ? s + dt / hold : Math.min(s + dt / hold, turning)
      const n = Math.floor(s), part = s - n
      // 映っていない間に、次に出す告知へ描き替える。
      if (n !== shown && chosen(shown) < 0) board.next()
      shown = n
      board.refresh()
      uniforms.now.value.copy(spot(n))
      uniforms.next.value.copy(spot(n + 1))
      uniforms.turn.value = Math.max(0, (part - 0.88) / 0.12)
      uniforms.age.value = part
    }
    group.add(mesh)
  })
  group.userData.step = (seconds, rest) => {
    const dt = Math.min(0.1, Math.max(0, seconds - (last ?? seconds)))
    last = seconds
    for (const mesh of group.children) mesh.userData.step(dt, rest)
  }
  return group
}

// ---- 人 ----
// 横断歩道の両端と幅。art/nature.json の crossings と同じ。斜めの1本は、交わる所で切れた2本をつないで渡る。
const crossings = [
  [[-27, -18], [-25, -62], 10], [[27, -18], [25, -67], 10], [[-21, -62.5], [-3, -64.5], 9], [[11, -64.5], [29, -64], 9], [[-30, -57], [27, -14], 8], [[30, -60], [-27, -14], 8],
]
// 歩道を行き交う道。
const pavements = [
  [[-58, -45], [-22, -65.5], 3.5], [[33, -65], [62, -45], 3.5], [[-13.2, -74], [-12.6, -185], 7], [[-13.2, -74], [-12.6, -185], 7], [[-3, -71.3], [12, -71.3], 2.4], [[16.4, -76], [18.6, -165], 1.8], [[30.2, -76], [34, -160], 2],
]
const spread = 46, along = 15
let seed = 3
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647

function crowd(map, uniforms) {
  seed = 3
  const walkers = []
  const add = (a, b, wide, loop) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), h = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
    walkers.push({ a, h, long, loop, side: (random() - 0.5) * wide, early: random() * 5, late: random() * 5, speed: 2.5 + random() * 1.1, wait: random() * 5.5, back: random() < 0.5, kind: Math.floor(random() * 8), tall: 0.93 + random() * 0.14, phase: random() * 8, start: random() })
  }
  for (const [a, b, wide] of crossings) for (let i = 0; i < spread; i++) add(a, b, wide, false)
  for (const [a, b, wide] of pavements) for (let i = 0; i < along; i++) add(a, b, wide, true)
  const shared = { ...uniforms, people: { value: map } }
  // 絵は、8人 × 5つの向き × 8コマ。向きは進む向きとカメラの角度から選び、左向きは裏返す。
  const vertex = mirrored => `
    attribute vec4 at; attribute vec3 look; varying vec2 cell; varying vec3 tint; varying float low; ${place}
    void main() {
      vec2 f = normalize(cameraPosition.xz - at.xy), r = vec2(f.y, -f.x);
      float turn = atan(dot(at.zw, r), dot(at.zw, f));
      float view = floor(abs(turn) / .7854 + .5), flip = turn < 0. ? -1. : 1.;
      vec2 p = vec2(position.x * flip, position.y + .5);
      cell = vec2((view * 8. + look.y + .5 + position.x * .98) / 40., 1. - (look.x + 1. - p.y * .985 - .008) / 8.);
      low = p.y;
      vec2 size = vec2(1.2, 2.05) * 1.34 * look.z;
      vec3 foot = vec3(at.x, ${street.toFixed(1)}, at.y), side = vec3(r.x, 0., r.y);
      vec3 spot = foot + side * p.x * size.x + vec3(0., ${mirrored ? '-' : ''}(p.y - .045) * size.y, 0.);
      gl_Position = far(spot);
      ${mirrored ? 'vec4 q = far(foot + vec3(0., .02, 0.)); gl_Position.z = gl_Position.w * q.z / q.w;' : ''}
      // 近くのビジョンと看板の色を受ける。
      tint = vec3(.95, .92, 1.05) + vec3(.45, .08, .20) * exp(-pow((at.x + 32.) / 17., 2.)) + vec3(.62, .48, .10) * exp(-pow((at.x - 36.) / 17., 2.)) + vec3(.0, .12, .45) * exp(-pow(at.x / 13., 2.));
      tint *= .75 + .55 * smoothstep(-20., -68., at.y);
    }`
  const body = many(card(), shader(shared, vertex(false),
    `varying vec2 cell; varying vec3 tint; varying float low; uniform sampler2D people; uniform float dim;
      void main() {
        vec4 c = texture2D(people, cell, -.6);
        if (c.a < .06) discard;
        gl_FragColor = vec4(pow(c.rgb, vec3(2.2)) * 4. * tint * dim, clamp((c.a - .5) / max(fwidth(c.a), .15) + .5, 0., 1.));
      }`, { alphaToCoverage: true }), walkers.length, { at: 4, look: 3 })
  const wet = many(card(), shader(shared, vertex(true),
    `varying vec2 cell; varying vec3 tint; varying float low; uniform sampler2D people; uniform float dim;
      void main() {
        vec4 c = texture2D(people, cell, 1.6);
        gl_FragColor = vec4(pow(c.rgb, vec3(2.2)) * 2.4 * tint * dim, c.a * .62 * (1. - .75 * low));
      }`, { transparent: true, depthWrite: false }), walkers.length, { at: 4, look: 3 })
  wet.geometry.setAttribute('at', body.geometry.attributes.at)
  wet.geometry.setAttribute('look', body.geometry.attributes.look)
  body.renderOrder = 4
  wet.renderOrder = 7
  const { at, look } = body.geometry.attributes
  return {
    meshes: [body, wet],
    step(seconds) {
      const turn = Math.floor(seconds / cycle), t = seconds - turn * cycle
      walkers.forEach((w, i) => {
        let s, way = 1, moving = true, size = w.tall
        if (w.loop) {
          const whole = w.long
          s = (w.start * whole + seconds * w.speed * 0.8) % whole
          size *= Math.min(1, s / 1.5, (whole - s) / 1.5)
          if (w.back) { s = whole - s; way = -1 }
        } else {
          // 青になると向こう岸へ渡り、次の青で戻る。
          const whole = w.long + w.early + w.late, run = Math.min(whole, Math.max(0, t - w.wait) * w.speed * whole / Math.max(whole, 1) * Math.max(1, whole / 58))
          moving = run > 0 && run < whole
          const back = (turn + (w.back ? 1 : 0)) % 2
          s = back ? w.long + w.late - run : run - w.early
          way = back ? -1 : 1
        }
        at.setXYZW(i, w.a[0] + w.h[0] * s - w.h[1] * w.side, w.a[1] + w.h[1] * s + w.h[0] * w.side, w.h[0] * way, w.h[1] * way)
        look.setXYZ(i, w.kind, moving ? Math.floor(((s * way / 2.05 * 8 + w.phase) % 8 + 8) % 8) : 0, Math.max(0.001, size))
      })
      at.needsUpdate = look.needsUpdate = true
    },
  }
}

// ---- 車 ----
// 横から見た輪郭を、幅の方向へ丸みをつけて押し出す。1単位は約0.75m。
function carBody() {
  const positions = [], normals = [], paints = [], indices = []
  const paint = { body: [1, 0, 0], glass: [0, 1, 0], dark: [0, 0, 0], head: [0, 0, 1], tail: [0, 0, -1] }
  function hull(outline, half, inset, kind) {
    // outline は時計回りの (前後, 高さ)。両わきは inset だけすぼめる。
    const n = outline.length, rings = [[-half, inset], [-half + 0.14, 0], [half - 0.14, 0], [half, inset]]
    const cx = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n
    const start = positions.length / 3
    for (const [x, pull] of rings) for (const [z, y] of outline) {
      const d = Math.hypot(z - cx, y - cy) || 1
      positions.push(x, y - (y - cy) / d * pull, z - (z - cx) / d * pull)
      const nx = Math.sign(x) * (pull ? 0.8 : 0.25), m = Math.hypot(nx, 1)
      normals.push(nx / m, (y - cy) / d / m, (z - cx) / d / m)
      paints.push(...paint[kind])
    }
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
      const a = start + r * n + i, b = start + r * n + (i + 1) % n
      indices.push(a, b, a + n, b, b + n, a + n)
    }
    for (const r of [0, 3]) {
      const middle = positions.length / 3, x = rings[r][0]
      positions.push(x, cy, cx)
      normals.push(Math.sign(x), 0, 0)
      paints.push(...paint[kind])
      for (let i = 0; i < n; i++) indices.push(middle, start + r * n + i, start + r * n + (i + 1) % n)
    }
  }
  function plate(x, y, z, w, h, d, kind) {
    const g = new T.BoxGeometry(w, h, d), base = positions.length / 3
    positions.push(...g.attributes.position.array.map((v, i) => v + [x, y, z][i % 3]))
    normals.push(...g.attributes.normal.array)
    for (let i = 0; i < g.attributes.position.count; i++) paints.push(...paint[kind])
    indices.push(...[...g.index.array].map(v => v + base))
  }
  hull([[-2.85, 0.42], [-2.95, 0.75], [-2.8, 1.18], [-1.6, 1.28], [1.35, 1.24], [2.55, 1.04], [2.92, 0.80], [2.9, 0.42], [2.2, 0.30], [-2.2, 0.30]], 1.13, 0.10, 'body')
  hull([[-2.35, 1.22], [-1.85, 1.86], [-1.2, 2.04], [0.35, 2.02], [0.9, 1.80], [1.75, 1.20]], 0.98, 0.16, 'glass')
  hull([[-1.65, 1.93], [-1.2, 2.08], [0.3, 2.06], [0.6, 1.94]], 0.82, 0.02, 'body')
  for (const s of [-1, 1]) {
    for (const z of [-1.85, 1.85]) {
      const wheel = new T.CylinderGeometry(0.42, 0.42, 0.3, 18).rotateZ(Math.PI / 2), base = positions.length / 3
      positions.push(...wheel.attributes.position.array.map((v, i) => v + [s * 1.0, 0.42, z][i % 3]))
      normals.push(...wheel.attributes.normal.array)
      for (let i = 0; i < wheel.attributes.position.count; i++) paints.push(...paint.dark)
      indices.push(...[...wheel.index.array].map(v => v + base))
    }
    plate(s * 0.80, 0.86, 2.86, 0.46, 0.17, 0.12, 'head')
    plate(s * 0.84, 1.00, -2.88, 0.38, 0.22, 0.12, 'tail')
  }
  plate(0, 2.16, -0.4, 0.62, 0.16, 0.22, 'head')
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('paint', new T.Float32BufferAttribute(paints, 3))
  geometry.setIndex(indices)
  return geometry
}

// 走る道。左側通行。stop は停止線までの割合。
const routes = [
  { by: [[25.5, -190], [24.6, -120], [24.4, -77], [27, -56], [44, -40], [70, -31], [120, -14]], stop: 0.545, cars: 4 },
  { by: [[120, -4], [76, -21], [47, -30], [26, -50], [19.6, -76], [20, -120], [21, -190]], stop: 0.40, cars: 3 },
  { by: [[-120, -10], [-70, -28], [-44, -36], [-10, -40], [30, -37], [62, -28], [120, -9]], stop: 0.315, cars: 3 },
]
const colors = [[0.02, 0.025, 0.05], [0.55, 0.56, 0.58], [0.03, 0.03, 0.035], [0.42, 0.02, 0.03], [0.60, 0.42, 0.03], [0.02, 0.08, 0.26], [0.10, 0.10, 0.11], [0.62, 0.62, 0.60], [0.02, 0.16, 0.12], [0.03, 0.03, 0.04]]

function traffic({ dim }) {
  const cars = []
  for (const { by, stop, cars: count } of routes) {
    const curve = new T.CatmullRomCurve3(by.map(([x, z]) => new T.Vector3(x, street, z)))
    const long = curve.getLength()
    for (let i = 0; i < count; i++) cars.push({ curve, long, i, stop: stop * long - i * 8.2 })
  }
  const material = new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.35, envMapIntensity: 0.9 })
  material.onBeforeCompile = shader => {
    shader.uniforms.dim = dim
    shader.vertexShader = 'attribute vec3 paint; varying vec3 made;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>\n made = paint; ${reach}`)
    shader.fragmentShader = 'varying vec3 made; uniform float dim;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(.012), diffuseColor.rgb, step(.5, made.x)) * .6;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = made.x + made.y < .5 ? .8 : made.y > .5 ? .06 : roughness;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += max(made.z, 0.) * vec3(5.2, 5.4, 6.) + max(-made.z, 0.) * vec3(4.2, .10, .08);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= dim;\n#include <opaque_fragment>')
  }
  const body = new T.InstancedMesh(carBody(), material, cars.length)
  body.frustumCulled = false
  body.renderOrder = 4
  cars.forEach((_, i) => body.setColorAt(i, new T.Color().setRGB(...colors[i % colors.length], T.LinearSRGBColorSpace)))
  // 濡れた路面に伸びる、前照灯と尾灯の光。
  const pool = new T.InstancedMesh(card().rotateX(-Math.PI / 2), shader({ dim },
    `varying vec2 at; ${place} void main() { at = uv; gl_Position = far((instanceMatrix * vec4(position, 1.)).xyz); }`,
    `varying vec2 at; uniform float dim;
      void main() {
        float x = at.x - .5, front = 1. - at.y;
        float beam = (exp(-pow((x - .13) / .07, 2.)) + exp(-pow((x + .13) / .07, 2.)));
        float ahead = smoothstep(.62, .68, front) * exp(-(front - .66) * 9.), behind = smoothstep(.36, .30, front) * exp(-(.32 - front) * 12.);
        gl_FragColor = vec4((vec3(1., .95, .85) * ahead * .85 + vec3(1., .03, .02) * behind * .55) * beam * dim, 1.);
      }`, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }), cars.length)
  pool.frustumCulled = false
  pool.renderOrder = 6
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), d = new T.Vector3(), one = new T.Vector3(1, 1, 1), size = new T.Vector3(4.2, 1, 26)
  return {
    meshes: [body, pool],
    step(seconds) {
      const t = seconds % cycle
      cars.forEach(({ curve, long, i, stop }, n) => {
        const go = t - driveFrom - i * 0.9
        // 赤の間に列へ並び、青で順に走り出す。
        const come = 1 - Math.min(1, Math.max(0, (t - 3 - i * 1.6) / 8))
        let s = go > 0 ? stop + (go < 3 ? 3.1 * go * go : 27.9 + 18.6 * (go - 3)) : stop * (1 - come * come)
        s = Math.min(long, Math.max(0, s))
        curve.getPointAt(s / long, p)
        curve.getTangentAt(s / long, d)
        q.setFromAxisAngle(up, Math.atan2(d.x, d.z))
        const hidden = s <= 0 || s >= long
        body.setMatrixAt(n, m.compose(p, q, hidden ? size.clone().setScalar(0) : one))
        p.y += 0.04
        pool.setMatrixAt(n, m.compose(p, q, hidden ? size.clone().setScalar(0) : size))
      })
      body.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true
    },
  }
}

// ---- 信号、航空障害灯、電車 ----
function lamps({ signals, beacons }, uniforms) {
  const all = [...signals.map(([x, y, z, kind]) => [x, y, z, kind]), ...beacons.map(([x, y, z]) => [x, y + 1, z, 9])]
  const mesh = many(card(), shader({ ...uniforms, state: { value: new T.Vector4() } },
    `attribute vec4 at; varying vec2 p; varying vec3 tint; uniform vec4 state; uniform float time; ${place}
      void main() {
        p = position.xy * 2.;
        float kind = at.w;
        // state は歩行者の青、車の青、車の黄、点滅
        tint = kind < .5 ? vec3(.05, 2.6, 1.7) * state.y : kind < 1.5 ? vec3(3., 1.5, .05) * state.z : kind < 2.5 ? vec3(3.4, .10, .06) * (1. - max(state.y, state.z))
          : kind < 3.5 ? vec3(3.2, .10, .06) * (1. - state.x) : kind < 4.5 ? vec3(.05, 2.4, 1.5) * state.x * state.w : vec3(2.4, .05, .03) * smoothstep(-.2, .8, sin(time * 1.9 + at.x));
        vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - at.xyz));
        float size = kind > 5. ? 3.2 : kind > 2.5 ? .74 : .62;
        gl_Position = far(at.xyz + (side * position.x + vec3(0., position.y, 0.)) * size);
      }`,
    'varying vec2 p; varying vec3 tint; uniform float dim; void main() { float r = length(p); gl_FragColor = vec4(tint * dim * (smoothstep(.62, .5, r) + .12 * smoothstep(1., .3, r)), 1.); }',
    { transparent: true, depthWrite: false, blending: T.AdditiveBlending }), all.length, { at: 4 })
  all.forEach((v, i) => mesh.geometry.attributes.at.setXYZW(i, ...v))
  mesh.renderOrder = 8
  const { state } = mesh.material.uniforms
  mesh.userData.step = seconds => {
    const t = seconds % cycle
    const drive = t > driveFrom - 1 && t < cycle - 5 ? 1 : 0, amber = t >= cycle - 5 && t < cycle - 2 ? 1 : 0
    state.value.set(t < walkEnds ? 1 : 0, drive, amber, t > walkEnds - 6 && Math.floor(t * 3) % 2 ? 0 : 1)
  }
  return mesh
}

function train(uniforms) {
  const long = 84, tall = 3.3, y = street + 11.2, z = -151.5
  const mesh = show(faces([[[0, y, z], [long, y, z], [long, y + tall, z], [0, y + tall, z]]], [['uv', 2, [0, 0, 1, 0, 1, 1, 0, 1]]]), shader({ ...uniforms, slide: { value: 0 } },
    `varying vec2 at; uniform float slide; ${place} void main() { at = uv; gl_Position = far(position + vec3(slide, 0., 0.)); }`,
    `varying vec2 at; uniform float dim;
      void main() {
        float car = fract(at.x * 6.), bay = fract(car * 8.);
        float window = smoothstep(.42, .46, at.y) * smoothstep(.84, .80, at.y) * smoothstep(.08, .13, bay) * smoothstep(.92, .87, bay) * smoothstep(.02, .03, car) * smoothstep(.98, .97, car);
        vec3 c = mix(vec3(.16, .165, .18), vec3(.55, .02, .22), smoothstep(.28, .30, at.y) * smoothstep(.38, .36, at.y));
        c = mix(c, vec3(1.5, 1.42, 1.25), window) * step(.008, car);
        gl_FragColor = vec4(c * dim, 1.);
      }`, { side: T.DoubleSide }), 3)
  mesh.userData.step = seconds => {
    const t = (seconds + 21) % 27
    mesh.visible = t < 10
    mesh.material.uniforms.slide.value = -95 + t * 24
  }
  return mesh
}

/** 街を組み立てる。data は tokyo-city.bin の中身。uniforms は背景の画、撮影位置、画角、時刻、明るさ。 */
export function shibuya(data, { screens, people }, uniforms) {
  const found = read(data), group = new T.Group()
  const walkers = crowd(people, uniforms), cars = traffic(uniforms)
  const visions = vision(found.screens, screens, uniforms), lights = lamps(found, uniforms), line = train(uniforms)
  group.add(skyline(uniforms), city(found, uniforms), visions, lights, line, ...walkers.meshes, ...cars.meshes)
  return {
    group,
    step(seconds, rest) {
      walkers.step(seconds)
      cars.step(seconds)
      visions.userData.step(seconds, rest)
      lights.userData.step(seconds)
      line.userData.step(seconds)
    },
  }
}
