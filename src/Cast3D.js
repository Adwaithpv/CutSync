import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { makeArms } from './BarberArms3D'
import { fabric, swatch } from './Fabric3D'
import { eyeMaterial, fleshMaterial, makeEye } from './Flesh3D'
import { hairVolume, makeStrands } from './Strands3D'
import { asset } from './runtime'

const { sin, cos, PI } = Math

async function texture(path, colour) {
  const map = await new T.TextureLoader().loadAsync(asset(path))
  map.flipY = false
  map.anisotropy = 4
  if (colour) map.colorSpace = T.SRGBColorSpace
  return map
}

async function load(name) {
  const [gltf, skin, relief] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset(`salon/cast/${name}.glb`)),
    texture(`salon/cast/${name}-skin.webp`, true),
    texture(`salon/cast/${name}-relief.webp`),
  ])
  const root = gltf.scene
  const part = (k) => root.getObjectByName(k)
  const info = root.userData
  // Blender's texture origin is the lower left corner.
  for (const map of [skin, relief]) {
    map.repeat.set(1, -1)
    map.offset.set(0, 1)
  }
  part('face').material = fleshMaterial({ bumpMap: relief, bumpScale: 0.9 }, { map: skin })
  return { root, part, info }
}

function dressHead({ root, part, info }, look, eyes, small) {
  const head = part('head')
  const points = part('hair')
  points.removeFromParent()
  const hair = makeStrands(points, {
    centre: info.hairCentre,
    copies: small ? 1 : 2,
    thick: small ? 0.0004 : 0.00026,
    ...look,
  })
  const volume = hairVolume(points, info.hairCentre)
  head.add(hair, volume)
  points.geometry.dispose()
  const turn = new T.Quaternion(...info.eyeTurn)
  const balls = info.eyes.map((at) => {
    const socket = new T.Group()
    socket.position.set(...at)
    socket.quaternion.copy(turn)
    const eye = makeEye(info.eyeRadius, eyes)
    socket.add(eye)
    head.add(socket)
    return eye
  })
  root.traverse((o) => {
    if (!o.isMesh || o === hair || o === volume) return
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
  })
  const face = part('face')
  const morph = (name, value) => {
    face.morphTargetInfluences[face.morphTargetDictionary[name]] = value
  }
  return {
    head,
    neck: part('neck'),
    express(t, offset, beat) {
      const phase = ((t + offset) % beat) - 1.56
      const blink = 1 - T.MathUtils.smoothstep(Math.abs(phase), 0.019, phase < 0 ? 0.092 : 0.157)
      morph('blinkRight', blink)
      morph('blinkLeft', blink)
      morph('smile', 0.22 + 0.2 * sin(t * 1.34 + offset) + 0.08 * sin(t * 3.4))
      morph('brows', 0.75 * Math.max(0, sin(t * 1.46 + offset)) ** 5)
    },
    gaze(yaw, pitch) {
      balls.forEach((b, i) => b.rotation.set(-pitch, yaw + (i ? -0.025 : 0.025), 0, 'YXZ'))
    },
  }
}

export async function loadCast({ small = false } = {}) {
  const [barber, guest] = await Promise.all([load('monty'), load('customer')])
  const eyes = eyeMaterial()
  const monty = dressHead(barber, { color: 0x120f0e, sheen: 0x58483e }, eyes, small)
  const client = dressHead(guest, { color: 0x120e0c, sheen: 0x57443a }, eyes, small)

  const cotton = fabric('cotton')
  const [skinMap, skinRelief] = swatch('skin')
  const arms = barber.part('arms')
  arms.material = fleshMaterial(
    {
      map: skinMap,
      bumpMap: skinRelief,
      bumpScale: 0.5,
      roughness: 0.52,
      color: new T.Color().setRGB(...barber.info.tone, T.SRGBColorSpace),
    },
    { tint: true },
  )
  for (const k of ['shirt', 'cuffR', 'cuffL', 'cotton']) barber.part(k).material = cotton
  for (const k of ['silk', 'denim', 'terry', 'wool']) barber.part(k).material = fabric(k)
  const linen = fabric('linen')
  guest.part('cape').material = linen
  guest.part('band').material = fabric('cotton', { color: 0xdcc6a0 })
  guest.part('strip').material = cotton

  const bones = {}
  for (const name of ['body', 'neck', 'head']) bones[name] = barber.part(name)
  for (const s of 'RL')
    for (const j of ['upper', 'lower', 'twist', 'hand', 'thumb1', 'index', 'little'])
      bones[s + '_' + j] = barber.part(s + '_' + j)
  tieThread(barber.info.arms.R, bones.R_twist, arms.geometry.attributes.position)
  const tools = makeArms({ bones, arms: barber.info.arms })
  tools.root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  barber.root.add(tools.root)
  addHardware(barber)

  const target = new T.Vector3(),
    pivot = new T.Vector3(...guest.info.pivot)
  const headHome = client.head.position.clone()
  const lean = new T.Vector3()
  return {
    barber: barber.root,
    guest: guest.root,
    /** place: where the head pivot of the customer sits in the room. */
    update(t, place) {
      const nod = sin(t * 1.65),
        look = 0.5 + 0.5 * sin(t * 0.84)
      // Breathing lifts the cape a little. The head turns on the neck.
      guest.root.position.set(place.x, 0, place.z)
      guest.root.rotation.y = -0.044 + 0.043 * cos(0.8 * t)
      client.neck.rotation.set(0.014 * nod, -0.05 * look + 0.02, -0.018 + 0.014 * sin(t * 1.07), 'YXZ')
      client.head.rotation.set(
        -0.045 + 0.025 * nod,
        -0.03 - 0.085 * look,
        -0.02 + 0.02 * sin(t * 1.07),
        'YXZ',
      )
      client.head.position.copy(headHome)
      const breath = 0.5 + 0.5 * sin(1.57 * t)
      guest.part('cape').scale.set(1 + 0.004 * breath, 1 + 0.0015 * breath, 1 + 0.007 * breath)

      const action = 0.5 + 0.5 * cos((2 * PI * t) / 6.6 - 0.44)
      const shift = 0.016 * action - 0.007
      lean.set(shift, 0.002 * sin(t * 2.3), shift * 0.7)
      barber.root.position.copy(lean)
      monty.neck.rotation.set(-0.05 + 0.05 * action, -0.06 + 0.07 * action, 0, 'YXZ')
      monty.head.rotation.set(
        -0.06 + 0.06 * action + 0.028 * sin(2.32 * t),
        -0.05 + 0.1 * action,
        -0.03 + 0.04 * sin(t * 1.23),
        'YXZ',
      )
      target.set(place.x, pivot.y + 0.0027 * nod, place.z).sub(lean)
      tools.update(t, target)

      // Short saccades: Monty tracks the blade, the customer the mirror.
      const sweep = Math.tanh(5 * sin(t * 1.04 + 0.7))
      monty.gaze(0.27 + 0.05 * sweep, -0.24 + 0.04 * sin(t * 1.61))
      const second = Math.tanh(5 * sin(t * 1.04 + 1.7))
      client.gaze(0.04 + 0.09 * second, 0.015 + 0.03 * second)
      monty.express(t, 0, 4.21)
      client.express(t, 1, 5.12)
    },
  }
}

/** The red thread on Monty's wrist, wound twice and knotted. */
function tieThread(arm, bone, skin) {
  const wrist = new T.Vector3(...arm.wrist),
    elbow = new T.Vector3(...arm.elbow)
  const y = new T.Vector3().subVectors(elbow, wrist).normalize()
  const hand = new T.Quaternion(...arm.hand)
  const x = new T.Vector3(0, 1, 0).applyQuaternion(hand)
  x.addScaledVector(y, -x.dot(y)).normalize()
  const z = new T.Vector3().crossVectors(x, y)
  const red = new T.MeshStandardMaterial({ color: 0xa81d12, roughness: 0.8 })
  bone.updateWorldMatrix(true, false)
  const at = bone.worldToLocal(wrist.clone().addScaledVector(y, 0.045))
  // Measure the forearm where the thread lies, so that it rests on the skin.
  const bins = 24,
    girth = new Float32Array(bins),
    p = new T.Vector3()
  const centre = wrist.clone().addScaledVector(y, 0.045)
  for (let i = 0; i < skin.count; i++) {
    p.fromBufferAttribute(skin, i).sub(centre)
    if (Math.abs(p.dot(y)) > 0.012 || p.length() > 0.06) continue
    const a = Math.atan2(p.dot(z), p.dot(x)),
      k = Math.round((a / (2 * PI)) * bins + bins) % bins
    for (const j of [k - 1, k, k + 1])
      girth[(j + bins) % bins] = Math.max(girth[(j + bins) % bins], Math.hypot(p.dot(x), p.dot(z)))
  }
  const radius = (a) => {
    const k = ((a / (2 * PI)) * bins + bins) % bins,
      i = Math.floor(k)
    return T.MathUtils.lerp(girth[i], girth[(i + 1) % bins], k - i) + 0.0006
  }
  const strand = (fn, n, closed) =>
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        Array.from({ length: n }, (_, i) => fn(i / n)),
        closed,
      ),
      n * 3,
      0.0012,
      6,
      closed,
    )
  const loop = (h, tilt) =>
    strand(
      (s) => {
        const a = s * 2 * PI
        return new T.Vector3()
          .addScaledVector(x, radius(a) * cos(a))
          .addScaledVector(z, radius(a) * sin(a))
          .addScaledVector(y, h + tilt * sin(a + 1))
          .add(at)
      },
      40,
      true,
    )
  for (const g of [loop(0, 0.002), loop(0.0032, 0.0012), loop(0.007, -0.0022)]) {
    const m = new T.Mesh(g, red)
    m.castShadow = m.receiveShadow = true
    bone.add(m)
  }
}

function addHardware({ root, info }) {
  const brass = new T.MeshStandardMaterial({ color: 0xd9a35c, roughness: 0.28, metalness: 0.9 })
  const pearl = new T.MeshPhysicalMaterial({ color: 0xf3e2c4, roughness: 0.3, clearcoat: 0.6 })
  const front = new T.Vector3(...info.front),
    z = new T.Vector3(0, 0, 1)
  const button = new T.LatheGeometry(
    [
      [0.0001, 0.0008],
      [0.0034, 0.0009],
      [0.0044, 0.0019],
      [0.0054, 0.0017],
      [0.0057, 0.0004],
      [0.0055, -0.001],
    ].map(([x, y]) => new T.Vector2(x, y)),
    24,
  ).rotateX(PI / 2)
  for (const at of info.buttons) {
    const m = new T.Mesh(button, pearl)
    m.position.set(...at)
    m.quaternion.setFromUnitVectors(z, front)
    m.castShadow = m.receiveShadow = true
    root.add(m)
  }
  const basis = new T.Matrix4()
  for (const [at, side, along, out] of info.buckles) {
    const frame = new T.Group()
    frame.position.set(...at)
    frame.quaternion.setFromRotationMatrix(
      basis.makeBasis(new T.Vector3(...side), new T.Vector3(...along), new T.Vector3(...out)),
    )
    const w = 0.021,
      h = 0.014
    const path = new T.CatmullRomCurve3(
      [
        [-w, -h + 0.004],
        [-w + 0.004, -h],
        [w - 0.004, -h],
        [w, -h + 0.004],
        [w, h - 0.004],
        [w - 0.004, h],
        [-w + 0.004, h],
        [-w, h - 0.004],
      ].map(([x, y]) => new T.Vector3(x, y, 0.003)),
      true,
      'catmullrom',
      0.3,
    )
    frame.add(new T.Mesh(new T.TubeGeometry(path, 64, 0.0021, 8, true), brass))
    const bar = new T.Mesh(new T.CylinderGeometry(0.0017, 0.0017, 2 * w, 10).rotateZ(PI / 2), brass)
    bar.position.z = 0.004
    const rivet = new T.Mesh(new T.SphereGeometry(0.005, 16, 10).scale(1, 1, 0.45), brass)
    rivet.position.set(0, -0.026, 0.004)
    frame.add(bar, rivet)
    frame.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true
    })
    root.add(frame)
  }
}
