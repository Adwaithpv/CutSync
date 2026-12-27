import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { asset } from '../runtime'
import { makeChair } from '../Chair3D'

const { sin, cos, PI } = Math
// The painted wall is 250 pixels to the metre. The big mirror hangs to the
// right of the chair so that the camera can look past the customer into it.
const X = (px) => (px - 553) / 250 + 0.86
const Y = (py) => (800 - py) / 250
export const WALL = -1.5
export const CHAIR = new T.Vector3(0.24, 0, 0.02)
export const MIRROR = { x: 0.86, y: 1.7, z: WALL + 0.09, size: 1.08 }
// The style board hangs from a ceiling rail and slides next to the mirror.
export const BOARD = { w: 2.16, h: 1.36, y: 1.86, parked: [2.92, WALL + 0.07], near: [2.02, WALL + 0.38] }
const LEFT = X(0),
  RIGHT = X(1890),
  FRONT = 5.2,
  TOP = 3.2

function paint(w, h, draw, colour = true) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const map = new T.CanvasTexture(canvas)
  if (colour) map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

const standard = (color, roughness = 0.6, metalness = 0, more = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...more })

function plaster(w, h, wainscot) {
  const rand = random(37)
  return paint(w, h, (c) => {
    const tone = c.createLinearGradient(0, 0, 0, h)
    tone.addColorStop(0, '#2f5648')
    tone.addColorStop(0.3, '#5d8a76')
    tone.addColorStop(1, '#456f5f')
    c.fillStyle = tone
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      const r = 20 + rand() * 90,
        x = rand() * w,
        y = rand() * h
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, rand() < 0.5 ? '#80a48c1c' : '#1e403520')
      g.addColorStop(1, '#0000')
      c.fillStyle = g
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = rand() < 0.5 ? '#fff4d008' : '#0a1f1812'
      c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2)
    }
    if (!wainscot) return
    const y = h * (1 - 1 / TOP)
    c.fillStyle = '#36190d'
    c.fillRect(0, y, w, h)
    for (let x = 0; x < w; x += 34) {
      const g = c.createLinearGradient(x, 0, x + 34, 0)
      g.addColorStop(0, '#120702')
      g.addColorStop(0.08, '#5a2f19')
      g.addColorStop(0.9, '#3d1d0f')
      g.addColorStop(1, '#1a0a04')
      c.fillStyle = g
      c.fillRect(x, y + 14, 34, h)
    }
    c.fillStyle = '#6d3a1e'
    c.fillRect(0, y, w, 12)
    c.fillStyle = '#0006'
    c.fillRect(0, y + 12, w, 5)
  })
}

function tiles() {
  const rand = random(91),
    n = 1024,
    s = n / 8
  const draw = (rough) => (c) => {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const dark = (i + j) % 2,
          k = rand() * 18 - 9
        c.fillStyle = rough
          ? `rgb(0,${120 + k * 4},0)`
          : dark
            ? `rgb(${88 + k},${32 + k * 0.6},${20 + k * 0.4})`
            : `rgb(${186 + k},${166 + k},${124 + k})`
        c.fillRect(i * s, j * s, s, s)
        c.fillStyle = rough ? 'rgb(0,230,0)' : '#2c1a10'
        c.fillRect(i * s, j * s, s, 2.5)
        c.fillRect(i * s, j * s, 2.5, s)
      }
    for (let i = 0; i < 16000; i++) {
      const a = rand()
      c.fillStyle = rough ? `rgba(0,${a < 0.5 ? 60 : 220},0,.16)` : a < 0.5 ? '#ffe9c312' : '#1c0b0424'
      const r = rand() ** 6 * 14 + 1
      c.beginPath()
      c.ellipse(rand() * n, rand() * n, r * (1 + rand()), r, rand() * 3, 0, 7)
      c.fill()
    }
  }
  const maps = [paint(n, n, draw(false)), paint(n, n, draw(true), false)]
  for (const m of maps) {
    m.wrapS = m.wrapT = T.RepeatWrapping
    m.repeat.set((RIGHT - LEFT) / 2.4, (FRONT - WALL) / 2.4)
  }
  return new T.MeshStandardMaterial({
    map: maps[0],
    roughnessMap: maps[1],
    roughness: 1,
    envMapIntensity: 0.8,
  })
}

/** Batches many small static shapes into one mesh for each finish. */
function builder() {
  const batches = new Map()
  const m4 = new T.Matrix4(),
    e = new T.Euler()
  let origin = new T.Matrix4()
  const add = (g, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    g.applyMatrix4(
      m4
        .makeRotationFromEuler(e.set(rx, ry, rz))
        .setPosition(x, y, z)
        .premultiply(origin),
    )
    if (g.index) g = g.toNonIndexed()
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(g)
  }
  return {
    add,
    at(x, y, z, turn = 0) {
      origin = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z)
    },
    box: (material, w, h, d, r, ...pose) =>
      add(new RoundedBoxGeometry(w, h, d, 2, r), material, ...pose),
    rod: (material, r1, r2, h, ...pose) => add(new T.CylinderGeometry(r1, r2, h, 20), material, ...pose),
    turned: (material, profile, ...pose) =>
      add(
        new T.LatheGeometry(
          profile.map((p) => new T.Vector2(...p)),
          28,
        ),
        material,
        ...pose,
      ),
    finish(name) {
      const root = new T.Group()
      root.name = name
      for (const [material, parts] of batches) {
        const mesh = new T.Mesh(mergeGeometries(parts), material)
        mesh.castShadow = !material.transparent
        mesh.receiveShadow = true
        root.add(mesh)
      }
      return root
    },
  }
}

function blob(w, d, strength = 0.6) {
  const map = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, `rgba(15,5,1,${strength})`)
    g.addColorStop(0.45, `rgba(15,5,1,${strength * 0.6})`)
    g.addColorStop(1, 'rgba(15,5,1,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const m = new T.Mesh(
    new T.PlaneGeometry(w, d).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  m.position.y = 0.006
  return m
}

const load = async (path) => {
  const map = await new T.TextureLoader().loadAsync(path)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export async function makeRoom({ styles }) {
  const root = new T.Group()
  const art = await new T.ImageLoader().loadAsync(asset('salon/panorama.webp'))
  const crop = (x, y, w, h, scale = 1, more) =>
    paint(Math.round(w * scale), Math.round(h * scale), (c, W, H) => {
      c.drawImage(art, x, y, w, h, 0, 0, W, H)
      more?.(c, W, H)
    })
  const flat = (w, h, map, more) =>
    new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, ...more }))

  // Back wall: the painting, without what now stands in front of it.
  const wallMap = crop(0, 0, 1890, 590, 1.25, (c) => {
    c.scale(1.25, 1.25)
    const patch = (sx, sy, w, h, x, y) => {
      const soft = document.createElement('canvas')
      soft.width = w
      soft.height = h
      const s = soft.getContext('2d')
      s.translate(w, 0)
      s.scale(-1, 1)
      s.drawImage(art, sx, sy, w, h, 0, 0, w, h)
      s.globalCompositeOperation = 'destination-in'
      s.filter = 'blur(9px)'
      s.fillRect(16, 16, w - 32, h - 32)
      c.drawImage(soft, x, y)
    }
    patch(1178, 135, 200, 330, 1006, 128) // the wall fan
    c.clearRect(1557, 160, 226, 357) // the open window
  })
  const wall = flat(1890 / 250, 590 / 250, wallMap, { alphaTest: 0.5 })
  wall.position.set((X(0) + X(1890)) / 2, (Y(0) + Y(590)) / 2, WALL)
  root.add(wall)
  // The blue door goes all the way down to the floor.
  const door = flat(182 / 250, 212 / 250, crop(0, 588, 182, 212, 1.25))
  door.position.set(X(91), Y(694), WALL)
  root.add(door)
  // The street outside sits further back and slides past the shutters.
  const street = flat(1.9, 2.6, crop(1553, 157, 233, 363, 2))
  street.position.set(X(1669), Y(330), WALL - 1.1)
  root.add(street)

  const plain = (w, wainscot) =>
    new T.MeshStandardMaterial({ map: plaster(w, 640, wainscot), roughness: 0.85 })
  const side = (x, turn) => {
    const m = new T.Mesh(new T.PlaneGeometry(FRONT - WALL, TOP), plain(1340, true))
    m.position.set(x, TOP / 2, (FRONT + WALL) / 2)
    m.rotation.y = turn
    m.receiveShadow = true
    root.add(m)
  }
  side(LEFT, PI / 2)
  side(RIGHT, -PI / 2)
  const floor = new T.Mesh(new T.PlaneGeometry(RIGHT - LEFT, FRONT - WALL).rotateX(-PI / 2), tiles())
  floor.position.set((LEFT + RIGHT) / 2, 0, (FRONT + WALL) / 2)
  floor.receiveShadow = true
  const ceiling = new T.Mesh(
    new T.PlaneGeometry(RIGHT - LEFT, FRONT - WALL).rotateX(PI / 2),
    standard(0x2b3a30, 0.95),
  )
  ceiling.position.set((LEFT + RIGHT) / 2, TOP, (FRONT + WALL) / 2)
  root.add(floor, ceiling)

  const bench = await load(asset('salon/bench.webp'))
  const woodMap = paint(1024, 256, (c) => c.drawImage(bench.image, 1270, 372, 620, 140, 0, 0, 1024, 256))
  bench.dispose()
  const wood = new T.MeshStandardMaterial({ map: woodMap, roughness: 0.42, envMapIntensity: 0.7 })
  const darkWood = standard(0x4a2412, 0.5)
  const deep = standard(0x241009, 0.6)
  const brass = standard(0xd6a254, 0.27, 0.92)
  const steel = standard(0xd8d6d0, 0.2, 0.92)
  const iron = standard(0x2a2420, 0.45, 0.7)
  const cream = standard(0xeadbb4, 0.6)
  const oxblood = standard(0x7c1c14, 0.42)
  const green = standard(0x1d4238, 0.45)
  const glass = (color, opacity = 0.62) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.08,
      transparent: true,
      opacity,
      clearcoat: 1,
      envMapIntensity: 1.6,
    })
  const amber = glass(0xb8571a, 0.8),
    teal = glass(0x1c8176, 0.7),
    blue = glass(0x215c8c, 0.75),
    clear = glass(0xdff0ea, 0.3)

  // The counter is a real box with the painted drawers on its face.
  const c0 = X(180),
    c1 = X(1890),
    cw = c1 - c0
  const face = flat(cw, 0.88, crop(180, 586, 1710, 214, 1.25))
  face.position.set((c0 + c1) / 2, 0.44, WALL + 0.501)
  root.add(face)
  const b = builder()
  b.box(wood, cw + 0.04, 0.045, 0.55, 0.014, (c0 + c1) / 2, 0.892, WALL + 0.26)
  b.box(deep, cw, 0.86, 0.49, 0.005, (c0 + c1) / 2, 0.43, WALL + 0.25)
  // Sign board and cornice stand proud of the wall.
  b.box(deep, X(944) - X(102) + 0.02, 0.5, 0.12, 0.01, X(523), Y(97), WALL + 0.06)
  b.box(darkWood, RIGHT - LEFT, 0.09, 0.14, 0.02, (LEFT + RIGHT) / 2, Y(22), WALL + 0.07)
  // Shutter posts give the window some depth.
  for (const px of [1549, 1790])
    b.box(deep, 0.05, Y(157) - Y(522), 0.14, 0.008, X(px), Y(340), WALL + 0.02)
  b.box(darkWood, X(1832) - X(1515), 0.05, 0.2, 0.012, X(1673), Y(532), WALL + 0.09)

  // Three-panel mirror.
  const s = MIRROR.size,
    rail = 0.045
  const mirrorFrame = (x, w, h, turn) => {
    b.at(x, MIRROR.y, WALL + 0.05, turn)
    b.box(darkWood, w + rail * 2, rail, 0.05, 0.012, 0, h / 2 + rail / 2, 0.02)
    b.box(darkWood, w + rail * 2, rail, 0.05, 0.012, 0, -h / 2 - rail / 2, 0.02)
    for (const k of [-1, 1]) {
      b.box(darkWood, rail, h, 0.05, 0.012, k * (w / 2 + rail / 2), 0, 0.02)
      b.box(brass, 0.007, h, 0.012, 0.003, k * (w / 2 + 0.002), 0, 0.042)
      b.box(brass, w, 0.007, 0.012, 0.003, 0, k * (h / 2 + 0.002), 0.042)
    }
    b.box(deep, w, h, 0.01, 0.002, 0, 0, 0)
    b.at(0, 0, 0)
  }
  mirrorFrame(MIRROR.x, s, s, 0)
  const wing = 0.3,
    wx = s / 2 + rail + wing / 2 + 0.03
  mirrorFrame(MIRROR.x - wx, wing, s * 0.9, 0.16)
  mirrorFrame(MIRROR.x + wx, wing, s * 0.9, -0.16)
  const silver = (c, w, h) => {
    const g = c.createLinearGradient(0, h, w, 0)
    g.addColorStop(0, '#fff0')
    g.addColorStop(0.46, '#fff0')
    g.addColorStop(0.5, '#ffffff2e')
    g.addColorStop(0.6, '#ffffff16')
    g.addColorStop(0.61, '#fff0')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  const reflection = crop(430, 340, 172, 172, 3, silver)
  const pane = flat(s, s, reflection)
  pane.position.set(MIRROR.x, MIRROR.y, MIRROR.z - 0.01)
  root.add(pane)
  for (const k of [-1, 1]) {
    const w = flat(wing, s * 0.9, crop(k < 0 ? 340 : 700, 340, 58, 172, 3, silver))
    w.position.set(MIRROR.x + k * wx, MIRROR.y, WALL + 0.062)
    w.rotation.y = -k * 0.16
    root.add(w)
  }

  // Glass and tools along the counter.
  const shelf = 0.914,
    row = WALL + 0.3
  const bottle = (material, x, z, k = 1, cap = brass) => {
    b.turned(
      material,
      [
        [0, 0],
        [0.034, 0],
        [0.037, 0.006],
        [0.037, 0.1],
        [0.03, 0.118],
        [0.012, 0.13],
        [0.012, 0.155],
      ].map(([r, y]) => [r * k, y * k]),
      x,
      shelf,
      z,
    )
    b.turned(
      cap,
      [
        [0.016, 0],
        [0.017, 0.022],
        [0.012, 0.03],
        [0, 0.031],
      ].map(([r, y]) => [r * k, y * k]),
      x,
      shelf + 0.153 * k,
      z,
    )
  }
  bottle(amber, 0.12, row, 1.1)
  bottle(blue, 0.24, row + 0.06, 0.95, steel)
  bottle(teal, 1.72, row, 1.05)
  bottle(amber, 1.83, row + 0.08, 0.8, steel)
  bottle(blue, 3.95, row, 1.1, steel)
  bottle(teal, 4.08, row + 0.07, 0.9)
  bottle(clear, 4.2, row - 0.02, 1.15)
  // Steriliser jar with combs.
  b.turned(
    clear,
    [
      [0, 0],
      [0.045, 0],
      [0.047, 0.17],
    ],
    0.44,
    shelf,
    row,
  )
  b.turned(
    teal,
    [
      [0, 0.004],
      [0.042, 0.004],
      [0.043, 0.11],
      [0, 0.11],
    ],
    0.44,
    shelf,
    row,
  )
  b.turned(
    steel,
    [
      [0.05, 0],
      [0.05, 0.02],
      [0.018, 0.03],
      [0, 0.03],
    ],
    0.44,
    shelf + 0.17,
    row,
  )
  for (const [i, m] of [oxblood, deep, cream].entries())
    b.box(
      m,
      0.02,
      0.15,
      0.003,
      0.001,
      0.425 + i * 0.014,
      shelf + 0.09,
      row + 0.01 * i,
      0,
      0,
      0.1 * (i - 1),
    )
  // Shaving brush, bowl and chai.
  b.turned(
    darkWood,
    [
      [0, 0],
      [0.024, 0],
      [0.025, 0.012],
      [0.015, 0.03],
      [0.02, 0.05],
      [0.018, 0.058],
    ],
    0.68,
    shelf,
    row + 0.05,
  )
  b.turned(
    cream,
    [
      [0.016, 0.056],
      [0.024, 0.09],
      [0.028, 0.115],
      [0.018, 0.13],
      [0, 0.134],
    ],
    0.68,
    shelf,
    row + 0.05,
  )
  b.turned(
    steel,
    [
      [0, 0.004],
      [0.03, 0],
      [0.032, 0.006],
      [0.018, 0.016],
      [0.045, 0.034],
      [0.058, 0.066],
      [0.055, 0.066],
      [0.04, 0.036],
      [0, 0.03],
    ],
    0.82,
    shelf,
    row + 0.08,
  )
  b.turned(
    standard(0xfaf6ec, 0.9),
    [
      [0.052, 0.058],
      [0.044, 0.078],
      [0.02, 0.092],
      [0.004, 0.106],
      [0, 0.106],
    ],
    0.82,
    shelf,
    row + 0.08,
  )
  b.turned(
    standard(0xb96a2c, 0.5),
    [
      [0, 0.004],
      [0.023, 0.004],
      [0.03, 0.074],
      [0, 0.074],
    ],
    1.52,
    shelf,
    row + 0.1,
  )
  b.turned(
    clear,
    [
      [0.024, 0],
      [0.033, 0.094],
    ],
    1.52,
    shelf,
    row + 0.1,
  )
  // Folded towels.
  for (let i = 0; i < 3; i++) {
    b.box(cream, 0.26, 0.035, 0.18, 0.015, 1.14, shelf + 0.018 + i * 0.036, row + 0.02)
    b.box(oxblood, 0.262, 0.005, 0.02, 0.002, 1.14, shelf + 0.018 + i * 0.036, row + 0.103)
  }

  // Salon radio.
  b.at(2.2, shelf, row + 0.02, 0.12)
  b.box(green, 0.36, 0.2, 0.13, 0.024, 0, 0.1, 0)
  b.box(brass, 0.33, 0.006, 0.135, 0.002, 0, 0.196, 0)
  b.box(cream, 0.13, 0.055, 0.012, 0.004, 0.085, 0.142, 0.062)
  for (let i = 0; i < 9; i++) b.box(brass, 0.006, 0.12, 0.006, 0.002, -0.15 + i * 0.018, 0.1, 0.066)
  for (const x of [0.05, 0.13]) b.rod(brass, 0.017, 0.019, 0.02, x, 0.06, 0.07, PI / 2)
  b.rod(steel, 0.002, 0.003, 0.4, 0.15, 0.36, -0.03, 0, 0, -0.35)
  // Album with the saved cuts.
  b.at(2.98, shelf, row + 0.03, -0.18)
  b.box(oxblood, 0.3, 0.05, 0.22, 0.008, 0, 0.026, 0)
  b.box(cream, 0.285, 0.036, 0.212, 0.003, 0.008, 0.026, 0.005)
  b.box(brass, 0.1, 0.003, 0.05, 0.001, 0, 0.053, 0)
  // Counter bell.
  b.at(3.5, shelf, row + 0.1)
  b.turned(darkWood, [
    [0, 0],
    [0.055, 0],
    [0.055, 0.014],
    [0, 0.016],
  ])
  b.turned(brass, [
    [0.05, 0.018],
    [0.049, 0.03],
    [0.034, 0.056],
    [0.012, 0.066],
    [0, 0.066],
  ])
  b.rod(brass, 0.007, 0.007, 0.018, 0, 0.074, 0)
  b.at(0, 0, 0)
  root.add(b.finish('Fittings'))

  const sign = flat(X(942) - X(105), Y(40) - Y(155), crop(105, 40, 837, 115, 1.5))
  sign.position.set((X(942) + X(105)) / 2, (Y(40) + Y(155)) / 2, WALL + 0.123)
  root.add(sign)
  // A second chair waits further along.
  const spare = makeChair()
  spare.position.set(3.05, 0, -0.1)
  spare.rotation.y = 0.5
  spare.userData.legs.visible = false
  root.add(spare)
  for (const [x, z, w, d, k] of [
    [CHAIR.x, 0.2, 1.5, 1.6, 0.75],
    [-0.36, -0.2, 0.8, 0.7, 0.6],
    [3.05, 0, 1.4, 1.4, 0.7],
    [1.55, 0.95, 0.9, 0.9, 0.35],
  ]) {
    const shade = blob(w, d, k)
    shade.position.x = x
    shade.position.z = z
    root.add(shade)
  }
  const under = blob(cw * 1.05, 1.1, 0.8)
  under.position.set((c0 + c1) / 2, 0.005, WALL + 0.55)
  root.add(under)

  // Portrait camera on a tripod.
  const t = builder()
  t.box(darkWood, 0.24, 0.22, 0.1, 0.014, 0, 0, -0.06)
  t.box(brass, 0.25, 0.012, 0.106, 0.003, 0, 0.09, -0.06)
  t.box(brass, 0.25, 0.012, 0.106, 0.003, 0, -0.09, -0.06)
  for (let i = 0; i < 6; i++)
    t.box(deep, 0.19 - i * 0.013, 0.17 - i * 0.012, 0.018, 0.006, 0, 0, 0.005 + i * 0.022)
  t.box(darkWood, 0.14, 0.13, 0.03, 0.008, 0, 0, 0.142)
  t.rod(brass, 0.046, 0.046, 0.05, 0, 0, 0.18, PI / 2)
  t.rod(iron, 0.038, 0.038, 0.054, 0, 0, 0.18, PI / 2)
  t.add(new T.SphereGeometry(0.033, 24, 12).scale(1, 1, 0.4), glass(0x2b3e66, 0.95), 0, 0, 0.205)
  t.rod(steel, 0.075, 0.035, 0.04, 0.2, 0.18, -0.02, PI / 2)
  t.rod(iron, 0.008, 0.008, 0.2, 0.16, 0.1, -0.05, 0, 0, -0.4)
  t.box(iron, 0.08, 0.05, 0.08, 0.01, 0, -0.135, -0.02)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * PI + 0.5,
      l = 1.27
    t.rod(
      darkWood,
      0.014,
      0.01,
      l,
      0.22 * sin(a),
      -0.16 - l * 0.485,
      0.22 * cos(a),
      -0.35 * cos(a),
      0,
      0.35 * sin(a),
    )
  }
  const tripod = t.finish('Portrait camera')
  tripod.position.set(1.55, 1.38, 0.95)
  tripod.rotation.y = Math.atan2(CHAIR.x - 1.55, CHAIR.z - 0.95)
  root.add(tripod)

  // Ceiling fan.
  const f = builder()
  f.rod(iron, 0.012, 0.012, 0.34, 0, 0.2, 0)
  f.turned(green, [
    [0, -0.05],
    [0.07, -0.045],
    [0.09, 0],
    [0.07, 0.045],
    [0, 0.05],
  ])
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * PI
    f.box(green, 0.5, 0.008, 0.13, 0.003, 0.34 * cos(a), -0.02, -0.34 * sin(a), 0.14, a, 0)
  }
  const fan = f.finish('Ceiling fan')
  fan.position.set(2.2, 2.86, 0.7)
  root.add(fan)

  const hand = new T.Mesh(
    new T.BoxGeometry(0.006, 0.155, 0.002).translate(0, 0.055, 0),
    new T.MeshBasicMaterial({ color: 0xa3220d }),
  )
  hand.position.set(X(866), Y(228), WALL + 0.008)
  root.add(hand)
  const tube = new T.Mesh(
    new T.CylinderGeometry(0.02, 0.02, 1.45, 12).rotateZ(PI / 2),
    new T.MeshBasicMaterial({ color: 0xf2fffb }),
  )
  tube.position.set(X(600), Y(213), WALL + 0.05)
  const halo = flat(
    2.1,
    0.5,
    paint(256, 64, (c) => {
      c.filter = 'blur(9px)'
      c.fillStyle = '#c8fff066'
      c.fillRect(38, 26, 180, 12)
    }),
    { transparent: true, blending: T.AdditiveBlending, depthWrite: false },
  )
  halo.position.set(X(600), Y(213), WALL + 0.08)
  root.add(tube, halo)

  // Low sun through the shutters.
  const shaft = paint(256, 256, (c) => {
    for (let i = 0; i < 6; i++) {
      const g = c.createLinearGradient(0, 0, 0, 256)
      g.addColorStop(0, '#ffdf9a4c')
      g.addColorStop(1, '#ffd58a00')
      c.fillStyle = g
      c.filter = 'blur(3px)'
      c.fillRect(8 + i * 41, 0, 24, 256)
    }
  })
  for (let i = 0; i < 2; i++) {
    const m = flat(1, 2.7, shaft, {
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      opacity: 0.6,
    })
    m.position.set(X(1650) - 0.55, 1.05, WALL + 0.75 + i * 0.12)
    m.rotation.set(0.7, 0.25, -0.5)
    root.add(m)
  }

  const screen = document.querySelector('.tvSet canvas')
  let tv
  if (screen) {
    const map = new T.CanvasTexture(screen)
    map.colorSpace = T.SRGBColorSpace
    tv = flat(101 / 250, 92 / 250, map, { transparent: true })
    tv.position.set(X(250), Y(231), WALL + 0.004)
    root.add(tv)
  }

  const board = new T.Group()
  const back = builder()
  back.box(darkWood, BOARD.w + 0.16, BOARD.h + 0.34, 0.035, 0.012, 0, 0.09, -0.02)
  back.box(green, BOARD.w + 0.06, BOARD.h + 0.24, 0.012, 0.004, 0, 0.09, 0.004)
  for (const k of [-1, 1]) {
    back.rod(
      brass,
      0.008,
      0.008,
      TOP - BOARD.y - BOARD.h / 2 - 0.2,
      k * 0.82,
      (TOP - BOARD.y + BOARD.h / 2 + 0.2) / 2,
      -0.02,
    )
    back.rod(brass, 0.02, 0.02, 0.05, k * 0.82, BOARD.h / 2 + 0.28, -0.02)
  }
  board.add(back.finish('Style board'))
  board.position.set(BOARD.parked[0], BOARD.y, BOARD.parked[1])
  root.add(board)
  const gallery = new T.Group()
  gallery.position.z = 0.012
  board.add(gallery)
  const paper = new T.MeshBasicMaterial({ color: 0xe9dcc0 })
  const pictures = await Promise.all(
    styles.map(async (style) => {
      const map = await load(style.src)
      const group = new T.Group()
      const timber = standard(0x2a130a, 0.42)
      const g = builder()
      for (const k of [-1, 1]) {
        g.box(timber, 1, 0.05, 0.07, 0.014, 0, k * 0.475, 0.035)
        g.box(timber, 0.05, 0.9, 0.07, 0.014, k * 0.475, 0, 0.035)
      }
      const edge = g.finish('Frame')
      const mat = new T.Mesh(new T.PlaneGeometry(0.91, 0.91), paper)
      mat.position.z = 0.016
      const photo = flat(0.82, 0.82, map)
      photo.position.z = 0.02
      group.add(edge, mat, photo)
      group.scale.setScalar(0.001)
      gallery.add(group)
      return { id: style.id, group, timber, photo }
    }),
  )

  // Gold markers over whatever can be used now.
  const gem = new T.OctahedronGeometry(0.036).scale(0.72, 1.25, 0.72)
  const gold = standard(0xffc247, 0.25, 0.55, { emissive: 0xffa51f, emissiveIntensity: 0.55 })
  const props = {
    camera: { at: [1.55, 1.78, 0.95], size: [0.5, 0.75, 0.5], centre: [1.55, 1.35, 0.95] },
    chair: { at: [CHAIR.x, 1.52, 0], size: [0.85, 1.35, 0.9], centre: [CHAIR.x, 0.7, 0.1] },
    radio: { at: [2.2, 1.32, row], size: [0.42, 0.32, 0.25], centre: [2.2, 1.05, row] },
    album: { at: [2.98, 1.16, row], size: [0.36, 0.14, 0.3], centre: [2.98, 0.95, row] },
    bell: { at: [3.5, 1.14, row + 0.1], size: [0.16, 0.16, 0.16], centre: [3.5, 0.95, row + 0.1] },
    tv: { at: [X(238), 2.62, WALL], size: [0.8, 0.5, 0.1], centre: [X(238), 2.3, WALL] },
    monty: { at: [-0.32, 2, -0.1], size: [0.42, 1, 0.45], centre: [-0.34, 1.4, -0.12] },
  }
  for (const p of Object.values(props)) {
    p.box = new T.Box3().setFromCenterAndSize(new T.Vector3(...p.centre), new T.Vector3(...p.size))
    p.anchor = new T.Vector3(...p.at)
    p.marker = new T.Mesh(gem, gold)
    p.marker.position.copy(p.anchor)
    p.marker.visible = false
    root.add(p.marker)
  }

  return {
    root,
    props,
    pictures,
    board,
    pane,
    reflection,
    tripod,
    screen: new T.Box3().setFromCenterAndSize(
      new T.Vector3(X(250), Y(231), WALL + 0.004),
      new T.Vector3(101 / 250, 92 / 250, 0),
    ),
    update(t) {
      fan.rotation.y = -t * 5.2
      hand.rotation.z = -Math.floor(t % 60) * (PI / 30)
      const flicker = t % 9.3 < 0.09 ? 0.55 : 1
      tube.material.color.setScalar(flicker)
      halo.material.opacity = flicker
      if (tv) tv.material.map.needsUpdate = true
      for (const p of Object.values(props)) {
        p.marker.position.y = p.anchor.y + 0.018 * sin(t * 2.6)
        p.marker.rotation.y = t * 1.6
      }
    },
  }
}
