import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read, readdirSync } from 'node:fs'
import * as T from 'three'
import { snapshot, models, latestModels, wear, stage0, active } from '../src/catalog'
import { initial, getSession, encode, validate, parse } from '../src/session'
import { Assets, needs, decode, maps } from '../src/assets'
import { Character } from '../src/character'
import { applyEdit } from '../src/edits'
import { scenes, setting } from '../src/setting'
import { tokyo, applyTokyo, tokyoOrder } from '../src/tokyo'
import { island, islandIds, localGroup, displayedLook, applyLook } from '../src/island'
import { designOf, resolve, decodeDesign } from '../src/assembly'
import { faceFor, atlasFor } from '../src/portrait'

test('One listed Sri Lankan school uniform and twelve individually editable Tokyo sets', () => {
  assert.deepEqual(localGroup(0), [0])
  assert.deepEqual(
    islandIds.filter((i) => island[i][1] === 'college'),
    [0],
  )
  assert.equal(localGroup(1).length, 4)
  assert.equal(localGroup(2).length, 4)
  assert.equal(islandIds.length, 21)
  const f = snapshot(94)
  for (const id of [0, 1, 2, 3]) {
    applyLook(f.look, id)
    assert.equal(displayedLook(f.look), 0)
    assert.deepEqual(parse(encode(f, 'Saved uniform')).frame.look.wear, f.look.wear)
  }
  assert.equal(new Set(tokyoOrder).size, 12)
  assert.equal(new Set(tokyo.map((s) => s.name)).size, 12)
  for (const i of tokyoOrder) {
    applyTokyo(f.look.wear, i)
    const w = f.look.wear
    assert.ok(!w.dress && w.tie !== 'None' && w.socks && w.shoes)
    w.colors.skirt.lengthCm = 64
    w.colors.skirt.color = '#357869'
    const design = decodeDesign(JSON.parse(JSON.stringify(designOf(w))))
    const a = resolve(design)
    assert.deepEqual(a.missing, [])
    assert.equal(a.wear.colors.skirt.color, '#357869')
    assert.equal(a.wear.colors.skirt.lengthCm, 64)
    assert.deepEqual(active(a.wear), active(w))
    validate(f)
  }
})

test('New adult profiles retain their own atlas cells and customisations without reusing private records', () => {
  assert.equal(models.length, 96)
  assert.equal(latestModels.length, 6)
  for (const { i, m } of latestModels) {
    const f = snapshot(i),
      d = initial()
    assert.ok(m.age >= 23 && m.age < 40)
    assert.equal(atlasFor(i), 'sereni')
    assert.ok(faceFor(i).chin > 400)
    d.frame = f
    d.profiles[i] = f.look
    d.frame.look.name = m.name + ' studio'
    const load = () => getSession({ getItem: (k) => (k === 'maison.session.v2' ? JSON.stringify(d) : null) })
    assert.equal(load().frame.look.name, m.name + ' studio')
    d.frame.look.shape.junior = 1
    assert.notEqual(load().frame.look.id, i)
    assert.throws(() => validate(d.frame))
  }
  const files = readdirSync('examples/Maison-23')
  assert.equal(files.length, 7)
  for (const file of files) {
    const result = parse(read('examples/Maison-23/' + file, 'utf8'))
    validate(result.frame)
    assert.ok(result.frame.look.id >= 90 && result.frame.look.id < 96)
  }
})

function figure(bank: Assets, id: number, shoe: string, index = -1) {
  const l = snapshot(id).look
  if (index < 0) applyEdit(l.wear, 16)
  else applyTokyo(l.wear, index)
  wear(l.wear, shoe)
  if (id === 92) Object.assign(l.shape, { arm: 33, build: 30, hips: 22, footWidth: 36, forearm: -15 })
  for (const k of needs(l))
    if (!bank.data.has(k))
      bank.data.set(k, decode(new Uint8Array(read('public/assets/' + k + '.glb')).buffer))
  for (const k of maps(l)) if (!bank.images.has(k)) bank.images.set(k, new T.Texture())
  return new Character(bank, l)
}

function bodySamples(mesh: T.SkinnedMesh, idx: number) {
  const { skinIndex: k, skinWeight: w, position: p } = mesh.geometry.attributes
  const ids = []
  for (let n = 0; n < p.count; n++) {
    for (let d = n * 4; d < n * 4 + 4; d++)
      if (k.array[d] === idx && w.array[d] > 0.54) {
        ids.push(n)
        break
      }
  }
  assert.ok(ids.length > 16, 'Support patch missing on ' + idx)
  return ids
}
test('Mat stretch, floor and table contacts survive mirror, idle motion, outfit and shoe changes', () => {
  const bank = new Assets(),
    v = new T.Vector3()
  for (const [id, shoe, index] of [
    [66, 'heels', -1],
    [92, 'loafers', 8],
    [95, 'trainers', -1],
    [90, 'bare', -1],
    [93, 'sandals', -1],
  ] as const) {
    const c = figure(bank, id, shoe, index)
    const r = c.rig,
      b = r.bones,
      j = r.joints,
      skin = c.meshes.get('form')!
    const foot = c.meshes.get(shoe) ?? skin
    const hands = [6, 12].map((n) => bodySamples(skin, n)),
      feet = [9, 15].map((n) => bodySamples(foot, n))
    const at = (i: number) => r.root.worldToLocal(b[i].getWorldPosition(new T.Vector3()))
    const low = (m: T.SkinnedMesh, patch: number[]) => {
      let y = Infinity
      for (let i = 0; i < patch.length; i += 3) y = Math.min(y, m.getVertexPosition(patch[i], v).y)
      return y
    }
    for (const pose of id === 66
      ? scenes
      : ['Mat stretch', 'Knees up', 'Table edge', 'Floor rest', 'Long sit'])
      for (const mirror of [false, true]) {
        const s = setting(pose)!
        c.animate(
          { ...stage0(), pose, mirror, armSpace: mirror ? 36 : -22, stance: mirror ? -62 : 24 },
          mirror ? 2.7 : 0,
          !mirror,
        )
        const ground = s.seat - r.root.position.y / r.scale
        const label = [pose, mirror, id, shoe].join(' ')
        assert.ok(at(9).x - at(15).x > 0.78, label + ' ankle spacing')
        for (const side of [0, 1]) {
          const arm = 4 + 6 * side,
            hand = arm + 2,
            leg = arm + 3,
            ankle = leg + 2
          for (const i of [arm, arm + 1, leg, leg + 1]) {
            assert.ok(
              Math.abs(at(i).distanceTo(at(i + 1)) - j[i].distanceTo(j[i + 1])) < 0.00001,
              label + ' changed limb length ' + i,
            )
          }
          const flip = (side ? -1 : 1) * (mirror ? -1 : 1)
          const lap = ([0, 7].includes(s.id) && flip < 0) || (s.id === 1 && flip > 0)
          if (lap) {
            const wrist = at(hand)
            const tip = r.root.worldToLocal(b[hand].localToWorld(v.set(side ? -0.14 : 0.14, -0.93, 1.05)))
            assert.ok(
              Math.abs(tip.x) < Math.abs(wrist.x) && tip.z > wrist.z,
              label + ' free hand turned away from thigh',
            )
            assert.ok(wrist.y - ground > 1.42 && wrist.y - ground < 2.79, label + ' free wrist off lap')
          } else {
            const y = low(skin, hands[side]) - ground
            assert.ok(y > -0.028 && y < 0.091, label + ' hand clearance ' + y)
            const tip = r.root.worldToLocal(b[hand].localToWorld(v.set(side ? -0.14 : 0.14, -0.93, 1.05)))
            assert.ok(tip.y < at(hand).y + 0.078, label + ' fingers point into air')
            assert.ok(Math.abs(tip.x) < 4.11, label + ' hand off edge')
          }
          if (!s.edge) {
            let y = low(foot, feet[side])
            for (const child of b[ankle].children)
              if (child instanceof T.Mesh && child.userData.owner === shoe) {
                const p = child.geometry.attributes.position
                const mat = r.root.matrixWorld.clone().invert().multiply(child.matrixWorld)
                for (let n = 0; n < p.count; n++)
                  y = Math.min(y, v.fromBufferAttribute(p, n).applyMatrix4(mat).y)
              }
            const gap = y - ground
            assert.ok(gap > -0.03 && gap < 0.092, label + ' sole clearance ' + gap)
          }
        }
      }
    c.animate(stage0(), 0, true)
    for (const arm of [4, 10])
      assert.ok(b[arm].position.distanceTo(j[arm].clone().sub(j[r.geo.parents[arm]])) < 0.00001)
    c.free()
  }
  bank.free()
})
