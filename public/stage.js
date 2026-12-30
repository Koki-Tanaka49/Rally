import * as T from './three.module.js'
import { t } from './i18n.js'
import { paintName } from './name.js'
import { letter, paidTag, poster } from './notices.js'

// art/layout.json と同じ会場の寸法。背景の画像はこの位置から撮影している。
const stand = { front: 12.6, side: 11.5, corner: 5, back: 12 }
const eye = new T.Vector3(0, 3.3, 11.8), half = 0.92, low = -0.24, high = 0.52
const court = { x: 4.84, far: -7.2, near: 9.6, height: 0.92 }

const loader = new T.TextureLoader()
export function picture(file, setup) {
  const map = loader.load('/' + file, setup)
  map.minFilter = T.LinearMipmapLinearFilter
  return map
}

// 客席の段、上階、天井をなぞる面。ここへ撮影位置から画像を投影するので、カメラが動くと奥行きどおりにずれる。
function bowl() {
  const profile = [[-60, -0.02], [-0.2, -0.02], [-0.2, 1.1], [13.8, 6.0], [14.6, 8.2], [14.6, 9.8], [24.5, 15.8], [25, 20], [0, 20.4], [-60, 20.4]]
  const steps = 72, vertices = [], indices = []
  for (const [d, y] of profile) {
    const inward = d < -1
    const r = stand.corner + Math.max(d, -1)
    const a = stand.back + stand.front - stand.corner, b = stand.side - stand.corner
    const arc = r * Math.PI / 2, total = 2 * a + 2 * arc + 2 * b
    for (let i = 0; i <= steps; i++) {
      let s = total * i / steps, x, z
      const near = -(stand.front - stand.corner)
      if (s < a) [x, z] = [-b - r, stand.back - s]
      else if ((s -= a) < arc) [x, z] = [-b - r * Math.cos(s / r), near - r * Math.sin(s / r)]
      else if ((s -= arc) < 2 * b) [x, z] = [-b + s, near - r]
      else if ((s -= 2 * b) < arc) [x, z] = [b + r * Math.sin(s / r), near - r * Math.cos(s / r)]
      else [x, z] = [b + r, near + s - arc]
      vertices.push(inward ? 0 : x, y, inward ? Math.max(z, -3) : z)
    }
  }
  const n = steps + 1
  for (let j = 0; j < profile.length - 1; j++)
    for (let i = 0; i < steps; i++) {
      const a = j * n + i
      indices.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
    }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

// 電光掲示板の絵。左半分にゲームの名前、右半分に告知を出す。
function ledBoard() {
  return poster(2048, 128, 0, (c, notice) => {
    const base = c.createLinearGradient(0, 0, 0, 128)
    base.addColorStop(0, '#04143f')
    base.addColorStop(1, '#0a3b9c')
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 128)
    c.save()
    c.translate(512, 0)
    c.transform(1, 0, -0.35, 1, 22, 0)
    c.fillStyle = '#0f57d8'
    for (let j = 0; j < 9; j++) c.fillRect(-500 + j * 21, 0, 4 + j, 128)
    c.fillStyle = '#ff7a1c'
    c.fillRect(-292, 0, 12, 128)
    c.fillRect(296, 0, 12, 128)
    c.fillStyle = '#0f57d8'
    for (let j = 0; j < 9; j++) c.fillRect(490 - j * 21, 0, 4 + j, 128)
    c.fillStyle = '#eef5ff'
    c.textAlign = 'center'
    const width = paintName(c, '900', 92, -10, 97, 470)
    c.fillStyle = '#ff8a2a'
    c.beginPath()
    c.arc(width / 2 + 10, 88, 11, 0, 7)
    c.fill()
    c.restore()
    c.fillStyle = notice.ground
    c.fillRect(1024, 0, 1024, 128)
    c.fillStyle = notice.mark
    c.fillRect(1024, 0, 1024, 5)
    c.fillRect(1024, 123, 1024, 5)
    c.textAlign = 'center'
    letter(c, t(notice.title), 1390, 68, 76, 500, '#f2f5fa')
    letter(c, t(notice.line), 1820, 68, 44, 330, notice.mark)
    paidTag(c, notice, 1078, 64, 34)
  })
}

export function stage(parent, surface) {
  const uniforms = {
    calm: { value: picture('stands.webp') }, up: { value: picture('stands-up.webp') }, down: { value: picture('stands-down.webp') },
    eye: { value: eye }, frame: { value: new T.Vector3(half, low, high) },
    time: { value: 0 }, age: { value: -1 }, loud: { value: 0 }, still: { value: 0 }, dim: { value: 1 }, glare: { value: 100 },
  }
  const stands = new T.Mesh(bowl(), new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, toneMapped: false,
    vertexShader: `varying vec3 spot; void main() { spot = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 spot;
      uniform sampler2D calm, up, down; uniform vec3 eye, frame; uniform float time, age, loud, still, dim, glare;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float field(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
      vec3 light(sampler2D map, vec2 uv) { vec3 c = texture2D(map, uv).rgb; return c * c * c * 16.; }
      void main() {
        vec3 ray = spot - eye;
        float depth = max(-ray.z, .8);
        vec2 uv = vec2(.5 + ray.x / depth / frame.x * .5, (ray.y / depth - frame.y) / (frame.z - frame.y));
        uv = clamp(uv, .001, .999);
        // 観客のいる帯だけを、一人ぶんほどの大きさのむらでゆっくり揺らす。
        float crowd = smoothstep(.205, .25, uv.y) * (1. - smoothstep(.70, .74, uv.y)) * (1. - still);
        vec2 cell = uv * vec2(118., 48.);
        float who = field(cell);
        float drift = field(cell * .37 + 11.);
        vec2 seat = uv + crowd * vec2(sin(time * 1.3 + drift * 9.) * .0005, sin(time * 1.9 + drift * 11.) * .0004);
        vec3 color = light(calm, seat);
        // 立ち上がる速さと座る速さに個人差をつける。
        float rise = smoothstep(0., .22, age - who * .42) * (1. - smoothstep(0., .5, age - 1.15 - loud * 1.5 - who * .9));
        if (rise > 0.) {
          float swing = .5 + .5 * sin(age * 9. + who * 5.);
          // 跳ねる動きは広い範囲でそろえ、像が渦を巻かないようにする。
          vec2 hop = uv - vec2(0., crowd * abs(sin(age * 6. + field(cell * .07) * 7.)) * .003);
          color = mix(color, mix(light(up, hop), light(down, hop), smoothstep(.25, .75, swing)), rise);
          // 客席で光るカメラのフラッシュ
          vec2 grid = uv * vec2(90., 38.);
          float tick = floor(time * 7.);
          float lucky = step(.9965 - .002 * loud, hash(floor(grid) + tick * 17.3));
          vec2 at = fract(grid) - .5 - (vec2(hash(floor(grid) + 3.), hash(floor(grid) + 9.)) - .5) * .5;
          color += crowd * lucky * smoothstep(.17, .11, length(at)) * exp(-fract(time * 7.) * 5.) * vec3(9., 10., 12.);
        }
        // 天井灯に照らされた空気のかすみ
        color *= dim;
        // 天井の灯りだけが上限に届く。
        color = min(color, vec3(glare));
        color += vec3(.0035, .0060, .0125) * (.5 + smoothstep(.15, .6, uv.y));
        gl_FragColor = vec4(color, 1.);
      }`,
  }))
  stands.frustumCulled = false
  parent.add(stands)

  const floor = surface(2 * court.x, court.near - court.far, {
    light: picture('light-court.webp'), paint: courtPaint(), gloss: 0.26, blur: 5, grit: 1, glare: 1.1,
  })
  floor.rotation.x = -Math.PI / 2
  floor.position.z = (court.near + court.far) / 2
  parent.add(floor)

  // LEDフェンス。土台の箱と、少し前に出した表示面。
  const board = ledBoard()
  board.map.wrapS = T.RepeatWrapping
  const panels = []
  function fence(length, x, z, turn) {
    const group = new T.Group()
    group.position.set(x, 0, z)
    group.rotation.y = turn
    parent.add(group)
    const body = new T.Mesh(new T.BoxGeometry(length, court.height, 0.1), new T.MeshStandardMaterial({ color: 0x07080b, roughness: 0.5 }))
    body.position.set(0, court.height / 2, -0.055)
    const screen = new T.Mesh(new T.PlaneGeometry(length, court.height * 0.8), new T.ShaderMaterial({
      uniforms: { map: { value: board.map }, shift: { value: 0 }, tiles: { value: new T.Vector2(Math.round(length / 9), length) } },
      vertexShader: 'varying vec2 at; varying vec3 view; void main() { at = uv; vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `
        varying vec2 at; varying vec3 view; uniform sampler2D map; uniform float shift; uniform vec2 tiles;
        void main() {
          vec3 color = texture2D(map, vec2(at.x * tiles.x + shift, at.y)).rgb;
          // 近くで見えるLEDの粒と、約1.3mごとのパネルの継ぎ目
          vec2 dots = vec2(at.x * tiles.y * 78., at.y * 58.);
          vec2 width = fwidth(dots);
          float near = 1. - smoothstep(.25, .6, max(width.x, width.y));
          color *= mix(1., 1.9 * smoothstep(.52, .2, length(fract(dots) - .5)), near);
          float seam = abs(fract(at.x * tiles.y / 1.76) - .5);
          color *= .35 + .65 * smoothstep(.5, .496, seam);
          gl_FragColor = vec4(color * 1.35, 1.);
        }`,
    }))
    screen.position.set(0, court.height * 0.53, 0.001)
    const cap = new T.Mesh(new T.BoxGeometry(length, 0.028, 0.13), new T.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.45, metalness: 1 }))
    cap.position.set(0, court.height, -0.055)
    group.add(body, screen, cap)
    panels.push(screen.material.uniforms.shift)
  }
  fence(2 * court.x, 0, court.far, 0)
  for (const side of [-1, 1]) fence(court.near - court.far, side * court.x, (court.near + court.far) / 2, -side * Math.PI / 2)

  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  let rested = true
  /**
   * soft では天井の灯りを抑え、見上げたときに球が光へ溶け込まないようにする。
   * rest は、点が入ってから次の球が出るまでの間。掲示板の告知はその始まりに替える。
   */
  return (now, elapsed, loud, dim = 1, soft = false, rest = true) => {
    if (rest && !rested) board.next()
    rested = rest
    board.refresh()
    uniforms.dim.value = dim
    uniforms.glare.value = soft ? 0.75 : 100
    floor.material.uniforms.gain.value.setScalar(dim)
    uniforms.time.value = now / 1000 % 3600
    uniforms.age.value = elapsed < 8 ? elapsed : -1
    uniforms.loud.value = loud ? 1 : 0
    uniforms.still.value = quiet.matches ? 1 : 0
    for (const shift of panels) shift.value = quiet.matches ? 0 : now / 1000 * 0.012 % 1
  }
}

// スポーツマットの赤。継ぎ目、競技領域の白線、靴のこすれ跡。アルファ側はつやのむら。
function courtPaint() {
  const canvas = document.createElement('canvas')
  const w = canvas.width = 1180, h = canvas.height = 2048
  const c = canvas.getContext('2d')
  const unit = w / (2 * court.x)
  c.fillStyle = '#7d2724'
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 420; i++) {
    const x = w / 2 + (Math.random() - 0.5) * w * 0.8, y = Math.random() * h
    c.strokeStyle = i % 3 ? '#33080a20' : '#d8909018'
    c.lineWidth = 0.8 + Math.random() * 2.4
    c.beginPath()
    c.arc(x, y, 8 + Math.random() * 60, i, i + 0.3 + Math.random() * 0.9)
    c.stroke()
  }
  c.fillStyle = '#3d0f0fa0'
  for (let x = 1; x < 5; x++) c.fillRect(x * w / 5, 0, 1.6, h)
  c.strokeStyle = '#e8dfd8d8'
  c.lineWidth = 0.055 * unit
  c.strokeRect(0.42 * unit, 0.42 * unit, w - 0.84 * unit, h - 0.84 * unit)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(w / 2 + side * 3.35 * unit, 7.2 * unit)
    c.rotate(-side * Math.PI / 2)
    c.transform(1, 0, -0.18, 1, 0, 0)
    c.textAlign = 'center'
    c.fillStyle = '#eee4dcbf'
    paintName(c, '900', 0.72 * unit, 0, 0.25 * unit, 4.4 * unit)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// 会場の全天球画像から、映り込みと環境光を作る。
export function surroundings(renderer, ready, file = 'surroundings.webp') {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return ready()
  const map = picture(file, () => {
    const room = new T.Scene()
    const sphere = new T.Mesh(new T.SphereGeometry(10, 64, 32), new T.ShaderMaterial({
      uniforms: { map: { value: map } }, side: T.BackSide,
      vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 dir; uniform sampler2D map;
        void main() {
          vec3 d = normalize(dir);
          vec2 uv = vec2(.5 + atan(d.x, -d.z) / 6.2831853, .5 + asin(clamp(d.y, -1., 1.)) / 3.14159265);
          vec4 c = textureLod(map, uv, 0.); c *= c;
          gl_FragColor = vec4(c.rgb * c.rgb * 64., 1.);
        }`,
    }))
    room.add(sphere)
    const generator = new T.PMREMGenerator(renderer)
    const target = generator.fromScene(room, 0, 0.1, 20, { size: 256 })
    // 受け取った側は画像だけを捨てればよい。
    target.texture.addEventListener('dispose', () => target.dispose())
    ready(target.texture)
    generator.dispose()
    sphere.geometry.dispose()
    sphere.material.dispose()
    map.dispose()
  })
}
