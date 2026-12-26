import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { makeHead } from './Head3D'
import { makeChair } from './Chair3D'
import { makeUniform } from './Uniform3D'
import { makeArms } from './BarberArms3D'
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
      const x =
        head.x - 0.125 * cos(theta) - dt * (0.094 + 0.075 * sin(i * 3.1)) + 0.009 * sin(i + dt * 19)
      const y = head.y + 0.165 * sin(theta) - dt * dt * (0.9 + 0.25 * cos(i * 1.74))
      const z = head.z + 0.04 + dt * (0.15 + 0.08 * cos(i))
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

export async function mountStudio(canvas, onReady, onLost) {
  const atlas = await new T.TextureLoader().loadAsync(asset('salon/heads.webp'))
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false, // The lighting pass owns the multisampled target.
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 20)
  const lighting = makeSalonLight(renderer, camera)
  const env = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const envMap = pmrem.fromScene(env, 0.03)
  scene.environment = envMap.texture
  scene.environmentIntensity = 0.26
  pmrem.dispose()
  env.dispose()
  const sky = new T.HemisphereLight(0xd9f1fa, 0xa6775d, 1.08)
  const key = new T.DirectionalLight(0xffedda, 2.16)
  key.position.set(-2.85, 3.58, 2.15)
  key.target.position.set(0, 1.36, 0)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {
    near: 0.4,
    far: 7,
    left: -0.96,
    right: 0.96,
    top: 0.96,
    bottom: -0.96,
  })
  key.shadow.normalBias = 0.0035
  key.shadow.bias = -0.00022
  const rim = new T.DirectionalLight(0xffdfa6, 2.42)
  rim.position.set(-1, 2.6, -1.65)
  const fill = new T.DirectionalLight(0xb9e4ef, 0.43)
  fill.position.set(2.7, 2, 1.2)
  scene.add(sky, key, key.target, rim, fill)
  const chair = makeChair(),
    uniform = makeUniform(atlas),
    arms = makeArms()
  const clippings = makeClippings(scene)
  const monty = makeHead(0, atlas),
    client = makeHead(1, atlas)
  scene.add(chair.root, uniform.root, arms.root, monty.root, client.root)
  chair.root.position.set(0.24, 0, 0.02)
  uniform.root.position.set(-0.31, 0, -0.17)
  uniform.root.rotation.y = 0.48
  const pivot = new T.Vector3(0.24, 1.383, 0.02)
  const armTarget = new T.Vector3()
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
    // Inhale, settle back into the chair, turn slightly toward the mirror.
    const nod = sin(t * 1.65),
      look = 0.5 + 0.5 * sin(t * 0.84)
    chair.root.rotation.y = -0.044 + 0.043 * cos(0.8 * t)
    client.root.position.copy(pivot)
    client.root.position.y += 0.0027 * nod
    client.root.rotation.set(
      -0.085 + 0.043 * nod,
      -0.04 - 0.135 * look,
      -0.052 + 0.04 * sin(t * 1.07),
      'YXZ',
    )
    const action = 0.5 + 0.5 * cos((2 * Math.PI * t) / 6.6 - 0.44)
    const lean = 0.016 * action - 0.007,
      lift = 0.002 * sin(t * 2.3)
    uniform.root.position.set(-0.31 + lean, lift, -0.17 + lean * 0.7)
    arms.root.position.set(lean, lift, lean * 0.7)
    monty.root.position.set(
      -0.296 + 0.017 * action + lean,
      1.693 - 0.007 * action + 0.005 * sin(2.3 * t),
      -0.143 + 0.016 * action,
    )
    monty.root.rotation.set(
      0.163 + 0.115 * action + 0.032 * sin(2.32 * t),
      0.381 + 0.169 * action,
      -0.036 + 0.045 * sin(t * 1.23),
      'YXZ',
    )
    chair.update(t)
    uniform.update(t)
    arms.update(t, armTarget.copy(client.root.position).sub(arms.root.position))
    clippings(t, client.root.position)
    monty.update(t)
    client.update(t)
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
    scene.traverse((obj) => {
      obj.geometry?.dispose()
      if (obj.material) materials.add(obj.material)
    })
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
