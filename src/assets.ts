import { neutralPortrait } from './complexion'
import { atlasFor } from './portrait'
import * as T from 'three'
import { active, hairMaps, models, piece, type Look } from './catalog'
// The production site streams files. A portable build can supply the same bytes locally.
declare global {
  interface Window {
    mirelleFiles?: Record<string, string>
  }
}
export function assetUrl(name: string) {
  return (typeof window !== 'undefined' && window.mirelleFiles?.[name]) || name
}
export type Geo = {
  point: Float32Array
  tex: Float32Array
  id: Uint16Array
  idx: Uint16Array
  bones: Uint8Array
  weights: Float32Array
  rest?: Float32Array
  details?: Float32Array
  targets: Record<
    string,
    {
      p: Float32Array
      i: Uint16Array
    }
  >
  hide: number[]
  joints: T.Vector3[]
  parents: number[]
  moves: Record<string, number[][]>
}
export function decode(data: ArrayBuffer): Geo {
  const view = new DataView(data)
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(8, true) !== data.byteLength)
    throw new Error('Invalid GLB')
  const len = view.getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, len)))
  function read<T extends Uint16Array | Float32Array | Uint8Array>(
    v: number,
    ctor: {
      new (b: ArrayBuffer, offset: number, n: number): T
      BYTES_PER_ELEMENT: number
    },
  ): T {
    const b = doc.bufferViews[v]
    return new ctor(data, len + 28 + b.byteOffset, b.byteLength / ctor.BYTES_PER_ELEMENT)
  }
  const ref = (idx: number) => doc.accessors[idx].bufferView
  const m = doc.meshes[0],
    prim = m.primitives[0],
    attr = prim.attributes
  const targets: Geo['targets'] = {}
  for (const [j, n] of m.extras.targetNames.entries()) {
    const s = doc.accessors[prim.targets[j].POSITION].sparse
    targets[n] = {
      p: read(s.values.bufferView, Float32Array),
      i: read(s.indices.bufferView, Uint16Array),
    }
  }
  const parents: number[] = [],
    joints: T.Vector3[] = []
  doc.nodes.slice(1).forEach(
    (
      node: {
        children: number[]
        translation: number[]
      },
      i: number,
    ) => {
      for (const c of node.children || []) parents[c - 1] = i
      joints.push(new T.Vector3().fromArray(node.translation).add(joints[parents[i]] || new T.Vector3()))
    },
  )
  return {
    point: read(ref(attr.POSITION), Float32Array),
    tex: read(ref(attr.TEXCOORD_0), Float32Array),
    id: read(ref(attr._ID), Uint16Array),
    idx: read(ref(prim.indices), Uint16Array),
    bones: read(ref(attr.JOINTS_0), Uint8Array),
    weights: read(ref(attr.WEIGHTS_0), Float32Array),
    rest: attr._REST != null ? read(ref(attr._REST), Float32Array) : undefined,
    details: attr._DETAIL != null ? read(ref(attr._DETAIL), Float32Array) : undefined,
    targets,
    hide: m.extras.hide,
    joints,
    parents,
    moves: m.extras.jointMorphs || {},
  }
}
export const needs = (l: Look) => [
  ...new Set([
    'form',
    'foundation',
    'eyes',
    'lash',
    ...[l.hair],
    ...active(l.wear)
      .map((i) => piece(i).asset)
      .filter((k) => k !== 'sandals'),
  ]),
]
export const maps = (l: Look) => [
  atlasFor(l.id),
  models[l.id].skin,
  l.eye,
  'lash',
  ...[hairMaps[l.hair]],
  ...(l.wear.shoes === 'trainers' ? ['train'] : []),
]
export class Assets {
  data = new Map<string, Geo>()
  images = new Map<string, T.Texture>()
  queue = new Map<string, Promise<void>>()
  root = './assets/'
  async ensure(l: Look) {
    const geo = needs(l),
      tx = maps(l)
    const get = (key: string, image: boolean): Promise<void> => {
      const db = image ? this.images : this.data
      if (db.has(key)) {
        const value = db.get(key)!
        db.delete(key)
        ;(db as Map<string, unknown>).set(key, value)
        return Promise.resolve()
      }
      const url = this.root + key + (image ? '.webp' : '.glb')
      if (!this.queue.has(url))
        this.queue.set(
          url,
          (async () => {
            if (image) {
              const t = await new T.TextureLoader().loadAsync(assetUrl(url))
              t.image = neutralPortrait(t.image, key)
              t.flipY = false
              t.anisotropy = 4
              t.colorSpace = T.SRGBColorSpace
              this.images.set(key, t)
            } else {
              const req = await fetch(assetUrl(url))
              if (!req.ok) throw Error(url)
              this.data.set(key, decode(await req.arrayBuffer()))
            }
          })()
            .catch(() => {
              throw new Error('Could not load ' + key)
            })
            .finally(() => this.queue.delete(url)),
        )
      return this.queue.get(url)!
    }
    await Promise.all([...geo.map((k) => get(k, false)), ...tx.map((k) => get(k, true))])
  }
  trim(looks: Look[]) {
    for (const key of this.images.keys())
      if (this.images.size > 13 && !looks.some((l) => maps(l).includes(key))) {
        this.images.get(key)?.dispose()
        this.images.delete(key)
      }
    for (const key of this.data.keys())
      if (this.data.size > 19 && !looks.some((l) => needs(l).includes(key))) this.data.delete(key)
  }
  free() {
    for (const v of this.images.values()) v.dispose()
    this.images.clear()
    this.data.clear()
  }
}
