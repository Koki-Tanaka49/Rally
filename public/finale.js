import * as T from './three.module.js'
import { athlete } from './athlete.js'
import { gripHeight, paddle, selectPaddle } from './equipment.js'
import { unreflected } from './picture.js'
import { between, chainFrames, emotePose, findEmote, idlePose, rounded, stand } from './emotes.js'
import { signaturePose } from './poses.js'

// 試合後の演出。会場に勝者を立たせ、決めポーズ、名前、成績の順に見せる。
// 時刻はすべて、画面が切り替わった瞬間からの秒数。
export const slamAt = 1.65, tableAt = 3.3, doneAt = 4.3
const { lerp, smoothstep, degToRad } = T.MathUtils
const blueLight = 0x3f8dff, redLight = 0xff4038, goldLight = 0xffb638

// 手の位置は胴の中心から。正面から見て左がラケットを持つ手になる。
const poses = {
  // 深く沈んで跳び、ラケットを突き上げる。
  raise: [
    { at: 0, body: [0, 1.36, 0], lean: [0.42, -0.5, 0], head: [0.2, -0.2, 0], right: [-0.55, -0.42, 0.1], racket: [0.5, Math.PI, -1.9], left: [0.36, -0.1, 0.42], footR: [-0.34, -0.1], footL: [0.34, 0.12] },
    { at: 0.5, body: [0, 1.24, 0], lean: [0.62, -0.65, 0], head: [0.1, -0.1, 0], right: [-0.52, -0.5, -0.06], racket: [0.6, Math.PI, -2.3] },
    { at: 0.7, body: [0, 1.44, 0], lean: [0.2, -0.15, 0], head: [-0.1, -0.05, 0], hop: 0.3, tuck: 0.2, right: [-0.86, 0.3, 0.1], racket: [0.3, Math.PI, -0.9] },
    { at: 0.86, body: [0, 1.6, 0], lean: [-0.16, 0.25, 0], head: [-0.3, 0, 0], hop: 0.62, tuck: 0.35, right: [-0.44, 0.9, 0.14], racket: [0.1, Math.PI + 0.2, 0.08], left: [0.6, -0.2, 0.1] },
    { at: 1.2, body: [0, 1.4, 0], lean: [0.12, 0.2, 0], head: [-0.1, 0, 0], hop: 0, tuck: 0, footR: [-0.38, 0.02], footL: [0.36, 0.06] },
    { at: 1.6, body: [0.02, 1.56, 0], lean: [-0.13, 0.24, -0.07], head: [-0.16, 0.06, 0.07], right: [-0.5, 0.86, 0.14], racket: [0.06, Math.PI + 0.3, 0.12], left: [0.38, -0.2, 0.38], palmL: [-0.7, 0.7, 0] },
  ],
  // ラケットを体の前で大きく往復させ、顔から離して立て、拳を正面へ突き出す。
  shoulder: [
    { at: 0, body: [-0.06, 1.42, 0], lean: [0.2, -0.85, 0], head: [0.05, 0, 0], right: [-0.8, -0.2, 0.1], racket: [0, Math.PI, -1.35], left: [0.42, 0.05, 0.46], footR: [-0.4, -0.14], footL: [0.36, 0.14] },
    { at: 0.24, right: [-0.84, -0.26, 0], racket: [0, Math.PI, -1.6], lean: [0.24, -1, 0] },
    { at: 0.5, body: [0.08, 1.46, 0], lean: [0.16, 0.7, 0], right: [0.16, -0.44, 0.6], racket: [0, Math.PI, -4.3], left: [0.6, -0.22, 0] },
    { at: 0.86, body: [-0.04, 1.46, 0], lean: [0.1, -0.5, 0], right: [-0.8, -0.04, 0.34], racket: [0, Math.PI, -1.5], left: [0.46, -0.06, 0.36] },
    { at: 1.24, body: [0.02, 1.52, 0], lean: [0, -0.3, 0], right: [-0.75, 0.05, 0.32], racket: [0.08, Math.PI + 0.2, -0.1], left: [0.36, -0.2, 0.2], footR: [-0.3, -0.12], footL: [0.3, 0.12] },
    { at: 1.6, body: [0.05, 1.55, 0], lean: [-0.02, -0.42, 0.05], head: [0.02, 0.05, -0.1], left: [0.24, -0.06, 0.9], palmL: [0, -1, 0] },
  ],
  // 宙返りして低く着地し、ラケットを斜め前へ開いて構える。
  flip: [
    { at: 0, body: [0, 1.5, 0], lean: [0.1, 0, 0], right: [-0.84, -0.2, 0.12], racket: [0, Math.PI, -1.75], left: [0.44, -0.2, 0.3] },
    { at: 1.02, body: [0, 1.46, 0] },
    { at: 1.24, body: [0, 1.12, 0], lean: [0.5, 0.3, 0], head: [0.1, 0, 0], right: [-0.72, -0.24, 0.3], racket: [0.2, Math.PI, -1.3], left: [0.62, -0.2, 0.1], footR: [-0.52, 0.1], footL: [0.52, -0.08] },
    { at: 1.6, body: [0.06, 1.28, 0], lean: [0.22, 0.42, 0.1], head: [-0.05, 0.02, 0.1], right: [-0.74, 0.22, 0.42], racket: [0.12, Math.PI + 0.1, -0.12], left: [0.66, 0.26, -0.3], palmL: [0, 0, 1] },
  ],
  // 胸に抱えた優勝カップを、両手で頭上へ掲げる。
  cup: [
    { at: 0, body: [0, 1.48, 0], lean: [0.16, 0, 0], head: [0.34, 0, 0], right: [-0.26, -0.12, 0.46], left: [0.26, -0.12, 0.46], palmR: [-0.66, -0.75, 0], palmL: [0.66, -0.75, 0], footR: [-0.32, 0], footL: [0.32, 0.04] },
    { at: 0.66, body: [0, 1.3, 0], lean: [0.36, 0, 0], head: [0.28, 0, 0], right: [-0.26, -0.2, 0.46], left: [0.26, -0.2, 0.46] },
    { at: 1.22, body: [0, 1.62, 0], lean: [-0.16, 0, 0], head: [-0.42, 0, 0], right: [-0.26, 1.04, 0.18], left: [0.26, 1.04, 0.18], palmR: [0, 0, 1], palmL: [0, 0, 1] },
    { at: 1.6, body: [0, 1.59, 0], lean: [-0.08, 0.14, 0], head: [0.02, 0.1, 0.05], right: [-0.26, 1.03, 0.18], left: [0.26, 1.03, 0.18] },
  ],
  // 相手をたたえる拍手。手の開閉は時刻から重ねる。
  clap: [{ at: 0, body: [0, 1.53, 0], lean: [0.1, -0.25, 0], head: [0.12, -0.3, 0.04], open: 0.86, right: [-0.1, -0.12, 0.44], left: [0.1, -0.12, 0.44] }],
  slump: [{ at: 0, body: [0, 1.42, 0], lean: [0.44, 0.12, 0], head: [0.5, 0.1, 0.08], open: 0.5, right: [-0.47, -0.7, 0.1], left: [0.47, -0.7, 0.1], footR: [-0.2, 0], footL: [0.2, 0.05] }],
}
for (const name in poses) poses[name] = chainFrames(poses[name], stand)
const poseAt = (name, s) => rounded(at => between(poses[name], at), s)

const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }

// 天井から勝者の背後へ落ちる光の筋。
function beams(parent, tint) {
  const shape = new T.CylinderGeometry(0.07, 0.95, 12, 40, 1, true).translate(0, -6, 0)
  const material = new T.ShaderMaterial({
    ...additive, side: T.DoubleSide, uniforms: { tint, level: { value: 0 } },
    vertexShader: `varying vec3 n, v; varying float down;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.); v = -p.xyz; n = normalMatrix * normal; down = -position.y / 12.; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 n, v; varying float down; uniform vec3 tint; uniform float level;
      void main() { float core = pow(abs(dot(normalize(n), normalize(v))), 2.4);
        gl_FragColor = vec4(mix(tint, vec3(1.), .25) * core * level * (.16 + .5 * exp(-down * 3.2)) * smoothstep(1., .7, down), 1.); }`,
  })
  const lamps = [-5.4, -3.3, -1.25, 1.25, 3.3, 5.4].map((x, i) => {
    const lamp = new T.Mesh(shape, material)
    lamp.position.set(x, 9.6, -4.6 - (i % 2) * 1.2)
    parent.add(lamp)
    return lamp
  })
  unreflected(...lamps)
  return (s, time) => {
    material.uniforms.level.value = smoothstep(s, 0.1, 0.8) * 0.62 + 1.1 * Math.exp(-Math.max(0, s - slamAt) * 3) * (s > slamAt)
    // 交差していた筋が、決めポーズに合わせて扇形に開く。
    const open = smoothstep(s, slamAt - 0.35, slamAt + 0.12)
    lamps.forEach((lamp, i) => {
      const side = (i - 2.5) / 2.5
      lamp.rotation.z = lerp(-side * 0.55, side * 0.34, open) + Math.sin(time * 0.55 + i * 1.7) * 0.09
      lamp.rotation.x = -0.12 + Math.sin(time * 0.42 + i * 2.3) * 0.07
    })
  }
}

// 勝者の足元の光と、決めた瞬間に床を走る輪。
function halo(parent, tint) {
  const uniforms = { tint, wave: { value: -1 }, level: { value: 0 } }
  const disc = new T.Mesh(new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    ...additive, uniforms,
    vertexShader: 'varying vec2 at; void main() { at = (uv - .5) * 9.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform vec3 tint; uniform float wave, level;
      float ring(float r, float at, float w) { return smoothstep(w, 0., abs(r - at)); }
      void main() { float r = length(at);
        float glow = exp(-r * r * 1.5) * .5 + ring(r, .95, .035) * 1.5 + ring(r, 1.12, .016);
        float run = wave < 0. ? 0. : (ring(r, wave * 5., .35) + .5 * ring(r, wave * 3.2, .12)) * exp(-wave * 3.) * 2.;
        gl_FragColor = vec4(tint * (glow * level + run) * smoothstep(4.5, 3., r), 1.); }`,
  }))
  disc.position.y = 0.006
  unreflected(disc)
  parent.add(disc)
  return s => {
    uniforms.level.value = smoothstep(s, 0.2, 0.9)
    uniforms.wave.value = s > slamAt ? s - slamAt : -1
  }
}

// 左右から噴き上がる火花。位置は時刻だけで決まり、CPUでは動かさない。
function fountains(parent) {
  const count = 2400
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('seed', new T.BufferAttribute(seed, 4))
  const uniforms = { age: { value: 0 }, size: { value: 1 } }
  const points = new T.Points(geometry, new T.ShaderMaterial({
    ...additive, uniforms,
    vertexShader: `attribute vec4 seed; uniform float age, size; varying float heat;
      void main() {
        float side = seed.x < .5 ? -1. : 1.;
        float life = .55 + .6 * seed.z, born = seed.y * 1.5, t = age - born;
        float alive = step(0., t) * step(t, life);
        float a = seed.w * 6.2832, spread = fract(seed.x * 37.) ;
        vec3 speed = vec3(cos(a) * spread * .9 - side * .5, 6.4 + 2.2 * fract(seed.z * 19.), sin(a) * spread * .9);
        vec3 p = vec3(side * 2.35, .05, -1.) + speed * t - vec3(0., 4.6 * t * t, 0.);
        heat = alive * (1. - t / life);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = alive * size * (.010 + .022 * fract(seed.w * 13.)) / -view.z;
      }`,
    fragmentShader: `varying float heat;
      void main() { float d = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(mix(vec3(1., .3, .05), vec3(1., .86, .6), heat) * smoothstep(1., .1, d) * (1. + 7. * heat) * smoothstep(0., .2, heat), 1.); }`,
  }))
  points.frustumCulled = false
  unreflected(points)
  parent.add(points)
  return (s, scale) => {
    points.visible = s > slamAt - 0.1 && s < slamAt + 2.8
    uniforms.age.value = s - slamAt + 0.1
    uniforms.size.value = scale
  }
}

// 照明を受けてきらめく紙吹雪。降り終わった紙は上から降り直す。
function paper(parent) {
  const count = 460
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(0.052, 0.085))
  geometry.instanceCount = count
  const seed = new Float32Array(count * 4), tone = new Float32Array(count * 3)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
  geometry.setAttribute('tone', new T.InstancedBufferAttribute(tone, 3))
  const uniforms = { age: { value: 0 } }
  const flakes = new T.Mesh(geometry, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec4 seed; attribute vec3 tone; uniform float age; varying vec3 color;
      mat3 turn(vec3 k, float a) { float c = cos(a), s = sin(a), d = 1. - c;
        return mat3(c + k.x*k.x*d, k.x*k.y*d + k.z*s, k.x*k.z*d - k.y*s, k.x*k.y*d - k.z*s, c + k.y*k.y*d, k.y*k.z*d + k.x*s, k.x*k.z*d + k.y*s, k.y*k.z*d - k.x*s, c + k.z*k.z*d); }
      void main() {
        float fall = .62 + .5 * seed.z, t = age - seed.w * 2.2;
        float y = 5.2 - mod(max(t, 0.) * fall + 0., 5.3);
        vec3 k = normalize(vec3(seed.x - .5, .25 + seed.y, seed.z - .5));
        mat3 m = turn(k, age * (2.4 + 5. * seed.y) + seed.w * 40.);
        vec3 n = m * vec3(0., 0., 1.);
        float lit = abs(dot(n, normalize(vec3(-.3, .8, .5))));
        color = tone * (.22 + .9 * lit + 4.5 * pow(lit, 26.));
        vec3 p = vec3((seed.x - .5) * 9. + sin(age * 1.4 + seed.y * 20.) * .22, y, mix(-3., 2.6, seed.y) + cos(age * 1.1 + seed.x * 20.) * .15);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + m * position * step(0., t), 1.);
      }`,
    fragmentShader: 'varying vec3 color; void main() { gl_FragColor = vec4(color, 1.); }',
  }))
  flakes.frustumCulled = false
  unreflected(flakes)
  parent.add(flakes)
  return {
    paint(colors) {
      const c = new T.Color()
      for (let i = 0; i < count; i++) c.set(colors[i % colors.length]).toArray(tone, i * 3)
      geometry.attributes.tone.needsUpdate = true
    },
    draw(s, shown) {
      flakes.visible = shown && s > slamAt - 0.2
      uniforms.age.value = s - slamAt + 0.2
    },
  }
}

// 優勝カップ。胴と台はろくろの断面、取っ手は曲げた管で作る。
function trophy(parent) {
  const group = new T.Group()
  const gold = new T.MeshPhysicalMaterial({ color: 0xffcf66, metalness: 1, roughness: 0.25, clearcoat: 0.5, emissive: 0x6b3a00, emissiveIntensity: 0.3, side: T.DoubleSide })
  const add = (geometry, material) => {
    const part = new T.Mesh(geometry, material)
    part.castShadow = part.receiveShadow = true
    group.add(part)
    return part
  }
  const lathe = points => new T.LatheGeometry(new T.SplineCurve(points.map(p => new T.Vector2(...p))).getPoints(70), 64)
  add(lathe([[0, 0.05], [0.09, 0.07], [0.15, 0.15], [0.18, 0.28], [0.2, 0.42], [0.225, 0.46], [0.212, 0.462], [0.188, 0.42], [0.168, 0.28], [0.13, 0.15], [0, 0.09]]), gold)
  add(lathe([[0.125, -0.15], [0.115, -0.125], [0.05, -0.1], [0.028, -0.05], [0.05, -0.02], [0.028, 0.01], [0.05, 0.05], [0.09, 0.07]]), gold)
  add(new T.CylinderGeometry(0.125, 0.14, 0.1, 48).translate(0, -0.2, 0), new T.MeshPhysicalMaterial({ color: 0x0b0d14, roughness: 0.2, clearcoat: 1 }))
  add(new T.CylinderGeometry(0.1365, 0.1385, 0.022, 48, 1, true).translate(0, -0.2, 0), gold)
  for (const side of [-1, 1]) {
    const curve = new T.CatmullRomCurve3([[0.196, 0.4], [0.275, 0.42], [0.33, 0.33], [0.31, 0.2], [0.22, 0.1], [0.1, 0.09]].map(([x, y]) => new T.Vector3(side * x, y, 0)))
    add(new T.TubeGeometry(curve, 40, 0.017, 12), gold)
  }
  parent.add(group)
  return group
}

/** 結果の舞台。show を渡して始め、毎コマ draw で組み立ててカメラを受け取る。 */
export function finale(parent, calm) {
  const tint = { value: new T.Color() }
  const props = new T.Group()
  parent.add(props)
  // 天井からの光の筋は、屋内でだけ見せる。
  const ceiling = new T.Group()
  props.add(ceiling)
  const light = beams(ceiling, tint), floor = halo(props, tint), sparks = fountains(props), flakes = paper(props)
  const cup = trophy(props)
  const actors = [true, false].map(blue => {
    const side = new T.Group(), holder = new T.Group()
    parent.add(side)
    side.add(holder)
    const racket = paddle(1)
    holder.add(racket)
    return { side, holder, racket, body: athlete(side, false, racket, gripHeight, blue) }
  })
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 80)
  const aim = new T.Vector3()
  let show

  /** winner は 0 が青、1 が赤。kind は win・lose・cup・rally、gear・left・outfits・motions は席ごとの用具、利き手、見た目、決め動作。outdoors は屋外のステージ。 */
  function start(next) {
    show = next
    const { winner, kind } = show
    tint.value.set(kind === 'cup' ? goldLight : winner ? redLight : blueLight)
    flakes.paint(kind === 'cup' ? ['#ffb61e', '#ffd978', '#fff3cf', '#e08a00']
      : winner ? ['#ff2c35', '#ff7a5c', '#ffffff', '#ffb52e'] : ['#1b62ff', '#58b8ff', '#ffffff', '#ffb52e'])
    actors.forEach(({ side, racket, body }, i) => {
      body.wear(show.outfits?.[i])
      body.dim()
      // 左利きの選手は鏡映し、ラバーの文字は元の向きに戻す。
      side.scale.x = racket.scale.x = show.left[i] ? -1 : 1
      selectPaddle(racket, show.gear[i] ?? '')
    })
    cup.visible = kind === 'cup'
    ceiling.visible = !show.outdoors
  }
  const handles = [1, -1].map(x => new T.Vector3(x * 0.67, -0.74, 0))
  const choices = ['raise', 'shoulder', 'flip']
  // 姿勢ごとの、体と持ち物の最も高い位置。
  const tops = { raise: 3.42, shoulder: 2.75, flip: 2.62, cup: 3.26, slump: 2.3 }
  const leadPose = () => show.glad === false ? 'slump' : show.kind === 'cup' ? 'cup' : show.pair ? 'raise' : choices[show.seed % choices.length]
  // 決め動作は勝者だけが見せる。優勝カップを掲げるときと、2人で並ぶときは使わない。
  const motion = () => show.kind !== 'cup' && !show.pair && show.glad !== false ? show.motions?.[show.winner] : undefined
  function act(i, s, now, appeal, beat) {
    const { side, holder, body } = actors[i]
    const { winner, kind, seed, pair, glad = true } = show
    const lead = i === winner
    side.visible = lead || pair || (kind !== 'rally' && s > tableAt - 0.1)
    if (!side.visible) return
    const won = lead || pair ? glad : false
    const name = !won ? (kind === 'lose' || kind === 'rally' ? 'slump' : 'clap')
      : kind === 'cup' ? 'cup' : choices[(seed + (lead ? 0 : 1)) % choices.length]
    const emote = lead ? motion() : undefined
    const p = emote ? emotePose(emote, beat) : poseAt(name, s)
    if (emote) Object.assign(p, { glow: emote, s: beat })
    p.won = kind !== 'rally' && !won && name === 'clap' ? undefined : won
    p.stowed = !won || kind === 'cup'
    holder.visible = !p.stowed
    const breath = calm ? 0 : Math.sin(now * 0.0026 + i * 2)
    const settled = won ? smoothstep(s, slamAt, slamAt + 0.8) : 1
    p.body = [p.body[0], p.body[1] + breath * 0.012 * settled, p.body[2]]
    if (won) p.right = [p.right[0], p.right[1] + breath * 0.022 * settled, p.right[2]]
    if (won && kind === 'cup') p.left = [p.left[0], p.right[1], p.left[2]]
    if (name === 'clap' && !calm) {
      const beat = 0.075 * Math.abs(Math.sin(now * 0.0085))
      p.right = [-0.085 - beat, p.right[1], p.right[2]]
      p.left = [0.085 + beat, p.left[1], p.left[2]]
    }
    let move = appeal
    if (!emote && name === 'flip' && s < 1.1) move = { kind: 'flip', start: now - Math.max(0.001, s - 0.12) * 1000, duration: 950, weight: 1, wide: true }
    // 敗者は、名前の帯が足元を隠している間に右から並ぶ。
    const join = calm ? 1 : smoothstep(s, tableAt - 0.1, tableAt + 0.5)
    side.position.set(show.pair ? (i ? 0.72 : -0.72) : lead ? 0 : lerp(3.6, 1.02, join), p.hop, lead || pair ? 0 : -1.3)
    side.rotation.y = lead || pair ? 0 : -0.24
    p.holdL = { palm: p.palmL }
    p.holdR = { palm: p.palmR }
    if (name === 'cup') {
      // 取っ手の下の曲がりを、親指を内側にして握る。
      p.holdL.rod = handles[1]
      p.holdR.rod = handles[0]
      p.holdL.radius = p.holdR.radius = 0.017
    }
    if (name === 'clap') p.holdL.reach = p.holdR.reach = [0, 0.7, 0.7]
    const held = body.strike(p, now, move)
    if (lead && kind === 'cup') {
      cup.scale.setScalar(held.wide)
      cup.position.set(p.body[0], held.y - 0.14 * held.wide, held.z)
    }
  }

  /** beat は決め動作の時刻。動きの長さに合わせて、s とは別の速さで進める。 */
  function draw(s, now, aspect, height, appeals, beat = s) {
    actors.forEach((_, i) => act(i, s, now, appeals[i], beat))
    const time = calm ? 0 : now / 1000
    light(s, time)
    floor(s)
    sparks(calm || show.kind === 'lose' || show.glad === false ? 99 : s, height * 1.9)
    flakes.draw(calm ? 3 : s, show.kind !== 'lose' && show.glad !== false && !calm)

    // 足元から回り込んで見上げ、名前が出る瞬間に正面で止まる。
    camera.aspect = aspect
    // 縦長の窓では画角を広げ、床の手前の端が映る距離まで下がらずに済ませる。
    const tall = aspect < 1.15
    camera.fov = tall ? 46 : 30
    const wide = 2 * Math.tan(degToRad(camera.fov / 2))
    const intro = smoothstep(s, 0.1, slamAt - 0.15), settle = smoothstep(s, tableAt, tableAt + 0.75)
    // 掲げたラケットやカップの先まで入れ、下の3割は名前の帯に空ける。
    const lower = Math.min(...actors.flatMap((_, i) => i === show.winner || show.pair ? show.outfits?.[i]?.look?.form?.lower ?? 0 : []))
    const top = (findEmote(motion())?.top ?? tops[leadPose()]) - lower
    // 細い画面でも腕が切れない距離まで下がる。
    const room = Math.max(1, (show.pair ? 1.75 : 1.2) / aspect)
    const frame = Math.max(1.8, (top - 1.02) / 0.68)
    const near = lerp(tall ? 2.6 : 3.5, Math.min(7.2, frame / wide * room), intro) + 0.12 * Math.max(0, Math.min(s, tableAt) - slamAt)
    const far = (tall ? 6 : Math.max(6.5, top * 2.12) * (show.pair ? 1.14 : 1)) * Math.max(1, (tall ? (show.pair ? 0.86 : 0.72) : 1.5) / aspect)
    const punch = s > slamAt ? 0.34 * Math.exp(-(s - slamAt) * 7) : 0
    const distance = lerp(near, far, settle) - punch
    const angle = lerp(lerp(-0.36, 0.1, intro), 0.05, settle) + (calm ? 0 : 0.018 * Math.sin(time * 0.4) * settle)
    const span = distance * wide
    const look = lerp(lerp(1.4 - lower, top - span * 0.5, intro), tall ? top - span * 0.46 : top * 0.36 + 0.55, settle)
    const shake = s > slamAt && !calm ? 0.035 * Math.exp(-(s - slamAt) * 9) * Math.sin((s - slamAt) * 75) : 0
    // 成績の表が右に入るぶん、勝者を左へ寄せる。
    const shift = tall ? 0 : settle * span * aspect * 0.25
    aim.set(shift, look + shake, 0)
    camera.position.set(shift + Math.sin(angle) * distance, lerp(lerp(0.28, 1.05, intro), 1.5, settle) + shake, Math.cos(angle) * distance)
    camera.position.z += parent.position.z
    aim.z += parent.position.z
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    return camera
  }
  // 1人だけを映す。登場の場面と、着せ替えの画面で使う。signature は、決めポーズをとらせるアバターの名前。
  function portrait({ seat, away = false, outfit, gear = '', left = false, motion, signature, open }, s, now, aspect, { spin = 0, shift = 0, rise = 0, push = 0 } = {}) {
    tint.value.set(seat ? redLight : blueLight)
    cup.visible = false
    ceiling.visible = !open
    actors.forEach(({ side }, i) => { side.visible = i === seat && !away })
    const { side, holder, racket, body } = actors[seat]
    side.scale.x = racket.scale.x = left ? -1 : 1
    selectPaddle(racket, gear)
    body.wear(outfit)
    holder.visible = true
    const p = motion ? emotePose(motion, s) : signature ? signaturePose(signature, s) : idlePose(now / 1000)
    if (motion) Object.assign(p, { glow: motion, s })
    side.position.set(0, p.hop, 0)
    side.rotation.y = spin
    body.strike(p, now)
    const time = calm ? 0 : now / 1000
    light(0.62, time)
    floor(1.2)
    sparks(99, 1)
    flakes.draw(0, false)
    camera.aspect = aspect
    camera.fov = 26
    const wide = 2 * Math.tan(degToRad(13))
    // 頭上のラケットまで入れ、細い窓では左右が切れない距離まで下がる。
    const top = motion ? Math.max(2.95, findEmote(motion).top + 0.1) : signature ? 2.95 : 2.72
    const distance = Math.max((top + 0.42) / (1 - 1.7 * rise) / wide, 2.7 / wide / aspect) * (1 - 0.1 * push)
    const span = distance * wide
    camera.position.set(-0.55 + shift * span * aspect, 1.25, distance)
    camera.lookAt(shift * span * aspect, span * (0.5 - rise * 1.7) - 0.3, 0)
    camera.position.z += parent.position.z
    camera.updateProjectionMatrix()
    return camera
  }
  return { start, draw, portrait, camera }
}
