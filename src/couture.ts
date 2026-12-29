import {
  active,
  clamp,
  foundation,
  piece,
  wear,
  type Wear,
  type Look,
  type Surface,
  type Stage,
  stage0,
} from './catalog'
import { applyLook } from './island'

// Recut existing garment blocks, keeping their morph targets, weights and fit.
export const runway = [
  ['Cabernet', 13, '#7a0926', '#f2bd74', 'Velvet', 'Solid', 'Gilt', 86, -48, -38],
  ['Moonlit', 16, '#20153e', '#dfb096', 'Satin', 'Crystal', 'Piping', 75, 54, -28],
  ['Rose chrome', 19, '#b44462', '#ffe7db', 'Lamé', 'Lattice', 'Pearls', 37, 18, -31],
  ['Jade silk', 14, '#006660', '#e4ab53', 'Satin', 'Solid', 'Gilt', 24, -68, -31],
  ['Vesper', 22, '#240e32', '#f49c91', 'Velvet', 'Petals', 'Double seam', 68, 53, 20],
  ['Gilded', 12, '#9a4618', '#ffd28c', 'Lamé', 'Fluting', 'Gilt', 92, 68, -52],
  ['Saffron', 15, '#ac1329', '#ffce7b', 'Satin', 'Solid', 'Gilt', 51, -51, -18],
  ['Starfall', 17, '#151835', '#e8d0f5', 'Velvet', 'Crystal', 'Pearls', 45, 0, 35],
  ['Fuchsia duo', 21, '#a50751', '#fcd2be', 'Satin', 'Solid', 'Piping', 98, -32, -45],
  ['Midnight set', 18, '#14131d', '#f9d398', 'Leather', 'Solid', 'Double seam', 78, 24, -16],
  ['Ocean mist', 21, '#064867', '#aedcec', 'Crepe', 'Petals', 'Scallop', 31, 67, 47],
  ['Champagne', 23, '#dcac7c', '#663325', 'Satin', 'Chevron', 'Plain', 0, 0, 0],
] as const
export function applyRunway(l: Look, n: number) {
  if (!runway[n]) return
  const [, id, main, trim, fabric, pattern, border, hem, bias, sweep] = runway[n]
  applyLook(l, id)
  const w = l.wear,
    k = w.dress || w.bottom
  const s = w.colors[k]
  Object.assign(s, {
    color: main,
    trim,
    accent: trim,
    fabric,
    pattern,
    scale: pattern === 'Petals' ? -25 : 6,
    border,
    hem,
    bias,
    sweep,
    lustre: 13,
  })
  if (!w.dress) {
    Object.assign(w.colors.halter, {
      color: main,
      trim,
      accent: trim,
      fabric: 'Satin',
      pattern: n === 8 ? 'Crystal' : n === 11 ? 'Brocade' : 'Solid',
    })
    if (w.layer) Object.assign(w.colors[w.layer], { color: '#201e29', trim, accent: trim, fabric: 'Crepe' })
  }
  w.gear = ['Earrings', 'Nails', ...([0, 3, 5, 7].includes(n) ? ['Necklace'] : [])]
  w.metal = trim
  w.colors[w.shoes].color = [0, 1, 2, 3, 5, 6, 7, 8, 10].includes(n) ? trim : '#241821'
  if (k === 'wrap' || k === 'midi') s.belt = true
}
export const runwayPiece = (w: Wear) => w.dress || w.bottom
export function isUniform(w: Wear) {
  return (
    w.dress === 'college' ||
    (!w.dress &&
      (['oxford', 'blouse', 'polo', 'linen'].includes(w.top) || w.tie !== 'None' || w.layer === 'navy'))
  )
}
export const flared = (k: string) =>
  ['gown', 'midi', 'sheath', 'day', 'wrap', 'maxi', 'skirt', 'tier', 'sarong'].includes(k)
export const uniformCut = (w: Wear, k: string) =>
  k === 'college' || k === 'ward' || (isUniform(w) && ['skirt', 'tier', 'sarong'].includes(k))
export const edging = (k: string) => flared(k) || k === 'college' || k === 'ward'
export function sockTop(k: string, hem: number) {
  const at: Record<string, number> = {
    anklet: -7.02,
    rib: -6.18,
    varsity: -5.36,
    knee: -4.22,
    argyle: -4.62,
    doubleCuff: -5.81,
  }
  const mid = at[k] ?? -7
  return mid + clamp(hem, -100, 100) * 0.01 * (hem < 0 ? mid + 7.34 : -3.64 - mid)
}
export function sockHem(k: string, height: number) {
  const mid = sockTop(k, 0)
  return Math.round(clamp((height - mid) / (height < mid ? mid + 7.34 : -3.64 - mid), -1, 1) * 100)
}
export const sockLengths: Record<string, number> = {
  'Low cut': -7.29,
  Ankle: -6.95,
  Crew: -5.8,
  Calf: -4.9,
  Knee: -3.74,
}
export const hemPresets = (w: Wear, k: string): Record<string, number> =>
  k === 'college' || k === 'skirt'
    ? { Long: 84, 'Mid calf': 73, 'Below knee': 60, Knee: 52, 'Above knee': 46, Short: 39, Mini: 32 }
    : uniformCut(w, k)
      ? { Long: -95, 'Mid calf': -10, 'Below knee': 92 }
      : ['skirt', 'tier', 'sheath'].includes(k) || (k === 'gown' && [15, 16].includes(w.islandStyle))
        ? { Long: -99, Midi: 0, Short: 64, Mini: 99 }
        : { Long: -94, Standard: 0, Shorter: 96 }
export const liftExtra = (k: string, s: Surface, w: Wear) => {
  const t = s.hem / 100
  if (k === 'tier') return t * (t > 0 ? (isUniform(w) ? 2.44 : 4.94) : 0.7)
  if (k === 'sheath') return t > 0 ? 0.81 * t * t : -0.36 * t * t
  if (k === 'gown' && [15, 16].includes(w.islandStyle)) return t > 0 ? 0.47 * t * t : 0
  if (k === 'skirt')
    return isUniform(w) || t < 0
      ? 0
      : 2.89 * t * t * (w.islandStyle === 18 && w.layer === 'blazer' ? 0.45 : 1)
  if (k === 'sarong') return t * (t > 0 ? 1.74 : 0.31)
  if (k === 'maxi') return t * (t > 0 ? 2.16 : 0.12)
  if (['midi', 'wrap', 'day'].includes(k)) return t > 0 ? 1.03 * t * t : 0
  return 0
}
export function asymmetry(s: Surface, x: number) {
  return s.bias * 0.0042 * clamp(x * 0.49, -1, 1)
}
export function forPiece(look: Look, k: string) {
  const l = structuredClone(look),
    w = l.wear,
    slot = piece(k).slot
  if (slot === 'Socks' || slot === 'Stockings') {
    const sock = w.socks,
      leg = w.stockings
    wear(w, 'fitting')
    w.shoes = 'bare'
    w.socks = slot === 'Socks' ? sock : ''
    w.stockings = slot === 'Stockings' ? leg : ''
  } else if (slot === 'Tops' || slot === 'Bottoms') {
    if (slot === 'Tops') w.layer = w.lastLayer = ''
  }
  w.gear = []
  return l
}
export const focusView = (k: string, w: Wear) => {
  const slot = piece(k)?.slot
  if (slot === 'Shoes') return { zoom: 3.25, y: -0.371 }
  if (slot === 'Socks') return { zoom: 2.28, y: -0.328 }
  if (slot === 'Stockings') return { zoom: 1.48, y: -0.218 }
  if (slot === 'Bottoms') {
    const short = (k === 'skirt' || k === 'tier') && !isUniform(w) && w.colors[k].hem > 56
    return short ? { zoom: 2.03, y: -0.023 } : { zoom: 1.5, y: -0.145 }
  }
  if (slot === 'Tops' || slot === 'Layers') return { zoom: 1.87, y: 0.173 }
  if (foundation(k)) return { zoom: 1.72, y: 0.107 }
  if (k === 'sheath' || (k === 'gown' && [15, 16].includes(w.islandStyle)))
    return { zoom: k === 'gown' ? 1.91 : 1.68, y: k === 'gown' ? 0.052 : 0.081 }
  return { zoom: ['maxi', 'sari', 'gown', 'osariya'].includes(k) ? 1.08 : 1.205, y: 0 }
}
export function labStage(stage: Stage, mode: string): Stage {
  return {
    ...stage0(),
    ...(mode === 'Try on' ? stage : { pose: 'Fitting' }),
    light: stage.light,
    intensity: stage.intensity,
    paused: mode === 'Try on' ? stage.paused : true,
    quality: stage.quality,
  }
}
export function previewLook(look: Look, k: string, mode: string) {
  const l = mode === 'Piece' ? forPiece(look, k) : structuredClone(look)
  if (mode !== 'Try on') l.faceMap = ''
  return l
}
export function selectPiece(l: Look, k: string) {
  const w = l.wear,
    slot = piece(k).slot
  if (['Dresses', 'Tops', 'Bottoms', 'Layers'].includes(slot) && !active(w).includes(k)) w.islandStyle = -1
  if (w.tie !== 'None' && slot === 'Tops' && !['oxford', 'blouse', 'linen', 'polo'].includes(k))
    w.tie = 'None'
  wear(w, k)
}
