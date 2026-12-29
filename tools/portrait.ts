import { resolve, blank, insert, instance } from '../src/assembly'
import { recut, dressBook } from '../src/dress'
import { stage0 } from '../src/catalog'
import { figures, chooseFigure } from '../src/figure'
import { tokyo, applyTokyo } from '../src/tokyo'
import { clips } from '../src/actions'
import { edits, applyEdit } from '../src/edits'
import { applyCollection } from '../src/collections'
import { focusView, runway, applyRunway } from '../src/couture'
import { islandIds, applyLook } from '../src/island'
import { Studio } from '../src/renderer'
import { snapshot, wear, poses, items, hairs, models, type Look } from '../src/catalog'
const canvas = document.createElement('canvas'),
  studio = new Studio(canvas)
studio.resize(400, 440)
let lastFit = ''
const ids = [
  ...dressBook.map((_, i) => 'design' + i),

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
function choose(l: Look, i: string) {
  const it = items.find((t) => t.id === i)
  if (it) {
    if (it.slot === 'Shoes') wear(l.wear, 'day')
    if (it.slot === 'Stockings' || it.slot === 'Socks') wear(l.wear, 'fitting')
    wear(l.wear, i)
  } else if (i in hairs) l.hair = i
}
async function capture(
  i: string,
  angle?: number,
  pose?: string,
  values?: Record<string, number>,
  style?: Record<string, string>,
) {
  if (/^design[0-5]$/.test(i))
    i = [
      'dress-0-4-280-14',
      'dress-1-8-283-6',
      'dress-2-52-933-2',
      'dress-3-1-150-12',
      'dress-4-13-200-9',
      'dress-5-24-2160-21',
    ][+i.slice(-1)]
  // One continuous take of the live character. The material and the rig
  // are the same as in Studio. Never use image interpolation for motion.
  const film = /^take-(\d+)$/.exec(i)
  if (film) {
    const frame = Number(film[1]),
      t = frame / 18
    if (lastFit !== 'take') {
      const look = snapshot(66).look
      look.wear = resolve(recut(insert(blank(), instance('heels')), 'gown', 0)).wear
      await studio.dress([look])
      studio.key.shadow.mapSize.set(768, 768)
      studio.resize(418, 696)
      lastFit = 'take'
    }
    const moment = 11.1 + t
    const s = {
      ...stage0(),
      light: 'Atelier',
      bg: '#e5e2dc',
      quality: 'Detail',
      expressionTime: moment,
      pose: 'Relaxed',
    }
    return studio
      .pixels(
        { angle: -0.3 + (0.64 * t) / 8.45, x: 0, tilt: -0.007, y: 0.002, zoom: 1.007 },
        s,
        418,
        696,
        false,
        moment,
      )
      .toDataURL('image/webp', 0.967)
  }
  const sample = /^dress-(\d+)-(\d+)-(\d+)-(-?\d+)(?:-(\w+))?$/.exec(i)
  if (sample) {
    const index = Number(sample[1]),
      id = Number(sample[2]),
      t = Number(sample[3]) / 100,
      yaw = Number(sample[4]) / 100
    const l = snapshot(id).look
    l.wear = resolve(recut(insert(blank(), instance('heels')), dressBook[index].cut, index)).wear
    const key = 'd' + index + '-' + id
    if (key !== lastFit) {
      await studio.dress([l])
      lastFit = key
    }
    const stage = {
      ...stage0(),
      quality: 'Ultra',
      expressionTime: t,
      bg: '#e5e2dc',
      pose: sample[5] === 'Seat' ? 'Table edge' : 'Relaxed',
    }
    const close = sample[5] === 'Close'
    return studio
      .pixels(
        { angle: yaw, x: 0, tilt: -0.007, y: close ? 0.045 : 0.002, zoom: close ? 1.52 : 1.015 },
        stage,
        600,
        984,
        false,
        t,
      )
      .toDataURL('image/webp', 0.98)
  }
  // live-profile-outfit-mode-time-angle. Time is in centiseconds.
  const proof = /^live-(\d+)-(\d+)-([A-Za-z]+)-(\d+)-(-?\d+)$/.exec(i)
  if (proof) {
    const id = Number(proof[1]),
      set = Number(proof[2]),
      mode = proof[3],
      t = Number(proof[4]) / 100,
      azimuth = Number(proof[5]) * 0.01
    const key = id + '/' + set
    if (key !== lastFit || !studio.people.length) {
      const l = snapshot(id).look
      applyEdit(l.wear, set)
      await studio.dress([l])
      lastFit = key
    }
    const expressionTime = t
    const behavior = ['Smile', 'Laugh'].includes(mode) ? mode : 'Natural'
    const s = {
      ...stage0(),
      behavior,
      expressionTime,
      armSpace: 0,
      bodyMotion:
        (
          {
            Step: 'Small step',
            Hands: 'Hands together',
            Shift: 'Weight shift',
            Turn: 'Soft turn',
          } as Record<string, string>
        )[mode] || 'Auto',
    }
    if (mode === 'Seat') s.pose = 'Table edge'
    const close = mode === 'Portrait' || mode === 'Head'
    const pixels = studio.pixels(
      { angle: azimuth, x: 0, tilt: -0.007, y: close ? 0.359 : 0.006, zoom: close ? 3.37 : 1.006 },
      s,
      close ? 564 : 396,
      close ? 622 : 666,
      false,
      t,
    )
    return pixels.toDataURL('image/webp', 0.955)
  }
  lastFit = ''
  const expression = /^mood-(\d+)-(Smile|Laugh|Rest)$/.exec(i)
  if (expression) {
    const id = Number(expression[1])
    const behavior = expression[2] === 'Rest' ? 'Off' : expression[2]
    const l = snapshot(id).look
    applyEdit(l.wear, 16)
    await studio.dress([l])
    const s = { ...stage0(), behavior, expressionTime: 1.38 }
    return studio
      .pixels({ angle: -0.12, x: 0, tilt: -0.02, y: 0.401, zoom: 4.28 }, s, 534, 564, false, 0)
      .toDataURL('image/webp', 0.96)
  }
  if (/^figure[0-9]+$/.test(i)) {
    const f = snapshot(30)
    chooseFigure(f.look.shape, Number(i.slice(6)), f.look.shape)
    f.look.hair = 'bun'
    applyEdit(f.look.wear, 16)
    f.look.wear.gear = []
    f.stage.light = 'Atelier'
    f.stage.bg = '#e5e1da'
    f.stage.pose = 'Relaxed'
    await studio.dress([f.look])
    return studio
      .pixels({ ...f.camera, angle: -0.26, y: 0.157, zoom: 1.4 }, f.stage, 224, 254, false, 0)
      .toDataURL('image/webp', 0.94)
  }
  const seatKey = i.match(/^seat-(\d+)-(\d)-(-?\d+)(?:-(\d+)-(\d+))?$/)
  if (seatKey) {
    const f = snapshot(Number(seatKey[4] ?? 66))
    if (seatKey[5] !== undefined) applyTokyo(f.look.wear, Number(seatKey[5]))
    else {
      applyEdit(f.look.wear, 16)
      f.look.shape.placement = 50
      wear(f.look.wear, 'heels')
    }
    f.stage.pose = poses[43 + Number(seatKey[1])]
    f.stage.mirror = seatKey[2] === '1'
    f.stage.bg = '#e4e3db'
    f.stage.light = 'Pearl'
    await studio.dress([f.look])
    return studio
      .pixels({ ...f.camera, angle: Number(seatKey[3]) / 100, zoom: 1.02 }, f.stage, 820, 620, false, 0)
      .toDataURL('image/webp', 0.969)
  }
  if (/^pose\d+$/.test(i)) {
    const setPose = Number(i.slice(4)) >= 43
    const f = snapshot(setPose ? 66 : Number(i.slice(4)) >= 33 ? 30 : 2)
    if (Number(i.slice(4)) >= 33) {
      applyEdit(f.look.wear, 16)
      f.look.shape.placement = 50
    }
    if (setPose) {
      f.look.wear.islandStyle = -1
      f.look.wear.layer = ''
      wear(f.look.wear, 'tee')
      wear(f.look.wear, 'pants')
      wear(f.look.wear, 'trainers')
      f.look.wear.colors.tee.color = '#8c4257'
      f.look.wear.colors.pants.color = '#313944'
      f.look.hair = 'bun'
    }
    f.stage.pose = poses[Number(i.slice(4))]
    f.stage.light = 'Pearl'
    f.stage.bg = '#e3e2db'
    f.look.wear.gear = f.stage.pose === 'Bag carry' ? ['Bag'] : []
    await studio.dress([f.look])
    return studio
      .pixels(
        { ...f.camera, angle: -0.06, zoom: 0.97 },
        f.stage,
        setPose ? 344 : 156,
        setPose ? 330 : 228,
        false,
        f.stage.pose === 'Runway pivot' ? 1.05 : (clips[f.stage.pose]?.preview ?? 0.44),
      )
      .toDataURL('image/webp', 0.9)
  }
  if (i.startsWith('tokyo')) {
    const k = Number(i.slice(5))
    const f = snapshot([31, 30, 36, 38, 35, 32, 90, 91, 92, 93, 94, 95][k])
    applyTokyo(f.look.wear, k)
    f.stage.pose = 'Relaxed'
    f.stage.light = 'Pearl'
    f.stage.bg = '#e8e3de'
    await studio.dress([f.look])
    return studio
      .pixels({ ...f.camera, angle: -0.085, zoom: 1.015 }, f.stage, 375, 655, false, 0)
      .toDataURL('image/webp', 0.95)
  }
  if (/^academy/.test(i)) {
    const f = snapshot(0)
    applyCollection(f.look.wear, Number(i.slice(7)))
    f.stage.pose = 'Fitting'
    f.stage.light = 'Pearl'
    f.stage.bg = '#e5ded5'
    await studio.dress([f.look])
    return studio
      .pixels({ ...f.camera, angle: -0.07 }, f.stage, 300, 536, false, 0)
      .toDataURL('image/webp', 0.92)
  }
  if (/^edit[0-9]+$/.test(i)) {
    const k = Number(i.slice(4))
    const f = snapshot([31, 33, 30, 32, 39, 37, 40, 30, 36, 31, 37, 32, 39, 30, 40, 33, 30, 41][k])
    applyEdit(f.look.wear, k)
    f.stage.pose = k < 6 ? 'Fitting' : 'Relaxed'
    f.stage.light = 'Pearl'
    f.stage.bg = '#e0d9d1'
    await studio.dress([f.look])
    return studio
      .pixels({ ...f.camera, angle: -0.1, zoom: 0.98 }, f.stage, 338, 608, false, 0)
      .toDataURL('image/webp', 0.943)
  }
  const model = /^m\d+$/.test(i)
  const rw = /^rw\d+$/.test(i)
  const f = snapshot(
      rw ? Number(i.slice(2)) + 6 : model ? +i.slice(1) : /^lk(1[2-9]|2[0-3])$/.test(i) ? +i.slice(2) - 6 : 0,
    ),
    l = f.look
  if (items.slice(41).some((t) => t.id === i) && !model) {
    l.wear.top = 'crew'
    l.wear.bottom = 'chinos'
    l.wear.layer = l.wear.lastLayer = ''
  }
  if (i === 'm30' || i === 'm42' || i === 'm60' || i === 'm66') {
    applyEdit(l.wear, 16)
    l.shape.placement = 50
  }
  const local = /^lk\d+$/.test(i)
  if (rw) applyRunway(l, Number(i.slice(2)))
  else if (local) applyLook(l, Number(i.slice(2)), true)
  else choose(l, i)
  if (i === 'college' || i === 'ward' || i === 'scrub')
    applyLook(l, i === 'college' ? 0 : i === 'ward' ? 4 : 5, true)
  if (values) Object.assign(l.shape, values)
  if (style)
    Object.entries(style).forEach(([k, v]) => {
      if (k === 'hair') l.hair = v
      else if (k === 'gear') l.wear.gear = v.split(',')
      else if (k === 'edit') Object.assign(l.wear.colors[l.wear.dress], JSON.parse(v))
      else wear(l.wear, v)
    })
  f.stage.pose = pose || 'Relaxed'
  const face = model || i in hairs,
    slot = items.find((p) => p.id === i)?.slot
  const leg = slot === 'Stockings' || slot === 'Socks',
    fitted = slot === 'Lingerie' || slot === 'Swimwear',
    shoes = slot === 'Shoes',
    upper = slot === 'Tops' || slot === 'Layers',
    bottom = slot === 'Bottoms'
  const az = model
    ? [-0.19, 0.14, -0.29, 0.18, -0.14, 0.18][l.id % 6]
    : i in hairs
      ? i === 'bun' || i === 'pony' || i === 'braids'
        ? 2.33
        : -0.34
      : shoes
        ? -0.86
        : -0.19
  const cam =
    angle != null
      ? { ...f.camera, angle }
      : {
          ...f.camera,
          angle: local ? -0.082 : az,
          tilt: face ? -0.029 : 0,
          y: leg
            ? -0.259
            : fitted
              ? 0.084
              : face
                ? l.id === 2
                  ? 0.371
                  : 0.405
                : shoes
                  ? -0.384
                  : upper
                    ? 0.181
                    : bottom
                      ? -0.155
                      : 0,
          zoom: leg
            ? 1.88
            : fitted
              ? 1.58
              : face
                ? i in hairs
                  ? 3.48
                  : l.id === 2
                    ? 3.16
                    : 4.88
                : shoes
                  ? 4.04
                  : upper
                    ? 2.19
                    : bottom
                      ? 1.46
                      : 1,
        }
  if (model) f.stage.light = 'Atelier'
  f.stage.bg = model
    ? ['#e1d4c6', '#d1c4b9', '#ddcdbd', '#d6c9c2', '#e7dacf', '#d9cec0'][l.id % 6]
    : '#e5ded5'
  await studio.dress([l])
  const test = typeof angle === 'number'
  const c = studio.pixels(
    cam,
    f.stage,
    local || rw ? 300 : test ? 320 : 320,
    local || rw ? 536 : test ? 620 : face ? 352 : 390,
    false,
    pose === 'Walk' ? 0.54 : 0,
  )
  return c.toDataURL('image/webp', 0.92)
}
Object.assign(window, {
  applyLook,
  chooseFigure,
  applyTokyo,
  applyCollection,
  applyEdit,
  capture,
  studio,
  snapshot,
  wear,
  ids,
  pieces: items.map((i) => i.id),
})
