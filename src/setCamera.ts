import * as T from 'three'
import { clamp, type Camera, type Stage } from './catalog'
import type { Character } from './character'
import type { Setting } from './setting'
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
// Fit the actual posed skeleton in the lens. Padding is in model space, so
// seated poses continue to frame correctly across narrow and landscape views.
export function composeSet(cam: T.PerspectiveCamera, p: Character, view: Camera, c: Setting, s: Stage) {
  const r = p.rig,
    b = r.bones
  const sign = s.mirror ? -1 : 1
  const portrait = clamp((view.y - 0.196) / 0.18) * clamp((view.zoom - 1.33) / 1.42)
  const feet = clamp((-view.y - 0.211) / 0.155) * clamp((view.zoom - 1.71) / 1.21)
  const elevation = clamp(
    view.tilt +
      (c.flat ? 1.04 : c.edge ? 0.193 : c.table ? 0.314 : 0.472) -
      portrait * (c.flat ? -0.215 : c.edge ? 0.14 : c.table ? 0.24 : 0.29),
    0.034,
    1.455,
  )
  const az = view.angle + 0.13 * sign
  const axis = vec().setFromSphericalCoords(1, Math.PI / 2 - elevation, az)
  const right = vec(Math.cos(az), 0, -Math.sin(az))
  const up = vec().crossVectors(axis, right)
  const sc = r.scale
  const frame = new T.Box3()
  function project(pos: T.Vector3, radius: number) {
    const pt = vec(pos.dot(right), pos.dot(up), pos.dot(axis))
    frame.expandByPoint(pt.clone().addScalar(sc * radius))
    frame.expandByPoint(pt.subScalar(sc * radius))
  }
  for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    project(
      b[k].getWorldPosition(vec()),
      k === 3 ? 1.42 : k === 9 || k === 15 ? 1 : k === 6 || k === 12 ? 1.28 : k === 0 ? 1.56 : 0.815,
    )
    if (k === 9 || k === 15) project(b[k].localToWorld(vec(0, -r.based + 0.23, 1.43)), 0.42)
  }
  const extent = frame.getSize(vec()),
    loc = frame.getCenter(vec())
  const center = vec().addScaledVector(right, loc.x).addScaledVector(up, loc.y).addScaledVector(axis, loc.z)
  const size = Math.max(extent.y, extent.x / cam.aspect)
  const height = size * (c.flat ? 1.144 : c.edge ? 1.141 : 1.208) + extent.z * 0.095
  const head = b[3].localToWorld(vec(0, 0.116, 0.57))
  const shoes = b[9].getWorldPosition(vec()).lerp(b[15].getWorldPosition(vec()), 0.5)
  center.addScaledVector(up, view.y * height)
  center.lerp(head.addScaledVector(up, (view.y - 0.408) * p.top), portrait)
  center.lerp(shoes.addScaledVector(up, (view.y + 0.376) * p.top - 0.14), feet)
  center.addScaledVector(right, view.x * p.top)
  const span = T.MathUtils.lerp(
    height,
    p.top * 1.156 * Math.max(1, 0.44 / cam.aspect),
    Math.max(portrait, feet),
  )
  cam.fov = 23 - 9 * portrait
  cam.position
    .copy(center)
    .addScaledVector(axis, span / (2 * view.zoom * Math.tan((cam.fov * Math.PI) / 360)))
  cam.lookAt(center)
}
