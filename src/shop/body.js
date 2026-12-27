import * as T from 'three'
import { fabric } from '../Fabric3D'

// What the customer wears under the cape. It is seen for a moment on the way
// to the chair and again when the cape comes off, always from the front.
const { sin, cos, PI, sign, abs, pow } = Math

// Height, half width, half depth, and how far the ring sits forward.
const rings = [
  [0.6, 0.17, 0.125, -0.03],
  [0.72, 0.168, 0.12, -0.035],
  [0.86, 0.176, 0.12, -0.04],
  [1.0, 0.19, 0.122, -0.045],
  [1.1, 0.198, 0.116, -0.045],
  [1.16, 0.194, 0.1, -0.045],
  [1.2, 0.164, 0.08, -0.042],
  [1.228, 0.112, 0.066, -0.036],
  [1.25, 0.072, 0.06, -0.03],
]

function loft(list, segments = 48) {
  const curve = (k) => new T.CatmullRomCurve3(list.map((r) => new T.Vector3(r[0], r[k], 0)))
  const w = curve(1),
    d = curve(2),
    f = curve(3)
  const rows = 40,
    pos = [],
    uv = [],
    index = []
  for (let i = 0; i <= rows; i++) {
    const u = i / rows,
      a = w.getPoint(u),
      b = d.getPoint(u),
      c = f.getPoint(u)
    for (let j = 0; j <= segments; j++) {
      const at = (j / segments) * PI * 2,
        x = sin(at),
        z = cos(at)
      // Loose cloth folds towards the waist.
      const fold = 1 + 0.02 * (1 - u) * sin(at * 7 + u * 5) + 0.012 * sin(at * 3 - u * 11)
      pos.push(
        a.y * sign(x) * pow(abs(x), 0.86) * fold,
        a.x,
        b.y * sign(z) * pow(abs(z), 0.86) * fold + c.y,
      )
      uv.push((j / segments) * 3, u * 2)
      if (i < rows && j < segments) {
        const k = i * (segments + 1) + j
        index.push(k, k + 1, k + segments + 1, k + 1, k + segments + 2, k + segments + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function makeShirt(skin) {
  const root = new T.Group()
  const cloth = fabric('cotton', { color: 0x5f8ba3 })
  cloth.side = T.DoubleSide
  const trim = new T.MeshStandardMaterial({ color: 0xe9dfc8, roughness: 0.6 })
  const add = (geometry, mat) => {
    // Cloth reads its contact shadow from the vertex colours. Here all is open.
    const open = new Float32Array(geometry.getAttribute('position').count * 3).fill(1)
    geometry.setAttribute('color', new T.BufferAttribute(open, 3))
    const mesh = new T.Mesh(geometry, mat)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  add(loft(rings), cloth)
  // An open collar and the placket with its buttons.
  for (const s of [-1, 1]) {
    const shape = new T.Shape()
    shape.moveTo(0, 0)
    shape.quadraticCurveTo(0.05, 0.022, 0.07, 0.036)
    shape.lineTo(0.052, -0.022)
    shape.lineTo(0.012, -0.056)
    shape.closePath()
    const wing = add(
      new T.ExtrudeGeometry(shape, { depth: 0.003, bevelSize: 0.0016, bevelThickness: 0.0016 }),
      cloth,
    )
    wing.position.set(s * 0.004, 1.213, 0.05)
    wing.rotation.set(-0.62, s * 0.42, 0)
    wing.scale.x = s
  }
  for (let i = 0; i < 4; i++) {
    const button = add(new T.CylinderGeometry(0.0052, 0.0052, 0.003, 18).rotateX(PI / 2), trim)
    button.position.set(0, 1.12 - i * 0.085, 0.0765 + 0.002 * i)
  }
  // Sleeves to the elbow, then forearms on the rests of the chair.
  const flesh = new T.MeshStandardMaterial({
    color: new T.Color().setRGB(...skin, T.SRGBColorSpace),
    roughness: 0.6,
  })
  for (const s of [-1, 1]) {
    const line = (points, r, mat, n = 24) =>
      add(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x * s, y, z))),
          n,
          r,
          20,
        ),
        mat,
      )
    const cap = add(new T.SphereGeometry(0.063, 28, 20), cloth)
    cap.position.set(0.176 * s, 1.137, -0.042)
    line([[0.17, 1.14, -0.042], [0.215, 1.06, -0.035], [0.238, 0.96, -0.005], [0.245, 0.9, 0.03]], 0.056, cloth) // prettier-ignore
    line(
      [
        [0.244, 0.915, 0.02],
        [0.25, 0.865, 0.1],
        [0.245, 0.852, 0.24],
      ],
      0.034,
      flesh,
    )
    const hand = add(new T.SphereGeometry(1, 22, 16).scale(0.036, 0.022, 0.058), flesh)
    hand.position.set(0.242 * s, 0.85, 0.28)
  }
  return root
}
