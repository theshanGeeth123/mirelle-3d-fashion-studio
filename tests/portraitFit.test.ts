import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { fresh, stage0, camera0 } from '../src/catalog'
import { Assets, needs, decode, maps } from '../src/assets'
import { Character } from '../src/character'
import { applyEdit } from '../src/edits'
import { checkGuides, eyeAngle, matchRegions, moveGuides, allZones } from '../src/portraitFit'
import { scenes, setting, place } from '../src/setting'
import { composeSet } from '../src/setCamera'
const portrait: [number, number][] = [
  [88, 113],
  [123, 116],
  [177, 116],
  [212, 113],
  [105, 86],
  [195, 86],
  [133, 178],
  [167, 178],
  [150, 184],
  [116, 215],
  [184, 215],
  [150, 202],
  [150, 227],
  [68, 218],
  [232, 218],
  [150, 274],
  [49, 151],
  [251, 151],
]
const crop = { x: 0, y: 0, angle: 0, zoom: 1, flip: false }

test('Moving, levelling and reflecting a portrait keeps its feature correspondence', () => {
  const transform = { x: -3, y: 10, angle: 12, zoom: 0.9, flip: true }
  const moved = moveGuides(portrait, crop, transform)
  assert.ok(Math.abs(eyeAngle(moved) - 12) < 0.00001)
  const flat = checkGuides(moved)
  assert.ok(Math.abs(eyeAngle(flat)) < 0.00001)
  moveGuides(moved, transform, crop).forEach(([x, y], i) => {
    assert.ok(Math.hypot(x - portrait[i][0], y - portrait[i][1]) < 0.00001)
  })
  const bad = structuredClone(portrait)
  bad[15][1] = 108
  assert.throws(() => checkGuides(bad), /chin/)
  assert.throws(
    () =>
      checkGuides(portrait, [
        [5, 4],
        [6, 2],
        [5, 6],
        [6, 7],
        [8, 120],
        [3, 10],
      ]),
    /side photo/,
  )
})
test('Partial fits affect only selected zones, are bounded and restore the starting values at zero', () => {
  const shape = fresh(66).shape,
    raw = { jaw: 84, eyes: 90, faceWidth: -100, chin: 78, fullness: 93, noseWidth: 88 }
  const fit = matchRegions(portrait, raw, shape, ['Eyes'], 89)
  assert.ok('eyes' in fit && !('jaw' in fit || 'noseWidth' in fit || 'fullness' in fit))
  const plain = matchRegions(portrait, raw, shape, allZones, 0)
  assert.ok(Object.keys(plain).length >= 10)
  for (const k of Object.keys(plain)) assert.equal(plain[k], shape[k])
  const full = matchRegions(portrait, raw, shape, allZones, 100)
  for (const val of Object.values(full)) assert.ok(Number.isFinite(val) && Math.abs(val) <= 72)
  assert.deepEqual(full, matchRegions(portrait, raw, shape, allZones, 140))
})
test('Both directions of all sixteen new scenes fit wide and narrow cameras, then restore the original dress', () => {
  const l = fresh(66)
  applyEdit(l.wear, 16)
  const a = new Assets()
  for (const n of needs(l))
    a.data.set(n, decode(new Uint8Array(readFileSync('public/assets/' + n + '.glb')).buffer))
  for (const n of maps(l)) a.images.set(n, new T.Texture())
  const m = new Character(a, l)
  const stage = stage0()
  m.animate(stage, 0.1, true)
  const geo = m.meshes.get('sheath')!.geometry
  const tracks = ['skinIndex', 'skinWeight', 'position'].map((n) => geo.attributes[n])
  const base = tracks.map((a) => a.array.slice())
  assert.equal(new Set(scenes).size, 16)
  for (const placeName of ['Floor', 'Table'])
    assert.equal(scenes.filter((n) => place(n) === placeName).length, 8)
  for (const pose of scenes)
    for (const mirror of [true, false]) {
      const s = { ...stage, pose, mirror }
      m.animate(s, 0.42, true)
      const c = setting(pose)!
      for (const array of tracks) assert.ok(array.array.every(Number.isFinite))
      for (const aspect of [1.58, 0.79]) {
        const cam = new T.PerspectiveCamera(25, aspect, 0.01, 500)
        composeSet(cam, m, camera0(), c, s)
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        for (const k of [0, 3, 5, 6, 8, 9, 11, 12, 14, 15]) {
          const v = m.rig.bones[k].getWorldPosition(new T.Vector3()).project(cam)
          assert.ok(Math.max(Math.abs(v.x), Math.abs(v.y)) <= 1.01, pose + ' joint ' + k + ' outside view')
        }
      }
    }
  m.animate(stage, 0.1, true)
  for (let i = 0; i < tracks.length; i++)
    assert.ok(
      tracks[i].array.every((a, j) => Math.abs(a - base[i][j]) < 0.00001),
      'restore ' + i,
    )
  const complete = geo.index!.count
  for (const handling of [true, false]) {
    m.interactiveLOD(true, handling)
    m.animate({ ...stage, pose: 'Floor rest' }, 0, true)
    assert.equal(geo.index!.count, complete)
    m.interactiveLOD(false)
    m.animate({ ...stage, pose: 'Knees up' }, 0, true)
    assert.equal(geo.index!.count, complete)
    assert.ok(geo.attributes.normal.array.every(Number.isFinite))
  }
  m.free()
  a.free()
})

import {
  targetPoints,
  adjustPoints,
  handles,
  mirror68,
  project,
  finishTile,
  mapping,
  type Point as XY,
} from '../src/photoProjection'
import { evenLight } from '../src/complexion'

test('All 96 UV targets retain the left and right eye and inner lip winding', () => {
  assert.equal(mirror68.length, 68)
  mirror68.forEach((j, i) => assert.equal(mirror68[j], i))
  handles.forEach((k, i) => assert.ok(handles.includes(mirror68[k]), String(i)))
  for (let id = 0; id < models.length; id++) {
    const f = targetPoints(id)
    assert.equal(f.length, 68)
    assert.ok(f.every((p) => p.every(Number.isFinite)))
    assert.ok(f[36][0] < f[39][0] && f[39][0] < f[42][0] && f[42][0] < f[45][0])
    assert.ok(f[62][1] < f[66][1])
    const p = handles.map((j) => f[j].map((t) => t / 2) as XY)
    const r = adjustPoints(
      p,
      f.map(([x, y]) => [x / 2, y / 2]),
    )!
    assert.deepEqual(
      handles.map((i) => r[i]),
      p,
    )
    assert.equal(adjustPoints(p), undefined)
  }
})
test('The inverse projection follows manual edits, rotation, scale and shift', () => {
  const f = targetPoints(71)
  const warp = (x: number, y: number): XY => [x * 0.36 - y * 0.11 + 88, y * 0.36 + x * 0.11 + 24]
  const p = f.map(([x, y]) => warp(x, y))
  const at = mapping(f, p)
  for (let i = 0; i < 10; i++) {
    const t = [64 + i * 21, 154 + i * 27] as const
    const dest = warp(...t)
    at(...t).forEach((v, j) => assert.ok(Math.abs(v - dest[j]) < 1e-6))
  }
  const edits = handles.map((i) => p[i])
  edits[9] = [edits[9][0] + 5, edits[9][1] + 4]
  const q = adjustPoints(edits, p)!
  assert.deepEqual(q[48], edits[9])
  assert.deepEqual(q[54], edits[10])
  assert.notDeepEqual(p[49], q[49])
})

test('The face crop excludes its surroundings and honours individual feature selection', () => {
  const d = new Uint8ClampedArray(600 * 600 * 4)
  for (let i = 0; i < 600 * 600; i++) d.set([194, 133, 96, 255], 4 * i)
  const coords = targetPoints(66).map(([x, y]) => [30 + x * 0.45, 26 + y * 0.45] as XY)
  for (const dense of [coords, undefined]) {
    const pixels = project(
      d,
      handles.map((i) => coords[i]),
      66,
      dense,
    )
    const nose = targetPoints(66)[30]
    const mouth = targetPoints(66)[62]
    const alpha = ([x, y]: XY) => pixels[4 * (Math.round(x) + 512 * Math.round(y)) + 3]
    const tone = finishTile(pixels, 66, ['Nose'], 85)
    assert.ok([tone.tone, tone.undertone].every(Number.isFinite))
    assert.equal(alpha([0, 0]), 0)
    assert.equal(alpha(mouth), 0)
    assert.ok(alpha(nose) > 177)
    assert.ok(alpha(nose) <= 217)
  }
})
test('Portrait fill lifts a central shadow without flattening high-frequency features', () => {
  const data = new Uint8ClampedArray(512 * 512 * 4)
  for (let i = 0; i < 512 * 512; i++) {
    const b = Math.abs((i % 512) - 255) < 54 ? 0.71 : 1
    data.set([160 * b, 106 * b, 81 * b, 255], i * 4)
  }
  const q = 4 * (256 + 512 * 251)
  data[q + 4] = 26
  data[q + 5] = 14
  data[q + 6] = 11
  const dark = data[q + 1]
  evenLight(data, 79)
  assert.ok(data[q + 1] > dark + 6)
  assert.ok(data[q + 5] < 30)
  assert.ok(Math.abs(data[q + 1] - 106) < Math.abs(dark - 106))
})

test('The emerald gown contacts the table, drapes below it and keeps the skeleton and lower legs intact', () => {
  const look = fresh(68)
  assert.equal(look.wear.dress, 'gown')
  const a = new Assets()
  for (const n of needs(look))
    a.data.set(n, decode(new Uint8Array(readFileSync('public/assets/' + n + '.glb')).buffer))
  for (const n of maps(look)) a.images.set(n, new T.Texture())
  const model = new Character(a, look)
  const gown = model.meshes.get('gown')!,
    form = model.meshes.get('form')!,
    p = new T.Vector3()
  const original = a.data.get('gown')!.weights.slice()
  const saved = gown.geometry.attributes.skinWeight.array.slice()
  const neutral = model.locks!.rest
  const hair = model.locks!.p
  const calf = [new Set<number>(), new Set<number>()]
  const rest = form.geometry.attributes.rest
  for (const i of new Set(form.geometry.index!.array)) {
    const y = rest.getY(i)
    if (y > -7.05 && y < -5.82) calf[+(rest.getX(i) > 0)].add(Math.round(-y * 4))
  }
  for (const bins of calf) assert.ok(bins.size >= 4)
  for (const mirror of [true, false]) {
    for (const pose of ['Leg extension', 'Table edge', 'Knees up', 'Floor lean', 'Floor rest']) {
      model.animate({ ...stage0(), pose, mirror }, 0.2, true)
      const rig = model.rig,
        c = setting(pose)!,
        seat = c.seat - rig.root.position.y / rig.scale
      let touching = 0,
        drop = 0
      for (const i of new Set(gown.geometry.index!.array)) {
        gown.getVertexPosition(i, p)
        if (Math.abs(p.y - seat) < 0.055 && Math.abs(p.x) < 1.6 && (!c.edge || p.z < 2.7)) touching++
        if (p.z > 2.79 && p.y < seat - 1.39) drop++
      }
      assert.ok(touching > 9, pose + ' lacks support ' + touching)
      if (c.edge) assert.ok(drop > 24, pose + ' hem above tabletop')
      assert.ok(hair.array.every(Number.isFinite))
      let swing = 0
      for (let j = 0; j < neutral.length; j += 3) {
        const delta =
          Math.abs(hair.array[j] - neutral[j]) +
          Math.abs(hair.array[j + 1] - neutral[j + 1]) +
          Math.abs(hair.array[j + 2] - neutral[j + 2])
        if (neutral[j + 1] > 6.32) assert.equal(delta, 0)
        swing = Math.max(swing, delta)
      }
      if (pose === 'Floor lean') assert.ok(swing > 0.04)
    }
  }
  model.animate({ ...stage0(), pose: 'Relaxed' }, 0, true)
  assert.deepEqual(a.data.get('gown')!.weights, original)
  assert.deepEqual(gown.geometry.attributes.skinWeight.array, saved)
  model.free()
  a.free()
})
import { models, snapshot, modelAge } from '../src/catalog'
import { registerSkin } from '../src/registration'
import { samples } from '../src/cheekColors'
import { previewQuality } from '../src/previewQuality'
import { applyLook } from '../src/island'
import { parse, encode } from '../src/session'

test('All 96 neutral portrait probes converge on their own treated body colour, including both extremes', () => {
  const references: Record<string, number[]> = {
    gold: [217, 159, 134],
    honey: [232, 184, 154],
    sienna: [105, 60, 41],
    ivory: [227, 186, 160],
    rose: [231, 180, 154],
  }
  assert.equal(samples.length, models.length)
  assert.ok(models.some((m) => m.skin === 'sienna'))
  for (const [id, m] of models.entries()) {
    const rgb = references[m.skin]
    const ref = new T.Color().setRGB(
      ...(rgb.map((x) => x / 255) as [number, number, number]),
      T.SRGBColorSpace,
    )
    const entry = new T.Color().setRGB(
      ...(samples[id].map((x) => x / 255) as [number, number, number]),
      T.SRGBColorSpace,
    )
    for (const factor of [0.61, 1, 1.45]) {
      const skin = new T.Color(factor, factor * 0.96, factor * 0.925)
      const { linear, display } = registerSkin(id, skin)
      const target = ref.clone().multiply(skin)
      const mapped = entry
        .clone()
        .multiply(linear)
        .multiply(new T.Color(0.928, 0.946, 0.931))
      const low = target.clone().convertLinearToSRGB().toArray()
      for (let d = 0; d < 3; d++) {
        assert.ok(Number.isFinite(display[d]) && display[d] > 0)
        assert.ok(Math.abs((samples[id][d] * display[d]) / 255 - low[d]) < 1e-5)
        assert.ok(Math.abs(mapped.toArray()[d] - target.toArray()[d]) < 1e-5)
      }
    }
  }
})

test('Settled Auto view releases drag reductions and budgets physical pixels at large sizes', () => {
  const p = {
    quality: 'Auto',
    width: 1310,
    height: 826,
    screen: 1,
    zoom: 0.64,
    software: false,
    moving: false,
    clip: false,
    slow: true,
    paused: false,
    ratio: 0.52,
  }
  const idle = previewQuality(p),
    drag = previewQuality({ ...p, moving: true })
  assert.ok(idle.dpr >= 1.2 && !idle.motion && drag.motion && idle.dpr > drag.dpr)
  assert.ok(!previewQuality({ ...p, clip: true, paused: true }).motion)
  assert.ok(!previewQuality({ ...p, moving: true, zoom: 3.8 }).motion)
  const detail = previewQuality({ ...p, quality: 'Detail', moving: true })
  const ultra = previewQuality({ ...p, quality: 'Ultra', clip: true })
  assert.ok(detail.dpr > idle.dpr && ultra.dpr > detail.dpr && !ultra.motion && !detail.motion)
  for (const quality of ['Auto', 'Detail', 'Ultra', 'Motion'])
    for (const software of [true, false]) {
      const res = previewQuality({ ...p, quality, software, screen: 3, width: 3840, height: 2160 })
      assert.ok(res.dpr > 0 && 3840 * 2160 * res.dpr ** 2 <= (software ? 2900001 : 6400001))
    }
})

test('Six original Malini portraits retain IDs, their own face geometry, clothing and preview quality in JSON', () => {
  const identities = new Set<string>()
  for (let id = 84; id < 90; id++) {
    const f = snapshot(id)
    assert.equal(modelAge(f.look), models[id].age)
    assert.ok(modelAge(f.look) >= 23)
    f.stage.quality = 'Ultra'
    const copy = parse(encode(f, 'Studio test')).frame
    assert.equal(copy.look.id, id)
    assert.equal(copy.stage.quality, 'Ultra')
    assert.deepEqual(copy.look.wear, f.look.wear)
    identities.add(
      JSON.stringify([
        copy.look.shape.chin,
        copy.look.shape.faceLength,
        copy.look.shape.jaw,
        copy.look.shape.cheekVolume,
      ]),
    )
  }
  assert.equal(identities.size, 6)
})

test('The pattern stays in cloth space when gravity, flex, walking and mirrored seated poses deform the panel', () => {
  const a = new Assets()
  for (const pleats of [false, true]) {
    let prev: Float32Array | undefined
    for (const fabric of ['Wool', 'Satin']) {
      const l = fresh(1)
      if (pleats) applyLook(l, 0)
      const cut = l.wear.colors[l.wear.dress]
      Object.assign(cut, { fabric, ...(pleats ? { custom: true, lengthCm: 52, shape: 2 } : {}) })
      for (const n of needs(l))
        if (!a.data.has(n))
          a.data.set(n, decode(new Uint8Array(readFileSync('public/assets/' + n + '.glb')).buffer))
      for (const n of maps(l)) a.images.set(n, new T.Texture())
      const m = new Character(a, l)
      const s = stage0()
      m.animate(s, 0.1, true)
      const g = pleats ? m.drapes.reduce((a, b) => (a.p.count > b.p.count ? a : b)).g : m.skirt!.g
      const at = g.attributes
      const saved = ['position', 'skinIndex', 'skinWeight', 'normal', 'cutPosition'].map((k) =>
        at[k].array.slice(),
      )
      const start = saved[0]
      const max = (a: ArrayLike<number>, b: ArrayLike<number>) => {
        let d = 0
        assert.equal(a.length, b.length)
        for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]))
        return d
      }
      for (const pose of ['Table edge', 'Knees up', 'Floor lean', 'Walk', 'Table edge']) {
        m.animate({ ...s, pose, mirror: pose === 'Knees up' }, 0.43, true)
        assert.equal(max(at.cutPosition.array, saved[4]), 0)
        assert.ok(max(at.position.array, start) > 0.02)
        assert.ok(max(at.normal.array, saved[3]) > 0.01)
        assert.ok(at.normal.array.every(Number.isFinite))
      }
      if (prev) assert.ok(max(at.position.array, prev) > 0.03)
      prev = new Float32Array(at.position.array)
      m.animate(s, 0.1, true)
      for (const [i, k] of ['position', 'skinIndex', 'skinWeight', 'normal', 'cutPosition'].entries())
        assert.ok(max(at[k].array, saved[i]) < 1e-5, k + ' did not restore')
      m.free()
    }
  }
  a.free()
})
