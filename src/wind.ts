import * as T from 'three'
import { clamp, type Look } from './catalog'
import { ramp, type TailorRig } from './rig'
import { FallingLocks } from './pendulum'
import { GuideMotion } from './hairfit'
import type { Surface } from './surface'

function interpolate(q: T.Vector3[], start: number, k: number, t: number, out: T.Vector3) {
  const a = q[start + Math.max(0, k - 1)],
    b = q[start + k],
    c = q[start + k + 1],
    d = q[start + Math.min(6, k + 2)]
  const u = t * t,
    v = u * t
  out
    .copy(b)
    .multiplyScalar(1 - 2.5 * u + 1.5 * v)
    .addScaledVector(a, -0.5 * t + u - 0.5 * v)
    .addScaledVector(c, 0.5 * t + 2 * u - 1.5 * v)
    .addScaledVector(d, 0.5 * v - 0.5 * u)
  out.z = Math.min(0, out.z)
  out.y = Math.max(0, out.y)
  return out
}

// Offsets are always relative to the fitted hairstyle. Positive depth on the
// front and negative depth at the back keep the fibres on their own side.
export class HairMotion {
  readonly paths = Array.from({ length: 5 }, () => new GuideMotion())
  readonly rails = { value: this.paths.flatMap((p) => p.curve.value) }
  readonly arms = { value: Array.from({ length: 6 }, () => new T.Vector4()) }
  readonly depth: { value: T.DataTexture }
  readonly extent: { value: T.Vector4 }
  // Quasi-static fall stays active when animation is paused. Integrating
  // the fast, inertial locks is independent of this slow equilibrium.
  readonly drape = { value: new T.Vector4() }
  private readonly down = new T.Vector3()
  readonly enabled = { value: 0 }
  // pinned height, knots per scene unit, tip scale, distance from pin to free motion
  readonly fallProfile = { value: new T.Vector4(6.06, 1.14, 1, 1.06) }
  private short = false
  private readonly frontGuide = new T.Vector3()
  measure(p: T.BufferAttribute) {
    let low = Infinity
    for (let j = 0; j < p.count; j++) low = Math.min(low, p.getY(j))
    const onset = this.short ? 6.289 : 6.06
    const length = clamp(onset - low, 0.43, 7.4)
    this.fallProfile.value.set(
      onset,
      6 / length,
      this.short ? clamp(0.26 * length, 0.17, 0.46) : this.free ? clamp(0.41 * length, 0.62, 1.04) : 1.04,
      Math.min(this.short ? 0.71 : 1.13, length * 0.59),
    )
  }
  private inverse = new T.Matrix4()
  private q = new T.Vector3()
  private readonly falls: FallingLocks[]
  private readonly root = new T.Vector3()
  private readonly headFrame = new T.Matrix4()
  private readonly bend = new T.Vector3()
  private lastYaw = NaN
  private turn = 0
  private lastTime = NaN
  private free = false
  private amount = 0
  private paused = false
  constructor(
    readonly surface: Surface,
    look: Look,
  ) {
    const { w, h, front, rear, x0, y0, resolution: s } = surface
    // Bilinear eight-bit sampling works on integrated graphics. Both depth
    // channels use the same texel centres as the CPU collision grid.
    const px = new Uint8Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      px[4 * i] = Math.round(clamp(front[i] / 4) * 255)
      px[4 * i + 1] = Math.round(clamp(rear[i] / 4) * 255)
      px[4 * i + 3] = 255
    }
    const map = new T.DataTexture(px, w, h)
    map.magFilter = map.minFilter = T.LinearFilter
    map.needsUpdate = true
    this.depth = { value: map }
    this.extent = { value: new T.Vector4(s / w, s / h, (0.5 - x0 * s) / w, (0.5 - y0 * s) / h) }
    this.amount = clamp(look.shape.movement / 68, 0, 1.36)
    this.free = ['pony', 'braids'].includes(look.hair)
    this.short = ['bob', 'fringe', 'curls'].includes(look.hair)
    const length = (1 + 0.0027 * look.shape.length) * (this.short ? 0.29 : look.hair === 'pony' ? 0.54 : 1)
    this.falls = Array.from(
      { length: 5 },
      (_, i) =>
        new FallingLocks(
          (this.free ? 0.659 : i >= 3 ? 0.693 : 0.799) * length,
          (this.short ? 32 : this.free ? 12 : i >= 3 ? 22 : 18) + 1.17 * i,
        ),
    )
  }
  update(r: TailorRig, time: number, still: boolean) {
    const b = r.bones,
      sk = r.sk,
      head = b[3].quaternion,
      chest = b[1].quaternion
    const yaw = r.root.rotation.y,
      dt = time - this.lastTime
    const d = yaw - this.lastYaw
    if (still || !(dt >= 0 && dt < 0.42) || this.paused) this.turn = 0
    else this.turn += Math.atan2(Math.sin(d), Math.cos(d))
    this.lastYaw = yaw
    this.lastTime = time
    const reset = still || this.paused || this.amount <= 0
    this.paused = still
    this.headFrame.fromArray(sk.boneMatrices!, 48)
    this.inverse.fromArray(sk.boneMatrices!, 16).invert()
    const down = this.down.set(0, -1, 0).transformDirection(this.inverse)
    const slope = ramp((Math.hypot(down.z, down.x) - 0.065) / 0.260)
    const settle = ramp((down.y + 0.68) / 0.66)
    // A lying figure rests on a support. Length fans to the sides at
    // contact, where there is no vertical room left for the free ends.
    const factor = slope * (this.short ? 0.45 : this.free ? 0.93 : 1)
    this.drape.value.set(
      clamp(0.95 * down.x * factor, -0.55, 0.55),
      factor * (0.45 * Math.min(1, 1 + down.y) + 0.145 * settle),
      clamp(down.z * factor * 0.93, -0.49, 0.49) * (1 - 0.8 * settle),
      factor * settle * 0.31,
    )
    for (let j = 0; j < 6; j++) {
      const k = (j < 3 ? 4 : 10) + (j % 3)
      this.q.setFromMatrixPosition(b[k].matrixWorld).applyMatrix4(this.inverse)
      const radius = [0.46, 0.397, 0.28][j % 3] * (1 + 0.0017 * r.l.shape.arm + 0.001 * r.l.shape.build)
      this.arms.value[j].set(this.q.x, this.q.y, this.q.z, radius)
    }
    // Integrate the motion of the head, chest and translation separately.
    // Unwrapped yaw prevents a spurious kick at the end of a 360 degree clip.
    const side = b[0].position.x + head.z * 1.6 + chest.z * 1.4
    const twist = head.y * 1.78 + chest.y * 1.34 + this.turn * 0.88
    const nod = head.x * 1.5 + chest.x * 1.7 + (b[0].position.y - r.joints[0].y) * 1.11
    const drop = clamp(-chest.z * 3.9 + head.z * 1.84, -0.81, 0.81)
    for (let i = 0; i < 5; i++) {
      const front = i >= 3
      const lane = i === 0 ? 0 : i % 2 ? -1 : 1
      const drive = side * (front ? 1.46 : 1.91) + twist * (front ? -0.83 : 1.12) + lane * 0.64 * nod
      const pitch = (front ? -1 : 1) * nod + lane * 0.54 * twist
      const guide = this.paths[i]
      const amount = this.amount * (this.free ? 1.23 : front ? 0.94 : 1.04)
      guide.step(
        time,
        drive,
        still,
        pitch,
        amount,
        drop * (front ? 0.78 : 1),
        this.free,
        1 + 0.095 * lane + (front ? 0.112 : 0),
      )
      const locks = this.falls[i]
      this.root.copy(r.joints[3])
      this.root.x += lane * (front ? 0.75 : this.free ? 0.11 : 0.57)
      this.root.y += this.free ? 0.17 : -0.18
      this.root.z += front ? 0.47 : this.free ? -0.88 : -0.65
      this.root.applyMatrix4(this.headFrame)
      locks.advance(dt, this.root, this.inverse, reset)
      for (let k = 1; k <= 6; k++) locks.apply(guide.curve.value[k], k, front, amount)
    }
    this.enabled.value = factor > 0.001 || (!still && this.amount > 0) ? 1 : 0
  }
  // Same lane interpolation as the vertex shader. The shell keeps its bind
  // position over the temples and covers the rear guide ribbons.
  move(p: T.BufferAttribute, rest: Float32Array) {
    const curve = this.rails.value
    const profile = this.fallProfile.value
    if (!this.enabled.value) {
      p.array.set(rest)
      p.needsUpdate = true
      return
    }
    for (let i = 0; i < p.count; i++) {
      const j = i * 3,
        x = rest[j],
        y = rest[j + 1],
        z = rest[j + 2]
      if (y >= profile.x) continue
      const sweep = 1 + 0.041 * Math.sin(x * 3.7 + z * 2.45)
      const t = clamp((profile.x - y) * profile.y * sweep, 0, 6),
        k = Math.min(5, Math.floor(t)),
        a = t - k
      const branch = x < 0 ? 7 : 14,
        lane = ramp(Math.abs(x) / 1.03)
      const travel = (1 + 0.125 * Math.sin(x * 8.7 + z * 2.9)) * profile.z * ramp((profile.x - y) / profile.w)
      interpolate(curve, 0, k, a, this.q).lerp(interpolate(curve, branch, k, a, this.bend), lane)
      const fore = ramp((z - 0.34) / 0.34)
      if (fore > 0) {
        const front = interpolate(curve, branch + 14, k, a, this.frontGuide)
        front.x *= 0.86
        this.q.lerp(front, fore)
      }
      const hang = this.drape.value
      const fall = ramp((profile.x - y) / 1.68) * profile.z * (0.22 + (0.78 * t) / 6)
      const spread = hang.w * clamp(x * 1.48, -1, 1)
      const dx = clamp(this.q.x * travel, -0.309, 0.309) + fall * (hang.x + spread) * (1 - 0.42 * fore)
      const dy = travel * this.q.y + fall * hang.y
      // Front flyaways are displaced by the GPU. The opaque shell
      // stays close to the cheek and never grows through the jaw.
      const dz = travel * this.q.z * (1 - fore)
      const X = x + dx,
        Y = y + dy
      let Z = z + dz + Math.min(0, hang.z) * fall * (1 - fore)
      if (z < 0.15 && y < 5.46) {
        const boundary = -this.surface.at(X, Y, this.surface.rear) - 0.022
        Z += Math.min(0, boundary - Z) * ramp((5.46 - y) / 0.82) * ramp((0.15 - z) / 0.48)
      }
      p.setXYZ(i, X, Y, Math.min(z, Z))
    }
    p.needsUpdate = true
  }
  dispose() {
    this.depth.value.dispose()
  }
}
