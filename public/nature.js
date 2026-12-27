import * as T from './three.module.js'
import { picture, surroundings } from './stage.js'

// art/nature.json と同じ撮影位置と画角。背景と足元の画像はここから描いている。
const eye = new T.Vector3(0, 3.3, 11.8), half = 0.92, low = -0.56, high = 0.60, floorTop = -0.165
const court = { x: 4.84, far: -7.2, near: 13 }

function toward(azimuth, elevation) {
  const a = T.MathUtils.degToRad(azimuth), e = T.MathUtils.degToRad(elevation)
  return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}
const color = (r, g, b) => new T.Color().setRGB(r, g, b, T.LinearSRGBColorSpace)

/** 場所ごとの光。sun は日なたの白い面の明るさ、sky は空だけに照らされた白い面の明るさ。table は天板、ambient は選手と用具を見やすくする倍率。 */
export const places = {
  sky: {
    sun: color(1.75, 1.08, 0.58), at: toward(-52, 19), sky: color(0.19, 0.22, 0.29), shade: [1.34, 0.70, 0.26],
    exposure: 1.1, backdrop: color(0.30, 0.42, 0.60), gloss: 0.26, blur: 3.2,
  },
  sea: {
    sun: color(1.62, 1.45, 1.18), at: toward(-58, 40), sky: color(0.36, 0.42, 0.50), shade: [0.83, 0.72, 0.56],
    exposure: 1, backdrop: color(0.42, 0.52, 0.62), low: -0.02, edge: 0.11,
  },
  forest: {
    sun: color(2.1, 1.75, 1.2), at: toward(-38, 50), sky: color(0.34, 0.38, 0.29), shade: [1.1, 1.0, 0.9],
    exposure: 1.25, backdrop: color(0.10, 0.14, 0.07), floorTop: -0.075, wide: 11.5, far: -17, leaves: true, table: 1.5, ambient: 1.35,
  },
}

const noise = `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float field(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }`

// 無限に遠い景色。視線の向きだけで画像を引くので、カメラが動いても位置はずれない。
const distant = `
  uniform sampler2D map; uniform vec3 frame;
  vec3 scenery(vec3 dir, float soft) {
    float ahead = max(-dir.z, .02);
    vec2 uv = vec2(.5 + dir.x / ahead / frame.x * .5, (dir.y / ahead - frame.y) / (frame.z - frame.y));
    uv = clamp(uv, .001, .999);
    vec3 c = texture2D(map, uv, soft).rgb;
    // 青空のようになだらかな所では、周りを散らして平均し、8ビットの段差を消す。
    if (soft == 0. && dir.y > 0.) {
      vec3 wide = textureLod(map, uv, 4.).rgb - c;
      float plain = 1. - smoothstep(.0001, .0006, dot(wide, wide));
      if (plain > 0.) {
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
        vec4 sum = vec4(c, 1.) * .02;
        for (int i = 0; i < 8; i++) {
          float a = turn + float(i) * 2.3999632, r = sqrt((float(i) + .5) / 8.) * .013;
          vec3 near = textureLod(map, clamp(uv + r * vec2(cos(a), sin(a)), .001, .999), 2.).rgb, gap = near - c;
          // 雲の縁の色は混ぜない。
          sum += vec4(near, 1.) * (1. - smoothstep(.0002, .0008, dot(gap, gap)));
        }
        c = mix(c, sum.rgb / sum.a, plain);
      }
    }
    return c * c * c * 16.;
  }`
const lookout = 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + cameraPosition, 1.); }'

function backdrop(uniforms, body) {
  const mesh = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false, toneMapped: false, vertexShader: lookout,
    fragmentShader: `varying vec3 dir; uniform float time, dim; uniform sampler2D waves; uniform vec3 sun, sunlight, zenith; uniform vec4 wave[4]; uniform float pixel; ${noise} ${distant} void main() { ${body} gl_FragColor = vec4(color * dim, 1.); }`,
  }))
  mesh.frustumCulled = false
  // 台や床に隠れる所を塗らずに済むよう、最後に描く。
  mesh.renderOrder = 5
  return mesh
}

// 撮影位置からの画像を、そこにある木立の位置へ貼る。カメラが動くと、手前の木ほど大きくずれる。
function grove(map, uniforms, { side, back, near, round, cut }) {
  const points = [], b = side - round
  const steps = 10
  points.push([-side, near], [-side, back + round])
  for (let i = 1; i <= steps; i++) {
    const a = i / steps * Math.PI / 2
    points.push([-b - round * Math.cos(a), back + round - round * Math.sin(a)])
  }
  const line = [...points, ...points.map(([x, z]) => [-x, z]).reverse()]
  const vertices = [], indices = []
  line.forEach(([x, z], i) => {
    vertices.push(x, -8, z, x, 60, z)
    if (i) indices.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms: { ...uniforms, map: { value: map }, eye: { value: eye } },
    side: T.DoubleSide, transparent: !!cut, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 spot; void main() { spot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 spot; uniform sampler2D map; uniform vec3 eye, frame; uniform float time, dim; ${noise}
      void main() {
        vec3 ray = spot - eye;
        vec2 uv = vec2(.5 - ray.x / ray.z / frame.x * .5, (-ray.y / ray.z - frame.y) / (frame.z - frame.y));
        ${cut ? 'if (ray.z > -1. || uv.y < .001) discard;' : ''}
        uv = clamp(uv, .001, .999);
        // 緑の濃い所、つまり葉だけを風で揺らす。幹は動かさない。
        vec3 around = textureLod(map, uv, 3.5).rgb;
        float leafy = smoothstep(1.02, 1.14, around.g / max(max(around.r, around.b), .02));
        float gust = .35 + .65 * field(uv * 3. + vec2(-time * .22, time * .05));
        vec2 cell = uv * vec2(210., 130.);
        vec2 sway = vec2(sin(time * 1.7 + field(cell * .22) * 14.), sin(time * 2.3 + field(cell * .3 + 9.) * 14.) * .7) * .00055
          + vec2(sin(time * 3.9 + field(cell) * 12.), sin(time * 4.6 + field(cell + 5.) * 12.)) * .00022;
        vec4 c = texture2D(map, uv + sway * gust * leafy);
        gl_FragColor = vec4(c.rgb * c.rgb * c.rgb * 16. * dim, ${cut ? 'c.a' : '1.'});
      }`,
  }))
  mesh.frustumCulled = false
  return mesh
}

// 木々の間から差す光の筋と、その中を漂う細かなちり。
function sunbeams(place, uniforms) {
  const group = new T.Group(), parts = []
  const shape = new T.PlaneGeometry(1, 1)
  const up = place.at.clone(), across = new T.Vector3(0, 0, 1).cross(up).normalize(), facing = across.clone().cross(up)
  const turn = new T.Matrix4().makeBasis(across, up, facing)
  const spots = [[-6.4, -11.4, 1.5], [-3.6, -13, 0.8], [-1.2, -11.8, 1.9], [2.7, -13.6, 1.1], [5.2, -11.6, 1.6], [8.6, -13, 1.0], [-9.2, -9, 1.2], [0.9, -15.5, 1.3]]
  const beams = new T.InstancedMesh(shape, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide,
    vertexShader: 'varying vec2 at; varying float who; void main() { at = uv; who = float(gl_InstanceID); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; varying float who; uniform float time, dim; ${noise}
      void main() {
        float x = at.x + .03 * sin(time * .21 + who);
        float strand = field(vec2(x * 7. + who * 9., time * .07)) * .65 + field(vec2(x * 19. + who * 5., time * .11)) * .35;
        float edge = smoothstep(0., .3, at.x) * smoothstep(1., .7, at.x) * smoothstep(0., .28, at.y) * smoothstep(1., .55, at.y);
        gl_FragColor = vec4(vec3(1., .90, .62) * edge * smoothstep(.34, .85, strand) * .085 * (.7 + .3 * sin(time * .3 + who * 2.)) * dim, 1.);
      }`,
  }), spots.length)
  spots.forEach(([x, z, wide], i) => beams.setMatrixAt(i, turn.clone().scale(new T.Vector3(wide * 1.7, 17, 1)).setPosition(new T.Vector3(x, 0, z).addScaledVector(up, 7.4))))
  parts.push(beams)
  const count = 90, seeds = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) seeds.set([Math.random() * 17 - 8.5, Math.random() * 5, Math.random() * 14 - 11], i * 3)
  const dust = new T.BufferGeometry()
  dust.setAttribute('position', new T.BufferAttribute(seeds, 3))
  parts.push(new T.Points(dust, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: `uniform float time; varying float lit; ${noise}
      void main() {
        vec3 p = position;
        float who = p.x * 3.1 + p.z * 1.7;
        p += vec3(sin(time * .13 + who) * .5 + time * .05, sin(time * .17 + who * 2.) * .4, sin(time * .11 + who * 3.) * .4);
        p.x = mod(p.x + 8.5, 17.) - 8.5;
        lit = smoothstep(.45, .75, field(p.xz * .8 + p.y * .5)) * (.6 + .4 * sin(time * 1.3 + who * 5.));
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(26. / -view.z, 1., 5.);
      }`,
    fragmentShader: 'varying float lit; uniform float dim; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .92, .66) * lit * .55 * dim * smoothstep(1., .1, r), 1.); }',
  })))
  for (const part of parts) part.frustumCulled = false
  group.add(...parts)
  return group
}

// 雲海は、2枚の時間差の画を入れ替えながら流す。近い雲ほど大きく動き、水平線では止まって見える。
const drifting = `
  float down = max(-dir.y / max(-dir.z, .02), 0.);
  vec2 cell = vec2(dir.x / max(-dir.z, .02), down) * 3.;
  float turn = time / 46. + field(cell) * .9;
  vec3 color = vec3(0.);
  for (int i = 0; i < 2; i++) {
    float t = fract(turn + float(i) * .5);
    vec3 ray = dir / max(-dir.z, .02);
    // 雲の面の上で、風下へ動いた点を見る。
    float push = (t - .5) * .30 * down;
    ray.x -= push;
    ray.y += push * .10;
    color += scenery(ray, 0.) * (1. - abs(2. * t - 1.));
  }`

// 波の傾きを持つ、くり返せる画像。風の向きにそろった波のスペクトルを逆フーリエ変換して作る。
// rg と ba に別々の波を入れ、シェーダーで大きさと向きを変えて重ねる。
function ripples() {
  const n = 256, out = new Float32Array(n * n * 4)
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function transform(re, im, start, step) {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1
      for (; j & bit; bit >>= 1) j ^= bit
      j ^= bit
      if (i < j) for (const a of [re, im]) [a[start + i * step], a[start + j * step]] = [a[start + j * step], a[start + i * step]]
    }
    for (let size = 2; size <= n; size *= 2) for (let k = 0; k < size / 2; k++) {
      const angle = 2 * Math.PI * k / size, c = Math.cos(angle), s = Math.sin(angle)
      for (let i = k; i < n; i += size) {
        const a = start + i * step, b = a + size / 2 * step
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c
        re[b] = re[a] - x
        im[b] = im[a] - y
        re[a] += x
        im[a] += y
      }
    }
  }
  for (const layer of [0, 2]) {
    // x方向の傾きを実部、z方向の傾きを虚部にまとめて一度に変換する。
    const re = new Float64Array(n * n), im = new Float64Array(n * n)
    for (let j = -30; j <= 30; j++) for (let i = 1; i <= 30; i++) {
      const k = Math.hypot(i, j)
      if (k < 4 || k > 30) continue
      const spread = (i / k) ** 2
      const size = spread * k ** -2 * Math.exp(-((4.5 / k) ** 4)) * Math.sqrt(-2 * Math.log(random() + 1e-9))
      const turn = random() * 2 * Math.PI, a = size * Math.cos(turn), b = size * Math.sin(turn)
      // 傾きは i·k·h。実数になるよう、反対向きの波と対にする。
      const at = (x, y) => (y + n) % n * n + (x + n) % n
      const xr = -i * b, xi = i * a, zr = -j * b, zi = j * a
      re[at(i, j)] += xr - zi
      im[at(i, j)] += xi + zr
      re[at(-i, -j)] += xr + zi
      im[at(-i, -j)] += -xi + zr
    }
    for (let y = 0; y < n; y++) transform(re, im, y * n, 1)
    for (let x = 0; x < n; x++) transform(re, im, x, n)
    let power = 0
    for (let i = 0; i < n * n; i++) power += re[i] ** 2 + im[i] ** 2
    const scale = 1 / Math.sqrt(power / n / n)
    for (let i = 0; i < n * n; i++) {
      out[i * 4 + layer] = re[i] * scale
      out[i * 4 + layer + 1] = im[i] * scale
    }
  }
  const map = new T.DataTexture(Uint16Array.from(out, T.DataUtils.toHalfFloat), n, n, T.RGBAFormat, T.HalfFloatType)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 8
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// 海面。視線と水面の交わる点を画素ごとに求めるので、水平線まで途切れない。
const depth = 1.45
const swimming = `
  vec3 color;
  if (dir.y > -.0004) color = scenery(dir, 0.);
  else {
    vec3 v = normalize(dir);
    float away = (cameraPosition.y + ${depth}) / -v.y;
    vec2 p = cameraPosition.xz + v.xz * away;
    float dot_ = away * pixel / max(-v.y, .02);
    vec2 slope = vec2(0.);
    float lost = .0003;
    for (int i = 0; i < 4; i++) {
      vec4 w = wave[i];
      float turn = w.w;
      mat2 to = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
      vec2 q = to * p / w.x;
      vec2 a = texture2D(waves, q - vec2(w.y * time, 0.)).rg;
      mat2 on = mat2(.8, -.6, .6, .8);
      vec2 b = texture2D(waves, on * q * 1.31 - vec2(w.y * time * 1.1, .4)).ba;
      slope += w.z * (a * to + (b * on) * to) * .7;
      float seen = 1. / (1. + pow(dot_ * 16. / w.x, 2.));
      lost += w.z * w.z * (1. - seen * seen);
    }
    // 風の強いところと弱いところで、さざ波の濃さが変わる。
    float gust = .62 + .76 * field(p * .035 + vec2(time * .02, 0.));
    slope *= gust;
    lost *= gust * gust;
    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
    float facing = max(dot(-v, n), .02);
    float sigma = sqrt(lost);
    float f = .02 + .98 * pow(1. - facing, 5. * exp(-2.69 * sigma)) / (1. + 22.7 * pow(sigma, 1.5));
    vec3 r = reflect(v, n);
    r.y = abs(r.y) + sigma * .35;
    float tall = r.y / max(length(r.xz), .05);
    vec3 sky = mix(scenery(vec3(r.xy, -abs(r.z) - .02), 2.5 + 9. * sigma), zenith, smoothstep(.35, 1.1, tall));
    // 浅瀬の砂地と、沖の深い青
    float reef = field(p * .045 + 3.) * .6 + field(p * .13) * .4;
    float deep = smoothstep(14., 95., length(p - vec2(0., 2.)) + 46. * (reef - .5));
    vec3 body = mix(vec3(.030, .275, .285), vec3(.010, .088, .145), deep);
    body *= .86 + .28 * reef;
    body += vec3(.012, .085, .075) * clamp(dot(slope, sun.xz) * 3.5 + .25, 0., 1.);
    // デッキの影
    vec2 over = p + sun.xz / sun.y * ${depth} - vec2(0., 2.9);
    vec2 side = abs(over) - vec2(4.95, 10.2);
    float open = smoothstep(-.12, .12, max(side.x, side.y) + slope.x * .5);
    body *= mix(.50, 1., open);
    vec3 h = normalize(sun - v);
    vec2 need = -h.xz / h.y - slope;
    float spread = 2. * (lost + .0016);
    float glint = exp(-dot(need, need) / spread) / (3.1416 * spread) * f / (4. * facing);
    color = mix(body, sky, f) + sunlight * min(glint * 1.1, 26.) * open;
    vec3 level = scenery(vec3(dir.x, .012 * -dir.z, dir.z), 3.);
    color = mix(color, level * .82, .75 * (1. - exp(-away / 2600.)));
  }`

function sea(uniforms, place) {
  Object.assign(uniforms, {
    waves: { value: ripples() }, sun: { value: place.at }, sunlight: { value: place.sun }, zenith: { value: color(0.13, 0.25, 0.46) },
    pixel: { value: 0.0008 },
    // くり返しの幅、流れる速さ、傾きの強さ、向き。長い波ほど速い。
    wave: { value: [[46, 0.052, 0.050, 2.2], [15, 0.092, 0.062, 1.75], [4.7, 0.165, 0.066, 2.6], [1.5, 0.29, 0.060, 1.5]].map(w => new T.Vector4(...w)) },
  })
  const mesh = backdrop(uniforms, swimming)
  return mesh
}

// 風雨にさらされた杭。縦の割れ目と、切り口の年輪。
function weathered(top) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  c.fillStyle = '#8b7761'
  c.fillRect(0, 0, 512, 512)
  if (top) for (let i = 0; i < 46; i++) {
    c.strokeStyle = i % 3 ? '#4a392a55' : '#2c211966'
    c.lineWidth = 1 + Math.random() * 3
    c.beginPath()
    c.ellipse(262, 250, i * 6, i * 5.7, i * 0.03, 0, 7)
    c.stroke()
  }
  for (let i = 0; i < (top ? 14 : 900); i++) {
    c.strokeStyle = ['#2a1f1640', '#5a483638', '#c9b89a30', '#1c140e66'][i % 4]
    c.lineWidth = 0.6 + Math.random() * (i % 40 ? 1.6 : 4)
    c.beginPath()
    if (top) {
      const a = Math.random() * 7
      c.moveTo(256, 256)
      c.lineTo(256 + 256 * Math.cos(a), 256 + 256 * Math.sin(a))
    } else {
      const x = Math.random() * 512, y = Math.random() * 512, long = 40 + Math.random() * 260
      c.moveTo(x, y)
      c.bezierCurveTo(x + 3, y + long / 3, x - 4, y + long / 1.5, x + Math.random() * 6 - 3, y + long)
    }
    c.stroke()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

// 杭とロープ。位置は art/nature_sets.py の piles と同じ。
function mooring(group) {
  const bark = weathered(false), rings = weathered(true)
  const side = new T.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2.5, roughness: 0.9 })
  const cap = new T.MeshStandardMaterial({ map: rings, bumpMap: rings, bumpScale: 1.5, roughness: 0.9 })
  const spots = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) spots.push([s * (court.x + 0.02), court.far + 0.02 + i * 3.4])
    spots.push([s * 1.62, court.far + 0.02])
  }
  const pile = new T.CylinderGeometry(0.142, 0.15, 2.3, 28, 1)
  spots.forEach(([x, z], i) => {
    const mesh = new T.Mesh(pile, [side, cap, cap])
    mesh.position.set(x, 0.6 - 1.15, z)
    mesh.rotation.y = i * 2.4
    group.add(mesh)
  })
  const twist = document.createElement('canvas')
  twist.width = twist.height = 64
  const c = twist.getContext('2d')
  c.fillStyle = '#c7ab7c'
  c.fillRect(0, 0, 64, 64)
  for (let i = -1; i < 3; i++) {
    const shade = c.createLinearGradient(0, i * 32, 24, i * 32 + 32)
    for (const [at, tone] of [[0, '#86693f'], [0.3, '#b99a6b'], [0.6, '#d3bb8d'], [1, '#86693f']]) shade.addColorStop(at, tone)
    c.fillStyle = shade
    c.beginPath()
    c.moveTo(0, i * 32)
    c.lineTo(64, i * 32 + 32)
    c.lineTo(64, i * 32 + 64)
    c.lineTo(0, i * 32 + 32)
    c.fill()
  }
  const strands = new T.CanvasTexture(twist)
  strands.colorSpace = T.SRGBColorSpace
  strands.wrapS = strands.wrapT = T.RepeatWrapping
  strands.repeat.set(46, 1)
  strands.anisotropy = 8
  const rope = new T.MeshStandardMaterial({ map: strands, bumpMap: strands, bumpScale: 1, roughness: 0.95 })
  const span = ([ax, az], [bx, bz], sag = 0.2) => {
    const points = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      return new T.Vector3(T.MathUtils.lerp(ax, bx, t), 0.44 - sag * 4 * t * (1 - t), T.MathUtils.lerp(az, bz, t))
    })
    group.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 48, 0.021, 10), rope))
  }
  const [left, right] = [spots.slice(0, 7), spots.slice(7)]
  for (const row of [left, right]) {
    for (let i = 0; i < 5; i++) span(row[i], row[i + 1])
    span(row[0], row[6])
  }
  span(left[6], right[6])
  // 杭に巻いたロープ
  const wrap = new T.TorusGeometry(0.152, 0.021, 10, 40).rotateX(Math.PI / 2)
  const coils = new T.InstancedMesh(wrap, rope, spots.length * 3)
  spots.forEach(([x, z], i) => {
    for (let j = 0; j < 3; j++) coils.setMatrixAt(i * 3 + j, new T.Matrix4().setPosition(x, 0.402 + j * 0.04, z))
  })
  group.add(coils)
}

function merged(parts, material) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(2, 2, 2), material, parts.length)
  const m = new T.Matrix4()
  parts.forEach(([x, y, z, a, b, c], i) => mesh.setMatrixAt(i, m.makeScale(a, b, c).setPosition(x, y, z)))
  mesh.receiveShadow = true
  return mesh
}

// テラスのガラスの手すり。寸法は art/nature_sets.py の rail_parts と同じ。
function railing(group, uniforms) {
  const steel = new T.MeshStandardMaterial({ color: 0xb4b4b6, metalness: 1, roughness: 0.24 })
  const edge = court.x - 0.07, far = court.far + 0.07, pitch = 1.4, long = court.near - court.far
  const parts = []
  for (const side of [-1, 1]) {
    for (let i = 0; i <= Math.floor(long / pitch); i++) parts.push([side * edge, 0.5, far + i * pitch, 0.012, 0.5, 0.035])
    parts.push([side * edge, 1.02, (court.near + court.far) / 2 + 0.035, 0.035, 0.018, long / 2 - 0.035])
  }
  for (let i = 1; i < 7; i++) parts.push([-edge + i * 2 * edge / 7, 0.5, far, 0.035, 0.5, 0.012])
  parts.push([0, 1.02, far, court.x - 0.035, 0.018, 0.035])
  group.add(merged(parts, steel))
  const glass = new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 spot, n; varying vec2 at; void main() { at = uv; n = mat3(modelMatrix) * normal; vec4 p = modelMatrix * vec4(position, 1.); spot = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 spot, n; varying vec2 at; uniform float dim; ${distant}
      void main() {
        vec3 v = normalize(spot - cameraPosition);
        float f = .04 + .96 * pow(1. - abs(dot(v, n)), 5.);
        vec3 r = reflect(v, n);
        r.z = -abs(r.z);
        vec3 seen = scenery(r, 0.);
        // 上端の切り口は、厚みのぶんだけ緑がかって光る。
        float cut = smoothstep(.985, .995, at.y);
        gl_FragColor = vec4(mix(seen, vec3(.35, .55, .50), cut) * dim, max(f * .8 + .035, cut * .55));
      }`,
  })
  const pane = (length, x, z, turn) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(length, 0.86), glass)
    mesh.position.set(x, 0.49, z)
    mesh.rotation.y = turn
    group.add(mesh)
  }
  pane(2 * edge, 0, far, 0)
  for (const side of [-1, 1]) pane(long, side * edge, (court.near + court.far) / 2, -side * Math.PI / 2)
}

// 木漏れ日。真上から焼き付けた日当たりを太陽から見た向きに直し、投光器のフィルムとして選手や用具に映す。
function dappled(place) {
  const distance = 40, reach = 9.4
  const lamp = new T.SpotLight(place.sun, Math.PI, 0, Math.atan(reach / distance), 0, 0)
  lamp.position.copy(place.at).multiplyScalar(distance)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(2048, 2048)
  Object.assign(lamp.shadow.camera, { near: 20, far: 60 })
  Object.assign(lamp.shadow, { bias: -0.0004, normalBias: 0.012, radius: 3 })
  return {
    lamp,
    develop({ image }) {
      const n = 256, film = document.createElement('canvas')
      film.width = film.height = n
      const c = film.getContext('2d', { willReadFrequently: true })
      c.drawImage(image, 0, 0, n, n)
      const source = c.getImageData(0, 0, n, n), result = c.createImageData(n, n)
      const forward = place.at.clone().negate(), right = new T.Vector3().crossVectors(forward, new T.Vector3(0, 1, 0)).normalize()
      const up = new T.Vector3().crossVectors(right, forward), ray = new T.Vector3()
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const a = ((x + 0.5) / n * 2 - 1) * reach / distance, b = (1 - (y + 0.5) / n * 2) * reach / distance
        ray.copy(forward).addScaledVector(right, a).addScaledVector(up, b)
        // 焼き付けた面は高さ0.9。
        const t = (lamp.position.y - 0.9) / -ray.y
        const u = Math.floor(((lamp.position.x + ray.x * t) / 18 + 0.5) * n), v = Math.floor(((lamp.position.z + ray.z * t) / 18 + 0.5) * n)
        const at = (y * n + x) * 4
        const level = u < 0 || v < 0 || u >= n || v >= n ? 90 : source.data[(v * n + u) * 4]
        result.data.set([level, level, level, 255], at)
      }
      c.putImageData(result, 0, 0)
      lamp.map = new T.CanvasTexture(film)
    },
  }
}

/** 選ばれそうな場所の画像を先に取りに行く。 */
export function fetchAhead(name) {
  const parts = name === 'forest' ? ['far', 'mid', 'near', 'leaves'] : ['back']
  for (const part of [...parts, 'floor', 'shade', 'env']) new Image().src = `/${name}-${part}.webp`
}

/** 選ばれた場所を組み立てる。画像が届いたら ready を呼び、それまでは空の色だけを見せる。 */
export function nature(name, { film, renderer, ready }) {
  const place = places[name]
  const group = new T.Group()
  group.visible = false
  const files = []
  let leaves, dapple
  let waiting = 0, dropped = false, light
  const arrive = () => {
    if (--waiting || dropped) return
    if (dapple) {
      dapple.develop(leaves)
      group.add(dapple.lamp, dapple.lamp.target)
    }
    group.visible = true
    ready()
  }
  const image = part => {
    waiting++
    const map = picture(`${name}-${part}.webp`, arrive)
    map.wrapS = map.wrapT = T.ClampToEdgeWrapping
    files.push(map)
    return map
  }
  const uniforms = { map: { value: image(name === 'forest' ? 'far' : 'back') }, frame: { value: new T.Vector3(half, place.low ?? low, high) }, time: { value: 0 }, dim: { value: 1 } }
  if (name === 'sea') group.add(sea(uniforms, place))
  else if (name === 'sky') group.add(backdrop(uniforms, drifting))
  else {
    const far = grove(uniforms.map.value, uniforms, { side: 38, back: -34, near: 30, round: 20 })
    const mid = grove(image('mid'), uniforms, { side: 17, back: -20, near: 14, round: 9, cut: true })
    const near = grove(image('near'), uniforms, { side: 8.6, back: -10.8, near: 12, round: 4, cut: true })
    ;[far, mid].forEach((mesh, i) => { mesh.renderOrder = -10 + i })
    near.renderOrder = -6
    group.add(far, mid, near, sunbeams(place, uniforms))
  }
  const photo = { map: image('floor'), shade: image('shade'), eye, frame: new T.Vector3(half, low, place.floorTop ?? floorTop), fade: !!place.wide }
  photo.map.anisotropy = 8
  const edge = place.edge ?? 0, wide = 2 * (place.wide ?? court.x + edge), end = (place.far ?? court.far) - edge
  const floor = film.surface(wide, court.near - end, { photo, gloss: place.gloss ?? 0, blur: place.blur, glare: 1.6 })
  floor.rotation.x = -Math.PI / 2
  floor.position.z = (court.near + end) / 2
  floor.renderOrder = -8
  floor.material.uniforms.shade.value.setRGB(...place.shade, T.LinearSRGBColorSpace)
  group.add(floor)
  if (name === 'sky') railing(group, uniforms)
  if (name === 'sea') mooring(group)
  if (place.leaves) {
    leaves = image('leaves')
    dapple = dappled(place)
  }
  waiting++
  surroundings(renderer, map => {
    light = map
    if (dropped) map?.dispose()
    arrive()
  }, name + '-env.webp')

  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    group, place, leaves,
    get light() { return light },
    /** 木漏れ日を映す投光器。使う間は太陽の代わりになる。 */
    get lamp() { return dapple?.lamp.map && dapple.lamp },
    draw(now, dim = 1) {
      uniforms.time.value = quiet.matches ? 12 : now / 1000 % 36000
      uniforms.dim.value = dim
      floor.material.uniforms.gain.value.setScalar(dim)
      if (leaves) floor.material.uniforms.stir.value = uniforms.time.value + 1
    },
    dispose() {
      dropped = true
      group.removeFromParent()
      film.discard(floor)
      group.traverse(({ geometry, material }) => {
        geometry?.dispose()
        for (const one of [material ?? []].flat()) {
          one.map?.dispose()
          one.dispose()
        }
      })
      uniforms.waves?.value.dispose()
      files.forEach(map => map.dispose())
      light?.dispose()
      dapple?.lamp.map?.dispose()
      dapple?.lamp.dispose()
    },
  }
}
