import { sockTop } from './couture'
import * as T from 'three'
import { sets, socks, hosiery, type Wear, type Surface } from './catalog'

// Fit seam lines in rest space, before skinning. The cloth cannot drift when
// the figure moves. Hosiery and socks are independent of the main silhouette.
const finish = (s?: Surface) =>
  ({
    Lamé: 0.28,
    Leather: 0.39,
    Crepe: 0.63,
    Satin: 0.33,
    Cotton: 0.72,
    Linen: 0.78,
    Knit: 0.65,
    Denim: 0.59,
    Velvet: 0.48,
  })[s?.fabric || ''] || 0.65
export function clothesUniforms(w: Wear) {
  const a = w.colors[w.dress],
    leg = w.colors[w.stockings],
    sock = w.colors[w.socks]
  const c = (s?: string) => ({ value: new T.Color(s || '#000000') })
  const v = (...k: number[]) => ({ value: new T.Vector4(...k) })
  return {
    clothStyle: v(
      sets.indexOf(w.dress) + 1,
      hosiery.indexOf(w.stockings) + 1,
      socks.indexOf(w.socks) + 1,
      finish(a),
    ),
    safety: c(w.colors[w.dress || w.bottom]?.color),
    safetyOn: { value: w.dress === 'college' || (!w.dress && w.bottom === 'skirt') ? 1 : 0 },
    yarnStyle: v(sock?.ribbing || 0, sock?.cuff || 0, sock?.cuffWidth || 0, sock?.knit ?? 1),
    textile: c(a?.color),
    binding: c(a?.trim),
    lining: c(a?.accent),
    threads: c(leg?.color),
    welt: c(leg?.trim),
    yarn: c(sock?.color),
    cuff: c(sock?.trim),
    sockAccent: c(sock?.accent),
    adjust: v(
      (leg?.hem || 0) / 100,
      (leg?.neckline || 0) / 100,
      sockTop(w.socks, sock?.hem || 0),
      finish(leg),
    ),
    sockFinish: { value: finish(sock) },
  }
}
export const textileGLSL = `
varying float lined;
uniform vec4 clothStyle,adjust,yarnStyle;
uniform vec3 safety;
uniform float safetyOn;
uniform vec3 sockAccent,textile,binding,lining,threads,welt,yarn,cuff;
uniform float sockFinish,onlyTextile;
float sqr(float x){return x*x;}
float smallLine(float t,float r,float aa){return 1.-smoothstep(r-aa,r+aa,abs(t));}
float band(float t,float aa){return smoothstep(-aa,aa,t);}
float rosette(vec2 uv, float aa){
  vec2 d=fract(uv)-.5;
  float radius=length(d);
  float p=.252+.099*cos(5.*atan(d.y,d.x+.00001));
  return max(smallLine(radius-p,.035,aa),smallLine(radius,.066,aa));
}
// Small areas of varying blood supply and occlusion on the full figure.
void tailor(inout vec3 col, inout float surface, vec3 p) {
  float x=abs(p.x), y=p.y, z=p.z;
  float front=smoothstep(.22,.75,z);
  float back=1.-smoothstep(-.25,.17,z);
  float aa=clamp(.56*max(fwidth(p.x),max(fwidth(p.y),fwidth(p.z))),.003,.046);
  float upper=exp(-sqr((y-4.24)/.63));
  float knee=exp(-sqr((y+3.59)/.44));
  float elbow=exp(-sqr((y-2.61)/.36))*smoothstep(2.52,3.03,x);
  float hand=smoothstep(3.86,4.52,x);
  float knuckle=hand*smoothstep(1.99,2.25,z);
  float blush=.39*knee+.85*elbow+.58*knuckle+.42*upper+.42*exp(-sqr((y+7.52)/.36));
  float tendon=exp(-sqr((x-1.5-.062*(y+6.1))/.155)-sqr((y+5.25)/1.48))*front;
  float patella=exp(-sqr((x-1.32)/.31)-sqr((y+3.52)/.22))*front;
  float clavicle=exp(-sqr((y-4.50-.108*x)/.069))*smoothstep(.08,.35,x)*(1.-smoothstep(1.27,1.52,x))*front;
  float hollow=exp(-sqr((y-4.68-.11*x)/.143)-sqr((x-.53)/.49))*front;
  float subtle=.012*sin(y*8.+z*7.)*sin(x*6.+y*2.)+.009*sin(y*15.+x*8.)*sin(z*14.);
  col*=vec3(1.012,.986,.972)+blush*vec3(.024,-.057,-.056);
  // Soft clavicle, shin, elbow and shoulder shading follows the rest mesh.
  float scapula=exp(-sqr((x-.86)/.351)-sqr((y-4.)/.64))*back;
  float achilles=exp(-sqr((x-1.56)/.091)-sqr((y+6.86)/.56))*(1.-front);
  float shoulder=exp(-sqr((x-1.86)/.461)-sqr((y-4.37)/.482));
  float armline=exp(-sqr((x+1.07*y-5.67)/.197)-sqr((y-2.9)/.78));
  col*=1.+.086*tendon+.086*patella+.15*clavicle-.186*hollow+subtle+.062*scapula+.11*achilles+.082*shoulder+.039*armline;
  col*=1.-.17*exp(-sqr((x-.14)/.28)-sqr((y+.89)/1.9));
  col*=1.-.12*exp(-sqr((x-1.42)/.33)-sqr((y-3.79)/.34));
  surface+=.048*blush-.043*front*upper;
  float stitched=0.,maskValue=0.;
  int outfit=int(clothStyle.x+.5);
  if(outfit==9){
    float top=.91;
    float edge=4.93+.59*smoothstep(.25,.8,x);
    float tee=band(edge-y,aa)*band(2.45-x+(y-3.14)*.51,aa)*band(y-.65,aa);
    float shorts=band(1.95-x,aa)*band(y+2.14,aa)*band(1.14-y,aa);
    float cover=max(max(tee,shorts),step(.99,lined));
    float hem=max(smallLine(edge-y,.045,aa),smallLine(y+2.085,.038,aa));
    col=mix(col,mix(mix(textile,lining,shorts*.64),binding,hem*.54),cover);
    surface=mix(surface,.76,cover);stitched=cover;
  }
  if(outfit>0 && outfit<9 && (lined>.995 || (x<1.95 && y> -1.55 && y<5.28))){
    bool one=outfit==4, straight=outfit==3, sport=outfit==5, lace=outfit==6, cami=outfit==7, longline=outfit==8;
    float peak=exp(-sqr((x-.78)/.49));
    float valley=exp(-sqr(x/.31));
    float neckline=3.52+.44*peak-.205*valley;
    if(outfit==2) neckline=3.54+.55*peak-.18*valley;
    if(straight) neckline=3.722-.135*valley;
    if(sport) neckline=3.7+.37*smoothstep(.5,1.1,x);
    if(one || cami) neckline=3.83+.28*peak-.21*valley;
    if(lace || longline) neckline=3.51+.24*peak-.19*valley+.022*sin(36.*x);
    float top=mix(3.41+(sport?.16:0.),neckline,smoothstep(.27,1.08,z));
    float bandY= (cami?1.16:longline?1.9:sport?2.34:2.6)+.057*valley;
    float topEdge=min(top-y,y-bandY);
    float strapCenter=(outfit==2 ? .93-.335*(y-3.76) : (sport || one ? 1.018 : .967)+.09*(y-3.8));
    float strapHalf= sport?.161:one?.115:outfit==2?.12:lace || cami?.049:.07;
    float strap=straight? -2.:min(y-3.365,strapHalf-abs(x-strapCenter));
    float waist=(sport?1.31:longline?1.23:straight?1.215:outfit==2?1.045:.941)+.088*x*x;
    float legEdge=-.885+1.22*smoothstep(.38,1.52,x)*(.44+.56*smoothstep(-.4,.35,z))-.105*back;
    if(longline) legEdge-=.195;
    if(sport || cami) legEdge=-1.063+.084*x;
    float lower=min(y-legEdge,waist-y);
    if(one){ lower=min(y-legEdge,2.99-y); topEdge=top-y; }
    float edge=max( min(max(topEdge,strap),1.52-x), lower);
    if(one) edge=min(y-legEdge,max(topEdge,strap));
    if(y>2.94) edge=min(edge,1.555-x);
    float cover=max(band(edge,aa),step(.998,lined));
    stitched=cover;
    vec3 cloth= y<1.51 && !one && !(cami && y>bandY) ? lining : textile;
    float u=p.x+.215*(.66-z)*p.x;
    float seam=smallLine(edge-.037,.034,aa);
    float stitch=smallLine(edge-.093,.008,aa);
    float ribbon=smallLine(y-bandY-.073,.069,aa)*(1.-step(1.5,x));
    float flower=rosette(vec2(u*3.35,y*3.35),aa*2.7);
    if(outfit==1 || straight) {
      float drape=y-3.34-.305*p.x+.075*x*x;
      cloth*=1.-.24*exp(-sqr((drape+.088)/.072))*front;
      cloth=mix(cloth,binding,.8*smallLine(drape,.025,aa)*front*step(2.82,y)*step(y,top));
    }
    if(outfit==2) cloth=mix(cloth,binding,.32*smallLine(fract((u+.45*y)*3.)-.5,.11,aa*2.5));
    if(one) {
      float curve=1.17-.34*exp(-sqr((y-1.9)/1.32));
      cloth=mix(textile,lining,band(x-curve,aa));
      seam=max(seam,smallLine(x-curve,.026,aa));
      ribbon=0.;
    }
    if(lace || longline || cami) {
      float motif=max(1.-smoothstep(.15,.34,edge),longline?.58:lace?.36:0.);
      cloth=mix(cloth,binding,.61*motif*flower);
      if(longline) cloth=mix(cloth,binding,.39*smallLine(abs(x-.118*y)-.405,.019,aa)*front);
      if(lace) seam=max(seam,smallLine(y-2.77-.66*sqr(x-.75),.02,aa)*front*step(2.69,y));
    }
    if(sport) ribbon=max(ribbon,smallLine(y-waist+.091,.071,aa));
    float thread=clamp((.023-aa)*65.,0.,1.)*sin(158.*u+4.*sin(12.*y));
    cloth*=.978+.075*thread+.046*cos(9.*y-1.2*x);
    cloth=mix(cloth,binding,clamp(.93*seam+.42*stitch+.46*ribbon,0.,1.));
    col*=1.-.23*exp(-sqr((edge+.024)/.04));
    col=mix(col,cloth,cover);
    surface=mix(surface,clothStyle.w+.064*thread-.065*seam,cover);
  }
  if(safetyOn>.5&&onlyTextile<.5&&y<.9&&y> -1.56&&x<2.87){col=safety*.76;surface=.8;stitched=1.;}
  if(y<.48 && x<2.82){
    int stockings=int(clothStyle.y+.5), sock=int(clothStyle.z+.5);
    float a=atan(x-1.52-.062*(y+6.),z-.37);
    float u=(a+3.141593)*.15915494;
    if(stockings>0){
      float height=stockings<=2 ? .425 : (stockings==3 ? -1.59 : -1.94)+.351*adjust.x;
      float h=height-y;
      float opacity=clamp((stockings==1?.346:stockings==2?.91:.545)+adjust.y*.29,.085,1.);
      float cap=band(h+(stockings==3?.028*cos(a*24.):0.),aa)*(1.-stitched);
      float lace=stockings>2 ? (1.-smoothstep(.25,.42,h)) : 0.;
      float jacquard=rosette(vec2(14.*u,h*3.61),aa*2.35);
      float diamond=stockings==4?max(smallLine(fract(u*12.+y*2.)-.5,.054,aa*2.),smallLine(fract(u*12.-y*2.)-.5,.054,aa*2.)):0.;
      vec3 layer=mix(threads,welt,clamp(lace*(.18+.71*jacquard)+.42*diamond,0.,1.));
      // Filter the knit at distance. Roll the pattern around the leg so the seam
      // and the scalloped welt stay in place during a walk.
      float threadY=y*25.;
      float threadX=u*83.+.24*sin(threadY*6.283);
      float knitFade=1.-smoothstep(.18,.77,max(fwidth(threadY),fwidth(threadX)));
      float knit=sin(6.283*threadX)*cos(6.283*threadY)*knitFade;
      float seam=(1.-smoothstep(.012,.038+aa,3.141593-abs(a)))*smoothstep(-7.84,-7.22,y);
      float piping=lace*(smallLine(h-.055,.018,aa)+smallLine(h-.251,.015,aa));
      float motifs=stockings==3?lace*jacquard:diamond;
      layer=mix(layer,welt,clamp(.54*piping+.42*seam,0.,1.))*(1.+.081*knit);
      float den=clamp(opacity+.09*opacity*abs(sin(a))+.043*knit+lace*.36+.23*motifs+.23*diamond+.27*seam+.16*piping+.185*step(y,-7.72)*step(1.35,z),0.,1.);
      col=mix(col,mix(col*.61*sqrt(threads+.011),layer,sqrt(den)),cap*den);
      if(onlyTextile>1.5&&cap>.5){
       col=layer;
       if((sock==0||y>adjust.z)&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>den)discard;
      }
      surface=mix(surface,adjust.w,cap*den);maskValue=max(maskValue,cap);
    }
    if(sock>0) {
      float h=adjust.z-y;
      float cover=band(h,aa);
      float rib=cos(a*(54.+yarnStyle.x*.29))*clamp(1.-aa*28.,0.,1.);
      h/=1.+yarnStyle.y*.0062;
      float stripe=sock==3?max(smallLine(h-.175,.065,aa),smallLine(h-.355,.056,aa)):smallLine(h-.069,.042+yarnStyle.z*.00031,aa);
      vec3 wool=mix(yarn,cuff,stripe)*(1.+.072*rib-.096*smallLine(h-.305,.015,aa));
      if(sock==5){
        vec2 d=vec2(u*5.,h*1.33);
        float panel=abs(fract(d.x)-.5)+abs(fract(d.y)-.5);
        wool=mix(wool,cuff,.88*(1.-smoothstep(.39,.46,panel))*smoothstep(.23,.31,h));
        wool=mix(wool,sockAccent,.84*smallLine(panel-.5,.022,aa*.98));
      }
      if(sock==6){
        wool=mix(wool,cuff,smallLine(h-.28,.084,aa));
        wool=mix(wool,sockAccent,smallLine(h-.47,.044,aa));
      }
      float seam=smallLine(h-.025,.016,aa);
      float turn=smallLine(h-.19,.012,aa);
      float stitches=sin(a*68.+sin(y*91.)*.66)*cos(y*125.)*(1.-smoothstep(.003,.021,aa));
      float ribbing=(sock==2?.115:sock==4?.052:.03)*cos(a*(42.+yarnStyle.x*.24))*(1.-smoothstep(.005,.04,aa));
      wool*=1.+ribbing*(.23+yarnStyle.w)+(.04+.06*yarnStyle.w)*stitches+.24*seam-.21*turn-.235*exp(-sqr((y+7.87)/.12));
      maskValue=max(maskValue,cover);
      col=mix(col,wool,cover);
      surface=mix(surface,sockFinish+.047*rib,cover);
    }
  }
  if(onlyTextile>.5){
   if(onlyTextile<1.5 && stitched<.53)discard;
   if(onlyTextile>=1.5&&onlyTextile<2.5&&maskValue<.53)discard;
   if(onlyTextile>=2.5&&max(stitched,maskValue)<.53)discard;
  }
}
`
