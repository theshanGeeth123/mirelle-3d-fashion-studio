import { validDress, dressDefaults } from './dress'
import { bodyDefaults, bodyModes } from './living'
import { defaults, layouts, marks, all } from './fabric/catalog'
import { behaviorDefaults } from './catalog'
import { modes } from './behaviour'
export const baseLook = (id: number) => fresh(id)
import { contourDefaults } from './figure'
import { cutDefaults, hairDefaults, poseDefaults } from './catalog'
import { decodeDesign, resolve } from './assembly'
import { applyEdit, keepFootwear } from './edits'
import { island } from './island'
import { create } from 'zustand'
import {
  camera0,
  borders,
  active,
  fits,
  type Surface,
  type Values,
  clamp,
  cosmetics,
  fabrics,
  fresh,
  foundation,
  gear,
  hairs,
  iris,
  items,
  lights,
  models,
  piece,
  poses,
  ties,
  patterns,
  snapshot,
  type Camera,
  type Frame,
  type Look,
} from './catalog'
export type Saved = {
  rev?: number
  uid: string
  title: string
  image: string
  frame: Frame
  star: boolean
}
export type Owned = {
  id: string
  label: string
  image: string
  price?: number
  surface: Surface
}
export type Draft = {
  versions?: {
    revision: number
    look: Look
  }[]
  person: {
    uid: string
    revision: number
    persist: boolean
  } | null
  targets: Values
  locks: string[]
  locked: boolean
  closet: Owned[]
  recent: string[]
  pinPair?: boolean
  frame: Frame
  base: Look
  profiles: Record<number, Look>
  title: string
  faves: string[]
  saved: Saved[]
}
export const initial = (): Draft => ({
  person: null,
  targets: {},
  locks: [],
  locked: false,
  closet: [],
  recent: [],
  frame: snapshot(),
  base: fresh(),
  profiles: {},
  title: 'Untitled look',
  faves: [],
  saved: [],
})
const storage = 'maison.session.v2'
const vault = 'maison.private.v2.',
  last = 'maison.last.v2'
const uid = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
function ensure(flag: unknown): asserts flag {
  if (!flag) throw Error('Invalid or incompatible look file. Choose a compatible MIRÉLLE file.')
}
function num(x: number, a: number, b: number) {
  return Number.isFinite(x) && x >= a && x <= b
}
function color(x: string) {
  ensure(typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x))
}
function upgrade(x: any, defaults: Record<string, unknown>) {
  if (x && typeof x === 'object' && !Object.keys(defaults).some((k) => Object.hasOwn(x, k)))
    Object.assign(x, defaults)
}
function strict(obj: object, template: object) {
  ensure(
    obj &&
      typeof obj === 'object' &&
      Object.keys(obj).length === Object.keys(template).length &&
      Object.keys(template).every((k) => Object.hasOwn(obj, k)),
  )
}
export function validate(f: Frame) {
  const def = snapshot()
  strict(f, def)
  const { look: l, stage: s, camera: c } = f
  strict(l, def.look)
  ensure(
    typeof l.faceMap === 'string' &&
      (l.faceMap === '' ||
        (/^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(l.faceMap) && l.faceMap.length < 370000)),
  )
  upgrade(l.shape, hairDefaults())
  upgrade(l.shape, contourDefaults())
  strict(l.shape, def.look.shape)
  if (s && !Object.hasOwn(s, 'speed') && !Object.hasOwn(s, 'quality'))
    Object.assign(s, {
      speed: 100,
      quality: 'Auto',
    })
  upgrade(s, poseDefaults())
  upgrade(s, behaviorDefaults())
  upgrade(s, bodyDefaults())
  // Migrate retired preset names only. Unknown modes remain invalid.
  if (['Yawn', 'Bored'].includes(s.behavior)) s.behavior = 'Natural'
  if (['Sleeve check', 'Shoulder roll'].includes(s.bodyMotion)) s.bodyMotion = 'Auto'
  ensure(bodyModes.includes(s.bodyMotion) && num(s.bodyStrength, 0, 100))
  strict(s, def.stage)
  ensure(modes.includes(s.behavior) && num(s.expressionStrength, 0, 100))
  ensure(
    typeof s.mirror === 'boolean' &&
      [s.twist, s.shift, s.gaze].every((n) => num(n, -100, 100)) &&
      num(s.playhead, 0, 100),
  )
  ensure([s.headTurn, s.chinLift, s.headLean, s.stance, s.armSpace].every((x) => num(x, -100, 100)))
  ensure(num(s.speed, 40, 160) && ['Auto', 'Detail', 'Motion', 'Ultra'].includes(s.quality))
  strict(c, def.camera)
  ensure(
    Number.isInteger(l.id) &&
      models[l.id] &&
      typeof l.name === 'string' &&
      l.name.length <= 35 &&
      typeof l.hair === 'string' &&
      Object.hasOwn(hairs, l.hair) &&
      iris.includes(l.eye),
  )
  const model = baseLook(l.id)
  for (const [k, v] of Object.entries(l.shape)) {
    ensure(num(v, k in cosmetics || ['mark', 'freckles', 'root', 'highlights'].includes(k) ? 0 : -100, 100))
    if (['South', 'West'].includes(k)) ensure(v === model.shape[k])
    if (k === 'age') ensure(Number.isInteger(v) && v >= 0)
    if (k === 'volume') ensure(v >= -23)
  }
  strict(l.makeup, def.look.makeup)
  Object.values(l.makeup).forEach(color)
  const w = l.wear
  if (w && !Object.hasOwn(w, 'islandStyle')) w.islandStyle = -1
  // An older look has no previous pair until its first explicit removal.
  if (w && !Object.hasOwn(w, 'previousShoes')) w.previousShoes = ''
  strict(w, def.look.wear)
  ensure(
    w.previousShoes === '' ||
      (typeof w.previousShoes === 'string' &&
        w.previousShoes !== 'bare' &&
        fits(l.id, w.previousShoes) &&
        piece(w.previousShoes)?.slot === 'Shoes'),
  )
  ensure(Number.isInteger(w.islandStyle) && w.islandStyle >= -1 && w.islandStyle < island.length)
  ensure(ties.includes(w.tie))
  color(w.neckColor)
  ensure(active(w).every((k) => fits(l.id, k)))
  strict(w.over, def.look.wear.over)
  ensure(
    ties.includes(w.over.tie) &&
      Array.isArray(w.over.gear) &&
      w.over.gear.every((k) => gear.includes(k)) &&
      w.over.gear.length <= gear.length &&
      new Set(w.over.gear).size === w.over.gear.length,
  )
  ensure(foundation(w.under) && (!foundation(w.dress) || w.dress === w.under))
  ensure(w.over.dress === '' || piece(w.over.dress)?.slot === 'Dresses')
  ensure(piece(w.over.shoes)?.slot === 'Shoes')
  for (const a of [w.over, w]) {
    ensure(a.stockings === '' || piece(a.stockings)?.slot === 'Stockings')
    ensure(a.socks === '' || piece(a.socks)?.slot === 'Socks')
  }
  ensure(!['knit', 'hood'].includes(w.top) || w.lastLayer === '')
  // Version 3.0 looks predate the three tailored blocks. Only migrate the exact former inventory.
  const additions = ['college', 'ward', 'scrub']
  if (
    w.colors &&
    additions.every((k) => !Object.hasOwn(w.colors, k)) &&
    Object.keys(w.colors).length === items.length - additions.length
  )
    for (const k of additions) w.colors[k] = def.look.wear.colors[k]
  strict(w.colors, def.look.wear.colors)
  ensure(
    piece(w.top)?.slot === 'Tops' && piece(w.bottom)?.slot === 'Bottoms' && piece(w.shoes)?.slot === 'Shoes',
  )
  ensure(w.dress === '' || foundation(w.dress) || piece(w.dress)?.slot === 'Dresses')
  ensure((!w.dress || w.layer === '') && (!w.layer || !['knit', 'hood'].includes(w.top)))
  for (const x of [w.layer, w.lastLayer]) ensure(x === '' || piece(x)?.slot === 'Layers')
  ensure(
    Array.isArray(w.gear) &&
      w.gear.every((k) => gear.includes(k)) &&
      w.gear.length <= gear.length &&
      new Set(w.gear).size === w.gear.length,
  )
  for (const k of items) {
    const a = w.colors[k.id]
    if (all.includes(k.id) && a && 'layout' in a) {
      upgrade(a, defaults())
      Object.assign(def.look.wear.colors[k.id], defaults())
      const v = a as typeof a & ReturnType<typeof defaults>
      ensure(
        layouts.includes(v.layout) &&
          marks.includes(v.mark) &&
          typeof v.letter === 'string' &&
          /^[A-Z0-9]{0,3}$/.test(v.letter) &&
          typeof v.number === 'string' &&
          /^\d{0,3}$/.test(v.number),
      )
      color(v.ink)
      ensure(
        [v.size, v.repeat, v.py].every((n) => num(n, 0, 100)) &&
          [v.body, v.sleeve, v.px].every((n) => num(n, -100, 100)) &&
          num(v.angle, -90, 90),
      )
    }
    // Maison 3–5 surfaces carried no hem styling or finish values.
    if (a && !['bias', 'sweep', 'lustre', 'border'].some((n) => Object.hasOwn(a, n)))
      Object.assign(a, {
        bias: 0,
        sweep: 0,
        lustre: 0,
        border: 'Plain',
      })
    upgrade(a, cutDefaults())
    if (a && Object.hasOwn(a, 'atelier')) {
      ensure(a.atelier && validDress(k.id, a.atelier))
      def.look.wear.colors[k.id].atelier = a.atelier
    }
    strict(a, def.look.wear.colors[k.id])
    for (const [field, v] of Object.entries(cutDefaults())) {
      const val = a[field as keyof typeof a]
      if (typeof v === 'number') ensure(num(val as number, -100, 100))
      else if (typeof v === 'boolean') ensure(typeof val === 'boolean')
      else color(val as string)
    }
    ensure(
      (!a.custom || num(a.lengthCm, 28, 100)) &&
        num(a.pleats, 8, 32) &&
        num(a.shape, 0, 4) &&
        num(a.knit, 0, 2) &&
        [a.shape, a.pleats, a.knit].every(Number.isInteger),
    )
    ensure([a.bias, a.sweep, a.lustre].every((v) => num(v, -100, 100)) && borders.includes(a.border))
    ensure(
      patterns.includes(a.pattern) &&
        num(a.scale, -100, 100) &&
        [-1, 0, 1].includes(a.cut) &&
        [a.tucked, a.open, a.rolled].every((v) => typeof v === 'boolean') &&
        fabrics.includes(a.fabric) &&
        num(a.hem, -100, 100) &&
        num(a.neckline, -100, 100) &&
        typeof a.belt === 'boolean' &&
        typeof a.sleeves === 'boolean',
    )
    for (const option of ['hem', 'belt', 'sleeves', 'neckline'] as const)
      ensure(
        !a[option] ||
          (option === 'belt' && k.id === 'skirt') ||
          (option === 'neckline' && ['college', 'ward', 'scrub', 'sari', 'osariya'].includes(k.id)) ||
          k.options.includes(option) ||
          (option === 'hem' && k.options.includes('length')) ||
          (option === 'neckline' && k.options.includes('density')),
      )
    ;[a.color, a.accent, a.trim].forEach(color)
  }
  ;[w.metal, w.bag, w.nails, l.hairColor, s.bg].forEach(color)
  ensure(
    [s.locked, s.paused, s.spin].every((b) => typeof b === 'boolean') &&
      num(s.intensity, 40, 150) &&
      poses.includes(s.pose) &&
      lights.includes(s.light),
  )
  ensure(
    num(c.zoom, 0.68, 8) &&
      num(c.x, -0.225, 0.225) &&
      num(c.y, -0.475, 0.48) &&
      num(c.tilt, -0.54, 0.57) &&
      num(c.angle, -100000, 100000),
  )
  return f
}
export function parse(s: string) {
  ensure(s.length < 500000)
  let f
  try {
    f = JSON.parse(s)
  } catch {
    throw Error('Choose a valid JSON look file.')
  }
  if (f?.format === 'maison.outfit' && f.version === 3) {
    const d = decodeDesign(f),
      a = resolve(d)
    if (a.missing.length) throw Error('Open this partial outfit in Outfit Lab to add a fitting base.')
    const frame = structuredClone(store.getState().draft.frame)
    frame.look.wear = a.wear
    return {
      frame: validate(frame),
      title: d.name,
      outfit: true,
    }
  }
  if (f?.format === 'maison.outfit' && f.version === 2) {
    const frame = structuredClone(store.getState().draft.frame)
    frame.look.wear = f.wear
    validate(frame)
    return {
      frame: validate(frame),
      title: 'Imported outfit',
      outfit: true,
    }
  }
  if (f?.format === 'maison.backup' && f.version === 2) {
    ensure(typeof f.title === 'string' && f.title.length <= 60)
    return {
      frame: validate(f.frame),
      title: f.title,
      personal: true,
      targets: readTargets(f.targets),
    }
  }
  ensure(f?.format === 'maison' && f.version === 1 && typeof f.title === 'string' && f.title.length <= 60)
  return {
    frame: validate(f.frame),
    title: f.title,
  }
}
export function encode(frame: Frame, title: string) {
  return JSON.stringify(
    {
      format: 'maison',
      version: 1,
      title,
      frame,
    },
    null,
    2,
  )
}
export function select(d: Draft, id: number, keep: boolean) {
  const old = d.frame.look
  d.profiles[old.id] = structuredClone(old)
  const next = structuredClone(d.profiles[id] || baseLook(id))
  if (!keep && !d.profiles[id] && (id === 60 || id === 66)) applyEdit(next.wear, 16)
  if (keep && active(old.wear).every((k) => fits(id, k))) {
    next.wear = structuredClone(old.wear)
  }
  d.frame.look = next
  d.base = baseLook(id)
}
// Pinning affects preset changes only. A direct pair selection and an
// explicit Outfit Lab application always win over the preset preference.
export function stylePreset(action: (l: Look) => void) {
  edit((d) => {
    const l = d.frame.look
    const prior = d.pinPair ? structuredClone(l.wear) : null
    action(l)
    if (prior) keepFootwear(prior, l.wear)
  })
}
// Some discontinued profiles in older vaults used IDs now assigned to
// the new collection. Their shape schema and immutable morphs differ.
function archived(l?: Look) {
  if (!l || !Number.isInteger(l.id) || l.id < 90 || l.id >= 120) return false
  const entry = models[l.id]
  return (
    !entry ||
    !l.shape ||
    'junior' in l.shape ||
    'cropStyle' in l.shape ||
    l.shape.South !== (entry.v as Record<string, number>).South ||
    l.shape.West !== (entry.v as Record<string, number>).West
  )
}
export function getSession(store: Pick<Storage, 'getItem'>): Draft {
  let current = store.getItem(last)
  let v = current ? store.getItem(vault + current) : null
  // Never autosave a replacement identity into the private record of a
  // retired profile. Resume a public draft, leaving that record untouched.
  if (!v || archived(JSON.parse(v)?.frame?.look)) {
    current = null
    v = store.getItem(storage)
  }
  if (!v) return initial()
  const d = {
    ...initial(),
    ...JSON.parse(v),
  } as Draft
  ensure(d.pinPair === undefined || typeof d.pinPair === 'boolean')
  readTargets(d.targets)
  ensure(!d.person || !!(d.person.persist && d.person.uid === current))
  // Keep all compatible profiles even when the last active one is retired.
  if (archived(d.frame.look)) {
    const legacy = (d as Draft & { lastGirl?: number }).lastGirl
    const recent = legacy == null ? undefined : d.profiles[legacy]
    const fallback =
      recent && models[recent.id] && !archived(recent)
        ? recent
        : Object.values(d.profiles).find((l) => models[l.id] && !archived(l)) || initial().frame.look
    d.frame = {
      ...d.frame,
      look: structuredClone(fallback),
    }
    d.title = 'Untitled look'
    d.base = structuredClone(fallback)
  }
  if (archived(d.base)) d.base = structuredClone(d.frame.look)
  d.profiles = Object.fromEntries(Object.entries(d.profiles).filter(([, l]) => !archived(l)))
  d.saved = d.saved.filter((v) => !archived(v.frame.look))
  d.closet = d.closet.filter((c) => !('collection' in c) || c.collection === 'Girls')
  if (d.versions) d.versions = d.versions.filter((v) => !archived(v.look))
  for (const key of Object.keys(d)) if (key.startsWith('last') && key !== 'lastLayer') delete (d as any)[key]
  validate(d.frame)
  for (const owned of d.closet) {
    const a = owned.surface
    upgrade(a, cutDefaults())
    if (a && !Object.hasOwn(a, 'bias'))
      Object.assign(a, {
        bias: 0,
        sweep: 0,
        lustre: 0,
        border: 'Plain',
      })
  }
  for (const a of d.saved) validate(a.frame)
  for (const v of d.versions || []) {
    ensure(Number.isSafeInteger(v.revision))
    validate({
      ...snapshot(),
      look: v.look,
    })
  }
  for (const l of [d.base, ...Object.values(d.profiles)])
    validate({
      ...snapshot(),
      look: l,
    })
  return d
}
export function keep(d: Draft, store: Pick<Storage, 'setItem'>) {
  if (d.person) {
    if (d.person.persist) {
      store.setItem(vault + d.person.uid, JSON.stringify(d))
      store.setItem(last, d.person.uid)
    }
    return
  }
  if (
    [d.frame.look, d.base, ...Object.values(d.profiles), ...d.saved.map((s) => s.frame.look)].some(
      (l) => l.faceMap,
    )
  )
    return
  store.setItem(
    storage,
    JSON.stringify({
      ...d,
      closet: [],
      targets: {},
      locks: [],
    }),
  )
  store.setItem(last, '')
}
function boot() {
  if (typeof window === 'undefined') return initial()
  try {
    const storageArea = window.localStorage
    if (!storageArea.getItem(last) && !storageArea.getItem(storage)) {
      const frame = snapshot(66)
      applyEdit(frame.look.wear, 16)
      const cloth = frame.look.wear.colors.sheath
      Object.assign(cloth, {
        sweep: 8,
        hem: 16,
        color: '#07514b',
        trim: '#eac88d',
        accent: '#0b2836',
        border: 'Double seam',
        atelier: {
          ...dressDefaults(),
          panel: 'Ombré',
          motif: 'Camellia',
          area: 'Hem',
          repeat: 18,
          depth: 21,
          sash: 23,
        },
      })
      frame.look.shape.placement = 50
      frame.stage.light = 'Atelier'
      frame.stage.bg = '#dbd9d4'
      return {
        ...initial(),
        frame,
        base: structuredClone(frame.look),
      }
    }
    return getSession(storageArea)
  } catch {
    return initial()
  }
}
export const store = create<{
  draft: Draft
  revision: number
  storageError: boolean
}>()(() => ({
  draft: boot(),
  revision: 0,
  storageError: false,
}))
const undoStack: Draft[] = [],
  redoStack: Draft[] = []
let group = ''
export function push(d: Draft) {
  store.setState((s) => ({
    draft: d,
    revision: s.revision + 1,
  }))
}
export function edit(fn: (d: Draft) => void, token = '') {
  const old = store.getState().draft,
    next = structuredClone(old)
  fn(next)
  const l = next.frame.look
  if (next.frame.look.wear !== old.frame.look.wear) {
    const prior = active(old.frame.look.wear),
      added = active(next.frame.look.wear).filter((k) => !prior.includes(k))
    if (added.length) next.recent = [...new Set([...added, ...next.recent])].slice(0, 12)
  }
  if (!token || group !== token) {
    undoStack.push(old)
    if (undoStack.length > 50) undoStack.shift()
  }
  redoStack.length = 0
  group = token
  push(next)
}
export function finish() {
  group = ''
}
export const canUndo = () => !!undoStack.length,
  canRedo = () => !!redoStack.length
export function history(back = true) {
  const from = back ? undoStack : redoStack,
    to = back ? redoStack : undoStack
  if (from.length) {
    finish()
    to.push(store.getState().draft)
    push(from.pop()!)
  }
}
export function stash(camera?: Camera) {
  const d = store.getState().draft
  if (camera)
    store.setState({
      draft: {
        ...d,
        frame: {
          ...d.frame,
          camera: {
            ...camera,
          },
        },
      },
    })
  if (typeof window === 'undefined') return
  try {
    keep(store.getState().draft, localStorage)
    if (store.getState().storageError)
      store.setState({
        storageError: false,
      })
  } catch {
    store.setState({
      storageError: true,
    })
  }
}
export function load(f: Frame, title: string) {
  edit((d) => {
    if (!d.person) d.profiles[d.frame.look.id] = d.frame.look
    d.frame = structuredClone(f)
    d.base = structuredClone(f.look)
    d.title = title
  })
}
export function normalized(c: Camera): Camera {
  const z = clamp(c.zoom, 0.68, 8)
  const y = clamp(c.y, -0.475, 0.48)
  const extent = clamp(0.52 / z + (0.02 + 0.08 * clamp((0.41 - Math.abs(y)) * 7)), 0.074, 0.224)
  return {
    angle: c.angle % (2 * Math.PI),
    tilt: clamp(c.tilt, -0.54, 0.57),
    x: clamp(c.x, -extent, extent),
    y,
    zoom: z,
  }
}
export function frameFor(k: string, prev: Camera): Camera {
  const a = camera0()
  a.angle = prev.angle
  if (k.startsWith('Head '))
    return {
      ...frameFor('Face', prev),
      angle: k === 'Head side' ? Math.PI / 2 : k === 'Head ¾' ? -0.74 : 0,
    }
  if (k === 'Fabric')
    return {
      ...a,
      zoom: 3.7,
      y: 0.196,
    }
  if (k === 'Fit') return a
  if (k === 'Front' || k === 'Back' || k === 'Side' || k === 'Three-quarter') {
    a.angle = {
      Front: 0,
      Side: Math.PI / 2,
      Back: Math.PI,
      'Three-quarter': -0.61,
    }[k]
    return a
  }
  a.tilt = -0.024
  if (k === 'Face' || k === 'Makeup' || k === 'Hair') {
    a.zoom = k === 'Hair' ? 3.5 : 5.16
    a.y = k === 'Hair' ? 0.379 : 0.408
    a.angle = k === 'Hair' ? -0.225 : -0.135
  }
  if (k === 'Hair profile' || k === 'Hair rear' || k === 'Hair front') {
    a.zoom = 2.02
    a.y = 0.234
    a.angle = k === 'Hair front' ? -0.15 : k === 'Hair profile' ? 1.51 : 2.88
  }
  if (k === 'Shoes') {
    a.zoom = 3.89
    a.y = -0.376
    a.angle = -0.72
  }
  if (k === 'Upper') {
    a.y = 0.192
    a.zoom = 1.8
  }
  if (k === 'Waist') {
    a.y = 0.068
    a.zoom = 2.03
  }
  if (k === 'Legs') {
    a.y = -0.189
    a.zoom = 1.35
  }
  return a
}
function readTargets(x: Values) {
  ensure(
    x &&
      typeof x === 'object' &&
      Object.entries(x).every(
        ([k, v]) =>
          'height shoulders chest waist hips leg armLength thigh calf footLength'.split(' ').includes(k) &&
          num(v, 0, 400),
      ),
  )
  return x
}
export function listPeople() {
  const result: {
    uid: string
    name: string
    revision: number
  }[] = []
  try {
    for (let k = 0; k < localStorage.length; k++) {
      const name = localStorage.key(k)!
      if (name.startsWith(vault)) {
        const d = JSON.parse(localStorage.getItem(name)!)
        if (
          d?.person &&
          models[d?.frame?.look?.id] &&
          !archived(d.frame.look) &&
          name === vault + d.person.uid
        )
          result.push({
            uid: d.person.uid,
            name: d.frame.look.name,
            revision: d.person.revision,
          })
      }
    }
  } catch {}
  return result
}
export function switchDraft(d: Draft) {
  undoStack.length = redoStack.length = 0
  finish()
  push(d)
  stash()
}
export function beginProfile(id: number, duplicate = false) {
  const old = store.getState().draft
  const d = duplicate ? structuredClone(old) : initial()
  if (!duplicate) {
    d.frame = snapshot(id)
    if (id === 66) applyEdit(d.frame.look.wear, 16)
    d.base = structuredClone(d.frame.look)
  }
  d.person = {
    uid: uid(),
    revision: 1,
    persist: false,
  }
  d.frame.look.name = duplicate ? old.frame.look.name.slice(0, 24) + ' copy' : 'My avatar'
  d.saved = []
  d.profiles = {}
  d.versions = []
  switchDraft(d)
}
export function privatize() {
  const d = store.getState().draft
  if (d.person) return
  const a = structuredClone(d)
  a.person = {
    uid: uid(),
    revision: 1,
    persist: false,
  }
  a.saved = []
  a.profiles = {}
  switchDraft(a)
}
export function remember() {
  privatize()
  const d = structuredClone(store.getState().draft)
  d.person!.persist = true
  switchDraft(d)
}
export function reopen(id: string) {
  const v = localStorage.getItem(vault + id)
  if (!v || archived(JSON.parse(v)?.frame?.look)) throw Error('This profile is unavailable.')
  const draft = getSession({
    getItem: (key: string) => (key === last ? id : key === vault + id ? v : null),
  })
  switchDraft(draft)
}
export function forget(id?: string, all = false) {
  try {
    if (all) {
      for (const k of Object.keys(localStorage)) if (k.startsWith('maison.')) localStorage.removeItem(k)
    } else if (id) localStorage.removeItem(vault + id)
    localStorage.removeItem(last)
  } catch {}
  const old = store.getState().draft
  if (all || !id || old.person?.uid === id) {
    let d = initial()
    try {
      if (!all) d = getSession(localStorage)
    } catch {}
    switchDraft(d)
  } else switchDraft(structuredClone(old))
}
export function baseline(linked: boolean) {
  privatize()
  edit((d) => {
    const cur = d.frame.look
    const prev = d.base
    d.base = structuredClone(cur)
    const old = d.person!.revision
    if (!linked) {
      d.versions = [
        {
          revision: old,
          look: structuredClone(prev),
        },
        ...(d.versions || []),
      ].slice(0, 4)
      d.person!.revision++
    } else
      for (const s of d.saved)
        if ((s.rev || 1) === old) {
          s.frame.look = {
            ...structuredClone(cur),
            wear: s.frame.look.wear,
          }
          s.image = ''
        }
  })
}
export const outfitJSON = (f: Frame) =>
  JSON.stringify(
    {
      format: 'maison.outfit',
      version: 2,
      wear: f.look.wear,
    },
    null,
    2,
  )
export const backupJSON = (d: Draft) =>
  JSON.stringify({
    format: 'maison.backup',
    version: 2,
    frame: d.frame,
    targets: d.targets,
    title: d.title,
  })

// The viewport is never unmounted. A private profile stays in memory while
// browsing the general library, outside the autosaved public draft.
