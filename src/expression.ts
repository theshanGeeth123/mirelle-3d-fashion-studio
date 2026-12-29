import type { BufferGeometry } from 'three'
import { ramp } from './rig'

// Sparse local movement from a fixed neutral mesh. No expression is accumulated
// between frames. Exclude the eyelids and their blink vertices entirely.
export class SubtleExpression {
  private readonly offsets: Float32Array
  private readonly indices: Uint32Array
  private last = 0
  private opened = 0
  constructor(
    private g: BufferGeometry,
    blink: ArrayLike<number>,
    private id: number,
  ) {
    const q = g.attributes.rest.array,
      p = g.attributes.position.array
    const touched = new Uint8Array(p.length / 3)
    for (let j = 0; j < blink.length; j++) touched[blink[j]] = 1
    const indices: number[] = [],
      offsets: number[] = []
    const blob = (x: number, y: number) => Math.exp(-x * x - y * y)
    for (let i = 0; i < p.length; i += 3) {
      const x = Math.abs(q[i]),
        y = q[i + 1],
        z = q[i + 2]
      if (touched[i / 3] || y < 5.39 || y > 6.48 || z < 0.3 || x > 0.64) continue
      const k =
        ramp((z - 0.91) / 0.35) * ramp((y - 5.84) / 0.11) * ramp((6.46 - y) / 0.16) * ramp((0.55 - x) / 0.14)
      const smile = blob((x - 0.208) / 0.116, (y - 6.03) / 0.091)
      const cheek = blob((x - 0.333) / 0.153, (y - 6.231) / 0.149)
      const side = Math.sign(q[i])
      const amount = k * (1 + 0.09 * side * Math.sin(this.id * 1.23))
      const lip = 6.021 + 0.005 * ramp((x - 0.075) / 0.116)
      const hinge = ramp((z - 0.3) / 0.76) * ramp((y - 5.39) / 0.36) * ramp((0.64 - x) / 0.37)
      const split = 1 - ramp((y - lip + 0.012) / 0.024)
      const lower = hinge * split * (1 - ramp((x - 0.09) / 0.28) * ramp((y - 5.79) / 0.22))
      const upper = hinge * (1 - split) * blob(x / 0.19, (y - lip) / 0.077)
      const purse = hinge * blob((x - 0.17) / 0.105, (y - lip) / 0.115)
      if (amount * (smile + cheek) + lower + upper + purse < 0.002) continue
      indices.push(i)
      offsets.push(
        p[i],
        p[i + 1],
        p[i + 2],
        amount * side * (0.027 * smile + 0.005 * cheek),
        amount * (0.052 * smile + 0.022 * cheek),
        amount * (0.008 * cheek - 0.012 * smile),
        -side * 0.036 * purse,
        -0.136 * lower + 0.023 * upper,
        -0.038 * lower + 0.014 * purse,
      )
    }
    this.offsets = new Float32Array(offsets)
    this.indices = new Uint32Array(indices)
  }
  update(value: number, open: number) {
    if (this.last === value && this.opened === open) return
    this.last = value
    this.opened = open
    const g = this.g.attributes.position,
      p = g.array,
      d = this.offsets
    for (let j = 0; j < this.indices.length; j++) {
      const i = this.indices[j],
        k = j * 9
      for (let c = 0; c < 3; c++) p[i + c] = d[k + c] + value * d[k + c + 3] + open * d[k + c + 6]
    }
    g.needsUpdate = true
  }
}
