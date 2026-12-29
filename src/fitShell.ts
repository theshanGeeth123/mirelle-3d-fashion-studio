import * as T from 'three'
import { clamp } from './catalog'
import { ramp } from './rig'
import type { Geo } from './assets'

// Rasterize a complete cross-section around the centre of the pelvis. Each
// cell stores its furthest intersection and the weights of the bones there.
// The projection is periodic so the back seam has no special case at ±pi.
const N = 256,
  H = 166,
  F = 24,
  centre = 0.31,
  start = -1.93
const arc = N / (2 * Math.PI)
const cell = (u: number, v: number) => v * N + (u & (N - 1))
const wrap = (d: number) => (d > N / 2 ? d - N : d < -N / 2 ? d + N : d)
const arm = (b: number) => (b >= 4 && b <= 6) || (b >= 10 && b <= 12)
const hips = (b: number) => b === 0 || b === 1 || b === 7 || b === 13

export class FitShell {
  private radius = new Float32Array(N * H)
  private basis = new Float32Array(N * H * 4)
  private slope = new Float32Array(N * H)
  private closed = false
  constructor(form: { position: Float32Array; src: Geo }) {
    this.trace(form.position, form.src.idx, form.src.rest!, form.src.bones, form.src.weights)
  }
  // Also include the visible, refined form for adjustments after the initial
  // morph and the actual clothes already underneath a jacket.
  include(g: T.BufferGeometry, garment = false) {
    this.trace(
      g.attributes.position.array,
      g.index!.array,
      g.attributes.rest?.array,
      g.attributes.skinIndex.array,
      g.attributes.skinWeight.array,
      garment,
    )
    return this
  }
  private trace(
    p: ArrayLike<number>,
    ix: ArrayLike<number>,
    rest: ArrayLike<number> | undefined,
    bi: ArrayLike<number>,
    bw: ArrayLike<number>,
    garment = false,
  ) {
    const count = p.length / 3,
      u = new Float32Array(count),
      v = new Float32Array(count),
      r = new Float32Array(count)
    this.closed = false
    for (let i = 0; i < count; i++) {
      const j = i * 3,
        x = p[j],
        y = p[j + 1],
        z = p[j + 2] - centre,
        X = Math.abs(x)
      if (y < start - 0.4 || y > 4.98 || X > 2.68) continue
      const source = rest ? Math.abs(rest[j]) : X
      if (!garment && (source > 2.22 || (source > 1.62 && y > 2.48))) continue
      let armWeight = 0
      for (let b = i * 4; b < i * 4 + 4; b++) if (arm(bi[b])) armWeight += bw[b]
      if (armWeight > (garment ? 0.12 : 0.18) || (garment && y > 2.55 && X > 1.73)) continue
      r[i] = Math.hypot(x, z)
      u[i] = arc * Math.atan2(x, z)
      v[i] = (y - start) * F
    }
    for (let q = 0; q < ix.length; q += 3) {
      const a = ix[q],
        b = ix[q + 1],
        c = ix[q + 2]
      if (r[a] < 0.38 || r[b] < 0.38 || r[c] < 0.38) continue
      const x = u[a],
        y = v[a],
        dx = wrap(u[b] - x),
        ex = wrap(u[c] - x),
        dy = v[b] - y,
        ey = v[c] - y
      const area = dx * ey - ex * dy
      if (Math.abs(area) < 1e-7 || Math.max(Math.abs(dx), Math.abs(ex)) > 58) continue
      const j0 = Math.max(0, Math.ceil(y + Math.min(0, dy, ey))),
        j1 = Math.min(H - 1, Math.floor(y + Math.max(0, dy, ey)))
      const i0 = Math.ceil(x + Math.min(0, dx, ex)),
        i1 = Math.floor(x + Math.max(0, dx, ex))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const s = ((i - x) * ey - (j - y) * ex) / area,
            t = ((j - y) * dx - (i - x) * dy) / area
          if (s < -0.00002 || t < -0.00002 || s + t > 1.00002) continue
          const d = (1 - s - t) * r[a] + s * r[b] + t * r[c],
            k = cell(i, j)
          if (d <= this.radius[k]) continue
          this.radius[k] = d
          if (garment) continue
          const k4 = k * 4
          this.basis.fill(0, k4, k4 + 4)
          for (let m = 0; m < 3; m++) {
            const first = ix[q + m] * 4,
              f = m === 0 ? 1 - s - t : m === 1 ? s : t
            for (let z = first; z < first + 4; z++) {
              const bone = bi[z]
              if (!hips(bone)) continue
              this.basis[k4 + (bone < 2 ? bone : bone === 7 ? 2 : 3)] += bw[z] * f
            }
          }
        }
    }
  }
  private seal() {
    if (this.closed) return
    // A fabric surface can bridge a depression and must still clear a peak.
    // Keep the original radius as a lower bound. Only propagate outwards.
    for (let pass = 0; pass < 4; pass++) {
      const R = this.radius,
        t = this.slope
      t.set(R)
      for (let j = 1; j < H - 1; j++)
        for (let i = 0; i < N; i++) {
          const n = cell(i, j),
            a = t[cell(i - 1, j)],
            b = t[cell(i + 1, j)],
            c = t[n - N],
            d = t[n + N]
          R[n] = Math.max(t[n], (a + b + c + d) * 0.25, Math.max(a, b) - 0.0275, Math.max(c, d) - 0.04875)
        }
    }
    this.closed = true
  }
  at(angle: number, y: number) {
    this.seal()
    const u = angle * arc,
      v = clamp((y - start) * F, 0, H - 1.001),
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      t = v - j
    const a = cell(i, j),
      b = cell(i + 1, j),
      r = this.radius
    return (1 - t) * ((1 - f) * r[a] + f * r[b]) + t * ((1 - f) * r[a + N] + f * r[b + N])
  }
  project(g: T.BufferGeometry, tag: string, layer = false, trousers = false, tuck = false) {
    this.seal()
    const p = g.attributes.position,
      bi = g.attributes.skinIndex,
      bw = g.attributes.skinWeight,
      index = g.index!.array
    const pushes = new Float32Array(p.count),
      wt = new Float32Array(p.count)
    const src = bi.array,
      weights = bw.array
    let moved = 0,
      peak = 0
    // The lower region of divided trousers follows each leg independently.
    // A tucked panel goes under the belt but still outside the fitted form.
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i) - centre
      if (y < -1.83 || y > 4.48 || Math.abs(x) > 2.68) continue
      const d = Math.hypot(x, z)
      if (d < 0.44) continue
      let anchored = 0
      for (let j = 4 * i; j < 4 * i + 4; j++) if (arm(src[j])) anchored += weights[j]
      const armSafe = 1 - ramp((anchored - 0.025) / 0.24)
      const zone =
        armSafe * ramp((4.49 - y) / 0.41) * ramp((y + 1.83) / 0.66) * (trousers ? ramp((y + 0.58) / 0.53) : 1)
      if (zone < 0.001) continue
      const angle = Math.atan2(x, z)
      // Resolve neighbouring fabric edges near high curvature. A single
      // sample at a vertex can leave its connecting edge inside a convexity.
      const step = 1 / arc
      const centreRadius = this.at(angle, y)
      const across = Math.max(this.at(angle - step, y), this.at(angle + step, y))
      const high = Math.max(this.at(angle, y - 1 / F), this.at(angle, y + 1 / F))
      const base =
        centreRadius +
        clamp(Math.max(across - centreRadius - 0.014, high - centreRadius - 0.024) * 0.42, 0, 0.017)
      if (base < 0.49) continue
      const dist = d - base
      const overlap = tuck ? ramp((1.68 - y) / 0.38) : 0
      const buffer =
        (layer ? 0.07 : trousers ? 0.067 : 0.057) - 0.019 * overlap + 0.008 * ramp((Math.abs(x) - 1) / 0.7)
      if (dist > 0.23 || dist < -0.91) continue
      wt[i] = zone
      const adj = clamp(buffer - dist, 0, 0.81)
      if (adj > 0) {
        pushes[i] = adj * zone
        peak = Math.max(peak, pushes[i])
        moved++
      }
      // Blend the pelvis and chest weights at close contact. Leave free hems,
      // sleeve cap weights and the open edge of a jacket alone.
      const attach =
        zone * (1 - ramp((dist - 0.042) / 0.139)) * ramp((y + 0.32) / 0.82) * ramp((4.06 - y) / 0.67)
      if (attach <= 0 || anchored > 0.005 || layer) continue
      let only = true
      for (let k = i * 4; k < i * 4 + 4; k++) if (!hips(src[k]) && weights[k] > 0.001) only = false
      if (!only) continue
      const u = angle * arc,
        v = (y - start) * F,
        A = Math.floor(u),
        B = Math.floor(v),
        s = u - A,
        t = v - B
      const a = cell(A, B) * 4,
        b = cell(A + 1, B) * 4
      const m = this.basis
      const next = [0, 0, 0, 0]
      let total = 0
      for (let k = 0; k < 4; k++) {
        next[k] =
          (1 - t) * ((1 - s) * m[a + k] + s * m[b + k]) +
          t * ((1 - s) * m[a + N * 4 + k] + s * m[b + N * 4 + k])
        total += next[k]
      }
      if (total < 0.94) continue
      const alpha = 0.87 * attach
      for (let k = 0; k < 4; k++) next[k] *= alpha / total
      for (let k = 4 * i; k < 4 * i + 4; k++) {
        const b = src[k]
        next[b < 2 ? b : b === 7 ? 2 : 3] += weights[k] * (1 - alpha)
      }
      bi.setXYZW(i, 0, 1, 7, 13)
      bw.setXYZW(i, next[0], next[1], next[2], next[3])
    }
    if (moved) {
      const temp = new Float32Array(p.count),
        num = new Uint16Array(p.count)
      for (let pass = 0; pass < 4; pass++) {
        temp.fill(0)
        for (let k = 0; k < index.length; k += 3) {
          const a = index[k],
            b = index[k + 1],
            c = index[k + 2]
          temp[a] += pushes[b] + pushes[c]
          temp[b] += pushes[c] + pushes[a]
          temp[c] += pushes[a] + pushes[b]
          if (!pass) {
            num[a] += 2
            num[b] += 2
            num[c] += 2
          }
        }
        for (let i = 0; i < p.count; i++)
          if (num[i] && wt[i]) pushes[i] = Math.max(pushes[i], (temp[i] / num[i]) * 0.952 * wt[i])
      }
      const peer = new Map<number, number>(),
        link = new Int32Array(p.count).fill(-1)
      for (let i = 0; i < p.count; i++)
        if (wt[i]) {
          const key =
            Math.round(p.getX(i) * 1e4) * 1e10 +
            Math.round(p.getY(i) * 1e4) * 1e5 +
            Math.round(p.getZ(i) * 1e4)
          const id = peer.get(key) ?? i
          link[i] = id
          peer.set(key, id)
          pushes[id] = Math.max(pushes[id], pushes[i])
        }
      for (let i = 0; i < p.count; i++)
        if (link[i] >= 0) {
          const x = p.getX(i),
            z = p.getZ(i) - centre
          const k = 1 + pushes[link[i]] / Math.hypot(x, z)
          p.setXYZ(i, x * k, p.getY(i), centre + z * k)
        }
      const n = g.attributes.normal,
        normal = n.array.slice()
      g.computeVertexNormals()
      for (let i = 0; i < p.count; i++) {
        const mix = 0.75 * ramp((link[i] >= 0 ? pushes[link[i]] : 0) * 16)
        for (let k = 3 * i; k < 3 * i + 3; k++) n.array[k] = mix * n.array[k] + (1 - mix) * normal[k]
      }
      g.normalizeNormals()
      p.needsUpdate = true
    }
    g.userData.fit = { tag, moved, peak }
  }
}
