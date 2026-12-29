import type * as T from 'three'
import type { Surface } from './catalog'
import { dressDefaults, ornaments, panelStyles, placements } from './dress'

// The two sets of thread share the existing live dye uniforms. A tile is packed
// into eight bytes, so saving a pattern needs neither image files nor GPU textures.
function stitchUniforms(s: Surface) {
  const a = s.atelier || dressDefaults()
  const rows = Array.from({ length: 8 }, (_, i) => parseInt(a.tile.slice(i * 8, i * 8 + 8), 2))
  return {
    dressMode: { value: panelStyles.indexOf(a.panel) },
    embroidery: { value: ornaments.indexOf(a.motif) },
    placement: { value: placements.indexOf(a.area) },
    repeats: { value: a.repeat },
    tint: { value: a.intensity * 0.01 },
    waistLine: { value: 1.52 + 0.0041 * a.seam },
    band: { value: a.sash * 0.0022 },
    stitchRows: { value: rows },
  }
}
// Preserve the fitted mesh and compiled shader when editing only thread or dyes.
export function updateStitches(m: T.MeshPhysicalMaterial, s: Surface) {
  const layer = m.userData.stitches
  if (layer) for (const [k, entry] of Object.entries(stitchUniforms(s))) layer[k].value = entry.value
}
export function embroider(m: T.MeshPhysicalMaterial, s: Surface) {
  const before = m.onBeforeCompile,
    key = m.customProgramCacheKey()
  const layers = (m.userData.stitches = stitchUniforms(s))
  m.customProgramCacheKey = () => key + '-tailored22'
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer)
    Object.assign(shader.uniforms, layers)
    shader.fragmentShader =
      `
    uniform float dressMode, embroidery, placement, repeats, tint, waistLine, band;
    uniform float stitchRows[8];
    ` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    {
      vec3 b=weaveCoords-vec3(0.,waistLine,.29);
      float fw=clamp(.63*fwidth(b.y),.002,.084);
      // Flatten the ellipse of a flared skirt before unrolling. Derivative
      // estimates use the unit circle and stay continuous across the back.
      float low=1.-smoothstep(-4.,1.,b.y);
      float ratio=mix(1.15,1.48,low);
      float theta=atan(b.x,ratio*b.z);
      float arc=theta+.088*low*sin(2.*theta);
      float under=1.-smoothstep(-fw,fw,b.y);
      float blendField=0.;
      if(dressMode==1.) blendField=under;
      else if(dressMode==2.) blendField=1.-smoothstep(-6.55,.44,b.y);
      else if(dressMode==3.) blendField=1.-smoothstep(-fw,fw,b.y+.59*b.x+.23);
      else if(dressMode==4.) blendField=smoothstep(.64-fw,.64+fw,abs(sin(theta)));
      diffuseColor.rgb=mix(diffuseColor.rgb, yarnB*(.94+.06*cos(b.y*1.6)),blendField*.94);
      // A narrow pressed seam and micro top-stitches down the two side panels.
      float seam=abs(cos(theta));
      float dd=clamp(fwidth(seam)*.55,.001,.043);
      float topstitch=pin(abs(seam-.028),.004,dd);
      float visibility=1.-smoothstep(.015,.056,dd);
      float tailor=1.-smoothstep(1.24,2.34,b.y);
      diffuseColor.rgb*=1.+tailor*visibility*(.113*topstitch*(.64+.36*cos(b.y*99.))-.146*pin(seam,.01,dd));
      if(embroidery>.5){
        // Unroll around the body. Round to a whole repeat so the back seam closes.
        float sizeY=(placement<.5 ? 13.4 : placement<1.5 ? 9.2 : 12.6)/repeats;
        float along=arc*repeats*.1591549431;
        float vertical=placement<.5 ? (b.y+7.55)/sizeY : b.y/sizeY;
        vec2 tileUV=vec2(along,vertical);
        float aa=clamp(.68*max(fwidth(b.y)/sizeY,length(fwidth(vec2(sin(theta),cos(theta))))*repeats*.15915),.006,.24);
        float alpha=1.-smoothstep(.072,.224,aa);
        if(placement<.5){
           // Hem ornament follows the same fitted contour as the rolled edge.
           vertical=${s.border !== 'Plain' ? '(seamHeight-.29)/sizeY' : '(hemDrop-.29)/sizeY'};
           tileUV.y=vertical;
           alpha*=smoothstep(-.02,.045,vertical)*(1.-smoothstep(.954,1.01,vertical));
        } else if(placement<1.5) alpha*=smoothstep(.03,.14,b.y);
        else if(placement<2.5) alpha*=1.-smoothstep(-.14,-.03,b.y);
        vec2 p=fract(tileUV+vec2(.5,0.))-.5;
        float r=length(p), phi=atan(p.y,p.x);
        float ink=0.;
        if(embroidery<1.5){
          float petal=.266+.135*cos(5.*phi+.4);
          float bloom=pin(abs(r-petal),.027,aa);
          float silk=pin(r,petal,aa);
          float eye=pin(r,.077,aa);
          ink=max(eye,.77*bloom+.23*silk);
          ink=max(ink,.67*pin(length(abs(p)-vec2(.43,.4)),.041,aa));
        }else if(embroidery<2.5){
          float kite=abs(p.x)+abs(p.y);
          ink=max(pin(abs(kite-.46),.036,aa),.67*pin(abs(kite-.246),.017,aa));
          ink=max(ink,pin(r,.056,aa));
        }else{
          vec2 cell=(p+.5)*8.;
          ivec2 ij=ivec2(clamp(floor(cell),0.,7.));
          float bit=mod(floor(stitchRows[7-ij.y]/exp2(float(7-ij.x))),2.);
          float radius=length(fract(cell)-.5);
          ink=bit*pin(radius,.475,min(.47,aa*6.4));
        }
        float jacquard=clamp(ink*alpha*tint,0.,1.);
        float glint=.84+.33*pow(.5+.5*cos(theta*13.+b.y*2.+3.*normalize(vViewPosition).x),3.);
        diffuseColor.rgb=mix(diffuseColor.rgb,yarnA*glint,jacquard);
        roughnessFactor=mix(roughnessFactor,.36,.63*jacquard);
      }
      if(band>.0){
        float h=abs(b.y);
        float stripe=pin(h,band,fw);
        float ridge=pin(abs(h-band+.018),.012,fw);
        diffuseColor.rgb*=1.-.17*pin(abs(h-band-.022),.022,fw);
        diffuseColor.rgb=mix(diffuseColor.rgb,yarnA*(.79+.20*ridge+.085*cos(theta*3.)),stripe);
        roughnessFactor=mix(roughnessFactor,.35,.9*stripe);
      }
    }
    `,
      )
    if (s.border === 'Plain') {
      shader.vertexShader =
        'attribute float selvedge; varying float hemDrop;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhemDrop=selvedge;')
      shader.fragmentShader = 'varying float hemDrop;\n' + shader.fragmentShader
    }
  }
}
