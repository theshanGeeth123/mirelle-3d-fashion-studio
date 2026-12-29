import * as T from 'three'
import { clamp } from './catalog'
import type { TailorRig } from './rig'

// Orthographic software depth buffer. Bind-space triangles are rasterised once
// when changing a look. Bilinear reads run on the lightest laptop setting too.
// Store the back depth negated so both envelopes have the same outside test.
export class Surface {
  readonly front: Float32Array
  readonly rear: Float32Array
  readonly w: number
  readonly h: number
  constructor(
    public x0: number,
    public y0: number,
    width: number,
    height: number,
    public resolution: number,
    public background = 0,
  ) {
    this.w = Math.ceil(width * resolution) + 1
    this.h = Math.ceil(height * resolution) + 1
    this.front = new Float32Array(this.w * this.h).fill(background)
    this.rear = new Float32Array(this.w * this.h).fill(background)
  }
  stamp(pos: ArrayLike<number>, idx: ArrayLike<number>, off?: T.Vector3, top = false) {
    const { x0, y0, w, h, resolution: s, front, rear } = this
    const xOffset = (off?.x ?? 0) - x0,
      yOffset = (top ? (off?.z ?? 0) : (off?.y ?? 0)) - y0
    const zOffset = top ? (off?.y ?? 0) : (off?.z ?? 0)
    const row = top ? 2 : 1,
      z = top ? 1 : 2
    for (let j = 0; j < idx.length; j += 3) {
      const a = idx[j] * 3,
        b = idx[j + 1] * 3,
        c = idx[j + 2] * 3
      if (top && (pos[a + 1] < 3.3 || pos[a + 1] > 5.47 || Math.abs(pos[a]) < 0.48)) continue
      const ay = (pos[a + row] + yOffset) * s,
        by = (pos[b + row] + yOffset) * s,
        cy = (pos[c + row] + yOffset) * s
      const y1 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
        y2 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
      if (y1 > y2) continue
      const ax = (pos[a] + xOffset) * s,
        bx = (pos[b] + xOffset) * s,
        cx = (pos[c] + xOffset) * s
      const x1 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        x2 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))
      if (x1 > x2) continue
      const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(det) < 1e-8) continue
      const du = (cy - ay) / det,
        dv = (ay - by) / det,
        db = (ax - cx) / det,
        dc = (bx - ax) / det
      const az = pos[a + z],
        dzB = pos[b + z] - az,
        dzC = pos[c + z] - az
      for (let y = y1; y <= y2; y++) {
        let u = du * (x1 - ax) + db * (y - ay),
          v = dv * (x1 - ax) + dc * (y - ay)
        for (let x = x1; x <= x2; x++, u += du, v += dv) {
          if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue
          const k = y * w + x,
            depth = az + zOffset + u * dzB + v * dzC
          front[k] = Math.max(front[k], depth)
          rear[k] = Math.max(rear[k], -depth)
        }
      }
    }
    return this
  }
  at(x: number, y: number, a = this.front) {
    const u = clamp((x - this.x0) * this.resolution, 0, this.w - 1.001),
      v = clamp((y - this.y0) * this.resolution, 0, this.h - 1.001)
    const i = Math.floor(u),
      j = Math.floor(v),
      s = u - i,
      t = v - j,
      k = j * this.w + i
    return (1 - t) * (a[k] * (1 - s) + s * a[k + 1]) + t * (a[k + this.w] * (1 - s) + s * a[k + this.w + 1])
  }
  // A strand bridges narrow gaps. Impose separate slope limits for the
  // crown-to-back transition, the shoulder and the free lower ends.
  soften(a: Float32Array, front: boolean) {
    const { w, h, resolution: s } = this
    const raw = a.slice()
    for (let y = 0; y < h; y++) {
      const row = y * w
      for (let i = row + 1; i < row + w; i++) a[i] = Math.max(a[i], a[i - 1] - 0.83 / s)
      for (let i = row + w - 2; i >= row; i--) a[i] = Math.max(a[i], a[i + 1] - 0.83 / s)
    }
    for (let y = h - 2; y >= 0; y--) {
      const height = y / s + this.y0
      const slope =
        height > 4.22
          ? front
            ? 1.03
            : 0.64
          : height > 3.15
            ? front
              ? 0.68
              : 0.135
            : height < 1.8
              ? front
                ? 0.052
                : 0.064
              : front
                ? 0.074
                : 0.066
      for (let i = y * w; i < y * w + w; i++) a[i] = Math.max(a[i], a[i + w] - slope / s)
    }
    for (let y = 1; y < h; y++) {
      const slope = front ? 0.86 : 0.51
      for (let i = y * w; i < y * w + w; i++) a[i] = Math.max(a[i], a[i - w] - slope / s)
    }
    const tmp = a.slice()
    for (let pass = 0; pass < 17; pass++) {
      tmp.set(a)
      for (let y = 1; y < h - 1; y++)
        for (let i = y * w + 1; i < y * w + w - 1; i++)
          a[i] = Math.max(
            raw[i],
            0.17 * tmp[i] + 0.24 * (tmp[i - w] + tmp[i + w]) + 0.175 * (tmp[i - 1] + tmp[i + 1]),
          )
    }
  }
}

export function dressSurface(r: TailorRig, hair: string) {
  const s = new Surface(-2, -1.56, 4, 7.22, 26, 0.024)
  r.root.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || [hair, 'eyes', 'brow', 'lash'].includes(obj.name)) return
    if (!(obj instanceof T.SkinnedMesh) && !['college', 'ward'].includes(obj.name) && !obj.userData.sailor)
      return
    const geo = obj.geometry
    if (!geo?.index || !geo.attributes.position) return
    let off: T.Vector3 | undefined
    if (!(obj instanceof T.SkinnedMesh)) {
      const bone = r.joints[r.bones.indexOf(obj.parent as T.Bone)]
      if (bone) off = obj.position.clone().add(bone)
    }
    s.stamp(geo.attributes.position.array, geo.index.array, off)
  })
  s.soften(s.front, true)
  s.soften(s.rear, false)
  return s
}
