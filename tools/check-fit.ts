import type { Look } from '../src/catalog'
import { fresh } from '../src/catalog'
import { applyEdit } from '../src/edits'
import * as THREE from 'three'
import { readFileSync as read } from 'node:fs'
import { Assets, decode, needs, maps } from '../src/assets'
import { Character } from '../src/character'
function fixture(look: Look, assets = new Assets()) {
  for (const k of needs(look)) {
    if (!assets.data.has(k))
      assets.data.set(k, decode(new Uint8Array(read('public/assets/' + k + '.glb')).buffer))
  }
  for (const k of maps(look)) if (!assets.images.has(k)) assets.images.set(k, new THREE.Texture())
  return new Character(assets, look)
}
import { applyTokyo } from '../src/tokyo'
import { Surface } from '../src/surface'
import { chooseFigure } from '../src/figure'
import { morph } from '../src/rig'
import { fitPanels } from '../src/panels'
import { wear } from '../src/catalog'
// A separate measurement from the solver. Compare the nearest clothing
// and form surfaces in the centre of frontal, diagonal and lateral views.
// Ignore rays outside the panel or over an opening. The signs are expressed
// in mesh units. This is a sample, not a guarantee about every triangle.
let attempts = 0,
  failed = 0,
  minimum = Infinity,
  points = 0
const bank = new Assets(),
  cloth = decode(new Uint8Array(read('public/assets/foundation.glb')).buffer)
const tags = (process.argv[2] || 'sheath,day,wrap,halter,tee,knit,jeans,oxford,navy,ward,blouse').split(',')
for (const i of (process.argv[3] || '0,7,9,10').split(',').map(Number)) {
  const referenceID = process.argv[4] ? Number(process.argv[4]) : 30
  const l = fresh(referenceID)
  l.hair = 'bun'
  if (i < 8) chooseFigure(l.shape, i, l.shape)
  if (i === 9)
    Object.assign(l.shape, {
      hips: 85,
      waist: 53,
      build: 73,
      chest: 63,
      gluteSize: 97,
      bustSize: 97,
      hipCurve: 78,
      abdomen: 67,
    })
  if (i === 10)
    Object.assign(l.shape, {
      bustSize: -96,
      gluteSize: -91,
      hipCurve: -92,
      hips: -44,
      waist: -68,
      build: -44,
    })
  if (i === 11)
    Object.assign(l.shape, {
      bustSize: 97,
      gluteSize: 100,
      hipCurve: 98,
      bustHeight: -82,
      gluteHeight: 55,
      hips: 90,
      waist: -73,
    })
  for (const tag of tags) {
    applyEdit(l.wear, 16)
    l.wear.lastLayer = ''
    l.wear.top = 'blouse'
    l.wear.bottom = 'pants'
    if (tag === 'navy') applyTokyo(l.wear, 1)
    else wear(l.wear, tag)
    const c = fixture(l, bank)
    const g = c.meshes.get(tag)?.geometry
    if (!g) throw Error('Missing mesh ' + tag)
    attempts++
    let hits = 0
    let count = 0
    const f = c.geometry('form'),
      b = fitPanels(f, cloth, l.shape, morph(f, l.shape))
    const scan = (axis: number) => {
      const project = (array: ArrayLike<number>, idx: ArrayLike<number>, skin = false) => {
        let p = new Float32Array(array.length)
        let co = Math.cos(axis),
          si = Math.sin(axis)
        for (let k = 0; k < p.length; k += 3) {
          let x = array[k],
            z = array[k + 2] - 0.31
          p[k] = x * co - z * si
          p[k + 1] = array[k + 1]
          p[k + 2] = x * si + z * co
          if (Math.abs(x) > 2.34 || (skin && Math.abs(b.src.rest![k]) > 1.67 && array[k + 1] > 2))
            p[k + 1] = 12
        }
        let ip = []
        for (let j = 0; j < idx.length; j += 3)
          if (p[3 * idx[j] + 1] !== 12 && p[3 * idx[j + 1] + 1] !== 12 && p[3 * idx[j + 2] + 1] !== 12)
            ip.push(idx[j], idx[j + 1], idx[j + 2])
        return new Surface(-0.37, -1.06, 0.74, 5.6, 37, -9).stamp(p, ip)
      }
      let B = project(b.position, b.src.idx, true),
        G = project(g.attributes.position.array, g.index!.array)
      let rows = [[], [], []] as number[][]
      for (let k = 0; k < B.front.length; k += 3) {
        let y = Math.floor(k / B.w) / 37 - 1.06
        if (y > 4.09 || y < -0.85) continue
        for (let ch of ['front', 'rear'] as const) {
          let body = B[ch][k],
            top = G[ch][k]
          if (body < 0.46 || top < 0.43) continue
          if (y < -0.34 && Math.abs(axis) < 0.2 && ['pants', 'jeans'].includes(tag)) continue
          const clearance = top - body
          if (clearance < -0.012) hits++
          minimum = Math.min(minimum, clearance)
          count++
          rows[y < 1 ? 0 : y < 2.49 ? 1 : 2].push(clearance)
        }
      }
      return rows
        .map((a) => (a.length ? Math.min(...a).toFixed(2) + '/' + a.filter((v) => v < -0.012).length : '--'))
        .join(' ')
    }
    console.log(i, tag, ...[0, 0.8, 1.571].map((a) => scan(a)))
    if (!count) throw Error('No overlapping coverage for ' + tag)
    points += count
    if (hits) failed++
    c.free()
  }
}

bank.free()
console.log({ attempts, points, minimum, failed })
if (failed) process.exitCode = 1
