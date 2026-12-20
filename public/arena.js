import * as T from './three.module.js'
import { spectator } from './spectator.js'

// 段床、座席、観客、照明を形状ごとにまとめて描画する。
export function arena(scene, foreground) {
  const barriers = [], rails = []
  const blocks = [], lights = [], lenses = [], windows = []
  // 上着、肌、髪。個人ごとの明暗は座席の位置に合わせて付ける。
  const outfits = [
    [0x385583, 0xb57454, 0x211920], [0x9b3940, 0xdca883, 0x402619],
    [0x8494a3, 0x895139, 0x15121a], [0x192638, 0xe4b290, 0xb88854],
    [0x2b666d, 0xc89069, 0x34282a], [0x293044, 0x98593a, 0x16131a],
    [0x624667, 0xd69b79, 0x241720], [0x93704e, 0xb37651, 0x281e1c],
  ]
  const groups = outfits.map(() => [])
  const pose = new T.Object3D()
  const random = () => T.MathUtils.seededRandom()
  T.MathUtils.seededRandom(37)
  // コートを囲む二層のスタンド。各区画の内側がローカルの +Z。
  const pitch = Math.PI / 10
  const half = Math.tan(pitch / 2)
  const rear = outfits.map(() => [])
  const floor = new T.Mesh(new T.CircleGeometry(18, 64), new T.MeshStandardMaterial({ color: 0x081122 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -0.065, 6.7)
  scene.add(floor)
  for (let section = -10; section < 10; section++) {
    const angle = section * pitch, sin = Math.sin(angle), cos = Math.cos(angle)
    function span(list, r, offset, y, width, height, depth, color, tilt = 0) {
      list.push([r * sin + offset * cos, y, 6.7 - r * cos + offset * sin,
        width, height, depth, color, -angle, tilt])
    }
    // ラウンジの奥壁、天井の間接照明、窓枠、腰壁と上階の張り出し。
    span(blocks, 18.55, 0, 3.6, 6.1, 7.6, 0.24, 0x192944)
    span(blocks, 16.5, 0, 1.03, 5.35, 2.25, 1.94, 0x243954)
    span(blocks, 16.6, 0, 3.45, 5.45, 0.34, 2.58, 0x385474)
    span(blocks, 15.76, 0, 2.29, 5.04, 0.41, 0.09, 0x315779)
    span(lights, 15.29, 0, 3.56, 4.86, 0.029, 0.045, 0x55bfff)
    span(lights, 15.8, 0, 3.27, 4.62, 0.026, 0.14, 0xffe0ae)
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.73
      span(blocks, 15.78, x, 2.87, 0.045, 0.82, 0.12, 0x8298ae)
      span(windows, 17.34, i * 0.79, 2.73, 0.8, 1.19, 1, random() < 0.32 ? 0x5980ac : 0xe69f6b)
      span(lights, 16.8, x, 3.12, 0.28, 0.021, 0.1, 0xffdbab)
      span(blocks, 16.98, x + 0.21, 2.68, 0.07, 1.13, 0.27, 0x23324a)
      span(blocks, 16.53, x, 2.39, 0.45, 0.53, 0.22, 0x283046)
      span(blocks, 18.21, i * 0.82, 6.05, 0.12, 2.56, 0.45, 0x435577)
    }
    span(blocks, 16, 0, 6.51, 5.85, 0.22, 5.3, 0x1a2b44)
    span(lights, 14, 0, 6.38, 3.75, 0.025, 0.09, 0x518acf)

    for (const [radius, base, rows] of [[12.24, 0, 6], [15.69, 3.64, 4]]) {
      const run = (rows - 1) * 0.59
      const rise = (rows - 1) * 0.305
      for (const side of [-1, 1]) {
        const edge = side * (radius * half - 0.34)
        span(blocks, radius + run / 2, edge, base + rise / 2 + 0.65,
          0.038, 0.038, Math.hypot(run, rise) + 0.08, 0xbdd0df, -Math.atan2(rise, run))
      }
      for (let row = 0; row < rows; row++) {
        const r = radius + row * 0.59
        const y = base + row * 0.305
        const width = 2 * r * half
        span(blocks, r, 0, y - 0.19, width + 0.08, 0.38, 0.61, 0x1e2c43)
        const count = base ? 11 : 8
        const step = (radius * 2 * half - 0.74) / count
        for (const side of [-1, 1]) {
          const edge = side * (radius * half - 0.34)
          const aisle = width / 2 - Math.abs(edge)
          span(blocks, r - 0.45, edge + side * aisle / 2, y - 0.235, aisle, 0.16, 0.29, 0x374966)
          span(lights, r - 0.31, edge + side * 0.14, y - 0.051, 0.17, 0.019, 0.02, 0x88c6e6)
          span(blocks, r, edge, y + 0.32, 0.025, 0.66, 0.025, 0x98aec8)
        }
        for (let seat = 0; seat < count; seat++) {
          const offset = (seat - (count - 1) / 2) * step + (row % 2 ? 0.04 : -0.04)
          const sx = r * sin + offset * cos, z = 6.7 - r * cos + offset * sin
          const turn = Math.atan2(-sx, -z)
          blocks.push([sx - Math.sin(turn) * 0.15, y + 0.34, z - Math.cos(turn) * 0.15,
            step * 0.83, 0.52, 0.07, 0x174876, turn, -0.12])
          blocks.push([sx, y + 0.28, z, step * 0.85, 0.069, 0.32, 0x162338, turn])
          if (random() < 0.088) continue
          const h = 0.82 + random() * 0.33
          const w = 0.76 + random() * 0.33
          const light = (0.22 + random() ** 2 * 1.3) * (base ? 0.55 : 1)
          const live = !base && row < 2 && Math.abs(section) <= 4
          // 後方の客席に点在するスマホの画面。通路と動く最前列には置かない。
          if (!live && random() < 0.045)
            lights.push([sx + 0.1, y + 0.81 * h, z + 0.27, 0.055, 0.092, 0.012, 0xb6e2ff, turn, -0.3])
          const group = (live ? groups : rear)[Math.floor(random() * outfits.length)]
          group.push([sx, y + 0.32, z, w, h, w, new T.Color(light, light, light),
            turn, live ? 0 : random() * 0.19 - 0.08])
        }
      }
    }
  }
  // 二重の屋根リブから斜材で照明ユニットを吊るす。
  for (let i = -9; i <= 9; i++) {
    const y = 4.71 - 0.016 * i * i
    const roll = -0.032 * i
    blocks.push([i, y, -5.74, 1.04, 0.176, 0.73, 0x354c6b, 0, 0, roll])
    blocks.push([i, y + 0.54, -5.43, 1.04, 0.084, 0.093, 0x65839e, 0, 0, roll])
    blocks.push([i, y + 0.28, -5.43, 1.14, 0.044, 0.066, 0x8392ab, 0, 0, roll + (i % 2 ? 0.47 : -0.47)])
  }
  for (const side of [-1, 1]) {
    const accent = side < 0 ? 0x148aff : 0xff3755
    for (let i = 0; i < 9; i++) {
      const z = -4.06 + i * 1.16
      barriers.push([side * 5.18, 0.38, z, 0.43, 0.8, 1.135, 0x243958, 0, 0, -side * 0.21])
      barriers.push([side * 5.09, 0.74, z, 0.38, 0.09, 1.135, 0x5a7292])
      rails.push([side * 4.91, 0.795, z, 0.038, 0.023, 1.02, accent])
    }
    const x = side * 4.05
    for (const offset of [-1, 1])
      blocks.push([x + offset * 0.84, 4.1, -5.55, 0.045, 0.85, 0.065, 0x7895aa])
    for (let bank = -1; bank <= 1; bank++) {
      const center = x + bank * 0.84
      blocks.push([center, 3.74, -5.55, 0.78, 0.32, 0.31, 0x415475])
      for (let i = -2; i <= 2; i++)
        for (const dy of [-0.068, 0.068])
          lenses.push([center + i * 0.144, 3.74 + dy, -5.386, 0.107, 0.107, 1, 0xe0f3ff])
    }
  }
  function batch(items, geometry, material, parent = scene) {
    const mesh = new T.InstancedMesh(geometry, material, items.length)
    items.forEach(([x, y, z, w, h, d, color, turn = 0, pitch = 0, roll = 0], i) => {
      pose.position.set(x, y, z)
      pose.rotation.set(pitch, turn, roll, 'YXZ')
      pose.scale.set(w, h, d)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
      mesh.setColorAt(i, new T.Color(color))
    })
    parent.add(mesh)
    return mesh
  }
  const box = new T.BoxGeometry()
  batch(barriers, box, new T.MeshStandardMaterial({ color: 0x8295a3 }), foreground)
  batch(rails, box, new T.MeshBasicMaterial(), foreground)
  batch(blocks, box, new T.MeshLambertMaterial({ color: 0x8293a4 }))
  // 窓の奥の壁は天井照明の直下だけ明るくする。
  const pane = new T.PlaneGeometry(1, 1, 1, 5)
  const gradient = []
  for (const value of [0.16, 0.58, 0.17, 0.048, 0.02, 0.01])
    for (let i = 0; i < 2; i++) gradient.push(value, value, value)
  pane.setAttribute('color', new T.Float32BufferAttribute(gradient, 3))
  batch(windows, pane, new T.MeshBasicMaterial({ vertexColors: true }))

  const fabric = new T.MeshLambertMaterial({ vertexColors: true, color: 0xc3d1ea })
  const audience = groups.map((seats, index) => {
    const fixed = batch(rear[index], spectator(outfits[index], index, false), fabric)
    const actor = new T.Mesh(fixed.geometry)
    const weights = actor.morphTargetInfluences
    const { lean, raise, open } = actor.morphTargetDictionary
    rear[index].forEach((_, i) => {
      weights[lean] = random() * 1.15 - 0.25
      weights[raise] = random() ** 12 * 0.88
      weights[open] = random() * weights[raise]
      fixed.setMorphAt(i, actor)
    })
    fixed.morphTexture.needsUpdate = true
    return batch(seats, spectator(outfits[index], index, true), fabric)
  })
  batch(lenses, new T.CircleGeometry(0.5, 16), new T.MeshBasicMaterial({ color: new T.Color(6, 7, 8) }))
  batch(lights, box, new T.MeshBasicMaterial())

  const actor = new T.Mesh(audience[0].geometry)
  const weights = actor.morphTargetInfluences
  const { track, lean, raise, open } = actor.morphTargetDictionary
  const fans = groups.flatMap((seats, group) => seats.map((seat, index) => ({
    mesh: audience[group], index, seat,
    offset: random() * 6.28, speed: 1.1 + random(), delay: 0.05 + random() * 0.48,
    tempo: 8 + random() * 5, attention: 0.5 + random() * 0.5,
  })))
  let spinning = false
  return (now, ballX, elapsed, spin) => {
    if (!scene.visible) return
    const active = spin && elapsed >= 0 && elapsed < 1.3
    const updateSeats = active || spinning
    spinning = active
    const time = now / 1000
    const focus = T.MathUtils.clamp(ballX / 1.7, -1, 1)
    fans.forEach(({ mesh, index, seat, offset, speed, delay, tempo, attention }) => {
      const age = elapsed - delay
      if (updateSeats) {
        const [x, y, z, w, h, d, , turn] = seat
        const progress = T.MathUtils.smoothstep(age, 0, 0.72)
        pose.position.set(x, y, z)
        pose.rotation.set(0, turn + (active && progress < 1 ? progress * 2 * Math.PI : 0), 0)
        pose.scale.set(w, h, d)
        pose.updateMatrix()
        mesh.setMatrixAt(index, pose.matrix)
      }
      const cheer = T.MathUtils.smoothstep(age, 0, 0.22) * (1 - T.MathUtils.smoothstep(age, 0.79, 1.61))
      const sway = Math.sin(time * speed + offset)
      weights[track] = focus * attention * (1 - cheer) * 0.22 + 0.025 * sway
      weights[lean] = 0.22 + 0.31 * Math.sin(offset) + 0.13 * Math.sin(time * speed * 0.71 + offset) - 0.45 * cheer
      weights[raise] = cheer * (0.86 + 0.13 * sway)
      weights[open] = cheer ? cheer * Math.abs(Math.cos(age * tempo)) : 0
      mesh.setMorphAt(index, actor)
    })
    for (const mesh of audience) {
      mesh.morphTexture.needsUpdate = true
      if (updateSeats) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
