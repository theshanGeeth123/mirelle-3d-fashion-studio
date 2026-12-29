import { capsules, styleEvening, eveningHair, shoeAccent, nightSeparates } from './evening'
import { wear, surface, type Look } from './catalog'
export const islandGroups = ['School', 'Nursing', 'Teachers', 'Nocturne', 'Velvet', 'Lotus']
export const schoolDress = (k: string) => k === 'college' || k === 'ward'
export const drape = (k: string) => k === 'sari' || k === 'osariya'
export const islandPiece = (k: string) => schoolDress(k) || k === 'scrub' || drape(k)
export const island = [
  ['Maroon house', 'college', '#e4e6ed', '#781a38', '#e5b45e', 'lowcourt', 'doubleCuff', 'Club tie'],
  ['Royal blue', 'college', '#e2e6ee', '#172d66', '#f3f5fb', 'lowcourt', 'anklet', 'Silk tie'],
  ['Hill country', 'college', '#e8e9ee', '#174e42', '#fcf5db', 'lowcourt', 'varsity', 'Club tie'],
  ['Blue & gold', 'college', '#eeeef2', '#1a2d51', '#ffba39', 'lowcourt', 'rib', 'Club tie'],
  ['Ward whites', 'ward', '#e4e7f1', '#233753', '#f9fbff', 'lowcourt', 'anklet', 'None'],
  ['Teal scrubs', 'scrub', '#126374', '#9ccccf', '#183e4b', 'lowcourt', '', 'None'],
  ['Blue apron', 'ward', '#7398c3', '#193d75', '#edf2fb', 'lowcourt', 'doubleCuff', 'None'],
  ['Night shift', 'scrub', '#1c2a4c', '#6db1d6', '#526b9d', 'lowcourt', '', 'None'],
  ['Galle handloom', 'sari', '#16483d', '#d9a455', '#124236', 'sandals', '', 'None'],
  ['Kandy osariya', 'osariya', '#731f3c', '#dcb272', '#74263b', 'sandals', '', 'None'],
  ['Indigo cotton', 'sari', '#115376', '#e7dfc6', '#223052', 'flats', '', 'None'],
  ['Orchid osariya', 'osariya', '#703657', '#e7d3b9', '#773959', 'sandals', '', 'None'],
  ...capsules,
]
// Slots 1–3 remain readable for saved designs from older versions.
// Every public picker and preview writer uses the same catalogue.
export const islandIds = [...island.keys()].filter((i) => i === 0 || i >= 4)
export const localGroup = (group: number) => islandIds.filter((i) => Math.floor(i / 4) === group)
export function applyLook(l: Look, i: number, styleHair = false) {
  if (i >= 12) {
    if (!island[i]) return
    styleEvening(l.wear, i - 12, wear, surface)
    if (styleHair) l.hair = eveningHair[i - 12]
    return
  }
  const [label, item, main, detail, contrast, shoes, sock, tie] = island[i]
  if (!label) return
  const w = l.wear
  w.islandStyle = i
  w.dress = w.layer = w.lastLayer = w.socks = w.stockings = ''
  for (const k of [item, item === 'scrub' ? 'pleat' : '', shoes, sock].filter(Boolean)) {
    wear(w, k)
    w.colors[k] = surface(k)
  }
  const s = w.colors[item]
  Object.assign(s, {
    color: main,
    trim: item === 'college' ? main : detail,
    accent: contrast,
    fabric: i >= 8 && i !== 10 ? 'Linen' : 'Cotton',
  })
  if (item === 'scrub') Object.assign(w.colors.pleat, { color: main, trim: main, fabric: 'Cotton' })
  if (item === 'college')
    Object.assign(s, { hem: [18, 5, -17, -12][i], cut: i === 2 ? 1 : 0, neckline: i === 1 ? -20 : 0 })
  if (item === 'ward') Object.assign(s, { tucked: i === 6, hem: i === 6 ? -32 : 0 })
  if (drape(item))
    Object.assign(s, { sleeves: item === 'sari', neckline: [15, 42, 5, 47][i - 8], open: i % 2 === 1 })
  w.neckColor = detail
  w.tie = tie
  if (sock)
    Object.assign(w.colors[sock], {
      color: '#edeef1',
      trim: i === 2 ? detail : '#dfe5ee',
      accent: '#f3f5fc',
      hem: i === 3 ? 18 : -14,
    })
  Object.assign(w.colors[shoes], {
    color: i >= 8 ? '#36282b' : '#f1f2f4',
    trim: i >= 8 ? '#563f35' : '#f4f4f2',
  })
  w.gear = i < 4 ? [] : i < 8 ? ['Watch'] : ['Earrings', 'Watch']
  if (styleHair)
    l.hair = ['braids', 'bun', 'bun', 'pony', 'bun', 'pony', 'bun', 'bun', 'bun', 'bun', 'braids', 'bun'][i]
}

// Use the same two dye channels when moving between the paired looks.
// Preserve the selected body, face, stage and hair in the receiving studio.
export type Dyes = { main: string; second: string }
export function transferDyes(l: Look, i: number, dyes: Dyes) {
  const k = island[i][1],
    w = l.wear,
    s = w.colors[k]
  if (dyes.main) {
    s.color = dyes.main
    for (const id of nightSeparates[i] || []) w.colors[id].color = dyes.main
  }
  if (dyes.second) {
    if (k === 'college') w.neckColor = dyes.second
    else if (k === 'scrub') w.colors.pleat.color = dyes.second
    else if (shoeAccent(i)) w.colors[w.shoes].color = dyes.second
    else if (nightSeparates[i]) {
      s.trim = dyes.second
      for (const id of nightSeparates[i]) w.colors[id].trim = dyes.second
    } else if (i === 6) s.accent = dyes.second
    else s.trim = dyes.second
  }
}
export function changedDyes(l: Look, i: number): Dyes {
  const [, k, base, trim, accent] = island[i],
    w = l.wear,
    s = w.colors[k]
  const second = shoeAccent(i)
    ? w.colors[w.shoes].color
    : k === 'college'
      ? w.neckColor
      : k === 'scrub'
        ? w.colors.pleat.color
        : i === 6
          ? s.accent
          : s.trim
  // Only record swatches that differ from this design.
  return {
    main: s.color === base ? '' : s.color,
    second: second === (k === 'scrub' ? base : i === 6 ? accent : trim) ? '' : second,
  }
}
export function closestLook(l: Look) {
  const w = l.wear,
    k = w.dress || w.top,
    s = w.colors[k]
  if (k === 'college') return w.islandStyle >= 1 && w.islandStyle < 4 ? w.islandStyle : 0
  if (k === 'ward') return s.tucked ? 6 : 4
  if (island[w.islandStyle]?.[1] === k) {
    const pair = nightSeparates[w.islandStyle]
    if (!pair || (w.bottom === pair[0] && w.layer === (pair[1] || ''))) return w.islandStyle
  }
  if (k === 'scrub') return s.color === island[7][2] || s.trim === island[7][3] ? 7 : 5
  if (k === 'sari') return s.color === island[10][2] || s.trim === island[10][3] ? 10 : 8
  if (k === 'osariya') return s.color === island[11][2] || s.trim === island[11][3] ? 11 : 9
  return -1
}

// Re-open the sole current school card when loading a previous colourway.
// Keep the source ID on the look so its original dye channels still round-trip.
export function displayedLook(l: Look) {
  const i = closestLook(l)
  return i > 0 && i < 4 ? 0 : i
}
