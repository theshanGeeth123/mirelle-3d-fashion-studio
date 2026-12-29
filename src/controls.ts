import { type Camera, clamp } from './catalog'
import { normalized } from './session'
import type { Studio } from './renderer'

type Pt = { x: number; y: number }
export type OrbitMode = 'Orbit' | 'Pan' | 'Zoom'
type Options = { mode?: () => OrbitMode; feedback?: (camera: Camera, mode: OrbitMode | undefined) => void }
const distance = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const center = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// Express the cursor in camera-plane units. A drag and a pinch use the same
// inverse projection. Moving two fingers by 20px moves the image 20px, even
// when one pointer event arrives before the other one.
export function transform(c: Camera, from: Pt, to: Pt, ratio: number, scale: number) {
  const zoom = clamp(c.zoom * ratio, 0.68, 8)
  const x = c.x + (from.x / c.zoom - to.x / zoom) * scale
  const y = c.y + ((from.y / c.zoom - to.y / zoom) * scale) / Math.max(0.84, Math.cos(c.tilt + 0.046))
  return normalized({ ...c, x, y, zoom })
}
export function orbit(c: Camera, dx: number, dy: number, span: number, precision = false) {
  const gain = (precision ? 0.27 : 1) * clamp(1 / Math.sqrt(c.zoom), 0.42, 1)
  return normalized({
    ...c,
    angle: c.angle - (dx * gain * Math.PI * 1.34) / span,
    tilt: c.tilt + (dy * gain * 1.18) / span,
  })
}

export function controls(
  el: HTMLCanvasElement,
  studio: Studio,
  read: () => Camera,
  write: (v: Camera) => void,
  pick: (key: string, y: number, two: boolean) => void,
  options: Options = {},
) {
  const pts = new Map<number, Pt>(),
    abort = new AbortController(),
    signal = abort.signal
  let origin: Pt | undefined,
    gesture = false,
    mode: OrbitMode = 'Orbit'
  let pending = 0,
    release = 0,
    lastClick: { time: number; p: Pt } | undefined,
    space = false
  const cancelClick = () => {
    clearTimeout(pending)
    lastClick = undefined
  }
  const pt = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY })
  const span = () => Math.max(160, Math.min(el.clientHeight, el.clientWidth))
  const at = (p: Pt) => {
    const b = el.getBoundingClientRect()
    const split = studio.people.length > 1 && studio.split < 0
    const w = b.width / (split ? 2 : 1)
    const dx = p.x - b.left
    return {
      x: (dx - (split && dx >= w ? w : 0) - w * 0.5) / b.height,
      y: (b.height * 0.5 - p.y + b.top) / b.height,
    }
  }
  const set = (camera: Camera, tool: OrbitMode) => {
    write(camera)
    options.feedback?.(camera, tool)
    clearTimeout(release)
    release = window.setTimeout(() => options.feedback?.(read(), undefined), 750)
  }
  const rest = () => {
    el.style.cursor = space ? 'move' : ''
  }
  const cancel = () => {
    pts.clear()
    gesture = false
    origin = undefined
    space = false
    cancelClick()
    rest()
  }
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button < 0 || e.button > 2 || pts.size >= 2) return
      e.preventDefault()
      el.focus({ preventScroll: true })
      el.setPointerCapture(e.pointerId)
      origin = pt(e)
      pts.set(e.pointerId, origin)
      mode = e.button === 2 || e.button === 1 || e.shiftKey || space ? 'Pan' : options.mode?.() || 'Orbit'
      gesture = pts.size === 2
      if (gesture || mode !== 'Orbit') cancelClick()
      else clearTimeout(pending)
      el.style.cursor = mode === 'Pan' ? 'move' : mode === 'Zoom' ? 'ns-resize' : 'grabbing'
    },
    { signal },
  )
  const move = (e: PointerEvent) => {
    const was = pts.get(e.pointerId)
    if (!was || !origin) return
    const point = pt(e)
    if (!gesture && distance(point, origin) < (e.pointerType === 'touch' ? 6 : 3)) return
    const other = [...pts.entries()].find(([id]) => id !== e.pointerId)?.[1]
    gesture = true
    cancelClick()
    pts.set(e.pointerId, point)
    if (point.x === was.x && point.y === was.y) return
    const c = read(),
      scale = studio.planeScale || 1.15
    if (other) {
      const ratio = clamp(Math.max(12, distance(point, other)) / Math.max(12, distance(was, other)), 0.5, 2)
      set(transform(c, at(center(was, other)), at(center(point, other)), ratio, scale), 'Zoom')
    } else if (mode === 'Pan' || space || e.shiftKey) {
      const h = Math.max(el.clientHeight, 1),
        f = (e.altKey ? 0.28 : 1) / h
      set(
        transform(c, { x: 0, y: 0 }, { x: (point.x - was.x) * f, y: (was.y - point.y) * f }, 1, scale),
        'Pan',
      )
    } else if (mode === 'Zoom') {
      const p = at(origin)
      set(transform(c, p, p, Math.exp((was.y - point.y) * (e.altKey ? 0.0016 : 0.005)), scale), 'Zoom')
    } else set(orbit(c, point.x - was.x, point.y - was.y, span(), e.altKey), 'Orbit')
  }
  el.addEventListener('pointermove', move, { signal })
  const lost = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return
    gesture = true
    cancelClick()
    if (!pts.size) rest()
  }
  el.addEventListener('pointercancel', lost, { signal })
  el.addEventListener('lostpointercapture', lost, { signal })
  el.addEventListener(
    'pointerup',
    (e) => {
      if (!pts.has(e.pointerId)) return
      move(e)
      pts.delete(e.pointerId)
      if (pts.size) {
        gesture = true
        return
      }
      rest()
      if (gesture || mode !== 'Orbit' || e.button !== 0 || studio.people.length > 1) return
      const b = el.getBoundingClientRect(),
        p = pt(e)
      const x = (p.x - b.left) / b.width,
        y = (p.y - b.top) / b.height
      const time = performance.now(),
        two = lastClick && time - lastClick.time < 320 && distance(lastClick.p, p) < 11
      cancelClick()
      const run = () => {
        if (!studio.people.length || pts.size || studio.dead) return
        const result = studio.hit(x, y)
        if (two) pick(result?.key || '', result?.y || 0, true)
        else if (result) pick(result.key, result.y, false)
      }
      if (two) run()
      else {
        lastClick = { time, p }
        pending = window.setTimeout(() => {
          lastClick = undefined
          run()
        }, 320)
      }
    },
    { signal },
  )
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      cancelClick()
      const p = at(pt(e)),
        dy = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? el.clientHeight : 1)
      const gain = e.altKey ? 0.00055 : e.ctrlKey ? 0.006 : 0.00185
      set(
        transform(read(), p, p, Math.exp(-clamp(dy * gain, -0.38, 0.38)), studio.planeScale || 1.15),
        'Zoom',
      )
    },
    { passive: false, signal },
  )
  for (const name of ['contextmenu', 'auxclick', 'dragstart'])
    el.addEventListener(name, (e) => e.preventDefault(), { signal })
  el.addEventListener(
    'keydown',
    (e) => {
      if (e.key === ' ') {
        space = true
        rest()
        e.preventDefault()
        return
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', 'Home', '0'].includes(e.key))
        return
      e.preventDefault()
      cancelClick()
      if (e.key === 'Home' || e.key === '0') {
        pick('', 0, true)
        return
      }
      const c = read()
      if (['+', '=', '-'].includes(e.key))
        set(normalized({ ...c, zoom: c.zoom * (e.key === '-' ? 1 / 1.16 : 1.16) }), 'Zoom')
      else {
        const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
          dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        if (e.shiftKey || options.mode?.() === 'Pan')
          set(normalized({ ...c, x: c.x - (dx * 0.045) / c.zoom, y: c.y + (dy * 0.045) / c.zoom }), 'Pan')
        else
          set(
            normalized({
              ...c,
              angle: c.angle + dx * (e.altKey ? 0.038 : 0.168),
              tilt: c.tilt + dy * (e.altKey ? 0.016 : 0.072),
            }),
            'Orbit',
          )
      }
    },
    { signal },
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.key === ' ') {
        space = false
        if (!pts.size) rest()
      }
    },
    { signal },
  )
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  el.addEventListener(
    'blur',
    () => {
      space = false
      rest()
    },
    { signal },
  )
  return () => {
    cancel()
    abort.abort()
    clearTimeout(release)
  }
}
