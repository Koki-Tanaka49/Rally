import * as T from './three.module.js'

const spectator = await new T.BufferGeometryLoader().loadAsync('/spectator.json').catch(error => {
  document.querySelector('#menu').textContent = '会場を読み込めませんでした。再読み込みしてください。'
  throw error
})
spectator.computeVertexNormals()

// 段床、座席、観客、照明を形状ごとにまとめて描画する。
export function arena(scene) {
  const blocks = [], lights = []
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
  for (let row = 0; row < 10; row++) {
    const z = -5.35 - row * 0.57
    const y = row * 0.29
    for (let section = -2; section <= 2; section++) {
      const x = section * 4.5
      const front = z + Math.abs(section) * 0.45
      blocks.push([x, y - 0.17, front, 4.5, 0.34, 0.61, 0x0a101c])
      for (const side of [-1, 1])
        lights.push([x + side * 2.04, y, front + 0.28, 0.32, 0.013, 0.035, 0x6381aa])
      if (row % 3 === 0) {
        blocks.push([x + 1.86, y + 0.37, front, 0.026, 0.74, 0.026, 0x7c8d99])
      }
      for (let seat = -4; seat <= 4; seat++) {
        const sx = x + seat * 0.414
        blocks.push([sx, y + 0.33, front - 0.14, 0.36, 0.54, 0.09, 0x102038])
        blocks.push([sx, y + 0.28, front, 0.36, 0.06, 0.33, 0x102038])
        if (random() < 0.12) continue
        const h = 0.84 + random() * 0.31
        const width = 0.8 + random() * 0.34
        const light = (0.55 + random() * 0.42) * (1 - row * 0.035)
        const group = groups[Math.floor(random() * groups.length)]
        group.push([sx, y + 0.32, front, width, h, width, new T.Color(light, light, light), -sx * 0.08 + random() * 0.6 - 0.3])
      }
    }
  }
  for (let section = -2; section <= 2; section++) {
    blocks.push([section * 4.5 + 1.86, 2.04, -7.915 + Math.abs(section) * 0.45,
      0.035, 0.036, 5.77, 0x96afc3, 0, Math.atan2(0.29, 0.57)])
  }
  // 低いサーブ視点で見える照明の吊り桁と上段の手すり。
  blocks.push([0, 4.42, -5.55, 23, 0.18, 0.29, 0x192d44])
  blocks.push([0, 4.36, -10.9, 23, 0.72, 0.36, 0x17223b])
  blocks.push([0, 4.91, -5.55, 23, 0.067, 0.16, 0x3a526b])
  for (let i = -10; i <= 10; i++) {
    blocks.push([i, 4.65, -5.55, 0.044, 0.58, 0.044, 0x495c70])
    blocks.push([i, 4.66, -5.55, 1.1, 0.035, 0.04, 0x5c7286, 0, 0, (i % 2 ? 1 : -1) * 0.46])
    blocks.push([i, 4.2, -10.66, 0.034, 0.38, 0.08, 0x44536c])
    lights.push([i, 4.59, -10.69, 0.94, 0.032, 0.04, 0x6289af])
    lights.push([i, 4.32, -5.52, 0.69, 0.022, 0.19, 0x83b6d8])
  }
  for (const side of [-1, 1]) {
    blocks.push([side * 5.28, 0.23, 0, 0.7, 0.46, 11, 0x091323])
    for (let i = 0; i < 10; i++) {
      const z = -4.7 + i * 1.08
      blocks.push([side * 5.48, 0.59, z, 0.32, 0.34, 1.04, 0x111d30])
      lights.push([side * 5.3, 0.69, z, 0.024, 0.018, 0.96, 0x4b80a4])
    }
    const x = side * 4.05
    for (const offset of [-1.18, 1.18])
      blocks.push([x + offset, 3.36, -5.55, 0.045, 2, 0.045, 0x242e40])
    blocks.push([x, 2.36, -5.55, 2.89, 0.32, 0.28, 0x101828])
    for (let i = 0; i < 12; i++) {
      lights.push([x + (i - 5.5) * 0.235, 2.36, -5.39, 0.168, 0.127, 0.04, 0xe0f3ff])
    }
  }
  function batch(items, geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, items.length)
    items.forEach(([x, y, z, w, h, d, color, turn = 0, pitch = 0, roll = 0], i) => {
      pose.position.set(x, y, z)
      pose.rotation.set(pitch, turn, roll)
      pose.scale.set(w, h, d)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
      mesh.setColorAt(i, new T.Color(color))
    })
    scene.add(mesh)
    return mesh
  }
  batch(blocks, new T.BoxGeometry(), new T.MeshStandardMaterial({ color: 0x6381a9 }))
  const fabric = new T.MeshStandardMaterial({ vertexColors: true, color: 0x848b97 })
  const audience = groups.map((seats, index) => {
    const geometry = spectator.clone()
    const { color, position } = geometry.attributes
    const [shirt, skin, hair] = outfits[index].map(hex => new T.Color(hex))
    // spectator.json の白は上着、肌色は顔、濃いグレーは髪。ズボンは元の陰影を残す。
    for (let i = 0; i < color.count; i++) {
      const r = color.getX(i)
      let tint
      if (r === 1) tint = shirt
      else if (r === Math.fround(0.94)) tint = skin
      else if (r === Math.fround(0.09)) tint = hair
      else if (r === Math.fround(0.27)) tint = new T.Color(0x273246)
      else throw new Error('観客モデルの配色が不明です')
      if (position.getY(i) > 0.57 - (index % 3) * 0.016) tint = hair
      color.setXYZ(i, tint.r, tint.g, tint.b)
    }
    return batch(seats, geometry, fabric)
  })
  batch(lights, new T.BoxGeometry(), new T.MeshBasicMaterial())

  const actor = new T.Mesh(spectator)
  const weights = actor.morphTargetInfluences
  const { track, lean, raise, open } = actor.morphTargetDictionary
  const fans = groups.flatMap((seats, group) => seats.map((seat, index) => ({
    mesh: audience[group], index, seat,
    offset: random() * 6.28, speed: 1.1 + random(), delay: 0.05 + random() * 0.48,
    tempo: 8 + random() * 5, attention: 0.5 + random() * 0.5,
  })))
  let spinning = false
  return (now, ballX, elapsed, spin) => {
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
      weights[track] = focus * attention * (1 - cheer) + 0.14 * sway
      weights[lean] = 0.14 + 0.34 * Math.sin(time * speed * 0.71 + offset) - 0.45 * cheer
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
