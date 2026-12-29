import { DressDesigner } from './DressDesigner'
import { dressCuts, recut } from './dress'
import { LabDetails } from './fabric/LabDetails'
import { finish as printFinish } from './fabric/catalog'
import { tokyo, tokyoOrder, applyTokyo } from './tokyo'
import { edits, editGroups, inGroup, applyEdit } from './edits'
import { useEffect, useState, useRef, type RefObject } from 'react'
import {
  Scissors,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  PanelLeft,
  PanelRight,
  RefreshCcw,
  ChevronUp,
  ChevronDown as MoveDown,
  Undo2,
  Redo2,
  Shirt,
  Layers,
  Rotate3d,
  Scan,
  Plus,
  Minus,
  X,
  Check,
  Download,
  Upload,
  Search,
  UserRound,
  ChevronDown,
  Bookmark,
  Trash2,
  Camera,
} from 'lucide-react'
import {
  fresh,
  castOrder,
  lights,
  active,
  clamp,
  gear,
  items,
  piece,
  slots,
  presets,
  preset,
  ties,
  camera0,
  type Look,
  type Stage,
  type Wear,
  type Camera as Cam,
  stage0,
} from './catalog'
import { outfitJSON, parse, validate } from './session'
const snapshotForLab = (look: Look) => ({
  look,
  stage: stage0(),
  camera: camera0(),
})
import { Assets, assetUrl } from './assets'
import { applyLook, island, islandIds } from './island'
import { runway, applyRunway, selectPiece, previewLook, focusView, labStage } from './couture'
import { applyCollection, collections } from './collections'
import { PieceEditor, Choice, Colors } from './Inspector'
import { Studio } from './renderer'
import { controls } from './controls'
import {
  blank,
  uid,
  instance,
  slot,
  title,
  designOf,
  merge,
  conflicts,
  insert,
  decodeDesign,
  resolve,
  cover,
  type Design,
  type Item,
} from './assembly'
import { PoseCards } from './StudioControls'
import { clipDuration, progress } from './motion'
import './lab.css'
// Reuse bounded, unmodified source geometry and image bytes between fittings.
// The rig, personal maps, GPU context and garments belong to each preview.
const labAssets = new Assets()
type Card = {
  design: Design
  photo: string
}
type Draft = {
  design: Design
  selected: string
  removedPair?: Item
}
type Ask = {
  label: string
  detail: string
  actions: [string, () => void][]
}
const storage = 'maison.patterns.v7'
const pieces = 'maison.swatches.v7'
type Actions = {
  position: () => number
  angle: (v: string) => void
  photo: () => void
}
const thumb = (id: string) => assetUrl('./previews/' + id + '.webp')
function saveFile(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
function viewCamera(mode: string, k: string, w: Wear): Cam {
  const c = camera0()
  if (mode !== 'Piece')
    return {
      ...c,
      zoom: 0.978,
    }
  if (!piece(k)) {
    const y =
      (
        {
          Tie: 0.188,
          Bag: -0.053,
          Earrings: 0.39,
          Glasses: 0.4,
          Beret: 0.435,
          Watch: 0.023,
          Nails: -0.045,
          Necklace: 0.28,
        } as Record<string, number>
      )[k] || 0
    return {
      ...c,
      y,
      zoom: ['Bag', 'Nails', 'Watch'].includes(k) ? 1.38 : 2.43,
    }
  }
  return {
    ...c,
    ...focusView(k, w),
    angle: piece(k).slot === 'Shoes' ? -0.72 : -0.26,
  }
}
function Product({
  mode,
  ids,
  explode,
  ready,
  batch,
  look,
  k,
  stage,
  api,
}: {
  mode: string
  ids: string[]
  explode: boolean
  ready: (key: string) => void
  batch: string
  look: Look
  k: string
  stage: Stage
  api: RefObject<Actions | null>
}) {
  const cams = useRef<Record<string, Cam>>({})
  const [restore, redraw] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [message, say] = useState('Preparing fabric…')
  const [busy, loading] = useState(true),
    [pending, setPending] = useState(true)
  const [spin, turn] = useState(false)
  const [error, fail] = useState('')
  const studio = useRef<Studio | null>(null)
  const state = useRef({
    spin,
    time: 0,
    cam: viewCamera(mode, k, look.wear),
    dirty: true,
    mode,
    k,
    stage: labStage(stage, mode),
    look,
  })
  state.current.spin = spin
  const d = state.current
  useEffect(() => {
    const el = canvas.current!
    let st: Studio
    try {
      st = new Studio(el, labAssets)
      studio.current = st
    } catch {
      fail('Enable WebGL 2 in your browser for interactive previews.')
      loading(false)
      return
    }
    const measure = () => {
      const { width, height } = el.getBoundingClientRect()
      const max = stage.quality === 'Ultra' ? 2.15 : 1.56
      st.resize(
        width,
        height,
        Math.min(Math.max(1.24, devicePixelRatio), max, Math.sqrt(2700000 / Math.max(width * height, 1))),
      )
      d.dirty = true
    }
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    measure()
    let last = 0,
      raf = 0
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const play = d.mode === 'Try on' && !d.stage.paused
      if (!st.people.length || document.hidden || (!d.dirty && !d.spin && !play)) return
      if ((d.spin || play) && !d.dirty && el.dataset.renderer === 'software' && now - last < 75) return
      if (play) d.time += (Math.min(0.15, Math.max(0, (now - last) / 1000)) * d.stage.speed) / 100
      st.economize = play && d.stage.quality === 'Motion'
      if (d.spin) {
        d.cam.angle += Math.min(0.06, (now - last) / 1000) * 0.69
      }
      last = now
      el.dataset.timeline = String(progress(d.stage.pose, d.time))
      st.draw(d.cam, d.stage, d.time, !play)
      d.dirty = false
    }
    raf = requestAnimationFrame(draw)
    const move = (v: string) => {
      const start = viewCamera(d.mode, d.k, d.look.wear)
      const camera = d.cam
      if (v === 'Fit all') d.cam = viewCamera(d.mode, d.k, d.look.wear)
      else if (v === 'Fit') d.cam = start
      else if (v === '+' || v === '-')
        camera.zoom = clamp(camera.zoom * (v === '+' ? 1.22 : 1 / 1.22), 0.68, 7)
      else if (v === 'Fabric')
        d.cam = {
          ...start,
          zoom: Math.min(6.7, start.zoom * 2.25),
          angle: camera.angle,
        }
      else camera.angle = v === 'Back' ? Math.PI : v === 'Side' ? Math.PI * 0.5 : 0
      d.dirty = true
      turn(false)
    }
    const unbind = controls(
      el,
      st,
      () => d.cam,
      (c) => {
        d.cam = c
        d.dirty = true
        turn(false)
      },
      (_, __, dbl) => {
        if (dbl) move('Fit')
      },
    )
    api.current = {
      position: () => progress(d.stage.pose, d.time),
      angle: move,
      photo: () => {
        const shot = st.pixels(d.cam, d.stage, 1640, 1880, true, d.time)
        shot.toBlob((b) => {
          if (b) saveFile(b, 'Mirelle-' + d.k + '.png')
        })
        d.dirty = true
      },
    }
    const rewind = () => {
      d.time = 0
      d.dirty = true
    }
    window.addEventListener('lab-rewind', rewind)
    const lost = (e: Event) => {
      e.preventDefault()
      fail('Restoring graphics…')
      ready('')
    }
    const recovered = () => redraw((i) => i + 1)
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', recovered)
    return () => {
      window.removeEventListener('lab-rewind', rewind)
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', recovered)
      api.current = null
      cancelAnimationFrame(raf)
      resize.disconnect()
      unbind()
      st.free()
      st.renderer.forceContextLoss()
      el.width = el.height = 1
      studio.current = null
    }
  }, [restore])
  const key = batch
  useEffect(() => {
    const s = labStage(stage, mode)
    if (s.pose !== d.stage.pose) d.time = 0
    if (s.paused) d.time = s.playhead * 0.01 * clipDuration(s.pose)
    d.stage = s
    d.dirty = true
  }, [JSON.stringify(stage), mode])
  useEffect(() => {
    const st = studio.current
    if (!st) return
    let live = true
    setPending(true)
    ready('')
    if (!ids.length && mode !== 'Try on') {
      st.people[0]?.display('Outfit', '', [])
      d.dirty = true
      loading(false)
      setPending(false)
      ready(key)
      return
    }
    const timer = setTimeout(() => {
      if (live) {
        loading(true)
        say('Fitting fabric…')
      }
    }, 530)
    const assign = setTimeout(
      async () => {
        try {
          if (!(await st.dress([look])) || !live) return
          if (d.mode !== mode) {
            cams.current[d.mode] = d.cam
            d.cam = cams.current[mode] || viewCamera(mode, k, look.wear)
          }
          if (mode === 'Piece' && d.k !== k) d.cam = viewCamera(mode, k, look.wear)
          Object.assign(d, {
            look,
            mode,
            k,
          })
          st.garment = mode !== 'Try on'
          st.people[0].display(mode, k, ids, explode)
          if (
            mode === 'Outfit' &&
            ids.length &&
            ids.every((i) => ['Shoes', 'Socks'].includes(slot(i))) &&
            d.cam.zoom < 1.01
          )
            d.cam = {
              ...d.cam,
              zoom: 2.2,
              y: -0.33,
            }
          else if (
            mode === 'Outfit' &&
            d.cam.y === -0.33 &&
            ids.some((i) => !['Shoes', 'Socks'].includes(slot(i)))
          )
            d.cam = viewCamera(mode, k, look.wear)
          st.draw(d.cam, d.stage, d.time, d.stage.paused)
          ready(key)
          d.dirty = false
          const el = canvas.current!
          el.dataset.model = String(look.id)
          el.dataset.mode = mode
          el.dataset.piece = k
          el.dataset.shoes = look.wear.shoes
          el.dataset.finish = look.wear.colors[k]?.border || ''
          el.dataset.current = String(+(el.dataset.current || 0) + 1)
          fail('')
        } catch (e) {
          if (live) fail((e as Error).message)
        } finally {
          clearTimeout(timer)
          if (live) {
            loading(false)
            setPending(false)
          }
        }
      },
      st.people.length ? 100 : 0,
    )
    return () => {
      live = false
      st.id++
      clearTimeout(assign)
      clearTimeout(timer)
    }
  }, [key, restore])
  return (
    <>
      <canvas ref={canvas} aria-label="Outfit preview. Drag to rotate. Use the wheel to zoom." tabIndex={0} />
      {error ? (
        <div className="labWait" role="alert">
          {error} <button onClick={() => redraw((n) => n + 1)}>Retry</button>
        </div>
      ) : busy ? (
        <div role="status" className="labWait">
          <span className="spin" />
          {message}
        </div>
      ) : null}
      <div className="labScale">
        <button aria-label="Zoom in" onClick={() => api.current?.angle('+')}>
          <Plus />
        </button>
        <button title="Fit all" aria-label="Fit all" onClick={() => api.current?.angle('Fit')}>
          <Scan />
        </button>
        <button aria-label="Zoom out" onClick={() => api.current?.angle('-')}>
          <Minus />
        </button>
      </div>
      <div className="labOrbit">
        <button aria-label="Rotate preview" aria-pressed={spin} onClick={() => turn(!spin)}>
          <Rotate3d />
        </button>
        {['Front', 'Side', 'Back', mode === 'Piece' ? 'Fit' : 'Fit all'].map((a) => (
          <button key={a} onClick={() => api.current?.angle(a)}>
            {a}
          </button>
        ))}
        <button
          disabled={busy || pending || !!error}
          title="Transparent PNG"
          aria-label="Export preview PNG"
          onClick={() => {
            try {
              api.current?.photo()
            } catch {
              fail('Try a smaller preview window and export again.')
            }
          }}
        >
          <Camera />
        </button>
      </div>
    </>
  )
}
function readDesign(json: string, name = 'Imported outfit') {
  const f = JSON.parse(json)
  if (f?.version === 3) {
    const d = decodeDesign(f)
    validate(
      snapshotForLab({
        ...fresh(),
        wear: resolve(d).wear,
      }),
    )
    return d
  }
  const a = parse(json)
  if (!a.outfit) throw Error('Choose an outfit file.')
  return designOf(a.frame.look.wear, name)
}
function recover(key: string): Card[] {
  const list: Card[] = []
  try {
    const raw = localStorage.getItem(key)
    const source = JSON.parse(raw || '[]')
    for (const v of source)
      try {
        const design = readDesign(JSON.stringify(v.design))
        if (key.includes('.pieces.') && design.items.length !== 1) continue
        list.push({
          design,
          photo: typeof v.photo === 'string' && v.photo.startsWith('data:image/webp;') ? v.photo : '',
        })
      } catch {}
    if (key === storage) {
      const old = JSON.parse(localStorage.getItem('maison.patterns.v6') || '[]')
      let changed = false
      for (const v of old)
        try {
          const id =
            'v6-' +
            String(v.id)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 76)
          if (list.some((p) => p.design.id === id) || localStorage.getItem(storage + '.done.' + id)) continue
          const design = {
            ...readDesign(v.json, v.name),
            id,
          }
          list.push({
            design: readDesign(JSON.stringify(design)),
            photo: '',
          })
          changed = true
        } catch {}
      if (changed && source.length === list.filter((c) => !c.design.id.startsWith('v6-')).length) {
        const next = JSON.stringify(list)
        localStorage.setItem(storage, next)
        if (localStorage.getItem(storage) === next)
          for (const p of list)
            if (p.design.id.startsWith('v6-')) localStorage.setItem(storage + '.done.' + p.design.id, '1')
      }
    }
  } catch {}
  return list
}
async function thumbnail(d: Design) {
  if (!d.items.length) return ''
  const st = new Studio(document.createElement('canvas'))
  try {
    const a = resolve(d),
      look = {
        ...fresh(),
        wear: a.wear,
      }
    st.resize(186, 294)
    await st.dress([look])
    st.garment = true
    st.people[0].display('Outfit', '', a.ids)
    return st
      .pixels(
        {
          ...camera0(),
          angle: -0.21,
        },
        {
          ...stage0(),
          light: 'Pearl',
          pose: 'Fitting',
          bg: '#e3e0d9',
        },
        186,
        294,
        false,
        0,
      )
      .toDataURL('image/webp', 0.87)
  } finally {
    st.free()
    st.renderer.forceContextLoss()
  }
}
const targets: Record<string, string> = {
  Dress: 'Dresses',
  Top: 'Tops',
  Bottom: 'Bottoms',
  Jacket: 'Layers',
  Socks: 'Socks',
  Stockings: 'Stockings',
  Shoes: 'Shoes',
  Neckwear: 'Neckwear',
  Jewelry: 'Jewelry',
  Bag: 'Bag',
  Headwear: 'Headwear',
}
const section = (id: string) =>
  id === 'Beret'
    ? 'Headwear'
    : id === 'Bag'
      ? 'Bag'
      : gear.includes(id)
        ? 'Jewelry'
        : id === 'Tie'
          ? 'Neckwear'
          : piece(id)?.slot || ''
const toggle = (ids: string[], k: string) => (ids.includes(k) ? ids.filter((a) => a !== k) : [...ids, k])
const library = {
  storage,
  pieces,
}
export function OutfitLab({
  look,
  stage,
  initial,
  name: initialName,
  apply,
  close,
}: {
  look: Look
  stage: Stage
  initial: string
  name?: string
  apply: (w: Wear, name: string) => void
  close: () => void
}) {
  const storage = library.storage
  const pieces = library.pieces
  const assemble = resolve
  const complete = cover
  const first = () => ({
    design: designOf(look.wear, initialName),
    selected: initial,
    removedPair:
      look.wear.shoes === 'bare' && look.wear.previousShoes
        ? instance(look.wear.previousShoes, look.wear)
        : undefined,
  })
  const designing = initial === '@dress'
  const [draft, set] = useState<Draft>(() => {
    const worn = first()
    if (!designing) return worn
    const active = worn.design.items.find((p) => dressCuts.includes(p.id))
    if (active) return { ...worn, selected: active.id }
    const next = recut({ ...worn.design, name: 'Untitled outfit' }, 'gown', 0)
    return { ...worn, design: next, selected: 'gown' }
  })
  const [clean, mark] = useState(JSON.stringify(draft.design))
  const [mode, view] = useState(designing ? 'Try on' : 'Outfit'),
    [group, choose] = useState(designing ? 'Dresses' : 'Sri Lanka'),
    [query, find] = useState(''),
    [note, say] = useState('')
  const [page, show] = useState(designing ? 'Edit' : 'Contents'),
    [confirm, ask] = useState<Ask | null>(null)
  const [left, collapse] = useState(false),
    [right, fold] = useState(false),
    [height, resize] = useState(39)
  const [patterns, saveList] = useState(() => recover(storage)),
    [swatches, saveItem] = useState(() => recover(pieces))
  const [hidden, hide] = useState<string[]>([]),
    [locked, lock] = useState<string[]>([]),
    [explode, split] = useState(false)
  const [model, cast] = useState(look.id),
    [studio, pose] = useState<Stage>(() => ({
      ...stage,
      paused: true,
      spin: false,
      pose: stage.pose,
      playhead: stage.playhead,
    }))
  const [rendered, ready] = useState(''),
    [small, preview] = useState(''),
    [saving, wait] = useState(false)
  const before = useRef<Draft[]>([]),
    after = useRef<Draft[]>([]),
    drag = useRef(''),
    dialog = useRef<HTMLDialogElement>(null)
  const api = useRef<Actions | null>(null),
    tools = useRef<HTMLDivElement>(null),
    importer = useRef<HTMLInputElement>(null),
    timer = useRef(0)
  const { design: d } = draft,
    all = d.items,
    equipped = all.map((i) => i.id)
  const selected = all.find((a) => a.id === draft.selected) || all[0],
    k = selected?.id || '',
    name = d.name
  const base = assemble(d),
    w = base.wear
  const actor = mode === 'Try on' ? (model === look.id ? look : fresh(model)) : fresh(0)
  const visible = assemble(
    d,
    mode === 'Piece'
      ? equipped.filter(
          (n) =>
            n !== k &&
            (['Socks', 'Stockings'].includes(slot(k)) ||
              (n === w.shoes && slot(k) !== 'Shoes') ||
              (n === w.layer && slot(k) === 'Tops')),
        )
      : mode === 'Try on'
        ? []
        : hidden,
  )
  const l = {
      ...actor,
      wear: w,
    },
    seen = {
      ...actor,
      wear: visible.wear,
    }
  const previewActor = seen
  const batch = JSON.stringify([
    d.items,
    d.style,
    k,
    mode,
    mode === 'Try on' ? model : -1,
    visible.ids,
    explode,
  ])
  const dirty = JSON.stringify(d) !== clean
  const missing = base.missing
  const label = (id: string) => (id === 'Tie' ? w.tie : title(id))
  const canApply = !!all.length && !saving && rendered === batch && !confirm
  const toast = (text: string) => {
    say(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 2750)
  }
  const finish = () => (drag.current = '')
  function go(tab: string) {
    show(tab)
    if (tab === 'Browse') collapse(false)
    else fold(false)
    tools.current?.scrollTo(0, 0)
  }
  function browse(n: string) {
    choose(n)
    find('')
    go('Browse')
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      clearTimeout(timer.current)
      el.close()
    }
  }, [])
  useEffect(() => {
    let live = true
    if (mode !== 'Piece' || !all.length) {
      preview('')
      return
    }
    const t = setTimeout(
      () =>
        thumbnail(d)
          .then((url) => {
            if (live) preview(url)
          })
          .catch(() => {
            if (live) preview('')
          }),
      570,
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [mode, JSON.stringify(d.items), d.style])
  function commit(design: Design, id = k, token = '', msg = '') {
    if (!token || token !== drag.current) before.current = [...before.current.slice(-46), draft]
    after.current = []
    drag.current = token
    const a = design.items.map((i) => i.id)
    // A removed pair belongs to this draft's edit history, never to the list
    // of current garments or to the exported design. Preserve its fabric and trim.
    const removedPair = design.items.some((i) => i.slot === 'Shoes')
      ? undefined
      : structuredClone(all.find((i) => i.slot === 'Shoes') || draft.removedPair)
    set({
      design: {
        ...design,
        revision: design.revision + 1,
      },
      removedPair,
      selected: a.includes(id) ? id : a[0] || '',
    })
    hide((t) => t.filter((n) => a.includes(n)))
    lock((t) => t.filter((n) => a.includes(n)))
    if (msg) toast(msg + ' · ' + a.length + (a.length === 1 ? ' piece' : ' pieces'))
  }
  function load(design: Design, id?: string, clean = false) {
    const next = {
      design: structuredClone(design),
      selected: id || design.items[0]?.id || '',
    }
    before.current.push(draft)
    after.current = []
    set(next)
    hide([])
    lock([])
    split(false)
    finish()
    go('Contents')
    if (clean) mark(JSON.stringify(design))
  }
  function history(undo = true) {
    const [src, dest] = undo ? [before, after] : [after, before]
    if (!src.current.length) return
    finish()
    dest.current.push(draft)
    const a = src.current.pop()!
    set(a)
    hide([])
    lock([])
    ask(null)
  }
  function changePiece(fn: (a: Item) => void, key = '') {
    if (locked.includes(k)) return
    const next = structuredClone(d),
      item = next.items.find((i) => i.id === k)!
    fn(item)
    if (item.shade && !['Bag', 'Nails', 'Tie'].includes(k))
      for (const j of next.items) if (j.shade && !['Bag', 'Nails', 'Tie'].includes(j.id)) j.shade = item.shade
    commit(next, k, key)
  }
  function cutDress(id: string, idea?: number) {
    const replaced = all.filter((p) => conflicts(p, instance(id)))
    if (replaced.some((p) => locked.includes(p.id)))
      return toast('Unlock the current pieces before changing the dress.')
    const applyCut = () => {
      commit(recut(d, id, idea), id)
      hide((t) => t.filter((n) => n !== id))
      split(false)
      if (page !== 'Edit') go('Edit')
    }
    if (replaced.some((p) => !dressCuts.includes(p.id))) {
      ask({
        label: 'Start a dress?',
        detail:
          'Replace ' +
          replaced.map((p) => label(p.id)).join(', ') +
          '. Shoes and compatible accessories will stay in the draft.',
        actions: [['Start dress', applyCut]],
      })
    } else applyCut()
  }
  function choosePiece(id: string) {
    set({
      ...draft,
      selected: id,
    })
    go('Edit')
    finish()
  }
  function select(id: string, save?: Card) {
    if (save && !save.design.items.length) return
    if (!id || id === 'bare') return
    const a = save
      ? {
          ...structuredClone(save.design.items[0]),
          uid: uid(),
        }
      : instance(id)
    const previous = all.filter((i) => conflicts(i, a))
    if (previous.length && !save && equipped.includes(id)) {
      choosePiece(id)
      return
    }
    if (previous.some((i) => locked.includes(i.id)))
      return toast('Unlock the current piece before replacing it.')
    const add = () => {
      const next = insert(d, a, save?.design.style)
      if (id === 'Tie' && !next.items.some((n) => ['Dresses', 'Tops'].includes(n.slot)) && previous.length)
        next.items.unshift(instance('oxford'))
      commit(next, id, '', title(id) + ' added')
      hide((t) => t.filter((n) => n !== id))
      go('Edit')
    }
    if (!previous.length) add()
    else
      ask({
        label: 'Replace ' + previous.map((i) => label(i.id)).join(' & ') + '?',
        detail:
          'Add ' +
          title(id) +
          (id === 'Tie' ? ' with a compatible shirt' : '') +
          '. The other layers stay in this outfit.',
        actions: [['Replace', add]],
      })
  }
  function chooseSet(fn: (l: Look) => void, name: string, id = '') {
    const target = fresh(0)
    fn(target)
    const next = designOf(target.wear, name)
    const add = (design: Design) => {
      if (all.some((i) => locked.includes(i.id) && !design.items.some((j) => j.uid === i.uid)))
        return toast('Unlock protected pieces before replacing them.')
      commit(design, id || design.items[0].id, '', name + ' added')
      go('Edit')
      hide([])
    }
    if (!all.length) {
      add(next)
      return
    }
    const mixed = merge(d, next)
    const retained = all.filter((i) => mixed.items.some((j) => j.uid === i.uid)).map((i) => label(i.id))
    const replaced = all.filter((i) => !retained.includes(label(i.id))).map((i) => label(i.id))
    ask({
      label: 'Add ' + name + '?',
      detail:
        'Merge keeps ' +
        (retained.join(', ') || 'no existing layers') +
        '.' +
        (replaced.length ? ' Replaces ' + replaced.join(', ') + '.' : ''),
      actions: [
        ['Merge compatible pieces', () => add(mixed)],
        ['Replace outfit', () => add(next)],
      ],
    })
  }
  function remove(id: string) {
    if (locked.includes(id)) return
    const next = structuredClone(d)
    next.items = next.items.filter((i) => i.id !== id)
    commit(next, k, '', label(id) + ' removed')
    go('Contents')
  }
  function persist(key: string, list: Card[]) {
    try {
      const json = JSON.stringify(list)
      localStorage.setItem(key, json)
      if (localStorage.getItem(key) !== json) throw Error()
      if (key === storage) saveList(list)
      else saveItem(list)
      return true
    } catch {
      toast('Storage unavailable. Download your outfit to keep it.')
      return false
    }
  }
  async function save(copy = false, single = false) {
    if (saving) return
    wait(true)
    try {
      const design = structuredClone(
        single
          ? {
              ...blank(label(k) + ' · ' + (swatches.length + 1)),
              items: [selected],
              style: d.style,
            }
          : d,
      )
      if (copy) {
        design.id = uid()
        design.name = (name.slice(0, 32) || 'Design') + ' copy'
        design.items.forEach((i) => (i.uid = uid()))
      }
      if (!design.name.trim()) design.name = 'Untitled outfit'
      readDesign(JSON.stringify(design))
      const photo = await thumbnail(design)
      if (!dialog.current?.open) return
      if (
        !persist(single ? pieces : storage, [
          {
            design,
            photo,
          },
          ...(single ? swatches : patterns).filter((c) => c.design.id !== design.id),
        ])
      )
        return
      if (!single) {
        mark(JSON.stringify(design))
        set((latest) =>
          latest.design === d
            ? {
                ...latest,
                design,
                selected: k,
              }
            : latest,
        )
      }
      browse(single ? 'My pieces' : 'Saved')
      toast(single ? 'Saved piece · independent copy' : 'Saved on this device')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function guard(action: () => void) {
    if (!dirty) action()
    else
      ask({
        label: 'Discard unsaved changes?',
        detail: 'Your active model and saved designs will stay unchanged.',
        actions: [['Discard', action]],
      })
  }
  function read(json: string, name: string) {
    try {
      const saved = readDesign(json, name)
      guard(() => load(saved, undefined, true))
    } catch (e) {
      toast((e as Error).message)
    }
  }
  function needBase(fn: () => void) {
    if (!missing.length) return fn()
    ask({
      label: 'Complete the fit',
      detail:
        'Include ' +
        missing.map(title).join(' and ') +
        ' for opaque coverage. You can save without adding a base.',
      actions: [
        [
          'Add opaque base',
          () => {
            commit(complete(d), k, '', 'Base included')
            if (mode !== 'Try on') go('Contents')
          },
        ],
      ],
    })
  }
  function switchMode(n: string) {
    const change = () => {
      view(n)
      finish()
      if (n === 'Try on') go('Fitting')
      else if (page === 'Fitting') go('Edit')
    }
    if (n === 'Try on' && missing.length) {
      ask({
        label: 'Complete the fit',
        detail: 'Add ' + missing.map(title).join(' and ') + ' for coverage before trying this design.',
        actions: [
          [
            'Add opaque base',
            () => {
              commit(complete(d))
              change()
            },
          ],
        ],
      })
    } else change()
  }
  function finishLook() {
    if (canApply)
      needBase(() => {
        try {
          const applied = structuredClone(w)
          const pair = draft.removedPair
          if (applied.shoes === 'bare' && pair?.finish) {
            applied.previousShoes = pair.id
            applied.colors[pair.id] = structuredClone(pair.finish)
          }
          validate(
            snapshotForLab({
              ...look,
              wear: applied,
            }),
          )
          apply(applied, d.name)
        } catch (e) {
          toast((e as Error).message)
        }
      })
  }
  function leave() {
    guard(close)
  }
  function onKey(e: React.KeyboardEvent) {
    if (confirm) {
      if (e.key === 'Escape') {
        e.preventDefault()
        ask(null)
      }
      return
    }
    if (!e.ctrlKey && !e.metaKey) return
    const key = e.key.toLowerCase()
    if (key === 's') {
      e.preventDefault()
      void save()
      return
    }
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return
    if (['z', 'y'].includes(key)) {
      e.preventDefault()
      history(key === 'z' && !e.shiftKey)
    }
  }
  const categories = [
    ...editGroups,
    'Sri Lanka',
    'Runway',
    'Evening',
    'Tokyo',
    'Academy',
    ...slots,
    'Neckwear',
    'Jewelry',
    'Bag',
    'Headwear',
    'Looks',
    'Saved',
    'My pieces',
  ]
  const collection = ['Tokyo', 'Sri Lanka', 'Runway', 'Evening', ...editGroups].includes(group)
  const extra = [...gear, 'Tie']
  const catalog = [...items.map((i) => i.id).filter((k) => k !== 'bare'), ...extra].filter((i) =>
    query
      ? (title(i) + ' ' + section(i) + ' ' + (piece(i)?.fabric || '') + (i === 'Tie' ? ' tie bow' : ''))
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      : section(i) === group,
  )
  const fileName = name.trim() || 'Outfit'
  const tab = page === 'Browse' ? 'Contents' : page
  const pieceCard = (id: string) =>
    piece(id) ? (
      <img src={thumb(id)} alt="" />
    ) : (
      <span className="metalIcon">{id === 'Tie' ? <Scissors /> : <Layers />}</span>
    )
  const pair = draft.removedPair
  const restorePair = () => {
    if (!pair || w.shoes !== 'bare') return
    commit(insert(d, pair), pair.id, '', title(pair.id) + ' restored')
    go('Contents')
  }
  const removePair = () => {
    if (w.shoes === 'bare') return
    if (locked.includes(w.shoes)) return toast('Unlock this pair to remove it.')
    remove(w.shoes)
    if (mode === 'Piece' && k === w.shoes) view('Outfit')
  }
  const sets =
    group === 'Tokyo'
      ? tokyoOrder.map((i) => ({
          label: tokyo[i].name,
          img: 'tokyo' + i,
          fn: () => chooseSet((a) => applyTokyo(a.wear, i), tokyo[i].name, 'skirt'),
        }))
      : editGroups.includes(group)
        ? edits.flatMap(([label, k], i) =>
            inGroup(group, i)
              ? [
                  {
                    label,
                    img: 'edit' + i,
                    fn: () => chooseSet((a) => applyEdit(a.wear, i), label, k),
                  },
                ]
              : [],
          )
        : group === 'Runway'
          ? runway.map(([label, n], i) => ({
              label,
              img: 'rw' + i,
              fn: () =>
                chooseSet(
                  (a) => applyRunway(a, i),
                  label,
                  [18, 21, 23].includes(n) ? (n === 23 ? 'pants' : 'skirt') : island[n][1],
                ),
            }))
          : group === 'Evening' || group === 'Sri Lanka'
            ? island
                .map(([label], i) => ({
                  label,
                  img: 'lk' + i,
                  fn: () => chooseSet((a) => applyLook(a, i), label),
                }))
                .filter((_, i) => islandIds.includes(i) && i >= 12 === (group === 'Evening'))
            : group === 'Academy'
              ? collections.map(([label], i) => ({
                  label,
                  img: 'academy' + i,
                  fn: () => chooseSet((a) => applyCollection(a.wear, i), label, collections[i][6]),
                }))
              : group === 'Looks'
                ? Object.entries(presets).map(([label, p]) => ({
                    label,
                    img: p[0],
                    fn: () =>
                      chooseSet((a) => {
                        a.wear.islandStyle = -1
                        preset(a.wear, label)
                      }, label),
                  }))
                : []
  const localList = group === 'Saved' ? patterns : swatches
  const list: Card[] = localList
  const rack = (
    <div className="rack">
      <div className="rackHead">
        <button
          className="enterCut"
          onClick={() => {
            const old = equipped.find((id) => dressCuts.includes(id))
            if (old) choosePiece(old)
            else cutDress('gown', 0)
          }}
        >
          <Scissors /> Design a dress
          <ChevronDown />
        </button>
        <div className="newRow">
          <button onClick={() => guard(() => load(blank()))}>
            <Plus />
            New outfit
          </button>
          <button onClick={() => guard(() => load(first().design, active(look.wear)[0], true))}>
            Copy worn outfit
          </button>
        </div>
        <div className="selectWrap">
          <select aria-label="Browse collection" value={group} onChange={(e) => browse(e.target.value)}>
            {categories.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <ChevronDown />
        </div>
        <label className="rackSearch">
          <Search />
          <input
            type="search"
            aria-label="Search all garments"
            placeholder="Search pieces"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <div className="newRow">
          <button onClick={() => browse('Saved')}>Open saved design</button>
          <button onClick={() => browse('My pieces')}>Add saved piece</button>
        </div>
      </div>
      <div
        className={'rackGrid ' + (!query && (collection || group === 'Academy') ? 'long' : '')}
        key={group + query}
      >
        {!query && group === 'Shoes' && (
          <button
            className="rackCard"
            aria-label="No shoes"
            aria-pressed={w.shoes === 'bare'}
            onClick={removePair}
          >
            {pieceCard('bare')}
            <span>No shoes</span>
            <small>{w.shoes === 'bare' ? '✓ Selected' : 'Remove pair'}</small>
          </button>
        )}
        {!query && (group === 'Saved' || group === 'My pieces') ? (
          list.length ? (
            list.map((c) => (
              <div key={c.design.id} className="savedLab">
                <button
                  onClick={() =>
                    group === 'Saved'
                      ? guard(() => load(c.design, undefined, true))
                      : select(c.design.items[0].id, c)
                  }
                >
                  {c.photo ? <img alt="" src={c.photo} /> : <Bookmark />}
                  <span>
                    {c.design.name}
                    <small>
                      {group === 'Saved' ? 'Open · ' + c.design.items.length + ' pieces' : 'Add to outfit'}
                    </small>
                  </span>
                </button>
                {
                  <button
                    aria-label={'Delete ' + c.design.name}
                    onClick={() =>
                      ask({
                        label: 'Delete saved copy?',
                        detail: c.design.name,
                        actions: [
                          [
                            'Delete',
                            () =>
                              persist(
                                group === 'Saved' ? storage : pieces,
                                localList.filter((x) => x !== c),
                              ),
                          ],
                        ],
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                }
              </div>
            ))
          ) : (
            <p className="helper">
              Use {group === 'Saved' ? 'Save design' : 'Save piece'} to start this collection.
            </p>
          )
        ) : !query && sets.length ? (
          sets.map(({ label, img, fn }) => (
            <button key={label} aria-label={label} className="rackCard" onClick={fn}>
              <img src={thumb(img)} alt="" />
              <span>{label}</span>
              <small>＋ Add to outfit</small>
            </button>
          ))
        ) : catalog.length ? (
          catalog.map((id) => (
            <button
              aria-label={title(id)}
              key={id}
              className="rackCard"
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', id)}
              aria-pressed={equipped.includes(id)}
              onClick={() => select(id)}
            >
              {pieceCard(id)}
              <span>{title(id)}</span>
              <small>{equipped.includes(id) ? '✓ Edit piece' : '＋ Add to outfit'}</small>
            </button>
          ))
        ) : (
          <p>{'Try “skirt” or “socks”.'}</p>
        )}
      </div>
    </div>
  )
  const addBar = (
    <div className="quickAdd">
      {Object.entries(targets).map(([key, category]) => (
        <button
          key={key}
          onClick={() => browse(category)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const id = e.dataTransfer.getData('text/plain')
            if (!id || section(id) !== category) return toast('Drop this piece on its matching slot.')
            select(id)
          }}
        >
          <Plus />
          {key}
        </button>
      ))}
    </div>
  )
  function move(i: number, dir: number) {
    const next = structuredClone(d)
    next.items.splice(i + dir, 0, ...next.items.splice(i, 1))
    commit(next)
  }
  const contents = (
    <>
      <label className="designName">
        <span>Design name</span>
        <input
          value={name}
          maxLength={38}
          onChange={(e) =>
            commit(
              {
                ...d,
                name: e.target.value,
              },
              k,
              'rename',
            )
          }
        />
      </label>
      <div className="row2">
        <b>Outfit pieces · {all.length}</b>
        {!!hidden.length && <button onClick={() => hide([])}>Show all · {hidden.length} hidden</button>}
      </div>
      <div className="draftPair">
        <button aria-label="Browse shoes" onClick={() => browse('Shoes')}>
          {pieceCard(w.shoes)}
          <span>
            <small>SHOES</small>
            {w.shoes === 'bare' ? 'No shoes' : title(w.shoes)}
          </span>
        </button>
        {w.shoes !== 'bare' ? (
          <button onClick={removePair}>
            <X />
            Remove shoes
          </button>
        ) : (
          <>
            {pair && (
              <button onClick={restorePair} title={title(pair.id)}>
                <RefreshCcw />
                Restore shoes
              </button>
            )}
            <button onClick={() => browse('Shoes')} aria-label="Add shoes" title="Add shoes">
              <Plus />
              {!pair && 'Add shoes'}
            </button>
          </>
        )}
      </div>
      <div className="layers7">
        {all.map((a, i) => (
          <div key={a.uid} className={a.id === k ? 'chosen' : ''}>
            <button
              aria-label={'Edit ' + label(a.id)}
              aria-pressed={a.id === k}
              onClick={() => choosePiece(a.id)}
            >
              {pieceCard(a.id)}
              <span>
                <small>
                  {String(i + 1).padStart(2, '0')} · {a.slot}
                </small>
                {label(a.id)}
              </span>
              <i
                style={{
                  background: a.finish?.color || a.shade,
                }}
              />
            </button>
            <div className="rowActions">
              {[
                [
                  hidden.includes(a.id) ? EyeOff : Eye,
                  hidden.includes(a.id) ? 'Show' : 'Hide',
                  () => hide(toggle(hidden, a.id)),
                ],
                [
                  locked.includes(a.id) ? Lock : Unlock,
                  locked.includes(a.id) ? 'Unlock' : 'Lock',
                  () => lock(toggle(locked, a.id)),
                ],
                [RefreshCcw, 'Replace', () => browse(section(a.id))],
                [X, 'Remove', () => remove(a.id)],
              ].map(([Icon, v, fn]: any) => (
                <button
                  key={v}
                  title={v + ' ' + label(a.id)}
                  aria-label={v + ' ' + label(a.id)}
                  disabled={locked.includes(a.id) && ['Replace', 'Remove'].includes(v)}
                  onClick={fn}
                >
                  <Icon />
                </button>
              ))}
              <button title="Layer up" disabled={!i} onClick={() => move(i, -1)}>
                <ChevronUp />
              </button>
              <button title="Layer down" disabled={i === all.length - 1} onClick={() => move(i, 1)}>
                <MoveDown />
              </button>
            </div>
          </div>
        ))}
      </div>
      {w.socks && (
        <div className="newRow">
          <button
            onClick={() => {
              choosePiece(w.socks)
              view('Piece')
            }}
          >
            Inspect socks
          </button>
          {w.shoes !== 'bare' && (
            <button onClick={() => hide(toggle(hidden, w.shoes))}>
              {hidden.includes(w.shoes) ? 'Show shoes' : 'Temporarily hide shoes'}
            </button>
          )}
        </div>
      )}
      <div className="sub">Add to outfit</div>
      {addBar}
      <div className="newRow">
        <button disabled={saving} onClick={() => save(true)}>
          Save as copy
        </button>
        <button onClick={leave}>Discard</button>
      </div>
    </>
  )
  const inspect = k ? (
    <>
      <div className="active7">
        <b>{dressCuts.includes(k) ? title(k) : selected.finish ? 'Edit piece' : label(k)}</b>
        <button disabled={saving} onClick={() => save(false, true)}>
          Save piece
        </button>
      </div>
      {locked.includes(k) ? (
        <button className="border wide" onClick={() => lock(toggle(locked, k))}>
          Unlock to edit
        </button>
      ) : (
        <>
          {selected.finish ? (
            <>
              {'layout' in w.colors[k] && (
                <LabDetails
                  id={k}
                  s={w.colors[k]}
                  set={(patch, token) => changePiece((i) => Object.assign(i.finish!, patch), token)}
                />
              )}
              {dressCuts.includes(k) ? (
                <DressDesigner
                  wear={w}
                  id={k}
                  s={w.colors[k]}
                  name={name}
                  photo={thumb}
                  recut={cutDress}
                  rename={(name) => commit({ ...d, name }, k, 'rename')}
                  change={(patch, token) => changePiece((i) => Object.assign(i.finish!, patch), token)}
                />
              ) : (
                <PieceEditor
                  current={k}
                  key={k}
                  l={l}
                  frame={(n) => api.current?.angle(n)}
                  update={(fn, key) =>
                    changePiece((i) => {
                      fn(i.finish!)
                    }, key)
                  }
                  resetExtra={
                    'layout' in w.colors[k]
                      ? () => changePiece((i) => Object.assign(i.finish!, printFinish(i.id)))
                      : undefined
                  }
                />
              )}
            </>
          ) : (
            <>
              {k === 'Tie' && (
                <Choice
                  entries={ties.slice(1)}
                  selected={w.tie}
                  pick={(v) => changePiece((i) => (i.attachment = v))}
                />
              )}
              <Colors
                label={
                  k === 'Tie' ? 'Tie color' : k === 'Bag' ? 'Bag' : k === 'Nails' ? 'Nail polish' : 'Metal'
                }
                value={selected.shade!}
                set={(v) => changePiece((i) => (i.shade = v), 'dye')}
              />
              <button
                className="border wide"
                onClick={() =>
                  changePiece((i) =>
                    Object.assign(i, {
                      ...instance(i.id),
                      uid: i.uid,
                    }),
                  )
                }
              >
                Reset piece
              </button>
            </>
          )}
          <div className="newRow">
            <button onClick={() => browse(section(k))}>Replace</button>
            <button onClick={() => remove(k)}>Remove</button>
          </div>
        </>
      )}
      <div className="sub">Add to outfit</div>
      {addBar}
    </>
  ) : (
    contents
  )
  return (
    <dialog
      ref={dialog}
      className={
        'outfitLab seven ' +
        (page === 'Browse' ? 'browsing' : 'editing') +
        (left ? ' noLeft' : '') +
        (right ? ' noRight' : '')
      }
      aria-label="Outfit Lab"
      onKeyDown={onKey}
      onPointerUp={finish}
      onKeyUp={(e) => {
        if (e.target instanceof HTMLInputElement && e.target.type === 'range') finish()
      }}
      onBlur={finish}
      onCancel={(e) => {
        e.preventDefault()
        if (confirm) ask(null)
        else leave()
      }}
      style={
        {
          '--lab-height': height + 'dvh',
        } as React.CSSProperties
      }
    >
      <div className="labHead">
        <div className="labWord">
          <Scissors />
          <span>Outfit Lab</span>
        </div>
        <button
          className="desktop7"
          onClick={() => collapse(!left)}
          title="Toggle catalog"
          aria-label="Toggle catalog"
        >
          <PanelLeft />
        </button>
        <button aria-label="Undo design edit" disabled={!before.current.length} onClick={() => history()}>
          <Undo2 />
        </button>
        <button aria-label="Redo design edit" disabled={!after.current.length} onClick={() => history(false)}>
          <Redo2 />
        </button>
        <div className="labSpacer" />
        <button
          aria-label="Load outfit file"
          title="Load outfit file"
          onClick={() => importer.current?.click()}
        >
          <Upload />
        </button>
        <input
          hidden
          ref={importer}
          type="file"
          accept=".json"
          aria-label="Outfit JSON"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              if (file.size > 500000) throw Error()
              read(await file.text(), file.name.replace(/\.json$/i, '').slice(0, 38))
            } catch {
              toast('Choose a valid outfit JSON under 500 KB.')
            }
          }}
        />
        <button
          aria-label="Download outfit"
          title="Download outfit"
          onClick={() =>
            saveFile(
              new Blob([JSON.stringify(d, null, 2)], {
                type: 'application/json',
              }),
              fileName + '.json',
            )
          }
        >
          <Download />
        </button>
        <button
          aria-label="Save design"
          title="Save design"
          onClick={() => save()}
          disabled={saving}
          className="border"
        >
          <Bookmark />
          <span>{saving ? 'Saving…' : 'Save design'}</span>
        </button>
        <button
          aria-label="Apply to model"
          disabled={!canApply}
          title={'Apply to ' + look.name}
          className="primary"
          onClick={finishLook}
        >
          <Check />
          <span>Apply to model</span>
        </button>
        <button className="desktop7" aria-label="Toggle inspector" onClick={() => fold(!right)}>
          <PanelRight />
        </button>
        <button aria-label="Close Outfit Lab" title="Close Outfit Lab" onClick={leave}>
          <X />
        </button>
      </div>
      {rack}
      <div className="product">
        <Product
          mode={mode}
          look={previewActor}
          k={k}
          stage={studio}
          api={api}
          ids={visible.ids}
          batch={batch}
          ready={ready}
          explode={explode}
        />
        <div className="labMode">
          {['Piece', 'Outfit', 'Try on'].map((n, i) => {
            const Icon = [Shirt, Layers, UserRound][i]
            return (
              <button key={n} aria-pressed={mode === n} onClick={() => switchMode(n)}>
                <Icon />
                {n}
              </button>
            )
          })}
        </div>
        <div className="productName">
          <small>Editing outfit</small>
          <strong>{name || 'Untitled'}</strong>
          <span>
            {dirty ? 'Unsaved · ' : ''}
            {all.length} {all.length === 1 ? 'piece' : 'pieces'}
          </span>
          <span>Apply to {look.name}</span>
        </div>
        <button className="target7" onClick={() => go('Edit')}>
          {k ? label(k) : 'Outfit contents'}
        </button>
        {mode === 'Outfit' && !!all.length && (
          <button className="explode" aria-pressed={explode} onClick={() => split(!explode)}>
            {explode ? 'Reassemble' : 'Exploded view'}
          </button>
        )}
        {mode === 'Piece' && k && (
          <button className="complete" onClick={() => switchMode('Outfit')}>
            {small && <img src={small} alt="" />}View complete outfit
          </button>
        )}
        {mode === 'Try on' && (
          <button className="explode" onClick={() => go('Fitting')}>
            {actor.name} · Poses
          </button>
        )}
        {(!all.length ||
          (mode === 'Outfit' && !visible.ids.length) ||
          (mode === 'Try on' && !!missing.length)) && (
          <div className="empty7">
            <h2>
              {mode === 'Try on'
                ? 'Finish your outfit'
                : all.length
                  ? 'All pieces hidden'
                  : 'Start with any piece'}
            </h2>
            <button
              className="border"
              onClick={() => (mode === 'Try on' ? needBase(() => {}) : all.length ? hide([]) : go('Browse'))}
            >
              {mode === 'Try on' ? 'Add opaque base' : all.length ? 'Show all' : 'Browse collection'}
            </button>
          </div>
        )}
      </div>
      <div className="labSwitch">
        <button
          className="grip7"
          aria-label="Resize preview"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              resize(clamp(((e.clientY - 50) / innerHeight) * 100, 28, 58))
          }}
        >
          ↕
        </button>
        {['Browse', 'Contents', 'Edit', ...(mode === 'Try on' ? ['Fitting'] : [])].map((n) => (
          <button key={n} aria-pressed={page === n} onClick={() => go(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="labPanel" ref={tools}>
        <div className="panelTabs">
          {['Contents', 'Edit', ...(mode === 'Try on' ? ['Fitting'] : [])].map((n) => (
            <button aria-pressed={tab === n} key={n} onClick={() => go(n)}>
              {n === 'Contents'
                ? 'Contents · ' + all.length
                : n === 'Edit' && ['skirt', 'college'].includes(k)
                  ? 'Edit skirt'
                  : n}
            </button>
          ))}
        </div>
        {tab === 'Fitting' && mode === 'Try on' ? (
          <>
            <div className="row2">
              <b>Preview model</b>
              <span>Apply to {look.name}</span>
            </div>
            <div className="selectWrap">
              <select aria-label="Preview model" value={model} onChange={(e) => cast(+e.target.value)}>
                {castOrder.map(({ m, i }) => (
                  <option key={i} value={i}>
                    {i === look.id ? look.name : m.name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
            <div className="sub">Poses</div>
            <PoseCards
              s={studio}
              mini
              fit={() => api.current?.angle('Fit')}
              change={(p) => {
                const playhead =
                  p.paused && !studio.paused && p.pose === undefined && p.playhead === undefined
                    ? api.current?.position()
                    : undefined
                pose((a) => ({
                  ...a,
                  ...p,
                  ...(playhead === undefined
                    ? {}
                    : {
                        playhead,
                      }),
                }))
              }}
            />
            <div className="sub">Lighting</div>
            <Choice
              entries={lights}
              selected={studio.light}
              pick={(light) =>
                pose({
                  ...studio,
                  light,
                })
              }
            />
          </>
        ) : tab === 'Edit' ? (
          inspect
        ) : (
          contents
        )}
      </div>
      {note && (
        <div className="labNote" role="status">
          {note}
        </div>
      )}
      {confirm && (
        <div className="labConfirm">
          <div role="alertdialog" aria-label={confirm.label}>
            <h2>{confirm.label}</h2>
            <p>{confirm.detail}</p>
            <div className="decisions">
              <button className="border" autoFocus onClick={() => ask(null)}>
                Cancel
              </button>
              {confirm.actions.map(([label, action]) => (
                <button
                  key={label}
                  className="primary"
                  onClick={() => {
                    ask(null)
                    action()
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
