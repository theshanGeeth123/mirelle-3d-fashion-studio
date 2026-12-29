import * as T from 'three'
import { patterns, borders, type Surface } from './catalog'

// Project repeatable motifs in bind space. Derivative-filtering keeps fine
// stripes and fine checks stable as a camera moves away from the subject.
export function weave(m: T.MeshPhysicalMaterial, s: Surface, edge = false, stitched = false, fitted = false) {
  const index = patterns.indexOf(s.pattern)

  m.customProgramCacheKey = () => 'maison-weave-v16-' + edge + '-' + stitched + '-' + fitted
  const layers = (m.userData.weave = {
    nap: {
      value:
        s.fabric === 'Velvet'
          ? 0.83
          : s.fabric === 'Satin'
            ? 0.64
            : s.fabric === 'Wool'
              ? 0.42
              : s.fabric === 'Crepe'
                ? 0.24
                : 0.15,
    },
    borderID: { value: borders.indexOf(s.border) },
    weaveID: { value: index },
    repeatSize: { value: 1.37 * 2 ** (s.scale / 100) },
    yarnA: { value: new T.Color(s.trim) },
    yarnB: { value: new T.Color(s.accent) },
  })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, layers)
    shader.vertexShader =
      (fitted ? 'attribute vec3 cutPosition;' : '') +
      'varying vec3 weaveCoords;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nweaveCoords=' + (fitted ? 'cutPosition' : 'position') + ';',
      )
    shader.fragmentShader =
      `varying vec3 weaveCoords;
   uniform float weaveID,repeatSize,nap;
   uniform vec3 yarnA,yarnB;
   float pin(float d,float r,float a){return 1.-smoothstep(max(0.,r-a),r+a,d);}
   ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   // Subtle filtered warp and weft in the fitted panel's bind space.
   vec2 grain=vec2(weaveCoords.x+.633*weaveCoords.z,weaveCoords.y+.127*weaveCoords.z);
   float freq=max(length(fwidth(grain)),.0001);
   float clothWeft=sin(173.*grain.x+.86*sin(grain.y*35.))*sin(163.*grain.y);
   float broad=sin(56.*grain.y+sin(3.*grain.x))*cos(40.*grain.x+4.*grain.y);
   diffuseColor.rgb*=1.+.053*clothWeft*(1.-smoothstep(.015,.057,freq))+.019*broad*(1.-smoothstep(.034,.116,freq));
   float lenY=grain.y;
   float foldA=sin(grain.x*24.6+1.56*sin(2.6*lenY+grain.x)+.56*lenY);
   float foldB=cos(grain.x*31.9+.98*cos(3.1*lenY-.73*grain.x)+1.44*lenY);
   float foldW=.6*foldA+.4*foldB;
   float corners=1.-smoothstep(.045,.129,freq);
   float yarn=float(.5+.5*sin(199.*lenY+1.5*sin(26.8*grain.x)));
   float smallWeave=1.-smoothstep(.007,.034,freq);
   diffuseColor.rgb*=1.+(.025+.024*nap)*foldW*corners+.024*(yarn-.5)*smallWeave;
   // Preserve the texture range in ivory fabrics exposed to the key light.
   float cotton=smoothstep(.55,.91,dot(diffuseColor.rgb,vec3(.22,.68,.10)));
   diffuseColor.rgb*=1.-.088*cotton;
   vec2 uvw=vec2(weaveCoords.x+.41*weaveCoords.z,weaveCoords.y)*repeatSize;
   vec2 cell=abs(fract(uvw)-.5);
   float aa=clamp(.45*length(fwidth(uvw)),.002,.15);
   float grid=min(cell.x,cell.y);
   float narrow=pin(grid,.022,aa);
   float pickA=0.,pickB=0.;
   if(weaveID<.5){}else if(weaveID<1.5){
     float crossX=pin(cell.x,.175,aa),crossY=pin(cell.y,.175,aa);
     pickB=.24*(crossX+crossY)+.44*pin(abs(grid-.22),.027,aa);
     pickA=.76*narrow+.53*pin(abs(max(cell.x,cell.y)-.426),.017,aa);
   }else if(weaveID<2.5){
     pickA=.67*pin(abs(fract(uvw.x*2.)-.5),.037,aa);
   }else if(weaveID<3.5){
     pickA=narrow*.72; pickB=.35*pin(abs(grid-.077),.018,aa);
   }else if(weaveID<4.5){
     vec2 p=fract(uvw*1.62);float a=step(.5,p.x),b=step(.5,p.y);
     pickA=.88*(abs(a-b)>.5?step(.5,fract((p.x+p.y)*2.)):a);
   }else if(weaveID<5.5){
     pickA=.91*pin(length(cell),.105,aa);
     pickB=.51*pin(length(.5-cell),.059,aa);
   }else if(weaveID<6.5){
     vec2 uv=uvw*8.;
     uv.x+=.5*mod(floor(uv.y),2.);
     vec2 q=fract(uv)-.5;
     float flicker=fract(sin(dot(floor(uv),vec2(93.12,35.458)))*1589.5);
     float factor=1.-smoothstep(.45,2.,length(fwidth(uv)));
     float disc=pin(length(q),.337,aa*2.);
     float k=pow(max(0.,cos(flicker*6.2832+normalize(vViewPosition).x*6.+uvw.y*.31)),22.);
     float flash=mix(.034,disc*k,factor);
     diffuseColor.rgb*=.77+.38*disc;
     diffuseColor.rgb+=yarnB*(.006+.55*flash);
   }else if(weaveID<7.5){
     vec2 v=uvw*1.38;
     v.x+=.5*mod(floor(v.y),2.);
     vec2 q=fract(v)-.5;
     float a=atan(q.y,q.x+.00001),r=length(q);
     float petal=.18+.124*cos(6.*a);
     pickA=.83*pin(abs(r-petal),.031,aa)+.14*pin(abs(r-.39),.014,aa);
     pickB=.81*pin(r,.059,aa)+.14*pin(abs(r-.352),.018,aa);
   }else if(weaveID<8.5){
     float angle=uvw.x*14.+sin(uvw.y*.52+.18*uvw.x);
     float aaX=1.-smoothstep(1.7,4.,fwidth(angle));
     diffuseColor.rgb*=1.+aaX*.146*sin(angle);
     pickA=.14*aaX*pow(abs(cos(angle*.5)),32.);
   }
   if(weaveID>8.5 && weaveID<9.5){
     vec2 v=abs(fract(vec2(uvw.x+.61*uvw.y,uvw.x-.61*uvw.y))-.5);
     pickA=.66*pin(min(v.x,v.y),.025,aa);
     pickB=.93*pin(length(v),.076,aa);
   }
   if(weaveID>9.5 && weaveID<10.5){
     vec2 v=uvw*1.19;v.x+=.5*mod(floor(v.y),2.);
     vec2 q=fract(v)-.5; float a=atan(q.y,q.x+.00001)+floor(v.y)*.79;
     float r=length(q);float motif=.18+.155*cos(a*5.);
     pickA=.86*pin(abs(r-motif),.032,aa)+.12*pin(r,motif,aa);
     pickB=.83*pin(r,.077,aa)+.47*pin(abs(r-.41),.012,aa);
   }
   if(weaveID>10.5 && weaveID<11.5){
     vec2 v=uvw*3.1; v.x+=.5*mod(floor(v.y),2.);
     vec2 q=fract(v)-.5;
     float speck=fract(sin(dot(floor(v),vec2(32.63,81.47)))*4731.);
     float bright=pow(max(0.,cos(dot(normalize(vViewPosition),vec3(5.,3.,4.))+speck*6.28)),9.);
     float star=.032/(.020+abs(q.x*q.y)*20.);
     float fade=1.-smoothstep(.51,1.31,length(fwidth(v)));
     pickA=.74*pin(length(q),.086,aa*2.)*fade;
     diffuseColor.rgb+=yarnB*fade*step(.57,speck)*bright*star*max(.0,1.-length(q)*2.1);
   }
   if(weaveID>11.5){
     vec2 q=fract(vec2(uvw.x,uvw.y*2.7+abs(fract(uvw.x)-.5)*1.5));
     pickA=.54*pin(abs(q.y-.5),.093,aa*2.);pickB=.43*pin(abs(q.y-.278),.031,aa*2.);
   }
   diffuseColor.rgb=mix(mix(diffuseColor.rgb,yarnB,pickB),yarnA,pickA);
   `,
      )
    // Directional fibre reflection. The projected warp is attached to the
    // skinned surface and turns with the body. Gradients fade before aliasing.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 tangentAcross=dFdx(vViewPosition)*dFdy(grain.y)-dFdy(vViewPosition)*dFdx(grain.y);
      tangentAcross/=max(length(tangentAcross),1.e-9);
      vec3 clothEye=normalize(vViewPosition);
      vec3 lightBar=normalize(clothEye+vec3(-.46,.69,.59));
      float drapeLine=abs(dot(tangentAcross,lightBar));
      float napHighlight=exp(-drapeLine*drapeLine*13.)*pow(max(0.,dot(normal,lightBar)),4.);
      float fibreRim=pow(1.-clamp(dot(normal,clothEye),0.,1.),3.);
      float mutedThread=1.+.21*clothWeft*(1.-smoothstep(.012,.034,freq));
      outgoingLight+=(vec3(.027,.023,.021)+.14*diffuseColor.rgb)*nap*(napHighlight+.86*fibreRim)*mutedThread;
      float raking=pow(1.-abs(dot(tangentAcross,lightBar)),2.);
      outgoingLight+=nap*(.008+.066*diffuseColor.rgb)*raking*napHighlight*
        (.68+.25*foldW+.07*yarn*smallWeave);
      float whitePoint=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
      float over=max(whitePoint-.65,0.);
      outgoingLight*=mix(1.,(.65+over/(1.+1.72*over))/max(.65,whitePoint),cotton*.91);
      #include <opaque_fragment>`,
    )
    if (stitched) {
      shader.vertexShader =
        'attribute float bindingDistance;varying float nearEdge;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nnearEdge=bindingDistance;',
        )
      shader.fragmentShader =
        'varying float nearEdge;\n' +
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      float diff=clamp(fwidth(nearEdge)*.47,.003,.056);
      float roll=pin(abs(nearEdge-.016),.014,diff);
      float well=pin(abs(nearEdge-.046),.009,diff);
      float thread=pin(abs(nearEdge-.062),.004,diff);
      float jump=dot(weaveCoords,vec3(107.,136.,98.));
      float lengthFade=1.-smoothstep(1.36,4.3,fwidth(jump));
      float stay=.67+.33*sin(jump)*lengthFade;
      float visible=smoothstep(3.,3.17,weaveCoords.y)*(1.-smoothstep(.026,.081,diff));
      float join=abs(abs(weaveCoords.x)-.706-.069*(weaveCoords.y-2.12));
      float dart=pin(join,.009,clamp(.49*fwidth(join),.004,.046))*smoothstep(.82,1.38,weaveCoords.y)*(1.-smoothstep(2.49,3.31,weaveCoords.y))*smoothstep(.5,1.16,weaveCoords.z);
      diffuseColor.rgb*=(1.+visible*(.122*roll-.29*well+.25*thread*stay)-.118*dart);
      diffuseColor.rgb+=visible*vec3(.006,.005,.004)*thread*stay;
      roughnessFactor*=1.-.096*roll*visible;
      `,
        )
    }
    if (edge) {
      shader.vertexShader =
        'attribute float selvedge; varying float seamHeight;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nseamHeight=selvedge;',
        )
      shader.fragmentShader =
        'varying float seamHeight; uniform float borderID;\n' +
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        float t=seamHeight;
        float dx=clamp(fwidth(t)*.58,.003,.072);
        float chord=atan(weaveCoords.x,weaveCoords.z-.29)*16.;
        float piping=pin(abs(t-.045),.039,dx);
        float st=pin(abs(t-.155),.016,dx);
        float gleam=.54+.46*pow(.5+.5*cos(chord+3.*normalize(vViewPosition).x),4.);
        vec3 edgeTone=yarnA;
        if(borderID>1.5)piping=max(piping,st);
        if(borderID>2.5&&borderID<3.5){piping=max(piping,pin(abs(t-.102),.075,dx));edgeTone*=gleam*1.72;}
        if(borderID>3.5&&borderID<4.5)piping=pin(abs(t-.085-.058*cos(chord*1.5)),.038,dx);
        if(borderID>4.5){
          vec2 dotCoord=vec2(.123*sin(chord),t-.119);
          piping=max(piping,pin(length(dotCoord),.056,dx));
          edgeTone=mix(yarnA,vec3(1.),.52*exp(-1200.*dot(dotCoord,dotCoord)));
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,edgeTone,piping);
        roughnessFactor=mix(roughnessFactor,.32,piping*.93);
      `,
        )
    }
  }
}
