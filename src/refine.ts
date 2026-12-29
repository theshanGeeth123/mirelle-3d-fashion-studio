import * as T from 'three'
export type ExpressionDelta = { i: Uint16Array | Uint32Array; p: Float32Array }

// Shared-edge subdivision after fitting, with an optional anatomical detail pass. Each edge is shared, and its midpoint
// is projected towards the two tangent planes. Keep UV seams intact and propagate
// both the joint weights and sparse eyelid motion to the inserted vertices.
export function refine(
  g: T.BufferGeometry,
  blink?: ExpressionDelta,
  round = 0.92,
  anatomical = false,
  portrait = false,
) {
  const all = g.getIndex()!.array,
    n = g.attributes.position.count
  const edges = new Map<number, number>(),
    ends: number[] = []
  const out = new Uint32Array(all.length * 4)
  let offset = 0
  const emit = (a: number, b: number, c: number) => {
    out[offset++] = a
    out[offset++] = b
    out[offset++] = c
  }
  const mask = new Uint8Array(anatomical ? n : 0)
  if (anatomical) {
    const q = g.attributes.rest
    for (let i = 0; i < n; i++) {
      const x = Math.abs(q.getX(i)),
        y = q.getY(i)
      // A final, local pass resolves the vermilion border and nose
      // without subdividing the skull or covered body again.
      mask[i] = portrait
        ? +(y > 5.884 && y < 6.47 && q.getZ(i) > 1.16 && x < (y < 6.175 ? 0.3 : 0.187))
        : +(y > 3.97 || x > 1.835 || y < -1.52 || (x > 1.43 && y > 2.78))
    }
  }
  function midpoint(i: number, j: number) {
    if (anatomical && !mask[i] && !mask[j]) return -1
    if (i > j) {
      const t = i
      i = j
      j = t
    }
    const key = i * n + j,
      old = edges.get(key)
    if (old !== undefined) return old
    const k = n + ends.length / 2
    edges.set(key, k)
    ends.push(i, j)
    return k
  }
  for (let i = 0; i < all.length; i += 3) {
    const a = all[i],
      b = all[i + 1],
      c = all[i + 2],
      d = midpoint(a, b),
      e = midpoint(b, c),
      f = midpoint(c, a)

    // The two triangles on either side of an edge must make the same decision.
    // Triangulate the boundary instead of leaving T-junctions at a detail change.
    if (d < 0 && e < 0 && f < 0) {
      emit(a, b, c)
      continue
    }
    if (d < 0) {
      emit(a, b, e)
      emit(a, e, f)
      emit(e, c, f)
      continue
    }
    if (e < 0) {
      emit(b, c, f)
      emit(b, f, d)
      emit(f, a, d)
      continue
    }
    if (f < 0) {
      emit(c, a, d)
      emit(c, d, e)
      emit(d, b, e)
      continue
    }
    emit(a, d, f)
    emit(b, e, d)
    emit(c, f, e)
    emit(d, e, f)
  }
  const total = n + ends.length / 2
  const ix = new T.BufferAttribute(
    total > 65535 ? out.slice(0, offset) : new Uint16Array(out.subarray(0, offset)),
    1,
  )
  g.setIndex(ix)
  for (const [key, old] of Object.entries(g.attributes)) {
    if (key === 'skinIndex' || key === 'skinWeight') continue
    const orig = old.array,
      stride = old.itemSize,
      b = new Float32Array(total * stride)
    b.set(orig)
    for (let i = 0, k = n * stride; i < ends.length; i += 2) {
      let a = ends[i] * stride,
        c = ends[i + 1] * stride
      for (let t = 0; t < stride; t++) b[k++] = 0.5 * (orig[a++] + orig[c++])
    }
    g.setAttribute(key, new T.BufferAttribute(b, stride))
  }
  const pos = g.attributes.position.array,
    norm = g.attributes.normal.array
  const bones = g.attributes.skinIndex.array,
    weight = g.attributes.skinWeight.array
  const dst = new Uint8Array(4 * total),
    w = new Float32Array(4 * total)
  dst.set(bones)
  w.set(weight)
  const keys = new Uint8Array(8),
    values = new Float32Array(8)
  const blinks = blink ? new Float32Array(n * 3) : null
  const indices = blink ? Array.from(blink.i) : [],
    deltas = blink ? Array.from(blink.p) : []
  if (blinks && blink)
    for (let i = 0; i < blink.i.length; i++) {
      const k = 3 * blink.i[i]
      for (let s = 0; s < 3; s++) blinks[k + s] = blink.p[3 * i + s]
    }
  for (let i = 0, v = n; i < ends.length; i += 2, v++) {
    const a = ends[i],
      b = ends[i + 1],
      j = a * 3,
      k = b * 3,
      m = v * 3
    let ta = 0,
      tb = 0
    for (let s = 0; s < 3; s++) {
      const d = pos[k + s] - pos[j + s]
      ta += d * norm[j + s]
      tb += d * norm[k + s]
    }
    const len = Math.hypot(norm[m], norm[m + 1], norm[m + 2]),
      gain = round * 0.125 * Math.min(1, len * len * 1.12)
    for (let s = 0; s < 3; s++) {
      pos[m + s] += gain * (tb * norm[k + s] - ta * norm[j + s])
      if (len > 1e-6) norm[m + s] /= len
    }
    if (
      blinks &&
      (blinks[j] || blinks[j + 1] || blinks[j + 2] || blinks[k] || blinks[k + 1] || blinks[k + 2])
    ) {
      indices.push(v)
      for (let s = 0; s < 3; s++) deltas.push((blinks[j + s] + blinks[k + s]) * 0.5)
    }
    let count = 0
    for (let s = 0; s < 8; s++) {
      const u = s < 4 ? a * 4 + s : b * 4 + s - 4
      if (!weight[u]) continue
      let f = 0
      while (f < count && keys[f] !== bones[u]) f++
      if (f === count) {
        keys[f] = bones[u]
        values[f] = 0
        count++
      }
      values[f] += weight[u]
    }
    let sum = 0
    for (let t = 0; t < Math.min(4, count); t++) {
      let r = 0
      for (let f = 1; f < count; f++) if (values[f] > values[r]) r = f
      dst[4 * v + t] = keys[r]
      w[4 * v + t] = values[r]
      sum += values[r]
      values[r] = -1
    }
    if (sum) for (let t = 0; t < 4; t++) w[4 * v + t] /= sum
  }
  g.setAttribute('skinIndex', new T.BufferAttribute(dst, 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(w, 4))
  if (blink)
    return {
      i: total > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
      p: new Float32Array(deltas),
    }
}
