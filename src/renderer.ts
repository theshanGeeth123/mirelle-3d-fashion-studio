import { SoftwareView } from './software'
import * as T from 'three'
import { sockTop } from './couture'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Assets } from './assets'
import { Character } from './character'
import {
  models,
  foundation,
  clamp,
  type Camera,
  type Look,
  type Stage,
  type Frame,
  active,
  piece,
} from './catalog'
import { setting } from './setting'
import { composeSet } from './setCamera'
import { vec } from './rig'
import { releasePatterns } from './material'
export const photoSizes: Record<string, number[]> = {
  '4:5': [1600, 2000],
  '1:1': [1800, 1800],
  '16:9': [2400, 1350],
}
export function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number, bg: string) {
  const c = new T.Color(bg)
  const g = ctx.createRadialGradient(w * 0.51, h * 0.46, 0, w * 0.51, h * 0.46, Math.max(w * 0.74, h * 0.84))
  g.addColorStop(0, '#' + c.clone().lerp(new T.Color('white'), 0.24).getHexString())
  g.addColorStop(0.63, bg)
  g.addColorStop(1, '#' + c.clone().multiplyScalar(0.78).getHexString())
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const grad = ctx.createLinearGradient(0, h * 0.62, 0, h)
  grad.addColorStop(0, '#fffaf000')
  grad.addColorStop(0.71, '#fffaf02e')
  grad.addColorStop(1, '#fffaf002')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
}
const getCanvas = (width: number, height: number) => {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}
function soft() {
  const c = getCanvas(256, 256),
    ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [i, a] of [
    [0, 1],
    [0.22, 0.86],
    [0.5, 0.38],
    [0.75, 0.1],
    [1, 0],
  ])
    g.addColorStop(i, 'rgba(26,14,13,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return new T.CanvasTexture(c)
}
const key = (l: Look) => JSON.stringify(l)
export class Studio {
  renderer: T.WebGLRenderer | SoftwareView
  scene = new T.Scene()
  eye = new T.PerspectiveCamera(25, 1, 0.035, 210)
  assets: Assets
  people: Character[] = []
  key = new T.DirectionalLight()
  rim = new T.DirectionalLight()
  fill = new T.DirectionalLight()
  env?: T.WebGLRenderTarget
  shade = new T.Group()
  soft = soft()
  w = 0
  h = 0
  quality = 1
  split = -1
  economize = false
  private lastShadow = ''
  private lastShadowTime = -1
  id = 0
  dead = false
  transparent = false
  garment = false
  planeScale = 1 / 0.867
  interacting = false
  constructor(
    public canvas: HTMLCanvasElement,
    private readonly sharedAssets?: Assets,
  ) {
    this.assets = sharedAssets ?? new Assets()
    const options = {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance' as const,
    }
    const gl = canvas.getContext('webgl2', options) as WebGL2RenderingContext | null
    this.renderer = gl ? new T.WebGLRenderer({ canvas, context: gl, ...options }) : new SoftwareView(canvas)
    canvas.dataset.renderer = gl ? 'webgl2' : 'software'
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.key.castShadow = true
    this.key.shadow.autoUpdate = false
    const shadow = this.key.shadow
    shadow.mapSize.set(2048, 2048)
    shadow.camera.left = shadow.camera.bottom = -10.4
    shadow.camera.right = shadow.camera.top = 10.4
    shadow.camera.near = 0.8
    shadow.camera.far = 42
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias = 0.019
    shadow.bias = -0.00028
    shadow.intensity = 0.57
    shadow.radius = 3.8
    this.key.target.position.set(0, 8.5, 0)
    this.scene.add(this.key.target)
    if (this.renderer instanceof T.WebGLRenderer) {
      const pm = new T.PMREMGenerator(this.renderer),
        room = new RoomEnvironment()
      this.env = pm.fromScene(room, 0.045, 0.1, 100, { size: 128 })
      this.scene.environment = this.env.texture
      room.dispose()
      pm.dispose()
    }
    this.key.position.set(4, 7, 6)
    this.rim.position.set(4, 4, -5)
    this.fill.position.set(-6, 4, 4)
    this.scene.add(this.key, this.rim, this.fill, this.shade)
    for (let i = 0; i < 8; i++) {
      const mesh = new T.Mesh(
        new T.PlaneGeometry(),
        new T.MeshBasicMaterial({
          map: this.soft,
          transparent: true,
          depthWrite: false,
          opacity: [0.213, 0.139, 0.49, 0.49, 0.59, 0.59, 0.52, 0.52][i],
        }),
      )
      mesh.rotation.x = -Math.PI * 0.5
      mesh.position.set(i === 1 ? -1.65 : 0, 0.002, i === 1 ? -1.4 : 0)
      mesh.scale.set(
        i < 2 ? 7.85 : i < 4 ? 1.87 : i < 6 ? 0.86 : 1.09,
        i < 2 ? 4.6 : i < 4 ? 3.12 : i < 6 ? 0.85 : 1.4,
        1,
      )
      this.shade.add(mesh)
    }
  }
  async dress(looks: Look[]) {
    const id = ++this.id
    const strings = looks.map(key)
    if (this.people.length === looks.length && this.people.every((p, i) => key(p.look) === strings[i]))
      return true
    if (looks.length === 1 && this.people.length === 1 && this.people[0].recolor(looks[0])) return true
    const prepared = await Promise.all(
      looks.map(async (l) => {
        await this.assets.ensure(l)
        if (!l.faceMap) return
        const image = new Image()
        image.src = l.faceMap
        await image.decode()
        return image
      }),
    )
    if (id !== this.id || this.dead) return false
    const bundle: Character[] = []
    try {
      for (const [i, l] of looks.entries())
        bundle.push(
          this.people[i] && key(this.people[i].look) === strings[i]
            ? this.people[i]
            : new Character(this.assets, l, prepared[i]),
        )
    } catch (e) {
      for (const p of bundle) if (!this.people.includes(p)) p.free()
      throw e
    }
    for (const p of this.people)
      if (!bundle.includes(p)) {
        this.scene.remove(p.rig.root)
        p.free()
      }
    this.lastShadow = ''
    this.people = bundle
    for (const p of this.people) if (!p.rig.root.parent) this.scene.add(p.rig.root)
    this.assets.trim(looks)
    return true
  }
  resize(width: number, height: number, dpr = 1) {
    if (width < 1 || height < 1) return
    this.w = width
    this.h = height
    this.quality = dpr
    this.renderer.setSize(Math.max(1, Math.floor(width * dpr)), Math.max(1, Math.floor(height * dpr)), false)
  }
  lighting(s: Stage) {
    const warm = s.light === 'Golden hour',
      day = s.light === 'Daylight',
      k = s.intensity / 100
    this.scene.environmentIntensity = (warm ? 0.33 : 0.345) * k
    this.key.color.set(warm ? '#ffbf87' : day ? '#fffdfb' : '#ffefe4')
    this.key.position.set(warm ? -15 : -12.8, 8.5 + (day ? 18 : 11.6), 14.4)
    this.key.intensity = (day ? 2.31 : warm ? 2.58 : 2.33) * k
    this.fill.color.set(warm ? '#ffe6df' : '#edf1ff')
    this.fill.intensity = (warm ? 0.51 : 0.481) * k
    this.fill.position.x = 6
    this.rim.color.set(warm ? '#ffdb9d' : '#fff3e5')
    this.rim.intensity = (warm ? 3.04 : 3.03) * k
    this.rim.position.set(4, 4, -5)
    this.fill.position.set(6.4, 0.6, 6.3)
    if (s.light === 'Runway') {
      this.key.position.set(-9, 22, 10)
      this.key.color.set('#fff2df')
      this.key.intensity = 2.63 * k
      this.rim.position.set(3, 6, -8)
      this.rim.intensity = 4.81 * k
      this.rim.color.set('#e1ddff')
      this.fill.color.set('#edeaff')
      this.fill.intensity = 0.64 * k
      this.scene.environmentIntensity = 0.264 * k
    }
    if (s.light === 'Pearl') {
      this.key.position.set(-14.8, 16.4, 18.72)
      this.key.color.set('#fff9f4')
      this.key.intensity = 2.186 * k
      this.rim.position.set(5.3, 8.8, -6.8)
      this.rim.color.set('#fff5e9')
      this.rim.intensity = 2.81 * k
      this.fill.color.set('#f2f7ff')
      this.fill.intensity = 0.406 * k
      this.scene.environmentIntensity = 0.325 * k
    }
    // A neutral studio key with a cooler edge and a broad bounce for skin,
    // and a raking side light to judge the cut of a garment in profile.
    const studio = s.light === 'Atelier',
      gallery = s.light === 'Gallery'
    this.key.shadow.intensity = studio ? 0.47 : gallery ? 0.58 : 0.57
    this.key.shadow.radius = studio ? 4.9 : gallery ? 3.2 : 3.8
    if (studio || gallery) {
      this.key.position.set(gallery ? 18 : -11.6, gallery ? 19.8 : 17.3, gallery ? 10.1 : 19.2)
      this.key.color.set(gallery ? '#fff0df' : '#fff4ed')
      this.key.intensity = (gallery ? 2.42 : 2.06) * k
      this.fill.color.set(gallery ? '#e3edff' : '#e4edff')
      this.fill.position.set(gallery ? -6.8 : 8.4, 2.1, 6.6)
      this.fill.intensity = (gallery ? 0.52 : 0.412) * k
      this.rim.position.set(gallery ? -5.8 : 6.1, 6.4, -6.4)
      this.rim.color.set(gallery ? '#ffead6' : '#f4f7ff')
      this.rim.intensity = (gallery ? 3.57 : 3.18) * k
      this.scene.environmentIntensity = (gallery ? 0.27 : 0.323) * k
    }
    if (s.light === 'Evening') {
      this.key.color.set('#ffccaa')
      this.key.position.set(-19, 14, 8)
      this.fill.color.set('#94acff')
      this.rim.color.set('#8ebfff')
      this.rim.intensity = 4.15 * k
      this.scene.environmentIntensity = 0.19 * k
    }
  }
  draw(camera: Camera, s: Stage, time: number, still = false) {
    if (!this.w || !this.h || !this.people.length || this.dead) return
    const r = this.renderer,
      size = this.people.length
    const set = setting(s.pose)
    this.lighting(s)
    const centerY = set ? (set.edge ? 7.72 : set.table ? 7.8 : set.flat ? 1.32 : 3.82) : 8.5
    this.key.target.position.y = centerY
    this.key.position.y += centerY - 8.5
    r.autoClear = false
    r.setScissorTest(false)
    r.clear()
    r.setScissorTest(true)
    const wipe = size === 2 && this.split >= 0,
      cols = wipe ? 1 : size
    const aspect = this.w / cols / this.h,
      viewWidth = this.canvas.width / cols,
      viewHeight = this.canvas.height
    // Focus the shadow camera on the visible standing figure for the new
    // lighting sets. Retain the old field when a pose has outstretched limbs.
    const height = Math.max(...this.people.map((p) => p.top))
    const shadowCam = this.key.shadow.camera
    const extent =
      s.light === 'Atelier' || s.light === 'Gallery' ? Math.min(10.4, Math.max(9.05, height * 0.515)) : 10.4
    if (Math.abs(shadowCam.right - extent) > 0.001) {
      shadowCam.left = shadowCam.bottom = -extent
      shadowCam.right = shadowCam.top = extent
      shadowCam.updateProjectionMatrix()
      this.lastShadow = ''
    }
    for (let i = 0; i < size; i++) {
      const p = this.people[i]
      for (const m of this.people) m.rig.root.visible = m === p
      const reduced = this.economize && !still && camera.zoom < 2.25
      const drag = this.interacting && s.quality !== 'Detail' && s.quality !== 'Ultra'
      p.interactiveLOD(
        reduced || r instanceof SoftwareView || drag,
        (drag || (reduced && s.quality === 'Auto')) && s.quality !== 'Motion' && !(r instanceof SoftwareView),
      )
      p.animate(s, time, still)
      if (reduced) this.lastShadow = ''
      const shadowTag = [
        this.id,
        s.pose,
        s.headTurn,
        s.chinLift,
        s.headLean,
        s.stance,
        s.armSpace,
        s.gaze,
        s.twist,
        s.shift,
        s.mirror,
        s.light,
        s.quality,
        still ? time : 0,
        still,
        reduced,
      ].join('/')
      const interval = s.pose === 'Walk' ? (reduced ? 0.075 : 0) : reduced ? 0.58 : 0.22
      if (
        !reduced &&
        (size > 1 || shadowTag !== this.lastShadow || Math.abs(time - this.lastShadowTime) >= interval)
      ) {
        this.key.shadow.needsUpdate = true
        this.lastShadow = shadowTag
        this.lastShadowTime = time
      }
      const ang = camera.angle,
        top = height,
        cam = this.eye
      const bodyLimit = ['Side reach', 'Encore', 'Open arms', 'Show the fit'].includes(s.pose)
        ? 0.72
        : ['Greeting', 'Presentation', 'Couture', 'Wave hello', 'Side steps'].includes(s.pose)
          ? 0.61
          : 0.465
      const fit = Math.max(1, bodyLimit / aspect),
        zoom = camera.zoom
      // Retain visible height differences while leaving a safe margin at both ends.
      const displayFit = size === 1 ? clamp((p.rig.scale - 1) * 0.42, -0.041, 0.032) : 0
      this.planeScale = fit / (0.867 + displayFit)
      const framed = (top * this.planeScale) / zoom
      // A longer lens avoids enlarging the nose relative to the ears at close range.
      // Dolly at the same time so the target plane stays at the requested scale.
      const portrait = clamp((camera.y - 0.246) / 0.126) * clamp((zoom - 1.57) / 2.65)
      cam.fov = 25 - 11 * portrait
      const radius = framed / (2 * Math.tan((cam.fov * Math.PI) / 360))
      const y = clamp(top * (0.485 + camera.y), 0.55, top - 0.42)
      const depth = 0.235 + clamp((y / top - 0.74) * 4) * 0.43
      const target = vec(camera.x * Math.cos(ang) * top, y, depth - camera.x * Math.sin(ang) * top)
      if (!this.garment && camera.y > 0.22) {
        const face = p.rig.bones[3].getWorldPosition(vec())
        const ease = clamp((camera.y - 0.22) * 5.4) * clamp((zoom - 1.38) * 0.87)
        target.x += face.x * ease
        const forward = vec(0, 0, 1).transformDirection(p.rig.bones[3].matrixWorld)
        const head = vec(face.x, 0, face.z).addScaledVector(forward, 0.79 * p.rig.scale)
        target.x += (head.x - face.x) * ease
        target.z += (head.z - depth) * ease
      }
      const el = clamp(0.046 + camera.tilt, -0.376, 0.61)
      cam.aspect = aspect
      cam.position.setFromSphericalCoords(radius, Math.PI / 2 - el, ang).add(target)
      if (set) composeSet(cam, p, camera, set, s)
      else cam.lookAt(target)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      this.shade.visible = !set && !this.transparent && !this.garment
      for (let f = 0; f < 2; f++) {
        const ankle = p.rig.bones[f ? 15 : 9].getWorldPosition(vec())
        const mesh = this.shade.children[2 + f] as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
        mesh.position.set(ankle.x, 0.018, ankle.z + 0.7)
        const contact = 1 - clamp((ankle.y - p.rig.based * p.rig.scale) * 1.75)
        mesh.material.opacity = 0.51 * contact
        for (const k of [4, 6]) {
          const patch = this.shade.children[k + f] as T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
          patch.position.set(
            ankle.x + (f ? -1 : 1) * (k === 4 ? 0.045 : 0.196),
            0.023,
            ankle.z + (k === 4 ? -0.047 : 1.155),
          )
          patch.material.opacity = contact * (k === 4 ? 0.69 : 0.61)
        }
      }
      r.setViewport(wipe ? 0 : i * viewWidth, 0, viewWidth, viewHeight)
      const span =
        !set && reduced && zoom <= 1.06 && Math.abs(camera.x) < 0.03
          ? Math.min(viewWidth, Math.ceil(viewHeight * 0.88))
          : viewWidth
      if (wipe) {
        const n = Math.round(viewWidth * this.split)
        r.setScissor(i ? n : 0, 0, i ? viewWidth - n : n, viewHeight)
      } else r.setScissor(i * viewWidth + (viewWidth - span) / 2, 0, span, viewHeight)
      const shadows = r.shadowMap.enabled
      if (reduced) r.shadowMap.enabled = false
      try {
        if (r instanceof SoftwareView) r.render(this.scene, cam, p, this.shade.visible)
        else r.render(this.scene, cam)
      } finally {
        r.shadowMap.enabled = shadows
      }
    }
    r.setScissorTest(false)
  }
  hit(x: number, y: number) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), this.eye)
    const group = this.people[0]?.rig.root
    if (!group || this.people.length > 1) return
    // Raycast only solid selectable layers. Generated ribbon geometry is
    // expanded by the GPU and has zero area on the CPU.
    const solid: T.Mesh[] = []
    group.traverseVisible((o) => {
      if (!(o instanceof T.Mesh) || o.geometry.hasAttribute('edge') || o.userData.owner === 'Studio set')
        return
      if (o instanceof T.SkinnedMesh) o.computeBoundingSphere()
      solid.push(o)
    })
    const hit = ray.intersectObjects(solid, false)[0]
    if (!hit) return
    let key = hit.object.name
    const w = this.people[0].look.wear
    if (key === 'form' && hit.face && hit.barycoord && hit.object instanceof T.Mesh) {
      const loc = hit.object.geometry.attributes.rest,
        f = hit.face,
        b = hit.barycoord
      const p = vec()
        .fromBufferAttribute(loc, f.a)
        .multiplyScalar(b.x)
        .addScaledVector(vec().fromBufferAttribute(loc, f.b), b.y)
        .addScaledVector(vec().fromBufferAttribute(loc, f.c), b.z)
      const y = p.y,
        x = Math.abs(p.x)
      const sockY = sockTop(w.socks, w.colors[w.socks]?.hem || 0)
      const hoseY =
        ({ sheer: 0.425, opaque: 0.425, stayup: -1.59, diamond: -1.94 }[w.stockings] || -12) +
        (w.colors[w.stockings]?.hem || 0) * 0.00351
      if (w.socks && y < sockY) key = w.socks
      else if (w.stockings && y < hoseY && (y < -0.7 || !foundation(w.dress))) key = w.stockings
      else if (
        foundation(w.dress) &&
        x < 1.68 &&
        y > -0.8 &&
        y < 3.82 &&
        (y < 1.05 || y > 2.55 || ['cami', 'longline', 'maillot'].includes(w.dress))
      )
        key = w.dress
    }
    return { key, y: hit.point.y / this.people[0].top }
  }
  pixels(camera: Camera, s: Stage, w: number, h: number, alpha = false, moment = 0) {
    const [oldW, oldH, oldD] = [this.w, this.h, this.quality]
    const gl = this.renderer instanceof SoftwareView ? null : this.renderer.getContext()
    const max =
      !gl || this.renderer instanceof SoftwareView
        ? 4096
        : Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), this.renderer.capabilities.maxTextureSize)
    if (Math.max(w, h) > max) throw Error('This GPU cannot render this size. Select Smaller image.')
    const out = getCanvas(w, h),
      ctx = out.getContext('2d')!
    if (!alpha) backdrop(ctx, w, h, s.bg)
    const wasInteracting = this.interacting
    this.interacting = false
    this.transparent = alpha
    try {
      this.resize(w, h)
      this.draw(camera, s, moment, true)
      if (gl && (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h))
        throw Error('The requested image exceeds the GPU limit. Try Smaller image.')
      ctx.drawImage(this.canvas, 0, 0)
      if (gl?.isContextLost()) throw Error('Image too large. Try the smaller size.')
    } finally {
      this.interacting = wasInteracting
      this.transparent = false
      this.resize(oldW, oldH, oldD)
    }
    return out
  }
  sheet(frame: Frame, name: string, moment = 0) {
    const c = getCanvas(2400, 1650),
      ctx = c.getContext('2d')!
    ctx.fillStyle = '#faf8f4'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#71253b'
    ctx.font = '600 64px "Cormorant Garamond", serif'
    ctx.fillText('MIRÉLLE    /    ATELIER', 86, 103)
    ctx.textAlign = 'right'
    ctx.font = '500 54px "Cormorant Garamond", serif'
    ctx.fillStyle = '#251e1b'
    ctx.fillText(name, 2312, 103, 1440)
    ctx.textAlign = 'left'
    for (const [i, a] of [0, Math.PI / 2, Math.PI].entries()) {
      const x = 85 + i * 752
      ctx.drawImage(
        this.pixels({ angle: a, y: 0, x: 0, zoom: 1, tilt: 0 }, frame.stage, 726, 1160, false, moment),
        x,
        155,
      )
      ctx.fillStyle = '#665650'
      ctx.font = '600 22px Manrope,sans-serif'
      ctx.fillText(['01     FRONT', '02     SIDE', '03     BACK'][i], x, 1362)
    }
    const l = frame.look,
      ids = active(l.wear)
    ctx.fillStyle = '#24191b'
    ctx.font = '600 45px "Cormorant Garamond", serif'
    ctx.fillText(l.name || models[l.id]?.name || 'Avatar', 85, 1468, 440)
    ctx.font = '500 25px Manrope,sans-serif'
    ctx.fillText('Styling study  /  ' + frame.stage.light, 85, 1518)
    for (const [i, k] of ids.entries()) {
      const x = 560 + (i % 3) * 576,
        s = l.wear.colors[k]
      ctx.save()
      ctx.translate(0, i >= 3 ? 94 : 0)
      ctx.fillStyle = s.color
      ctx.beginPath()
      ctx.arc(x + 35, 1486, 35, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#0002'
      ctx.stroke()
      ctx.fillStyle = '#211c1b'
      ctx.font = '700 26px Manrope,sans-serif'
      ctx.fillText(piece(k).title, x + 97, 1475, 333)
      ctx.font = '500 22px Manrope,sans-serif'
      ctx.fillText(k === 'bare' ? 'No footwear' : s.fabric + '   ' + s.color.toUpperCase(), x + 97, 1513)
      ctx.restore()
    }
    return c
  }
  free() {
    this.dead = true
    this.id++
    for (const p of this.people) p.free()
    this.shade.children.forEach((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
    this.soft.dispose()
    if (!this.sharedAssets) this.assets.free()
    this.people = []
    this.scene.clear()
    this.key.shadow.dispose()
    this.env?.dispose()
    this.renderer.dispose()
    releasePatterns()
  }
}
