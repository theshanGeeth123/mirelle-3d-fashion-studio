import { surface, wear, type Wear } from './catalog'

// Stable catalogue positions are also the preview filenames. A look expands
// to ordinary editable pieces, never to a flattened costume or a new save type.
export const edits = [
  ['Porcelain', 'ward', 'Cotton', '#eaf0f4', '#912a42', 'sheer', '#432731', 6, 'heels', 85],
  ['Harbour blue', 'ward', 'Crepe', '#326289', '#d1e6fa', 'opaque', '#152134', -6, 'loafers', 39],
  ['Petal shift', 'ward', 'Crepe', '#e5a5ae', '#852b44', 'stayup', '#543643', 1, 'flats', 91],
  ['Night rounds', 'ward', 'Cotton', '#1e273c', '#d5bf93', 'diamond', '#181423', -13, 'heels', 96],
  ['Sage rounds', 'ward', 'Linen', '#77a49a', '#e7e4d9', 'sheer', '#533731', 15, 'laceup', 57],
  ['Claret trim', 'ward', 'Crepe', '#782136', '#efe1d2', 'opaque', '#221826', -28, 'boot', 82],
  ['Espresso', 'sheath', 'Crepe', '#542729', '#bc9567', 'sheer', '#261a1e', 19, 'heels', 62],
  ['Indigo mesh', 'wrap', 'Velvet', '#202f55', '#a595a4', 'diamond', '#1b192b', 9, 'boot', 84],
  ['Garnet lace', 'gown', 'Satin', '#831630', '#ca9e74', 'stayup', '#301822', 17, 'heels', 74],
  ['Winter pearl', 'day', 'Crepe', '#e1ddd1', '#5f5448', 'opaque', '#453a36', -7, 'loafers', 87],
  ['After dusk', 'skirt', 'Wool', '#211f29', '#d7b8a3', 'sheer', '#1b1522', 23, 'laceup', 74],
  ['Mulberry', 'sheath', 'Velvet', '#502443', '#cc9d7f', 'diamond', '#382035', 12, 'heels', 47],
  ['Teal satin', 'midi', 'Satin', '#105753', '#c7986d', 'sheer', '#291d24', 13, 'heels', 97],
  ['Almond coat', 'skirt', 'Crepe', '#b69b7d', '#37281f', 'opaque', '#382b2e', -17, 'boot', 72],
  ['Berry noir', 'gown', 'Velvet', '#2d1524', '#bc7789', 'stayup', '#4d192f', 27, 'heels', 53],
  ['Copper dusk', 'day', 'Crepe', '#ac5637', '#f1cfb7', 'diamond', '#302326', -17, 'loafers', 91],
  ['Jade hour', 'sheath', 'Crepe', '#104b3a', '#b8955e', 'stayup', '#141c20', 22, 'heels', 55],
  ['Ink ribbon', 'wrap', 'Satin', '#272533', '#b7afc9', 'opaque', '#241e2c', -25, 'flats', 83],
] as const
export const editGroups = ['Nurse edit', 'Stocking looks']
export const inGroup = (group: string, i: number) =>
  group === editGroups[0] ? i < 6 : group === editGroups[1] && i >= 6
export function applyEdit(w: Wear, i: number) {
  const row = edits[i]
  if (!row) throw Error('Unknown style')
  const [, dress, fabric, color, trim, hosiery, stock, density, shoes, hem] = row
  const nurse = dress === 'ward'
  w.layer = w.dress = w.lastLayer = w.stockings = w.socks = ''
  w.tie = 'None'
  w.islandStyle = nurse
    ? i === 1 || i === 4
      ? 6
      : 4
    : dress === 'gown'
      ? i === 8
        ? 15
        : 16
      : dress === 'sheath'
        ? 13
        : dress === 'wrap'
          ? 22
          : dress === 'skirt'
            ? 18
            : -1
  w.gear = nurse ? ['Watch'] : ['Earrings', 'Nails']
  if ([6, 8, 12, 14, 16].includes(i)) w.gear.push('Necklace')
  w.nails = '#852c3c'
  w.metal = i % 3 === 0 ? '#dcc3a2' : '#d1b083'
  const pieces = dress === 'skirt' ? ['halter', 'skirt', 'blazer'] : [dress]
  for (const k of [...pieces, hosiery, shoes]) {
    wear(w, k)
    w.colors[k] = surface(k)
  }
  Object.assign(w.colors[dress], {
    fabric,
    color,
    trim,
    accent: nurse ? '#f2f1eb' : '#b48a67',
    hem,
    border: ['Double seam', 'Piping', 'Scallop', 'Plain', 'Piping', 'Double seam'][i % 6],
    sweep: nurse ? -38 : -26,
    lustre: fabric === 'Satin' ? -17 : 0,
  })
  if (nurse)
    Object.assign(w.colors.ward, {
      belt: i !== 4,
      rolled: [0, 1, 3, 5].includes(i),
      tucked: i === 1 || i === 4,
      cut: i % 2 === 0 ? 0 : -1,
      neckline: [8, 0, -13, 11, 6, 3][i],
      accent: ['#d3dbe1', '#d3e2ea', '#f9e7de', '#a5a7ae', '#e1eade', '#ecdfd8'][i],
    })
  if (dress === 'skirt') {
    Object.assign(w.colors.halter, { color: trim, fabric: 'Satin', lustre: -13 })
    Object.assign(w.colors.blazer, { color, trim, fabric, open: true })
    w.colors.skirt.pattern = i === 10 ? 'Pinstripe' : 'Solid'
    w.colors.skirt.trim = i === 10 ? '#484454' : trim
  }
  if (dress === 'sheath') Object.assign(w.colors.sheath, { sleeves: i === 6, belt: i === 11, neckline: 18 })
  if (i === 9 || i === 17) w.colors[dress].belt = true
  if (i === 14) w.colors[dress].pattern = 'Crystal'
  Object.assign(w.colors[hosiery], {
    color: stock,
    trim: i === 11 || i === 15 ? trim : '#110f17',
    neckline: density,
    fabric: hosiery === 'opaque' ? 'Knit' : hosiery === 'diamond' ? 'Crepe' : 'Satin',
    hem: hosiery === 'stayup' || hosiery === 'diamond' ? 22 - i * 3 : 0,
  })
  Object.assign(w.colors[shoes], {
    color: nurse && i < 3 ? (i === 2 ? '#773447' : '#e3e0db') : i === 13 ? '#452d26' : '#211b22',
    trim,
    accent: color,
    fabric: shoes === 'heels' ? 'Satin' : 'Leather',
  })
}
export function keepFootwear(old: Wear, next: Wear) {
  next.shoes = old.shoes
  next.previousShoes = old.previousShoes
  // Copy the finish even when the pinned choice is barefoot.
  const pair = old.shoes === 'bare' ? old.previousShoes : old.shoes
  if (pair) next.colors[pair] = structuredClone(old.colors[pair])
}
