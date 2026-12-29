import type { Stage } from './catalog'
import { animated } from './actions'

export const modes = ['Natural', 'Smile', 'Laugh', 'Off']
const ease = (x: number) => {
  const a = Math.min(1, Math.max(0, x))
  return a * a * (3 - 2 * a)
}
const span = (x: number, rise: number, hold: number, fall: number) =>
  ease(x / rise) * (1 - ease((x - rise - hold) / fall))
// Pose sampling and facial performance have independent clocks. Exports,
// reduced motion, a neutral fitting, and the cached walk cycle stay repeatable.
export type PerformanceSample = ReturnType<typeof idleAt>
export function idleAt(s: Stage, t: number, id: number, still = false) {
  const auto = s.behavior === 'Natural'
  const quiet = still || s.behavior === 'Off' || (auto && (s.pose === 'Fitting' || s.pose === 'Walk'))
  const amount = quiet
    ? 0
    : Math.min(1, Math.max(0, s.expressionStrength / 100)) * (auto && animated(s.pose) ? 0.24 : 1)
  const seed = Math.sin(1.823 * id + 2.9)
  const clock = Math.max(0, t)
  const a = auto ? clock % 26 : clock % 6.4
  const smile =
    amount *
    (auto
      ? 0.68 * span(a - 1.8 - seed * 0.45, 1, 2.15, 1.5) +
        0.55 * span(a - 12.9, 1.15, 1.7, 1.65) +
        0.4 * span(a - 20.4, 1, 0.86, 1.62)
      : s.behavior === 'Smile'
        ? span(a - 0.2, 1.06, 2.21, 1.76)
        : 0)
  // Open-mouth expressions are reserved for an explicit Laugh preview.
  const laugh = s.behavior === 'Laugh' ? amount * span(a - 0.35, 0.74, 1.31, 1.38) : 0
  const bounce = Math.sin(a * 14.5 + 0.49 * Math.sin(a * 4.2))
  const direction = (seed > 0 ? 1 : -1) * (s.mirror ? -1 : 1)
  const drift = amount * (auto ? 0.8 : 0.28) * ease(clock / 2)
  const side = auto ? amount * (span(a - 6.8, 1.47, 2.19, 1.64) - 0.62 * span(a - 17.8, 1.21, 1.37, 1.58)) : 0
  return {
    chuckle: laugh * (0.74 + 0.27 * bounce),
    smile: smile + laugh * (0.94 + 0.06 * bounce),
    jaw: laugh * (0.214 + 0.072 * bounce),
    lids: smile * 0.052 + laugh * 0.183,
    gaze: direction * (side * 0.004 + drift * 0.0016 * Math.sin(t * 0.73)),
    turn: direction * (side * 18 + smile * 5 + drift * 3 * Math.sin(0.69 * t)),
    lean: direction * (smile * 6 - laugh * 4 + drift * 2.4 * Math.sin(0.56 * t)),
    chin: smile * 4 + laugh * (10 + bounce * 4) + drift * 2.3 * Math.sin(0.87 * t) - side * 3,
    shift: direction * drift * 1.5 * Math.sin(0.52 * t),
    label: laugh > 0.03 ? 'Laugh' : smile > 0.03 ? 'Smile' : 'Rest',
  }
}
export function performanceStage(s: Stage, face: PerformanceSample) {
  const add = (a: number, b: number) => a + b * (1 - Math.abs(a) * 0.01)
  return {
    ...s,
    headTurn: add(s.headTurn, face.turn),
    chinLift: add(s.chinLift, face.chin),
    headLean: add(s.headLean, face.lean),
    shift: add(s.shift, face.shift),
  }
}
