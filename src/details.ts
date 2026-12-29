import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import * as T from 'three'
import { TailorRig, vec, ramp } from './rig'
import { type Look, foundation } from './catalog'
import { fabric } from './material'
export function details(
  r: TailorRig,
  l: Look,
  point: (x: number, y: number, z: number) => T.Vector3,
  meshes: Map<string, T.SkinnedMesh>,
) {
  const j = r.joints,
    w = l.wear,
    h = l.shape
  const metal = new T.MeshStandardMaterial({ color: w.metal, metalness: 0.78, roughness: 0.27 })
  const mat = (c: string) => new T.MeshStandardMaterial({ color: c, roughness: 0.46 })
  const add = (geom: T.BufferGeometry, m: T.Material, b: number, p: T.Vector3, k: string) => {
    const o = new T.Mesh(geom, m)
    r.place(o, b, p, k)
    return o
  }
  const pipe = (pts: T.Vector3[], thick: number, m: T.Material, b: number, k: string, close = false) =>
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(pts, close), Math.max(20, pts.length * 2), thick, 7, close),
      m,
      b,
      vec(),
      k,
    )
  const circle = (n: number, fn: (a: number) => T.Vector3) =>
    Array.from({ length: n }, (_, i) => fn((2 * Math.PI * i) / n))
  if (w.gear.includes('Beret')) {
    const cap = add(
      new T.SphereGeometry(1, 48, 26),
      mat(w.metal),
      3,
      j[3].clone().add(vec(-0.105, 1.061, 0.0)),
      'Beret',
    )
    cap.rotation.z = -0.128
    cap.scale.set(1.15, 0.54, 1.24).multiplyScalar(1 + h.volume * 0.00135)
    const rim = add(
      new T.TorusGeometry(0.998, 0.058, 14, 60),
      mat(w.metal),
      3,
      j[3].clone().add(vec(0, 0.898, 0.048)),
      'Beret',
    )
    rim.rotation.x = Math.PI / 2
    rim.scale.y = 1.128
  }
  if (l.hair === 'bun') {
    const p = j[3].clone().add(vec(0, 0.129, -1.015))
    const hair = mat(l.hairColor)
    hair.roughness = 0.77
    hair.color.multiplyScalar(0.55)
    const dark = hair.clone()
    dark.color.multiplyScalar(0.55)
    const cap = add(
      new T.SphereGeometry(0.202, 28, 24),
      hair,
      3,
      j[3].clone().add(vec(0, 0.463, -0.962)),
      'bun',
    )
    cap.scale.set(1, 1.16, 0.8)
    const bun = add(new T.SphereGeometry(0.43, 40, 26), hair, 3, p, 'bun')
    bun.scale.set(1.11, 1, 0.86).multiplyScalar(1 + h.volume * 0.002)
    for (let i = 0; i < 18; i++) {
      const a = i * 0.349
      const o = add(
        new T.TorusGeometry(0.348, 0.063, 8, 42),
        i % 3 ? hair : dark,
        3,
        p.clone().add(vec(0.091 * Math.sin(a), 0.085 * Math.cos(a), -0.083)),
        'bun',
      )
      o.rotation.set(0.45 * Math.cos(a), 0.38 * Math.sin(a), a)
      o.scale.set(1.19, 1.02, 0.84).multiplyScalar(1 + h.volume * 0.002)
    }
  }
  for (const d of [1, -1]) {
    const arm = d === 1 ? 4 : 10,
      foot = arm + 5
    if (w.gear.includes('Nails')) {
      for (const [x, y, z] of [
        [3.89, 0.98, 2.6],
        [4.45, 0.58, 2.85],
        [4.68, 0.33, 2.67],
        [4.8, 0.28, 2.39],
        [4.76, 0.38, 2.08],
      ]) {
        const nail = add(
          new T.SphereGeometry(0.054, 18, 12),
          mat(w.nails),
          arm + 2,
          point(d * x, y, z),
          'Nails',
        )
        nail.scale.set(0.38, 1.36, 0.87)
        nail.rotation.x = -0.41
      }
    }
    if (w.gear.includes('Earrings')) {
      const ep = point(0.717 * d, 6.25, 0.485)
      const e = add(
        new T.TorusGeometry(0.103, 0.0136, 14, 52),
        metal,
        3,
        ep.clone().add(vec(0.016 * d, -0.091, 0.026)),
        'Earrings',
      )
      e.rotation.y = d * 0.95
      add(new T.SphereGeometry(0.026, 16, 12), metal, 3, ep, 'Earrings')
    }
    const sh = w.shoes,
      p = j[foot].clone()
    const at = (x: number, y: number, z: number) =>
      p.clone().add(vec(d * (x + 0.068) * (1 + h.footWidth * 0.0014), y, z * (1 + h.footLength * 0.00096)))
    const shoe = fabric(w.colors[sh], sh)
    shoe.vertexColors = false
    if (['lowcourt', 'laceup', 'loafers'].includes(sh)) {
      // Each trim point lands on the actual fitted vamp. A broad maximum over
      // a fixed interval places the band mid-air on sloping insteps.
      const shell = meshes.get(sh)!.geometry
      const body = shell.getAttribute('position')
      const ix = shell.getIndex()!
      const width = 1 + h.footWidth * 0.0013
      const length = 1 + h.footLength * 0.00086
      const high = (z: number, x: number, clearance = 0.012) => {
        const X = p.x + d * (x * width + 0.093),
          Z = p.z + z * length
        let top = -Infinity
        for (let i = 0; i < ix.count; i += 3) {
          const a = ix.getX(i),
            bx = ix.getX(i + 1),
            c = ix.getX(i + 2)
          const x0 = body.getX(a),
            z0 = body.getZ(a)
          const x1 = body.getX(bx) - x0,
            z1 = body.getZ(bx) - z0
          const x2 = body.getX(c) - x0,
            z2 = body.getZ(c) - z0
          const den = x1 * z2 - x2 * z1
          if (Math.abs(den) < 1e-10) continue
          const u = ((X - x0) * z2 - (Z - z0) * x2) / den,
            v = ((Z - z0) * x1 - (X - x0) * z1) / den
          if (u < -0.0001 || v < -0.0001 || u + v > 1.0001) continue
          const y = (1 - u - v) * body.getY(a) + u * body.getY(bx) + v * body.getY(c)
          top = Math.max(y, top)
        }
        return vec(X, Number.isFinite(top) ? top + clearance : p.y - 0.36, Z)
      }
      const lace = mat(sh === 'lowcourt' ? '#b7b5ae' : w.colors[sh].trim)
      if (sh === 'loafers') {
        const path = (x: number, z: number) => high(z + 0.054 * (x / 0.34) ** 2, x, 0.014)
        const band = new T.PlaneGeometry(1, 1, 24, 5)
        const points = band.getAttribute('position')
        for (let k = 0; k < points.count; k++) {
          const t = path(0.664 * points.getX(k), 0.743 - 0.161 * points.getY(k))
          points.setXYZ(k, t.x, t.y, t.z)
        }
        band.computeVertexNormals()
        lace.side = T.DoubleSide
        add(band, lace, foot, vec(), sh)
        const trim = mat(w.colors[sh].accent)
        for (const start of [0.674, 0.811]) {
          const seam = Array.from({ length: 19 }, (_, i) => path(0.642 * (i / 18 - 0.5), start))
          pipe(seam, 0.0052, trim, foot, sh)
        }
        const slot = Array.from({ length: 9 }, (_, i) => high(0.741, (i - 4) * 0.021, 0.026))
        pipe(slot, 0.0112, mat('#20171b'), foot, sh)
      } else {
        for (let row = 0; row < 5; row++) {
          const z = 0.598 + 0.096 * row
          for (const sign of [-1, 1]) {
            const pts = Array.from({ length: 10 }, (_, i) => {
              const f = i / 9
              return high(
                z + f * 0.082,
                0.181 * sign * (1 - 2 * f),
                0.013 + Math.sin(f * Math.PI) * (sign > 0 ? 0.017 : 0.042),
              )
            })
            pipe(pts, 0.0147, lace, foot, sh)
            const grommet = add(
              new T.TorusGeometry(0.025, 0.006, 6, 12),
              mat(w.colors[sh].accent),
              foot,
              pts[0],
              sh,
            )
            grommet.rotation.x = -1.0
          }
        }
      }
    }
    if (sh === 'heels') {
      const heel = add(new T.CylinderGeometry(0.126, 0.037, 0.56, 20), shoe, foot, at(0, -0.979, -0.098), sh)
      heel.rotation.x = -0.055
      pipe(
        [
          at(-0.27, -0.48, 0.37),
          at(-0.25, -0.24, -0.02),
          at(0, -0.22, -0.32),
          at(0.24, -0.24, 0.0),
          at(0.29, -0.49, 0.37),
        ],
        0.039,
        shoe,
        foot,
        sh,
      )
    }
    if (sh === 'sandals') {
      const sizeX = 1 + h.footWidth * 0.00145,
        sizeZ = 1 + h.footLength * 0.00092
      const sole = new T.Shape()
      const outline = Array.from({ length: 73 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2,
          sin = Math.sin(a),
          cos = Math.cos(a)
        const long = 1.119 * Math.sign(cos) * Math.pow(Math.abs(cos), 0.8)
        const wide = (0.417 + 0.064 * Math.sin(1.7 * long)) * Math.sign(sin) * Math.pow(Math.abs(sin), 0.67)
        return new T.Vector2((wide - 0.092 * Math.max(0, long - 0.48)) * sizeX, -long * sizeZ)
      })
      sole.setFromPoints(outline)
      const base = add(
        new T.ExtrudeGeometry(sole, {
          depth: 0.055,
          bevelSize: 0.024,
          bevelThickness: 0.026,
          bevelSegments: 3,
          steps: 1,
        }),
        shoe,
        foot,
        at(0, -0.708, 0.643),
        sh,
      )
      base.rotation.x = -Math.PI / 2
      for (const [t, rr, width] of [
        [1.12, 0.388, 0.446],
        [0.66, 0.582, 0.401],
      ]) {
        const arch = Array.from({ length: 24 }, (_, i) => {
          const phi = (Math.PI * i) / 23
          return at(
            -width * Math.cos(phi),
            -0.66 + rr * Math.pow(Math.sin(phi), 0.67),
            t + 0.12 * ((2 * i) / 23 - 1),
          )
        })
        pipe(arch, 0.069, shoe, foot, sh)
      }
      pipe(
        circle(48, (a) => at(0.329 * Math.sin(a) + 0.009, 0.123, 0.459 * Math.cos(a) + 0.06)),
        0.042,
        shoe,
        foot,
        sh,
        true,
      )
      for (const side of [-1, 1]) {
        pipe(
          [at(0.312 * side, -0.689, -0.14), at(0.317 * side, -0.298, -0.16), at(0.306 * side, 0.115, -0.107)],
          0.048,
          shoe,
          foot,
          sh,
        )
      }
    }
    const ep = point(0.283 * d, 6.62, 1.26)
    if (w.gear.includes('Glasses')) {
      const c = ep.clone().add(vec(d * 0.021, 0, 0.159))
      const frame = add(new T.TorusGeometry(0.217, 0.012, 8, 58), metal, 3, c, 'Glasses')
      frame.scale.y = 0.92
      pipe(
        [
          c.clone().add(vec(0.218 * d, 0, 0)),
          c.clone().add(vec(0.34 * d, 0.03, -0.18)),
          point(0.73 * d, 6.62, 0.31),
        ],
        0.012,
        metal,
        3,
        'Glasses',
      )
      pipe(
        [c.clone().add(vec(-0.218 * d, 0.03, 0)), vec(0, c.y + 0.079, c.z + 0.046)],
        0.012,
        metal,
        3,
        'Glasses',
      )
    }
    if (w.gear.includes('Watch') && d === 1) {
      const c = j[arm + 2].clone().lerp(j[arm + 1], 0.1),
        dir = j[arm + 1]
          .clone()
          .sub(j[arm + 2])
          .normalize()
      const strap = add(new T.TorusGeometry(0.282, 0.058, 10, 32), metal, arm + 1, c, 'Watch')
      strap.quaternion.setFromUnitVectors(vec(0, 0, 1), dir)
      add(
        new T.SphereGeometry(0.145, 18, 16),
        mat('#242327'),
        arm + 1,
        c.clone().add(vec(0.209, 0.126, -0.074)),
        'Watch',
      ).scale.set(0.89, 1, 0.95)
    }
    if (w.gear.includes('Bag') && d < 0) {
      const c = j[arm + 2].clone().add(vec(-0.55, -0.64, 0.934))
      const bag = add(new RoundedBoxGeometry(0.68, 1.02, 1.52, 5, 0.13), mat(w.bag), arm + 2, c, 'Bag')
      bag.rotation.x = -0.59
      bag.rotation.z = -0.34
      const local = (x: number, y: number, z: number) => vec(x, y, z).applyQuaternion(bag.quaternion).add(c)
      const edge = mat(w.bag)
      edge.color.multiplyScalar(0.63)
      for (const a of [-1, 1]) {
        const flap = add(
          new RoundedBoxGeometry(0.073, 0.438, 1.48, 4, 0.035),
          edge,
          arm + 2,
          local(a * 0.32, 0.27, 0),
          'Bag',
        )
        flap.quaternion.copy(bag.quaternion)
        const clasp = add(
          new RoundedBoxGeometry(0.051, 0.145, 0.302, 3, 0.018),
          metal,
          arm + 2,
          local(a * 0.373, 0.095, 0),
          'Bag',
        )
        clasp.quaternion.copy(bag.quaternion)
        pipe(
          [
            local(a * 0.19, 0.45, -0.52),
            local(a * 0.19, 0.87, -0.37),
            local(a * 0.19, 0.94, 0),
            local(a * 0.19, 0.87, 0.37),
            local(a * 0.19, 0.45, 0.52),
          ],
          0.04,
          edge,
          arm + 2,
          'Bag',
        )
      }
      pipe(
        [
          c.clone().add(vec(0, 0.37, -0.54)),
          j[arm + 2].clone().add(vec(-0.28, -0.23, 0.59)),
          c.clone().add(vec(0, 0.83, 0.48)),
        ],
        0.042,
        metal,
        arm + 2,
        'Bag',
      )
    }
  }
  if (w.gear.includes('Necklace')) {
    // A pendant hangs on the chest while the rear of the chain rests at the nape.
    const collar = j[2].clone().add(vec(0, -0.037, 0.139))
    const scale = 1 + h.neckWidth * 0.00132 + h.build * 0.00068
    const path = circle(64, (a) => {
      const side = Math.sin(a),
        front = Math.cos(a)
      const drop = front > 0 ? 0.636 * front ** 2 : -0.038 * front
      return collar
        .clone()
        .add(
          vec(
            0.533 * scale * side,
            -drop,
            (front > 0 ? 0.775 : 0.481) * scale * front + 0.031 * h.chest * 0.01 * Math.max(0, front),
          ),
        )
    })
    // Project the chain out of the neck and visible neckline in bind space.
    // Sample exact triangle contacts from inside, then bridge gaps in the
    // surface with a lengthwise relaxation that never dips below contact.
    const floor = path.map((p) => Math.hypot(p.x, p.z - collar.z) * 0.934)
    const rays = path.map((p) => new T.Ray(vec(0, p.y, collar.z), vec(p.x, 0, p.z - collar.z).normalize()))
    const A = vec(),
      B = vec(),
      C = vec(),
      q = vec()
    for (const name of ['form', w.dress, w.top, w.layer]) {
      const g = meshes.get(name)?.geometry
      if (!g?.index) continue
      const pts = g.attributes.position,
        iv = g.index.array
      for (let t = 0; t < iv.length; t += 3) {
        const i = iv[t],
          j = iv[t + 1],
          k = iv[t + 2]
        if (pts.getY(i) < collar.y - 1.18 || pts.getY(i) > collar.y + 0.48 || Math.abs(pts.getX(i)) > 1.38)
          continue
        const low = Math.min(pts.getY(i), pts.getY(j), pts.getY(k))
        const high = Math.max(pts.getY(i), pts.getY(j), pts.getY(k))
        if (low > collar.y + 0.05 || high < collar.y - 0.65) continue
        A.fromBufferAttribute(pts, i)
        B.fromBufferAttribute(pts, j)
        C.fromBufferAttribute(pts, k)
        for (let n = 0; n < rays.length; n++) {
          const ray = rays[n]
          if (ray.origin.y < low || ray.origin.y > high) continue
          if (ray.intersectTriangle(A, B, C, false, q)) {
            const touch = q.distanceTo(ray.origin)
            if (touch < 1.28) floor[n] = Math.max(floor[n], touch + 0.046)
          }
        }
      }
    }
    let radius = floor.slice()
    for (let step = 0; step < 18; step++) {
      const before = radius
      radius = before.map((v, k) =>
        Math.max(floor[k], 0.4 * v + 0.3 * (before[(k + 1) % 64] + before[(k + 63) % 64])),
      )
    }
    for (let n = 0; n < path.length; n++) rays[n].at(radius[n], path[n])
    for (const p of path) {
      if (p.z > collar.z) p.z += 0.038 * ramp((p.z - collar.z) / 0.21)
      p.y += 0.021 * ramp((p.y - collar.y + 0.39) / 0.33)
    }
    pipe(path, 0.013, metal, 1, 'Necklace', true)
    const charm = add(
      new T.OctahedronGeometry(0.095, 3),
      metal,
      1,
      path[0].clone().add(vec(0, -0.075, 0.039)),
      'Necklace',
    )
    charm.scale.y = 1.36
  }
  if (!w.dress && w.top === 'hood' && !w.layer) {
    const yarn = mat(w.colors.hood.trim)
    const material = fabric(w.colors.hood)
    material.vertexColors = false
    const c = point(0, 4.84, -0.42)
    const hood = add(new T.TorusGeometry(0.645, 0.206, 18, 54), material, 1, c, 'hood')
    hood.rotation.x = 1.04
    hood.scale.set(1.28, 1.12, 1.21)
    for (const d of [-1, 1]) {
      const anchor = point(d * 0.26, 4.64, 0.85)
      anchor.z += 0.17
      const tip = point(d * 0.33, 3.71, 1.3)
      tip.z += 0.215
      const mid = anchor.clone().lerp(tip, 0.57)
      mid.z += 0.084
      pipe([anchor, mid, tip], 0.021, yarn, 1, 'hood')
      add(new T.CylinderGeometry(0.026, 0.022, 0.128, 9), metal, 1, tip, 'hood')
    }
  }
  if (foundation(w.dress)) return
  if (w.dress === 'college' || w.dress === 'ward') return
  const s = w.colors[w.dress]

  const ribbon = (
    nx: number,
    ny: number,
    fn: (u: number, v: number) => T.Vector3,
    m: T.Material,
    bone: number,
  ) => {
    const p: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (let y = 0; y <= ny; y++)
      for (let x = 0; x <= nx; x++) {
        const i = y * (nx + 1) + x,
          u = x / nx,
          v = y / ny
        p.push(...fn(u, v).toArray())
        uv.push(u, v)
        if (x && y) idx.push(i - nx - 2, i - nx - 1, i, i - nx - 2, i, i - 1)
      }
    const g = new T.BufferGeometry()
    g.setIndex(idx)
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    add(g, m, bone, vec(), w.dress || w.bottom)
  }
  if (!s) {
    // Closed, opaque stretch lining under the overlap between top and bottom.
    const inner = fabric({ ...w.colors[w.bottom], fabric: 'Knit' })
    inner.vertexColors = false
    const waist = j[1].y
    if (w.top === 'halter' && [18, 21, 23].includes(w.islandStyle)) {
      const radius = (w.islandStyle === 18 ? 1.63 : 1.366) * (1 + h.build * 0.00086 + h.waist * 0.00065)
      const height = waist + 0.61
      const gold = fabric({ ...w.colors.halter, color: w.colors.halter.trim, fabric: 'Satin' })
      gold.vertexColors = false
      gold.metalness = 0.48
      ribbon(
        88,
        4,
        (u, v) =>
          vec(
            Math.sin(2 * Math.PI * u) * radius,
            height + v * 0.13,
            0.3 + Math.cos(2 * Math.PI * u) * radius * 0.74,
          ),
        gold,
        1,
      )
      const buckle = add(
        new T.TorusGeometry(0.109, 0.021, 8, 32),
        metal,
        1,
        vec(0, height + 0.065, 0.33 + radius * 0.74),
        w.bottom,
      )
      buckle.scale.x = 1.6
    }
    ribbon(
      54,
      9,
      (u, v) => {
        const phi = u * 2 * Math.PI
        const body = 1 + h.build * 0.00082 + h.hips * 0.00068 * (1 - v) + h.waist * 0.00055 * v
        return vec(
          Math.sin(phi) * (1.36 - 0.26 * v) * body,
          waist - 0.95 + v * 1.42,
          0.265 + Math.cos(phi) * (0.917 - 0.19 * v) * body,
        )
      },
      inner,
      0,
    )
    return
  }
  const dress = meshes.get(w.dress)!,
    p = dress.geometry.attributes.position
  const tone = (c: string) => {
    const a = fabric({ ...s, color: c })
    a.vertexColors = false
    return a
  }
  // Sample the actual fitted surface, including its current waist and chest shape.
  function shell(y: number, angle: number, inner = 0) {
    let best = Infinity,
      x = 0,
      z = 0
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i) - 0.279
      const cost = (y - b) ** 2 + 4 * (1 - Math.cos(Math.atan2(a, c) - angle))
      if (cost < best) {
        x = a
        z = c
        best = cost
      }
    }
    const dist = Math.hypot(x, z) + inner
    return vec(dist * Math.sin(angle), y, 0.279 + dist * Math.cos(angle))
  }
  const yWaist = j[1].y + 0.735
  if (s.belt) {
    const belt = circle(48, (a) => shell(yWaist, a, 0.069)),
      path = new T.CatmullRomCurve3(belt, true)
    ribbon(84, 3, (u, v) => path.getPoint(u).add(vec(0, 0.17 * (v - 0.5), 0)), tone(s.trim), 1)
    const buckle = add(new T.TorusGeometry(0.103, 0.019, 8, 32), metal, 1, belt[0], w.dress)
    buckle.scale.x = 1.55
  }
  if (w.dress === 'gown' && [14, 16].includes(w.islandStyle)) {
    const side = w.islandStyle === 14 ? -1 : 1
    // A bias-cut panel goes over one shoulder and joins the top edge at front and back.
    const bust = j[1].y + 2.64 + 0.0014 * h.chest + 0.0025 * h.torso
    const shoulder = j[side > 0 ? 4 : 10]
    const span = Math.abs(shoulder.x) * 0.76
    const peak = shoulder.y + 0.502 + 0.0008 * h.build
    const front = 1.692 + 0.0016 * h.chest + 0.0014 * h.build + 0.0022 * h.posture
    const upper = tone(s.color)
    ribbon(
      65,
      16,
      (u, v) => {
        const a = (u - 0.5) * Math.PI,
          rise = Math.cos(a)
        const start = side * (v * 0.72 - 0.5)
        const end = side * (span + (v - 0.5) * 0.5)
        const x = start + (end - start) * rise
        const depth = Math.sin(a)
        const y = bust - 0.53 + v * 0.24 + rise ** 1.25 * (peak - bust + 0.59 - 0.18 * v)
        const z =
          shoulder.z +
          depth * (depth > 0 ? front - shoulder.z : 0.95 + shoulder.z) +
          0.035 * Math.sin(13 * v + 3 * u)
        return vec(x, y, z)
      },
      upper,
      1,
    )
  }
  if (s.sleeves || w.dress === 'osariya' || w.dress === 'gown') {
    for (const b of [4, 10]) {
      if (w.dress === 'gown' && [14, 16].includes(w.islandStyle)) continue
      const a = j[b],
        axis = j[b + 1].clone().sub(a).normalize(),
        x = vec(0, 0, 1).cross(axis).normalize(),
        z = x.clone().cross(axis).normalize()
      const off = w.dress === 'gown'
      if (!off) {
        const cap = add(
          new T.SphereGeometry(1, 36, 22),
          tone(['sari', 'osariya'].includes(w.dress) ? s.accent : s.color),
          b,
          a.clone().add(vec(b === 4 ? -0.009 : 0.009, -0.025, 0.01)),
          w.dress,
        )
        const radius = 0.54 + 0.00104 * h.arm + 0.00082 * h.build
        cap.scale.set(radius + 0.038, radius + 0.01, radius + 0.041)
      }
      ribbon(
        52,
        22,
        (u, v) => {
          const ang = u * Math.PI * 2,
            rise = off ? 1 : ramp(v / 0.35)
          const fit = 0.615 + 0.00107 * h.arm + 0.00087 * h.build
          const gathered =
            0.012 * Math.cos(ang * 8) +
            0.012 * Math.sin(v * 22 + ang) +
            0.014 * Math.exp(-((v - 0.966) ** 2) / 0.00029)
          const rad =
            fit * (1 - 0.145 * v + gathered) * (off ? 1.06 : 0.41 + 0.59 * Math.sin(Math.PI * 0.5 * rise))
          const dist = off
            ? 0.48 + v * 0.48
            : -0.64 + (1.88 + (['sari', 'osariya'].includes(w.dress) ? s.neckline * 0.0056 : 0)) * v
          const pt = a
            .clone()
            .addScaledVector(axis, dist)
            .addScaledVector(x, Math.sin(ang) * rad)
            .addScaledVector(z, Math.cos(ang) * rad * (off ? 1 : 1.12))
          if (!off) {
            pt.x -= (b === 4 ? 1 : -1) * 0.14 * (1 - ramp((v - 0.25) / 0.54))
            pt.y += 0.03 * (1 - rise)
          }
          return pt
        },
        tone(['sari', 'osariya'].includes(w.dress) ? s.accent : s.color),
        b,
      )
    }
  }
  if (w.dress === 'midi') {
    // Smooth cowl anchored to the fitted shoulders. Raise and lower its lip with the neckline control.
    const midY = j[1].y + 2.745 - 0.0021 * s.neckline + 0.0007 * h.chest + 0.0032 * h.torso
    const width = 0.817 + 0.00071 * h.shoulders + 0.00061 * h.build
    const midZ = 1.817 + 0.00165 * h.chest + 0.00128 * h.build + 0.00215 * h.posture + 0.00054 * h.ribs
    ribbon(
      56,
      20,
      (u, v) => {
        const f = (u - 0.5) * 2,
          spread = 1 - f * f
        const y = midY + (0.72 + 0.0016 * s.neckline) * f * f - 0.412 * spread * v + 0.03 * f
        const z =
          midZ -
          0.439 * f * f +
          spread *
            (0.046 * Math.sin(v * 11 + 0.6 + f * 0.54) + 0.028 * Math.cos(f * 6 + v * 3) - 0.144 * v * v) +
          0.285 * v * f * f
        return vec(f * width * (1 + 0.123 * v), y, z - 0.55 * f ** 6 - 0.075 * f * f)
      },
      tone(s.color),
      1,
    )
  }
  if (w.dress === 'wrap') {
    const path = Array.from({ length: 28 }, (_, i) => {
      const f = i / 27
      return shell(yWaist + 0.05 + f * 2.32, -1.14 + 1.75 * f, 0.088)
    })
    pipe(path, 0.038, tone(s.color), 1, w.dress)
  }
  if (['sari', 'osariya'].includes(w.dress)) {
    const os = w.dress === 'osariya',
      gold = tone(s.trim),
      cloth = tone(s.color)
    const top = j[4].y + 0.678,
      hipY = yWaist - 0.54
    const rail = (u: number) => {
      const aft = new T.CatmullRomCurve3([
        shell(hipY, -1.27 + u * 0.81, 0.126),
        shell(yWaist + 0.16, -0.82 + u * 0.74, 0.129),
        shell(yWaist + 0.81, -0.34 + u * 0.96, 0.133),
        shell(top - 1.76, -0.045 + u * 1.16, 0.148),
        shell(top - 1.11, 0.36 + u * 0.81, 0.131),
        vec(0.641 + u * 0.97, top - 0.33, 0.978),
        vec(0.617 + u * 1.016, top + 0.06 - u * 0.102, 0.19),
        vec(0.66 + u * 1.08, top - 0.32, -0.482),
        vec(0.62 + u * 1.22, top - 1.4, -0.812),
        vec(0.388 + u * 1.39, yWaist - 0.66, -1.355),
        vec(0.35 + u * 1.52, hipY - (os ? 2.45 : 3.65) + u * 0.55, -1.355),
      ])
      return aft
    }
    const curves = Array.from({ length: 41 }, (_, i) => rail(i / 40))
    const fn = (u: number, v: number) => {
      const q = curves[Math.round(u * 40)].getPoint(v)
      q.z += 0.045 * Math.cos(33 * u + v) * Math.cos(v * 3.36)
      return q
    }
    ribbon(40, 66, fn, cloth, 1)
    for (const u of [0, 1])
      pipe(
        Array.from({ length: 68 }, (_, i) => fn(u, i / 67)),
        0.047,
        gold,
        1,
        w.dress,
      )
    ribbon(40, 3, (u, v) => fn(u, 0.946 + v * 0.039).add(vec(0, 0, -0.018)), gold, 1)
    if (s.open) {
      const pin = fn(0.63, 0.56)
      pin.z += 0.188
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          petal = pin.clone().add(vec(0.098 * Math.sin(a), 0.098 * Math.cos(a), 0.025))
        add(new T.SphereGeometry(0.052, 10, 10), gold, 1, petal, w.dress)
      }
      add(new T.SphereGeometry(0.08, 16, 12), metal, 1, pin.clone().add(vec(0, 0, 0.054)), w.dress)
    }
    const pleats = Array.from({ length: 21 }, (_, i) => shell(hipY, -0.22 + i * 0.034, 0.055))
    ribbon(
      40,
      24,
      (u, v) => {
        const q = pleats[Math.round(u * 20)].clone()
        q.y -= v * (hipY - j[9].y - 0.48)
        q.z += Math.cos(u * 51) * 0.074 + v * 0.29
        q.x += (u - 0.5) * v * 0.72
        return q
      },
      tone(s.accent),
      0,
    )
    if (os) {
      const bell = circle(90, (a) => shell(hipY + 0.11, a, 0.09))
      ribbon(
        90,
        8,
        (u, v) => {
          const a = u * 2 * Math.PI,
            rad = v * (0.334 + 0.082 * Math.cos(a * 22))
          return bell[Math.round(u * 90) % 90]
            .clone()
            .add(
              vec(
                rad * Math.sin(a),
                -(0.655 + 0.19 * Math.sin(a + 0.45)) * v + 0.032 * Math.sin(a * 25),
                rad * Math.cos(a),
              ),
            )
        },
        tone(s.accent),
        0,
      )
      ribbon(
        90,
        4,
        (u, v) => {
          const a = u * Math.PI * 2,
            t = 0.89 + v * 0.124,
            rad = t * (0.346 + 0.082 * Math.cos(a * 22))
          return bell[Math.round(u * 90) % 90]
            .clone()
            .add(
              vec(
                rad * Math.sin(a),
                -(0.655 + 0.19 * Math.sin(a + 0.45)) * t + 0.032 * Math.sin(a * 25),
                rad * Math.cos(a),
              ),
            )
        },
        gold,
        0,
      )
      pipe(bell, 0.045, gold, 0, w.dress, true)
    }
  }
}
