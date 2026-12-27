import * as T from 'three'
import { cuttingPoint } from '../BarberArms3D'
import { asset } from '../runtime'

const { sin, cos } = Math

// Each snip releases a few short curved pieces along the blade path. Thin
// strands flutter down more slowly than a freely falling solid object.
export function makeClippings(scene) {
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
  return (time, head, cutting) => {
    strands.visible = cutting
    if (!cutting) return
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
export async function surroundings() {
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
