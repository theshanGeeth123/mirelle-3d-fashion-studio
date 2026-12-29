import { active, fresh, piece, gear, surface, ties, foundation, type Wear, type Surface } from './catalog'
export type Item = {
  uid: string
  id: string
  slot: string
  finish?: Surface
  shade?: string
  attachment?: string
}
export type Design = {
  format: 'maison.outfit'
  version: 3
  id: string
  revision: number
  name: string
  items: Item[]
  style: number
}
export const uid = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
export const blank = (name = 'Untitled outfit'): Design => ({
  format: 'maison.outfit',
  version: 3,
  id: uid(),
  revision: 0,
  name,
  items: [],
  style: -1,
})
export const slot = (id: string) =>
  foundation(id) ? 'Dresses' : id === 'Tie' ? 'Neckwear' : gear.includes(id) ? id : piece(id)?.slot
export const title = (k: string) => piece(k)?.title || (k === 'Tie' ? 'Neckwear' : k)
export const accent = (w: Wear, k: string) =>
  k === 'Tie' ? w.neckColor : k === 'Bag' ? w.bag : k === 'Nails' ? w.nails : w.metal
export function instance(id: string, w?: Wear): Item {
  if (!slot(id) || id === 'bare') throw Error('Unknown piece')
  return {
    id,
    slot: slot(id),
    uid: uid(),
    ...(piece(id)
      ? { finish: structuredClone(w?.colors[id] || surface(id)) }
      : {
          shade: accent(w || fresh().wear, id),
          ...(id === 'Tie' ? { attachment: w && w.tie !== 'None' ? w.tie : ties[1] } : {}),
        }),
  }
}
const collar = ['college', 'oxford', 'blouse', 'polo', 'linen']
const upper = (s: string) => ['Dresses', 'Tops'].includes(s)
export function conflicts(a: Item, b: Item) {
  const check = (a: Item, b: Item) =>
    (a.slot === 'Dresses' && ['Tops', 'Bottoms', 'Layers'].includes(b.slot)) ||
    (a.slot === 'Layers' && ['hood', 'knit'].includes(b.id)) ||
    (a.id === 'Tie' && upper(b.slot) && !collar.includes(b.id))
  return a.slot === b.slot || check(a, b) || check(b, a)
}
export function designOf(w: Wear, name = 'Current look') {
  const ids = [
    ...active(w).filter((k) => k !== 'bare'),
    ...(w.tie !== 'None' && collar.includes(w.dress || w.top) ? ['Tie'] : []),
    ...w.gear,
  ]
  return { ...blank(name), style: w.islandStyle, items: ids.map((id) => instance(id, w)) }
}
export function insert(d: Design, item: Item, style?: number) {
  const a = structuredClone(d)
  a.items = a.items.filter((i) => !conflicts(i, item))
  a.items.push(structuredClone(item))
  if (upper(item.slot) || item.slot === 'Bottoms') a.style = style ?? -1
  return a
}
// The new outfit supplies the silhouette. Retain individually selected accessories and footwear.
export function merge(d: Design, preset: Design) {
  const a = structuredClone(preset)
  for (const old of d.items) {
    if (
      ['Tops', 'Bottoms', 'Dresses', 'Layers'].includes(old.slot) &&
      preset.items.some((i) => conflicts(i, old))
    )
      continue
    if (preset.items.some((i) => conflicts(i, old) && i.slot !== old.slot)) continue
    a.items = a.items.filter((i) => !conflicts(i, old))
    a.items.push(structuredClone(old))
  }
  return { ...a, id: d.id, revision: d.revision }
}
export function resolve(d: Design, hide: string[] = []) {
  const show = d.items.filter((i) => !hide.includes(i.id))
  const ids = show.map((i) => i.id)
  const key = (s: string) => show.find((i) => i.slot === s)?.id || ''
  const missing: string[] = []
  const w = fresh(0).wear
  w.colors = Object.fromEntries(Object.keys(w.colors).map((k) => [k, surface(k)]))
  w.dress = key('Dresses')
  w.gear = ids.filter((k) => gear.includes(k))
  w.layer = w.lastLayer = key('Layers')
  w.shoes = key('Shoes') || 'bare'
  w.socks = key('Socks')
  w.stockings = key('Stockings')
  w.tie = show.find((i) => i.id === 'Tie')?.attachment || 'None'
  w.top = key('Tops') || (w.tie === 'None' ? 'tee' : 'oxford')
  w.bottom = key('Bottoms') || 'sportshort'
  w.islandStyle = d.style
  if (!w.dress) {
    if (!key('Tops')) missing.push(w.top)
    if (!key('Bottoms')) missing.push(w.bottom)
  }
  w.under = foundation(w.dress) ? w.dress : 'fitting'
  w.over = { dress: '', shoes: 'bare', stockings: '', socks: '', gear: [], tie: 'None' }
  for (const p of show) {
    if (p.finish) w.colors[p.id] = structuredClone(p.finish)
    else if (p.id === 'Tie') w.neckColor = p.shade!
    else if (p.id === 'Bag') w.bag = p.shade!
    else if (p.id === 'Nails') w.nails = p.shade!
    else w.metal = p.shade!
  }
  return { wear: w, missing, ids }
}
export function cover(d: Design) {
  const next = structuredClone(d)
  for (const id of resolve(d).missing) next.items.push(instance(id))
  return next
}
export function decodeDesign(data: unknown): Design {
  const d = data as Design
  const error = () => {
    throw Error('Invalid outfit file. Your design is unchanged.')
  }
  const id = (s: string) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(s)
  if (
    !d ||
    d.version !== 3 ||
    d.format !== 'maison.outfit' ||
    !id(d.id) ||
    !Number.isInteger(d.revision) ||
    d.revision < 0 ||
    typeof d.name !== 'string' ||
    d.name.length > 60 ||
    !Array.isArray(d.items) ||
    d.items.length > 20 ||
    Object.keys(d).some((k) => !['version', 'format', 'id', 'revision', 'name', 'items', 'style'].includes(k))
  )
    error()
  for (const [i, p] of d.items.entries()) {
    if (
      !p ||
      !id(p.uid) ||
      typeof p.id !== 'string' ||
      !slot(p.id) ||
      p.id === 'bare' ||
      p.slot !== slot(p.id) ||
      Object.keys(p).some((k) => !Object.keys(instance(p.id)).includes(k)) ||
      d.items.slice(0, i).some((o) => p.uid === o.uid || conflicts(p, o))
    )
      error()
    if (piece(p.id) ? !p.finish : typeof p.shade !== 'string' || !/^#[0-9a-f]{6}$/i.test(p.shade)) error()
    if (p.id === 'Tie' && !ties.slice(1).includes(p.attachment!)) error()
  }
  return structuredClone(d)
}
