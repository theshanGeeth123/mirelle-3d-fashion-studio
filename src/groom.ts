import type { HairMotion } from './wind'
import { Surface } from './surface'
import * as T from 'three'
import { vec, ramp, TailorRig } from './rig'
import type { Look } from './catalog'
import type { Geo } from './assets'
import { clamp } from './catalog'
const { sin, cos, PI } = Math
const tau = PI * 2
type V = T.Vector3
const Y = vec(0, 1, 0),
  X = vec(1, 0, 0)
function blend(p: V[], t: number) {
  const x = clamp(t) * (p.length - 1),
    i = Math.min(Math.floor(x), p.length - 2)
  return p[i].clone().lerp(p[i + 1], x - i)
}

// A batch of tapered, world-space fibres. The ribbon width is applied in
// view space to keep the fine strands visible when the head turns.
class Fibres {
  weights: number[] = []
  points: number[] = []
  edges: number[] = []
  normals: number[] = []
  shades: number[] = []
  triangles: number[] = []
  seed = 2871
  rand = () => (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296
  constructor(
    public look: Look,
    public center: V,
  ) {}
  add(path: V[], width: number, lum: number, root = 0.43, tip = 0.03, warp = 0.12) {
    const n = path.length,
      c = new T.Color(this.look.hairColor)
    const offset = this.rand(),
      h = this.look.shape
    const gain = 0.85 + 1.11 * offset ** 2
    c.multiplyScalar((0.42 + lum * 0.68) * gain)
    c.lerp(new T.Color('#f6d5af'), Math.min(0.32, offset ** 7 * (0.008 + h.highlights * 0.00063)))
    const phase = this.rand() * tau
    const d = vec(),
      normal = vec()
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1),
        p = path[i],
        j = this.points.length / 3
      const widthHere = width * (root + (1 - root) * ramp(t / 0.16)) * (1 - (1 - tip) * ramp((t - 0.6) / 0.4))
      d.copy(path[Math.min(n - 1, i + 1)])
        .sub(path[Math.max(0, i - 1)])
        .normalize()
      normal.copy(p).sub(this.center)
      normal.y = Math.max(-0.3, normal.y * 0.67)
      normal
        .normalize()
        .addScaledVector(d, -0.84 * normal.dot(d))
        .normalize()
      normal.x += warp * cos(phase + 2.7 * t)
      normal.z += warp * sin(phase + 4.2 * t)
      normal.normalize()
      const b =
        (1 - h.root * 0.006 * ramp(1 - t / 0.66)) * (0.84 + 0.17 * cos(phase + 8 * t)) * (0.62 + lum * 0.62)
      for (const s of [-1, 1]) {
        this.points.push(p.x, p.y, p.z)
        this.normals.push(normal.x, normal.y, normal.z)
        this.edges.push(d.x, d.y, d.z, s * widthHere)
        this.shades.push(c.r * b, c.g * b, c.b * b)
      }
      if (i) this.triangles.push(j - 2, j - 1, j, j, j - 1, j + 1)
    }
  }
  attach(r: TailorRig, movement?: HairMotion) {
    if (!this.points.length) return
    const g = new T.BufferGeometry()
    for (const [k, a] of [
      ['position', this.points],
      ['normal', this.normals],
      ['color', this.shades],
      ['edge', this.edges],
    ] as const)
      g.setAttribute(k, new T.Float32BufferAttribute(a, k === 'edge' ? 4 : 3))
    if (this.look.shape.age > 49) {
      const color = g.getAttribute('color')
      for (let i = 0; i < color.count; i += 2) {
        const silver =
          ((0.25 * (this.look.shape.age - 49)) / 51) * (0.5 + 0.5 * Math.sin(Math.floor(i / 38) * 9.45))
        for (let j = i; j < i + 2; j++)
          color.setXYZ(
            j,
            color.getX(j) + 0.33 * silver,
            color.getY(j) + 0.31 * silver,
            color.getZ(j) + 0.27 * silver,
          )
      }
    }
    if (this.weights.length) g.setAttribute('give', new T.Float32BufferAttribute(this.weights, 1))
    const swing = {
      value: new T.Vector2(),
    }
    g.setIndex(this.triangles)
    const m = new T.MeshPhysicalMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.465,
      specularIntensity: this.look.hair === 'coils' ? 0.11 : 0.18,
      envMapIntensity: 0.82,
    })
    m.onBeforeCompile = (s) => {
      if (movement)
        Object.assign(s.uniforms, {
          lockOffset: movement.rails,
          contactMap: movement.depth,
          mapFrame: movement.extent,
          movingArms: movement.arms,
          hairActive: movement.enabled,
          fallProfile: movement.fallProfile,
          gravityFall: movement.drape,
        })
      s.vertexShader =
        'varying vec3 strandAxis; attribute vec4 edge;\n' +
        (movement ? hairVertex : '') +
        s.vertexShader
          .replace(
            '#include <begin_vertex>',
            movement
              ? '#include <begin_vertex>\n if(hairActive>.5 && position.y<fallProfile.x) transformed=fall(position);'
              : '#include <begin_vertex>',
          )
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
    vec3 strandTangent=edge.xyz;
    #ifdef USE_SKINNING
      mat4 fibreSkin=skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW;
      strandTangent=(bindMatrixInverse*fibreSkin*bindMatrix*vec4(strandTangent,0.)).xyz;
    #endif
    strandAxis=normalize((modelViewMatrix*vec4(strandTangent,0.)).xyz);vec2 flow=strandAxis.xy;
    mvPosition.xy+=edge.w*vec2(flow.y,-flow.x)/max(.001,length(flow));
    gl_Position=projectionMatrix*mvPosition;`,
          )
      s.fragmentShader =
        'varying vec3 strandAxis;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `vec3 strandDir=normalize(strandAxis);
       vec3 eyeDir=normalize(vViewPosition);
       vec3 hairH=normalize(eyeDir+vec3(-.5,.67,.54));
       float lobe=exp(-44.*pow(abs(dot(strandDir,hairH)-.135),2.));
       float glint=exp(-65.*pow(abs(dot(strandDir,hairH)+.16),2.));
       float edgeLight=1.-clamp(abs(dot(normal,eyeDir)),0.,1.);
       vec3 reflected=normalize(eyeDir+vec3(.72,.66,-.16));
       float rim=exp(-31.*pow(abs(dot(strandDir,reflected)+.06),2.));
       outgoingLight=outgoingLight*.973+(.0007+.036*lobe+.017*glint)*vec3(1.,.91,.79)*(.43+.58*edgeLight);
       outgoingLight+=vec3(.034,.031,.026)*rim*(.19+.81*edgeLight*edgeLight);
       #include <opaque_fragment>`,
        )
    }
    m.customProgramCacheKey = () => (movement ? 'falling-12' : 'pinned-12')
    r.place(new T.Mesh(g, m), 3, vec(), this.look.hair)
  }
}

// Follow the morphed hairline in both updos. The rest coordinates correspond
// to the centre part, frontal ridge, temples and sideburn of the fitted cap.
const line = [
  [0, 7.339, 1.261],
  [0.1, 7.329, 1.252],
  [0.188, 7.323, 1.245],
  [0.247, 7.311, 1.229],
  [0.331, 7.284, 1.208],
  [0.394, 7.251, 1.179],
  [0.464, 7.187, 1.133],
  [0.526, 7.088, 1.081],
  [0.587, 6.944, 1.007],
  [0.631, 6.764, 0.915],
  [0.662, 6.569, 0.788],
]
// Guide curves follow the skull to the nape. Each point is fitted to the
// individual scalp before interpolating the neighbouring guide strands.
const up = [
  [
    [0, 7.52, 1.15],
    [0, 7.705, 0.83],
    [0, 7.78, 0.44],
    [0, 7.729, 0.086],
    [0, 7.53, -0.23],
    [0, 7.26, -0.49],
  ],
  [
    [0.31, 7.58, 0.95],
    [0.32, 7.64, 0.75],
    [0.314, 7.69, 0.45],
    [0.3, 7.65, 0.1],
    [0.23, 7.49, -0.21],
    [0.14, 7.27, -0.485],
  ],
  [
    [0.462, 7.39, 1.03],
    [0.56, 7.474, 0.759],
    [0.575, 7.521, 0.42],
    [0.551, 7.52, 0.103],
    [0.43, 7.39, -0.212],
    [0.19, 7.22, -0.48],
  ],
  [
    [0.577, 7.27, 0.957],
    [0.65, 7.34, 0.68],
    [0.664, 7.362, 0.4],
    [0.654, 7.319, 0.086],
    [0.558, 7.25, -0.21],
    [0.245, 7.165, -0.474],
  ],
  [
    [0.665, 7.095, 0.85],
    [0.724, 7.05, 0.68],
    [0.75, 7.04, 0.4],
    [0.721, 7.04, 0.112],
    [0.638, 7.031, -0.159],
    [0.281, 7.11, -0.452],
  ],
  [
    [0.682, 6.775, 0.821],
    [0.727, 6.734, 0.659],
    [0.75, 6.773, 0.321],
    [0.72, 6.825, 0.049],
    [0.604, 6.882, -0.196],
    [0.297, 7.025, -0.449],
  ],
  [
    [0.678, 6.583, 0.735],
    [0.736, 6.596, 0.55],
    [0.737, 6.654, 0.332],
    [0.686, 6.62, 0.03],
    [0.598, 6.646, -0.19],
    [0.288, 6.871, -0.402],
  ],
]
const rootIndex = [0, 2, 4, 6.65, 8, 9, 10]
function updo(f: Fibres, fit: (x: number, y: number, z: number) => V, r: TailorRig) {
  const rnd = f.rand
  for (const side of [-1, 1]) {
    const point = ([x, y, z]: number[]) => fit(side * x, y, z)
    const edge = line.map(point)
    const cap = up.map((p, i) => [blend(edge, rootIndex[i] / 10), ...p.map(point)])
    for (let a = 0; a < 322; a++) {
      const t = clamp((a + rnd()) / 322)
      const section = Math.min(5, Math.floor(t * 6))
      const k = t * 6 - section
      const edgeT = (rootIndex[section] * (1 - k) + rootIndex[section + 1] * k) / 10
      const start = blend(edge, edgeT)
      // Sweep the roots towards the crown under the outer ponytail shell.
      const inset = ramp((t - 0.25) / 0.45)
      start.x -= side * inset * 0.028
      start.y += inset * 0.051
      start.z -= inset * 0.086
      const rise = rnd(),
        lift =
          0.01 +
          0.021 * rise +
          0.014 * (0.5 + 0.5 * cos(18 * t + side * 0.8)) +
          0.019 * (rnd() > 0.969 ? 1 : 0)
      const radial = vec(start.x * 1.75, (start.y - f.center.y) * 0.71, start.z - f.center.z).normalize()
      const retreat = vec(
        side * (0.13 + 0.15 * sin(12 * t)) * Math.min(1, t * 5),
        0.7 - 0.64 * t,
        -0.44 - 0.33 * t,
      )
      const pts = [
        start
          .clone()
          .addScaledVector(retreat, -0.018 - 0.033 * rnd())
          .addScaledVector(radial, -0.004 + 0.016 * rnd()),
      ]
      pts.push(start.clone().addScaledVector(radial, 0.005 + 0.029 * rise))
      for (let i = 1; i < 7; i++) {
        const p = cap[section][i].clone().lerp(cap[section + 1][i], k)
        const n = p
          .clone()
          .sub(f.center)
          .multiply(vec(1.82, 0.77, 1))
          .normalize()
        const swing = 0.019 * sin((2.7 * i) / 6 + side * 0.4 + 6 * t)
        p.addScaledVector(n, lift * (i === 6 ? 0.38 : 1) + 0.006 * sin(1.1 * i + 9 * t))
        p.x += side * swing * ramp(t / 0.24)
        p.y -= 0.029 * sin(i * 0.32 + 3 * t)
        pts.push(p)
      }
      if (f.look.hair === 'bun') pts.push(r.joints[3].clone().add(vec(side * 0.19, 0.339, -1.084)))
      for (let j = 2; j < pts.length - 1; j++) pts[j].lerp(pts[j - 1].clone().lerp(pts[j + 1], 0.5), 0.19)
      const path = new T.CatmullRomCurve3(pts).getPoints(24)
      f.add(path, 0.00105 + 0.0022 * rnd(), 0.26 + 1.21 * rnd(), 0.04, 0.11)
      if (a % 6 === 0 && t < 0.915) {
        const p = pts[0]
          .clone()
          .addScaledVector(retreat, -0.029 - 0.035 * rnd())
          .addScaledVector(radial, 0.017)
        const m = pts[1].clone().addScaledVector(radial, 0.022)
        m.x += side * (rnd() * 0.081 - 0.019)
        f.add(
          new T.CatmullRomCurve3([p, m, pts[2]]).getPoints(9),
          0.0013 + 0.0017 * rnd(),
          1.04,
          0.006,
          0.016,
        )
      }
    }
    // Short swept hairs crossing the hairline, with no flat edge at the temples.
    for (let i = 0; i < 41; i++) {
      const t = 0.07 + 0.66 * rnd(),
        root = blend(edge, t)
      const tip = blend(edge, clamp(t + 0.055 + 0.074 * rnd()))
      root.y -= 0.002 + 0.021 * rnd()
      root.z -= 0.021 + 0.017 * rnd()
      const mid = root
        .clone()
        .lerp(tip, 0.47)
        .add(vec(0.018 * side, -0.032 + 0.065 * rnd(), 0.008 + rnd() * 0.018))
      tip.add(vec(0.055 * side, 0.034, -0.055))
      f.add(
        new T.CatmullRomCurve3([root, mid, tip]).getPoints(8),
        0.00078 + 0.00094 * rnd(),
        0.48 + rnd(),
        0.018,
        0.27,
      )
    }
    // Sweep tapered baby hairs from temple to the hair behind the ear.
    for (let i = 0; i < 126; i++) {
      const t = rnd(),
        lift = rnd() * 0.058
      const root = blend(edge, 0.861 + 0.139 * t)
      const low = fit(side * 0.711, 6.544 + 0.066 * t, 0.564)
      const end = fit(side * 0.649, 6.496 + 0.087 * t, 0.152)
      const curve = new T.CatmullRomCurve3([
        root,
        root
          .clone()
          .lerp(low, 0.53)
          .add(vec(side * (0.034 + lift * 0.46), -0.048 + lift, 0.025)),
        low.clone().add(vec(side * (0.033 + lift * 0.37), -0.063 + lift * 1.4, 0)),
        end.clone().add(vec(side * 0.018, 0.017 + lift, -0.042)),
      ]).getPoints(14)
      f.add(curve, 0.0011 + rnd() * 0.0015, 0.32 + rnd() * 0.79, 0.08, 0.12)
    }
    // Fine, irregular wisps in front of the ear.
    for (let i = 0; i < 37; i++) {
      const phase = rnd(),
        start = blend(edge, 0.728 + phase * 0.261)
      const len = 0.144 + 0.201 * rnd() + (i < 3 ? 0.125 : 0)
      const lock = []
      for (let j = 0; j <= 18; j++) {
        const t = j / 18
        lock.push(
          start
            .clone()
            .add(
              vec(
                side * (t * (0.655 + phase * 0.071 - side * start.x) + 0.025 * sin(t * 6 + phase * 2.7)),
                0.021 - len * t,
                -0.017 + t * (0.882 - 0.23 * phase - start.z) + 0.042 * sin(t * 6.1 + phase * 2 * Math.PI),
              ),
            ),
        )
      }
      f.add(lock, 0.00086 + rnd() * 0.00156, 0.2 + rnd(), 0.86, 0.01)
    }
  }
  if (f.look.hair === 'bun') {
    const center = r.joints[3].clone().add(vec(0, 0.129, -1.015)),
      scale = 1 + f.look.shape.volume * 0.002
    for (let i = 0; i < 385; i++) {
      const a = (tau * i) / 385,
        rad = 0.432 + 0.054 * rnd() + 0.029 * sin(a * 7) + 0.025 * cos(a * 10.07),
        strand = []
      const lean = 0.39 + 0.065 * sin(a * 6)
      for (let k = 0; k <= 26; k++) {
        const p = (k * PI) / 26 - 1.18,
          q = a + p * lean
        const w = rad * scale * cos(p)
        strand.push(
          center.clone().add(vec(w * cos(q) * 1.14, w * sin(q) * 1.025, -0.97 * rad * sin(p) * scale)),
        )
      }
      f.add(strand, 0.0024 + rnd() * 0.008, 0.2 + rnd() * 1.2, 0.9, 0.34)
    }
  }
}

// Draw compact curls across the outer scalp. Seed the coils on the vertices
// of the curved cap only, excluding the flat alpha cards.
function coils(f: Fibres, p: T.BufferAttribute) {
  const rnd = f.rand
  for (let i = 0; i < 916; i++) {
    const root = vec().fromBufferAttribute(p, i)
    const n = root.clone().sub(f.center).normalize()
    const u = vec()
        .crossVectors(n, Math.abs(n.y) > 0.93 ? X : Y)
        .normalize(),
      v = vec().crossVectors(n, u)
    for (let j = 0; j < 2; j++) {
      const seed = root
        .clone()
        .addScaledVector(u, (rnd() - 0.5) * 0.13)
        .addScaledVector(v, (rnd() - 0.5) * 0.12)
      const phase = rnd() * tau,
        rad = 0.021 + rnd() * 0.049,
        span = 0.041 + rnd() * 0.082
      const pts: V[] = []
      for (let k = 0; k <= 13; k++) {
        const t = k / 13,
          a = phase + t * tau * 1.86
        pts.push(
          seed
            .clone()
            .addScaledVector(u, rad * cos(a))
            .addScaledVector(v, rad * sin(a))
            .addScaledVector(n, span * sin(PI * t) - 0.023),
        )
      }
      f.add(pts, 0.003 + 0.008 * rnd(), 0.24 + 0.91 * rnd(), 0.27, 0.43, 0.34)
    }
  }
}
export function groom(
  r: TailorRig,
  l: Look,
  src: Geo,
  geo: T.BufferGeometry,
  movement?: HairMotion,
  collision?: Surface,
) {
  const base = src.point
  const pos = geo.attributes.position as T.BufferAttribute
  const center = r.joints[3].clone().add(vec(0, 0.307, 0))
  const f = new Fibres(l, center)
  const head = (r.root.getObjectByName('form') as T.Mesh).geometry
  head.setAttribute('hairShade', new T.BufferAttribute(new Float32Array(head.attributes.position.count), 1))
  const fit = (x: number, y: number, z: number) => {
    let best = 1e9,
      idx = 0
    for (let j = 0; j < base.length; j += 3) {
      const d = (base[j] - x) ** 2 + (base[j + 1] - y) ** 2 + (base[j + 2] - z) ** 2
      if (d < best) {
        idx = j / 3
        best = d
      }
    }
    return vec().fromBufferAttribute(pos, idx)
  }
  if (l.hair === 'bun' || l.hair === 'pony') updo(f, fit, r)
  if (l.hair === 'bob') chinLayers(f, pos)
  if (l.hair === 'coils') coils(f, pos)
  if (l.hair === 'curls') curly(f, pos)
  if (['waves', 'straight', 'fringe', 'bob', 'braids'].includes(l.hair)) fittedFibres(f, src, pos)
  if (l.hair.startsWith('short')) {
    for (let i = 0; i < 2600; i++) {
      const ix = Math.floor((f.rand() * base.length) / 3)
      const q = vec().fromBufferAttribute(pos, ix),
        n = q.clone().sub(center).normalize()
      const d = vec(0.012 + f.rand() * 0.021, -0.041, -0.061)
      d.addScaledVector(n, -n.dot(d))
      const dist = 0.006 + 0.009 * f.rand(),
        offset = vec(f.rand() - 0.5, f.rand() - 0.5, f.rand() - 0.5).multiplyScalar(0.019)
      f.add(
        [0, 0.24, 0.5, 0.76, 1].map((t) =>
          q
            .clone()
            .add(offset)
            .addScaledVector(d, t)
            .addScaledVector(n, Math.sin(3.14 * t) * dist - 0.021 * t),
        ),
        0.00165,
        1.1 + f.rand() * 0.46,
      )
    }
  }
  if (['straight', 'waves', 'bob', 'fringe', 'braids'].includes(l.hair)) framing(f, src, pos)
  if (['straight', 'waves'].includes(l.hair)) {
    cascade(f, pos)
    parting(f, pos)
    if (l.shape.placement > 0 && collision) overShoulder(f, collision, fit)
    templeGrowth(f, r, geo)
  }
  if (l.hair === 'straight' || l.hair === 'waves') alignRoots(f, pos)
  if (['waves', 'straight', 'bun', 'pony'].includes(l.hair)) fineGrowth(f, r)
  f.attach(r, movement)
}
// Sixteen original guides. The lower strands taper into separate ringlets,
// keeping the radius, length and shape of each fitted lock independent.
function curly(f: Fibres, p: T.BufferAttribute) {
  const rnd = f.rand
  for (let group = 0; group < 15; group++) {
    const points = (c: number) =>
      Array.from(
        {
          length: 10,
        },
        (_, i) => vec().fromBufferAttribute(p, group * 30 + 3 * (9 - i) + c),
      )
    const sides = [0, 1, 2].map((i) => points(i))
    for (let lock = 0; lock < 4; lock++) {
      const t = (lock + 0.59) / 4
      const controls = Array.from(
        {
          length: 10,
        },
        (_, i) => {
          const a = blend(
            sides.map((pt) => pt[i]),
            t,
          )
          const center = sides[1][i]
          a.lerp(center, 0.22 * ramp((i - 4) / 4))
          if (i > 1 && i < 9)
            a.lerp(sides[1][i - 1].clone().lerp(sides[1][i + 1], 0.5), 0.38 * ramp((i - 2) / 4))
          return a
        },
      )
      const guide = new T.CatmullRomCurve3(controls).getPoints(32)
      const phase = lock * 0.83 + group * 2.49,
        spiral = 11 + rnd() * 4
      const elevation = 0.14 * rnd(),
        twist = 0.13 + rnd() * 0.06
      for (let j = 0; j < 19; j++) {
        const spread = 0.047 + rnd() * 0.076,
          w = rnd(),
          z = rnd() - 0.5
        const path = guide.map((v, i) => {
          const a = i / 32,
            k = ramp((a - 0.21) / 0.61),
            angle = phase + spiral * a + 0.29 * z
          const n = v.clone().sub(f.center)
          n.y = Math.max(-0.31, n.y * 0.67)
          n.normalize()
          const u = n.clone().cross(Y).normalize()
          const l = 1 - 0.79 * ramp((a - 0.66) / 0.34)
          return v
            .clone()
            .addScaledVector(u, (w - 0.5) * spread * l + k * twist * sin(angle))
            .addScaledVector(n, 0.036 * l + z * spread * l + k * twist * cos(angle))
            .addScaledVector(Y, k * (0.062 * cos(angle + 1.2) + elevation + z * 0.095))
        })
        f.add(path, 0.003 + rnd() * 0.0056, 0.73 * rnd() + 0.18, 0.37, 0.008, 0.11)
      }
    }
  }
}

// Follow iso-UV curves across the fitted cuts. Adjacency uses the original
// vertex IDs, so overlapping islands never connect into floating strands.
function fittedFibres(f: Fibres, src: Geo, p: T.BufferAttribute) {
  const rnd = f.rand,
    style = f.look.hair,
    uv = src.tex,
    tri = src.idx,
    turn = style === 'braids' ? 1 : 0
  const count = style === 'fringe' ? 385 : style === 'waves' || style === 'straight' ? 805 : 492
  const spans: Array<Array<number>> = Array.from(
    {
      length: count,
    },
    () => [],
  )
  for (let i = 0; i < tri.length; i += 3) {
    const u = uv[tri[i] * 2 + turn],
      v = uv[tri[i + 1] * 2 + turn],
      w = uv[tri[i + 2] * 2 + turn]
    const lo = Math.floor(count * Math.min(u, v, w)),
      hi = Math.min(count - 1, Math.floor(count * Math.max(u, v, w)))
    for (let k = Math.max(0, lo); k <= hi; k++) spans[k].push(i)
  }
  const n = src.id.length
  for (let k = 0; k < count; k++) {
    const x = (k + rnd()) / count,
      point = new Map<number, V>(),
      next = new Map<number, number[]>()
    for (const i of spans[k]) {
      let last = -1
      for (let b = 0; b < 3; b++) {
        const u = tri[i + b],
          v = tri[i + ((b + 1) % 3)],
          a = uv[2 * u + turn],
          c = uv[2 * v + turn]
        if (a < x === c < x) continue
        const id = Math.min(u, v) * n + Math.max(u, v)
        if (!point.has(id)) {
          point.set(
            id,
            vec()
              .fromBufferAttribute(p, u)
              .lerp(vec().fromBufferAttribute(p, v), (x - a) / (c - a)),
          )
          next.set(id, [])
        }
        if (last >= 0) {
          next.get(id)!.push(last)
          next.get(last)!.push(id)
        }
        last = id
      }
    }
    const done = new Set<number>()
    for (const [id, hops] of next) {
      if (hops.length !== 1 || done.has(id)) continue
      let node = id
      const path: V[] = []
      while (!done.has(node)) {
        done.add(node)
        const q = point.get(node)!
        if (!path.length || path[path.length - 1].distanceToSquared(q) > 0.0019) path.push(q)
        const other = next.get(node)!.find((i) => !done.has(i))
        if (other === undefined) break
        node = other
      }
      if (path.length < 5) continue
      if (path[0].y < path[path.length - 1].y) path.reverse()
      const curve = new T.CatmullRomCurve3(path)
      const length = curve.getLength()
      if (length < 0.39) continue
      const a = curve.getPoints(Math.min(28, Math.ceil(length * 12)))
      const rise = 0.004 + 0.015 * rnd() + 0.022 * rnd() ** 9,
        variation = 0.007 + Math.abs(sin(47 * x)) * 0.014
      const fly = rnd() ** 6,
        loose = rnd()
      for (let i = 0; i < a.length; i++) {
        const t = i / (a.length - 1)
        const r = a[i].clone().sub(f.center)
        r.y = Math.max(-0.23, r.y * 0.84)
        r.normalize()
        const spread = ramp(t / 0.36) * (1 - 0.52 * ramp((t - 0.71) / 0.29))
        a[i].addScaledVector(
          r,
          spread * (rise + variation * sin(4.7 * t + x * 82) + 0.031 * fly * sin(3 * t)),
        )
        if (style !== 'braids') {
          const end = ramp((t - 0.77) / 0.23)
          a[i].y -= 0.124 * end * loose
          a[i].x += 0.041 * end * sin(22 * x + sideAngle(a[i]))
        }
      }
      f.add(a, 0.00094 + 0.00287 * rnd(), 0.3 + 0.83 * rnd(), 0.22, 0.015)
    }
  }
}
function sideAngle(p: V) {
  return Math.atan2(p.x, p.z)
}

// Hairline and face framing guides in skull space. Use the morphed frontal
// ridge and temples, so brow position, head size and parting can vary together.
function framing(f: Fibres, src: Geo, p: T.BufferAttribute) {
  const h = f.look.shape,
    style = f.look.hair
  const long = style === 'waves' || style === 'straight',
    fringe = style === 'fringe'
  const rand = f.rand,
    vol = 1 + h.volume * 0.0013,
    phase = style === 'waves' ? 1 : 0
  const whorl = h.part * 0.0015
  function pin(x: number, y: number, z: number) {
    const q = vec()
    let total = 0
    for (let i = 0; i < src.id.length; i++) {
      const px = src.point[3 * i] - x,
        py = src.point[3 * i + 1] - y,
        pz = src.point[3 * i + 2] - z
      const d = px * px + py * py + pz * pz
      if (d > 0.23) continue
      const w = 1 / (0.008 + d) ** 2
      q.x += p.getX(i) * w
      q.y += p.getY(i) * w
      q.z += p.getZ(i) * w
      total += w
    }
    return total ? q.multiplyScalar(1 / total) : vec(x, y, z)
  }
  for (const side of [-1, 1]) {
    const edge = [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.61, 0.71, 0.78].map((x, i) => {
      const y = 7.225 + 0.024 * sin(i * 1.1) - 0.76 * x * x
      const q = pin(side * x, y, 1.34 - 0.58 * x * x)
      q.z += 0.023
      return q
    })
    if (!fringe)
      for (let i = 0; i < 162; i++) {
        const t = (long ? 0.54 : 0) + rand() * (long ? 0.421 : 0.925),
          a = blend(edge, t),
          b = blend(edge, t + 0.068)
        const loose = rand() ** 2
        const off = vec(0.009 * side, -0.022 * loose, 0.009 * loose)
        const m = a.clone().lerp(b, 0.45).add(off)
        const end = b.clone().add(vec(side * 0.036, 0.078, 0.0))
        const path = new T.CatmullRomCurve3([a.clone().add(vec(0, -0.018, 0.003)), m, end]).getPoints(7)
        f.add(path, 0.0007 + rand() * 0.00097, 0.36 + rand() * 0.7, 0.01, 0.05)
      }
    if (fringe) {
      for (let i = 0; i < 133; i++) {
        const q = pin((side * (i + 0.36)) / 211, 6.86, 1.41)
        const z = rand() * 0.043,
          x = q.x
        const len = 0.018 + rand() ** 2 * 0.051 + 0.011 * sin(35 * x)
        f.add(
          new T.CatmullRomCurve3([
            q.clone().add(vec(-side * 0.025, 0.15, z)),
            q.clone().add(vec(0, 0.017, z + 0.035)),
            q.clone().add(vec(0.018 * sin(38 * x), -len, z)),
          ]).getPoints(8),
          0.0022 + rand() * 0.004,
          0.44 + rand() * 0.74,
          0.11,
          0.01,
        )
      }
    }
    if (!long) continue
    const origin = pin(0, 7.35, 1.29),
      peak = pin(0.28 * side, 7.53, 1.24),
      arch = pin(side * 0.62, 7.28, 1.14)
    const temple = pin(0.79 * side, 6.79, 1.06),
      cheek = pin(1.03 * side, 6.29, 0.82)
    const end = pin(side * (1.15 + 0.17 * phase), 5.62, 0.48)
    for (let g = 0; g < 15; g++) {
      const lane = g / 14,
        swing = 0.054 * rand() + 0.035,
        whisp = rand(),
        longSide = side < 0 ? 1 : 0
      const root = origin
        .clone()
        .add(vec(-side * (0.025 + 0.016 * rand()), 0.21 * lane + 0.017 * sin(15 * lane), -0.48 * lane))
      const size = (1 + h.length * 0.0016) * (0.7 + 0.66 * rand())
      const flow = [
        root,
        peak.clone().add(vec(0.026 * side, 0.028 + lane * 0.1 + 0.021 * longSide, 0.048 - 0.47 * lane)),
        arch
          .clone()
          .add(
            vec(side * (0.031 + 0.16 * lane), 0.063 + 0.112 * lane + 0.036 * longSide, 0.087 - 0.46 * lane),
          ),
        temple.clone().add(vec(side * (0.004 + 0.06 * lane), 0.026, 0.081 - 0.45 * lane)),
        cheek.clone().add(vec(side * (-0.044 + 0.105 * lane + 0.042 * phase), 0.08, 0.086 - 0.412 * lane)),
        end.clone().add(vec(side * (0.007 + 0.068 * lane), 0.16, 0.067 - 0.25 * lane)),
      ]
      // Keep all face-framing bundles on a continuous, temple-to-nape arc.
      const loose = g === 0 && side < 0
      flow[5].z -= 0.215
      flow[5].x -= 0.093 * side
      flow.push(end.clone().add(vec(-side * 0.139, -0.396, -0.782)))
      flow.push(end.clone().add(vec(-side * (0.14 + 0.19 * lane), -0.91 * size, -1.25)))
      flow.push(end.clone().add(vec(-side * 0.24, -1.83 * size, -1.56)))
      const curve = flow[3].clone().lerp(flow[6], 0.61)
      flow[4].lerp(flow[3].clone().lerp(curve, 0.47), 0.72)
      flow[5].lerp(curve, 0.73)
      if (loose) {
        flow[4].x -= side * 0.048
        flow[4].z += 0.043
        flow[5].x -= side * 0.034
        flow[5].z += 0.059
      }
      const rail = new T.CatmullRomCurve3(flow).getPoints(35)
      for (let i = 0; i < 23; i++) {
        const spread = rand() - 0.5,
          u = rand() - 0.5,
          ls = rand(),
          tint = 0.44 + 0.46 * whisp + 0.57 * rand()
        const pts = rail.map((p, j) => {
          const t = j / 35,
            a = sin(t * PI),
            q = p.clone()
          const curl = 0.6 + phase * 0.64 + h.curl * 0.005
          q.x +=
            side *
              (spread * 0.076 + swing * a * sin(t * 10.9 + g * 0.28) * curl + 0.024 * sin(17 * t + u) * a) +
            whorl * 0.045
          q.y +=
            0.046 * spread +
            a * (0.037 * sin(15 * t + 0.23 * g) + 0.013 * u) -
            0.119 * ls * ramp((t - 0.74) / 0.26)
          q.z += 0.06 * u + (0.018 + 0.024 * whisp) * a * sin(10 * t + g * 0.13) + 0.03 * ls
          return q
        })
        f.add(pts, vol * (0.00143 + 0.00292 * rand()) * (loose ? 0.7 : 1), tint, 0.01, 0.012, 0.052)
      }
    }
  }
}

// The front falls use separate root-to-tip curves. Sample the actual dressed
// surface, including lapels, after the garment has been assembled.
function overShoulder(f: Fibres, surface: Surface, fit: (x: number, y: number, z: number) => V) {
  const h = f.look.shape,
    rand = f.rand
  for (const side of [-1, 1]) {
    const amount = ramp((h.placement - (side > 0 ? 50 : 0)) / 50)
    if (!amount) continue
    const origin = fit(side * 0.715, 6.905, 1.124)
    const curly = f.look.hair === 'waves'
    const size = (1 + h.length * 0.0027) * (side > 0 ? 0.935 : 1)
    for (let k = 0; k < Math.ceil(28 * amount); k++) {
      const bundle = (k + 0.5) / Math.ceil(28 * amount) - 0.5
      const end = 5.78 - size * (3.24 + rand() * 1.06 - 1.13 * bundle * bundle)
      const phase = rand() * 0.765 + bundle * 3.553 + side * 0.53
      const root = origin.clone().add(vec(side * (0.034 + bundle * 0.165), 0.121 * bundle, -0.171 * bundle))
      const path = [
        root,
        vec(side * (0.796 + 0.166 * bundle), 6.43, 0.924 - 0.18 * bundle),
        vec(side * (0.778 + 0.257 * bundle), 5.91, 0.691 - 0.147 * bundle),
      ]
      for (let y = 5.65; y >= end; y -= 0.222) {
        const t = (5.6 - y) / 4.1,
          wave = sin(y * (curly ? 4.27 : 1.8) + phase)
        const arch = ramp((5.72 - y) / 1.572)
        const sweep = ramp((3.72 - y) / 2.27)
        const x =
          0.765 +
          0.199 * arch +
          0.056 * sweep +
          bundle * (0.273 + 0.148 * arch - 0.203 * sweep) * (0.48 + 0.52 * amount) +
          (0.021 + 0.082 * Number(curly)) * wave -
          0.086 * side * t +
          0.081 * sin(2 * phase + 2.4 * t) * sweep +
          (0.038 + 0.051 * Number(curly)) * sin(phase * 4.6 + 3.18 * y) * ramp((5.21 - y) / 1.62)
        const z = surface.at(side * x, y)
        const height =
          0.078 +
          0.039 * cos(1.8 * phase + 4.1 * t) +
          0.029 * wave +
          0.018 * sweep +
          0.059 * ramp((y - 3.68) / 0.58)
        const depth = Math.max(0.574 - 0.13 * bundle, z + height + 0.013)
        path.push(vec(side * x, y, T.MathUtils.lerp(0.638 - 0.14 * bundle, depth, ramp((5.75 - y) / 0.762))))
      }
      const rail = new T.CatmullRomCurve3(path).getPoints(43)
      for (let n = 0; n < 32; n++) {
        const spread = rand() - 0.5,
          fly = rand() ** 5,
          depth = rand() - 0.5,
          tint = 0.407 + rand() * 0.911
        const points = rail.map((q, i) => {
          const u = i / 43
          const v = q
            .clone()
            .add(
              vec(
                spread * 0.083 * (1 - 0.56 * u) + 0.063 * fly * sin(i * 0.331 + phase),
                -0.231 * fly * u * u,
                depth * 0.117 + 0.022 * sin(phase + i * 0.367 + spread),
              ),
            )
          if (v.y < 5.18) {
            const diff = surface.at(v.x, v.y) + 0.043 + 0.042 * ramp((v.y - 3.9) / 0.58) - v.z
            v.z += 0.5 * (diff + Math.sqrt(diff * diff + 0.00048)) * ramp((5.18 - v.y) / 0.36)
          }
          return v
        })
        f.add(points, 0.00102 + 0.00151 * rand(), tint, 0.29, 0.008, 0.117)
      }
    }
  }
}

// Dress the back of a long hairstyle in separate, tapering clusters instead of
// cutting all of the guides off at the mesh's last edge. All guide points enter
// the same fitted back solver as the underlying mesh.
function cascade(f: Fibres, p: T.BufferAttribute) {
  const rand = f.rand,
    h = f.look.shape
  const curved = f.look.hair === 'waves'
  const field = new Float32Array(41 * 84).fill(9)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (z > 0 || y > 7.34 || y < -0.8) continue
    const b = Math.round(10 * (y + 0.8)),
      a = Math.round(20 + 12 * x)
    for (let k = Math.max(0, a - 3); k <= Math.min(40, a + 3); k++)
      for (let m = Math.max(0, b - 4); m <= Math.min(83, b + 4); m++) {
        const v = k + 41 * m
        field[v] = Math.min(field[v], z + 0.026 * Math.abs(m - b) + 0.014 * Math.abs(k - a))
      }
  }
  for (let a = 0; a <= 40; a++) {
    let last = -1.24
    for (let y = 83; y >= 0; y--) {
      const i = 41 * y + a
      if (field[i] > 8) field[i] = last
      else last = field[i]
    }
  }
  for (let j = 0; j < 6; j++) {
    const prev = field.slice()
    for (let a = 1; a < 40; a++)
      for (let y = 1; y < 83; y++) {
        const i = a + y * 41
        field[i] = 0.34 * prev[i] + 0.165 * (prev[i - 1] + prev[i + 1] + prev[i - 41] + prev[i + 41])
      }
  }
  const at = (x: number, y: number) => {
    const a = clamp(20 + x * 12, 1, 38.999),
      b = clamp((y + 0.8) * 10, 0, 82.999),
      k = Math.floor(a) + 41 * Math.floor(b)
    const u = a % 1,
      v = b % 1
    return (
      ((1 - u) * field[k] + u * field[k + 1]) * (1 - v) + ((1 - u) * field[k + 41] + u * field[k + 42]) * v
    )
  }
  const count = 44
  for (let g = 0; g < count; g++) {
    const lane = (2 * (g + 0.5)) / count - 1
    const length = 5.64 * (1 + 0.00265 * h.length) - Math.abs(lane) ** 1.7 * 1.12
    const phase = 4.82 * lane + 1.73 * sin(7.21 * lane) + rand() * 0.72
    const tail = 6.73 - length + (rand() - 0.6) * 0.87
    const end = Math.min(tail + 0.14, 3)
    const freq = curved ? 3.85 + 0.36 * sin(lane * 12) : 1.67
    const knots = []
    for (let j = 0; j <= 22; j++) {
      const t = j / 22,
        y = 6.73 + (end - 6.73) * t
      const body = ramp((t - 0.09) / 0.42)
      const width = (0.62 + 0.59 * body - 0.123 * ramp((t - 0.67) / 0.33)) * (1 + h.volume * 0.0009)
      const w = sin(freq * y + phase) + 0.27 * cos(phase + 3.28 * y)
      const x = lane * width + body * (curved ? 0.097 : 0.027) * w + 0.025 * sin(y * 2.21 + phase)
      const z =
        at(x, y) +
        0.038 -
        0.014 * sin(phase + 3.5 * y) -
        body * (0.096 + 0.071 * sin(phase + freq * y + 0.77))
      knots.push(vec(x, y, z))
    }
    const path = new T.CatmullRomCurve3(knots).getPoints(32)
    for (let i = 0; i < 21; i++) {
      const dx = rand() - 0.5,
        dz = rand() - 0.5,
        trail = rand() ** 4,
        fine = rand() * 5.9
      const v = path.map((q, j) => {
        const t = j / 32,
          b = ramp((t - 0.64) / 0.36)
        return vec(
          q.x + dx * (0.119 - 0.061 * b) + 0.022 * sin(11 * t + fine) + trail * 0.075 * sin(15 * t + phase),
          q.y - b * (trail * 0.43 + 0.12 * dz),
          q.z + dz * 0.111 + 0.022 * cos(18 * t + fine) - trail * 0.046,
        )
      })
      f.add(v, 0.00105 + 0.00212 * rand(), 0.42 + 0.94 * rand(), 0.041, 0.011, 0.051)
    }
  }
}

// Use the actual fitted surface at the part, including asymmetric head morphs.
// Interleave thin crossing hairs and a few short flyaways along the ridge.
function alignRoots(f: Fibres, p: T.BufferAttribute) {
  // Bound flyaways at the crown with a fitted height field. The short
  // front guides otherwise follow a round scalp even on a flatter part.
  const n = 68,
    H = new Float32Array(n * n)
  const bin = (a: number) => 31 + a * 19
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y < 6.77) continue
    const x = bin(p.getX(i)),
      z = bin(p.getZ(i))
    for (let a = Math.max(0, Math.round(x) - 6); a <= Math.min(n - 1, Math.round(x) + 6); a++)
      for (let b = Math.max(0, Math.round(z) - 6); b <= Math.min(n - 1, Math.round(z) + 6); b++) {
        const k = a + b * n
        H[k] = Math.max(H[k], y - 0.008 * Math.hypot(a - x, b - z) ** 2)
      }
  }
  for (let i = 0; i < f.points.length; i += 6) {
    const x = clamp(bin(f.points[i]), 0, n - 1.001),
      z = clamp(bin(f.points[i + 2]), 0, n - 1.001),
      y = f.points[i + 1]
    if (y < 7.05) continue
    const k = Math.floor(x) + Math.floor(z) * n,
      u = x % 1,
      v = z % 1
    const ceil = (1 - v) * ((1 - u) * H[k] + u * H[k + 1]) + v * ((1 - u) * H[k + n] + u * H[k + 1 + n])
    if (ceil < 6.86) continue
    const extra = (f.look.hair === 'straight' ? 0.014 : 0.023) + 0.009 * sin(f.points[i] * 8 + z * 1.2)
    const diff = y - ceil - extra
    const soften = 0.5 * (diff + Math.sqrt(diff * diff + 0.0003)) * ramp((y - 7.05) / 0.22)
    f.points[i + 1] = f.points[i + 4] = y - soften
  }
}
function parting(f: Fibres, p: T.BufferAttribute) {
  const h = f.look.shape,
    rand = f.rand
  const ridge = (x: number, depth: number) => {
    const z = depth,
      source = vec(x, 7.5, z)
    let max = -1e3,
      y = 0
    for (let i = 0; i < p.count; i++) {
      const a = p.getY(i),
        b = p.getX(i),
        c = p.getZ(i)
      if (a < 6.97 || Math.abs(b - x) > 0.36 || Math.abs(c - z) > 0.31) continue
      const w = a - 3 * (b - x) ** 2 - 4 * (c - z) ** 2
      if (w > max) {
        max = w
        y = a
      }
    }
    source.y = y || 7.35
    return source
  }
  const part = 0.049 + h.part * 0.00158
  for (let side of [-1, 1]) {
    const rails: V[][] = []
    for (let g = 0; g <= 13; g++) {
      const z = 1.254 - g * 0.093
      const x = part + 0.022 * Math.sin(6 * z + 0.35)
      const origin = ridge(x, z)
      const high = ridge(x + side * 0.167, z - 0.02)
      const middle = ridge(x + side * 0.433, z - 0.048)
      const outer = ridge(x + side * 0.625, z - 0.078)
      const join = ramp((z - 0.59) / 0.71)
      origin.y -= 0.097 + 0.141 * join
      high.y -= 0.042 + 0.062 * join
      middle.y -= 0.034
      outer.y -= 0.3
      high.z += 0.058 * join
      middle.z += 0.071 * join
      outer.z += 0.046 * join
      rails.push([origin, high, middle, outer])
    }
    for (let n = 0; n < 460; n++) {
      const z = rand() * 12.99,
        k = Math.floor(z),
        t = z - k
      const fly = rand() ** 9,
        spread = rand() - 0.5
      const rail = rails[k].map((q, m) =>
        q
          .clone()
          .lerp(rails[k + 1][m], t)
          .add(vec(spread * 0.056, 0.025 * spread, 0.013 * spread)),
      )
      rail[0].x -= side * (0.021 + rand() * 0.063)
      rail[0].z += 0.061 * ramp((2 - z) * 0.5)
      const points = new T.CatmullRomCurve3(rail).getPoints(14)
      for (let j = 0; j < 15; j++) {
        points[j].y += sin((j * PI) / 14) * (0.013 + fly * 0.055) + sin(spread * 6 + j * 0.52) * 0.009
        points[j].z += sin(j * 0.48 + z) * 0.023
      }
      f.add(points, 0.00107 + 0.0018 * rand(), 0.28 + 0.85 * rand(), 0.045, 0.013, 0.047)
    }
  }
}

// The front edge is sampled on the actual forehead after head morphs.
// Keep the fine roots just below it and direct each lock out toward the cap.
function fineGrowth(f: Fibres, rig: TailorRig) {
  const head = rig.root.getObjectByName('form') as T.Mesh | undefined
  if (!head) return
  const p = head.geometry.attributes.position,
    r = head.geometry.attributes.rest
  const tied = f.look.hair === 'pony' || f.look.hair === 'bun'
  const jitter = f.rand
  for (let side of [-1, 1]) {
    const edge = Array.from(
      {
        length: 25,
      },
      () => vec(),
    )
    const masses = edge.map(() => 0)
    const off = 0.00066 * f.look.shape.hairline + 0.00044 * f.look.shape.volume
    for (let i = 0; i < r.count; i++) {
      if (r.getY(i) < 6.828 || r.getZ(i) < 0.84) continue
      const x = side * r.getX(i),
        span = 0.53
      if (x < -0.026 || x > span + 0.04) continue
      const line =
        (tied ? 7.276 : 7.228) +
        off -
        (tied ? 0.53 : 0.708) * x * x +
        0.019 * sin(14 * x) -
        0.009 * cos(23 * x + side)
      const j = Math.round((x * 24) / span)
      for (let k = Math.max(0, j - 1); k <= Math.min(24, j + 1); k++) {
        const d = (r.getY(i) - line) ** 2 + (x - (span * k) / 24) ** 2
        if (d > 0.003) continue
        const w = 1 / (0.00025 + d) ** 2
        const v = edge[k]
        v.x += p.getX(i) * w
        v.y += p.getY(i) * w
        v.z += p.getZ(i) * w
        masses[k] += w
      }
    }
    if (masses.includes(0)) continue
    edge.forEach((v, k) => v.multiplyScalar(1 / masses[k]))
    for (let j = 0; j < 360; j++) {
      const t = j / 360,
        q = blend(edge, t)
      const seed = jitter(),
        length = 0.092 + 0.082 * seed,
        fluff = jitter()
      const wave = 0.016 * sin(33 * t + 1.7 * side)
      const u = side * (0.012 + (0.025 + 0.061 * t) * fluff + 0.053 * seed)
      q.y += (tied ? 0.036 : 0.049) + 0.042 * (jitter() - 0.61) + 0.48 * wave
      q.z -= 0.005
      const pts = [
        q,
        q.clone().add(vec(0.36 * u, 0.029 - 0.014 * fluff, 0.012 + 0.021 * fluff)),
        q.clone().add(vec(0.65 * u, 0.67 * length - 0.046 * t, 0.039 - 0.015 * t + 0.027 * fluff)),
        q.clone().add(vec(u, length, 0.011 + 0.024 * fluff - 0.078 * t)),
        q.clone().add(vec(1.61 * u, 1.49 * length, -0.097 - 0.104 * t)),
      ]
      f.add(
        new T.CatmullRomCurve3(pts).getPoints(10),
        0.00048 + 0.00077 * jitter(),
        1.12 + 1.3 * jitter(),
        0.1,
        0.08,
      )
    }
  }
}

// Grow short strands along the measured silhouette where cap and forehead
// overlap. Roots start on the head, ends turn back into the adjacent bundle.
function templeGrowth(f: Fibres, r: TailorRig, cap: T.BufferGeometry) {
  const head = (r.root.getObjectByName('form') as T.Mesh).geometry
  const field = () => new Surface(-0.92, 6.28, 1.84, 1.42, 92)
  const scalp = field().stamp(head.attributes.position.array, head.index!.array)
  const veil = field().stamp(cap.attributes.position.array, cap.index!.array)
  const rand = f.rand
  for (const side of [-1, 1]) {
    const levels: number[] = []
    const steps = 62
    for (let n = 0; n <= steps; n++) {
      const x = ((0.617 * n) / steps) * side
      let level = 7.32 - 0.78 * x * x
      for (let y = 6.904 - 0.638 * x * x; y < 7.39; y += 0.007) {
        if (veil.at(x, y) > 0.866 && veil.at(x, y) > scalp.at(x, y) - 0.012) {
          level = y
          break
        }
      }
      levels.push(level)
    }
    for (let pass = 0; pass < 4; pass++) {
      const prev = levels.slice()
      for (let n = 1; n < steps; n++) levels[n] = 0.45 * prev[n] + 0.275 * (prev[n - 1] + prev[n + 1])
    }
    const height = (t: number) => {
      const a = clamp(t * steps, 0, steps - 0.001),
        n = Math.floor(a)
      return T.MathUtils.lerp(levels[n], levels[n + 1], a - n)
    }
    // Measure penetration into the actual cap for each forehead vertex.
    // Fade a short band of contact colour into the first line of fine fibres.
    const skin = head.attributes.position,
      shade = head.attributes.hairShade
    for (let k = 0; k < skin.count; k++) {
      const x = side * skin.getX(k),
        y = skin.getY(k)
      if (y < 6.57 || y > 7.58 || x < 0 || x > 0.617 || skin.getZ(k) < 0.77) continue
      const delta = y - height(x / 0.617) + 0.005 * sin(x * 86 + side) + 0.006 * sin(x * 33)
      shade.setX(
        k,
        ramp((delta + 0.082) / 0.086) * ramp((0.617 - x) / 0.082) * ramp((skin.getZ(k) - 0.77) / 0.19),
      )
    }
    for (let n = 0; n < 592; n++) {
      const t = rand(),
        startX = side * t * 0.617
      const curl = rand(),
        length = 0.064 + 0.143 * rand()
      const drop = 0.004 + 0.029 * rand() ** 2 + 0.007 * sin(t * 22 + side)
      const startY = height(t) - drop,
        span = 0.036 + length * (0.51 + t * 0.41)
      const points: V[] = []
      const rootZ = scalp.at(startX, startY)
      if (rootZ < 0.693) continue
      const out = rand() ** 4
      for (let j = 0; j <= 12; j++) {
        const u = j / 12
        const x = startX + side * span * (0.45 * u + 0.55 * u * u) + side * 0.014 * sin(3.3 * u) * curl
        const y =
          startY +
          length * (1.08 * u - 0.23 * u * u) -
          t * t * length * u * u * 0.956 +
          0.013 * curl * sin(5 * u)
        const skin = scalp.at(x, y),
          surface = veil.at(x, y)
        const target = Math.max(rootZ - 0.16 * u, skin, surface - 0.011)
        const weight = ramp(u * 2.23)
        const z =
          T.MathUtils.lerp(Math.max(skin, rootZ - 0.155 * u) - 0.002, target, weight) +
          (0.009 + 0.025 * out) * sin(u * PI) -
          0.038 * ramp((u - 0.69) / 0.31)
        points.push(vec(x, y, z))
      }
      f.add(points, 0.00055 + 0.0008 * rand(), 0.71 + 1.17 * rand(), 0.038, 0.029, 0.086)
    }
  }
}

// Blend the exposed lower edge into small, uneven groups. Both ends of
// each guide are measured on the fitted bob in the model's own head frame.
function chinLayers(f: Fibres, p: T.BufferAttribute) {
  for (const side of [-1, 1]) {
    for (let lane = 0; lane < 27; lane++) {
      const z = -0.22 + lane * 0.047
      const path: V[] = []
      for (let k = 0; k < 14; k++) {
        const y = 6.93 - k * 0.098
        const point = vec()
        let total = 0
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i) * side,
            dy = p.getY(i) - y,
            dz = p.getZ(i) - z
          if (x < 0.4 || Math.abs(dy) > 0.103 || Math.abs(dz) > 0.102) continue
          const w = 1 / (0.003 + dy * dy + dz * dz) ** 2
          point.x += side * x * w
          point.y += p.getY(i) * w
          point.z += p.getZ(i) * w
          total += w
        }
        if (total > 0.1) path.push(point.divideScalar(total))
      }
      if (path.length < 6) continue
      const q = path[path.length - 1]
      path.push(q.clone().add(vec(-side * 0.038, -0.094 - 0.075 * f.rand(), -0.035)))
      const rail = new T.CatmullRomCurve3(path).getPoints(20)
      for (let k = 0; k < 12; k++) {
        const a = f.rand(),
          b = f.rand(),
          c = f.rand()
        f.add(
          rail.map((v, j) => {
            const t = j / 20
            return v
              .clone()
              .add(
                vec(
                  side * (0.047 * b + 0.031 * sin(t * 6.8 + z * 5.9 + a) + 0.012 * c - 0.048 * t * t),
                  -0.143 * a * t * t * t,
                  (c - 0.5) * 0.097 + 0.052 * a * sin(t * 4.6),
                ),
              )
          }),
          0.00139 + 0.00195 * f.rand(),
          0.54 + 0.71 * f.rand(),
          0.17,
          0.012,
        )
      }
    }
  }
}

// Shader displacement uses a separate guide for each shoulder and three
// across the back. A shifted sample reads the local front or rear depth again.
const hairVertex = `
uniform vec3 lockOffset[35];
uniform vec4 movingArms[6];
uniform vec4 mapFrame;
uniform sampler2D contactMap;
uniform float hairActive;
uniform vec4 fallProfile;
uniform vec4 gravityFall;
vec3 pushArm(vec3 q,vec4 a,vec4 b,float side){
  vec3 d=b.xyz-a.xyz;
  float u=clamp(dot(q-a.xyz,d)/max(.001,dot(d,d)),0.,1.);
  vec3 v=a.xyz+u*d;
  float gap=mix(a.w,b.w,u)+.042;
  float intrusion=gap-length(q-v);
  if(intrusion>0.){
    float f=smoothstep(0.,.19,intrusion);
    q.x-=side*.23*f;
    q.z+=min(.19,intrusion)*.91;
  }
  return q;
}
// Interpolate each chain as a continuous cubic so no corner travels down
// the guide as it bends. Endpoint tangents use the last valid sample.
vec3 lockAt(int lane, int k, float t){
  vec3 a=lockOffset[lane+max(0,k-1)],b=lockOffset[lane+k];
  vec3 c=lockOffset[lane+k+1],d=lockOffset[lane+min(6,k+2)];
  vec3 q=b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
  return vec3(q.x,max(0.,q.y),min(0.,q.z));
}
vec3 fall(vec3 p){
  float sweep=1.+.041*sin(p.x*3.7+p.z*2.45);
  float t=clamp((fallProfile.x-p.y)*fallProfile.y*sweep,.0,6.);
  int k=min(5,int(floor(t)));
  float f=t-float(k);
  int branch=p.x<.0?7:14;
  vec3 mid=lockAt(0,k,f);
  vec3 back=mix(mid,lockAt(branch,k,f),smoothstep(.0,1.03,abs(p.x)));
  vec3 over=lockAt(branch+14,k,f);
  float fore=smoothstep(.34,.68,p.z);
  float ease=smoothstep(.0,fallProfile.w,fallProfile.x-p.y)*fallProfile.z;
  float travel=(1.+.125*sin(p.x*8.7+p.z*2.9))*ease;
  vec3 swing=mix(back,over*vec3(.86,1.,-1.),fore)*travel;
  swing.x=clamp(swing.x,-.309,.309);
  float drape=smoothstep(.0,1.68,fallProfile.x-p.y)*fallProfile.z*(.22+.78*t/6.);
  swing.x+=drape*(gravityFall.x+gravityFall.w*clamp(p.x*1.48,-1.,1.))*(1.-.42*fore);
  swing.y+=drape*gravityFall.y;
  swing.z+=drape*mix(min(.0,gravityFall.z),max(.0,gravityFall.z),fore);
  vec3 q=p+swing;
  float fall=smoothstep(0.,.8,5.49-p.y);
  if(fore>.7 && fall>.0){
    int begin=p.x>0.?0:3;
    vec3 point=pushArm(q,movingArms[begin],movingArms[begin+1],sign(p.x));
    point=pushArm(point,movingArms[begin+1],movingArms[begin+2],sign(p.x));
    q=mix(q,point,fall*smoothstep(.40,.81,abs(p.x)));
  }
  vec2 body=texture2D(contactMap,q.xy*mapFrame.xy+mapFrame.zw).rg*4.;
  float dz=fore>.5 ? max(.0,body.x+.036-q.z) : min(.0,-body.y-.024-q.z);
  float pinned=fore>.5?smoothstep(.48,.81,p.z):1.-smoothstep(-.33,.15,p.z);
  q.z+=fall*pinned*dz;
  return q;
}
`
