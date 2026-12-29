import { clamp, type Surface } from './catalog'
import { ramp } from './rig'

// Blend garment straps over the upper back and collarbone. A cross-section
// in each shoulder's local Y/Z plane is single-valued around the shoulder.
// Scatter the fitted body's points first, then sample continuously across bins.
export function shoulderContour(p: Float32Array) {
  const cols = 46,
    n = 64
  const grid = new Float32Array(n * cols * 2)
  const roll = (y: number, z: number) => (Math.atan2(z - 0.33, y - 4.06) / (2 * Math.PI) + 0.5) * n
  for (let j = 0; j < p.length; j += 3) {
    const x = p[j],
      y = p[j + 1],
      z = p[j + 2]
    if (Math.abs(x) < 0.43 || Math.abs(x) > 2.16 || y < 3.52 || y > 5.28) continue
    const row = Math.round((Math.abs(x) - 0.43) * 24)
    const r = Math.hypot(y - 4.06, z - 0.33)
    const a = Math.round(roll(y, z))
    for (let i = -4; i <= 4; i++)
      for (let t = -4; t <= 4; t++) {
        if (row + i < 0 || row + i >= cols) continue
        const k = ((x < 0 ? cols : 0) + row + i) * n + ((a + t + n) % n)
        grid[k] = Math.max(grid[k], r - 0.016 * Math.abs(i) - 0.041 * Math.abs(t))
      }
  }
  for (let pass = 0; pass < 4; pass++) {
    const old = grid.slice()
    for (let row = 1; row < cols * 2 - 1; row++)
      for (let i = 1; i < n - 1; i++) {
        const k = row * n + i
        grid[k] = Math.max(
          old[k] - 0.006,
          0.24 * old[k] + 0.19 * (old[k - 1] + old[k + 1] + old[k - n] + old[k + n]),
        )
      }
  }
  return (a: Float32Array, j: number) => {
    const x = a[j],
      y = a[j + 1],
      z = a[j + 2],
      X = Math.abs(x)
    if (X < 0.64 || X > 1.98 || y < 3.65) return
    const c = (X - 0.43) * 24 + (x < 0 ? cols : 0),
      b = roll(y, z),
      i = Math.floor(c),
      m = Math.floor(b),
      t = c - i,
      u = b - m
    const sample = (r: number) => grid[r * n + m] * (1 - u) + grid[r * n + ((m + 1) % n)] * u
    const body = sample(i) * (1 - t) + sample(i + 1) * t
    const rad = Math.hypot(y - 4.06, z - 0.33)
    if (body < 0.32 || rad < 0.2) return
    const fade = ramp((X - 0.64) / 0.26) * ramp((1.98 - X) / 0.27) * ramp((y - 3.65) / 0.58)
    const offset = (clamp(body + 0.044 - rad, -0.14, 0.132) * fade) / rad
    a[j + 1] += (y - 4.06) * offset
    a[j + 2] += (z - 0.33) * offset
  }
}

export function biasFolds(p: Float32Array, i: number, cloth: Surface) {
  const x = p[i],
    y = p[i + 1],
    z = p[i + 2] - 0.33
  if (y > 3.9 || y < -0.25 || Math.abs(x) > 1.92) return
  const side = Math.abs(x),
    rad = Math.max(0.5, Math.hypot(x, z))
  const a = Math.atan2(x, z)
  const ease = cloth.fabric === 'Velvet' ? 0.62 : cloth.fabric === 'Satin' ? 1 : 0.78
  const waist = Math.exp(-((y - 1.65) ** 2) / 0.43),
    pinch = Math.exp(-((side - 1.08) ** 2) / 0.28)
  const seam =
    Math.exp(-((side - 0.71 - 0.075 * (y - 2)) ** 2) / 0.00095) *
    ramp(z / 0.39) *
    ramp((y + 0.25) / 1.25) *
    ramp((3.9 - y) / 1.26)
  const pull =
    Math.cos(10 * y + 3.48 * Math.sin(a) + 1.21 * Math.sin(a * 3)) * 0.54 + 0.46 * Math.sin(18 * y - 3.1 * a)
  const drape = ease * (0.017 * waist * (0.31 + 0.69 * pinch) * (1 + pull) + 0.007 * seam)
  p[i] += (x * drape) / rad
  p[i + 2] += (z * drape) / rad
}

import * as T from 'three'

// Thin, pose-dependent support for skirts weighted to the pelvis. Project
// section samples from the leg skin back into the pelvis bind frame. Only
// touch cloth in front of the leg, keeping the hem and uncovered skin intact.
export class LegClearance {
  private rows = 46
  private cols = 33
  private samples: number[] = []
  private map = new Float32Array(this.rows * this.cols)
  private scratch = this.map.slice()
  private inverse = new T.Matrix4()
  private q = new T.Vector3()
  private skin: T.Matrix4[]
  private form: T.SkinnedMesh
  constructor(form: T.SkinnedMesh) {
    this.form = form
    this.skin = form.skeleton.bones.map(() => new T.Matrix4())
    const p = form.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < -0.05 && p.getY(i) > -7.42 && Math.abs(p.getX(i)) < 2.52 && p.getZ(i) > 0.33)
        this.samples.push(i)
    }
  }
  measure() {
    const { rows, cols, map, scratch, form, q } = this
    const p = form.geometry.attributes.position
    this.inverse.fromArray(form.skeleton.boneMatrices!, 0).invert().multiply(form.matrixWorld)
    map.fill(0.33)
    // Compute each affine transform once per bone. Blend transformed points,
    // retaining all four weights and the same samples as the full mesh.
    const ids = form.geometry.attributes.skinIndex.array
    const weights = form.geometry.attributes.skinWeight.array
    const sk = form.skeleton
    for (let j = 0; j < this.skin.length; j++) {
      this.skin[j].multiplyMatrices(sk.bones[j].matrixWorld, sk.boneInverses[j]).multiply(form.bindMatrix)
    }
    this.inverse.multiply(form.bindMatrixInverse)
    for (const i of this.samples) {
      const px = p.getX(i),
        py = p.getY(i),
        pz = p.getZ(i)
      let x = 0,
        y = 0,
        z = 0
      for (let n = i * 4; n < i * 4 + 4; n++) {
        const w = weights[n]
        if (!w) continue
        const e = this.skin[ids[n]].elements
        x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12])
        y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13])
        z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14])
      }
      q.set(x, y, z).applyMatrix4(this.inverse)
      const a = Math.round(q.x * 6.25 + 16),
        b = Math.round(-q.y * 6)
      if (a < 1 || a >= cols - 1 || b < 1 || b >= rows - 1) continue
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const k = (b + dy) * cols + a + dx
          map[k] = Math.max(map[k], q.z + 0.112 - 0.023 * (Math.abs(dx) + Math.abs(dy)))
        }
    }
    for (let pass = 0; pass < 4; pass++) {
      scratch.set(map)
      for (let i = cols + 1; i < map.length - cols - 1; i++) {
        const avg = (scratch[i + 1] + scratch[i - 1] + scratch[i + cols] + scratch[i - cols]) * 0.25
        map[i] = Math.max(scratch[i] - 0.005, avg)
      }
    }
  }
  fit(x: number, y: number, z: number) {
    if (y > -0.42 || y < -7.23 || Math.abs(x) > 2.46 || z < 0.31) return z
    const a = x * 6.25 + 16,
      b = -y * 6,
      i = Math.floor(a),
      j = Math.floor(b)
    const m = this.map,
      u = a - i,
      v = b - j,
      k = j * this.cols + i
    const front =
      (m[k] * (1 - u) + m[k + 1] * u) * (1 - v) + (m[k + this.cols] * (1 - u) + m[k + this.cols + 1] * u) * v
    const w = ramp((z - 0.31) / 0.36) * ramp((-y - 0.42) / 0.59)
    const d = front - z
    return z + w * 0.5 * (d + Math.sqrt(d * d + 0.0025))
  }
}

// A radial reference surface follows the person's actual fitted waist, ribs
// and upper back. Take the least radius at the side to avoid sampling arms.
// Upper shoulder pieces and unstructured cowl necks are treated separately.
export function torsoGuide(body: Float32Array, neutral: Float32Array) {
  const n = 80,
    rows = 49,
    grid = new Float32Array(n * rows)
  const sector = (x: number, z: number) => (Math.atan2(x, z - 0.296) / (2 * Math.PI) + 0.5) * n
  for (let i = 0; i < body.length; i += 3) {
    const x = body[i],
      y = body[i + 1],
      z = body[i + 2]
    if (y < -0.21 || y > 4.48 || Math.abs(neutral[i]) > 1.77 || (Math.abs(neutral[i]) > 1.565 && y > 2.35))
      continue
    const r = Math.hypot(x, z - 0.296)
    if (r < 0.478 || r > 2.38) continue
    const u = Math.round(sector(x, z)),
      v = Math.round((y + 0.24) * 10)
    for (let j = -3; j <= 3; j++) {
      if (j + v < 0 || j + v >= rows) continue
      for (let t = -3; t <= 3; t++) {
        const k = (v + j) * n + ((u + t + n) % n)
        grid[k] = Math.max(grid[k], r - 0.041 * Math.abs(j) - 0.023 * Math.abs(t))
      }
    }
  }
  const tmp = grid.slice()
  for (let pass = 0; pass < 9; pass++) {
    tmp.set(grid)
    for (let j = 1; j < rows - 1; j++)
      for (let i = 0; i < n; i++) {
        const k = i + j * n
        const smoothed =
          0.38 * tmp[k] +
          0.155 * (tmp[k - n] + tmp[k + n] + tmp[j * n + ((i + n - 1) % n)] + tmp[j * n + ((i + 1) % n)])
        grid[k] = Math.max(tmp[k] - 0.009, smoothed)
      }
  }
  return (x: number, y: number, z: number) => {
    if (y < -0.2 || y > 4.34) return 0
    const a = sector(x, z),
      b = (y + 0.24) * 10,
      u = Math.floor(a) % n,
      v = Math.floor(b),
      t = a % 1
    const at = (j: number) => grid[u + n * j] * (1 - t) + grid[((u + 1) % n) + n * j] * t
    return at(v) * (1 - (b % 1)) + at(v + 1) * (b % 1)
  }
}
export function fitBodice(
  p: Float32Array,
  src: import('./assets').Geo,
  guide: ReturnType<typeof torsoGuide>,
  cloth: Surface,
  tag: string,
) {
  const count = p.length / 3,
    origin = src.rest ?? src.point
  const keep = new Float32Array(count)
  const bias = tag === 'sheath' || tag === 'halter' ? 0.039 : tag === 'wrap' || tag === 'day' ? 0.073 : 0.095
  const width = bias + 0.024 * cloth.cut
  const r0 = new Float32Array(count),
    req = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const k = 3 * i,
      x = p[k],
      y = p[k + 1],
      z = p[k + 2],
      r = Math.hypot(x, z - 0.296)
    if (y < -0.14 || y > 4.38 || r < 0.48 || Math.abs(origin[k]) > 1.893) continue
    const a = guide(x, y, z)
    if (a < 0.4) continue
    const safety =
      ramp((y + 0.14) / 0.87) * ramp((4.31 - y) / 0.76) * ramp((1.865 - Math.abs(origin[k])) / 0.33)
    const flex =
      1 -
      0.84 * ramp((y - 2.95) / 0.74) * ramp((z - 0.52) / 0.48) * (tag === 'midi' || tag === 'wrap' ? 1 : 0)
    keep[i] = safety * flex
    r0[i] = r
    const dist = a + width
    // Remove excessive ease only on fitted panels. Preserve loose folds.
    const takeIn = tag === 'sheath' || tag === 'halter' ? 0.56 : 0.29
    req[i] = r + clamp(dist - r, -0.148, 0.131) * (dist < r ? takeIn : 0.82) * keep[i]
  }
  // Relax neighbouring strain, sharing the accumulator between UV islands.
  const total = new Float32Array(1 + src.id.reduce((m, i) => Math.max(i, m), 0))
  const hits = new Float32Array(total.length)
  const ix = src.idx,
    ids = src.id
  for (let pass = 0; pass < 4; pass++) {
    total.fill(0)
    hits.fill(0)
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i],
        b = ix[i + 1],
        c = ix[i + 2]
      if (!(r0[a] && r0[b] && r0[c])) continue
      total[ids[a]] += req[b] + req[c]
      total[ids[b]] += req[a] + req[c]
      total[ids[c]] += req[a] + req[b]
      hits[ids[a]] += 2
      hits[ids[b]] += 2
      hits[ids[c]] += 2
    }
    for (let i = 0; i < count; i++) {
      const j = ids[i]
      if (keep[i] && hits[j]) req[i] += clamp(total[j] / hits[j] - req[i], -0.049, 0.049) * keep[i] * 0.34
    }
  }
  for (let i = 0; i < count; i++) {
    if (!keep[i]) continue
    const j = 3 * i,
      x = p[j],
      y = p[j + 1],
      z = p[j + 2]
    const atSide = ramp((Math.abs(x) - 0.32) / 0.75),
      gather = Math.exp(-((y - 1.76) ** 2) / 0.67)
    const fold = 0.016 * (0.15 + atSide) * gather * Math.sin(y * 14 + 1.48 * x + 0.94 * Math.cos(2 * z + x))
    const k = (req[i] + keep[i] * fold) / r0[i]
    p[j] *= k
    p[j + 2] = 0.296 + (z - 0.296) * k
  }
}
