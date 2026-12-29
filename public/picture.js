import * as T from './three.module.js'

// 1コマを仕上げる描画の流れ。
//   鏡像（床と天板）→ 本番の画（広い明るさのまま）→ 光のにじみ → 階調・周辺減光・粒子
const quad = new T.Mesh(new T.PlaneGeometry(2, 2))
quad.frustumCulled = false
const sheet = new T.Scene()
sheet.add(quad)
const flat = new T.Camera()
const cover = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const pass = (uniforms, fragmentShader, options) => new T.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])),
  vertexShader: cover, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...options,
})

// 鏡像のカメラには見せない層。
const direct = 1
export const unreflected = (...meshes) => { for (const mesh of meshes) mesh.layers.set(direct) }

export function camera(renderer, scene) {
  // 浮動小数点へ描けない環境では8bitに切り替える。白飛びは早まるが、同じ流れで描ける。
  const type = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(name => renderer.extensions.has(name)) ? T.HalfFloatType : T.UnsignedByteType
  const half = options => new T.WebGLRenderTarget(1, 1, { type, ...options })
  const film = half({ samples: 4 })
  const glow = Array.from({ length: 6 }, () => half({ depthBuffer: false }))
  const shrink = pass({ map: null, texel: new T.Vector2(), first: 0 }, `
    varying vec2 at; uniform sampler2D map; uniform vec2 texel; uniform float first;
    vec3 tap(float x, float y) { vec3 c = min(texture2D(map, at + texel * vec2(x, y)).rgb, 24.);
      if (first < .5) return c;
      float peak = max(c.r, max(c.g, c.b)); return c * smoothstep(.95, 2.6, peak); }
    void main() {
      vec3 c = tap(0.,0.) * .125 + (tap(-1.,-1.) + tap(1.,-1.) + tap(-1.,1.) + tap(1.,1.)) * .125;
      c += (tap(-2.,0.) + tap(2.,0.) + tap(0.,-2.) + tap(0.,2.)) * .0625 + (tap(-2.,-2.) + tap(2.,-2.) + tap(-2.,2.) + tap(2.,2.)) * .03125;
      gl_FragColor = vec4(c, 1.);
    }`)
  const spread = pass({ map: null, texel: new T.Vector2(), gain: 1 }, `
    varying vec2 at; uniform sampler2D map; uniform vec2 texel; uniform float gain;
    vec3 tap(float x, float y) { return texture2D(map, at + texel * vec2(x, y)).rgb; }
    void main() {
      vec3 c = tap(0.,0.) * 4. + (tap(-1.,0.) + tap(1.,0.) + tap(0.,-1.) + tap(0.,1.)) * 2. + tap(-1.,-1.) + tap(1.,-1.) + tap(-1.,1.) + tap(1.,1.);
      gl_FragColor = vec4(c * gain / 16., 1.);
    }`, { blending: T.AdditiveBlending, transparent: true })
  const develop = pass({ map: null, bloom: null, toneMappingExposure: 1, time: 0, studio: 0, aspect: 1, texel: new T.Vector2() }, `
    varying vec2 at; uniform sampler2D map, bloom; uniform float time, studio, aspect; uniform vec2 texel;
    #define saturate(a) clamp(a, 0., 1.)
    #include <tonemapping_pars_fragment>
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() {
      vec3 color = texture2D(map, at).rgb + texture2D(bloom, at).rgb * .085 * (1. - studio);
      vec2 off = (at - .5) * vec2(min(aspect, 1.8), 1.);
      color *= mix(1. - .42 * smoothstep(.25, 1.05, length(off)), 1., studio);
      color = studio > .5 ? min(color, 1.) : ACESFilmicToneMapping(color);
      color = mix(color * 12.92, 1.055 * pow(max(color, 0.), vec3(1. / 2.4)) - .055, step(.0031308, color));
      // 暗部を少しだけ青へ、明部を暖色へ寄せる放送カメラの色。
      float luma = dot(color, vec3(.2126, .7152, .0722));
      color += (1. - studio) * mix(vec3(-.004, .001, .010), vec3(.008, .002, -.008), smoothstep(.1, .8, luma));
      color += (hash(gl_FragCoord.xy + fract(time) * 91.7) - .5) * mix(.022, .006, studio);
      gl_FragColor = vec4(color, 1.);
    }`)

  function run(material, target, clear) {
    quad.material = material
    const { autoClear } = renderer
    renderer.autoClear = clear
    renderer.setRenderTarget(target)
    renderer.render(sheet, flat)
    renderer.autoClear = autoClear
  }

  // 水平な面に映る像。three.js の Reflector と同じく、面より下を近クリップ面で切り落とす。
  const mirrors = []
  const view = new T.PerspectiveCamera()
  const plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4()
  function reflect(source, height, { target, matrix }) {
    view.position.copy(source.position)
    view.position.y = 2 * height - source.position.y
    const { x, y, z } = source.getWorldDirection(plane.normal)
    // 上下を反転した鏡像のカメラ。左右は投影行列で元に戻るので、面の裏表は変わらない。
    view.up.set(0, 1, 0)
    view.lookAt(view.position.x + x, view.position.y - y, view.position.z + z)
    view.projectionMatrix.copy(source.projectionMatrix)
    view.updateMatrixWorld()
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(view.projectionMatrix).multiply(view.matrixWorldInverse)
    plane.normal.set(0, 1, 0)
    plane.constant = -height - 0.002
    plane.applyMatrix4(view.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const e = view.projectionMatrix.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    renderer.setRenderTarget(target)
    renderer.render(scene, view)
  }

  /**
   * 照明を焼き込んだ平面。競技中の影と、荒れたつやでぼけた映り込みを重ねる。
   * photo を渡すと、撮影位置から描いた足元の画像を貼る。gloss が0なら鏡像を持たない。
   */
  function surface(width, depth, { light, paint, gloss, blur = 1, grit = 0, glare = 2.4, height = 0, photo }) {
    // 分割画面では視点ごとに鏡像を持つ。
    const images = [0, 1].map(() => ({
      target: half({ generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), matrix: new T.Matrix4(),
    }))
    const material = new T.ShaderMaterial({
      lights: true,
      defines: { ...photo && { PHOTO: '' }, ...photo?.fade && { FADE: '' }, ...photo?.wet && { WET: '' } },
      transparent: !!photo?.fade,
      depthWrite: !photo?.fade,
      uniforms: {
        ...T.UniformsUtils.clone(T.UniformsLib.lights),
        paint: { value: paint }, lit: { value: light }, mirror: { value: images[0].target.texture }, matrix: { value: images[0].matrix }, on: { value: 1 }, gain: { value: new T.Color(1, 1, 1) }, shade: { value: new T.Color(0.42, 0.42, 0.42) },
        leaves: { value: null }, slant: { value: new T.Vector2() }, stir: { value: 0 },
        photo: { value: photo?.map }, dark: { value: photo?.shade }, eye: { value: photo?.eye }, frame: { value: photo?.frame },
        look: { value: new T.Vector4(gloss, blur, grit, glare) }, area: { value: new T.Vector2(width, depth) },
      },
      vertexShader: `
        #include <common>
        #include <shadowmap_pars_vertex>
        varying vec2 at; varying vec3 spot;
        void main() {
          at = uv;
          #include <beginnormal_vertex>
          #include <defaultnormal_vertex>
          #include <begin_vertex>
          #include <project_vertex>
          #include <worldpos_vertex>
          #include <shadowmap_vertex>
          spot = (modelMatrix * vec4(position, 1.)).xyz;
        }`,
      fragmentShader: `
        #include <common>
        #include <packing>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        varying vec2 at; varying vec3 spot;
        uniform sampler2D paint, lit, mirror; uniform mat4 matrix; uniform vec4 look; uniform vec2 area; uniform float on; uniform vec3 gain, shade;
        uniform sampler2D photo, dark, leaves; uniform vec3 eye, frame; uniform vec2 slant; uniform float stir;
        float cell(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float field(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(cell(i), cell(i + vec2(1,0)), f.x), mix(cell(i + vec2(0,1)), cell(i + vec2(1,1)), f.x), f.y); }
        // 葉がそよぐと、木漏れ日の濃さがゆっくり変わる。
        float flicker(vec2 p) { return stir == 0. ? 1. : .72 + .28 * smoothstep(.25, .6, field(p * .9 + vec2(stir * .31, stir * .17))); }
        void main() {
          vec2 p = at * area;
          float away = length(fwidth(p));
          #ifdef PHOTO
            vec3 ray = spot - eye;
            vec2 seat = vec2(.5 - ray.x / ray.z / frame.x * .5, (-ray.y / ray.z - frame.y) / (frame.z - frame.y));
            vec3 base = texture2D(photo, seat).rgb;
            base *= base * base * 16.;
            // 日なたと日陰の比。もともと日陰の場所は、選手の影が重なっても暗くしない。
            vec3 bright = mix(pow(vec3(texture2D(dark, seat).r), shade), vec3(1.), getShadowMask() * flicker(spot.xz));
            float worn = field(p * .8);
          #else
            // 表面のシボ。画素より細かくなる距離では平均に寄せ、ちらつきを防ぐ。
            float grain = mix(field(p * 95.), .5, smoothstep(.004, .016, away));
            float worn = field(p * 1.9) * .6 + field(p * 7.) * .4;
            vec3 base = texture2D(paint, at).rgb * (1. + (grain - .5) * .22 * look.z);
            vec3 bright = pow(texture2D(lit, at).rgb, vec3(2.2)) * 4.;
            float sunny = getShadowMask();
            #ifdef LEAVES
              sunny *= texture2D(leaves, vec2(spot.x + slant.x, -spot.z - slant.y) / vec2(18.) + .5).r * flicker(spot.xz);
            #endif
            bright *= mix(shade, vec3(1.), sunny);
          #endif
          vec3 toEye = normalize(cameraPosition - spot);
          float fresnel = .022 + .978 * pow(1. - clamp(toEye.y, 0., 1.), 5.);
          vec4 q = matrix * vec4(spot, 1.);
          vec2 uv = q.xy / q.w;
          vec2 turn = (vec2(cell(gl_FragCoord.xy), cell(gl_FragCoord.yx + 7.)) - .5) * .8;
          float soft = look.y * (.9 + .2 * worn), film = 1.;
          #ifdef WET
            // 雨上がりの路面。低い所の水たまりは鏡のように、ほかは湿ってぼんやりと映る。
            float pool = smoothstep(.47, .60, field(p * .42 + 3.7) * .62 + field(p * 1.3) * .27 + field(p * 4.1) * .11);
            soft *= mix(1.35, .16, pool);
            film = mix(.62, 2.1, pool);
            base *= mix(vec3(1.), vec3(.62, .64, .68), pool);
          #endif
          vec2 span = vec2(.0045, .011) * soft;
          vec3 seen = vec3(0.);
          if (on > 0.) for (int i = 0; i < 8; i++) {
            float a = (float(i) + turn.x) * 2.39996, r = sqrt((float(i) + .5 + turn.y) / 8.);
            vec3 s = textureLod(mirror, uv + vec2(cos(a), sin(a)) * r * span, soft * .85 + .4).rgb;
            seen += min(s, look.w);
          }
          seen /= 8.;
          float shine = clamp(fresnel * look.x * 2.6 * film * (.88 + .24 * worn), 0., 1.) * on;
          float cover = 1.;
          #ifdef FADE
            // 地面の端は、奥の景色へ溶け込ませる。
            vec2 border = min(at, 1. - at) * area;
            cover = smoothstep(0., 2.6, border.x) * smoothstep(0., 3.5, at.y > .5 ? border.y : 9.);
          #endif
          gl_FragColor = vec4(base * bright * gain * (1. - shine) + seen * shine, cover);
        }`,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(width, depth), material)
    mesh.receiveShadow = true
    if (gloss) mirrors.push({ mesh, images, height, uniforms: material.uniforms })
    else material.uniforms.on.value = 0
    return mesh
  }

  /** 使い終えた面を捨て、鏡像を描くのもやめる。 */
  function discard(mesh) {
    const i = mirrors.findIndex(mirror => mirror.mesh === mesh)
    if (i >= 0) for (const { target } of mirrors.splice(i, 1)[0].images) target.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
  }

  // 重い端末では解像度と鏡像を段階的に落とす。戻すと画質が行き来するので下げたままにする。
  const levels = [{ pixels: 1.5, mirror: 0.35 }, { pixels: 1.25, mirror: 0.25 }, { pixels: 1, mirror: 0 }, { pixels: 0.75, mirror: 0 }]
  let level = 0, slow = 0, frames = 0, last = 0
  function pace(now) {
    const dt = now - last
    last = now
    if (dt <= 0 || dt > 250 || document.hidden) return
    // 毎秒50コマに届かないコマの割合で見る。読み込み中の一度きりの引っかかりには反応しない。
    if (dt > 20.5) slow++
    if (++frames < 60) return
    if (slow > frames / 4) level = Math.min(levels.length - 1, level + 1)
    slow = frames = 0
  }

  // 影だけを描くときのカメラ。どの面も画角に入らない向きへ置く。
  const away = new T.PerspectiveCamera(1, 1, 0.1, 0.2)
  away.position.y = 60
  away.lookAt(0, 90, 0)
  away.layers.enable(direct)
  away.updateMatrixWorld()
  const blank = new T.WebGLRenderTarget(1, 1)
  const swapped = []
  function lighten() {
    scene.traverseVisible(mesh => {
      const full = mesh.geometry
      if (!full?.userData.lite) return
      swapped.push(mesh, full)
      mesh.geometry = full.userData.lite
    })
  }
  function restore() {
    for (let i = 0; i < swapped.length; i += 2) swapped[i].geometry = swapped[i + 1]
    swapped.length = 0
  }

  const size = new T.Vector2()
  let bright = false, drawn, eye = 0, turn = 0
  /** width × height は CSS ピクセル。描画先のビューポートは呼び出し側が設定しておく。 */
  function shoot(source, width, height, now) {
    const { pixels, mirror } = levels[level]
    const ratio = Math.min(pixels, devicePixelRatio)
    size.set(Math.max(2, Math.ceil(width * ratio / 2) * 2), Math.max(2, Math.ceil(height * ratio / 2) * 2))
    film.setSize(size.x, size.y)
    lighten()
    source.layers.enable(direct)
    // 分割画面の2枚目は、同じ瞬間の影を使い回す。
    eye = now === drawn ? 1 : 0
    if (!eye) {
      drawn = now
      turn++
      renderer.shadowMap.needsUpdate = true
      renderer.setRenderTarget(blank)
      renderer.render(scene, away)
    }
    mirrors.forEach(({ mesh, images, height, uniforms }, i) => {
      let shown = mesh.visible
      mesh.traverseAncestors(parent => { shown &&= parent.visible })
      // 白い背景では映り込みがほとんど見えないので描かない。
      uniforms.on.value = shown && mirror && !bright ? 1 : 0
      if (!uniforms.on.value) return
      const image = images[eye]
      uniforms.mirror.value = image.target.texture
      uniforms.matrix.value = image.matrix
      const w = Math.ceil(size.x * mirror), h = Math.ceil(size.y * mirror)
      const resized = image.target.width !== w || image.target.height !== h
      // 鏡像は面ごとに1コマおきに描く。撮影時の行列で貼るので、カメラが動いても位置はずれない。
      if (!resized && (turn + i) % 2) return
      image.target.setSize(w, h)
      mesh.visible = false
      reflect(source, height, image)
      mesh.visible = true
    })
    restore()
    renderer.setRenderTarget(film)
    renderer.render(scene, source)

    let from = film
    let w = size.x, h = size.y
    if (!bright) glow.forEach((target, i) => {
      w = Math.max(2, w >> 1)
      h = Math.max(2, h >> 1)
      target.setSize(w, h)
      shrink.uniforms.map.value = from.texture
      shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height)
      shrink.uniforms.first.value = i ? 0 : 1
      run(shrink, target, true)
      from = target
    })
    for (let i = glow.length - 1; i > 0 && !bright; i--) {
      spread.uniforms.map.value = glow[i].texture
      spread.uniforms.texel.value.set(1 / glow[i].width, 1 / glow[i].height)
      run(spread, glow[i - 1], false)
    }
    const { uniforms } = develop
    uniforms.map.value = film.texture
    uniforms.bloom.value = glow[0].texture
    uniforms.time.value = now / 1000 % 60
    uniforms.studio.value = bright ? 1 : 0
    uniforms.toneMappingExposure.value = renderer.toneMappingExposure
    uniforms.aspect.value = width / height
    run(develop, null, true)
  }
  // メニューを見ている間にシェーダーを用意し、最初の1球で引っかからないようにする。
  function warm(source) {
    renderer.setRenderTarget(film)
    const ready = renderer.compileAsync(scene, source).catch(() => {})
    renderer.setRenderTarget(null)
    return ready
  }
  return {
    surface, discard, shoot, pace, warm,
    set studio(value) { bright = value },
  }
}
