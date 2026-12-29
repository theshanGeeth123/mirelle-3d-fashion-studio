import * as T from 'three'
import { clamp, type Look } from './catalog'
import { ramp, type TailorRig } from './rig'
import { Surface } from './surface'
import { centimeters } from './units'

// All layers arrive in bind coordinates, prior to even the first posing pass.
// Sample a dressed envelope once. Smooth across shoulders, bridge the hollow at the waist.
export function settleHair(r: TailorRig, l: Look, parts: Map<string, T.SkinnedMesh>, surface?: Surface) {
  const loose = ['straight', 'waves'].includes(l.hair)
  if (!surface) return
  const short = ['bob', 'fringe', 'curls'].includes(l.hair)
  const h = l.shape,
    clearance = 0.237 / centimeters(h)
  const apply = (g: T.BufferGeometry, ribbon: boolean) => {
    const p = g.attributes.position
    const bi = new Uint8Array(4 * p.count),
      bw = new Float32Array(4 * p.count)
    const edge = g.attributes.edge
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        side = x >= 0 ? 1 : -1,
        X = Math.abs(x)
      const fall = short ? 0.31 * ramp((5.86 - y) / 1.09) : ramp((6.24 - y) / 1.61)
      const rear = ramp((0.21 - z) / 0.52)
      const f = fall * rear
      if (f > 0) {
        const band = ramp(X / 1.18)
        const back = -surface.at(x, y, surface.rear)
        const center = -surface.at(0.32 * x, y, surface.rear)
        // Hair hanging below the shoulder blades bridges a concave waist.
        // Blend into a vertical drop, leaving the body envelope as a hard stop.
        const hang = ramp((4.26 - y) / 1.44)
        const shoulder = -surface.at(0.75 * x, 4.06, surface.rear) + 0.088 * band
        const local = Math.min(back, center + 0.147 * band)
        const plane = local - clearance + hang * Math.min(0, shoulder - local)

        const bend = 0.022 * Math.sin(3.04 * y + 2.4 * x) + 0.027 * Math.sin(6.3 * x + 1.37 * y)
        const old = -1.17 + 0.38 * ramp((y - 4.54) / 0.98)
        const gap = 0.048 + 0.015 * band + (l.hair === 'pony' ? 0.119 : 0)
        const wave = (l.hair === 'waves' ? 0.055 : 0.002) + h.curl * 0.00069
        const thickness = clamp((z - old) * 0.41, -0.142, 0.083)
        const bridge =
          plane -
          gap +
          thickness +
          bend +
          wave * Math.sin(3.22 * y + x * 4.32 + Math.sin(5.14 * x)) -
          h.placement * 0.00013
        const gapDepth = plane - bridge
        const target = plane - 0.5 * (gapDepth + Math.sqrt(gapDepth * gapDepth + 0.0016))
        const end = ramp((3.8 - y) / 2.5)
        const width = loose ? 1 + 0.015 * fall + 0.0016 * h.shoulder * fall - 0.039 * end : 1
        let nx =
          x * width + fall * (0.029 * Math.sin(x * 3.5 + y * 1.91) + h.curl * 0.0005 * Math.sin(4.13 * y + x))
        let nz = T.MathUtils.lerp(z, target, f)
        let ny =
          y +
          (loose
            ? end * (0.519 * X * X + 0.107 * Math.cos(x * 8.21) + 0.098 * Math.sin(x * 14.36) + 0.095 * side)
            : 0)
        if (loose && h.placement > 0) {
          // Gather the back when selected bundles fall over the shoulder.
          // Never stretch a connected triangle across the torso.
          const front = side < 0 ? ramp(h.placement / 50) : ramp((h.placement - 50) / 50)
          nx *= 1 - front * 0.139 * fall * ramp((X - 0.55) / 0.42)
        }
        const stop = -surface.at(nx, ny, surface.rear) - clearance
        nz += ramp((5.65 - ny) / 0.68) * rear * Math.min(0, stop - nz)
        p.setXYZ(i, nx, ny, nz)
      }
      const tuck =
        (x > 0 ? h.tuckL : h.tuckR) *
        0.01 *
        ramp((X - 0.52) / 0.26) *
        ramp((y - 4.82) / 0.9) *
        ramp((7.17 - y) / 0.8) *
        ramp((z + 0.55) / 0.65)
      if (tuck) p.setZ(i, p.getZ(i) - tuck * 0.37)
      const chest = loose && h.placement > 0 ? ramp((z - 0.23) / 0.385) * ramp((6.05 - y) / 1.14) : 0
      const nape = short
          ? 0.47 * ramp((6.08 - y) / 1.35) * rear
          : Math.max(ramp((6.192 - y) / 1.362) * rear, chest),
        neck = 0.435 * 4 * nape * (1 - nape)
      const idx = 4 * i
      bi[idx] = 3
      bi[idx + 1] = 2
      bi[idx + 2] = 1
      bw[idx] = (1 - nape) * (1 - neck)
      bw[idx + 1] = neck
      bw[idx + 2] = nape * (1 - neck)
    }
    if (edge) {
      const axis = new T.Vector3()
      for (let i = 2; i < p.count - 2; i += 2) {
        axis.set(p.getX(i + 2) - p.getX(i - 2), p.getY(i + 2) - p.getY(i - 2), p.getZ(i + 2) - p.getZ(i - 2))
        if (axis.lengthSq() < 0.26 && axis.lengthSq() > 0.000001) {
          axis.normalize()
          for (const j of [i, i + 1]) edge.setXYZ(j, axis.x, axis.y, axis.z)
        }
      }
    }
    if (!ribbon) g.computeVertexNormals()
    g.setAttribute('skinIndex', new T.Uint8BufferAttribute(bi, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(bw, 4))
    p.needsUpdate = true
  }
  const mesh = parts.get(l.hair)!
  apply(mesh.geometry, false)
  const ribbons: T.Mesh[] = []
  r.root.traverse((m) => {
    if (m instanceof T.Mesh && m.name === l.hair && m.geometry.attributes.edge) ribbons.push(m)
  })
  for (const old of ribbons) {
    const g = old.geometry
    apply(g, true)
    const o = new T.SkinnedMesh(g, old.material)
    o.bind(r.sk, new T.Matrix4())
    o.frustumCulled = false
    o.userData.owner = o.name = l.hair
    old.removeFromParent()
    r.root.add(o)
  }
}

// A pinned chain works in local chest space. X follows lateral acceleration,
// Z is the lift away from the back. The guide never adds inward displacement.
export class GuideMotion {
  readonly x = new Float32Array(7)
  readonly z = new Float32Array(7)
  readonly curve = { value: Array.from({ length: 7 }, () => new T.Vector3()) }
  private vx = new Float32Array(7)
  private vz = new Float32Array(7)
  private prev = 0
  private nod = 0
  private last = NaN
  private remainder = 0
  step(
    t: number,
    drive: number,
    still: boolean,
    pitch = 0,
    amount = 1,
    lean = 0,
    freeTail = false,
    variation = 1,
  ) {
    const dt = t - this.last
    this.last = t
    const reset = !Number.isFinite(dt) || dt < 0 || dt > 0.42 || still || amount <= 0
    if (reset) {
      for (const a of [this.x, this.z, this.vx, this.vz]) a.fill(0)
      this.remainder = 0
    } else if (dt > 0) {
      const lag = clamp((this.prev - drive) * 0.42, -0.129, 0.129)
      const lift = clamp((this.nod - pitch) * 0.32, -0.088, 0.088)
      const stiffness = (freeTail ? 0.425 : 0.618) * variation
      this.remainder += dt
      const steps = Math.floor((this.remainder + 1e-9) * 120)
      this.remainder -= steps / 120
      for (let i = 1; i < 7; i++) {
        const u = i / 6
        this.vx[i] += lag * u * 0.22
        this.vz[i] += (lift + 0.26 * Math.abs(lag)) * u * u * 0.19
      }
      for (let k = 0; k < steps; k++) {
        for (let i = 1; i < 7; i++) {
          const u = i / 6,
            next = Math.min(i + 1, 6)
          const bend = this.x[i - 1] - this.x[i] + 0.64 * (this.x[next] - this.x[i])
          const curl = this.z[i - 1] - this.z[i] + 0.52 * (this.z[next] - this.z[i])
          this.vx[i] =
            (freeTail ? 0.947 : 0.933) * this.vx[i] +
            0.082 * variation * bend +
            (0.0018 * lean * u - 0.022 * stiffness * this.x[i])
          this.vz[i] = 0.92 * this.vz[i] + 0.067 * variation * curl - 0.011 * this.z[i]
        }
        for (let i = 1; i < 7; i++) {
          const a = this.x[i - 1],
            b = this.z[i - 1],
            span = freeTail ? 0.045 : 0.032
          this.x[i] = clamp(this.x[i] + this.vx[i], a - span, a + span)
          this.z[i] = clamp(this.z[i] + this.vz[i], Math.max(0, b - 0.022), b + 0.025)
          if (!this.z[i]) this.vz[i] = 0
        }
      }
    }
    this.prev = drive
    this.nod = pitch
    this.curve.value.forEach((p, i) => {
      const x = this.x[i] * amount,
        z = this.z[i] * amount
      p.set(x, 0.12 * (x * x + z * z), -z - 0.13 * Math.abs(x))
    })
    return this.x[6]
  }
}
