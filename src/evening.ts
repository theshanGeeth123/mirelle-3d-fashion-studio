import type { Surface, Wear } from './catalog'

// These indices are also stored in look files. Keep their order stable.
export const capsules = [
  ['Ruby silk', 'midi', '#a10a29', '#c69b67', '#ffd9ae', 'heels', '', 'None'],
  ['Black diamond', 'sheath', '#1d1722', '#211b26', '#eadce5', 'heels', '', 'None'],
  ['Emerald tide', 'gown', '#006451', '#d6b273', '#b88652', 'heels', '', 'None'],
  ['Cobalt hour', 'gown', '#1239aa', '#162778', '#7082f8', 'heels', '', 'None'],
  ['Pink sorbet', 'gown', '#bc145c', '#18121d', '#ffaac8', 'heels', '', 'None'],
  ['Plum velvet', 'maxi', '#510b38', '#9e5187', '#cea68a', 'heels', '', 'None'],
  ['Lagoon suit', 'halter', '#006979', '#d9ac65', '#005364', 'heels', '', 'None'],
  ['Silver mist', 'sheath', '#999098', '#d4cad1', '#fff5ef', 'heels', '', 'None'],
  ['Scarlet sari', 'sari', '#b11127', '#efbd65', '#7e0a24', 'sandals', '', 'None'],
  ['Sapphire set', 'halter', '#172660', '#edc078', '#fff0a7', 'sandals', '', 'None'],
  ['Violet kiss', 'wrap', '#741e81', '#411044', '#efa7e0', 'heels', '', 'None'],
  ['Onyx duo', 'halter', '#181722', '#e4b665', '#fee8a7', 'heels', '', 'None'],
]
export const eveningHair = [
  'waves',
  'pony',
  'bob',
  'bun',
  'straight',
  'bun',
  'curls',
  'pony',
  'bun',
  'waves',
  'pony',
  'bob',
]
export const shoeAccent = (i: number) => [12, 13, 14, 15, 16, 19, 22].includes(i)
export const nightSeparates: Record<number, string[]> = {
  18: ['skirt', 'blazer'],
  21: ['skirt'],
  23: ['pants'],
}

export function styleEvening(
  w: Wear,
  n: number,
  wear: (w: Wear, key: string) => void,
  base: (key: string) => Surface,
) {
  const [, key, main, second, accent, shoe] = capsules[n]
  const id = n + 12
  w.islandStyle = id
  w.dress = w.layer = w.lastLayer = w.stockings = w.socks = ''
  w.tie = 'None'
  for (const k of [key, ...(nightSeparates[id] || []), shoe]) {
    wear(w, k)
    w.colors[k] = { ...base(k), color: main, trim: second, accent, fabric: 'Satin' }
  }
  w.gear = ['Earrings', 'Nails']
  if ([12, 15, 17, 20, 22].includes(id)) w.gear.push('Necklace')
  w.metal = [13, 19, 22].includes(id) ? '#dad7e3' : '#e4b465'
  w.nails = [13, 17, 23].includes(id) ? '#591831' : '#943043'
  w.colors[shoe].color = shoeAccent(id) ? second : id === 17 ? '#231322' : '#b38c63'
  const s = w.colors[key]
  switch (id) {
    case 12:
      s.hem = -36
      s.neckline = 22
      break
    case 13:
      Object.assign(s, { pattern: 'Paillettes', scale: -7, hem: 76, neckline: -15 })
      break
    case 14:
      s.hem = -36
      break
    case 15:
      s.hem = 54
      break
    case 16:
      s.hem = 76
      break
    case 17:
      s.fabric = 'Velvet'
      s.pattern = 'Fluting'
      s.scale = -20
      break
    case 18:
      w.colors.skirt.hem = 86
      w.colors.blazer.trim = second
      s.color = main
      break
    case 19:
      Object.assign(s, { pattern: 'Paillettes', scale: 20, hem: -96, neckline: 28 })
      break
    case 20:
      Object.assign(s, { sleeves: true, open: true, neckline: 41, pattern: 'Brocade', scale: -23 })
      break
    case 21:
      s.pattern = 'Brocade'
      s.scale = 4
      w.colors.skirt.hem = -96
      break
    case 22:
      Object.assign(s, { hem: 96, neckline: 42, belt: true })
      break
    case 23:
      w.colors.pants.fabric = 'Velvet'
      break
  }
}
