import type { BufferGeometry } from 'three'

/** Share the lower-panel normals at UV splits, without welding the hem to
 * its facing. Retain the artist's normals on the undisturbed upper garment. */
export class ClothNormals {
  private readonly original
  private readonly joins: number[][] = []
  private readonly transition: number[] = []
  private readonly blend: Float32Array
  private active = false

  constructor(
    private g: BufferGeometry,
    rest: Float32Array,
  ) {
    const count = g.attributes.position.count
    this.original = g.attributes.normal.array.slice()
    this.blend = new Float32Array(count)
    const slots = new Map<string, number[]>()
    for (let i = 0; i < count; i++) {
      const k = i * 3
      const u = Math.min(1, Math.max(0, (1.36 - rest[k + 1]) / 0.79))
      this.blend[i] = u * u * (3 - 2 * u)
      if (u < 1) this.transition.push(i)
      if (u === 0) continue
      const key =
        Math.round(rest[k] * 4096) +
        '/' +
        Math.round(rest[k + 1] * 4096) +
        '/' +
        Math.round(rest[k + 2] * 4096)
      const other = slots.get(key)
      if (other) {
        if (other.length === 1) this.joins.push(other)
        other.push(i)
      } else slots.set(key, [i])
    }
  }
  restore() {
    if (!this.active) return
    const n = this.g.attributes.normal
    n.array.set(this.original)
    n.needsUpdate = true
    this.active = false
  }
  update() {
    this.active = true
    this.g.computeVertexNormals()
    const n = this.g.attributes.normal,
      a = n.array
    for (const group of this.joins) {
      let x = 0,
        y = 0,
        z = 0
      for (const i of group) {
        x += a[3 * i]
        y += a[3 * i + 1]
        z += a[3 * i + 2]
      }
      const length = Math.sqrt(x * x + y * y + z * z)
      if (length < 0.51 * group.length) continue
      for (const i of group) n.setXYZ(i, x / length, y / length, z / length)
    }
    for (const i of this.transition) {
      const k = i * 3,
        b = this.blend[i],
        o = this.original
      if (!b) {
        n.setXYZ(i, o[k], o[k + 1], o[k + 2])
        continue
      }
      const x = a[k] * b + o[k] * (1 - b),
        y = a[k + 1] * b + o[k + 1] * (1 - b),
        z = a[k + 2] * b + o[k + 2] * (1 - b)
      const length = Math.sqrt(x * x + y * y + z * z) || 1
      n.setXYZ(i, x / length, y / length, z / length)
    }
    n.needsUpdate = true
  }
}
