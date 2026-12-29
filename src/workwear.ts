import type { FitShell } from './fitShell'
import { pattern, support } from './pattern'
import * as T from 'three'
import { type Look, clamp } from './catalog'
import { vec, ramp, TailorRig } from './rig'
import { fabric } from './material'
import { weave } from './weave'
import { schoolDress } from './island'

const { sin, cos, abs, PI, pow } = Math
// Sample the outermost front surface once in bind coordinates. Project small
// trimmings to the actual shirt, without guessing chest or waist depth.
function frontSurface(g: T.BufferGeometry) {
  const p = g.attributes.position,
    tri = g.index!.array
  const N = 113,
    H = 165,
    M = N * H,
    F = new Float32Array(M).fill(-5)
  const ix = (i: number) => p.getX(i) * 30 + 56,
    iy = (i: number) => p.getY(i) * 29
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2],
      ax = ix(a),
      ay = iy(a),
      bx = ix(b),
      by = iy(b),
      cx = ix(c),
      cy = iy(c)
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (abs(det) < 0.000001) continue
    for (
      let y = Math.max(0, Math.ceil(Math.min(ay, by, cy)));
      y <= Math.min(H - 1, Math.max(ay, by, cy));
      y++
    )
      for (
        let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx)));
        x <= Math.min(N - 1, Math.max(ax, bx, cx));
        x++
      ) {
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det,
          v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det,
          w = 1 - u - v
        if (Math.min(u, v, w) >= -0.0001)
          F[y * N + x] = Math.max(F[y * N + x], p.getZ(a) * u + p.getZ(b) * v + p.getZ(c) * w)
      }
  }
  return (x: number, y: number) => {
    const ix = Math.round(clamp(x * 30 + 56, 0, N - 1)),
      iy = Math.round(clamp(y * 29, 0, H - 1))
    let d = F[iy * N + ix]
    for (let t = 1; t <= (d < 0.2 ? 10 : 2); t++)
      for (let dy = -t; dy <= t; dy++)
        for (let dx = -t; dx <= t; dx++) {
          if (ix + dx < 0 || ix + dx >= N || iy + dy < 0 || iy + dy >= H) continue
          d = Math.max(d, F[(iy + dy) * N + ix + dx] - 0.015 * Math.hypot(dx, dy))
        }
    return Math.max(0.65, d)
  }
}

export function tailoring(r: TailorRig, l: Look, meshes: Map<string, T.SkinnedMesh>, fit?: FitShell) {
  const w = l.wear,
    separate = !w.dress && w.bottom === 'skirt' && w.colors.skirt.custom,
    k = separate ? 'skirt' : w.dress || w.top
  if (!separate && !schoolDress(k) && k !== 'scrub') return
  if (k === 'scrub' && w.layer) return
  const s = w.colors[k],
    ward = k === 'ward',
    school = k === 'college' || separate,
    both = school || ward
  const j = r.joints,
    h = l.shape
  const shirt = meshes.get(separate ? w.top : k)!.geometry
  const front = frontSurface(shirt)
  const surface = (color: string, pattern = false) => {
    const m = fabric({ ...s, color })
    m.vertexColors = false
    if (pattern) weave(m, s, false, false, true)
    return m
  }
  const cloth = surface(s.color, true),
    trim = surface(s.trim),
    lining = surface(s.accent)
  const place = (g: T.BufferGeometry, m: T.Material, bone: number, p: T.Vector3 = vec()) =>
    r.place(new T.Mesh(g, m), bone, p, k) as T.Mesh
  function panel(
    nx: number,
    ny: number,
    get: (u: number, v: number) => T.Vector3,
    mat: T.Material,
    bone = 1,
    skinned = false,
  ) {
    const xyz: number[] = [],
      uv: number[] = [],
      ids: number[] = [],
      bw: number[] = [],
      bi: number[] = []
    for (let b = 0; b <= ny; b++)
      for (let a = 0; a <= nx; a++) {
        const u = a / nx,
          v = b / ny,
          pt = get(u, v),
          index = b * (nx + 1) + a
        xyz.push(pt.x, pt.y, pt.z)
        uv.push(u * 2, v * 2)
        if (skinned) {
          const top = 1 - ramp((waist - pt.y + 0.07) / 1.43),
            f = ramp((0.12 - pt.y) / 3) * 0.315
          const side = 0.5 + 0.45 * clamp(pt.x / 1.54, -1, 1)
          bi.push(1, 0, 7, 13)
          bw.push(top, 1 - top - f, f * side, f * (1 - side))
        }
        if (a && b) ids.push(index - nx - 2, index - nx - 1, index, index - nx - 2, index, index - 1)
      }
    const g = new T.BufferGeometry()
    g.setIndex(ids)
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('cutPosition', g.attributes.position.clone())
    g.computeVertexNormals()
    if (!skinned) {
      place(g, mat, bone)
      return
    }
    const dress = r.bind({ ...r.geo, bones: new Uint8Array(bi), weights: new Float32Array(bw) }, g, mat, k)
    dress.userData.drape = true
    return g
  }
  if (both && !separate)
    for (const b of [4, 10]) {
      const o = j[b],
        axis = j[b + 1].clone().sub(o).normalize(),
        x = vec(0, 0, 1).cross(axis).normalize(),
        z = axis.clone().cross(x)
      const rad = clamp(0.522 + 0.00099 * h.arm + 0.00094 * h.build, 0.422, 0.742)
      const cuff = (u: number, v: number) => {
        const a = 2 * PI * u,
          t = 1.06 + 0.144 * v
        const rolled = ramp((v + 0.34) / 0.5)
        const tuck = Math.exp(-(((v + 0.53) / 0.29) ** 2))
        // Bury the upper end inside the fitted sleeve. Matching a short
        // turned seam prevents a sawtooth edge at the shoulder.
        const inset = 0.2 * (1 - ramp((v + 4.48) / 1.22))
        const radius =
          rad *
          (1 -
            inset +
            0.023 * rolled -
            0.025 * tuck +
            0.015 * cos(5 * a + 0.51 * v) +
            0.009 * sin(11 * a + v * 0.78) +
            0.021 * ramp((-v - 2.21) / 0.93))
        return o
          .clone()
          .addScaledVector(axis, t + 0.29 + 0.013 * sin(3 * a + 0.15 * v))
          .addScaledVector(x, sin(a) * radius)
          .addScaledVector(z, cos(a) * radius * 1.058)
      }
      panel(84, 22, (u, v) => cuff(u, 7.23 * v - 6.23), cloth, b)
      // A narrow welt marks the join where the folded sleeve begins.
      panel(
        84,
        5,
        (u, v) => {
          const a = 2 * PI * u
          const roll = rad * (1.066 + 0.009 * cos(5 * a) + 0.015 * sin(PI * v))
          return o
            .clone()
            .addScaledVector(axis, 0.839 + 0.052 * v)
            .addScaledVector(x, sin(a) * roll)
            .addScaledVector(z, cos(a) * roll * 1.038)
        },
        surface(new T.Color(s.color).multiplyScalar(0.95).getStyle()),
        b,
      )
      // Turn the seam in, leaving a soft visible underside at the cuff.
      panel(
        84,
        4,
        (u, v) => {
          const a = u * 2 * PI,
            d = 0.044 * v
          return cuff(u, 1)
            .addScaledVector(x, -sin(a) * d)
            .addScaledVector(z, -cos(a) * d)
            .addScaledVector(axis, 0.016 * sin(v * PI))
        },
        cloth,
        b,
      )
      panel(
        84,
        6,
        (u, v) => {
          let p = cuff(u, v)
          return p.addScaledVector(x, sin(2 * PI * u) * 0.012).addScaledVector(z, cos(2 * PI * u) * 0.012)
        },
        ward ? trim : surface(new T.Color(s.color).multiplyScalar(0.94).getStyle()),
        b,
      )
    }
  const fitted = pattern(s, h, !separate)
  const waist = school ? fitted.waist : j[1].y + 0.74 + s.neckline * 0.0022
  const bound = school && s.custom ? support(meshes.get('form')!.geometry.attributes.position.array, s) : null
  const knee = j[8].y
  const hem = school ? fitted.hem : knee - 1.53 + s.hem * 0.0067
  const ease = 1 + 0.032 * s.cut
  const girth = clamp(1 + 0.00107 * h.waist + 0.00128 * h.build + 0.00035 * h.ribs, 0.79, 1.35) * ease
  const hip = clamp(1 + 0.00133 * h.hips + 0.00124 * h.build + 0.00042 * h.thigh, 0.75, 1.38) * ease
  const hipDepth = clamp(1 + 0.00102 * h.build + 0.001 * h.seat + 0.00042 * h.abdomen, 0.77, 1.36)
  const waistDepth = clamp(1 + 0.00118 * h.build + 0.00088 * h.abdomen + 0.00041 * h.waist, 0.78, 1.37)
  function flare(a: number, y: number) {
    const pt = flatPattern(a, y)
    const length = clamp((waist - y) / (waist - hem))
    const side = sin(a),
      rear = cos(a)
    // Gentle scalloping comes from the real fold phase, even on a plain
    // hem. It deforms both rows of topstitching and the turned seam.
    const bell = length ** 2 * (1 - 0.0024 * s.weight)
    pt.y += bell * (0.031 * sin(a * 5 + 0.33) + 0.018 * sin(a * 8 + 1.7) + 0.017 * cos(a * 11))
    const tension = ramp((waist - y) / 1.47) * (1 - 0.0025 * s.weight)
    const bias = 0.029 * sin(5 * a + 0.94 * length) + 0.013 * cos(a * 8 - 1.2 * length)
    const slack = 0.012 * (1 + cos(13 * a + sin(a * 3) + length * 1.08))
    const drag = tension * (bias * length + slack)
    pt.x += side * drag
    pt.z += rear * drag
    if (!fit || y < -1.83) return pt
    const dy = pt.z - 0.31,
      d = Math.hypot(pt.x, dy)
    const angle = Math.atan2(pt.x, dy)
    const r =
      fit.at(angle, y) * 0.32 +
      0.16 * (fit.at(angle + 0.073, y) + fit.at(angle - 0.073, y)) +
      0.18 * (fit.at(angle, y + 0.124) + fit.at(angle, y - 0.124))
    const ease = 0.068 + 0.016 * ramp((waist - y) / 0.44)
    const deficit = r + ease + 0.008 - d
    const shift = 0.5 * (deficit + Math.sqrt(deficit * deficit + 0.012)) * ramp((y + 1.83) / 0.92)
    const gain = 1 + shift / Math.max(0.38, d)
    pt.x *= gain
    pt.z = 0.31 + dy * gain
    return pt
  }
  function flatPattern(a: number, y: number) {
    const v = clamp((waist - y) / (waist - hem)),
      drop = ramp((waist - y) / 2.46)
    if (bound) {
      const n = s.pleats,
        phase =
          n * a + s.spacing * 0.018 * sin(4 * a) + 0.56 * sin(3 * a + 0.4) * v + 0.36 * v * sin(5 * a - 2 * v)
      const pleat =
        s.shape === 2
          ? pow(0.5 + 0.5 * cos(phase), 2.6)
          : s.shape === 3
            ? clamp(0.48 + 0.43 * sin(phase) - 0.18 * sin(phase * 2) + 0.11 * sin(phase * 3))
            : 0
      const drape = (0.95 - 0.0021 * s.weight) * ramp((waist - y) / 1.77)
      const fold =
        (s.shape === 2 || s.shape === 3
          ? (0.12 + 0.00096 * s.depth) * (1.12 - pleat + 0.12 * cos(2 * phase + 0.43))
          : 0.015 * sin(5 * a + v)) * drape
      const width = 1 + 0.00065 * s.waistEase
      const ease = 1 + 0.00114 * s.hipEase
      const flare = [0.018, 0.59, 0.32, 0.29, -0.096][s.shape] + 0.00272 * s.sweep + 0.0032 * s.opening
      const w0 = 1.425 * girth * width,
        d0 = 1.076 * waistDepth * width
      const X = w0 + (1.904 * hip * ease - w0) * drop + flare * v * v
      const Z = d0 + (1.375 * hipDepth * ease - d0) * drop + flare * v * v * 0.51
      const x = (X + fold) * sin(a),
        z = (Z + fold) * cos(a)
      const angle = Math.atan2(x, z),
        design = Math.hypot(x, z),
        uphold = Math.max(bound(angle, y) + fold * 0.64, drop * (1.28 + 0.53 * abs(sin(a))) + 0.086 * v),
        rad = 0.5 * (design + uphold + Math.hypot(design - uphold, 0.14))
      // Keep the waist inside the jacket. Release the pleats near its lowest button.
      const inset =
        separate && w.layer ? (0.193 + 0.107 * ramp((0.42 - cos(angle)) / 0.93)) * ramp((y + 1.32) / 1.66) : 0
      return vec((1 - inset) * rad * sin(angle), y, 0.385 - 0.125 * drop + (1 - inset) * rad * cos(angle))
    }
    const phase =
      a * (s.open && school ? 24 : school ? 16 : 12) + v * (0.48 * sin(a * 3) + 0.36 * cos(a * 5 + v * 2))
    const pleat = pow(0.5 + 0.5 * cos(phase), 3.27) - 0.08 * cos(phase * 2 + 0.43)
    const w0 = 1.42 * girth,
      d0 = 1.075 * waistDepth
    const X = w0 + (1.926 * hip - w0) * drop + (s.sweep * 0.0028 + (school ? 0.37 : 0.27)) * v * v
    const Z = d0 + (1.36 * hipDepth - d0) * drop + (0.19 + s.sweep * 0.00136) * v
    const fold = (school ? 0.139 : 0.076) * ramp(v * 7) * (1.2 - pleat) + 0.015 * sin(7 * a + v * 1.7) * v
    return vec((X + fold) * sin(a), y, 0.385 - 0.125 * drop + (Z + fold) * cos(a))
  }
  const pos = (x: number, y: number, off = 0.045) => vec(x, y, front(x, y) + off)
  if ((!separate && school && s.rolled) || (ward && !s.tucked) || (!both && s.rolled)) {
    const pockets = both ? [1] : [-1, 1]
    for (const d of pockets) {
      const bottom = both ? waist + 1.42 : 0.62 + j[1].y - 0.9
      const width = both ? 0.52 : 0.795,
        height = both ? 0.57 : 0.783
      const face = (u: number, v: number) => {
        const x = d * ((both ? 0.494 : 0.452) + width * u),
          y = bottom + height * v + (both ? 0.106 : 0.071) * abs(u - 0.5) * 2 * (1 - v)
        return pos(x, y, 0.035 + 0.032 * Math.sin(u * PI) * Math.sin(v * 2.35))
      }
      if (both || !s.tucked) {
        panel(17, 16, face, cloth)
        panel(
          17,
          3,
          (u, v) => face(u, 0.87 + 0.082 * v).add(vec(0, 0, 0.017)),
          both ? surface(new T.Color(s.color).multiplyScalar(0.85).getStyle()) : trim,
        )
        panel(
          17,
          2,
          (u, v) => face(u, 0.02 + 0.026 * v).add(vec(0, 0, 0.009)),
          both ? surface(new T.Color(s.color).multiplyScalar(0.75).getStyle()) : lining,
        )
      }
    }
  }
  if (!both) {
    for (const d of [-1, 1])
      panel(
        22,
        7,
        (u, v) => {
          const x = d * (0.679 * u - 0.006 * (1 - u)),
            y = j[2].y - 0.828 + u * 0.552 + (1 - v) * 0.112
          return pos(x, y, 0.081)
        },
        trim,
      )
  }
  if (both) {
    const edge = waist + 0.157 + 0.001 * s.band
    if (s.custom) {
      const band = (u: number, v: number) => {
        const a = u * PI * 2
        return flare(a, edge - v * (0.255 + s.band * 0.00162)).add(vec(0.018 * sin(a), 0, 0.018 * cos(a)))
      }
      panel(168, 5, band, trim, 1)
      panel(
        224,
        4,
        (u, v) => {
          const a = u * PI * 2
          return flare(a, hem + v * (0.12 + 0.0008 * s.seam)).add(vec(-0.016 * sin(a), 0, -0.016 * cos(a)))
        },
        cloth,
        0,
        true,
      )
    }
    const skirt = panel(224, 58, (u, v) => flare(u * PI * 2, edge + (hem - edge) * v), cloth, 0, true)
    panel(
      224,
      2,
      (u, v) => {
        let p = flare(u * PI * 2, hem + 0.066 + s.seam * 0.00049 + v * (0.018 + s.seam * 0.00009))
        p.x *= 1.004
        p.z = 0.27 + (p.z - 0.27) * 1.004
        return p
      },
      surface(s.custom ? s.stitch : new T.Color(s.color).multiplyScalar(0.84).getStyle()),
      0,
      true,
    )
    if (s.border !== 'Plain') {
      const rim = (h: number, width: number, m: T.Material) => {
        panel(
          240,
          4,
          (u, v) => {
            const a = u * PI * 2,
              y = hem + h + width * v + (s.border === 'Scallop' ? 0.038 * cos(a * 28) : 0)
            return flare(a, y).add(vec(0.019 * sin(a), 0, 0.019 * cos(a)))
          },
          m,
          0,
          true,
        )
      }
      const band = surface(s.trim)
      if (s.border === 'Gilt') {
        band.metalness = 0.54
        band.roughness = 0.31
      }
      rim(0.05, s.border === 'Gilt' ? 0.134 : 0.059, band)
      if (s.border === 'Double seam' || s.border === 'Pearls') rim(0.174, 0.037, lining)
    }
    // Removable bib and a separate pleated apron share the skirt's weights.
    if (ward && s.tucked) {
      panel(
        44,
        33,
        (u, v) => {
          const y = waist + 0.05 + v * (j[2].y - 1.26 - waist),
            x = (u - 0.5) * (1.59 + 0.27 * v)
          return pos(x, y, 0.079)
        },
        lining,
      )
      for (const d of [-1, 1])
        panel(
          5,
          24,
          (u, v) => {
            const y = j[2].y - 1.29 + 1.053 * v,
              x = (0.63 + 0.28 * u + 0.238 * v) * d
            return pos(x, y, 0.087)
          },
          lining,
        )
      panel(
        94,
        30,
        (u, v) => {
          const a = (u - 0.5) * 2.36,
            p = flare(a, waist + (hem + 0.76 - waist) * v)
          return p.add(vec(0.058 * sin(a), 0, 0.074 * cos(a)))
        },
        lining,
        0,
        true,
      )
    }
    if (s.belt) {
      const thick = ward ? 0.326 : 0.307 + s.beltSize * 0.00193
      panel(
        100,
        6,
        (u, v) => {
          const a = u * 2 * PI,
            y = waist + (v - 0.5) * thick
          const pt = flare(a, y)
          pt.x += (ward && s.tucked ? 0.09 : 0.048) * sin(a)
          pt.z += (ward && s.tucked ? 0.152 : 0.078) * cos(a)
          return pt
        },
        trim,
      )
      const metal = new T.MeshStandardMaterial({
        color: school ? '#d6d4c9' : '#d6cfc2',
        roughness: 0.32,
        metalness: 0.61,
      })
      const buckle = flare(school ? 0.28 : 0, waist)
      buckle.z += ward && s.tucked ? 0.176 : 0.099
      for (let d of [-1, 1]) {
        place(
          new T.BoxGeometry(0.036, thick * 0.97, 0.038),
          metal,
          1,
          buckle.clone().add(vec(d * 0.167, 0, 0)),
        )
        place(
          new T.BoxGeometry(0.37, 0.035, 0.038),
          metal,
          1,
          buckle.clone().add(vec(0, d * 0.47 * thick, 0)),
        )
      }
    }
    if (separate) return { skirt, hem, waist, front, pt: pos, cloth, panel }
    // Fitted shoulder collar and button placket.
    for (const d of [-1, 1])
      panel(
        16,
        18,
        (u, v) => {
          const x = d * (0.077 + 0.6 * u + 0.165 * v - 0.13 * u * v),
            y = j[2].y - 0.36 + 0.26 * u - v * (0.43 + 0.33 * u)
          return pos(x, y, 0.078 + 0.063 * sin(PI * v))
        },
        cloth,
      )
    if (ward) {
      // Inset facing at the collar and a narrow raised placket with topstitching.
      for (const side of [-1, 1]) {
        panel(
          35,
          3,
          (u, v) => {
            const x = side * (0.242 + 0.47 * u - 0.018 * v),
              y = j[2].y - 0.79 - 0.07 * u + 0.025 * v
            return pos(x, y, 0.109)
          },
          trim,
        )
        if (!s.tucked)
          panel(
            4,
            64,
            (u, v) => {
              const x = side * (0.078 + 0.016 * u),
                y = waist + 0.19 + v * 2.73
              return pos(x, y, 0.046)
            },
            trim,
          )
      }
    }
    if ((ward && !s.tucked) || (school && w.tie === 'None')) {
      for (let i = 0; i < 4; i++) {
        const y = waist + 0.48 + i * 0.674
        const m = place(
          new T.CylinderGeometry(0.067, 0.067, 0.035, 18),
          surface('#e6e6eb'),
          1,
          pos(0, y, 0.041),
        )
        m.rotation.x = PI / 2
      }
    }
    if (ward && s.rolled) {
      const hair = meshes.get(l.hair)!.geometry.attributes.position
      let y = 0
      for (let i = 0; i < hair.count; i++) y = Math.max(y, hair.getY(i))
      // Folded headpiece follows the chosen hair volume and the head joint.
      const brim = (u: number, v: number) => {
        const a = (u - 0.5) * 2.57,
          rad = (l.hair === 'coils' ? 1.12 : 0.84) + 0.126 * v
        return vec(
          sin(a) * rad,
          y - 0.417 + 0.492 * v + 0.077 * cos(a * 2),
          j[3].z + 0.09 + (rad - 0.051) * cos(a) - 0.139 * v,
        )
      }
      const white = surface('#e6e8ef')
      panel(50, 12, brim, white, 3)
      panel(50, 3, (u, v) => brim(u, 0.78 + 0.092 * v).add(vec(0, 0, 0.012)), trim, 3)
      panel(
        50,
        15,
        (u, v) => {
          const q = brim(u, 1)
          q.z -= 1.084 * v
          q.x *= 1 - 0.52 * v
          q.y += 0.155 * sin(PI * v) - 0.075 * v
          return q
        },
        white,
        3,
      )
      panel(
        42,
        10,
        (u, v) => {
          const q = brim(u, 1)
          q.z -= 1.084
          q.x *= 0.48
          q.y -= 0.075 + v * 0.3
          q.z += 0.152 * v
          return q
        },
        white,
        3,
      )
    }
    return { skirt, hem, waist, front, pt: pos, cloth, panel }
  }
  return { hem, waist, front, pt: pos, cloth, panel }
}
