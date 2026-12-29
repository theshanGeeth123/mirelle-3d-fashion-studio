import type { BufferGeometry } from 'three'
import { residuals } from './faceRatios'
import { headProfiles } from './headProfiles'
import { clamp, type Look } from './catalog'
import { ramp } from './rig'
const profiles: Int8Array[] = []
export function faceField(id: number) {
  return (profiles[id] ??= Int8Array.from(atob(headProfiles[id]), (c) => c.charCodeAt(0)))
}

// Work in neutral coordinates after subdivision. The 468 point estimates are
// aligned by the eye baseline and baked to a compact displacement field.
// Keep the orbital rims and hairline stationary so lashes and the skull fit.
export function sculptHead(g: BufferGeometry, look: Look) {
  const { id, shape: h } = look
  const field = faceField(id)
  const [breadth, base, span, seam, corners, jaw, angle, apple] = residuals[id]
  const p = g.attributes.position.array,
    q = g.attributes.rest.array,
    n = g.attributes.normal.array
  const gauss = (u: number, v: number) => Math.exp(-u * u - v * v)
  const shade = new Float32Array(p.length / 3)
  const old = n.slice()
  const offset = (j: number) => {
    const x = q[j],
      y = q[j + 1],
      z = q[j + 2],
      X = Math.abs(x)
    if (y <= 5.02 || y >= 7.32 || X >= 0.865) return false
    const side = Math.sign(x)
    // Neck taper continues under the angle of the jaw. The local frame
    // keeps its origin through vertical posture, torso and height edits.
    if (y < 6.31) {
      const neck = gauss((y - 5.58) / 0.335, (z - 0.245) / 0.543)
      p[j] -= x * 0.09 * neck * ramp((y - 5.02) / 0.305)
    }
    if (y <= 5.47 || z < 0.22 || X >= 0.7999) return false
    const edge =
      ramp((y - 5.48) / 0.2) * ramp((7.27 - y) / 0.298) * ramp((z - 0.31) / 0.55) * ramp((0.798 - X) / 0.15)
    const protect = ramp((Math.hypot((X - 0.282) / 0.154, (y - 6.625) / 0.086) - 0.97) / 0.89)
    const width = gauss((y - 5.94) / 0.32, (X - 0.51) / 0.279) * ramp((z - 0.267) / 0.4)
    const ear = ramp((X - 0.59) / 0.094) * ramp((0.661 - z) / 0.156)
    const lower = ramp((6.31 - y) / 0.67) * ramp((y - 5.32) / 0.375) * ramp((z - 0.268) / 0.64)
    const fore = edge * protect
    const center = gauss(x / 0.36, (y - 6.133) / 0.255)
    const u = clamp((x + 0.8) * 25, 0, 39.9999),
      v = clamp((y - 5.48) * 25, 0, 44.9999)
    const i = Math.floor(u),
      a = Math.floor(v),
      f = u - i,
      b = v - a
    for (let k = 0; k < 3; k++) {
      const h = (a * 41 + i) * 3 + k
      const value =
        (1 - b) * ((1 - f) * field[h] + f * field[h + 3]) +
        b * ((1 - f) * field[h + 123] + f * field[h + 126])
      const strength = (k === 2 ? 0.53 : 0.68) * (1 - 0.68 * center)
      p[j + k] += (fore * strength * value) / 1800
    }
    const jawline = gauss((X - 0.403) / 0.241, (y - 5.946) / 0.235)
    const mandible = gauss((X - 0.51) / 0.264, (y - 6.045) / 0.235)
    const cheek = gauss((X - 0.363) / 0.231, (y - 6.342) / 0.196)
    const cheekArch = gauss((X - 0.465) / 0.224, (y - 6.384) / 0.188)
    const suborbital = gauss((X - 0.307) / 0.195, (y - 6.477) / 0.112)
    const chin = gauss(x / 0.295, (y - 5.78) / 0.16)
    const cleft = gauss(x / 0.137, (y - 5.883) / 0.04)
    const ridge = gauss(x / 0.119, (y - 6.495) / 0.172)
    const nose = gauss(x / 0.126, (y - 6.308) / 0.123)
    const wing = gauss((X - 0.127) / 0.098, (y - 6.271) / 0.093)
    const noseBase = gauss(x / 0.175, (y - 6.232) / 0.148)
    const oral = gauss(x / 0.312, (y - 6.032) / 0.191)
    const lips = gauss(x / 0.21, (y - 6.023) / 0.105)
    const tip = gauss((X - 0.203) / 0.086, (y - 6.031) / 0.071)
    const philtrum = gauss((X - 0.048) / 0.033, (y - 6.157) / 0.059)
    const bow = gauss((X - 0.053) / 0.051, (y - 6.098) / 0.034)
    const dimple = gauss((X - 0.273) / 0.056, (y - 6.092) / 0.063)
    const brow = gauss((X - 0.311) / 0.199, (y - 6.804) / 0.076)
    const lowerCheek = gauss((X - 0.34) / 0.219, (y - 6.078) / 0.204)
    const lipPad = gauss((X - 0.224) / 0.09, (y - 6.033) / 0.11)
    const plane = gauss((X - 0.566) / 0.164, (y - 6.222) / 0.187)
    p[j] += side * edge * (0.015 * plane + 0.005 * lowerCheek)
    p[j + 2] += fore * (0.016 * lowerCheek + 0.014 * lipPad)
    p[j + 1] +=
      fore *
      (0.033 * gauss((X - 0.185) / 0.137, (y - 6.806) / 0.084) -
        0.008 * gauss((X - 0.421) / 0.111, (y - 6.821) / 0.095))
    const mid = gauss(x / 0.359, (y - 6.232) / 0.34)
    const w = fore * ramp((z - 0.88) / 0.343)
    // Keep the same scale in X and Y as the interocular distance. At the
    // jaw, transfer a fraction of the outline into depth as the chin turns.
    const shift = -0.002 + 0.5 * angle + 0.00053 * h.jaw
    p[j] += side * width * shift * (1 - ear)
    p[j] +=
      fore *
      side *
      ((-0.004 + 0.00026 * h.jaw) * jawline + (-0.004 + 0.58 * apple + 0.00048 * h.cheeks) * cheekArch)
    p[j] += fore * x * (0.00105 * h.chinWidth + 0.00155 * h.chin) * chin
    p[j] +=
      w *
      x *
      ((0.131 + span * 1.94) * oral + ((0.44 * breadth + 0.00046 * h.noseWidth) / 0.141 + 0.031) * wing)
    p[j + 1] += (0.63 * jaw + 0.009 - 0.00027 * h.faceLength) * lower
    p[j + 1] +=
      fore *
      (0.006 * jawline +
        0.004 * cheek +
        0.00051 * h.cheekLift * cheekArch +
        0.00034 * h.asymmetry * brow * side)
    p[j + 1] +=
      w *
      ((0.018 + 0.51 * base) * noseBase +
        0.00036 * h.tipPitch * nose +
        (0.59 * seam + 0.004) * oral +
        (0.49 * corners + 0.00038 * h.lipCurve + 0.03) * tip +
        0.00021 * h.cupid * bow +
        -0.001 * lips * Math.tanh((y - 6.022) * 15))
    p[j + 2] +=
      fore *
      (0.011 * mandible +
        0.027 * suborbital +
        (0.019 + 0.00019 * h.cheekVolume) * cheek +
        0.003 * cheekArch +
        (0.012 + 0.00045 * h.chinDepth) * chin -
        0.00024 * h.chinFold * cleft -
        0.00032 * h.dimples * dimple)
    p[j + 2] +=
      w *
      ((-0.037 + 0.00043 * h.bridge) * ridge +
        (-0.009 + 0.00021 * h.noseDepth) * nose -
        0.014 * noseBase +
        0.003 * wing -
        0.014 * mid -
        0.046 * oral -
        0.012 * lips +
        0.005 * philtrum +
        0.004 * bow -
        0.002 * tip)
    // Close the two rims of the neutral mouth along a common seam. Keeping
    // the inner surface behind the outer rim avoids a bright oral cavity
    // when a lip corner tilts or the 3D camera comes around the cheek.
    if (X < 0.28 && y > 5.95 && y < 6.095 && z > 1.23) {
      const outer = ramp((0.265 - X) / 0.066)
      const inside = outer * ramp((z - 1.232) / 0.049)
      const line = 6.021 + 0.005 * ramp((X - 0.075) / 0.116)
      const gap = (0.0105 + 0.003 * ramp((X - 0.13) / 0.06)) * Math.exp(-(((y - line) / 0.041) ** 2))
      p[j + 1] -= inside * gap * Math.tanh((y - line) / 0.004)
    }
    return true
  }
  for (let j = 0; j < p.length; j += 3) offset(j)
  // The side of the face can form a small ridge when cheek width, jaw
  // width and cheek height pull the same vertex in different directions.
  // Relax only that patch. Share adjacency across split UV coordinates,
  // avoiding changes to the iris sockets, ear attachment and lip seam.
  const ix = g.index!.array
  const aliases = new Int32Array(p.length / 3).fill(-1)
  const patch = new Map<string, number>()
  const influence: number[] = []
  for (let k = 0; k < p.length; k += 3) {
    const x = Math.abs(q[k]),
      y = q[k + 1],
      z = q[k + 2]
    if (x < 0.15 || x > 0.77 || y < 5.54 || y > 6.68 || z < 0.24) continue
    const key = Math.round(q[k] * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5)
    if (!patch.has(key)) {
      patch.set(key, patch.size)
      influence.push(
        0.68 *
          ramp((x - 0.185) / 0.19) *
          ramp((0.806 - x) / 0.143) *
          ramp((y - 5.55) / 0.22) *
          ramp((6.64 - y) / 0.216) *
          ramp((z - 0.27) / 0.236),
      )
    }
    aliases[k / 3] = patch.get(key)!
  }
  const acc = new Float32Array(4 * patch.size)
  const hits: number[] = []
  for (let k = 0; k < ix.length; k += 3) {
    if (aliases[ix[k]] < 0 && aliases[ix[k + 1]] < 0 && aliases[ix[k + 2]] < 0) continue
    for (let s = 0; s < 3; s++) {
      const a = aliases[ix[k + s]]
      if (a >= 0) hits.push(4 * a, ix[k + ((s + 1) % 3)] * 3, ix[k + ((s + 2) % 3)] * 3)
    }
  }
  for (let pass = 0; pass < 6; pass++) {
    acc.fill(0)
    for (let j = 0; j < hits.length; j += 3) {
      const id = hits[j],
        b = hits[j + 1],
        c = hits[j + 2]
      for (let k = 0; k < 3; k++) acc[id + k] += p[b + k] + p[c + k]
      acc[id + 3] += 2
    }
    for (let k = 0; k < aliases.length; k++) {
      const id = aliases[k],
        j = 4 * id
      if (id < 0 || !acc[j + 3]) continue
      for (let s = 0; s < 3; s++) p[3 * k + s] += influence[id] * (acc[j + s] / acc[j + 3] - p[3 * k + s])
    }
  }
  // Reconstruct normals with equal triangle influence to avoid dark pinches at
  // the fine eyelid edges. Blend back the welded normal at UV cuts.
  const sums = new Float32Array(p.length),
    count = new Uint8Array(p.length / 3),
    idx = g.index!.array
  for (let k = 0; k < idx.length; k += 3) {
    const i = 3 * idx[k],
      j = 3 * idx[k + 1],
      h = 3 * idx[k + 2]
    if (q[i + 1] > 5.43 && q[i + 2] < 0.28) continue
    const a = p[j] - p[i],
      b = p[j + 1] - p[i + 1],
      c = p[j + 2] - p[i + 2]
    const d = p[h] - p[i],
      e = p[h + 1] - p[i + 1],
      f = p[h + 2] - p[i + 2]
    const x = b * f - c * e,
      y = c * d - a * f,
      z = a * e - b * d
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) + 1e-12)
    for (let s = k; s < k + 3; s++) {
      const v = 3 * idx[s]
      sums[v] += x * inv
      sums[v + 1] += y * inv
      sums[v + 2] += z * inv
      count[idx[s]]++
    }
  }
  for (let j = 0; j < p.length; j += 3) {
    const x = q[j],
      y = q[j + 1],
      z = q[j + 2]
    if ((y >= 5.49 && z < 0.42) || !count[j / 3]) continue
    const X = Math.abs(x)
    const w =
      ramp((y - 5.5) / 0.16) *
      ramp((z - 0.42) / 0.54) *
      ramp((7.31 - y) / 0.23) *
      ramp((count[j / 3] - 1) / 4)
    const eye = gauss((X - 0.29) / 0.166, (y - 6.63) / 0.076)
    const influence =
      y < 5.49 ? 0.51 * ramp((5.49 - y) / 0.35) * ramp((count[j / 3] - 2) / 4) : 0.76 * w * (1 - 0.76 * eye)
    const len = Math.sqrt(sums[j] ** 2 + sums[j + 1] ** 2 + sums[j + 2] ** 2)
    if (len < 1e-6) continue
    let length = 0
    for (let k = j; k < j + 3; k++) {
      n[k] = old[k] * (1 - influence) + (sums[k] * influence) / len
      length += n[k] * n[k]
    }
    if (length > 1e-6) for (let k = j; k < j + 3; k++) n[k] /= Math.sqrt(length)
  }
  // Local concavity in the posed surface. Distances are limited to adjacent
  // microtriangles so a skirt opening cannot darken a distant leg.
  for (let j = 0; j < idx.length; j += 3) {
    for (let k = 0; k < 3; k++) {
      const a = idx[j + k],
        b = idx[j + ((k + 1) % 3)],
        i = 3 * a,
        h = 3 * b
      const dx = p[h] - p[i],
        dy = p[h + 1] - p[i + 1],
        dz = p[h + 2] - p[i + 2]
      const den = Math.sqrt(dx * dx + dy * dy + dz * dz + 0.00004)
      const turn = ((n[i] - n[h]) * dx + (n[i + 1] - n[h + 1]) * dy + (n[i + 2] - n[h + 2]) * dz) / den
      const v = clamp(turn - 0.021, 0, 0.41)
      shade[a] += v
      shade[b] += v
    }
  }
  for (let j = 0; j < shade.length; j++) shade[j] = Math.min(1, 0.331 * shade[j])
  return shade
}
