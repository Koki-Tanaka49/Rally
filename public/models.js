import * as T from './three.module.js'

// art/robot.py が書き出した部品。先頭4バイトが目次の長さ、続けて目次、頂点の列。
const data = await fetch('/models.bin').then(response => {
  if (!response.ok) throw new Error('models.bin を読み込めません: ' + response.status)
  return response.arrayBuffer()
})
const [headSize] = new Uint32Array(data, 0, 1)
const index = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headSize)))
const shapes = {}
for (const [name, { lo, size, vertices, triangles, at }] of Object.entries(index)) {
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
  geometry.setAttribute('position', new T.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(read(Int8Array, vertices * 3), 3, true))
  geometry.setAttribute('tint', new T.BufferAttribute(read(Uint8Array, vertices * 4), 4, true))
  geometry.setAttribute('finish', new T.BufferAttribute(read(Uint8Array, vertices * 4), 4, true))
  geometry.setIndex(new T.BufferAttribute(read(vertices > 65535 ? Uint32Array : Uint16Array, triangles * 3), 1))
  shapes[name] = geometry
}
// 影と映り込みには、同じ部品の軽い形を使う。
for (const [name, geometry] of Object.entries(shapes)) geometry.userData.lite = shapes[name + '.lite']
export const shape = name => shapes[name]

const noise = `
float hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}`

function patch(material, key, uniforms, { vertexHead = '', vertex = '', head = '', color = '', rough = '', metal = '', glow = '', lights = '', end = '' }) {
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
