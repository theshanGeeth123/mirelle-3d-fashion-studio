import { surface, wear, type Wear } from './catalog'
export const collections = [
  [
    'Ivy House',
    '#193c35',
    '#19293c',
    '#ac844a',
    '#732d38',
    'oxford',
    'skirt',
    'navy',
    'loafers',
    'knee',
    'Club tie',
    'Tartan',
  ],
  [
    'Oxford blue',
    '#202f50',
    '#303957',
    '#ccc9b7',
    '#68415b',
    'oxford',
    'skirt',
    'blazer',
    'laceup',
    'varsity',
    'Ribbon bow',
    'Windowpane',
  ],
  [
    'Cinnamon',
    '#643944',
    '#554340',
    '#bca58b',
    '#2d2329',
    'oxford',
    'skirt',
    'blazer',
    'loafers',
    'argyle',
    'Silk tie',
    'Houndstooth',
  ],
  [
    'Library day',
    '#45615e',
    '#152f40',
    '#e0c3a1',
    '#754145',
    'oxford',
    'skirt',
    '',
    'laceup',
    'doubleCuff',
    'Club tie',
    'Tartan',
  ],
  [
    'Debate club',
    '#22293a',
    '#293147',
    '#aea493',
    '#712134',
    'oxford',
    'pleat',
    'navy',
    'loafers',
    'rib',
    'Silk tie',
    'Pinstripe',
  ],
  [
    'Monochrome',
    '#242527',
    '#393a44',
    '#d8ceb4',
    '#191b21',
    'oxford',
    'skirt',
    'blazer',
    'flats',
    'knee',
    'Ribbon bow',
    'Solid',
  ],
]
export function applyCollection(w: Wear, i: number) {
  const [, jacket, base, thread, second, shirt, lower, outer, shoe, sock, neck, motif] = collections[i]
  w.islandStyle = -1
  w.dress = w.lastLayer = w.layer = w.socks = w.stockings = ''
  for (const k of [shirt, lower, outer, shoe, sock].filter(Boolean)) {
    wear(w, k)
    w.colors[k] = surface(k)
  }
  w.tie = neck
  w.neckColor = i === 0 ? '#212d48' : second
  Object.assign(w.colors[shirt], {
    color: i === 1 ? '#d1dfe8' : '#f4f0e9',
    tucked: true,
    rolled: i === 3,
    trim: '#efe3d2',
  })
  Object.assign(w.colors[lower], {
    color: base,
    pattern: motif,
    scale: i === 2 ? 54 : -12,
    trim: thread,
    accent: second,
    hem: lower === 'skirt' ? [54, 20, 65, 75, 0, 34][i] : 0,
  })
  if (outer) Object.assign(w.colors[outer], { color: jacket, trim: thread, accent: base, open: true })
  Object.assign(w.colors[sock], {
    color: [1, 3].includes(i) ? '#f6f1e8' : base,
    trim: i === 2 ? '#947a58' : jacket,
    accent: '#ede0c8',
  })
  Object.assign(w.colors[shoe], { color: '#211d20', trim: '#332629' })
  w.gear = ['Earrings', 'Watch']
}
export const sculpt: Record<string, number[]> = {
  Oval: [-22, 23, -24, -13, 22, 12],
  Heart: [6, -8, 45, -62, 47, -55],
  Round: [42, -43, 8, 4, 13, 30],
  Square: [34, -16, -24, 54, -32, 37],
  Diamond: [-9, 10, -26, -38, 58, -35],
  Oblong: [-28, 53, 12, 6, 11, 10],
  'Soft oval': [-8, 12, 6, -26, 12, -9],
  'High cheekbones': [-3, 15, 21, -31, 43, -12],
  'Short heart': [16, -25, 27, -39, 29, -31],
  'Soft square': [16, -9, 6, 31, -7, 21],
  'Tapered oval': [-14, 20, 14, -41, 26, -31],
  'Full cheeks': [22, -19, -8, 11, 39, 9],
  'Long diamond': [-16, 32, -9, -29, 39, -16],
  'Broad jaw': [27, 4, -7, 43, 3, 27],
  'Fine contours': [-24, 9, -14, -24, -9, -16],
  'Rounded chin': [5, -12, 8, 0, 19, 26],
  Pear: [15, 7, -28, 35, -8, 18],
  'Inverted triangle': [3, 3, 38, -42, 19, -42],
}
export const expression: Record<string, number[]> = {
  Serene: [8, 0, 0, 0, 0],
  Bright: [70, -18, 14, 34, 32],
  Reflective: [-6, -24, -18, -18, 0],
  Confident: [17, 16, 30, 4, 0],
  'Soft smile': [39, -7, 5, 29, 17],
}
export const tones = ['#583226', '#774832', '#a26244', '#bb7852', '#cd906a', '#e1ad88', '#edc6a4', '#f6d7c0']
export const depth = [-94, -72, -44, -22, 0, 29, 60, 97]
