import { resting, type BodySample } from './living'
import { block } from './blocking'
import { setting } from './setting'
import { contours } from './figure'
import { motionAt } from './actions'
import { stances } from './poses'
import * as T from 'three'
import { foundation, clamp, type Look, type Stage, type Values } from './catalog'
import type { Geo } from './assets'
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const ramp = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export const turn = (x: number, y: number, z: number) =>
  new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'))
export function morph(g: Geo, k: Values) {
  const xyz = g.point.slice()
  for (const [key, v] of Object.entries(k)) {
    const target = g.targets[key === 'age' ? 'Age' : key]
    if (!v || !target) continue
    const { p, i } = target
    const z = v * 0.01 * (key === 'forearm' ? 0.34 : key === 'arm' ? 0.63 : 1)
    for (let r = 0; r < i.length; r++) {
      const j = i[r] * 3,
        q = r * 3
      xyz[j] += z * p[q]
      xyz[j + 1] += z * p[q + 1]
      xyz[j + 2] += z * p[q + 2]
    }
  }
  contours(g, k, xyz)
  return xyz
}
export function smoothNormals(g: T.BufferGeometry, src: Geo) {
  g.computeVertexNormals()
  const n = g.attributes.normal,
    ids = src.id
  const a = new Float32Array(3 * 65536)
  for (let i = 0; i < ids.length; i++) {
    const j = ids[i] * 3
    a[j] += n.getX(i)
    a[j + 1] += n.getY(i)
    a[j + 2] += n.getZ(i)
  }
  for (let i = 0; i < ids.length; i++) {
    const j = ids[i] * 3,
      len = Math.hypot(a[j], a[j + 1], a[j + 2]) || 1
    n.setXYZ(i, a[j] / len, a[j + 1] / len, a[j + 2] / len)
  }
}
export class TailorRig {
  root = new T.Group()
  joints: T.Vector3[]
  bones: T.Bone[] = []
  sk: T.Skeleton
  heel: number
  based: number
  scale: number
  private yaw = 0
  private lastPose = ''
  private transition?: {
    yaw: number
    from: {
      p: T.Vector3
      q: T.Quaternion
    }[]
    time: number
  }
  constructor(
    public geo: Geo,
    public l: Look,
  ) {
    const vals = l.shape
    this.joints = geo.joints.map((p, i) => {
      const q = p.clone()
      for (const [k, m] of Object.entries(geo.moves)) {
        const v = vals[k === 'Age' ? 'age' : k]
        if (v) q.addScaledVector(vec().fromArray(m[i]), v * 0.01 * (k === 'forearm' ? 0.41 : 1))
      }
      return q
    })
    for (let i = 0; i < this.joints.length; i++) {
      const b = new T.Bone(),
        pid = geo.parents[i]
      this.bones.push(b)
      b.position.copy(this.joints[i]).sub(this.joints[pid] || vec())
      ;(this.bones[pid] || this.root).add(b)
    }
    this.root.updateMatrixWorld(true)
    this.sk = new T.Skeleton(this.bones)
    this.heel = l.wear.shoes === 'heels' ? 0.425 : 0
    const bottom =
      {
        bare: 0.661,
        flats: 0.729,
        heels: 0.729,
        boot: 1.292,
        sandals: 0.735,
        trainers: 0.745,
      }[l.wear.shoes] || 0.72
    this.based = bottom + (this.heel ? 0.54 : 0)
    this.scale = 1 + vals.height * 0.00095
  }
  bind(src: Pick<Geo, 'bones' | 'weights'>, g: T.BufferGeometry, mat: T.Material, tag: string) {
    g.setAttribute('skinIndex', new T.Uint8BufferAttribute(src.bones, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(src.weights.slice(), 4))
    const m = new T.SkinnedMesh(g, mat)
    m.bind(this.sk, new T.Matrix4())
    m.frustumCulled = false
    m.name = m.userData.owner = tag
    this.root.add(m)
    return m
  }
  place(o: T.Object3D, index: number, p: T.Vector3, tag: string) {
    o.position.copy(p).sub(this.joints[index])
    this.bones[index].add(o)
    o.name = o.userData.owner = tag
    return o
  }
  update(s: Stage, time: number, still = false, live: BodySample = resting) {
    const c = setting(s.pose)
    if (c) {
      this.lastPose = s.pose
      this.transition = undefined
      this.yaw = block(this, s, c, time, still, live)
      return
    }
    if (setting(this.lastPose)) {
      this.lastPose = ''
      this.transition = undefined
      for (let i = 0; i < this.joints.length; i++) {
        this.bones[i].quaternion.identity()
        this.bones[i].position.copy(this.joints[i]).sub(this.joints[this.geo.parents[i]] || vec())
      }
    }
    // Blend from the evaluated pose, so reversing a change halfway stays smooth.
    if (!still && this.lastPose && this.lastPose !== s.pose) {
      this.transition = {
        time,
        yaw: this.yaw,
        from: this.bones.map((b) => ({
          p: b.position.clone(),
          q: b.quaternion.clone(),
        })),
      }
    }
    if (still) this.transition = undefined
    this.lastPose = s.pose
    const direction = s.mirror ? -1 : 1
    const act = motionAt(s.pose, time)
    const stopping = s.pose === 'Walk and stop'
    const brake = stopping ? 1 - ramp((time - 1.04) / 0.54) : 1
    const pivot = s.pose === 'Runway pivot' ? ramp((time - 0.16) / 1.14) : 0
    this.yaw =
      direction *
      (s.pose === 'Three-quarter turn' ? 0.84 : s.pose === 'Rear shoulder look' ? 2.67 : pivot * 1.57)
    if (act) this.yaw = act.yaw * direction
    this.root.rotation.y = 0
    const pose = stopping
      ? {
          ...stances[s.pose],
          step: -0.28 + brake * (0.28 + Math.sin(time * 4.16) * 0.92),
          twist: 0.076 - brake * (0.076 + 0.088 * Math.sin(time * 4.16)),
        }
      : stances[s.pose]
    const T1 = time * 4.16,
      walk = s.pose === 'Walk' || (stopping && brake > 0),
      hip = s.pose === 'Hand on hip',
      editor = s.pose === 'Editorial',
      rel = s.pose === 'Relaxed',
      fit = s.pose === 'Fitting'
    const amt = still || fit ? 0 : 1
    const j = this.joints,
      bs = this.bones,
      k = this.l.shape
    const draped = this.l.wear.dress
      ? !foundation(this.l.wear.dress)
      : ['skirt', 'tier', 'sarong'].includes(this.l.wear.bottom)
    const stride = (draped ? 0.53 : 1) * brake
    const swing = walk ? Math.sin(T1) * stride : 0
    const calm =
      (walk ? Math.sin(T1) : 0.77 * Math.sin(time * 1.53) + 0.23 * Math.sin(time * 2.99 + 0.36)) * amt
    const breathe = calm * (walk ? 0.35 : 1)
    const weight =
      amt *
      (walk ? 0.65 * Math.sin(T1 - 0.42) : 0.66 * Math.sin(0.78 * time) + 0.34 * Math.sin(1.09 * time + 0.42))
    const gait = walk ? Math.cos(T1) * stride : 0
    const twist =
      live.turn +
      s.twist * 0.0033 +
      direction * (act?.twist || 0) +
      direction *
        (fit
          ? 0
          : (pose ? pose.twist : hip ? -0.21 : editor ? 0.22 : walk ? -0.106 * swing : 0.045) +
            0.012 * breathe +
            0.016 * weight)
    const tilt = fit
      ? 0
      : (pose ? pose.tilt : hip ? -0.048 : editor ? 0.055 : walk ? -0.029 * gait : -0.031) +
        live.tilt +
        0.007 * weight +
        direction * (act?.shoulder || 0)
    const sway =
      live.sway +
      s.shift * 0.0021 +
      direction * (act?.weight || 0) +
      direction *
        ((pose ? pose.shift : rel ? 0.15 : hip ? 0.26 : editor ? -0.19 : 0) +
          (walk ? -0.145 * gait : weight * 0.062))
    const lift = (walk ? 0.142 * swing * swing + 0.015 * stride : 0) + live.drop
    const bottom = this.based,
      floor = j[9].y - bottom
    bs[0].position
      .copy(j[0])
      .add(
        vec(sway, -lift + 0.011 * breathe - (act?.lift || 0) * 0.162, -0.018 * weight + (act?.travel || 0)),
      )
    bs[0].quaternion.copy(turn(0, 0, direction * (act?.hip || 0)))
    bs[1].quaternion.copy(turn(live.bow + 0.005 - breathe * 0.009 + (act?.bow || 0), twist, tilt))
    bs[2].quaternion.copy(turn(0.01, -twist * 0.38, -tilt * 0.26))
    bs[3].quaternion.copy(
      turn(
        0.032 +
          live.glance * 0.282 -
          live.bow * 0.5 +
          (pose?.nod || 0) +
          (act?.nod || 0) -
          s.chinLift * 0.0028 +
          0.013 * calm +
          0.011 * gait,
        s.headTurn * 0.005 +
          live.side * live.glance * 0.258 +
          direction * (act?.turn || 0) +
          direction * (pose ? pose.turn : fit ? 0 : editor ? -0.28 : hip ? 0.18 : -0.068) +
          0.028 * weight -
          (walk ? 0.55 * twist : 0),
        -tilt * 0.95 +
          (pose?.lean || 0) +
          direction * (act?.lean || 0) +
          s.headLean * 0.0027 +
          0.009 * weight,
      ),
    )
    this.root.position.set(0, -floor * this.scale, 0)
    this.root.scale.setScalar(this.scale)
    this.root.updateMatrixWorld(true)
    const start = (idx: number) => this.root.worldToLocal(bs[idx].getWorldPosition(vec()))
    const rot = (a: number, b: number, dir: T.Vector3, roll = 0) => {
      const world = new T.Quaternion().setFromUnitVectors(
        j[b].clone().sub(j[a]).normalize(),
        dir.clone().normalize(),
      )
      if (roll) world.premultiply(new T.Quaternion().setFromAxisAngle(dir.clone().normalize(), roll))
      bs[a].quaternion.copy(bs[a].parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(world))
      bs[a].updateMatrixWorld(true)
    }
    for (const d of [1, -1]) {
      const arm = d === 1 ? 4 : 10,
        leg = arm + 3
      const left = d === 1
      const dominant = d === live.side
      const check = live.adjust
      const hand = left !== s.mirror ? pose?.left : pose?.right
      if (hand === 'ear' || hand === 'collar') {
        bs[arm].position.copy(j[arm]).sub(j[1])
        bs[arm].position.y += 0.095
      } else bs[arm].position.copy(j[arm]).sub(j[this.geo.parents[arm]])
      bs[arm].position.y += live.lift + (dominant ? 0.086 : 0.058) * check
      bs[arm].position.z += live.roll + check * (dominant ? 0.149 : 0.22)
      bs[arm].updateMatrixWorld(true)
      const shoulder = start(arm)
      const bend = hand === 'hip' || (hip && left) || (editor && !left)
      const reach = j[arm].distanceTo(j[arm + 1]),
        fore = j[arm + 1].distanceTo(j[arm + 2])
      const width =
        s.armSpace * 0.0038 +
        (fit ? 2.2 : hip || editor ? 2.12 : 2.117) +
        0.0019 * k.hips +
        0.0014 * Math.max(0, k.hipCurve || 0) +
        0.00061 * Math.max(0, k.bustSize || 0) +
        0.0014 * k.build +
        0.00155 * k.arm +
        (this.l.wear.layer ? 0.28 : 0) +
        (this.l.wear.dress === 'gown' ? 0.19 : 0) +
        (['ward', 'college', 'osariya', 'day', 'wrap', 'maxi'].includes(draped ? this.l.wear.dress : '') ||
        (!this.l.wear.dress && this.l.wear.bottom === 'skirt')
          ? 0.23
          : draped
            ? 0.105
            : 0)
      const elbow = vec(
        d * (bend ? 3.14 : width + 0.023 * breathe + 0.023 * d * weight + (fit ? 0.24 : 0)),
        shoulder.y - reach + 0.12,
        shoulder.z + (bend ? -0.23 : 0.005) + (walk ? -d * (0.445 * swing - 0.09 * gait) : 0.052 * weight),
      )
      if (rel) {
        // Keep the outer elbow soft and let the forearms fall alongside
        // the waist without widening a fitted sleeve.
        elbow.z -= left ? 0.127 : 0.352
        elbow.x -= d * (left ? 0.172 : 0.223)
      }
      if (hand === 'float') elbow.set(d * (width + 0.53), shoulder.y - reach + 0.32, shoulder.z + 0.04)
      if (hand === 'open' || hand === 'out')
        elbow.set(d * (width + 1.42), shoulder.y - (hand === 'out' ? 0.35 : 1.11), shoulder.z + 0.32)
      if (hand === 'high') elbow.set(d * (width + 1.11), shoulder.y - 1.16, shoulder.z + 0.49)
      if (hand === 'sweep') elbow.z -= 0.56
      if (hand === 'offer' || hand === 'lapel')
        elbow.set(d * (width + 0.43), shoulder.y - reach + 0.36, shoulder.z + 0.63)
      const chestClearance = Math.max(0, k.bustSize || 0) * 0.0036
      const depth = 0.0019 * k.chest + (this.l.wear.layer ? 0.18 : 0)
      if (hand === 'clasp') elbow.set(d * 1.87, 2.39, 1.09)
      if (hand === 'fold') elbow.set(d * 1.98, 2.52 + d * 0.28, 1.68 + depth + chestClearance * 0.6)
      if (hand === 'ear') elbow.set(d * 2.95, 3.82, 1.61)
      if (hand === 'collar') elbow.set(d * 2.22, 3.03, 1.93)
      if (hand === 'back') elbow.set(d * 1.97, 2.42, -1.12)
      if (hand === 'carry') elbow.x += d * 0.42
      const actionHand = act && (d * direction === -1 || act.gesture === 'display') ? act.reach : 0
      const swingOffset = d * direction * (act?.arm || 0)
      elbow.z += swingOffset
      if (actionHand && act) {
        const edge = d * (width + 0.24)
        const target =
          act.gesture === 'wave'
            ? vec(d * (width + 0.97), shoulder.y - 1.22, shoulder.z + 0.58)
            : act.gesture === 'hair'
              ? vec(d * 2.57, shoulder.y - 0.36, 1.68)
              : act.gesture === 'hip'
                ? vec(d * (width + 0.88), shoulder.y - reach + 0.19, shoulder.z - 0.162)
                : act.gesture === 'adjust'
                  ? vec(d * 2.33, shoulder.y - 1.36, 1.62)
                  : vec(edge + d * 0.91, shoulder.y - 1.44 - 0.27 * act.accent * d * direction, 0.68)
        elbow.lerp(target, actionHand)
        elbow.z += 0.52 * actionHand * (1 - actionHand)
      }
      // Place both elbow poles before solving the forearm. A medial wrist
      // path clears the torso by passing in front on the way up and down.
      const movable = (!hand || hand === 'rest' || hand === 'float') && !bend
      if (movable) {
        elbow.x += 0.47 * live.sway + d * (0.047 * live.hand + 0.503 * live.stretch + 0.091 * live.lift)
        elbow.z += d * live.swing * 0.69 + 0.251 * live.hand + 0.167 * live.stretch
      }
      const clearance = depth + chestClearance * 0.55
      if (check > 0)
        elbow.lerp(
          vec(
            d * (dominant ? 2.1 : 2.12),
            shoulder.y - (dominant ? 1.63 : 1.74),
            shoulder.z + (dominant ? 1.28 : 1.23) + clearance * 0.52,
          ),
          check,
        )
      rot(arm, arm + 1, elbow.sub(shoulder), d * (-0.18 + 0.076 * check))
      const actual = start(arm + 1)
      const wrist = bend
        ? vec(
            d * (1.85 + k.hips * 0.0014 + k.build * 0.0011 + Math.max(0, k.hipCurve || 0) * 0.0011),
            1.025,
            1.253 + k.abdomen * 0.0014,
          )
        : vec(
            d * (width + (draped ? 0.125 : 0) + (fit ? 0.52 : 0.056) + 0.04 * breathe + 0.024 * d * weight),
            actual.y - fore,
            actual.z + (0.37 + (left ? 0.086 : 0.165)) + (walk ? -d * (0.48 * swing - 0.138 * gait) : 0),
          )
      if (rel) {
        wrist.x -= d * (left ? 0.127 : 0.087)
        wrist.z += left ? 0.133 : 0.007
      }
      if (hand === 'float') wrist.set(actual.x + d * 0.84, actual.y - fore + 0.21, actual.z + 0.65)
      if (hand === 'open' || hand === 'out')
        wrist.set(actual.x + d * 1.68, actual.y - (hand === 'out' ? 0.49 : 0.9), actual.z + 0.58)
      if (hand === 'sweep') wrist.set(actual.x + d * 0.19, actual.y - fore, actual.z - 0.23)
      if (hand === 'high') wrist.set(actual.x + d * 0.59, actual.y + 1.68, actual.z + 0.59)
      if (hand === 'offer') wrist.set(actual.x + d * 1.03, actual.y + 0.14, actual.z + 1.22)
      if (hand === 'lapel')
        wrist.set(d * 1.05, shoulder.y - 0.71, 1.94 + k.chest * 0.0019 + chestClearance * 0.68)
      if (hand === 'fold') wrist.set(-d * 0.14, 2.98 + d * 0.36, 2.2 + depth + chestClearance)
      if (hand === 'clasp') wrist.set(d * 0.51, 1.16 + d * 0.12, 2.03)
      if (hand === 'back') wrist.set(d * 0.55, 1.18, -1.93 - Math.max(0, k.gluteSize || 0) * 0.0025)
      if (hand === 'ear') wrist.set(d * 1.14, 5.97, 0.82)
      if (hand === 'collar') wrist.set(d * 0.71, 4.82, 1.63 + depth)
      if (hand === 'carry') wrist.set(d * (width + 0.54), 0.24, 0.88)
      wrist.z += swingOffset * 0.88
      if (actionHand && act) {
        const a = act.accent
        const goal =
          act.gesture === 'wave'
            ? vec(actual.x + d * (0.48 + 0.33 * a), actual.y + 1.47, actual.z + 0.58)
            : act.gesture === 'hair'
              ? vec(d * (1.15 - 0.1 * a), 6.05 + 0.26 * a, 1.31 - 0.48 * a)
              : act.gesture === 'hip'
                ? vec(d * (2.043 + 0.0017 * k.hips + 0.0011 * k.build), 0.58, 1.021 + depth)
                : act.gesture === 'adjust'
                  ? vec(d * (0.91 + 0.073 * a), 4.53 + 0.12 * a, 1.655 + depth)
                  : vec(actual.x + d * 1.51, actual.y - 0.961 - 0.21 * a * d * direction, actual.z + 0.44)
        wrist.lerp(goal, actionHand)
        // The forearm moves forward before lifting, avoiding an elbow flip.
        wrist.z +=
          (act.gesture === 'wave' ? 4.15 : act.gesture === 'hair' ? 3.84 : 1.32) *
          actionHand *
          (1 - actionHand)
      }
      if (movable) {
        wrist.x +=
          0.69 * live.sway +
          d * (0.91 * live.stretch + 0.12 * live.hand + (dominant ? 0.15 : 0.071) * Math.abs(live.swing))
        wrist.z += d * live.swing * 0.66 + live.hand * (dominant ? 0.79 : 0.219) + live.stretch * 0.43
        wrist.y += live.stretch * 0.435 + live.hand * (dominant ? 0.515 : 0.137)
      }
      if (check > 0) {
        const target = dominant
          ? vec(d * 0.635, 2.295 + live.foot * 0.26, 2.218 + clearance)
          : vec(-d * 0.114, 2.16 + live.foot * 0.35, 2.59 + clearance)
        wrist.lerp(target, check)
        wrist.z += 2.78 * check * (1 - check)
      }
      rot(
        arm + 1,
        arm + 2,
        wrist.sub(actual),
        d * ((rel ? -0.195 : -0.36) + 0.255 * actionHand - 0.29 * check),
      )
      bs[arm + 2].quaternion.copy(
        turn(
          (rel ? 0.014 : 0.02) + 0.024 * breathe + d * 0.066 * gait,
          d * (bend ? -0.193 : (rel ? -0.083 : -0.112) + 0.025 * weight),
          -d * (bend ? 0.158 : 0.063 + 0.067 * gait),
        ),
      )
      if (hand === 'fold' || hand === 'clasp' || hand === 'back') bs[arm + 2].quaternion.z -= 0.27 * d
      if (actionHand && act) {
        const roll =
          act.gesture === 'wave'
            ? 0.21 * act.accent
            : act.gesture === 'hair'
              ? -0.18
              : act.gesture === 'hip'
                ? 0.12
                : 0.021
        bs[arm + 2].rotateZ(d * actionHand * roll)
        bs[arm + 2].rotateX(
          actionHand * (act.gesture === 'adjust' ? -0.276 : act.gesture === 'wave' ? 0.143 : 0.054),
        )
      }
      if (movable) {
        bs[arm + 2].rotateX(live.wrist * (dominant ? 1 : -0.61))
        bs[arm + 2].rotateY(d * (live.stretch * 0.291 + live.wrist * 0.621))
        bs[arm + 2].rotateZ(d * live.hand * 0.164)
      }
      if (check > 0)
        bs[arm + 2].quaternion.slerp(
          turn(dominant ? 0.048 : -0.124, d * (dominant ? 0.104 : -0.231), d * (dominant ? 0.22 : -0.21)),
          check,
        )
      const flight = Math.max(0, d * Math.cos(T1))
      const stepLift = act
        ? act.lead
          ? d * direction * act.lead > 0
            ? act.lift
            : 0
          : act.lift * Math.max(0, d * direction * act.roll) ** 2
        : 0
      const toeLift = walk ? stride * flight * flight : stepLift
      const freedom = draped ? 0.49 : this.heel ? 0.67 : 1
      const raised = dominant ? live.air * freedom : 0
      const pitch = toeLift * (0.195 - 0.234 * d * Math.sin(T1)) + 0.056 * raised
      const side = act
        ? d * direction * act.step * (draped ? 0.7 : 1)
        : pose
          ? d * direction * pose.step * (draped ? 0.64 : 1)
          : walk
            ? d * 1.335 * swing
            : editor
              ? d * -0.45
              : rel
                ? -d * 0.385
                : hip
                  ? d * 0.16
                  : 0
      const spread = pose ? pose.spread : fit ? 1.12 : editor ? 0.63 : hip ? 0.89 : walk ? 0.61 : 0.701
      const ankle = vec(
        d *
          (s.pose === 'Crossed ankles'
            ? -0.119
            : clamp(spread + s.stance * 0.0044, 0.435, draped ? 1.2 : 1.42)),
        j[leg + 2].y + (walk ? 0.479 * toeLift + 0.63 * pitch : 0.82 * stepLift + 0.4 * pitch),
        j[leg + 2].z + side,
      )
      if (act) {
        if (d * direction * act.slide > 0) ankle.x += act.slide * direction * (draped ? 0.67 : 1)
        if (act.travel) ankle.z += act.travel
      }
      // Both swing windows go to zero before the foot comes to rest.
      if (dominant) {
        ankle.z += 0.733 * freedom * live.step
        ankle.x += d * 0.194 * live.step * freedom
        ankle.y += raised * 0.224
      }
      const startLeg = start(leg)
      const L1 = j[leg].distanceTo(j[leg + 1]),
        L2 = j[leg + 1].distanceTo(j[leg + 2])
      const delta = ankle.clone().sub(startLeg),
        D = delta.length()
      const forward = vec(d * (0.014 + 0.105 * raised), 0, 1)
        .projectOnPlane(delta.clone().normalize())
        .normalize()
      const across = (L1 * L1 - L2 * L2 + D * D) / (2 * D)
      const h = Math.sqrt(Math.max(0.025, L1 * L1 - across * across))
      const knee = delta
        .clone()
        .normalize()
        .multiplyScalar(across)
        .addScaledVector(
          forward,
          Math.min(
            h,
            walk
              ? 1.52 * Math.sqrt(stride)
              : act
                ? 0.424 + 1.55 * stepLift
                : 0.41 + raised * 0.669 + live.drop * 1.211,
          ),
        )
      rot(leg, leg + 1, knee)
      rot(leg + 1, leg + 2, ankle.clone().sub(start(leg + 1)))
      bs[leg + 2].position.copy(bs[leg + 1].worldToLocal(this.root.localToWorld(ankle.clone())))
      bs[leg + 2].quaternion.copy(
        bs[leg + 1]
          .getWorldQuaternion(new T.Quaternion())
          .invert()
          .multiply(
            turn(
              pitch,
              d * (fit ? 0.11 : editor ? 0.17 : 0.115 + (dominant ? 0.079 * live.step * freedom : 0)),
              0,
            ),
          ),
      )
    }
    if (this.transition) {
      const mix = ramp((time - this.transition.time) / 0.39)
      if (mix < 1 && time >= this.transition.time) {
        const arc = this.transition.yaw - this.yaw
        this.yaw += Math.atan2(Math.sin(arc), Math.cos(arc)) * (1 - mix)
        for (const [i, b] of bs.entries()) {
          b.position.lerp(this.transition.from[i].p, 1 - mix)
          b.quaternion.slerp(this.transition.from[i].q, 1 - mix)
        }
      } else this.transition = undefined
    }
    this.root.updateMatrixWorld(true)
    this.root.rotation.y = this.yaw
    this.root.updateMatrixWorld(true)
    this.sk.update()
  }
}
