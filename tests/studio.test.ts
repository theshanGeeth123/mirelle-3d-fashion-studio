import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  active,
  conflict,
  toggleOutfit,
  foundation,
  fresh,
  items,
  models,
  wear,
  preset,
  presets,
  piece,
  snapshot,
  swatches,
  applyMakeup,
  cosmetics,
} from '../src/catalog'
import {
  parse,
  validate,
  encode,
  select,
  initial,
  store,
  edit,
  history,
  finish,
  keep,
  getSession,
  canRedo,
  canUndo,
  frameFor,
  normalized,
  load,
} from '../src/session'

test('All identities round-trip as portable looks with their default stage', () => {
  assert.equal(models.length, 96)
  for (const [id, m] of models.entries()) {
    const f = snapshot(id)
    assert.deepEqual(parse(encode(f, m.name)), { frame: f, title: m.name })
    assert.equal(f.look.name, m.name)
    assert.ok(m.age >= 23 && m.age <= 45)
  }
})
test('Identity switching carries fabric on request and restores the edited face, hair and clothing', () => {
  const d = initial(),
    f = d.frame
  f.look.shape.forehead = 34
  f.look.hair = 'braids'
  f.look.wear.colors.midi.color = swatches.Emerald
  f.camera = frameFor('Back', f.camera)
  const amara = structuredClone(f.look)
  select(d, 1, true)
  assert.equal(d.frame.look.id, 1)
  assert.deepEqual(d.frame.look.wear, amara.wear)
  wear(d.frame.look.wear, 'maxi')
  d.frame.look.name = 'Nila K'
  select(d, 0, false)
  assert.deepEqual(d.frame.look, amara)
  select(d, 1, false)
  assert.equal(d.frame.look.name, 'Nila K')
  assert.equal(d.frame.look.wear.dress, 'maxi')
  assert.equal(d.frame.camera.angle, Math.PI)
})
test('Separates and jacket return after a dress and a shoe change', () => {
  const w = fresh().wear
  wear(w, 'skirt')
  wear(w, 'tee')
  wear(w, 'blazer')
  assert.deepEqual(active(w), ['tee', 'skirt', 'blazer', 'heels'])
  wear(w, 'sari')
  wear(w, 'gown')
  wear(w, 'flats')
  assert.deepEqual(active(w), ['gown', 'flats'])
  wear(w, w.top)
  assert.deepEqual(active(w), ['tee', 'skirt', 'blazer', 'flats'])
})
test('A bulky knit conflicts with outerwear and either replacement works', () => {
  const w = fresh().wear
  wear(w, 'knit')
  assert.ok(conflict(w, 'blazer'))
  wear(w, 'blazer')
  assert.equal(w.top, 'blouse')
  assert.ok(conflict(w, 'knit'))
  wear(w, 'knit')
  assert.equal(w.layer, '')
  assert.equal(w.lastLayer, '')
})
test('Every pair of successive garment choices keeps a complete, valid outfit', () => {
  for (const a of items)
    for (const b of items) {
      const f = snapshot(),
        w = f.look.wear
      wear(w, a.id)
      wear(w, b.id)
      assert.ok(active(w).includes(b.id))
      const slots = active(w).map((i) => piece(i).slot)
      assert.ok(slots.includes('Shoes'))
      assert.ok(
        foundation(w.dress) ||
          slots.includes('Dresses') ||
          (slots.includes('Tops') && slots.includes('Bottoms')),
      )
      validate(f)
    }
})
test('Every preset resolves to its declared pieces even after layering', () => {
  for (const [name, expected] of Object.entries(presets)) {
    const l = fresh()
    wear(l.wear, 'blazer')
    preset(l.wear, name)
    assert.deepEqual(active(l.wear), expected)
  }
})
test('Removing cosmetics resets each adjustable channel', () => {
  const l = fresh()
  applyMakeup(l, 'Evening')
  applyMakeup(l, 'Bare')
  for (const k in cosmetics) assert.equal(l.shape[k], 0)
})
test('A drag produces one undo step. A separate edit clears the redo branch', () => {
  const before = store.getState().draft.frame.look.shape.waist
  for (const v of [1, 6, 19, 24, 80]) edit((d) => (d.frame.look.shape.waist = v), 'waist')
  finish()
  edit((d) => (d.frame.look.shape.waist = 81), 'waist')
  finish()
  const value = () => store.getState().draft.frame.look.shape.waist
  history()
  assert.equal(value(), 80)
  history()
  assert.equal(value(), before)
  history(false)
  assert.equal(value(), 80)
  edit((d) => (d.frame.look.shape.height = 52))
  assert.equal(canRedo(), false)
})
test('Delete can be undone. Loading a saved frame creates a distinct working copy', () => {
  const frame = snapshot(2)
  edit((d) => (d.saved = [{ uid: 'a', title: 'Bridal', image: '', frame, star: true }]))
  edit((d) => (d.saved = []))
  history()
  assert.equal(store.getState().draft.saved[0].title, 'Bridal')
  load(frame, 'Second')
  edit((d) => (d.frame.look.shape.waist = 17))
  assert.notEqual(store.getState().draft.saved[0].frame.look.shape.waist, 17)
})
test('A complete browser session survives persistence including camera, stage, profiles and saved looks', () => {
  const map = new Map<string, string>()
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, s: string) => map.set(k, s),
  }
  const d = getSession(storage)
  select(d, 3, true)
  select(d, 4, false)
  d.frame.stage.light = 'Golden hour'
  d.frame.camera = frameFor('Face', d.frame.camera)
  d.saved.push({ uid: 'a', title: 'Evening', image: '', frame: snapshot(3), star: true })
  d.faves = ['wrap']
  keep(d, storage)
  assert.deepEqual(getSession(storage), d)
})
test('A malformed or incompatible JSON import cannot displace the current model', () => {
  const f = snapshot()
  for (const value of [
    'bad',
    '{}',
    encode(f, 'x').replace('"version": 1', '"version": 2'),
    ' '.repeat(110000),
  ])
    assert.throws(() => parse(value))
  for (const alter of [
    (f: ReturnType<typeof snapshot>) => (f.look.shape.waist = 101),
    (f: ReturnType<typeof snapshot>) => (f.look.hair = 'absent'),
    (f: ReturnType<typeof snapshot>) => (f.look.wear.colors.midi.color = '#fake'),
    (f: ReturnType<typeof snapshot>) => (f.look.wear.layer = 'blazer'),
    (f: ReturnType<typeof snapshot>) => (f.look.wear.shoes = 'sari'),
    (f: ReturnType<typeof snapshot>) => (f.look.shape.extra = 52),
    (f: ReturnType<typeof snapshot>) => (f.look.wear.colors.blouse.sleeves = true),
    (f: ReturnType<typeof snapshot>) => (f.camera.zoom = 111),
  ]) {
    const bad = structuredClone(f)
    alter(bad)
    assert.throws(() => parse(encode(bad, 'Invalid')))
  }
})
test('Camera controls preserve orientation on Fit and constrain excessive pan, tilt and zoom', () => {
  const cam = normalized({ angle: 40 * Math.PI, zoom: 50, y: 4, x: -2, tilt: -4 })
  assert.equal(cam.zoom, 8)
  assert.equal(cam.tilt, -0.54)
  assert.ok(Math.abs(cam.x) < 0.12 && cam.y <= 0.48)
  const f = frameFor('Fit', cam)
  assert.equal(f.angle, cam.angle)
  assert.equal(f.zoom, 1)
})
import * as THREE from 'three'
import { readFileSync as read } from 'node:fs'
import { Assets, decode, needs, maps } from '../src/assets'
import { Character } from '../src/character'
import { portraitUV } from '../src/portrait'
import { stage0, hairs, type Look } from '../src/catalog'
function fixture(look: Look, assets = new Assets()) {
  for (const k of needs(look)) {
    if (!assets.data.has(k))
      assets.data.set(k, decode(new Uint8Array(read('public/assets/' + k + '.glb')).buffer))
  }
  for (const k of maps(look)) if (!assets.images.has(k)) assets.images.set(k, new THREE.Texture())
  return new Character(assets, look)
}
test('HD landmarks bind to the fitted head for all 96 identities', () => {
  const a = new Assets(),
    registered = new Set<string>()
  for (let id = 0; id < models.length; id++) {
    const look = fresh(id)
    Object.assign(look.shape, {
      jaw: 38,
      spacing: -24,
      eyes: 42,
      smile: 43,
      hips: 21,
      shoulders: 44,
      forearm: 21,
      headSize: 12,
    })
    const c = fixture(look, a)
    const base = a.data.get('form')!,
      g = c.meshes.get('form')!.geometry
    const uv = portraitUV(base, id)
    assert.equal(uv, portraitUV(base, id))
    assert(uv.every(Number.isFinite))
    registered.add(String(uv.slice(0, 16)))
    assert(g.attributes.position.count > base.id.length)
    assert.equal(g.attributes.portraitCoord.count, g.attributes.position.count)
    const shade = g.attributes.shelter
    assert.equal(shade.count, g.attributes.position.count)
    assert(shade.array.every((a) => Number.isFinite(a) && a >= 0 && a <= 1))
    assert(shade.array.some((a) => a > 0.12))
    assert((c.meshes.get('eyes')!.material as THREE.Material).userData.cornea)
    assert(c.blink.find((b) => b.g === g)!.delta.i.length > base.targets.blink.i.length)
    for (const [name, m] of c.meshes) {
      const geo = m.geometry
      const w = geo.attributes.skinWeight
      for (let j = 0; j < w.count; j++) {
        const d = w.getX(j) + w.getY(j) + w.getZ(j) + w.getW(j)
        if (Math.abs(d - 1) > 0.0001) assert.fail(name + ' has invalid weights')
      }
      for (const attr of Object.values(geo.attributes)) assert(attr.array.every(Number.isFinite), name)
      assert(
        geo.index!.array.every((i) => i < geo.attributes.position.count),
        name,
      )
    }
    const original = g.attributes.position.array.slice()
    c.animate(stage0(), 3.52, false)
    assert(original.some((v, i) => Math.abs(v - g.attributes.position.array[i]) > 0.01))
    c.animate(stage0(), 3.52, true)
    assert.deepEqual(g.attributes.position.array, original)
    c.free()
  }
  assert.equal(registered.size, models.length)
  a.free()
})
test('Every hairstyle has finite fitted fibres, with reversible full resolution', () => {
  const a = new Assets()
  for (const hair of Object.keys(hairs)) {
    const look = fresh(0)
    look.hair = hair
    Object.assign(look.shape, { volume: 32, length: -22, neckHeight: 17 })
    const c = fixture(look, a)
    const locks = [...c.rig.bones[3].children, ...c.rig.root.children].find(
      (o) => o instanceof THREE.Mesh && o.geometry.hasAttribute('edge'),
    ) as THREE.Mesh
    assert(locks, hair)
    assert.equal(locks.name, hair)
    if (['waves', 'straight', 'braids', 'pony', 'bob', 'fringe', 'curls'].includes(hair)) {
      assert(locks instanceof THREE.SkinnedMesh)
      assert.equal(locks.skeleton, c.rig.sk)
      const v = locks.geometry.attributes.skinWeight
      for (let i = 0; i < v.count; i += 128) assert(Math.abs(v.getX(i) + v.getY(i) + v.getZ(i) - 1) < 0.00001)
    }
    const g: THREE.BufferGeometry = locks.geometry
    for (const attribute of Object.values(g.attributes)) assert(attribute.array.every(Number.isFinite), hair)
    const hi = g.index!
    c.interactiveLOD(true)
    assert(g.index!.count > 0 && g.index!.count < hi.count, hair)
    assert(
      g.index!.array.every((i) => i < g.attributes.position.count),
      hair,
    )
    c.interactiveLOD(false)
    assert.equal(g.index, hi)
    c.free()
  }
  a.free()
})
test('HD outfit changes preserve a valid fitted mesh at both ends of the size range', () => {
  const a = new Assets()
  for (const { id } of items) {
    for (const sign of [-1, 1]) {
      const l = fresh(0)
      for (const k of ['height', 'chest', 'shoulders', 'waist', 'hips', 'leg', 'build', 'thigh', 'headSize'])
        l.shape[k] = sign * 92
      wear(l.wear, id)
      const person = fixture(l, a)
      person.animate({ ...stage0(), pose: 'Walk' }, 0.54, false)
      assert(person.top > 10 && person.top < 24)
      for (const k of [
        l.wear.dress || l.wear.top,
        l.wear.layer,
        ...(l.wear.dress ? [] : [l.wear.bottom]),
      ].filter(Boolean)) {
        const g = person.meshes.get(foundation(k) ? 'form' : k)!.geometry
        if (foundation(k)) {
          const seam = a.data.get('foundation')!,
            count = seam.idx.length * 4
          assert(g.attributes.panel && g.index!.count > count)
          for (const v of g.index!.array.slice(-count)) assert.equal(g.attributes.panel.getX(v), 1)
        }
        assert(g.attributes.position.array.every(Number.isFinite), id)
        assert(g.index!.count > 0 && g.index!.array.every((i) => i < g.attributes.position.count), id)
      }
      person.free()
    }
  }
  a.free()
})

test('A base set can be changed repeatedly and the whole outfit restored', () => {
  for (const pieces of [
    ['gown', 'flats'],
    ['tee', 'denim', 'coat', 'trainers'],
  ]) {
    const f = snapshot(),
      w = f.look.wear
    for (const id of [...pieces, 'sheer', 'anklet']) wear(w, id)
    const before = active(w)
    toggleOutfit(w)
    assert.deepEqual(active(w), ['fitting', 'bare'])
    wear(w, 'bikini')
    wear(w, 'lace')
    wear(w, 'sandals')
    wear(w, 'stayup')
    w.socks = ''
    assert.deepEqual(active(w), ['lace', 'sandals', 'stayup'])
    w.colors.stayup.hem = 67
    w.colors.stayup.neckline = -26
    const clone = parse(encode(f, 'Look')).frame.look.wear
    toggleOutfit(clone)
    assert.deepEqual(active(clone), before)
    toggleOutfit(clone)
    assert.equal(clone.dress, 'fitting')
    validate({ ...f, look: { ...f.look, wear: clone } })
  }
})
test('Rejects legacy models and invalid clothing references', () => {
  const f = snapshot()
  const old = structuredClone(f)
  old.look.id = models.length
  assert.throws(() => validate(old))
  const invalid = structuredClone(f)
  invalid.look.wear.under = 'boot'
  assert.throws(() => validate(invalid))
  invalid.look.wear.under = 'base'
  invalid.look.wear.over.shoes = 'rib'
  assert.throws(() => validate(invalid))
})

import { defaults, combinations, changed } from '../src/stylist'
import { calibration } from '../src/measure'
import { outfitJSON, backupJSON } from '../src/session'
test('Maison osariya and private vs shared files', () => {
  const a = parse(read('examples/Kandyan-Osariya.json', 'utf8'))
  assert.equal(a.frame.look.wear.dress, 'osariya')
  const d = initial()
  d.frame = snapshot(2)
  d.frame.look.name = 'Private profile'
  d.person = { uid: 'local', revision: 1, persist: false }
  d.targets = { waist: 77 }
  const writes: string[] = []
  keep(d, {
    setItem(key: string) {
      writes.push(key)
    },
  })
  assert.equal(writes.length, 0)
  const out = outfitJSON(d.frame)
  assert.deepEqual(Object.keys(JSON.parse(out)), ['format', 'version', 'wear'])
  assert(!out.includes('Private profile'))
  const b = parse(backupJSON(d))
  assert.equal(b.frame.look.name, 'Private profile')
  assert.deepEqual(b.targets, { waist: 77 })
  d.person.persist = true
  keep(d, {
    setItem(key: string) {
      writes.push(key)
    },
  })
  assert.equal(writes.length, 2)
})

test('Styling respects pins, flat shoes, closet, budget and dimensions', () => {
  const l = fresh(1)
  preset(l.wear, 'Boardroom')
  const orig = structuredClone(l)
  const options = { ...defaults(), pins: ['navy'], skip: ['heels'] }
  for (const event of ['Interview', 'Presentation']) {
    const recs = combinations(l, { ...options, event }, [])
    assert.equal(recs.length, 3)
    assert.equal(new Set(recs.map((r) => active(r.look.wear).join('/'))).size, 3)
    for (const r of recs) {
      assert(active(r.look.wear).includes('navy'))
      assert(!active(r.look.wear).includes('heels'))
      assert.deepEqual(r.look.shape, l.shape)
      assert.deepEqual(r.look.wear.colors.navy, l.wear.colors.navy)
      validate({ ...snapshot(), look: r.look })
    }
  }
  assert.deepEqual(l, orig)
  const owned = ['oxford', 'jeans'].map((id) => ({ id, label: id, image: '', surface: l.wear.colors[id] }))
  const limited = combinations(l, { ...defaults(), owned: true }, owned)
  assert.equal(limited.length, 1)
  assert.deepEqual(active(limited[0].look.wear), ['oxford', 'jeans', 'bare'])
  assert.equal(combinations(l, { ...defaults(), owned: true, budget: '9999' }, owned).length, 0)
  const priced = owned.map((k) => ({ ...k, price: 2400 }))
  assert.equal(combinations(l, { ...defaults(), owned: true, budget: '4799' }, priced).length, 0)
  assert.equal(combinations(l, { ...defaults(), owned: true, budget: '4800' }, priced)[0].cost, 4800)
  const copy = structuredClone(l.wear)
  wear(copy, 'lowcourt')
  assert.equal(changed(l.wear, copy).length, 1)
  assert(conflict(copy, 'hood'))
  wear(copy, 'hood')
  assert.equal(copy.layer, '')
  assert(conflict(copy, 'navy'))
  wear(copy, 'navy')
  assert.equal(copy.top, 'oxford')
})

test('Two different models fit the actual neutral mesh in cm and protect waist during shoulder adjustment', () => {
  const geo = (name: string) => decode(new Uint8Array(read('public/assets/' + name + '.glb')).buffer)
  const model = calibration(geo('form'), geo('foundation'))
  for (const id of [0, 2]) {
    const s = fresh(id).shape
    const start = model.measure(s)
    assert.equal(Object.keys(start).length, 10)
    const fit = model.solve(s, { height: 170, waist: 77 }, [])
    const a = model.measure(fit)
    const target = a.shoulders + 1.5
    const b = model.measure(model.solve(fit, { height: 170, waist: 77, shoulders: target }, ['waist']))
    console.log('Fit', id, 'height', b.height, 'waist', b.waist, 'shoulders', b.shoulders, 'target', target)
    assert(Math.abs(b.waist - 77) < 0.45 && Math.abs(b.height - 170) < 0.6)
    assert(Math.abs(b.shoulders - target) < 0.6)
    assert(Math.abs((b.waist / 2.54) * 2.54 - b.waist) < 1e-7)
    assert(Math.abs(model.measure(model.solve(s, { height: 315 }, [])).height - 315) > 50)
  }
})

test('Guest looks keep specified jewelry, cover shoulders, and offer a local cut', () => {
  const l = fresh(0)
  const a = combinations(l, { ...defaults(), event: 'Wedding guest', coverage: true, pins: ['Earrings'] }, [])
  assert.equal(a.length, 3)
  assert(a.some((r) => active(r.look.wear).includes('osariya')))
  for (const r of a) {
    const w = r.look.wear
    assert(w.gear.includes('Earrings'))
    assert.equal(w.metal, l.wear.metal)
    assert(
      w.layer ||
        w.dress === 'osariya' ||
        (w.dress === 'sheath' && w.colors.sheath.sleeves) ||
        (!w.dress && ['knit', 'tee', 'crew', 'hood', 'linen', 'polo', 'oxford'].includes(w.top)),
    )
  }
})
import { beginProfile, baseline, switchDraft } from '../src/session'
test('A private revision retains the older geometry, switches clear undo, and dressing preserves the new frame', () => {
  const was = store.getState().draft
  try {
    beginProfile(3)
    edit((d) => {
      d.frame.look.shape.jaw = 18
      d.targets.waist = 77
    })
    const old = store.getState().draft.base
    baseline(false)
    const now = store.getState().draft
    assert.equal(now.person?.revision, 2)
    assert.equal(now.versions?.[0].look.shape.jaw, old.shape.jaw)
    assert.equal(now.base.shape.jaw, 18)
    const outfit = fresh(0)
    for (const item of ['oxford', 'jeans', 'navy', 'laceup']) wear(outfit.wear, item)
    const parsed = parse(outfitJSON({ ...snapshot(), look: outfit }))
    assert.equal(parsed.frame.look.id, 3)
    assert.equal(parsed.frame.look.shape.jaw, 18)
    assert.equal(parsed.frame.look.wear.under, 'fitting')
    assert.equal(parse(outfitJSON(snapshot(0))).frame.look.id, 3)
    beginProfile(0)
    assert.equal(canUndo(), false)
    assert.deepEqual(store.getState().draft.targets, {})
  } finally {
    switchDraft(was)
  }
})

import { collections, applyCollection } from '../src/collections'
import { poses, patterns, socks } from '../src/catalog'
test('All 96 adult starting models and every academic outfit can be edited, stored, removed and restored', () => {
  assert.deepEqual(
    models.map((m) => m.name),
    [
      'Amara',
      'Nila',
      'Zuri',
      'Sora',
      'Elena',
      'Maeve',
      'Anuki',
      'Dinara',
      'Shenaya',
      'Nivetha',
      'Kavindi',
      'Malsha',
      'Amani',
      'Hiruni',
      'Roshini',
      'Gayathri',
      'Sachini',
      'Sanuli',
      'Yehani',
      'Tharushi',
      'Inara',
      'Piumi',
      'Saheli',
      'Vithusha',
      'Oneli',
      'Dilhani',
      'Ashvini',
      'Thenuli',
      'Ishara',
      'Rashmi',
      'Kavya',
      'Nethmi',
      'Senuri',
      'Anjali',
      'Malini',
      'Heshani',
      'Dewmi',
      'Amaya',
      'Thilini',
      'Shalini',
      'Ruwani',
      'Dilki',
      'Yasara',
      'Tharini',
      'Minoli',
      'Anushka',
      'Chamari',
      'Sayuri',
      'Kaushali',
      'Vihangi',
      'Raveena',
      'Danushi',
      'Dinithi',
      'Sharmila',
      'Manori',
      'Aruni',
      'Thenuka',
      'Savithri',
      'Ayesha',
      'Nirasha',
      'Aheli',
      'Dinuki',
      'Sinali',
      'Roshana',
      'Vinuli',
      'Nimesha',
      'Nehara',
      'Aadhira',
      'Ishani',
      'Kaushini',
      'Dulani',
      'Mihiri',
      'Sahansa',
      'Yashini',
      'Dewangi',
      'Umali',
      'Pavindi',
      'Tharika',
      'Shehani',
      'Varsha',
      'Manisha',
      'Shanika',
      'Poornima',
      'Avanthi',
      'Anuri',
      'Yamuna',
      'Akshara',
      'Hasini',
      'Yalini',
      'Nayomi',
      'Senali',
      'Nelum',
      'Manudi',
      'Keshini',
      'Ranuli',
      'Thivya',
    ],
  )
  assert.equal(collections.length, 6)
  assert.equal(socks.length, 6)
  for (let i = 0; i < models.length; i++)
    for (let k = 0; k < collections.length; k++) {
      const f = snapshot(i),
        w = f.look.wear
      applyCollection(w, k)
      for (let j = 0; j < socks.length; j++) {
        wear(w, socks[j])
        w.colors[w.socks].hem = 47
        w.colors[w.bottom].pattern = patterns[j]
        const old = structuredClone(w)
        validate(f)
        toggleOutfit(w)
        validate(f)
        assert.deepEqual(active(w), ['fitting', 'bare'])
        assert.equal(w.gear.length, 0)
        toggleOutfit(w)
        assert.deepEqual(active(w), active(old))
        assert.deepEqual(w.gear, old.gear)
        assert.equal(w.tie, old.tie)
        assert.deepEqual(parse(encode(f, 'Edited')).frame, f)
      }
    }
})
test('All custom stances have distinct finite transforms and a continuous change from the previous pose', () => {
  const f = snapshot(),
    assets = new Assets()
  applyCollection(f.look.wear, 0)
  const c = fixture(f.look, assets)
  const sig = new Set<string>()
  for (const pose of poses) {
    const s = { ...stage0(), pose, headTurn: 34, stance: -11 }
    c.animate(s, 0.5, true)
    const a = c.rig.sk.boneMatrices!
    assert(a.every(Number.isFinite))
    sig.add(Array.from(a, (v) => v.toFixed(3)).join('/'))
  }
  assert.equal(sig.size, poses.length)
  assert.ok(poses.length >= 33)
  for (const name of [
    'Relaxed',
    'Fitting',
    'Hand on hip',
    'Editorial',
    'Walk',
    'Power suit',
    'Soft focus',
    'Left profile',
    'Right profile',
    'First step',
    'Catwalk',
    'Reverie',
    'Cover pose',
    'Couture',
    'Greeting',
    'Open arms',
    'Presentation',
    'Side reach',
    'Encore',
    'At ease',
    'Symmetry',
    'Three-quarter turn',
    'Rear shoulder look',
    'Crossed ankles',
    'Folded arms',
    'Hands behind back',
    'Clasped hands',
    'Collar adjustment',
    'Hair tuck',
    'Bag carry',
    'Side step',
    'Runway pivot',
    'Walk and stop',
  ])
    assert.ok(poses.includes(name))
  const s = { ...stage0(), pose: 'Power suit' }
  c.animate(s, 3)
  const left = c.rig.sk.boneMatrices!.slice()
  c.animate({ ...s, pose: 'Open arms' }, 3)
  const first = c.rig.sk.boneMatrices!.slice()
  assert.deepEqual(first, left)
  c.animate({ ...s, pose: 'Open arms' }, 3.5)
  assert.notDeepEqual(c.rig.sk.boneMatrices!, first)
  c.free()
  assets.free()
})
test('Former profiles cannot be loaded into this edition, even when a local session exists', () => {
  const seen: string[] = []
  const d = getSession({
    getItem(k) {
      seen.push(k)
      return k.startsWith('mirelle.') ? 'incompatible' : null
    },
  })
  assert(seen.every((k) => k.startsWith('maison.')))
  assert.deepEqual(d.frame, snapshot())
  for (const id of [6, 15, -1]) {
    const f = snapshot()
    f.look.id = id
    assert.throws(() => validate(f))
  }
  const f = snapshot()
  f.look.wear.colors.skirt.pattern = 'missing'
  assert.throws(() => validate(f))
  f.look.wear.colors.skirt.pattern = 'Solid'
  f.stage.headTurn = 101
  assert.throws(() => validate(f))
})

import { island, applyLook, schoolDress } from '../src/island'
test('The 24 current and archived paired outfits fit each profile, serialize, and restore with accessories', () => {
  assert.equal(island.length, 24)
  for (let i = 0; i < models.length; i++)
    for (let k = 0; k < island.length; k++) {
      const f = snapshot(i),
        l = f.look,
        w = l.wear,
        oldHair = l.hair
      applyLook(l, k)
      assert.equal(l.hair, oldHair)
      applyLook(l, k, true)
      const tag = island[k][1]
      const s = w.colors[tag]
      assert.equal(w.dress || w.top, tag)
      assert.equal(w.tie, island[k][7])
      if (schoolDress(tag)) {
        s.hem = -51
        s.neckline = 43
        s.belt = !s.belt
      }
      if (tag === 'ward') s.tucked = !s.tucked
      if (tag === 'scrub') s.rolled = !s.rolled
      if (k >= 8) s.open = !s.open
      s.pattern = 'Tartan'
      s.color = '#453645'
      const old = structuredClone(w)
      validate(f)
      toggleOutfit(w)
      validate(f)
      assert.deepEqual(active(w), ['fitting', 'bare'])
      toggleOutfit(w)
      assert.deepEqual(active(w), active(old))
      assert.equal(w.tie, old.tie)
      assert.deepEqual(w.colors[tag], old.colors[tag])
      assert.deepEqual(parse(encode(f, 'Sri Lanka')).frame, f)
    }
})
test('Maison 3 looks retain the edited surfaces after the new blocks are registered', () => {
  const f = snapshot(2)
  f.look.wear.colors.blouse.color = '#7a3945'
  const old = structuredClone(f)
  Reflect.deleteProperty(old.look.wear, 'islandStyle')
  for (const k of ['college', 'ward', 'scrub']) delete old.look.wear.colors[k]
  assert.deepEqual(parse(encode(old, 'Existing look')).frame, f)
})
test('All new combinations animate with finite bones, normalized garment weights and reversible drape motion', () => {
  const assets = new Assets()
  for (let k = 0; k < island.length; k++) {
    const l = fresh((k + 6) % models.length)
    applyLook(l, k, true)
    const n = k % 2 ? 52 : -53
    Object.assign(l.shape, { hips: n, build: n, waist: n, arm: n, shoulders: -n / 2 })
    const c = fixture(l, assets)
    const dress = l.wear.dress
    if (schoolDress(dress))
      assert.equal(c.drapes.length, dress === 'ward' && l.wear.colors.ward.tucked ? 3 : 2)
    for (const pose of poses) {
      c.animate({ ...stage0(), pose }, 0.37, true)
      c.rig.root.updateMatrixWorld()
      assert(c.rig.bones.every((b) => b.matrixWorld.elements.every(Number.isFinite)))
      for (const { p } of c.drapes) assert(p.array.every(Number.isFinite))
    }
    c.animate({ ...stage0(), pose: 'Walk' }, 0.37, true)
    for (const { p, rest } of c.drapes) assert(p.array.some((v, i) => v !== rest[i]))
    c.animate({ ...stage0(), pose: 'Relaxed' }, 0.37, true)
    for (const { p, rest } of c.drapes) assert.deepEqual(p.array, rest)
    c.rig.root.traverse((mesh) => {
      if (!(mesh instanceof THREE.SkinnedMesh)) return
      const { position, skinWeight } = mesh.geometry.attributes
      assert(position.array.every(Number.isFinite))
      for (let i = 0; i < skinWeight.count; i++) {
        const sw = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i)
        if (Math.abs(sw - 1) > 0.003) assert.fail(mesh.name + ' ' + i + ' weights ' + sw)
      }
    })
    c.free()
  }
})
import { closestLook, transferDyes, changedDyes } from '../src/island'
test('A custom dye pair maps to the right garment channels for all 24 looks', () => {
  for (let i = 0; i < island.length; i++) {
    const l = fresh(2),
      facialSettings = structuredClone(l.shape)
    applyLook(l, i)
    assert.equal(closestLook(l), i)
    assert.deepEqual(changedDyes(l, i), { main: '', second: '' })
    const dye = { main: '#d14385', second: '#217060' }
    transferDyes(l, i, dye)
    assert.equal(closestLook(l), i)
    assert.deepEqual(changedDyes(l, i), dye)
    assert.deepEqual(l.shape, facialSettings)
  }
})
import {
  runway,
  applyRunway,
  sockTop,
  sockHem,
  sockLengths,
  hemPresets,
  previewLook,
  selectPiece,
} from '../src/couture'
import { ageValue, modelAge } from '../src/catalog'
test('Maturity settings and all model and runway combinations round-trip', () => {
  for (let id = 0; id < models.length; id++) {
    const f = snapshot(id),
      l = f.look
    assert(modelAge(l) >= 23 && modelAge(l) <= 45)
    for (let age = 23; age <= 60; age++) {
      l.shape.age = ageValue(age)
      assert.equal(modelAge(l), age)
    }
    for (let i = 0; i < runway.length; i++) {
      l.shape.age = ageValue(i % 2 ? 60 : 23)
      applyRunway(l, i)
      validate(f)
      const k = l.wear.dress || l.wear.bottom
      assert.deepEqual(parse(encode(f, 'Runway')).frame, f)
      const before = structuredClone(l)
      const v = previewLook(l, k, 'Piece')
      v.wear.colors[k].color = '#000000'
      assert.deepEqual(l, before)
    }
  }
})
test('Every sock can be resized and previewed independently of the current outfit', () => {
  const f = snapshot(6),
    l = f.look
  applyLook(l, 0)
  for (const k of socks) {
    selectPiece(l, k)
    assert.equal(l.wear.socks, k)
    for (const h of Object.values(sockLengths)) {
      const n = sockHem(k, h)
      assert(Math.abs(sockTop(k, n) - h) < 0.035)
      l.wear.colors[k].hem = n
      validate(f)
    }
    assert.equal(previewLook(l, k, 'Piece').wear.socks, k)
    assert.equal(l.wear.dress, 'college')
  }
  assert('Mini' in hemPresets(l.wear, 'college'))
  assert(!('Mini' in hemPresets(l.wear, 'ward')))
  applyRunway(l, 8)
  assert('Mini' in hemPresets(l.wear, 'skirt'))
})
test('Old materials migrate, preserving colors and cuts. Reject corrupt age and seam data.', () => {
  const original = snapshot(15),
    copy = structuredClone(original)
  for (const s of Object.values(copy.look.wear.colors))
    for (const k of ['border', 'lustre', 'sweep', 'bias']) Reflect.deleteProperty(s, k)
  assert.deepEqual(parse(encode(copy, 'Existing')).frame, original)
  for (const n of [-1, 0.2, 101]) {
    const f = snapshot()
    f.look.shape.age = n
    assert.throws(() => validate(f))
  }
  const old = snapshot()
  old.look.wear.colors.midi.bias = 310
  assert.throws(() => validate(old))
})

import { readdirSync } from 'node:fs'
import {
  blank,
  designOf,
  instance,
  insert,
  merge,
  decodeDesign,
  resolve,
  cover,
  conflicts,
} from '../src/assembly'
import { pattern } from '../src/pattern'
import { GuideMotion } from '../src/hairfit'
test('All supplied 6.0 looks and outfits migrate without modifying source data', () => {
  for (const file of readdirSync('examples').filter((f) => f.endsWith('.json'))) {
    const json = read('examples/' + file, 'utf8')
    const a = parse(json).frame
    validate(a)
    assert.equal(read('examples/' + file, 'utf8'), json)
    const d = designOf(a.look.wear, file)
    assert.deepEqual(decodeDesign(JSON.parse(JSON.stringify(d))), d)
    assert.deepEqual(active(parse(JSON.stringify(d)).frame.look.wear), active(a.look.wear))
  }
})
test('Empty, partial, combined, and covered assemblies have independent values', () => {
  let d = blank()
  assert.deepEqual(resolve(d).ids, [])
  d = insert(insert(d, instance('argyle')), instance('loafers'))
  assert.deepEqual(resolve(d).ids, ['argyle', 'loafers'])
  assert.throws(() => parse(JSON.stringify(d)))
  assert.deepEqual(resolve(cover(d)).missing, [])
  assert.equal(d.items.length, 2)
  const l = fresh()
  applyLook(l, 0)
  const m = merge(d, designOf(l.wear, 'Maroon house'))
  const s = insert(insert(m, instance('Bag')), instance('sheer'))
  assert.equal(s.items.length, 6)
  const a = resolve(s)
  assert.equal(a.wear.tie, 'Club tie')
  assert.equal(a.wear.shoes, 'loafers')
  assert.equal(a.wear.socks, 'argyle')
  assert.equal(a.wear.stockings, 'sheer')
  assert.equal(a.wear.dress, 'college')
  assert.deepEqual(a.wear.gear, ['Bag'])
  assert.equal(resolve(s, ['loafers']).wear.shoes, 'bare')
  assert.equal(resolve(s, ['loafers']).wear.socks, 'argyle')
  a.wear.colors.argyle.trim = '#ffeefe'
  assert.notEqual(resolve(s).wear.colors.argyle.trim, a.wear.colors.argyle.trim)
  assert.equal(resolve(m).wear.shoes, 'loafers')
  assert.deepEqual(decodeDesign(JSON.parse(JSON.stringify(s))), s)
  assert.throws(() => decodeDesign({ ...s, model: 17 }))
  assert.throws(() => decodeDesign({ ...s, items: [...s.items, s.items[0]] }))
  assert(!/faceMap|shapeValues|camera|profiles|headTurn|playhead|hipShift|ageValue/.test(JSON.stringify(s)))
  assert(conflicts(instance('argyle'), instance('rib')))
  assert(!conflicts(instance('argyle'), instance('sheer')))
})
test('All 96 adult bodies resolve both fitted skirt families with independent width, coverage and scale', () => {
  for (const m of models.keys()) {
    const l = fresh(m)
    for (const v of [-75, 0, 75]) {
      Object.assign(l.shape, { height: v, hips: -v, leg: v, thigh: -v })
      for (const one of [true, false]) {
        if (one) applyLook(l, 0)
        else applyCollection(l.wear, 0)
        const s = l.wear.colors[one ? 'college' : 'skirt']
        const hem = []
        for (const n of [84, 73, 60, 52, 46, 39, 32]) {
          Object.assign(s, { custom: true, lengthCm: n, hipEase: -55 })
          const fit = pattern(s, l.shape, one)
          assert(Number.isFinite(fit.hem))
          assert(fit.hem <= -1.56 + 0.00001)
          assert.equal(fit.hem, pattern({ ...s, hipEase: 100 }, l.shape, one).hem)
          hem.push(fit.hem)
        }
        assert(hem[6] - hem[3] > 1.2)
        assert.equal(pattern({ ...s, fixed: true, lengthCm: 48 }, l.shape, one).cm, 48)
        validate({ ...snapshot(), look: l })
      }
    }
  }
})
test('Layer ownership, visibility, opacity and a finite moving hem survive poses', () => {
  const assets = new Assets()
  for (const [id, v] of [
    [0, 0],
    [6, -75],
    [13, 80],
    [2, 47],
    [4, -39],
  ]) {
    const l = fresh(id)
    Object.assign(l.shape, { height: v, hips: -v, thigh: -v, build: -v })
    for (const one of [true, false]) {
      if (one) applyLook(l, 0)
      else applyCollection(l.wear, 0)
      const w = l.wear
      w.gear = ['Bag', 'Earrings', 'Beret']
      w.socks = 'argyle'
      w.stockings = 'sheer'
      Object.assign(w.colors[one ? 'college' : 'skirt'], {
        custom: true,
        lengthCm: 32,
        hipEase: -55,
        opening: -73,
      })
      const c = fixture(l, assets)
      const a = resolve(designOf(w))
      c.display('Outfit', 'argyle', a.ids)
      const owners = new Set<string>()
      c.rig.root.traverseVisible((o) => {
        if (o instanceof THREE.Mesh) owners.add(o.userData.owner)
      })
      for (const k of ['Tie', 'Bag', 'Earrings', 'Beret', 'form', w.shoes, one ? 'college' : 'skirt'])
        assert(owners.has(k), k)
      assert(!owners.has(l.hair) && !owners.has('eyes'))
      assert.equal((c.meshes.get('form')!.material as THREE.Material).userData.isolate.value, 2)
      c.display('Piece', 'Bag')
      c.rig.root.traverseVisible((o) => {
        if (o instanceof THREE.Mesh) assert.equal(o.userData.owner, 'Bag')
      })
      c.display('Try on', '')
      for (const pose of ['Walk', 'Hair tuck', 'Runway pivot', 'Walk and stop']) {
        c.animate({ ...stage0(), pose }, 0.43)
        assert(c.rig.sk.boneMatrices!.every(Number.isFinite))
        assert(c.drapes.length >= 2)
        for (const a of c.drapes) assert(a.p.array.every(Number.isFinite))
      }
      const n = structuredClone(l)
      n.wear.colors.argyle.trim = '#dae5ea'
      const base = c.meshes.get('form')
      assert(c.recolor(n))
      assert.equal(c.meshes.get('form'), base)
      c.free()
    }
  }
  assets.free()
})
test('A damped fall settles and resets on timeline discontinuities', () => {
  const g = new GuideMotion()
  for (let i = 0; i < 180; i++) g.step(i / 60, i < 15 ? 1 : 0, false)
  assert(Math.abs(g.x[6]) < 0.005)
  assert.equal(g.step(0, 3, true), 0)
})

import { progress as playPosition, clipDuration } from '../src/motion'
test('Pause keeps the clip offset and wraps only continuous walks', () => {
  for (const n of ['Walk', 'Runway pivot', 'Walk and stop', 'Relaxed']) {
    const duration = clipDuration(n)
    assert.equal(Math.round(playPosition(n, duration * 0.73)), 73)
    assert.equal(Math.round(playPosition(n, duration * 1.33)), n === 'Walk' ? 33 : 100)
  }
})

import { atlasFor, atlases, faces } from '../src/portrait'
test('All portrait cells have measured landmarks, independent presets and unique addresses', () => {
  assert.equal(faces.length, models.length)
  assert.equal(atlases.length * 6, models.length)
  assert.equal(new Set(models.map((m, i) => atlasFor(i) + '-' + (i % 6))).size, 96)
  assert.equal(new Set(models.map((m) => JSON.stringify(m.v))).size, 96)
  for (const a of faces) {
    assert(a.left[0] < a.left[2] && a.right[0] > a.right[2])
    assert(a.nose[1] > a.left[4] && a.nose[1] < a.mouth[1] && a.chin > a.mouth[7])
    assert(
      Object.values(a)
        .flat()
        .every((n) => Number.isFinite(n) && n >= 0 && n < 512),
    )
  }
})
test('Every pair can be removed, saved and put back without touching legwear on all 96 models', () => {
  const pairs = items.filter((i) => i.slot === 'Shoes' && i.id !== 'bare')
  assert.equal(pairs.length, 8)
  for (let id = 0; id < models.length; id++) {
    const f = snapshot(id),
      w = f.look.wear
    wear(w, 'opaque')
    wear(w, 'argyle')
    for (const pair of pairs) {
      wear(w, pair.id)
      w.colors[pair.id].color = '#69321a'
      const prior = structuredClone(w)
      wear(w, 'bare')
      wear(w, 'bare')
      assert.equal(w.previousShoes, pair.id)
      assert.equal(w.shoes, 'bare')
      const saved = parse(encode(f, 'shoeless')).frame.look.wear
      assert.equal(saved.socks, 'argyle')
      assert.equal(saved.stockings, 'opaque')
      wear(saved, saved.previousShoes)
      assert.deepEqual(saved, prior)
    }
  }
})
test('A legacy wardrobe opens with an empty shoe history. Invalid remembered items fail validation.', () => {
  const f = snapshot(6)
  Reflect.deleteProperty(f.look.wear, 'previousShoes')
  assert.equal(parse(encode(f, '7.0')).frame.look.wear.previousShoes, '')
  for (const invalid of ['bare', 'argyle', 'jacket', '__proto__']) {
    f.look.wear.previousShoes = invalid
    assert.throws(() => validate(f))
  }
})
import { edits, applyEdit, keepFootwear } from '../src/edits'
test('All 1188 new combinations save and restore, with independent stockings, lab designs and shoes', () => {
  for (const id of models.keys()) {
    const f = snapshot(id)
    for (const [i, row] of edits.entries()) {
      applyEdit(f.look.wear, i)
      const w = f.look.wear
      assert.equal(w.stockings, row[5])
      assert.equal(w.shoes, row[8])
      assert.equal(parse(encode(f, row[0])).frame.look.wear.colors[row[1]].color, row[3])
      const copy = resolve(decodeDesign(designOf(w, row[0])))
      assert.deepEqual(copy.missing, [])
      assert.equal(copy.wear.shoes, row[8])
      assert.equal(copy.wear.stockings, row[5])
      const pair = w.shoes
      const old = structuredClone(w)
      wear(old, 'bare')
      applyEdit(w, (i + 1) % edits.length)
      keepFootwear(old, w)
      assert.equal(w.shoes, 'bare')
      assert.equal(w.previousShoes, pair)
      wear(w, w.previousShoes)
      assert.deepEqual(w.colors[pair], old.colors[pair])
      assert.equal(w.stockings, edits[(i + 1) % edits.length][5])
      validate(f)
    }
  }
})
test('The guide is pinned, bounded and stable under different playback rates', () => {
  const tails: number[] = []
  for (const fps of [24, 30, 60, 120]) {
    const g = new GuideMotion()
    let magnitude = 0
    for (let n = 0; n <= fps * 2; n++) {
      const t = n / fps
      g.step(t, 0.34 * Math.sin(4.16 * t), false, 0.12 * Math.sin(8.32 * t), 1, 0.01)
      assert.equal(g.x[0], 0)
      assert(Math.abs(g.x[6]) <= 0.193)
      assert(g.curve.value.every((v) => v.z <= 0 && Number.isFinite(v.x)))
      magnitude = Math.max(magnitude, Math.abs(g.x[6]))
    }
    assert(magnitude > 0.017)
    tails.push(magnitude)
    g.step(2.02, 0, false, 0, 0)
    assert(g.curve.value.every((v) => v.length() === 0))
  }
  assert(Math.max(...tails) - Math.min(...tails) < 0.026, JSON.stringify(tails))
})
test('A whole turn dresses every new silhouette and keeps the hair roots attached', () => {
  const bank = new Assets()
  for (let i = 0; i < edits.length; i++) {
    const l = fresh(30 + (i % 12))
    applyEdit(l.wear, i)
    l.hair = ['waves', 'straight', 'braids', 'pony'][i % 4]
    const c = fixture(l, bank),
      s = { ...stage0(), pose: i % 2 ? 'Walk' : 'Runway pivot' }
    const { p, rest } = c.locks!
    for (let frame = 0; frame < 55; frame++) c.animate(s, frame / 30, false)
    let moves = 0
    for (let j = 0; j < p.count; j++) {
      const dx = Math.abs(p.getX(j) - rest[j * 3])
      if (rest[j * 3 + 1] > 6.06) assert.equal(dx, 0)
      if (dx > 0.000001) moves++
      assert(dx < 0.32 && p.getZ(j) <= rest[j * 3 + 2] + 1e-6)
    }
    assert(moves > 0, l.hair)
    c.animate(s, 0, true)
    assert.deepEqual(p.array, rest)
    c.rig.root.traverse((o) => {
      if (o instanceof THREE.Mesh) assert(o.geometry.attributes.position.array.every(Number.isFinite))
    })
    c.free()
  }
  bank.free()
})

import { sculpt } from '../src/collections'
test('All eighteen face silhouettes are distinct and round trip for every adult', () => {
  const keys = ['faceWidth', 'faceLength', 'forehead', 'jaw', 'cheeks', 'chinWidth'] as const
  const faces = Object.values(sculpt)
  assert.equal(new Set(faces.map((a) => a.join(','))).size, 18)
  for (const id of models.keys()) {
    const f = snapshot(id)
    for (const face of faces) {
      keys.forEach((key, i) => {
        f.look.shape[key] = face[i]
      })
      const g = parse(encode(f, 'Silhouette')).frame
      assert.deepEqual(
        keys.map((key) => g.look.shape[key]),
        face,
      )
    }
  }
})
test('Over-shoulder placement adds separate weighted locks to long layers and waves', () => {
  const a = new Assets()
  for (const hair of ['waves', 'straight'] as const) {
    const counts = [0, 50, 100].map((placement) => {
      const l = fresh(30)
      l.hair = hair
      l.shape.placement = placement
      const c = fixture(l, a)
      c.animate({ ...stage0(), pose: 'Walk' }, 0.42, false)
      let n = 0
      c.rig.root.traverse((m) => {
        if (m instanceof THREE.Mesh && m.geometry.hasAttribute('edge')) {
          n += m.geometry.attributes.position.count
          assert(m.geometry.attributes.position.array.every(Number.isFinite))
        }
      })
      c.free()
      return n
    })
    assert(counts[0] > 0 && counts[0] < counts[1] && counts[1] < counts[2], counts.join(','))
  }
})

import { actions, clips, animated, motionAt } from '../src/actions'
import { transform as dragPlane, orbit as orbitCamera } from '../src/controls'
import { torsoGuide } from '../src/drape'
test('Projection follows the cursor on zoom, preserves a full pan and permits precision input', () => {
  const start = snapshot().camera
  const from = { x: 0.043, y: 0.245 }
  const up = dragPlane(start, from, from, 2.78, 1 / 0.867)
  const back = dragPlane(up, from, from, 1 / 2.78, 1 / 0.867)
  assert(Math.hypot(back.x, back.y, back.zoom - 1) < 1e-6)
  assert(Math.abs(up.x + from.x / (0.867 * up.zoom) - from.x / 0.867) < 1e-7)
  const a = dragPlane(start, { x: 0, y: 0 }, { x: 0.11, y: -0.1 }, 1, 1 / 0.867)
  assert(a.x < -0.126 && a.y > 0.115)
  const b = dragPlane(a, { x: 0, y: 0 }, { x: 0, y: 0 }, 0.92, 1)
  assert.equal(b.x, a.x)
  assert.equal(b.y, a.y)
  const slow = orbitCamera(start, 270, 65, 810, true),
    normal = orbitCamera(start, 270, 65, 810)
  assert(Math.abs(slow.angle - start.angle) < Math.abs(normal.angle - start.angle) * 0.3)
  assert(
    Math.abs(orbitCamera(start, 270, 65, 810).angle - orbitCamera(start, 180, 65 / 1.5, 540).angle) < 1e-8,
  )
})
test('Ten looping actions animate actual limbs and return to the start on either side', () => {
  assert.equal(actions.length, 10)
  assert.equal(poses.filter(animated).length, 13)
  const f = snapshot(30),
    a = new Assets()
  applyEdit(f.look.wear, 16)
  const c = fixture(f.look, a)
  for (const pose of actions)
    for (const mirror of [true, false]) {
      const s = { ...stage0(), pose, mirror },
        duration = clipDuration(pose)
      assert.equal(duration, clips[pose].seconds)
      const q = (t: number) => {
        c.rig.update(s, t, true)
        return c.rig.bones.map((b) => b.matrixWorld.elements.slice()).flat()
      }
      const opening = q(0)
      let last = opening,
        peak = 0
      for (let i = 1; i <= 78; i++) {
        const row = q((duration * i) / 78)
        assert(row.every(Number.isFinite))
        for (let k = 0; k < row.length; k++) peak = Math.max(peak, Math.abs(row[k] - opening[k]))
        last = row
      }
      assert(peak > 0.09, pose)
      assert(Math.max(...opening.map((v, i) => Math.abs(v - last[i]))) < 0.0001, pose + ' not seamless')
      c.animate(s, clips[pose].preview, true)
      assert(c.skirt!.positions.array.every(Number.isFinite))
      assert(motionAt(pose, 0))
      assert.equal(parse(encode({ ...f, stage: s }, 'Sequence')).frame.stage.pose, pose)
    }
  c.free()
  a.free()
})
test('Selective refinement preserves high-index facial motion, detail and skin weights', () => {
  const a = new Assets(),
    l = fresh(30)
  applyEdit(l.wear, 16)
  const c = fixture(l, a)
  const m = c.meshes.get('form')!,
    g = m.geometry
  const count = g.index!.count / 3
  const b = c.blink.find((e) => e.g === g)!
  assert(b.delta.i instanceof Uint32Array)
  assert(b.delta.i.some((i) => i > 65535))
  const k = b.delta.i.findIndex((i, j) => i > 65535 && Math.abs(b.delta.p[j * 3 + 1]) > 0.03)
  assert(k >= 0)
  const index = b.delta.i[k],
    height = g.attributes.position.getY(index)
  c.animate(stage0(), 3.52, false)
  assert(Math.abs(g.attributes.position.getY(index) - height) > 0.02)
  c.interactiveLOD(true, true)
  const coarse = g.index!.count / 3
  assert(count > 4 * coarse && count > 100000)
  c.interactiveLOD(false)
  assert.equal(g.index!.count / 3, count)
  console.log(
    'Kavya in Jade hour · visible form triangles',
    count,
    '· motion',
    coarse,
    '· vertices',
    g.attributes.position.count,
  )
  c.free()
  a.free()
})
test('The fitted torso guide is responsive to waist and body changes', () => {
  const a = new Assets()
  const widths = [-55, 55].map((waist) => {
    const l = fresh(33)
    l.shape.waist = waist
    l.shape.build = waist
    applyEdit(l.wear, 16)
    const c = fixture(l, a),
      form = c.meshes.get('form')!.geometry
    const body = form.attributes.position.array as Float32Array,
      neutral = form.attributes.rest.array as Float32Array
    const s = torsoGuide(body, neutral)
    const width = s(1.32, 1.4, 0.296)
    assert(width > 0 && Number.isFinite(width))
    c.free()
    return width
  })
  assert(widths[0] < widths[1], widths.join(','))
  a.free()
})

import { LegClearance } from '../src/drape'
test('Leg envelope matches reference skinned vertices for a moving knee, turn and side step', () => {
  const l = fresh(31)
  applyEdit(l.wear, 3)
  const c = fixture(l),
    form = c.meshes.get('form')!,
    leg = new LegClearance(form)
  for (const [pose, t] of [
    ['Walk', 0.33],
    ['Runway turn', 4.24],
    ['Side steps', 1.13],
  ] as const) {
    c.animate({ ...stage0(), pose }, t, true)
    leg.measure()
    const inv = new THREE.Matrix4()
      .fromArray(form.skeleton.boneMatrices!, 0)
      .invert()
      .multiply(form.matrixWorld)
    const points = form.geometry.attributes.position,
      target = new THREE.Vector3()
    let hits = 0
    for (let i = 0; i < points.count; i += 13) {
      target.fromBufferAttribute(points, i)
      if (Math.abs(target.x) >= 2.52 || target.y >= -0.05 || target.y <= -7.42 || target.z <= 0.33) continue
      form.applyBoneTransform(i, target).applyMatrix4(inv)
      if (target.y >= -1.15 || target.y <= -6.92 || Math.abs(target.x) >= 2.25 || target.z <= 0.55) continue
      assert.ok(leg.fit(target.x, target.y, 0.99) > target.z - 0.001, pose)
      hits++
    }
    assert.ok(hits > 24)
  }
  c.free()
  c.assets.free()
})

import { faceField } from '../src/relief'
import { Surface as DepthSurface } from '../src/surface'

test('The local 3D facial fields are all distinct, finite and bounded', () => {
  const signatures = new Set<string>()
  for (let i = 0; i < models.length; i++) {
    const f = faceField(i)
    assert.equal(f.length, 41 * 46 * 3)
    assert(f.every((a) => Math.abs(a) <= 121))
    for (const k of [0, 1, 2]) assert(f.some((a, j) => j % 3 === k && Math.abs(a) > 2))
    assert.equal(faceField(i), f)
    signatures.add(f.join(','))
  }
  assert.equal(signatures.size, 96)
})

test('Dressed depth fields preserve surface slopes, separate sides and left to right differences', () => {
  const s = new DepthSurface(-2, 0, 4, 4, 40, -3)
  const pts = [-2, 0, 0.6, 2, 0, 1.4, 2, 4, 1.8, -2, 4, 1, -2, 0, -1.4, 2, 0, -0.6, 2, 4, -0.2, -2, 4, -1]
  s.stamp(pts, [0, 1, 2, 2, 3, 0, 4, 5, 6, 6, 7, 4])
  for (const x of [-1.126, -0.314, 0.723, 1.03]) {
    const y = 2.034
    assert(Math.abs(s.at(x, y) - (1 + 0.2 * x + 0.1 * y)) < 1e-5)
    assert(Math.abs(s.at(x, y, s.rear) - (1 - 0.2 * x - 0.1 * y)) < 1e-5)
  }
  const before = s.front.slice()
  s.soften(s.front, true)
  assert(s.front.every((v, i) => v >= before[i] - 1e-5))
  assert(s.at(1, 2) > s.at(-1, 2) + 0.3)
})

test('Hair roots and neckline stay on the shared skeleton through a raised arm pose and a turn', () => {
  const a = new Assets()
  for (const [id, edit, hair] of [
    [30, 16, 'waves'],
    [36, 12, 'straight'],
    [38, 9, 'straight'],
  ] as const) {
    const l = fresh(id)
    applyEdit(l.wear, edit)
    l.shape.placement = 100
    l.hair = hair
    if (id === 38) Object.assign(l.shape, { build: 52, shoulders: 43, chest: 45, arm: 34 })
    const c = fixture(l, a),
      dress = c.meshes.get(l.wear.dress)!,
      skin = c.meshes.get('form')!
    const attr = dress.geometry.attributes.bindingDistance
    assert.equal(attr.count, dress.geometry.attributes.position.count)
    assert(attr.array.some((x) => x === 0))
    assert(attr.array.some((x) => x > 0.1))
    const cavity = skin.geometry.attributes.cavity
    assert(cavity.array.every((x) => x >= 0 && x <= 1) && cavity.array.some((x) => x > 0.19))
    const hairMesh = c.meshes.get(hair)!
    const g = hairMesh.geometry
    let pin = -1
    for (let i = 0; i < g.attributes.position.count; i++) {
      if (g.attributes.position.getY(i) > 6.64) {
        assert.equal(g.attributes.skinIndex.getX(i), 3)
        assert.equal(g.attributes.skinWeight.getX(i), 1)
        pin = i
      }
    }
    assert(pin >= 0)
    for (const [pose, time] of [
      ['Show the fit', 1.2],
      ['Runway turn', 1.86],
      ['Walk', 0.63],
    ] as const) {
      c.animate({ ...stage0(), pose }, time, false)
      c.rig.root.updateMatrixWorld(true)
      const rest = new THREE.Vector3().fromBufferAttribute(g.attributes.position, pin)
      // applyBoneTransform returns mesh-local coordinates. Compare the pin
      // with the independent head transform in world space, including scale.
      const actual = hairMesh.applyBoneTransform(pin, rest.clone()).applyMatrix4(hairMesh.matrixWorld)
      const expected = rest.applyMatrix4(c.rig.sk.boneInverses[3]).applyMatrix4(c.rig.bones[3].matrixWorld)
      assert(expected.distanceTo(actual) < 1e-5)
      for (let i = 0; i < attr.count; i += 17) {
        if (attr.getX(i) > 0.091) continue
        const v = dress.applyBoneTransform(
          i,
          new THREE.Vector3().fromBufferAttribute(dress.geometry.attributes.position, i),
        )
        assert(Number.isFinite(v.x + v.y + v.z))
      }
    }
    c.free()
  }
  a.free()
})

import { tokyo, applyTokyo } from '../src/tokyo'
import { faceBorders, complexion } from '../src/faceBorder'
import { HemContact } from '../src/clearance'

test('Tokyo designs travel through the wardrobe and editable rack on every identity', () => {
  assert.equal(tokyo.length, 12)
  for (const id of models.keys())
    for (const [k, entry] of tokyo.entries()) {
      const f = snapshot(id),
        w = f.look.wear
      applyTokyo(w, k)
      validate(f)
      assert.deepEqual(parse(encode(f, entry.name)).frame, f)
      assert.equal(w.bottom, 'skirt')
      assert.equal(w.colors.skirt.custom, true)
      const copy = resolve(decodeDesign(designOf(w)))
      assert.deepEqual(copy.missing, [])
      assert.equal(copy.wear.tie, entry.tie)
      assert.deepEqual(active(copy.wear), active(w))
      assert.equal(copy.wear.colors.skirt.lengthCm, entry.length)
    }
})
test('Portrait borders keep the face interior away from the atlas background', () => {
  assert.equal(faceBorders.length, models.length)
  assert.equal(complexion.length, models.length)
  const used = new Set<string>()
  for (let i = 6; i < models.length; i++) {
    const line = faceBorders[i]
    assert.equal(line.length, 66)
    assert.ok(line.every((x) => Number.isFinite(x) && x >= 0 && x <= 512))
    assert.ok(line[30] < 190 && line[31] > 310)
    assert.ok(complexion[i].every((x) => Number.isFinite(x) && x > 0))
    used.add(line.join(','))
  }
  assert.equal(used.size, 90)
  const c = fixture(fresh(30))
  const a = c.meshes.get('form')!.geometry.attributes.faceInterior.array
  assert.ok(a.every((v) => v >= 0 && v <= 1))
  assert.ok(a.some((v) => v > 0.95) && a.some((v) => v === 0) && a.some((v) => v > 0.2 && v < 0.8))
  c.free()
  c.assets.free()
})
test('Tokyo scarf stays with its owner and five independent hair guides keep their roots fixed', () => {
  const l = fresh(30)
  l.hair = 'waves'
  l.shape.placement = 100
  applyTokyo(l.wear, 0)
  const c = fixture(l)
  let pieces = 0
  c.rig.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.userData.sailor) return
    assert.equal(o.userData.owner, 'Tie')
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
    pieces++
  })
  assert.ok(pieces >= 10, String(pieces))
  const stage = { ...stage0(), pose: 'Look around' }
  const a = c.hairMotion!.rails.value
  assert.equal(a.length, 35)
  let loose = 0
  for (let step = 0; step < 52; step++) {
    c.animate(stage, step / 30, false)
    for (let i = 0; i < 35; i++) {
      assert.ok(Number.isFinite(a[i].lengthSq()))
      if (i % 7 === 0) assert.equal(a[i].lengthSq(), 0)
    }
    loose = Math.max(loose, a[6].distanceTo(a[27]), a[13].distanceTo(a[20]))
  }
  assert.ok(loose > 0.001)
  c.animate(stage, 0, true)
  assert.ok(a.every((v) => v.lengthSq() === 0))
  c.free()
  c.assets.free()
})
test('Tokyo hems clear the moving thigh envelope in the pelvis frame', () => {
  const assets = new Assets()
  let worst = 0,
    where = '',
    count = 0
  for (const [k, entry] of tokyo.entries()) {
    const l = fresh([31, 30, 38, 34, 36, 17][k])
    applyTokyo(l.wear, k)
    const c = fixture(l, assets)
    const skin = c.meshes.get('form')!,
      hc = new HemContact(skin)
    for (const [pose, t] of [
      ['Walk', 0.37],
      ['Runway turn', 4.24],
      ['Side steps', 1.13],
    ] as const) {
      c.animate({ ...stage0(), pose }, t, false)
      hc.measure()
      c.rig.root.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh) || !o.userData.drape) return
        const p = o.geometry.attributes.position
        const inv = new THREE.Matrix4()
          .fromArray(o.skeleton.boneMatrices!, 0)
          .invert()
          .multiply(o.matrixWorld)
        const v = new THREE.Vector3()
        for (let i = 0; i < p.count; i += 3) {
          if (p.getY(i) > -1 || p.getY(i) < -5.6) continue
          o.applyBoneTransform(i, v.fromBufferAttribute(p, i)).applyMatrix4(inv)
          const diff = hc.radius(v.x, v.y, v.z) - Math.hypot(v.x, v.z - 0.31)
          assert.ok(Number.isFinite(diff))
          if (diff > worst) {
            worst = diff
            where = entry.name + ' / ' + pose + ' / ' + v.toArray().join(',')
          }
          count++
        }
      })
    }
    c.free()
  }
  assets.free()
  assert.ok(count > 1000, 'Tested ' + count + ' vertices')
  assert.ok(worst < 0.04, where + ' short by ' + worst)
})

import { figures, contourDefaults, matchFigure, chooseFigure, figureKeys } from '../src/figure'
import { morph } from '../src/rig'
import { fitPanels } from '../src/panels'

const geometryForFit = (id: string) => decode(new Uint8Array(read('public/assets/' + id + '.glb')).buffer)
test('All eight body types preserve identity, age, height, outfit and hairstyle on 96 profiles', () => {
  assert.equal(figures.length, 8)
  for (const id of models.keys()) {
    const f = snapshot(id)
    const original = structuredClone(f.look)
    for (const [index, type] of figures.entries()) {
      chooseFigure(f.look.shape, index, original.shape)
      assert.equal(matchFigure(f.look.shape), index)
      const restored = parse(encode(f, type.name)).frame
      assert.deepEqual(restored, f)
      for (const key of figureKeys) restored.look.shape[key] = original.shape[key]
      assert.deepEqual(restored.look, original)
    }
  }
})
test('New local volumes change their own measurements monotonically and keep the opposite loop and face stable', () => {
  const form = geometryForFit('form'),
    panel = geometryForFit('foundation')
  const engine = calibration(form, panel)
  for (const id of [0, 8, 21, 30, 37, 41]) {
    const shape = fresh(id).shape
    const neutral = engine.measure(shape)
    const rest = morph(form, shape)
    for (const which of ['bustSize', 'gluteSize']) {
      const own = which === 'bustSize' ? 'chest' : 'hips',
        independent = own === 'chest' ? 'hips' : 'chest'
      let last = 0
      for (const v of [-100, -50, 0, 50, 100]) {
        const h = { ...shape, [which]: v },
          m = engine.measure(h),
          p = morph(form, h)
        assert(m[own] > last)
        last = m[own]
        for (const key of [independent, 'height', 'waist', 'shoulders']) assert.equal(m[key], neutral[key])
        for (let j = 0; j < p.length; j += 3)
          if (form.point[j + 1] > 5 || form.point[j + 1] < -2) {
            assert.equal(p[j], rest[j])
            assert.equal(p[j + 1], rest[j + 1])
            assert.equal(p[j + 2], rest[j + 2])
          }
      }
      assert(last > neutral[own] + 3)
    }
  }
})
test('Imported 9.0 looks receive exactly six neutral contour values, and corrupt edits are rejected', () => {
  const f = snapshot(31)
  for (const k of Object.keys(contourDefaults())) delete f.look.shape[k]
  assert.deepEqual(parse(encode(f, 'Legacy')).frame, snapshot(31))
  const b = snapshot(30)
  b.look.shape.bustSize = 101
  assert.throws(() => validate(b))
  const c = snapshot(30)
  delete c.look.shape.gluteSize
  assert.throws(() => validate(c))
})
test('Each contour affects the fitted geometry, with finite values for combined extremes', () => {
  const f = geometryForFit('form'),
    panel = geometryForFit('foundation')
  const base = fresh(36).shape
  const make = (s: typeof base) => fitPanels(f, panel, s, morph(f, s)).position
  const rest = make(base)
  for (const key of Object.keys(contourDefaults()))
    for (const v of [-100, 100]) {
      const p = make({ ...base, [key]: v })
      assert.ok(p.every(Number.isFinite))
      assert.ok(
        p.some((n, i) => Math.abs(n - rest[i]) > 0.025),
        key,
      )
    }
  const cal = calibration(f, panel)
  for (const sign of [-1, 1]) {
    const h = { ...base, ...Object.fromEntries(Object.keys(contourDefaults()).map((k) => [k, 100 * sign])) }
    assert.ok(make(h).every(Number.isFinite))
    const b = cal.measure(h)
    assert.ok(Object.values(b).every((m) => m > 0 && Number.isFinite(m)))
  }
})
test('Tailored dress follows eight silhouettes on the front and back and keeps the rig finite', () => {
  const a = new Assets()
  let samples = 0
  for (const i of figures.keys()) {
    const l = fresh(30)
    chooseFigure(l.shape, i, l.shape)
    applyEdit(l.wear, 16)
    const c = fixture(l, a),
      skin = c.geometry('form'),
      insert = c.geometry('foundation')
    const base = fitPanels(skin, insert, l.shape, morph(skin, l.shape))
    const body = new DepthSurface(-2, -2, 4, 7, 45, -9).stamp(base.position, base.src.idx)
    const dress = c.meshes.get('sheath')!.geometry
    const outside = new DepthSurface(-2, -2, 4, 7, 45, -9).stamp(
      dress.attributes.position.array,
      dress.index!.array,
    )
    for (const front of [true, false]) {
      for (let x = -1.04; x <= 1.05; x += 0.08)
        for (let y = front ? 2.83 : -0.57; y <= (front ? 3.56 : 0.71); y += 0.068) {
          const skinZ = body.at(x, y, front ? body.front : body.rear)
          const clothZ = outside.at(x, y, front ? outside.front : outside.rear)
          assert.ok(clothZ > skinZ - 0.002, figures[i].name + ' at ' + [x, y, skinZ, clothZ].join(','))
          samples++
        }
    }
    for (const pose of ['Walk', 'Step and bow', 'Runway turn']) {
      c.animate({ ...stage0(), pose }, 1.26, false)
      assert.ok(c.rig.sk.boneMatrices!.every(Number.isFinite))
      assert.ok(dress.attributes.position.array.every(Number.isFinite))
    }
    c.free()
  }
  a.free()
  assert.ok(samples > 5000)
})

import { FallingLocks } from '../src/pendulum'
import { FitShell } from '../src/fitShell'
import { residuals } from '../src/faceRatios'

test('Individual facial corrections are finite, local and unique on all identities', () => {
  assert.equal(residuals.length, 96)
  assert.equal(new Set(residuals.map((a) => a.join(','))).size, 96)
  for (const row of residuals) {
    assert.equal(row.length, 8)
    assert.ok(row.every((x) => Number.isFinite(x) && Math.abs(x) < 0.15))
  }
})
test('Hanging links react to gravity, remain pinned and settle at different frame rates', () => {
  const root = new THREE.Vector3()
  const end: number[] = []
  for (const fps of [24, 30, 60, 120]) {
    const locks = new FallingLocks(0.793, 16),
      tilt = new THREE.Matrix4().makeRotationZ(0.179)
    locks.advance(0, root, tilt, true)
    for (let i = 0; i < fps * 3; i++) {
      locks.advance(1 / fps, root, tilt, false)
      assert.equal(locks.nodes[0].lengthSq(), 0)
      for (let j = 1; j < 7; j++)
        assert.ok(Math.abs(locks.nodes[j].distanceTo(locks.nodes[j - 1]) - 0.793) < 1e-6)
    }
    const tip = locks.nodes[6].x
    assert.ok(tip > 0.14 && tip > locks.nodes[1].x)
    end.push(tip)
    tilt.identity()
    for (let i = 0; i < fps * 4; i++) locks.advance(1 / fps, root, tilt, false)
    assert.ok(Math.abs(locks.nodes[6].x) < 0.012)
  }
  assert.ok(Math.max(...end) - Math.min(...end) < 0.001)
})
test('A translating scalp drives the tips, with no jump left after a seek', () => {
  const guide = new FallingLocks(0.71, 20),
    root = new THREE.Vector3(),
    inv = new THREE.Matrix4()
  guide.advance(0, root, inv, true)
  let max = 0
  for (let n = 1; n <= 60; n++) {
    root.x = 0.28 * Math.sin(n * 0.17)
    guide.advance(1 / 60, root, inv, false)
    const tip = new THREE.Vector3()
    guide.apply(tip, 6, false, 1)
    max = Math.max(max, Math.abs(tip.x))
    assert.ok(Math.abs(tip.x) <= 0.303 && tip.z <= 0 && tip.y >= 0)
  }
  assert.ok(max > 0.06)
  guide.advance(1.225, root, inv, false)
  for (const p of guide.nodes) assert.ok(p.x === 0 && p.z === 0)
})
test('Fitted dress clears the hip and side seams after combined size changes', () => {
  const bank = new Assets()
  for (const sign of [-1, 0, 1]) {
    const l = fresh(30)
    l.hair = 'bun'
    chooseFigure(l.shape, sign === 0 ? 7 : 0, l.shape)
    if (sign)
      Object.assign(l.shape, {
        bustSize: sign * 98,
        gluteSize: sign * 95,
        hips: sign * 58,
        build: sign * 45,
        hipCurve: sign * 83,
        waist: sign * 56,
      })
    applyEdit(l.wear, 16)
    const c = fixture(l, bank),
      b = c.geometry('form')
    const reference = new FitShell(fitPanels(b, c.geometry('foundation'), l.shape, morph(b, l.shape)))
    const cloth = c.meshes.get('sheath')!.geometry.attributes
    let hits = 0,
      min = 100
    for (let j = 0; j < cloth.position.count; j++) {
      const p = cloth.position,
        x = p.getX(j),
        z = p.getZ(j) - 0.31,
        y = p.getY(j)
      if (y < -0.56 || y > 0.85 || Math.abs(x) < 0.88 || Math.abs(z) > 0.51) continue
      const dist = Math.hypot(x, z) - reference.at(Math.atan2(x, z), y)
      min = Math.min(min, dist)
      const a = cloth.skinWeight
      assert.ok(Math.abs(a.getX(j) + a.getY(j) + a.getZ(j) + a.getW(j) - 1) < 0.0001)
      hits++
    }
    assert.ok(hits > 20 && min > 0.018, JSON.stringify({ sign, hits, min }))
    c.free()
  }
  bank.free()
})

test('The moving armhole clears the bent shoulder after a pose change and returns to rest', () => {
  const l = fresh(30)
  l.hair = 'bun'
  chooseFigure(l.shape, 3, l.shape)
  applyEdit(l.wear, 16)
  const c = fixture(l)
  const snapshot = () => {
    const inv = new THREE.Matrix4().fromArray(c.rig.sk.boneMatrices!, 16).invert()
    const vertices = (name: string) => {
      const m = c.meshes.get(name)!,
        p = m.geometry.attributes.position
      const a = new Float32Array(p.count * 3),
        v = new THREE.Vector3()
      for (let j = 0; j < p.count; j++) {
        if (p.getY(j) < 2.39 || p.getY(j) > 5.18 || Math.abs(p.getX(j)) > 2.8) continue
        m.applyBoneTransform(j, v.fromBufferAttribute(p, j))
          .applyMatrix4(m.matrixWorld)
          .applyMatrix4(inv)
          .toArray(a, 3 * j)
      }
      return a
    }
    const arr = vertices('form')
    const indices = c.meshes.get('form')!.geometry.index!.array,
      active: number[] = []
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k],
        b = indices[k + 1],
        d = indices[k + 2]
      if (arr[3 * a + 1] && arr[3 * b + 1] && arr[3 * d + 1]) active.push(a, b, d)
    }
    const skin = new DepthSurface(-2, 2.62, 4, 2.3, 115, -8).stamp(arr, active)
    const cloth = vertices('sheath')
    let samples = 0
    for (let k = 0; k < cloth.length; k += 3) {
      const x = cloth[k],
        y = cloth[k + 1],
        z = cloth[k + 2]
      if (Math.abs(x) < 0.78 || Math.abs(x) > 1.56 || y < 3.18 || y > 4.36 || z < 0.59) continue
      assert.ok(z >= skin.at(x, y), JSON.stringify({ x, y, z, skin: skin.at(x, y) }))
      samples++
    }
    assert.ok(samples > 100)
    return cloth
  }
  const stage = stage0()
  stage.pose = 'Relaxed'
  c.animate(stage, 0, true)
  const rest = snapshot()
  for (const [pose, t] of [
    ['Step and bow', 1.82],
    ['Walk', 0.3],
    ['Runway turn', 1.46],
  ] as const) {
    stage.pose = pose
    c.animate(stage, 0, true)
    c.animate(stage, t, false)
    snapshot()
  }
  stage.pose = 'Relaxed'
  c.animate(stage, 0, true)
  assert.deepEqual(snapshot(), rest)
  c.free()
  c.assets.free()
})

test('Short cuts use their actual length, stay pinned and reset after a turn', () => {
  const bank = new Assets()
  for (const [id, hair] of [
    [46, 'bob'],
    [53, 'curls'],
    [59, 'fringe'],
  ] as const) {
    const look = fresh(id)
    applyEdit(look.wear, 16)
    look.hair = hair
    const c = fixture(look, bank)
    const { rest, p } = c.locks!
    const profile = c.hairMotion!.fallProfile.value
    assert.ok(profile.y > 2 && profile.z < 0.5)
    const stage = { ...stage0(), pose: 'Runway turn' }
    let moved = 0
    for (let k = 0; k <= 47; k++) {
      c.animate(stage, k / 30, false)
      if (k % 7) continue
      for (let j = 0; j < p.count; j++) {
        const d = Math.abs(p.getX(j) - rest[j * 3])
        if (rest[j * 3 + 1] >= profile.x) assert.equal(d, 0)
        if (d > 1e-5) moved++
        assert(d < 0.17)
      }
    }
    assert(moved > 0, hair)
    c.animate(stage, 0, true)
    assert.deepEqual(p.array, rest)
    c.free()
  }
  bank.free()
})
test('A live expression lifts the cheeks and precisely restores portrait geometry for stills', () => {
  const bank = new Assets()
  const look = fresh(42)
  applyEdit(look.wear, 16)
  const c = fixture(look, bank),
    stage = stage0()
  const body = c.meshes.get('form')!.geometry
  const q = body.attributes.rest,
    p = body.attributes.position
  assert.ok(body.index!.count / 3 > 380000)
  c.animate(stage, 0, true)
  const neutral = p.array.slice()
  c.animate(stage, 2.4, false)
  let lifted = 0
  for (let j = 0; j < p.count; j++) {
    const change = p.getY(j) - neutral[3 * j + 1]
    if (q.getY(j) > 6.12 && q.getY(j) < 6.37 && change > 0.001) lifted++
  }
  assert.ok(lifted > 15)
  c.animate(stage, 2.4, true)
  assert.ok(neutral.every((n, i) => n === p.array[i]))
  c.free()
  bank.free()
})

test('The 30 newest faces keep the eye line, closed mouth and blink in register', () => {
  const bank = new Assets()
  for (const id of Array.from({ length: models.length-66 }, (_, i) => i + 66)) {
    const person = fixture(fresh(id), bank)
    try {
      const stage = stage0()
      person.animate(stage, 0, true)
      const skin = person.meshes.get('form')!
      const eye = person.meshes.get('eyes')!.geometry.attributes
      const p = skin.geometry.attributes.position
      const rest = skin.geometry.attributes.rest
      const pupil = (u: number, v: number) => {
        const centroid = new THREE.Vector3()
        let count = 0
        for (let i = 0; i < eye.uv.count; i++) {
          if (Math.hypot(eye.uv.getX(i) - u, eye.uv.getY(i) - v) > 0.054) continue
          centroid.add(new THREE.Vector3().fromBufferAttribute(eye.position, i))
          count++
        }
        assert.ok(count > 15)
        return centroid.divideScalar(count)
      }
      const left = pupil(0.708, 0.325),
        right = pupil(0.291, 0.726)
      assert.ok(
        Math.abs(left.y - right.y) < 0.022 && Math.abs(left.x + right.x) < 0.032,
        models[id].name + ' eye line',
      )
      assert.ok(right.x - left.x > 0.46 && right.x - left.x < 0.66)
      const landmark = (x: number, y: number, z: number) => {
        let best = Infinity,
          ix = -1
        // Select by undeformed surface coordinate so a feature cannot
        // silently pass by being replaced with a different nearby vertex.
        for (let i = 0; i < p.count; i++) {
          if (rest.getZ(i) < 1.1) continue
          const d = (rest.getX(i) - x) ** 2 + (rest.getY(i) - y) ** 2 + 0.16 * (rest.getZ(i) - z) ** 2
          if (d < best) {
            best = d
            ix = i
          }
        }
        assert.ok(best < 0.0006)
        return new THREE.Vector3().fromBufferAttribute(p, ix)
      }
      const nose = landmark(0, 6.33, 1.52)
      const center = landmark(0, 6.021, 1.366)
      const chin = landmark(0, 5.81, 1.33)
      const a = landmark(-0.183, 6.02, 1.298),
        b = landmark(0.183, 6.02, 1.298)
      const desc = models[id].name
      assert.ok(Math.max(Math.abs(nose.x), Math.abs(center.x), Math.abs(chin.x)) < 0.039, desc + ' midline')
      assert.ok(Math.abs(a.y - b.y) < 0.034 && Math.abs(a.x + b.x) < 0.045, desc + ' lip balance')
      assert.ok(a.x < center.x - 0.14 && b.x > center.x + 0.14, desc + ' mouth span')
      assert.ok(
        center.y > chin.y + 0.14 && nose.y > center.y + 0.169 && left.y > nose.y + 0.2,
        desc + ' vertical order',
      )
      // Check actual triangle coverage across the entrance of the mouth.
      // Discard the inner wall. A crack formerly exposed it at the corners.
      const out = new Float32Array(81).fill(-Infinity)
      const ix = skin.geometry.index!.array
      for (let t = 0; t < ix.length; t += 3) {
        const i = ix[t],
          j = ix[t + 1],
          k = ix[t + 2]
        if (
          rest.getY(i) < 5.74 ||
          rest.getY(i) > 6.24 ||
          rest.getZ(i) < 1.17 ||
          Math.abs(rest.getX(i)) > 0.33
        )
          continue
        const x = p.getX(i),
          y = p.getY(i),
          dx = p.getX(j) - x,
          dy = p.getY(j) - y,
          ex = p.getX(k) - x,
          ey = p.getY(k) - y
        const det = dx * ey - dy * ex
        if (Math.abs(det) < 1e-10) continue
        for (let n = 0; n < out.length; n++) {
          const sign = n >= 40 ? b : a
          const s = Math.abs(n - 40) / 37
          const u = center.x - x + (sign.x - center.x) * s
          const v = center.y - y + (sign.y - center.y) * s * s
          const r = (u * ey - v * ex) / det,
            l = (dx * v - dy * u) / det
          if (r >= -1e-5 && l >= -1e-5 && r + l < 1.00001)
            out[n] = Math.max(out[n], (1 - r - l) * p.getZ(i) + r * p.getZ(j) + l * p.getZ(k))
        }
      }
      assert.ok(
        out.every(Number.isFinite),
        desc + ' has a hole near the mouth at ' + out.findIndex((x) => !Number.isFinite(x)),
      )
      const opacity = () => (person.meshes.get('lash')!.material as THREE.Material).opacity
      const closure = () => (skin.material as THREE.Material).userData.closure.value
      const open = opacity()
      person.animate(stage, 3.52, false)
      assert.ok(closure() > 0.83 && opacity() < open * 0.3, desc + ' blink')
      person.interactiveLOD(true)
      person.animate(stage, 3.52, false)
      assert.ok(closure() > 0.83 && opacity() < open * 0.3, desc + ' blink during camera movement')
      person.interactiveLOD(false)
      person.animate(stage, 3.52, true)
      assert.equal(closure(), 0)
      assert.equal(opacity(), open)
    } finally {
      person.free()
    }
  }
  bank.free()
})

import { varyFace, faceOutline } from '../src/variations'
import { castOrder, latestModels } from '../src/catalog'
test('New pickers have stable IDs and Vary features cannot accumulate distortion', () => {
  assert.deepEqual(
    latestModels.map((t) => t.m.name),
    'Senali Nelum Manudi Keshini Ranuli Thivya'.split(' '),
  )
  assert.deepEqual(
    castOrder.slice(12, 30).map((t) => t.m.name),
    'Nehara Aadhira Ishani Kaushini Dulani Mihiri Sahansa Yashini Dewangi Umali Pavindi Tharika Shehani Varsha Manisha Shanika Poornima Avanthi'.split(
      ' ',
    ),
  )
  assert.deepEqual(
    castOrder.map((t) => t.i).sort((a, b) => a - b),
    models.map((_, i) => i),
  )
  for (const { m, i } of castOrder) {
    assert.equal(models[i], m)
    const frame = snapshot(i)
    const look = frame.look
    const reference = { ...look.shape }
    const outfit = JSON.stringify(look.wear)
    const run = (level: number) => varyFace(look, () => level)
    run(0.71)
    const initial = { ...look.shape }
    for (const level of [0, 0.08, 0.25, 0.54, 0.98, 0.999]) {
      run(level)
      assert.ok(faceOutline.every((k) => Math.abs(look.shape[k] - reference[k]) <= 51))
      assert.ok(Math.abs(look.shape.noseDepth - reference.noseDepth) <= 6)
      assert.ok(Math.abs(look.shape.eyeTilt - reference.eyeTilt) <= 6)
      for (const k of ['tone', 'age', 'movement', 'smile', 'hips', 'leg', 'height', 'build'])
        assert.equal(look.shape[k], reference[k])
      validate(frame)
    }
    run(0.71)
    assert.deepEqual(look.shape, initial)
    assert.equal(JSON.stringify(look.wear), outfit)
  }
})
