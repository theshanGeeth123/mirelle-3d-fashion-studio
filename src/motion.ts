import * as T from 'three'
import { faceTiles } from './material'
import { clips, isAction } from './actions'

// Reuse all texture, iris, grooming, pigment and clothing masks from the full
// shader. Only the light integration changes in the motion preview.
export const clipDuration = (name: string) =>
  isAction(name)
    ? clips[name].seconds
    : name === 'Walk'
      ? (Math.PI * 2) / 4.16
      : name === 'Walk and stop'
        ? 2.56
        : name === 'Runway pivot'
          ? 2.16
          : 4
// Cyclic actions and walks repeat. Stopping clips retain the final pose.
export function progress(pose: string, seconds: number) {
  const end = clipDuration(pose)
  return 100 * Math.min(1, Math.max(0, isAction(pose) || pose === 'Walk' ? seconds % end : seconds) / end)
}
export function mobileMaterial(input: T.Material) {
  if (!(input instanceof T.MeshStandardMaterial)) return input
  const m = input.clone()
  const privateMap = faceTiles.get(input)
  if (privateMap) faceTiles.set(m, privateMap)
  if (input.userData.isolate) m.userData.isolate = input.userData.isolate
  if (input.userData.closure) m.userData.closure = input.userData.closure
  m.onBeforeCompile = (s, renderer) => {
    input.onBeforeCompile(s, renderer)
    if (input.userData.cornea) return
    const start = s.fragmentShader.indexOf('#include <normal_fragment_maps>')
    const end = s.fragmentShader.indexOf('#include <opaque_fragment>')
    if (start < 0 || end < start) return
    s.fragmentShader =
      s.fragmentShader.slice(0, start) +
      `
      vec3 view=normalize(vViewPosition);
      vec3 shade=vec3(.173,.156,.151);
      vec3 gloss=vec3(.0);
      float smoothness=1.-roughnessFactor;
      float spec= .009+.215*smoothness*smoothness;
      #if NUM_DIR_LIGHTS > 0

      for(int i=0;i<NUM_DIR_LIGHTS;i++){
        vec3 light=directionalLights[i].direction;
        vec3 power=directionalLights[i].color;
        float nl=max(0.,dot(normal,light));
        float nh=max(0.,dot(normal,normalize(light+view)));
        shade+=power*(.017+nl*.314);
        gloss+=power*spec*pow(nh,8.+smoothness*smoothness*92.)*nl;
      }

      #endif
      vec3 outgoingLight=shade*diffuseColor.rgb+gloss;
      outgoingLight+=.055*diffuseColor.rgb*max(0.,1.-abs(dot(view,normal)));
    ` +
      s.fragmentShader.slice(end)
  }
  m.customProgramCacheKey = () => input.customProgramCacheKey() + '-moving-v3'
  return m
}

// A periodic walk consists of exact poses rendered from the current 3D camera.
// Cache only after measuring a slow preview. Never warp a still. Evict on any
// edit, angle change, pause or size change. The source canvas stays interactive.
export class WalkFrames {
  private samples: HTMLCanvasElement[] = []
  private token = ''
  private last = -1
  private start = 0
  private count = 48
  private cameraWidth = 0
  private ctx: CanvasRenderingContext2D
  constructor(
    private source: HTMLCanvasElement,
    private display: HTMLCanvasElement,
  ) {
    this.ctx = display.getContext('2d', { alpha: true })!
  }
  get complete() {
    return this.samples.length === this.count
  }
  get enabled() {
    return !!this.token
  }
  get progress() {
    return this.samples.length / this.count
  }
  reset() {
    if (!this.token) return
    this.source.style.opacity = ''
    this.display.style.display = 'none'
    this.display.width = this.display.height = 1
    for (const c of this.samples) c.width = c.height = 1
    this.samples = []
    this.token = ''
    this.last = -1
    delete this.source.dataset.loop
    delete this.source.dataset.sample
  }
  prepare(key: string, t: number) {
    if (this.token !== key) {
      this.reset()
      this.token = key
      this.cameraWidth = Math.min(this.source.width, Math.ceil(this.source.height * 0.72))
      const pixels = this.cameraWidth * this.source.height
      this.count = Math.max(32, Math.min(56, Math.floor(18600000 / pixels)))
      this.start = t
    }
    return this.start + (this.samples.length / this.count) * ((Math.PI * 2) / 4.16)
  }
  record() {
    const canvas = document.createElement('canvas')
    canvas.width = this.cameraWidth
    canvas.height = this.source.height
    canvas
      .getContext('2d')!
      .drawImage(this.source, -Math.floor((this.source.width - this.cameraWidth) / 2), 0)
    this.samples.push(canvas)
    this.source.dataset.loop = this.complete ? 'ready' : String(this.samples.length)
  }
  play(t: number) {
    const index = Math.floor(((t - this.start) * this.count * 4.16) / (2 * Math.PI) + 0.5)
    const i = ((index % this.count) + this.count) % this.count
    if (i === this.last) return
    if (this.last === -1) {
      this.display.width = this.source.width
      this.display.height = this.source.height
      this.source.style.opacity = '0'
      this.display.style.display = 'block'
    }
    this.last = i
    this.source.dataset.sample = String(i)
    this.ctx.clearRect(0, 0, this.display.width, this.display.height)
    this.ctx.drawImage(this.samples[i], Math.floor((this.display.width - this.cameraWidth) / 2), 0)
  }
}
