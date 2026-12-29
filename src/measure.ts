import { centimeters } from './units'
import { type Geo, assetUrl, decode } from './assets'
import { morph, vec } from './rig'
import { fitPanels } from './panels'
import { clamp, type Values } from './catalog'

export const dimensions: Record<string, string> = {
  height: 'Height',
  shoulders: 'Shoulders',
  chest: 'Chest / bust',
  waist: 'Waist',
  hips: 'Hips',
  leg: 'Inseam',
  armLength: 'Sleeve',
  thigh: 'Thigh',
  calf: 'Calf',
  footLength: 'Foot length',
}
export const guides: Record<string, string> = {
  height: 'Stand barefoot against a wall. Measure from the floor to the crown.',
  shoulders: 'Straight across the back from one outer shoulder point to the other.',
  chest: 'Loop the tape around the fullest chest, level under both arms.',
  waist: 'Loop the tape around the natural waist above the navel.',
  hips: 'Keep the tape level around the widest part of the seat.',
  leg: 'Measure the inner leg from the inside seam to the floor.',
  armLength: 'Measure shoulder to elbow to wrist with a gently bent arm.',
  thigh: 'Measure around one upper thigh just below the seat.',
  calf: 'Measure around the widest part of one calf.',
  footLength: 'Stand barefoot. Measure from the heel to the tip of the longest toe.',
}
type Pair = [number, number]
function perimeter(a: Pair[]) {
  a.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const side = (pts: Pair[]) => {
    const hull: Pair[] = []
    for (const c of pts) {
      while (hull.length >= 2) {
        const b = hull.at(-1)!,
          a = hull.at(-2)!
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9) break
        hull.pop()
      }
      hull.push(c)
    }
    return hull.slice(0, -1)
  }
  const hull = [...side(a), ...side(a.reverse())]
  return hull.reduce((d, p, i) => {
    const q = hull[(i + 1) % hull.length]
    return d + Math.hypot(p[0] - q[0], p[1] - q[1])
  }, 0)
}
export function calibration(form: Geo, panel: Geo) {
  const merged = fitPanels(form, panel, {}, form.point),
    { src } = merged,
    rest = src.rest!
  const sections = Object.entries({ chest: 3.29, waist: 1.79, hips: 0.1, thigh: -1.13, calf: -4.92 }).map(
    ([k, y]) => {
      const edges: number[][] = []
      for (let i = 0; i < src.idx.length; i++) {
        const a = src.idx[i] * 3,
          b = src.idx[i % 3 === 2 ? i - 2 : i + 1] * 3
        if (rest[a + 1] > y === rest[b + 1] > y) continue
        if (Math.abs(rest[a]) > (y > 2 ? 1.775 : 2.34) || (y < -0.2 && rest[a] < 0)) continue
        edges.push([a, b, (y - rest[a + 1]) / (rest[b + 1] - rest[a + 1])])
      }
      return { k, edges }
    },
  )
  const foot: number[] = [],
    top: number[] = [],
    shoulder: number[] = []
  let inseam = 0,
    best = 100
  for (let a = 0; a < rest.length; a += 3) {
    const x = rest[a],
      y = rest[a + 1]
    if (y < -7.46 && x > 0) foot.push(a)
    if (y > 7.25) top.push(a)
    if (y > 4.39 && y < 4.7 && x > 1.48) shoulder.push(a)
    const distance = Math.abs(x) + Math.abs(y + 0.63) + 0.27 * Math.abs(rest[a + 2] - 0.23)
    if (distance < best) {
      best = distance
      inseam = a
    }
  }
  const measure = (shape: Values) => {
    const p = fitPanels(form, panel, shape, morph(form, shape)).position
    const floor = Math.min(...foot.map((i) => p[i + 1]))
    const joint = (j: number) => {
      const q = form.joints[j].clone()
      for (const [k, v] of Object.entries(form.moves))
        if (shape[k]) q.addScaledVector(vec().fromArray(v[j]), shape[k] / 100)
      return q
    }
    const vals: Values = {
      height: Math.max(...top.map((i) => p[i + 1])) - floor,
      leg: p[inseam + 1] - floor,
      shoulders: 2 * Math.max(...shoulder.map((i) => p[i])),
      armLength: joint(4).distanceTo(joint(5)) + joint(5).distanceTo(joint(6)),
      footLength: Math.max(...foot.map((i) => p[i + 2])) - Math.min(...foot.map((i) => p[i + 2])),
    }
    for (const { k, edges } of sections)
      vals[k] = perimeter(
        edges.map(([a, b, t]) => [(1 - t) * p[a] + t * p[b], (1 - t) * p[a + 2] + t * p[b + 2]]),
      )
    for (const k in vals) vals[k] *= centimeters(shape)
    return vals
  }
  // Damped least squares in centimeter space. A lock has higher priority
  // than a new target. Return the residual instead of forcing an exact match.
  function solve(input: Values, targets: Values, locks: string[]) {
    const vars = [
      ...Object.keys(dimensions),
      'torso',
      'seat',
      'ribs',
      'build',
      'abdomen',
      'slope',
      'bustSize',
      'gluteSize',
      'hipCurve',
    ]
    const rows = Object.keys(dimensions).filter((k) => Number.isFinite(targets[k]))
    const shape = { ...input }
    for (let it = 0; it < 5 && rows.length; it++) {
      const m = measure(shape),
        res = rows.map((k) => targets[k] - m[k])
      if (res.every((x) => Math.abs(x) < 0.035)) break
      const jac = vars.map((k) => {
        const d = shape[k] > 97 ? -2 : 2,
          v = measure({ ...shape, [k]: shape[k] + d })
        return rows.map((r) => (v[r] - m[r]) / d)
      })
      const A = vars.map((k, i) => [
        ...vars.map(
          (_, j) =>
            jac[i].reduce((s, v, r) => s + v * jac[j][r] * (locks.includes(rows[r]) ? 300 : 1), 0) +
            (i === j ? (i >= 10 ? 0.002 : 0.00025) : 0),
        ),
        jac[i].reduce((s, v, r) => s + v * res[r] * (locks.includes(rows[r]) ? 300 : 1), 0),
      ])
      for (let i = 0; i < vars.length; i++) {
        const x = A[i][i]
        A[i] = A[i].map((t) => t / x)
        for (let j = 0; j < vars.length; j++)
          if (j !== i) {
            const y = A[j][i]
            A[j] = A[j].map((t, r) => t - y * A[i][r])
          }
      }
      vars.forEach((k, i) => (shape[k] = clamp(shape[k] + clamp(A[i].at(-1)!, -50, 50), -100, 100)))
    }
    for (const k of vars) shape[k] = Math.round(shape[k] * 100) / 100
    return shape
  }
  return { measure, solve }
}
let service: Promise<ReturnType<typeof calibration>> | undefined
export function engine() {
  return (service ??= Promise.all(
    ['form', 'foundation'].map(async (k) =>
      decode(await (await fetch(assetUrl('./assets/' + k + '.glb'))).arrayBuffer()),
    ),
  ).then(([a, b]) => calibration(a, b)))
}
