import * as T from 'three'

const { sin, cos, PI } = Math
const tau = 2 * PI

/** Seamless swatches. One repeat covers 18 cm of cloth. */
export function swatch(kind, n = 512) {
  let seed = { cotton: 11, denim: 23, terry: 37, silk: 41, wool: 53, linen: 67, skin: 79 }[kind]
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5
  const warp = Float32Array.from({ length: n }, rand),
    weft = Float32Array.from({ length: n }, rand)
  const lattice = Float32Array.from({ length: 4096 }, rand)
  function noise(x, y, cells) {
    const u = (x / n) * cells,
      v = (y / n) * cells,
      i = Math.floor(u),
      j = Math.floor(v)
    const f = (u - i) ** 2 * (3 - 2 * (u - i)),
      g = (v - j) ** 2 * (3 - 2 * (v - j))
    const at = (a, b) => lattice[(((a % cells) + (b % cells) * 67 + cells * 131) * 7) & 4095]
    return (
      (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) +
      (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
    )
  }
  const color = new Uint8Array(n * n * 4),
    relief = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4
      const over = (x + y) % 4 < 2
      const cloud = noise(x, y, 8) + 0.6 * noise(x, y, 16) + 0.4 * noise(x, y, 32)
      const fuzz = rand()
      let c = 232,
        h = 128
      if (kind === 'cotton' || kind === 'linen') {
        const thread = 26 * (over ? warp[x] : weft[y])
        c = 240 + 0.7 * thread + 10 * fuzz + 6 * cloud
        h =
          128 +
          44 * sin((tau * x) / 4) * cos((tau * y) / 4) +
          40 * (over ? warp[x] : weft[y]) +
          30 * fuzz
      } else if (kind === 'denim') {
        // Right-hand twill with a pale weft and slubby yarn.
        const twill = sin((tau * (x + y)) / 8)
        c = 150 + 34 * twill + 22 * warp[x] + 14 * weft[y] + 58 * fuzz + 46 * cloud
        h = 128 + 60 * twill + 38 * warp[x] + 34 * fuzz
      } else if (kind === 'terry') {
        const loop =
          sin((tau * x) / 8 + 2.4 * noise(x, y, 64)) * sin((tau * y) / 8 + 2.4 * noise(y, x, 64))
        c = 222 + 24 * loop + 34 * fuzz + 10 * cloud
        h = 128 + 80 * loop + 60 * fuzz
      } else if (kind === 'silk') {
        c = 226 + 9 * sin((tau * (x + 2 * y)) / 8) + 10 * warp[x]
        h = 128 + 24 * sin((tau * (x + 2 * y)) / 8)
      } else if (kind === 'wool') {
        c = 205 + 50 * fuzz + 26 * sin((tau * (x - y)) / 8)
        h = 128 + 60 * fuzz
      } else {
        // Skin: a fine lattice of creases with pores where they cross.
        const u = sin((tau * (x * 2 + y)) / 16 + 3 * noise(x, y, 32)),
          v = sin((tau * (x - y * 2)) / 16 + 3 * noise(y, x, 32))
        const crease = Math.max(Math.abs(u), Math.abs(v)) ** 8
        c = 236 + 38 * cloud + 9 * fuzz - 8 * crease
        h = 150 - 54 * crease + 20 * fuzz + 26 * cloud
      }
      for (let q = 0; q < 3; q++) {
        color[k + q] = Math.min(255, Math.max(0, c))
        relief[k + q] = Math.min(255, Math.max(0, h))
      }
      color[k + 3] = relief[k + 3] = 255
    }
  if (kind === 'skin')
    // Short curved hairs are finer than a pixel, so they live in the map.
    for (let i = 0; i < 420; i++) {
      let x = (rand() + 0.5) * n,
        y = (rand() + 0.5) * n,
        a = 0.35 + rand() * 0.9
      for (let j = 0; j < 26; j++) {
        x += cos(a)
        y += sin(a)
        a += 0.02
        const k = ((((y | 0) + n) % n) * n + (((x | 0) + n) % n)) * 4
        for (let q = 0; q < 3; q++) color[k + q] *= 0.86 + 0.005 * j
      }
    }
  return [color, relief].map((data, i) => {
    const map = new T.DataTexture(data, n, n)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.setScalar(1 / 0.18)
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = i ? 1 : 4
    if (!i) map.colorSpace = T.SRGBColorSpace
    map.needsUpdate = true
    return map
  })
}

// A thread is finer than a pixel at this distance. Only twill and terry are
// coarse enough to catch the light.
const looks = {
  cotton: { color: 0xfff4e0, roughness: 0.92 },
  linen: { color: 0xffeedb, roughness: 0.94 },
  denim: { color: 0x4b6a69, roughness: 0.84, bumpScale: 0.55 },
  terry: { color: 0xfff6e6, roughness: 1, bumpScale: 0.8 },
  silk: { color: 0xb3261a, roughness: 0.42 },
  wool: { color: 0x2c2926, roughness: 0.95 },
}

// Vertex colours carry the baked contact shadow in red. Denim keeps its wear
// in green, and the towel its distance along the weave.
const finish = {
  denim: `float worn = vColor.g * (.55 + .9 * sampledDiffuseColor.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.47, .5, .43) * sampledDiffuseColor.rgb * 1.4, min(.8, worn * .75));
    diffuseColor.rgb *= vColor.r;`,
  terry: `float edge = min(vColor.g, 1. - vColor.g);
    float band = smoothstep(.036,.04,edge)*(1.-smoothstep(.058,.062,edge)) + smoothstep(.068,.071,edge)*(1.-smoothstep(.078,.081,edge)) + smoothstep(.087,.09,edge)*(1.-smoothstep(.097,.1,edge));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.035,.022) * sampledDiffuseColor.rgb, band);
    diffuseColor.rgb *= pow(vec3(vColor.r), vec3(1., 1.06, 1.12));`,
  // Pinstripes 21 mm apart. Far away they fade instead of breaking up.
  linen: `float s = vMapUv.x * .18 / .021, w = fwidth(s);
    float stripe = (1. - smoothstep(.018, .018 + max(w, .01), abs(fract(s) - .5))) * min(1., .05 / w);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.42, .38, .36), stripe * .8);
    diffuseColor.rgb *= shade(vColor.r);`,
  default: 'diffuseColor.rgb *= shade(vColor.r);',
}

export function fabric(kind, extra = {}) {
  const [map, relief] = swatch(kind)
  const bumpMap = looks[kind].bumpScale ? relief : null
  const mat = new T.MeshStandardMaterial({
    ...looks[kind],
    map,
    bumpMap,
    vertexColors: true,
    side: T.DoubleSide,
    envMapIntensity: 0.7,
    ...extra,
  })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         // Folds of pale cloth light each other, warmly.
         vec3 shade(float open) { return pow(vec3(mix(.22, 1., open)), vec3(.9, 1.06, 1.22)); }`,
      )
      .replace('#include <color_fragment>', finish[kind] || finish.default)
  }
  mat.customProgramCacheKey = () => 'cloth-' + kind
  return mat
}
