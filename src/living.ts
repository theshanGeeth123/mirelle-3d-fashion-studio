import type { Stage } from './catalog'
import { animated } from './actions'
import type { PerformanceSample } from './behaviour'
import { setting } from './setting'

export const bodyModes = ['Auto', 'Weight shift', 'Small step', 'Hands together', 'Soft turn', 'Still']
export const bodyDefaults = () => ({ bodyMotion: 'Auto', bodyStrength: 84 })
const { sin } = Math
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10))
const gate = (x: number, a: number, b: number, c: number, d: number) =>
  ease((x - a) / (b - a)) * (1 - ease((x - c) / (d - c)))
const empty = {
  sway: 0,
  drop: 0,
  turn: 0,
  tilt: 0,
  bow: 0,
  roll: 0,
  lift: 0,
  swing: 0,
  wrist: 0,
  stretch: 0,
  adjust: 0,
  step: 0,
  air: 0,
  side: 1,
  foot: 0,
  glance: 0,
  hand: 0,
  label: 'Still',
}
export type BodySample = typeof empty
export const resting = Object.freeze(empty)
// All events use continuous time. Each new step is preceded by loading
// the supporting leg. The moving foot lands and stays until the return.
export function bodyAt(s: Stage, t: number, id: number, face: PerformanceSample, quiet = false): BodySample {
  const mode = s.bodyMotion ?? 'Auto'
  const gain = Math.max(0, Math.min(1, (s.bodyStrength ?? 84) / 100))
  if (quiet || !gain || mode === 'Still' || s.pose === 'Fitting' || animated(s.pose) || s.behavior === 'Off')
    return resting
  const scene = setting(s.pose)
  const free = s.pose === 'Relaxed',
    manual = mode !== 'Auto'
  const seed = sin(id * 3.853 + 1.825)
  const seconds = Math.max(0, t)
  const rhythm = seconds * (1 + 0.057 * seed)
  const period = manual ? 7.2 : 26
  const x = seconds % period
  const side = (seed > 0 ? 1 : -1) * (s.mirror ? -1 : 1) * (Math.floor(seconds / period) % 2 ? -1 : 1)
  const auto = !manual
  const body = gain * ease(seconds / 0.66) * (free ? 1 : scene?.edge ? 0.31 : scene?.flat ? 0.08 : 0.19)
  const breath = sin(1.47 * rhythm) * 0.74 + sin(1.79 * rhythm + 0.3) * 0.26
  const settle = sin(0.92 * rhythm + 0.71) * 0.71 + sin(0.51 * rhythm) * 0.29
  const lean = auto
    ? gate(x, 0.6, 2.45, 4.28, 6.1) -
      0.9 * gate(x, 7.12, 9.02, 10.32, 12) +
      0.69 * gate(x, 13, 14.57, 16.69, 18.3) -
      0.56 * gate(x, 20.8, 22.22, 23.2, 25.11)
    : mode === 'Weight shift'
      ? gate(x, 0.18, 1.65, 2.58, 3.9) - gate(x, 3.3, 4.74, 5.61, 7)
      : 0
  const angle = auto
    ? gate(x, 6.49, 8.25, 10.5, 12.52) - 0.72 * gate(x, 18.8, 20.6, 22.3, 24.11)
    : mode === 'Soft turn'
      ? gate(x, 0.39, 2.17, 4.58, 6.78)
      : 0
  const fold = !free
    ? 0
    : auto
      ? gate(x, 12, 13.93, 16.44, 18.19)
      : mode === 'Hands together'
        ? gate(x, 0.2, 2, 4.86, 6.88)
        : 0
  const p = x - (auto ? 18.77 : 0.16)
  const step = free && (auto || mode === 'Small step')
  const n = step ? ease((p - 0.66) / 0.86) : 0,
    r = step ? ease((p - 4.08) / 0.86) : 0
  const travel = n - r,
    air = 4 * (n * (1 - n) + r * (1 - r))
  const load = step ? gate(p, 0.08, 0.78, 1.44, 2.5) + gate(p, 3.49, 4.22, 4.88, 6.01) : 0
  // Ease the hands into a reproducible meeting point before the camera hold.
  const hold = ease(Math.min(1, gain / 0.78)) * fold
  const accent = 0.6 * angle + 0.33 * lean
  return {
    side,
    label: scene
      ? 'Seated'
      : hold > 0.07
        ? 'Hands together'
        : air > 0.03 || travel > 0.05
          ? 'Small step'
          : Math.abs(angle) > 0.08
            ? 'Soft turn'
            : Math.abs(lean) > 0.09
              ? 'Weight shift'
              : 'Poised',
    sway: body * (0.034 * settle + side * (0.224 * lean - 0.34 * load - 0.026 * fold)),
    drop: body * (0.041 * Math.abs(lean) + 0.058 * air + 0.018 * load + 0.016 * fold + 0.024 * face.chuckle),
    turn: body * (0.028 * settle + side * (0.265 * angle - 0.085 * lean + 0.035 * travel)),
    tilt: body * (0.009 * breath + side * (-0.04 * lean + 0.042 * load)),
    bow: body * (0.012 * breath + 0.012 * fold + 0.018 * travel + 0.047 * face.chuckle),
    lift: body * (0.034 * breath + 0.019 * face.chuckle),
    roll: body * (0.018 * settle + 0.021 * fold),
    swing: body * (0.087 * settle + side * (0.27 * (load - travel) + 0.21 * angle + 0.074 * lean)),
    wrist: body * (0.04 * breath + 0.053 * settle + side * 0.083 * accent),
    stretch: body * 0.16 * Math.abs(angle),
    hand: body * 0.29 * Math.abs(accent),
    adjust: hold,
    glance: body * 0.05 * fold,
    step: body * travel,
    air: body * air,
    foot: body * (0.033 * breath + 0.022 * settle + side * 0.045 * lean),
  }
}
