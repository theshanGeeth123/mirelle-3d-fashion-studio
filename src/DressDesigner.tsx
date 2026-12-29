import { useState, useRef, type PointerEvent } from 'react'
import { Undo2, FlipHorizontal2, Pencil, ChevronRight } from 'lucide-react'
import { fabrics, patterns, borders, piece, type Surface } from './catalog'
import {
  dressCuts,
  outlines,
  dressBook,
  dressDefaults,
  panelStyles,
  ornaments,
  placements,
  seedTile,
  type DressSpec,
} from './dress'
import { hemPresets } from './couture'
import type { Wear } from './catalog'
import { assetUrl } from './assets'
import './dress.css'

const sections = ['Shape', 'Fabric', 'Stitch', 'Ideas']
const colors = [
  '#062e35',
  '#00554f',
  '#537866',
  '#90abab',
  '#142656',
  '#4e326a',
  '#83183c',
  '#c77c76',
  '#edc781',
  '#eee7d7',
  '#292630',
  '#121318',
]
function Meter({
  label,
  min = 0,
  max = 100,
  value,
  set,
}: {
  label: string
  min?: number
  max?: number
  value: number
  set: (v: number) => void
}) {
  return (
    <label className="cutRange">
      <span>
        {label}
        <output>{value}</output>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  )
}
function Select({
  label,
  options,
  value,
  set,
}: {
  label: string
  options: string[]
  value: string
  set: (s: string) => void
}) {
  return (
    <label className="cutSelect">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {options.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  )
}
function Stitches({
  a,
  color,
  ink,
  change,
}: {
  a: DressSpec
  color: string
  ink: string
  change: (tile: string) => void
}) {
  const [mirror, toggle] = useState(true)
  const pen = useRef<{ active: boolean; val: string; tile: string }>({
    active: false,
    val: '1',
    tile: a.tile,
  })
  function paint(i: number, reset = false) {
    const g = pen.current
    if (reset) {
      g.val = a.tile[i] === '1' ? '0' : '1'
      g.tile = a.tile
    }
    const bits = g.tile.split('')
    bits[i] = g.val
    if (mirror) bits[(i & ~7) + 7 - (i % 8)] = g.val
    const next = bits.join('')
    if (next !== g.tile) {
      g.tile = next
      change(next)
    }
  }
  function draw(e: PointerEvent<HTMLDivElement>, first = false) {
    if (!pen.current.active && !first) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.floor((8 * (e.clientX - rect.left)) / rect.width),
      y = Math.floor((8 * (e.clientY - rect.top)) / rect.height)
    if (x < 0 || y < 0 || x >= 8 || y >= 8) return
    if (first) {
      e.currentTarget.setPointerCapture(e.pointerId)
      pen.current.active = true
    }
    paint(x + 8 * y, first)
  }
  return (
    <div className="needle">
      <p>Draw one repeat. Drag to add or erase stitches.</p>
      <div
        className="threadGrid"
        role="group"
        aria-label="Stitch grid"
        style={{ background: color }}
        onPointerDown={(e) => draw(e, true)}
        onPointerMove={(e) => draw(e)}
        onLostPointerCapture={() => (pen.current.active = false)}
        onPointerCancel={() => (pen.current.active = false)}
        onPointerUp={() => (pen.current.active = false)}
      >
        {a.tile.split('').map((v, i) => (
          <button
            key={i}
            type="button"
            aria-label={'Stitch ' + (1 + Math.floor(i / 8)) + ', ' + (1 + (i % 8))}
            aria-pressed={v === '1'}
            style={{ background: v === '1' ? ink : 'transparent' }}
            onClick={(e) => {
              if (e.detail === 0) paint(i, true)
            }}
          />
        ))}
      </div>
      <div className="cutLine">
        <button aria-pressed={mirror} onClick={() => toggle(!mirror)}>
          <FlipHorizontal2 /> Mirror
        </button>
        <button onClick={() => change('0'.repeat(64))}>Clear</button>
        <button onClick={() => change(seedTile)}>Diamond</button>
      </div>
    </div>
  )
}
type Props = {
  wear: Wear
  id: string
  s: Surface
  name: string
  rename: (v: string) => void
  recut: (cut: string, idea?: number) => void
  change: (v: Partial<Surface>, token?: string) => void
  photo: (id: string) => string
}
export function DressDesigner({ wear, id, s, name, rename, recut, change, photo }: Props) {
  const [tab, go] = useState(0),
    [dye, pick] = useState<'color' | 'accent' | 'trim'>('color')
  const a = s.atelier || { ...dressDefaults(), depth: 18 },
    options = piece(id).options
  const spec = (values: Partial<DressSpec>, token = '') => change({ atelier: { ...a, ...values } }, token)
  const tileInk = s.trim
  const colorPicker = (which: 'color' | 'accent' | 'trim', text: string) => (
    <div className="dye" data-picked={which === dye}>
      <input
        aria-label={text + ' dye'}
        type="color"
        value={s[which]}
        onFocus={() => pick(which)}
        onChange={(e) => change({ [which]: e.target.value }, which)}
      />
      <button
        onClick={(e) => {
          e.preventDefault()
          pick(which)
        }}
        aria-pressed={which === dye}
      >
        {text}
      </button>
    </div>
  )
  return (
    <section className="dressEdit" aria-label="Dress designer">
      <div className="cutTitle">
        <span>Dress designer</span>
        <Pencil size={15} />
      </div>
      <input
        className="cutName"
        aria-label="Dress name"
        value={name}
        maxLength={38}
        onChange={(e) => rename(e.target.value)}
      />
      <div className="cutLine bars">
        {sections.map((n, i) => (
          <button key={n} aria-pressed={i === tab} onClick={() => go(i)}>
            {n}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <div className="cutCards" aria-label="Silhouette">
            {dressCuts.map((k, i) => (
              <button
                key={k}
                title={piece(k).title}
                aria-pressed={id === k}
                onClick={() => {
                  if (k !== id) recut(k)
                }}
              >
                <img src={photo(k)} alt="" />
                <span>{outlines[i]}</span>
              </button>
            ))}
          </div>
          <div className="cutLine">
            {Object.entries(hemPresets(wear, id)).map(([n, v]) => (
              <button key={n} aria-pressed={s.hem === v} onClick={() => change({ hem: v })}>
                {n}
              </button>
            ))}
          </div>
          <Meter label="Hem height" min={-100} value={s.hem} set={(hem) => change({ hem }, 'hem')} />
          <Meter label="Skirt flare" min={-100} value={s.sweep} set={(sweep) => change({ sweep }, 'flare')} />
          <Meter label="Fold depth" value={a.depth} set={(depth) => spec({ depth }, 'depth')} />
          <Meter
            label="Fold count"
            min={8}
            max={24}
            value={a.waves}
            set={(waves) => spec({ waves }, 'waves')}
          />
          <Meter label="Hem slope" min={-100} value={s.bias} set={(bias) => change({ bias }, 'bias')} />
          {options.includes('neckline') && (
            <Meter
              label="Neckline height"
              min={-100}
              value={s.neckline}
              set={(neckline) => change({ neckline }, 'neck')}
            />
          )}
          <div className="cutLine seamChoices">
            {borders.map((b) => (
              <button key={b} aria-pressed={s.border === b} onClick={() => change({ border: b })}>
                {b}
              </button>
            ))}
          </div>
          <div className="cutLine">
            <button aria-pressed={s.belt} onClick={() => change({ belt: !s.belt })}>
              Belt
            </button>
            {options.includes('sleeves') && (
              <button aria-pressed={s.sleeves} onClick={() => change({ sleeves: !s.sleeves })}>
                Sleeves
              </button>
            )}
            <button
              onClick={() =>
                change({ hem: 0, bias: 0, sweep: 0, neckline: 0, atelier: { ...a, depth: 24, waves: 16 } })
              }
            >
              <Undo2 /> Reset shape
            </button>
          </div>
        </>
      )}
      {tab === 1 && (
        <>
          <div className="cutDyes">
            {colorPicker('color', 'Main')}
            {colorPicker('accent', 'Panel')}
            {colorPicker('trim', 'Thread')}
          </div>
          <div className="cutSwatches">
            {colors.map((c) => (
              <button
                key={c}
                aria-label={'Use ' + c}
                aria-pressed={s[dye] === c}
                style={{ background: c }}
                onClick={() => change({ [dye]: c })}
              />
            ))}
          </div>
          <Select label="Material" options={fabrics} value={s.fabric} set={(fabric) => change({ fabric })} />
          <Select
            label="Panel layout"
            options={panelStyles}
            value={a.panel}
            set={(panel) => spec({ panel })}
          />
          <Select
            label="Base pattern"
            options={patterns}
            value={s.pattern}
            set={(pattern) => change({ pattern })}
          />
          {s.pattern !== 'Solid' && (
            <Meter
              label="Pattern scale"
              min={-100}
              value={s.scale}
              set={(scale) => change({ scale }, 'scale')}
            />
          )}
          <Meter label="Lustre" min={-100} value={s.lustre} set={(lustre) => change({ lustre }, 'lustre')} />
          <Meter label="Waistline" min={-100} value={a.seam} set={(seam) => spec({ seam }, 'waist')} />
          <Meter label="Sash width" value={a.sash} set={(sash) => spec({ sash }, 'sash')} />
          <Select label="Hem edge" options={borders} value={s.border} set={(border) => change({ border })} />
        </>
      )}
      {tab === 2 && (
        <>
          <Select label="Embroidery" value={a.motif} set={(motif) => spec({ motif })} options={ornaments} />
          {a.motif !== 'My stitches' && (
            <button className="stitchGo" onClick={() => spec({ motif: 'My stitches' })}>
              <Pencil /> Draw a motif <ChevronRight />
            </button>
          )}
          {a.motif !== 'None' && (
            <>
              <Select label="Placement" value={a.area} set={(area) => spec({ area })} options={placements} />
              <label className="cutSelect">
                Thread shade
                <input
                  aria-label="Thread shade"
                  type="color"
                  value={s.trim}
                  onChange={(e) => change({ trim: e.target.value }, 'trim')}
                />
              </label>
              {a.motif === 'My stitches' && (
                <Stitches a={a} color={s.color} ink={tileInk} change={(tile) => spec({ tile }, 'stitch')} />
              )}
              <Meter
                label="Repeats"
                min={6}
                max={32}
                value={a.repeat}
                set={(repeat) => spec({ repeat }, 'repeat')}
              />
              <Meter
                label="Thread opacity"
                value={a.intensity}
                set={(intensity) => spec({ intensity }, 'intensity')}
              />
            </>
          )}
        </>
      )}
      {tab === 3 && (
        <>
          <p>Apply a starting design. Your shoes and accessories stay in the outfit.</p>
          <div className="cutCards ideas">
            {dressBook.map((v, i) => (
              <button
                key={v.cut}
                onClick={() => {
                  recut(v.cut, i)
                  go(0)
                }}
              >
                <img alt="" src={assetUrl('./previews/design' + i + '.webp')} />
                <span>{v.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
