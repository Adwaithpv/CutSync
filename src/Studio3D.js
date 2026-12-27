import * as T from 'three'
import { loadCast } from './Cast3D'
import { cuttingPoint } from './BarberArms3D'
import { makeChair } from './Chair3D'
import { makeSalonLight } from './SalonLight'
import { asset } from './runtime'

const { sin, cos } = Math

// Each snip releases a few short curved pieces along the blade path. Thin
// strands flutter down more slowly than a freely falling solid object.
function makeClippings(scene) {
  const count = 30,
    positions = new Float32Array(count * 4 * 3)
  const geometry = new T.BufferGeometry()
  const attr = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', attr)
  const strands = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0x1b100a,
      transparent: true,
      opacity: 0.77,
      depthWrite: false,
    }),
  )
  strands.frustumCulled = false
  scene.add(strands)
  const origin = new T.Vector3()
  return (time, head) => {
    const cycle = (time + 0.89) % 6.6
    let n = 0
    for (let i = 0; i < count; i++) {
      const start = 0.265 + Math.floor(i / 5) / 2.1 + 0.012 * (i % 5)
      const dt = cycle - start
      if (dt < 0 || dt > 0.65) continue
      const q = start / 3,
        theta =
          0.29 +
          0.57 * q * q * (3 - 2 * q) +
          0.05 * sin((time - dt) * 1.51) +
          0.045 * sin(0.46 * (time - dt))
      const angle = i * 3 + dt * (14 + 3 * sin(i))
      cuttingPoint(origin, theta, time - dt).add(head)
      const x = origin.x - dt * (0.094 + 0.075 * sin(i * 3.1)) + 0.009 * sin(i + dt * 19)
      const y = origin.y - dt * dt * (0.9 + 0.25 * cos(i * 1.74))
      const z = origin.z + dt * (0.15 + 0.08 * cos(i))
      const len = (0.006 + 0.003 * sin(i * 22)) * Math.min(1, (0.65 - dt) * 6)
      attr.setXYZ(n++, x - len * cos(angle), y - len * sin(angle), z)
      attr.setXYZ(n++, x, y, z)
      attr.setXYZ(n++, x, y, z)
      attr.setXYZ(n++, x + len * cos(angle + 0.4), y + len * sin(angle + 0.4), z + 0.001)
    }
    geometry.setDrawRange(0, n)
    attr.needsUpdate = true
  }
}

/** The painted room, wrapped around the figures, so that chrome, eyes and
 * skin reflect the same green walls, tube light and window. */
async function surroundings() {
  const image = await new T.ImageLoader().loadAsync(asset('salon/panorama.webp'))
  const size = document.createElement('canvas')
  size.width = 512
  size.height = 256
  const c = size.getContext('2d')
  c.drawImage(image, 128, 20, 256, 200)
  // The unseen half mirrors the wall. Edges meet on either side.
  c.save()
  c.scale(-1, 1)
  c.drawImage(image, -128, 20, 256, 200)
  c.drawImage(image, -640, 20, 256, 200)
  c.restore()
  c.fillStyle = '#d8d2bd'
  c.fillRect(0, 0, 512, 24)
  c.fillStyle = '#3a2416'
  c.fillRect(0, 214, 512, 42)
  // Daylight falls through the shutters on the left, ahead of the chair.
  const window_ = c.createRadialGradient(0, 78, 4, 0, 78, 46)
  window_.addColorStop(0, '#fff6df')
  window_.addColorStop(0.55, '#ffe9b9')
  window_.addColorStop(1, '#ffe9b900')
  c.fillStyle = window_
  c.fillRect(0, 20, 60, 130)
  const map = new T.CanvasTexture(size)
  map.colorSpace = T.SRGBColorSpace
  map.mapping = T.EquirectangularReflectionMapping
  return map
}

export async function mountStudio(canvas, onReady, onLost) {
  const small = window.matchMedia('(max-width: 700px)').matches
  // Fall back immediately on devices without WebGL 2, before downloading
  // the two rigs or expanding the hair guides into strands.
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false, // The lighting pass owns the multisampled target.
    powerPreference: 'high-performance',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  const [cast, room] = await Promise.all([loadCast({ small }), surroundings()])
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20)
  const lighting = makeSalonLight(renderer, camera)
  const pmrem = new T.PMREMGenerator(renderer)
  const envMap = pmrem.fromEquirectangular(room)
  scene.environment = envMap.texture
  scene.environmentIntensity = 0.5
  pmrem.dispose()
  room.dispose()
  const sky = new T.HemisphereLight(0xf3f0e6, 0xa6775d, 0.95)
  const key = new T.DirectionalLight(0xffe9cc, 2.75)
  key.position.set(-2.85, 3.58, 2.15)
  key.target.position.set(0, 1.36, 0)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, {
    near: 0.4,
    far: 7,
    left: -0.96,
    right: 0.96,
    top: 0.96,
    bottom: -0.96,
  })
  key.shadow.normalBias = 0.009
  key.shadow.bias = -0.00022
  const rim = new T.DirectionalLight(0xffdfa6, 2.42)
  rim.position.set(-1, 2.6, -1.65)
  const fill = new T.DirectionalLight(0xe6eee4, 0.95)
  fill.position.set(2.1, 1.9, 2.6)
  scene.add(sky, key, key.target, rim, fill)
  // The hair is lit by its own shader, from the same lamps.
  scene.userData.lights = { key, rim, fill, sky }
  const chair = makeChair()
  const clippings = makeClippings(scene)
  scene.add(chair, cast.barber, cast.guest)
  chair.position.set(0.24, 0, 0.02)
  const pivot = new T.Vector3(0.24, 1.383, 0.02)
  const center = new T.Vector3(0, 1.449, 0)
  let x = 0,
    y = 0,
    aimX = 0,
    aimY = 0,
    t = 0.98,
    last = 0,
    id = 0,
    visible = true,
    dead = false,
    close = 0
  let playing = document.documentElement.dataset.motion !== 'paused'
  const stage = canvas.closest('.shopScene')
  const draw = (dt = 0) => {
    t += dt
    const follow = 1 - Math.exp(-dt * 5)
    x += (aimX - x) * follow
    y += (aimY - y) * follow
    const angle = x * 0.255 + 0.035 * sin(0.51 * t)
    close += (Number(stage.dataset.close === 'true') - close) * (playing ? follow : 1)
    const distance = 3.15 - 0.6 * close
    center.y = 1.449 + 0.065 * close
    center.x = 0.03 * close
    camera.position.set(
      distance * sin(angle),
      1.478 + 0.19 * y + 0.016 * cos(0.65 * t),
      distance * cos(angle),
    )
    camera.lookAt(center)
    cast.update(t, pivot)
    chair.rotation.y = cast.guest.rotation.y
    clippings(t, pivot)
    lighting.render(scene)
  }
  function tick(now) {
    if (!playing || !visible || document.hidden || dead) return
    id = requestAnimationFrame(tick)
    if (now - last < 1000 / 32) return
    draw(Math.min((now - last) * 0.001, 0.09))
    last = now
  }
  function sync() {
    cancelAnimationFrame(id)
    last = performance.now()
    if (playing && visible && !document.hidden && !dead) id = requestAnimationFrame(tick)
  }
  function motion(e) {
    playing = e.detail
    sync()
  }
  function pointer(e) {
    if (!playing || (e.pointerType === 'touch' && !e.isPrimary)) return
    const rect = canvas.getBoundingClientRect()
    aimX = T.MathUtils.clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1)
    aimY = T.MathUtils.clamp(0.5 - (e.clientY - rect.top) / rect.height, -0.5, 0.5)
  }
  function reset() {
    aimX = 0
    aimY = 0
  }
  function resize() {
    const n = Math.min(
      1440,
      Math.round(canvas.clientWidth * T.MathUtils.clamp(window.devicePixelRatio || 1, 1.2, 1.65)),
    )
    if (n && n !== canvas.width) renderer.setSize(n, n, false)
    draw()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  const lens = new MutationObserver(() => {
    if (!playing) draw()
  })
  lens.observe(stage, { attributes: true, attributeFilter: ['data-close'] })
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
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  stage.addEventListener('pointermove', pointer)
  stage.addEventListener('pointerleave', reset)
  stage.addEventListener('pointerup', reset)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('cutsync:motion', motion)
  resize()
  onReady()
  sync()
  return () => {
    dead = true
    cancelAnimationFrame(id)
    resizeObserver.disconnect()
    observer.disconnect()
    lens.disconnect()
    stage.removeEventListener('pointermove', pointer)
    stage.removeEventListener('pointerleave', reset)
    stage.removeEventListener('pointerup', reset)
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('cutsync:motion', motion)
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', restored)
    const materials = new Set()
    const skeletons = new Set()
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
  }
}
