import type { Geo } from './assets'
import { morph } from './rig'
import type { Values } from './catalog'

// Stitch the masked base and the opaque fabric inserts by topology ID, preserving
// the original UV seams. The opaque flag follows every vertex of the inserts,
// including all welded border vertices. It is independent of the chosen colors.
export function fitPanels(form: Geo, cloth: Geo, shape: Values, fitted: Float32Array) {
  if (!cloth?.details || !cloth.rest || !form.rest) throw Error('Missing fitted textile')
  const known = new Map<number, number>()
  form.id.forEach((id, v) => known.set(id, v))
  const list: number[] = []
  const mapping = cloth.id.map((id, i) => {
    if (!known.has(id)) {
      known.set(id, form.id.length + list.length)
      list.push(i)
    }
    return known.get(id)!
  })
  function join<T extends Float32Array | Uint16Array | Uint8Array>(a: T, b: T, size: number): T {
    const output = new (a.constructor as { new (n: number): T })(a.length + list.length * size)
    output.set(a)
    for (let i = 0; i < list.length; i++)
      for (let d = 0; d < size; d++) output[a.length + i * size + d] = b[list[i] * size + d]
    return output
  }
  const idx = new Uint16Array(form.idx.length + cloth.idx.length)
  idx.set(form.idx)
  idx.set(
    cloth.idx.map((v) => mapping[v]),
    form.idx.length,
  )
  const id = join(form.id, cloth.id, 1),
    details = new Float32Array(id.length)
  for (const v of mapping) details[v] = 1
  const joined: Geo = {
    ...form,
    idx,
    id,
    details,
    point: join(form.point, cloth.rest, 3),
    rest: join(form.rest, cloth.rest, 3),
    tex: join(form.tex, cloth.tex, 2),
    bones: join(form.bones, cloth.bones, 4),
    weights: join(form.weights, cloth.weights, 4),
  }
  return { src: joined, position: join(fitted, morph(cloth, shape), 3) }
}
