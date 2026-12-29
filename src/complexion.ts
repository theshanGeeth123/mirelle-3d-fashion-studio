import { faceFor, atlases } from './portrait'
const bound = (v: number, l = 0, h = 1) => Math.max(l, Math.min(h, v))
const ramp = (x: number) => {
  const a = bound(x)
  return a * a * (3 - 2 * a)
}
const Y = (d: Uint8ClampedArray, i: number) => d[i] * 0.265 + d[i + 1] * 0.635 + d[i + 2] * 0.1

// Estimate the incident light from both cheeks. The target is individual
// to this portrait, with no absolute skin colour or per-model exposure lookup.
export function cheekSample(d: Uint8ClampedArray, id: number) {
  const { left, right, nose } = faceFor(id)
  const samples: number[] = []
  for (const e of [left, right]) {
    const x = Math.round(e[2] * 0.68 + e[0] * 0.32),
      y = Math.round(0.51 * e[4] + 0.49 * nose[4])
    for (let j = y - 18; j <= y + 18; j += 3)
      for (let i = x - 20; i <= x + 20; i += 3) samples.push((j * 512 + i) * 4)
  }
  samples.sort((a, b) => Y(d, a) - Y(d, b))
  const mid = samples.slice(Math.floor(samples.length * 0.19), Math.ceil(samples.length * 0.73))
  return [0, 1, 2].map((k) => mid.reduce((sum, i) => sum + d[i + k], 0) / mid.length)
}

// Subtract only broad variations in illumination. Weighted integral images
// reject the eyes, brows and mouth as light probes. Dark anatomical details
// and high frequencies travel with their surrounding skin instead.
export function evenLight(data: Uint8ClampedArray, id: number) {
  const { mouth: m, left, right } = faceFor(id)
  const rgb = cheekSample(data, id)
  const ref = Math.max(12, 0.265 * rgb[0] + 0.635 * rgb[1] + 0.1 * rgb[2])
  const sums = new Float32Array(513 * 513),
    area = new Float32Array(513 * 513)
  for (let y = 0; y < 512; y++) {
    let count = 0,
      sum = 0
    for (let x = 0; x < 512; x++) {
      const i = 4 * (y * 512 + x),
        j = 513 * (y + 1) + x + 1
      const luma = Y(data, i),
        t = luma / ref
      const lip = Math.abs(x - m[0]) < (m[4] - m[2]) * 0.55 && y > m[6] - 3 && y < m[7] + 3
      const wt = lip ? 0 : ramp((t - 0.38) * 3.2) * ramp((1.68 - t) * 2.4)
      count += wt
      sum += wt * luma
      area[j] = area[j - 513] + count
      sums[j] = sums[j - 513] + sum
    }
  }
  const box = (a: Float32Array, j: number, r: number) =>
    a[j + r * 514] - a[j + r * 512 - 1] - a[j - r * 512 - 513] + a[j - (r + 1) * 514]
  for (let y = 38; y < 474; y++) {
    for (let x = 38; x < 474; x++) {
      const j = 513 * y + x + 514,
        i = 4 * (512 * y + x)
      const broad = (box(sums, j, 37) + ref * 118) / (box(area, j, 37) + 118)
      const small = (box(sums, j, 15) + broad * 88) / (box(area, j, 15) + 88)
      const light = 0.62 * broad + 0.38 * small
      const e = x < 256 ? left : right
      const peri = ramp((96 - Math.abs(y - e[3])) / 33) * ramp((99 - Math.abs(x - e[2])) / 31)
      const center = ramp(Math.min(x - 38, 473 - x, y - 38, 473 - y) / 54)
      const t = Y(data, i) / ref
      const amount = bound((ref / light - 1) * (light < ref ? 0.62 : 0.45), -0.18, 0.275)
      const lift = (amount + 0.018 + 0.068 * peri) * center
      const soften = bound((0.9 - t) * 0.41) * ramp((t - 0.33) / 0.38) * center
      for (let k = 0; k < 3; k++) data[i + k] = data[i + k] * (1 + lift) + (rgb[k] - data[i + k]) * soften
    }
  }
}
export function neutralPortrait(src: HTMLImageElement, key: string) {
  const start = atlases.indexOf(key) * 6
  if (start < 0 || src.width !== 1536 || src.height !== 1024) return src
  const output = document.createElement('canvas')
  output.width = 1536
  output.height = 1024
  const ctx = output.getContext('2d', {
    willReadFrequently: true,
  })!
  ctx.drawImage(src, 0, 0)
  for (let n = 0; n < 6; n++) {
    const x = (n % 3) * 512,
      y = n > 2 ? 512 : 0
    const pixels = ctx.getImageData(x, y, 512, 512)
    evenLight(pixels.data, start + n)
    ctx.putImageData(pixels, x, y)
  }
  return output
}
