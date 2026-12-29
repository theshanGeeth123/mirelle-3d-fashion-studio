import * as T from 'three'
import { clamp, foundation, hosiery, type Look } from './catalog'
import type { Character } from './character'
import { faceTiles } from './material'
import { atlasFor } from './portrait'
import { sockTop } from './couture'
import type { DressSpec } from './dress'

// Canvas depth rasterizer for browsers without WebGL 2. This uses the same
// deformed meshes and poses with simpler materials, lighting and shadows.
const texels = new WeakMap<T.Texture, ImageData>()
function bitmap(t?: T.Texture | null) {
  if (!t?.image || !t.image.width || t.image.data) return
  const old = texels.get(t)
  if (old) return old
  const c = document.createElement('canvas')
  const scale = Math.min(1, 1600 / t.image.width)
  const w = (c.width = Math.round(t.image.width * scale)),
    h = (c.height = Math.round(t.image.height * scale))
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(t.image, 0, 0, w, h)
  const v = g.getImageData(0, 0, w, h)
  texels.set(t, v)
  return v
}
const at = (m: ImageData, u: number, v: number) =>
  (((clamp(u) * (m.width - 1)) | 0) + ((clamp(v) * (m.height - 1)) | 0) * m.width) * 4
const srgb = (c: T.Color) => c.clone().convertLinearToSRGB().multiplyScalar(255)
const palette = (s: string) => srgb(new T.Color(s))
function textile(l: Look) {
  const w = l.wear,
    base = foundation(w.dress),
    s = w.colors[w.dress],
    sock = w.colors[w.socks],
    leg = w.colors[w.stockings]
  const upper = base ? palette(s.color) : null,
    lower = base ? palette(s.accent) : null,
    knit = sock ? palette(sock.color) : null
  const band = sock ? palette(sock.trim) : null
  const thread = leg ? palette(leg.color) : null,
    high = sock ? sockTop(w.socks, sock.hem) : -12
  const index = hosiery.indexOf(w.stockings),
    rise = index < 2 ? 0.42 : (index === 2 ? -1.59 : -1.94) + 0.00351 * (leg?.hem || 0)
  return (x: number, y: number, z: number, panel: number, solo: number) => {
    if (solo !== 1 && x < 2.82) {
      if (knit && y < high) {
        const h = high - y
        const dia = Math.cos(Math.atan2(x - 1.52 - 0.062 * (y + 6), z - 0.37) * 5) + Math.cos(8.37 * h)
        if (
          Math.abs(h - 0.12) < 0.048 ||
          (w.socks === 'varsity' && Math.abs(h - 0.31) < 0.043) ||
          (w.socks === 'argyle' && dia > 0.05)
        )
          return band
        return knit
      }
      if (thread && y < rise && (!base || y < -1.04)) return thread
    }
    if (
      !solo &&
      (w.dress === 'college' || (!w.dress && w.bottom === 'skirt')) &&
      x < 2.87 &&
      y < 0.9 &&
      y > -1.56
    )
      return palette(w.colors[w.dress || w.bottom].color)
    if (!base || solo === 2) return null
    const tee = w.dress === 'fitting',
      one = w.dress === 'maillot',
      cami = w.dress === 'cami'
    const top = tee ? 5.1 : 3.93,
      bottom = tee ? -2.13 : -1.02
    if (
      panel > 0.1 ||
      (y > bottom &&
        y < top &&
        x < (tee ? 2.05 : 1.64) &&
        (tee || one || y < 1.1 || y > (cami ? 1.05 : w.dress === 'longline' ? 1.8 : 2.36)))
    )
      return y < 1.17 && !one ? lower : upper
    if (y <= 4.62 && y > 3.56 && Math.abs(x - 1.04) < 0.12 && w.dress !== 'bandeau') return upper
    return null
  }
}
// The same alpha mask as the GPU path. Eyes remain separate geometry.
const portraitBlend = new WeakMap<T.Texture, ImageData>()
function localAtlas(src: ImageData, t: T.Texture, id: number) {
  const old = portraitBlend.get(t)
  if (old) return old
  const face = bitmap(t)
  if (!face) return src
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height)
  const x0 = ((id % 3) * src.width) / 3,
    y0 = (Math.floor((id % 6) / 3) * src.height) / 2
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const k = 4 * (x + x0 + (y + y0) * src.width)
      const q = 4 * (y * 512 + x)
      const skin = clamp((221 - Math.abs(x - 256)) / 70) * clamp((238 - Math.abs(y - 265)) / 70)
      const w = (skin * face.data[q + 3]) / 255
      for (let ch = 0; ch < 3; ch++) out.data[k + ch] += w * (face.data[q + ch] - src.data[k + ch])
    }
  portraitBlend.set(t, out)
  return out
}
// Use the same fitted dress coordinates if WebGL 2 is unavailable. Evaluate
// the stitch grid after rasterization to preserve details smaller than a face.
function handStitch(a: DressSpec, theta: number, y: number, h: number) {
  if (a.motif === 'None') return 0
  const edge = a.area === 'Hem'
  const vertical = edge ? ((h - 0.29) * a.repeat) / 13.4 : (y * a.repeat) / (a.area === 'Bodice' ? 9.2 : 12.6)
  if (
    (edge && (vertical < 0 || vertical >= 1)) ||
    (a.area === 'Bodice' && y < 0.08) ||
    (a.area === 'Skirt' && y > -0.08)
  )
    return 0
  const low = 1 - clamp((y + 4) / 5)
  const around = ((theta + 0.088 * low * Math.sin(2 * theta)) * a.repeat) / (2 * Math.PI) + 0.5
  const u = around - Math.floor(around),
    v = vertical - Math.floor(vertical)
  const x = u - 0.5,
    t = v - 0.5
  let ink = 0
  if (a.motif === 'My stitches') {
    const dx = ((u * 8) % 1) - 0.5,
      dy = ((v * 8) % 1) - 0.5
    if (a.tile[(7 - Math.floor(v * 8)) * 8 + Math.floor(u * 8)] === '1')
      ink = clamp((0.58 - Math.hypot(dx, dy)) * 4)
  } else if (a.motif === 'Deco') {
    const k = Math.abs(x) + Math.abs(t)
    ink = Math.max(
      clamp((0.07 - Math.abs(k - 0.46)) * 17),
      0.67 * clamp((0.052 - Math.abs(k - 0.246)) * 19),
      clamp((0.09 - Math.hypot(x, t)) * 16),
    )
  } else {
    const r = Math.hypot(x, t),
      petal = 0.266 + 0.135 * Math.cos(5 * Math.atan2(t, x) + 0.4)
    ink = Math.max(
      0.77 * clamp((0.067 - Math.abs(r - petal)) * 18) + 0.23 * clamp((petal - r) * 18),
      clamp((0.11 - r) * 15),
    )
  }
  return ink * a.intensity * 0.01
}
export class SoftwareView {
  private embroidery?: { spec: DressSpec; trim: T.Color }
  shadowMap = { enabled: false, type: 0 }
  autoClear = false
  private ctx: CanvasRenderingContext2D
  private frame!: ImageData
  private depth = new Float32Array()
  private left = 0
  private right = 0
  private x = 0
  private width = 0
  private time = 0
  private v = new Float32Array()
  // Reuse the skinned projection. These small buffers carry continuous
  // surface coordinates for the two areas that need per-pixel detail.
  private feature = new Float32Array()
  private pigment: number[] = [67, 42, 24]
  private oculi = false
  private locks?: ImageData
  private atlas?: ImageData
  private lashes = false
  private lidOpacity = 0
  private shadeTone = [1, 1, 1]
  private used = new Uint32Array()
  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) throw Error('No canvas renderer.')
    this.ctx = ctx
  }
  setSize(w: number, h: number, _style = false) {
    if (this.frame && w === this.frame.width && h === this.frame.height) return
    this.canvas.width = w
    this.canvas.height = h
    this.frame = this.ctx.createImageData(w, h)
    this.depth = new Float32Array(w * h)
  }
  setViewport(x: number, _y: number, w: number, _h: number) {
    this.x = x
    this.width = w
  }
  setScissor(x: number, _y: number, w: number, _h: number) {
    this.left = Math.max(0, Math.round(x))
    this.right = Math.min(this.canvas.width, Math.round(x + w))
  }
  setScissorTest(_on: boolean) {}
  clear() {
    this.frame.data.fill(0)
    this.depth.fill(Infinity)
  }
  render(scene: T.Scene, cam: T.Camera, p: Character, ground: boolean) {
    scene.updateMatrixWorld(true)
    const matrix = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const l = p.look
    const src = bitmap(p.assets.images.get(atlasFor(l.id))),
      personal = l.faceMap && faceTiles.get(p.meshes.get('form')!.material as T.Material),
      tile = personal && src ? localAtlas(src, personal, l.id) : src,
      cloth = textile(l)
    const hair = palette(l.hairColor)
    const inks: Record<string, number[]> = {
      brown: [84, 56, 36],
      brownlight: [111, 79, 47],
      green: [79, 97, 62],
      blue: [62, 108, 146],
      grey: [99, 111, 133],
    }
    this.pigment = inks[l.eye] || inks.brown
    this.shadeTone = (p.meshes.get('form')!.material as T.Material).userData.portraitGain ?? [1, 1, 1]
    const key = scene.children.find((o) => o instanceof T.DirectionalLight) as T.DirectionalLight
    const light = key.position.clone().sub(key.target.position).normalize()
    const power = 0.7 + 0.13 * key.intensity
    const h = this.frame.height
    if (ground) {
      const a = p.rig.bones[9].getWorldPosition(new T.Vector3()),
        b = p.rig.bones[15].getWorldPosition(new T.Vector3())
      const v = a.lerp(b, 0.5)
      v.y = 0
      v.applyMatrix4(matrix)
      const x = this.x + ((1 + v.x) * this.width) / 2,
        y = ((1 - v.y) * h) / 2,
        r = h * 0.17
      for (let row = Math.max(0, Math.floor(y - 0.17 * r)); row < Math.min(h, y + 0.17 * r); row++)
        for (let col = Math.max(this.left, Math.floor(x - r)); col < Math.min(this.right, x + r); col++) {
          const d = ((col - x) ** 2 + 35 * (row - y) ** 2) / r ** 2
          if (d < 1) this.frame.data[(row * this.frame.width + col) * 4 + 3] = Math.floor(53 * (1 - d) ** 3)
        }
    }
    const point = new T.Vector3(),
      normal = new T.Vector3()
    p.rig.sk.update()
    p.rig.root.traverseVisible((mesh) => {
      if (!(mesh instanceof T.Mesh) || mesh.userData.soft) return
      const mat = mesh.material as T.MeshStandardMaterial
      const g = mesh.geometry as T.BufferGeometry,
        attr = g.attributes
      const pos = attr.position,
        norm = attr.normal,
        uv = attr.uv,
        index = g.index?.array
      if (!pos?.count || !mat?.visible) return
      const sk = mesh instanceof T.SkinnedMesh ? mesh.skeleton.boneMatrices : null
      const skin = mesh.name === 'form',
        strands = mesh.name === l.hair
      const color = strands ? hair : srgb(mat.color || new T.Color(1, 1, 1))
      const texture = bitmap(mat.map)
      const solo = mat.userData.isolate?.value || 0
      const style = l.wear.colors[mesh.name]
      const trim = style && palette(style.trim)
      const panelTone = style && palette(style.accent)
      this.embroidery =
        style?.atelier && attr.cutPosition && attr.selvedge ? { spec: style.atelier, trim } : undefined
      const rgb = attr.color,
        aux = attr.portraitCoord
      this.oculi = mesh.name === 'eyes'
      this.lashes = mesh.name === 'lash'
      this.lidOpacity = mat.opacity
      this.atlas = skin && !solo ? tile : undefined
      this.locks = strands && uv ? texture : undefined
      const n = pos.count
      if ((this.oculi || this.atlas || this.locks || this.embroidery) && this.feature.length < n * 3)
        this.feature = new Float32Array(3 * n)
      if (this.used.length < n) {
        this.used = new Uint32Array(n)
        this.v = new Float32Array(n * 7)
      }
      const v = this.v,
        seen = this.used,
        now = ++this.time
      const vertex = (i: number) => {
        if (seen[i] === now) return
        seen[i] = now
        const j = i * 7
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i)
        const a = norm?.getX(i) || 0,
          b = norm?.getY(i) || 0,
          c = norm?.getZ(i) || 0
        if (sk) {
          let px = 0,
            py = 0,
            pz = 0,
            nx = 0,
            ny = 0,
            nz = 0
          for (let k = i * 4; k < i * 4 + 4; k++) {
            const weight = attr.skinWeight.array[k]
            if (!weight) continue
            const e = attr.skinIndex.array[k] * 16
            px += weight * (sk[e] * x + sk[e + 4] * y + sk[e + 8] * z + sk[e + 12])
            py += weight * (sk[e + 1] * x + sk[e + 5] * y + sk[e + 9] * z + sk[e + 13])
            pz += weight * (sk[e + 2] * x + sk[e + 6] * y + sk[e + 10] * z + sk[e + 14])
            nx += weight * (sk[e] * a + sk[e + 4] * b + sk[e + 8] * c)
            ny += weight * (sk[e + 1] * a + sk[e + 5] * b + sk[e + 9] * c)
            nz += weight * (sk[e + 2] * a + sk[e + 6] * b + sk[e + 10] * c)
          }
          point.set(px + (mesh.userData.shift || 0) * p.rig.scale, py, pz)
          normal.set(nx, ny, nz).normalize()
        } else {
          point.set(x, y, z).applyMatrix4(mesh.matrixWorld)
          normal.set(a, b, c).transformDirection(mesh.matrixWorld)
        }
        point.applyMatrix4(matrix)
        v[j] = this.x + ((1 + point.x) * this.width) / 2
        v[j + 1] = ((1 - point.y) * h) / 2
        v[j + 2] = point.z
        let red = color.r,
          green = color.g,
          blue = color.b,
          opacity = 1
        if (rgb && !strands && mat.vertexColors) {
          red *= Math.sqrt(Math.max(0, rgb.getX(i)))
          green *= Math.sqrt(Math.max(0, rgb.getY(i)))
          blue *= Math.sqrt(Math.max(0, rgb.getZ(i)))
        }
        if (this.oculi && uv) {
          // In software mode a direct sample of the eye map exposes its
          // coloured guide. Use the same optical axes as the WebGL material.
          const left = uv.getX(i) > 0.52
          const dy = uv.getY(i) - (left ? 0.325 : 0.726)
          this.feature[3 * i] = uv.getX(i) - (left ? 0.708 : 0.291) + (left ? -0.132 : 0.132) * dy
          this.feature[3 * i + 1] = dy
        }
        if (this.atlas) this.feature[i * 3 + 2] = 0
        if (texture && uv && !this.oculi) {
          const off = at(texture, uv.getX(i), uv.getY(i)),
            t = texture.data
          if (!strands) {
            red *= t[off] / 255
            green *= t[off + 1] / 255
            blue *= t[off + 2] / 255
          } else {
            this.feature[3 * i] = uv.getX(i)
            this.feature[3 * i + 1] = uv.getY(i)
            const sheen = 0.98 + (0.31 * t[off]) / 255
            red *= sheen
            green *= sheen
            blue *= sheen
          }
          if (mat.alphaTest && !strands) opacity = t[off + 3] / 255
        }
        if (skin) {
          const rx = Math.abs(attr.rest.getX(i)),
            ry = attr.rest.getY(i),
            rz = attr.rest.getZ(i)
          const dyed = cloth(rx, ry, rz, attr.panel.getX(i), solo)
          if (dyed) {
            red = dyed.r
            green = dyed.g
            blue = dyed.b
          } else if (solo) opacity = 0
          else if (tile && aux && ry > 5.6 && ry < 7.15 && rz > 0.81 && rx < 0.62) {
            const u = aux.getX(i),
              t = aux.getY(i)
            const off = at(tile, ((l.id % 3) * 512 + u) / 1536, (Math.floor((l.id % 6) / 3) * 512 + t) / 1024)
            const m = clamp(
              Math.min(
                (0.59 - rx) * 6,
                (Math.min(u, 512 - u) - 20) / 39,
                (ry - 5.62) * 5,
                (6.95 - ry) * 5,
                (rz - 0.81) * 3,
                (t - 12) / 35,
                (500 - t) / 54,
              ),
            )
            const tone = this.shadeTone
            const zone = m * (attr.faceInterior?.getX(i) ?? 1)
            // Interpolate neutral atlas coordinates across triangles, including
            // the brow ends and the outer lip, and preserve the local lighting.
            const upper = clamp((7.026 - ry) * 7)
            const feature = zone * upper * clamp((ry - 5.75) * 6)
            const weight = zone * (1 - 0.61 * feature)
            this.feature[3 * i] = ((l.id % 3) * 512 + clamp(u, 15, 497)) / 1536
            this.feature[3 * i + 1] = (Math.floor((l.id % 6) / 3) * 512 + clamp(t, 15, 497)) / 1024
            this.feature[3 * i + 2] = feature
            red += (tile.data[off] * tone[0] - red) * weight
            green += (tile.data[off + 1] * tone[1] - green) * weight
            blue += (tile.data[off + 2] * tone[2] - blue) * weight
          }
          if (!dyed && attr.shelter) {
            const cover = clamp(attr.shelter.getX(i) * 1.35)
            red *= 1 - 0.19 * cover
            green *= 1 - 0.22 * cover
            blue *= 1 - 0.24 * cover
          }
        } else if (style && trim) {
          const border = attr.selvedge?.getX(i)
          if (this.embroidery) {
            const a = this.embroidery.spec
            const b = attr.cutPosition,
              height = b.getY(i) - 1.52 - 0.0041 * a.seam
            const theta = Math.atan2(
              b.getX(i),
              (1.15 + 0.33 * (1 - clamp((height + 4) / 5))) * (b.getZ(i) - 0.29),
            )
            this.feature[3 * i] = theta
            this.feature[3 * i + 1] = height
            this.feature[3 * i + 2] = border
            const mix =
              a.panel === 'Ombré'
                ? clamp((0.44 - height) / 6.99)
                : a.panel === 'Two tone'
                  ? +(height < 0)
                  : a.panel === 'Diagonal'
                    ? +(height + 0.59 * b.getX(i) + 0.23 < 0)
                    : a.panel === 'Side panels'
                      ? +(Math.abs(Math.sin(theta)) > 0.64)
                      : 0
            red += (panelTone.r - red) * mix
            green += (panelTone.g - green) * mix
            blue += (panelTone.b - blue) * mix
            if (Math.abs(height) < a.sash * 0.0022) {
              red = trim.r
              green = trim.g
              blue = trim.b
            }
          }
          if (
            (style.border !== 'Plain' && border !== undefined && border < 0.118) ||
            (style.pattern !== 'Solid' &&
              Math.abs(Math.sin((x + 0.34 * z + 0.6 * y) * 8 * Math.pow(2, style.scale / 100))) < 0.17)
          ) {
            red = trim.r
            green = trim.g
            blue = trim.b
          }
        }
        const d = normal.dot(light)
        const head = skin && attr.rest.getY(i) > 5.51
        let lum = (0.688 + 0.37 * Math.max(0, d) + 0.095 * normal.y) * power
        if (head) {
          const relief = clamp((attr.rest.getY(i) - 5.51) * 3)
          lum += relief * ((0.796 + 0.244 * Math.max(-0.26, d) + 0.048 * normal.y) * power - lum)
        }
        const spec = skin ? 4 : (1 - (mat.roughness || 0.62)) * Math.max(0, d) ** 9 * 86
        v[j + 3] = clamp(red * lum + spec, 0, 255)
        v[j + 4] = clamp(green * lum + spec, 0, 255)
        v[j + 5] = clamp(blue * lum + spec, 0, 255)
        v[j + 6] = opacity
      }
      const len = index?.length || n
      for (let i = 0; i < len; i += 3) {
        const a = index ? index[i] : i,
          b = index ? index[i + 1] : i + 1,
          c = index ? index[i + 2] : i + 2
        vertex(a)
        vertex(b)
        vertex(c)
        this.tri(v, a * 7, b * 7, c * 7, 3 * a, 3 * b, 3 * c)
      }
    })
    this.ctx.putImageData(this.frame, 0, 0, this.left, 0, this.right - this.left, h)
  }
  private tri(v: Float32Array, a: number, b: number, c: number, ai: number, bi: number, ci: number) {
    if (v[a + 6] + v[b + 6] + v[c + 6] < 0.45) return
    const ax = v[a],
      ay = v[a + 1],
      bx = v[b],
      by = v[b + 1],
      cx = v[c],
      cy = v[c + 1]
    const xl = Math.max(this.left, Math.floor(Math.min(ax, bx, cx))),
      xr = Math.min(this.right, Math.ceil(Math.max(ax, bx, cx)))
    const yl = Math.max(0, Math.floor(Math.min(ay, by, cy))),
      yr = Math.min(this.frame.height, Math.ceil(Math.max(ay, by, cy)))
    if (xl >= xr || yl >= yr) return
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(det) < 0.00001) return
    const dx = (by - cy) / det,
      dy = (cx - bx) / det,
      ex = (cy - ay) / det,
      ey = (ax - cx) / det
    const surf = this.feature
    const atlas = this.atlas
    const detail = atlas && surf[ai + 2] > 0.001 && surf[bi + 2] > 0.001 && surf[ci + 2] > 0.001
    const depth = this.depth,
      r = this.frame.data
    for (let y = yl; y < yr; y++) {
      let i = xl + y * this.frame.width,
        u = dx * (xl + 0.5 - cx) + dy * (y + 0.5 - cy),
        f = ex * (xl + 0.5 - cx) + ey * (y + 0.5 - cy)
      for (let x = xl; x < xr; x++, i++, u += dx, f += ex) {
        const k = 1 - u - f
        if (u < 0 || f < 0 || k < 0) continue
        const z = u * v[a + 2] + f * v[b + 2] + k * v[c + 2]
        const alpha = u * v[a + 6] + f * v[b + 6] + k * v[c + 6]
        if (z > depth[i] || z < -1 || z > 1 || alpha < (this.lashes ? 0.12 : 0.49)) continue
        let red = u * v[a + 3] + f * v[b + 3] + k * v[c + 3],
          green = u * v[a + 4] + f * v[b + 4] + k * v[c + 4],
          blue = u * v[a + 5] + f * v[b + 5] + k * v[c + 5]
        if (this.embroidery) {
          const theta = surf[ai]
          const turn = (n: number) => (n > Math.PI ? n - 2 * Math.PI : n < -Math.PI ? n + 2 * Math.PI : n)
          const angle = theta + f * turn(surf[bi] - theta) + k * turn(surf[ci] - theta)
          const h = u * surf[ai + 1] + f * surf[bi + 1] + k * surf[ci + 1]
          const low = u * surf[ai + 2] + f * surf[bi + 2] + k * surf[ci + 2]
          const { spec, trim } = this.embroidery
          const ink = handStitch(spec, angle, h, low)
          red += (trim.r - red) * ink
          green += (trim.g - green) * ink
          blue += (trim.b - blue) * ink
        } else if (this.oculi) {
          const h = u * surf[ai] + f * surf[bi] + k * surf[ci]
          const v0 = u * surf[ai + 1] + f * surf[bi + 1] + k * surf[ci + 1]
          const dist = Math.sqrt(h * h + v0 * v0)
          const iris = clamp((0.129 - dist) / 0.013)
          const pupil = clamp((dist - 0.045) / 0.012)
          const shadow = 0.65 + 0.35 * clamp((v0 + 0.084) / 0.121)
          const stria = 0.13 * Math.sin(Math.atan2(v0, h) * 61 + dist * 21)
          const rim = 1 - 0.74 * clamp((dist - 0.093) / 0.024)
          const scatter = pupil * shadow * rim * (0.72 + stria + 0.32 * clamp(v0 * 10 + 0.4))
          const sparkle =
            198 * clamp(1 - ((h + 0.032) ** 2 + (v0 + 0.026) ** 2) / 0.00043) +
            63 * clamp(1 - ((h + 0.061) ** 2 + (v0 + 0.021) ** 2) / 0.00013)
          const sclera = (1 - iris) * shadow * (1 - 0.39 * clamp((dist - 0.125) / 0.09))
          red = 166 * sclera + iris * (12 + this.pigment[0] * scatter) + sparkle
          green = 155 * sclera + iris * (8 + this.pigment[1] * scatter) + sparkle
          blue = 150 * sclera + iris * (8 + this.pigment[2] * scatter) + sparkle
        } else if (this.locks) {
          // Resolve translucent groups at pixel centres instead of filling the
          // entire hair card with a single interpolated vertex colour.
          const s = u * surf[ai] + f * surf[bi] + k * surf[ci]
          const t = u * surf[ai + 1] + f * surf[bi + 1] + k * surf[ci + 1]
          const off = at(this.locks, s, t)
          const tex = this.locks.data
          if (tex[off + 3] < 57) continue
          const glow = 0.68 + (0.76 * tex[off]) / 255 + 0.074 * Math.cos(899 * s + 1.55 * Math.sin(t * 8))
          red = red * glow + 3
          green = green * glow + 3
          blue = blue * glow + 3
        } else if (detail && atlas) {
          const off = at(
            atlas,
            u * surf[ai] + f * surf[bi] + k * surf[ci],
            u * surf[ai + 1] + f * surf[bi + 1] + k * surf[ci + 1],
          )
          const amount = 0.645 * (u * surf[ai + 2] + f * surf[bi + 2] + k * surf[ci + 2])
          const tone = this.shadeTone
          const sx = (u * surf[ai] + f * surf[bi] + k * surf[ci]) * (atlas.width - 1)
          const sy = (u * surf[ai + 1] + f * surf[bi + 1] + k * surf[ci + 1]) * (atlas.height - 1)
          const a1 = sx - Math.floor(sx),
            b1 = sy - Math.floor(sy)
          const next = off + 4 * atlas.width
          const data = atlas.data
          const wa = (1 - a1) * (1 - b1),
            wb = a1 * (1 - b1),
            wc = (1 - a1) * b1,
            wd = a1 * b1
          red +=
            ((data[off] * wa + data[off + 4] * wb + data[next] * wc + data[next + 4] * wd) * tone[0] - red) *
            amount
          green +=
            ((data[off + 1] * wa + data[off + 5] * wb + data[next + 1] * wc + data[next + 5] * wd) * tone[1] -
              green) *
            amount
          blue +=
            ((data[off + 2] * wa + data[off + 6] * wb + data[next + 2] * wc + data[next + 6] * wd) * tone[2] -
              blue) *
            amount
        }
        if (this.lashes && r[4 * i + 3]) {
          const fade = clamp(alpha * this.lidOpacity)
          red = r[4 * i] + (red - r[4 * i]) * fade
          green = r[4 * i + 1] + (green - r[4 * i + 1]) * fade
          blue = r[4 * i + 2] + (blue - r[4 * i + 2]) * fade
        } else depth[i] = z
        r[4 * i] = red
        r[4 * i + 1] = green
        r[4 * i + 2] = blue
        r[4 * i + 3] = 255
      }
    }
  }
  forceContextLoss() {}
  dispose() {
    this.v = this.depth = new Float32Array()
    this.used = new Uint32Array()
    this.canvas.width = 1
    this.canvas.height = 1
    this.frame = this.ctx.createImageData(1, 1)
  }
}
