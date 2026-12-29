import { clamp, type Values } from './catalog'
import { project, finishTile, handles } from './photoProjection'
import type { Zone } from './portraitFit'
import detectWeights from './detector/tiny_face_detector_model.bin?url&inline'
import detectInfo from './detector/tiny_face_detector_model-weights_manifest.json'
import markWeights from './detector/face_landmark_68_tiny_model.bin?url&inline'
import markInfo from './detector/face_landmark_68_tiny_model-weights_manifest.json'

export type XY = [number, number]
export const defaultPoints: XY[] = [
  [88, 113],
  [123, 116],
  [177, 116],
  [212, 113],
  [105, 86],
  [195, 86],
  [133, 178],
  [167, 178],
  [150, 184],
  [116, 215],
  [184, 215],
  [150, 202],
  [150, 227],
  [68, 218],
  [232, 218],
  [150, 274],
  [49, 151],
  [251, 151],
]
export const profilePoints: XY[] = [
  [193, 75],
  [188, 122],
  [222, 167],
  [196, 207],
  [191, 244],
  [101, 217],
]
export const names = [
  'Outer eye L',
  'Inner eye L',
  'Inner eye R',
  'Outer eye R',
  'Brow L',
  'Brow R',
  'Nose L',
  'Nose R',
  'Nose base',
  'Lip L',
  'Lip R',
  'Top lip',
  'Lower lip',
  'Jaw L',
  'Jaw R',
  'Chin',
  'Cheek L',
  'Cheek R',
]
export const sideNames = ['Forehead', 'Bridge', 'Nose tip', 'Lips', 'Chin', 'Jaw']
let ready: Promise<any> | undefined
async function load() {
  // @ts-ignore vendored browser module
  const api = await import('./detector/engine.js')
  await api.tf.setBackend('cpu')
  await api.tf.ready()
  for (const [net, data, info] of [
    [api.nets.tinyFaceDetector, detectWeights, detectInfo],
    [api.nets.faceLandmark68TinyNet, markWeights, markInfo],
  ] as const) {
    const b = await (await fetch(data)).arrayBuffer()
    net.loadFromWeightMap(api.tf.io.decodeWeights(b, info[0].weights))
  }
  return api
}
export async function locate(c: HTMLCanvasElement) {
  const api = await (ready ??= load())
  // A face box clipped by a square photograph produces shifted landmarks
  // in the tiny detector. Supply a border, then verify agreement between two
  // independent crop scales, always projecting the ORIGINAL resolution.
  const padded = document.createElement('canvas')
  padded.width = padded.height = 600
  const ctx = padded.getContext('2d')!
  let chosen: XY[] | undefined
  const choices: XY[][] = []
  let error = Infinity
  for (const scale of [0.72, 0.61, 0.84, 1]) {
    const offset = 300 * (1 - scale)
    ctx.fillStyle = '#d3cbc4'
    ctx.fillRect(0, 0, 600, 600)
    ctx.drawImage(c, offset, offset, 600 * scale, 600 * scale)
    const results = await api
      .detectAllFaces(padded, new api.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.32 }))
      .withFaceLandmarks(true)
    if (results.length > 1) throw Error('More than one face found. Crop to one person.')
    if (!results.length) continue
    const pt = results[0].landmarks.positions
    if (pt.length !== 68) continue
    const d: XY[] = pt.map((v: { x: number; y: number }) => [
      (v.x - offset) / (2 * scale),
      (v.y - offset) / (2 * scale),
    ])
    if (handles.some((i) => d[i].some((t) => !Number.isFinite(t) || t < 0 || t > 300))) continue
    const span = Math.max(1, d[45][0] - d[36][0])
    for (const e of choices) {
      const score =
        handles.reduce((sum, i) => sum + Math.hypot(e[i][0] - d[i][0], e[i][1] - d[i][1]), 0) /
        handles.length /
        span
      if (score < error) {
        error = score
        chosen = d.map(([x, y], i) => [(e[i][0] + x) / 2, (e[i][1] + y) / 2])
      }
    }
    choices.push(d)
    if (error < 0.033) break
  }
  const dense = chosen ?? choices[0]
  if (!dense) throw Error('No clear front face. Try a wider crop or place the guides manually.')
  const p = handles.map((i) => dense[i])
  return { dense, p, confident: error < 0.061 }
}
export function quality(canvas: HTMLCanvasElement) {
  const data = canvas.getContext('2d')!.getImageData(0, 0, 600, 600).data
  let luminance = 0,
    sharp = 0,
    n = 0
  for (let y = 70; y < 530; y += 3)
    for (let x = 70; x < 530; x += 3) {
      const i = (x + y * 600) * 4 + 1
      luminance += data[i]
      sharp += Math.abs(4 * data[i] - data[i - 4] - data[i + 4] - data[i - 2400] - data[i + 2400])
      n++
    }
  return luminance / n < 49
    ? 'Too dark. Face a window. '
    : luminance / n > 221
      ? 'Too bright. Avoid direct sun. '
      : sharp / n < 2
        ? 'Soft or blurry. Try a sharper portrait. '
        : ''
}
export function shapeFit(p: XY[], side?: XY[]) {
  const [a, b, c, d, e, f, g, h, n, j, k, u, l, r, s, t, x, y] = p
  const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const width = Math.max(28, dist(a, d))
  if (width <= 28 || dist(t, n) < 16 || dist(x, y) < 50)
    throw Error('Separate the eye, cheek and chin guides before fitting.')
  const v = (a: XY, b: XY) => dist(a, b) / width
  const control = (x: number, center: number, amount = 620) =>
    Math.round(clamp((x - center) * amount, -89, 89))
  const result: Values = {
    faceWidth: control(v(x, y), 1.62, 450),
    faceLength: control((v(a, t) + v(d, t)) / 2, 1.4, 486),
    jaw: control(v(r, s), 1.32, 460),
    eyes: control((v(a, b) + v(c, d)) / 2, 0.282, 1370),
    spacing: control(v(b, c), 0.433, 1280),
    eyeTilt: control((a[1] - b[1] + d[1] - c[1]) / -width, 0.045, 730),
    browHeight: control((v(a, e) + v(d, f)) / 2, 0.265, 750),
    noseWidth: control(v(g, h), 0.276, 1200),
    noseTip: control(0.59, (v(b, n) + v(c, n)) / 2, 800),
    mouthWidth: control(v(j, k), 0.54, 820),
    fullness: control(v(u, l), 0.201, 1020),
    chin: control(v(l, t), 0.376, 700),
    cheeks: control(v(x, y) - v(r, s), 0.3, 430),
  }
  if (side) {
    const [a, b, c, d, e, f] = side
    const span = Math.max(44, dist(a, e))
    Object.assign(result, {
      forehead: control((a[0] - b[0]) / span, 0.015),
      noseDepth: control((c[0] - b[0]) / span, 0.182, 945),
      lipDepth: control((d[0] - b[0]) / span, 0.06, 940),
      chinDepth: control((e[0] - b[0]) / span, 0.015, 920),
      jawAngle: control((e[1] - f[1]) / span, 0.176),
    })
  }
  return result
}
// Only the aligned, clipped face patch is attached to the look.
export function texture(
  c: HTMLCanvasElement,
  p: XY[],
  id: number,
  dense: XY[] | undefined,
  regions: Zone[],
  amount: number,
) {
  const source = c.getContext('2d')!.getImageData(0, 0, 600, 600).data
  const o = document.createElement('canvas')
  o.width = o.height = 512
  const ctx = o.getContext('2d')!,
    out = ctx.createImageData(512, 512)
  out.data.set(project(source, p, id, dense))
  const tone = finishTile(out.data, id, regions, amount)
  ctx.putImageData(out, 0, 0)
  for (const q of [0.95, 0.87, 0.76, 0.62]) {
    const url = o.toDataURL('image/webp', q)
    if (url.startsWith('data:image/webp;base64,') && url.length < 370000) return { url, tone }
  }
  throw Error('Photo detail needs WebP support. Try Chrome or Edge, or use shape only.')
}
