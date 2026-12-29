import { sailor } from './sailor'
import * as T from 'three'
import { vec, type TailorRig } from './rig'
import { type Wear } from './catalog'
import { weave } from './weave'

// Fit the neckwear to the selected, morphed blouse, using the closest
// triangles on its front. The upper chest bone carries it through each pose.
export function neckwear(r: TailorRig, w: Wear, meshes: Map<string, T.SkinnedMesh>) {
  const college = w.dress === 'college',
    key = college ? 'college' : w.top
  if (w.tie === 'None' || (!college && (w.dress || !['blouse', 'oxford', 'polo', 'linen'].includes(w.top))))
    return
  const g = meshes.get(key)!.geometry,
    pos = g.getAttribute('position')
  const knotY = r.joints[2].y - (college ? 0.521 : 0.27)
  const front = (y: number) => {
    let best = 0
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)),
        dy = Math.abs(pos.getY(i) - y)
      if (x < 0.54 && dy < 0.67) best = Math.max(best, pos.getZ(i) - 0.38 * x - 0.56 * dy)
    }
    return Math.max(0.85, best) + 0.09
  }
  const cloth = new T.MeshPhysicalMaterial({
    color: w.neckColor,
    side: T.DoubleSide,
    roughness: 0.42,
    sheen: 0.35,
    sheenColor: new T.Color('#dbc4bb'),
  })
  if (w.tie === 'Sailor scarf') {
    sailor(r, w, g, key, cloth)
    return
  }
  const place = (geo: T.BufferGeometry, p: T.Vector3, m: T.Material = cloth) => {
    const o = new T.Mesh(geo, m)
    r.place(o, 1, p, key)
    o.userData.owner = 'Tie'
    return o
  }
  const y = knotY,
    z = front(y) + 0.054
  if (w.tie === 'Ribbon bow') {
    for (const d of [-1, 1]) {
      const o = place(new T.SphereGeometry(1, 22, 14), vec(0.22 * d, y + 0.025, z))
      o.scale.set(0.205, 0.135, 0.086)
      o.rotation.z = d * 0.24
      const tail = place(new T.BoxGeometry(0.144, 0.63, 0.046), vec(d * 0.14, y - 0.29, z + 0.071))
      tail.rotation.z = d * 0.38
      tail.rotation.x = -0.33
    }
    place(new T.SphereGeometry(0.094, 18, 14), vec(0, y, z + 0.065)).scale.y = 1.16
    return
  }
  const verts: number[] = [],
    tri: number[] = []
  const len = college
    ? y - r.joints[1].y - 0.035 - w.colors.college.neckline * 0.0022
    : w.layer === 'navy' && !w.colors.navy.open
      ? 2.27
      : 3.06
  for (let i = 0; i <= 42; i++) {
    const t = i / 42,
      yy = y - len * t,
      zz = college
        ? Math.max(
            front(yy) + 0.077,
            1.677 + 0.00122 * r.l.shape.build + 0.00104 * r.l.shape.abdomen - 0.61 * Math.max(0, yy - 2.61),
          )
        : front(yy) + 0.02,
      ww = (college ? 0.143 + 0.119 * t : 0.072 + 0.131 * t) * Math.min(1, 12 * (1 - t))
    for (let k = -2; k <= 2; k++) verts.push((ww * k) / 2, yy, zz + 0.012 * (2 - Math.abs(k)))
    if (i)
      for (let k = 0; k < 4; k++) {
        const q = (i - 1) * 5 + k
        tri.push(q, q + 5, q + 1, q + 1, q + 5, q + 6)
      }
  }
  const ribbon = new T.BufferGeometry()
  ribbon.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  ribbon.setIndex(tri)
  ribbon.computeVertexNormals()
  const silk = cloth.clone()
  if (w.tie === 'Club tie') {
    weave(silk, {
      ...w.colors[key],
      pattern: 'Windowpane',
      scale: college ? 37 : 65,
      trim: college ? w.colors.college.accent : '#edc377',
      accent: w.neckColor,
    })
    const compile = silk.onBeforeCompile
    silk.onBeforeCompile = (s, b) => {
      compile.call(silk, s, b)
      s.fragmentShader = s.fragmentShader
        .replace('min(cell.x,cell.y)', 'cell.y')
        .replace('weaveCoords.y)*repeatSize', 'weaveCoords.y+.64*weaveCoords.x)*repeatSize')
    }
    silk.customProgramCacheKey = () => 'club-stripe'
  }
  place(ribbon, vec(), silk)
  const knot = place(
    new T.CylinderGeometry(college ? 0.231 : 0.151, college ? 0.125 : 0.073, 0.245, 6),
    vec(0, y, z + (college ? 0.097 : 0.013)),
  )
  knot.rotation.x = -0.26
}
