import * as T from './three.module.js'
import { radius } from './physics.js'
import { gimmicks, lavaEdge } from './gimmicks.js'
import { unreflected } from './picture.js'

// ラリーチャレンジのギミックの見た目。画面全体の乱れは picture.js の仕上げに任せ、
// 台の上のもの（溶岩、風、ネオン、分身、煙）はここで立体として置く。
const { clamp, damp, smoothstep } = T.MathUtils
const vivid = (r, g, b) => new T.Color().setRGB(r, g, b, T.LinearSRGBColorSpace)
const noise = `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float field(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }`

const fakes = 11, beads = 9
const dyes = [0xff2f8e, 0x19c8ff, 0xb6f01c, 0xff8a14, 0x8b3dff, 0xffe11a].map(hex => new T.Color(hex).convertLinearToSRGB())
// 縁に立つ炎の色。溶岩とスマッシュは赤、魔球は紫と稲妻の青。
const auras = { smash: vivid(2.9, 0.42, 0.02), lava: vivid(2.9, 0.42, 0.02), vanish: vivid(0.95, 0.12, 2.6), zigzag: vivid(0.05, 0.30, 2.4) }
const hues = [vivid(1, 0.12, 0.45), vivid(0.1, 0.55, 1), vivid(0.95, 0.75, 0.08), vivid(0.35, 1, 0.3), vivid(0.7, 0.2, 1)]

/** calm は端末の「視差効果を減らす」。揺れ、回転、点滅を止め、難しさは球と台の変化だけで出す。 */
export function mayhem({ court, film, sounds, calm }) {
  const { riot } = film
  const props = new T.Group()
  props.visible = false
  court.add(props)

  // 相手の台の左右。片側は溶岩、反対側は狙う場所を示す光の矢羽根。
  const wide = 1.6 - lavaEdge
  const patches = [0, 1].map(() => {
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { time: { value: 0 }, side: { value: 1 }, mode: { value: 0 }, show: { value: 0 } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec2 at; uniform float time, side, mode, show; ${noise}
        void main() {
          vec2 p = (at - .5) * vec2(3.2, 2.5);
          if (mode > .5) { // 風向き。台いっぱいの矢羽根が風下へ流れる。
            float v = fract((p.x * side - abs(p.y) * .75) * 1.05 - time * 1.9);
            float a = smoothstep(.0, .06, v) * (1. - smoothstep(.34, .40, v)) * (1. - smoothstep(.95, 1.2, abs(p.y)));
            gl_FragColor = vec4(vec3(.25, 2.6, 6.), a * .62 * show); return;
          }
          float x = p.x * side;
          vec2 q = p * 1.7 + vec2(0., time * .16);
          float swirl = field(q + field(q * 1.8 + time * .35) * 1.6);
          float crust = smoothstep(.38, .62, field(q * 2.3 + swirl * 2.));
          float edge = ${lavaEdge.toFixed(2)} + .05 * (field(vec2(p.y * 7., time * 2.)) - .5);
          float lava = smoothstep(edge - .015, edge + .015, x);
          vec3 melt = mix(vec3(5.2, .62, .01), vec3(6.6, 2.5, .03), smoothstep(.45, .8, swirl));
          vec3 hot = mix(melt, vec3(.20, .018, .004), crust * .88) + vec3(6., 1.7, .02) * exp(-abs(x - edge) * 26.);
          float v = fract(p.y * 1.5 - abs(x + .8) * .9 + time * 1.5);
          float mark = smoothstep(0., .06, v) * (1. - smoothstep(.30, .36, v)) * (1. - smoothstep(.42, .60, abs(x + .8)));
          gl_FragColor = vec4(mix(vec3(.05, 5.4, 1.2), hot, lava), show * mix(.10 + .62 * mark, 1., lava));
        }`,
    })
    const patch = new T.Mesh(new T.PlaneGeometry(3.2, 2.46), material)
    patch.rotation.x = -Math.PI / 2
    patch.renderOrder = 1
    props.add(patch)
    return patch
  })
  patches[0].position.set(0, 1.0265, -1.25)
  patches[1].position.set(0, 1.0265, 1.25)

  // 火の粉と、横殴りの風の筋。動きはすべて頂点シェーダーで決める。
  const motes = new T.InstancedBufferGeometry()
  motes.setIndex([0, 1, 2, 2, 1, 3])
  motes.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  motes.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: 4 * 150 }, Math.random), 4))
  motes.instanceCount = 150
  const drift = new T.Mesh(motes, new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { time: { value: 0 }, sides: { value: new T.Vector2() }, mode: { value: 0 }, show: { value: 0 } },
    vertexShader: `
      attribute vec4 seed; varying vec2 at; varying float life; uniform float time, mode; uniform vec2 sides;
      void main() {
        at = position.xy;
        vec4 eye;
        if (mode > .5) {
          float run = fract(seed.x + time * (.55 + .8 * seed.w)); life = 1.;
          vec3 spot = vec3(sides.x * mix(-6., 6., run), .5 + 3.2 * seed.y + .25 * sin(time * 3. + seed.z * 20.), mix(-5., 3.6, seed.z));
          eye = modelViewMatrix * vec4(spot + vec3(position.x * (.35 + .8 * seed.w), 0., 0.), 1.);
          eye.y += position.y * .009;
        } else {
          // 自分に返せる台が1面だけのときは、奥の溶岩にだけ火の粉を上げる。
          float half_ = sides.y != 0. && seed.w > .5 ? 1. : -1.;
          float run = fract(seed.z + time * (.45 + .5 * seed.y)); life = 1. - run;
          float s = half_ < 0. ? sides.x : -sides.y;
          vec3 spot = vec3(s * mix(.15, 1.6, seed.x) + .12 * sin(run * 9. + seed.y * 30.), 1.03 + 1.35 * run * (.4 + seed.y), half_ * mix(.1, 2.45, fract(seed.w * 2.)));
          eye = modelViewMatrix * vec4(spot, 1.);
          eye.xy += position.xy * (.012 + .03 * seed.x) * life;
        }
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 at; varying float life; uniform float mode, show;
      void main() {
        float a = mode > .5 ? (1. - abs(at.y)) * smoothstep(-1., .8, at.x) * (1. - smoothstep(.8, 1., at.x)) * .5 : 1. - smoothstep(.2, 1., length(at));
        gl_FragColor = vec4(mode > .5 ? vec3(.8, 1.1, 1.4) : mix(vec3(7., .9, .05), vec3(9., 5., .5), life), a * show * min(1., life * 2.));
      }`,
  }))
  drift.frustumCulled = false
  drift.renderOrder = 3
  props.add(drift)

  // 停電中も台の形だけは分かるよう、縁とネットをネオンで描く。
  const neon = new T.Group()
  const tube = new T.MeshBasicMaterial({ color: vivid(0.02, 3.4, 7), toneMapped: false })
  for (const [w, h, d, x, y, z] of [[3.2, 0.02, 0.02, 0, 1.03, 2.5], [3.2, 0.02, 0.02, 0, 1.03, -2.5], [0.02, 0.02, 5, 1.6, 1.03, 0], [0.02, 0.02, 5, -1.6, 1.03, 0], [3.4, 0.018, 0.02, 0, 1.392, 0]]) {
    const bar = new T.Mesh(new T.BoxGeometry(w, h, d), tube)
    bar.position.set(x, y, z)
    neon.add(bar)
  }
  props.add(neon)

  // 分身。1体ごとに玉を連ねた尾を引く。影は本物の球にしか落ちない。
  const swarm = new T.InstancedMesh(new T.SphereGeometry(1, 16, 10),
    new T.MeshStandardMaterial({ color: 0xff8005, emissive: 0x6a2a00, roughness: 0.4 }), fakes * beads)
  swarm.frustumCulled = false
  props.add(swarm)
  const ghosts = Array.from({ length: fakes }, () => ({ lag: 0, x: 0, y: 0, swing: 0 }))

  const puffMap = (() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const c = canvas.getContext('2d')
    for (let i = 0; i < 14; i++) {
      const x = 64 + 26 * Math.cos(i * 2.4), y = 64 + 26 * Math.sin(i * 2.4)
      const g = c.createRadialGradient(x, y, 0, x, y, 32)
      g.addColorStop(0, '#ffffff66')
      g.addColorStop(1, '#ffffff00')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
    }
    return new T.CanvasTexture(canvas)
  })()
  const puffs = Array.from({ length: 24 }, () => {
    const puff = new T.Sprite(new T.SpriteMaterial({ map: puffMap, transparent: true, depthWrite: false, color: 0xb48cff }))
    puff.visible = false
    puff.userData = { born: -Infinity, move: new T.Vector3() }
    props.add(puff)
    return puff
  })
  props.traverse(part => { if (part.isMesh || part.isSprite) unreflected(part) })

  let trial, shot, now = 0, clock = 0
  let turn = 0, flips = 0, flipAt = 0, boltAt = 0, nextBolt = 0, jolt = 0, blot = 0, beat = 0
  let held = new T.Vector3(), heldAt = -Infinity, hidden = false, stopped = false
  const level = {} // ギミックごとの効き。0から1へ滑らかに入り、抜けるときも滑らかに戻る。
  const active = name => !!trial?.has(name)
  const matrix = new T.Matrix4(), spot = new T.Vector3(), size = new T.Vector3(), upright = new T.Quaternion(), point = new T.Vector3()

  function splat(at) {
    const i = blot++ % riot.blots.length
    // 台の上を中心に、球の通り道へかかるように散らす。
    riot.blots[i].set(0.32 + 0.36 * Math.random(), 0.36 + 0.34 * Math.random(), 0.001, 0)
    riot.dyes[i].copy(dyes[Math.floor(Math.random() * dyes.length)])
    riot.blots[i].userData = { born: at, size: 0.105 + 0.055 * Math.random() }
  }
  function smoke(position) {
    let count = 0
    for (const puff of puffs) {
      if (now - puff.userData.born < 620 || count++ >= 12) continue
      puff.position.copy(position)
      puff.userData.born = now
      puff.userData.move.set(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(2.4)
      puff.material.rotation = Math.random() * 6
    }
  }

  return {
    /** 発動と終了。undefined を渡すと、効きが抜けてから普段の描画に戻る。 */
    set(next) {
      trial = next
      if (!trial) return
      if (active('mirror')) this.flip()
      if (active('dark')) nextBolt = now + 500
      if (active('ink')) for (let i = 0; i < 4; i++) splat(now + i * 90)
    },
    /** すべてをただちに消す。やり直しと結果画面で使う。 */
    clear() {
      trial = shot = undefined
      for (const name in level) level[name] = 0
      turn = flips = jolt = beat = 0
      flipAt = -Infinity
      hidden = stopped = false
      for (const each of riot.blots) each.z = 0
      for (const puff of puffs) puff.visible = false
      props.visible = film.unruly = false
    },
    flip() {
      flips++
      flipAt = now
    },
    /** 打球のたびに呼ぶ。towards は打った先が人の手元かどうか。 */
    hit(smash, towards) {
      if (!trial) return
      if (active('ink') && towards) splat(now)
      if (smash && active('smash')) jolt = 1
      for (const [i, ghost] of ghosts.entries()) {
        // 本物より早く来るものと、遅れて来るものを混ぜる。
        ghost.lag = (i % 2 ? 1 : -1) * (0.05 + 0.2 * Math.random())
        ghost.x = (i - (fakes - 1) / 2) / fakes * 3.4 + (Math.random() - 0.5) * 0.35
        if (Math.abs(ghost.x) < 0.3) ghost.x = ghost.x < 0 ? -0.3 : 0.3
        ghost.y = 0.35 * Math.random()
        ghost.swing = Math.random() * 6
      }
    },
    /** 返球が弾んだ。1球ごとに変わるものを進める。 */
    land() { if (active('mirror')) this.flip() },
    burn() { jolt = 1; level.heat = 1.6; riot.tint.copy(auras.lava) },
    beat(value, hue) {
      beat = value
      if (hue !== undefined) riot.hue.copy(hues[hue % hues.length])
    },
    /** ギミックなしで、低音に合わせた色と流れだけを画面に重ねる。step の後に呼ぶ。 */
    rush(value, hue) {
      riot.beat = calm ? 0 : value
      riot.hue.copy(hues[hue % hues.length])
      film.unruly = riot.beat > 0.02 && 'rush'
    },
    get rolling() { return turn },
    /** 球を隠す、止めて見せるといった表示だけの変更。判定の球は動かさない。 */
    step(time, dt, flying, ball) {
      now = time
      clock += dt
      shot = flying
      for (const name in gimmicks) level[name] = damp(level[name] ?? 0, active(name) ? 1 : 0, active(name) ? 9 : 6, dt)
      level.heat = damp(level.heat ?? 0, active('smash') ? (shot?.smash ? 1.15 : 0.5) : active('lava') ? 0.55 : active('vanish') ? (hidden ? 0.8 : 0.5) : active('zigzag') ? 0.6 : 0, 6, dt)
      const aura = Object.keys(auras).find(active)
      if (aura) riot.tint.copy(auras[aura])
      const live = Object.keys(gimmicks).some(name => level[name] > 0.01) || level.heat > 0.01 || jolt > 0.01
      props.visible = film.unruly = live || now - flipAt < 400 || flips % 2 > 0
      const wasHidden = hidden, wasStopped = stopped
      const t = shot?.t
      hidden = !!shot?.hidden && active('vanish') && t >= shot.hidden[0] && t < shot.hidden[1]
      stopped = !!shot?.frozen && active('freeze') && t >= shot.frozen[0] && t < shot.frozen[1]
      if (hidden !== wasHidden) { smoke(ball.position); sounds.puff(hidden) }
      if (stopped !== wasStopped) sounds.halt(stopped)
      if (stopped && !calm) ball.position.addScalar(0.012 * Math.sin(now * 0.09))
      // 画面バグの間は、球の位置を飛び飛びに見せる。
      if (active('glitch') && shot) {
        if (now - heldAt > 125) { held.copy(ball.position); heldAt = now }
        ball.position.copy(held)
      }
      ball.visible = !hidden
      if (!props.visible) return
      if (!active('mirror') && flips % 2) this.flip()

      for (const [i, { material }] of patches.entries()) {
        const { uniforms } = material
        uniforms.time.value = clock
        uniforms.mode.value = level.wind > level.lava ? 1 : 0
        uniforms.show.value = Math.max(level.wind, level.lava)
        if (trial) uniforms.side.value = active('wind') ? trial.breeze : i ? -trial.sides[1] : trial.sides[0]
      }
      const gusty = level.wind > level.lava
      drift.visible = Math.max(level.wind, level.lava) > 0.01
      drift.material.uniforms.time.value = clock
      drift.material.uniforms.mode.value = gusty ? 1 : 0
      drift.material.uniforms.show.value = Math.max(level.wind, level.lava)
      if (trial) drift.material.uniforms.sides.value.set(gusty ? trial.breeze : trial.sides[0], patches[1].visible ? trial.sides[1] : 0)
      neon.visible = level.dark > 0.3
      swarm.visible = level.decoys > 0.05 && !!shot

      for (const puff of puffs) {
        const age = (now - puff.userData.born) / 620
        puff.visible = age >= 0 && age < 1
        if (!puff.visible) continue
        puff.position.addScaledVector(puff.userData.move, dt)
        puff.scale.setScalar(0.3 + 0.85 * Math.sqrt(age))
        puff.material.opacity = 0.85 * (1 - age) ** 1.3
      }

      jolt = damp(jolt, 0, 7, dt)
      const shiver = calm ? 0 : 0.028 * jolt + 0.006 * level.wind + 0.010 * level.smash
      riot.shake.set(Math.sin(now * 0.071) * shiver, Math.cos(now * 0.093) * shiver)
      const swung = smoothstep(now - flipAt, 0, 340)
      riot.flip = calm ? (flips % 2 ? -1 : 1) : Math.cos(Math.PI * (flips - 1 + (flips ? swung : 1)))
      riot.vortex = calm ? 0 : level.spin
      riot.wave = calm ? 0 : level.wave
      riot.glitch = calm ? 0 : level.glitch
      riot.beat = calm ? 0 : beat * level.beat
      riot.dark = level.dark
      riot.halt = damp(riot.halt, stopped ? 1 : 0, stopped ? 60 : 16, dt)
      riot.haltAge = stopped ? t - shot.frozen[0] : riot.haltAge + dt
      riot.heat = level.heat
      riot.storm = level.wind * (trial?.breeze ?? (Math.sign(riot.storm) || 1))
      if (active('dark') && now >= nextBolt) {
        boltAt = now
        nextBolt = now + 2600 + 1800 * Math.random()
        sounds.thunder()
      }
      // 稲光は1回だけ光って消える。続けて点滅させない。
      riot.flash = calm ? 0 : Math.exp(-Math.max(0, now - boltAt) / 95) * (now - boltAt < 900 ? 0.9 : 0)
      for (const each of riot.blots) {
        const { born, size } = each.userData ?? {}
        if (born === undefined || now < born) continue
        const age = (now - born) / 1000
        const fade = active('ink') ? 1 - smoothstep(age, 5.2, 5.8) : damp(each.fade ?? 1, 0, 8, dt)
        each.fade = active('ink') ? 1 : fade
        each.z = fade < 0.02 ? 0 : size * fade * (1 + 0.35 * Math.exp(-age * 9) * Math.sin(age * 34)) * Math.min(1, age / 0.06 + 0.2)
        each.w = Math.min(2.2, age * 0.55)
      }
      // 停電中の球は、打った直後と、道のりの半分と、弾む瞬間だけ光る。
      const pulse = at => t >= at ? Math.exp(-(t - at) / 0.075) : 0
      riot.lamp = !shot ? 1 : Math.min(1, pulse(0) + 0.85 * pulse(shot.impact * 0.5) + pulse(shot.impact))
      if (active('spin') && !calm) turn += dt * (1.5 + 1.1 * Math.sin(clock * 1.7))
      else {
        const rest = calm && active('spin') ? Math.PI : Math.round(turn / (2 * Math.PI)) * 2 * Math.PI
        turn = damp(turn, rest, 7, dt)
      }
    },
    /** 視点ごとに、カメラを決めた後で呼ぶ。distance は目から球までの距離。 */
    frame(camera, ball, sizeAt, distance = 10.8) {
      if (!props.visible) return
      if (Math.abs(Math.sin(turn)) > 1e-4 || Math.cos(turn) < 0) {
        // 横倒しでは台が画面の短いほうへ向くので、その分だけ引いて収める。
        camera.zoom /= 1 + 0.30 * Math.sin(turn) ** 2 * Math.max(0, camera.aspect - 0.4)
        camera.rotateZ(turn)
      }
      if (!calm && level.wind > 0.01) camera.rotateZ(-0.09 * riot.storm + 0.02 * Math.sin(clock * 5) * level.wind)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      ball.getWorldPosition(point).project(camera)
      riot.spot.set((point.x + 1) / 2, (point.y + 1) / 2)
      riot.reach = Math.min(0.3, 0.085 * camera.zoom * 0.42 / Math.tan(camera.fov * Math.PI / 360) * 10.8 / distance)
      if (!swarm.visible) return
      let index = 0
      for (const ghost of ghosts) for (let j = 0; j < beads; j++) {
        const t = clamp(shot.t - ghost.lag - j * 0.010, 0, shot.second || 9)
        const at = shot.at(t), spread = smoothstep(t, 0, shot.impact * 0.8)
        const fade = level.decoys * smoothstep(shot.t, 0, 0.06) * (1 - smoothstep(Math.abs(at.z), 2.7, 3.3))
        spot.set(clamp(at.x + spread * (ghost.x + 0.22 * Math.sin(t * 9 + ghost.swing)), -2.1, 2.1), at.y + 0.35 * ghost.y * Math.sin(Math.PI * clamp(t / shot.impact, 0, 1)), at.z)
        size.setScalar(radius * sizeAt(spot.z) * fade * (j ? 0.72 - 0.075 * j : 1))
        swarm.setMatrixAt(index++, matrix.compose(spot, upright, size))
      }
      swarm.instanceMatrix.needsUpdate = true
    },
    set versus(value) { patches[1].visible = value },
  }
}
