export interface PreviewRequest {
  quality: string
  width: number
  height: number
  screen: number
  zoom: number
  software: boolean
  moving: boolean
  clip: boolean
  slow: boolean
  paused: boolean
  ratio: number
}

// Physical pixels per CSS pixel. Auto used to keep a stationary pose on
// the playback tier indefinitely after one expensive shader compilation.
export function previewQuality(p: PreviewRequest) {
  const area = Math.max(1, p.width * p.height)
  const target = (level: number, budget: number) => Math.min(level, Math.sqrt(budget / area))
  const screen = Math.min(2, Math.max(1, p.screen))
  const portrait = p.zoom >= 2.25
  const motion =
    !p.paused &&
    !portrait &&
    (p.quality === 'Motion' || (p.quality === 'Auto' && p.slow && (p.clip || p.moving)))
  if (p.software) {
    const size =
      p.quality === 'Ultra' ? 1.5 : p.quality === 'Detail' ? 1.25 : motion ? 0.85 : portrait ? 1.22 : 1.06
    return { dpr: target(size, p.quality === 'Ultra' ? 2900000 : 1700000), motion }
  }
  if (p.quality === 'Ultra') return { dpr: target(Math.max(2.1, screen * 1.35), 6400000), motion: false }
  if (p.quality === 'Detail') return { dpr: target(Math.max(1.67, screen * 1.09), 4600000), motion: false }
  if (motion && p.quality === 'Motion')
    return { dpr: target(Math.max(0.88, screen * 0.79), 1850000), motion: true }
  if (p.moving || motion)
    return { dpr: target(Math.max(1, screen * Math.max(0.73, p.ratio)), 2610000), motion }
  const stable = Math.max(screen, portrait ? 1.49 : 1.42)
  // Keep the full shader and geometry after a drag even when the idle
  // animation (hair, eyelids and breathing) continues to run.
  const size =
    p.slow && !p.paused ? Math.max(portrait ? 1.29 : 1.2, stable * Math.max(0.76, p.ratio)) : stable
  return { dpr: target(size, 3900000), motion: false }
}
