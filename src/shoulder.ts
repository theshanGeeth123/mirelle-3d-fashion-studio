import * as T from 'three'
import { clamp } from './catalog'
import { ramp } from './rig'
import { Surface } from './surface'

// Close the gap left by different arm and bodice skinning weights. Work in
// the current chest frame, so a rotated model sees exactly the same contact.
// Only include proximal arm triangles. A hand crossing the chest must not
// pull a blouse along with it.
type Patch = {
  g: T.BufferGeometry
  ids: Uint32Array
  rest: Float32Array
  fade: Float32Array
}
export class ShoulderContact {
  private depth = new Surface(-2.25, 2.43, 4.5, 2.69, 48, -8)
  private transforms: T.Matrix4[]
  private inverse = new T.Matrix4()
  private index: Uint32Array
  private vertices: Uint32Array
  private surface: Float32Array
  private patches: Patch[] = []
  private point = new T.Vector3()
  constructor(private skin: T.SkinnedMesh) {
    const g = skin.geometry,
      p = g.attributes.position,
      ix = g.index!.array
    this.transforms = skin.skeleton.bones.map(() => new T.Matrix4())
    const eligible = new Uint8Array(p.count),
      list: number[] = [],
      elements: number[] = []
    const lookup = new Int32Array(p.count).fill(-1)
    for (let j = 0; j < p.count; j++) {
      const x = Math.abs(p.getX(j)),
        y = p.getY(j)
      if (x < 0.19 || x > 2.38 || y < 2.29 || y > 5.28) continue
      const ids = g.attributes.skinIndex.array,
        w = g.attributes.skinWeight.array
      let arm = 0
      for (let k = 4 * j; k < 4 * j + 4; k++) if (ids[k] === 4 || ids[k] === 10) arm += w[k]
      if (arm < 0.91 || (y > 3.12 && x < 2.18)) eligible[j] = 1
    }
    for (let j = 0; j < ix.length; j += 3) {
      if (!eligible[ix[j]] || !eligible[ix[j + 1]] || !eligible[ix[j + 2]]) continue
      for (let k = j; k < j + 3; k++) {
        const i = ix[k]
        if (lookup[i] < 0) {
          lookup[i] = list.length
          list.push(i)
        }
        elements.push(lookup[i])
      }
    }
    this.vertices = Uint32Array.from(list)
    this.surface = new Float32Array(list.length * 3)
    this.index = Uint32Array.from(elements)
  }
  add(g: T.BufferGeometry) {
    const p = g.attributes.position,
      ids: number[] = [],
      rest: number[] = [],
      fade: number[] = []
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        a = Math.abs(x)
      const weight =
        ramp((a - 0.44) / 0.49) *
        ramp((2.06 - a) / 0.32) *
        ramp((y - 2.64) / 0.65) *
        ramp((4.82 - y) / 0.44) *
        ramp((Math.abs(z - 0.23) - 0.094) / 0.229)
      if (weight <= 0) continue
      ids.push(i)
      rest.push(x, y, z)
      fade.push(weight)
    }
    if (ids.length)
      this.patches.push({
        g,
        ids: Uint32Array.from(ids),
        rest: Float32Array.from(rest),
        fade: Float32Array.from(fade),
      })
  }
  private pose(g: T.BufferGeometry, i: number, x: number, y: number, z: number) {
    const index = g.attributes.skinIndex.array,
      w = g.attributes.skinWeight.array
    let u = 0,
      v = 0,
      d = 0
    for (let k = i * 4; k < i * 4 + 4; k++) {
      if (w[k] <= 0) continue
      const m = this.transforms[index[k]].elements
      u += w[k] * (m[0] * x + m[4] * y + m[8] * z + m[12])
      v += w[k] * (m[1] * x + m[5] * y + m[9] * z + m[13])
      d += w[k] * (m[2] * x + m[6] * y + m[10] * z + m[14])
    }
    return this.point.set(u, v, d)
  }
  update() {
    const { depth, vertices, surface, transforms } = this,
      skin = this.skin.geometry
    const b = this.skin.skeleton.boneMatrices!,
      pos = skin.attributes.position
    this.inverse.fromArray(b, 16).invert()
    for (let k = 0; k < transforms.length; k++) transforms[k].fromArray(b, k * 16).premultiply(this.inverse)
    depth.front.fill(-8)
    depth.rear.fill(-8)
    for (let k = 0; k < vertices.length; k++) {
      const i = vertices[k]
      this.pose(skin, i, pos.getX(i), pos.getY(i), pos.getZ(i)).toArray(surface, 3 * k)
    }
    depth.stamp(surface, this.index)
    for (const { g, ids, rest, fade } of this.patches) {
      const p = g.attributes.position
      const bi = g.attributes.skinIndex.array,
        bw = g.attributes.skinWeight.array
      let changed = false
      for (let k = 0; k < ids.length; k++) {
        const i = ids[k],
          x = rest[3 * k],
          y = rest[3 * k + 1],
          z = rest[3 * k + 2],
          sign = z > 0.23 ? 1 : -1
        const t = this.pose(g, i, x, y, z)
        const dist = sign * t.z - depth.at(t.x, t.y, sign > 0 ? depth.front : depth.rear)
        const gap = 0.065 - dist
        let Z = z
        if (gap > 0 && gap < 0.425) {
          // Invert the depth component of the blended skin transform.
          // The edge fades out over the sleeve rather than moving the arm.
          let slope = 0
          for (let j = i * 4; j < i * 4 + 4; j++) slope += bw[j] * transforms[bi[j]].elements[10]
          Z += sign * fade[k] * (1 - ramp((gap - 0.235) / 0.19)) * clamp(gap / Math.max(0.58, slope), 0, 0.2)
        }
        const next = Math.fround(Z)
        if (next !== p.getZ(i)) {
          p.setZ(i, next)
          changed = true
        }
      }
      if (changed) p.needsUpdate = true
    }
  }
}
