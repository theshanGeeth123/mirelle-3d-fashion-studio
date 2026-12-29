import { faceFor } from './portrait'
import type { Geo } from './assets'
import { clamp, type Look } from './catalog'
import { ramp } from './rig'

// Displace the shared topology in neutral coordinates. Every UV copy of a
// vertex follows the same displacement and every expression moves with it.
export function anatomy(mesh: Geo, xyz: Float32Array, l: Look, lash = false) {
  const rest = mesh.rest ?? mesh.point
  const pulse = (x: number) => Math.exp(-x * x)
  const oval = (x: number, y: number) => pulse(x) * pulse(y)
  const flex = clamp(0.87 + 0.0019 * l.shape.build - 0.0012 * l.shape.arm, 0.52, 1.13)
  // Use the same opening fraction for both eyelids and the lash mesh.
  const blink = mesh.targets.blink
  if (blink) {
    const { left, right } = faceFor(l.id)
    const aperture = (left[4] - left[3] + right[4] - right[3]) / (2 * (right[2] - left[2]))
    const fraction = clamp(0.086 + (0.165 - aperture) * 1.04, 0.047, 0.139)
    for (let i = 0; i < blink.i.length; i++) {
      const j = 3 * blink.i[i]
      for (let a = 0; a < 3; a++) xyz[j + a] += blink.p[i * 3 + a] * fraction
    }
  }
  if (lash) return
  for (let j = 0; j < xyz.length; j += 3) {
    const x = rest[j],
      X = Math.abs(x),
      side = Math.sign(x),
      y = rest[j + 1],
      z = rest[j + 2]
    if (y > 6.09 && y < 6.77 && X > 0.59 && z < 0.61) {
      // Soften the lower lobe and blend it into the jaw; preserve the
      // cartilage relief above the attachment and the jewellery anchor.
      const lobe = oval((X - 0.759) / 0.083, (y - 6.214) / 0.083) * ramp((z - 0.16) / 0.16)
      xyz[j] -= side * (0.039 * lobe + 0.013 * oval((X - 0.785) / 0.074, (y - 6.408) / 0.143))
      xyz[j + 1] -= 0.021 * lobe * ramp((0.777 - X) / 0.071)
      xyz[j + 2] += 0.017 * lobe
    }
    // The head is fitted only once, after subdivision, in relief.ts.
    if (y > 5.48) continue
    if (y > 3.95 && X < 1.87) {
      const front = ramp((z - 0.31) / 0.42)
      const tendon = oval((X - 0.27 - 0.28 * (y - 4.41)) / 0.077, (y - 4.99) / 0.59)
      const clavicle = oval((y - 4.433 + 0.087 * X - 0.057 * Math.sin(X * 3.8)) / 0.065, (X - 0.82) / 0.55)
      const hollow = oval(X / 0.158, (y - 4.47) / 0.135)
      const shoulder = oval((X - 1.488) / 0.278, (y - 4.334) / 0.261)
      const neck = oval((X - 0.354 - 0.123 * (5.17 - y)) / 0.109, (y - 4.92) / 0.34)
      xyz[j + 2] +=
        front * (0.026 * tendon + 0.029 * clavicle - 0.042 * hollow + 0.0145 * neck + 0.015 * shoulder)
      xyz[j + 1] += 0.014 * shoulder
    } else if (X > 2.14 && y > -0.6) {
      const upper = oval((X - 2.32) / 0.3, (y - 3.86) / 0.45)
      const elbow = oval((X - 3.02) / 0.263, (y - 2.617) / 0.38)
      const forearm = oval((X - 3.535) / 0.32, (y - 2.06) / 0.46)
      const wrist = oval((X - 4.001) / 0.24, (y - 1.29) / 0.173)
      xyz[j] += side * flex * (0.024 * upper - 0.015 * elbow + 0.021 * forearm - 0.016 * wrist)
      xyz[j + 2] += flex * (0.016 * upper + 0.021 * forearm - 0.013 * wrist) * Math.tanh((z - 0.97) * 2)
      if (X > 4.1 && y < 1.19) {
        const u = ramp((1.13 - y) / 0.83),
          f = clamp((X - 4.21) / 0.62)
        xyz[j + 2] += 0.031 * f * u
        xyz[j] -= side * 0.099 * u * u * f
        xyz[j + 1] += 0.054 * u * f
      }
    } else if (y < -1.8 && y > -7.73 && X < 2.36) {
      const front = ramp((z - 0.27) / 0.36),
        back = ramp((0.22 - z) / 0.35)
      const knee = oval((X - 1.306) / 0.242, (y + 3.79) / 0.257)
      const calf = oval((X - 1.344) / 0.3, (y + 5.126) / 0.69)
      const shin = oval((X - 1.386 - 0.07 * (-y - 4.2)) / 0.119, (y + 5.48) / 1.074)
      const tendon = oval((X - 1.576) / 0.127, (y + 7.024) / 0.58)
      xyz[j + 2] += flex * (front * (0.034 * knee + 0.021 * shin) - back * (0.042 * calf + 0.02 * tendon))
      // Differential bulk of the two heads of the calf and a gradual
      // transition into the Achilles tendon and ankle.
      const medial = oval((X - 1.132) / 0.237, (y + 5.04) / 0.685)
      const lateral = oval((X - 1.645) / 0.196, (y + 4.79) / 0.72)
      xyz[j + 2] -= back * flex * (0.022 * medial + 0.015 * lateral)
      xyz[j] += side * (0.014 * (shin - calf) - 0.013 * medial + 0.009 * lateral)
    }
  }
}

// Tangential relaxation removes flat bands in the mouth, chin and ankle.
// UV duplicates use shared neighbourhoods. Never move an eyelid, iris or the
// edge of a masked region. The rest-space rig and all measurements are retained.
export function polish(src: Geo, p: Float32Array) {
  const r = src.rest!,
    count = src.id.length
  const ids = src.id
  let max = 0
  for (let i = 0; i < count; i++) max = Math.max(max, ids[i])
  const focal = new Float32Array(count),
    inv = new Float32Array(max + 1),
    sum = new Float32Array((max + 1) * 3)
  for (let i = 0; i < count; i++) {
    const x = Math.abs(r[i * 3]),
      y = r[i * 3 + 1],
      z = r[i * 3 + 2]
    focal[i] =
      y > 5.58
        ? z > 1.14 && x < 0.42 && y > 5.89 && y < 6.9
          ? 0
          : x > 0.67
            ? 0.285
            : 0.528
        : x > 3.8 || y < -7.6
          ? 0.058
          : y > 3.61 || y < -0.98
            ? 0.147
            : 0.06
  }
  for (const v of src.idx) inv[ids[v]] += 2
  for (let n = 0; n < 2; n++) {
    sum.fill(0)
    for (let i = 0; i < src.idx.length; i += 3) {
      const a = src.idx[i],
        b = src.idx[i + 1],
        c = src.idx[i + 2]
      const A = 3 * ids[a],
        B = 3 * ids[b],
        C = 3 * ids[c]
      for (let t = 0; t < 3; t++) {
        const x = p[3 * a + t],
          y = p[3 * b + t],
          z = p[3 * c + t]
        sum[A + t] += y + z
        sum[B + t] += x + z
        sum[C + t] += x + y
      }
    }
    for (let i = 0; i < count; i++) {
      const k = ids[i],
        m = inv[k]
      if (!m || !focal[i]) continue
      for (let j = 0; j < 3; j++)
        p[3 * i + j] += clamp(sum[3 * k + j] / m - p[3 * i + j], -0.045, 0.045) * focal[i]
    }
  }
}
