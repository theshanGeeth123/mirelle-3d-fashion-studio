import type { BufferGeometry } from 'three'
import type { Look } from './catalog'
import { ramp } from './rig'

// Small anatomical planes in bind space. Use signed displacement along
// anatomical axes so UV twins receive the same change, even at a normal seam.
// The fitted collision shell is sampled only after these offsets are applied.
export function surfaceLandmarks(g: BufferGeometry, shape: Look['shape']) {
  const q = g.attributes.rest.array,
    p = g.attributes.position.array
  const bell = (x: number, y: number) => Math.exp(-x * x - y * y)
  const tone = 0.94 + 0.0011 * shape.arm - 0.0014 * shape.build
  for (let i = 0; i < q.length; i += 3) {
    const x = Math.abs(q[i]),
      side = Math.sign(q[i]),
      y = q[i + 1],
      z = q[i + 2]
    if (y > 5.4 || y < -7.62) continue
    if (y < -1.42 && x < 2.2) {
      const knee = bell((x - 1.3) / 0.248, (y + 3.54) / 0.232)
      const sideKnee = bell((Math.abs(x - 1.31) - 0.251) / 0.121, (y + 3.65) / 0.264)
      const innerQuad = bell((x - 0.91) / 0.239, (y + 3.02) / 0.465)
      const outerQuad = bell((x - 1.52 - 0.093 * (y + 2.7)) / 0.257, (y + 2.25) / 0.76)
      const crest = bell((x - 1.359 + 0.066 * (y + 3.96)) / 0.091, (y + 5.03) / 1.16)
      const outer = bell((x - 1.739 + 0.082 * (y + 4.5)) / 0.223, (y + 4.65) / 0.693)
      const inner = bell((x - 1.213 + 0.097 * (y + 4.6)) / 0.223, (y + 4.95) / 0.748)
      const tendon = bell((x - 1.55) / 0.119, (y + 6.69) / 0.577)
      const ankle = bell((Math.abs(x - 1.59) - 0.204) / 0.077, (y + 7.186 - 0.424 * (1.59 - x)) / 0.143)
      const f = ramp((z - 0.123) / 0.617),
        back = ramp((0.29 - z) / 0.46),
        w = tone * ramp((-y - 1.42) / 0.65) * ramp((y + 7.62) / 0.33)
      p[i] +=
        side *
        w *
        (0.016 * outerQuad -
          0.016 * innerQuad +
          0.014 * outer -
          0.013 * inner +
          0.018 * ankle * Math.sign(x - 1.59))
      p[i + 2] +=
        w *
        (f * (0.025 * knee - 0.012 * sideKnee + 0.014 * innerQuad + 0.018 * outerQuad + 0.017 * crest) -
          back * (0.023 * inner + 0.014 * outer + 0.013 * tendon))
    } else if (x > 1.83 && y > 0.34) {
      const deltoid = bell((x - 2.113) / 0.34, (y - 4.122) / 0.48)
      const elbow = bell((x - 3.271) / 0.194, (y - 2.623) / 0.26)
      const forearm = bell((x - 3.68 + 0.612 * (y - 2.32)) / 0.19, (y - 2.24) / 0.431)
      const hand = bell((x - 4.542) / 0.219, (y - 0.979) / 0.332)
      const finger = Math.cos(29.8 * (z + 0.685 * y) + 2.3)
      const wrist = bell((x - 4.37) / 0.12, (y - 1.447) / 0.145)
      const back = ramp((0.45 - z) / 0.65)
      const w = tone * ramp((x - 1.83) / 0.42)
      p[i] +=
        side *
        w *
        (0.019 * deltoid +
          0.018 * back * elbow +
          0.016 * forearm +
          0.013 * wrist +
          (0.006 + 0.0052 * finger) * hand)
      p[i + 2] += w * (0.017 * deltoid * Math.tanh((z - 0.171) * 5) - 0.015 * elbow * back + 0.008 * forearm)
    } else if (y > 3.77 && y < 5.4) {
      const clav = bell((y - 4.414 + 0.09 * x - 0.049 * Math.sin(x * 3.76)) / 0.079, (x - 0.844) / 0.599)
      const socket = bell((x - 1.338) / 0.19, (y - 4.22) / 0.254)
      const neck = bell((x - 0.325 - 0.163 * (y - 4.93)) / 0.058, (y - 4.949) / 0.437)
      const blade = bell((x - 0.93 + 0.186 * (y - 4.334)) / 0.512, (y - 4.169) / 0.33)
      const w = ramp((5.4 - y) / 0.236) * ramp((y - 3.77) / 0.35)
      p[i + 2] +=
        w *
        (ramp((z - 0.278) / 0.419) * (0.009 * clav - 0.012 * socket + 0.009 * neck) -
          ramp((-z - 0.054) / 0.38) * 0.019 * blade)
    }
  }
}
