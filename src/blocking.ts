import { resting, type BodySample } from './living'
import * as T from 'three'
import { type Stage, type Look, foundation } from './catalog'
import { type Setting } from './setting'
import type { TailorRig } from './rig'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const tilt = (x: number, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
const { sin, cos, atan2 } = Math
export const longDrape = (l: Look) =>
  l.wear.dress ? !foundation(l.wear.dress) : ['skirt', 'tier', 'sarong'].includes(l.wear.bottom)
// Reset every local transform so a scrub or an import always gives the same anatomical pose.
export function block(
  r: TailorRig,
  s: Stage,
  c: Setting,
  t: number,
  still: boolean,
  live: BodySample = resting,
) {
  const b = r.bones,
    j = r.joints
  const { flat, edge, high, id, seat } = c,
    d = s.mirror ? -1 : 1
  const drape = longDrape(r.l)
  const breath = still ? 0 : sin(1.55 * t) * 0.0095
  const yaw = d * c.yaw
  const hip = flat ? -1.55 : edge ? -0.37 : high ? -0.68 : -0.52
  const back =
    [
      -0.085, -0.17, -0.21, -0.242, -0.36, -0.6, -0.385, -0.062, -1.555, -1.475, -1.49, -1.55, -0.18, -0.29,
      -0.635, -0.39,
    ][id] +
    breath +
    live.bow * 0.69
  const turn = [
    -0.08, 0.19, -0.05, 0.24, -0.09, 0.33, 0.024, 0.06, 0, 0.075, 0.09, 0.02, 0.15, -0.17, 0.24, 0.03,
  ][id]
  const z = flat ? 0 : edge ? 0.14 : -2.35
  // The skin falls below the hip pivot. Account for the shape preset before
  // refining the support height with the fitted contact samples.
  const bottom =
    (flat ? 1.18 : 1.241) + r.l.shape.build * 0.0011 + r.l.shape.gluteSize * 0.00143 + r.l.shape.seat * 0.001
  const pivot = j[7].clone().lerp(j[13], 0.5)
  const facing = d * turn + s.twist * 0.00235 + live.turn * 0.61
  r.root.scale.setScalar(r.scale)
  r.root.position.set(0, 0, 0)
  r.root.quaternion.identity()
  for (let i = 0; i < b.length; i++) {
    b[i].position.copy(j[i]).sub(j[r.geo.parents[i]] || v())
    b[i].quaternion.identity()
  }
  b[0].quaternion.copy(tilt(hip))
  b[0].position
    .copy(j[0])
    .sub(pivot)
    .applyQuaternion(b[0].quaternion)
    .add(v(0.002 * s.shift, seat + bottom, z))
  b[1].quaternion.copy(tilt(-hip)).multiply(tilt(back, facing, flat ? 0 : -0.017 * d + live.tilt * 0.76))
  b[2].quaternion.copy(tilt(flat ? 0.06 : 0.018, -facing * 0.27))
  const head = flat ? [0, 0, 0, 0, 0, 0, 0, 0, -0.43, 0.17, -0.74, -0.19][id] : -c.yaw * 0.7
  b[3].quaternion.copy(
    tilt(
      (flat ? 0.115 : -0.56 * back + 0.058) - s.chinLift * 0.0026 + breath,
      d * head + s.headTurn * 0.0053 - facing * 0.57,
      s.headLean * 0.0028 +
        d *
          [
            0.05, -0.125, 0.024, -0.08, 0.06, -0.06, 0.085, 0.16, 0, 0, 0.04, 0.03, -0.095, 0.11, -0.07,
            -0.024,
          ][id],
    ),
  )
  r.root.updateMatrixWorld(true)
  const at = (i: number) => b[i].getWorldPosition(v()).multiplyScalar(1 / r.scale)
  const set = (i: number, q: T.Quaternion) => {
    b[i].quaternion.copy(b[i].parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q))
    b[i].updateMatrixWorld(true)
  }
  const point = (i: number, dir: T.Vector3, roll = 0) => {
    const q = new T.Quaternion().setFromUnitVectors(j[i + 1].clone().sub(j[i]).normalize(), dir.normalize())
    if (roll) q.premultiply(new T.Quaternion().setFromAxisAngle(dir, roll))
    set(i, q)
  }
  for (const side of [1, -1]) {
    const mirror = d * side
    const arm = side === 1 ? 4 : 10,
      leg = arm + 3
    const cross = id === 1
    const a = at(leg),
      L = j[leg].distanceTo(j[leg + 1]),
      H = j[leg + 1].distanceTo(j[leg + 2])
    const lifted = id === 4 || id === 13 || ((id === 6 || id === 10 || id === 15 || id === 9) && mirror < 0)
    let grade = edge
      ? -0.044
      : lifted
        ? id === 9
          ? 0.53
          : id === 15
            ? 0.602
            : id === 10
              ? 0.91
              : 0.954
        : 0.008
    if (!edge && !lifted && [5, 8, 11, 14].includes(id)) grade = mirror < 0 ? 0.08 : 0.03
    // A shared hem needs a shallower, more symmetrical thigh bend.
    if (drape && !edge && (high || id === 10 || id === 9 || id === 15)) grade = lifted ? 0.716 : 0.455
    const kneeX = (0.712 + Math.min(0.136, r.l.shape.hips * 0.001) + s.stance * 0.0016) * side
    const thighX = kneeX - a.x + (edge ? 0.17 : 0) * d
    const distance = Math.sqrt(Math.max(1, L * L - thighX * thighX))
    point(leg, v(thighX, distance * sin(grade), distance * cos(grade)))
    const knee = at(leg + 1)
    const other = mirror < 0
    const pendulum = live.foot * (side === live.side ? 1 : -0.63)
    const out = s.stance * 0.00205
    let ankleX = side * (0.742 + out)
    if (id === 3 || id === 12) ankleX = side * (0.79 + out)
    if (cross) ankleX = side * Math.max(0.449, 0.493 + out * 0.26)
    const pitch = lifted ? -0.05 : 0.082
    let foot = 0
    if (edge) {
      const swing =
        (cross ? 0.38 : 1) * pendulum +
        (id === 2 && other
          ? 0.99
          : id === 0 && other
            ? 0.34
            : id === 7 && other
              ? 0.14
              : cross
                ? other
                  ? 0.01
                  : -0.25
                : other
                  ? -0.145
                  : 0.095)
      point(leg + 1, v(ankleX - knee.x + (id === 7 ? -0.69 : 0.475) * d, -H * cos(swing), H * sin(swing)))
      foot = 0.13 - swing * 0.86
    } else {
      const offset = flat ? 0.188 : high ? 0.494 : 0.364
      const sole = offset + (lifted ? (r.heel ? 0.88 : 0.46) : r.l.wear.shoes === 'boot' ? 0.724 : 0.478)
      const dy = Math.max(-H * 0.993, Math.min(H * 0.68, seat + sole - knee.y))
      const x = ankleX - knee.x
      const dz = Math.sqrt(Math.max(0.012, H * H - dy * dy - x * x))
      point(leg + 1, v(x, dy, dz))
      foot = lifted ? Math.min(0, -atan2(dy, dz) - Math.PI / 2 + 0.052) : -1.29 + pitch + 0.12 * mirror
    }
    set(leg + 2, tilt(foot + pendulum * 0.41, side * 0.065, side * (edge ? 0.022 : 0.072)))
    // The body establishes its seat height first. The contact pass
    // then solves the arms, including the free hand, in a single frame.
  }
  r.root.rotation.y = yaw
  r.root.updateMatrixWorld(true)
  r.sk.update()
  return yaw
}

// Physical pieces of the studio set, shared by the live view and still exports.
export function furniture(c: Setting) {
  const group = new T.Group()
  group.name = c.table ? 'Gallery table' : 'Floor mat'
  const plate = (
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    round = 0.075,
    metal = 0,
  ) => {
    const mesh = new T.Mesh(
      new RoundedBoxGeometry(w, h, depth, 2, round),
      new T.MeshStandardMaterial({ color, roughness: metal ? 0.32 : 0.72, metalness: metal }),
    )
    mesh.name = mesh.userData.owner = 'Studio set'
    mesh.position.set(x, y, z)
    mesh.receiveShadow = mesh.castShadow = true
    group.add(mesh)
    return mesh
  }
  const { table, seat, edge } = c
  // Child contact patches are part of the set so they move with the tabletop.
  const contact = (x: number, z: number, width: number, length: number, power: number, target = 0) => {
    const geometry = new T.PlaneGeometry(width, length, 20, 20)
    const a = geometry.attributes.position
    const rgb = []
    for (let i = 0; i < a.count; i++) {
      const f = Math.min(1, Math.hypot((a.getX(i) * 2) / width, (a.getY(i) * 2) / length))
      rgb.push(0.032, 0.012, 0.009, power * (1 - f * f) ** 3)
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 4))
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    )
    mesh.name = mesh.userData.owner = 'Studio set'
    mesh.userData.soft = true
    if (target) mesh.userData.anchor = target
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, seat + (table ? 0.012 : 0.032), z)
    group.add(mesh)
  }
  contact(0, c.flat ? -0.71 : edge ? 0 : -1.78, 5.86, c.flat ? 16.8 : edge ? 5.41 : 6.73, 0.47)
  if (c.flat) contact(0, -6.36, 3.57, 3.32, 0.51)
  if (!edge) contact(0, c.flat ? 4.38 : 2.125, 4.37, c.flat ? 10 : 9, 0.29)
  // Small, movable contact shadows allow a matte surface to read even
  // with shadow maps switched off while orbiting.
  for (const hand of [6, 12]) contact(0, 0, 1.85, 2.65, 0.32, hand)
  if (!edge) for (const foot of [9, 15]) contact(0, 0, 2.38, 2.36, 0.41, foot)
  const len = edge ? 6.54 : 14.05
  const z = edge ? -0.51 : 0.025
  if (table) {
    plate('#845836', 0, seat - 0.195, z, 8.35, 0.39, len, 0.146)
    plate('#bd8a4d', 0, seat - 0.359, z, 8.21, 0.083, len - 0.11, 0.034, 0.64)
    plate('#40302a', 0, seat - 0.518, z, 7.81, 0.24, len - 0.41, 0.051)
    const ht = seat - 0.625
    for (const s of [-1, 1]) {
      const a = z + s * (len / 2 - 1.1)
      plate('#422f28', 0, ht / 2, a, 6.15, ht, 0.59, 0.138)
      for (let j = -6; j <= 6; j++)
        plate('#624635', j * 0.445, ht / 2, a + s * 0.306, 0.363, ht - 0.21, 0.091, 0.045)
      plate('#b38953', 0, 0.085, a, 6.27, 0.145, 0.684, 0.042, 0.71)
    }
  } else {
    const length = c.flat ? 20.64 : 15.2
    plate('#988778', 0, seat - 0.1, 0, 8.9, 0.2, length, 0.092)
    plate('#cbbcad', 0, seat - 0.04, 0, 8.85, 0.107, length - 0.05, 0.05)
    for (const side of [-1, 1]) {
      plate('#a8917c', side * 4.197, seat + 0.016, 0, 0.042, 0.015, length - 0.45, 0.006)
      plate('#a8917c', 0, seat + 0.016, side * (length / 2 - 0.229), 8.429, 0.015, 0.043, 0.006)
    }
  }
  return group
}
