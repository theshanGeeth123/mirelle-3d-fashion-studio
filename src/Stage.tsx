import { modelAge } from './catalog'
import { previewQuality } from './previewQuality'
import { animated } from './actions'
import { clipDuration, progress } from './motion'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Camera as Photo,
  Aperture,
  Expand,
  Minimize2,
  LockKeyhole,
  LockKeyholeOpen,
  ArrowLeftRight,
  Scan,
  Pause,
  Play,
  Plus,
  Minus,
  Rotate3d,
  Move,
  Orbit,
  ZoomIn,
  RotateCcw,
  Download,
} from 'lucide-react'
import { type Camera, type Stage, type Look, piece, gear, clamp } from './catalog'
import { WalkFrames } from './motion'
import { Studio, photoSizes } from './renderer'
import { controls, type OrbitMode } from './controls'
import { finish, store, stash, edit, frameFor, normalized, history } from './session'
export type StageHandles = {
  frame: (n: string) => void
  save: (type: string, size?: string, alpha?: boolean, small?: boolean) => Promise<string>
  current: () => Camera
  ready: () => boolean
}
export function Viewport({
  split,
  divide,
  tab,
  target,
  go,
  full,
  toggle,
  ab,
  endAB,
  saveAB,
  options,
  portrait,
}: {
  tab: string
  split: number
  divide: (n: number) => void
  target: React.RefObject<StageHandles | null>
  go: (n: string, k?: string) => void
  full: boolean
  toggle: () => void
  ab?: [Look, Look]
  endAB: () => void
  saveAB: () => void
  options: () => void
  portrait: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    playback = useRef<HTMLCanvasElement>(null)
  const instance = useRef<Studio | null>(null)
  const f = store((s) => s.draft.frame),
    base = store((s) => s.draft.base),
    stage = f.stage
  const [selection, setSel] = useState(''),
    [mode, change] = useState<'ready' | 'load' | 'issue' | 'no3d'>('load'),
    [hold, comparing] = useState(false),
    [err, setErr] = useState(''),
    [reload, setReload] = useState(0)
  const [trial, showTrial] = useState<Look>()
  useEffect(() => {
    const next = (e: Event) => showTrial((e as CustomEvent<Look | undefined>).detail)
    window.addEventListener('maison-preview-face', next)
    return () => window.removeEventListener('maison-preview-face', next)
  }, [])
  const candidate = tab === 'Face' && trial?.id === f.look.id ? trial : undefined
  const shown = hold ? (candidate ? f.look : base) : candidate || f.look
  const [tool, selectTool] = useState<OrbitMode>('Orbit')
  const currentTool = useRef(tool)
  currentTool.current = tool
  const info = useRef<HTMLOutputElement>(null)
  const props = useRef({
    go,
    hold,
  })
  props.current = {
    go,
    hold,
  }
  const data = useRef({
    camera: {
      ...f.camera,
    },
    goal: {
      ...f.camera,
    },
    saved: f.camera,
    dirty: true,
    exporting: false,
    active: false,
    slow: false,
    time: 0,
    expressionClock: 0,
    activeExpression: false,
    ratio: 1,
    loading: true,
  })
  const d = data.current
  const [handles, enable] = useState(false),
    [ghost, outline] = useState('')
  useEffect(() => {
    enable(false)
    outline('')
  }, [tab])
  useEffect(() => {
    const st = instance.current
    if (st) {
      st.split = ab ? split : -1
      d.dirty = true
    }
  }, [split, !!ab])
  useEffect(() => {
    if (tab === 'Face' && f.camera.zoom < 2.5) {
      const id = setTimeout(() => target.current?.frame('Face'), 105)
      return () => clearTimeout(id)
    }
  }, [tab, f.look.id])
  const anchor = useRef({
    x: 0,
    y: 0,
    value: 0,
  })
  const locked = store((s) => s.draft.locked)
  const handlesList: [string, string, number, number][] =
    tab === 'Face'
      ? [
          ['faceWidth', 'Face width', 0.595, 6.5],
          ['jaw', 'Jaw', 0.47, 6.03],
          ['noseWidth', 'Nose', 0.03, 6.33],
          ['eyes', 'Eyes', -0.31, 6.65],
          ['fullness', 'Lips', 0, 6.02],
        ]
      : [
          ['shoulders', 'Shoulders', 1.65, 4.5],
          ...[['bustSize', 'Bust size', -0.76, 3.32] as [string, string, number, number]],
          ['waist', 'Waist', 1.18, 1.83],
          ...([
            ['gluteSize', 'Glute size', 0.81, 0.14],
            ['hips', 'Hips', -1.51, 0.07],
          ] as [string, string, number, number][]),
          ['calf', 'Calves', 1.5, -4.96],
        ]
  const sculpt = (k: string, v: number) => {
    const [lo, hi] = [-100, 100]
    return clamp(v, lo, hi)
  }
  const dots = useRef<(HTMLButtonElement | null)[]>([])
  const activeHandles = useRef(handlesList)
  activeHandles.current = handlesList
  const forcePlay = useRef(false)
  const show = (k: string) => target.current?.frame(k)
  const patch = (fn: (s: Stage) => void) => edit((t) => fn(t.frame.stage))
  useEffect(() => {
    const c = ref.current!
    let st: Studio
    try {
      st = new Studio(c)
      instance.current = st
    } catch {
      change('no3d')
      return
    }
    const cycle = new WalkFrames(c, playback.current!)
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    let handle = 0,
      last = 0,
      previousPose = '',
      readyTime = 0,
      start = 0,
      deb = 0,
      fps = 0,
      applied = 0,
      targetDpr = 1,
      measured = 0,
      frames = 0
    const fit = () => {
      const box = c.getBoundingClientRect()
      applied = targetDpr
      st.resize(box.width, box.height, applied)
      d.dirty = true
    }
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    fit()
    const persist = () => {
      d.saved = {
        ...d.goal,
      }
      stash(d.saved)
    }
    let lastAction = -1000
    function changeCam(next: Camera, smooth = false) {
      lastAction = performance.now()
      if (!smooth || mq.matches)
        d.camera = {
          ...next,
        }
      d.goal = {
        ...next,
      }
      d.dirty = true
      d.active = smooth && !mq.matches
      clearTimeout(deb)
      deb = window.setTimeout(persist, 190)
      if (store.getState().draft.frame.stage.spin) patch((s) => (s.spin = false))
    }
    function frame(k: string) {
      const next = frameFor(k, d.goal)
      next.angle += Math.round((d.camera.angle - next.angle) / (Math.PI * 2)) * (Math.PI * 2)
      changeCam(next, true)
      setSel(k)
    }
    target.current = {
      frame,
      current: () => ({
        ...d.goal,
      }),
      ready: () => !d.loading && !d.exporting && st.people.length === 1,
      save: async (type, size = '4:5', alpha = false, small = false) => {
        if (ref.current?.hasAttribute('data-trial'))
          throw Error('Apply your face fit or cancel the preview before saving.')
        if (d.loading || d.exporting || props.current.hold || st.people.length !== (type === 'ab' ? 2 : 1))
          throw Error('Wait for the model to finish loading and exit comparison.')
        d.exporting = true
        try {
          const { frame: f, title } = store.getState().draft
          const [w, h] = photoSizes[size].map((x) => (small ? x / 2 : x))
          const captured = {
            ...f.stage,
            ...(d.activeExpression && f.stage.behavior !== 'Off'
              ? {
                  expressionTime: d.expressionClock,
                }
              : {}),
          }
          const image =
            type === 'ab'
              ? st.pixels(d.goal, captured, 2400, 1500, false, d.time)
              : type === 'sheet'
                ? st.sheet(f, title, d.time)
                : type === 'thumb'
                  ? st.pixels(
                      {
                        ...frameFor('Fit', d.goal),
                        angle: -0.24,
                      },
                      f.stage,
                      196,
                      256,
                    )
                  : st.pixels(d.goal, captured, w, h, alpha, d.time)
          if (type === 'thumb') return image.toDataURL('image/webp', 0.84)
          const blob = await new Promise<Blob | null>((resolve) => image.toBlob(resolve, 'image/png'))
          if (!blob) throw Error('Use the smaller size on this device.')
          return URL.createObjectURL(blob)
        } finally {
          d.exporting = false
          d.dirty = true
        }
      },
    }
    const stop = controls(
      c,
      st,
      () => d.camera,
      (v) => {
        changeCam(v)
        setSel('')
      },
      (k, y, two) => {
        if (!k) {
          if (two) frame('Front')
          return
        }
        if (two) {
          changeCam(
            {
              ...d.camera,
              zoom: clamp(y > 0.8 ? 5.2 : 3.65, 0.7, 7),
              y: clamp(y - 0.485, -0.438, 0.45),
              x: 0,
            },
            true,
          )
          return
        }
        const l = store.getState().draft.frame.look
        if (k === l.hair) props.current.go('Hair')
        else if (['eyes', 'lash', 'brow'].includes(k) || (k === 'form' && y > 0.85)) props.current.go('Face')
        else if (k === 'form' && y < 0.093) props.current.go('Wardrobe', l.wear.shoes)
        else if (k === 'form') props.current.go('Body')
        else if (piece(k) || gear.includes(k)) props.current.go('Wardrobe', k)
      },
      {
        mode: () => currentTool.current,
        feedback: (cam, name) => {
          if (!info.current) return
          info.current.hidden = !name
          info.current.textContent = name
            ? name +
              '   ·   ' +
              Math.round(cam.zoom * 100) +
              '%   ·   ' +
              Math.round(((((cam.angle * 180) / Math.PI) % 360) + 360) % 360) +
              '°'
            : ''
        },
      },
    )
    const onMotion = () => {
      forcePlay.current = false
      d.activeExpression = false
      d.dirty = true
    }
    mq.addEventListener('change', onMotion)
    const onHide = () => {
      if (!document.hidden) d.dirty = true
      else persist()
    }
    let queue: string[] = [],
      loop = false,
      playing = -1
    const status = () =>
      window.dispatchEvent(
        new CustomEvent('maison-now', {
          detail: playing,
        }),
      )
    const stopQueue = () => {
      queue = []
      playing = -1
      status()
    }
    const rewind = () => {
      d.time = 0
      d.expressionClock = 0
      d.activeExpression = false
      d.dirty = true
      forcePlay.current = false
    }
    const nextAction = (index: number) => {
      if (index >= queue.length) {
        if (loop) index = 0
        else {
          stopQueue()
          patch((s) => {
            s.paused = true
            s.playhead = 100
          })
          return
        }
      }
      playing = index
      const action = queue[index]
      d.time = 0
      d.dirty = true
      forcePlay.current = true
      edit(
        (draft) =>
          Object.assign(draft.frame.stage, {
            pose: action,
            playhead: 0,
            paused: false,
          }),
        'action-list',
      )
      status()
    }
    const begin = (e: Event) => {
      const item = (
        e as CustomEvent<{
          items: string[]
          loop: boolean
        }>
      ).detail
      if (!item?.items?.length || !item.items.every(animated)) return
      queue = item.items.slice(0, 12)
      loop = !!item.loop
      finish()
      nextAction(0)
    }
    const stopList = () => {
      if (playing >= 0) {
        stopQueue()
        finish()
        patch((s) => {
          s.paused = true
          s.playhead = progress(s.pose, d.time)
        })
      }
    }
    window.addEventListener('maison-queue', begin)
    window.addEventListener('maison-endlist', stopList)
    window.addEventListener('maison-rewind', rewind)
    const requested = () => {
      forcePlay.current = true
      d.dirty = true
    }
    const restartExpression = () => {
      d.expressionClock = 0
      d.activeExpression = true
      requested()
    }
    window.addEventListener('maison-expression', restartExpression)
    window.addEventListener('maison-play', requested)
    const readProgress = (e: Event) => {
      ;(
        e as CustomEvent<{
          value: number
        }>
      ).detail.value = progress(store.getState().draft.frame.stage.pose, d.time)
    }
    window.addEventListener('maison-position', readProgress)
    const lost = (e: Event) => {
      e.preventDefault()
      change('no3d')
    }
    c.addEventListener('webglcontextlost', lost)
    document.addEventListener('visibilitychange', onHide)
    const draw = (now: number) => {
      handle = requestAnimationFrame(draw)
      if (!st.people.length || document.hidden || d.exporting || document.querySelector('.outfitLab[open]'))
        return
      const s = store.getState().draft.frame.stage
      const dt = Math.max(0, Math.min(0.15, (now - last) / 1000))
      if (previousPose !== s.pose) d.time = 0
      if (s.paused) d.time = s.playhead * 0.01 * clipDuration(s.pose)
      const animate = !s.paused && (!mq.matches || forcePlay.current)
      const handling = now - lastAction < 145
      if (handling !== st.interacting) {
        st.interacting = handling
        d.dirty = true
      }
      const manual = !['Natural', 'Off'].includes(s.behavior)
      const frozen =
        !animate || (!manual && s.pose === 'Fitting' && d.time >= readyTime && previousPose === s.pose)
      const moving = handling || d.active
      const profile = previewQuality({
        quality: s.quality,
        width: st.w,
        height: st.h,
        screen: devicePixelRatio,
        software: c.dataset.renderer === 'software',
        zoom: d.camera.zoom,
        moving,
        clip: animated(s.pose) || s.spin,
        paused: frozen,
        slow: d.slow,
        ratio: d.ratio,
      })
      const motion = profile.motion
      targetDpr = profile.dpr
      c.dataset.quality = s.quality
      c.dataset.density = targetDpr.toFixed(3)
      c.dataset.reduced = String(motion)
      if (Math.abs(targetDpr - applied) > 0.001) {
        fit()
        d.dirty = true
      }
      // Reserve room for the view controls at full length. Close-ups continue
      // behind them so the shoulders and sleeves reach the edge of the stage.
      const closeUp = d.goal.y > 0.18 && d.goal.zoom > 1.5
      if (c.hasAttribute('data-portrait') !== closeUp) {
        c.toggleAttribute('data-portrait', closeUp)
        fit()
      }
      if (d.loading && frozen && !d.active && !s.spin) return
      if (!d.dirty && !d.active && frozen && !s.spin) {
        start = 0
        frames = 0
        return
      }
      if (!d.dirty && !d.active && now - last < (c.dataset.renderer === 'software' ? 75 : 10)) return
      last = now
      if (playing >= 0 && s.pose !== queue[playing]) stopQueue()
      if (animate) {
        d.time += dt * s.speed * 0.01
        d.expressionClock += dt * s.speed * 0.01
        d.activeExpression = true
      }
      if (playing >= 0 && animate && d.time >= clipDuration(s.pose)) {
        nextAction(playing + 1)
        return
      }
      if (s.spin) d.goal.angle = d.camera.angle = (d.camera.angle + dt * 0.51) % (Math.PI * 2)
      if (d.active) {
        let diff = 0
        for (const a of Object.keys(d.camera) as (keyof Camera)[]) {
          const v = d.goal[a] - d.camera[a]
          d.camera[a] += v * (1 - Math.exp(-dt * 12))
          diff += Math.abs(v)
        }
        if (diff < 0.001) {
          d.active = false
          d.camera = {
            ...d.goal,
          }
        }
      }
      st.economize = motion && !frozen
      if (previousPose !== s.pose) {
        previousPose = s.pose
        readyTime = d.time + 0.42
      }
      const looping =
        !manual &&
        d.time >= readyTime &&
        motion &&
        animate &&
        s.pose === 'Walk' &&
        !d.active &&
        !handling &&
        !s.spin &&
        st.people.length === 1 &&
        d.camera.zoom <= 1.04 &&
        Math.abs(d.camera.x) < 0.015 &&
        !d.loading
      if (looping) {
        const key = JSON.stringify([
          st.id,
          d.camera,
          c.width,
          c.height,
          s.light,
          s.intensity,
          s.bg,
          s.headTurn,
          s.chinLift,
          s.headLean,
          s.stance,
          s.armSpace,
          s.twist,
          s.shift,
          s.mirror,
          s.gaze,
        ])
        const sample = cycle.prepare(key, d.time)
        if (cycle.complete) {
          cycle.play(d.time)
          st.people[0].animate(s, d.time, false)
        } else {
          st.draw(d.camera, s, sample)
          cycle.record()
          d.time = sample
        }
      } else {
        cycle.reset()
        const live = {
          ...s,
          ...(d.activeExpression && s.behavior !== 'Off'
            ? {
                expressionTime: d.expressionClock,
              }
            : animate
              ? {
                  expressionTime: d.expressionClock,
                }
              : {}),
        }
        st.draw(d.camera, live, d.time, !animate)
      }
      d.dirty = false
      if (dots.current.some(Boolean) && st.people[0]) {
        const obj = st.people[0],
          geo = obj.meshes.get('form')!
        for (let i = 0; i < activeHandles.current.length; i++) {
          const dot = dots.current[i]
          if (!dot) continue
          const [handle, , x, y] = activeHandles.current[i]
          const depth = handle === 'bustSize' ? 1.55 : handle === 'gluteSize' ? -0.82 : y > 5 ? 1.38 : 0.5
          const pos = geo.geometry.getAttribute('rest')
          let ix = 0,
            dist = Infinity
          for (let j = 0; j < obj.geometry('form').id.length; j++) {
            const d =
              (pos.getX(j) - x) ** 2 +
              (pos.getY(j) - y) ** 2 +
              (handle === 'gluteSize' || handle === 'bustSize' ? 0.9 : 0.11) * (pos.getZ(j) - depth) ** 2
            if (d < dist) {
              dist = d
              ix = j
            }
          }
          const v = st.eye.position.clone().fromBufferAttribute(geo.geometry.getAttribute('position'), ix)
          geo.applyBoneTransform(ix, v)
          geo.localToWorld(v)
          v.project(st.eye)
          dot.style.left = (v.x + 1) * 50 + '%'
          dot.style.top = (1 - v.y) * 0.5 * c.clientHeight + 'px'
        }
      }
      c.dataset.camera = [d.camera.angle, d.camera.tilt, d.camera.zoom, d.camera.x, d.camera.y]
        .map((k) => k.toFixed(5))
        .join(',')
      c.dataset.action = s.pose
      c.dataset.expression = st.people[0].expressionLabel
      c.dataset.movement = st.people[0].movementLabel
      c.dataset.timeline = String(Math.round(progress(s.pose, d.time)))
      c.dataset.faces = String((st.people[0]?.meshes.get('form')?.geometry.index?.count || 0) / 3)
      c.dataset.rendered = String(+(c.dataset.rendered || 0) + 1)
      if (!cycle.enabled) frames++
      else {
        start = 0
        frames = 0
      }
      if (!start && !cycle.enabled) start = now
      if (now - start > 1260 && animate && !cycle.enabled && s.quality === 'Auto') {
        fps = Math.round(((1000 * frames) / (now - start)) * 10) / 10
        frames = 0
        start = now
        measured++
        c.dataset.fps = String(fps)
        if (fps < 26 && d.ratio > 0.77 && measured >= 1) {
          d.ratio = Math.max(0.76, d.ratio * 0.88)
        }
        if (fps < 23) d.slow = true
        if (fps >= 48 && measured >= 3) d.slow = false
        if (fps > 49 && d.ratio < 0.99) {
          d.ratio = Math.min(1, d.ratio + 0.08)
        }
      }
    }
    handle = requestAnimationFrame(draw)
    return () => {
      clearTimeout(deb)
      cancelAnimationFrame(handle)
      stop()
      window.removeEventListener('maison-queue', begin)
      window.removeEventListener('maison-endlist', stopList)
      window.removeEventListener('maison-rewind', rewind)
      window.removeEventListener('maison-expression', restartExpression)
      window.removeEventListener('maison-play', requested)
      window.removeEventListener('maison-position', readProgress)
      c.removeEventListener('webglcontextlost', lost)
      mq.removeEventListener('change', onMotion)
      document.removeEventListener('visibilitychange', onHide)
      ro.disconnect()
      cycle.reset()
      st.free()
      instance.current = null
      target.current = null
    }
  }, [])
  const cacheKey = JSON.stringify(ab || shown)
  useEffect(() => {
    const st = instance.current
    if (!st) return
    let valid = true
    d.loading = true
    if (mode === 'issue') change('load')
    const timeout = window.setTimeout(() => {
      if (valid) change('load')
    }, 450)
    const assign = window.setTimeout(
      () =>
        st
          .dress(ab || [shown])
          .then((ok) => {
            if (valid && ok) {
              d.dirty = true
              d.loading = false
              change('ready')
              clearTimeout(timeout)
              if (ref.current) {
                const w = shown.wear
                ref.current.dataset.figure = [
                  shown.shape.bustSize,
                  shown.shape.gluteSize,
                  shown.shape.hips,
                  shown.shape.waist,
                  shown.shape.bustHeight,
                  shown.shape.bustSpacing,
                  shown.shape.gluteHeight,
                  shown.shape.hipCurve,
                ].join(',')
                ref.current.dataset.age = String(modelAge(shown))
                ref.current.dataset.stockings = w.stockings
                ref.current.dataset.socks = w.socks
                ref.current.dataset.shoes = w.shoes
                ref.current.dataset.model = String(shown.id)
                ref.current.dataset.hair = shown.hair
                ref.current.dataset.color = w.colors[w.dress || w.top].color
                ref.current.dataset.trim = w.colors[w.dress || w.top].trim
                ref.current.dataset.tie = w.tie
                ref.current.dataset.accent = w.colors[w.dress || w.top].accent
                ref.current.dataset.outfit = w.dress || [w.top, w.bottom, w.layer].filter(Boolean).join(',')
                ref.current.dataset.people = String(st.people.length)
                ref.current.dataset.faceKey = shown.shape.faceWidth + ',' + shown.shape.lipCurve
                ref.current.dataset.photo = shown.faceMap ? 'mapped' : 'off'
              }
            }
          })
          .catch((e) => {
            if (valid) {
              clearTimeout(timeout)
              change('issue')
              setErr(e.message)
            }
          }),
      st.people.length ? 65 : 0,
    )
    return () => {
      clearTimeout(assign)
      valid = false
      clearTimeout(timeout)
    }
  }, [cacheKey, reload])
  useEffect(() => {
    if (JSON.stringify(f.camera) !== JSON.stringify(d.saved)) {
      d.camera = {
        ...f.camera,
      }
      d.goal = {
        ...f.camera,
      }
      d.saved = f.camera
      d.active = false
      setSel('')
    }
    d.dirty = true
  }, [f.camera, stage])
  const zoom = (step: number) => {
    d.goal = normalized({
      ...d.goal,
      zoom: d.goal.zoom + step,
    })
    d.active = true
    d.saved = {
      ...d.goal,
    }
    stash(d.saved)
    setSel('')
  }
  const backdrop = {
    '--bg': stage.bg,
  } as CSSProperties
  return (
    <section className={'stage' + (portrait ? ' shooting' : '')} style={backdrop} aria-label="3D studio">
      <canvas
        ref={ref}
        data-trial={candidate ? 'preview' : undefined}
        data-status={mode}
        data-tool={tool}
        tabIndex={0}
        aria-label="3D model. Left drag to orbit. Wheel to zoom at pointer. Right or middle drag to pan. Hold Alt for precision. Use arrow keys, plus, minus or Home."
      />
      {candidate && (
        <div className="trialBadge" role="status">
          {hold ? 'Before' : 'Fit preview · apply to keep'}
        </div>
      )}
      <canvas
        ref={playback}
        className="motionLoop"
        aria-hidden="true"
        style={{
          display: 'none',
          pointerEvents: 'none',
        }}
      />
      {!ab && !full && ['Face', 'Body'].includes(tab) && (
        <div className="handleSwitch">
          <button
            className="control"
            aria-pressed={handles}
            onClick={() => {
              if (!handles) show(tab === 'Face' ? 'Head front' : 'Front')
              enable(!handles)
              d.dirty = true
            }}
          >
            {handles ? 'Hide points' : 'Edit on model'}
          </button>
          {tab === 'Body' && (
            <button className="control" onClick={() => outline(ghost ? '' : ref.current!.toDataURL())}>
              {ghost ? 'Hide outline' : 'Keep outline'}
            </button>
          )}
        </div>
      )}
      {tab === 'Body' && ghost && !ab && <img className="ghost" src={ghost} alt="Previous silhouette" />}
      {handles &&
        !ab &&
        !full &&
        handlesList.map(([k, name], i) => (
          <button
            className="dotHandle"
            title={name}
            key={k}
            aria-label={'Sculpt ' + name}
            disabled={locked && tab === 'Body'}
            ref={(r) => {
              dots.current[i] = r
            }}
            onPointerDown={(e) => {
              anchor.current = {
                x: e.clientX,
                y: e.clientY,
                value: f.look.shape[k],
              }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
              const a = anchor.current
              edit(
                (t) =>
                  (t.frame.look.shape[k] = sculpt(
                    k,
                    a.value + Math.round((e.clientX - a.x - e.clientY + a.y) * 1.5),
                  )),
                'dot',
              )
            }}
            onPointerUp={finish}
            onPointerCancel={finish}
            onKeyDown={(e) => {
              if (locked && tab === 'Body') return
              if (e.key.startsWith('Arrow')) {
                e.preventDefault()
                edit(
                  (t) =>
                    (t.frame.look.shape[k] = sculpt(
                      k,
                      f.look.shape[k] + (['ArrowUp', 'ArrowRight'].includes(e.key) ? 3 : -3),
                    )),
                )
              }
            }}
          />
        ))}
      {mode === 'load' && (
        <div className="load" role="status">
          <span className="spin" />
          Preparing your look
        </div>
      )}
      {mode === 'issue' && (
        <div className="load" role="alert">
          {err}
          <button onClick={() => setReload(reload + 1)}>Retry</button>
          <button onClick={() => history(true)}>Undo</button>
        </div>
      )}
      {mode === 'ready' && ref.current?.dataset.renderer === 'software' && (
        <div className="cpuLabel" title="Enable hardware acceleration for full textiles and light effects">
          3D · Compatibility mode
        </div>
      )}
      {mode === 'no3d' && (
        <div className="load no3d" role="alert">
          The studio needs WebGL 2. Enable graphics acceleration, then reload.
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
      {ab && (
        <>
          <div
            className={'divide ' + (split >= 0 ? 'wipe' : '')}
            style={{
              left: (split < 0 ? 50 : split * 100) + '%',
            }}
            onPointerDown={(e) => {
              if (split >= 0) e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const b = ref.current!.getBoundingClientRect()
                divide(clamp((e.clientX - b.left) / b.width, 0.04, 0.96))
              }
            }}
          >
            {split >= 0 && <b>↔</b>}
          </div>
          <div className="compareNames">
            {ab.map((p, i) => (
              <span key={i}>
                {i ? 'B' : 'A'} · {p.name}
              </span>
            ))}
          </div>
        </>
      )}
      <div className="stageTop">
        {ab ? (
          <div className="abtools">
            <button className="control" onClick={endAB}>
              Exit comparison
            </button>
            <button
              className="control"
              onClick={saveAB}
              title="Download comparison PNG"
              aria-label="Download comparison PNG"
            >
              <Download />
              PNG
            </button>
          </div>
        ) : (
          !full && (
            <button
              className={'control compare' + (hold ? ' on' : '')}
              title="Hold to see the original"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                comparing(true)
              }}
              onPointerUp={() => comparing(false)}
              onPointerCancel={() => comparing(false)}
              onLostPointerCapture={() => comparing(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') comparing(true)
              }}
              onKeyUp={() => comparing(false)}
              onBlur={() => comparing(false)}
            >
              <ArrowLeftRight />
              {hold ? 'Original' : 'Compare'}
            </button>
          )
        )}
        <div className="stageActions">
          {!full && !ab && (
            <label className="control qualitySelect" title="Preview quality">
              <Aperture aria-hidden="true" />
              <select
                aria-label="Viewport quality"
                value={stage.quality}
                onChange={(e) => {
                  const value = e.target.value
                  patch((s) => {
                    s.quality = value
                  })
                }}
              >
                {['Auto', 'Detail', 'Ultra', 'Motion'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          )}
          {!full && !ab && (
            <button
              className="control round"
              aria-label="Export render"
              title="Export render"
              onClick={options}
            >
              <Photo />
            </button>
          )}
          {!full && (
            <button
              className={'control round' + (stage.locked ? ' on' : '')}
              aria-label="Camera lock"
              aria-pressed={stage.locked}
              title="Lock auto framing"
              onClick={() => patch((s) => (s.locked = !s.locked))}
            >
              {stage.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
            </button>
          )}
          <button
            className="control round"
            title={full ? 'Show studio' : 'Hide interface'}
            aria-label={full ? 'Show studio' : 'Hide interface'}
            onClick={toggle}
          >
            {full ? <Minimize2 /> : <Expand />}
          </button>
        </div>
      </div>
      {!full && (
        <>
          <output className="cameraStatus" ref={info} hidden />
          <div className="zoomstack">
            <button
              title="Orbit · left drag / Alt for precision"
              aria-pressed={tool === 'Orbit'}
              aria-label="Orbit mode"
              onClick={() => selectTool('Orbit')}
            >
              <Orbit />
            </button>
            <button
              title="Pan · right drag or Shift + drag"
              aria-pressed={tool === 'Pan'}
              aria-label="Pan mode"
              onClick={() => selectTool('Pan')}
            >
              <Move />
            </button>
            <button
              title="Zoom · drag up or down, or scroll"
              aria-pressed={tool === 'Zoom'}
              aria-label="Zoom mode"
              onClick={() => selectTool('Zoom')}
            >
              <ZoomIn />
            </button>
            <button
              title="Reset camera · Home"
              aria-label="Reset camera"
              onClick={() => {
                selectTool('Orbit')
                show('Front')
              }}
            >
              <RotateCcw />
            </button>
            <button aria-label="Zoom in" title="Zoom in" onClick={() => zoom(0.35)}>
              <Plus />
            </button>
            <button aria-label="Fit model" onClick={() => show('Fit')}>
              <Scan />
            </button>
            <button aria-label="Zoom out" title="Zoom out" onClick={() => zoom(-0.35)}>
              <Minus />
            </button>
          </div>
          <div className="stageBottom">
            <button
              className={'control round' + (stage.spin ? ' on' : '')}
              title="Turntable"
              aria-label="Turntable"
              aria-pressed={stage.spin}
              onClick={() => patch((s) => (s.spin = !s.spin))}
            >
              <Rotate3d />
            </button>
            <div className="views">
              {['Front', 'Side', 'Back', 'Face', ...(!ab ? ['Shoes'] : []), 'Fit'].map((k) => (
                <button
                  className={selection === k ? 'picked' : ''}
                  key={k}
                  onClick={() => {
                    if (k === 'Shoes')
                      props.current.go('Wardrobe', store.getState().draft.frame.look.wear.shoes)
                    show(k)
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <button
              className="control round"
              aria-label={stage.paused ? 'Play' : 'Pause'}
              title={stage.paused ? 'Play' : 'Pause'}
              onClick={() =>
                patch((s) => {
                  if (!s.paused) s.playhead = progress(s.pose, d.time)
                  s.paused = !s.paused
                  forcePlay.current = !s.paused
                  if (s.paused) s.spin = false
                })
              }
            >
              {stage.paused ? <Play /> : <Pause />}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
