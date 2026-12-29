import * as T from 'three'
import { models } from './catalog'
import { samples } from './cheekColors'

// Median RGB in the actual cheek UV patches of the five underlying body maps.
// The atlas probes use the same skin region, after neutral illumination.
// These are colour references in sRGB, not lighting intensities.
const base: Record<string, number[]> = {
  gold: [217, 159, 134],
  honey: [232, 184, 154],
  sienna: [105, 60, 41],
  ivory: [227, 186, 160],
  rose: [231, 180, 154],
}
const rgb = (s: number[]) => new T.Color(s[0] / 255, s[1] / 255, s[2] / 255).convertSRGBToLinear()
export function registerSkin(id: number, body: T.Color) {
  const map = models[id].skin
  const probe = samples[id]
  // A small ambient bounce for the deep-tone and warm maps, independent
  // of the portrait. The chosen body tone and undertone apply to both.
  if (map === 'sienna') body.multiply(new T.Color(1.22, 1.44, 1.56))
  if (map === 'gold') body.multiply(new T.Color(1.055, 1.096, 1.086))
  const surface = rgb(base[map]).multiply(body)
  const tile = rgb(probe)
  // The portrait is cross-lit, including a small amount of incident light.
  // Register to the diffuse body map before adding any dynamic illumination.
  const linear = new T.Color(
    surface.r / (tile.r * 0.928),
    surface.g / (tile.g * 0.946),
    surface.b / (tile.b * 0.931),
  )
  const display = surface
    .clone()
    .convertLinearToSRGB()
    .toArray()
    .map((n, k) => (n * 255) / probe[k])
  return {
    linear,
    display,
  }
}
