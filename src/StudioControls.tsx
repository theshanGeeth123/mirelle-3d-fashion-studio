import { place, type Place } from './setting'
import { Sequence } from './Sequence'
import { animated, clips } from './actions'
import { clipDuration } from './motion'
import { useEffect, useRef, useState } from 'react'
import { Play, Heart, ChevronLeft, ChevronRight } from 'lucide-react'
import { Slider, Choice, Colors } from './Inspector'
import { poses, stage0, cutDefaults, clamp, type Stage, type Surface, type Look } from './catalog'
import { cuts, pattern, silhouettes, fits } from './pattern'
import { assetUrl } from './assets'
const starsKey = 'maison.favouritePoses'
export function PoseCards({
  s,
  change,
  fit,
  mini = false,
  actionsOnly = false,
  family,
}: {
  s: Stage
  change: (next: Partial<Stage>, key?: string) => void
  fit: () => void
  mini?: boolean
  actionsOnly?: boolean
  family?: Place
}) {
  const [focus, group] = useState(actionsOnly)
  const [room, section] = useState<Place | undefined>(family ?? (actionsOnly ? undefined : place(s.pose)))
  const elapsed = useRef<HTMLProgressElement>(null)
  useEffect(() => {
    const tick = () => {
      if (!elapsed.current) return
      const el = document.querySelector<HTMLCanvasElement>(
        mini ? '.product canvas' : '.stage canvas[data-status]',
      )
      elapsed.current.value = s.paused ? s.playhead : Number(el?.dataset.timeline || 0)
    }
    tick()
    const handle = window.setInterval(tick, 100)
    return () => clearInterval(handle)
  }, [s.pose, s.paused, s.playhead, mini])
  const [q, set] = useState(''),
    [pinned, filter] = useState(false),
    [fav, star] = useState<string[]>(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(starsKey) || '[]')
        return poses.filter((n) => raw.includes(n))
      } catch {
        return []
      }
    })
  const choose = (pose: string) => {
    if (!mini) {
      window.dispatchEvent(new Event('maison-endlist'))
      window.dispatchEvent(new Event('maison-rewind'))
    }
    if (mini && s.pose === pose) window.dispatchEvent(new Event('lab-rewind'))
    if (place(pose) || place(s.pose)) fit()
    change({
      pose,
      playhead: 0,
      paused: matchMedia('(prefers-reduced-motion:reduce)').matches || pose === 'Fitting',
    })
  }
  const next = (i: number) => {
    const index = list.indexOf(s.pose)
    if (list.length)
      choose(list[index < 0 ? (i > 0 ? 0 : list.length - 1) : (index + i + list.length) % list.length])
  }
  const toggle = (pose: string) => {
    const a = fav.includes(pose) ? fav.filter((n) => n !== pose) : [...fav, pose]
    star(a)
    try {
      localStorage.setItem(starsKey, JSON.stringify(a))
    } catch {}
  }
  const list = poses.filter(
    (n) =>
      (!room || room === place(n)) &&
      (!focus || animated(n)) &&
      (!pinned || fav.includes(n)) &&
      [
        n,
        place(n),
        place(n) === 'Floor' ? 'lie lying down mat sit seated' : '',
        place(n) === 'Table' ? 'desk sitting legs up seated' : '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  const reset = () => {
    const {
      pose,
      twist,
      shift,
      mirror,
      armSpace,
      stance,
      headTurn,
      headLean,
      chinLift,
      gaze,
      speed,
      playhead,
    } = stage0()
    change({
      pose,
      twist,
      shift,
      mirror,
      armSpace,
      stance,
      headTurn,
      headLean,
      chinLift,
      gaze,
      speed,
      playhead,
    })
  }
  return (
    <section className="posing">
      <div className="actionTabs">
        <button
          aria-pressed={!focus && !room}
          onClick={() => {
            section(undefined)
            group(false)
            set('')
            filter(false)
          }}
        >
          All {poses.length}
        </button>
        {(['Table', 'Floor'] as const).map((t) => (
          <button
            key={t}
            aria-pressed={room === t}
            onClick={() => {
              section(t)
              group(false)
              set('')
              filter(false)
            }}
          >
            {t}
          </button>
        ))}
        <button
          aria-pressed={focus}
          onClick={() => {
            section(undefined)
            group(true)
            set('')
            filter(false)
          }}
        >
          Actions {poses.filter(animated).length}
        </button>
      </div>
      {focus && !mini && <Sequence name={s.pose} />}
      <div className="poseLine">
        <button aria-label="Previous stance" onClick={() => next(-1)}>
          <ChevronLeft />
        </button>
        <b>{s.pose}</b>
        <button aria-label="Next stance" onClick={() => next(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="poseLine">
        <input
          type="search"
          aria-label="Search poses"
          placeholder={focus ? 'Search actions' : 'Search poses and actions'}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <button aria-label="Show favorites" aria-pressed={pinned} onClick={() => filter(!pinned)}>
          <Heart />
        </button>
      </div>
      {focus && (
        <div className="actionInfo">
          {clips[s.pose]?.description || (animated(s.pose) ? s.pose : 'Pick an action to preview it.')}
        </div>
      )}
      {animated(s.pose) && (
        <div className="timeBar">
          <progress ref={elapsed} max="100" aria-label="Playback progress" />
          <span>{clipDuration(s.pose).toFixed(1)} s</span>
        </div>
      )}
      {room && (
        <div className="sceneCaption">
          <span>
            {room === 'Floor'
              ? 'Recline, stretch or sit on the mat'
              : 'Sit on the edge or bring your legs up'}
          </span>
          <button
            onClick={() => {
              choose('Relaxed')
              section(undefined)
              filter(false)
              set('')
            }}
          >
            Stand up
          </button>
        </div>
      )}
      <div className={'poseGrid' + (room ? ' sets' : '')} key={room || String(focus)}>
        {list.map((n) => (
          <div key={n} className={place(n) ? 'setTile' : ''}>
            <button aria-pressed={s.pose === n} onClick={() => choose(n)}>
              <img
                loading="lazy"
                alt=""
                src={assetUrl('./previews/' + 'pose' + poses.indexOf(n) + '.webp')}
              />
              {animated(n) && (
                <span className="actDot" aria-hidden="true">
                  <Play size={9} fill="currentColor" />
                </span>
              )}
              {n}
            </button>
            <button aria-label={'Favorite ' + n} aria-pressed={fav.includes(n)} onClick={() => toggle(n)}>
              <Heart fill={fav.includes(n) ? 'currentColor' : 'none'} />
            </button>
          </div>
        ))}
        {!list.length && <p>No matching poses</p>}
      </div>
      <div className="poseLine">
        <button
          onClick={() => {
            if (s.paused && !mini) window.dispatchEvent(new Event('maison-play'))
            if (!s.paused && !mini) {
              const detail = {
                value: s.playhead,
              }
              window.dispatchEvent(
                new CustomEvent('maison-position', {
                  detail,
                }),
              )
              change({
                paused: true,
                playhead: detail.value,
              })
            } else
              change({
                paused: !s.paused,
              })
          }}
        >
          {s.paused ? 'Play' : 'Pause'}
        </button>
        <button
          onClick={() =>
            change({
              mirror: !s.mirror,
            })
          }
          aria-pressed={s.mirror}
        >
          Mirror
        </button>
        <button onClick={fit}>Full body</button>
        <button onClick={reset}>Reset</button>
      </div>
      <Slider
        label="Timeline (%)"
        min={0}
        value={Math.round(s.playhead)}
        set={(playhead) =>
          change(
            {
              playhead,
              paused: true,
            },
            'seek',
          )
        }
      />
      {mini && (
        <>
          <Slider
            label="Speed (%)"
            min={40}
            max={160}
            def={100}
            value={s.speed}
            set={(speed) =>
              change({
                speed,
              })
            }
          />
        </>
      )}
      <details>
        <summary>Pose adjustments</summary>
        {[
          ['twist', 'Torso twist'],
          ['shift', 'Hip shift'],
          ['gaze', 'Gaze'],
          ...(mini
            ? [
                ['headTurn', 'Head turn'],
                ['headLean', 'Tilt'],
                ['chinLift', 'Chin'],
                ['stance', 'Stance width'],
                ['armSpace', 'Arm space'],
              ]
            : []),
        ].map(([key, label]) => (
          <Slider
            key={key}
            label={label}
            value={s[key as keyof Stage] as number}
            set={(v) =>
              change(
                {
                  [key]: v,
                },
                key,
              )
            }
          />
        ))}
      </details>
    </section>
  )
}
type Edit = {
  s: Surface
  l: Look
  one: boolean
  update: (fn: (a: Surface) => void, key?: string) => void
  frame: (n: string) => void
}
export function Tailor({ s, l, one, update, frame }: Edit) {
  const m = pattern(s, l.shape, one)
  const patch = (v: Partial<Surface>, key?: string) =>
    update((a) => {
      if (!a.custom) {
        a.lengthCm = clamp(m.relative, 28, 100)
        a.custom = true
      }
      Object.assign(a, v)
    }, key)
  const fit =
    Object.entries(fits).find(
      ([, v]) => s.hipEase === v[1] && s.opening === v[2] && s.waistEase === v[0],
    )?.[0] || ''
  const dial = (field: keyof Surface, label: string, min = -100, max = 100) => (
    <Slider
      label={label}
      value={s[field] as number}
      def={field === 'pleats' ? 16 : 0}
      min={min}
      max={max}
      set={(v) =>
        patch(
          {
            [field]: v,
          },
          field,
        )
      }
    />
  )
  const [custom, set] = useState(false)
  return (
    <div className="tailor">
      <div className="sub strong">
        Edit skirt{' '}
        <button
          onClick={() => {
            set(false)
            update((a) =>
              Object.assign(a, cutDefaults(), {
                sweep: 0,
              }),
            )
          }}
        >
          Reset cut
        </button>
      </div>
      <div className="row2">
        <strong>{m.cm} cm · est.</strong>
        <span>
          {m.placement === 0
            ? 'At knee'
            : Math.abs(m.placement) + ' cm ' + (m.placement > 0 ? 'below' : 'above') + ' knee'}
        </span>
      </div>
      <Choice
        entries={[...Object.keys(cuts), 'Custom']}
        selected={
          custom
            ? 'Custom'
            : s.custom
              ? Object.entries(cuts).find(([, x]) => x === s.lengthCm && !s.fixed)?.[0] || 'Custom'
              : ''
        }
        pick={(n) => {
          set(n === 'Custom')
          if (n === 'Custom') patch({})
          else
            patch({
              fixed: false,
              lengthCm: cuts[n as keyof typeof cuts],
            })
        }}
      />
      <Slider
        label="Waist to hem (cm)"
        min={m.min}
        max={m.max}
        def={Math.round((m.waist - m.knee) * m.unit)}
        value={m.cm}
        set={(v) => {
          set(true)
          patch(
            {
              lengthCm: s.fixed ? v : clamp((52 * v) / ((m.waist - m.knee) * m.unit), 28, 100),
            },
            'cm',
          )
        }}
      />
      <label className="keep">
        <input
          type="checkbox"
          checked={s.fixed}
          onChange={(e) =>
            patch({
              fixed: e.target.checked,
              lengthCm: e.target.checked ? m.cm : m.relative,
            })
          }
        />{' '}
        Keep length in cm
      </label>
      {s.custom && (
        <p className="helper">
          Custom cut · {m.limited ? 'Fit limit reached at ' + m.cm + ' cm. ' : ''}
          {m.placement < -7 ? 'Opaque lining included.' : 'Re-fits to the current model.'}
        </p>
      )}
      <div className="sub">Fit</div>
      <Choice
        entries={Object.keys(fits)}
        selected={fit}
        pick={(n) => {
          const [waistEase, hipEase, opening] = fits[n as keyof typeof fits]
          patch({
            waistEase,
            hipEase,
            opening,
          })
        }}
      />
      {(s.opening <= -55 || s.hipEase <= -50) && (
        <p className="helper">
          Minimum clearance is {['Wool', 'Denim'].includes(s.fabric) ? '8' : '5'} mm around the fitted hips.
          Narrowing stops at the lining.
        </p>
      )}
      {dial('waistEase', 'Waist ease')}
      {dial('hipEase', 'Hip ease')}
      {dial('opening', 'Hem opening')}
      <details>
        <summary>Pleats & construction</summary>
        <Choice
          entries={silhouettes}
          selected={silhouettes[s.shape]}
          pick={(n) =>
            patch({
              shape: silhouettes.indexOf(n),
            })
          }
        />
        {[2, 3].includes(s.shape) && (
          <>
            {dial('pleats', 'Pleat count', 8, 32)}
            {dial('depth', 'Pleat depth')}
            {dial('spacing', 'Pleat spacing')}
          </>
        )}
        {dial('rise', 'Waistband position')}
        {dial('band', 'Band width')}
        {dial('seam', 'Hem depth')}
        <label className="keep">
          <input
            type="checkbox"
            checked={s.belt}
            onChange={(e) =>
              patch({
                belt: e.target.checked,
              })
            }
          />{' '}
          Belt
        </label>
        {s.belt && dial('beltSize', 'Belt width')}
        {dial('weight', 'Fabric weight')}
        <Colors
          label="Stitch color"
          value={s.stitch}
          set={(stitch) =>
            patch(
              {
                stitch,
              },
              'seam-color',
            )
          }
        />
      </details>
      <Choice entries={['Front', 'Side', 'Back']} pick={frame} selected="" />
    </div>
  )
}
