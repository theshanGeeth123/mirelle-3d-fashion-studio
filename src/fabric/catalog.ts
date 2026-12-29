import { surface, type Surface } from '../catalog'
export const options = {
  top: ['crew', 'polo', 'oxford', 'linen', 'hood'],
  bottom: ['jeans', 'chinos', 'pleat', 'tailshort', 'sportshort', 'sarong'],
  layer: ['', 'overshirt', 'navy', 'field'],
  shoes: ['lowcourt', 'trainers', 'loafers', 'laceup', 'bare'],
  socks: ['', 'anklet', 'rib', 'varsity', 'argyle', 'doubleCuff'],
}
export const layouts = ['Plain', 'Rugby', 'Half panel', 'Yoke', 'Diagonal', 'Side panels', 'Gradient']
export const marks = ['None', 'Initials', 'Number', 'Summit', 'Sunrise', 'Orbit']
export const defaults = () => ({
  layout: 'Plain',
  mark: 'None',
  letter: 'MR',
  number: '17',
  size: 45,
  px: -45,
  py: 52,
  repeat: 48,
  angle: 0,
  ink: '#f6eee0',
  body: 0,
  sleeve: 0,
})
export type Finish = Pick<
  Surface,
  | 'color'
  | 'trim'
  | 'accent'
  | 'pattern'
  | 'scale'
  | 'fabric'
  | 'cut'
  | 'rolled'
  | 'tucked'
  | 'open'
  | 'hem'
  | 'belt'
  | 'lustre'
  | 'ribbing'
  | 'cuff'
  | 'cuffWidth'
  | 'knit'
  | 'snug'
  | 'sleeves'
  | 'neckline'
  | 'sweep'
  | 'border'
  | 'bias'
> &
  ReturnType<typeof defaults>
// Choose contrasting ink for new graphics. Later edits keep the user's colour.
export function chooseMark(s: Finish, mark: string): Partial<Finish> {
  if (mark === 'None' || s.mark !== 'None' || s.ink !== defaults().ink) return { mark }
  const rgb = (s.color.match(/[0-9a-f]{2}/gi) || []).map((v) => parseInt(v, 16) / 255)
  const brightness = rgb[0] * 0.213 + rgb[1] * 0.715 + rgb[2] * 0.072
  return { mark, ink: brightness > 0.55 ? '#1b3044' : '#fff7e7', py: s.layout === 'Yoke' ? 45 : s.py }
}
export const all = Object.values(options)
  .flat()
  .filter((k) => k && k !== 'bare')
export function finish(k: string): Finish {
  const {
    color,
    trim,
    accent,
    pattern,
    scale,
    fabric,
    cut,
    rolled,
    tucked,
    open,
    hem,
    belt,
    lustre,
    ribbing,
    cuff,
    cuffWidth,
    knit,
    snug,
    sleeves,
    neckline,
    sweep,
    border,
    bias,
  } = surface(k)
  return {
    color,
    trim,
    accent,
    pattern,
    scale,
    fabric,
    cut,
    rolled,
    tucked,
    open,
    hem,
    belt,
    lustre,
    ribbing,
    cuff,
    cuffWidth,
    knit,
    snug,
    sleeves,
    neckline,
    sweep,
    border,
    bias,
    ...defaults(),
  }
}
