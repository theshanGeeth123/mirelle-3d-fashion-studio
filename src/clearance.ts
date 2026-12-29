import * as T from 'three'
import { clamp } from './catalog'
import { ramp } from './rig'

// Lower-body contact is solved in the pelvis frame. The same clip rotated on
// the stage produces the same fit. Radial rows wrap at the centre-back seam.
const rings = 77,
  sectors = 64,
  scale = 10,
  offset = 0.31
const arc = sectors / (Math.PI * 2)
const index = (j: number, n: number) => j * sectors + (n & (sectors - 1))

export class HemContact {
  private field = new Float32Array(rings * sectors)
  private temp = this.field.slice()
  private pose: T.Matrix4[]
  private active: Uint32Array
  private delta = new T.Vector3()
  private point = new T.Vector3()
  private inv = new T.Matrix4()
  constructor(private skin: T.SkinnedMesh) {
    this.pose = skin.skeleton.bones.map(() => new T.Matrix4())
    const a = skin.geometry.attributes.position
    const samples: number[] = []
    // Hidden body vertices still carry joint weights. Include them so a new
    // cut gets the same clearance as the source look before the hem was raised.
    for (let i = 0; i < a.count; i++)
      if (a.getY(i) < 0.38 && a.getY(i) > -7.58 && Math.abs(a.getX(i)) < 2.52) samples.push(i)
    this.active = new Uint32Array(samples)
  }
  private linear(
    g: T.BufferGeometry,
    i: number,
    x: number,
    y: number,
    z: number,
    v: T.Vector3,
    direction = false,
  ) {
    const ids = g.attributes.skinIndex.array,
      weights = g.attributes.skinWeight.array
    let X = 0,
      Y = 0,
      Z = 0
    for (let a = i * 4; a < i * 4 + 4; a++) {
      const w = weights[a]
      if (!w) continue
      const m = this.pose[ids[a]].elements
      X += w * (m[0] * x + m[4] * y + m[8] * z + (direction ? 0 : m[12]))
      Y += w * (m[1] * x + m[5] * y + m[9] * z + (direction ? 0 : m[13]))
      Z += w * (m[2] * x + m[6] * y + m[10] * z + (direction ? 0 : m[14]))
    }
    return v.set(X, Y, Z)
  }
  measure() {
    const sk = this.skin.skeleton,
      f = this.field,
      t = this.temp,
      g = this.skin.geometry,
      p = g.attributes.position
    this.inv.fromArray(sk.boneMatrices!, 0).invert()
    this.pose.forEach((m, i) => m.fromArray(sk.boneMatrices!, i * 16).premultiply(this.inv))
    f.fill(0)
    for (let a = 0; a < this.active.length; a++) {
      const i = this.active[a]
      const q = this.linear(g, i, p.getX(i), p.getY(i), p.getZ(i), this.point)
      const x = q.x,
        z = q.z - offset,
        r = Math.sqrt(x * x + z * z)
      if (r < 0.32 || q.y > 0.25 || q.y < -7.55) continue
      const bin = Math.round(arc * Math.atan2(x, z)),
        row = Math.round(-scale * q.y)
      for (let k = Math.max(row - 2, 0); k <= Math.min(row + 2, rings - 1); k++) {
        const s = r + 0.086 - Math.abs(k - row) * 0.021
        for (let dx = -2; dx <= 2; dx++) {
          const h = index(k, bin + dx)
          f[h] = Math.max(f[h], s - 0.026 * Math.abs(dx))
        }
      }
    }
    // Carry support over the valley between the legs. Limit how quickly a
    // fold can recover towards the other leg, without making a circular hem.
    for (let j = 0; j < rings; j++) {
      for (let i = -sectors; i < sectors; i++) {
        const a = index(j, i)
        f[a] = Math.max(f[a], f[index(j, i - 1)] - 0.11)
      }
      for (let i = 2 * sectors - 1; i >= 0; i--) {
        const a = index(j, i)
        f[a] = Math.max(f[a], f[index(j, i + 1)] - 0.11)
      }
    }
    for (let i = sectors; i < f.length; i++) f[i] = Math.max(f[i], f[i - sectors] - 0.072)
    for (let i = f.length - sectors - 1; i >= 0; i--) f[i] = Math.max(f[i], f[i + sectors] - 0.065)
    for (let pass = 0; pass < 4; pass++) {
      t.set(f)
      for (let j = 1; j < rings - 1; j++)
        for (let i = 0; i < sectors; i++) {
          const a = index(j, i)
          f[a] = Math.max(
            t[a],
            0.25 * (t[index(j, i - 1)] + t[index(j, i + 1)] + t[a + sectors] + t[a - sectors]),
          )
        }
    }
  }
  radius(x: number, y: number, z: number) {
    const col = arc * Math.atan2(x, z - offset),
      row = clamp(-y * scale, 0, rings - 1.001)
    const j = Math.floor(row),
      i = Math.floor(col),
      a = col - i,
      b = row - j,
      f = this.field
    return (
      (1 - b) * (f[index(j, i)] * (1 - a) + f[index(j, i + 1)] * a) +
      b * (f[index(j + 1, i)] * (1 - a) + f[index(j + 1, i + 1)] * a)
    )
  }
  project(g: T.BufferGeometry) {
    const p = g.attributes.position
    let contacts = 0
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y > -0.12 || y < -7.34) continue
      const x = p.getX(i),
        z = p.getZ(i)
      const a = this.linear(g, i, x, y, z, this.point)
      const ax = a.x,
        az = a.z - offset
      const r = Math.sqrt(ax * ax + az * az)
      if (r < 0.38) continue
      const clearance = this.radius(ax, a.y, a.z) - r
      if (clearance < -0.105) continue
      // Project along the garment's own skinned radial derivative. The old
      // front-only approximation assumed that every vertex followed the hip.
      const dir = this.linear(g, i, x, 0, z - offset, this.delta, true)
      const gain = (dir.x * ax + dir.z * az) / r
      if (gain < 0.26) continue
      const soft = clearance < 0.105 ? (clearance + 0.105) ** 2 / 0.42 : clearance
      const d = clamp(soft / gain, 0, 1.38) * ramp((-y - 0.12) / 0.46)
      p.setXYZ(i, x * (1 + d), y, z + (z - offset) * d)
      contacts++
    }
    if (contacts) p.needsUpdate = true
    return contacts
  }
}
