import * as T from 'three'
import type { Look } from './catalog'

// Linear RGB absorption in the iris. Keep the UV texture for its fine
// stromal fibres. The moving gaze is applied to that same UV by Character.
const colours: Record<string, number[]> = {
  brown: [0.052, 0.02, 0.009],
  brownlight: [0.09, 0.041, 0.016],
  green: [0.091, 0.127, 0.061],
  grey: [0.114, 0.134, 0.154],
  blue: [0.058, 0.118, 0.192],
}
export function eyeSurface(l: Look, map: T.Texture) {
  const eye = new T.MeshStandardMaterial({
    map,
    side: T.DoubleSide,
    roughness: 0.63,
    metalness: 0,
    vertexColors: true,
  })
  eye.userData.cornea = true
  eye.onBeforeCompile = (s) => {
    s.uniforms.irisColour = {
      value: new T.Vector3().fromArray(colours[l.eye] || colours.brown),
    }
    s.uniforms.studioSoftEye = {
      value: 0,
    }
    s.uniforms.irisSeed = {
      value: l.id * 1.172,
    }
    // Work in the eye's local frame instead of reflecting the concave
    // mesh normals. The virtual corneal dome stays attached during a turn.
    s.vertexShader =
      'varying vec3 opticalAxis;\n' +
      s.vertexShader.replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
      vec3 forwardAxis=vec3(0.,0.,1.);
      #ifdef USE_SKINNING
        forwardAxis=(skinMatrix*vec4(forwardAxis,0.)).xyz;
      #endif
      opticalAxis=normalize(normalMatrix*forwardAxis);`,
      )
    s.fragmentShader =
      'uniform float studioSoftEye;uniform vec3 irisColour;uniform float irisSeed;varying vec3 opticalAxis;\n' +
      s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      bool screenLeft=vMapUv.x>.52;
      vec2 eyeCoord=vMapUv-(screenLeft?vec2(.708,.325):vec2(.291,.726));
      vec2 lens=vec2(eyeCoord.x+(screenLeft?-.132:.132)*eyeCoord.y,eyeCoord.y);
      lens.y+=studioSoftEye*.004;
      float radius=length(lens);
      float spread=clamp(fwidth(radius),.002,.028);
      float h=atan(lens.y,lens.x+.000001);
      float stria=sin(36.*h+1.62*cos(h*19.+irisSeed)+radius*32.)*.48+
        cos(78.*h-1.4*sin(35.*h)+radius*47.)*.34+sin(123.*h-radius*98.)*.18;
      float irisV=1.-smoothstep(.002,.009,spread);
      float collarette=smoothstep(.04,.054,radius)*(1.-smoothstep(.056,.085,radius+.006*stria*irisV));
      float pupil=smoothstep(.054-spread,.059+spread,radius);
      float boundary=.128+.003*sin(irisSeed)-.004*studioSoftEye;
      float band=smoothstep(boundary-.024,boundary+.004,radius);
      float lid=smoothstep(-.088,.037,lens.y-.22*abs(lens.x));
      float tint=clamp(diffuseColor.r,.0,.5);
      vec3 pigment=irisColour*(.62+.32*tint+.31*irisV*stria+.102*sin(18.*h+radius*81.));
      pigment+=collarette*vec3(.018,.008,.001);
      pigment=mix(pigment,vec3(.006,.0035,.003),band*.93);
      pigment=mix(vec3(.0025,.0017,.002),pigment,pupil)*(.42+.81*lid);
      float outer=smoothstep(.112,.215,radius);
      float redden=smoothstep(.138,.23,abs(lens.x));
      vec3 white=mix(vec3(.416,.389,.363)*(1.-.067*studioSoftEye),vec3(.277,.188,.161),redden);
      white*=(.51+lid*.57)*(1.-.31*outer)*(.93+.092*diffuseColor.r);
      float irisEdge=smoothstep(boundary-.003-spread,boundary+.007+spread,radius);
      diffuseColor.rgb=mix(pigment,white,irisEdge);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 viewToEye=normalize(vViewPosition);
      float sky=clamp(dot(normalize(opticalAxis),viewToEye),0.,1.);
      float irisPower=clamp(.29+.65*reflectedLight.indirectDiffuse.g/(.012+diffuseColor.g)+.53*sky,.37,1.);
      vec3 irisLit=diffuseColor.rgb*irisPower*vec3(1.11,1.058,1.019);
      vec3 scleraLit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
      outgoingLight=mix(irisLit,mix(irisLit,scleraLit,.51),irisEdge);
      vec2 d=lens+vec2(1.,-1.)*(opticalAxis.xy-.59*viewToEye.xy)*.084;
      // A broad window, a bright pane and a faint fill. Integrate the
      // highlights over at least a pixel in full-length views.
      vec2 source=d-vec2(-.033,-.027);
      float fw=clamp(.45*(length(dFdx(d))+length(dFdy(d))),.002,.042);
      float pane=length(max(abs(source)-vec2(.0065,.007),vec2(0.)));
      float key=(1.-smoothstep(.002,.006+fw,pane))*min(1.,.012/fw);
      float bar=1.-.68*(1.-smoothstep(.001,.002+fw*.44,abs(source.x+.002)));
      float small=1.-smoothstep(.002,.007+fw,length(source-vec2(.023,.002)));
      float fill=1.-smoothstep(.001,.006+fw,length((d-vec2(.058,-.023))*vec2(1.18,.56)));
      float vault=exp(-dot(source*vec2(14.,27.),source*vec2(14.,27.)));
      float reflection=(.86*key*bar+.24*small+.074*fill)*smoothstep(.02,.65,sky);
      float lower=exp(-pow(abs((d.y-.055)/.013),2.)-pow(abs(d.x/.072),2.));
      outgoingLight+=vec3(.89,.888,.955)*(reflection+.019*vault+.008*lower+.00055)*(.4+.6*irisPower);
      float lowerRim=exp(-pow(abs((radius-.104)/.012),2.))*smoothstep(.011,.094,d.y);
      outgoingLight+=vec3(.018,.009,.004)*lowerRim*sky;
      float lacrimal=exp(-pow(abs((lens.y-.059)/.011),2.)-pow(abs((abs(lens.x)-.125)/.075),2.));
      outgoingLight+=vec3(.067,.053,.045)*lacrimal*sky;
      float window = exp(-pow(abs((d.y+.038)/.022),2.)-pow(abs((d.x+.011)/.066),4.));
      outgoingLight+=vec3(.012,.012,.014)*window*sky;
      // Amber scattering on the lower iris and partial upper-lid occlusion.
      float ring=pupil*(1.-irisEdge)*(1.-.7*band);
      outgoingLight+=irisColour*ring*(.22+.15*stria)*smoothstep(-.03,.084,lens.y);
      float lidContact=1.-smoothstep(-.087,.007,lens.y-.12*abs(lens.x));
      // Shade the upper cornea under the moving lid. Keep a thin, moist lower rim.
      float canopy=1.-smoothstep(-.093,.006,lens.y-.21*abs(lens.x));
      outgoingLight*=1.-.39*canopy*(.64+.36*irisEdge);
      float bead=exp(-pow(abs((lens.y-.076+.29*lens.x*lens.x)/(.003+fw*.49)),2.));
      outgoingLight+=vec3(.046,.033,.026)*bead*(.32+.68*irisEdge)*sky;
      outgoingLight+=pigment*irisV*stria*.082*ring;
      outgoingLight+=vec3(.022,.009,.005)*redden*irisEdge*(1.-lidContact);
      outgoingLight+=studioSoftEye*(vec3(.022,.02,.019)*irisEdge+vec3(.003,.002,.002)+.043*reflection);
      #include <opaque_fragment>`,
      )
  }
  return eye
}
