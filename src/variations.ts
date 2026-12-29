import { clamp, fresh, type Look } from './catalog'
import { sculpt } from './collections'

export const faceOutline = ['faceWidth', 'faceLength', 'forehead', 'jaw', 'cheeks', 'chinWidth']

// Start from the individual's calibrated shape each time. Moving towards
// a complete silhouette keeps the jaw, chin and temples in proportion.
// Manual sliders and saved looks remain independent of this generator.
export function varyFace(look: Look, rng: () => number = Math.random) {
  const base = fresh(look.id).shape
  const options = Object.values(sculpt)
  const chosen = options[Math.min(options.length - 1, Math.floor(rng() * options.length))]
  const mix = 0.28 + 0.24 * rng()
  const set = (key: string, d: number) => {
    look.shape[key] = Math.round(clamp(base[key] + d, -100, 100))
  }
  faceOutline.forEach((k, i) => set(k, (chosen[i] - base[k]) * mix))
  const signed = () => rng() * 2 - 1
  const arch = signed(),
    lift = signed(),
    contour = signed(),
    lip = signed(),
    tip = signed()
  set('eyes', 7 * arch)
  set('lowerLid', -5 * arch)
  set('eyeTilt', 6 * lift)
  set('browHeight', 5 * arch + 5 * lift)
  set('lipCurve', 5 * lift + 4 * lip)
  set('lips', 9 * lip)
  set('mouthWidth', 5 * lip + 4 * signed())
  set('cupid', 8 * signed())
  set('noseWidth', 6 * tip + 4 * signed())
  set('noseDepth', 6 * tip)
  set('jawAngle', 7 * contour)
  set('chinDepth', 4 * contour)
  set('chin', 6 * contour)
  set('cheekVolume', 8 * contour + 3 * lift)
  set('cheekLift', 8 * lift)
}
