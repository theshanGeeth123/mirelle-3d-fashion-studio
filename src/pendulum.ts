import * as T from 'three'
import { clamp } from './catalog'

// Six constrained, damped links per group of locks. Positions are relative
// to a moving anchor in the chest frame. Only the resulting deflection is
// added to the combed rest shape. No state is stored on the skinned mesh.
export class FallingLocks {
  private readonly prevRoot = new T.Vector3()
  private readonly velocity = new T.Vector3()
  private readonly local = new T.Matrix3()
  private readonly drive = new T.Vector3()
  private readonly delta = new T.Vector3()
  private readonly prev = Array.from({ length: 7 }, () => new T.Vector3())
  readonly nodes = Array.from({ length: 7 }, () => new T.Vector3())
  private ready = false
  private remainder = 0

  constructor(
    readonly span: number,
    private readonly retention: number,
  ) {
    this.reset()
  }
  private reset() {
    this.remainder = 0
    this.velocity.set(0, 0, 0)
    for (let i = 0; i < 7; i++) this.prev[i].copy(this.nodes[i].set(0, -i * this.span, 0))
  }

  advance(dt: number, root: T.Vector3, inverse: T.Matrix4, reset: boolean) {
    if (!this.ready || reset || !(dt >= 0 && dt < 0.42) || root.distanceToSquared(this.prevRoot) > 2.56) {
      this.prevRoot.copy(root)
      this.reset()
      this.ready = true
      return
    }
    if (!dt) return
    const h = 1 / 120
    const { prev, nodes, delta, drive, retention, span } = this
    // Filter the measured velocity before differentiating it. The change
    // in velocity is a vector, so translations of the chest matrix cancel.
    delta
      .subVectors(root, this.prevRoot)
      .multiplyScalar(1 / dt)
      .clampLength(0, 7)
    delta.sub(this.velocity).multiplyScalar(1 - Math.exp(-dt / 0.059))
    this.velocity.add(delta)
    this.prevRoot.copy(root)
    this.local.setFromMatrix4(inverse)
    delta.multiplyScalar(1 / dt).clampLength(0, 32)
    drive.set(0, -75, 0).sub(delta).applyMatrix3(this.local)
    const drag = Math.exp(-h * (4.24 + retention * 0.064))
    this.remainder += dt
    const steps = Math.floor((this.remainder + 1e-9) / h)
    this.remainder -= steps * h
    for (let n = 0; n < steps; n++) {
      for (let i = 1; i <= 6; i++) {
        const now = nodes[i]
        delta.subVectors(now, prev[i]).multiplyScalar(drag)
        prev[i].copy(now)
        const stiffness = retention * (1.82 - 0.15 * i)
        now.add(delta).addScaledVector(drive, h * h)
        now.x -= stiffness * now.x * h * h
        now.z -= stiffness * now.z * h * h
      }
      // Pass tension back up the chain and constrain the length exactly
      // from the pinned follicle down. Stable across changing frame rates.
      for (let pass = 0; pass < 10; pass++) {
        for (let i = 6; i > 1; i--) {
          delta.subVectors(nodes[i], nodes[i - 1])
          delta.multiplyScalar(0.5 * (1 - span / Math.max(1e-8, delta.length())))
          nodes[i].sub(delta)
          nodes[i - 1].add(delta)
        }
        delta.copy(nodes[1])
        if (delta.lengthSq() < 1e-9) delta.set(0, -span, 0)
        nodes[1].copy(delta.setLength(span))
      }
      for (let i = 2; i <= 6; i++) {
        delta.subVectors(nodes[i], nodes[i - 1])
        if (delta.lengthSq() < 1e-9) delta.set(0, -span, 0)
        nodes[i].copy(nodes[i - 1]).add(delta.setLength(span))
      }
    }
  }

  apply(out: T.Vector3, i: number, front: boolean, amount: number) {
    const node = this.nodes[i]
    const u = i / 6
    const lateral = 0.254 * Math.tanh(node.x * 2.6) * u
    const away = Math.max(0, (front ? 1 : -1) * node.z)
    const lift = 0.277 * Math.tanh(away * 2.45) * u
    out.x = clamp(0.52 * out.x + amount * lateral, -0.303, 0.303)
    out.z = clamp(0.62 * out.z - amount * lift, -0.36, 0)
    out.y =
      (out.x * out.x + out.z * out.z) * 0.135 +
      Math.min(0.048, Math.max(0, node.y + i * this.span) * 0.32) * amount
  }
}
