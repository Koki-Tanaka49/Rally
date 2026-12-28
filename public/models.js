import * as T from './three.module.js'

// art/robot.py と art/avatars が書き出した部品。先頭4バイトが目次の長さ、続けて目次、頂点の列。
async function load(file) {
  const response = await fetch(file)
  if (!response.ok) throw new Error(file + ' を読み込めません: ' + response.status)
  const data = await response.arrayBuffer()
  const [headSize] = new Uint32Array(data, 0, 1)
  const { '': chains = {}, maps, ...index } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headSize)))
  const shapes = {}
  for (const [name, { lo, size, vertices, triangles, at, soft, uv, fur }] of Object.entries(index)) {
    let offset = 4 + headSize + at
    function read(Type, count) {
      const array = new Type(data, offset, count)
      offset += Math.ceil(array.byteLength / 4) * 4
      return array
    }
    const packed = read(Uint16Array, vertices * 3)
    const position = new Float32Array(vertices * 3)
    for (let i = 0; i < position.length; i++) position[i] = lo[i % 3] + packed[i] / 65535 * size[i % 3]
    const geometry = new T.BufferGeometry()
    const add = (key, Type, count, normalized) => geometry.setAttribute(key, new T.BufferAttribute(read(Type, vertices * count), count, normalized))
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    add('normal', Int8Array, 3, true)
    if (uv) {
      add('uv', Uint16Array, 2, true)
      add('grain', Uint8Array, 1)
    } else {
      add('tint', Uint8Array, 4, true)
      add('finish', Uint8Array, 4, true)
    }
    geometry.setIndex(new T.BufferAttribute(read(vertices > 65535 ? Uint32Array : Uint16Array, triangles * 3), 1))
    if (file !== robot && !uv) add('grain', Uint8Array, 1)
    if (soft) {
      add('skinIndex', Uint8Array, 4)
      add('skinWeight', Uint8Array, 4, true)
    }
    geometry.userData.fur = fur
    shapes[name] = geometry
  }
  // 影と映り込みには、同じ部品の軽い形を使う。
  for (const [name, geometry] of Object.entries(shapes)) geometry.userData.lite = shapes[name + '.lite']
  if (!maps) return { shapes, chains }
  // 色、法線と遮蔽、質感の3枚。計算に使う値なので、色の変換や透明の掛け合わせはさせない。
  const images = await Promise.all(Object.entries(maps).map(async ([name, [at, length]]) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(data, 4 + headSize + at, length)], { type: 'image/avif' }),
      { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    const map = new T.Texture(image)
    map.flipY = false
    map.anisotropy = 8
    if (name === 'color') map.colorSpace = T.SRGBColorSpace
    map.needsUpdate = true
    return [name, map]
  }))
  return { shapes, chains, maps: Object.fromEntries(images) }
}
const robot = '/models.bin'
const { shapes } = await load(robot)
export const shape = name => shapes[name]

const wardrobe = new Map()
/** アバターの部品。選ばれたときに一度だけ読み込む。 */
export function costume(id) {
  if (!wardrobe.has(id)) {
    const loading = load(`/avatars/${id}.bin`)
    wardrobe.set(id, loading)
    loading.catch(() => wardrobe.delete(id))
  }
  return wardrobe.get(id)
}

const noise = `
float hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}`

function patch(material, key, uniforms, { vertexHead = '', vertex = '', head = '', color = '', rough = '', metal = '', glow = '', bump = '', lights = '', end = '' }) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    const v = (from, to) => { shader.vertexShader = shader.vertexShader.replace(from, from + '\n' + to) }
    const f = (from, to) => { shader.fragmentShader = shader.fragmentShader.replace(from, from + '\n' + to) }
    v('#include <common>', 'varying vec3 vLocal; varying vec3 vLocalNormal;' + vertexHead)
    v('#include <begin_vertex>', 'vLocal = position; vLocalNormal = normal;' + vertex)
    f('#include <common>', 'varying vec3 vLocal; varying vec3 vLocalNormal;' + noise + head)
    f('#include <color_fragment>', color)
    f('#include <roughnessmap_fragment>', rough)
    f('#include <metalnessmap_fragment>', metal)
    f('#include <emissivemap_fragment>', glow)
    f('#include <normal_fragment_maps>', bump)
    f('#include <lights_physical_fragment>', lights)
    f('#include <aomap_fragment>', end)
  }
  material.customProgramCacheKey = () => key
  return material
}

// 頂点に書いた質感で塗り分ける。塗装面にはクリアコート、遮蔽は焼き込み済み。
export function coat(team, { decal, glow = team, ...options } = {}) {
  const uniforms = { team: { value: new T.Color(team) }, lamp: { value: new T.Color(glow).multiplyScalar(5) }, decal: { value: decal ?? null } }
  const material = new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.07, ...options })
  return patch(material, decal ? 'coat-decal' : 'coat', uniforms, {
    vertexHead: 'attribute vec4 tint, finish; varying vec4 vTint, vFinish;',
    vertex: 'vTint = tint; vFinish = finish;',
    head: `varying vec4 vTint, vFinish; uniform vec3 team, lamp; ${decal ? 'uniform sampler2D decal;' : ''}`,
    color: `
      float painted = (1. - vFinish.y) * smoothstep(.40, .31, vFinish.x);
      float smudge = noise3(vLocal * 38.) * .6 + noise3(vLocal * 140.) * .4;
      diffuseColor.rgb *= mix(pow(vTint.rgb, vec3(2.2)), team, vTint.a) * (.94 + .1 * smudge);
      ${decal ? `
      vec4 mark = texture2D(decal, vec2(.5 - vLocal.x / .5, .5 + (vLocal.y + .03) / .5));
      diffuseColor.rgb = mix(diffuseColor.rgb, mark.rgb, mark.a * step(vLocalNormal.z, -.35) * painted);` : ''}`,
    rough: 'roughnessFactor = clamp(vFinish.x * (.86 + .34 * smudge) + painted * .12, .04, 1.);',
    metal: 'metalnessFactor = vFinish.y;',
    glow: 'totalEmissiveRadiance += vFinish.z * lamp;',
    lights: 'material.clearcoat *= painted; material.clearcoatRoughness += .05 * smudge;',
    end: `
      float shade = vFinish.w;
      reflectedLight.indirectDiffuse *= shade;
      reflectedLight.directDiffuse *= mix(1., shade, .6);
      reflectedLight.indirectSpecular *= smoothstep(0., .75, shade);
      reflectedLight.directSpecular *= smoothstep(0., .5, shade);
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= smoothstep(0., .7, shade);
      #endif`,
  })
}

// 布、革、髪、岩などの細かな凹凸。番号は art/avatars/kit.py と揃える。
const grains = `
float relief(vec3 p, vec3 n, int kind) {
  vec3 a = abs(n);
  vec2 flat2 = a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy;
  if (kind == 1) { // 織り目と、ゆるいしわ
    vec2 q = flat2 * 1500.;
    float weave = sin(q.x + 1.2 * sin(q.y * .5)) * sin(q.y);
    return weave * .00012 + noise3(p * vec3(26., 46., 26.)) * .0034 + noise3(p * 90.) * .0008;
  }
  if (kind == 2) { // 革のシボ
    float c = noise3(p * 190.) * noise3(p * 230. + 7.);
    return c * .0016 + noise3(p * 34.) * .0022;
  }
  if (kind == 3) { // 毛の流れ
    return (noise3(vec3(p.x * 150., p.y * 14., p.z * 150.)) + .45 * noise3(vec3(p.x * 340., p.y * 26., p.z * 340.))) * .0019;
  }
  if (kind == 4) { // 岩
    float r = noise3(p * 17.) * .55 + noise3(p * 41.) * .28 + noise3(p * 97.) * .15 + noise3(p * 230.) * .06;
    return r * .021;
  }
  if (kind == 5) { // 短い毛並み
    return (noise3(vec3(p.x * 260., p.y * 58. + 2. * noise3(p * 20.), p.z * 260.)) + .5 * noise3(vec3(p.x * 520., p.y * 120., p.z * 520.))) * .0034;
  }
  if (kind == 6) { // うろこ
    // 互い違いに並ぶ2組の格子の、近い方からの距離。向きの切り替わる継ぎ目では平らにする。
    vec2 q = flat2 * vec2(30., 21.);
    float d = min(length((fract(q) - .5) * vec2(1., .86)), length((fract(q + .5) - .5) * vec2(1., .86)));
    vec3 o = vec3(max(a.x, max(a.y, a.z)), min(a.x, min(a.y, a.z)), 0.);
    float seam = smoothstep(0., .14, o.x - (a.x + a.y + a.z - o.x - o.y));
    return mix(.0024, smoothstep(.56, .20, d) * .0036, seam) + noise3(p * 120.) * .0005;
  }
  if (kind == 7) return noise3(p * 58.) * .0030 + noise3(p * 150.) * .0010; // 槌目
  if (kind == 9) return noise3(p * 420.) * .00022 + noise3(p * 60.) * .0005; // 肌
  if (kind == 10) { // 小札をつなぐ組紐
    vec2 q = vec2(flat2.x * 62., flat2.y * 38.);
    q.x += .5 * mod(floor(q.y), 2.);
    vec2 f = abs(fract(q) - .5);
    float cord = smoothstep(.36, .16, f.x) * smoothstep(.50, .40, f.y);
    return cord * (.0042 + .0008 * sin(flat2.y * 1500. + flat2.x * 900.));
  }
  return 0.;
}`

// アバターの素材。塗装、金属に加え、頂点に書いた種類ごとの凹凸と照り返しを重ねる。
export function attire(team, { glow = team, ...options } = {}) {
  const uniforms = { team: { value: new T.Color(team) }, lamp: { value: new T.Color(glow).multiplyScalar(5) }, heat: { value: 1 } }
  const material = new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.07, ...options })
  material.userData.heat = uniforms.heat
  return patch(material, 'attire', uniforms, {
    vertexHead: 'attribute vec4 tint, finish; attribute float grain; varying vec4 vTint, vFinish; varying float vGrain;',
    vertex: 'vTint = tint; vFinish = finish; vGrain = grain;',
    head: 'varying vec4 vTint, vFinish; varying float vGrain; uniform vec3 team, lamp; uniform float heat;' + grains,
    color: `
      int kind = int(vGrain + .5);
      float hard = kind == 0 ? 1. : 0.;
      float painted = hard * (1. - vFinish.y) * smoothstep(.40, .31, vFinish.x);
      float smudge = noise3(vLocal * 38.) * .6 + noise3(vLocal * 140.) * .4;
      vec3 own = pow(vTint.rgb, vec3(2.2));
      diffuseColor.rgb *= mix(own, team, vTint.a) * (.94 + .1 * smudge);
      float bumps = relief(vLocal, normalize(vLocalNormal), kind);
      float level = kind == 4 ? bumps * 48. : kind == 10 ? bumps * 238. : kind == 6 ? bumps * 240. : kind == 3 || kind == 5 ? bumps * 300. : 0.;
      if (kind == 4) diffuseColor.rgb *= .45 + 1.1 * level;
      if (kind == 3 || kind == 5) diffuseColor.rgb *= .62 + .62 * level;
      if (kind == 6) diffuseColor.rgb *= .55 + .6 * level;
      if (kind == 10) diffuseColor.rgb = mix(vec3(.010, .009, .012), diffuseColor.rgb, smoothstep(.25, .6, level));
      if (kind == 8) diffuseColor.rgb *= .7 + .6 * noise3(vLocal * 22.);`,
    rough: 'roughnessFactor = clamp(vFinish.x * (.86 + .34 * smudge) + painted * .12, .04, 1.); if (kind == 10) roughnessFactor = mix(.22, .75, smoothstep(.25, .6, level));',
    metal: 'metalnessFactor = vFinish.y;',
    glow: 'totalEmissiveRadiance += vFinish.z * heat * mix(own * 5., lamp, vTint.a);',
    bump: `
      if (kind != 0) {
        // 高さの差から法線を傾ける。遠くでは平らに戻して、ちらつきを防ぐ。
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        float away = length(sx) + length(sy);
        float keep = kind == 4 || kind == 10 || kind == 6 ? 1. - smoothstep(.006, .03, away) : 1. - smoothstep(.0012, .0055, away);
        vec2 dh = clamp(vec2(dFdx(bumps), dFdy(bumps)), -away, away) * keep;
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
      }`,
    lights: 'material.clearcoat *= painted; material.clearcoatRoughness += .05 * smudge;',
    end: `
      float shade = vFinish.w;
      reflectedLight.indirectDiffuse *= shade;
      reflectedLight.directDiffuse *= mix(1., shade, .6);
      reflectedLight.indirectSpecular *= smoothstep(0., .75, shade);
      reflectedLight.directSpecular *= smoothstep(0., .5, shade);
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= smoothstep(0., .7, shade);
      #endif
      // 布と毛は輪郭が淡く光り、肌は影の境目に赤みが差す。氷は中から光る。
      float graze = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
      if (kind == 1 || kind == 5 || kind == 3) reflectedLight.indirectDiffuse *= 1. + 1.9 * graze;
      if (kind == 9) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.075, .022, .012) * (.4 + graze) * shade;
      if (kind == 8) reflectedLight.indirectDiffuse += diffuseColor.rgb * (.25 + 1.5 * graze + .5 * pow(noise3(vLocal * 30.), 3.));`,
  })
}

// 縫い目や織り目まで焼き込んだ画像を着せる素材。grain は布、肌、髪などの照り返しの種類。
export function tailored(team, maps, { glow = team, ...options } = {}) {
  const uniforms = {
    team: { value: new T.Color(team) }, lamp: { value: new T.Color(glow).multiplyScalar(5) }, heat: { value: 1 },
    dye: { value: maps.color }, relief: { value: maps.normal }, finish: { value: maps.finish },
  }
  const material = new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, ...options })
  material.userData.heat = uniforms.heat
  return patch(material, 'tailored', uniforms, {
    vertexHead: 'attribute float grain; varying vec2 vSkin; varying float vGrain;',
    vertex: 'vSkin = uv; vGrain = grain;',
    head: 'varying vec2 vSkin; varying float vGrain; uniform vec3 team, lamp; uniform float heat; uniform sampler2D dye, relief, finish;',
    color: `
      int kind = int(vGrain + .5);
      vec3 own = texture2D(dye, vSkin).rgb, bumps = texture2D(relief, vSkin).xyz, coatOf = texture2D(finish, vSkin).xyz;
      float shine = max(0., coatOf.y * 2. - 1.), metallic = kind == 5 ? 0. : min(1., coatOf.y * 2.) * (1. - step(.52, coatOf.y));
      float painted = (kind == 0 ? 1. : 0.) * (1. - metallic) * smoothstep(.40, .31, coatOf.x);
      diffuseColor.rgb *= own * mix(vec3(1.), team, coatOf.z);`,
    rough: 'roughnessFactor = clamp(coatOf.x + painted * .10, .04, 1.);',
    metal: 'metalnessFactor = metallic;',
    glow: 'totalEmissiveRadiance += shine * heat * own * mix(vec3(5.), lamp, coatOf.z);',
    bump: `{
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
      vec2 s0 = dFdx(vSkin), s1 = dFdy(vSkin);
      vec3 a1 = cross(q1, normal), a0 = cross(normal, q0);
      vec3 tx = a1 * s0.x + a0 * s1.x, ty = a1 * s0.y + a0 * s1.y;
      float far = max(dot(tx, tx), dot(ty, ty)), inv = far == 0. ? 0. : inversesqrt(far);
      vec2 tilt = bumps.xy * 2. - 1.;
      normal = normalize(inv * (tx * tilt.x + ty * tilt.y) + normal * sqrt(max(.0025, 1. - dot(tilt, tilt))));
    }`,
    lights: 'material.clearcoat *= painted;',
    end: `
      float shade = bumps.z;
      reflectedLight.indirectDiffuse *= shade;
      reflectedLight.directDiffuse *= mix(1., shade, .5);
      reflectedLight.indirectSpecular *= smoothstep(0., .75, shade);
      reflectedLight.directSpecular *= smoothstep(0., .5, shade);
      #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= smoothstep(0., .7, shade);
      #endif
      // 布と毛は輪郭が淡く光り、肌は影の境目に赤みが差す。氷は中から光る。
      float graze = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
      if (kind == 1 || kind == 5 || kind == 3) reflectedLight.indirectDiffuse *= 1. + 1.6 * graze;
      if (kind == 9) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.085, .030, .018) * (.5 + graze) * shade;
      if (kind == 8) reflectedLight.indirectDiffuse += diffuseColor.rgb * (.25 + 1.5 * graze);`,
  })
}

// 毛並み。地肌の形を少しずつふくらませて重ね、毛の隙間を抜いて1本ずつの毛先に見せる。
const furry = (team, maps, glow, { length, comb, away }, shells, trim) => patch(new T.MeshStandardMaterial({ alphaToCoverage: true }), 'fur', {
  team: { value: new T.Color(team) }, lamp: { value: new T.Color(glow).multiplyScalar(5) }, dye: { value: maps.color }, relief: { value: maps.normal }, finish: { value: maps.finish },
  furLength: { value: length }, comb: { value: new T.Vector3(...comb) }, away: { value: new T.Vector4(...away) }, shells, trim,
}, {
  vertexHead: 'uniform float furLength, shells, trim; uniform vec3 comb; uniform vec4 away; uniform sampler2D finish; varying vec2 vSkin; varying float vTip, vLong;',
  vertex: `
    vSkin = uv;
    float lengthOf = textureLod(finish, uv, 0.).y;
    vLong = min(1., lengthOf * 2.) * trim;
    vTip = (float(gl_InstanceID) + .5) / shells;
    // 先へ行くほど寝かせる。顔のように、ある点から外へ流れる毛もある。
    vec3 lie = comb + normalize(position - away.xyz + 1e-5) * away.w;
    lie -= normal * dot(lie, normal);
    float full = furLength * vLong;
    transformed += normal * vTip * full * .8 + lie * vTip * vTip * full;`,
  head: 'varying vec2 vSkin; varying float vTip, vLong; uniform vec3 team, lamp; uniform sampler2D dye, relief, finish;',
  color: `
    if (vLong < .03) discard;
    vec3 fine = vLocal * 520.;
    float grown = length(fwidth(fine)), clump = noise3(vLocal * 150. + 9.);
    // 1本が画素より細くなる遠さでは、束の濃淡だけを残す。
    float strand = mix(mix(noise3(fine), clump, .30), .5 + (clump - .5) * .6, smoothstep(.8, 2.4, grown));
    float cover = strand - mix(.12, .78, pow(vTip, .8));
    diffuseColor.a = clamp(cover / max(fwidth(cover), .04) + .5, 0., 1.);
    if (diffuseColor.a < .05) discard;
    vec3 own = texture2D(dye, vSkin).rgb, coatOf = texture2D(finish, vSkin).xyz;
    float shade = texture2D(relief, vSkin).z;
    diffuseColor.rgb *= own * mix(vec3(1.), team, coatOf.z) * mix(.42, 1.12, vTip) * (.80 + .4 * strand);`,
  rough: 'roughnessFactor = .78;',
  glow: 'totalEmissiveRadiance += max(0., coatOf.y * 2. - 1.) * own * mix(vec3(5.), lamp, coatOf.z) * (.4 + .8 * vTip);',
  end: `
    float deep = shade * mix(.45, 1., vTip);
    reflectedLight.indirectDiffuse *= deep;
    reflectedLight.directDiffuse *= mix(1., deep, .5);
    float graze = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
    reflectedLight.indirectDiffuse *= 1. + 1.6 * graze;
    reflectedLight.directSpecular *= .5 * deep;
    reflectedLight.indirectSpecular *= .4 * deep;`,
})

/** 毛並みのある部品に重ねる層。mesh の子として置き、材質の透け具合に合わせて短くなる。 */
export function fluff(mesh, team, maps, glow) {
  return (mesh.geometry.userData.fur ?? []).map(([from, count, ...style]) => {
    const base = mesh.geometry, geometry = new T.InstancedBufferGeometry()
    for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute)
    geometry.setIndex(new T.BufferAttribute(base.index.array.slice(from * 3, (from + count) * 3), 1))
    geometry.boundingSphere = new T.Sphere(new T.Vector3(), 2)
    const shells = { value: 18 }, trim = { value: 1 }
    const [length, comb, away] = style
    const material = furry(team, maps, glow, { length, comb, away }, shells, trim)
    const hair = mesh.isSkinnedMesh ? new T.SkinnedMesh(geometry, material) : new T.Mesh(geometry, material)
    if (mesh.isSkinnedMesh) hair.bind(mesh.skeleton, new T.Matrix4())
    hair.frustumCulled = false
    hair.receiveShadow = true
    const at = new T.Vector3(), eye = new T.Vector3()
    hair.onBeforeRender = (renderer, scene, camera) => {
      // 遠くの毛は層を減らす。
      const bone = mesh.userData.bone ?? mesh
      const far = at.setFromMatrixPosition(bone.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)) * Math.tan(camera.fov * Math.PI / 360)
      shells.value = geometry.instanceCount = far < 0.9 ? 22 : far < 1.6 ? 14 : far < 2.4 ? 10 : 7
      trim.value = T.MathUtils.smoothstep(mesh.material.opacity, 0.5, 1)
      material.uniformsNeedUpdate = true
    }
    return hair
  })
}

// 5枚合板のブレードと、縁の細いフレアグリップ。木目は柄の長さ方向に通す。
export const timber = () => patch(new T.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 'timber', {}, {
  color: `
    float ring = noise3(vec3(vLocal.x * 46. + noise3(vLocal * vec3(9., 2.2, 9.)) * 5., vLocal.y * 1.7, vLocal.z * 30.));
    float pore = noise3(vec3(vLocal.x * 420., vLocal.y * 13., vLocal.z * 420.));
    vec3 grain = mix(vec3(.56, .33, .15), vec3(.72, .49, .27), ring) * (.82 + .25 * pore);
    float edge = 1. - abs(vLocalNormal.z);
    float ply = smoothstep(.0045, .0035, abs(abs(vLocal.z) - .014));
    grain = mix(grain, mix(vec3(.74, .55, .34), vec3(.10, .045, .022), ply), smoothstep(.55, .8, edge) * step(-.37, vLocal.y));
    float inlay = smoothstep(.0195, .0185, abs(vLocal.x)) * step(vLocal.y, -.30);
    grain = mix(grain, vec3(.045, .06, .11) * (.8 + .5 * pore), smoothstep(.026, .027, abs(vLocal.z)) * (1. - inlay) * step(vLocal.y, -.30));
    diffuseColor.rgb *= grain;`,
  rough: 'roughnessFactor *= .85 + .4 * pore;',
})

// 厚みの内側がスポンジ、外側がシート。面にはツブの凹凸がうっすら透ける。
export const rubber = (map, sponge) => patch(new T.MeshPhysicalMaterial({ map, roughness: 0.36, clearcoat: 0.25, clearcoatRoughness: 0.22 }), 'rubber', { sponge: { value: new T.Color(sponge) } }, {
  head: 'uniform vec3 sponge;',
  color: `
    float side = 1. - smoothstep(.4, .7, abs(vLocalNormal.z));
    diffuseColor.rgb = mix(diffuseColor.rgb, sponge * (.75 + .5 * noise3(vLocal * 260.)), side * step(abs(vLocal.z), .008));
    float dust = noise3(vLocal * 21.) * noise3(vLocal * 90.);`,
  rough: 'roughnessFactor += .30 * dust + side * .4;',
})
