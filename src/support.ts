import * as T from 'three'
import type { TailorRig } from './rig'
import type { Setting } from './setting'
import type { Stage } from './catalog'

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const up = v(0, 1, 0)
const quat = () => new T.Quaternion()
const clamp = T.MathUtils.clamp
// The characters share bind topology. Express the dorsal normal and the
// middle finger axis in that space before aiming the hand in set space.
function frame(y: T.Vector3, z: T.Vector3) {
  y.normalize()
  const x = v().crossVectors(y, z).normalize()
  return quat().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, v().crossVectors(x, y)))
}
function palm(side: number, azimuth: number) {
  const bind = frame(v(side * 0.813, 0.49, 0.326), v(0.142 * side, -0.93, 1.054))
  return frame(up.clone(), v(Math.sin(azimuth), 0, Math.cos(azimuth))).multiply(bind.invert())
}
// Preselect the actual extremal points of each fitted hand and shoe.
// Taking a support function of this small point set is cheap per frame.
function envelope(mesh: T.SkinnedMesh, id: number, j: T.Vector3, bone: T.Bone, shoe: string) {
  const { position: p, skinWeight: w, skinIndex: k } = mesh.geometry.attributes
  const candidates: T.Vector3[] = []
  for (let i = 0; i < p.count; i++) {
    for (let z = 0; z < 4; z++)
      if (k.array[i * 4 + z] === id && w.array[i * 4 + z] > 0.53) {
        candidates.push(v().fromBufferAttribute(p, i).sub(j))
        break
      }
  }
  // Heels and sandal soles are rigid meshes attached to the foot.
  // Measure them as well as the skinned uppers, including shoe-size edits.
  if (id === 9 || id === 15)
    for (const child of bone.children) {
      if (!(child instanceof T.Mesh) || child.userData.owner !== shoe) continue
      child.updateMatrix()
      const attr = child.geometry.attributes.position
      for (let i = 0; i < attr.count; i++)
        candidates.push(v().fromBufferAttribute(attr, i).applyMatrix4(child.matrix))
    }
  const side = id <= 9 ? 1 : -1
  const extrema = new Set<T.Vector3>()
  for (let a = 0; a <= 23; a++) {
    const angle = 0.08 - a * 0.079
    for (const roll of [-0.08, 0, 0.08]) {
      const n =
        id === 6 || id === 12
          ? v(0.813 * side, 0.49, 0.326).normalize()
          : up.clone().applyQuaternion(
              quat()
                .setFromEuler(new T.Euler(angle, 0, roll, 'YXZ'))
                .invert(),
            )
      let min = Infinity,
        vertex: T.Vector3 | undefined
      for (const point of candidates) {
        const score = point.dot(n)
        if (score < min) {
          min = score
          vertex = point
        }
      }
      if (vertex) extrema.add(vertex)
    }
    if (id === 6 || id === 12) break
  }
  return (q: T.Quaternion) => {
    const normal = up.clone().applyQuaternion(q.clone().invert())
    let depth = 0
    for (const p of extrema) depth = Math.max(depth, -p.dot(normal))
    return depth
  }
}

export class LimbSupport {
  private depths = new Map<number, ReturnType<typeof envelope>>()
  constructor(
    private rig: TailorRig,
    meshes: Map<string, T.SkinnedMesh>,
  ) {
    const body = meshes.get('form')!
    for (const id of [6, 12, 9, 15]) {
      const mesh = (id === 6 || id === 12 ? body : meshes.get(rig.l.wear.shoes)) || body
      this.depths.set(id, envelope(mesh, id, rig.joints[id], rig.bones[id], rig.l.wear.shoes))
    }
  }
  fit(s: Stage, c: Setting, lift: number) {
    const r = this.rig,
      b = r.bones,
      j = r.joints
    const plane = c.seat - lift + (c.table ? 0.009 : 0.023)
    const world = r.root.getWorldQuaternion(quat())
    const local = r.root.matrixWorld.clone().invert()
    const at = (i: number) => b[i].getWorldPosition(v()).applyMatrix4(local)
    const rotate = (i: number, q: T.Quaternion) => {
      b[i].quaternion.copy(b[i].parent!.getWorldQuaternion(quat()).invert().multiply(world).multiply(q))
      b[i].updateMatrixWorld(true)
    }
    const aim = (i: number, d: T.Vector3, twist = 0) => {
      const q = quat().setFromUnitVectors(j[i + 1].clone().sub(j[i]).normalize(), d.normalize())
      if (twist) q.premultiply(quat().setFromAxisAngle(d, twist))
      rotate(i, q)
    }
    for (const side of [1, -1]) {
      const flip = s.mirror ? -side : side
      const arm = side > 0 ? 4 : 10,
        leg = arm + 3,
        hand = arm + 2,
        foot = leg + 2
      if (!c.edge) {
        const knee = at(leg + 1),
          ankle = at(foot)
        const x = side * clamp(side * ankle.x, 0.57, 0.985) - knee.x
        const h2 = Math.max(0.01, j[leg + 1].distanceToSquared(j[foot]) - x * x)
        const h = Math.sqrt(h2)
        // Ease the ankle continuously as a knee rises or the body is resized.
        const lifted = T.MathUtils.smoothstep(knee.y - plane, 1.68, 2.29)
        const angle = T.MathUtils.lerp(
          (r.heel ? -1.47 : -1.29) + flip * 0.056,
          r.heel ? -0.72 : -0.59,
          lifted,
        )
        const shoe = quat().setFromEuler(
          new T.Euler(angle, side * (0.158 - 0.048 * lifted), side * 0.024, 'YXZ'),
        )
        const dy = clamp(plane + this.depths.get(foot)!(shoe) - knee.y, -0.999 * h, h * 0.96)
        aim(leg + 1, v(x, dy, Math.sqrt(Math.max(0, h2 - dy * dy))))
        rotate(foot, shoe)
      }
      const lap = (c.id === 7 && flip < 0) || (c.id === 1 && flip > 0) || (c.id === 0 && flip < 0)
      const raised = c.id === 11 || (c.id === 9 && flip < 0)
      const forward = c.flat ? (raised ? Math.PI - 0.27 : 0.12) : c.edge ? 0.53 : 0.59
      const q = palm(side, side * (lap ? -1.08 : forward))
      const y = plane + this.depths.get(hand)!(q)
      const shoulder = at(arm)
      const A = j[arm].distanceTo(j[arm + 1]),
        B = j[arm + 1].distanceTo(j[hand])
      const target = v(0, y, 0)
      if (lap) {
        // The free arm rests across the near thigh. Support its palm on
        // the fabric, with the fingers pointing inwards along the lap.
        const hip = at(leg),
          knee = at(leg + 1)
        const skirt = !!r.l.wear.dress || ['skirt', 'tier', 'sarong'].includes(r.l.wear.bottom)
        target.set(
          hip.x * 0.45 + knee.x * 0.55 + side * 0.49,
          hip.y * 0.45 +
            knee.y * 0.55 +
            (skirt ? 1.36 : 1.19) +
            clamp((r.l.shape.thigh + r.l.shape.build) * 0.00115, -0.12, 0.18),
          hip.z * 0.52 + knee.z * 0.48,
        )
        q.premultiply(quat().setFromAxisAngle(v(1, 0, 0), 0.105))
      } else if (c.flat) {
        target.x = side * (raised ? 2.49 : c.id === 8 ? 2.85 : 2.38)
        const span = Math.sqrt(
          Math.max(0.01, (A + B - 0.05) ** 2 - (target.x - shoulder.x) ** 2 - (y - shoulder.y) ** 2),
        )
        target.z = shoulder.z + (raised ? -Math.min(3.69, span) : Math.min(3.97, span))
      } else {
        const spread = clamp(
          2.04 +
            0.003 * s.armSpace +
            0.0014 * r.l.shape.hips +
            0.001 * r.l.shape.arm +
            (r.l.wear.layer ? 0.14 : 0),
          1.87,
          2.6,
        )
        target.x = side * spread
        const room = Math.max(0.1, (A + B - 0.065) ** 2 - (target.x - shoulder.x) ** 2)
        const shift = Math.max(0, shoulder.y - y - Math.sqrt(Math.max(0.1, room - 0.16)))
        if (shift > 0) {
          // Lower the clavicle instead of translating the hand out of its socket.
          shoulder.y -= shift
          b[arm].position.copy(b[arm].parent!.worldToLocal(r.root.localToWorld(shoulder.clone())))
          b[arm].updateMatrixWorld(true)
        }
        const travel = Math.sqrt(Math.max(0.04, room - (shoulder.y - y) ** 2))
        target.z = shoulder.z - Math.min(travel, c.edge ? 0.39 : 0.76)
      }
      const axis = target.sub(shoulder)
      const d = clamp(axis.length(), Math.abs(A - B) + 0.001, A + B - 0.001)
      const along = (d * d + A * A - B * B) / (2 * d)
      axis.normalize()
      const normal = (lap ? v(side * 0.6, -0.53, -1) : c.flat ? v(side, 0, 0) : v(side * 0.12, 0, -1))
        .projectOnPlane(axis)
        .normalize()
      const elbow = axis
        .clone()
        .multiplyScalar(along)
        .addScaledVector(normal, Math.sqrt(Math.max(0, A * A - along * along)))
      aim(arm, elbow.clone(), -0.24 * side)
      const lower = axis.multiplyScalar(d).sub(elbow)
      aim(arm + 1, lower.clone(), -0.39 * side)
      // Match the wrist's roll around the forearm axis. The twist is spread
      // along the forearm rather than pinching the hand at its first skin ring.
      const rot = world
        .clone()
        .invert()
        .multiply(b[arm + 1].getWorldQuaternion(quat()))
      const delta = q.clone().multiply(rot.clone().invert())
      const n = lower.normalize()
      const proj = delta.x * n.x + delta.y * n.y + delta.z * n.z
      const roll = 2 * Math.atan2(proj * Math.sign(delta.w || 1), Math.abs(delta.w))
      rotate(arm + 1, rot.premultiply(quat().setFromAxisAngle(n, clamp(roll * 0.74, -1.38, 1.38))))
      rotate(hand, q)
    }
  }
}
