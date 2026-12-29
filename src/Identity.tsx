import {
  allZones,
  checkGuides,
  eyeAngle,
  matchRegions,
  moveGuides,
  pairs,
  zones,
  type Zone,
} from './portraitFit'
import { useState, useEffect, useRef, useMemo, type ReactNode } from 'react'
import { Camera, ScanFace, UserPlus, ArrowRight, Check, ImagePlus, Lock, Unlock, Trash2 } from 'lucide-react'
import { fresh, models, castOrder, wear, clamp, toggleOutfit, type Values, type Look } from './catalog'
import {
  store,
  edit,
  finish,
  forget,
  privatize,
  remember,
  baseline,
  listPeople,
  reopen,
  beginProfile,
  backupJSON,
  switchDraft,
  initial,
} from './session'
import {
  defaultPoints,
  profilePoints,
  names,
  sideNames,
  locate,
  quality,
  shapeFit,
  texture,
  type XY,
} from './likeness'
import { adjustPoints, mirror68 } from './photoProjection'
import { dimensions, engine, guides } from './measure'
export type Go = (tab: string, k?: string) => void
type View = (k: string) => void
export const labels: Record<string, string> = { Models: 'My Avatar', Makeup: 'Makeup' }
const personal = (fn: () => void) => {
  privatize()
  fn()
}
function SavePrivate() {
  const d = store((s) => s.draft)
  return (
    <details className="privacy">
      <summary>Privacy & backups</summary>
      <p>
        Only this browser can reopen profiles saved here. Other users of this browser can see them. A private
        profile includes measurements, avatar, optional face texture, outfit images and closet thumbnails.
        Source portraits stay in memory.
      </p>
      {!d.person?.persist && (
        <button
          className="border wide"
          onClick={() => {
            if (confirm('Save this private profile and derived images on this device?')) remember()
          }}
        >
          Save profile on this device
        </button>
      )}
      <button
        className="border wide"
        onClick={() => {
          if (
            !confirm(
              'Download the current avatar, optional facial texture, measurements, outfit and camera? This file is private.',
            )
          )
            return
          const a = document.createElement('a')
          a.href = URL.createObjectURL(new Blob([backupJSON(d)], { type: 'application/json' }))
          a.download = 'Maison-private.json'
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 8000)
        }}
      >
        Download private backup
      </button>
      <button
        className="border wide"
        onClick={() => {
          if (
            confirm('Clear all Maison profiles, looks and preferences? Earlier editions keep their own data.')
          )
            forget(undefined, true)
        }}
      >
        Clear Maison data
      </button>
    </details>
  )
}
export function Identity({
  go,
  children,
  compare,
}: {
  go: Go
  children: ReactNode
  compare: (p: [Look, Look], pin: string[], shoes: string[]) => void
}) {
  const d = store((s) => s.draft),
    l = d.frame.look
  const [creating, create] = useState(false),
    [id, choose] = useState(l.id)
  const people = listPeople()
  function begin(mode: string) {
    beginProfile(id)
    create(false)
    if (mode !== 'model') go('Face', mode)
  }
  return (
    <div className="identity">
      {!creating && !d.person && (
        <button
          className="primary wide create"
          onClick={() => {
            choose(l.id)
            create(true)
          }}
        >
          <UserPlus />
          Create my avatar
          <ArrowRight />
        </button>
      )}
      {creating && (
        <section className="well">
          <b>Choose a starting face</b>
          <div className="facestrip">
            {[...castOrder.filter((t) => t.i === l.id), ...castOrder.filter((t) => t.i !== l.id)].map(
              ({ m, i }) => (
                <button
                  key={i}
                  title={m.name}
                  aria-pressed={i === id}
                  className={i === id ? 'sel' : ''}
                  onClick={() => choose(i)}
                >
                  <img
                    alt={m.name}
                    src={window.mirelleFiles?.['./previews/m' + i + '.webp'] || './previews/m' + i + '.webp'}
                  />
                </button>
              ),
            )}
          </div>
          <p>
            Start with {models[id].name}. Edit any feature. Your draft stays in memory until you choose to
            save.
          </p>
          <button className="primary wide" onClick={() => begin('photos')}>
            <ScanFace />
            Use my photos
          </button>
          <button className="wide border" onClick={() => begin('manual')}>
            Build manually
          </button>
          <div className="row2">
            <button onClick={() => begin('model')}>Start with a model</button>
            <button onClick={() => create(false)}>Cancel</button>
          </div>
        </section>
      )}
      {!creating && d.person && (
        <section className="well">
          <div className="row2">
            <b>My mirror · v{d.person.revision}</b>
            <span>{d.person.persist ? 'On device' : 'Session only'}</span>
          </div>
          <input
            className="field"
            aria-label="Profile name"
            placeholder="Name your avatar"
            maxLength={32}
            value={l.name}
            onBlur={finish}
            onChange={(e) =>
              edit((t) => {
                t.frame.look.name = e.target.value
              }, 'name')
            }
          />
          <div className="pills">
            <button onClick={() => go('Face')}>Edit face</button>
            <button onClick={() => go('Body')}>Edit body</button>
            <button onClick={() => beginProfile(l.id, true)}>Duplicate</button>
          </div>
          {!d.person.persist && (
            <button
              className="primary wide"
              onClick={() => {
                if (
                  confirm(
                    'Save this avatar, measurements, derived textures, closet and thumbnails locally on this device?',
                  )
                )
                  remember()
              }}
            >
              Save profile on this device
            </button>
          )}
          {d.versions?.length ? (
            <details>
              <summary>Compare earlier revisions</summary>
              <p className="helper">
                See your previous shape and your current avatar in the same clothes. Up to four earlier
                versions are kept.
              </p>
              {d.versions.map((v) => (
                <button
                  className="wide border"
                  key={v.revision}
                  onClick={() =>
                    compare(
                      [
                        {
                          ...structuredClone(v.look),
                          name: 'Revision ' + v.revision,
                          wear: structuredClone(l.wear),
                        },
                        { ...structuredClone(l), name: 'Current' },
                      ],
                      [l.wear.shoes],
                      [],
                    )
                  }
                >
                  Compare v{v.revision} with current
                </button>
              ))}
            </details>
          ) : null}
          <div className="row2">
            <button
              onClick={() => {
                choose(l.id)
                create(true)
              }}
            >
              New avatar
            </button>
            <button onClick={() => forget()}>{d.person.persist ? 'Browse models' : 'Discard draft'}</button>
          </div>
        </section>
      )}
      {people.length > 0 && (
        <>
          <div className="sub">On this device</div>
          {people.map((p) => (
            <div className="entry" key={p.uid}>
              <button
                onClick={() => {
                  try {
                    reopen(p.uid)
                    create(false)
                  } catch {
                    alert('Unable to read that profile. Your draft is unchanged.')
                  }
                }}
              >
                {p.name || 'My avatar'} · v{p.revision}
              </button>
              <button
                aria-label={'Forget ' + p.name}
                onClick={() => {
                  if (confirm('Forget this profile, its looks and its pictures permanently?')) forget(p.uid)
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </>
      )}
      {!creating && !d.person && children}
      <SavePrivate />
    </div>
  )
}
export function PhotoInput({
  onImage,
  label = 'Choose photo',
}: {
  onImage: (src: HTMLCanvasElement) => void
  label?: string
}) {
  const pick = useRef<HTMLInputElement>(null),
    vid = useRef<HTMLVideoElement>(null),
    source = useRef<MediaStream | null>(null),
    live = useRef(true)
  const [message, say] = useState(''),
    [camera, request] = useState(false)
  const stop = () => {
    source.current?.getTracks().forEach((t) => t.stop())
    source.current = null
    request(false)
  }
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
      source.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])
  function read(input: CanvasImageSource, w: number, h: number) {
    if (!w || !h) return say('Wait for the preview, then capture.')
    const a = document.createElement('canvas'),
      s = Math.min(1, 1400 / Math.max(w, h))
    a.width = w * s
    a.height = h * s
    a.getContext('2d')!.drawImage(input, 0, 0, a.width, a.height)
    say('')
    onImage(a)
    stop()
  }
  return (
    <>
      <input
        ref={pick}
        aria-label={label}
        type="file"
        hidden
        accept="image/jpeg,image/webp,image/png"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            if (f.size > 16000000 || !/^image\/(jpeg|webp|png)$/.test(f.type)) throw Error()
            const b = await createImageBitmap(f)
            if (live.current) read(b, b.width, b.height)
            b.close()
          } catch {
            say('Cannot open this photo. Choose a JPG, PNG or WebP under 16 MB.')
          }
        }}
      />
      <div className="pills">
        <button onClick={() => pick.current?.click()}>
          <ImagePlus />
          {label}
        </button>
        <button
          onClick={async () => {
            stop()
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user' },
                audio: false,
              })
              if (!live.current) {
                stream.getTracks().forEach((t) => t.stop())
                return
              }
              source.current = stream
              request(true)
              vid.current!.srcObject = stream
              await vid.current!.play()
              say('')
            } catch {
              stop()
              say('Camera unavailable. Choose a local photo or continue manually.')
            }
          }}
        >
          <Camera />
          Camera
        </button>
      </div>
      <video ref={vid} hidden={!camera} muted playsInline style={{ width: '100%' }} />
      {camera && (
        <div className="pills">
          <button
            onClick={() => {
              const v = vid.current!
              read(v, v.videoWidth, v.videoHeight)
            }}
          >
            Capture
          </button>
          <button onClick={stop}>Stop camera</button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </>
  )
}
type Ref = {
  img: HTMLCanvasElement
  canvas: HTMLCanvasElement
  p: XY[]
  dense?: XY[]
  angle: number
  flip: boolean
  zoom: number
  x: number
  y: number
}
function draw(r: Ref) {
  const c = r.canvas.getContext('2d', { willReadFrequently: true })!,
    { img } = r
  const s = (600 * r.zoom) / Math.min(img.width, img.height)
  c.fillStyle = '#d3cbc4'
  c.fillRect(0, 0, 600, 600)
  c.save()
  c.translate(300 + r.x * 2, 300 + r.y * 2)
  c.rotate((r.angle * Math.PI) / 180)
  c.scale((r.flip ? -1 : 1) * s, s)
  c.drawImage(img, -img.width / 2, -img.height / 2)
  c.restore()
}
export function FaceGuide({ open, frame, go }: { open: boolean; frame: View; go: Go }) {
  const l = store((s) => s.draft.frame.look)
  const [refs, set] = useState<(Ref | undefined)[]>([]),
    [index, tab] = useState(0),
    [msg, say] = useState(''),
    [skin, useSkin] = useState(true),
    [pigment, usePigment] = useState(true),
    [detail, setDetail] = useState(98),
    [opacity, setOpacity] = useState(0.93),
    [guides, grid] = useState(true),
    [landmarks, showLandmarks] = useState(false),
    [busy, wait] = useState(false),
    [before, save] = useState<Look>(),
    [trial, preview] = useState<{ look: Look; origin: Look; patch: Values }>(),
    [strength, power] = useState(92),
    [linked, link] = useState(false),
    [areas, include] = useState<Zone[]>(allZones),
    [selected, choose] = useState(0)
  const r = refs[index],
    img = useRef<HTMLCanvasElement>(null),
    drag = useRef<number | null>(null),
    serial = useRef(0)
  const namesList = index ? sideNames : names
  const meshMarks = useMemo(
    () => (!index && r && landmarks ? adjustPoints(r.p, r.dense) : undefined),
    [index, r, landmarks],
  )
  const lens = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!r || !lens.current || !r.p[selected]) return
    const c = lens.current.getContext('2d')!
    const [x, y] = r.p[selected]
    c.fillStyle = '#41423f'
    c.fillRect(0, 0, 184, 184)
    c.drawImage(r.canvas, x * 2 - 50, y * 2 - 50, 100, 100, 0, 0, 184, 184)
    c.lineWidth = 2
    c.strokeStyle = '#fff'
    c.beginPath()
    c.arc(92, 92, 9, 0, Math.PI * 2)
    c.stroke()
    c.fillStyle = '#ffc854'
    c.fillRect(90, 90, 4, 4)
  }, [r, selected])
  useEffect(() => {
    if (!trial) return
    if (trial.origin !== l) {
      preview(undefined)
      say('Preview cleared after an edit.')
      return
    }
    window.dispatchEvent(new CustomEvent('maison-preview-face', { detail: trial.look }))
    return () => {
      window.dispatchEvent(new CustomEvent('maison-preview-face'))
    }
  }, [trial, l])
  function invalidate() {
    if (trial) {
      preview(undefined)
      say('Preview again to see your changes.')
    }
  }
  useEffect(
    () => () => {
      serial.current++
    },
    [],
  )
  useEffect(() => {
    if (r && img.current) img.current.getContext('2d')!.drawImage(r.canvas, 0, 0)
  }, [r, index])
  function update(q?: Ref) {
    invalidate()
    set((old) => {
      const a = [...old]
      a[index] = q
      return a
    })
  }
  async function detect(q: Ref) {
    const n = ++serial.current
    wait(true)
    say('Finding eyes, brows, nose, lips and jaw on this device…')
    try {
      const { p, dense, confident } = await locate(q.canvas)
      if (n !== serial.current) return
      const detected = { ...q, p, dense }
      update(detected)
      const skew = Math.abs(p[3][1] - p[0][1]) > 14 || Math.abs(p[0][0] + p[3][0] - 2 * p[8][0]) > 35
      say(
        quality(q.canvas) +
          (skew ? 'Turn straight toward the camera and level the eyes. ' : '') +
          '68 landmarks found. Drag one of the 18 guides to refine the fit.',
      )
      if (!skew && confident && areas.length && !refs[1]) fit(detected, quality(q.canvas))
      else if (!confident)
        say('Check the eyes, nose and lips before previewing. Adjust guides or zoom out for a wider crop.')
    } catch (e) {
      if (n === serial.current)
        say(
          (e as Error).message.includes('face')
            ? (e as Error).message
            : 'Automatic guides unavailable. Drag the manual points into place.',
        )
    } finally {
      if (n === serial.current) wait(false)
    }
  }
  function alter(delta: Partial<Ref>) {
    if (r) {
      const q = { ...r, ...delta }
      q.p = moveGuides(r.p, r, q)
      if (r.dense) {
        const moved = moveGuides(r.dense, r, q)
        q.dense = r.flip !== q.flip ? mirror68.map((i) => moved[i]) : moved
      }
      draw(q)
      update(q)
      say(
        index
          ? 'Align the profile points manually.'
          : 'Check the crop, then detect again or drag the points.',
      )
    }
  }
  function fit(ref = refs[0], warning = '') {
    if (!ref || !areas.length) return
    try {
      const current = store.getState().draft.frame.look
      if (current.id !== l.id) return
      const side = refs[1]?.p
      const aligned = checkGuides(ref.p, side)
      const dense = adjustPoints(ref.p, ref.dense)
      const base = { x: 0, y: 0, zoom: 1, angle: 0, flip: false }
      const straight = dense && moveGuides(dense, base, { ...base, angle: -eyeAngle(ref.p) })
      const patch = matchRegions(
        aligned,
        shapeFit(aligned, side),
        (before || current).shape,
        areas,
        strength,
        straight,
      )
      const sample = skin && detail ? texture(ref.canvas, ref.p, l.id, dense, areas, detail) : undefined
      if (sample && pigment && areas.includes('Outline')) {
        for (const k of ['tone', 'undertone'] as const) {
          const start = (before || current).shape[k]
          patch[k] = Math.round(start + (sample.tone[k] - start) * detail * 0.01)
        }
      }
      const look = {
        ...current,
        shape: { ...current.shape, ...patch },
        faceMap: sample?.url ?? current.faceMap,
      }
      preview({ look, origin: current, patch })
      say(
        warning +
          (dense ? '68 landmarks · ' : 'Manual guides · ') +
          'Previewing ' +
          Object.keys(patch).length +
          ' controls. Hold Compare to see the current face.' +
          (side ? ' Profile included.' : ''),
      )
      frame('Head front')
    } catch (e) {
      say((e as Error).message)
    }
  }
  function apply() {
    if (!trial || trial.origin !== l) return
    if (!before) save(structuredClone(l))
    const { patch, look } = trial
    preview(undefined)
    personal(() =>
      edit((d) => {
        Object.assign(d.frame.look.shape, patch)
        d.frame.look.faceMap = look.faceMap
      }),
    )
    say('Fit applied. Check both sides or fine-tune the sliders below.')
  }
  const at = (i: number, x: number, y: number) => {
    if (r) {
      if (busy) return
      const p = r.p.slice()
      const j = pairs[i]
      if (linked && !index && j !== i)
        p[j] = [clamp(p[j][0] + p[i][0] - x, 1, 299), clamp(p[j][1] + y - p[i][1], 1, 299)]
      p[i] = [clamp(x, 1, 299), clamp(y, 1, 299)]
      update({ ...r, p })
    }
  }
  return (
    <>
      <div className="pills">
        <button onClick={() => frame('Head front')}>Front</button>
        <button onClick={() => frame('Head ¾')}>Three-quarter</button>
        <button onClick={() => frame('Head side')}>Profile</button>
      </div>
      <details
        className="reference"
        open={open || !!refs[0]}
        onToggle={(e) => {
          if (!e.currentTarget.open) {
            serial.current++
            wait(false)
            invalidate()
          }
        }}
      >
        <summary>Use my photos</summary>
        <p>
          Choose a clear photo of yourself as an adult, facing forward with lips closed. Your 3D preview is
          built on this device. Add a side view for more accurate depth.
        </p>
        <div className="pills">
          {['Front portrait', 'Side · optional'].map((k, i) => (
            <button
              className={index === i ? 'sel' : ''}
              key={k}
              onClick={() => {
                invalidate()
                tab(i)
                choose(0)
                say('')
                frame(i ? 'Head side' : 'Head front')
              }}
              disabled={busy}
            >
              {k}
            </button>
          ))}
        </div>
        <PhotoInput
          key={index}
          label={r ? 'Retake' : 'Choose photo'}
          onImage={(source) => {
            privatize()
            const c = document.createElement('canvas')
            c.width = c.height = 600
            const q = {
              img: source,
              canvas: c,
              p: structuredClone(index ? profilePoints : defaultPoints),
              angle: 0,
              flip: false,
              zoom: 1,
              x: 0,
              y: 0,
            }
            draw(q)
            update(q)
            choose(0)
            if (!index) detect(q)
            else say('Face right. Drag forehead, bridge, nose tip, lips, chin and jaw guides into place.')
          }}
        />
        {r && (
          <>
            {!index && (
              <div className="photoPreview" aria-live="polite">
                <div>
                  <b>
                    {busy
                      ? 'Finding your features…'
                      : trial
                        ? 'Review your 3D face'
                        : r.dense
                          ? '68 landmarks · 18 guides'
                          : 'Manual alignment'}
                  </b>
                  <small>
                    {busy
                      ? 'Your photo stays on this device.'
                      : trial
                        ? 'Rotate the model or adjust a guide below.'
                        : 'Drag points to match your features.'}
                  </small>
                </div>
                {!busy &&
                  (trial ? (
                    <button className="primary" onClick={apply}>
                      Use this face
                    </button>
                  ) : (
                    <button className="border" disabled={!areas.length} onClick={() => fit()}>
                      Try in 3D
                    </button>
                  ))}
              </div>
            )}
            {!index && !busy && !trial && msg && <p role="status">{msg}</p>}
            <div className="refBox">
              <canvas width="600" height="600" ref={img} />
              <svg
                viewBox="0 0 300 300"
                style={{ opacity }}
                onPointerMove={(e) => {
                  if (drag.current == null) return
                  const b = e.currentTarget.getBoundingClientRect()
                  at(
                    drag.current,
                    ((e.clientX - b.left) * 300) / b.width,
                    ((e.clientY - b.top) * 300) / b.height,
                  )
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
              >
                {guides && (
                  <path d="M150 0V300M0 113H300M0 178H300M0 210H300" stroke="#fff9" strokeDasharray="4 4" />
                )}
                {meshMarks && (
                  <g fill="#fff" stroke="#19453a" pointerEvents="none" aria-hidden="true">
                    {[
                      [0, 16],
                      [17, 21],
                      [22, 26],
                      [27, 30],
                      [31, 35],
                      [36, 41],
                      [42, 47],
                      [48, 59],
                      [60, 67],
                    ].map(([a, b]) => (
                      <polyline
                        key={a}
                        fill="none"
                        stroke="#d0fff4"
                        strokeWidth=".85"
                        points={[...meshMarks.slice(a, b + 1), ...(a >= 36 ? [meshMarks[a]] : [])]
                          .map(([x, y]) => x + ',' + y)
                          .join(' ')}
                      />
                    ))}
                    {meshMarks.map(([x, y], i) => (
                      <circle key={i} r={1.42} cx={x} cy={y} />
                    ))}
                  </g>
                )}
                {r.p.map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={selected === i ? 5 : 3.9}
                    fill={selected === i ? '#ffcb59' : '#71253b'}
                    stroke="white"
                    strokeWidth="1.5"
                    tabIndex={0}
                    aria-label={namesList[i]}
                    onFocus={() => choose(i)}
                    onPointerDown={(e) => {
                      drag.current = i
                      choose(i)
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }}
                    onKeyDown={(e) => {
                      if (e.key.startsWith('Arrow')) {
                        e.preventDefault()
                        at(
                          i,
                          x + +(e.key === 'ArrowRight') - +(e.key === 'ArrowLeft'),
                          y + +(e.key === 'ArrowDown') - +(e.key === 'ArrowUp'),
                        )
                      }
                    }}
                  >
                    <title>{namesList[i]}</title>
                  </circle>
                ))}
              </svg>
            </div>
            <div className="fineGuide">
              <canvas aria-label="Magnified guide" ref={lens} width={184} height={184} />
              <div>
                <select
                  aria-label="Selected feature"
                  value={selected}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {namesList.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
                <div className="nudges">
                  {[
                    [-1, 0],
                    [0, -1],
                    [0, 1],
                    [1, 0],
                  ].map(([a, b], i) => (
                    <button
                      disabled={busy}
                      key={i}
                      aria-label={'Nudge ' + ['left', 'up', 'down', 'right'][i]}
                      onClick={() => at(selected, r.p[selected][0] + a, r.p[selected][1] + b)}
                    >
                      {['←', '↑', '↓', '→'][i]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {!index && (
              <label className="tick">
                <input type="checkbox" checked={linked} onChange={(e) => link(e.target.checked)} />
                Move paired guides together
              </label>
            )}
            <div className="row2">
              {!index && (
                <button
                  disabled={busy}
                  onClick={() => alter({ angle: ((r.angle - eyeAngle(r.p) + 540) % 360) - 180 })}
                >
                  Level eyes
                </button>
              )}
              <button onClick={() => grid(!guides)}>Toggle guides</button>
            </div>
            {!index && r.dense && (
              <label className="tick">
                <input
                  type="checkbox"
                  checked={landmarks}
                  onChange={(e) => showLandmarks(e.target.checked)}
                />
                Show all 68 landmarks
              </label>
            )}
            <label className="mini">
              Guide opacity
              <input
                type="range"
                value={opacity}
                min={0}
                max={1}
                step={0.01}
                onChange={(e) => setOpacity(+e.target.value)}
              />
            </label>
            <details>
              <summary>Crop, rotate & mirror</summary>
              {(['zoom', 'x', 'y', 'angle'] as const).map((k, i) => (
                <label key={k} className="mini">
                  {['Crop', 'Horizontal', 'Vertical', 'Rotation'][i]}
                  <input
                    disabled={busy}
                    type="range"
                    min={i === 0 ? 0.5 : -180}
                    max={i === 0 ? 3 : 180}
                    step={i === 0 ? 0.01 : 1}
                    value={r[k]}
                    onChange={(e) => alter({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              <button className="wide border" disabled={busy} onClick={() => alter({ flip: !r.flip })}>
                Mirror selfie
              </button>
              <button
                className="wide border"
                disabled={busy}
                onClick={() => alter({ zoom: 1, x: 0, y: 0, flip: false, angle: 0 })}
              >
                Reset crop
              </button>
            </details>
            <div className="pills">
              {!index && (
                <button disabled={busy} onClick={() => detect(r)}>
                  Detect again
                </button>
              )}
              <button
                onClick={() => {
                  serial.current++
                  wait(false)
                  update()
                  say('Reference removed. Applied edits remain.')
                }}
              >
                Remove reference
              </button>
            </div>
          </>
        )}
        {msg && (!r || !!index || trial || busy) && <p role="status">{msg}</p>}
        {refs[0] && (
          <>
            <div className="fitPlan">
              <b>Features to match</b>
              <div role="group" aria-label="Features to match" className="regions">
                {allZones.map((n) => (
                  <button
                    key={n}
                    aria-pressed={areas.includes(n)}
                    onClick={() => {
                      invalidate()
                      include(areas.includes(n) ? areas.filter((k) => k !== n) : [...areas, n])
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <label className="mini">
                Match strength · {strength}%
                <input
                  aria-label="Match strength"
                  type="range"
                  min={0}
                  max={100}
                  value={strength}
                  onChange={(e) => {
                    invalidate()
                    power(+e.target.value)
                  }}
                />
              </label>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={skin}
                  onChange={(e) => {
                    invalidate()
                    useSkin(e.target.checked)
                  }}
                />
                Use photo detail
              </label>
              {skin && (
                <>
                  <label className="mini">
                    Photo detail · {detail}%
                    <input
                      aria-label="Photo detail"
                      type="range"
                      min={0}
                      max={100}
                      value={detail}
                      onChange={(e) => {
                        invalidate()
                        setDetail(+e.target.value)
                      }}
                    />
                  </label>
                  {areas.includes('Outline') && (
                    <label className="tick">
                      <input
                        type="checkbox"
                        checked={pigment}
                        onChange={(e) => {
                          invalidate()
                          usePigment(e.target.checked)
                        }}
                      />
                      Match body tone to face
                    </label>
                  )}
                </>
              )}
              <small>
                {skin
                  ? 'Brows, skin and lips follow the selected features. The eyes stay animated.'
                  : 'Only the head shape will change.'}{' '}
                A single angle gives an approximate likeness.
              </small>
              {!areas.length && <small>Select one or more features to continue.</small>}
              {!trial ? (
                <button className="primary wide" disabled={busy || !areas.length} onClick={() => fit()}>
                  Preview fit
                </button>
              ) : (
                <div className="fitPair">
                  <button
                    className="border"
                    onClick={() => {
                      preview(undefined)
                      say('Preview closed. Your face has not changed.')
                    }}
                  >
                    Cancel preview
                  </button>
                  <button className="primary" onClick={apply}>
                    Apply fit
                  </button>
                </div>
              )}
            </div>
            {before && !trial && (
              <div className="pills">
                <button
                  onClick={() => {
                    edit((d) => {
                      for (const k of [...Object.values(zones).flat(), 'tone', 'undertone'])
                        if (k in before.shape) d.frame.look.shape[k] = before.shape[k]
                      d.frame.look.faceMap = before.faceMap
                    })
                    save(undefined)
                    say('Fit undone.')
                  }}
                >
                  Undo fit
                </button>
                <button
                  onClick={() => document.querySelector('details.sculpt')?.scrollIntoView({ block: 'start' })}
                >
                  Adjust manually
                </button>
              </div>
            )}
          </>
        )}
      </details>
      {l.faceMap && (
        <button
          className="wide border"
          onClick={() =>
            edit((d) => {
              d.frame.look.faceMap = ''
            })
          }
        >
          Remove skin texture
        </button>
      )}
      <button className="wide next" disabled={!!trial} onClick={() => go('Body', 'quick')}>
        Continue to body
        <ArrowRight />
      </button>
    </>
  )
}
import FitWorker from './fitworker?worker&inline'
import { assetUrl } from './assets'
import { Studio } from './renderer'
import { camera0, stage0, foundation } from './catalog'
export async function thumbnail(l: Look, angle = -0.25, w = 214, h = 318) {
  const st = new Studio(document.createElement('canvas'))
  try {
    st.resize(w, h)
    await st.dress([l])
    return st
      .pixels({ ...camera0(), angle }, { ...stage0(), pose: 'Fitting' }, w, h)
      .toDataURL('image/webp', 0.9)
  } finally {
    st.free()
    st.renderer.forceContextLoss()
  }
}
export function AnglePair({ l }: { l: Look }) {
  const [shots, set] = useState<string[]>([]),
    [error, fail] = useState(false)
  useEffect(() => {
    let ok = true
    const timer = setTimeout(async () => {
      try {
        const a = await thumbnail(l, 0)
        if (!ok) return
        const b = await thumbnail(l, Math.PI / 2)
        if (ok) set([a, b])
      } catch {
        if (ok) fail(true)
      }
    }, 400)
    return () => {
      clearTimeout(timer)
      ok = false
    }
  }, [JSON.stringify(l)])
  return (
    <div className="anglePair">
      {shots.length
        ? shots.map((s, i) => <img src={s} key={i} alt={i ? 'Profile' : 'Front'} />)
        : error
          ? 'Use Front and Side in the viewport.'
          : 'Rendering both views…'}
    </div>
  )
}
function BodyGuide() {
  const [views, set] = useState(['', '']),
    [i, choose] = useState(0),
    [top, head] = useState(8),
    [base, floor] = useState(94)
  const d = store((s) => s.draft)
  return (
    <details>
      <summary>Clothed reference guide</summary>
      <p>
        Front and side photos are for visual alignment only. Drag the two lines to the crown and floor. Photos
        stay in this tab.
      </p>
      <div className="pills">
        {['Front', 'Side'].map((k, j) => (
          <button className={i === j ? 'sel' : ''} onClick={() => choose(j)} key={k}>
            {k}
          </button>
        ))}
      </div>
      <PhotoInput
        label="Choose clothed photo"
        onImage={(a) => {
          privatize()
          const next = views.slice()
          next[i] = a.toDataURL('image/webp')
          set(next)
        }}
      />
      {views[i] && (
        <>
          <div className="bodyguide">
            <img alt="Private guide" src={views[i]} />
            <i style={{ top: top + '%' }} />
            <i style={{ top: base + '%' }} />
            <span style={{ top: (base + top) / 2 + '%' }}>
              {d.targets.height ? d.targets.height.toFixed(1) + ' cm' : 'Set height'}
            </span>
          </div>
          <label className="mini">
            Crown
            <input type="range" max={base - 15} value={top} onChange={(e) => head(+e.target.value)} />
          </label>
          <label className="mini">
            Floor
            <input type="range" min={top + 15} value={base} onChange={(e) => floor(+e.target.value)} />
          </label>
          <button onClick={() => set(['', ''])}>Remove references</button>
        </>
      )}
    </details>
  )
}
async function solveAsync(shape: Values, targets: Values, locks: string[]) {
  let w: Worker | undefined
  try {
    const [a, b] = await Promise.all(
      ['form', 'foundation'].map(async (k) =>
        (await fetch(assetUrl('./assets/' + k + '.glb'))).arrayBuffer(),
      ),
    )
    w = new FitWorker()
    return await new Promise<Values>((ok, no) => {
      w!.onmessage = (e) => ok(e.data)
      w!.onerror = no
      w!.postMessage({ a, b, shape, targets, locks }, [a, b])
    })
  } catch {
    return (await engine()).solve(shape, targets, locks)
  } finally {
    w?.terminate()
  }
}
export function BodySetup({
  quick,
  go,
  children,
  contour,
}: {
  quick: boolean
  go: Go
  children: ReactNode
  contour: (data: Values) => ReactNode
}) {
  const d = store((s) => s.draft),
    l = d.frame.look
  const [mode, select] = useState(quick ? 0 : 3),
    [imperial, unit] = useState(false),
    [cal, set] = useState<Awaited<ReturnType<typeof engine>>>(),
    [working, wait] = useState(false),
    [guide, hint] = useState('height'),
    [pair, show] = useState(false),
    [linked, link] = useState(false)
  const disabled = d.locked || working
  const data = useMemo(() => cal?.measure(l.shape) || {}, [cal, JSON.stringify(l.shape)])
  useEffect(() => {
    engine()
      .then(set)
      .catch(() => {})
  }, [])
  const factor = imperial ? 2.54 : 1
  function enter(k: string, x: number) {
    personal(() =>
      edit((t) => {
        if (x > 0) t.targets[k] = clamp(x, 0.1, 400)
        else delete t.targets[k]
      }, 'entry' + k),
    )
  }
  async function solve() {
    wait(true)
    try {
      const a = await solveAsync(l.shape, d.targets, d.locks)
      const now = store.getState().draft
      if (
        now.person?.uid === d.person?.uid &&
        !now.locked &&
        JSON.stringify([now.frame.look.shape, now.targets, now.locks]) ===
          JSON.stringify([l.shape, d.targets, d.locks])
      )
        edit((t) => {
          t.frame.look.shape = a
        })
    } finally {
      wait(false)
    }
  }
  const actual = (k: string) => (data[k] ? (data[k] / factor).toFixed(1) : '…')
  const lines: Record<string, number> = {
    height: 6,
    shoulders: 22,
    chest: 29,
    waist: 40,
    hips: 49,
    leg: 75,
    armLength: 36,
    thigh: 58,
    calf: 80,
    footLength: 95,
  }
  const issue = Object.keys(d.targets).filter((k) => Math.abs(d.targets[k] - data[k]) > 0.5)
  function dress() {
    edit((t) => {
      const w = t.frame.look.wear
      if (w.dress === 'fitting') toggleOutfit(w)
      else {
        wear(w, 'fitting')
        w.shoes = 'bare'
        w.socks = w.stockings = ''
        t.frame.stage.pose = 'Fitting'
        t.frame.stage.paused = true
      }
    })
  }
  useEffect(() => {
    if (quick && l.wear.dress !== 'fitting') dress()
  }, [])
  const input = (k: string) => (
    <input
      type="number"
      key={k + imperial + String(d.targets[k] ?? '')}
      aria-label={dimensions[k] + ' target'}
      placeholder="—"
      min={0}
      step="any"
      disabled={disabled || d.locks.includes(k)}
      defaultValue={d.targets[k] ? +(d.targets[k] / factor).toFixed(2) : ''}
      onFocus={() => hint(k)}
      onBlur={(e) => {
        if (e.target.value !== e.target.defaultValue) enter(k, +e.target.value * factor)
        finish()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
  return (
    <div className="bodySetup">
      <div className="pills">
        {['Shape', 'Sculpt', 'Measurements', 'Quick setup'].map((s, j) => (
          <button
            key={s}
            aria-pressed={3 - j === mode}
            className={3 - j === mode ? 'sel' : ''}
            onClick={() => select(3 - j)}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="row2">
        <button onClick={dress}>{l.wear.dress === 'fitting' ? 'Dress again' : 'Fitted uniform'}</button>
        <button onClick={() => show(!pair)}>{pair ? 'Close angles' : 'Front + side'}</button>
        <button onClick={() => edit((t) => (t.locked = !d.locked))}>
          {d.locked ? <Lock /> : <Unlock />}
          {d.locked ? 'Unlock' : 'Lock my proportions'}
        </button>
      </div>
      {pair && <AnglePair l={l} />}
      {mode < 2 && (
        <>
          <div className="row2">
            <b>Body measurements</b>
            <div className="pills">
              {['cm', 'ft / in'].map((s, i) => (
                <button key={s} className={+imperial === i ? 'sel' : ''} onClick={() => unit(!!i)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          {imperial && (
            <div className="splitFields">
              <label>
                Height · ft
                <input
                  className="field"
                  aria-label="Height feet"
                  type="number"
                  min="0"
                  max="9"
                  disabled={disabled || d.locks.includes('height')}
                  value={Math.floor((d.targets.height || 0) / 30.48) || ''}
                  onChange={(e) =>
                    enter('height', +e.target.value * 30.48 + ((d.targets.height || 0) % 30.48))
                  }
                />
              </label>
              <label>
                Height · in
                <input
                  className="field"
                  type="number"
                  aria-label="Height inches"
                  min="0"
                  max="11.99"
                  step=".1"
                  disabled={disabled || d.locks.includes('height')}
                  value={+(((d.targets.height || 0) % 30.48) / 2.54).toFixed(2)}
                  onChange={(e) =>
                    enter(
                      'height',
                      Math.floor((d.targets.height || 0) / 30.48) * 30.48 + 2.54 * +e.target.value,
                    )
                  }
                />
              </label>
            </div>
          )}
          <div className="measure">
            <div className="mrow">
              <b>{imperial ? 'Inches' : 'cm'}</b>
              <span>Entered</span>
              <span>Avatar</span>
              <span>Diff.</span>
            </div>
            {Object.keys(dimensions)
              .filter((k) => mode === 1 || k === 'height')
              .map((k) => (
                <div key={k} className={'mrow ' + (k === guide ? 'current' : '')}>
                  <button onClick={() => hint(k)}>{dimensions[k]}</button>
                  {input(k)}
                  <span>{actual(k)}</span>
                  <span className={issue.includes(k) ? 'warn' : ''}>
                    {d.targets[k] && data[k]
                      ? (Math.round(((data[k] - d.targets[k]) * 10) / factor) / 10).toFixed(1)
                      : '—'}
                  </span>
                  <button
                    aria-label={(d.locks.includes(k) ? 'Unlock ' : 'Lock ') + dimensions[k]}
                    disabled={disabled || !cal}
                    onClick={() =>
                      personal(() =>
                        edit((t) => {
                          if (t.locks.includes(k)) t.locks = t.locks.filter((i) => i !== k)
                          else {
                            t.targets[k] ??= data[k]
                            t.locks.push(k)
                          }
                        }),
                      )
                    }
                  >
                    {d.locks.includes(k) ? <Lock /> : <Unlock />}
                  </button>
                </div>
              ))}
          </div>
          {mode === 0 && (
            <>
              <div className="sub">Starting build</div>
              <div className="pills">
                {['Lean', 'Balanced', 'Athletic', 'Full'].map((k, i) => (
                  <button
                    disabled={disabled}
                    key={k}
                    onClick={() =>
                      personal(() =>
                        edit((t) =>
                          Object.assign(t.frame.look.shape, {
                            build: [-42, 0, 6, 61][i],
                            muscle: [-14, 0, 67, -10][i],
                            softness: [-14, 0, -23, 48][i],
                          }),
                        ),
                      )
                    }
                  >
                    {k}
                  </button>
                ))}
              </div>
              {['shoulders', 'waist', 'hips'].map((k) => (
                <label key={k} className="mini">
                  {dimensions[k]}
                  <input
                    type="range"
                    disabled={disabled}
                    min="-100"
                    max="100"
                    value={l.shape[k]}
                    onChange={(e) =>
                      personal(() =>
                        edit((t) => {
                          t.frame.look.shape[k] = +e.target.value
                        }, k),
                      )
                    }
                    onPointerUp={finish}
                  />
                </label>
              ))}
            </>
          )}
          <button
            className="primary wide"
            disabled={disabled || !cal || !Object.keys(d.targets).length}
            onClick={solve}
          >
            {working ? 'Fitting…' : 'Fit measurements'}
          </button>
          {issue.length > 0 && (
            <p className="warn">
              Over 0.5 cm difference for {issue.map((k) => dimensions[k]).join(', ')}. Apply the fit. If a gap
              remains, relax a target or unlock a row.
            </p>
          )}
          <div className="guideFigure">
            <svg viewBox="0 0 65 103">
              <g fill="none" stroke="currentColor" strokeWidth="1.3">
                <ellipse cx="32" cy="11" rx="7" ry="8" />
                <path d="M29 19L18 22 9 52 14 54 23 33 21 50 24 94 21 99 29 99 32 57 36 99 44 99 41 94 44 50 41 33 51 54 56 52 46 22 35 19" />
              </g>
              <path d={'M5 ' + lines[guide] + 'H60'} stroke="#ae7544" strokeWidth="2" />
            </svg>
            <p>
              <b>{dimensions[guide]} </b>
              {guides[guide]}
              <br />
              Leave unknown values blank. A loop measures circumference. A flat width goes straight across.
            </p>
          </div>
          <BodyGuide />
        </>
      )}
      {mode === 3 && <fieldset disabled={disabled}>{contour(data)}</fieldset>}
      {mode === 2 && <fieldset disabled={disabled}>{children}</fieldset>}
      <label className="tick">
        <input type="checkbox" checked={linked} onChange={(e) => link(e.target.checked)} />
        Update looks linked to this revision
      </label>
      <button
        className="primary wide"
        onClick={() => {
          baseline(linked)
          edit((t) => {
            if (t.frame.look.wear.dress === 'fitting') toggleOutfit(t.frame.look.wear)
            t.frame.stage.pose = 'Relaxed'
            t.base = structuredClone(t.frame.look)
          })
          go('Style Me')
        }}
      >
        <Check />
        This looks like me
      </button>
      <p className="helper">
        Without linked updates, saved looks keep their previous revision. Style preview only. Size
        unavailable.
      </p>
    </div>
  )
}
