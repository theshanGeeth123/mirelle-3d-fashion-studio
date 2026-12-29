import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Pin, Trash2, ArrowRight, Check, Heart, Columns2, RotateCcw, Sparkles } from 'lucide-react'
import {
  active,
  wear,
  swatches,
  items,
  piece,
  fits,
  tailored,
  camera0,
  stage0,
  type Look,
  type Surface,
} from './catalog'
import { edit, privatize, store, finish, type Owned } from './session'
import { assetUrl } from './assets'
import { Studio } from './renderer'
import { PhotoInput, type Go } from './Identity'
import { combinations, defaults, changed, events, styles, type Options, type Result } from './stylist'
const toggle = (a: string[], k: string) => (a.includes(k) ? a.filter((j) => j !== k) : [...a, k])
const lab = (k: string) => piece(k)?.title || k
const pic = (k: string) => assetUrl('./previews/' + k + '.webp')
function Select({
  label,
  list,
  value,
  set,
}: {
  label: string
  list: string[]
  value: string
  set: (s: string) => void
}) {
  return (
    <label>
      {label}
      <select className="field" aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
        {list.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </label>
  )
}
export function Cut({
  id,
  s,
  update,
}: {
  id: string
  s: Surface
  update: (fn: (a: Surface) => void) => void
}) {
  const kind = piece(id)?.slot
  if (!tailored(id) || kind === 'Shoes') return null
  return (
    <>
      <div className="pills">
        {['Fitted', 'Regular', 'Relaxed'].map((k, i) => (
          <button
            key={k}
            className={s.cut === i - 1 ? 'sel' : ''}
            onClick={() => update((t) => (t.cut = i - 1))}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="pills">
        {kind === 'Tops' && (
          <button onClick={() => update((t) => (t.tucked = !s.tucked))}>
            {s.tucked ? 'Untuck' : 'Tuck in'}
          </button>
        )}
        {id === 'oxford' && (
          <button onClick={() => update((t) => (t.rolled = !s.rolled))}>
            {s.rolled ? 'Full sleeve' : 'Roll sleeves'}
          </button>
        )}
        {kind === 'Layers' && (
          <button onClick={() => update((t) => (t.open = !s.open))}>
            {s.open ? 'Close jacket' : 'Open jacket'}
          </button>
        )}
      </div>
    </>
  )
}
export function Closet({ l }: { l: Look }) {
  const d = store((s) => s.draft)
  const own = d.closet.filter((a) => fits(l.id, a.id))
  const [id, choose] = useState(active(l.wear)[0]),
    [label, name] = useState(''),
    [price, cost] = useState(''),
    [image, set] = useState(''),
    [s, finish] = useState<Surface>(l.wear.colors[id])
  const update = (fn: (a: Surface) => void) => {
    const a = structuredClone(s)
    fn(a)
    finish(a)
  }
  function save() {
    privatize()
    edit((t) => {
      const a: Owned = {
        id,
        label: label || lab(id),
        image,
        price: price ? +price : undefined,
        surface: structuredClone(s),
      }
      t.closet = [a, ...t.closet.filter((i) => i.id !== id)]
      t.frame.look.wear.colors[id] = a.surface
      wear(t.frame.look.wear, id)
    })
    set('')
    cost('')
    name('')
  }
  return (
    <details className="closet">
      <summary>My closet · {own.length}</summary>
      <p>
        Choose the closest 3D cut. A photo samples its center color only. Back, drape and fit are
        approximations. Only a small thumbnail can be saved with a private profile.
      </p>
      <select
        className="field"
        aria-label="Closest 3D cut"
        value={id}
        onChange={(e) => {
          const k = e.target.value
          choose(k)
          finish(l.wear.colors[k])
        }}
      >
        {items
          .filter((i) => i.id !== 'bare' && fits(l.id, i.id))
          .map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
      </select>
      <PhotoInput
        label="Garment photo"
        onImage={(a) => {
          const c = document.createElement('canvas')
          c.width = c.height = 128
          const ctx = c.getContext('2d')!
          ctx.drawImage(a, 0, 0, 128, 128)
          set(c.toDataURL('image/webp', 0.84))
          const data = ctx.getImageData(50, 50, 28, 28).data
          const col = [0, 0, 0]
          for (let i = 0; i < data.length; i += 4) for (let j = 0; j < 3; j++) col[j] += data[i + j]
          update(
            (t) =>
              (t.color =
                '#' +
                col
                  .map((n) =>
                    Math.round(n / 784)
                      .toString(16)
                      .padStart(2, '0'),
                  )
                  .join('')),
          )
        }}
      />
      <div className="sample">
        {image && <img alt="Photo" src={image} />}
        <img alt="Cut" src={pic(id)} />
        <label>
          Color
          <input type="color" value={s.color} onChange={(e) => update((t) => (t.color = e.target.value))} />
        </label>
      </div>
      <Cut id={id} s={s} update={update} />
      <div className="splitFields">
        <input
          className="field"
          placeholder="My shirt"
          aria-label="Closet label"
          maxLength={34}
          value={label}
          onChange={(e) => name(e.target.value)}
        />
        <input
          type="number"
          className="field"
          placeholder="LKR · optional"
          aria-label="Item price"
          min={0}
          value={price}
          onChange={(e) => cost(e.target.value)}
        />
      </div>
      <button className="primary wide" onClick={save} disabled={+price < 0}>
        {own.some((c) => c.id === id) ? 'Update cut & try on' : 'Add to closet & try on'}
      </button>
      {own.map((a) => (
        <div className="entry" key={a.id}>
          <button
            onClick={() =>
              edit((t) => {
                t.frame.look.wear.colors[a.id] = structuredClone(a.surface)
                wear(t.frame.look.wear, a.id)
              })
            }
          >
            {a.image && <img alt="" src={a.image} />}
            <img alt="" src={pic(a.id)} />
            {a.label}
          </button>
          <button
            aria-label={'Delete ' + a.label}
            onClick={() =>
              edit((t) => {
                t.closet = t.closet.filter((i) => i.id !== a.id)
              })
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </details>
  )
}
export type Pair = [Look, Look]
export function StyleMe({
  go,
  compare,
}: {
  go: Go
  compare: (pair: Pair, pins: string[], allowed: string[]) => void
}) {
  const d = store((s) => s.draft),
    l = d.frame.look
  const [o, set] = useState<Options>(() => ({
      ...defaults(),
      favorites: d.faves,
    })),
    [out, render] = useState<Result[]>(),
    [images, paint] = useState<string[]>([]),
    [selected, select] = useState<number[]>([]),
    [message, say] = useState(''),
    [saved, save] = useState<string[]>([]),
    [swap, choose] = useState('')
  const change = (values: Partial<Options>) => {
    set({
      ...o,
      ...values,
    })
    render(undefined)
    select([])
    say('')
  }
  const signature = JSON.stringify([
    l.shape,
    l.eye,
    l.hair,
    l.hairColor,
    l.makeup,
    l.faceMap,
    l.id,
    d.person?.uid,
  ])
  useEffect(() => {
    render(undefined)
    select([])
  }, [signature])
  const lookKey = JSON.stringify(out?.map((v) => v.look))
  useEffect(() => {
    let valid = true,
      st: Studio | undefined
    paint([])
    save([])
    if (!out?.length) return
    const timer = setTimeout(async () => {
      try {
        st = new Studio(document.createElement('canvas'))
        st.resize(260, 410)
        for (const r of out) {
          if (!valid || !(await st.dress([r.look])) || !valid) break
          const shot = st
            .pixels(
              {
                ...camera0(),
                angle: -0.24,
              },
              {
                ...stage0(),
                light: d.frame.stage.light,
              },
              260,
              410,
            )
            .toDataURL('image/webp', 0.92)
          if (valid) paint((a) => [...a, shot])
          await new Promise((res) => setTimeout(res, 15))
        }
      } catch {
        if (valid) say('Preview unavailable. Choose Try on to view the full 3D look.')
      } finally {
        if (st) {
          st.free()
          st.renderer.forceContextLoss()
        }
      }
    }, 80)
    return () => {
      valid = false
      clearTimeout(timer)
    }
  }, [lookKey])
  const pin = (k: string) => {
    const next = o.pins.includes(k)
      ? o.pins.filter((i) => i !== k)
      : [...o.pins.filter((i) => !piece(k) || piece(i)?.slot !== piece(k).slot), k]
    change({
      pins: next,
    })
  }
  const collectionCloset = d.closet.filter((a) => fits(l.id, a.id))
  function generate(opts = o) {
    const result = combinations(l, opts, collectionCloset)
    set(opts)
    render(result)
    select([])
    choose('')
    say(
      result.length < 3
        ? opts.owned
          ? 'Your closet limits these combinations. Add another cut or turn off Owned only to include other pieces.'
          : opts.budget
            ? 'Only items with known prices inside your budget qualify.'
            : 'Check pins, coverage and exclusions. Only compatible looks are shown.'
        : '',
    )
  }
  const allowedShoes = items
    .filter(
      (i) =>
        i.id !== 'bare' &&
        i.slot === 'Shoes' &&
        fits(l.id, i.id) &&
        !o.skip.includes(i.id) &&
        (!o.flat || !['heels', 'boot'].includes(i.id)) &&
        (!o.owned || collectionCloset.some((c) => c.id === i.id)) &&
        !o.budget &&
        (collectionCloset.find((c) => c.id === i.id)?.surface.color || l.wear.colors[i.id].color) !==
          swatches[o.avoid],
    )
    .map((i) => i.id)
  const saveLook = (v: Result, i: number) => {
    edit((t) => {
      t.saved.unshift({
        uid: crypto.randomUUID?.() || String(Date.now()),
        title: v.name + ' · ' + o.event,
        rev: t.person?.revision,
        frame: {
          ...structuredClone(t.frame),
          look: structuredClone(v.look),
        },
        image: images[i],
        star: true,
      })
    })
    save((a) => [...a, v.name])
  }
  const pins = [...new Set([...active(l.wear).filter((i) => i !== 'bare'), ...l.wear.gear, ...o.pins])]
  return (
    <div className="stylist">
      <div className="row2">
        <b>Keep these pieces</b>
        <button onClick={() => go('Wardrobe')}>
          Wardrobe
          <ArrowRight />
        </button>
      </div>
      <div className="pills">
        {pins.map((k) => (
          <button
            key={k}
            aria-pressed={o.pins.includes(k)}
            className={o.pins.includes(k) ? 'sel' : ''}
            onClick={() => pin(k)}
          >
            <Pin />
            {lab(k)}
          </button>
        ))}
      </div>
      <div className="splitFields">
        <Select
          label="Occasion"
          list={events}
          value={o.event}
          set={(event) =>
            change({
              event,
            })
          }
        />
        <Select
          label="My style"
          list={styles}
          value={o.style}
          set={(style) =>
            change({
              style,
            })
          }
        />
        <Select
          label="Weather"
          list={['Warm', 'Mild', 'Cool']}
          value={o.weather}
          set={(weather) =>
            change({
              weather,
            })
          }
        />
        <Select
          label="Preferred color"
          list={['Any', ...Object.keys(swatches)]}
          value={o.preferred}
          set={(preferred) =>
            change({
              preferred,
            })
          }
        />
      </div>
      <div className="ticks">
        {(
          [
            ['flat', 'Avoid heels'],
            ['coverage', 'Cover shoulders'],
            ['comfort', 'Prioritize comfort'],
            ['owned', 'Owned only'],
          ] as const
        ).map(([k, n]) => (
          <label className="tick" key={k}>
            <input
              type="checkbox"
              checked={o[k]}
              onChange={(e) =>
                change({
                  [k]: e.target.checked,
                })
              }
            />
            {n}
          </label>
        ))}
      </div>
      <details>
        <summary>Exclude items, color & budget</summary>
        <div className="splitFields">
          <Select
            label="Avoid color"
            list={['None', ...Object.keys(swatches)]}
            value={o.avoid}
            set={(avoid) =>
              change({
                avoid,
              })
            }
          />
          <label>
            Max LKR
            <input
              className="field"
              placeholder="Optional"
              type="number"
              min="0"
              value={o.budget}
              onChange={(e) =>
                change({
                  budget: e.target.value,
                })
              }
            />
          </label>
        </div>
        <p>With a budget, only your priced items qualify.</p>
        <select
          className="field"
          aria-label="Disliked item"
          value=""
          onChange={(e) =>
            change({
              skip: toggle(o.skip, e.target.value),
            })
          }
        >
          <option value="" disabled>
            Exclude a piece…
          </option>
          {items
            .filter((i) => fits(l.id, i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
        </select>
        <div className="pills">
          {o.skip.map((k) => (
            <button
              className="sel"
              key={k}
              onClick={() =>
                change({
                  skip: toggle(o.skip, k),
                })
              }
            >
              {lab(k)} ×
            </button>
          ))}
        </div>
      </details>
      <button className="primary wide" onClick={() => generate()}>
        <Sparkles />
        Style me
      </button>
      {message && <p role="status">{message}</p>}
      {out && out.length > 1 && (
        <button
          className="border wide"
          onClick={() => {
            const [i, j] = selected.length === 2 ? selected : [0, 1]
            compare([out[i].look, out[j].look], o.pins, allowedShoes)
          }}
        >
          <Columns2 />
          {selected.length === 2 ? 'Compare selected' : 'Compare first two'}
        </button>
      )}
      {out?.map((v, i) => {
        const ids = active(v.look.wear)
        return (
          <article className="suggest" key={v.name}>
            <div className="result">
              <button
                className="shot"
                onClick={() => edit((t) => (t.frame.look.wear = structuredClone(v.look.wear)))}
              >
                {images[i] ? (
                  <img alt={l.name + ' in ' + v.name} src={images[i]} />
                ) : (
                  <span className="spin" />
                )}
              </button>
              <div>
                <h2>{v.name}</h2>
                <b>{ids.map(lab).join(' · ')}</b>
                <p>{v.reason}</p>
                {v.cost != null && <p>LKR {v.cost}</p>}
                <button
                  className="miniPrimary"
                  onClick={() => edit((t) => (t.frame.look.wear = structuredClone(v.look.wear)))}
                >
                  Try on
                </button>
              </div>
            </div>
            <div className="pills">
              <button disabled={!images[i] || saved.includes(v.name)} onClick={() => saveLook(v, i)}>
                <Heart />
                {saved.includes(v.name) ? 'Saved' : 'Save'}
              </button>
              <button
                className={selected.includes(i) ? 'sel' : ''}
                onClick={() =>
                  select(selected.includes(i) ? selected.filter((j) => j !== i) : [...selected.slice(-1), i])
                }
              >
                Compare
              </button>
              <button onClick={() => choose(swap === v.name ? '' : v.name)}>Swap / pin</button>
              <button
                onClick={() =>
                  generate({
                    ...o,
                    favorites: [...new Set([...o.favorites, ...ids])],
                  })
                }
              >
                More like this
              </button>
              <button
                onClick={() =>
                  generate({
                    ...o,
                    negative: [...new Set([...o.negative, ...ids])],
                  })
                }
              >
                Less like this
              </button>
            </div>
            {swap === v.name &&
              ids.map((k) => (
                <div className="row2" key={k}>
                  <button
                    onClick={() => {
                      edit((t) => (t.frame.look.wear = structuredClone(v.look.wear)))
                      pin(k)
                    }}
                  >
                    <Pin />
                    {lab(k)}
                  </button>
                  <button
                    disabled={o.pins.includes(k)}
                    onClick={() => {
                      const opt = {
                        ...o,
                        pins: [...new Set([...o.pins, ...ids.filter((j) => j !== k)])],
                        skip: [...o.skip, k],
                      }
                      const next = combinations(l, opt, collectionCloset).find(
                        (x) =>
                          active(x.look.wear).length === ids.length &&
                          active(x.look.wear).every(
                            (j) => ids.includes(j) || piece(j).slot === piece(k).slot,
                          ),
                      )
                      if (!next) return say('No compatible swap for ' + lab(k) + ' with these constraints.')
                      render(
                        out.map((r, j) =>
                          j === i
                            ? {
                                ...next,
                                name: v.name,
                              }
                            : r,
                        ),
                      )
                    }}
                  >
                    <RotateCcw />
                    Swap
                  </button>
                </div>
              ))}
          </article>
        )
      })}
      <p>Style preview only. Size unavailable.</p>
    </div>
  )
}
export function MirrorPanel({
  ab,
  set,
  pins,
  allowed,
  split,
  divide,
}: {
  ab: Pair
  set: (v: Pair) => void
  pins: string[]
  allowed: string[]
  split: number
  divide: (n: number) => void
}) {
  const d = store((s) => s.draft),
    w = ab[1].wear
  const [applied, setApplied] = useState('')
  const locked = pins.includes(w.shoes) || !allowed.length
  return (
    <div className="mirrorTools">
      <div className="pills">
        <button className={split < 0 ? 'sel' : ''} onClick={() => divide(-1)}>
          Side by side
        </button>
        <button className={split >= 0 ? 'sel' : ''} onClick={() => divide(0.5)}>
          Split mirror
        </button>
        <button
          onClick={() =>
            edit((t) => {
              const s = t.frame.stage
              s.pose = s.pose === 'Walk' ? 'Fitting' : 'Walk'
              s.paused = false
            })
          }
        >
          {d.frame.stage.pose === 'Walk' ? 'Stand' : 'Walk together'}
        </button>
      </div>
      {split >= 0 && (
        <input
          aria-label="Split position"
          type="range"
          min=".04"
          max=".96"
          step=".01"
          value={split}
          onChange={(e) => divide(+e.target.value)}
        />
      )}
      {ab.map((l, i) => (
        <div key={i} className="well">
          <b>
            {i ? 'B' : 'A'} · {l.name}
          </b>
          <p>{active(l.wear).map(lab).join(' · ')}</p>
          <button
            onClick={() => {
              edit((t) => {
                t.frame.look.wear = structuredClone(l.wear)
              })
              setApplied('Outfit ' + (i ? 'B' : 'A') + ' applied. Return to editing to see it.')
            }}
          >
            Apply outfit {i ? 'B' : 'A'}
          </button>
        </div>
      ))}
      {applied && <p role="status">{applied}</p>}
      <label>
        Right shoe {pins.includes(w.shoes) ? '· pinned' : !allowed.length ? '· no alternative' : ''}
        <select
          disabled={locked}
          className="field"
          aria-label="Right shoe"
          value={w.shoes}
          onChange={(e) => {
            const b = structuredClone(ab[1])
            const k = e.target.value
            wear(b.wear, k)
            const c = d.closet.find((t) => t.id === k)
            if (c) b.wear.colors[k] = structuredClone(c.surface)
            setApplied('')
            set([ab[0], b])
          }}
        >
          {[...new Set([w.shoes, ...allowed])].map((k) => (
            <option key={k} value={k}>
              {lab(k)}
            </option>
          ))}
        </select>
      </label>
      <div className="sub">What changed</div>
      {changed(ab[0].wear, w).map((k) => (
        <p key={k}>{k}</p>
      ))}
    </div>
  )
}
