import type { Values } from './catalog'
import type { Geo } from './assets'

// New controls describe local volumes independently of the base rib cage,
// pelvic breadth and the general chest/seat morphs in the original GLBs.
export const contourDefaults = () => ({
  bustSize: 0,
  bustHeight: 0,
  bustSpacing: 0,
  gluteSize: 0,
  gluteHeight: 0,
  hipCurve: 0,
})
const neutral: Values = {
  build: 0,
  softness: 0,
  muscle: 0,
  shoulders: 0,
  back: 0,
  ribs: 0,
  chest: 0,
  arm: 0,
  forearm: 0,
  waist: 0,
  abdomen: 0,
  hips: 0,
  seat: 0,
  thigh: 0,
  calf: 0,
  ...contourDefaults(),
}
export const figureKeys = Object.keys(neutral)
function figure(name: string, detail: string, coords: Values) {
  return { name, detail, values: { ...neutral, ...coords } }
}
// No head, height, age or limb length is part of a silhouette. Never change
// those when applying, blending or restoring a silhouette on a saved profile.
export const figures = [
  figure('Balanced', 'Even proportions', {}),
  figure('Slender', 'Narrow frame', {
    build: -44,
    softness: -19,
    shoulders: -23,
    hips: -33,
    chest: -19,
    bustSize: -36,
    gluteSize: -24,
    arm: -14,
    thigh: -21,
    waist: -10,
    calf: -12,
  }),
  figure('Athletic', 'Defined shoulders', {
    build: 23,
    muscle: 52,
    shoulders: 55,
    ribs: 18,
    back: 34,
    chest: 12,
    bustSize: -15,
    arm: 34,
    forearm: 13,
    waist: 17,
    hips: 13,
    gluteSize: 21,
    gluteHeight: 20,
    thigh: 39,
    calf: 27,
  }),
  figure('Hourglass', 'Defined waist', {
    build: 18,
    softness: 18,
    shoulders: 15,
    chest: 33,
    ribs: 6,
    bustSize: 49,
    bustHeight: 13,
    waist: -33,
    abdomen: -12,
    hips: 40,
    seat: 14,
    gluteSize: 43,
    hipCurve: 25,
    thigh: 19,
    calf: 7,
  }),
  figure('Pear', 'Fuller hips', {
    build: 12,
    softness: 22,
    shoulders: -26,
    back: -9,
    ribs: -16,
    chest: -20,
    bustSize: -18,
    waist: -7,
    hips: 66,
    seat: 13,
    gluteSize: 50,
    hipCurve: 42,
    thigh: 40,
    calf: 14,
  }),
  figure('V frame', 'Broader upper body', {
    build: 14,
    shoulders: 64,
    back: 35,
    arm: 14,
    ribs: 22,
    chest: 32,
    bustSize: 30,
    bustSpacing: 13,
    hips: -22,
    waist: 17,
    thigh: -8,
    gluteSize: -11,
  }),
  figure('Straight', 'Soft waist definition', {
    build: -12,
    softness: 7,
    shoulders: -11,
    chest: -10,
    bustSize: -21,
    waist: 52,
    abdomen: 23,
    hips: -18,
    hipCurve: -14,
    gluteSize: -23,
    thigh: -9,
  }),
  figure('Full curve', 'Rounded contours', {
    build: 64,
    shoulders: 16,
    softness: 47,
    arm: 24,
    forearm: 18,
    chest: 31,
    ribs: 12,
    bustSize: 49,
    bustHeight: -14,
    waist: 28,
    abdomen: 30,
    hips: 36,
    hipCurve: 26,
    seat: 18,
    gluteSize: 37,
    thigh: 42,
    calf: 25,
  }),
]
export function chooseFigure(dst: Values, index: number, base: Values, amount = 100) {
  const sample = figures[index]
  if (!sample || !Number.isFinite(amount)) throw new RangeError('Unknown silhouette or strength')
  const mix = Math.min(1, Math.max(0, amount * 0.01))
  for (const k of figureKeys)
    dst[k] = mix === 0 ? base[k] : Math.round(base[k] + (sample.values[k] - base[k]) * mix) || 0
}
export const matchFigure = (shape: Values) =>
  figures.findIndex((f) => figureKeys.every((k) => shape[k] === f.values[k]))

function smooth(x: number) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
}
const unit = (n: number) => Math.min(1, Math.max(-1, (n || 0) / 100))
// A continuous deformation in neutral bind coordinates. A seam duplicated for
// two UV islands samples exactly the same field. Evaluate once per fit rather
// than on each animation tick. The fitted inserts have a separate rest stream.
export function contours(g: Geo, h: Values, p: Float32Array) {
  const bust = unit(h.bustSize),
    lift = unit(h.bustHeight),
    gap = unit(h.bustSpacing)
  const seat = unit(h.gluteSize),
    level = unit(h.gluteHeight),
    curve = unit(h.hipCurve)
  const chestOn = !!(bust || lift || gap) && !!g.targets.chest
  const hipOn = !!(seat || level || curve) && !!(g.targets.seat || g.targets.hips)
  if (!hipOn && !chestOn) return
  const orig = g.rest || g.point
  const suit = !g.rest
  for (let i = 0; i < p.length; i += 3) {
    const y = orig[i + 1]
    if (y > 4.65 || y < -1.58) continue
    const x = orig[i],
      u = Math.abs(x),
      z = orig[i + 2],
      dir = x > 0 ? 1 : -1
    if (chestOn && y > 2.12 && u < 1.82 && z > 0.39) {
      const front = smooth((z - 0.39) / 0.74)
      const vertical = smooth((y - 2.12) / 1.11) * smooth((4.65 - y) / 1.25)
      const side = smooth((1.82 - u) / 0.83)
      const field = front * vertical * side
      // Keep the sternum continuous. An outer layer bridges the centre
      // slightly more than a fitted knit.
      const lobes = 0.61 + 0.39 * smooth(u / 0.62)
      const t = field * (suit ? Math.max(lobes, 0.83) : lobes)
      const amount = bust * (bust < 0 ? 0.247 : 0.426)
      p[i + 2] += t * (amount + lift * 0.077 * (y - 3.28) + gap * 0.052 * (u - 0.62))
      p[i] += x * field * (0.09 * bust + 0.11 * gap)
      p[i + 1] += field * (lift * 0.193 + (y - 3.31) * 0.105 * bust)
    }
    if (hipOn && y < 1.59 && u < 2.36) {
      const rear = smooth((0.29 - z) / 0.76)
      const rise = smooth((y + 1.58) / 1.56) * smooth((1.59 - y) / 1.33)
      const field = rear * rise * smooth((2.26 - u) / 1.16)
      const mass = seat * (seat < 0 ? 0.235 : 0.423)
      const arc = 0.75 + 0.25 * smooth(u / 0.57)
      p[i + 2] -= field * ((suit ? Math.max(0.91, arc) : arc) * mass + level * 0.078 * (y - 0.13))
      p[i + 1] += field * (0.197 * level + (y - 0.13) * 0.113 * seat)
      p[i] += x * 0.066 * field * seat
      // Add lateral roundness without lengthening the torso or shifting knees.
      const hip =
        smooth((y + 1.45) / 1.34) *
        smooth((1.51 - y) / 1.18) *
        smooth((u - 0.58) / 0.97) *
        smooth((2.36 - u) / 0.49)
      p[i] += dir * 0.155 * curve * hip
    }
  }
}
