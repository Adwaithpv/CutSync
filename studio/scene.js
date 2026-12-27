// Both figures without the room, on a transparent canvas. `fallback.mjs` films
// them for browsers that cannot draw the shop itself.
import * as T from 'three'
import { loadCast } from '/src/Cast3D.js'
import { makeChair } from '/src/Chair3D.js'
import { makeSalonLight } from '/src/SalonLight.js'
import { styleLook } from '/src/shop/look.js'
import { makeClippings, surroundings } from '/src/shop/surroundings.js'

const { sin, cos } = Math

/** Returns a function that draws the scene at a time in seconds. */
export async function mountStudio(canvas, size) {
  const [cast, room] = await Promise.all([loadCast(), surroundings()])
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false })
  renderer.setSize(size, size, false)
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
  key.shadow.mapSize.setScalar(2048)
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
  chair.userData.legs.visible = false
  const clippings = makeClippings(scene)
  scene.add(chair, cast.barber, cast.guest)
  chair.position.set(0.24, 0, 0.02)
  const pivot = new T.Vector3(0.24, 1.383, 0.02)
  const center = new T.Vector3(0, 1.449, 0)
  cast.hair.aim(styleLook({ id: 'crop' }))
  cast.hair.progress(1)
  return (t) => {
    const angle = 0.035 * sin(0.51 * t)
    camera.position.set(3.15 * sin(angle), 1.478 + 0.016 * cos(0.65 * t), 3.15 * cos(angle))
    camera.lookAt(center)
    cast.update(t, pivot)
    chair.rotation.y = cast.guest.rotation.y
    clippings(t, pivot, true)
    lighting.render(scene)
  }
}
