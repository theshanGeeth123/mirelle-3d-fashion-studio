import * as T from 'three'
import { layouts, type Finish } from './catalog'

// Use the same unposed fabric coordinates as the textile shader, so the
// print follows every joint. The temporary alpha map belongs to this material.
function artwork(s: Finish) {
  if (typeof document === 'undefined' || s.mark === 'None') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 320
  const g = c.getContext('2d')!
  g.fillStyle = g.strokeStyle = '#fff'
  g.lineWidth = 18
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const line = (...p: number[]) => {
    g.beginPath()
    g.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.stroke()
  }
  if (s.mark === 'Number' || s.mark === 'Initials') {
    const word = s.mark === 'Number' ? s.number : s.letter
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '900 ' + (s.mark === 'Number' ? 302 : 221) + 'px Arial, sans-serif'
    g.fillText(word, 256, 173, 470)
  } else if (s.mark === 'Summit') {
    line(38, 261, 181, 103, 236, 161, 317, 57, 474, 261, 38, 261)
    line(154, 261, 236, 161)
    line(262, 130, 302, 146, 349, 104)
    g.beginPath()
    g.arc(217, 61, 28, 0, Math.PI * 2)
    g.fill()
  } else if (s.mark === 'Sunrise') {
    g.beginPath()
    g.arc(256, 190, 91, Math.PI, 2 * Math.PI)
    g.fill()
    for (let i = 1; i <= 7; i++) {
      const a = (i * Math.PI) / 8
      line(256 + 117 * Math.cos(a), 190 - 117 * Math.sin(a), 256 + 153 * Math.cos(a), 190 - 153 * Math.sin(a))
    }
    line(51, 211, 461, 211)
    line(112, 248, 400, 248)
    line(188, 282, 324, 282)
  } else {
    g.beginPath()
    g.arc(256, 160, 116, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.ellipse(256, 160, 212, 44, -0.42, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.arc(384, 57, 22, 0, Math.PI * 2)
    g.fill()
  }
  const t = new T.CanvasTexture(c)
  t.anisotropy = 4
  return t
}
const block = `
 vec2 bp=weaveCoords.xy-vec2(0.,bCenter);
 bp=mat2(cos(bParams.y),-sin(bParams.y),sin(bParams.y),cos(bParams.y))*bp;
 float band=0.,tape=0.;
 float bAA=clamp(fwidth(bp.y),.004,.078);
 if(bParams.x==1.){
   float field=abs(fract((bp.y+.21)*bParams.z)-.5);
   band=1.-smoothstep(.186-bAA,.186+bAA,field);
   tape=1.-smoothstep(.024,.024+bAA,abs(field-.258));
 }else if(bParams.x==2.){
   band=smoothstep(-bAA,bAA,bp.x);
   tape=1.-smoothstep(.027,.027+bAA,abs(bp.x));
 }else if(bParams.x==3.){
   band=smoothstep(.73-bAA,.73+bAA,bp.y);
   tape=1.-smoothstep(.028,.028+bAA,abs(bp.y-.656));
 }else if(bParams.x==4.){
   float slash=abs(bp.y+.58*bp.x);
   band=1.-smoothstep(.371,.371+bAA,slash);
   tape=1.-smoothstep(.047,.047+bAA,abs(slash-.506));
 }else if(bParams.x==5.){
   band=smoothstep(.94,.94+bAA,abs(bp.x));
   tape=1.-smoothstep(.047,.047+bAA,abs(abs(bp.x)-.823));
 }else if(bParams.x==6.){band=smoothstep(-1.65,1.35,bp.y);}
 diffuseColor.rgb=mix(mix(diffuseColor.rgb,yarnA*.93,band),yarnB,tape);
`
const stamp = `
 vec2 bUV=(weaveCoords.xy-bPlace.xy)/vec2(bPlace.z,bPlace.z*.625)+.5;
 float bMask=texture2D(bSign,clamp(bUV,0.,1.)).a*smoothstep(.67,.98,weaveCoords.z);
 diffuseColor.rgb=mix(diffuseColor.rgb,bInk*(1.+.025*cos(210.*weaveCoords.y)),bMask);
`
export function imprint(m: T.MeshPhysicalMaterial, s: Finish, lower = '', style = '') {
  const sign = artwork(s)
  if (sign) m.addEventListener('dispose', () => sign.dispose())
  const previous = m.onBeforeCompile,
    cache = m.customProgramCacheKey()
  m.customProgramCacheKey = () => cache + '-sports-v21-' + style + '-' + !!sign
  m.onBeforeCompile = (shader, r) => {
    previous.call(m, shader, r)
    Object.assign(shader.uniforms, {
      bCenter: { value: lower ? (lower.endsWith('short') ? -0.66 : -2.75) : 2.84 },
      bParams: {
        value: new T.Vector3(layouts.indexOf(s.layout), (s.angle * Math.PI) / 180, 0.27 + s.repeat * 0.011),
      },
      bSign: { value: sign },
      bInk: { value: new T.Color(s.ink) },
      bPlace: { value: new T.Vector3(s.px * 0.0101, 1.79 + s.py * 0.023, 0.405 + s.size * 0.0198) },
    })
    const after = 'diffuseColor.rgb=mix(mix(diffuseColor.rgb,yarnB,pickB),yarnA,pickA);'
    shader.fragmentShader =
      'uniform float bCenter; uniform vec3 bParams,bPlace,bInk;\n' +
      (sign ? 'uniform sampler2D bSign;\n' : '') +
      shader.fragmentShader.replace(after, block + after + (sign ? stamp : '') + finishSeams(style))
  }
}

// A bound placket and narrow double seams in rest coordinates. The shadow,
// rim and paired holes turn together as the rig deforms. Fade stitches at
// distance using the pixel footprint so they cannot break into bright dots.
function finishSeams(style: string) {
  const placket = style === 'oxford' || style === 'linen' || style === 'polo'
  const pant = ['chinos', 'jeans', 'pleat'].includes(style)
  if (!placket && !pant && style !== 'crew' && style !== 'hood') return ''
  const starter = `
 {
 vec3 pnt=weaveCoords;
 float dx=max(fwidth(pnt.x),.002);
 float dy=max(fwidth(pnt.y),.002);
 float aw=clamp((dx+dy)*.36,.002,.068);
 float follow=1.-smoothstep(.035,.078,aw);
 float flatSide=smoothstep(.55,.98,pnt.z);
 float threadTone=.55+.45*smoothstep(-.7,.1,sin(83.*pnt.y))*follow;
 `
  if (placket)
    return (
      starter +
      `
 float lo=${style === 'polo' ? '3.04' : '0.65'};
 float tab=flatSide*smoothstep(lo-.03,lo+.076,pnt.y)*(1.-smoothstep(4.23,4.37,pnt.y));
 float edgeTab=abs(abs(pnt.x)-.092);
 float tLine=1.-smoothstep(.006,.009+aw,edgeTab);
 float gLine=1.-smoothstep(.004,.008+aw,abs(edgeTab-.027));
 float centre=1.-smoothstep(.076,.096+aw,abs(pnt.x));
 diffuseColor.rgb*=1.+tab*(.047*centre-.27*tLine+.207*threadTone*gLine*follow);
 vec2 bb=vec2(pnt.x,(fract((pnt.y-3.911)/.596+.5)-.5)*.596);
 float br=length(bb);
 float sq=length(bb-vec2(.009,-.017));
 float bead=1.-smoothstep(.040-aw*.45,.046+aw*.4,br);
 float bezel=1.-smoothstep(.005,.008+aw,abs(br-.036));
 float dots=1.-smoothstep(.005,.009+aw,length(vec2(abs(bb.x)-.014,bb.y)));
 vec3 pearl=mix(diffuseColor.rgb,vec3(.87,.831,.734),.83);
 pearl*=.83+.21*bezel-.67*dots*follow+.17*clamp((bb.y-bb.x)*17.,-.72,.81);
 diffuseColor.rgb*=1.-tab*.49*(1.-smoothstep(.046,.070+aw,sq));
 diffuseColor.rgb=mix(diffuseColor.rgb,pearl,bead*tab);
 }
 `
    )
  if (pant)
    return (
      starter +
      `
 float tr=abs(pnt.x);
 float pocket=abs(tr+.49*pnt.y-1.428);
 float cut=smoothstep(-.59,-.36,pnt.y)*(1.-smoothstep(.69,.94,pnt.y));
 float welt=(1.-smoothstep(.012,.022+aw,pocket))*cut;
 float topstitch=(1.-smoothstep(.005,.009+aw,abs(pocket-.047)))*cut;
 float fly=abs(tr-.124*smoothstep(-.59,-.251,pnt.y));
 float flyEdge=(1.-smoothstep(.006,.015+aw,fly))*smoothstep(-.51,-.26,pnt.y)*(1.-smoothstep(.58,.96,pnt.y));
 float seam=abs(pnt.z-.133-.041*sin(2.35*pnt.y));
 float lateral=smoothstep(.89,1.24,tr)*(1.-smoothstep(.012,.027+aw,seam));
 diffuseColor.rgb*=1.-.23*lateral+flatSide*(-.34*welt+.24*topstitch*threadTone*follow-.136*flyEdge);
 }
 `
    )
  return (
    starter +
    `
 float ring=length(vec2(pnt.x,(pnt.y-5.72)*1.1));
 float collar=smoothstep(4.37,4.63,pnt.y)*flatSide;
 float lip=1.-smoothstep(.015,.03+aw,abs(ring-.927));
 float rib=cos(pnt.x*103.+4.*pnt.y);
 diffuseColor.rgb*=1.-.24*lip*collar+.086*rib*collar*follow*(1.-smoothstep(.881,.928,ring));
 }
 `
  )
}
