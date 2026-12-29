import { baseLook } from './session'
import { modelName } from './catalog'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  Undo2,
  Redo2,
  Bookmark,
  Check,
  BookmarkPlus,
  CloudCheck,
  Sun,
  Moon,
  UserRound,
  ScanFace,
  PersonStanding,
  Waves,
  Brush,
  Shirt,
  Aperture,
  Pencil,
  PanelRightOpen,
  PanelRightClose,
  X,
  Heart,
  Trash2,
  Copy,
  Download,
  Upload,
  Columns2,
  Plus,
  BadgeHelp,
  ArrowRight,
  FileJson,
  SlidersHorizontal,
} from 'lucide-react'
import { Viewport, type StageHandles } from './Stage'
import { Inspector } from './Inspector'
import {
  canRedo,
  canUndo,
  edit,
  finish,
  history,
  stash,
  store,
  encode,
  parse,
  load,
  type Saved,
} from './session'
import { type Look, type Frame, active, piece, swatches, clamp, stage0 } from './catalog'
import './style.css'
import './mirror.css'
import './maison.css'
import './couture.css'
import { OutfitLab } from './OutfitLab'
import { modelAge } from './catalog'
import { select } from './session'
import { Box, Scissors, ChevronLeft, ChevronRight, GraduationCap } from 'lucide-react'
import { poses, models } from './catalog'
import { Sparkles, Footprints } from 'lucide-react'
import { wear } from './catalog'
import { assetUrl } from './assets'
import './fitting.css'
import './portrait.css'
import './unified.css'
import { place } from './setting'
import { labels } from './Identity'
import { MirrorPanel, type Pair } from './StyleMe'
import { outfitJSON, privatize, beginProfile } from './session'
import { items, fits } from './catalog'
const tabs = {
  Models: UserRound,
  Face: ScanFace,
  Body: PersonStanding,
  Hair: Waves,
  Makeup: Brush,
  Wardrobe: Shirt,
  'Style Me': Sparkles,
  Studio: Aperture,
}
function uniqueId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}
function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[<>:"/\\|?*]/g, '-')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 25000)
}
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      aria-label={title}
    >
      <article>
        <div className="insHead">
          <h1>{title}</h1>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  )
}
function App() {
  const [lab, openLab] = useState('')
  const [tab, setTab] = useState('Models'),
    [initial, start] = useState(''),
    [photo, shoot] = useState(false),
    [full, fullscreen] = useState(false),
    [modal, popup] = useState(''),
    [naming, rename] = useState(''),
    [ids, mark] = useState<string[]>([]),
    [star, only] = useState(false)
  const [shoeTray, openTray] = useState(false)
  const [collections, showCollections] = useState(false)
  const collectionRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!collections) return
    const close = (e: PointerEvent) => {
      if (!collectionRef.current?.contains(e.target as Node)) showCollections(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') showCollections(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [collections])
  const tray = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!shoeTray) return
    const close = (e: PointerEvent) => {
      if (!tray.current?.contains(e.target as Node)) openTray(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openTray(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [shoeTray])
  const [theme, dark] = useState(() => {
    try {
      return localStorage.getItem('maison.theme') === 'night'
    } catch {
      return false
    }
  })
  const [saved, setSaved] = useState(true),
    [working, wait] = useState(false),
    [message, notify] = useState(''),
    [ab, compare] = useState<[Look, Look]>()
  const [split, divide] = useState(-1),
    [pins, lock] = useState<string[]>([]),
    [allowed, shoes] = useState<string[]>([])
  const mirror = (pair: Pair, keep: string[], choices: string[]) => {
    compare(pair)
    lock(keep)
    shoes(choices)
    divide(-1)
    sheet.current?.scrollTo(0, 0)
  }
  const [opened, expand] = useState(true),
    [size, setSize] = useState(42)
  const sheet = useRef<HTMLDivElement>(null),
    top = useRef(0),
    input = useRef<HTMLInputElement>(null),
    title = useRef<HTMLInputElement>(null),
    target = useRef<StageHandles>(null),
    timer = useRef(0)
  const { draft: d, revision, storageError } = store(),
    l = d.frame.look,
    w = l.wear
  const toast = (str: string) => {
    notify(str)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 3200)
  }
  useEffect(() => {
    if (!revision) return
    setSaved(false)
    const id = setTimeout(() => {
      stash()
      setSaved(true)
    }, 320)
    return () => clearTimeout(id)
  }, [revision])
  useEffect(() => {
    const page = () => stash(target.current?.current())
    const resize = () => {
      if (innerWidth <= 760 && innerHeight > innerWidth) expand(true)
    }
    window.addEventListener('resize', resize)
    const kb = (e: KeyboardEvent) => {
      if (lab) return
      if (e.key === 'Escape') {
        if (modal) popup('')
        else if (ab) compare(undefined)
        else if (full) fullscreen(false)
        else if (photo) shoot(false)
      }
      if (e.target instanceof HTMLInputElement || modal) return
      if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        history(!e.shiftKey && e.key.toLowerCase() === 'z')
      }
      if (!ab && (e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        popup('Save look')
        rename(d.title)
      }
    }
    window.addEventListener('pagehide', page)
    window.addEventListener('keydown', kb)
    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('pagehide', page)
      window.removeEventListener('keydown', kb)
    }
  }, [full, modal, ab, photo, d.title, lab])
  function switchTheme() {
    dark(!theme)
    try {
      localStorage.setItem('maison.theme', theme ? 'day' : 'night')
    } catch {
      toast('Theme is temporary in this browser.')
    }
  }
  function frame(k: string) {
    if (!d.frame.stage.locked) target.current?.frame(k)
  }
  function go(n: string, k = '') {
    compare(undefined)
    setTab(n)
    start(k)
    shoot(false)
    expand(true)
    sheet.current?.scrollTo(0, 0)
    if (size < 27) setSize(42)
    if (n === 'Wardrobe' && k && piece(k)?.slot === 'Shoes') return frame('Shoes')
    if (n === 'Style Me' && d.frame.camera.zoom > 1.8) {
      frame('Fit')
      return
    }
    if (
      n === 'Models' ||
      n === 'Style Me' ||
      (n === 'Wardrobe' && tab !== 'Face' && tab !== 'Hair' && tab !== 'Makeup')
    )
      return
    if (['Hair', 'Face', 'Makeup'].includes(n)) frame(n)
    else if (tab !== n || k) frame('Fit')
  }
  function camera() {
    compare(undefined)
    setTab('Studio')
    expand(true)
    start('')
    sheet.current?.scrollTo(0, 0)
    shoot(true)
  }
  function openSave() {
    if (ab) return toast('Exit comparison before saving.')
    rename(d.title)
    popup('Save look')
  }
  function saveJson(frame: Frame, name: string) {
    const blob = new Blob([d.person ? outfitJSON(frame) : encode(frame, name)], {
      type: 'application/json',
    })
    download(URL.createObjectURL(blob), name + '.json')
  }
  async function save() {
    if (!target.current?.ready()) {
      toast('Please wait for the model to load.')
      return
    }
    wait(true)
    try {
      const frame = structuredClone(d.frame)
      frame.camera = target.current.current()
      const image = await target.current.save('thumb'),
        name = naming.trim() || 'Untitled look'
      edit((t) => {
        t.title = name
        t.frame.camera = frame.camera
        t.saved.unshift({
          rev: d.person?.revision,
          uid: uniqueId(),
          title: name,
          image,
          frame,
          star: false,
        })
      })
      stash()
      popup('')
      toast(
        store.getState().storageError
          ? 'Saved in memory. Export JSON to keep this look.'
          : 'Saved to My Looks',
      )
    } catch (e) {
      toast((e as Error).message)
    } finally {
      wait(false)
    }
  }
  async function output(k: string, format?: string, alpha?: boolean, small?: boolean) {
    if (!target.current || working) return
    wait(true)
    try {
      const url = await target.current.save(k, format, alpha, small)
      download(
        url,
        (d.title || 'Mirelle') + (k === 'sheet' ? ' - Lookbook' : k === 'ab' ? ' - Comparison' : '') + '.png',
      )
      toast('PNG ready')
    } catch (e) {
      toast((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function resetAll() {
    edit((t) => {
      t.frame.look = baseLook(l.id)
      t.base = baseLook(l.id)
      t.frame.stage = stage0()
    })
    target.current?.frame('Fit')
    popup('')
    go('Models')
  }
  function openSaved(v: Saved) {
    if (d.person) {
      if (!active(v.frame.look.wear).every((k) => fits(l.id, k)))
        return toast('This look requires a different starting frame.')
      edit((t) => {
        t.frame.look.wear = structuredClone(v.frame.look.wear)
        t.frame.stage = structuredClone(v.frame.stage)
        t.frame.camera = structuredClone(v.frame.camera)
        t.title = v.title
      })
    } else load(v.frame, v.title)
    popup('')
    compare(undefined)
    setTab('Models')
    start('')
    shoot(false)
    sheet.current?.scrollTo(0, 0)
  }
  const themeButton = (
    <button
      title={theme ? 'Light interface' : 'Dark interface'}
      aria-label="Toggle theme"
      onClick={switchTheme}
    >
      {theme ? <Sun /> : <Moon />}
    </button>
  )
  const current = active(w)[0],
    pix = w.colors[current]
  function selectForCompare(id: string) {
    mark(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids.slice(-1), id])
  }
  const a = ids.map((id) => d.saved.find((v) => v.uid === id)).filter(Boolean) as Saved[]
  const stageStyle = {
    '--sheet': size + '%',
  } as React.CSSProperties
  return (
    <div
      className={'atelier' + (theme ? ' dark' : '') + (full ? ' full' : '') + (opened ? '' : ' closed')}
      style={stageStyle}
    >
      <input
        ref={input}
        type="file"
        hidden
        accept=".json,application/json"
        aria-label="Load look file"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          e.target.value = ''
          try {
            if (f.size > 500000) throw Error('Choose a look file under 500 KB.')
            const v = parse(await f.text())
            if (v.outfit) {
              edit((t) => {
                t.frame.look.wear = structuredClone(v.frame.look.wear)
              })
            } else {
              if (v.personal) beginProfile(v.frame.look.id)
              else if (d.person) {
                if (
                  !confirm(
                    'Open this complete model as a separate draft? Unsaved changes to the current draft will be lost.',
                  )
                )
                  return
                beginProfile(v.frame.look.id)
              } else if (v.frame.look.faceMap) privatize()
              load(v.frame, v.title)
            }
            if (v.personal)
              edit((t) => {
                t.targets = v.targets!
              })
            popup('')
            compare(undefined)
            setTab('Models')
            toast('Look imported')
          } catch (e) {
            toast((e as Error).message)
          }
        }}
      />
      {lab && (
        <OutfitLab
          initial={lab}
          look={l}
          stage={d.frame.stage}
          close={() => openLab('')}
          name={d.title !== 'Untitled look' ? d.title : undefined}
          apply={(wear, name) => {
            edit((t) => {
              t.frame.look.wear = structuredClone(wear)
              if (
                name.trim() &&
                !['Current look', 'Untitled outfit'].includes(name) &&
                wear.colors[wear.dress]?.atelier
              )
                t.title = name.slice(0, 48)
            })
            openLab('')
            go('Wardrobe', wear.dress || wear.top)
            target.current?.frame('Fit')
            toast('Outfit applied to ' + l.name)
          }}
        />
      )}
      <header>
        <div className="wordmark" aria-label="MIRÉLLE Maison">
          <span>MIRÉLLE</span>
          <em>MAISON</em>
        </div>
        <div className="studios">
          <button aria-pressed="true" onClick={() => go('Models')}>
            <Box />
            3D Studio
          </button>
          <button onClick={() => openLab(current)}>
            <Scissors />
            Outfit Lab
          </button>
        </div>
        <button
          aria-label="Design a dress"
          title="Design a dress"
          className="coutureGo"
          onClick={() => openLab('@dress')}
        >
          <Scissors /> <span>Design a dress</span>
        </button>
        <div className="title">
          <div>
            <input
              aria-label="Look name"
              ref={title}
              value={d.title}
              maxLength={48}
              onChange={(e) => edit((t) => (t.title = e.target.value), 'title')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={() => {
                if (!d.title.trim()) edit((t) => (t.title = 'Untitled look'))
                finish()
              }}
              style={{
                width: clamp(d.title.length * 7.7 + 6, 80, 210),
              }}
            />
            <button aria-label="Edit name" onClick={() => title.current?.select()}>
              <Pencil size={13} />
            </button>
          </div>
          <small>
            <CloudCheck size={15} />
            {storageError
              ? 'Storage full'
              : d.person && !d.person.persist
                ? 'Private draft'
                : saved
                  ? 'Saved locally'
                  : 'Saving…'}
          </small>
        </div>
        <div className="headActions">
          <button aria-label="Undo" title="Undo" disabled={!canUndo()} onClick={() => history()}>
            <Undo2 />
          </button>
          <button aria-label="Redo" title="Redo" disabled={!canRedo()} onClick={() => history(false)}>
            <Redo2 />
          </button>
          <i className="divider" />
          <button
            className="myLooks"
            aria-label="My Looks"
            onClick={() => {
              popup('My Looks')
              mark([])
              only(false)
            }}
          >
            <Bookmark />
            <span>My Looks</span>
          </button>
          <button className="primary" aria-label="Save Look" onClick={openSave} disabled={working}>
            <BookmarkPlus />
            <span>Save Look</span>
          </button>
        </div>
      </header>
      <nav>
        {Object.entries(tabs).map(([n, Icon]) => (
          <button
            key={n}
            className={(tab === 'Profile' ? 'Models' : tab) === n ? 'active' : ''}
            aria-pressed={(tab === 'Profile' ? 'Models' : tab) === n}
            onClick={() => go(n)}
          >
            <Icon />
            <span>{n === 'Studio' ? 'Poses' : labels[n] || n}</span>
          </button>
        ))}
        <div className="navFoot">
          {themeButton}
          <button aria-label="Studio guide" onClick={() => popup('Studio guide')}>
            <BadgeHelp />
          </button>
        </div>
      </nav>
      <main>
        <Viewport
          target={target}
          go={go}
          full={full}
          toggle={() => fullscreen(!full)}
          ab={ab}
          split={split}
          divide={divide}
          tab={tab}
          endAB={() => compare(undefined)}
          saveAB={() => output('ab')}
          options={camera}
          portrait={photo}
        />
        {!full && !ab && !place(d.frame.stage.pose) && !['Face', 'Hair', 'Body', 'Makeup'].includes(tab) && (
          <div className="quick">
            <span>{piece(current).title}</span>
            {['Garnet', 'Emerald', 'Midnight', 'Ivory', 'Onyx'].map((n) => (
              <button
                className={pix.color === swatches[n] ? 'active' : ''}
                key={n}
                aria-label={'Quick ' + n}
                title={n}
                style={{
                  backgroundColor: swatches[n],
                }}
                onClick={() => edit((t) => (t.frame.look.wear.colors[current].color = swatches[n]))}
              />
            ))}
            <button aria-label="Edit outfit" title="Edit outfit" onClick={() => go('Wardrobe', current)}>
              <SlidersHorizontal />
            </button>
          </div>
        )}
        {!full && !ab && !['Face', 'Hair', 'Makeup', 'Body'].includes(tab) && (
          <div className={'suite' + (place(d.frame.stage.pose) ? ' onSet' : '')}>
            <small>FITTING ROOM · {modelAge(l)} YRS</small>
            <strong>{l.name || modelName(l.id)}</strong>
            <div className="posePicker">
              {[-1, 0, 1].map((i) => (
                <button
                  key={i}
                  aria-label={i === 0 ? 'Pose library' : i === 1 ? 'Next pose' : 'Previous pose'}
                  onClick={() => {
                    if (!i) return go('Studio')
                    if (
                      place(d.frame.stage.pose) ||
                      place(poses[(poses.indexOf(d.frame.stage.pose) + i + poses.length) % poses.length])
                    )
                      frame('Fit')
                    edit((t) => {
                      const v = t.frame.stage
                      v.pose = poses[(poses.indexOf(v.pose) + i + poses.length) % poses.length]
                      v.playhead = 0
                      v.paused = v.pose === 'Fitting' || matchMedia('(prefers-reduced-motion:reduce)').matches
                    })
                  }}
                >
                  {i === 0 ? d.frame.stage.pose : i === 1 ? <ChevronRight /> : <ChevronLeft />}
                </button>
              ))}
            </div>
            <div className="settingJump">
              {(['Table', 'Floor'] as const).map((group) => (
                <button
                  key={group}
                  aria-pressed={place(d.frame.stage.pose) === group}
                  onClick={() => go('Studio', group)}
                >
                  {group}
                </button>
              ))}
            </div>
            <button className="actionsJump" onClick={() => go('Studio', 'actions')} aria-label="Open actions">
              <Play size={12} fill="currentColor" aria-hidden="true" /> Actions
            </button>
            {!d.person && (
              <div className="posePicker casting" title="Switch models and keep this outfit">
                {[-1, 0, 1].map((dir) => (
                  <button
                    key={dir}
                    aria-label={
                      dir === 0
                        ? 'Browse models'
                        : dir > 0
                          ? 'Next model in outfit'
                          : 'Previous model in outfit'
                    }
                    onClick={() => {
                      if (!dir) return go('Models')
                      edit((t) => select(t, (t.frame.look.id + models.length + dir) % models.length, true))
                    }}
                  >
                    {!dir ? 'Same outfit' : dir < 0 ? <ChevronLeft /> : <ChevronRight />}
                  </button>
                ))}
              </div>
            )}
            <div className="footQuick" ref={tray}>
              <button
                title="Open shoe collection"
                aria-label="Choose shoes"
                onClick={() => go('Wardrobe', w.shoes)}
              >
                <Footprints />
                Shoes
              </button>
              <button
                aria-label={
                  w.shoes !== 'bare' ? 'Remove shoes' : w.previousShoes ? 'Restore shoes' : 'Add shoes'
                }
                title={
                  w.shoes !== 'bare'
                    ? 'Remove ' + piece(w.shoes).title
                    : w.previousShoes
                      ? 'Restore ' + piece(w.previousShoes).title
                      : 'Choose a pair'
                }
                onClick={() => {
                  const next = w.shoes !== 'bare' ? 'bare' : w.previousShoes
                  if (!next) return go('Wardrobe', 'bare')
                  edit((t) => wear(t.frame.look.wear, next))
                  toast(next === 'bare' ? 'Shoes removed' : piece(next).title + ' restored')
                }}
              >
                {w.shoes !== 'bare' ? <X /> : w.previousShoes ? <Rotate /> : <Plus />}
                {w.shoes !== 'bare' ? 'Remove' : w.previousShoes ? 'Restore' : 'Add'}
              </button>
              <button
                aria-label="Quick shoe picker"
                aria-expanded={shoeTray}
                title="Add or change shoes"
                onClick={() => openTray(!shoeTray)}
              >
                {shoeTray ? <X /> : <Plus />}
              </button>
              {shoeTray && (
                <div className="shoeTray" role="group" aria-label="Quick pairs">
                  <strong>{w.shoes === 'bare' ? 'Add shoes' : 'Change shoes'}</strong>
                  <div>
                    {items
                      .filter((p) => p.slot === 'Shoes' && fits(l.id, p.id))
                      .map((p) => (
                        <button
                          key={p.id}
                          aria-pressed={w.shoes === p.id}
                          title={p.title}
                          onClick={() => {
                            edit((d) => wear(d.frame.look.wear, p.id))
                            openTray(false)
                            toast(p.id === 'bare' ? 'Shoes removed' : p.title)
                          }}
                        >
                          <img src={assetUrl('./previews/' + p.id + '.webp')} alt="" />
                          <span>{p.id === 'bare' ? 'No shoes' : p.title}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
            <div className="collectionSwitch" ref={collectionRef}>
              <button
                className="showEdits"
                aria-expanded={collections}
                onClick={() => showCollections(!collections)}
              >
                <Shirt /> Collections <ChevronRight />
              </button>
              {collections && (
                <div className="miniCollections" onClick={() => showCollections(false)}>
                  {
                    <>
                      {' '}
                      <div className="editJump">
                        <button
                          onClick={() => {
                            go('Wardrobe', 'Nurse edit')
                            frame('Fit')
                          }}
                        >
                          Nurse edit
                        </button>
                        <button
                          onClick={() => {
                            go('Wardrobe', 'Stocking looks')
                            frame('Fit')
                          }}
                        >
                          Stocking looks
                        </button>
                      </div>
                      <button
                        className="academyJump runwayJump"
                        onClick={() => {
                          go('Wardrobe', 'Runway')
                          frame('Fit')
                        }}
                      >
                        <Sparkles /> Runway
                      </button>
                      <button
                        className="academyJump eveningJump"
                        onClick={() => {
                          go('Wardrobe', 'Evening')
                          frame('Fit')
                        }}
                      >
                        <Sparkles /> Evening
                      </button>
                      <button
                        className="academyJump lanka"
                        onClick={() => {
                          go('Wardrobe', 'Sri Lanka')
                          frame('Fit')
                        }}
                      >
                        <Shirt />
                        Sri Lanka
                      </button>
                      <button
                        className="academyJump"
                        onClick={() => {
                          go('Wardrobe', 'Tokyo')
                          frame('Fit')
                        }}
                      >
                        <GraduationCap />
                        Tokyo
                      </button>
                    </>
                  }{' '}
                </div>
              )}
            </div>
            <button className="academyJump tailorJump" onClick={() => openLab(current)}>
              <Scissors /> Edit outfit
            </button>
          </div>
        )}
        {!full && (
          <button className="fold" title="Toggle inspector" onClick={() => expand(!opened)}>
            {opened ? <PanelRightClose /> : <PanelRightOpen />}
          </button>
        )}
      </main>
      <aside>
        <button
          aria-label="Resize controls"
          className="handle"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            top.current = e.clientY
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const dy = top.current - e.clientY
              top.current = e.clientY
              setSize((n) => clamp(n + (dy / innerHeight) * 100, 20, Math.min(67, 100 - 31000 / innerHeight)))
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
              setSize((n) =>
                clamp(n + (e.key === 'ArrowUp' ? 5 : -5), 20, Math.min(67, 100 - 31000 / innerHeight)),
              )
          }}
        >
          <i />
        </button>
        <div ref={sheet} className="scroll">
          {ab ? (
            <div className="comparePanel">
              <h1>Compare looks</h1>
              <p className="helper">
                Both looks share the same camera, pose and light. Drag either model to turn them together.
              </p>
              <MirrorPanel
                ab={ab}
                pins={pins}
                allowed={allowed}
                set={compare}
                split={split}
                divide={divide}
              />
              <button className="primary wide" onClick={() => output('ab')} disabled={working}>
                <Download />
                Export comparison
              </button>
              <button className="border wide" onClick={() => compare(undefined)}>
                Return to editing
              </button>
            </div>
          ) : (
            <Inspector
              openLab={openLab}
              go={go}
              compare={mirror}
              key={tab + initial + photo + (tab === 'Models' ? d.person?.uid || '' : '')}
              tab={tab}
              initial={initial}
              frame={photo ? (k) => target.current?.frame(k) : frame}
              photo={photo}
              download={output}
              rest={
                <>
                  <button
                    className="wide border"
                    onClick={() =>
                      saveJson(
                        {
                          ...d.frame,
                          camera: target.current?.current() || d.frame.camera,
                        },
                        d.title,
                      )
                    }
                  >
                    <Download />
                    {d.person ? 'Export outfit only' : 'Export look JSON'}
                  </button>
                  <button className="wide border" onClick={() => input.current?.click()}>
                    <Upload />
                    Import look JSON
                  </button>
                  <button className="wide border" onClick={() => popup('Studio guide')}>
                    <BadgeHelp />
                    Studio guide
                  </button>
                  <button className="wide border" onClick={switchTheme}>
                    {theme ? <Sun /> : <Moon />}Switch interface
                  </button>
                </>
              }
            />
          )}
        </div>
        {!ab && tab === 'Models' && (
          <div className="continue">
            <button className="primary wide" onClick={() => go('Face')}>
              Customize {l.name.slice(0, 18)}
              <ArrowRight />
            </button>
          </div>
        )}
      </aside>
      {modal && (
        <Modal title={modal} close={() => popup('')}>
          {modal === 'Save look' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <p>
                {d.person && !d.person.persist
                  ? 'Save to this private draft. To keep it after closing, save your profile in My Avatar.'
                  : 'Save this model, clothes, lighting and camera on this device.'}
              </p>
              <input
                autoFocus
                aria-label="Saved look name"
                className="text"
                maxLength={48}
                value={naming}
                onChange={(e) => rename(e.target.value)}
              />
              <button className="primary wide" disabled={working}>
                {working ? 'Rendering…' : 'Save to My Looks'}
              </button>
            </form>
          ) : modal === 'My Looks' ? (
            <>
              <div className="tools">
                <button className={star ? 'on' : ''} onClick={() => only(!star)}>
                  <Heart />
                  Favorites
                </button>
                <button onClick={() => input.current?.click()}>
                  <Upload />
                  Import
                </button>
                <button
                  onClick={() =>
                    saveJson(
                      {
                        ...d.frame,
                        camera: target.current?.current() || d.frame.camera,
                      },
                      d.title,
                    )
                  }
                >
                  <FileJson />
                  Export
                </button>
              </div>
              {d.saved.length === 0 ? (
                <div className="empty">
                  <Bookmark size={30} />
                  <h2>Keep your first look</h2>
                  <p>Saved outfits appear here. Choose two to compare them side by side.</p>
                  <button className="primary wide" onClick={openSave}>
                    Save current look
                  </button>
                </div>
              ) : (
                <>
                  <div className="tools">
                    <button
                      className="primary wide"
                      disabled={a.length !== 2}
                      onClick={() => {
                        const one = d.person
                            ? {
                                ...structuredClone(l),
                                wear: structuredClone(a[0].frame.look.wear),
                              }
                            : a[0].frame.look,
                          two = a[1].frame.look
                        if (!active(two.wear).every((k) => fits(one.id, k)))
                          return toast('Select two looks that fit the same frame.')
                        mirror(
                          [
                            one,
                            {
                              ...structuredClone(one),
                              wear: structuredClone(two.wear),
                            },
                          ],
                          [],
                          items.filter((i) => i.slot === 'Shoes' && fits(one.id, i.id)).map((i) => i.id),
                        )
                        popup('')
                        target.current?.frame('Fit')
                      }}
                    >
                      <Columns2 />
                      Compare selected ({a.length}/2)
                    </button>
                  </div>
                  {star && !d.saved.some((v) => v.star) && <p>Use the heart to favorite a saved look.</p>}
                  <div className="savedGrid">
                    {d.saved
                      .filter((v) => !star || v.star)
                      .map((v) => (
                        <div className="savedTile" key={v.uid}>
                          <button className="savedPicture" onClick={() => openSaved(v)}>
                            {v.image ? (
                              <img alt={'Load ' + v.title} src={v.image} />
                            ) : (
                              <span>Updated · {v.title}</span>
                            )}
                          </button>
                          <button
                            className={'selectAB' + (ids.includes(v.uid) ? ' on' : '')}
                            aria-label={'Select ' + v.title}
                            onClick={() => selectForCompare(v.uid)}
                          >
                            {ids.includes(v.uid) ? <Check /> : <Plus />}
                          </button>
                          <input
                            className="savedName"
                            aria-label="Rename saved look"
                            value={v.title}
                            maxLength={48}
                            onChange={(e) =>
                              edit(
                                (t) => (t.saved.find((s) => s.uid === v.uid)!.title = e.target.value),
                                'rename' + v.uid,
                              )
                            }
                            onBlur={() => {
                              if (!v.title.trim())
                                edit((t) => (t.saved.find((s) => s.uid === v.uid)!.title = 'Untitled look'))
                              finish()
                            }}
                          />
                          <div className="tools">
                            <button
                              title="Favorite"
                              onClick={() =>
                                edit((t) => (t.saved.find((s) => s.uid === v.uid)!.star = !v.star))
                              }
                            >
                              <Heart fill={v.star ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              title="Duplicate"
                              onClick={() =>
                                edit((t) =>
                                  t.saved.unshift({
                                    ...structuredClone(v),
                                    uid: uniqueId(),
                                    title: (v.title + ' copy').slice(0, 48),
                                  }),
                                )
                              }
                            >
                              <Copy />
                            </button>
                            <button title="Download JSON" onClick={() => saveJson(v.frame, v.title)}>
                              <Download />
                            </button>
                            <button
                              title="Delete"
                              onClick={() => {
                                edit((t) => (t.saved = t.saved.filter((s) => s.uid !== v.uid)))
                                mark(ids.filter((id) => id !== v.uid))
                                toast('Look deleted. Use Undo to restore.')
                              }}
                            >
                              <Trash2 />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="guide">
              <p>
                <b>Outfit Lab</b> Start with the current garment or pick a collection. Edit the cut, fabric
                and trims. View the piece alone or try the full outfit, then choose Apply to model. Save an
                outfit file to reuse it on another model.
              </p>
              <p>
                <b>My Avatar</b> Set an adult appearance between 23 and 60. Use Same outfit to compare the fit
                across models. Choose Poses for lighting and Ultra quality.
              </p>
              <p>
                <b>Sri Lanka</b> Choose one school uniform, four nursing looks or four teacher styles. Tokyo has twelve
                Japanese looks. Academy has six more styles. Tap an equipped item to edit its fabric. Remove
                outfit switches to a fitted tee and shorts. Dress again restores the outer look.
              </p>
              <p>
                <b>Floor and table</b> Open Poses, then select Floor or Table. Pick a thumbnail to place the
                model. Use Mirror for a second angle, drag to orbit and choose Stand up to clear the
                furniture.
              </p>
              <p>
                <b>New faces</b> In My Avatar, tap New for the latest models. Inspect a face with Portrait, ¾
                view and Profile. Select Keep outfit before changing models to compare the same look.
              </p>
              <p>
                <b>Complete looks</b> Choose Nurse edit or Stocking looks in Wardrobe or Outfit Lab. Pin
                footwear in Wardrobe to keep your current pair or bare feet while browsing presets. Applying a
                draft uses the footwear in the draft.
              </p>
              <p>
                <b>Shoes</b> Use + beside Shoes to swap pairs in the current view. Select Shoes for a
                close-up. Remove and Restore leave socks and stockings in place. In Outfit Lab, use Contents
                to change the draft before applying it.
              </p>
              <p>
                <b>Orbit and zoom</b> Drag to turn the model. Scroll at a detail to zoom. Pan with the right
                or middle mouse button, Shift, Space or two fingers. Hold Alt for fine adjustments. Press Home
                to reset. On a trackpad choose Pan or Zoom on the right, then drag.
              </p>
              <p>
                <b>Actions</b> Pick a motion, then use Play or drag the timeline. Open Sequence to arrange a
                list of up to twelve actions. Use + to append the current action, then use the Play control
                next to Sequence. The order stays in this browser.
              </p>
              <p>
                <b>Inspect details</b> Select a garment or the hair to edit it. Double-click to look closer.
                Double-click the background to fit the whole figure.
              </p>
              <p>
                <b>Compare</b> Hold Compare to reveal the original. Select two saved looks in My Looks for a
                synchronized comparison. Use Ctrl+Z to undo.
              </p>
              <p>
                <b>Keyboard</b> Focus the model and use the arrow keys, +, − or Home. Escape exits focus mode.
                Use Ctrl+S to save a look.
              </p>
              <p>
                Personal drafts stay in memory. Save your profile in My Avatar to reopen it on this device.
              </p>
              <button className="wide border" onClick={resetAll}>
                <Rotate />
                Reset this model
              </button>
            </div>
          )}
          {message && <div className="note">{message}</div>}
        </Modal>
      )}
      {message && !modal && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {working && !modal && (
        <div role="status" className="toast">
          Preparing export…
        </div>
      )}
    </div>
  )
}
import { RotateCcw as Rotate } from 'lucide-react'
createRoot(document.getElementById('root')!).render(<App />)
