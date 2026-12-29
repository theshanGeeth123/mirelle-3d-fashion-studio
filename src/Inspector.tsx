import { bodyModes } from './living'
import { animated as movingPose } from './actions'
import { setting as seatSetting } from './setting'
import { finish as printFinish } from './fabric/catalog'
import { LabDetails } from './fabric/LabDetails'
import { modelName, type Wear } from './catalog'
import { baseLook } from './session'
import { modes } from './behaviour'
import { contourDefaults, figures, chooseFigure, matchFigure, figureKeys } from './figure'
import { tokyo, tokyoOrder, applyTokyo } from './tokyo'
import { edits, editGroups, inGroup, applyEdit } from './edits'
import { PoseCards, Tailor } from './StudioControls'
import {
  edging,
  uniformCut,
  hemPresets,
  sockTop,
  sockLengths,
  sockHem,
  runway,
  applyRunway,
  runwayPiece,
  selectPiece,
} from './couture'
import {
  transferDyes,
  island,
  localGroup,
  applyLook,
  islandGroups,
  islandPiece,
  schoolDress,
  drape,
  displayedLook,
} from './island'
import './figure.css'
import { useEffect, useState, type ReactNode, type CSSProperties } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Heart,
  Minus,
  Plus,
  X,
  Camera,
  Scissors,
  FileDown,
  UserPen,
  Footprints,
  ScanFace,
  Link,
  Unlink,
} from 'lucide-react'
import {
  active,
  foundation,
  toggleOutfit,
  backgrounds,
  clamp,
  conflict,
  cosmetics,
  fabrics,
  fresh,
  gear,
  groups,
  hairColors,
  hairs,
  iris,
  items,
  lights,
  models,
  castOrder,
  latestModels,
  palettes,
  piece,
  poses,
  preset,
  presets,
  slots,
  stage0,
  surface,
  swatches,
  wear,
  applyMakeup,
  type Look,
  type Values,
  type Surface,
  type Stage,
} from './catalog'
import { labels, Identity, FaceGuide, BodySetup, type Go } from './Identity'
import { StyleMe, Cut, Closet, type Pair } from './StyleMe'
import { faceOutline, varyFace } from './variations'
import { sculpt, expression, tones, depth, collections, applyCollection } from './collections'
import { patterns, ties, modelAge, ageValue, startAges, borders } from './catalog'
import { fits, tailored } from './catalog'
import { assetUrl } from './assets'
import { edit, finish, select, store, stylePreset } from './session'
const change = (f: (l: Look) => void, key = '') => edit((d) => f(d.frame.look), key)
export function Slider({
  label,
  value,
  min = -100,
  max = 100,
  def = 0,
  set,
}: {
  label: string
  value: number
  min?: number
  max?: number
  def?: number
  set: (v: number) => void
}) {
  const [local, update] = useState(String(value))
  useEffect(() => update(String(value)), [value])
  const commit = () => {
    const n = clamp(Math.round(+local || 0), min, max)
    if (n !== value) set(n)
    update(String(n))
    finish()
  }
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        aria-label={label + ' value'}
        type="number"
        min={min}
        max={max}
        value={local}
        onChange={(e) => update(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <button
        aria-label={'Reset ' + label}
        onClick={() => {
          set(def)
          finish()
        }}
      >
        <RotateCcw />
      </button>
      <div>
        <button
          aria-label={'Decrease ' + label}
          onClick={() => {
            set(Math.max(min, value - 1))
            finish()
          }}
        >
          <Minus />
        </button>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={value}
          style={
            {
              '--p': ((value - min) * 100) / (max - min) + '%',
              '--df': ((def - min) * 100) / (max - min) + '%',
            } as CSSProperties
          }
          onChange={(e) => set(+e.target.value)}
          onPointerUp={finish}
          onPointerCancel={finish}
          onBlur={finish}
          onKeyUp={finish}
        />
        <button
          aria-label={'Increase ' + label}
          onClick={() => {
            set(Math.min(max, value + 1))
            finish()
          }}
        >
          <Plus />
        </button>
      </div>
    </label>
  )
}
export function Colors({
  label,
  value,
  set,
  colors = Object.values(swatches),
}: {
  label: string
  value: string
  set: (v: string) => void
  colors?: string[]
}) {
  const [hex, show] = useState(value)
  useEffect(() => show(value), [value])
  return (
    <div className="colors">
      <div className="sub">{label}</div>
      <div className="swatches">
        {colors.map((color, i) => {
          const name = Object.keys(swatches).find((n) => swatches[n] === color) || color
          return (
            <button
              key={i}
              aria-pressed={value === color}
              title={name}
              aria-label={name}
              className={value === color ? 'active' : ''}
              style={{
                backgroundColor: color,
              }}
              onClick={() => {
                set(color)
                finish()
              }}
            />
          )
        })}
      </div>
      <div className="hex">
        <input
          type="color"
          aria-label={label + ' color picker'}
          value={value}
          onChange={(e) => set(e.target.value)}
          onBlur={finish}
        />
        <input
          value={hex}
          aria-label={label + ' hex'}
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value
            show(v)
            if (/^#[a-f0-9]{6}$/i.test(v)) set(v)
          }}
          onBlur={() => {
            show(value)
            finish()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        <span>HEX</span>
      </div>
    </div>
  )
}
const preview = (id: string) => assetUrl('./previews/' + id + '.webp')
export function Choice({
  entries,
  selected,
  pick,
}: {
  entries: readonly string[]
  selected: string
  pick: (n: string) => void
}) {
  return (
    <div className="choices">
      {entries.map((n) => (
        <button
          className={n === selected ? 'on' : ''}
          aria-pressed={n === selected}
          key={n}
          onClick={() => pick(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
function Tile({
  id,
  name,
  selected,
  click,
  fav,
}: {
  id: string
  name: string
  selected: boolean
  click: () => void
  fav?: boolean
}) {
  return (
    <div className={'tile' + (selected ? ' selected' : '')}>
      <button aria-pressed={selected} onClick={click}>
        <div className="pic">
          <img src={preview(id)} alt="" />
          {selected && (
            <i>
              <Check size={12} strokeWidth={3} />
            </i>
          )}
        </div>
        <span>{name}</span>
      </button>
      {fav !== undefined && (
        <button
          className="heart"
          aria-label={'Favorite ' + name}
          aria-pressed={fav}
          onClick={() => edit((d) => (d.faves = fav ? d.faves.filter((k) => k !== id) : [...d.faves, id]))}
        >
          <Heart fill={fav ? 'currentColor' : 'none'} />
        </button>
      )}
    </div>
  )
}
function AgeEditor({ l }: { l: Look }) {
  const age = modelAge(l)
  const set = (n: number) =>
    change((t) => {
      t.shape.age = ageValue(n)
    }, 'adult-age')
  return (
    <section className="ageEdit">
      <Slider label="Model age" min={23} max={60} def={startAges[l.id]} value={age} set={set} />
      <div className="ageSteps">
        {[23, 26, 30, 35, 40, 50, 60].map((v) => (
          <button
            key={v}
            aria-label={v + ' years'}
            aria-pressed={age === v}
            onClick={() => {
              set(v)
              finish()
            }}
          >
            {v}
          </button>
        ))}
      </div>
    </section>
  )
}
function Models({ l, frame }: { l: Look; frame: (k: string) => void }) {
  const profiles = store((s) => s.draft.profiles),
    [keep, carry] = useState(false),
    [range, filter] = useState('All'),
    [query, search] = useState(''),
    [byHair, style] = useState('')
  const filters: Record<
    string,
    {
      m: {
        name: string
        hair: string
      }
      i: number
    }[]
  > = {
    All: castOrder,
    New: latestModels,
    'Sri Lanka': castOrder.filter(({ i }) => i >= 6),
    Originals: castOrder.filter(({ i }) => i < 6),
  }
  const list = filters[range].filter(({ i, m }) => {
    const current = i === l.id ? l : profiles[i]
    return (
      (!byHair || (current?.hair ?? m.hair) === byHair) &&
      (m.name + ' ' + (current?.name || '')).toLowerCase().includes(query.toLowerCase().trim())
    )
  })
  return (
    <>
      <div className="castCaption">
        <b>Model library</b>
        <span>
          {modelName(l.id)} · {modelAge(l)} yrs
        </span>
      </div>
      <div className="castRange">
        {Object.keys(filters).map((n) => (
          <button key={n} aria-pressed={range === n} onClick={() => filter(n)}>
            {n} <span>{filters[n].length}</span>
          </button>
        ))}
      </div>
      <div className="switch">
        <button className={!keep ? 'on' : ''} onClick={() => carry(false)}>
          Use model’s look
        </button>
        <button className={keep ? 'on' : ''} onClick={() => carry(true)}>
          Keep outfit
        </button>
      </div>
      <div className="faceViews" role="group" aria-label="Portrait angles">
        <ScanFace aria-hidden="true" />
        {['Portrait', '¾ view', 'Profile', 'Full body'].map((n, i) => (
          <button key={n} onClick={() => frame(['Head front', 'Head ¾', 'Head side', 'Fit'][i])}>
            {n}
          </button>
        ))}
      </div>
      <div className="finder">
        <input
          type="search"
          aria-label="Find model by name"
          placeholder="Find a name"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Filter by hairstyle" value={byHair} onChange={(e) => style(e.target.value)}>
          <option value="">All hairstyles</option>
          {Object.entries(hairs).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      {(!!query || !!byHair) && (
        <div className="sceneCaption">
          <span role="status">
            {list.length === 0 ? 'No matching models' : list.length + ' of ' + filters[range].length}
          </span>
          <button
            onClick={() => {
              search('')
              style('')
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className="grid portraits">
        {list.map(({ m, i }) => (
          <Tile
            key={i}
            id={'m' + i}
            name={l.id === i ? l.name : profiles[i]?.name || m.name}
            selected={l.id === i}
            click={() => {
              if (keep && !active(l.wear).every((k) => fits(i, k)))
                return alert(
                  'This cut is unavailable on the selected frame. Choose Use model’s look for a compatible outfit.',
                )
              if (l.id !== i) edit((d) => select(d, i, keep))
            }}
          />
        ))}
      </div>
      <label className="rename">
        <UserPen size={17} />
        <input
          aria-label="Model display name"
          value={l.name}
          maxLength={32}
          onChange={(e) => change((t) => (t.name = e.target.value), 'display')}
          onBlur={() => {
            if (!l.name.trim()) change((t) => (t.name = modelName(t.id)))
            finish()
          }}
        />
      </label>
    </>
  )
}
function PartEditor({ tab, l, frame }: { tab: string; l: Look; frame: (s: string) => void }) {
  const base = fresh(l.id),
    [linked, link] = useState(true)
  const patch = (k: string, v: number) =>
    change((t) => {
      const n = v - t.shape[k]
      t.shape[k] = v
      if (linked && tab === 'Body') {
        const related: Record<string, string> = {
          hips: 'thigh',
          arm: 'forearm',
          shoulders: 'back',
          leg: 'knee',
          ribs: 'chest',
          footLength: 'footWidth',
        }
        const id = related[k]
        if (id) t.shape[id] = clamp(t.shape[id] + Math.round(n * 0.32), -100, 100)
      }
    }, k)
  const slider = (k: string, name: string, min = -100) => (
    <Slider key={k} label={name} value={l.shape[k]} def={base.shape[k]} min={min} set={(v) => patch(k, v)} />
  )
  if (tab === 'Hair')
    return (
      <>
        <Colors
          label="Hair color"
          colors={hairColors}
          value={l.hairColor}
          set={(v) => change((t) => (t.hairColor = v), 'dye')}
        />
        <div className="faceViews" aria-label="Hair angles">
          {['Front', 'Profile', 'Rear'].map((n) => (
            <button key={n} onClick={() => frame('Hair ' + n.toLowerCase())}>
              {n}
            </button>
          ))}
          <button onClick={() => frame('Hair')}>Close-up</button>
        </div>
        {['straight', 'waves'].includes(l.hair) && (
          <>
            <div className="sub">Hair placement</div>
            <Choice
              entries={['Back', 'One shoulder', 'Both shoulders']}
              selected={
                l.shape.placement <= 0 ? 'Back' : l.shape.placement <= 50 ? 'One shoulder' : 'Both shoulders'
              }
              pick={(n) =>
                change((t) => {
                  t.shape.placement = n === 'Back' ? 0 : n === 'One shoulder' ? 50 : 100
                })
              }
            />
          </>
        )}
        <div className="sub">Hair finish</div>
        <Choice
          entries={['Natural', 'Polished', 'Air dried', 'Sunlit']}
          selected={
            l.shape.highlights === 13
              ? 'Polished'
              : l.shape.highlights === 43
                ? 'Air dried'
                : l.shape.highlights === 74
                  ? 'Sunlit'
                  : l.shape.highlights === 26
                    ? 'Natural'
                    : ''
          }
          pick={(v) =>
            change((t) => {
              const i = ['Natural', 'Polished', 'Air dried', 'Sunlit'].indexOf(v)
              Object.assign(t.shape, {
                volume: [0, -5, 21, 9][i],
                curl: [0, -16, 34, 7][i],
                root: [39, 31, 48, 67][i],
                highlights: [26, 13, 43, 74][i],
                part: [0, 25, -24, 31][i],
              })
            })
          }
        />
        <div className="grid small">
          {Object.keys(hairs).map((k) => (
            <Tile
              key={k}
              id={k}
              name={hairs[k]}
              selected={l.hair === k}
              click={() => change((t) => (t.hair = k))}
            />
          ))}
        </div>
        {slider('hairline', 'Hairline')}
        {slider('part', 'Side part')}
        {slider('curl', 'Curl pattern')}
        {slider('fade', 'Temple fade', 0)}
        {slider('volume', 'Volume', -23)}
        {!['bun', 'coils'].includes(l.hair) && slider('length', 'Length')}
        {['bob', 'fringe', 'curls'].includes(l.hair) && slider('movement', 'Movement', 0)}
        {['straight', 'waves', 'pony', 'braids'].includes(l.hair) && (
          <>
            {slider('placement', 'Back / front')}
            {slider('tuckL', 'Tuck left', 0)}
            {slider('tuckR', 'Tuck right', 0)}
            {slider('shoulder', 'Shoulder spread')}
            {slider('movement', 'Movement', 0)}
            <div className="choices">
              <button
                onClick={() =>
                  change((t) => {
                    t.shape.resettle = (t.shape.resettle + 1) % 100
                    Object.assign(t.shape, {
                      placement: 0,
                      tuckL: 12,
                      tuckR: 9,
                      shoulder: clamp(Math.round(t.shape.shoulders * 0.36), -30, 40),
                      volume: Math.min(t.shape.volume, 12),
                    })
                  })
                }
              >
                Hair fit
              </button>
              <button
                onClick={() =>
                  change((t) => {
                    for (const key of [
                      'placement',
                      'tuckL',
                      'tuckR',
                      'shoulder',
                      'movement',
                      'hairline',
                      'part',
                      'curl',
                      'volume',
                      'length',
                    ])
                      t.shape[key] = base.shape[key]
                  })
                }
              >
                Reset hair
              </button>
            </div>
          </>
        )}
        {slider('root', 'Root depth', 0)}
        {slider('highlights', 'Highlights', 0)}
      </>
    )
  if (tab === 'Makeup')
    return (
      <>
        <div className="sub">Finish</div>
        <Choice
          entries={Object.keys(palettes)}
          selected={
            Object.keys(palettes).find((k) =>
              Object.keys(cosmetics).every((c, i) => l.shape[c] === palettes[k][i]),
            ) || ''
          }
          pick={(n) => change((t) => applyMakeup(t, n))}
        />
        {Object.entries(cosmetics).map(([k, n]) => (
          <div key={k} className="make">
            <Colors
              label={n}
              colors={[
                '#341719',
                '#734130',
                '#bf624a',
                '#a9364c',
                '#dc9581',
                '#921334',
                '#d0a68c',
                '#462034',
              ]}
              value={l.makeup[k]}
              set={(v) => change((t) => (t.makeup[k] = v), k + 'color')}
            />
            {slider(k, n + ' intensity', 0)}
          </div>
        ))}
      </>
    )
  return (
    <>
      {tab === 'Body' && (
        <button className="wide border linked" aria-pressed={linked} onClick={() => link(!linked)}>
          {linked ? <Link /> : <Unlink />}
          {linked ? 'Proportions linked' : 'Independent controls'}
        </button>
      )}
      {Object.entries(groups).map(
        ([title, keys], i) =>
          (tab === 'Body' ? i < 5 : i >= 5) && (
            <details
              className="sculpt"
              key={title}
              open={i === 0 || i === 5}
              onToggle={(e) => {
                if (e.currentTarget.open && i < 5 && i !== 0)
                  frame(i < 3 ? 'Upper' : i === 3 ? 'Waist' : 'Legs')
              }}
            >
              <summary>
                {title}
                <ChevronDown />
              </summary>
              {i === 6 && (
                <>
                  <div className="sub">Iris</div>
                  <Choice entries={iris} selected={l.eye} pick={(v) => change((t) => (t.eye = v))} />
                </>
              )}
              {Object.entries(keys).map(([k, n]) =>
                slider(k, n, ['mark', 'freckles'].includes(k) ? 0 : -100),
              )}
            </details>
          ),
      )}
      <p className="helper fine">
        Adjustments are relative to the selected model. Use this preview for styling. Measurements are
        relative.
      </p>
    </>
  )
}
function Finishing({ l }: { l: Look }) {
  function style(keys: string[], values: number[]) {
    change((t) => keys.forEach((k, i) => (t.shape[k] = values[i])))
  }
  const jaw = faceOutline
  const mood = ['smile', 'lids', 'brow', 'lipCurve', 'dimples']
  const selected = (keys: string[], options: Record<string, number[]>) =>
    Object.keys(options).find((n) => options[n].every((v, i) => l.shape[keys[i]] === v)) || ''
  return (
    <div className="finishStudio">
      <div className="row2">
        <b>Face silhouette</b>
        <button title="Try a variation of this face" onClick={() => change((t) => varyFace(t))}>
          Vary features
        </button>
      </div>
      <div className="faceReset">
        <span>18 shapes</span>
        <button
          onClick={() =>
            change((t) => {
              const original = fresh(t.id).shape
              for (const key of jaw) t.shape[key] = original[key]
            })
          }
        >
          Restore model shape
        </button>
      </div>
      <Choice
        entries={Object.keys(sculpt)}
        selected={selected(jaw, sculpt)}
        pick={(n) => style(jaw, sculpt[n])}
      />
      <div className="sub">Expression</div>
      <Choice
        entries={Object.keys(expression)}
        selected={selected(mood, expression)}
        pick={(n) => style(mood, expression[n])}
      />
      <div className="sub">Complexion · relative to model</div>
      <div className="tones">
        {tones.map((color, i) => (
          <button
            key={color}
            style={{
              backgroundColor: color,
            }}
            title={'Complexion ' + (i + 1)}
            aria-label={'Complexion ' + (i + 1)}
            aria-pressed={l.shape.tone === depth[i]}
            onClick={() => style(['tone', 'undertone'], [depth[i], [6, 25, 18, 12, 0, 1, -4, -18][i]])}
          />
        ))}
      </div>
      <div className="warmth">
        <button aria-pressed={l.shape.undertone === -64} onClick={() => style(['undertone'], [-64])}>
          Cool
        </button>
        <button aria-pressed={l.shape.undertone === 0} onClick={() => style(['undertone'], [0])}>
          Neutral
        </button>
        <button aria-pressed={l.shape.undertone === 64} onClick={() => style(['undertone'], [64])}>
          Warm
        </button>
      </div>
    </div>
  )
}
function Wardrobe({
  l,
  initial,
  frame,
  openLab,
}: {
  l: Look
  initial: string
  frame: (n: string) => void
  openLab: (i: string) => void
}) {
  const matchingLook = displayedLook(l)
  const w = l.wear,
    faves = store((s) => s.draft.faves),
    recent = store((s) => s.draft.recent)
  const [search, find] = useState('')
  const [selectedGroup, groupPick] = useState(matchingLook >= 0 ? Math.floor(matchingLook / 4) : 0)
  const [styleHair, auto] = useState(false)
  useEffect(() => {
    if (matchingLook >= 0) groupPick(Math.floor(matchingLook / 4))
  }, [matchingLook])
  const [section, choose] = useState<string>(
    ['Tokyo', 'Academy', 'Sri Lanka', 'Evening', 'Runway', ...editGroups].includes(initial)
      ? initial
      : piece(initial)?.slot ||
          (gear.includes(initial) ? 'Accessories' : w.dress ? piece(w.dress).slot : 'Tops'),
  )
  const evening = section === 'Evening'
  const group = evening ? Math.max(3, selectedGroup) : selectedGroup % 3
  const ids = active(w)
  const [pick, set] = useState(
    ['Tokyo', 'Academy', 'Sri Lanka', 'Evening', 'Runway', ...editGroups].includes(initial)
      ? ids[0]
      : initial || ids[0],
  )
  const current = ids.includes(pick) ? pick : ids[0],
    p = piece(current),
    s = w.colors[current]
  const update = (fn: (s: Surface) => void, k = '') => change((t) => fn(t.wear.colors[current]), k)
  function dress(k: string) {
    const msg = conflict(w, k)
    if (msg && !window.confirm(msg)) return
    change((t) => selectPiece(t, k))
    set(k)
  }
  const fitted = foundation(w.dress)
  function toggle() {
    const next = fitted ? w.over.dress || w.top : 'fitting'
    change((t) => toggleOutfit(t.wear))
    set(next)
    choose(piece(next).slot)
    frame('Fit')
  }
  function remove(slot: 'stockings' | 'socks') {
    change((t) => {
      t.wear[slot] = ''
    })
    set(ids[0])
    frame('Fit')
  }
  const on = section === 'Accessories'
  const pin = store((s) => !!s.draft.pinPair)
  const collection = editGroups.includes(section)
  const editIndex = edits.findIndex(
    ([, key, , color]) => key === (w.dress || w.bottom) && color === w.colors[key]?.color,
  )
  const runwayIndex = runway.findIndex(
    ([, num, color]) => w.islandStyle === num && color === w.colors[w.dress || w.bottom].color,
  )
  return (
    <>
      <div className="pairPanel">
        <button
          aria-label="Browse shoes"
          onClick={() => {
            find('')
            choose('Shoes')
            set(w.shoes)
            frame('Shoes')
          }}
        >
          <img alt="" src={preview(w.shoes)} />
          <span>
            <small>SHOES</small>
            <b>{w.shoes === 'bare' ? 'No shoes' : piece(w.shoes).title}</b>
          </span>
        </button>
        <button
          className="shoeAction"
          onClick={() => {
            const next = w.shoes !== 'bare' ? 'bare' : w.previousShoes
            if (next) dress(next)
            choose('Shoes')
            find('')
            frame('Shoes')
          }}
        >
          {w.shoes !== 'bare' ? <X /> : w.previousShoes ? <RotateCcw /> : <Plus />}
          {w.shoes !== 'bare' ? 'Remove shoes' : w.previousShoes ? 'Restore shoes' : 'Add shoes'}
        </button>
      </div>
      <label className="keepPair">
        <input
          type="checkbox"
          checked={pin}
          onChange={() =>
            edit((d) => {
              d.pinPair = !d.pinPair
            })
          }
        />
        Keep footwear when switching looks
      </label>
      {section === 'Shoes' && !search && (
        <>
          <div className="pairTools">
            <b>Choose a pair</b>
            <button onClick={() => frame('Shoes')}>
              <Footprints /> Feet
            </button>
            <button onClick={() => frame('Fit')}>Full body</button>
          </div>
          <div className="grid small wears footwear">
            {items
              .filter((i) => i.slot === 'Shoes' && fits(l.id, i.id))
              .map((i) => (
                <Tile
                  key={i.id}
                  id={i.id}
                  name={i.id === 'bare' ? 'No shoes' : i.title}
                  selected={w.shoes === i.id}
                  fav={i.id === 'bare' ? undefined : faves.includes(i.id)}
                  click={() => {
                    dress(i.id)
                    frame('Shoes')
                  }}
                />
              ))}
          </div>
        </>
      )}
      <div className="dressing">
        <div>
          <b>{fitted ? 'Base outfit' : 'Equipped'}</b>
          <span>
            {fitted
              ? 'Return to ' + piece(w.over.dress || w.top).title
              : editIndex >= 0
                ? edits[editIndex][0]
                : runwayIndex >= 0
                  ? runway[runwayIndex][0]
                  : matchingLook >= 0
                    ? island[matchingLook][0]
                    : piece(w.dress || w.top).title}
          </span>
        </div>
        <button className="border" onClick={toggle}>
          {fitted ? <Plus /> : <X />}
          {fitted ? 'Dress again' : 'Remove outfit'}
        </button>
      </div>
      <button
        type="button"
        className="wide labEnter"
        onClick={() => openLab(current === 'bare' ? ids[0] : current)}
      >
        <Scissors /> Edit separately in Outfit Lab
      </button>
      <div className="equipped">
        {ids.map((k) => (
          <button
            className={current === k && !on ? 'on' : ''}
            key={k}
            onClick={() => {
              set(k)
              choose(piece(k).slot)
              frame(piece(k).slot === 'Shoes' ? 'Shoes' : 'Fit')
            }}
          >
            {piece(k).title}
          </button>
        ))}
        {w.stockings && (
          <button className="remove" onClick={() => remove('stockings')}>
            <X />
            Remove stockings
          </button>
        )}
        {w.socks && (
          <button className="remove" onClick={() => remove('socks')}>
            <X />
            Remove socks
          </button>
        )}
        {!fitted && (w.layer || w.dress) && (
          <button
            className="remove"
            onClick={() => {
              if (w.dress) {
                change((t) => wear(t.wear, t.wear.top))
                choose('Tops')
                set(w.top)
              } else {
                change((t) => {
                  t.wear.layer = ''
                  t.wear.lastLayer = ''
                })
                choose('Layers')
              }
            }}
          >
            <X />
            {w.layer ? 'Remove layer' : 'Use separates'}
          </button>
        )}
      </div>
      <Choice
        entries={[
          ...editGroups,
          'Runway',
          'Evening',
          'Sri Lanka',
          'Tokyo',
          'Academy',
          ...slots.slice(0, 4),
          'Swimwear',
          'Lingerie',
          'Stockings',
          'Socks',
          'Shoes',
          'Accessories',
          'Looks',
          'Favorites',
          'Recent',
        ]}
        selected={section}
        pick={(n) => {
          choose(n)
          if (editGroups.includes(n)) frame('Fit')
          else if (n === 'Shoes') frame('Shoes')
          else if (section === 'Shoes') frame('Fit')
          if (n === 'Evening' || n === 'Sri Lanka') {
            const home = n === 'Evening' ? 3 : 0
            groupPick(
              matchingLook >= 0 && matchingLook >= 12 === (home === 3) ? Math.floor(matchingLook / 4) : home,
            )
            set(ids[0])
          }
          find('')
          const k = ids.find((i) => piece(i).slot === n)
          if (k) set(k)
        }}
      />
      {!collection &&
        section !== 'Runway' &&
        section !== 'Academy' &&
        section !== 'Tokyo' &&
        section !== 'Sri Lanka' &&
        !evening && <Closet l={l} />}
      {section === 'Tokyo' ? (
        <section>
          <div className="sub">Tokyo · {tokyo.length} Japanese uniforms</div>
          <div className="runwayCards capsuleCards">
            {tokyoOrder.map((i) => {
              const style = tokyo[i]
              return (
                <button
                  key={style.name}
                  aria-label={style.name}
                  aria-pressed={
                    !w.dress &&
                    w.bottom === 'skirt' &&
                    w.colors.skirt.color === style.skirt &&
                    w.neckColor === style.silk
                  }
                  onClick={() => {
                    stylePreset((t) => applyTokyo(t.wear, i))
                    set('skirt')
                    frame('Fit')
                  }}
                >
                  <img alt="" src={preview('tokyo' + i)} />
                  {i >= 6 && <em className="newFabric">New</em>}
                  <span>
                    {style.name}
                    <small>{style.detail}</small>
                  </span>
                </button>
              )
            })}
          </div>
          <p className="helper">
            Japanese uniform styling for adults. Pick a piece above to edit it, or open Outfit Lab to save the
            set.
          </p>
        </section>
      ) : collection ? (
        <>
          <div className="sub">
            {section} · {section === editGroups[0] ? 6 : 12} looks
          </div>
          <div className="runwayCards capsuleCards">
            {edits.map(
              ([label, garment, , , , hose], i) =>
                inGroup(section, i) && (
                  <button
                    key={label}
                    aria-pressed={editIndex === i}
                    onClick={() => {
                      stylePreset((t) => applyEdit(t.wear, i))
                      set(garment)
                      frame('Fit')
                    }}
                  >
                    <img alt="" src={preview('edit' + i)} />
                    <span>
                      {label}
                      <small>{piece(hose).title}</small>
                    </span>
                  </button>
                ),
            )}
          </div>
        </>
      ) : section === 'Runway' ? (
        <div className="runwayCards">
          {runway.map(([name], n) => (
            <button
              key={name}
              aria-pressed={runwayIndex === n}
              onClick={() => {
                const next = structuredClone(l)
                applyRunway(next, n)
                stylePreset((t) => {
                  t.wear = next.wear
                })
                set(runwayPiece(next.wear))
                frame('Fit')
              }}
            >
              <img src={preview('rw' + n)} alt="" />
              <span>{name}</span>
            </button>
          ))}
        </div>
      ) : section === 'Sri Lanka' || evening ? (
        <section className="islandSet">
          <div className="sub">{evening ? 'Evening · 12 looks' : 'Sri Lanka · 9 looks'}</div>
          <div className="switch">
            {islandGroups.map(
              (label, i) =>
                i >= 3 === evening && (
                  <button
                    key={i}
                    aria-pressed={i === group}
                    className={i === group ? 'on' : ''}
                    onClick={() => groupPick(i)}
                  >
                    {label}
                  </button>
                ),
            )}
          </div>
          <div className="localDesigns">
            {localGroup(group).map((n) => {
              const [name, key] = island[n],
                active = matchingLook === n
              return (
                <button
                  key={name}
                  aria-pressed={active}
                  onClick={() => {
                    stylePreset((t) => applyLook(t, n, styleHair))
                    set(key)
                    frame('Fit')
                  }}
                >
                  <div>
                    <img src={preview('lk' + n)} alt="" />
                    {active && <Check />}
                  </div>
                  <span>{name}</span>
                </button>
              )
            })}
            {group === 0 && !evening && (
              <div className="lankaInfo">
                <b>Maroon house</b>
                <p>
                  White cotton, box pleats and a striped tie. Select the outfit to change the collar, pocket,
                  socks or shoes.
                </p>
                <button type="button" onClick={() => choose('Tokyo')}>
                  Browse Japanese uniforms <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
          <label className="matchLook">
            <input type="checkbox" checked={styleHair} onChange={(e) => auto(e.target.checked)} />
            Match hairstyle to look
          </label>
          <p className="helper">
            {
              [
                'One Sri Lankan uniform for the adult collection. Custom versions can be saved in My Looks.',
                'Choose a ward dress or scrubs. Select worn trousers to change their fabric separately.',
                'Handloom saris and Kandyan osariyas. Choose a blouse color, a woven border and a shoulder pin.',
                'Satin, sequins and sculpted necklines. Change the hem or choose a different pair of heels.',
                'Try velvet, tailoring or silver. Adjust the fabric and select a pattern below.',
                'Style the sari, two-piece set or wrap. Select any worn piece to edit it separately.',
              ][group]
            }
          </p>
          {evening && matchingLook >= 12 && Math.floor(matchingLook / 4) === group && (
            <div className="nightPalette">
              <b>Color stories</b>
              <div>
                {[
                  ['Ruby', '#971536', '#d6aa68'],
                  ['Lagoon', '#09645e', '#e7ba83'],
                  ['Amethyst', '#582054', '#dea7cb'],
                  ['Noir', '#18171e', '#bcb6b0'],
                  ['Cobalt', '#182f88', '#ddbe6e'],
                ].map(([name, main, second]) => (
                  <button
                    key={name}
                    aria-label={name + ' palette'}
                    title={name}
                    style={{
                      background: 'linear-gradient(135deg,' + main + ' 70%,' + second + ' 70%)',
                    }}
                    onClick={() =>
                      change((t) =>
                        transferDyes(t, matchingLook, {
                          main,
                          second,
                        }),
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}
          {!evening && schoolDress(w.dress) && (
            <>
              <div className="sub">Socks</div>
              <Choice
                entries={['No socks', ...items.filter((p) => p.slot === 'Socks').map((p) => p.title)]}
                selected={piece(w.socks)?.title || 'No socks'}
                pick={(n) =>
                  n === 'No socks' ? remove('socks') : dress(items.find((p) => p.title === n)!.id)
                }
              />
            </>
          )}
        </section>
      ) : section === 'Academy' ? (
        <section className="academy">
          <div className="sub">Academy · tailored uniforms</div>
          <div className="collection">
            {collections.map(([name, outer, lower, detail], i) => (
              <button
                key={name}
                onClick={() => {
                  stylePreset((t) => applyCollection(t.wear, i))
                  set(collections[i][6])
                  frame('Fit')
                }}
              >
                <i
                  style={{
                    background:
                      'linear-gradient(115deg,' +
                      outer +
                      ' 0% 38%,#f8f3ea 38% 53%,' +
                      detail +
                      ' 53% 59%,' +
                      lower +
                      ' 59% 100%)',
                  }}
                />
                {name}
              </button>
            ))}
          </div>
          <p className="helper">
            Choose a school-inspired look for an adult model. Select a worn piece above to tailor its colors
            and fabric.
          </p>
          {!w.dress && (
            <>
              <div className="sub">Tailoring</div>
              <Choice
                entries={['Oxford shirt', 'Silk blouse']}
                selected={w.top === 'oxford' ? 'Oxford shirt' : w.top === 'blouse' ? 'Silk blouse' : ''}
                pick={(n) => dress(n === 'Oxford shirt' ? 'oxford' : 'blouse')}
              />
              <Choice
                entries={['Pleated skirt', 'Trousers']}
                selected={w.bottom === 'skirt' ? 'Pleated skirt' : w.bottom === 'pleat' ? 'Trousers' : ''}
                pick={(n) => dress(n === 'Pleated skirt' ? 'skirt' : 'pleat')}
              />
              <Choice
                entries={['Fitted blazer', 'Double row', 'No jacket']}
                selected={
                  w.layer === 'blazer'
                    ? 'Fitted blazer'
                    : w.layer === 'navy'
                      ? 'Double row'
                      : !w.layer
                        ? 'No jacket'
                        : ''
                }
                pick={(n) => {
                  if (n === 'No jacket') {
                    change((t) => {
                      t.wear.layer = t.wear.lastLayer = ''
                    })
                    set(w.bottom)
                  } else dress(n === 'Fitted blazer' ? 'blazer' : 'navy')
                }}
              />
              <div className="sub">Socks</div>
              <Choice
                entries={['No socks', ...items.filter((p) => p.slot === 'Socks').map((p) => p.title)]}
                selected={piece(w.socks)?.title || 'No socks'}
                pick={(n) =>
                  n === 'No socks' ? remove('socks') : dress(items.find((p) => p.title === n)!.id)
                }
              />
            </>
          )}
        </section>
      ) : on ? (
        <>
          <div className="sub">Accessories</div>
          <div className="toggles">
            {gear.map((n) => (
              <button
                key={n}
                aria-pressed={w.gear.includes(n)}
                className={w.gear.includes(n) ? 'on' : ''}
                onClick={() =>
                  change(
                    (t) =>
                      (t.wear.gear = w.gear.includes(n) ? w.gear.filter((m) => m !== n) : [...w.gear, n]),
                  )
                }
              >
                {n}
                {w.gear.includes(n) ? <Check /> : <Plus />}
              </button>
            ))}
          </div>
          <Colors
            label="Metal"
            value={w.metal}
            colors={['#d5af64', '#dddada', '#d39773', '#393436']}
            set={(v) => change((t) => (t.wear.metal = v), 'metal')}
          />
          {w.gear.includes('Nails') && (
            <Colors
              label="Nail polish"
              value={w.nails}
              set={(v) => change((t) => (t.wear.nails = v), 'nail')}
            />
          )}
          {w.gear.includes('Bag') && (
            <Colors label="Bag" value={w.bag} set={(v) => change((t) => (t.wear.bag = v), 'bag')} />
          )}
        </>
      ) : section === 'Looks' ? (
        <div className="grid small">
          {Object.entries(presets)
            .filter(([, a]) => a.every((k) => fits(l.id, k)))
            .map(([name, arr]) => (
              <Tile
                key={name}
                id={arr[0]}
                name={name}
                selected={ids.join() === arr.join()}
                click={() => {
                  stylePreset((t) => preset(t.wear, name))
                  set(arr[0])
                  frame('Fit')
                }}
              />
            ))}
        </div>
      ) : (
        <>
          {['Socks', 'Stockings'].includes(section) &&
            ((w.bottom === 'pants' && !w.dress) || ['maxi', 'gown', 'osariya', 'sari'].includes(w.dress)) && (
              <p className="helper">Use Piece in Outfit Lab to see the entire length.</p>
            )}
          <input
            type="search"
            className="field"
            aria-label="Search wardrobe"
            placeholder="Search all pieces"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          {(section !== 'Shoes' || search) && (
            <div className="grid small wears" key={section}>
              {items
                .filter(
                  (i) =>
                    fits(l.id, i.id) &&
                    (search
                      ? (i.title + ' ' + i.fabric).toLowerCase().includes(search.toLowerCase())
                      : i.slot === section ||
                        (section === 'Favorites' && faves.includes(i.id)) ||
                        (section === 'Recent' && recent.includes(i.id))),
                )
                .map((i) => (
                  <Tile
                    id={i.id}
                    name={i.title}
                    key={i.id}
                    selected={ids.includes(i.id)}
                    click={() => dress(i.id)}
                    fav={faves.includes(i.id)}
                  />
                ))}
            </div>
          )}
          {section === 'Favorites' && !faves.length && (
            <p className="helper">Tap a heart on a garment to keep it here.</p>
          )}
        </>
      )}
      {((w.dress === 'college' && ['Sri Lanka', 'Dresses', 'Accessories'].includes(section)) ||
        (!w.dress &&
          ['oxford', 'blouse', 'polo', 'linen'].includes(w.top) &&
          ['Tokyo', 'Academy', 'Accessories', 'Tops'].includes(section))) && (
        <>
          <div className="sub">Neckwear</div>
          <Choice entries={ties} selected={w.tie} pick={(n) => change((t) => (t.wear.tie = n))} />
          {w.tie !== 'None' && (
            <Colors
              label="Tie color"
              value={w.neckColor}
              set={(v) => change((t) => (t.wear.neckColor = v), 'neck')}
            />
          )}
        </>
      )}
      {!on && current !== 'bare' && (
        <>
          <PieceEditor
            key={current}
            l={l}
            current={current}
            frame={frame}
            update={update}
            resetExtra={
              'layout' in s
                ? () => update((t) => Object.assign(t, surface(current), printFinish(current)))
                : undefined
            }
          />
          {'layout' in s && (
            <LabDetails
              key={'lab' + current}
              id={current}
              s={s}
              set={(a, k) => update((t) => Object.assign(t, a), k)}
            />
          )}
        </>
      )}
    </>
  )
}
export function PieceEditor({
  resetExtra,
  l,
  current,
  frame,
  update,
}: {
  resetExtra?: () => void
  l: Look
  current: string
  frame: (n: string) => void
  update: (fn: (a: Surface) => void, k?: string) => void
}) {
  const w = l.wear,
    p = piece(current),
    s = w.colors[current],
    cuts = hemPresets(w, current)
  return (
    <section className="fabric">
      <div className="sub strong">
        {p.title}
        <button
          title="Reset finish"
          onClick={
            resetExtra ??
            (() =>
              update((a) => {
                delete a.atelier
                Object.assign(a, surface(current))
              }))
          }
        >
          <RotateCcw />
        </button>
      </div>
      {p.slot === 'Socks' && (
        <>
          <div className="sub">Sock length</div>
          <Choice
            entries={Object.keys(sockLengths)}
            selected={
              Object.keys(sockLengths).find(
                (n) => Math.abs(sockTop(current, s.hem) - sockLengths[n]) < 0.035,
              ) || ''
            }
            pick={(n) => update((a) => (a.hem = sockHem(current, sockLengths[n])))}
          />
          <details>
            <summary>Knit & cuff</summary>
            <Choice
              entries={['Fine', 'Rib', 'Cable']}
              selected={['Fine', 'Rib', 'Cable'][s.knit]}
              pick={(n) => update((a) => (a.knit = ['Fine', 'Rib', 'Cable'].indexOf(n)))}
            />
            {(
              [
                ['ribbing', 'Rib density'],
                ['cuff', 'Cuff rise'],
                ['cuffWidth', 'Cuff width'],
                ['snug', 'Sock fit'],
              ] as const
            ).map(([key, label]) => (
              <Slider key={key} label={label} value={s[key]} set={(v) => update((a) => (a[key] = v), key)} />
            ))}
            <Colors
              label="Stripe color"
              value={s.trim}
              set={(v) => update((a) => (a.trim = v), 'cuff-color')}
            />
          </details>
          <Slider label="Sock height" value={s.hem} set={(v) => update((a) => (a.hem = v), 'sock-length')} />
        </>
      )}
      {p.options.includes('hem') && (
        <>
          {['college', 'skirt'].includes(current) ? (
            <Tailor s={s} l={l} one={current === 'college'} update={update} frame={frame} />
          ) : (
            <>
              {' '}
              <div className="sub">
                {['college', 'skirt', 'tier', 'ward', 'sarong'].includes(current)
                  ? 'Skirt length'
                  : 'Dress length'}
              </div>
              <Choice
                entries={Object.keys(cuts)}
                selected={Object.keys(cuts).find((n) => s.hem === cuts[n]) || ''}
                pick={(n) => update((a) => (a.hem = cuts[n]))}
              />
              <Slider label="Raise hem" value={s.hem} set={(v) => update((a) => (a.hem = v), 'hem')} />
            </>
          )}{' '}
          {edging(current) && (
            <>
              <Slider label="Flare" value={s.sweep} set={(v) => update((a) => (a.sweep = v), 'sweep')} />
              {!uniformCut(w, current) && (
                <Slider
                  label="Asymmetric hem"
                  value={s.bias}
                  set={(v) => update((a) => (a.bias = v), 'bias')}
                />
              )}
              <div className="sub">Hem finish</div>
              <Choice entries={borders} selected={s.border} pick={(n) => update((a) => (a.border = n))} />
            </>
          )}
        </>
      )}
      {islandPiece(current) && (
        <div className="localOptions">
          {schoolDress(current) && (
            <>
              <div className="sub">Cut</div>
              <Choice
                entries={['Fitted', 'Regular', 'Relaxed']}
                selected={['Fitted', 'Regular', 'Relaxed'][s.cut + 1]}
                pick={(n) => update((a) => (a.cut = ['Fitted', 'Regular', 'Relaxed'].indexOf(n) - 1))}
              />
              <Slider
                label="Waist height"
                value={s.neckline}
                set={(v) => update((a) => (a.neckline = v), 'seam')}
              />
            </>
          )}
          {drape(current) && (
            <>
              <Slider
                label="Blouse sleeve length"
                value={s.neckline}
                set={(v) => update((a) => (a.neckline = v), 'sleeve')}
              />
            </>
          )}
          {(['rolled', 'open', 'tucked'] as const).map((k) => {
            const text =
              k === 'rolled'
                ? current === 'ward'
                  ? 'Nurse cap'
                  : current === 'college'
                    ? 'Chest pocket'
                    : current === 'scrub'
                      ? 'Patch pockets'
                      : ''
                : k === 'tucked'
                  ? current === 'ward'
                    ? 'White bib apron'
                    : ''
                  : drape(current)
                    ? 'Shoulder brooch'
                    : current === 'college'
                      ? 'Fine pleats'
                      : ''
            return text ? (
              <button
                key={k}
                aria-pressed={s[k]}
                className={'border linked ' + (s[k] ? 'on' : '')}
                onClick={() => update((a) => (a[k] = !a[k]))}
              >
                {s[k] ? <Check /> : <Plus />}
                {text}
              </button>
            ) : null
          })}
        </div>
      )}
      {['Dresses', 'Tops', 'Layers', 'Bottoms'].includes(p.slot) && (
        <>
          <div className="sub">Textile pattern</div>
          <Choice entries={patterns} selected={s.pattern} pick={(n) => update((a) => (a.pattern = n))} />
          {s.pattern !== 'Solid' && (
            <Slider
              label="Pattern frequency"
              value={s.scale}
              set={(v) => update((a) => (a.scale = v), 'scale')}
            />
          )}
        </>
      )}
      <Cut s={s} id={current} update={update} />
      {p.slot !== 'Socks' && p.options.includes('length') && (
        <Slider label="Cuff height" value={s.hem} set={(v) => update((a) => (a.hem = v), 'length')} />
      )}
      {p.options.includes('density') && (
        <Slider
          label="Stocking density"
          value={s.neckline}
          set={(v) => update((a) => (a.neckline = v), 'density')}
        />
      )}
      <Colors
        label={foundation(current) ? 'Top color' : 'Main color'}
        value={s.color}
        set={(v) => update((a) => (a.color = v), 'garment')}
      />
      <div className="row2">
        <b>Fabric</b>
        <button onClick={() => frame('Fabric')}>Inspect fabric</button>
      </div>
      <Choice entries={fabrics} selected={s.fabric} pick={(n) => update((a) => (a.fabric = n))} />
      {!['form', 'foundation'].includes(p.asset) && (
        <Slider label="Fabric shine" value={s.lustre} set={(v) => update((a) => (a.lustre = v), 'shine')} />
      )}
      {(['trim', 'accent'] as const).map(
        (k) =>
          (p.options.includes(k) ||
            (k === 'trim' && (s.belt || s.border !== 'Plain')) ||
            s.pattern !== 'Solid') && (
            <Colors
              key={k}
              label={
                foundation(current)
                  ? k === 'trim'
                    ? 'Edge & embroidery'
                    : current === 'maillot'
                      ? 'Side panels'
                      : 'Bottom color'
                  : current === 'college'
                    ? k === 'trim'
                      ? 'Belt color'
                      : 'Tie stripe'
                    : current === 'ward'
                      ? k === 'trim'
                        ? 'Belt and cap trim'
                        : 'Apron color'
                      : drape(current)
                        ? k === 'trim'
                          ? 'Woven border'
                          : 'Blouse and pleats'
                        : current === 'scrub'
                          ? k === 'trim'
                            ? 'Piping'
                            : 'Pocket seam'
                          : k
              }
              value={s[k]}
              set={(v) => update((a) => (a[k] = v), k)}
            />
          ),
      )}
      {(['belt', 'sleeves'] as const).map(
        (k) =>
          p.options.includes(k) && (
            <button
              className={'wide border linked' + (s[k] ? ' on' : '')}
              aria-pressed={s[k]}
              key={k}
              onClick={() => update((a) => (a[k] = !s[k]))}
            >
              {s[k] ? <Check /> : <Plus />}
              {k === 'belt' ? 'Waist belt' : 'Short sleeves'}
            </button>
          ),
      )}
      {p.options.includes('neckline') && (
        <Slider
          label="Neckline"
          value={s.neckline}
          set={(v) => update((a) => (a.neckline = v), 'neckline')}
        />
      )}
    </section>
  )
}
export function Inspector({
  go,
  openLab,
  compare,
  tab,
  initial,
  frame,
  photo,
  download,
  rest,
}: {
  go: Go
  openLab: (i: string) => void
  compare: (pair: Pair, pins: string[], allowed: string[]) => void
  tab: string
  initial: string
  frame: (n: string) => void
  photo: boolean
  download: (k: string, size?: string, alpha?: boolean, small?: boolean) => void
  rest: ReactNode
}) {
  const { look: l, stage: s } = store((st) => st.draft.frame)
  const [format, setFormat] = useState('4:5'),
    [transparent, setT] = useState(false),
    [small, reduced] = useState(false)
  const patch = (fn: (s: Stage) => void, k = '') => edit((d) => fn(d.frame.stage), k)
  const reset = () => {
    if (tab === 'Style Me') {
      go('Style Me', String(Date.now()))
      return
    }
    if (tab === 'Body' && store.getState().draft.locked) return
    if (tab === 'Studio')
      return edit((d) => {
        d.frame.stage = stage0()
      })
    const a = baseLook(l.id)
    change((t) => {
      if (tab === 'Models' || tab === 'Profile') Object.assign(t, a)
      else if (tab === 'Hair') {
        t.hair = a.hair
        t.hairColor = a.hairColor
        for (const k of [
          'placement',
          'shoulder',
          'tuckL',
          'tuckR',
          'movement',
          'resettle',
          'root',
          'volume',
          'length',
          'highlights',
          'hairline',
          'part',
          'curl',
          'fade',
        ])
          t.shape[k] = a.shape[k]
      } else if (tab === 'Makeup') {
        t.makeup = a.makeup
        applyMakeup(t, 'Bare')
      } else if (tab === 'Wardrobe') t.wear = a.wear
      else {
        Object.values(groups).forEach((g, i) => {
          if (tab === 'Body' ? i < 5 : i >= 5) for (const k in g) t.shape[k] = a.shape[k]
        })
        if (tab === 'Body') Object.assign(t.shape, contourDefaults())
        if (tab === 'Face') {
          t.eye = a.eye
          t.faceMap = ''
        }
      }
    })
  }
  return (
    <>
      <div className="insHead">
        <h1>{photo ? '3D export' : labels[tab] || tab}</h1>
        <button onClick={reset} title={'Reset ' + tab}>
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
      {tab === 'Models' ? (
        <>
          {' '}
          <AgeEditor l={l} />{' '}
          <Identity go={go} compare={compare}>
            <Models l={l} frame={frame} />
          </Identity>
        </>
      ) : tab === 'Style Me' ? (
        <StyleMe go={go} compare={compare} />
      ) : tab === 'Face' ? (
        <>
          <FaceGuide key={l.id} open={initial === 'photos'} go={go} frame={frame} />
          <AgeEditor l={l} /> <Finishing l={l} />
          <PartEditor tab={tab} l={l} frame={frame} />
        </>
      ) : tab === 'Body' ? (
        <BodySetup
          quick={initial === 'quick'}
          go={go}
          contour={(data) => <ShapeStudio key={l.id} l={l} data={data} frame={frame} />}
        >
          <PartEditor tab={tab} l={l} frame={frame} />
        </BodySetup>
      ) : tab === 'Wardrobe' ? (
        <Wardrobe openLab={openLab} key={initial} l={l} initial={initial} frame={frame} />
      ) : tab === 'Studio' ? (
        <>
          {photo && <Choice entries={['Front', 'Three-quarter', 'Side', 'Back']} selected="" pick={frame} />}
          {!photo && <BehaviorPanel s={s} patch={patch} frame={frame} />}
          <div className="row2">
            <b>Pose library</b>
            <span>{poses.length} poses & actions</span>
          </div>
          <PoseCards
            key={initial}
            actionsOnly={initial === 'actions'}
            family={initial === 'Floor' || initial === 'Table' ? initial : undefined}
            s={s}
            fit={() => frame('Fit')}
            change={(v, k) => patch((t) => Object.assign(t, v), k)}
          />
          <Slider label="Head turn" value={s.headTurn} set={(v) => patch((t) => (t.headTurn = v), 'turn')} />
          <Slider label="Chin lift" value={s.chinLift} set={(v) => patch((t) => (t.chinLift = v), 'lift')} />
          <Slider label="Head tilt" value={s.headLean} set={(v) => patch((t) => (t.headLean = v), 'roll')} />
          <Slider label="Stance width" value={s.stance} set={(v) => patch((t) => (t.stance = v), 'stance')} />
          <Slider
            label="Arm spacing"
            value={s.armSpace}
            set={(v) => patch((t) => (t.armSpace = v), 'arm-space')}
          />
          <Slider
            label="Motion speed (%)"
            value={s.speed}
            min={40}
            max={160}
            def={100}
            set={(v) => patch((t) => (t.speed = v), 'speed')}
          />
          <div className="sub">Preview quality</div>
          <Choice
            entries={['Auto', 'Detail', 'Ultra', 'Motion']}
            selected={s.quality}
            pick={(n) => patch((t) => (t.quality = n))}
          />
          <p className="helper">
            Auto restores detail after orbiting. Detail keeps the full mesh. Ultra sharpens fine fabric.
            Motion favours playback.
          </p>
          <div className="sub">Studio lighting</div>
          <Choice entries={lights} selected={s.light} pick={(n) => patch((t) => (t.light = n))} />
          <Slider
            label="Intensity"
            value={s.intensity}
            min={40}
            max={150}
            def={100}
            set={(v) => patch((t) => (t.intensity = v), 'intensity')}
          />
          <Colors
            label="Backdrop"
            value={s.bg}
            set={(v) => patch((t) => (t.bg = v), 'bg')}
            colors={backgrounds}
          />
          <div className="sub">Export render</div>
          <Choice entries={['4:5', '1:1', '16:9']} selected={format} pick={setFormat} />
          <label className="checkbox">
            <input type="checkbox" checked={transparent} onChange={(e) => setT(e.target.checked)} />
            Transparent background
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={small} onChange={(e) => reduced(e.target.checked)} />
            Smaller image
          </label>
          <button className="primary wide" onClick={() => download('photo', format, transparent, small)}>
            <Camera />
            Download PNG
          </button>
          <button className="wide border" onClick={() => download('sheet')}>
            <FileDown />
            Download lookbook
          </button>
          {rest}
        </>
      ) : (
        <PartEditor tab={tab} l={l} frame={frame} />
      )}
    </>
  )
}

// Proportions are ordinary look edits. They participate in history and the
// same local save format as the detailed sculpt controls.
function ShapeStudio({ l, data, frame }: { l: Look; data: Values; frame: (k: string) => void }) {
  const [inches, useInches] = useState(false)
  const [blend, rememberBlend] = useState<{
    start: Values
    index: number
    amount: number
  }>()
  const base = fresh(l.id).shape
  const h = l.shape
  const picked = matchFigure(h)
  const previous = blend && {
    ...blend.start,
  }
  if (blend && previous) chooseFigure(previous, blend.index, blend.start, blend.amount)
  const mixing = blend && previous && figureKeys.every((k) => previous[k] === h[k]) ? blend : undefined
  const active = mixing?.index ?? picked
  const patch = (key: string, value: number) => {
    if (store.getState().draft.locked) return
    change((t) => {
      t.shape[key] = value
    }, 'figure-' + key)
  }
  const select = (index: number, from = h, amount = 100, drag = false) => {
    if (store.getState().draft.locked) return
    const start = {
      ...from,
    }
    change((t) => chooseFigure(t.shape, index, start, amount), drag ? 'figure-blend' : '')
    rememberBlend({
      start,
      index,
      amount,
    })
  }
  const release = () => {
    if (store.getState().draft.locked) return
    change((t) => {
      for (const key of figureKeys) t.shape[key] = base[key]
    })
    rememberBlend(undefined)
  }
  const slider = (k: string, n: string) => (
    <Slider key={k} label={n} def={base[k]} value={h[k]} set={(v) => patch(k, v)} />
  )
  return (
    <section className="shapeStudio" aria-label="Body proportions">
      <div className="shapeHead">
        <h2>Body type</h2>
        <button type="button" onClick={release} title="Restore the model’s original proportions">
          <RotateCcw />
          Original
        </button>
      </div>
      <div className="formTiles">
        {figures.map(({ name, detail }, i) => (
          <button
            key={name}
            aria-label={name}
            title={detail}
            aria-pressed={active === i}
            onClick={() => select(i)}
          >
            <img alt="" src={preview('figure' + i)} draggable="false" />
            {active === i && <Check aria-hidden="true" />}
            <span>{name}</span>
          </button>
        ))}
      </div>
      {mixing && (
        <label className="shapeBlend">
          Blend
          <input
            type="range"
            min="0"
            max="100"
            value={mixing.amount}
            aria-label="Blend strength"
            onChange={(e) => select(mixing.index, mixing.start, +e.target.value, true)}
            onPointerUp={finish}
            onPointerCancel={finish}
            onBlur={finish}
            onKeyUp={finish}
          />
          <output>{mixing.amount}%</output>
        </label>
      )}
      <div className="fitStrip" aria-label="Estimated avatar measurements">
        {['chest', 'waist', 'hips'].map((k, i) => (
          <div key={k}>
            <small>{['Bust', 'Waist', 'Hips'][i]}</small>
            <output data-cm={data[k]?.toFixed(1)}>
              {data[k] ? (data[k] / (inches ? 2.54 : 1)).toFixed(1) : '–'}
            </output>
          </div>
        ))}
        <button
          title="Change measurement units"
          aria-label="Change measurement units"
          onClick={() => useInches((a) => !a)}
        >
          {inches ? 'in' : 'cm'}
        </button>
      </div>
      <div className="shapeAngles" role="group" aria-label="Body views">
        {['Front', '¾ view', 'Side', 'Back'].map((a, i) => (
          <button key={a} onClick={() => frame(['Front', 'Three-quarter', 'Side', 'Back'][i])}>
            {a}
          </button>
        ))}
      </div>
      <div className="shapeHead">
        <h2>Proportions</h2>
        <span>{active < 0 ? 'Custom' : figures[active].name}</span>
      </div>
      {slider('bustSize', 'Bust size')}
      {slider('gluteSize', 'Glute size')}
      {slider('hips', 'Hip width')}
      {slider('waist', 'Waist')}
      <details className="shapeDetails">
        <summary>Contour &amp; placement</summary>
        {slider('bustHeight', 'Bust height')}
        {slider('bustSpacing', 'Bust spacing')}
        {slider('gluteHeight', 'Glute height')}
        {slider('hipCurve', 'Hip curve')}
        {slider('thigh', 'Thigh volume')}
        {slider('abdomen', 'Abdomen')}
      </details>
      <p>
        Values adjust the avatar. Estimated measurements update as you edit. Use Side to check the fit and
        Keep outline to compare.
      </p>
    </section>
  )
}
function BehaviorPanel({
  s,
  patch,
  frame,
}: {
  s: Stage
  frame: (k: string) => void
  patch: (f: (s: Stage) => void, token?: string) => void
}) {
  const isRest = s.pose === 'Relaxed'
  const stopBody = s.pose === 'Fitting' || movingPose(s.pose)
  const seated = seatSetting(s.pose)
  const previewMotion = (mode: string) => {
    const demo = mode !== 'Auto' && mode !== 'Still'
    if (demo) {
      window.dispatchEvent(new Event('maison-endlist'))
      window.dispatchEvent(new Event('maison-rewind'))
      frame('Fit')
    }
    patch((t) => {
      if (demo) {
        t.pose = 'Relaxed'
        t.playhead = 0
        t.behavior = 'Natural'
      }
      t.bodyMotion = mode
      if (mode !== 'Still') {
        if (t.behavior === 'Off') t.behavior = 'Natural'
        if (!t.bodyStrength) t.bodyStrength = 84
        t.paused = false
      }
    })
    if (mode !== 'Still') window.dispatchEvent(new Event('maison-expression'))
  }
  function play(mode: string) {
    patch((t) => {
      t.behavior = mode
      if (mode !== 'Off') t.paused = false
    })
    if (mode !== 'Off') window.dispatchEvent(new Event('maison-expression'))
  }
  return (
    <section className="expressions" aria-label="Idle behaviour">
      <div className="row2">
        <b>Idle behaviour</b>
        <button disabled={s.behavior === 'Off'} onClick={() => play(s.behavior)}>
          <RotateCcw size={13} /> Replay
        </button>
      </div>
      <div className="behaviorPicker">
        {modes.map((mode) => (
          <button key={mode} aria-pressed={s.behavior === mode} onClick={() => play(mode)}>
            {mode}
          </button>
        ))}
      </div>
      {s.behavior !== 'Off' && (
        <details>
          <summary>
            {s.behavior === 'Natural' ? 'Automatic sequence' : 'Repeat ' + s.behavior.toLowerCase()} ·{' '}
            {s.expressionStrength}%
          </summary>
          <Slider
            label="Expression strength"
            value={s.expressionStrength}
            def={86}
            min={0}
            max={100}
            set={(v) =>
              patch((a) => {
                a.expressionStrength = v
              }, 'strength')
            }
          />
        </details>
      )}
      <div className="bodyChoreo">
        <div className="row2">
          <b>Body movement</b>
          <button
            type="button"
            className="motionDemo"
            onClick={() => {
              frame('Fit')
              patch((t) => {
                t.pose = 'Relaxed'
                t.behavior = 'Natural'
                t.bodyMotion = 'Auto'
                t.paused = false
                t.playhead = 0
                if (!t.bodyStrength) t.bodyStrength = 84
                if (!t.expressionStrength) t.expressionStrength = 86
              })
              window.dispatchEvent(new Event('maison-endlist'))
              window.dispatchEvent(new Event('maison-rewind'))
              window.dispatchEvent(new Event('maison-expression'))
            }}
          >
            Play full body
          </button>
        </div>
        <div className="behaviorPicker movementGrid" role="group" aria-label="Body movement">
          {bodyModes.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={s.bodyMotion === mode}
              onClick={() => previewMotion(mode)}
            >
              {mode}
            </button>
          ))}
        </div>
        <p className="motionNote">
          {s.behavior === 'Off'
            ? 'Idle behaviour is off. Select a movement to resume.'
            : s.bodyMotion === 'Still'
              ? 'Keep the chosen pose with facial expressions.'
              : stopBody
                ? 'Idle movement pauses during fitting and action clips.'
                : seated
                  ? 'Gentle seated or floor motion. Pick a gesture to stand and preview it.'
                  : !isRest
                    ? 'The pose keeps its hand and foot placement. Pick a gesture to preview it standing.'
                    : s.bodyMotion === 'Auto'
                      ? 'A slow weight shift, a gentle turn, hands together and a settled step.'
                      : 'Choose Auto for the full sequence.'}
        </p>
        {s.bodyMotion !== 'Still' && s.behavior !== 'Off' && (
          <Slider
            label="Movement strength"
            min={0}
            max={100}
            def={84}
            value={s.bodyStrength}
            set={(v) =>
              patch((t) => {
                t.bodyStrength = v
              }, 'body-motion')
            }
          />
        )}
      </div>
    </section>
  )
}
