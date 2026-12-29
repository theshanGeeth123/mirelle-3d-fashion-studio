import { bodyModes } from '../src/living'
import { modes } from '../src/behaviour'
import { figures, contourDefaults, chooseFigure } from '../src/figure'
import { tokyo, applyTokyo } from '../src/tokyo'
import { arches } from '../src/brows'
import { residuals } from '../src/faceRatios'
import { headProfiles } from '../src/headProfiles'
import { clips } from '../src/actions'
import { edits, applyEdit } from '../src/edits'
import { runway } from '../src/couture'
import { island, islandIds } from '../src/island'
import { readFileSync as read, writeFileSync as write, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { decode, maps, needs } from '../src/assets'
import {
  startAges,
  items,
  models,
  poses,
  hairs,
  hairMaps,
  iris,
  fabrics,
  gear,
  slots,
  groups,
  fresh,
  snapshot,
  active,
  presets,
  wear,
  preset,
} from '../src/catalog'
import { validate } from '../src/session'
import { TailorRig } from '../src/rig'

const table = 'ASSETS.json'
const hashes: Record<string, unknown> = {}
const credits = JSON.parse(read('licenses/sources.json', 'utf8'))
function file(path: string) {
  const f = read('public/' + path)
  assert(f.length > 16, 'Empty asset ' + path)
  if (path.endsWith('webp')) assert.equal(f.toString('ascii', 8, 12), 'WEBP', path + ' is not a WebP')
  hashes[path] = { bytes: f.length, sha256: createHash('sha256').update(f).digest('hex') }
  return f
}
function distinct(ids: string[]) {
  assert.equal(new Set(ids).size, ids.length, 'Duplicate catalog or morph identifier in ' + ids)
}
const shaderKeys = [
  ...Object.keys(groups['Sculpt details']),
  'height',
  'detail',
  'tone',
  'undertone',
  'pores',
  'freckles',
  'mark',
  'sheen',
  'browWeight',
  'fine',
]
const sculpted = Object.values(groups)
  .flatMap((g) => Object.keys(g))
  .filter((k) => !shaderKeys.includes(k))
const expected = [...sculpted, 'South', 'West', 'Age', 'blink']
const known = new Set([...expected, 'hem', 'neckline'])
const ids = [
  ...Array.from({ length: 6 }, (_, i) => 'design' + i),
  ...figures.map((_, i) => 'figure' + i),
  ...tokyo.map((_, i) => 'tokyo' + i),
  ...Array.from({ length: 6 }, (_, i) => 'academy' + i),
  ...poses.map((_, i) => 'pose' + i),
  ...runway.map((_, i) => 'rw' + i),
  ...edits.map((_, i) => 'edit' + i),
  ...islandIds.map((i) => 'lk' + i),
  ...models.map((_, i) => 'm' + i),
  ...Object.keys(hairs),
  ...items.map((i) => i.id),
]
distinct(ids)
distinct(models.map((m) => m.name))
distinct(fabrics)
assert(models.length === 96 && items.length >= 59 && Object.keys(presets).length >= 10)
for (const [i, slot] of slots.entries())
  assert(items.filter((t) => t.slot === slot).length >= [8, 4, 4, 3, 6, 4, 4, 4, 4][i], slot)
const meshes = new Set(['form', 'eyes', 'lash', 'brow', ...Object.keys(hairs)])
const images = new Set([...iris, ...Object.values(hairMaps), 'lash', 'brow', 'train'])
assert.equal(models.length, 96)
for (const [id, m] of models.entries()) {
  assert(m.hair in hairs && iris.includes(m.eyes))
  assert(m.age >= 23 && m.age <= 45)
  const frame = snapshot(id)
  validate(frame)
  for (const k of needs(frame.look)) meshes.add(k)
  for (const k of maps(frame.look)) images.add(k)
}
for (const [id] of figures.entries()) {
  const sample = snapshot(30)
  chooseFigure(sample.look.shape, id, sample.look.shape)
  validate(sample)
}
for (const [id] of tokyo.entries()) {
  const f = snapshot(30 + id)
  applyTokyo(f.look.wear, id)
  validate(f)
}
for (const [id] of edits.entries()) {
  const f = snapshot(30)
  applyEdit(f.look.wear, id)
  validate(f)
}
for (const key in presets) {
  const f = snapshot()
  preset(f.look.wear, key)
  validate(f)
  assert.deepEqual(active(f.look.wear), presets[key], key + ' contains incompatible pieces')
}
for (const i of items) {
  assert(fabrics.includes(i.fabric), i.title + ' unknown material')
  const f = snapshot()
  wear(f.look.wear, i.id)
  validate(f)
  assert(active(f.look.wear).includes(i.id))
  for (const k of needs(f.look)) meshes.add(k)
  for (const k of maps(f.look)) images.add(k)
}
const bones = [
  'Base',
  'Chest',
  'Neck',
  'Head',
  ...['L', 'R'].flatMap((side) => ['Arm', 'Elbow', 'Hand', 'Thigh', 'Knee', 'Foot'].map((b) => b + side)),
]
const info: Record<string, unknown> = {}
let triangles = 0
for (const k of [...meshes].sort()) {
  const name = 'assets/' + k + '.glb'
  const bytes = file(name)
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const m = doc.meshes[0],
    s = doc.skins[0],
    p = m.primitives[0]
  assert.equal(m.name, k)
  assert.equal(doc.asset.version, '2.0')
  assert.equal(doc.nodes[0].skin, 0)
  assert.equal(doc.accessors[s.inverseBindMatrices].count, 16)
  assert.deepEqual(
    s.joints.map((j: number) => doc.nodes[j].name),
    bones,
    name + ' binding mismatch',
  )
  assert.equal(p.targets.length, m.extras.targetNames.length)
  distinct(m.extras.targetNames)
  assert(credits[k + '.glb']?.sourceId === m.extras.source, name + ' missing provenance')
  const g = decode(new Uint8Array(bytes).buffer),
    count = g.id.length
  assert(
    g.idx.length > 0 && g.idx.length % 3 === 0 && g.idx.every((j) => j < count),
    name + ' triangle indices',
  )
  assert(g.point.length === 3 * count && g.tex.length === 2 * count && g.weights.length === 4 * count)
  assert(g.point.every(Number.isFinite) && g.tex.every(Number.isFinite), name + ' invalid geometry')
  assert(g.bones.length === 4 * count && g.bones.every((n) => n < 16))
  for (let v = 0; v < count; v++) {
    let sum = 0
    for (let j = 0; j < 4; j++) {
      const n = g.weights[v * 4 + j]
      assert(n >= 0 && n <= 1.000001, name + ' vertex weight')
      sum += n
    }
    assert(Math.abs(sum - 1) < 0.0001, name + ' skin weights must sum to one')
  }
  for (const [key, v] of Object.entries(g.targets)) {
    assert(known.has(key), name + ' unrecognized morph ' + key)
    assert(v.i.length && v.i.length * 3 === v.p.length && v.p.every(Number.isFinite))
    assert(
      v.i.every((u, j) => u < count && (!j || u > v.i[j - 1])),
      name + ' invalid sparse morph ' + key,
    )
  }
  for (const i of items.filter((it) => it.asset === k))
    for (const op of i.options)
      if (
        (op === 'hem' && !['skirt', 'college', 'ward', 'gown', 'maxi', 'tier', 'sarong'].includes(i.id)) ||
        op === 'neckline'
      )
        assert(g.targets[op], i.title + ' missing shape ' + op)
  if (k === 'foundation') {
    assert(g.rest?.length === g.point.length && g.details?.every((v) => v === 1 || v === 2))
    assert.equal(m.extras.panel, true)
    assert(g.details?.includes(1) && g.details.includes(2))
  }
  if (k === 'form') {
    assert.equal(g.rest?.length, g.point.length)
    for (const n of expected) assert(g.targets[n], 'Missing shape ' + n)
    for (const v of Object.values(g.moves)) assert(v.length === 16 && v.flat().every(Number.isFinite))
    for (const sign of [-100, 100]) {
      const look = fresh()
      for (const n of sculpted) look.shape[n] = sign
      const rig = new TailorRig(g, look)
      for (const pose of poses) {
        for (const t of [0, 0.6, 1.4]) {
          rig.update({ ...snapshot().stage, pose }, t)
          assert(rig.sk.boneMatrices!.every(Number.isFinite), 'Invalid rig transform for ' + pose)
        }
      }
      rig.sk.dispose()
    }
  }
  triangles += g.idx.length / 3
  info[k] = {
    source: m.extras.source,
    vertices: count,
    triangles: g.idx.length / 3,
    morphs: Object.keys(g.targets),
    hiddenVertices: g.hide.length,
  }
}
for (const id of ids) file('previews/' + id + '.webp')
for (const i of [...images].sort()) file('assets/' + i + '.webp')
for (const f of readdirSync('public/assets')) {
  assert(hashes['assets/' + f], f + ' is unreferenced')
  assert(
    credits[f]?.license ===
      ([
        'portraits.webp',
        'cinnamon.webp',
        'jasmine.webp',
        'nelum.webp',
        'araliya.webp',
        'lotus.webp',
        'ceylon.webp',
        'manel.webp',
        'olu.webp',
        'sepalika.webp',
        'nilosa.webp',
        'nelia.webp',
        'sayura.webp',
        'suhana.webp',
        'malini.webp',
        'sereni.webp',
      ].includes(f)
        ? 'Project-original'
        : 'CC0-1.0') && credits[f]?.author,
    f + ' missing license or credit',
  )
}
file('mark.svg')
const detector = Object.fromEntries(
  readdirSync('src/detector')
    .sort()
    .map((name) => {
      const bytes = read('src/detector/' + name)
      return [name, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]
    }),
)
for (const net of ['tiny_face_detector_model', 'face_landmark_68_tiny_model']) {
  const manifest = JSON.parse(read('src/detector/' + net + '-weights_manifest.json', 'utf8'))
  const count = manifest[0].weights.reduce(
    (sum: number, w: { shape: number[]; quantization?: { dtype: string } }) =>
      sum + w.shape.reduce((a, b) => a * b, 1) * (w.quantization?.dtype === 'uint8' ? 1 : 4),
    0,
  )
  assert.equal(detector[net + '.bin'].bytes, count)
}
assert.equal(headProfiles.length, models.length)
distinct(headProfiles)
assert.equal(residuals.length, models.length)
assert.equal(arches.length, models.length)
for (const pair of arches) {
  assert.equal(pair.length, 2)
  for (const line of pair)
    assert.ok(line.length === 10 && line.every((v) => Number.isFinite(v) && v >= 0 && v <= 512))
}
distinct(residuals.map((row) => row.join(',')))
for (const row of residuals)
  assert.ok(row.length === 8 && row.every((x) => Number.isFinite(x) && Math.abs(x) < 0.15))
const manifest = {
  detector,
  version: 23,
  studio: {
    profiles: models.length,
    expressions: modes,
    movements: bodyModes,
  },
  figures,
  contourDefaults: contourDefaults(),
  faceFields: headProfiles.map((s, i) => {
    const field = Buffer.from(s, 'base64')
    assert.equal(field.byteLength, 41 * 46 * 3)
    return {
      id: i,
      facialOffsets: residuals[i],
      browGuides: arches[i],
      sha256: createHash('sha256').update(field).digest('hex'),
    }
  }),
  runway,
  island: islandIds.map((i) => ({ id: i, design: island[i] })),

  poses,
  bones,
  characters: models.map((m, i) => ({
    ...m,
    age: startAges[i],
    v: Object.fromEntries(Object.keys({ ...m.v, age: 0 }).map((k) => [k, fresh(i).shape[k]])),
  })),
  ageRange: [23, 60],
  hairs,
  hairMaps,
  iris,
  garments: items,
  gear,
  fabrics,
  presets,
  clips,
  procedural: {
    fitted:
      'Opaque inserts for eight tailored sets and a fitted measurement uniform, independent socks and stockings with procedural cuffs and trims',
    motion: 'Shared poses and action queue with independent jaw, cheek, eyelid, gaze and head animation',
    portraits:
      '96 adult portrait textures with individual facial offsets, silhouette masks and face-specific relief',
    subdivision:
      'Tangent projection with two body passes, local refinement around the nose and lips, adaptive resolution during navigation',
    tokyo,
    fibres:
      'Seven dynamic styles with five length-scaled chains, cubic guide interpolation, arm limits and garment contact',
    tailoring:
      '256 angular samples at 166 torso heights, animated shoulder contact and a separate leg clearance pass',
    legacyBrow: 'Optional source brow cards retained for asset authors. The studio uses registered brows.',
    sandals: 'Sole, straps and cuff in details.ts',
    heels: 'Modified flats shell, heel and straps',
    sari: 'Fitted sheath, pleats and drape',
    osariya: 'Fitted sheath, pleats, waist frill, sleeves and drape',
  },
  meshes: info,
  files: hashes,
}
if (process.argv.includes('--write')) write(table, JSON.stringify(manifest, null, 2) + '\n')
else
  assert.deepEqual(
    JSON.parse(read(table, 'utf8')),
    manifest,
    'Asset inventory changed. Check the edits before regenerating with npm run validate -- --write',
  )
console.log(
  'PASS · ' +
    models.length +
    ' studio profiles · ' +
    items.length +
    ' pieces · ' +
    meshes.size +
    ' GLB files · ' +
    images.size +
    ' textures · ' +
    ids.length +
    ' previews · ' +
    triangles +
    ' source triangles',
)
