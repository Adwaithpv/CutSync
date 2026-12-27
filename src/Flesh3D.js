import * as T from 'three'

const { sin, PI, hypot, max, min } = Math

/** Light travels a few millimetres under skin and comes back red. Wrapping
 * each colour by a different amount gives the warm edge of every shadow. */
export function fleshMaterial(options, { map, tint = false } = {}) {
  const mat = new T.MeshPhysicalMaterial({
    roughness: 0.55,
    metalness: 0,
    vertexColors: true,
    specularIntensity: 0.42,
    envMapIntensity: 0.75,
    ...options,
  })
  mat.onBeforeCompile = (shader) => {
    const physical = T.ShaderChunk.lights_physical_pars_fragment
      .replace(
        'vec3 irradiance = dotNL * directLight.color;',
        `vec3 wrap = vec3(.34, .13, .075);
         float facing = dot(geometryNormal, directLight.direction);
         vec3 soft = pow(clamp((vec3(facing) + wrap) / (1. + wrap), 0., 1.), vec3(1.25, 1.1, 1.05));
         vec3 irradiance = dotNL * directLight.color;
         vec3 bled = soft * directLight.color;`,
      )
      .replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert',
        'reflectedLight.directDiffuse += bled * BRDF_Lambert',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', physical)
      .replace(
        '#include <color_fragment>',
        tint
          ? `vec3 bias = vec3(.97, 1.17, 1.4) + 1.6 * (vColor.rgb - .5);
             diffuseColor.rgb *= bias * pow(vec3(vColor.a), vec3(.75, 1.15, 1.3));`
          : 'diffuseColor.rgb *= vec3(1.02, 1.13, 1.27) * pow(vColor.rgb, vec3(.72, 1., 1.1));',
      )
  }
  mat.customProgramCacheKey = () => 'flesh' + tint
  if (map) mat.map = map
  return mat
}

/** The painted scalp gives way to skin where the clippers have been. */
export function showFade(mat, { fade, origin, eye }) {
  const compile = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.fade = fade
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBind = position - vec3(${[origin[0], origin[1] + eye, origin[2]].map((x) => x.toFixed(5)).join(',')});`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nuniform vec4 fade;')
      .replace(
        '#include <roughnessmap_fragment>',
        `float scalp = smoothstep(.13, .03, diffuseColor.g) * smoothstep(.85, 1.02, atan(abs(vBind.x), vBind.z));
         float clipped = 1. - smoothstep(fade.x - .02, fade.y, vBind.y);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .135, .078), scalp * clipped * fade.z);
         // The painted end of the brow used to hide under the old hairstyle.
         float turn = atan(abs(vBind.x), vBind.z);
         float tail = smoothstep(.66, .72, turn) * smoothstep(1., .9, turn)
           * smoothstep(-.012, -.006, vBind.y) * smoothstep(.034, .028, vBind.y);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .19, .1), tail * smoothstep(.17, .09, diffuseColor.g));
         #include <roughnessmap_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => 'flesh fade'
}

/** Iris, sclera and wetness, painted once and shared by all four eyes. */
export function eyeMaterial() {
  const n = 512,
    data = new Uint8Array(n * n * 4)
  let seed = 9
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const fibres = Array.from({ length: 180 }, rand)
  const veins = Array.from({ length: 15 }, () => [rand() * 6.28, rand() * 9, 0.5 + rand()])
  const step = (a, b, x) => {
    x = min(1, max(0, (x - a) / (b - a)))
    return x * x * (3 - 2 * x)
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // The front hemisphere is projected flat, one unit to the rim.
      const u = (x / (n - 1)) * 2 - 1,
        v = 1 - (y / (n - 1)) * 2
      const r = hypot(u, v),
        a = Math.atan2(v, u)
      let red = 214 - 26 * r + 5 * rand(),
        green = 197 - 58 * r * r,
        blue = 181 - 66 * r * r
      for (const [at, k, w] of veins) {
        const d = Math.abs(sin((a - at) / 2 + 0.035 * sin(r * 14 + k))) * r
        const e = Math.exp(-((d / 0.006) ** 2)) * step(0.55, 0.95, r) * 0.3 * w
        green -= 75 * e
        blue -= 70 * e
      }
      const iris = 0.485
      const f = (a / (2 * PI) + 0.5) * 180,
        i = Math.floor(f)
      const line = fibres[i % 180] * (1 - (f - i)) + fibres[(i + 1) % 180] * (f - i)
      const q = r / iris
      const glow = 0.5 + 0.55 * step(0.95, 0.45, q) + 0.5 * (line - 0.5) + 0.22 * max(0, -v / iris)
      const dark = 1 - step(0.8, 1.0, q) * 0.8
      const pupil = step(0.36, 0.42, q)
      const inside = 1 - step(0.94, 1.04, q)
      const c = [44 * glow * dark, 20 * glow * dark, 8 * glow * dark].map((k) => 3 + k * pupil)
      const k = (y * n + x) * 4
      data[k] = red * (1 - inside) + c[0] * inside
      data[k + 1] = green * (1 - inside) + c[1] * inside
      data[k + 2] = blue * (1 - inside) + c[2] * inside
      data[k + 3] = 255
    }
  const map = new T.DataTexture(data, n, n)
  map.flipY = true
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  const mat = new T.MeshPhysicalMaterial({
    map,
    roughness: 0.32,
    clearcoat: 0.6,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.2,
  })
  // The upper lid shades the ball. The shade stays put while the eye turns.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSocket;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSocket = mat3(modelMatrix) * normal;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSocket;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 at = normalize(vSocket);
         float lid = 1.0 - smoothstep(-.05, .62, at.y + .12);
         diffuseColor.rgb *= mix(vec3(.2, .13, .11), vec3(1.), lid);`,
      )
  }
  return mat
}

export function makeEye(radius, material) {
  const g = new T.SphereGeometry(radius, 40, 32)
  g.rotateX(PI / 2)
  const pos = g.attributes.position,
    uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / radius,
      y = pos.getY(i) / radius,
      z = pos.getZ(i) / radius
    uv.setXY(i, z > 0 ? x / 2 + 0.5 : x > 0 ? 1 : 0, z > 0 ? y / 2 + 0.5 : 0.5)
    // A slight cornea catches the window ahead of the iris.
    const bulge = 1 + 0.035 * max(0, 1 - (hypot(x, y) / 0.5) ** 2) * (z > 0 ? 1 : 0)
    pos.setXYZ(i, x * radius * bulge, y * radius * bulge, z * radius * bulge)
  }
  g.computeVertexNormals()
  const eye = new T.Mesh(g, material)
  eye.name = 'Eye'
  return eye
}
