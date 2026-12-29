import { active, items, wear, piece, swatches, fits, type Look, type Wear, type Surface } from './catalog'
import type { Owned } from './session'

export const events = [
  'Interview',
  'Presentation',
  'Casual',
  'Wedding guest',
  'Evening',
  'Active',
  'Sri Lankan',
]
export const styles = ['Smart casual', 'Minimal', 'Classic', 'Expressive']
export const defaults = () => ({
  event: events[0],
  style: styles[0],
  weather: 'Warm',
  coverage: false,
  flat: true,
  comfort: false,
  owned: false,
  budget: '',
  preferred: 'Any',
  avoid: 'None',
  pins: [] as string[],
  skip: [] as string[],
  favorites: [] as string[],
  negative: [] as string[],
})
export type Options = ReturnType<typeof defaults>
export const titles = ['Classic', 'Relaxed', 'Statement']
export type Result = { look: Look; reason: string; name: string; score: number; cost?: number }
const formal = [
  'oxford',
  'linen',
  'blouse',
  'sheath',
  'navy',
  'blazer',
  'double',
  'pants',
  'chinos',
  'pleat',
  'laceup',
  'loafers',
  'heels',
  'flats',
  'boot',
]
const sport = [
  'crew',
  'sportshort',
  'lowcourt',
  'trainers',
  'tee',
  'denim',
  'hood',
  'rib',
  'polo',
  'tailshort',
  'varsity',
]
export function combinations(l: Look, o: Options, closet: Owned[]) {
  const w = l.wear
  const inventory = new Map(closet.map((t) => [t.id, t]))
  const available = (k: string) => fits(l.id, k) && !o.skip.includes(k) && (!o.owned || inventory.has(k))
  const ids = (s: string) => items.filter((i) => i.slot === s && available(i.id)).map((i) => i.id)
  const shoes = ids('Shoes').filter((k) => k !== 'bare' && (!o.flat || !['heels', 'boot'].includes(k)))
  if (!shoes.length && o.owned && !o.pins.some((k) => piece(k)?.slot === 'Shoes')) shoes.push('bare')
  const candidates: {
    ids: string[]
    score: number
    cost?: number
    colors: Record<string, Surface>
    reason: string
  }[] = []
  const work = ['Interview', 'Presentation'].includes(o.event)
  const party = ['Wedding guest', 'Sri Lankan', 'Evening'].includes(o.event)
  const extras = o.pins.filter((k) => ['Stockings', 'Socks'].includes(piece(k)?.slot))
  const add = (requested: string[]) => {
    if (requested.includes('knit') && requested.some((k) => piece(k).slot === 'Layers' && k !== 'blazer'))
      return
    const layer = requested.find((k) => piece(k).slot === 'Layers')
    if (layer && ['hood', 'knit'].includes(requested[0])) return
    if (
      layer &&
      ['navy', 'field', 'overshirt'].includes(layer) &&
      !['crew', 'oxford', 'linen', 'polo'].includes(requested[0])
    )
      return
    if (
      layer &&
      ['coat', 'double', 'blazer'].includes(layer) &&
      !['blouse', 'tee', 'halter'].includes(requested[0])
    )
      return
    if (
      o.coverage &&
      !layer &&
      !['knit', 'tee', 'crew', 'hood', 'linen', 'polo', 'oxford', 'osariya', 'sheath'].includes(requested[0])
    )
      return
    const traditional = requested.some((k) => ['osariya', 'sari', 'sarong'].includes(k))
    if (requested.includes('sarong') && (!['linen', 'oxford', 'crew'].includes(requested[0]) || layer)) return
    const a = [...requested, ...extras],
      list = new Set(a)
    if (
      o.pins.some((k) => (piece(k) ? !list.has(k) : !w.gear.includes(k))) ||
      a.some((k) => o.skip.includes(k))
    )
      return
    if (a.some((k) => k !== 'bare' && !available(k))) return
    const cost = a.every((k) => k === 'bare' || inventory.get(k)?.price != null)
      ? a.reduce((s, k) => s + (inventory.get(k)?.price || 0), 0)
      : undefined
    if (o.budget && (+o.budget < 0 || cost == null || cost > +o.budget)) return
    let score = 0,
      summer = '',
      like = '',
      hues: string[] = []
    const colors: Record<string, Surface> = {}
    for (const k of a) {
      const finish = (colors[k] = o.pins.includes(k) ? w.colors[k] : inventory.get(k)?.surface || w.colors[k])
      if (finish.color.toLowerCase() === swatches[o.avoid]?.toLowerCase()) return
      if (finish.color === swatches[o.preferred]) score += 5
      hues.push(finish.color)
      if (o.favorites.includes(k)) {
        score += 3
        like = piece(k).title
      }
      if (o.negative.includes(k)) score -= 5
      if (work) score += formal.includes(k) ? 4 : sport.includes(k) ? -3 : -1
      if (party) score += ['Satin', 'Velvet', 'Wool'].includes(finish.fabric) ? 2 : 0
      if (o.event === 'Active') score += sport.includes(k) ? 5 : -3
      if (o.event === 'Casual')
        score += ['crew', 'tee', 'polo', 'jeans', 'chinos', 'denim', 'trainers', 'lowcourt'].includes(k)
          ? 3
          : 0
      if (['Tops', 'Dresses'].includes(piece(k).slot) && ['Cotton', 'Linen'].includes(finish.fabric))
        summer = piece(k).title.toLowerCase()
      if (o.comfort)
        score += ['crew', 'tee', 'polo', 'lowcourt', 'knit', 'trainers', 'flats', 'pants', 'tier'].includes(k)
          ? 2
          : finish.cut
    }
    if (o.event === 'Active' && layer) score -= 7
    if (work && traditional) score -= 5
    if (party && a.includes('sarong')) score -= 7
    if (party && a.includes('flats')) score += 3
    if (party && a.includes('crew')) score -= 5
    if (a.includes('sportshort') && o.event !== 'Active') score -= 5
    if (o.weather === 'Warm') score += (summer ? 3 : 0) - (layer ? 2.5 : 0)
    if (o.weather === 'Cool') score += layer || a.includes('knit') ? 4 : 0
    if (o.style === 'Classic') score += a.filter((k) => formal.includes(k)).length
    if (o.style === 'Smart casual')
      score += a.some((k) => ['loafers', 'chinos', 'blazer', 'navy'].includes(k)) ? 3 : 0
    if (o.style === 'Expressive') score += traditional ? 6 : a.includes('wrap') || a.includes('field') ? 4 : 0
    if (o.style === 'Minimal') score -= new Set(hues).size * 0.85
    const neutral = hues.filter((h) => {
      const v = h
        .slice(1)
        .match(/../g)!
        .map((t) => parseInt(t, 16))
      return Math.max(...v) - Math.min(...v) < 46
    }).length
    score += neutral >= hues.length - 1 ? 1.3 : 0
    if (party) score += traditional ? 8 : piece(a[0]).slot === 'Dresses' ? 6 : 0
    if (traditional && o.event === 'Sri Lankan') score += 10
    if (party && a.includes('osariya')) score += 1.25
    const reason = traditional
      ? 'A Sri Lankan draped silhouette for ' + o.event.toLowerCase() + '.'
      : summer && o.weather === 'Warm'
        ? 'The ' + summer + ' uses ' + colors[a[0]].fabric.toLowerCase() + ' for warm days.'
        : like
          ? like + ' is one of your favorites.'
          : layer
            ? piece(layer).title + ' adds structure over the ' + piece(a[0]).title.toLowerCase() + '.'
            : piece(requested.at(-1)!).title +
              (o.flat ? ' keeps the footwear flat.' : ' completes this ' + o.style.toLowerCase() + ' look.')
    candidates.push({ ids: a, score, cost, colors, reason })
  }
  for (const sh of shoes) {
    for (const dress of ids('Dresses')) add([dress, sh])
    for (const top of ids('Tops'))
      for (const bottom of ids('Bottoms')) {
        add([top, bottom, sh])
        for (const layer of ids('Layers')) add([top, bottom, layer, sh])
      }
  }
  const out: Result[] = []
  for (let r = 0; r < 3; r++) {
    const rating = (a: (typeof candidates)[number]) => {
      const overlap = Math.max(
        0,
        ...out.map((s) => active(s.look.wear).filter((k) => a.ids.includes(k) && !o.pins.includes(k)).length),
      )
      const diversity = out.some((s) => active(s.look.wear)[0] === a.ids[0] && !o.pins.includes(a.ids[0]))
        ? 3
        : 0
      let bonus =
        r === 1
          ? a.ids.some((k) => ['polo', 'linen', 'lowcourt', 'flats', 'tee', 'trainers', 'chinos'].includes(k))
            ? 4
            : 0
          : r === 2 &&
              a.ids.some((k) => ['double', 'field', 'wrap', 'sarong', 'osariya', 'sari', 'pleat'].includes(k))
            ? 4
            : 0
      if (r === 1 && work && a.ids.includes('lowcourt')) bonus += 6.5
      if (r === 0 && work && a.ids.includes('pleat')) bonus += 3
      if (r === 2 && work && a.ids.includes('chinos')) bonus += 2.8
      return a.score + bonus - overlap * 3.8 - diversity
    }
    let best = -Infinity,
      at = -1
    candidates.forEach((a, i) => {
      const x = rating(a)
      if (x > best) {
        best = x
        at = i
      }
    })
    if (at < 0) break
    const a = candidates.splice(at, 1)[0],
      look = structuredClone(l),
      v = look.wear
    v.islandStyle = -1
    v.layer = v.lastLayer = v.dress = v.socks = v.stockings = ''
    if (o.owned) v.gear = v.gear.filter((g) => o.pins.includes(g))
    for (const i of a.ids) {
      wear(v, i)
      v.colors[i] = structuredClone(a.colors[i])
    }
    if (o.coverage && v.dress === 'sheath') v.colors.sheath.sleeves = true
    out.push({ name: titles[r], score: a.score, reason: a.reason, look, cost: a.cost })
  }
  return out
}
export function changed(a: Wear, b: Wear) {
  const rows: string[] = []
  for (const k of ['dress', 'top', 'bottom', 'layer', 'shoes', 'socks', 'stockings'] as const) {
    const get = (w: Wear) => (w.dress && ['top', 'bottom', 'layer'].includes(k) ? '' : w[k])
    const left = get(a),
      right = get(b)
    if (left !== right) rows.push((piece(left)?.title || 'None') + ' → ' + (piece(right)?.title || 'None'))
    else if (left && JSON.stringify(a.colors[left]) !== JSON.stringify(b.colors[left]))
      rows.push(piece(left).title + ' · finish')
  }
  if (a.gear.join() !== b.gear.join()) rows.push('Accessories · ' + (b.gear.join(', ') || 'None'))
  return rows
}
