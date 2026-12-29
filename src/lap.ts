import * as T from 'three'
import type { TailorRig } from './rig'

// In a one-knee pose the centre of a pleat need not follow the average
// angle of the two thighs. Sample the posed body in a tilted coordinate
// system, so cloth can bridge the legs without sinking into the high knee.
const W = 51,
  N = 57
export class LapSurface {
  private sample: Uint32Array
  private heights = new Float32Array(W * N)
  private smooth = new Float32Array(W * N)
  private y = 0
  private z = 0
  private dy = 0
  private dz = 1
  constructor(private body: T.SkinnedMesh) {
    const p = body.geometry.attributes.position
    const active = []
    for (let i = 0; i < p.count; i += 3)
      if (Math.abs(p.getX(i)) < 2.59 && p.getY(i) < -0.53 && p.getY(i) > -4.95) active.push(i)
    this.sample = Uint32Array.from(active)
  }
  measure(r: TailorRig) {
    const v = new T.Vector3(),
      root = r.root.matrixWorld.clone().invert()
    const at = (i: number) => r.bones[i].getWorldPosition(new T.Vector3()).applyMatrix4(root)
    const seat = at(7).lerp(at(13), 0.5),
      knee = at(8).lerp(at(14), 0.5)
    this.y = seat.y
    this.z = seat.z
    const dir = knee.sub(seat).normalize()
    this.dy = dir.y
    this.dz = dir.z
    this.heights.fill(0)
    for (const i of this.sample) {
      this.body.getVertexPosition(i, v)
      const y = v.y - this.y,
        z = v.z - this.z
      const h = y * this.dz - z * this.dy
      if (h < 0.04) continue
      const u = v.x * 10 + 25,
        t = (z * this.dz + y * this.dy) * 10
      const x0 = Math.round(u),
        z0 = Math.round(t)
      for (let iz = Math.max(0, z0 - 2); iz <= Math.min(N - 1, z0 + 2); iz++) {
        const ridge = h + 0.087 - 0.028 * Math.abs(iz - t)
        for (let ix = Math.max(0, x0 - 2); ix <= Math.min(W - 1, x0 + 2); ix++) {
          const n = iz * W + ix
          this.heights[n] = Math.max(this.heights[n], ridge - 0.036 * Math.abs(ix - u))
        }
      }
    }
    const a = this.heights
    for (let i = W + 1; i < a.length - W - 1; i++) {
      this.smooth[i] = Math.max(a[i], a[i] * 0.32 + (a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) * 0.17)
    }
  }
  project(v: T.Vector3, gain: number) {
    const y = v.y - this.y,
      z = v.z - this.z,
      x = v.x * 10 + 25,
      d = (z * this.dz + y * this.dy) * 10
    if (x < 1 || x >= W - 2 || d < 3 || d >= N - 2) return
    const ix = Math.floor(x),
      iz = Math.floor(d),
      a = this.smooth,
      i = iz * W + ix
    const lo = a[i] + (a[i + 1] - a[i]) * (x - ix),
      hi = a[i + W] + (a[i + W + 1] - a[i + W]) * (x - ix)
    const delta = lo + (hi - lo) * (d - iz) - (y * this.dz - z * this.dy)
    if (delta <= 0) return
    const offset = gain * Math.min(0.58, delta + 0.006)
    v.y += offset * this.dz
    v.z -= offset * this.dy
  }
}
