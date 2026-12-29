import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read, readdirSync } from 'node:fs'
import * as T from 'three'
import { snapshot, stage0, models } from '../src/catalog'
import { dressBook, dressCuts, dressDefaults, recut } from '../src/dress'
import { insert, blank, instance, resolve, decodeDesign, designOf } from '../src/assembly'
import { parse, validate, encode, initial, getSession } from '../src/session'
import { TailorRig } from '../src/rig'
import { Assets, decode, needs, maps } from '../src/assets'
import { Character } from '../src/character'
import { idleAt, performanceStage, modes } from '../src/behaviour'
import { bodyAt, resting, bodyModes } from '../src/living'

test('All 36 changes of dress block preserve dyes, tile, accessories and file round trips', () => {
  const d = insert(insert(insert(blank(), instance('heels')), instance('anklet')), instance('tee'))
  for (const [i, p] of dressBook.entries()) {
    const draft = recut(d, p.cut, i)
    for (const k of dressCuts) {
      const edited = recut(draft, k)
      assert.ok(edited.items.every((j) => j.id !== 'tee'))
      const garment = edited.items.find((j) => j.id === k)!.finish!
      assert.equal(garment.color, p.color)
      assert.equal(garment.atelier?.motif, p.spec.motif)
      garment.atelier!.tile = '10'.repeat(32)
      const next = parse(JSON.stringify(decodeDesign(edited))).frame
      assert.equal(next.look.wear.shoes, 'heels')
      assert.equal(next.look.wear.socks, 'anklet')
      assert.equal(next.look.wear.colors[k].atelier?.tile, '10'.repeat(32))
      assert.deepEqual(parse(encode(next, 'preview')).frame, next)
      assert.deepEqual(resolve(designOf(next.look.wear)).wear.colors[k], garment)
    }
  }
})
test('The designer rejects invalid repeats, unsafe text and invalid garment owners', () => {
  for (const patch of [
    { repeat: 34 },
    { intensity: -1 },
    { area: 'invalid' },
    { tile: '0'.repeat(63) },
    { tile: 'x'.repeat(64) },
    { panel: 'other' },
    { sash: 0 / 0 },
    { waves: 8.5 },
    { script: 'test' },
  ]) {
    const f = snapshot()
    f.look.wear.colors.gown.atelier = { ...dressDefaults(), ...patch }
    assert.throws(() => validate(f))
  }
  const f = snapshot()
  f.look.wear.colors.tee.atelier = dressDefaults()
  assert.throws(() => validate(f))
})
test('Open a legacy women’s look without a retired action and recover a compatible saved profile', () => {
  const d = initial(),
    l = snapshot(12).look
  d.profiles[12] = l
  d.frame.look.id = 101
  d.profiles[101] = d.frame.look
  d.frame.stage.behavior = 'Yawn'
  d.frame.stage.bodyMotion = 'Sleeve check'
  const next = getSession({ getItem: (s) => (s === 'maison.session.v2' ? JSON.stringify(d) : null) })
  assert.equal(next.frame.look.id, 12)
  assert.deepEqual(Object.keys(next.profiles), ['12'])
  assert.equal(next.frame.stage.behavior, 'Natural')
  assert.equal(next.frame.stage.bodyMotion, 'Auto')
  assert.equal(models.length, 96)
  assert.throws(() => validate(d.frame))
  for (const f of ['Maison-20', 'Maison-21'])
    for (const s of readdirSync('examples/' + f)) {
      const sample = parse(read('examples/' + f + '/' + s, 'utf8'))
      assert.ok(sample.frame.look.id < models.length)
    }
})
test('Natural idle keeps the jaw closed for two cycles on all profiles, with mirrored, quiet and pose overrides', () => {
  const s = stage0()
  assert.deepEqual(modes, ['Natural', 'Smile', 'Laugh', 'Off'])
  for (let i = 0; i < models.length; i++) {
    const events = new Set<string>()
    for (let step = 0; step <= 520; step++) {
      const t = step * 0.1,
        face = idleAt(s, t, i),
        live = bodyAt(s, t, i, face)
      assert.equal(face.jaw, 0)
      assert.ok(!('cover' in live))
      events.add(live.label)
    }
    for (const mode of bodyModes.slice(1, -1)) assert.ok(events.has(mode), mode)
    const f = idleAt(s, 14, i)
    assert.equal(bodyAt(s, 14, i, f, true), resting)
    assert.equal(bodyAt(s, 14, i, f).side, -bodyAt({ ...s, mirror: true }, 14, i, f).side)
    assert.equal(bodyAt(s, 14, i, f).side, -bodyAt(s, 40, i, f).side)
    for (const patch of [
      { behavior: 'Off' },
      { bodyStrength: 0 },
      { bodyMotion: 'Still' },
      { pose: 'Walk' },
      { pose: 'Fitting' },
    ]) {
      assert.equal(bodyAt({ ...s, ...patch }, 14, i, f), resting)
    }
    for (const pose of ['Table edge', 'Hand on hip', 'Ankles together']) {
      assert.equal(bodyAt({ ...s, pose }, 14, i, f).adjust, 0)
      assert.equal(bodyAt({ ...s, pose }, 19.84, i, f).air, 0)
    }
  }
})
test('Hands come together, knees bend and the supporting ankle remains planted during the step', () => {
  const geo = decode(new Uint8Array(read('public/assets/form.glb')).buffer)
  for (const id of [0, 4, 14, 52, 75, 89]) {
    const r = new TailorRig(geo, snapshot(id).look),
      s = stage0()
    const frame = (t: number) => {
      const f = idleAt(s, t, id)
      r.update(performanceStage(s, f), t, true, bodyAt(s, t, id, f))
      assert.ok(r.sk.boneMatrices!.every(Number.isFinite))
      return r.bones.map((b) => b.getWorldPosition(new T.Vector3()))
    }
    const start = frame(0),
      step = frame(19.84),
      held = frame(21.22),
      end = frame(24.8),
      hands = frame(14.88)
    const right = bodyAt(s, 19.84, id, idleAt(s, 19.84, id)).side === 1
    const support = right ? 15 : 9,
      moving = right ? 9 : 15
    assert.ok(step[support].distanceTo(start[support]) < 1e-5)
    assert.ok(step[moving].y - start[moving].y > 0.05)
    assert.ok(held[moving].z - start[moving].z > 0.2)
    assert.ok(Math.abs(held[moving].y - start[moving].y) < 1e-5)
    assert.ok(step[moving - 1].distanceTo(start[moving - 1]) > 0.03)
    assert.ok(end[moving].distanceTo(start[moving]) < 1e-5)
    for (const j of [5, 6, 11, 12]) assert.ok(hands[j].distanceTo(start[j]) > 0.39)
    assert.ok(hands[6].distanceTo(hands[12]) < start[6].distanceTo(start[12]) * 0.56)
    r.sk.dispose()
  }
})
test('Six fitted dresses keep fabric coordinates intact when stepping, sitting, turning and returning', () => {
  const bank = new Assets()
  for (const [i, p] of dressBook.entries()) {
    const l = snapshot([4, 8, 52, 1, 13, 24][i]).look
    l.wear = resolve(recut(insert(blank(), instance('heels')), p.cut, i)).wear
    for (const k of needs(l))
      if (!bank.data.has(k))
        bank.data.set(k, decode(new Uint8Array(read('public/assets/' + k + '.glb')).buffer))
    for (const k of maps(l)) if (!bank.images.has(k)) bank.images.set(k, new T.Texture())
    const c = new Character(bank, l)
    const g = c.meshes.get(p.cut)!.geometry
    const coords = g.attributes.cutPosition.array.slice()
    const adjusted = structuredClone(l)
    const detail = adjusted.wear.colors[p.cut].atelier!
    detail.tile = '1'.repeat(64)
    detail.motif = 'My stitches'
    assert.ok(c.recolor(adjusted))
    const material = c.meshes.get(p.cut)!.material as T.MeshPhysicalMaterial
    assert.deepEqual(material.userData.stitches.stitchRows.value, Array(8).fill(255))
    assert.ok(c.recolor(l))
    assert.equal(g.attributes.selvedge.count, g.attributes.position.count)
    for (const [pose, t] of [
      ['Relaxed', 14.57],
      ['Relaxed', 19.82],
      ['Table edge', 1.4],
      ['Relaxed', 8.9],
      ['Walk', 1.42],
      ['Relaxed', 0],
    ] as const) {
      c.animate({ ...stage0(), pose }, t, false)
      assert.ok(g.attributes.position.array.every(Number.isFinite))
      assert.ok(g.attributes.normal.array.every(Number.isFinite))
      assert.ok(coords.every((v, j) => v === g.attributes.cutPosition.array[j]))
    }
    c.free()
  }
  bank.free()
})

test('Retired private records are skipped without overwriting the private vault', () => {
  const old = initial()
  old.frame.look.id = 115
  old.person = { uid: 'keep', persist: true, revision: 1 }
  const active = initial()
  active.frame = snapshot(57)
  const data = new Map([
    ['maison.session.v2', JSON.stringify(active)],
    ['maison.last.v2', 'keep'],
    ['maison.private.v2.keep', JSON.stringify(old)],
  ])
  const d = getSession({ getItem: (k) => data.get(k) ?? null })
  assert.equal(d.frame.look.id, 57)
  assert.equal(d.person, null)
  assert.equal(data.get('maison.private.v2.keep'), JSON.stringify(old))
})
test('All six release examples import back as independent outfits on active profiles', () => {
  const files = readdirSync('examples/Maison-22')
  assert.equal(files.length, 6)
  files.forEach((name, index) => {
    const raw = read('examples/Maison-22/' + name, 'utf8')
    const o = parse(raw)
    assert.ok(o.outfit)
    assert.equal(o.title, dressBook[index].name)
    assert.equal(o.frame.look.wear.dress, dressBook[index].cut)
  })
})
