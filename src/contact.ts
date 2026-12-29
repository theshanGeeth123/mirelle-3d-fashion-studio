import * as T from 'three'

// The front cap, swept strands and neckline occlude indirect light. Bake the
// soft component once at fitting time. The directional key still casts live
// shadows during movement. All samples here are in the rig's bind frame.
export function contactField(
  skin: T.BufferGeometry,
  hair: T.BufferGeometry,
  layers: T.BufferGeometry[],
  root: T.Group,
) {
  const w = 72,
    h = 94,
    depth = 56,
    stride = w * h
  const field = new Float32Array(stride * depth)
  const bin = (x: number, y: number, z: number, strength: number) => {
    const a = Math.round(15 * x) + 36,
      b = Math.round(15 * (y - 2)),
      c = Math.round(15 * z) + 22
    if (a < 1 || a >= w - 1 || b < 1 || b >= h - 1 || c < 1 || c >= depth - 1) return
    const i = a + b * w + c * stride
    field[i] = Math.max(strength, field[i])
  }
  const stamp = (g: T.BufferGeometry, strength: number, skip: number) => {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i += skip) {
      const y = p.getY(i)
      if (y < 2.1 || y > 8.2) continue
      bin(p.getX(i), y, p.getZ(i), strength)
    }
  }
  stamp(hair, 1, 1)
  root.traverse((m) => {
    if (m instanceof T.Mesh && m.geometry.hasAttribute('edge')) stamp(m.geometry, 0.82, 8)
  })
  for (const layer of layers) stamp(layer, 0.52, 1)
  // Max-product separable filter for soft, compact contact around sparse
  // guides. An extra low-pass pass avoids any visible voxel boundaries.
  const propagate = (step: number, count: number, decay: number) => {
    const block = step * count
    for (let base = 0; base < field.length; base += block) {
      for (let i = base + step; i < base + block; i++) field[i] = Math.max(field[i], field[i - step] * decay)
      for (let i = base + block - step - 1; i >= base; i--)
        field[i] = Math.max(field[i], field[i + step] * decay)
    }
  }
  propagate(1, w, 0.684)
  propagate(w, h, 0.684)
  propagate(stride, depth, 0.684)
  const work = new Float32Array(field.length)
  for (const step of [1, w, stride]) {
    for (let i = step; i < field.length - step; i++)
      work[i] = 0.5 * field[i] + 0.25 * (field[i - step] + field[i + step])
    field.set(work)
  }
  const p = skin.attributes.position,
    normal = skin.attributes.normal
  const out = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 2.28) continue
    const x = 36 + 15 * p.getX(i) + 0.74 * normal.getX(i),
      y = 15 * (p.getY(i) - 2) + 0.74 * normal.getY(i),
      z = 22 + 15 * p.getZ(i) + 0.74 * normal.getZ(i)
    if (x < 2 || x >= w - 3 || y < 2 || y >= h - 3 || z < 2 || z >= depth - 3) continue
    const k = Math.floor(x) + w * Math.floor(y) + stride * Math.floor(z)
    const a = x % 1,
      b = y % 1,
      c = z % 1
    const plane = (j: number) =>
      (1 - b) * ((1 - a) * field[j] + a * field[j + 1]) + b * ((1 - a) * field[j + w] + a * field[j + w + 1])
    out[i] = (1 - c) * plane(k) + c * plane(k + stride)
  }
  skin.setAttribute('shelter', new T.BufferAttribute(out, 1))
}
