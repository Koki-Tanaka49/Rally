import * as T from './three.module.js'
import { radius } from './physics.js'
import { trail } from './trail.js'
import { unreflected } from './picture.js'

// リズムスマッシュの見た目。飛び交う球、打つ瞬間を示す輪、弾んだ跡、拍で光る台の縁と両脇の光の柱。
const { clamp, lerp } = T.MathUtils
const glowing = { transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending }
// 打つときに画面で見えるラケットの色に合わせる。相手に裏を向ければ赤、表を向ければ黒が見える。黒は青い縁で示す。
const red = new T.Color(0xff4438), blue = new T.Color(0x29c8ff), pink = new T.Color(0xff3d9a), gold = new T.Color(0xffc21f), white = new T.Color(0xffffff)
export const colorOf = note => note.smash ? gold : note.face === 'back' ? red : blue
const pillars = 9

/** calm は端末の「視差効果を減らす」。光の点滅と飛び散る粒を止める。 */
export function lights({ court, ball, shadow, calm }) {
  const group = new T.Group()
  group.visible = false
  court.add(group)

  const balls = Array.from({ length: 6 }, () => {
    const mesh = new T.Mesh(ball.geometry, ball.material)
    mesh.castShadow = true
    mesh.visible = false
    mesh.scale.setScalar(radius)
    const shade = new T.Mesh(shadow.geometry, shadow.material.clone())
    group.add(mesh, shade)
    unreflected(shade)
    return { mesh, shade, tail: trail(group, mesh, calm), index: undefined }
  })

  // 球が来る場所に置く的と、打つ瞬間に的へ重なる輪。
  const thin = new T.RingGeometry(0.93, 1, 64), thick = new T.RingGeometry(0.86, 1, 64)
  const ring = geometry => {
    const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false }))
    mesh.renderOrder = 6
    group.add(mesh)
    unreflected(mesh)
    return mesh
  }
  const targets = Array.from({ length: 3 }, () => ({ mark: ring(thick), closing: ring(thin) }))
  const targetSize = 0.3

  // 打った所と弾んだ所に広がる輪。
  const waves = Array.from({ length: 26 }, () => {
    const mesh = new T.Mesh(thin, new T.MeshBasicMaterial({ ...glowing, side: T.DoubleSide }))
    mesh.visible = false
    mesh.userData = { born: -Infinity }
    group.add(mesh)
    unreflected(mesh)
    return mesh
  })
  let turn = 0
  function wave(at, color, { flat = true, size = 0.5, life = 320, strength = 1 } = {}, now) {
    const mesh = waves[turn = (turn + 1) % waves.length]
    mesh.position.copy(at)
    if (flat) {
      mesh.position.y = 1.036
      mesh.rotation.set(-Math.PI / 2, 0, 0)
    } else mesh.rotation.set(0, 0, 0)
    mesh.material.color.copy(color).multiplyScalar(1.5 * strength)
    mesh.userData = { born: now, size, life, strength }
  }

  const edges = new T.Group(), edge = new T.MeshBasicMaterial({ ...glowing })
  for (const [w, d, x, z] of [[3.26, 0.05, 0, 2.52], [3.26, 0.05, 0, -2.52], [0.05, 5.08, 1.62, 0], [0.05, 5.08, -1.62, 0]]) {
    const bar = new T.Mesh(new T.BoxGeometry(w, 0.03, d), edge)
    bar.position.set(x, 1.02, z)
    edges.add(bar)
  }
  group.add(edges)
  const columnShape = new T.PlaneGeometry(0.17, 1).translate(0, 0.5, 0)
  const columns = new T.InstancedMesh(columnShape, new T.ShaderMaterial({
    ...glowing, side: T.DoubleSide, uniforms: { tint: { value: new T.Color() } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 at; uniform vec3 tint; void main() { float a = smoothstep(0., .25, at.x) * smoothstep(1., .75, at.x) * pow(1. - at.y, 1.4); gl_FragColor = vec4(tint * a, 1.); }',
  }), pillars * 2)
  columns.frustumCulled = false
  group.add(columns)
  group.traverse(part => { if (part.isMesh && part !== columns && !part.castShadow) unreflected(part) })
  unreflected(columns)

  const matrix = new T.Matrix4(), place = new T.Vector3(), upright = new T.Quaternion(), size = new T.Vector3(), tint = new T.Color()
  let heat = 0, flash = 0, style, stage = 0, rise = 0
  // コンボの段階ごとの光の色。最後の段階は、拍に合わせて虹色に回る。
  const stageTints = [0x29c8ff, 0xff3d9a, 0xffc21f, 0xff5a1f, 0xa44dff, 0xffffff].map(hex => new T.Color(hex)), aimTint = new T.Color(), glow = stageTints[0].clone()
  return {
    show(on, now) {
      group.visible = on
      if (on) return
      for (const each of balls) {
        each.mesh.visible = each.shade.visible = false
        each.index = undefined
        each.tail.wear()
        each.tail.step(now, false)
      }
      for (const mesh of waves) mesh.visible = false
      heat = flash = 0
    },
    set stage(value) { stage = value },
    /** 続いた数に応じて、球の尾を替える。 */
    wear(next) {
      if (style === next) return
      style = next
      for (const { tail } of balls) tail.wear(next)
    },
    bounce(at, note, now, strong = 1) {
      wave(at, colorOf(note), { size: 0.32 + 0.3 * strong, strength: 0.6 + 0.4 * strong }, now)
      flash = Math.max(flash, 0.35 * strong)
    },
    hit(at, note, grade, now) {
      const best = grade === 'perfect'
      wave(at, best ? gold : colorOf(note), { flat: false, size: note.smash ? 1.7 : best ? 0.95 : 0.6, life: note.smash ? 460 : 300 }, now)
      if (best || note.smash) wave(at, white, { flat: false, size: note.smash ? 1.1 : 0.6, life: 220 }, now)
      if (note.smash) wave({ x: 0, y: 0, z: 1.2 }, gold, { size: 3.4, life: 620, strength: 0.8 }, now)
      // 段階が上がるほど、打点と床に広がる輪を重ねる。
      for (let i = 1; i < stage; i++) wave(at, i % 2 ? glow : white, { flat: false, size: 0.8 + 0.42 * i, life: 260 + 60 * i, strength: 0.7 }, now + 45 * i)
      if (stage >= 2 && !note.smash) wave({ x: at.x, y: 0, z: 1.6 }, glow, { size: 0.9 + 0.55 * stage, life: 420 + 40 * stage, strength: 0.8 }, now)
      const own = balls.find(({ index }) => index === note.index)
      own?.tail.burst(at, (note.smash ? 2.4 : best ? 1.5 : 0.8) * (1 + 0.22 * stage))
      flash = note.smash ? 1 : Math.max(flash, best ? 0.7 : 0.45)
    },
    /** 100コンボの節目。コート全体へ金と白の輪を何重にも広げる。 */
    salute(now) {
      for (let i = 0; i < 5; i++) wave({ x: 0, y: 0, z: 0.4 }, [gold, white, pink][i % 3], { size: 5.5, life: 900, strength: 1 }, now + i * 130)
      flash = 1
    },
    /**
     * flying は見えている球の { index, at, smash }、aims は次に打つ音符の { note, remain(拍) }。
     * pulse は拍の頭で1、次の拍までに0になる値、fever は盛り上がりの0〜1。
     */
    draw(now, dt, { flying, aims, pulse, fever, beat }, sizeAt) {
      heat = T.MathUtils.damp(heat, fever, 5, dt)
      flash = T.MathUtils.damp(flash, 0, 7, dt)
      for (const each of balls) if (!flying.some(({ index }) => index === each.index)) {
        each.mesh.visible = each.shade.visible = false
        each.index = undefined
        each.tail.step(now, false)
      }
      for (const { index, at, smash } of flying) {
        let own = balls.find(each => each.index === index)
        if (!own) {
          own = balls.find(each => each.index === undefined)
          if (!own) continue
          own.index = index
          own.tail.step(now, false)
        }
        const { mesh, shade, tail } = own, scale = sizeAt(at.z)
        mesh.visible = true
        mesh.position.copy(at)
        mesh.scale.setScalar(radius * scale)
        tail.step(now, true, smash)
        tail.draw(sizeAt)
        const height = Math.max(0, at.y - 1.02 - radius)
        shade.visible = Math.abs(at.x) <= 1.6 && Math.abs(at.z) <= 2.5
        shade.position.set(at.x, 1.03, at.z)
        shade.material.opacity = 0.88 / (1 + 0.85 * height)
        shade.scale.x = shade.scale.z = scale * (0.14 + height * 0.038)
      }
      for (const [i, { mark, closing }] of targets.entries()) {
        const aim = aims[i]
        mark.visible = closing.visible = !!aim
        if (!aim) continue
        const { note, remain, spot } = aim
        const near = clamp(1 - remain / 2, 0, 1), focus = i ? 0.42 : 1, big = targetSize * (note.smash ? 1.45 : 1) * sizeAt(spot.z) / 1.4
        mark.position.copy(spot)
        closing.position.copy(spot)
        mark.scale.setScalar(big)
        closing.scale.setScalar(big * (1 + 2.6 * Math.max(0, remain) / 2))
        mark.material.color.copy(colorOf(note)).lerp(white, remain < 0.12 ? 0.7 : 0)
        closing.material.color.copy(colorOf(note)).lerp(white, 0.35)
        mark.material.opacity = focus * (0.35 + 0.6 * near)
        closing.material.opacity = remain > 0 ? focus * near ** 0.7 : 0
      }
      for (const mesh of waves) {
        const { born, life, size: reach, strength } = mesh.userData, age = (now - born) / life
        mesh.visible = age >= 0 && age < 1
        if (!mesh.visible) continue
        mesh.scale.setScalar(reach * (0.25 + 0.75 * (1 - (1 - age) ** 3)))
        mesh.material.opacity = (1 - age) ** 1.5 * strength
      }
      const beatGlow = calm ? 0.35 : pulse
      // 段階の色へなめらかに移る。
      rise = T.MathUtils.damp(rise, stage, 4, dt)
      if (stage === 5) aimTint.setHSL((beat / 8 % 1 + 1) % 1, 1, 0.55)
      else aimTint.copy(stageTints[stage])
      glow.lerp(aimTint, 1 - Math.exp(-6 * dt))
      tint.copy(glow)
      edge.color.copy(tint).multiplyScalar((0.25 + 0.75 * heat) * (0.35 + 0.65 * beatGlow) * 2 + (calm ? 0 : 1.2 * flash))
      for (let i = 0; i < pillars * 2; i++) {
        const right = i >= pillars, k = i % pillars
        // 手前から奥へ、拍ごとに波が走る。
        const run = calm ? 0.5 : 0.5 + 0.5 * Math.cos((beat % 4 / 4 - k / pillars) * 2 * Math.PI)
        const tall = (0.25 + 0.95 * heat + 0.36 * rise) * (0.35 + 0.65 * run * beatGlow + 0.5 * flash) + 0.12
        place.set((right ? 1 : -1) * (2.75 + 0.1 * k), 0, lerp(1.6, -5.2, k / (pillars - 1)))
        columns.setMatrixAt(i, matrix.compose(place, upright, size.set(1, tall, 1)))
      }
      columns.material.visible = heat > 0.02 || flash > 0.02
      columns.material.uniforms.tint.value.copy(tint)
      columns.instanceMatrix.needsUpdate = true
    },
    get flash() { return flash },
  }
}
