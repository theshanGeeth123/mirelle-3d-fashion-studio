import * as T from 'three'
import { type Wear } from './catalog'
import { vec, type TailorRig } from './rig'
import { Surface } from './surface'

// Cut two mirrored panels, their narrow piping, a square cape and a folded scarf.
// All points start in the shirt's bind frame. Each layer samples the cloth underneath.
export function sailor(
  r: TailorRig,
  w: Wear,
  shirt: T.BufferGeometry,
  tag: string,
  cloth: T.MeshPhysicalMaterial,
) {
  const m = w.colors[tag]
  const face = new Surface(-1.84, 2, 3.68, 3.54, 42)
  face.stamp(shirt.attributes.position.array, shirt.index!.array)
  const dark = m.trim || '#21334c'
  const collar = new T.MeshStandardMaterial({ color: dark, side: T.DoubleSide, roughness: 0.69 })
  const pearl = new T.MeshStandardMaterial({
    color: dark.toLowerCase() === '#f1ebe1' ? '#192640' : '#f3e9d6',
    side: T.DoubleSide,
    roughness: 0.63,
  })
  const top = r.joints[2].y
  function panel(fun: (u: number, v: number) => T.Vector3, material: T.Material, nx = 18, ny = 35) {
    const coords: number[] = [],
      indices: number[] = [],
      uv: number[] = []
    for (let row = 0; row <= ny; row++)
      for (let col = 0; col <= nx; col++) {
        const u = col / nx,
          v = row / ny,
          t = row * (nx + 1) + col,
          q = fun(u, v)
        coords.push(q.x, q.y, q.z)
        uv.push(u, v)
        if (row && col) indices.push(t - nx - 2, t - nx - 1, t, t - nx - 2, t, t - 1)
      }
    const g = new T.BufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    const o = r.place(new T.Mesh(g, material), 1, vec(), tag)
    o.userData.owner = 'Tie'
    o.userData.sailor = true
  }
  function depth(x: number, y: number, back = false) {
    const b = back ? face.rear : face.front
    let z = back ? 0.31 : 0.69
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        z = Math.max(z, face.at(x + i * 0.06, y + j * 0.052, b) - 0.01 * (Math.abs(i) + Math.abs(j)))
      }
    return z
  }
  const width = Math.min(1.53, Math.max(1.21, Math.abs(r.joints[4].x) * 0.72))
  for (const side of [-1, 1]) {
    const V = (u: number, v: number, offset = 0) => {
      const x = side * ((0.54 + u * (width - 0.54)) * (1 - v) + u * 0.092 * v)
      const y = top - (0.15 + 0.187 * u) * (1 - v) - (1.29 + 0.136 * u) * v
      return vec(x, y, depth(x, y) + 0.064 + 0.024 * Math.sin(u * Math.PI) + offset)
    }
    panel(V, collar)
    const back = (u: number, v: number, offset = 0) => {
      const x = side * u * width
      const y = top - (0.168 + 0.165 * u * u) * (1 - v) - 1.315 * v
      return vec(x, y, -depth(x, y, true) - 0.075 - offset)
    }
    panel(back, collar, 28, 23)
    for (const t of [0.71, 0.866]) {
      panel((u, v) => V(t + u * 0.057, v, 0.013), pearl, 2)
      panel((u, v) => back(0.3 + 0.7 * t + u * 0.023, v * (0.846 + (t - 0.71) * 0.44), 0.012), pearl, 2)
      panel(
        (u, v) => back(u * (0.3 + 0.7 * t + 0.023), 0.841 + (t - 0.71) * 0.44 + v * 0.027, 0.012),
        pearl,
        24,
        2,
      )
    }
    // Two soft loops, a narrow pinched centre and forked tails.
    panel(
      (u, v) => {
        const x = side * (0.038 + u * 0.448),
          y = top - 1.13 + 0.089 * u + (v - 0.5) * (0.162 + 0.29 * u)
        return vec(
          x,
          y,
          depth(x, y) + 0.169 + 0.15 * Math.sin(Math.PI * u) + 0.035 * Math.sin(3 * Math.PI * v),
        )
      },
      cloth,
      25,
      12,
    )
    panel(
      (u, v) => {
        const x = side * (0.06 + v * 0.332 + (u - 0.5) * (0.115 + 0.173 * v))
        const y = top - 1.138 - v * (0.765 + 0.13 * Math.abs(2 * u - 1)) - 0.08 * Math.sin(3 * u) * v
        return vec(x, y, depth(x, y) + 0.153 + 0.039 * Math.sin(7 * u + 3 * v))
      },
      cloth,
      12,
      26,
    )
  }
  panel(
    (u, v) => {
      const x = (u - 0.5) * 0.212,
        y = top - 1.117 + (v - 0.5) * 0.244
      return vec(x, y, depth(x, y) + 0.293 + 0.043 * Math.sin(Math.PI * u) + 0.023 * Math.sin(Math.PI * v))
    },
    cloth,
    10,
    10,
  )
}
