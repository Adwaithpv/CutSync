import * as T from 'three'
import { hairVolume, strandShader, bindLights } from '../Strands3D'
import { makeGroomer, measureHead, POINTS } from './groom'

const BROW = 0.66 // radians from the nose
const COLUMNS = 64 // strands per row of the texture

// Both ends of a haircut live in textures, so a snip only moves a uniform.
const vertexShader = `
  attribute vec3 fan, tip;
  attribute vec4 strand; // column, row, point, side
  attribute vec2 tint; // tone, kind
  uniform highp sampler2D before, after;
  uniform float progress, pixel, thick;
  uniform vec3 centre;
  varying vec3 vT, vP, vN;
  varying vec4 vF;
  varying float vKind;
  vec4 at(float k, float m) {
    ivec2 p = ivec2(int(strand.x) * ${POINTS} + int(k), int(strand.y));
    return mix(texelFetch(before, p, 0), texelFetch(after, p, 0), m);
  }
  void main() {
    // The scissors move round the head, lock by lock.
    float turn = fract(strand.x * .137 + strand.y * .618);
    float m = smoothstep(turn * .7, turn * .7 + .3, progress);
    vec4 here = at(strand.z, m);
    vec3 a = at(max(0., strand.z - 1.), m).xyz, b = at(min(${POINTS - 1}., strand.z + 1.), m).xyz;
    float along = strand.z / ${POINTS - 1}.;
    float len = distance(at(0., m).xyz, at(${POINTS - 1}., m).xyz);
    float loose = clamp(len / .022, .25, 1.);
    vec3 p = centre + here.xyz + (fan + tip * along) * min(1., along * 3. + .35) * loose;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    vec3 t = normalize(normalMatrix * (b - a + vec3(0., .000001, 0.)));
    vec3 across = normalize(cross(t, normalize(mv.xyz)));
    float kind = tint.y;
    float taper = kind > .25 ? 1. - .82 * pow(along, 1.4) : 1. - .72 * pow(along, 3.);
    float w = thick * mix(1., .62, step(.25, kind)) * taper;
    w = max(w, pixel * -mv.z * .46 * mix(1., taper, .7));
    // Clipped hair lets the skin show through, which is what makes a fade.
    w *= smoothstep(.0, .0012, len) * (kind > .25 ? 1. : mix(.42, 1., smoothstep(.003, .013, len)));
    mv.xyz += across * strand.w * w;
    vT = t;
    vP = mv.xyz;
    vN = normalize(normalMatrix * here.xyz);
    vF = vec4(strand.w, along, here.w, tint.x);
    vKind = kind;
    gl_Position = projectionMatrix * mv;
  }`

export function makeHair(points, face, { centre, eye, origin, color, sheen, copies, thick }) {
  const { points: n, unit, strands: styled } = points.userData
  const src = points.geometry.getAttribute('position'),
    info = points.geometry.getAttribute('color')
  const total = src.count / n,
    combed = Math.min(7000, styled)
  const rows = Math.ceil(total / COLUMNS)
  const original = new Float32Array(COLUMNS * n * rows * 4)
  const roots = new Float32Array(combed * 3)
  for (let i = 0; i < src.count; i++)
    original.set(
      [
        src.getX(i) * unit - centre[0],
        src.getY(i) * unit - centre[1],
        src.getZ(i) * unit - centre[2],
        info.getX(i),
      ],
      i * 4,
    )
  for (let i = 0; i < combed; i++) roots.set(original.subarray(i * n * 4, i * n * 4 + 3), i * 3)
  const groom = makeGroomer({
    roots,
    eye: eye - centre[1],
    radius: measureHead(face, face.count, origin, centre),
  })
  const plate = () => {
    const map = new T.DataTexture(original.slice(), COLUMNS * n, rows, T.RGBAFormat, T.FloatType)
    map.needsUpdate = true
    return map
  }
  const maps = [plate(), plate()]

  const count = combed * copies + total - combed
  const verts = count * n * 2
  const fan = new Float32Array(verts * 3),
    tip = new Float32Array(verts * 3),
    strand = new Int16Array(verts * 4),
    tint = new Float32Array(verts * 2),
    index = new Uint32Array(count * (n - 1) * 6)
  let seed = 71,
    v = 0,
    q = 0
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const off = (k) => [rand() - 0.5, rand() - 0.5, rand() - 0.5].map((x) => x * k)
  // A few brow hairs at the temple used to hide under the old hairstyle.
  const stray = (s) => {
    const tip = (s * n + n - 1) * 4
    return (
      s >= styled &&
      Math.abs(Math.atan2(original[tip], original[tip + 2])) > BROW &&
      original[tip + 1] + centre[1] - eye > 0
    )
  }
  for (let s = 0; s < total; s++) {
    if (stray(s)) continue
    for (let c = 0; c < (s < combed ? copies : 1); c++) {
      const a = c ? off(0.0034) : [0, 0, 0],
        b = c ? off(rand() < 0.055 ? 0.013 : 0.005) : [0, 0, 0],
        tone = 0.88 + 0.24 * rand()
      for (let j = 0; j < n; j++) {
        const i = s * n + j
        for (const side of [-1, 1]) {
          fan.set(a, v * 3)
          tip.set(b, v * 3)
          strand.set([s % COLUMNS, Math.floor(s / COLUMNS), j, side], v * 4)
          tint.set([info.getY(i) * 2 * tone, info.getZ(i)], v * 2)
          v++
        }
        if (j < n - 1) {
          const p = v - 2
          index.set([p, p + 1, p + 2, p + 2, p + 1, p + 3], q)
          q += 6
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(fan, 3))
  g.setAttribute('fan', g.getAttribute('position'))
  g.setAttribute('tip', new T.BufferAttribute(tip, 3))
  g.setAttribute('strand', new T.BufferAttribute(strand, 4))
  g.setAttribute('tint', new T.BufferAttribute(tint, 2))
  g.setIndex(new T.BufferAttribute(index.subarray(0, q), 1))
  const { uniforms, fragmentShader } = strandShader({ centre, color, sheen, thick })
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    uniforms: {
      ...uniforms,
      before: { value: maps[0] },
      after: { value: maps[1] },
      progress: { value: 1 },
    },
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Hair strands'
  mesh.frustumCulled = false
  mesh.onBeforeRender = bindLights(material)

  // Where the clippers went, for the skin underneath.
  const fade = { value: new T.Vector4(-0.08, -0.05, 0, 0) },
    fades = [fade.value.clone(), fade.value.clone()]
  const shadow = new T.Group()
  let from = 0
  let key = ''
  function castShadow(data) {
    shadow.children[0]?.geometry.dispose()
    const old = shadow.children[0]
    shadow.clear()
    const volume = hairVolume(data, combed * n, centre)
    if (old) {
      volume.material.dispose()
      volume.material = old.material
    }
    shadow.add(volume)
  }
  // The soft edge of the hairline goes with the sides.
  function clean(data, height) {
    for (let s = combed; s < styled; s++) {
      const at = s * n * 4
      if (data[at + 1] + centre[1] - eye > height || Math.abs(Math.atan2(data[at], data[at + 2])) < 0.9)
        continue
      for (let k = 1; k < n; k++) data.copyWithin(at + k * 4, at, at + 4)
    }
  }
  return {
    mesh,
    shadow,
    fade,
    /** Start a change of haircut. Returns false when nothing changes. */
    aim(look) {
      const next = JSON.stringify(look)
      if (next === key) return false
      key = next
      // Continue from what is on the head now, even halfway through a cut.
      const a = maps[from].image.data,
        b = maps[1 - from].image.data,
        m = material.uniforms.progress.value
      if (m > 0.5) from = 1 - from
      else if (m > 0) for (let i = 0; i < a.length; i++) a[i] += (b[i] - a[i]) * m
      maps[1 - from].image.data.set(original)
      groom(look, maps[1 - from].image.data)
      if (look.fade[0] > -0.05) clean(maps[1 - from].image.data, look.fade[1])
      maps[0].needsUpdate = maps[1].needsUpdate = true
      material.uniforms.before.value = maps[from]
      material.uniforms.after.value = maps[1 - from]
      material.uniforms.progress.value = 0
      const close = look.fade[0] > -0.05
      fades[0].copy(fade.value)
      fades[1].set(...look.fade, close ? (look.guard < 0.002 ? 0.94 : 0.62) : 0, 0)
      castShadow(maps[1 - from].image.data)
      return true
    },
    progress(value) {
      material.uniforms.progress.value = value
      fade.value.lerpVectors(fades[0], fades[1], value)
    },
    dispose() {
      maps.forEach((m) => m.dispose())
    },
  }
}
