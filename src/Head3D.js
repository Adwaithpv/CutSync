import * as T from 'three'
import scans from './features3d.json'

// Each atlas half has 468 measured face landmarks with depth, in camera
// units. The skull, pinnae and coiffure are built around the facial oval.
const rim = [
  127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365,
  379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234,
]
const outlines = [
  [
    [207, 413],
    [170, 363],
    [159, 309],
    [161, 233],
    [185, 163],
    [242, 98],
    [345, 52],
    [455, 21],
    [550, 30],
    [624, 66],
    [706, 141],
    [729, 216],
    [735, 276],
    [719, 365],
    [701, 420],
  ],
  [
    [192, 461],
    [149, 405],
    [119, 344],
    [129, 248],
    [161, 180],
    [221, 116],
    [289, 51],
    [427, 34],
    [544, 49],
    [624, 99],
    [688, 164],
    [733, 222],
    [743, 307],
    [716, 406],
    [676, 456],
  ],
]
const { sin, cos, PI } = Math
const mix = (a, b, t) => a * (1 - t) + b * t
const v = (...args) => new T.Vector3(...args)
export function makeHead(index, atlas) {
  const [points, triangles] = scans[index]
  const actor = new T.Group()
  const cx = index ? 435 : 458,
    cy = index ? 405 : 418
  const unit = index ? 0.000409 : 0.000402
  const scaleZ = index ? 192 : 177
  const xyz = points.map(([x, y, z]) => v(x, y, z + scaleZ))
  const positions = [],
    uv = [],
    indices = [],
    colors = []
  const faceMat = new T.MeshStandardMaterial({
    map: atlas,
    roughness: 0.81,
    metalness: 0,
    vertexColors: true,
    side: T.DoubleSide,
    envMapIntensity: 0.19,
    color: 0xebe7e1,
    emissiveMap: atlas,
    emissive: 0xffffff,
    emissiveIntensity: 0.165,
  })
  // The glossy cornea catches the window separately from the surrounding
  // skin. Steer the gaze inside the eye opening without moving the lashes.
  const gaze = new T.Vector2()
  faceMat.customProgramCacheKey = () => 'skin-' + index
  faceMat.onBeforeCompile = (shader) => {
    shader.uniforms.gaze = { value: gaze }
    const centers = index ? ['1230.,394.', '1410.,390.'] : ['398.,410.', '578.,411.']
    shader.fragmentShader =
      'uniform vec2 gaze;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 pos = vec2(vMapUv.x,1.-vMapUv.y)*vec2(1774.,887.);
        vec2 pupil = pos - (pos.x < ${index ? '1320.' : '490.'}
          ? vec2(${centers[0]}) : vec2(${centers[1]}));
        float cornea = 1.-smoothstep(.56,1.,length(pupil/vec2(25.,11.)));
        vec2 focusUv = vMapUv - gaze * cornea/vec2(1774.,-887.);
        diffuseColor *= texture2D(map,focusUv);
        diffuseColor.rgb *= 1.+.25*cornea;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float roughnessFactor = mix(roughness, .28, cornea);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        totalEmissiveRadiance *= texture2D(emissiveMap,focusUv).rgb;
        vec2 glint = (pupil-gaze+vec2(3.,4.))/vec2(2.4,1.5);
        totalEmissiveRadiance += vec3(.42,.39,.34)*exp(-dot(glint,glint));
      `,
        )
  }
  function add(pt, tx = pt.x, ty = pt.y, tint = 1) {
    positions.push((pt.x - cx) * unit, (cy - pt.y) * unit, pt.z * unit)
    uv.push((tx + index * 887) / 1774, 1 - ty / 887)
    colors.push(tint, tint, tint)
    return positions.length / 3 - 1
  }
  for (const pt of xyz) add(pt)
  indices.push(...triangles)
  function bridge(a, b, wrap = false, reverse = false) {
    for (let i = 0; i < a.length - (wrap ? 0 : 1); i++) {
      const j = (i + 1) % a.length
      if (reverse) indices.push(a[i], b[i], a[j], a[j], b[i], b[j])
      else indices.push(a[i], a[j], b[i], a[j], b[j], b[i])
    }
  }
  // Coiffure. Loft from the temples around the forehead to the crown,
  // easing forward at the roots and turning over the top to the occiput.
  const outer = outlines[index].map(([x, y], i) => v(x, y, -20 + 8 * sin(i)))
  const along = new T.CatmullRomCurve3(outer)
  const hairline = new T.CatmullRomCurve3(rim.slice(0, 15).map((i) => xyz[i]))
  const divisions = 112
  let prev = []
  const nRows = 32
  for (let j = 0; j <= nRows; j++) {
    let row = [],
      t = j / nRows,
      q = sin((PI * t) / 2)
    for (let i = 0; i <= divisions; i++) {
      const u = i / divisions
      const p = hairline.getPoint(u),
        out = along.getPoint(u)
      const a = p.clone().lerp(out, q)
      const relief = sin(u * PI)
      const lift = T.MathUtils.smoothstep(t, 0.08, 0.35)
      a.z = mix(p.z, out.z, 1 - cos(t * PI * 0.5)) + (19 + 28 * relief) * sin(t * PI) * lift
      const curl =
        (sin(41 * u + 9 * q) + 0.7 * sin(96 * u - 6 * q) + 0.4 * sin(147 * u + 11 * q)) *
        (index ? 5.5 : 3.6) *
        q *
        q
      const tex = a.clone().lerp(p, 0.027 * q * q * q)
      a.y -= curl * relief
      a.x -= curl * cos(PI * u)
      a.z += curl + q * (sin(54 * u + 7 * t) * 3 + cos(115 * u - t * 17) * 2)
      const id = add(a, tex.x, tex.y, 1 - 0.16 * t)
      row.push(id)
      if (j === 0 && i > 0) {
        const slot = Math.floor((i - 1) / 8)
        indices.push(rim[slot], id - 1, id)
        if (i % 8 === 0) indices.push(rim[slot], id, rim[slot + 1])
      }
    }
    if (j) bridge(prev, row)
    prev = row
  }
  // Back layers share the silhouette with the hair mass. The rear-facing
  // scalp is darkened toward the nape, away from the key light.
  for (let j = 1; j <= 23; j++) {
    const row = [],
      t = j / 23,
      r = cos((PI / 2) * t)
    for (let i = 0; i <= divisions; i++) {
      const u = i / divisions,
        p = along.getPoint(u)
      const a = v(mix(cx, p.x, r), mix(cy + 32, p.y, r), p.z - 292 * sin((PI / 2) * t))
      const tex = hairline.getPoint(u).lerp(p, 0.93 - 0.29 * t)
      row.push(add(a, tex.x, tex.y, 0.8 - 0.48 * t))
    }
    bridge(prev, row)
    prev = row
  }
  // Jaw and chin taper to the neck, cheeks sweep behind the ears.
  let edge = [...rim.slice(14), rim[0]]
  const rear = edge.map((k) => xyz[k])
  for (let step = 1; step <= 24; step++) {
    const row = [],
      t = step / 24
    for (let i = 0; i < rear.length; i++) {
      const s = rear[i]
      const jaw = T.MathUtils.smoothstep(s.y, 535, 715)
      const x = mix(s.x, cx, t * t + jaw * 0.1 * sin(PI * t)),
        y = mix(s.y, cy + 75, t * t) - jaw * 29 * sin(PI * t)
      const z = mix(s.z, -235, sin(t * PI * 0.5))
      const contact = 1 - 0.44 * jaw * T.MathUtils.smoothstep(t, 0, 0.23)
      row.push(
        add(v(x, y, z), mix(s.x, cx, 0.045 * t), s.y + t * (32 * jaw - 8), (1 - 0.62 * t) * contact),
      )
    }
    bridge(edge, row)
    edge = row
  }
  // Shorter temple curls recede behind each ear. The hair mass needs to
  // continue down to the nape when the viewer looks across the cheek.
  for (const dir of [-1, 1]) {
    let prev = []
    for (let j = 0; j <= 25; j++) {
      const t = j / 25,
        row = []
      const taper = 1 - T.MathUtils.smoothstep(t, 0.51, 1)
      for (let i = 0; i <= 30; i++) {
        const a = i / 30,
          w = sin(31 * a + 8 * t) + 0.42 * sin(66 * a - 13 * t)
        const depth = sin(a * PI)
        const width = 171 + (64 * depth + 15 * w * depth) * taper - 46 * a - 25 * t
        const y = cy - 86 + t * (250 + 40 * a + 7 * w)
        const z = -24 - 217 * a + 17 * cos(a * PI * 4 + t * 3) * taper
        row.push(
          add(
            v(cx + dir * width, y, z),
            cx + dir * (229 + a * 32 + 5 * w),
            185 + t * 137,
            0.55 - 0.31 * t,
          ),
        )
      }
      if (j) bridge(prev, row, false, dir === 1)
      prev = row
    }
  }
  // Pinnae and lobes, rounded behind the front edge of the tragus.
  for (const dir of [-1, 1]) {
    const [ex, ey, rx, ry] = index
      ? dir === 1
        ? [651, 493, 28, 58]
        : [224, 495, 29, 60]
      : dir === 1
        ? [667, 465, 24, 72]
        : [244, 467, 28, 73]
    let prev = []
    for (let j = 0; j <= 17; j++) {
      const row = [],
        a = (PI * j) / 17
      for (let i = 0; i < 32; i++) {
        const b = (2 * PI * i) / 32
        const x = sin(a) * cos(b),
          y = sin(a) * sin(b)
        const tx = ex + x * rx - dir * 0.15 * rx * y,
          ty = ey + y * ry
        const helix = Math.exp(-(((sin(a) - 0.78) / 0.14) ** 2))
        const concha = Math.exp(-((x + dir * 0.14) ** 2 * 4 + y * y * 5))
        const lobe = T.MathUtils.smoothstep(y, 0.46, 1)
        const relief = (helix * 8 - 12 * concha + 7 * lobe) * Math.max(0, cos(a))
        const p = v(tx - dir * (4 + 5 * lobe), ty, cos(a) * 35 - 16 - x * dir * 8 + relief)
        row.push(add(p, tx, ty, 0.98 - 0.16 * concha))
      }
      if (j) bridge(prev, row, true)
      prev = row
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Blend the lighting normals across the forehead seam. The cap and
  // scanned surface have different vertex spacing at their shared edge.
  const normal = geometry.getAttribute('normal')
  const normals = new T.CatmullRomCurve3(rim.slice(0, 15).map((i) => v().fromBufferAttribute(normal, i)))
  for (let j = 0; j < 7; j++)
    for (let i = 0; i <= divisions; i++) {
      const k = xyz.length + j * (divisions + 1) + i
      const n = v()
        .fromBufferAttribute(normal, k)
        .lerp(normals.getPoint(i / divisions), 1 - j / 7)
        .normalize()
      normal.setXYZ(k, n.x, n.y, n.z)
    }
  // A small asymmetric smile relaxes into the cheeks between cuts.
  const smile = new Float32Array(positions)
  const brow = new Float32Array(positions)
  for (let i = 0; i < xyz.length; i++) {
    const { x, y } = xyz[i]
    const d = (x - cx) / 110
    const relax = Math.exp(-((d * d - 0.55) ** 2) - ((y - (index ? 550 : 578)) / 43) ** 2)
    smile[i * 3 + 1] -= relax * 0.004
    smile[i * 3] -= d * relax * 0.0025
    const arch = Math.exp(-(((Math.abs(x - cx) - 86) / 51) ** 2) - ((y - (index ? 344 : 363)) / 24) ** 2)
    brow[i * 3 + 1] += arch * (x > cx ? 0.0022 : 0.0035)
    brow[i * 3 + 2] += arch * 0.0006
  }
  geometry.morphAttributes.position = [
    new T.Float32BufferAttribute(smile, 3),
    new T.Float32BufferAttribute(brow, 3),
  ]
  const face = new T.Mesh(geometry, faceMat)
  face.castShadow = true
  face.receiveShadow = true
  actor.add(face)
  // Fine flyaway strands break up the solid outline. Most of each
  // curved strand is tucked inside the underlying hair volume.
  const strands = [],
    highlights = []
  let seed = index + 19
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 850; i++) {
    const u = 0.026 + rand() * 0.94
    const span = (0.013 + rand() * 0.055) * (rand() > 0.42 ? 1 : -1)
    const z = rand() * 72 - 33
    const loft = 3 + rand() * (index ? 19 : 15)
    const tint = new T.Color(u < 0.35 && rand() < 0.32 ? 0x9e6037 : rand() > 0.58 ? 0x341d0e : 0x170e0d)
    for (let j = 0; j <= 7; j++) {
      const s = j / 7,
        k = T.MathUtils.clamp(u + span * s, 0, 1),
        pt = along.getPoint(k)
      const bias = sin(s * PI) * (loft + sin(s * PI * 2) * 6) - 4
      for (let q = 0; q < (j === 0 || j === 7 ? 1 : 2); q++) {
        strands.push(
          (pt.x - cx - cos(k * PI) * bias) * unit,
          (cy - pt.y + sin(k * PI) * bias) * unit,
          (pt.z + z + sin(s * PI) * 26) * unit,
        )
        highlights.push(tint.r, tint.g, tint.b)
      }
    }
  }
  // Follow the loft with short S-shaped locks. Their tips lift clear of
  // the scalp at the turn, so the silhouette changes as the camera arcs.
  const surface = geometry.getAttribute('position')
  function lockPoint(i, j) {
    const at = (u, w) => v().fromBufferAttribute(surface, xyz.length + (divisions + 1) * w + u)
    const x = Math.floor(i),
      y = Math.floor(j)
    return at(x, y)
      .lerp(at(x + 1, y), i - x)
      .lerp(at(x, y + 1).lerp(at(x + 1, y + 1), i - x), j - y)
  }
  for (let i = 0; i < 430; i++) {
    const center = 10 + rand() * (divisions - 20),
      start = 16 + rand() * 12
    const len = 6 + rand() * 12,
      bend = (rand() - 0.25) * 6
    const tone = new T.Color(
      center < 36 && rand() < 0.32 ? 0xc07b47 : rand() < 0.75 ? 0x130c0a : 0x5d3a25,
    )
    const lift = 0.0009 + rand() * 0.002
    for (let j = 0; j <= 10; j++) {
      const s = j / 10,
        cycle = sin(s * PI)
      const x = center - bend * s + sin(6 * s) * 0.85
      const pt = lockPoint(x, start + s * len)
      pt.y += cycle * lift * sin((x / divisions) * PI)
      pt.x -= cycle * lift * cos((x / divisions) * PI)
      pt.z += cycle * 0.0025 - 0.0007
      for (let k = 0; k < (j === 0 || j === 10 ? 1 : 2); k++) {
        strands.push(pt.x, pt.y, pt.z)
        highlights.push(tone.r, tone.g, tone.b)
      }
    }
  }
  const fibre = new T.BufferGeometry()
  fibre.setAttribute('position', new T.Float32BufferAttribute(strands, 3))
  fibre.setAttribute('color', new T.Float32BufferAttribute(highlights, 3))
  actor.add(
    new T.LineSegments(
      fibre,
      new T.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
    ),
  )
  // The recessed cranium supports the temples and the hair behind the ears.
  function volume(x, y, z, sx, sy, sz, color) {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 32, 24),
      new T.MeshStandardMaterial({ color, roughness: 0.87 }),
    )
    m.scale.set(sx, sy, sz)
    m.position.set(x, y, z)
    m.castShadow = true
    actor.add(m)
  }
  volume(0, 0.009, -0.043, 0.089, 0.116, 0.08, 0x241710)
  volume(0, 0.032, -0.035, 0.103, 0.109, 0.079, 0x231817)
  // Articulated lids. Each upper lid closes down toward its corresponding
  // lower lash arc. UVs stay above the eyelid crease when closed.
  const lids = []
  for (const [upper, lower] of [
    [
      [33, 246, 161, 160, 159, 158, 157, 173, 133],
      [33, 7, 163, 144, 145, 153, 154, 155, 133],
    ],
    [
      [362, 398, 384, 385, 386, 387, 388, 466, 263],
      [362, 382, 381, 380, 374, 373, 390, 249, 263],
    ],
  ]) {
    const open = [],
      closed = [],
      maps = [],
      idx = []
    for (let j = 0; j <= 4; j++) {
      let t = j / 4
      upper.forEach((k, i) => {
        const p = xyz[k],
          q = xyz[lower[i]]
        const start = p.clone().add(v(0, -6, 2))
        const end = p
          .clone()
          .lerp(q, t)
          .add(v(0, -6 + 10 * t, 3 + 8 * sin(t * PI)))
        for (const [pt, arr] of [
          [start, open],
          [end, closed],
        ])
          arr.push((pt.x - cx) * unit, (cy - pt.y) * unit, pt.z * unit)
        maps.push((p.x + 887 * index) / 1774, 1 - (p.y - 14 + t * 9) / 887)
        const h = j * 9 + i
        if (j && i) idx.push(h - 10, h - 1, h - 9, h - 9, h - 1, h)
      })
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(open, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(maps, 2))
    g.setIndex(idx)
    g.morphAttributes.position = [new T.Float32BufferAttribute(closed, 3)]
    const lid = new T.Mesh(g, new T.MeshBasicMaterial({ map: atlas, side: T.DoubleSide }))
    actor.add(lid)
    lids.push(lid)
  }
  return {
    root: actor,
    update(t) {
      const phase = ((t + (index ? 1 : 0)) % (index ? 5.12 : 4.21)) - 1.56
      const blink = 1 - T.MathUtils.smoothstep(Math.abs(phase), 0.019, phase < 0 ? 0.092 : 0.157)
      // Follow the blade in short saccades. The customer looks up a little
      // when Monty lifts the comb, then checks his reflection again.
      const sweep = Math.tanh(5 * sin(t * 1.04 + index + 0.7))
      if (index) gaze.set(0.3 + 1.9 * sweep, -0.7 - 1.1 * sweep)
      else gaze.set(2.8 + 0.8 * sweep, 2.5 + 1.1 * sin(t * 1.61))
      face.morphTargetInfluences[0] = 0.42 + 0.28 * sin(t * 1.34 + index) + 0.12 * sin(t * 3.4)
      face.morphTargetInfluences[1] = 0.75 * Math.max(0, sin(t * 1.46 + index)) ** 5 - 0.3 * blink
      for (const lid of lids) {
        lid.visible = blink > 0
        lid.morphTargetInfluences[0] = blink
      }
    },
  }
}
