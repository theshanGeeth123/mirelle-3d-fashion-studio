import { faceFor } from './portrait'
import { arches } from './brows'
import { faceBorders } from './faceBorder'
import { samples } from './cheekColors'
import { cheekSample, evenLight } from './complexion'
import type { Zone } from './portraitFit'
export type Point = [number, number]
export const handles = [36, 39, 42, 45, 19, 24, 31, 35, 33, 48, 54, 51, 57, 4, 12, 8, 1, 15]
// 68-point landmark indices. A mirror changes winding as well as coordinates.
export const mirror68 = [
  16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 27, 28,
  29, 30, 35, 34, 33, 32, 31, 45, 44, 43, 42, 47, 46, 39, 38, 37, 36, 41, 40, 54, 53, 52, 51, 50, 49, 48, 59,
  58, 57, 56, 55, 64, 63, 62, 61, 60, 67, 66, 65,
]
const bound = (x: number, l = 0, h = 1) => Math.max(l, Math.min(h, x))
const ramp = (t: number) => {
  t = bound(t)
  return t * t * (3 - 2 * t)
}

// Target landmarks are in the same neutral UV space as the rig.
// The jaw path uses the measured boundary of the particular face tile.
export function targetPoints(id: number): Point[] {
  const t = faceFor(id),
    a = t.left,
    b = t.right,
    m = t.mouth,
    n = t.nose,
    outline = faceBorders[id]
  const dst: Point[] = []
  for (let i = 0; i < 17; i++) {
    const phase = Math.sin(Math.min(1, Math.min(i, 16 - i) / 8) * Math.PI * 0.5)
    const y = bound((a[4] + b[4]) * 0.5 + (t.chin - 2 - (a[4] + b[4]) * 0.5) * phase, 0, 511)
    const k = Math.floor(y / 16),
      frac = y / 16 - k,
      p = k * 2 + (i > 8 ? 1 : 0)
    dst.push([i === 8 ? m[0] : outline[p] * (1 - frac) + outline[p + 2] * frac, y])
  }
  for (let i = 0; i < 2; i++) {
    const u = arches[id][i]
    for (let j = 0; j < 5; j++) {
      const k = 2 * (i ? j : 4 - j)
      dst.push([u[k], u[k + 1]])
    }
  }
  const top = (a[6] + b[6]) * 0.5
  for (let k = 0; k < 4; k++) dst.push([n[0], top + ((n[1] - top) * k) / 3])
  dst.push([n[2], n[4] - 3], [n[3], n[4] + 1], [n[0], n[7]], [n[5], n[4] + 1], [n[6], n[4] - 3])
  for (const [index, e] of [a, b].entries()) {
    const x = index ? e[5] : e[0],
      u = index ? e[0] : e[5]
    const lx = 0.58 * e[2] + 0.42 * x,
      rx = 0.58 * e[2] + 0.42 * u
    dst.push(
      [x, index ? e[6] : e[1]],
      [lx, e[3] + 1],
      [rx, e[3] + 1],
      [u, index ? e[1] : e[6]],
      [rx, e[4] - 1],
      [lx, e[4] - 1],
    )
  }
  const [x, y, l, yl, r, yr, high, low] = m
  const lip = (s: number) => x + (s < 0 ? x - l : r - x) * s
  dst.push(
    [l, yl],
    [lip(-0.67), 0.45 * yl + 0.55 * high],
    [lip(-0.28), high - 1],
    [x, high + 1],
    [lip(0.28), high - 1],
    [lip(0.67), 0.45 * yr + 0.55 * high],
    [r, yr],
    [lip(0.66), 0.35 * yr + 0.65 * low],
    [lip(0.32), low - 2],
    [x, low],
    [lip(-0.32), low - 2],
    [lip(-0.66), 0.35 * yl + 0.65 * low],
  )
  for (const s of [-0.81, -0.38, 0, 0.38, 0.81, 0.38, 0, -0.38]) {
    const mid = y + Math.abs(s) * ((s < 0 ? yl : yr) - y)
    dst.push([lip(s), mid + (dst.length >= 65 ? 1.8 : -1.8)])
  }
  return dst
}

// Local weighted similarity: fit rotation, scale and translation around
// each query, instead of stretching one global rectangle over the cheeks.
export function mapping(from: Point[], to: Point[]) {
  if (!from.length || from.length !== to.length) throw Error('Align the portrait guides first.')
  const w = new Float64Array(from.length)
  return (x: number, y: number): Point => {
    let s = 0,
      a = 0,
      b = 0,
      c = 0,
      d = 0
    for (let j = 0; j < from.length; j++) {
      const u = from[j][0] - x,
        v = from[j][1] - y
      const dist = u * u + v * v
      if (dist < 0.0001) return [...to[j]]
      const k = (w[j] = 1 / ((dist + 1) * Math.sqrt(dist + 42)))
      s += k
      a += from[j][0] * k
      b += from[j][1] * k
      c += to[j][0] * k
      d += to[j][1] * k
    }
    a /= s
    b /= s
    c /= s
    d /= s
    let dot = 0,
      cross = 0,
      len = 0
    for (let j = 0; j < from.length; j++) {
      const u = from[j][0] - a,
        v = from[j][1] - b,
        X = to[j][0] - c,
        Y = to[j][1] - d
      dot += w[j] * (u * X + v * Y)
      cross += w[j] * (u * Y - v * X)
      len += w[j] * (u * u + v * v)
    }
    len = Math.max(1e-10, len)
    return [c + ((x - a) * dot - (y - b) * cross) / len, d + ((x - a) * cross + (y - b) * dot) / len]
  }
}
// Move hidden points with the visible handles, even after linked manual edits.
export function adjustPoints(p: Point[], dense?: Point[]) {
  if (dense?.length !== 68) return
  const warp = mapping(
    handles.map((i) => dense[i]),
    p,
  )
  return dense.map(([x, y]) => warp(x, y))
}
export function project(source: Uint8ClampedArray, p: Point[], id: number, dense?: Point[]) {
  const dst = targetPoints(id)
  const warp =
    dense?.length === 68
      ? mapping(dst, dense)
      : mapping(
          handles.map((i) => dst[i]),
          p,
        )
  const result = new Uint8ClampedArray(512 * 512 * 4)
  // Four-texel bilinear grid. The final sampling pass uses the original
  // crop, without a second rasterization of the skin or generated features.
  const grid = new Float32Array(129 * 129 * 2)
  for (let i = 0; i < 129 * 129; i++) {
    const q = warp(4 * (i % 129), 4 * Math.floor(i / 129))
    grid[i * 2] = 2 * q[0]
    grid[i * 2 + 1] = 2 * q[1]
  }
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const j = 2 * ((x >> 2) + 129 * (y >> 2)),
        a = (x % 4) / 4,
        b = (y % 4) / 4
      const interp = (j: number) =>
        (grid[j] * (1 - a) + grid[j + 2] * a) * (1 - b) + (grid[j + 258] * (1 - a) + grid[j + 260] * a) * b
      const u = interp(j),
        v = interp(j + 1),
        U = bound(u, 0, 598.999),
        V = bound(v, 0, 598.999)
      const i = 4 * (Math.floor(U) + 600 * Math.floor(V)),
        t = 4 * (x + 512 * y)
      const dx = U % 1,
        dy = V % 1
      for (let k = 0; k < 3; k++) {
        const h = i + k
        result[t + k] =
          (source[h] * (1 - dx) + source[h + 4] * dx) * (1 - dy) +
          (source[h + 2400] * (1 - dx) + source[h + 2404] * dx) * dy
      }
      result[t + 3] = 255 * ramp(Math.min(u, v, 599 - u, 599 - v) / 18)
    }
  evenLight(result, id)
  return result
}
export function finishTile(d: Uint8ClampedArray, id: number, regions: Zone[], amount: number) {
  const ref = samples[id],
    own = cheekSample(d, id)
  const ratio = ref.map((v, i) => bound(v / Math.max(16, own[i]), 0.56, 2.4))
  const base = regions.includes('Outline') ? 1 : 0,
    eye = regions.includes('Eyes') ? 1 : 0,
    nose = regions.includes('Nose') ? 1 : 0,
    lip = regions.includes('Mouth') ? 1 : 0
  const { nose: n, left: a, right: b, mouth: m, chin } = faceFor(id)
  const outline = faceBorders[id]
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const i = 4 * (y * 512 + x),
        e = x < n[0] ? a : b
      const eyes =
        ramp((119 - Math.abs(x - e[2])) / 32) * ramp((y - e[3] + 114) / 34) * ramp((e[4] + 43 - y) / 36)
      const bridge =
        ramp((95 - Math.abs(x - n[0])) / 40) * ramp((n[7] + 31 - y) / 31) * ramp((y - e[4] + 11) / 52)
      const lips =
        ramp((m[4] - m[2] + 82 - 2 * Math.abs(x - m[0])) / 64) *
        ramp((y - m[6] + 34) / 29) *
        ramp((m[7] + 32 - y) / 31)
      const region = bound(
        base * (1 - Math.max(eyes, bridge, lips)) + eye * eyes + nose * bridge + lip * lips,
      )
      const r = (y >> 4) * 2,
        f = (y % 16) / 16
      const border = Math.min(
        x - outline[r] * (1 - f) - outline[r + 2] * f,
        outline[r + 1] * (1 - f) + outline[r + 3] * f - x,
        chin - y,
        y - 24,
      )
      const edge = ramp((border - 12) / 58)
      const w = (d[i + 3] / 255) * edge * region * bound(amount / 100)
      for (let k = 0; k < 3; k++) {
        const gain = ratio[k] * 0.84 + ratio[1] * 0.16
        d[i + k] = w > 0.002 ? d[i + k] * gain : ref[k]
      }
      // Discard unused background pixels before serialization.
      d[i + 3] = w * 255
    }
  return {
    tone: Math.round(bound((own[1] / ref[1] - 1) * 245, -82, 84)),
    undertone: Math.round(bound((own[0] / (own[2] + 16) - ref[0] / (ref[2] + 16)) * 147, -68, 68)),
  }
}
