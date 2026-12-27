import * as T from 'three'

// Every hair is a camera-facing ribbon that follows a guide from the groom.
// Lighting uses the direction of the fibre instead of a surface normal: one
// sharp highlight, one deeper coloured one, and a glow where light passes
// through the thin outer layer. Roots are darkened by their depth.
const vertexShader = `
  attribute vec3 along;
  attribute vec4 fibre; // side, position along the strand, shade, tone
  attribute float kind;
  uniform vec3 centre;
  uniform float pixel, thick;
  varying vec3 vT, vP, vN;
  varying vec4 vF;
  varying float vKind;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vec3 t = normalize(normalMatrix * along);
    vec3 across = normalize(cross(t, normalize(mv.xyz)));
    float taper = kind > .25 ? 1. - .82 * pow(fibre.y, 1.4) : 1. - .72 * pow(fibre.y, 3.);
    float w = thick * mix(1., .62, step(.25, kind)) * taper;
    w = max(w, pixel * -mv.z * .46 * mix(1., taper, .7));
    mv.xyz += across * fibre.x * w;
    vT = t;
    vP = mv.xyz;
    vN = normalize(normalMatrix * (position - centre));
    vF = fibre;
    vKind = kind;
    gl_Position = projectionMatrix * mv;
  }`
const fragmentShader = `
  uniform vec3 base, sheen, keyDir, keyColor, rimDir, rimColor, fillDir, fillColor, sky, ground;
  varying vec3 vT, vP, vN;
  varying vec4 vF;
  varying float vKind;
  vec3 fibreLight(vec3 T, vec3 V, vec3 N, vec3 L, vec3 color, vec3 tint, float back) {
    float tl = dot(T, L);
    float body = smoothstep(-.35, .85, dot(N, L));
    float diff = sqrt(max(0., 1. - tl * tl)) * body;
    vec3 H = normalize(L + V);
    float th1 = dot(normalize(T + N * .09), H), th2 = dot(normalize(T - N * .12), H);
    float s1 = pow(sqrt(max(0., 1. - th1 * th1)), 130.);
    float s2 = pow(sqrt(max(0., 1. - th2 * th2)), 22.);
    float through = pow(max(0., dot(-V, L)), 5.) * back;
    return color * (tint * diff * 1.05 + body * (vec3(.02, .0165, .013) * s1 + sheen * s2 * .07) + sheen * through * .3);
  }
  void main() {
    vec3 T = normalize(vT), V = normalize(-vP), N = normalize(vN);
    float depth = vF.z;
    float tone = vF.w;
    vec3 tint = base * tone;
    tint = mix(tint, sheen * tone, .07 * smoothstep(.55, 1., vF.y) * depth);
    float open = mix(.13, 1., depth * depth);
    vec3 light = mix(ground, sky, N.y * .5 + .5) * tint * 1.25;
    light += fibreLight(T, V, N, keyDir, keyColor, tint, .5 * depth);
    light += fibreLight(T, V, N, rimDir, rimColor, tint, depth);
    light += fibreLight(T, V, N, fillDir, fillColor, tint, 0.);
    gl_FragColor = vec4(light * open, 1.);
    #include <colorspace_fragment>
  }`

/** Colour of the fibres, shared by both heads of hair. */
export const strandShader = ({ centre, color, sheen, thick }) => ({
  fragmentShader,
  uniforms: {
    centre: { value: new T.Vector3(...centre) },
    base: { value: new T.Color(color) },
    sheen: { value: new T.Color(sheen) },
    pixel: { value: 0.0005 },
    thick: { value: thick },
    keyDir: { value: new T.Vector3() },
    keyColor: { value: new T.Color() },
    rimDir: { value: new T.Vector3() },
    rimColor: { value: new T.Color() },
    fillDir: { value: new T.Vector3() },
    fillColor: { value: new T.Color() },
    sky: { value: new T.Color() },
    ground: { value: new T.Color() },
  },
})

/** Lights are shared with the room, in the space of the camera. */
export function bindLights(material) {
  const at = new T.Vector3()
  return (renderer, scene, camera) => {
    const u = material.uniforms,
      lights = scene.userData.lights
    if (!lights) return
    for (const k of ['key', 'rim', 'fill']) {
      const l = lights[k]
      u[k + 'Dir'].value
        .copy(l.position)
        .sub(at.copy(l.target.position))
        .transformDirection(camera.matrixWorldInverse)
      u[k + 'Color'].value.copy(l.color).multiplyScalar(l.intensity)
    }
    u.sky.value.copy(lights.sky.color).multiplyScalar(lights.sky.intensity)
    u.ground.value.copy(lights.sky.groundColor).multiplyScalar(lights.sky.intensity)
    const h = renderer.getRenderTarget()?.height || renderer.domElement.height
    u.pixel.value = (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / h
    material.uniformsNeedUpdate = true
  }
}

export function makeStrands(
  points,
  { centre, color, sheen, copies = 3, thick = 0.00021, spread = 0.0016 },
) {
  const { points: n, unit, strands: styled } = points.userData
  const src = points.geometry.getAttribute('position')
  const info = points.geometry.getAttribute('color')
  const total = src.count / n
  const count = styled * copies + (total - styled)
  const position = new Float32Array(count * n * 6),
    along = new Int8Array(count * n * 8),
    fibre = new Float32Array(count * n * 8),
    kind = new Uint8Array(count * n * 2),
    index = new Uint32Array(count * (n - 1) * 6)
  let seed = 71
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const row = new Float32Array(n * 3)
  let p = 0,
    q = 0,
    out = 0
  for (let s = 0; s < total; s++) {
    const repeat = s < styled ? copies : 1
    for (let c = 0; c < repeat; c++) {
      // Fine strands ride beside their guide and fan out towards the tip.
      const a = [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((k) => k * 2 * spread * (c ? 1 : 0))
      const b = [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((k) => k * 3 * spread * (c ? 1 : 0))
      const stray = c === 1 && rand() < 0.055 ? 2.6 : 1
      const tone = 0.78 + 0.44 * rand()
      for (let j = 0; j < n; j++) {
        const i = s * n + j,
          t = j / (n - 1)
        row[j * 3] = src.getX(i) * unit + (a[0] + b[0] * t * stray) * Math.min(1, t * 3 + 0.35)
        row[j * 3 + 1] = src.getY(i) * unit + (a[1] + b[1] * t * stray) * Math.min(1, t * 3 + 0.35)
        row[j * 3 + 2] = src.getZ(i) * unit + (a[2] + b[2] * t * stray) * Math.min(1, t * 3 + 0.35)
      }
      for (let j = 0; j < n; j++) {
        const i = s * n + j
        const lo = Math.max(0, j - 1) * 3,
          hi = Math.min(n - 1, j + 1) * 3
        const d = [row[hi] - row[lo], row[hi + 1] - row[lo + 1], row[hi + 2] - row[lo + 2]]
        const l = 127 / (Math.hypot(...d) || 1)
        for (const side of [-1, 1]) {
          position.set([row[j * 3], row[j * 3 + 1], row[j * 3 + 2]], out * 3)
          along.set([d[0] * l, d[1] * l, d[2] * l, 0], out * 4)
          fibre.set([side, j / (n - 1), info.getX(i), info.getY(i) * 2 * tone], out * 4)
          kind[out++] = info.getZ(i) * 255
        }
        if (j < n - 1) {
          index.set([p, p + 1, p + 2, p + 2, p + 1, p + 3], q)
          q += 6
        }
        p += 2
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('along', new T.BufferAttribute(along, 4, true))
  g.setAttribute('fibre', new T.BufferAttribute(fibre, 4))
  g.setAttribute('kind', new T.BufferAttribute(kind, 1, true))
  g.setIndex(new T.BufferAttribute(index, 1))
  const material = new T.ShaderMaterial({
    vertexShader,
    side: T.DoubleSide,
    ...strandShader({ centre, color, sheen, thick }),
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Hair strands'
  mesh.frustumCulled = false
  mesh.onBeforeRender = bindLights(material)
  return mesh
}

/** `data` holds xyz and shade of each point, relative to the centre.
 * A smooth volume just inside the hair. It throws the soft shadow of the
 * hairstyle on the face and hides the scalp between strands. */
export function hairVolume(data, count, centre, inset = 0.72) {
  const w = 40,
    h = 24
  const r = new Float32Array(w * h)
  const v = new T.Vector3(),
    c = new T.Vector3(...centre)
  const bins = Array.from({ length: w * h }, () => [])
  for (let i = 0; i < count; i++) {
    v.fromArray(data, i * 4)
    const l = v.length()
    const a = Math.floor(((Math.atan2(v.x, v.z) / Math.PI) * 0.5 + 0.5) * w) % w
    const b = Math.min(h - 1, Math.floor((Math.asin(v.y / l) / Math.PI + 0.5) * h))
    bins[b * w + a].push(l)
  }
  bins.forEach((b, i) => {
    if (b.length < 12) return
    b.sort((x, y) => x - y)
    r[i] = b[Math.floor(b.length * inset)]
  })
  const pos = [],
    idx = []
  for (let b = 0; b < h; b++)
    for (let a = 0; a < w; a++) {
      const k = b * w + a,
        l = r[k] || 0.05
      const lon = ((a + 0.5) / w - 0.5) * 2 * Math.PI,
        lat = ((b + 0.5) / h - 0.5) * Math.PI
      pos.push(
        c.x + l * Math.cos(lat) * Math.sin(lon),
        c.y + l * Math.sin(lat),
        c.z + l * Math.cos(lat) * Math.cos(lon),
      )
      const right = b * w + ((a + 1) % w)
      if (b < h - 1 && r[k] && r[right] && r[k + w] && r[right + w])
        idx.push(k, right, right + w, k, right + w, k + w)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide }),
  )
  mesh.castShadow = true
  mesh.name = 'Hair shadow'
  return mesh
}
