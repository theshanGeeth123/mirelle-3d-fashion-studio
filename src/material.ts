import { registerSkin } from './registration'
import { complexion } from './faceBorder'
import * as T from 'three'
import { clothesUniforms, textileGLSL } from './textiles'
import { clamp, type Look, type Surface } from './catalog'
// Keep the personal texture outside serializable material properties.
export const faceTiles = new WeakMap<T.Material, T.Texture>()
const patterns = new Map<string, T.DataTexture>()
export function releasePatterns() {
  for (const t of patterns.values()) t.dispose()
  patterns.clear()
}
function detail(name: string) {
  if (patterns.has(name)) return patterns.get(name)!
  const n = 256,
    a = new Uint8Array(n * n * 4),
    sin = Math.sin
  let seed = 875
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n)
      seed = (seed * 16807) % 2147483647
      const r = seed / 2147483647 - 0.5
      const xx = (x * Math.PI) / 4,
        yy = (y * Math.PI) / 4
      const z =
        name === 'Wool'
          ? 0.19 * sin(xx * 0.61 + yy * 0.41) + 0.21 * sin(xx - yy * 0.81) + r * 0.41
          : name === 'Knit'
            ? sin(xx * 0.5 + 1.2 * sin(yy * 0.5)) * 0.36 + r * 0.12
            : name === 'Denim'
              ? sin(xx + yy * 0.5) * 0.24 + r * 0.36
              : name === 'Linen'
                ? (sin(xx) + sin(yy)) * 0.146 + r * 0.38
                : name === 'Cotton'
                  ? sin(xx) * sin(yy) * 0.29 + r * 0.3
                  : name === 'skin'
                    ? r * 0.9
                    : r * 0.64
      a[i] = a[i + 1] = a[i + 2] = clamp(128 + z * 240, 1, 255)
      a[i + 3] = 255
    }
  const t = new T.DataTexture(a, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.setScalar(name === 'skin' ? 11 : 6)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  patterns.set(name, t)
  return t
}
function microNormal() {
  const name = 'skin-normal'
  const cached = patterns.get(name)
  if (cached) return cached
  const seed = detail('skin').image.data as Uint8Array,
    n = 256
  const bytes = new Uint8Array(seed.length)
  const at = (x: number, y: number) => seed[4 * (((x + n) % n) + n * ((y + n) % n))] / 255
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      const nx = at(x + 1, y) - at(x - 1, y),
        ny = at(x, y + 1) - at(x, y - 1)
      const f = 127 / Math.hypot(nx, ny, 1)
      bytes[i] = 128 + nx * f
      bytes[i + 1] = 128 + ny * f
      bytes[i + 2] = 128 + f
      bytes[i + 3] = 255
    }
  const tex = new T.DataTexture(bytes, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.setScalar(11)
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  patterns.set(name, tex)
  return tex
}
export function fabric(s: Surface, kind = '') {
  const f = s.fabric,
    silk = f === 'Satin',
    vel = f === 'Velvet',
    tex = detail(f)
  const m = new T.MeshPhysicalMaterial({
    color: s.color,
    roughness: silk
      ? 0.428
      : vel
        ? 0.64
        : {
            Cotton: 0.72,
            Linen: 0.81,
            Wool: 0.84,
            Denim: 0.59,
            Knit: 0.76,
          }[f] || 0.77,
    metalness: silk ? 0.16 : 0,
    side: T.DoubleSide,
    sheen: silk ? 0.33 : vel ? 0.82 : f === 'Wool' ? 0.23 : f === 'Linen' ? 0.115 : 0.08,
    sheenColor: new T.Color(s.color).lerp(new T.Color('#fff4ed'), vel ? 0.17 : 0.177),
    sheenRoughness: vel ? 0.46 : 0.65,
    bumpMap: tex,
    bumpScale: silk ? 0.006 : vel ? 0.007 : 0.018,
    vertexColors: true,
  })
  if (s.pattern === 'Paillettes') {
    m.metalness = 0.29
    m.roughness = 0.382
    m.clearcoat = 0.21
    m.clearcoatRoughness = 0.3
  }
  if (f === 'Lamé') {
    m.metalness = 0.64
    m.roughness = 0.315
    m.clearcoat = 0.24
    m.bumpScale = 0.008
  } else if (f === 'Crepe') {
    m.roughness = 0.637
    m.bumpScale = 0.026
    m.sheen = 0.169
  } else if (f === 'Leather') {
    m.roughness = 0.405
    m.clearcoat = 0.3
    m.clearcoatRoughness = 0.39
    m.bumpScale = 0.018
  }
  if (silk) {
    m.specularIntensity = 0.48
    m.sheenRoughness = 0.49
    m.sheen = 0.295
    m.metalness = 0.005
  }
  if (kind === 'trainers') m.roughness = 0.64
  m.roughness = clamp(m.roughness - (s.lustre || 0) * 0.0025, 0.19, 0.97)
  m.sheen = clamp(m.sheen + (s.lustre || 0) * 0.0019, 0.035, 0.92)
  return m
}
export function skin(look: Look, texture: T.Texture, atlas: T.Texture, prepared?: HTMLImageElement) {
  const v = look.shape
  const balance = new T.Color(
    1 + v.undertone * 0.0015,
    1 - v.undertone * 0.00065,
    1 - v.undertone * 0.0024,
  ).multiplyScalar(1 + v.tone * 0.006)
  const m = new T.MeshPhysicalMaterial({
    specularIntensity: 0.243,
    envMapIntensity: 0.95,
    map: texture,
    color: (look.id === 0
      ? new T.Color(0.492, 0.329, 0.251)
      : look.id === 1
        ? new T.Color(0.66, 0.535, 0.447)
        : new T.Color().fromArray(
            [
              [1, 1, 1],
              [1, 1, 1],
              [0.927, 0.88, 0.846],
              [0.91, 0.9, 0.93],
              [0.75, 0.65, 0.65],
              [0.848, 0.72, 0.72],
              [0.64, 0.51, 0.43],
              [0.45, 0.32, 0.272],
              [0.77, 0.63, 0.58],
              [0.97, 0.87, 0.8],
              [0.66, 0.53, 0.455],
              [0.58, 0.452, 0.375],
              [0.65, 0.502, 0.43],
              [1.08, 0.97, 0.91],
              [0.675, 0.528, 0.487],
              [0.76, 0.617, 0.515],
              [1.03, 0.913, 0.829],
              [0.76, 0.61, 0.536],
              [0.68, 0.54, 0.468],
              [1.12, 1.02, 0.93],
              [0.722, 0.603, 0.533],
              [0.58, 0.468, 0.419],
              [0.759, 0.619, 0.56],
              [0.611, 0.48, 0.401],
              [0.7, 0.575, 0.502],
              [0.625, 0.476, 0.401],
              [0.561, 0.416, 0.344],
              [1.059, 0.927, 0.876],
              [0.686, 0.561, 0.476],
              [0.715, 0.584, 0.524],
              [0.754, 0.62, 0.527],
              [0.667, 0.538, 0.451],
              [0.739, 0.608, 0.531],
              [0.648, 0.52, 0.43],
              [0.766, 0.645, 0.552],
              [0.7, 0.55, 0.47],
              [0.61, 0.47, 0.4],
              [0.79, 0.677, 0.577],
              [0.757, 0.62, 0.53],
              [0.778, 0.64, 0.55],
              [0.62, 0.48, 0.391],
              [0.771, 0.616, 0.53],
            ][look.id >= 42 ? 30 : look.id],
          )
    )
      .multiply(balance)
      .multiply(new T.Color().fromArray(complexion[look.id]).lerp(new T.Color(1, 1, 1), 0.21)),
    roughness: 0.549 - 0.0021 * v.sheen,
    vertexColors: true,
    normalMap: microNormal(),
    normalScale: new T.Vector2().setScalar(0.032 + v.pores * 0.00091),
    roughnessMap: detail('skin'),
  })
  const registration = registerSkin(look.id, m.color)
  m.userData.portraitGain = registration.display
  let user: T.Texture | undefined
  if (look.faceMap) {
    const img = prepared || new Image()
    user = new T.Texture(img)
    user.flipY = false
    faceTiles.set(m, user)
    user.colorSpace = T.SRGBColorSpace
    if (prepared) user.needsUpdate = true
    else {
      img.onload = () => {
        if (user) user.needsUpdate = true
      }
      img.src = look.faceMap
    }
    m.addEventListener('dispose', () => {
      faceTiles.delete(m)
      user?.dispose()
      user = undefined
    })
  }
  const jawOpen = (m.userData.jawOpen = {
    value: 0,
  })
  const closure = (m.userData.closure = {
    value: 0,
  })
  const isolate = (m.userData.isolate = {
    value: 0,
  })
  const layers = clothesUniforms(look.wear)
  m.userData.layers = layers
  m.onBeforeCompile = (s) => {
    s.uniforms.closure = closure
    s.uniforms.jawOpen = jawOpen
    s.uniforms.onlyTextile = isolate
    s.uniforms.identity = {
      value: look.id + 1,
    }
    s.uniforms.maturity = {
      value: clamp(v.age / 100),
    }
    s.uniforms.userTile = {
      value: user || atlas,
    }
    s.uniforms.hasTile = {
      value: user ? 1 : 0,
    }
    Object.assign(s.uniforms, layers)
    s.uniforms.portraitAtlas = {
      value: atlas,
    }
    s.uniforms.tile = {
      value: new T.Vector2(look.id % 3, Math.floor((look.id % 6) / 3)).multiplyScalar(512),
    }
    s.uniforms.grade = {
      value: registration.linear,
    }
    s.uniforms.finishDetails = {
      value: new T.Vector2(v.browWeight / 100, v.fine / 100),
    }
    s.uniforms.browDye = {
      value: new T.Color(look.makeup.eyebrow),
    }
    s.uniforms.browLevel = {
      value: v.eyebrow * 0.009,
    }
    s.uniforms.intens = {
      value: new T.Vector4(v.freckles / 100, v.mark / 100, v.liner / 100, v.shadow / 100),
    }
    s.uniforms.paint = {
      value: new T.Vector2(v.lip / 100, v.blush / 100),
    }
    for (const k of ['shadow', 'lip', 'blush', 'liner'])
      s.uniforms['c' + k] = {
        value: new T.Color(look.makeup[k]),
      }
    s.vertexShader =
      'attribute float faceInterior;varying float portraitWeight;attribute float cavity; varying float hollowDepth; attribute float panel; varying float lined; attribute float shelter; attribute float hairShade; varying float growthMask; varying float contactDepth; attribute vec3 rest; attribute vec2 portraitCoord; varying vec2 registeredUv; varying vec3 loc;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n portraitWeight=faceInterior; lined=panel;hollowDepth=cavity;contactDepth=shelter; growthMask=hairShade; loc=rest; registeredUv=portraitCoord;',
      )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `float grain=texture2D(roughnessMap,vRoughnessMapUv).g;
      float roughnessFactor=roughness*(.917+.16*grain);
      if(loc.y<5.48) {
        float bend=exp(-sqr((loc.y+3.785)/.41))+exp(-sqr((abs(loc.x)-3.12)/.38)-sqr((loc.y-2.62)/.35));
        float shinSheen=exp(-sqr((abs(loc.x)-1.42)/.38)-sqr((loc.y+5.36)/1.15))*smoothstep(.33,.77,loc.z);
        float collar=exp(-sqr((loc.y-4.39+.1*abs(loc.x))/.25))*smoothstep(.5,.9,loc.z);
        roughnessFactor=clamp(roughnessFactor+.039*bend-.047*shinSheen-.034*collar,.31,.84);
        tailor(diffuseColor.rgb,roughnessFactor,loc);
      }
      else if(onlyTextile>.5) discard;
      else if(loc.z>.72){
        float tZone=exp(-sqr(loc.x/.146)-sqr((loc.y-6.48)/.27));
        float highCheek=exp(-sqr((abs(loc.x)-.38)/.171)-sqr((loc.y-6.39)/.131));
        float lipWet=exp(-pow(abs(loc.x/.204),4.)-sqr((loc.y-5.991)/.065))*smoothstep(1.31,1.39,loc.z);
        roughnessFactor=clamp(roughnessFactor+.041-.084*tZone-.102*lipWet-.043*highCheek,.29,.826);
      }`,
    )
    s.fragmentShader =
      textileGLSL +
      'varying float portraitWeight;varying float hollowDepth;varying float contactDepth; varying float growthMask;uniform float identity,maturity,closure,jawOpen;uniform sampler2D userTile;uniform float hasTile;uniform vec2 finishDetails;uniform sampler2D portraitAtlas; uniform vec2 tile; varying vec2 registeredUv; uniform vec3 grade,browDye; uniform float browLevel; varying vec3 loc; uniform vec4 intens; uniform vec2 paint; uniform vec3 cshadow,clip,cblush,cliner;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  float occlude=exp(-sqr((loc.y-5.58)/.51)-sqr(loc.x/.63))*smoothstep(.005,.73,loc.z);
  float jawShade=exp(-sqr((loc.y-5.57-.51*loc.x*loc.x)/.178)-sqr(loc.x/.604))*smoothstep(.13,.72,loc.z);
  diffuseColor.rgb*=(1.-vec3(.222,.259,.274)*occlude)*(1.-vec3(.18,.212,.23)*jawShade);
  // Layered perfusion, tendon and joint shading in neutral space. This
  // precedes the opaque textile masks so it never paints onto an outfit.
  if(loc.y<5.55 && lined<.1){
    vec3 joint=vec3(abs(loc.x),loc.y,loc.z);
    float knee=exp(-sqr((joint.y+3.79)/.37)-sqr((joint.x-1.29)/.43));
    float knuckle=exp(-sqr((joint.y-.91)/.51)-sqr((joint.x-4.5)/.51));
    float elbow=exp(-sqr((joint.x-3.08)/.31)-sqr((joint.y-2.62)/.37));
    float wrist=exp(-sqr((joint.y-1.42)/.255)-sqr((joint.x-4.16)/.33));
    float foot=exp(-sqr((joint.y+7.73)/.255));
    float warm=knee+.85*knuckle+.63*elbow+.48*wrist+.32*foot;
    // Micro pigmentation in bind space. Suppress sub-pixel detail at a
    // distance, particularly on the legs in full-length views.
    vec2 mis=vec2(joint.x+.37*joint.z,joint.y-.29*joint.z);
    vec3 layers=texture2D(roughnessMap,mis*.18).rgb-.5;
    float skinScale=1.-smoothstep(.019,.08,length(fwidth(mis)));
    float tintField=layers.g*.042+layers.r*.021+skinScale*.036*(texture2D(roughnessMap,mis*.61).r-.5);
    diffuseColor.rgb*=1.+tintField*vec3(.49,.71,.92);
    float clav=exp(-sqr((joint.y-4.42+.11*joint.x-.03*sin(joint.x*4.))/.052)-sqr((joint.x-.85)/.67))*smoothstep(.54,.95,joint.z);
    float calfSoft=exp(-sqr((joint.y+5.43)/1.27)-sqr((joint.x-1.22)/.174))*smoothstep(.6,1.02,joint.z);
    diffuseColor.rgb*=1.+.068*clav+.044*calfSoft;
    float dent=exp(-sqr((joint.y-4.37+.077*joint.x)/.09)-sqr((joint.x-.77)/.56))*smoothstep(.49,.79,loc.z);
    float tendon=exp(-sqr((joint.x-.27-.28*(joint.y-4.41))/.097)-sqr((joint.y-4.99)/.42));
    float innerArm=exp(-sqr((joint.x-1.86)/.27)-sqr((joint.y-3.62)/.65));
    vec2 stO=loc.xy+loc.z*vec2(.57,.42);
    float slow=texture2D(roughnessMap,stO*.042).g-.5;
    float mid=texture2D(roughnessMap,stO*.183).g-.5;
    diffuseColor.rgb*=vec3(1.+.052*warm,1.-.081*warm,1.-.049*warm)*(1.+.046*slow+.038*mid-.105*dent-.136*innerArm+.066*tendon);
    float ridge=exp(-sqr((joint.x-1.34+.059*(joint.y+3.55))/.105)-sqr((joint.y+5.18)/1.14))*smoothstep(.29,.63,joint.z);
    float ankle=exp(-sqr((joint.y+7.31)/.244)-sqr((joint.x-1.56)/.31));
    float extensor=exp(-sqr((joint.x-3.54+.71*(joint.y-2.27))/.187)-sqr((joint.y-2.18)/.52));
    float capillary=ankle+.58*extensor+.42*knee;
    diffuseColor.rgb*=vec3(1.002,.993,.987)*(1.+.051*ridge);
    diffuseColor.rgb*=1.+vec3(.037,-.041,-.031)*capillary;
    float blushField=texture2D(roughnessMap,stO*.097+vec2(.143,.211)*identity).g-.53;
    diffuseColor.rgb*=1.+vec3(.023,.066,.077)*blushField;
  }
  if(loc.y>5.52 && loc.z>0.66){
    vec2 cellCoord=clamp(registeredUv,vec2(15.),vec2(497.));
    vec3 rawTone=texture2D(portraitAtlas,(tile+cellCoord)/vec2(1536.,1024.)).rgb*grade;
    vec3 albedo=rawTone;
    vec3 skinBase=diffuseColor.rgb;
    if(hasTile>.5){
      // Opacity stores the chosen regions and their confidence. The
      // face follows the deformed head UVs. Eyeballs remain live geometry.
      vec4 localSample=texture2D(userTile,cellCoord/512.);
      float inset=smoothstep(5.747,5.969,loc.y)*(1.-smoothstep(6.851,7.029,loc.y))*(1.-smoothstep(.395,.593,abs(loc.x)));
      albedo=mix(albedo,localSample.rgb*grade,localSample.a*inset);
    }
    vec3 fittedPortrait=albedo;
    float fade=smoothstep(.752,1.145,loc.z)*smoothstep(5.652,5.972,loc.y)*(1.-smoothstep(6.771,7.089,loc.y))*(1.-smoothstep(.381,.641,abs(loc.x)));
    fade*=smoothstep(12.,47.,registeredUv.y)*(1.-smoothstep(446.,500.,registeredUv.y));
    fade*=portraitWeight*smoothstep(20.,59.,min(registeredUv.x,512.-registeredUv.x));
    // Compensate for the shading in the original neutral portrait near the
    // orbital bone and jaw, leaving directional illumination to the renderer.
    float lidShade=exp(-pow(abs((abs(loc.x)-.285)/.179),2.)-pow(abs((loc.y-6.69)/.031),2.));
    albedo*=1.-.025*lidShade;
    float lipDetail=exp(-pow(abs(loc.x/.214),4.)-pow(abs((loc.y-6.036)/.066),2.));
    albedo*=1.+.04*lipDetail*cos(211.*loc.x+1.1*sin(66.*loc.y));
    float socket=exp(-pow(abs((abs(loc.x)-.287)/.23),2.)-pow(abs((loc.y-6.624)/.14),2.));
    float peripheral=smoothstep(.3,.57,abs(loc.x));
    albedo=albedo*(1.+.121*socket+.144*peripheral)+vec3(.006,.0035,.002)*socket;
    // Suppress baked studio highlights. The live key and fill supply the
    // moving highlight so it follows the nose and cheeks during rotation.
    albedo=mix(albedo,albedo*.73+diffuseColor.rgb*.27,(1.-smoothstep(.04,.18,abs(loc.y-6.06)))*smoothstep(.222,.35,abs(loc.x)));
    float cheekLight=exp(-sqr((abs(loc.x)-.33)/.175)-sqr((loc.y-6.4)/.121));
    float noseLight=exp(-sqr(loc.x/.08)-sqr((loc.y-6.383)/.175));
    albedo*=1.-.066*cheekLight-.062*noseLight;
    // Diffuse light is already present in portrait colour. Compensate for
    // large-scale shadows before applying dynamic lights and occlusion.
    float nasalWing = exp(-sqr((abs(loc.x)-.104)/.085)-sqr((loc.y-6.261)/.063));
    float mouthArc = exp(-sqr(loc.x/.21)-sqr((loc.y-6.02)/.109));
    float zone=clamp(mouthArc+nasalWing+socket,0.,1.);
    vec3 shoulder=max(albedo,vec3(.003));
    albedo=mix(albedo,pow(shoulder,vec3(.86,.875,.885))*.87,zone*.66);
    albedo=mix(albedo,albedo*vec3(.92,.948,.957)+.037*diffuseColor.rgb,mouthArc);
    
    // Feather the frontal hairline and reduce highlights on the upper temples.
    float nearBrow=smoothstep(6.83,6.933,loc.y)*smoothstep(.29,.505,abs(loc.x));
    // Carry high frequency brow hairs through the feathered edge without
    // creating a bright band where the base map takes over on the forehead.
    float feather=smoothstep(6.70,6.866,loc.y)*(1.-smoothstep(.03,.138,max(.0,.163-albedo.g)));
    float intensity=dot(albedo,vec3(.213,.715,.072));
    float baseIntensity=dot(diffuseColor.rgb,vec3(.213,.715,.072));
    float excess=smoothstep(.91,1.36,intensity/(.006+baseIntensity));
    float fringe=smoothstep(6.704,6.835,loc.y);
    albedo=mix(albedo,diffuseColor.rgb,excess*fringe*.22);
    fade*=1.-.18*feather;
    fade*=1.-nearBrow;
    float browMask=smoothstep(6.709,6.75,loc.y)*(1.-smoothstep(6.86,6.965,loc.y))*(1.-smoothstep(.025,.119,albedo.g));
    albedo=mix(albedo,diffuseColor.rgb,.142*browMask*smoothstep(.288,.50,abs(loc.x)));
    albedo*=1.-.36*browMask*finishDetails.x; albedo*=1.-.108*finishDetails.y*(.5+.5*sin(128.*loc.y+9.*loc.x*loc.x))*smoothstep(6.86,7.,loc.y); albedo=mix(albedo,albedo*.38+browDye*(.46+albedo.r)*.84,browMask*browLevel);
    float pigmentZone=exp(-sqr((loc.y-6.634)/.19))+exp(-sqr((loc.y-6.045)/.12));
    // A filtered detail pass restores local contrast without baking highlights into the skin.
    vec2 texDim=vec2(1536.,1024.);
    vec2 uv=(tile+cellCoord)/texDim;
    vec2 dd=vec2(1.68,0.);
    vec3 low=(texture2D(portraitAtlas,uv+dd/texDim).rgb+texture2D(portraitAtlas,uv-dd/texDim).rgb+
      texture2D(portraitAtlas,uv+dd.yx/texDim).rgb+texture2D(portraitAtlas,uv-dd.yx/texDim).rgb)*grade*.25;
    float high=1.-smoothstep(1.22,4.4,length(fwidth(cellCoord)));
    albedo+=clamp(rawTone-low,vec3(-.074),vec3(.073))*.227*high*(1.-hasTile);
    // Wide and narrow spatial bands preserve freckles and the natural
    // transition from cheek to nasal wing in the close portrait camera.
    float cheekSkin=exp(-sqr((abs(loc.x)-.31)/.227)-sqr((loc.y-6.36)/.224));
    float detailZone=(.39+.53*cheekSkin)*(1.-hasTile);
    vec2 dd2=vec2(3.8,0.)/texDim;
    vec3 toneBlur=(texture2D(portraitAtlas,uv+dd2).rgb+texture2D(portraitAtlas,uv-dd2).rgb+
      texture2D(portraitAtlas,uv+dd2.yx).rgb+texture2D(portraitAtlas,uv-dd2.yx).rgb)*grade*.25;
    vec3 textureContrast=clamp((low-toneBlur)/(vec3(.084)+toneBlur),vec3(-.19),vec3(.23));
    albedo*=1.+.23*detailZone*textureContrast*high;
    albedo=max(albedo,vec3(.001));
    // A closed lid reveals skin beneath the crease rather than stretching
    // the lash line into a fan. The moving lash is a separate mesh.
    float eyeA=abs(loc.x)-.282;
    float blinkBlend=smoothstep(.09,.81,closure)*(1.-smoothstep(.114,.169,abs(eyeA)))*
      smoothstep(6.625,6.672,loc.y)*(1.-smoothstep(6.691,6.744,loc.y));
    float orbitalTone=exp(-sqr(eyeA/.153)-sqr((loc.y-6.545-.31*eyeA*eyeA)/.048));
    albedo=mix(albedo,skinBase*vec3(1.03,.961,.94),.34*orbitalTone);
    albedo=mix(albedo,skinBase*vec3(.81,.688,.68),.927*blinkBlend);
    // Match the low frequency energy of the projected skin to the
    // surrounding face. Keep eyelashes, nostrils and lip colour intact.
    float density=dot(albedo,vec3(.27,.63,.10))/(.003+dot(skinBase,vec3(.27,.63,.10)));
    float cupidArea=(1.-smoothstep(.062,.135,abs(loc.y-6.02)))*(1.-smoothstep(.17,.255,abs(loc.x)));
    float alar=exp(-sqr((abs(loc.x)-.086)/.054)-sqr((loc.y-6.255)/.021));
    float correct=(1.-.87*cupidArea)*(1.-.87*alar)*smoothstep(.045,.44,density);
    float restore=(1.-smoothstep(.47,1.16,density))*.379+.049;
    float templeZone=smoothstep(.26,.587,abs(loc.x));
    // Do not let a baked highlight override the light on the cheekbone.
    float over=smoothstep(1.22,2.19,density);
    restore+=over*(.32+.32*templeZone);
    // Guard brow hair, lid margins, lip and nostril pigment.
    float browBand=exp(-sqr((loc.y-6.792)/.073)-sqr((abs(loc.x)-.288)/.215));
    float lidBand=exp(-sqr((loc.y-6.62)/.049)-sqr((abs(loc.x)-.285)/.143));
    correct*=1.-.71*max(browBand,lidBand);
    float boundary=smoothstep(.12,.82,1.-fade);
    restore+=.178*boundary*(1.-.4*templeZone);
    albedo=mix(albedo,skinBase,correct*restore*(1.-.47*hasTile));
    // Keep the colour around the semicircular eye socket continuous with
    // the cheeks. The eye itself, lashes and brows retain their own values.
    float templeFold=smoothstep(.065,.158,abs(loc.x))*(1.-smoothstep(.386,.538,abs(loc.x)));
    float orbitalSoft=templeFold*exp(-sqr((loc.y-6.66)/.145));
    float darken=mix(.077,.037,hasTile)*smoothstep(.18,.61,density);
    albedo=mix(albedo,skinBase,orbitalSoft*darken);
    float blendDetail=.978+.022*min(1.,pigmentZone);
    diffuseColor.rgb=mix(diffuseColor.rgb,albedo,fade*blendDetail);
    float x=abs(loc.x),y=loc.y;
    float eyeY=y-6.624-.012*(x-.28);
    float ed=(x-.296)/.152;
    float ey=.044*max(0.,1.-ed*ed);
    float st=exp(-pow(abs(ed*.81),4.)-pow(abs((eyeY-ey-.028)/.07),2.));
    vec3 skin=diffuseColor.rgb;
    float wisps=.005*sin(32.*loc.x+identity)+.004*sin(76.*loc.x+1.6*identity);
    float rootsMix=smoothstep(7.089,7.322,y+.68*x*x+wisps);
    skin*=1.-.086*smoothstep(6.926,7.288,y+.684*x*x)-.318*rootsMix;
    // Thicker near the bridge with a softer tail. Warp each set of
    // filaments along the arch, fading below a pixel in longer shots.
    float browT=clamp((x-.087)/.421,0.,1.);
    float browArc=6.758+.059*sin(2.89*browT)-.017*browT*browT;
    browArc+=.005*sin(3.71*identity+sign(loc.x))+.004*sin(11.*browT+identity);
    float browWidth=(.019+.009*sin(browT*4.18+.36))*(1.+.41*finishDetails.x);
    float browS=(y-browArc)/browWidth;
    float brush=sin(93.*browT-6.*browS*(.18+browT)+.74*sin(browT*57.+identity));
    float strands=sin(86.*browT-4.2*browS*(.29+1.46*browT)+.55*sin(browT*131.+.81*identity));
    float tail=smoothstep(.087,.169,x)*(1.-smoothstep(.381,.526,x));
    float filament=1.-smoothstep(.003,.012,fwidth(loc.x));
    float browFall=exp(-sqr(browS*.917))*(.78+filament*(.128*brush+.151*strands));
    float browBody=tail*clamp(browFall*(.081+.25*finishDetails.x),.0,.94)*smoothstep(.875,1.06,loc.z);
    vec3 hairTint=mix(vec3(.018,.009,.006),browDye,browLevel);
    skin=mix(skin,.034*skin+hairTint*.6,browBody*(1.-.78*hasTile));
    float underBrow=exp(-sqr((y-6.723)/.046)-sqr((x-.284)/.161));
    float warmNose=exp(-sqr((y-6.298)/.09)-sqr((x-.099)/.094));
    float cornerLip=exp(-sqr((y-6.021)/.039)-sqr((x-.211)/.029));
    skin*=vec3(1.+.039*warmNose,1.-.028*warmNose,1.-.011*warmNose)*(1.-.023*underBrow-.032*cornerLip);
    float val=clamp(dot(skin,vec3(.6,.95,.42)),.16,1.);
    skin=mix(skin,cshadow*(.4+val),intens.w*st*.43*(1.-.61*hasTile));
    float line=1.-smoothstep(.003,.016,abs(eyeY-ey-.004));
    skin=mix(skin,cliner*(.41+val),line*intens.z*.53*(1.-smoothstep(.85,1.12,abs(ed))));
    float cheek=exp(-pow(abs((x-.36)/.19),2.)-pow(abs((y-6.37)/.115),2.));
    skin=mix(skin,cblush*(.39+val),paint.y*cheek*.29);
    vec2 p=loc.xy*53.;
    vec2 cell=floor(p);
    float noise=fract(sin(dot(cell,vec2(29.2,11.38)))*4657.5);
    float spots=(1.-smoothstep(.02,.19,length(fract(p)-.5)))*step(.70,noise)*intens.x;
    skin*=1.-spots*(cheek+.68*exp(-pow(abs((y-6.42)/.08),2.)))*.83;
    skin*=1.-.84*intens.y*(1.-smoothstep(.008,.016,length(loc.xy-vec2(-.287,6.202))));
    float r=x/.244;
    float center=6.024+.002*r*r;
    float thickness=(y>center?.112-.012*exp(-pow(abs(x/.038),2.)):.106);
    float lips=(1.-smoothstep(.70,1.14,r*r+pow(abs((y-center)/thickness),2.)))*smoothstep(1.22,1.29,loc.z);
    float lipLum=dot(skin,vec3(.54,.34,.12));
    vec3 lacquer=clip*(.085+2.17*lipLum)*smoothstep(.0,.18,skin.r)+skin*.29;
    skin=mix(skin,lacquer,paint.x*lips*.42*(1.-.67*hasTile));
    float tearEdge=6.587+.03*pow(abs((x-.284)/.116),2.);
    skin+=vec3(.029,.018,.013)*exp(-pow(abs((y-tearEdge)/.0047),2.))*(1.-smoothstep(.064,.117,abs(x-.284)));
    // Crease shadows use the same neutral coordinates as the face atlas.
    float smilePath=.17+.36*(6.32-y)+.022*sin(12.*y);
    float smileLine=exp(-sqr((x-smilePath)/.023)-sqr((y-6.15)/.176));
    float orbital=exp(-sqr((y-6.507-.62*sqr(x-.282))/.024)-sqr((x-.299)/.15));
    float temples=exp(-sqr((x-.482)/.081)-sqr((y-6.61)/.061));
    float crease=.145*smileLine+.222*orbital+.19*temples*(.5+.5*cos(163.*y+21.*x));
    float browCrease=.112*exp(-sqr((y-6.99)/.115)-sqr(x/.39))*(.5+.5*cos(102.*y+6.*x*x));
    vec3 warmSkin=skin*vec3(1.017,.993,.991);
    skin=mix(warmSkin,skin,.65+min(.3,maturity));
    skin*=1.-(crease+browCrease+.084*cheek)*maturity;
    skin=mix(skin,vec3(dot(skin,vec3(.2126,.7152,.0722))),.13*maturity);
    float lipEdge=smoothstep(.22,.86,lips);
    // Rest-space colour variation outside the atlas follows the jaw, forehead
    // and neck even when the viewer or the expression changes.
    vec2 grainUv=(loc.xy+vec2(.64,-.35)*loc.z);
    float varCoarse=texture2D(roughnessMap,grainUv*.126).g-.5;
    float varFine=texture2D(roughnessMap,grainUv*1.32).g-.5;
    skin*=1.+(.102*varCoarse+.073*varFine)*(1.-.58*fade);
    skin*=1.-.12*exp(-sqr((y-5.911)/.027)-sqr(x/.131));
    skin+=vec3(.006,.004,.003)*lipEdge*exp(-sqr((y-5.987)/.031))*(.53+.47*sin(x*243.+y*78.));
    float tearTrough=exp(-sqr((x-.261)/.138)-sqr((y-6.522-.61*sqr(x-.305))/.029));
    float crease2=exp(-sqr((x-.274)/.12)-sqr((y-6.739+.62*sqr(x-.291))/.021));
    float fold=exp(-sqr((x-.222-.37*(6.22-y))/.048)-sqr((y-6.155)/.14));
    float peach=cheek+.69*warmNose;
    float warmth=texture2D(roughnessMap,grainUv*.045).r-.52;
    skin*=vec3(1.008+.049*peach,.996-.022*peach,.994-.023*peach);
    float browBone=exp(-sqr((x-.169)/.169)-sqr((y-6.715)/.057));
    skin=mix(skin,skinBase*vec3(.98,.896,.821),.158*browBone);
    skin*=1.+.052*tearTrough-.012*fold-.035*crease2+.037*warmth;
    skin*=1.-.066*exp(-sqr((y-6.023-.004*r*r)/.012)-sqr(x/.146));
    skin+=vec3(.026,.016,.013)*lipEdge*exp(-sqr((y-5.972)/.019))*exp(-sqr((x-.06)/.08));
    // Gentle translucency at the alae and at the edges of the vermilion.
    float nostril=exp(-sqr((y-6.259)/.041)-sqr((x-.121)/.072));
    float blushZone=exp(-sqr((x-.4)/.219)-sqr((y-6.332)/.19));
    float colorVeil=texture2D(roughnessMap,grainUv*.063+identity*.29).g-.5;
    float stipple=texture2D(roughnessMap,grainUv*.404+identity*.47).g-.5;
    float flush=blushZone+.65*warmNose+.47*nostril+.78*colorVeil+.38*stipple;
    skin*=vec3(1.+.027*flush,1.-.032*flush,1.-.024*flush);
    skin*=1.-.084*exp(-sqr((y-6.636-.039*max(0.,1.-ed*ed))/.012)-sqr((x-.29)/.17));
    float heart=exp(-sqr((y-5.985)/.05)-sqr(x/.16));
    skin*=vec3(1.+.102*lipEdge,1.-.029*lipEdge,1.-.038*lipEdge);
    skin+=vec3(.005,.003,.002)*heart*(1.+.49*stipple);
    float cupid=exp(-sqr((y-6.096)/.016)-sqr((x-.067)/.06));
    skin+=vec3(.014,.009,.007)*cupid;
    float lipSeam=exp(-sqr((y-6.024-.005*sin(x*28.))/.008)-sqr(x/.163));
    skin*=1.-.092*lipSeam;
    float furrowEye=exp(-sqr((y-6.574-.42*sqr(x-.281))/.016)-sqr((x-.28)/.147));
    skin+=vec3(.012,.008,.006)*furrowEye;
    float foldLip=exp(-sqr((y-6.021-.003*r*r)/.016)-sqr((x-.185)/.078));
    skin=mix(skin,skin*vec3(.91,.94,.98)+vec3(.005,.004,.002),foldLip);
    float smileCheek=exp(-sqr((x-.286)/.127)-sqr((y-6.187)/.127));
    skin*=1.+.071*smileCheek;
    float outerLip=smoothstep(.166,.221,x)*(1.-smoothstep(.248,.324,x))*(1.-smoothstep(.012,.098,abs(y-6.058)));
    skin=mix(skin,skinBase*vec3(1.06,.985,.982),outerLip*.43);
    float deepLip=exp(-sqr((y-6.023)/.025)-sqr((x-.187)/.075));
    skin=mix(skin,skin*vec3(.82,.81,.84),deepLip);
    diffuseColor.rgb=max(vec3(.0004),skin);
  }
  // Concavity alters the light reaching folds next to the nose, ears, nail
  // beds and joints. The red channel bleeds a little further through skin.
  float softFace=smoothstep(5.64,5.99,loc.y)*smoothstep(.84,1.19,loc.z);
  diffuseColor.rgb*=1.-hollowDepth*vec3(.145,.179,.19)*(1.-.66*softFace);
  float tucked=smoothstep(.026,.78,contactDepth);
  diffuseColor.rgb*=1.-tucked*vec3(.367,.42,.455)*(1.-.79*softFace);
  // Dark, tapered growth near the top of the forehead. The density is
  // gated by distance to the actual fitted hair. It never paints a fixed wig.
  float contour=smoothstep(6.957,7.19,loc.y+.652*loc.x*loc.x)*smoothstep(.81,1.11,loc.z);
  float sweep=loc.x-(loc.y-7.12)*.43*sin(loc.x*4.+.12*identity);
  float rootsDetail=sin(sweep*833.+.92*sin(sweep*57.))*sin(sweep*618.+loc.y*27.);
  float fringeWeight=smoothstep(.357,.858,contactDepth+.031*rootsDetail)*contour;
  diffuseColor.rgb*=1.-.48*fringeWeight;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `float wrapLight=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float facial=smoothstep(5.47,5.96,loc.y);
          float shadowSoft=1.-smoothstep(.17,1.06,outgoingLight.r/(.007+diffuseColor.r));
          float sideLight=pow(wrapLight,3.);
          // Keep the shape of the cheek and nasal highlights in direct light.
          // Only compress the reflected component on exposed skin.
          vec3 gloss=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
          outgoingLight-=gloss*(1.-1./(1.+3.56*gloss))*facial;
          float front=smoothstep(.94,1.24,loc.z)*facial;
          float noseBridge=exp(-sqr((loc.y-6.43)/.18)-sqr(loc.x/.053));
          float lipPearl=exp(-sqr((loc.y-5.981)/.024)-sqr(loc.x/.142));
          float malar=exp(-sqr((loc.y-6.404)/.085)-sqr((abs(loc.x)-.34)/.159));
          vec3 sheenDirection=normalize(normalize(vViewPosition)+vec3(-.35,.46,.81));
          float highlight=pow(max(0.,dot(sheenDirection,normal)),30.);
          outgoingLight+=front*highlight*(.013*malar+.009*noseBridge+.009*lipPearl)*vec3(1.,.92,.88);
          outgoingLight*=1.-.12*smoothstep(.28,.72,outgoingLight.g)*front;
          // Warm indirect light on turning surfaces and a wider cheek highlight.
          // The crease visibility changes with the surface, including expressions.
          float softContour=sqr(1.-abs(dot(normal,normalize(vViewPosition))));
          float socket=exp(-sqr((abs(loc.x)-.287)/.194)-sqr((loc.y-6.582)/.056));
          float fineVeil=exp(-sqr((abs(loc.x)-.38)/.207)-sqr((loc.y-6.35)/.203));
          float jawPlane=exp(-sqr((abs(loc.x)-.353)/.294)-sqr((loc.y-5.976)/.271));
          outgoingLight+=diffuseColor.rgb*front*(vec3(.058,.039,.031)*fineVeil+.054*jawPlane)*(shadowSoft*.53+.67);
          outgoingLight*=1.+.05*front*socket;
          outgoingLight+=vec3(.039,.021,.014)*softContour*(1.-smoothstep(.04,.61,lined))*shadowSoft;
          outgoingLight+=.008*front*pow(max(0.,dot(normal,sheenDirection)),9.)*vec3(1.,.86,.72);
          float exposed=smoothstep(5.19,5.76,loc.y);
          float ear=exp(-sqr((abs(loc.x)-.754)/.129)-sqr((loc.y-6.473)/.273));
          outgoingLight+=diffuseColor.rgb*vec3(.142,.086,.055)*shadowSoft*(.57+.43*facial);
          outgoingLight+=vec3(.057,.016,.005)*ear*wrapLight;
          outgoingLight+=diffuseColor.rgb*vec3(.064,.041,.031)*sideLight*exposed;
          outgoingLight+=.093*diffuseColor.rgb*vec3(1.,.46,.29)*(wrapLight+.32*wrapLight*wrapLight);
          outgoingLight+=.007*vec3(1.,.45,.27)*wrapLight*smoothstep(5.52,6.2,loc.y);
          // Diffusion smooths broad changes of illumination. Preserve the
          // high spatial frequencies in the registered albedo and expression.
          vec3 dermalLight=(outgoingLight-gloss)/(diffuseColor.rgb+.016);
          vec3 scattered=diffuseColor.rgb*(.96+.355*(clamp(dermalLight,.05,2.35)-1.));
          float sourceWeight=mix(smoothstep(.815,1.22,loc.z)*facial,front*portraitWeight,.25)
              *(1.-smoothstep(6.8,7.19,loc.y));
          outgoingLight=mix(outgoingLight,scattered+gloss*.57,.401*sourceWeight);
          float lowerLip=exp(-sqr((loc.y-6.018)/.106)-sqr(loc.x/.216));
          // A restrained wet glint follows the lower lip and the cheek as the camera turns.
          float radiusView=pow(max(0.,dot(sheenDirection,normal)),61.);
          float glint=radiusView*(.021*lipPearl+.009*malar+.008*noseBridge);
          outgoingLight+=vec3(1.,.917,.864)*glint*front;
          float neutral=dot(outgoingLight,vec3(.26,.58,.16));
          outgoingLight=mix(outgoingLight,vec3(neutral),(.019+.028*lowerLip)*front);
          // Keep scattered light at the roots. Compress bright red source
          // texels exposed at the lip corners when a client changes the smile.
          float edgeMouth=exp(-sqr((loc.y-6.024)/.034)-sqr((abs(loc.x)-.18)/.076))*front;
          float excessRed=max(0.,outgoingLight.r-2.45*outgoingLight.g-.037);
          outgoingLight.r-=excessRed*min(1.,edgeMouth*1.9);
          // The inner oral wall has a separate texture island. Keep that
          // unlit interior dark at the oblique angle of a closed mouth.
          float innerWall=smoothstep(5.83,5.94,loc.y)*(1.-smoothstep(6.13,6.32,loc.y))*
            (1.-smoothstep(.249,.327,abs(loc.x)))*smoothstep(.24,.44,loc.z)*(1.-smoothstep(.86,1.19,loc.z));
          outgoingLight=mix(outgoingLight,vec3(.028,.006,.008),innerWall);
          float lipSeam=6.021+.005*smoothstep(.075,.191,abs(loc.x));
          float oral=smoothstep(.04,.43,jawOpen)*(1.-smoothstep(.105,.185,abs(loc.x)))*
            (1.-smoothstep(.004,.016,abs(loc.y-lipSeam)))*smoothstep(.94,1.18,loc.z);
          outgoingLight=mix(outgoingLight,vec3(.031,.006,.008),oral);
          float nearCap=clamp(growthMask*(.91+.08*rootsDetail),0.,1.);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.078,.082,.092)+vec3(.009,.006,.004),nearCap);
          \n#include <opaque_fragment>`,
        )
  }
  return m
}
export function hair(l: Look, tex: T.Texture) {
  const m = new T.MeshPhysicalMaterial({
    map: tex,
    specularIntensity: ['pony', 'bun'].includes(l.hair) ? 0.108 : 0.152,
    envMapIntensity: 0.77,
    side: T.DoubleSide,
    roughness: 0.492,
    alphaTest: l.hair === 'coils' ? 0 : 0.22,
    alphaToCoverage: !['bun', 'pony', 'braids', 'short01', 'short02', 'short04'].includes(l.hair),
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.longLayers = {
      value: l.hair === 'straight' ? 1 : 0,
    }
    s.uniforms.coily = {
      value: l.hair === 'coils' ? 1 : 0,
    }
    s.uniforms.dye = {
      value: new T.Color(l.hairColor).lerp(new T.Color('#9a918c'), 0.29 * clamp((l.shape.age - 51) / 49)),
    }
    s.uniforms.roots = {
      value: l.shape.root * 0.01,
    }
    s.uniforms.highs = {
      value: l.shape.highlights * 0.01,
    }
    s.vertexShader =
      'varying vec3 sourcePoint;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n sourcePoint=position;')
    s.fragmentShader =
      'uniform vec3 dye; uniform float roots,highs,coily,longLayers; varying vec3 sourcePoint;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  float k=sqrt(dot(diffuseColor.rgb,vec3(.29,.55,.16)));
  float u=vMapUv.x+.0023*sin(vMapUv.y*13.+vMapUv.x*14.);
  // Continuous directional grain conceals the edges of the larger guide
  // cards. It softens naturally once a strand falls below a screen pixel.
  float thread=u+.00066*sin(17.*vMapUv.y+94.*u)+.00044*sin(53.*vMapUv.y+63.*u);
  float fibre=sin(thread*1568.+1.6*sin(51.*thread))*(1.-smoothstep(.001,.003,fwidth(thread)));
  float grain=fract(sin(floor(u*707.)*24.881)*4321.);
  float streak=.5+.5*sin(u*119.+vMapUv.y*4.);
  float clarity=1.-smoothstep(.0003,.0023,fwidth(u));
  float line=.91+.117*fibre+clarity*(.186*cos(4053.*u)+.3*(grain-.39))+.149*sin(512.*u+sin(17.*vMapUv.y));
  line+=.075*cos(u*2860.+2.47*sin(vMapUv.y*16.))*clarity;
  float bundle=pow(.5+.5*cos(156.*u+.45*sin(14.*vMapUv.y)),3.);
  k*=.95+.1*cos(911.3*vMapUv.x+sin(36.*vMapUv.y));
  diffuseColor.rgb=dye*line*(.27+1.83*k+streak*highs*1.76)*(1.-roots*smoothstep(6.4,7.64,sourcePoint.y)*.85)+vec3(.046,.029,.022)*highs*(.19*streak+.91*bundle)*k;
  diffuseColor.rgb+=vec3(.0042,.0034,.0029)*(.55+.45*streak);
  if(coily>.5){diffuseColor.rgb*=.38;diffuseColor.a=1.;}`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 hx=dFdx(vViewPosition), hy=dFdy(vViewPosition);
      vec3 tangentHair=hx*dFdy(vMapUv.x)-hy*dFdx(vMapUv.x);
      vec3 flow=tangentHair/max(1.e-10,length(tangentHair));
      vec3 halfHair=normalize(normalize(vViewPosition)+vec3(-.52,.69,.49));
      float incidence=abs(dot(halfHair,flow));
      float ribbonGlint=exp(-18.*pow(abs(incidence-.144+.035*fibre),2.));
      float exposureHair=clamp(.11+.89*abs(dot(normal,halfHair)),.12,1.);
      float second=exp(-53.*pow(abs(incidence-.32),2.));
      float flowGrain=.52+.28*bundle+.22*streak;
      outgoingLight+=vec3(.024,.021,.019)*ribbonGlint*exposureHair*(.32+.61*line+.26*bundle);
      outgoingLight+=vec3(.026,.017,.011)*second*flowGrain*exposureHair;
      // Feather the turn from temple to nape in the bind frame. Both
      // sides of a folded sheet receive the same soft fill at the ear.
      float temple=longLayers*smoothstep(.42,.71,abs(sourcePoint.x))*
        smoothstep(4.45,5.68,sourcePoint.y)*(1.-smoothstep(6.61,7.33,sourcePoint.y));
      float arc=.69+.31*smoothstep(-1.14,.61,sourcePoint.z);
      vec3 bounce=(dye*(.79+.52*line)+vec3(.014,.012,.011))*(.73+.35*flowGrain)*arc;
      // Both sides use the same anisotropic response. Broad angular
      // changes should not produce a hard dark stripe on an individual card.
      vec3 scatteredHair=(dye*1.04+vec3(.006,.005,.004))*(.68+.37*line)*(.94+.14*streak);
      outgoingLight=mix(outgoingLight,scatteredHair,gl_FrontFacing?.29:.41);
      outgoingLight=mix(outgoingLight,bounce,temple*.56);
      outgoingLight+=vec3(.006,.005,.004)*ribbonGlint*(.8+.43*fibre+.21*streak);
      outgoingLight+=vec3(.004,.003,.003)*pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
      #include <opaque_fragment>`,
        )
  }
  return m
}
