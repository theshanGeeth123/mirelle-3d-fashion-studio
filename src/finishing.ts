import * as T from 'three'
import type { Geo } from './assets'
import { clamp, type Surface as Cloth } from './catalog'
import { Surface } from './surface'
import { ramp } from './rig'

export const panels = new Set([
  'sheath',
  'day',
  'wrap',
  'maxi',
  'midi',
  'halter',
  'blouse',
  'gown',
  'tee',
  'knit',
])
// Fit against a complete unmasked body, sampling from above at the shoulder
// and from both sides of the garment at the ribs. No nearest-row snapping.
export class Block {
  readonly body = new Surface(-2.2, 0.1, 4.4, 5.44, 34, -3)
  readonly shoulder = new Surface(-2.25, -1.1, 4.5, 2.8, 42, -1)
  constructor(p: Float32Array, src: Geo) {
    this.body.stamp(p, src.idx)
    this.shoulder.stamp(p, src.idx, undefined, true)
  }
  fit(p: Float32Array, src: Geo, s: Cloth, tag: string) {
    const fitted = ['sheath', 'halter', 'blouse', 'day'].includes(tag)
    const cowl = tag === 'wrap' || tag === 'midi' || tag === 'maxi'
    const field = this.body
    const n = src.id.length
    const shifts = new Float32Array(3 * n),
      adjacent = new Float32Array(3 * n)
    const ease = clamp(s.cut, -1, 1)
    const cloth = s.fabric === 'Velvet' ? 0.039 : s.fabric === 'Wool' ? 0.047 : 0.027
    const shape = fitted ? 0.78 : cowl ? 0.62 : 0.39
    for (let i = 0; i < n; i++) {
      const k = 3 * i,
        x = p[k],
        y = p[k + 1],
        z = p[k + 2],
        X = Math.abs(x)
      if (X > 2.03 || y < 0.18 || y > 5.75) continue
      const shoulder = ramp((y - 4.215) / 0.533) * ramp((X - 0.595) / 0.345) * ramp((2.03 - X) / 0.244)
      const top = this.shoulder.at(x, z)
      if (shoulder > 0 && top > 4.02 && Math.abs(top - y) < 0.46) {
        const target = top + cloth + 0.004 * ease
        const delta = clamp(target - y, -0.168, 0.125)
        shifts[k + 1] = delta * shoulder * (delta < 0 ? 0.945 : 0.998)
      }
      const front = z > 0.316
      const sign = front ? 1 : -1
      const sample = field.at(x, y, front ? field.front : field.rear)
      if (sample < -1.2) continue
      const gap = z * sign - sample
      const arm = ramp((1.78 - X) / 0.48)
      const topT = ramp((y - 3.74) / 0.52)
      const chest = ramp((y - 2.62) / 0.405) * ramp((4.28 - y) / 0.534)
      const slack = front ? 0.085 * chest * (1 - ramp((X - 0.065) / 0.52)) : 0.022
      const shapeDepth = cloth + slack + 0.016 * ease + 0.014 + 0.044 * (1 - shape)
      const safe =
        arm * ramp((y - 0.18) / 0.92) * ramp((4.99 - y) / 0.47) * ramp((Math.abs(z - 0.316) - 0.216) / 0.32)
      const loose = cowl && front ? 1 - 0.905 * ramp((y - 2.66) / 0.78) : 1
      const neck = front ? ramp((y - 4.156) / 0.347) * (1 - ramp((X - 0.405) / 0.397)) : 0
      const contact = safe * loose * (1 - neck) * (1 - 0.72 * shoulder)
      const fold =
        front && fitted
          ? 0.015 * Math.exp(-((X - 0.667 - 0.073 * (y - 2)) ** 2) / 0.002) * ramp((4 - y) / 0.61)
          : 0
      const delta = shapeDepth + fold - gap
      const weight = delta > 0 ? 0.98 : 0.34 + 0.39 * shape + 0.08 * topT
      shifts[k + 2] = sign * clamp(delta, -0.172, 0.153) * contact * weight
    }
    // Bilaterally smooth offsets over welded vertex IDs. This preserves the
    // folds authored in the pattern and removes noise around armholes.
    const count = new Uint16Array(65536),
      sum = new Float32Array(65536 * 2)
    const idx = src.idx
    for (let pass = 0; pass < 4; pass++) {
      sum.fill(0)
      count.fill(0)
      for (let i = 0; i < idx.length; i += 3)
        for (let j = 0; j < 3; j++) {
          const a = idx[i + j],
            b = idx[i + ((j + 1) % 3)],
            A = src.id[a],
            B = src.id[b]
          if (p[3 * a + 1] < 0.1) continue
          count[A]++
          count[B]++
          for (let t = 0; t < 2; t++) {
            sum[A * 2 + t] += shifts[b * 3 + 1 + t]
            sum[B * 2 + t] += shifts[a * 3 + 1 + t]
          }
        }
      for (let i = 0; i < n; i++) {
        const h = src.id[i]
        if (!count[h]) continue
        for (let t = 0; t < 2; t++) {
          const k = 3 * i + 1 + t
          adjacent[k] = 0.49 * shifts[k] + (0.51 * sum[2 * h + t]) / count[h]
        }
      }
      shifts.set(adjacent)
    }
    for (let k = 0; k < p.length; k += 3) {
      p[k + 1] += shifts[k + 1]
      p[k + 2] += shifts[k + 2]
    }
  }
}

// Geodesic distance from a neckline or armhole. An edge is an opening only
// if it belongs to one triangle after welding UV copies by their source ID.
export function pinStitch(g: T.BufferGeometry, src: Geo) {
  const p = g.attributes.position.array,
    idx = src.idx,
    ids = src.id
  const visited = new Map<number, number>()
  for (let j = 0; j < idx.length; j += 3) {
    if (p[3 * idx[j] + 1] < 2.645) continue
    for (let t = 0; t < 3; t++) {
      const a = ids[idx[j + t]],
        b = ids[idx[j + ((t + 1) % 3)]],
        key = Math.min(a, b) * 65536 + Math.max(a, b)
      visited.set(key, (visited.get(key) ?? 0) + 1)
    }
  }
  const d = new Float32Array(65536).fill(1)
  for (const [edge, hits] of visited)
    if (hits === 1) {
      d[Math.floor(edge / 65536)] = 0
      d[edge % 65536] = 0
    }
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < idx.length; j += 3) {
      if (p[3 * idx[j] + 1] < 2.84) continue
      for (let t = 0; t < 3; t++) {
        const a = idx[j + t],
          b = idx[j + ((t + 1) % 3)],
          A = ids[a],
          B = ids[b]
        if (d[A] > 0.28 && d[B] > 0.28) continue
        const i = a * 3,
          k = b * 3
        const len = Math.sqrt((p[i] - p[k]) ** 2 + (p[i + 1] - p[k + 1]) ** 2 + (p[i + 2] - p[k + 2]) ** 2)
        d[A] = Math.min(d[A], d[B] + len)
        d[B] = Math.min(d[B], d[A] + len)
      }
    }
  }
  const values = new Float32Array(ids.length)
  for (let i = 0; i < values.length; i++) values[i] = p[i * 3 + 1] < 2.983 ? 1 : d[ids[i]]
  g.setAttribute('bindingDistance', new T.BufferAttribute(values, 1))
}

// Sculpt seam rolls, folds near waist and the subtle side pull from a dart.
// Use the same offsets for the original mesh and its extra render vertices.
export function foldPanels(g: T.BufferGeometry, s: Cloth, tag: string) {
  const p = g.attributes.position,
    norm = g.attributes.normal,
    edge = g.attributes.bindingDistance
  const strength = s.fabric === 'Satin' ? 1.04 : s.fabric === 'Velvet' ? 0.624 : 0.88
  const body = tag === 'sheath' || tag === 'halter' || tag === 'day'
  const bell = (z: number) => Math.exp(-z * z)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i) - 0.301,
      X = Math.abs(x)
    if (y < -0.57 || X > 2.21) continue
    const rim = edge.getX(i),
      taper = ramp((y - 2.98) / 0.22)
    const bound = taper * (0.0098 * bell((rim - 0.016) / 0.024) - 0.002 * bell((rim - 0.052) / 0.009))
    const phase = 1.67 * x + 1.42 * z + 0.83 * Math.sin(3.3 * x)
    const waist = bell((y - 1.751) / 0.55) * bell((X - 1.039) / 0.609)
    const strain =
      0.53 * Math.sin(y * 15.38 + phase) +
      0.47 * Math.sin(22.36 * y - 0.67 * phase + 0.42 * Math.cos(y * 4.74))
    const relief = waist * (0.012 + 0.024 * strain)
    const pull =
      bell((y - 2.81 + 0.31 * X) / 0.261) *
      bell((X - 1.117) / 0.334) *
      (0.005 + 0.009 * Math.sin(y * 27 + 8 * X + 0.47 * x))
    const dart = body
      ? ramp((y - 0.45) / 0.94) *
        ramp((3.55 - y) / 0.73) *
        ramp(z / 0.64) *
        bell((X - 0.706 - 0.069 * (y - 2.12)) / 0.04)
      : 0
    const amount = bound + strength * (relief + pull + 0.0068 * dart)
    p.setXYZ(i, x + amount * norm.getX(i), y + amount * norm.getY(i), z + 0.301 + amount * norm.getZ(i))
  }
  const orig = norm.array.slice()
  g.computeVertexNormals()
  for (let i = 0; i < p.count; i++) {
    const mix = 0.58 * ramp((p.getY(i) + 0.44) / 1.2)
    for (let t = 0; t < 3; t++)
      norm.array[3 * i + t] = orig[3 * i + t] * (1 - mix) + norm.array[3 * i + t] * mix
  }
  g.normalizeNormals()
}

/**
 * Solve the strap's final clearance in the local Y/Z section after
 * subdivision. Lower sections clear the clavicle in Z. On top of the
 * shoulder the correction rotates towards Y instead of lifting an entire
 * panel. Treat the front and back of the strap independently.
 */
export function clearStraps(g: T.BufferGeometry, block: Block, tag: string) {
  const pos = g.attributes.position,
    ii = g.index!.array,
    rows = pos.count
  const dz = new Float32Array(rows),
    dy = new Float32Array(rows)
  const counts = new Uint16Array(rows),
    tmp = new Float32Array(rows)
  const cowl = tag === 'wrap' || tag === 'midi' || tag === 'maxi'
  let active = false
  for (let i = 0; i < rows; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      X = Math.abs(x)
    if (y < 3.56 || y > 5.37 || X > 1.968 || X < 0.33) continue
    const weight = ramp((1.968 - X) / 0.177) * ramp((X - 0.33) / 0.207) * ramp((y - 3.56) / 0.4)
    const front = z > 0.24,
      a = front ? 1 : -1
    const field = front ? block.body.front : block.body.rear
    const skinZ = block.body.at(x, y, field),
      skinY = block.shoulder.at(x, z)
    const t = ramp((y - 4.48) / 0.391) * (1 - ramp((Math.abs(z - 0.15) - 0.333) / 0.406))
    const margin = (cowl ? 0.083 : 0.067) + 0.016 * ramp((1.54 - X) / 0.27)
    if (skinY >= 4.03 && Math.abs(y - skinY) < 0.27) {
      dy[i] = weight * t * clamp(skinY + 0.047 - y, 0, 0.159)
    }
    if (skinZ > -0.3 && Math.abs(skinZ - a * z) < 0.34) {
      const thickness = margin + 0.024 * ramp((y - 4.129) / 0.38)
      dz[i] = a * weight * (1 - t) * clamp(skinZ + thickness - a * z, 0, 0.236)
    }
    if (dy[i] || dz[i]) active = true
  }
  if (!active) return
  // Propagate the peak offset across a small arc, preserving the outside constraint.
  for (const q of [dy, dz]) {
    counts.fill(0)
    for (let pass = 0; pass < 4; pass++) {
      tmp.fill(0)
      for (let i = 0; i < ii.length; i += 3) {
        const a = ii[i],
          b = ii[i + 1],
          c = ii[i + 2]
        if (pos.getY(a) < 3.26) continue
        if (!pass) {
          counts[a] += 2
          counts[b] += 2
          counts[c] += 2
        }
        tmp[a] += q[b] + q[c]
        tmp[b] += q[a] + q[c]
        tmp[c] += q[a] + q[b]
      }
      for (let i = 0; i < rows; i++)
        if (counts[i]) {
          const mean = tmp[i] / counts[i]
          if (Math.abs(mean) > Math.abs(q[i])) q[i] = 0.86 * mean + 0.14 * q[i]
        }
    }
  }
  // Match offsets on the two UV copies of each open cut. At the split,
  // adjacency on one side can have a different amount of outward correction.
  const welded = new Map<string, number>()
  const master = new Uint32Array(rows)
  for (let i = 0; i < rows; i++) {
    master[i] = i
    if (pos.getY(i) < 3.15) continue
    const key =
      Math.round(pos.getX(i) * 100000) +
      ',' +
      Math.round(pos.getY(i) * 100000) +
      ',' +
      Math.round(pos.getZ(i) * 100000)
    const first = welded.get(key)
    if (first === undefined) welded.set(key, i)
    else {
      master[i] = first
      if (Math.abs(dz[first]) < Math.abs(dz[i])) dz[first] = dz[i]
      dy[first] = Math.max(dy[first], dy[i])
    }
  }
  for (let i = 0; i < rows; i++) {
    pos.setY(i, pos.getY(i) + dy[master[i]])
    pos.setZ(i, pos.getZ(i) + dz[master[i]])
  }
}

// Garment offsets are first solved on source meshes. A second, local pass
// after subdivision catches tight spots where a curved panel bridges a
// sparse part of the control mesh. The field includes the masked inserts.
export function clearContours(g: T.BufferGeometry, fit: Surface, upper: boolean, lower: boolean) {
  const p = g.attributes.position,
    idx = g.index!.array
  const dz = new Float32Array(p.count)
  let moved = false
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const front = z > 0.54 && upper && y > 2.07 && y < 4.51
    const rear = z < 0.06 && lower && y < 1.27 && y > -1.38
    if (!front && !rear) continue
    const side = ramp(((front ? 1.77 : 2.06) - Math.abs(x)) / 0.45)
    const tip = front
      ? ramp((4.51 - y) / 0.46) * ramp((y - 2.07) / 0.58)
      : ramp((1.27 - y) / 0.44) * ramp((y + 1.38) / 0.61)
    const zone = side * tip
    if (zone === 0) continue
    const outer = fit.at(x, y, front ? fit.front : fit.rear)
    if (outer < (front ? 0.83 : 0.17)) continue
    const a = front ? 1 : -1
    const gap = a * z - outer
    // Do not bridge an open neckline or project the inner facing through it.
    if (gap < -0.29 || gap > 0.074) continue
    const settle = ramp((gap + 0.29) / 0.13)
    dz[i] = a * zone * settle * clamp(0.052 - gap, 0, 0.151)
    if (dz[i] !== 0) moved = true
  }
  if (!moved) return
  // Spread the edge over neighbouring vertices. Boundary duplicates sample
  // the same location, so weld their final offsets before moving the mesh.
  const tmp = new Float32Array(p.count),
    weights = new Uint16Array(p.count)
  const peers = new Map<number, number>(),
    ids = new Int32Array(p.count).fill(-1)
  for (let pass = 0; pass < 3; pass++) {
    tmp.fill(0)
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        c = idx[i + 2]
      if (!pass) {
        weights[a] += 2
        weights[b] += 2
        weights[c] += 2
      }
      tmp[a] += dz[b] + dz[c]
      tmp[b] += dz[a] + dz[c]
      tmp[c] += dz[a] + dz[b]
    }
    for (let i = 0; i < p.count; i++)
      if (weights[i]) {
        const mean = tmp[i] / weights[i]
        if (Math.abs(mean) > Math.abs(dz[i])) dz[i] = dz[i] * 0.22 + mean * 0.78
      }
  }
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y < -1.8 || y > 4.99 || Math.abs(p.getX(i)) > 2.19) continue
    const code = Math.round(p.getX(i) * 1e4) * 1e10 + Math.round(y * 1e4) * 1e5 + Math.round(p.getZ(i) * 1e4)
    const prev = peers.get(code)
    if (prev == null) {
      peers.set(code, i)
      ids[i] = i
    } else {
      ids[i] = prev
      if (Math.abs(dz[prev]) < Math.abs(dz[i])) dz[prev] = dz[i]
    }
  }
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + (ids[i] >= 0 ? dz[ids[i]] : dz[i]))
  const n = g.attributes.normal,
    before = n.array.slice()
  g.computeVertexNormals()
  for (let i = 0; i < p.count; i++) {
    const w = ramp(Math.abs(dz[i]) * 26) * 0.76
    for (let j = i * 3; j < i * 3 + 3; j++) n.array[j] = before[j] * (1 - w) + w * n.array[j]
  }
  g.normalizeNormals()
}
