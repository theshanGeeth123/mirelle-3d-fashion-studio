import { LapSurface } from './lap'
import { LimbSupport } from './support'
import { dressCuts } from './dress'
import { embroider, updateStitches } from './embroidery'
import { bodyAt } from './living'
import { idleAt, performanceStage } from './behaviour'
import { imprint } from './fabric/print'
import { type Finish } from './fabric/catalog'
import { flexibility, SeatedCloth } from './seatedCloth'
import { ClothNormals } from './clothNormals'
import { furniture } from './blocking'
import { setting, type Setting } from './setting'
import { ShoulderContact } from './shoulder'
import { FitShell } from './fitShell'
import { HemContact } from './clearance'
import { contactField } from './contact'
import { silhouette } from './faceBorder'
import { eyeSurface } from './optics'
import { edging, asymmetry, flared, liftExtra, sockTop, uniformCut } from './couture'
import { clothesUniforms } from './textiles'
import { pattern } from './pattern'
import { tailoring } from './workwear'
import { schoolDress, drape } from './island'
import { weave } from './weave'
import { neckwear } from './collar'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'
import { motionAt } from './actions'
import { mobileMaterial } from './motion'
import { fitPanels } from './panels'
import { Block, clearContours, panels, foldPanels, pinStitch, clearStraps } from './finishing'
import { Surface as Envelope, dressSurface } from './surface'
import { sculptHead } from './relief'
import { SubtleExpression } from './expression'
import { surfaceLandmarks } from './surfaceLandmarks'
import { settleHair } from './hairfit'
import { HairMotion } from './wind'
import { shoulderContour, biasFolds, torsoGuide, fitBodice } from './drape'
import { groom } from './groom'
import { refine, type ExpressionDelta } from './refine'
import { anatomy, polish } from './sculpture'
import { tailored } from './catalog'
import { atlasFor, portraitUV } from './portrait'
import * as T from 'three'
import {
  active,
  foundation,
  clamp,
  hairMaps,
  models,
  piece,
  type Look,
  type Stage,
  type Surface,
} from './catalog'
import { type Assets, type Geo } from './assets'
import { fabric, hair, skin } from './material'
import { morph, ramp, smoothNormals, TailorRig, vec } from './rig'
import { details } from './details'
export function disposeTree(g: T.Object3D) {
  g.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose()
      for (const m of [o.material].flat()) m.dispose()
    }
  })
}
const white = () => new T.Color('white')
function reciprocal(s: string) {
  const c = new T.Color(s)
  return new T.Color(1 / Math.max(c.r, 0.001), 1 / Math.max(c.g, 0.001), 1 / Math.max(c.b, 0.001))
}
export class Character {
  rig: TailorRig
  private lod: {
    g: T.BufferGeometry
    full: T.BufferAttribute
    coarse: T.BufferAttribute
  }[] = []
  private low = false
  private originalShader = false
  private variants = new Map<
    T.Mesh,
    {
      full: T.Material
      low: T.Material
    }
  >()
  // The original vertices are the first block in each smooth mesh. Changing
  // the index buffer keeps poses and hem movement intact on slower hardware.
  interactiveLOD(enabled: boolean, originalShader = false) {
    if (this.low === enabled && this.originalShader === originalShader) return
    this.originalShader = originalShader
    this.low = enabled
    if (enabled && !originalShader && !this.variants.size) {
      const variants = new Map<T.Material, T.Material>()
      this.rig.root.traverse((o) => {
        if (!(o instanceof T.Mesh) || Array.isArray(o.material)) return
        const full = o.material
        if (!variants.has(full)) variants.set(full, mobileMaterial(full))
        this.variants.set(o, {
          full,
          low: variants.get(full)!,
        })
      })
    }
    for (const [o, ms] of this.variants) o.material = enabled && !originalShader ? ms.low : ms.full
    this.lastBlink = -1
    for (const part of this.lod) {
      // The seated cloth pass writes skin weights and normals for the entire panel.
      // Keep its complete triangle list during a drag and when the lens settles.
      const cloth = this.skirt?.g === part.g || this.drapes.some((p) => p.g === part.g)
      part.g.setIndex(enabled && !cloth ? part.coarse : part.full)
    }
  }
  eyes: T.Mesh[] = []
  blink: {
    g: T.BufferGeometry
    delta: ExpressionDelta
    rest: Float32Array
  }[] = []
  lastBlink = -1
  private expression?: SubtleExpression
  drapes: {
    g: T.BufferGeometry
    p: T.BufferAttribute
    rest: Float32Array
  }[] = []
  skirt?: {
    g: T.BufferGeometry
    positions: T.BufferAttribute
    rest: Float32Array
  }
  locks?: {
    p: T.BufferAttribute
    rest: Float32Array
  }
  hairMotion?: HairMotion
  private shoulders?: ShoulderContact
  private clearance?: HemContact
  private lap?: LapSurface
  private panels?: SeatedCloth[]
  private movementNormals = new Map<T.BufferGeometry, ClothNormals>()
  private lightCloth(g: T.BufferGeometry, rest: Float32Array, changed: boolean) {
    if (!changed) {
      this.movementNormals.get(g)?.restore()
      return
    }
    if (!this.movementNormals.has(g)) this.movementNormals.set(g, new ClothNormals(g, rest))
    this.movementNormals.get(g)!.update()
  }
  private settingKey = ''
  private stand?: T.Group
  private contact?: Uint32Array
  private support?: LimbSupport
  private setSurface(c: Setting | undefined, s: Stage) {
    const tag = !c ? '' : c.edge ? 'edge' : c.table ? 'table' : c.flat ? 'mat' : 'seat'
    if (this.settingKey !== tag) {
      // Remove references to materials of the previous set before detaching.
      this.stand?.traverse((o) => {
        if (o instanceof T.Mesh) {
          const pair = this.variants.get(o)
          if (pair) {
            pair.low.dispose()
            o.material = pair.full
            this.variants.delete(o)
          }
        }
      })
      this.settingKey = tag
      if (this.stand) {
        this.stand.removeFromParent()
        disposeTree(this.stand)
        this.stand = undefined
      }
      if (c) {
        this.stand = furniture(c)
        this.rig.root.add(this.stand)
      }
    }
    if (!c || !this.stand) return
    this.stand.visible = true
    const rig = this.rig
    const body = this.meshes.get('form')!
    const p = body.geometry.attributes.position
    if (!this.contact) {
      const ids: number[] = []
      for (let i = 0; i < p.count; i += 3) {
        const y = p.getY(i)
        if (y > -2.18 && y < 1.24 && Math.abs(p.getX(i)) < 1.58) ids.push(i)
      }
      this.contact = new Uint32Array(ids)
    }
    let bottom = Infinity
    const v = new T.Vector3()
    for (const i of this.contact) {
      body.getVertexPosition(i, v)
      bottom = Math.min(bottom, v.y)
    }
    const lift = c.seat - bottom + 0.019
    rig.root.position.y = lift * rig.scale
    this.stand.position.y = -lift
    rig.root.updateMatrixWorld(true)
    this.support ??= new LimbSupport(rig, this.meshes)
    this.support.fit(s, c, lift)
    for (const patch of this.stand.children) {
      const id = patch.userData.anchor
      if (!id) continue
      const bone = rig.bones[id],
        hand = id === 6 || id === 12
      const pt = hand ? v.set(id === 6 ? 0.08 : -0.08, -0.43, 0.47) : v.set(0, -0.39, -0.09)
      this.stand.worldToLocal(bone.localToWorld(pt))
      patch.visible = !hand || pt.y < c.seat + 0.65
      if (patch.visible) {
        patch.position.x = pt.x
        patch.position.z = pt.z
        patch.rotation.z = hand ? (id === 6 ? -0.53 : 0.53) : 0
      }
    }
    rig.root.updateMatrixWorld(true)
    rig.sk.update()
  }
  floor = 0
  top = 16
  center = vec()
  meshes = new Map<string, T.SkinnedMesh>()
  geometry(k: string) {
    return this.assets.data.get(k)!
  }
  // Garments tied to the body through shader masks use the same coverage
  // test as a worn set. Isolating them does not expose the figure.
  recolor(next: Look) {
    const old = this.look
    if (
      next.wear.tie === 'Sailor scarf' &&
      old.wear.colors[old.wear.dress || old.wear.top]?.trim !==
        next.wear.colors[next.wear.dress || next.wear.top]?.trim
    )
      return false
    const changes = active(next.wear).filter(
      (id) => JSON.stringify(next.wear.colors[id]) !== JSON.stringify(old.wear.colors[id]),
    )
    if (!changes.length || changes.some((k) => ['Nails'].includes(k))) return false
    const copy = structuredClone(next)
    for (const k of changes) {
      const a = copy.wear.colors[k],
        b = old.wear.colors[k]
      if (
        dressCuts.includes(k) &&
        (a.atelier?.depth ?? 18) === (b.atelier?.depth ?? 18) &&
        (a.atelier?.waves ?? 16) === (b.atelier?.waves ?? 16)
      ) {
        if (b.atelier) a.atelier = b.atelier
        else delete a.atelier
      }
      for (const key of ['color', 'trim', 'accent'] as const)
        copy.wear.colors[k][key] = old.wear.colors[k][key]
    }
    if (JSON.stringify(copy) !== JSON.stringify(old)) return false
    this.interactiveLOD(false)
    const uniforms = clothesUniforms(next.wear)
    const skin = this.meshes.get('form')!.material as T.Material
    for (const [name, u] of Object.entries(uniforms)) skin.userData.layers[name].value = u.value
    this.rig.root.traverse((o) => {
      if (!(o instanceof T.Mesh) || !changes.includes(o.userData.owner)) return
      const k = o.userData.owner,
        prior = old.wear.colors[k],
        future = next.wear.colors[k]
      const mat = o.material
      if (mat.userData.stitches) updateStitches(mat, future)
      const dyestuff = mat.userData.weave
      if (dyestuff) {
        dyestuff.yarnA.value.set(future.trim)
        dyestuff.yarnB.value.set(future.accent)
      }
      if (!mat.color) return
      const key = (['color', 'trim', 'accent'] as const).find(
        (n) => mat.color.getHexString() === prior[n].slice(1).toLowerCase() && prior[n] !== future[n],
      )
      if (!key) return
      mat.color.set(future[key])
      if (mat.sheenColor) mat.sheenColor.copy(mat.color).lerp(new T.Color('#fff4ed'), 0.177)
    })
    for (const pair of this.variants.values()) if (pair.low !== pair.full) pair.low.dispose()
    this.variants.clear()
    this.look = next
    this.rig.l = next
    return true
  }
  display(mode: string, selected: string, include?: string[], explode = false) {
    const w = this.look.wear,
      solo = mode === 'Piece',
      fitting = mode === 'Try on'
    const ids = solo ? [selected] : include || [...active(w), ...w.gear, 'Tie']
    const legs = !!((w.socks && ids.includes(w.socks)) || (w.stockings && ids.includes(w.stockings)))
    const base = foundation(w.dress) && ids.includes(w.dress)
    this.rig.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const key = o.userData.owner
      if (key === 'Studio set') {
        o.visible = fitting
        return
      }
      if (key === 'form') {
        const iso = o.material.userData.isolate
        if (iso) iso.value = fitting ? 0 : legs ? (base ? 3 : 2) : 1
        o.visible = fitting || base || legs
        o.castShadow = fitting
        return
      }
      o.visible = fitting || ids.includes(key)
      if (!o.userData.origin) o.userData.origin = o.position.clone()
      const shift =
        explode && !fitting && !solo
          ? key === w.layer
            ? -3.12
            : key === w.shoes
              ? 2.51
              : key === 'Tie'
                ? 2.41
                : key === 'Bag'
                  ? -1.31
                  : key === w.bottom && !w.dress
                    ? -1.17
                    : 0
          : 0
      if (o instanceof T.SkinnedMesh) o.bindMatrix.makeTranslation(shift, 0, 0)
      else o.position.copy(o.userData.origin).x += shift
      o.userData.shift = shift
    })
  }
  constructor(
    public assets: Assets,
    public look: Look,
    preparedFace?: HTMLImageElement,
  ) {
    const l = look,
      w = l.wear,
      h = l.shape,
      tex = (str: string) => assets.images.get(str)!
    const base = this.geometry('form'),
      rig = (this.rig = new TailorRig(base, l)),
      lined = foundation(w.dress),
      initial = morph(base, h),
      fit = lined ? fitPanels(base, this.geometry('foundation'), h, initial) : null,
      src = fit?.src || base,
      wearing = active(w).filter((k) => !['form', 'foundation'].includes(piece(k).asset))
    const hide = new Set(wearing.flatMap((i) => this.geometry(piece(i).asset)?.hide || []))
    const body = fit?.position || initial
    // The body mesh is intentionally open where a fitted textile is welded
    // in. Sample the closed surface for fitting, without changing visibility.
    let shell: FitShell | undefined
    let closed: ReturnType<typeof fitPanels> | undefined
    const cover = () => (closed ??= fitPanels(base, assets.data.get('foundation')!, h, initial))
    const collisionBody = () => (shell ??= new FitShell(cover()).include(this.meshes.get('form')!.geometry))
    let coverage: Envelope | undefined
    function fittedSurface() {
      if (coverage) return coverage
      const fitted = cover()
      return (coverage = new Envelope(-2.15, -1.68, 4.3, 6.52, 42, -4).stamp(fitted.position, fitted.src.idx))
    }
    let block: Block | undefined
    let strap: ReturnType<typeof shoulderContour> | undefined
    let torso: ReturnType<typeof torsoGuide> | undefined
    const figure = src
    const point = (x: number, y: number, z: number) => {
      let best = Infinity,
        id = 0
      for (let j = 0; j < src.point.length; j += 3) {
        const d = (src.point[j] - x) ** 2 + (src.point[j + 1] - y) ** 2 + (src.point[j + 2] - z) ** 2
        if (d < best) {
          best = d
          id = j
        }
      }
      return vec(body[id], body[id + 1], body[id + 2])
    }
    // Move the occlusion boundary with the hem. Use rest space for the segment limits.
    const dressBottom: Record<string, number> = {
      college: -4.82,
      ward: -4.88,
      midi: -4.91,
      day: -4.46,
      sheath: -3.17,
      wrap: -4.13,
      maxi: -6.45,
      gown: -6.55,
      sari: -6.83,
      osariya: -6.83,
    }
    const night = w.islandStyle
    const cocktail = w.dress === 'gown' && (night === 15 || night === 16)
    const edge =
      night === 22 && w.dress === 'wrap'
        ? -3.54 + w.colors.wrap.hem * 0.0106
        : cocktail
          ? -2.73 + w.colors.gown.hem * 0.0052
          : (dressBottom[w.dress] ?? 0) +
            (w.colors[w.dress]?.hem || 0) * (schoolDress(w.dress) ? 0.0064 : 0.0106)
    const lower = w.dress || w.bottom,
      hemSurface = w.colors[lower],
      uniform = uniformCut(w, lower)
    const custom = (lower === 'skirt' || lower === 'college') && hemSurface.custom
    const waistY = custom ? pattern(hemSurface, h, lower === 'college').waist : 0
    const hemLine = custom ? pattern(hemSurface, h, lower === 'college').hem : 0
    const extra = custom ? 0 : liftExtra(lower, hemSurface, w)
    const sockY = sockTop(w.socks, w.colors[w.socks]?.hem || 0)
    const mixed = (x: number) => (uniform ? 0 : asymmetry(hemSurface, x))
    const roll = !w.dress && w.top === 'oxford' && w.colors.oxford.rolled && !w.layer
    const axes = [5, 11].map((k) => rig.joints[k + 1].clone().sub(rig.joints[k]).normalize())
    const radial = vec()
    const part = (tag: string, material: T.Material, asset = tag, surf?: Surface) => {
      const src = tag === 'form' ? figure : this.geometry(asset),
        isSkin = tag === 'form',
        isHair = tag === l.hair
      const g = new T.BufferGeometry(),
        count = src.id.length
      const a = isSkin
        ? body
        : morph(
            src,
            surf
              ? {
                  ...h,
                  hem: surf.hem,
                  neckline: surf.neckline,
                }
              : h,
          )
      const rgb = new Float32Array(count * 3).fill(1),
        mask = new Uint8Array(count)
      const rest = isSkin ? src.rest! : src.point
      // In the long wrap, map the morphed sheath hem to the actual ankle.
      let skirtExtension = 4.12
      if (drape(tag)) {
        let low = Infinity
        for (let i = 1; i < a.length; i += 3) low = Math.min(a[i], low)
        skirtExtension = low - rig.joints[9].y - 0.269
      }
      const jacket = w.layer === tag,
        foot = tag === w.shoes
      for (let i = 0; i < count; i++) {
        const j = 3 * i,
          x = rest[j],
          y = rest[j + 1],
          z = rest[j + 2],
          X = Math.abs(x)
        if (isSkin) {
          const g = (a: number, b: number) => Math.exp(-a * a - b * b)
          if (X < 1.91 && y > 3.6 && y < 5.24) {
            a[j + 2] +=
              0.028 * g((X - 0.84) / 0.52, (y - 4.47 + 0.13 * X) / 0.11) * ramp((z - 0.41) / 0.26) -
              0.027 * g((X - 0.78) / 0.4, (y - 4.06) / 0.65) * ramp(-z / 0.53)
          }
          if (y < -2 && X < 2.46) {
            a[j + 2] += 0.025 * g((X - 1.34) / 0.36, (y + 3.59) / 0.29) * ramp((z - 0.55) / 0.38)
            a[j + 2] -= 0.035 * g((X - 1.39) / 0.4, (y + 5.1) / 0.72) * ramp(-z / 0.24)
            a[j] += Math.sign(x) * 0.023 * g((X - 1.88) / 0.17, (y + 7.66) / 0.16)
            if (w.shoes === 'bare' || w.shoes === 'sandals')
              a[j + 1] += 0.061 * g((X - 1.46) / 0.27, (z - 0.73) / 0.4) * ramp((-y - 8.01) / 0.34)
          }
          if (X > 2.45 && X < 5.23) {
            a[j + 2] += 0.024 * g((X - 3.15) / 0.22, (y - 2.71) / 0.21)
            a[j + 1] += 0.017 * g((X - 4.51) / 0.28, (z - 2.06) / 0.29) * Math.cos(29 * x)
          }
          if (lined && w.dress !== 'fitting' && X < 1.58 && y > 2.61 && y < 4.01 && z > 0.71) {
            // The lined, shaped cups distribute tension smoothly over the front.
            const v = ramp((z - 0.74) / 0.62) * ramp((y - 2.61) / 0.35) * ramp((4.01 - y) / 0.46)
            const curved =
              1.413 +
              0.107 * Math.exp(-(((X - 0.695) / 0.42) ** 2)) -
              0.44 * (y - 3.32) ** 2 -
              0.48 * Math.max(0, X - 0.91)
            a[j + 2] += v * (curved - z) * 0.76
          }
          // The thumb rests closer to the palm than in the fitting rig.
          if (X > 3.61 && X < 4.34 && z > 1.86 && y < 1.62) {
            const tuck = ramp((z - 1.86) / 0.57) * ramp((4.34 - X) / 0.29)
            a[j] += 0.124 * Math.sign(x) * tuck
            a[j + 1] -= 0.084 * tuck
            a[j + 2] -= 0.06 * tuck
          }
          const hand = X > 3.45
          if (hide.has(src.id[i])) mask[i] = 1
          if (w.dress && !lined && y < 0 && X < 3.48)
            mask[i] =
              y > edge + extra + mixed(x) ||
              (['boot', 'trainers', 'heels', 'flats'].includes(w.shoes) && y < -7 && hide.has(src.id[i]))
                ? 1
                : 0
          if (
            (w.dress === 'osariya' || w.colors[w.dress]?.sleeves) &&
            X > 1.39 &&
            X < 2.24 &&
            y > 3.59 &&
            y < 4.61
          )
            mask[i] = 1
          if (schoolDress(w.dress)) {
            if (y > -0.35 && y < 4.45 && X < 2.08) mask[i] = 1
            // This part of the upper arm is always inside the short sleeve.
            // Measure its length in the arm frame, including changed proportions.
            if (X > 1.77 && y > 2.58 && y < 4.71) {
              const bone = x > 0 ? 4 : 10
              const origin = rig.joints[bone]
              const direction = vec()
                .subVectors(rig.joints[bone + 1], origin)
                .normalize()
              const d = radial.fromArray(a, j).sub(origin).dot(direction)
              if (d > 0.185 && d < 1.255) mask[i] = 1
            }
          }
          if (w.layer && X > 1.85 && X < 3.99 && y > 1.54 && y < 4.45) mask[i] = 1
          const torso = X < 2.12 && y > -0.95 && y < 4.35
          if (!lined && torso && y < 0.91 && y > -0.42) mask[i] = 1
          if (w.layer && X > 1.84 && y > 1.84 && y < 4.52) mask[i] = 1
          if (w.layer && y > -0.22 && y < 4.22 && X < 1.75 && z < 0.15) mask[i] = 1
          if (w.top === 'knit' && !w.dress && y > 0.46 && y < 4.64 && (X < 2.12 || y > 1.96)) mask[i] = 1
          if (w.top === 'tee' && !w.dress && y > 1.28 && y < 4.42 && X < 2.23) mask[i] = 1
          if (!w.dress && w.bottom === 'skirt' && X < 2.84 && y < 0.51 && y > -7.45)
            mask[i] =
              y >
              (night === 18 && w.layer === 'blazer' ? -3.78 : -5.4) +
                w.colors.skirt.hem * 0.0115 +
                extra +
                mixed(x)
                ? 1
                : 0
          if (!w.dress && (lower === 'tier' || lower === 'sarong') && X < 2.9 && y < 0.51 && y > -7.31)
            mask[i] = y > (lower === 'tier' ? -6.23 : -6.82) + extra + mixed(x) ? 1 : 0
          if (!w.dress && w.bottom === 'pants' && y < 1.18 && y > -7.35) mask[i] = 1
          if (!w.dress && w.bottom === 'denim' && y < 0.9 && y > -0.62) mask[i] = 1
          if (w.dress === 'gown' && !cocktail && y < 1.33 && y > Math.max(-6.5, edge + mixed(x)) && X < 2.6)
            mask[i] = 1
          if (['sari', 'osariya'].includes(w.dress) && X < 2.9 && y < 0.98 && y > -6.94) mask[i] = 1
          // Keep lower legs continuous inside long garments. A moving
          // hem must never determine whether the calf connects to the ankle.
          if (
            y < (w.dress === 'gown' && !cocktail ? -5.7 : -4.45) &&
            y > -7.09 &&
            X < 2.91 &&
            ((w.dress && !lined) || (!w.dress && ['skirt', 'tier', 'sarong'].includes(lower)))
          )
            mask[i] = 0
          if (w.shoes === 'trainers' && y < -7.61) mask[i] = 1
          if (w.shoes === 'boot' && y < -7.19) mask[i] = 1
          if (y < -7.1 && w.shoes === 'heels' && z < 0.57) mask[i] = 0
          if (y < -7.86 && w.shoes === 'heels' && z > 0.68) mask[i] = 1
          if (hand && y > -0.65 && (!w.layer || X > 4.04 || y < 1.52)) mask[i] = 0
          if (!w.dress && tailored(w.top)) {
            if (y > 0.1 && y < 4.53 && X < 1.91) mask[i] = 1
            if (y > 3.61 && y < 4.53 && X >= 1.91 && X < 2.46) mask[i] = 1
            if (
              ((['hood', 'oxford'].includes(w.top) && !w.colors[w.top].rolled) || w.layer) &&
              X > 1.99 &&
              X < 4.1 &&
              y > 1.68 &&
              y < 4.52
            )
              mask[i] = 1
            if (roll && X > 2.08 && y > 1.25 && y < 4.53) {
              const side = x > 0 ? 0 : 1
              if (
                radial
                  .fromArray(a, j)
                  .sub(rig.joints[5 + 6 * side])
                  .dot(axes[side]) < 0.59
              )
                mask[i] = 1
            }
            if (w.top === 'linen' && X > 1.96 && X < 2.77 && y > 3.11 && y < 4.45) mask[i] = 1
          }
          if (
            !w.dress &&
            tailored(w.bottom) &&
            y < 1.09 &&
            y >
              ({
                sportshort: -1.61,
                tailshort: -2.61,
                sarong: -6.84 + extra + mixed(x),
                chinos: -7.1,
              }[w.bottom] ?? -7.36) &&
            X < 2.46
          )
            mask[i] = 1
          if (tailored(w.shoes) && y < -7.56) mask[i] = 1
          if (w.socks && y < -3.48 && y > -7.67 && X < 2.63) {
            const edge = sockY - y
            const band =
              (0.014 -
                w.colors[w.socks].snug * 0.00009 +
                (0.024 + 0.00019 * w.colors[w.socks].cuffWidth) *
                  Math.exp(-(((edge - 0.09) / (0.092 + w.colors[w.socks].cuff * 0.00058)) ** 2))) *
              ramp((edge + 0.015) * 66) *
              ramp((y + 7.67) * 3)
            a[j] += band * (x - Math.sign(x) * (1.52 + 0.062 * (y + 6))) * 2
            a[j + 2] += band * (z - 0.37) * 2
          }
          if (custom && y < 0.56 && y > -4.45 && X < 2.81) mask[i] = a[j + 1] > hemLine + 0.47 ? 1 : 0
          if (l.wear.gear.includes('Nails') && X > 3.6 && y < 1.45 && z > 1.75) {
            const nail = [
              [3.89, 0.98, 2.6],
              [4.45, 0.58, 2.85],
              [4.68, 0.33, 2.67],
              [4.8, 0.28, 2.39],
              [4.76, 0.38, 2.08],
            ].some(([xx, yy, zz]) => (X - xx) ** 2 + (y - yy) ** 2 + (z - zz) ** 2 < 0.0085)
            if (nail) new T.Color(l.wear.nails).multiplyScalar(2).toArray(rgb, j)
          }
        }
        if (isHair) {
          const q = rig.joints[3]
          const crown = ramp((y - 6.65) / 0.83)
          a[j] += h.part * 0.0016 * crown + h.curl * 0.00033 * Math.sin(y * 31 + z * 12)
          a[j + 1] +=
            h.hairline * 0.00152 * ramp((z - 0.68) * 3) * (1 - crown) +
            h.curl * 0.00031 * Math.sin(21 * x + 16 * z) +
            h.fade * 0.002 * ramp((X - 0.59) * 4) * (1 - crown)
          a[j + 2] += h.curl * 0.00026 * Math.cos(x * 25 + 8 * y)
          // Draw the leading edge back to the hairline in profile.
          if (tag === 'pony' || tag === 'bun') {
            const contact = ramp((z - 0.82) / 0.366) * ramp((7.625 - y) / 0.331) * ramp((0.65 - X) / 0.324)
            a[j + 2] -= 0.046 * contact
            a[j + 1] -= 0.024 * contact
          }
          if (tag.startsWith('short')) a[j + 1] += h.length * 0.0027 * crown
          a[j] *= 1 + h.volume * 0.0012
          a[j + 2] += (a[j + 2] - q.z) * h.volume * 0.0013
          a[j + 1] += h.volume * 0.0012 * ramp((y - 6.45) / 1.1)
          if (!['bun', 'coils'].includes(tag)) a[j + 1] -= Math.max(0, 6.16 - y) * h.length * 0.0027
          if (['waves', 'straight'].includes(tag)) {
            const loose = ramp((6.69 - y) / 1.96)
            const lean = tag === 'straight' ? 0.048 : 0.054
            // Reduce the wide, hard ridges in the long wave shell and
            // stagger their crests without narrowing the hair at the scalp.
            if (tag === 'waves') {
              const body = ramp((6.47 - y) / 1.47),
                outer = ramp((X - 0.42) / 1.07)
              // Desynchronise the waves on neighbouring locks to keep the
              // parting fixed and break up horizontal ridges on the lengths.
              const phase = (y - 4.765) * 5.1 + 0.82 * x + 1.24 * z
              const width = 1 - (0.141 + 0.036 * Math.cos(phase)) * outer * body
              a[j + 2] += 0.044 * body * Math.sin(phase + 0.74 * x)
              a[j] *= width
              a[j + 1] += body * (0.095 * Math.sin(x * 2.2 + z * 0.7) + 0.045 * Math.sin(4.8 * x + z))
            }
            a[j] += loose * (lean + 0.00051 * h.curl) * Math.sin(3.52 * y + 2.81 * x + z * 1.53)
            a[j + 2] += loose * 0.053 * Math.sin(y * 3.24 + x * 4.2)
            const parting = ramp((y - 7.14) / 0.55) * ramp((z + 0.37) / 0.82)
            a[j + 1] += (0.036 + 0.024 * Math.sin(5.91 * x + 0.53)) * parting
            a[j] += 0.058 * parting
          }
          if (tag === 'braids') {
            a[j + 1] += 0.168 * ramp((z - 0.55) / 0.62) * ramp((7.67 - y) / 0.81)
          }
          if (tag === 'fringe') {
            a[j + 1] += 0.034 * Math.sin(x * 16.51) * ramp((z - 0.9) * 4) * (1 - crown)
          }
          if (tag === 'bob') {
            // Draw the side fringe back from the eyes.
            const fringe = ramp((z - 0.63) / 0.69) * ramp((7.57 - y) / 0.78) * ramp((0.66 - x) / 0.62)
            const edge = ramp((x + 1.03) / 1.11)
            a[j] -= 0.83 * fringe * edge
            a[j + 1] += 0.245 * fringe * edge
            a[j + 2] -= 0.38 * fringe
            // Continue the swept side into the jaw, with a turned-under
            // perimeter instead of a flat panel ending in front of the ear.
            const low = ramp((6.92 - y) / 0.91)
            const left = ramp((-a[j] - 0.36) / 0.39)
            const sweep = low * left * ramp((a[j + 2] - 0.36) / 0.62)
            a[j] += 0.126 * sweep + 0.047 * low * left
            a[j + 2] -= 0.249 * sweep
            a[j + 1] -= low * (0.122 + 0.056 * Math.sin(6.18 * x + 4.24 * z) + 0.043 * left)
          }
          if (tag === 'bun' && z < -0.32) {
            a[j + 1] -= 0.37 * ramp((-z - 0.32) / 0.36) * ramp((y - 6.22) / 0.75)
            a[j + 2] += 0.08 * ramp((-z - 0.53) / 0.18)
          }
        }
        if (surf) {
          const col = white()
          if (src.details?.[i]) col.copy(new T.Color(surf.trim)).multiply(reciprocal(surf.color))
          if (tag === 'heels' && z < 0.61 && y > -8.121) mask[i] = 1
          if (tag === 'heels' && z > 1.6) a[j + 2] += (z - 1.6) * 0.43
          if (tag === 'gown') {
            // Re-cut the flared lower panels along their original vertical grain.
            const t = clamp((1.03 - y) / 8.255)
            if (cocktail) {
              const shorten = 4.29 + surf.hem * 0.005
              const takeIn = 1 - (night === 15 ? 0.421 : 0.387) * t ** 1.35
              const pleating =
                night === 15 ? 0.011 * Math.cos(y * 9 + 2 * x) * t : 0.016 * Math.sin(5.4 * y + 2 * x) * t
              a[j + 2] += pleating
              a[j + 1] += shorten * t
              a[j] *= takeIn
              a[j + 2] = 0.3 + (a[j + 2] - 0.3) * takeIn
            } else {
              a[j + 1] += surf.hem * 0.006 * t
              if (night === 14) {
                a[j] *= 1 - 0.205 * t
                a[j + 2] = 0.3 + (a[j + 2] - 0.3) * (1 - 0.21 * t)
              }
            }
          }
          if (((night === 13 || night === 19) && tag === 'sheath') || (tag === 'wrap' && night === 22)) {
            const angle = Math.atan2(x, z - 0.31)
            const k = ramp((1.5 - y) / 1.3)
            const tighten = k * ramp((-y + 0.3) / 3.4) * (night === 22 ? 0.115 : 0.065)
            const drape =
              0.011 * k * Math.sin(4.1 * y + 1.3 * Math.sin(angle) + 1.28 * x) * (night === 13 ? 0.33 : 1)
            if (night === 22) {
              a[j + 1] += 0.59 * ramp((-y + 0.12) / 4.3)
            }
            a[j] *= 1 - tighten + drape
            a[j + 2] = 0.28 + (a[j + 2] - 0.28) * (1 - tighten * 0.73 + drape)
          }
          if (schoolDress(tag)) {
            const waist = rig.joints[1].y + 0.74 + surf.neckline * 0.0022
            const stem = ramp((2.3 - X) / 0.63),
              under = ramp((waist + 1.27 - a[j + 1]) / 1.33) * stem
            const fit = 1 - 0.091 * under + 0.031 * surf.cut * stem
            a[j] *= fit
            a[j + 2] = 0.39 + (a[j + 2] - 0.39) * fit
            if (X < 2.09) {
              const sy = a[j + 1]
              const balance = (1 - ramp((sy - waist - 0.13) / 0.82)) * ramp((waist + 0.77 - sy) / 0.54)
              const wr =
                1.413 *
                clamp(1 + 0.00107 * h.waist + 0.00128 * h.build + 0.00035 * h.ribs, 0.79, 1.35) *
                (1 + 0.032 * surf.cut)
              const dr =
                1.055 * clamp(1 + 0.00118 * h.build + 0.00088 * h.abdomen + 0.00041 * h.waist, 0.78, 1.37)
              const distance = Math.hypot(a[j] / wr, (a[j + 2] - 0.385) / dr)
              const pull = 1 + balance * (1 / Math.max(0.66, distance) - 1)
              a[j] *= pull
              a[j + 2] = 0.385 + (a[j + 2] - 0.385) * pull
              if (sy < waist + 0.05) {
                a[j + 1] = waist + 0.05 + (sy - waist - 0.05) * 0.38
                const taper = ramp((waist + 0.1 - sy) / 0.64)
                a[j] *= 1 - 0.34 * taper
                a[j + 2] = 0.33 + (a[j + 2] - 0.33) * (1 - 0.37 * taper)
              }
            }
            if (X > 2.035) {
              const arm = rig.joints[x > 0 ? 4 : 10],
                axis = rig.joints[x > 0 ? 5 : 11].clone().sub(arm).normalize()
              const d = vec(a[j], a[j + 1], a[j + 2])
                .sub(arm)
                .dot(axis)
              const move = -0.69 * Math.max(0, d - 0.61)
              if (d > 0.49) {
                const normal = vec(a[j], a[j + 1], a[j + 2])
                  .sub(arm)
                  .addScaledVector(axis, -d)
                const fit = Math.min(
                  1.1,
                  clamp(0.503 + 0.00088 * h.build + 0.00089 * h.arm, 0.38, 0.68) /
                    Math.max(0.1, normal.length()),
                )
                const inward = ramp((d - 0.49) / 0.46) * (fit - 1)
                a[j] += normal.x * inward
                a[j + 1] += normal.y * inward
                a[j + 2] += normal.z * inward
              }
              a[j] += axis.x * move
              a[j + 1] += axis.y * move
              a[j + 2] += axis.z * move
            }
            if (src.details?.[i]) col.setScalar(0.91)
          }
          if (tag === 'scrub') {
            if (X > 1.8 && y < 4.68) {
              const o = rig.joints[x > 0 ? 4 : 10],
                axis = rig.joints[x > 0 ? 5 : 11].clone().sub(o).normalize()
              const normal = vec(a[j], a[j + 1], a[j + 2]).sub(o)
              const span = normal.dot(axis)
              normal.addScaledVector(axis, -span)
              const ease = 0.095 * ramp((X - 1.8) / 0.42) * ramp((span - 0.44) / 0.35)
              a[j] += normal.x * ease
              a[j + 1] += normal.y * ease
              a[j + 2] += normal.z * ease
            }
            if (y > 4 && X < 0.85 && z > 0.5) {
              const half = Math.max(0, 1 - X / 0.71)
              a[j + 1] -= 0.59 * half * ramp((y - 4.03) / 0.98)
              a[j + 2] += 0.29 * half * ramp((y - 4.05) / 0.85)
            }
            const v = ramp((2.03 - y) / 1.59)
            if (X < 2.05) {
              a[j] *= 1 + 0.061 * v
              a[j + 1] -= v * 0.29
              a[j + 2] += (z - 0.19) * 0.117 * v
            }
            if (src.details?.[i]) col.setScalar(1)
          }
          if (tag === 'skirt') {
            const t = clamp((1.36 - y) / 8.49)
            const jacketSkirt = night === 18 && w.layer === 'blazer'
            a[j + 1] += t * (jacketSkirt ? 3.18 + surf.hem * 0.0105 : 1.59 + surf.hem * 0.0115)
            const pleat = Math.cos(26 * Math.atan2(x, z - 0.3))
            const inset = w.layer ? 0.233 * ramp((y + 1.97) / 1.77) : 0
            const fold =
              -inset -
              (jacketSkirt ? 0.27 * t : 0) +
              ramp((1.05 - y) / 2.08) * (0.03 + 0.024 * pleat + 0.005 * (2 * pleat * pleat - 1)) -
              0.115 * ramp((-y - 1.35) / 4.1)
            a[j] += x * fold
            a[j + 2] += (z - 0.3) * fold
            col.multiplyScalar(1 + 0.115 * pleat * ramp((1.05 - y) / 2.08))
          }
          if (tag === 'gown') {
            a[j] *= 1 + 0.34 * ramp((0.4 - y) / 6.1)
            a[j + 2] += (z - 0.28) * 0.27 * ramp((0.4 - y) / 6.1)
          }
          if (tailored(tag)) {
            const upper = tag === w.top
            const away = ramp((2.33 - X) / 0.49)
            if (upper || jacket) {
              const hem = ramp((2.13 - y) / 1.25) * away
              const d = surf.cut * 0.049 * away + (upper && surf.tucked ? -0.18 : 0) * hem
              a[j] += x * d
              a[j + 2] += (z - 0.21) * d
              if ('layout' in surf) {
                const block = surf as unknown as Surface & {
                  body: number
                  sleeve: number
                }
                const grain = ramp((3.2 - y) / 1.46) * away
                const drop = ramp((1.8 - y) / 1.43)
                if (!surf.tucked) a[j + 1] -= (block.body || 0) * 0.0031 * hem
                if (['crew', 'linen', 'polo'].includes(tag)) {
                  const reach = ramp((X - 1.95) / 0.59) * (block.sleeve || 0) * 0.00172
                  a[j] += Math.sign(x) * reach
                  a[j + 1] -= reach * 1.22
                }
              }
              if (upper && surf.tucked) a[j + 1] += hem * 0.42
              if (upper && surf.tucked && custom && lower === 'skirt' && X < 2.24) {
                // Take up excess cloth below the belt without shortening the sleeves.
                const seam = waistY
                const inward = ramp((seam + 0.38 - a[j + 1]) / 0.62)
                a[j] *= 1 - 0.27 * inward
                a[j + 2] -= (a[j + 2] - 0.32) * 0.39 * inward
                if (a[j + 1] < seam - 0.135) mask[i] = 1
              }
              if (tag === 'navy') {
                // Let the lower front panel clear the thigh at the top of each stride.
                const flex = ramp((1.73 - y) / 1.25) * away
                a[j] += x * 0.027 * flex
                a[j + 2] +=
                  0.165 * flex * ramp((z - 0.22) / 0.85) + (src.details?.[i] && z > 0.94 ? 0.059 : 0)
              }
              if (upper && w.layer && (X > (w.layer === 'navy' ? 0.71 : 1.17) || z < 0.37)) mask[i] = 1
              if (upper && w.layer === 'navy' && y < 2.41 && !w.colors.navy.open) mask[i] = 1
              if (upper && w.bottom === 'sarong' && y < 0.93 && X < 2.31) mask[i] = 1
              if (upper && w.bottom === 'sarong' && X < 2.16) {
                a[j] *= 1 - 0.18 * hem
                a[j + 2] -= 0.17 * hem * (z - 0.24)
              }
              if (upper && tag === 'linen' && X > 2.42) {
                const t = ramp((X - 2.42) * 2.36)
                a[j] -= Math.sign(x) * t * 0.43
                a[j + 1] += t * 0.39
              }
              if (upper && w.layer) {
                const collar = 0
                a[j] *= 0.91 + 0.091 * collar
                a[j + 2] -= (z - 0.25) * (0.107 - 0.111 * collar)
              }
              // Roll the continuous sleeve up the actual forearm. Cutting on X
              // left a staircase of triangles as the elbow came towards the lens.
              if (roll && tag === 'oxford' && X > 2.32) {
                const side = x > 0 ? 0 : 1,
                  b = 5 + 6 * side,
                  axis = axes[side],
                  elbow = rig.joints[b]
                const span = radial.fromArray(a, j).sub(elbow).dot(axis)
                if (span > 0.18) {
                  const length = elbow.distanceTo(rig.joints[b + 1])
                  const t = clamp((span - 0.18) / (length - 0.16))
                  const s = ramp((t - 0.26) / 0.42)
                  radial.addScaledVector(axis, -span)
                  const radius = radial.length()
                  const ease =
                    (0.444 + 0.031 * ramp((t - 0.68) / 0.07)) * (1 + 0.0014 * h.arm + 0.001 * h.build)
                  radial.setLength(radius * (1 - s) + ease * s)
                  radial
                    .add(elbow)
                    .addScaledVector(axis, 0.18 + t * length * 0.37)
                    .toArray(a, j)
                  col.multiplyScalar(1 - 0.12 * Math.exp(-(((t - 0.68) / 0.041) ** 2)))
                }
              }
              if (jacket && surf.open && z > 0.35)
                a[j] +=
                  0.38 *
                  Math.sign(x) *
                  ramp((z - 0.35) / 0.74) *
                  ramp((4.45 - y) / 2) *
                  ramp((1.6 - X) / 1.11)
              if ((tag === 'polo' && y > 4.92 && X < 0.96) || X > 4.24)
                col.lerp(new T.Color(surf.trim).multiply(reciprocal(surf.color)), 0.25)
              if (z > 0.88 && X < 0.075 && ['oxford', 'linen', 'overshirt', 'field'].includes(tag))
                col.lerp(new T.Color(surf.accent).multiply(reciprocal(surf.color)), 0.43)
            }
            if (tag === 'sarong') a[j + 2] += 0.056 * ramp((z - 0.45) * 3)
            if (tag === w.bottom) {
              if (['jeans', 'chinos', 'pleat'].includes(tag)) {
                const foot = ramp((-y - 5.65) / 1.69)
                a[j] -= Math.sign(x) * (tag === 'pleat' ? 0.105 : tag === 'jeans' ? 0.094 : 0.013) * foot
                // Straighten the outer cut between calf and ankle.
                const shin = ramp((-y - 4.36) / 1.6) * (1 - foot * 0.54)
                a[j] -= Math.sign(x) * shin * (tag === 'pleat' ? 0.078 : 0.046)
                // Leave clearance between lining and waistband in a layered outfit.
                if (w.layer) {
                  const inner = ramp((y + 0.87) / 1.39)
                  a[j] *= 1 - 0.046 * inner
                  a[j + 2] -= (z - 0.12) * 0.103 * inner
                }
                a[j + 1] -= (tag === 'chinos' ? 0.287 : tag === 'pleat' ? -0.06 : 0.056) * foot
                a[j + 2] -= (z - 0.19) * 0.144 * foot
              }
              a[j] += (x - Math.sign(x) * (1.1 - y * 0.055)) * surf.cut * 0.088
              a[j + 2] += (z - 0.29) * surf.cut * 0.077
            }
          }
          if (w.layer && !jacket && !foot && !tailored(tag)) {
            if (tag === w.top) {
              a[j] *= 1 - 0.09 * ramp((4.75 - y) / 1.9)
              a[j + 2] -= (z - 0.2) * 0.08 * ramp((4.77 - y) / 1.5)
              if (X > 0.45 || y < 2.4 || z < 0.68) mask[i] = 1
            }
            if (tag === w.bottom) {
              a[j] *= 1 - 0.07 * ramp((y + 0.55) / 1.5)
              a[j + 2] -= (z - 0.29) * 0.08 * ramp((y + 0.55) / 1.5)
            }
          }
          if (tag === w.bottom && w.top === 'knit' && !w.layer) {
            a[j] *= 1 - 0.081 * ramp((y - 0.25) / 0.8)
            a[j + 2] -= 0.097 * (z - 0.27) * ramp((y - 0.25) / 0.83)
          }
          if (tag === w.bottom && w.top !== 'halter') a[j + 1] += 0.14 * ramp((y - 0.8) / 0.52)
          if (tag === 'blouse' || tag === 'tee') {
            const tuck = ramp((1.94 - y) / 0.55)
            a[j] *= 1 - tuck * 0.097
            a[j + 2] -= tuck * (z - 0.3) * 0.106
            a[j + 1] -= 0.25 * tuck
          }
          if (tag === 'knit' && X < 2.21) {
            a[j] *= 1 + 0.04 * ramp(2 - y)
            a[j + 2] += (z - 0.27) * 0.08 * ramp(2 - y)
          }
          if (tag === 'tee' || tag === 'knit' || tag === 'pants') {
            const r = tag === 'pants' ? 0.042 : 0.048
            a[j] += r * Math.sign(x) * ramp(X * 2.5)
            a[j + 2] += r * Math.sign(z - 0.33)
          }
          if (tag === 'sari' || tag === 'osariya') {
            const f = ramp((1.12 - y) / 4.39),
              angle = Math.atan2(x, z - 0.3)
            a[j + 1] -= f * skirtExtension
            if (y > 1.97 && (surf.sleeves || tag === 'osariya'))
              col.lerp(new T.Color(surf.accent).multiply(reciprocal(surf.color)), ramp((y - 1.97) / 0.27))
            a[j] *= 1 + f * 0.123
            a[j + 2] += f * (Math.cos(25 * angle + 0.25 * y) * 0.066 + 0.04)
            if (y < -3.13 || Math.abs(y - 1.52) < 0.056)
              col.copy(new T.Color(surf.trim)).multiply(reciprocal(surf.color))
          }
          if (jacket && w.bottom === 'skirt' && custom && X < 2.16) {
            const flare = ramp((waistY + 0.86 - y) / 1.63) * ramp((2.16 - X) / 0.32)
            a[j] += x * 0.03 * flare
            a[j + 2] += (z - 0.3) * 0.053 * flare
          }
          if (jacket && w.bottom === 'skirt') {
            const widen = ramp((1.59 - y) / 1.8) * ramp((2.55 - X) / 0.59)
            a[j] += x * 0.078 * widen
            a[j + 2] += (z - 0.3) * 0.106 * widen
          }
          if (jacket && X < 1.95 && y > 4.21) a[j + 1] += 0.065 * ramp((y - 4.21) / 0.56)
          if (tag === 'midi' || tag === 'maxi') {
            a[j] += Math.sign(x) * 0.021 * ramp((y - 1.4) / 2) * ramp((4.2 - y) / 0.44)
            a[j + 2] += 0.047 * ramp((z - 0.47) / 0.78) * ramp((y - 2.4) / 0.64) * ramp((4.34 - y) / 0.42)
          }
          if (
            tag === 'midi' ||
            tag === 'day' ||
            tag === 'sheath' ||
            tag === 'wrap' ||
            tag === 'maxi' ||
            tag === 'gown'
          ) {
            const f = ramp((-y + 0.2) / 3.5)
            a[j] *= 1 + f * 0.053
            a[j + 2] += (z - 0.26) * f * 0.046
          }
          if (tag === 'gown' && night === 14 && y > 2.91 && x < 0) {
            const fold = -x * ramp((y - 2.91) / 0.65)
            a[j + 1] += 0.247 * fold
          }
          if (tag === 'halter' && night === 23 && y < 2.04) a[j + 1] -= 0.31 * ramp((2.04 - y) / 0.47)
          if (tag === lower && flared(tag) && y < 1.42) {
            const run = clamp(
              (1.4 - y) /
                ({
                  tier: 8.02,
                  skirt: 8.53,
                  sarong: 8.52,
                  gown: 8.62,
                  sheath: 4.69,
                  midi: 6.46,
                  maxi: 8.98,
                  day: 6.3,
                  wrap: 5.95,
                }[tag] || 8),
            )
            const height = extra * run + mixed(x) * run * run
            const draw =
              tag === 'skirt' || tag === 'tier'
                ? 0.066 * extra
                : tag === 'maxi'
                  ? 0.038 * extra
                  : tag === 'sheath'
                    ? 0
                    : 0.038 * Math.max(0, extra)
            const spread = (0.00158 * surf.sweep - draw) * run ** 1.57
            const radius = 1 + Math.max(-0.39, spread)
            a[j + 1] += height
            a[j] *= radius
            a[j + 2] = 0.29 + (a[j + 2] - 0.29) * radius
          }
          if (['gown', 'midi', 'wrap', 'day', 'sheath', 'halter', 'maxi'].includes(tag)) {
            if (y > 3.68) (strap ??= shoulderContour(body))(a, j)
            biasFolds(a, j, surf)
          }
          if (tag === 'skirt' && night === 18 && w.layer === 'blazer' && y < 0.52) {
            // Keep the outer surface inside the blazer at the hip.
            const x0 = a[j],
              z0 = a[j + 2] - 0.31,
              y0 = a[j + 1]
            const angle = Math.atan2(x0, z0),
              fall = ramp((0.28 - y0) / 1.67)
            const fold =
              fall * (0.039 * Math.cos(19 * angle + 0.24 * y0) + 0.022 * Math.sin(12 * angle - 0.23 * y0))
            const span = clamp(1 + h.hips * 0.00114 + h.build * 0.00121, 0.8, 1.31)
            const radius = Math.max(
              0.2,
              Math.hypot(x0 / (1.695 * span + 0.199 * fall + fold), z0 / (1.216 * span + 0.16 * fall + fold)),
            )
            const envelope = ramp((0.52 - y) / 1.02)
            a[j] *= 1 + envelope * (1 / radius - 1)
            a[j + 2] = 0.31 + z0 * (1 + envelope * (1 / radius - 1))
          }
          if (tag === 'gown' && cocktail) {
            const t = ramp((1.38 - y) / 8.75)
            a[j] *= 1 - 0.103 * t
            a[j + 2] = 0.3 + (a[j + 2] - 0.3) * (1 - 0.087 * t)
          }
          if (tag === 'lowcourt') col.multiplyScalar(0.69)
          if (tailored(tag) && foot && src.details?.[i])
            col.copy(new T.Color(surf.trim).multiply(reciprocal(surf.color)))
          if (tag === 'trainers') col.multiplyScalar(1.3)
          col.toArray(rgb, j)
        }
        if ((isSkin || foot) && w.shoes === 'heels' && y < -6.75) {
          const q = ramp((1.54 - z) / 1.35)
          a[j + 1] -= 0.54 * (1 - q) * ramp((-y - 6.75) / 0.81)
        }
        if (tag === 'eyes') {
          const cx = Math.sign(x) * 0.291
          a[j + 2] += 0.007
          const r = Math.hypot(x - cx, y - 6.63)
          const k = ramp((0.102 - r) / 0.036)
          rgb[j] = rgb[j + 1] = rgb[j + 2] = 1 + h.detail * 0.006 * k
        }
      }
      if (
        surf &&
        !w.layer &&
        ['gown', 'sheath', 'day', 'wrap', 'maxi', 'midi', 'halter', 'blouse', 'knit', 'tee'].includes(tag)
      ) {
        torso ??= torsoGuide(body, figure.rest!)
        fitBodice(a, src, torso, surf, tag)
        if (!block) {
          block = new Block(body, figure)
          const skin = this.meshes.get('form')!.geometry
          block.body.stamp(skin.attributes.position.array, skin.index!.array)
          block.shoulder.stamp(skin.attributes.position.array, skin.index!.array, undefined, true)
        }
        block.fit(a, src, surf, tag)
      }
      if (isSkin || tag === 'lash') {
        anatomy(src, a, l, !isSkin)
        if (isSkin) polish(src, a)
      }
      if (tag === 'waves') {
        // Diffuse only the horizontal creases of the guide mesh. Seam vertices
        // share neighbours across UV islands. Preserve roots and overall length.
        const links = new Map<number, Set<number>>()
        const link = (i: number, j: number) => {
          const key = src.id[i]
          let row = links.get(key)
          if (!row) links.set(key, (row = new Set()))
          row.add(j)
        }
        for (let i = 0; i < src.idx.length; i += 3)
          for (let n = 0; n < 3; n++) {
            const p = src.idx[i + n],
              q = src.idx[i + ((n + 1) % 3)]
            link(p, q)
            link(q, p)
          }
        const before = a.slice()
        for (let n = 0; n < 4; n++) {
          before.set(a)
          for (let i = 0; i < count; i++) {
            const idx = 3 * i,
              blend = 0.53 * ramp((6.84 - rest[idx + 1]) / 1.37),
              row = links.get(src.id[i])
            if (!blend || !row?.size) continue
            let sx = 0,
              sz = 0
            for (const id of row) {
              sx += before[3 * id]
              sz += before[3 * id + 2]
            }
            a[idx] += blend * (sx / row.size - before[idx])
            a[idx + 2] += blend * 0.75 * (sz / row.size - before[idx + 2])
          }
        }
      }
      if (tag === 'curls') {
        // Softened scaffold, retaining tapered tips under the new ringlets.
        const fitted = a.slice()
        for (let i = 0; i < count; i++) {
          const row = Math.floor((i % 30) / 3)
          const center = i - (i % 3) + 1
          for (let c = 0; c < 3; c++) {
            const pos = center * 3 + c,
              lo = pos - (row ? 9 : 0),
              hi = pos + (row < 9 ? 9 : 0)
            const mid = 0.5 * fitted[pos] + 0.25 * (fitted[hi] + fitted[lo])
            const weight = 0.035 + 0.85 * ramp(row / 5)
            a[i * 3 + c] = mid + weight * (fitted[i * 3 + c] - fitted[pos])
          }
        }
      }
      const ids = []
      for (let i = 0; i < src.idx.length; i += 3) {
        const a = src.idx[i],
          b = src.idx[i + 1],
          c = src.idx[i + 2]
        if (tag === 'eyes' && src.tex[2 * a] > 0.84 && src.tex[2 * a + 1] > 0.83) continue
        if (tag === 'coils' && a >= 916) continue
        if (tag === 'curls' && a >= 450) continue
        if (mask[a] + mask[b] + mask[c] === 3) continue
        ids.push(a, b, c)
      }
      if (isSkin && (w.socks || w.stockings) && ['bare', 'sandals'].includes(w.shoes)) {
        // Knit stretches across the toe box. Match the individual foot morph
        // and original weights so the fabric stays attached as the foot rolls.
        for (const side of [-1, 1]) {
          const points = new Map<T.Vector3, number>()
          for (let i = 0; i < count; i++) {
            const q = i * 3
            if (side * rest[q] > 0 && rest[q + 1] < -7.59 && rest[q + 2] > 0.87)
              points.set(vec().fromArray(a, q), i)
          }
          const hull = new ConvexHull().setFromPoints([...points.keys()])
          for (const f of hull.faces) {
            let e = f.edge
            const vertices: number[] = []
            do {
              vertices.push(points.get(e.head().point)!)
              e = e.next
            } while (e !== f.edge)
            if (vertices.some((i) => rest[3 * i + 2] > 1.18)) ids.push(...vertices)
          }
        }
      }
      if (surf && edging(tag) && !schoolDress(tag) && (surf.border !== 'Plain' || dressCuts.includes(tag))) {
        // Trace the lowest contour at each azimuth, in the fitted, unposed dress.
        const bins = 80,
          bottom = new Float32Array(bins).fill(100)
        const sector = (i: number) =>
          Math.round(((Math.atan2(a[i], a[i + 2] - 0.29) / Math.PI) * 0.5 + 0.5) * bins) % bins
        for (let j = 0; j < a.length; j += 3) {
          const k = sector(j)
          bottom[k] = Math.min(bottom[k], a[j + 1])
        }
        const arr = new Float32Array(count)
        for (let j = 0; j < a.length; j += 3) {
          const k = sector(j)
          let low = bottom[k]
          for (let i = -3; i <= 3; i++)
            low = Math.min(low, bottom[(i + k + bins) % bins] + 0.017 * Math.abs(i))
          arr[j / 3] = Math.max(0, a[j + 1] - low)
        }
        g.setAttribute('selvedge', new T.BufferAttribute(arr, 1))
      }
      g.setIndex(ids)
      g.setAttribute('position', new T.BufferAttribute(a, 3))
      g.setAttribute('uv', new T.BufferAttribute(tag === 'eyes' ? src.tex.slice() : src.tex, 2))
      g.setAttribute('color', new T.BufferAttribute(rgb, 3))
      if (isSkin) g.setAttribute('panel', new T.BufferAttribute(src.details || new Float32Array(count), 1))
      if (isSkin) g.setAttribute('portraitCoord', new T.BufferAttribute(portraitUV(src, l.id), 2))
      if (src.rest) g.setAttribute('rest', new T.BufferAttribute(src.rest, 3))
      if (surf && panels.has(tag)) pinStitch(g, src)
      smoothNormals(g, src)
      // The source suit removes ankle weights. Bring the cuff with the shin
      // and let it turn partly with the foot instead of falling back to the pelvis.
      let binding = src
      // The folded cuffs are placed in upper-arm space. Blend the short
      // sleeve to this same bone before its fabric meets the fold.
      if (schoolDress(tag)) {
        const bones = src.bones.slice(),
          weights = src.weights.slice()
        for (let i = 0; i < count; i++) {
          const x = rest[3 * i]
          if (Math.abs(x) < 2.035) continue
          const b = x > 0 ? 4 : 10,
            origin = rig.joints[b]
          const axis = rig.joints[b + 1].clone().sub(origin).normalize()
          const d = vec()
            .fromArray(a, i * 3)
            .sub(origin)
            .dot(axis)
          const u = ramp((d - 0.19) / 0.406)
          if (u <= 0) continue
          const offset = i * 4
          for (let q = offset; q < offset + 4; q++) weights[q] *= 1 - u
          let slot = offset
          for (let q = offset; q < offset + 4; q++) {
            if (bones[q] === b) {
              slot = q
              break
            }
            if (weights[q] < weights[slot]) slot = q
          }
          bones[slot] = b
          weights[slot] += u
        }
        binding = {
          ...src,
          bones,
          weights,
        }
      }
      if (roll && tag === 'oxford') {
        const bones = src.bones.slice(),
          weights = src.weights.slice()
        for (let i = 0; i < count; i++) {
          const x = a[3 * i],
            side = x > 0 ? 0 : 1,
            b = 5 + side * 6
          if (
            Math.abs(x) < 2.32 ||
            radial
              .fromArray(a, 3 * i)
              .sub(rig.joints[b])
              .dot(axes[side]) < 0.44
          )
            continue
          bones.set([b, 0, 0, 0], 4 * i)
          weights.set([1, 0, 0, 0], 4 * i)
        }
        binding = {
          ...src,
          bones,
          weights,
        }
      }
      if (['pleat', 'chinos', 'jeans'].includes(tag)) {
        const bones = src.bones.slice(),
          weights = src.weights.slice()
        for (let i = 0; i < count; i++) {
          const y = rest[i * 3 + 1]
          if (y > -4.54) continue
          const leg = rest[i * 3] > 0 ? 8 : 14
          const toe = 0.24 * ramp((-y - 6.08) / 1.43)
          bones.set([leg, leg + 1, 0, 0], 4 * i)
          weights.set([1 - toe, toe, 0, 0], 4 * i)
        }
        binding = {
          ...src,
          bones,
          weights,
        }
      }
      const mesh = rig.bind(binding, g, material, tag)
      const rework = isSkin || isHair || !!surf
      const coarse = g.index!
      let delta: ExpressionDelta | undefined = rework
        ? refine(g, src.targets.blink, isSkin ? 0.92 : isHair ? 0.98 : 0.86)
        : src.targets.blink
      if (isSkin) {
        delta = refine(g, delta, 0.79, true)
        delta = refine(g, delta, 0.55, true, true)
        surfaceLandmarks(g, l.shape)
        silhouette(g, l.id)
        g.setAttribute('cavity', new T.BufferAttribute(sculptHead(g, l), 1))
      }
      if (surf && panels.has(tag)) {
        if (block) clearStraps(g, block, tag)
        foldPanels(g, surf, tag)
      }
      if (
        surf &&
        !foot &&
        !w.layer &&
        (panels.has(tag) || tailored(tag) || ['denim', 'pants', 'skirt'].includes(tag))
      ) {
        const up = tag === w.dress || tag === w.top
        const down = tag === w.dress || tag === w.bottom || tag === 'tee' || tag === 'knit'
        if (up || down) clearContours(g, fittedSurface(), up, down)
      }
      if (surf && !foot && (tag === w.dress || tag === w.top || tag === w.bottom || jacket)) {
        const fit = collisionBody()
        if (jacket) {
          for (const item of [w.top, w.bottom]) {
            const inner = this.meshes.get(item)
            if (inner) fit.include(inner.geometry, true)
          }
        }
        const split = ['denim', 'jeans', 'chinos', 'pleat', 'pants', 'tailshort', 'sportshort'].includes(tag)
        const tucked =
          schoolDress(tag) || (tag === w.top && (!!surf.tucked || tag === 'blouse' || tag === 'tee'))
        fit.project(g, tag, jacket, split, tucked)
        if (schoolDress(tag)) {
          // Close the sleeve onto a circular seam in upper-arm space.
          // The matching cuff has a short return underneath this edge.
          const p = g.attributes.position
          const rad = clamp(0.522 + 0.00099 * h.arm + 0.00094 * h.build, 0.422, 0.742)
          const axis = [4, 10].map((b) => rig.joints[b + 1].clone().sub(rig.joints[b]).normalize())
          const v = vec()
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i)
            if (Math.abs(x) < 1.78) continue
            const arm = rig.joints[x > 0 ? 4 : 10],
              unit = axis[x > 0 ? 0 : 1]
            v.fromBufferAttribute(p, i).sub(arm)
            const d = v.dot(unit)
            if (d <= 0.33 || d > 1.56) continue
            v.addScaledVector(unit, -d)
            const radius = v.length()
            if (radius < 0.22 || radius > 1.01) continue
            const blend = ramp((d - 0.33) / 0.435) * (1 - ramp((radius - 0.69) / 0.32))
            const target =
              rad *
              (1.018 +
                0.013 * Math.cos(6.8 * d) +
                0.018 * (v.z / radius) ** 2 -
                0.151 * ramp((d - 0.813) / 0.215))
            v.multiplyScalar(1 + blend * (target / radius - 1))
              .addScaledVector(unit, d)
              .add(arm)
            p.setXYZ(i, v.x, v.y, v.z)
          }
          g.computeVertexNormals()
        }
        if (panels.has(tag) || jacket || tag === w.top || schoolDress(tag)) {
          this.shoulders ??= new ShoulderContact(this.meshes.get('form')!)
          this.shoulders.add(g)
        }
      }
      if (tag === 'gown' && block) {
        // Ease the projecting lower fold of the satin neckline into the
        // bodice. A small overlap keeps the piping outside the fitted shell.
        const p = g.attributes.position,
          shell = collisionBody()
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i),
            z = p.getZ(i)
          if (y < 2.61 || y > 4.36 || Math.abs(x) > 1.85 || z < 0.43) continue
          const shoulder = ramp((y - 2.61) / 0.26) * ramp((4.36 - y) / 0.32)
          const a = Math.atan2(x, z - 0.31),
            rad = Math.hypot(x, z - 0.31)
          const body = shell.at(a, y)
          const normal = Math.max(0.035, rad - body)
          const keep = 0.055 + 0.068 * Math.tanh((normal - 0.055) / 0.068)
          const delta = clamp(keep - normal, -0.32, 0) * shoulder
          const scale = 1 + delta / rad
          p.setXYZ(i, x * scale, y + 0.154 * shoulder, 0.31 + (z - 0.31) * scale)
        }
        shell.project(g, tag)
        g.computeVertexNormals()
      }
      // Jacquard, trim and seams are locked to the cutting pattern. These
      // coordinates must stay constant even when skin weights are retargeted.
      // A continuous hip-to-waist taper keeps the side seam clear of the pocket

      if (surf) g.setAttribute('cutPosition', g.attributes.position.clone())
      if (rework)
        this.lod.push({
          g,
          full: g.index!,
          coarse,
        })
      if (isSkin && delta) this.expression = new SubtleExpression(g, delta.i, l.id)
      if (delta)
        this.blink.push({
          g,
          delta,
          rest: (g.attributes.position.array as Float32Array).slice(),
        })
      if ((tag === w.dress && !schoolDress(tag)) || tag === 'sarong' || tag === 'tier' || tag === 'skirt') {
        this.skirt = {
          g,
          positions: g.getAttribute('position') as T.BufferAttribute,
          rest: (g.attributes.position.array as Float32Array).slice(),
        }
      }
      if (surf && dressCuts.includes(tag)) {
        // Low-amplitude radial pleats and diagonal tension folds follow the
        // fitted garment. Deform outward to preserve the existing clearance.
        const points = g.attributes.position,
          rest = this.skirt!.rest
        const detail = surf.atelier
        const depth = (detail?.depth ?? 18) / 100,
          lobes = detail?.waves ?? 16
        for (let i = 0; i < points.count; i++) {
          const k = i * 3,
            x = rest[k],
            y = rest[k + 1],
            z = rest[k + 2] - 0.29
          const a = Math.atan2(x, z),
            r = Math.hypot(x, z) || 1
          const pleat =
            ramp((1.49 - y) / 4.1) *
            (0.033 +
              0.023 * Math.sin(a * 16 + y * 0.16 + Math.sin(a * 4)) +
              0.016 * Math.cos(27 * a - 0.41 * y))
          const belt = Math.exp(-(((y - 1.4) / 0.77) ** 2))
          const wrinkle =
            belt *
            (0.027 +
              0.012 * Math.sin(y * 12 + a * 3 + 0.84 * Math.sin(a * 3)) +
              0.01 * Math.cos(y * 8.4 - 3 * a))
          // Narrow valleys broaden near the hem. Only displace outwards.
          const envelope = ramp((0.84 - y) / 3.97)
          const ridge = 0.5 + 0.5 * Math.cos(lobes * a + 0.46 * Math.sin(3 * a) + 0.084 * y)
          const fan = depth * envelope * (0.242 * ridge * ridge + 0.059 * ridge)
          const d = (pleat * 0.79 + wrinkle * 0.78 + fan) / r
          rest[k] += x * d
          rest[k + 2] += z * d
          points.setXYZ(i, rest[k], y, rest[k + 2])
        }
        // Perturb the original smoothed normals using the difference in
        // faceted normals so the cloth texture seams are not exaggerated.
        const smooth = g.attributes.normal.array.slice()
        g.computeVertexNormals()
        const normals = g.attributes.normal
        for (let i = 0; i < points.count; i++) {
          const blend = 0.56 * ramp((2.77 - points.getY(i)) / 0.93)
          const k = i * 3
          for (let d = 0; d < 3; d++)
            normals.array[k + d] = smooth[k + d] * (1 - blend) + normals.array[k + d] * blend
        }
        g.normalizeNormals()
      }
      this.meshes.set(tag, mesh)
      if (tag === 'eyes') this.eyes.push(mesh)
      return mesh
    }
    part('form', skin(l, tex(models[l.id].skin), tex(atlasFor(l.id)), preparedFace))
    part('eyes', eyeSurface(l, tex(l.eye)))
    part(
      'lash',
      new T.MeshStandardMaterial({
        map: tex('lash'),
        color: '#39232a',
        alphaTest: 0.095,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
        side: T.DoubleSide,
        roughness: 0.86,
      }),
    )
    const hairObject = part(l.hair, hair(l, tex(hairMaps[l.hair])))
    for (const k of wearing) {
      if (k === 'sandals' || (k === 'skirt' && custom)) continue
      const s = w.colors[k],
        mat = fabric(s, k)
      weave(mat, s, edging(k) && !schoolDress(k) && s.border !== 'Plain', panels.has(k), true)
      if (dressCuts.includes(k)) embroider(mat, s)
      if ('layout' in s && (k === w.top || k === w.layer || k === w.bottom))
        imprint(mat, s as Surface & Finish, k === w.bottom ? k : '', '')
      if (k === 'trainers') mat.map = tex('train')
      part(k, mat, piece(k).asset, s)
    }
    details(rig, l, point, this.meshes)
    tailoring(
      rig,
      l,
      this.meshes,
      (!w.dress && w.bottom === 'skirt') || schoolDress(w.dress) ? collisionBody() : undefined,
    )
    neckwear(rig, w, this.meshes)
    const collision = ['waves', 'straight', 'pony', 'braids', 'fringe', 'bob', 'curls'].includes(l.hair)
      ? dressSurface(rig, l.hair)
      : undefined
    if (collision) this.hairMotion = new HairMotion(collision, l)
    groom(rig, l, this.geometry(l.hair), hairObject.geometry, this.hairMotion, collision)
    settleHair(rig, l, this.meshes, collision)
    contactField(
      this.meshes.get('form')!.geometry,
      hairObject.geometry,
      wearing.flatMap((k) => (this.meshes.has(k) ? [this.meshes.get(k)!.geometry] : [])),
      rig.root,
    )
    if (this.hairMotion) {
      const p = hairObject.geometry.attributes.position as T.BufferAttribute
      this.hairMotion.measure(p)
      this.locks = {
        p,
        rest: (p.array as Float32Array).slice(),
      }
    }
    rig.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      if (o.geometry.hasAttribute('edge')) {
        const full = o.geometry.index as T.BufferAttribute
        const sparse: number[] = []
        const edge = o.geometry.getAttribute('edge')
        let group = 0,
          previous = -1
        for (let i = 0; i < full.count; i += 6) {
          const start = full.getX(i)
          if (start !== previous + 2) group++
          previous = start
          if (group % 3 !== 0) continue
          for (let k = i; k < i + 6; k++) sparse.push(full.getX(k))
        }
        const coarse =
          edge.count > 65535 ? new T.Uint32BufferAttribute(sparse, 1) : new T.Uint16BufferAttribute(sparse, 1)
        this.lod.push({
          g: o.geometry,
          coarse,
          full,
        })
      }
      if (o.userData.drape) {
        const p = o.geometry.attributes.position as T.BufferAttribute
        this.drapes.push({
          g: o.geometry,
          p,
          rest: p.array.slice() as Float32Array,
        })
      }
      o.receiveShadow = true
      // Avoid casting shadows from fine strand ribbons and transparent lash cards.
      o.castShadow = !o.geometry.hasAttribute('edge') && o.name !== 'lash' && o.name !== 'eyes'
    })
    if (this.drapes.length || this.skirt) this.clearance = new HemContact(this.meshes.get('form')!)
    this.meshes.get(l.hair)!.geometry.computeBoundingBox()
    this.top =
      (Math.max(this.meshes.get(l.hair)!.geometry.boundingBox!.max.y, rig.joints[3].y + 1.44) -
        rig.joints[9].y +
        rig.based) *
      rig.scale
  }
  expressionLabel = 'Rest'
  movementLabel = 'Still'
  animate(
    s: Stage & {
      expressionTime?: number
    },
    t: number,
    still = false,
  ) {
    const faceMotion = idleAt(s, s.expressionTime ?? t, this.look.id, still && s.expressionTime === undefined)
    const movementSample = bodyAt(
      s,
      s.expressionTime ?? t,
      this.look.id,
      faceMotion,
      still && s.expressionTime === undefined,
    )
    this.movementLabel = movementSample.label
    this.expressionLabel = faceMotion.label
    s = performanceStage(s, faceMotion)
    const c = setting(s.pose)
    this.rig.update(s, t, still, movementSample)
    this.setSurface(c, s)
    if (!c) this.panels?.forEach((panel) => panel.restore())
    this.shoulders?.update()
    const movement = motionAt(s.pose, t)
    const step = movement
      ? (s.mirror ? -1 : 1) * (movement.swing + movement.slide * 0.53)
      : s.pose === 'Walk and stop'
        ? Math.sin(t * 4.16) * (1 - ramp((t - 1.04) / 0.54))
        : s.pose === 'Walk'
          ? Math.sin(t * 4.16)
          : 0
    // Sample the preceding phase of the stride. The free hem lags the
    // waistband without accumulating simulation error when scrubbing.
    const w = this.look.wear
    const cut = w.colors[w.dress || w.bottom]
    const flow = cut ? flexibility(cut) : 0
    const gait = s.pose === 'Walk' || s.pose === 'Walk and stop'
    const settle = s.pose === 'Walk and stop' ? 1 - ramp((t - 1.04) / 0.66) : 1
    const lag = gait ? Math.sin(t * 4.16 - 0.97) * settle : step
    // Evaluate a second, delayed position instead of integrating an oscillator.
    // This keeps scrubbing, paused exports and immediate pose changes repeatable.
    const time = s.expressionTime ?? t
    const liveMotion = !c && this.skirt && s.pose === 'Relaxed' && movementSample.label !== 'Still'
    const delayed = liveMotion
      ? bodyAt(s, Math.max(0, time - 0.24), this.look.id, faceMotion)
      : movementSample
    const trail = liveMotion
      ? (delayed.sway - movementSample.sway) * 0.78 +
        (delayed.turn - movementSample.turn) * 0.66 +
        movementSample.side * (delayed.step - movementSample.step) * 0.31
      : 0
    const ripple = flow * (lag * 0.62 + step * 0.38 + trail)
    // Re-evaluate lift and collision on pose changes even if the stride is unchanged.
    const fittedPose =
      Math.abs(trail) > 0.005 || movementSample.step > 0.01 || (s.pose !== 'Relaxed' && s.pose !== 'Fitting')
    if (!c && (this.skirt || (this.drapes.length && fittedPose))) this.clearance?.measure()
    if (!c && this.drapes.length) {
      for (const { g, p, rest } of this.drapes) {
        if (!fittedPose && !step) {
          p.array.set(rest)
          this.lightCloth(g, rest, false)
          p.needsUpdate = true
          continue
        }
        for (let i = 0; i < p.count; i++) {
          const x = rest[3 * i],
            y = rest[3 * i + 1],
            z = rest[3 * i + 2],
            b = ramp((-y + 0.16) / 3.66)
          const drag = ripple * b * b
          p.setX(i, x + 0.115 * drag)
          p.setZ(
            i,
            z +
              b * (0.126 * step * clamp(x, -1, 1) + 0.24 * (z - 0.21) * Math.abs(step)) +
              drag * 0.073 * Math.sin(2.6 * x + 0.56 * y),
          )
          p.setY(i, y + 0.124 * b * Math.abs(step) * ramp((z - 0.34) / 0.82) + 0.051 * drag * x)
        }
        this.clearance?.project(g)
        this.lightCloth(g, rest, true)
        p.needsUpdate = true
      }
    }
    // A fitted stride corrective gives the advancing knee room under the skirt.
    if (!c && this.skirt) {
      const { g, positions, rest } = this.skirt
      const swish = Math.sqrt(0.009 + step * step) - 0.095 + movementSample.step * 0.22
      for (let i = 0; i < positions.count; i++) {
        const j = i * 3,
          y = rest[j + 1],
          z = rest[j + 2],
          x = rest[j]
        if (y > -0.12) continue
        const weight = ramp((-y - 0.5) / 2.38)
        const drag = weight * ramp((-y - 0.9) / 4.04) * ripple
        positions.setX(i, x + 0.158 * drag)
        const front = ramp((z - 0.27) / 0.58)
        const side = clamp(x, -1, 1)
        const move =
          0.34 * swish * (front - 0.4) +
          0.18 * side * (step + movementSample.side * movementSample.step * 0.34) +
          0.065 * weight * Math.sin(t * 4.16 - 0.68) * side * swish
        positions.setZ(i, z + move * weight + 0.109 * drag * Math.sin(2.98 * x + 0.67 * y))
        positions.setY(i, y + 0.138 * weight * front * swish + 0.043 * drag * x)
      }
      this.clearance?.project(g)
      this.lightCloth(g, rest, fittedPose || !!step)
      positions.needsUpdate = true
    }
    if (c) {
      for (const n of this.movementNormals.values()) n.restore()
      this.panels ??= [...this.drapes, ...(this.skirt ? [this.skirt] : [])].map(
        (x) =>
          new SeatedCloth(x.g, x.rest, this.look.wear.colors[this.look.wear.dress || this.look.wear.bottom]),
      )
      const lap =
        this.panels.length && !c.flat && !c.edge
          ? (this.lap ??= new LapSurface(this.meshes.get('form')!))
          : undefined
      lap?.measure(this.rig)
      for (const panel of this.panels) panel.fit(this.rig, c, lap)
    }
    if (this.locks) {
      const { p, rest } = this.locks
      this.hairMotion?.update(this.rig, t, still)
      this.hairMotion?.move(p, rest)
    }
    this.expression?.update(faceMotion.smile, faceMotion.jaw)
    const mat = this.meshes.get('form')!.material as T.MeshPhysicalMaterial
    if (mat.userData.jawOpen) mat.userData.jawOpen.value = faceMotion.jaw
    const cycle = t % 14.4
    const blinkAt = (mid: number) => Math.exp(-Math.pow((cycle - mid) / (cycle < mid ? 0.068 : 0.096), 2))
    const b = Math.max(
      faceMotion.lids,
      still || s.pose === 'Fitting' || s.pose === 'Walk'
        ? 0
        : 0.868 * Math.max(blinkAt(3.52), blinkAt(8.92), blinkAt(12.48)),
    )
    if (Math.abs(this.lastBlink - b) > 0.002) {
      for (const { rest, delta, g } of this.blink) {
        const p = g.attributes.position
        for (let i = 0; i < delta.i.length; i++) {
          const k = delta.i[i],
            q = k * 3
          p.setXYZ(
            k,
            rest[q] + b * delta.p[3 * i],
            rest[q + 1] + b * delta.p[3 * i + 1],
            rest[q + 2] + b * delta.p[3 * i + 2],
          )
        }
        p.needsUpdate = true
      }
      const lashes = this.meshes.get('lash')!.material as T.MeshStandardMaterial
      lashes.opacity = 0.55 * (1 - 0.81 * ramp((b - 0.11) / 0.63))
      const face = this.meshes.get('form')!.material as T.MeshPhysicalMaterial
      if (face.userData.closure) face.userData.closure.value = b
      this.lastBlink = b
    }
    const eye = this.eyes[0].geometry.getAttribute('uv')
    const base = this.geometry('eyes').tex
    const gaze =
      s.gaze * 0.000138 +
      faceMotion.gaze +
      (s.mirror ? -1 : 1) * (movement?.look || 0) +
      (!still && s.pose !== 'Fitting'
        ? s.pose === 'Walk'
          ? 0.0021 * Math.sin(4.16 * t)
          : 0.0039 * Math.sin(t * 0.89) + 0.0028 * Math.tanh(4 * Math.sin(t * 1.76))
        : 0)
    // Small, coordinated vertical refixations between blinks. The neutral fitting
    // pose and still exports remain deterministic and keep the manual gaze.
    const lift =
      still || s.pose === 'Fitting'
        ? 0
        : 0.00125 * Math.sin(t * 1.39) + 0.00154 * Math.tanh(7 * Math.sin(0.97 * t)) + 0.0035 * b
    if (
      Math.abs(eye.getX(0) - base[0] - gaze) > 0.000015 ||
      Math.abs(eye.getY(0) - base[1] - lift) > 0.000015
    ) {
      for (let i = 0; i < eye.count; i++) eye.setXY(i, base[i * 2] + gaze, base[i * 2 + 1] + lift)
      eye.needsUpdate = true
    }
  }
  free() {
    this.interactiveLOD(false)
    for (const m of new Set(Array.from(this.variants.values(), (v) => v.low))) m.dispose()
    this.variants.clear()
    this.hairMotion?.dispose()
    disposeTree(this.rig.root)
    this.rig.sk.dispose()
  }
}
