import * as T from 'three'
import { loadCast } from '../Cast3D'
import { makeChair } from '../Chair3D'
import { makeSalonLight } from '../SalonLight'
import { styles } from '../data'
import { BOARD, CHAIR, MIRROR, makeRoom } from './Room3D'
import { makeStance } from './stance'
import { makeClippings, surroundings } from './surroundings'

// Seconds until the customer sits, and until the cape is on.
const IDLE = 20000
const SIT = 2.35,
  ARRIVE = 3.2,
  STRIDE = 0.25 // metres walked for each radian of the step
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b)
const { sin, cos, tan, PI, min, max, abs, round, exp } = Math
const FOV = 30
const LENS = 2 * tan((FOV * PI) / 360)
const damp = (from, to, speed, dt) => from + (to - from) * (1 - exp(-speed * dt))

// Every shot names what has to be in the picture, in metres. The camera works
// out how far back to stand from the part of the screen that is free. `peek`
// moves the camera sideways without turning it, which slides the foreground
// across the wall while pictures and mirror stay square to the screen.
const shots = {
  photo: { at: [0.86, 1.45, -0.2], size: [3.3, 2.34], yaw: 0.05, pitch: 0.035 },
  photoTall: { at: [0.52, 1.27, -0.1], size: [2.5, 2.2], yaw: 0.1, pitch: 0.03 },
  mirror: { at: [MIRROR.x, MIRROR.y, MIRROR.z], size: [1.36, 1.24], peek: [-0.12, -0.05] },
  mirrorTall: { at: [MIRROR.x, MIRROR.y, MIRROR.z], size: [1.24, 1.2], peek: [-0.05, -0.05] },
  style: { at: [1.2, BOARD.y + 0.08, BOARD.near[1]], size: [4.2, 1.74], peek: [-0.5, -0.5] },
  styleTall: { at: [CHAIR.x, 1.47, 0], size: [0.72, 0.62], yaw: 0.16, pitch: 0.02 },
  arrive: { at: [CHAIR.x + 0.12, 1.5, 0], size: [1.5, 1.05], yaw: 0.1, pitch: 0.03 },
  cut: { at: [0.1, 1.5, 0], size: [1.5, 0.86], yaw: 0.2, pitch: 0.03 },
  preview: { at: [MIRROR.x, MIRROR.y, MIRROR.z], size: [1.78, 1.28], peek: [-0.34, -0.12] },
  barber: { at: [CHAIR.x, 1.435, 0], size: [0.72, 0.62], yaw: 0.0, pitch: 0.03 },
  face: { at: [CHAIR.x, 1.4, 0], size: [0.56, 0.5], yaw: 0 },
  check: { at: [0.12, 1.45, 0], size: [1.1, 0.7], yaw: 0.12, pitch: 0.04 },
  done: { at: [0.1, 1.42, 0], size: [1.4, 0.84], yaw: 0.1, pitch: 0.0 },
  saved: { at: [2.7, 1.12, -1.2], size: [1.6, 0.9], yaw: -0.12, pitch: 0.14 },
}
// How far the chair turns so that the barber can show each part.
const turns = {
  top: 0.35,
  sides: 1.25,
  skin: 1.45,
  fringe: 0.05,
  neck: 2.72,
  front: 0,
  side: 1.4,
  back: 3.05,
}
const checks = [0, 1.2, 0.1, -2.6, 0]

const columns = (n) => (n <= 3 ? max(2, n) : n === 4 ? 2 : n <= 6 ? 3 : 4)

export async function mountShop(canvas, { onReady, onLost, onPick, onHover, onProgress }) {
  const wide = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 21/20)')
  const small = window.matchMedia('(max-width: 700px)').matches
  // Leave at once without WebGL 2, before downloading the rigs.
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false, // The lighting pass owns the multisampled target.
    powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  let done = 0
  const count = (part) => part.then((made) => (onProgress?.(++done / 5), made))
  const [cast, sky, room] = await Promise.all([
    count(loadCast({ small })),
    count(surroundings()),
    count(makeRoom({ styles })),
  ])
  onProgress?.(0.75)
  const renderer = new T.WebGLRenderer({ canvas, context })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  scene.background = new T.Color(0x1b120c)
  const camera = new T.PerspectiveCamera(FOV, 1, 0.15, 24)
  const lighting = makeSalonLight(renderer, camera)
  const pmrem = new T.PMREMGenerator(renderer)
  const envMap = pmrem.fromEquirectangular(sky)
  scene.environment = envMap.texture
  scene.environmentIntensity = 0.5
  pmrem.dispose()
  sky.dispose()
  const lights = {
    sky: new T.HemisphereLight(0xf3f0e6, 0xa6775d, 0.95),
    key: new T.DirectionalLight(0xffe9cc, 2.75),
    rim: new T.DirectionalLight(0xffdfa6, 2.42),
    fill: new T.DirectionalLight(0xe6eee4, 0.95),
  }
  const { key, rim, fill } = lights
  key.position.set(-2.85, 3.58, 2.15)
  key.target.position.set(0, 1.36, 0)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, {
    near: 0.4,
    far: 8,
    left: -1.05,
    right: 1.05,
    top: 0.96,
    bottom: -1.7,
  })
  key.shadow.normalBias = 0.009
  key.shadow.bias = -0.00022
  rim.position.set(-1, 2.6, -1.65)
  fill.position.set(2.1, 1.9, 2.6)
  scene.add(lights.sky, key, key.target, rim, fill)
  // The hair is lit by its own shader, from the same lamps.
  scene.userData.lights = lights
  const chair = makeChair()
  chair.position.copy(CHAIR)
  const clippings = makeClippings(scene)
  scene.add(room.root, chair, cast.barber, cast.guest)
  const pivot = new T.Vector3(CHAIR.x, 1.383, CHAIR.z)
  // Points on the head for the plan, in the space of the chair.
  const spots = {
    top: new T.Vector3(0.012, 0.142, 0.02),
    sides: new T.Vector3(0.082, 0.045, 0.012),
    skin: new T.Vector3(0.08, 0.004, -0.012),
    fringe: new T.Vector3(0.022, 0.088, 0.088),
    neck: new T.Vector3(0.02, -0.036, -0.078),
  }

  const stage = canvas.closest('.salonRoom')
  let state = { page: 'photo', list: [] }
  let anchors = []
  let t = 0.98,
    last = 0,
    id = 0,
    visible = true,
    dead = false
  let playing = document.documentElement.dataset.motion !== 'paused'
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
  // The current camera, and the shot it moves towards.
  const now = {
    x: 0,
    y: 1.4,
    z: 0,
    w: 2,
    h: 2,
    yaw: 0,
    pitch: 0,
    px: 0,
    py: 0,
    fx: 0,
    fy: 0,
    fw: 1,
    fh: 1,
  }
  let first = true
  let turn = 0,
    spin = 0, // added by dragging
    entry = 0, // seconds since somebody came in, until they sit
    reveal = 0, // seconds since the cape came off
    rest = 0, // when the shop was last used
    grow = 1,
    pace = 1,
    work = 0,
    step = 1,
    talk = 0,
    slide = 0,
    seated = null,
    tall = false
  const free = { x: 0, y: 0, w: 1, h: 1 }

  function measure() {
    const box = canvas.getBoundingClientRect()
    const area = stage.querySelector('.stageArea')?.getBoundingClientRect()
    if (!area || !area.width || !area.height)
      Object.assign(free, { x: 0, y: 0, w: box.width, h: box.height })
    else
      Object.assign(free, {
        x: area.x - box.x,
        y: area.y - box.y,
        w: area.width,
        h: max(area.height, 150),
      })
    tall = !wide.matches
    const nodes = [...stage.querySelectorAll('[data-anchor]')]
    // A panel that no longer belongs to the scene goes back into the page.
    for (const a of anchors) if (!nodes.includes(a.el)) a.el.style.cssText = ''
    anchors = nodes.map((el) => {
      const [kind, name] = el.dataset.anchor.split(':')
      const card =
        kind === 'leader' && el.closest('.leaders')?.parentElement.querySelector(`[data-tag="${name}"]`)
      const r = card && card.getBoundingClientRect()
      return { el, kind, name, card: r && { x: r.x - box.x, y: r.y - box.y, w: r.width, h: r.height } }
    })
  }

  function shotFor() {
    const { page, busy, reviewing, field, step } = state
    if (busy) return shots.cut
    if (entry && tall) return shots.arrive
    if (page === 'photo')
      return reviewing ? (tall ? shots.mirrorTall : shots.mirror) : tall ? shots.photoTall : shots.photo
    if (page === 'style') return tall ? shots.styleTall : shots.style
    if (page === 'preview') return tall ? shots.mirrorTall : shots.preview
    if (page === 'saved') return shots.saved
    if (!field && step === 4) return shots.done
    if (!field && step) return shots.check
    if (state.visit && tall && field) return { ...shots.face, pitch: field === 'top' ? 0.3 : 0.03 }
    if (field === 'top') return { ...shots.barber, pitch: 0.3 }
    return shots.barber
  }
  function turnFor() {
    const { page, busy, field, step } = state
    if (busy) return 0
    if (page === 'style') return tall ? 0.1 : 0.42
    if (page === 'preview') return tall ? 0 : 2.78
    if (page === 'barber') return field ? turns[field] : step ? checks[step] : 0.42
    return page === 'photo' && !state.seated ? 0.5 : 0
  }

  function layout(list) {
    const n = list.length,
      cols = columns(n),
      rows = max(1, Math.ceil(n / cols))
    const cell = min(BOARD.w / cols, BOARD.h / rows, 0.86)
    return (i) => {
      const row = Math.floor(i / cols),
        across = min(cols, n - row * cols)
      return [
        ((i % cols) - (across - 1) / 2) * (BOARD.w / cols > cell * 1.25 ? cell * 1.15 : BOARD.w / cols),
        ((rows - 1) / 2 - row) * (BOARD.h / rows),
        cell * 0.93,
      ]
    }
  }

  const v = new T.Vector3(),
    dir = new T.Vector3(),
    side = new T.Vector3(),
    up = new T.Vector3()
  function aimCamera(dt) {
    const shot = shotFor(),
      [x, y, z] = shot.at,
      [w, h] = shot.size
    const goal = { x, y, z, w, h, yaw: shot.yaw || 0, pitch: shot.pitch || 0 }
    ;[goal.px, goal.py] = shot.peek || [0, 0]
    Object.assign(goal, { fx: free.x, fy: free.y, fw: free.w, fh: free.h })
    for (const k in goal) now[k] = first ? goal[k] : damp(now[k], goal[k], 3.6, dt)
    first = false
    const W = canvas.clientWidth || 1,
      H = canvas.clientHeight || 1
    const scale = min(now.fw / now.w, now.fh / now.h) // pixels per metre at the target
    const distance = H / (LENS * scale)
    pointer.sx = damp(pointer.sx, pointer.x, 4, dt)
    pointer.sy = damp(pointer.sy, pointer.y, 4, dt)
    const flat = !!shot.peek
    const yaw = now.yaw + (flat ? 0 : pointer.sx * 0.07 + 0.012 * sin(0.51 * t)),
      pitch = now.pitch + (flat ? 0 : pointer.sy * 0.03)
    const ex = now.px + (flat ? pointer.sx * 0.05 + 0.006 * sin(0.51 * t) : 0),
      ey = now.py + (flat ? pointer.sy * 0.025 : 0)
    dir.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
    side.set(cos(yaw), 0, -sin(yaw))
    up.crossVectors(dir, side)
    camera.position
      .set(now.x, now.y, now.z)
      .addScaledVector(dir, distance)
      .addScaledVector(side, ex)
      .addScaledVector(up, ey)
    camera.lookAt(v.copy(camera.position).sub(dir))
    camera.aspect = W / H
    camera.setViewOffset(
      W,
      H,
      W / 2 - (now.fx + now.fw / 2) - ex * scale,
      H / 2 - (now.fy + now.fh / 2) + ey * scale,
      W,
      H,
    )
    camera.updateMatrixWorld()
  }

  const screen = new T.Vector3()
  function project(x, y, z) {
    screen.set(x, y, z).project(camera)
    return [((screen.x + 1) / 2) * canvas.clientWidth, ((1 - screen.y) / 2) * canvas.clientHeight]
  }
  function put(el, [x0, y0], [x1, y1]) {
    const s = el.style
    s.setProperty('--ax', x0.toFixed(1) + 'px')
    s.setProperty('--ay', y0.toFixed(1) + 'px')
    s.setProperty('--aw', (x1 - x0).toFixed(1) + 'px')
    s.setProperty('--ah', (y1 - y0).toFixed(1) + 'px')
  }
  const spot = new T.Vector3(),
    yAxis = new T.Vector3(0, 1, 0)
  function follow() {
    for (const a of anchors) {
      if (a.kind === 'mirror') {
        const k = MIRROR.size / 2
        put(
          a.el,
          project(MIRROR.x - k, MIRROR.y + k, MIRROR.z),
          project(MIRROR.x + k, MIRROR.y - k, MIRROR.z),
        )
      } else if (a.kind === 'board') {
        const { x, y, z } = room.board.position
        put(
          a.el,
          project(x - BOARD.w / 2, y + BOARD.h / 2 + 0.2, z),
          project(x + BOARD.w / 2, y + BOARD.h / 2 + 0.02, z),
        )
      } else if (a.kind === 'style') {
        const p = room.pictures.find((p) => p.id === a.name)
        if (!p) continue
        const k = p.group.scale.x / 2
        p.group.getWorldPosition(v)
        put(a.el, project(v.x - k, v.y + k, v.z + 0.05), project(v.x + k, v.y - k, v.z + 0.05))
      } else if (a.kind === 'prop') {
        const p = room.props[a.name]
        const [x, y] = project(p.anchor.x, p.anchor.y, p.anchor.z)
        // Labels stay whole at the edges of the screen, or leave with the prop.
        const half = a.el.offsetWidth / 2 + 6,
          w = canvas.clientWidth
        const edge = x > -20 && x < w + 20 ? T.MathUtils.clamp(x, half, w - half) : x
        put(a.el, [edge, y], [edge, y])
      } else if (a.kind === 'tv') {
        const { min: a0, max: b0 } = room.screen
        put(a.el, project(a0.x, b0.y, a0.z), project(b0.x, a0.y, a0.z))
      } else if (a.kind === 'talk') {
        const [x, y] = project(-0.3, 1.95, -0.1)
        put(a.el, [x, y], [x, y])
      } else if (a.kind === 'leader') {
        spot.copy(spots[a.name])
        if (a.name === 'sides' || a.name === 'skin') {
          // Use whichever side of the head faces us.
          const facing = sin(cast.guest.rotation.y)
          spot.x *= abs(facing) > 0.3 ? -Math.sign(facing) : -1
        }
        spot.applyAxisAngle(yAxis, cast.guest.rotation.y).add(pivot)
        const hidden = spot.z - pivot.z < -0.045
        const [x, y] = project(spot.x, spot.y, spot.z)
        if (!a.card) continue
        const c = a.card,
          left = c.x + c.w / 2 < x
        const from = [left ? c.x + c.w : c.x, c.y + min(c.h / 2, 34)]
        const bend = from[0] + (x - from[0]) * 0.45
        a.el.setAttribute(
          'd',
          `M${from[0].toFixed(1)} ${from[1].toFixed(1)}H${bend.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`,
        )
        a.el.style.setProperty('--px', x.toFixed(1) + 'px')
        a.el.parentElement.classList.toggle('behind', hidden)
        const dot = a.el.nextElementSibling
        dot.setAttribute('cx', x.toFixed(1))
        dot.setAttribute('cy', y.toFixed(1))
      }
    }
  }

  // In from the door, round to the front of the chair, and down.
  function path(s) {
    const from = tall ? [0.95, 0.75] : [1.05, 1.5]
    const go = smooth(0, 1.35, s),
      sit = smooth(1.75, SIT, s)
    const x = from[0] + (pivot.x - from[0]) * go,
      z = from[1] + (0.5 - from[1]) * smooth(0, 1.2, s)
    const pace = 1 - smooth(1.2, 1.5, s)
    const heading = -PI + Math.atan2(from[0] - pivot.x, from[1] - 0.5)
    // Steps follow the floor, and the last one brings both feet together.
    const step = -Math.hypot(x - pivot.x, z - 0.5) / STRIDE
    return {
      x,
      // The hips are lowest when the feet are furthest apart.
      y: 0.24 * (1 - sit) - 0.05 * sin(step) ** 2 * pace,
      z: z + (pivot.z - z) * sit,
      yaw: heading * (1 - smooth(1.05, 1.75, s)),
      sit,
      step,
      pace,
    }
  }

  const stance = makeStance()
  function advance(dt) {
    t += dt
    const { page, busy } = state
    // Somebody comes in with a new photo, sits down and gets the cape.
    if (seated !== state.seated) {
      entry = seated !== null && state.seated && playing && page === 'style' ? 0.001 : 0
      seated = state.seated
    }
    if (entry) entry += dt
    if (entry > ARRIVE || page !== 'style' || busy) entry = 0
    const walk = entry ? path(entry) : null
    // The finished cut: a look in the mirror, a turn to the room, no cape.
    const finished = page === 'barber' && state.step === 4
    if (!finished) reveal = 0
    else reveal = playing ? reveal + dt : 9
    const about = finished ? 2.78 * (1 - smooth(1.1, 2.5, reveal)) : 0
    if (!dragging) spin = damp(spin, 0, dragged ? 0.25 : 3, dt)
    turn = damp(turn, turnFor(), 4, dt)
    // Then show both sides, slowly.
    const sway = finished && !state.field ? 0.55 * sin((reveal - 2.5) * 0.6) * smooth(2.5, 4, reveal) : 0
    const angle = turn + spin + about * smooth(0, 0.6, reveal) + sway
    const cutting = busy || (page === 'barber' && state.step > 0 && state.step < 4 && !state.field)
    const near =
      page === 'style' ? 0.8 : page === 'preview' ? 1 : page === 'barber' ? (finished ? 0.7 : 1) : 0.7
    ;({ work, step } = stance(cutting, near, dt))
    talk = damp(talk, state.talking ? 1 : 0, 6, dt)
    slide = damp(slide, page === 'style' && !busy && !tall ? 1 : 0, 3.6, dt)
    if (grow < 1) {
      grow = min(1, grow + dt / pace)
      cast.hair.progress(grow)
    }
    cast.guest.visible = !!state.seated
    cast.update(t, pivot, {
      work,
      turn: angle,
      step,
      talk,
      face: 0.28 * (1 - work),
      walk,
      cape: entry ? smooth(SIT + 0.15, ARRIVE, entry) : 1 - smooth(1.3, 1.9, reveal),
      glad: finished ? smooth(1.9, 2.8, reveal) : 0,
    })
    chair.rotation.y = angle
    clippings(t, pivot, work > 0.8)
    room.tripod.visible = page === 'photo'
    const [ax, az] = BOARD.parked,
      [bx, bz] = BOARD.near
    room.board.position.x = ax + (bx - ax) * slide
    room.board.position.z = az + (bz - az) * slide
    room.board.visible = !!state.seated || slide > 0.01
    const place = layout(state.list || [])
    for (const p of room.pictures) {
      const i = (state.list || []).indexOf(p.id)
      const [x, y, size] = i < 0 ? [p.group.position.x, p.group.position.y, 0.001] : place(i)
      const lit = p.id === state.hover
      p.group.visible = size > 0.01 || p.group.scale.x > 0.02
      p.group.position.x = damp(p.group.position.x, x, 7, dt)
      p.group.position.y = damp(p.group.position.y, y, 7, dt)
      p.group.position.z = damp(p.group.position.z, lit ? 0.05 : 0, 10, dt)
      p.group.scale.setScalar(damp(p.group.scale.x, size * (lit ? 1.04 : 1), 9, dt))
      const picked = p.id === state.selected
      p.timber.color.setHex(picked ? 0xd19a3c : lit ? 0x7a3a1c : 0x2a130a)
      p.timber.metalness = picked ? 0.7 : 0
    }
    for (const [k, p] of Object.entries(room.props))
      p.marker.visible = k !== 'monty' && !busy && !!state.markers?.includes(k)
    room.update(t)
  }

  function draw(dt = 0) {
    if (dead) return
    advance(dt)
    aimCamera(dt)
    lighting.render(scene)
    follow()
  }
  /** With motion paused, a change of scene is a cut instead of a move. */
  function settle() {
    first = true
    entry = 0
    reveal = 9
    grow = 1
    cast.hair.progress(1)
    draw(8)
    t -= 8
    draw(0)
  }
  // Slower computers get fewer pixels, then fewer frames, so that the
  // controls always answer at once.
  let quality = 1,
    slow = 0,
    quick = 0
  function tick(time) {
    if (!playing || !visible || document.hidden || dead) return
    id = requestAnimationFrame(tick)
    const gap = time - last
    // A dialog covers the shop, except for the plan next to the customer.
    const covered = document.querySelector('dialog[open]:not(.aside)')
    // A phone lies on the counter for most of a real haircut.
    if (state.visit && !entry && time - rest > IDLE) return
    if (gap < (covered ? 160 : quality < 0.4 ? 90 : 1000 / 34)) return
    draw(min(gap * 0.001, 0.09))
    last = time
    if (covered) return
    if (gap > 62) slow++
    else quick++
    if (slow + quick < 14) return
    if (slow > 9 && quality > 0.3) {
      quality *= 0.72
      resize()
    }
    slow = quick = 0
  }
  function wake() {
    rest = performance.now()
  }
  function sync() {
    wake()
    cancelAnimationFrame(id)
    last = performance.now()
    if (playing && visible && !document.hidden && !dead) id = requestAnimationFrame(tick)
  }
  function motion(e) {
    playing = e.detail
    sync()
    if (!playing) settle()
  }

  // Pointing at things.
  const ray = new T.Raycaster(),
    spotted = new T.Vector2(),
    hit = new T.Vector3()
  let dragging = null,
    dragged = false,
    hovered = null
  function under(e) {
    if (!state.markers?.length || state.busy) return null
    const box = canvas.getBoundingClientRect()
    spotted.set(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2)
    ray.setFromCamera(spotted, camera)
    let best = null,
      near = Infinity
    for (const k of state.markers) {
      if (!ray.ray.intersectBox(room.props[k].box, hit)) continue
      const d = hit.distanceTo(camera.position)
      if (d < near) {
        near = d
        best = k
      }
    }
    return best
  }
  function point(k) {
    if (k === hovered) return
    hovered = k
    canvas.style.cursor = k ? 'pointer' : state.seated ? 'grab' : ''
    onHover?.(k)
  }
  function move(e) {
    if (e.pointerType === 'touch' && !e.isPrimary) return
    const box = canvas.getBoundingClientRect()
    if (dragging) {
      const dx = e.clientX - dragging.x
      if (abs(dx) > 5) dragging.moved = dragged = true
      if (dragging.moved && state.seated) {
        spin = dragging.spin + dx * 0.0085
        canvas.style.cursor = 'grabbing'
        if (!playing) draw()
      }
      return
    }
    if (e.target === canvas) point(under(e))
    if (!playing || e.pointerType === 'touch') return
    pointer.x = T.MathUtils.clamp(((e.clientX - box.x) / box.width - 0.5) * 2, -1, 1)
    pointer.y = T.MathUtils.clamp((0.5 - (e.clientY - box.y) / box.height) * 2, -1, 1)
  }
  function press(e) {
    if (e.button || !e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    dragging = { x: e.clientX, spin, moved: false }
  }
  function release(e) {
    const was = dragging
    dragging = null
    canvas.style.cursor = state.seated ? 'grab' : ''
    if (was && !was.moved && e.type === 'pointerup') {
      const k = under(e)
      if (k) onPick(k)
    }
  }
  function leave() {
    pointer.x = pointer.y = 0
    point(null)
  }

  let width = 0,
    height = 0
  function resize() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight
    if (!W || !H) return
    // Integrated graphics keep up with about two million pixels.
    const ratio =
      min(
        T.MathUtils.clamp(window.devicePixelRatio || 1, 1, 1.75),
        Math.sqrt((small ? 1.1e6 : 1.9e6) / (W * H)),
      ) * quality
    const w = round(W * ratio),
      h = round(H * ratio)
    if (w !== canvas.width || h !== canvas.height) renderer.setSize(w, h, false)
    if (W !== width || H !== height) first = true
    width = W
    height = H
    measure()
    if (playing) draw()
    else settle()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  // Panels grow with translations and longer advice.
  let queued = 0
  function remeasure() {
    cancelAnimationFrame(queued)
    queued = requestAnimationFrame(() => {
      if (dead) return
      measure()
      if (!playing) settle()
    })
  }
  const panels = new ResizeObserver(remeasure)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  observer.observe(canvas)
  function lost(event) {
    event.preventDefault()
    cancelAnimationFrame(id)
    onLost()
  }
  function restored() {
    resize()
    onReady()
    sync()
  }
  const listeners = [
    [document, 'pointerdown', wake, true],
    [document, 'pointermove', wake, true],
    [document, 'keydown', wake, true],
    [canvas, 'webglcontextlost', lost],
    [canvas, 'webglcontextrestored', restored],
    [stage, 'pointermove', move],
    [stage, 'pointerleave', leave],
    [canvas, 'pointerdown', press],
    [canvas, 'pointerup', release],
    [canvas, 'pointercancel', release],
    [stage, 'scroll', remeasure, true],
    [document, 'visibilitychange', sync],
    [window, 'cutsync:motion', motion],
  ]
  for (const [target, name, fn, capture] of listeners) target.addEventListener(name, fn, capture)

  return {
    async start() {
      measure()
      advance(0)
      aimCamera(0)
      // Hidden parts are needed later, so prepare them too.
      await lighting.prepare(scene)
      if (dead) return
      onProgress?.(1)
      resize()
      onReady()
      sync()
    },
    /** Everything the scene needs to know about the visit. */
    set(next) {
      const before = state
      state = next
      wake()
      if (before.page !== next.page || before.field !== next.field || before.step !== next.step) {
        dragged = false
        point(null)
      }
      if (next.look && cast.hair.aim(next.look)) {
        pace = next.busy ? 2.1 : next.page === 'style' ? 0.55 : 1
        grow = 0
        cast.hair.progress(0)
      }
      panels.disconnect()
      for (const el of stage.querySelectorAll('.stageArea, [data-tag]')) panels.observe(el)
      remeasure()
    },
    dispose() {
      dead = true
      cancelAnimationFrame(id)
      cancelAnimationFrame(queued)
      resizeObserver.disconnect()
      panels.disconnect()
      observer.disconnect()
      for (const [target, name, fn, capture] of listeners) target.removeEventListener(name, fn, capture)
      cast.hair.dispose()
      const materials = new Set(),
        skeletons = new Set()
      scene.traverse((obj) => {
        obj.geometry?.dispose()
        if (obj.skeleton) skeletons.add(obj.skeleton)
        if (obj.material) materials.add(obj.material)
      })
      for (const skeleton of skeletons) skeleton.dispose()
      for (const mat of materials) {
        for (const val of Object.values(mat)) if (val?.isTexture) val.dispose()
        mat.dispose()
      }
      key.shadow.dispose()
      lighting.dispose()
      envMap.dispose()
      renderer.dispose()
    },
  }
}
