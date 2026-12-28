import * as T from './three.module.js'
import { radius } from './physics.js'
import { unreflected } from './picture.js'

// 球のエフェクト。打った選手が選んだ尾、粒、縁の色を球に付ける。
// 球そのものはいつもの橙色を残し、球に重なる光は消す。どれを選んでも球の見やすさは変わらない。

const { clamp, lerp } = T.MathUtils
// look は尾の描き方の番号、width は尾の半分の幅(メートル)、life は尾の長さ(ミリ秒)。
// 粒は shape の形で毎秒 rate 個まき、fall で落ち(負なら昇り)、size の大きさから消えていく。
const styles = {
  rainbow: { look: 1, width: 0.105, life: 330, tint: 0xff3df0, reach: 0.1, shape: 1, rate: 34, size: 0.05, fall: 0.3, colors: [0xff4d6a, 0xffd23d, 0x3dff8b, 0x46b4ff, 0xc46bff] },
  gale: { look: 2, width: 0.115, life: 270, tint: 0x3f9dff, shape: 0, rate: 16, size: 0.022, fall: 0, colors: [0xffffff, 0x6fc0ff] },
  bamboo: { look: 3, width: 0.085, life: 300, tint: 0x3fd45a, shape: 2, rate: 30, size: 0.085, fall: 0.9, colors: [0x3fbf4a, 0x8be04e, 0x1f9a4a] },
  stardust: { look: 4, width: 0.115, life: 360, tint: 0x8a6bff, shape: 1, rate: 46, size: 0.07, fall: 0.15, colors: [0xffe27a, 0xffffff, 0x9fb6ff] },
  neon: { look: 5, width: 0.095, life: 310, tint: 0xff2f9e, shape: 5, rate: 20, size: 0.045, fall: 0, colors: [0xff2f9e, 0x21e6ff] },
  foxfire: { look: 6, width: 0.12, life: 320, tint: 0x4fc8ff, shape: 4, rate: 26, size: 0.1, fall: -0.7, colors: [0x57d0ff, 0x8f8bff] },
  gears: { look: 7, width: 0.085, life: 300, tint: 0xffb340, shape: 3, rate: 22, size: 0.085, fall: 0.8, colors: [0xffc45a, 0xd98a35, 0xfff0c0] },
  lava: { look: 8, width: 0.115, life: 320, tint: 0xff4a10, shape: 0, rate: 44, size: 0.034, fall: 1.9, colors: [0xff7a1a, 0xffc53a, 0xff3608] },
  bolt: { look: 9, width: 0.15, life: 290, tint: 0xffe14a, shape: 6, rate: 24, size: 0.09, fall: 0, colors: [0xfff3a0, 0x7fb0ff] },
  ice: { look: 10, width: 0.1, life: 320, tint: 0x5fd8ff, shape: 5, rate: 36, size: 0.06, fall: 1.1, colors: [0xbdf2ff, 0x5fc4ff, 0xffffff] },
  dragon: { look: 11, width: 0.135, life: 350, tint: 0x2fe08a, shape: 5, rate: 26, size: 0.05, fall: 0.5, colors: [0x2fe08a, 0xffc94a] },
}

const shared = `
  uniform vec3 ballAt; uniform float ballSize; varying vec2 screen, ballScreen; varying float ballSpan;
  void locate(vec4 view) {
    gl_Position = projectionMatrix * view; screen = gl_Position.xy / gl_Position.w;
    vec4 q = projectionMatrix * modelViewMatrix * vec4(ballAt, 1.);
    ballScreen = q.xy / q.w; ballSpan = ballSize * projectionMatrix[1][1] / q.w;
    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0]; screen.x *= aspect; ballScreen.x *= aspect;
  }`
const common = `
  varying vec2 screen, ballScreen; varying float ballSpan;
  // 球の上と、そのすぐ外側には何も重ねない。
  float clear() { return smoothstep(1.04, 1.5, distance(screen, ballScreen) / ballSpan); }
  // 明るい背景の上でも見えるよう、光の強さのぶんだけ後ろを隠す。
  vec4 lit(vec3 c, float a) { c *= a * clear(); return vec4(c, .96 * min(1., 1.7 * max(c.r, max(c.g, c.b)))); }`
const blend = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, side: T.DoubleSide }

// u は球から尾の先へ 0〜1、v は幅の方向に −1〜1、run は床に対して動かない距離。
const paint = `
  varying float u, v, run; uniform float look, time, power;
  ${common}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
  vec3 hue(float h) { return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
  float line(float d, float w) { return smoothstep(w, w * .25, abs(d)); }
  void main() {
    float tail = 1. - u, a = abs(v), edge = smoothstep(1., .72, a); vec3 c = vec3(0.); float k = 1.;
    if (look < 1.5) { // 虹
      float w = clamp(v * .5 + .5 + .05 * sin(run * 9. - time * 9.), 0., 1.);
      c = pow(hue(w * .83), vec3(1.5)) * 1.55 + .10; c += line(fract(w * 7.) - .5, .5) * .12; k = edge * pow(tail, .7);
    } else if (look < 2.5) { // 疾風
      float lane = floor((v + 1.) * 5.), gust = smoothstep(.42, .6, cloud(vec2(run * 2.2 + lane * 7., lane)));
      float thread = line(fract((v + 1.) * 5.) - .5, .34);
      c = mix(vec3(.05, .28, 1.), vec3(1.), thread * .7) * (thread * gust * 2.6 + .7 * exp(-a * 2.6)); k = edge * tail;
    } else if (look < 3.5) { // 笹
      float s = sin(run * 7.) * .5, t = -s;
      c = vec3(.04, .55, .10) * exp(-a * 2.2) * 1.1 + vec3(.25, 1., .18) * line(v - s, .16) * 1.5 + vec3(.6, 1., .2) * line(v - t, .12); k = edge * tail;
    } else if (look < 4.5) { // 星くず
      float n = cloud(vec2(run * 5., v * 2.)) * cloud(vec2(run * 13., v * 5. + 4.)) * 2.4;
      vec2 cell = vec2(run * 26., v * 5.); float star = step(.84, hash(floor(cell))) * smoothstep(.45, .0, length(fract(cell) - .5));
      c = mix(vec3(.16, .10, 1.), vec3(.95, .16, .9), cloud(vec2(run * 3., v + 9.))) * (n + .35) * 1.5 + star * vec3(3., 2.6, 1.6); k = edge * pow(tail, .8);
    } else if (look < 5.5) { // ネオン
      float up = line(v - .72, .14) + .32 * exp(-abs(v - .72) * 6.), down = line(v + .72, .14) + .32 * exp(-abs(v + .72) * 6.);
      float rung = step(.62, fract(run * 5. - time * 2.)) * line(a, .6) * .4;
      c = vec3(1., .03, .40) * up * 2.4 + vec3(.02, .75, 1.) * down * 2.2 + vec3(.45, .12, 1.) * rung * 2.; k = pow(tail, .7);
    } else if (look < 6.5) { // 狐火
      float n = cloud(vec2(run * 6. + time * 4., v * 2.4)), f = smoothstep(.12, .75, (1.15 - a) * tail * .95 + n * .62 - .42);
      c = mix(vec3(.03, .16, 1.), vec3(.35, .95, 1.), f) * f * 1.5 + vec3(1.) * smoothstep(.85, 1., f) * .4; k = smoothstep(1., .85, a);
    } else if (look < 7.5) { // 歯車
      float tick = step(.55, fract(run * 16.)) * line(a - .72, .22), core = line(v, .22);
      c = vec3(1., .46, .06) * (core * 1.7 + line(a - .95, .08) * 1.1 + tick * 1.5 + .22); k = tail;
    } else if (look < 8.5) { // 溶岩
      float n = cloud(vec2(run * 9., v * 3.)), crack = smoothstep(.17, .0, abs(n - .5)), f = smoothstep(0., .5, tail + .5 * n - a * .8);
      c = mix(vec3(.62, .035, .0), vec3(1., .30, .02), n) * 1.1 + vec3(1., .75, .22) * crack * 2.1; k = f * tail * edge;
    } else if (look < 9.5) { // 稲妻
      float t = floor(time * 26.), grow = min(1., u * 7.);
      float p = ((cloud(vec2(run * 7., t)) - .5) * 1.5 + (cloud(vec2(run * 25., t + 5.)) - .5) * .5) * grow;
      float q = ((cloud(vec2(run * 9., t + 30.)) - .5) * 1.9) * grow;
      float d = abs(v - p), e = abs(v - q);
      c = vec3(1., .98, .8) * smoothstep(.13, .03, d) * 2.6 + vec3(1., .72, .06) * exp(-d * 5.5) * 1.5 + vec3(.25, .45, 1.) * (smoothstep(.09, .02, e) * 1.6 + exp(-e * 8.) * .6); k = pow(tail, .6) * smoothstep(1., .85, a);
    } else if (look < 10.5) { // 氷
      vec2 g = vec2(run * 8., v * 1.7 + run * 1.3), cell = floor(g); float near = 9., far = 9., facet = 0.;
      // 割れた氷。いちばん近い2つの核の境目が、結晶の稜線になる。
      for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 n = cell + vec2(i, j), q = n + .12 + .76 * vec2(hash(n), hash(n + 7.)) - g; float d = abs(q.x) * .8 + abs(q.y);
        if (d < near) { far = near; near = d; facet = hash(n + 3.); } else far = min(far, d); }
      float rim = smoothstep(.13, .0, far - near);
      c = mix(vec3(.01, .20, .95), vec3(.30, .85, 1.), facet) * (.45 + facet * .9) + vec3(.75, 1., 1.) * rim * 1.5; k = edge * tail;
    } else { // 龍
      float s = sin(run * 8. - time * 12.) * .68, front = cos(run * 8. - time * 12.);
      float g = line(v - s, .30), h = line(v + s, .22);
      float scale = .65 + .5 * step(.5, fract(run * 22. + v * 2.));
      c = vec3(.02, .95, .32) * (g * scale * (1.4 + .7 * front) + .30 * exp(-abs(v - s) * 4.)) + vec3(1., .58, .06) * (h * (1.6 - .8 * front) + .30 * exp(-abs(v + s) * 4.)); k = pow(tail, .7);
    }
    gl_FragColor = lit(c, k * power);
  }`

// 粒の形。0 丸、1 星、2 笹の葉、3 歯車、4 炎、5 ひし形、6 稲妻、7 広がる光。
const forms = `
  varying vec2 at; varying vec4 color; varying float form;
  ${common}
  void main() {
    vec2 p = at; float r = length(p), m = 0., white = 0.;
    if (form < .5) { m = smoothstep(1., .1, r); white = smoothstep(.5, 0., r); }
    else if (form < 1.5) { m = smoothstep(.09, .0, abs(p.x * p.y)) * smoothstep(1., .25, r) + smoothstep(.4, 0., r); white = smoothstep(.35, 0., r); }
    else if (form < 2.5) { float w = .30 * (1. - p.x * p.x) * (1. - .35 * p.x); m = smoothstep(w, w - .07, abs(p.y)) * step(abs(p.x), 1.); white = .35 * smoothstep(.05, .0, abs(p.y)); }
    else if (form < 3.5) { float a = atan(p.y, p.x), rim = .74 + .20 * smoothstep(-.3, .3, sin(a * 8.)); m = smoothstep(rim, rim - .07, r) * smoothstep(.26, .33, r); white = .3 * smoothstep(.1, .0, abs(r - .5)); }
    else if (form < 4.5) { vec2 q = vec2(p.x * (1.25 + .75 * p.y), p.y * .95 + .1); float d = length(q); m = smoothstep(.75, .15, d); white = .7 * smoothstep(.4, .0, length(q + vec2(0., .22))); }
    else if (form < 5.5) { float d = abs(p.x) * 1.7 + abs(p.y); m = smoothstep(1., .9, d) * (.55 + .45 * step(0., p.x)); white = .5 * step(0., p.x * p.y) * step(d, .9); }
    else if (form < 6.5) { float x = p.x - .34 * (abs(fract(p.y * 1.4 + .2) * 2. - 1.) * 2. - 1.); m = smoothstep(.13, .04, abs(x)) * smoothstep(1., .7, abs(p.y)); white = m * .7; }
    else { m = .8 * exp(-r * r * 4.5) * smoothstep(1., .6, r) + .55 * smoothstep(.10, .0, abs(r - .74)); white = .3 * exp(-r * r * 9.); }
    if (m < .01) discard;
    gl_FragColor = lit(mix(color.rgb, vec3(1.), white) * 1.9, m * color.a);
  }`

const samples = 40, grains = 150

/** 球の縁を、エフェクトの色で光らせる。flair は skin() が返す値。 */
function skin(material) {
  const uniforms = { flair: { value: new T.Color() }, flairOn: { value: 0 }, flairReach: { value: 0.36 }, flairHue: { value: 0 } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 flair; uniform float flairOn, flairReach, flairHue;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 facing = normalize(normal); // 大写しでは、縁だけを細くやわらかく光らせる。
          float close = smoothstep(4., 1., length(vViewPosition)), from = mix(flairReach, .5, close);
          float rim = smoothstep(from, from + mix(.22, .5, close), 1. - abs(dot(facing, normalize(vViewPosition)))) * flairOn * mix(1., .75, close);
          vec3 paint = flairHue > 0. ? clamp(abs(mod(atan(facing.y, facing.x) * .9549 + flairHue + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.) : flair;
          diffuseColor.rgb = mix(diffuseColor.rgb, paint, rim); totalEmissiveRadiance = mix(totalEmissiveRadiance, paint * .7, rim); }`)
  }
  material.needsUpdate = true
  return uniforms
}
const skins = new WeakMap()

/**
 * parent の座標で動く ball に、尾と粒を付ける。
 * wear(id) で種類を選び(省くと何も出さない)、step() を毎コマ、burst() を打球と着台で呼ぶ。
 */
export function trail(parent, ball, calm = false) {
  if (!skins.has(ball.material)) skins.set(ball.material, skin(ball.material))
  const flair = skins.get(ball.material)
  const place = { ballAt: { value: new T.Vector3() }, ballSize: { value: radius } }
  const history = Array.from({ length: samples }, () => ({ time: 0, run: 0, point: new T.Vector3() }))

  const ribbon = new T.BufferGeometry()
  const buffer = (count, size) => new T.BufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage)
  const positions = buffer(samples * 2, 3), along = buffer(samples * 2, 3), marks = buffer(samples * 2, 4)
  ribbon.setAttribute('position', positions)
  ribbon.setAttribute('along', along)
  ribbon.setAttribute('mark', marks)
  ribbon.setIndex(Array.from({ length: samples - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map(j => i * 2 + j)).flat())
  ribbon.setDrawRange(0, 0)
  const band = new T.Mesh(ribbon, new T.ShaderMaterial({
    ...blend, uniforms: { ...place, look: { value: 1 }, time: { value: 0 }, power: { value: 1 } },
    vertexShader: `attribute vec3 along; attribute vec4 mark; varying float u, v, run; ${shared}
      void main() { u = mark.x; v = mark.y; run = mark.z; vec4 view = modelViewMatrix * vec4(position, 1.);
        // 視線に沿って飛ぶ間も幅が残るよう、画面の上での進む向きに直角に広げる。
        vec3 way = (modelViewMatrix * vec4(along, 0.)).xyz; vec2 flat2 = way.xy - way.z * view.xy / view.z;
        vec2 across = length(flat2) > .0001 ? normalize(vec2(-flat2.y, flat2.x)) : vec2(1., 0.);
        view.xy += across * v * mark.w; locate(view); }`,
    fragmentShader: paint,
  }))

  const quad = new T.InstancedBufferGeometry()
  quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  quad.setIndex([0, 1, 2, 0, 2, 3])
  const field = size => {
    const attribute = new T.InstancedBufferAttribute(new Float32Array(grains * size), size)
    return attribute.setUsage(T.DynamicDrawUsage)
  }
  const spots = field(3), shapes = field(3), dyes = field(4)
  quad.setAttribute('spot', spots)
  quad.setAttribute('shape', shapes)
  quad.setAttribute('dye', dyes)
  quad.instanceCount = 0
  const dust = new T.Mesh(quad, new T.ShaderMaterial({
    ...blend, uniforms: place,
    vertexShader: `attribute vec3 spot, shape; attribute vec4 dye; varying vec2 at; varying vec4 color; varying float form; ${shared}
      void main() { at = position.xy; color = dye; form = shape.z; float c = cos(shape.y), s = sin(shape.y);
        vec4 view = modelViewMatrix * vec4(spot, 1.); view.xy += mat2(c, s, -s, c) * position.xy * shape.x; locate(view); }`,
    fragmentShader: forms,
  }))
  for (const mesh of [band, dust]) {
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    parent.add(mesh)
    unreflected(mesh)
  }

  const pool = Array.from({ length: grains }, () => ({ born: 0, life: 0, at: new T.Vector3(), move: new T.Vector3() }))
  const dye = new T.Color(), way = new T.Vector3()
  let style, length = 0, next = 0, owed = 0, last = 0, clock = 0, strong = false
  const any = (a, b) => lerp(a, b, Math.random())
  function grain(point, { size, life, speed, drift, fall, shape, color }) {
    const g = pool[next = (next + 1) % grains]
    g.born = clock
    g.life = life
    g.at.copy(point)
    g.move.set(any(-1, 1), any(-1, 1), any(-1, 1)).setLength(speed * any(0.3, 1))
    if (drift) g.move.addScaledVector(drift, 0.12)
    Object.assign(g, { size, fall, shape, turn: any(0, 6.28), twirl: shape === 7 || shape === 4 ? 0 : any(-7, 7) })
    if (shape === 4) g.turn = 0
    dye.set(color)
    g.color = [dye.r, dye.g, dye.b]
    return g
  }
  const pick = () => style.colors[Math.floor(Math.random() * style.colors.length)]

  return {
    get on() { return !!style },
    get tint() { return style?.tint },
    wear(id) {
      const nextStyle = styles[id]
      if (nextStyle === style) return
      style = nextStyle
      length = 0
      for (const g of pool) g.life = 0
      if (style) band.material.uniforms.look.value = style.look
    },
    /** 打った瞬間と弾んだ瞬間に、輪と粒を散らす。 */
    burst(point, power = 1) {
      if (!style) return
      const ring = grain(point, { size: 0.42 * power, life: 260, speed: 0, fall: 0, shape: 7, color: style.tint })
      ring.move.set(0, 0, 0)
      if (calm) return
      for (let i = 0; i < 12 * power; i++)
        grain(point, { size: style.size * any(0.8, 1.5), life: any(260, 520), speed: 1.9 * power, fall: style.fall + 0.6, shape: style.shape, color: pick() })
    },
    /** now はミリ秒。active の間だけ尾を伸ばす。 */
    step(now, active, smash = false) {
      clock = now
      const dt = clamp((now - last) / 1000, 0, 0.05)
      last = now
      strong = smash
      // 球の材質は着せ替えの見本と共用なので、毎コマ書き直す。
      flair.flairOn.value = style ? 1 : 0
      if (style) flair.flair.value.set(style.tint)
      flair.flairReach.value = style?.reach ?? 0.36
      flair.flairHue.value = style?.look === 1 ? 6 + now / 260 % 6 : 0
      const newest = history[0]
      if (!style || !active || now < newest.time || (length && now - newest.time > style.life)) length = 0
      if (style && active) {
        const close = length > 1 && now - history[1].time < 6
        const sample = close ? history.shift() : history.pop()
        const from = history[0]
        sample.time = now
        sample.point.copy(ball.position)
        const gap = length ? sample.point.distanceTo(from.point) : 0
        sample.run = length ? from.run + gap : 0
        history.unshift(sample)
        if (!close) length = Math.min(samples, length + 1)
        while (length && now - history[length - 1].time > style.life) length--
        if (!calm && length > 1 && dt) {
          way.subVectors(history[0].point, history[1].point).divideScalar(Math.max(0.001, (history[0].time - history[1].time) / 1000)).clampLength(0, 9)
          owed += style.rate * (smash ? 2 : 1) * dt
          for (; owed >= 1; owed--) {
            // コマの間に進んだ道のりへ、均等に散らす。
            const g = grain(ball.position, { size: style.size * any(0.6, 1.2), life: any(260, 560), speed: 0.45, drift: way, fall: style.fall, shape: style.shape, color: pick() })
            g.at.addScaledVector(way, -dt * Math.random())
          }
        }
      }
      let count = 0
      if (style) for (const g of pool) {
        const age = (now - g.born) / g.life
        if (!g.life || age < 0 || age >= 1) { g.life = 0; continue }
        g.move.y -= g.fall * 1.6 * dt
        g.at.addScaledVector(g.move, dt)
        g.turn += g.twirl * dt
        const ring = g.shape === 7
        spots.setXYZ(count, g.at.x, g.at.y, g.at.z)
        shapes.setXYZ(count, g.size * (ring ? 0.3 + 0.7 * (1 - (1 - age) ** 3) : 1 - 0.45 * age), g.turn, g.shape)
        dyes.setXYZW(count++, ...g.color, ring ? 0.75 * (1 - age) : Math.min(1, 2.4 * (1 - age)))
      }
      quad.instanceCount = count
      dust.visible = count > 0
      spots.needsUpdate = shapes.needsUpdate = dyes.needsUpdate = true
      band.visible = length > 1
      if (!band.visible) return
      band.material.uniforms.time.value = now / 1000 % 1000
      band.material.uniforms.power.value = smash ? 1.25 : 1
    },
    /** 視点ごとに呼ぶ。sizeAt は奥行きに応じた球の見かけの倍率。 */
    draw(sizeAt = () => 1) {
      if (!style) return
      place.ballAt.value.copy(ball.position)
      place.ballSize.value = ball.scale.x
      if (length < 2) return
      const now = history[0].time
      for (let i = 0; i < length; i++) {
        const { point, time, run } = history[i]
        const u = (now - time) / style.life
        way.subVectors(history[Math.max(0, i - 1)].point, history[Math.min(length - 1, i + 1)].point)
        const wide = style.width * (strong ? 1.5 : 1) * sizeAt(point.z) * Math.min(1, 0.55 + u * 4) * (1 - 0.55 * u * u)
        for (let j = 0; j < 2; j++) {
          positions.setXYZ(i * 2 + j, point.x, point.y, point.z)
          along.setXYZ(i * 2 + j, way.x, way.y, way.z)
          marks.setXYZW(i * 2 + j, u, j * 2 - 1, run, wide)
        }
      }
      ribbon.setDrawRange(0, (length - 1) * 6)
      positions.needsUpdate = along.needsUpdate = marks.needsUpdate = true
    },
  }
}
export const effects = Object.keys(styles)
