import type { LapSurface } from './lap'
import * as T from 'three'
import { ClothNormals } from './clothNormals'
import type { TailorRig } from './rig'
import type { Setting } from './setting'
import { clamp, type Surface } from './catalog'

const smooth = (a: number) => {
  const u = clamp(a)
  return u * u * (3 - 2 * u)
}
// A standing skirt can share one hip bone. In a seated view its cross-sections
// must turn over both thighs and down the shins. Rebuild only the affected rows,
// using the actual knee and ankle transforms, keeping the original UVs and hem.
export function flexibility(cut: Surface) {
  const gain =
    cut.fabric === 'Satin'
      ? 1.04
      : cut.fabric === 'Velvet'
        ? 0.82
        : cut.fabric === 'Denim' || cut.fabric === 'Wool'
          ? 0.52
          : 0.76
  return gain * clamp(1 - (cut.weight || 0) * 0.0026, 0.7, 1.3)
}
export class SeatedCloth {
  private restored = true
  private readonly indexes
  private readonly weights
  private readonly normals: ClothNormals
  private rows: number[] = []
  private fall: number
  private softness: number
  private pleated: boolean
  constructor(
    private g: T.BufferGeometry,
    private base: Float32Array,
    cut: Surface,
  ) {
    const a = g.attributes
    this.fall = 0
    for (let i = 1; i < base.length; i += 3) this.fall = Math.max(this.fall, -base[i])
    this.softness = flexibility(cut)
    this.pleated = !!g.getAttribute('cutPosition') && !g.hasAttribute('color')
    this.indexes = a.skinIndex.array.slice()
    this.weights = a.skinWeight.array.slice()
    this.normals = new ClothNormals(g, base)
    for (let i = 0; i < base.length; i += 3) if (base[i + 1] < 1.41) this.rows.push(i / 3)
  }
  restore() {
    if (this.restored) return
    const a = this.g.attributes
    for (const i of this.rows) {
      a.position.setXYZ(i, this.base[3 * i], this.base[3 * i + 1], this.base[3 * i + 2])
    }
    this.normals.restore()
    a.skinIndex.array.set(this.indexes)
    a.skinWeight.array.set(this.weights)
    for (const attr of [a.skinIndex, a.skinWeight, a.normal, a.position]) attr.needsUpdate = true
    this.restored = true
  }
  fit(r: TailorRig, c: Setting, lap?: LapSurface) {
    const g = this.g,
      a = g.attributes,
      p = a.position
    const inv = r.root.matrixWorld.clone().invert()
    const matrices = r.bones.map((b, i) =>
      new T.Matrix4().fromArray(r.sk.boneMatrices!, 16 * i).premultiply(inv),
    )
    const pivot = matrices[0].clone().invert()
    const world = (k: number) => r.bones[k].getWorldPosition(new T.Vector3()).applyMatrix4(inv)
    const L = [world(7), world(8), world(9)],
      R = [world(13), world(14), world(15)]
    const org = new T.Vector3(),
      actual = new T.Vector3(),
      v = new T.Vector3()
    const floor = c.seat - r.root.position.y / r.scale + 0.022
    const legLength = r.joints[7].distanceTo(r.joints[8])
    const corr = clamp((r.l.shape.hips + r.l.shape.build) * 0.0009, -0.16, 0.2)
    const leftH = r.joints[8].distanceTo(r.joints[9])
    const mid = (b: number, k: number, w: number) => R[b].getComponent(k) * (1 - w) + L[b].getComponent(k) * w
    for (const i of this.rows) {
      const j = i * 3,
        x = this.base[j],
        y = this.base[j + 1],
        z = this.base[j + 2],
        m = 4 * i
      if (y > 1.37) continue
      const f = clamp((z - 0.26) / 1.21, -1, 1)
      // On the front of a full skirt keep the cloth ahead of the
      // raised shin. On its back give the hanging calf more clearance.
      const split = c.edge ? clamp((L[2].z - R[2].z) / 2.3, -1, 1) : 0
      const w =
        0.5 + 0.5 * Math.tanh((x + split * f * 0.52 * smooth((-y - 3.5) / 1.94)) * (c.edge ? 1.28 : 0.93))
      // Follow the hip-to-knee and knee-to-ankle distances instead of
      // flattening every lower ring at the height of the hip pivot.
      const length = -y + 0.61 + 0.135 * Math.max(0, f)
      const legDrop = c.edge ? smooth((length - legLength + 0.97) / 1.65) : 0
      const along = (-y + r.joints[7].y) / (r.joints[7].y - r.joints[9].y)
      const distance = Math.max(-0.6, length + (along * (legLength + leftH) - length) * legDrop * 0.91)
      const ky = mid(1, 1, w) - mid(0, 1, w),
        kz = mid(1, 2, w) - mid(0, 2, w)
      const sy = mid(2, 1, w) - mid(1, 1, w),
        sz = mid(2, 2, w) - mid(1, 2, w)
      const thighAngle = Math.atan2(ky, kz),
        calfAngle = Math.atan2(sy, sz)
      const h = smooth((distance - legLength + 1.045) / 2.08)
      const a1 = distance / legLength,
        a2 = (distance - legLength) / leftH
      const angle = thighAngle + (calfAngle - thighAngle) * h
      let u = mid(0, 1, w) + ky * a1 * (1 - h) + (ky + sy * a2) * h
      let vZ = mid(0, 2, w) + kz * a1 * (1 - h) + (kz + sz * a2) * h
      let width = x * (0.979 - 0.103 * smooth((distance - 0.58) / 2.8))
      width +=
        smooth(distance / 3.13) * (0.5 * (R[1].x + L[1].x) + h * 0.5 * (L[2].x + R[2].x - L[1].x - R[1].x))
      // A wide, flared hem falls around both calves. Bound the
      // cross-section at the crease so the inside of the fold never flips.
      const round = smooth((distance - 1.45) / 1.93)
      const depth = (z - 0.29) * 0.745 + f * (0.176 + corr) + 0.108
      const radius = (depth > 0 ? 1.075 : 0.81) + 0.37 * smooth((distance - legLength) / 2.62)
      const trimmed = radius * Math.tanh((depth * 1.15) / radius)
      const spread = c.edge ? smooth(Math.abs(L[2].z - R[2].z) / 2.9) * h : 0
      let thickness =
        (depth + (trimmed - depth) * round * 0.9) * (1 - 0.065 * h) + 0.215 * spread * Math.max(0, f)
      // Hip tension, two knee supports and the unsupported span between
      // them. A skirt hangs from the sides of the legs, unlike trousers.
      const side = Math.abs(x),
        cloth = this.softness
      const front = smooth((f + 0.08) / 0.72)
      const release = smooth((distance - 0.12) / 1.13)
      const across = side / (1.86 + corr)
      const below = smooth((distance - legLength + 0.12) / 1.67)
      const midway = Math.exp(-((x / 0.48) ** 2))
      const seat = smooth((distance - 0.18) / 1.18) * (1 - h)
      const outer = smooth((across - 0.49) / 0.51)
      const knee = Math.exp(-(((distance - legLength) / 0.79) ** 2))
      const bend = smooth(Math.abs(thighAngle - calfAngle) / 1.39)
      const crease = distance + 0.33 * Math.sqrt(x * x + 0.021) + 0.116 * x + 0.126 * Math.sin(2.7 * x)
      const wisp = Math.cos(8.22 * crease + 0.32 * Math.sin(4.1 * crease))
      const pinch = Math.exp(-(((distance - 0.76) / 0.725) ** 2))
      const seam = Math.atan2(x, z - 0.29)
      const fan = Math.sin(8 * seam + 0.94 * Math.sin(3 * seam) + 0.58 * distance)
      const arc = Math.sin(13 * seam + 0.61 * distance + 0.3 * Math.sin(4 * seam))
      const ease = front * release * cloth
      const centre = (L[1].x + R[1].x) * 0.5
      const legs = clamp(Math.abs(L[1].x - R[1].x) * 0.68, 0.69, 1.47)
      const support =
        Math.exp(-(((x - 0.13 * centre - legs * 0.82) / 0.51) ** 2)) +
        Math.exp(-(((x - 0.13 * centre + legs * 0.82) / 0.51) ** 2))
      if (!c.flat) {
        // Surface sag and recovering diagonal wrinkles are in the local
        // thigh normal. They turn with the rig under orbit and mirror.
        thickness +=
          ease *
          ((0.065 * support - 0.166 * midway) * (1 - 0.26 * below) +
            0.052 * knee * support +
            (0.058 * pinch + 0.024 * seat) * wisp +
            0.023 * seat * Math.sin(4.63 * crease + 0.71 * x) +
            0.026 * outer * fan * (1 - 0.47 * below))
        if (c.edge) width *= 1 - round * (0.129 + 0.048 * bend * (1 - below))
        const regain = below * (0.35 + 0.65 * bend)
        thickness += cloth * regain * ((0.073 * fan + 0.029 * arc) * (this.pleated ? 0.51 : 1) + 0.018)
        width += (0.036 * fan + 0.023 * arc) * regain * cloth * Math.tanh(x * 3.3)
        const pull = Math.sin(6 * seam + 0.63 * distance)
        width += cloth * regain * 0.061 * pull
        thickness += cloth * knee * front * 0.028 * Math.sin(distance * 8 + 1.8 * x) * outer
        // The outer edge falls with gravity. Never pin a free corner to
        // the tabletop once it has passed the contact edge.
        u -= outer * cloth * release * (0.206 * seat + 0.11 * knee + 0.152 * below) * (1 - 0.5 * front)
        const hem = smooth((-this.fall - y + 1.53) / 1.53)
        const ripple = 0.081 * Math.sin(5 * seam + 0.33) + 0.044 * Math.sin(8 * seam - 0.77) + 0.029 * arc
        u += hem * cloth * ripple * (0.34 + 0.66 * below)
        if (c.edge) {
          // Stiff materials keep more of the shin angle. Satin relaxes
          // nearer the vertical once it has cleared the front knee.
          vZ -= regain * front * clamp(sz * 0.125, -0.09, 0.13) * cloth * (1 - 0.89 * spread)
        }
      } else thickness += ease * (0.073 * fan + 0.027 * arc) * smooth(distance / 3.8)

      if (!c.flat) {
        // A short unsupported lip should settle against the upper leg.
        // Only take up the free space at the front, leaving the back panel
        // and long folds that hang past the knee intact.
        const short = 1 - smooth((this.fall - legLength + 0.59) / 1.02)
        const loose = short * smooth((this.fall * -0.75 - y + 0.37) / 0.89) * front
        const outside = smooth((side - 0.84) / 0.82)
        const clearance = 0.74 + corr * 0.72 + 0.13 * support - 0.11 * outside
        thickness -= loose * Math.max(0, thickness - clearance) * 0.87
        u -= loose * (0.103 + 0.06 * outer) * smooth((thighAngle + 0.08) / 0.59)
        vZ += loose * (0.074 + 0.09 * smooth(thighAngle / 0.6))
      }
      u += Math.cos(angle) * thickness
      vZ -= Math.sin(angle) * thickness
      const fall = smooth((-f + 0.05) / 0.95)
      if (!c.flat) {
        const tuck = smooth((1.37 - y) / (1.23 + 0.96 * fall))
        const belly = (1 - fall) * Math.max(f, 0)
        // Ease the upper front panel across the hip crease and away from the abdomen.
        const lip = mid(0, 1, w) + 0.979 * belly * (1 - smooth((distance - 1.28) / 2.1)) - 0.05
        u += Math.max(0, lip - u) * (1 - smooth((distance - 1.31) / 1.94)) * smooth((f + 0.14) / 0.45)
        vZ += belly * (0.374 + 0.42 * Math.sin(thighAngle)) * (1 - smooth(distance / 2.08))
        const fold = front * cloth * Math.exp(-(((y - 0.35) / 0.62) ** 2))
        vZ +=
          fold *
          (0.038 * Math.sin(12.1 * y + 2.25 * x + 0.94 * Math.sin(3 * x)) +
            0.016 * Math.sin(22.4 * y - 3 * x))
        actual.set(0, 0, 0)
        org.set(x, y, z)
        for (let n = m; n < m + 4; n++)
          if (this.weights[n])
            actual.addScaledVector(v.copy(org).applyMatrix4(matrices[this.indexes[n]]), this.weights[n])
        if (c.edge) {
          // Only vertices over the tabletop are supported. Guide the
          // inside of the fabric around its rounded edge before it drops.
          const clear = 2.824
          const roll = smooth((distance - legLength + 0.8) / 1.04)
          // Ease the rear cloth around the outer calf before the table.
          const under = fall * smooth((distance - legLength + 0.19) / 1.19)
          vZ -= 0.18 * under
          vZ += (Math.max(vZ, clear + 0.05 * fall) - vZ) * roll
          const support = 1 - smooth((vZ - 2.64) / 0.24)
          u += support * Math.max(0, floor - u)
        }
        v.set(width, c.edge ? u : Math.max(floor, u), vZ)
        actual.lerp(v, tuck)
      } else {
        const bend = smooth((0.28 - y) / 1.73)
        actual
          .set(x, y, z)
          .applyMatrix4(matrices[0])
          .lerp(v.set(width, u, vZ), bend)
      }
      if (!c.edge || actual.z < 2.77) {
        // Support the rear of the fitted skirt on the seat instead of
        // suspending it a little above the tabletop at the hip.
        const pad = c.flat ? 0 : fall * smooth((1.01 - y) / 0.91) * smooth((y + 2.7) / 1.4)
        const drop = smooth((floor + 1.37 - actual.y) / 0.97) * pad
        actual.y = Math.max(floor, actual.y - 0.49 * drop)
      }
      if (lap && front > 0 && distance > 1.08 && distance < legLength + 0.75) {
        const gain = smooth((distance - 1.08) / 1.04) * (1 - smooth((distance - legLength + 0.24) / 0.99))
        lap.project(actual, front * gain)
      }
      actual.applyMatrix4(pivot)
      p.setXYZ(i, actual.x, actual.y, actual.z)
      a.skinIndex.setXYZW(i, 0, 0, 0, 0)
      a.skinWeight.setXYZW(i, 1, 0, 0, 0)
    }
    a.skinIndex.needsUpdate = a.skinWeight.needsUpdate = p.needsUpdate = true
    this.normals.update()
    this.restored = false
  }
}
