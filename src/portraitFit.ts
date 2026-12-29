import type { Values } from './catalog'

type Point = [number, number]
type Crop = { x: number; y: number; zoom: number; angle: number; flip: boolean }
export const pairs = [3, 2, 1, 0, 5, 4, 7, 6, 8, 10, 9, 11, 12, 14, 13, 15, 17, 16]
export const zones = {
  Outline: [
    'faceWidth',
    'faceLength',
    'jaw',
    'chin',
    'cheeks',
    'forehead',
    'chinDepth',
    'jawAngle',
    'cheekLift',
    'chinWidth',
    'asymmetry',
    'cheekVolume',
    'temples',
  ],
  Eyes: ['eyes', 'spacing', 'eyeTilt', 'browHeight', 'eyeShape', 'lids', 'lowerLid', 'brow'],
  Nose: ['noseWidth', 'noseTip', 'noseDepth', 'tipPitch', 'nostril', 'bridge'],
  Mouth: ['mouthWidth', 'fullness', 'lipDepth', 'lipCurve', 'cupid', 'lips'],
}
export type Zone = keyof typeof zones
export const allZones = Object.keys(zones) as Zone[]
const radians = Math.PI / 180
export function moveGuides(points: Point[], a: Crop, b: Crop): Point[] {
  const ra = a.angle * radians,
    rb = b.angle * radians
  const mirror = a.flip !== b.flip
  return points.map((_, i) => {
    const original = points[mirror && points.length === 18 ? pairs[i] : i]
    const u = ((original[0] - 150 - a.x) * b.zoom) / a.zoom,
      v = ((original[1] - 150 - a.y) * b.zoom) / a.zoom
    const x = (u * Math.cos(ra) + v * Math.sin(ra)) * (mirror ? -1 : 1)
    const y = v * Math.cos(ra) - u * Math.sin(ra)
    return [150 + b.x + x * Math.cos(rb) - y * Math.sin(rb), 150 + b.y + x * Math.sin(rb) + y * Math.cos(rb)]
  })
}
export function eyeAngle(p: Point[]) {
  return Math.atan2(p[3][1] - p[0][1], p[3][0] - p[0][0]) / radians
}
export function checkGuides(p: Point[], side?: Point[]) {
  if (p.length !== 18 || (side && side.length !== 6)) throw Error('Align all the guides first.')
  if ([...p, ...(side || [])].some((a) => a.some((v) => !Number.isFinite(v) || v < 0 || v > 300)))
    throw Error('Some guides are outside the photo. Zoom out or reset the crop.')
  if (Math.abs(eyeAngle(p)) > 38) throw Error('Rotate your photo so both eyes are level.')
  const crop = { x: 0, y: 0, zoom: 1, angle: 0, flip: false }
  const q = moveGuides(p, crop, { ...crop, angle: -eyeAngle(p) })
  const dx = (i: number, j: number) => q[j][0] - q[i][0]
  if (dx(0, 3) < 36 || dx(0, 1) < 4 || dx(1, 2) < 4 || dx(2, 3) < 4)
    throw Error('Move the four eye guides to the corners of the eyes in left-to-right order.')
  if (dx(6, 7) < 4 || dx(9, 10) < 6 || dx(13, 14) < 32 || dx(16, 17) < 50)
    throw Error('Check the left and right guides on the nose, mouth, jaw and cheeks.')
  if (q[8][1] < q[0][1] + 7 || q[11][1] <= q[8][1] || q[12][1] <= q[11][1] || q[15][1] <= q[12][1] + 2)
    throw Error('Align the nose, upper lip, lower lip and chin in that order.')
  if (
    side &&
    (side[4][1] - side[0][1] < 44 ||
      side[2][0] < side[1][0] + 2 ||
      side.some((a, i) => i > 0 && i < 5 && a[1] <= side[i - 1][1]))
  )
    throw Error('Use a right-facing side photo. Check the nose tip, lips and chin.')
  return q
}
// Blend only the measured controls, from the original head each time.
export function matchRegions(
  p: Point[],
  fit: Values,
  original: Values,
  regions: Zone[],
  strength: number,
  dense?: Point[],
) {
  const width = p[3][0] - p[0][0]
  const dy = (i: number, j: number) => (p[i][1] - p[j][1]) / width
  const extra = {
    cheekLift: (0.31 - (dy(16, 0) + dy(17, 3)) / 2) * 400,
    chinWidth: ((p[14][0] - p[13][0]) / (p[17][0] - p[16][0]) - 0.81) * 400,
    asymmetry: ((p[15][0] - p[8][0]) / width) * 350,
    eyeShape: ((p[3][0] - p[2][0] + p[1][0] - p[0][0]) / width - 0.565) * 368,
    tipPitch: (0.048 - (dy(8, 6) + dy(8, 7)) / 2) * 610,
    lipCurve: (dy(11, 9) + dy(12, 10)) * 385,
  }
  const measured: Values = { ...fit, ...extra }
  if (dense?.length === 68) {
    const h = (i: number, j: number) => (dense[i][1] - dense[j][1]) / width
    const span = (i: number, j: number) => (dense[j][0] - dense[i][0]) / width
    const eyeGap = (h(41, 37) + h(40, 38) + h(47, 43) + h(46, 44)) * 0.25
    const arch = (h(17, 19) + h(21, 19) + h(22, 24) + h(26, 24)) * 0.25
    Object.assign(measured, {
      cheekVolume: (span(2, 14) - span(4, 12) - 0.19) * 298,
      temples: (span(0, 16) - span(2, 14) - 0.06) * 320,
      chinWidth: (span(6, 10) - 0.78) * 345,
      eyeShape: (eyeGap - 0.085) * 740,
      lids: (0.088 - eyeGap) * 654,
      lowerLid: ((h(41, 36) + h(46, 45)) * 0.5 - 0.037) * 564,
      brow: (arch - 0.056) * 582,
      nostril: (span(32, 34) - 0.149) * 604,
      bridge: (h(30, 27) - 0.394) * 308,
      lips: ((h(66, 62) + h(57, 51)) * 0.5 - 0.11) * 395,
      lipCurve: ((h(62, 48) + h(66, 54)) * 0.5 - 0.006) * 824,
      cupid: ((h(51, 50) + h(51, 52)) * 0.5 - 0.006) * 1520,
    })
  }
  const out: Values = {}
  for (const region of regions)
    for (const k of zones[region]) {
      if (!Number.isFinite(measured[k]) || !Number.isFinite(original[k])) continue
      const tgt = 72 * Math.tanh(measured[k] / 72)
      out[k] = Math.round(original[k] + (tgt - original[k]) * Math.min(1, Math.max(0, strength / 100))) || 0
    }
  return out
}
