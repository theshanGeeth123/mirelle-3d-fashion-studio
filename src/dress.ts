import { piece, surface, type Surface } from './catalog'
import { insert, instance, type Design } from './assembly'

export const dressCuts = ['gown', 'wrap', 'midi', 'day', 'maxi', 'sheath']
export const outlines = ['Bardot', 'Wrap', 'Cowl', 'Pleated', 'Fluted', 'Tailored']
export const panelStyles = ['Single tone', 'Two tone', 'Ombré', 'Diagonal', 'Side panels']
export const ornaments = ['None', 'Camellia', 'Deco', 'My stitches']
export const placements = ['Hem', 'Bodice', 'Skirt', 'All over']
export const seedTile = [
  '00011000',
  '00100100',
  '01011010',
  '10111101',
  '10111101',
  '01011010',
  '00100100',
  '00011000',
].join('')
export const dressDefaults = () => ({
  panel: 'Single tone',
  motif: 'None',
  area: 'Hem',
  repeat: 15,
  intensity: 78,
  depth: 24,
  waves: 16,
  seam: 0,
  sash: 0,
  tile: seedTile,
})
export type DressSpec = ReturnType<typeof dressDefaults>
export function validDress(k: string, a: DressSpec) {
  const defaults = dressDefaults()
  const range = (n: number, low = 0, high = 100) => Number.isInteger(n) && n >= low && n <= high
  return (
    dressCuts.includes(k) &&
    !!a &&
    typeof a === 'object' &&
    Object.keys(a).length === Object.keys(defaults).length &&
    Object.keys(defaults).every((key) => Object.hasOwn(a, key)) &&
    panelStyles.includes(a.panel) &&
    ornaments.includes(a.motif) &&
    placements.includes(a.area) &&
    range(a.repeat, 6, 32) &&
    range(a.intensity) &&
    range(a.depth) &&
    range(a.waves, 8, 24) &&
    range(a.seam, -100, 100) &&
    range(a.sash) &&
    typeof a.tile === 'string' &&
    /^[01]{64}$/.test(a.tile)
  )
}

type DraftPattern = {
  name: string
  cut: string
  color: string
  accent: string
  trim: string
  fabric: string
  border: string
  hem: number
  sweep: number
  spec: Partial<DressSpec>
  neckline?: number
  lustre?: number
}
export const dressBook: DraftPattern[] = [
  {
    name: 'Lotus dusk',
    cut: 'gown',
    color: '#00554f',
    accent: '#072134',
    trim: '#f1cc84',
    fabric: 'Satin',
    border: 'Double seam',
    hem: 0,
    sweep: 36,
    spec: { panel: 'Ombré', motif: 'Camellia', area: 'Hem', repeat: 17, depth: 42, sash: 22 },
  },
  {
    name: 'Rosewood',
    cut: 'wrap',
    color: '#881d44',
    accent: '#3e071f',
    trim: '#ffd9b1',
    fabric: 'Crepe',
    border: 'Piping',
    hem: -39,
    sweep: 54,
    spec: { panel: 'Diagonal', motif: 'None', depth: 34, waves: 13, sash: 35 },
  },
  {
    name: 'After hours',
    cut: 'midi',
    color: '#32234d',
    accent: '#150e25',
    trim: '#e8b77f',
    fabric: 'Velvet',
    border: 'Gilt',
    hem: -50,
    sweep: 12,
    spec: {
      panel: 'Two tone',
      motif: 'Deco',
      area: 'Bodice',
      repeat: 13,
      intensity: 76,
      sash: 30,
      depth: 23,
    },
  },
  {
    name: 'Porcelain',
    cut: 'day',
    color: '#f1e7d2',
    accent: '#97b7ce',
    trim: '#1f568b',
    fabric: 'Cotton',
    border: 'Scallop',
    hem: 0,
    sweep: 29,
    spec: { motif: 'My stitches', area: 'Skirt', repeat: 21, intensity: 86, sash: 53, depth: 43, waves: 20 },
  },
  {
    name: 'Blue iris',
    cut: 'maxi',
    color: '#192b64',
    accent: '#62356c',
    trim: '#f7e9cf',
    fabric: 'Satin',
    border: 'Pearls',
    hem: 15,
    sweep: 16,
    spec: {
      panel: 'Ombré',
      motif: 'Camellia',
      area: 'All over',
      intensity: 53,
      repeat: 20,
      depth: 35,
      waves: 14,
    },
  },
  {
    name: 'Cinnamon',
    cut: 'sheath',
    color: '#b85839',
    accent: '#55271f',
    trim: '#fbe1b4',
    fabric: 'Linen',
    border: 'Double seam',
    hem: -50,
    sweep: 3,
    spec: { panel: 'Side panels', motif: 'None', sash: 22, depth: 9 },
  },
]
export function patterned(index: number) {
  const p = dressBook[index]
  const item = instance(p.cut)
  item.finish = {
    ...surface(p.cut),
    color: p.color,
    trim: p.trim,
    accent: p.accent,
    fabric: p.fabric,
    border: p.border,
    hem: p.hem,
    sweep: p.sweep,
    neckline: p.neckline ?? 0,
    lustre: p.lustre ?? 0,
    atelier: { ...dressDefaults(), ...p.spec },
  }
  return item
}
// Keep the designer's dyes, fabric, hem and custom repeat when changing the block.
// Only carry neckline and sleeve settings across when supported by the new mesh.
export function recut(design: Design, cut: string, index?: number) {
  if (!dressCuts.includes(cut)) throw Error('Unknown silhouette')
  const prior = design.items.find((i) => dressCuts.includes(i.id))
  const item = index === undefined ? instance(cut) : patterned(index)
  if (index === undefined && prior?.finish) {
    const source = prior.finish
    const next: Surface = { ...surface(cut), ...source, atelier: source.atelier || dressDefaults() }
    if (!piece(cut).options.includes('neckline')) next.neckline = 0
    if (!piece(cut).options.includes('sleeves')) next.sleeves = false
    item.finish = next
  }
  if (prior) item.uid = prior.uid
  const out = insert(design, item)
  if (
    index !== undefined &&
    (out.name === 'Untitled outfit' ||
      out.name === 'Current look' ||
      dressBook.some((p) => p.name === out.name))
  )
    out.name = dressBook[index].name
  return out
}
