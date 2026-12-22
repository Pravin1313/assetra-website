/* The Ahmedabad hall. Bounce light is path-traced once (src/hall), the low sun is projected live through the jali. */
import * as THREE from '../vendor/three/three.module.min.js';
import { NOISE, shot, smooth, clamp, rand, thread } from './common.js';

const SUN = new THREE.Vector3(.22, -.50, 1).normalize();   // the way the light travels: in through the jali, toward the camera
export const LIGHT = /* glsl */`
uniform sampler2D uJali;uniform float uTime;
const vec3 S=vec3(${SUN.x.toFixed(5)},${SUN.y.toFixed(5)},${SUN.z.toFixed(5)});
const vec3 SUNC=vec3(1.,.80,.55)*4.456;                    // strength / pi, as in the bake
vec2 juv(vec2 p){return vec2(p.x/5.2+.5,(p.y-.35)/5.586);}
float hole(vec2 p,float blur){vec2 u=juv(p);vec2 e=smoothstep(vec2(-.002)-blur*.1,vec2(.002)+blur*.1,u)*smoothstep(vec2(1.002)+blur*.1,vec2(.998)-blur*.1,u);
  return textureLod(uJali,clamp(u,.004,.996),max(log2(blur*1024./5.2),0.)).r*e.x*e.y;}
float sunAt(vec3 p){float t=(p.z+18.1)/S.z;return hole(p.xy-S.xy*t,.004+t*.011);}
vec3 skyOut(vec3 d){return mix(vec3(5.2,3.9,2.5),vec3(2.9,3.4,4.0),smoothstep(-.05,.5,d.y))+vec3(9.,6.,3.)*pow(max(dot(d,-S),0.),14.);}
/* what a polished surface at p sees along r: the lit window, unless the table is in the way */
vec3 windowIn(vec3 p,vec3 r,float rough){if(r.z>-.02)return vec3(0.);float t=(p.z+18.)/-r.z;vec3 q=p+r*t;
  if(p.y<.6&&r.y>0.){float k=(.74-p.y)/r.y;vec3 h=p+r*k;if(abs(h.x)<.86&&h.z<-4.4&&h.z>-13.9)return vec3(0.);}
  return skyOut(r)*hole(q.xy,.006+t*rough);}
`;

const VS = `attribute vec2 uv1;varying vec3 vW,vN;varying vec2 vU,vL;void main(){vW=position;vN=normal;vU=uv;vL=uv1;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const FS = NOISE + LIGHT + /* glsl */`
uniform sampler2D uLight,uSunMask,uTex;uniform float uWork;varying vec3 vW,vN;varying vec2 vU,vL;
void main(){
  vec3 V=normalize(vW-cameraPosition),n=normalize(vN);if(dot(n,V)>0.)n=-n;
  vec3 l=texture2D(uLight,vL).rgb;l=l*l*3.;float m=texture2D(uSunMask,vL).r;
  float sv=m>.004?sunAt(vW+S*-.01):0.;vec3 E=l+SUNC*SUNK*m*sv;
  float rough=.05,f0=.0;
  #if MAT<3
    vec3 a=texture2D(uTex,vU).rgb;a*=a;float g=dot(a,vec3(.33));
  #endif
  #if MAT==0
    a*=vec3(1.05,1.,.95);
  #elif MAT==1
    f0=.045;rough=.010+.018*smoothstep(.45,.15,g);a*=vec3(.86,.77,.68);
  #elif MAT==2
    a*=vec3(.80,.66,.56);f0=.035;rough=.03+.03*smoothstep(.35,.1,g);
  #elif MAT==3
    vec3 a=vec3(.045,.047,.052);f0=.05;rough=.05;
  #elif MAT==4
    vec3 a=vec3(.30,.19,.07);f0=.55;rough=.045;
  #elif MAT==5
    vec3 a=vec3(.80,.785,.74)*(.93+.07*step(.5,fract(vW.y*310.)));
  #elif MAT==6
    vec3 a=vec3(.42,.16,.05);f0=.06;rough=.02;
  #else
    vec3 a=vec3(.012);f0=.04;rough=.02;
  #endif
  vec3 c=a*E;
  if(f0>0.){vec3 r=reflect(V,n);float fr=f0+(1.-f0)*pow(1.-max(dot(-V,n),0.),5.);
    #if MAT==4
      vec3 t=vec3(1.,.70,.34);c+=t*(windowIn(vW,r,rough)*.42+l*(.42+.3*r.y)+.03);
    #else
      c+=windowIn(vW,r,rough)*min(fr,.42)*(.35+.65*clamp(dot(l,vec3(1.)),0.,1.));
    #endif
  }
  #if MAT==7
    /* a ledger at work on each screen: rows arriving, amounts tying out */
    vec2 u=vU;float seat=floor(vW.z*.9)+step(0.,vW.x)*9.;u.x=fract(u.x);vec2 q=vec2((vW.z*sign(vW.x))*24.,vW.y*62.-uWork*18.-uTime*.5);float id=floor(q.y);
    float row=step(.28,fract(q.y))*step(fract(q.y),.72);float w=.35+.6*hash(vec2(id,seat));float cx=fract(q.x*.125);
    float ink=row*(step(.06,cx)*step(cx,.06+.38*w)+step(.66,cx)*step(cx,.88));float tick=row*step(.91,cx)*step(cx,.95);
    c+=vec3(.62,.70,.82)*(.55-.42*ink)+vec3(.9,.52,.12)*tick*1.6;
  #endif
  gl_FragColor=vec4(c,1.);}`;

/* The jali itself: one quad whose shader walks through 22 cm of pierced stone. */
const JALI_F = NOISE + LIGHT + /* glsl */`
uniform sampler2D uDepth;varying vec3 vW;
float sd(vec2 p){return (textureLod(uDepth,juv(p),0.).r-.5)*.16;}
void main(){vec3 d=normalize(vW-cameraPosition);const float T=.22;vec3 p=vW;float iz=1./max(-d.z,.02),k=length(d.xy)*iz;float z=max(0.,-18.-cameraPosition.z);
  if(cameraPosition.z<-18.)p=cameraPosition;
  float s=z,h=0.;bool hit=false;vec2 o=p.xy-d.xy*iz*z;
  for(int i=0;i<18;i++){h=sd(o+d.xy*iz*s);if(h<.0015){hit=true;break;}s+=max(h/max(k,.03),.004);if(s>T)break;}
  vec3 c;if(!hit)c=skyOut(d);
  else{vec2 q=o+d.xy*iz*s;float e=.006;vec2 g=vec2(sd(q+vec2(e,0))-sd(q-vec2(e,0)),sd(q+vec2(0,e))-sd(q-vec2(0,e)));g/=max(length(g),1e-4);
    float n=.8+.4*fbm(q*9.);vec3 stone=vec3(.50,.34,.20)*n;
    if(s<=z+.0005){float round_=smoothstep(.0,-.02,sd(q));c=stone*(vec3(.36,.27,.19)*(.72+.28*round_)+vec3(.9,.6,.3)*(1.-round_)*.35);}
    else{float dep=s/T;float ndl=max(dot(vec3(g,0.),-S),0.);c=stone*(vec3(5.2,3.9,2.6)*(.10+.75*dep*dep)+SUNC*2.4*ndl*smoothstep(.15,.7,dep));}}
  gl_FragColor=vec4(c,1.);}`;

function drawSheet(marks) {
  const w = 1024, h = 1448, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), F = '"Anek Latin",Arial,sans-serif';
  const T = (s, X, Y, z, wt = 400, al = 'left', col = '#1c2433') => { x.font = `${wt} ${z}px ${F}`; x.textAlign = al; x.fillStyle = col; x.fillText(s, X, Y); };
  if (!marks) {
    x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, w, h);
    T('Bank reconciliation', 84, 150, 62, 700); T('Harbor Dental PLLC · Chase ••4471 · August 2026', 84, 200, 29, 400, 'left', '#4a5568');
    T('Sample workpaper', 940, 150, 24, 500, 'right', '#8a93a3');
    x.fillStyle = '#1c2433'; x.fillRect(84, 236, 856, 3);
    [['Balance per bank statement', '84,216.40', 1], ['Deposits in transit', '6,120.00'], ['Outstanding checks (3)', '(4,665.75)'], ['Adjusted bank balance', '85,670.65', 2],
      ['Balance per books', '85,742.65', 1], ['Bank service charge', '(72.00)'], ['Adjusted book balance', '85,670.65', 2]].forEach(([a, b, k], i) => {
      const y = 312 + i * 88; if (k === 2) { x.fillStyle = '#f3ead6'; x.fillRect(84, y - 52, 856, 76); }
      T(a, 104, y, 35, k ? 600 : 400); T(b, 850, y, 37, k ? 600 : 400, 'right'); x.fillStyle = '#d8dbe1'; x.fillRect(84, y + 28, 856, 1.5);
    });
    T('Variance', 104, 962, 48, 700); T('$0.00', 850, 962, 56, 700, 'right');
    x.fillStyle = '#1c2433'; x.fillRect(84, 996, 856, 3);
    T('Prepared', 84, 1080, 26, 500, 'left', '#6b7585'); T('Senior review', 520, 1080, 26, 500, 'left', '#6b7585');
    x.fillStyle = '#9aa3b2'; x.fillRect(84, 1310, 350, 2); x.fillRect(520, 1310, 420, 2);
    T('312 transactions matched', 84, 1375, 26, 400, 'left', '#6b7585');
  } else {
    const col = '#b96a00'; x.strokeStyle = col; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round';
    const tick = (X, Y, s = 1) => { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 11 * s, Y + 13 * s); x.lineTo(X + 34 * s, Y - 20 * s); x.stroke(); };
    for (let i = 0; i < 7; i++) tick(886, 302 + i * 88); tick(886, 946, 1.15);
    x.strokeStyle = '#23407a'; x.lineWidth = 5; x.beginPath(); x.moveTo(100, 1280); // a preparer's initials
    x.bezierCurveTo(130, 1160, 160, 1150, 150, 1230); x.bezierCurveTo(140, 1300, 190, 1240, 205, 1200); x.bezierCurveTo(215, 1300, 240, 1260, 262, 1215); x.bezierCurveTo(280, 1290, 310, 1250, 380, 1232); x.stroke();
    x.save(); x.translate(735, 1215); x.rotate(-.09); x.strokeStyle = x.fillStyle = col; x.lineWidth = 8;
    x.beginPath(); x.arc(0, 0, 122, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 104, 0, 7); x.stroke();
    T('SENIOR', 0, -14, 47, 700, 'center', col); T('REVIEWED', 0, 32, 38, 700, 'center', col); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

async function unpack(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')); const b = await new Response(s).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n;
  const take = (T, k) => { const a = new T(b, o, h.v * k); o += a.byteLength; return a; };
  const P = take(Int16Array, 4), N = take(Int8Array, 4), U = take(Int16Array, 2), L = take(Uint16Array, 2), I = new Uint32Array(b, o, h.i);
  const pos = new Float32Array(h.v * 3), uv = new Float32Array(h.v * 2); for (let i = 0; i < h.v; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = P[i * 4 + k] / 1500; uv[i * 2] = U[i * 2] / 3000; uv[i * 2 + 1] = U[i * 2 + 1] / 3000; }
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(N, 4, true), uv: new THREE.BufferAttribute(uv, 2), uv1: new THREE.BufferAttribute(L, 2, true) };
  return { at, I, groups: h.groups };
}

export async function makeHall({ pack, tex, lite }) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, .03, 80);
  const U = { uJali: { value: tex.jali }, uDepth: { value: tex.depth }, uLight: { value: tex.light }, uSunMask: { value: tex.sun }, uTime: { value: 0 }, uWork: { value: 0 } };
  const { at, I, groups } = await unpack(pack);
  const textures = [tex.wall, tex.floor, tex.wood];
  groups.forEach(([, start, count], k) => {
    const g = new THREE.BufferGeometry(); for (const a in at) g.setAttribute(a, at[a]); g.setIndex(new THREE.BufferAttribute(I.slice(start, start + count), 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uTex: { value: textures[k] || null } }, defines: { MAT: k, SUNK: '.981' }, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide }));
    m.frustumCulled = false; scene.add(m);
  });
  const jali = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.586).translate(0, .35 + 2.793, -18), new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: JALI_F, side: THREE.DoubleSide }));
  jali.frustumCulled = false; scene.add(jali);

  /* the page under review */
  const PG = { x: 0, y: .7645, z: -12.86, w: .34, h: .481 };
  const sheet = new THREE.PlaneGeometry(PG.w, PG.h, 12, 12).rotateX(-Math.PI / 2); const sp = sheet.attributes.position;
  for (let i = 0; i < sp.count; i++) { const u = sp.getX(i) / PG.w + .5, v = sp.getZ(i) / PG.h + .5; sp.setY(i, .010 * Math.pow(Math.max(u - .7, 0) / .3, 2) * Math.pow(Math.max(v - .6, 0) / .4, 2)); }
  sheet.computeVertexNormals(); sheet.rotateY(.045).translate(PG.x, PG.y, PG.z);
  const SU = { ...U, uSheet: { value: drawSheet(false) }, uMarks: { value: drawSheet(true) }, uDone: { value: 0 }, uSeal: { value: 0 }, uSealAt: { value: new THREE.Vector4() } };
  scene.add(new THREE.Mesh(sheet, new THREE.ShaderMaterial({
    uniforms: SU, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `varying vec3 vW;varying vec2 vU;void main(){vW=position;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + LIGHT + `uniform sampler2D uSheet,uMarks;uniform float uDone,uSeal;uniform vec4 uSealAt;varying vec3 vW;varying vec2 vU;void main(){
      vec3 a=texture2D(uSheet,vU).rgb;a*=a;vec4 k=texture2D(uMarks,vU);float y=1.-vU.y;
      float on=y<.70?smoothstep(.0,.012,mix(.17,.70,uDone)-y):vU.x<.45?smoothstep(.0,.03,uDone*1.02-.55-vU.x):uSeal;
      a=mix(a,k.rgb*k.rgb/max(k.a*k.a,.001),k.a*clamp(on,0.,1.)*(vU.x>.45&&y>.70?.88+.12*vnoise(vU*260.):1.));
      float s=mix(.55,sunAt(vW),.62);float sh=smoothstep(uSealAt.w,uSealAt.w*.35,length((vW.xz-uSealAt.xy)));
      vec3 E=vec3(.40,.35,.29)*(1.-.45*sh)+SUNC*.4562*s*(1.-sh*uSealAt.z);gl_FragColor=vec4(a*E*.52,1.);}`,
  })));

  /* the senior's brass seal comes down once */
  const seal = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.039, 0], [.041, .004], [.041, .013], [.016, .021], [.011, .040], [.017, .066], [.021, .082], [.015, .098], [0, .103]].map(p => new THREE.Vector2(...p)), 40), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: `varying vec3 vW,vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: LIGHT + `varying vec3 vW,vN;void main(){vec3 V=normalize(vW-cameraPosition),n=normalize(vN),r=reflect(V,n);vec3 t=vec3(1.,.68,.32);
      vec3 room=mix(vec3(.30,.17,.09),vec3(.42,.30,.19),smoothstep(-.4,.7,r.y));vec3 c=t*(windowIn(vW,r,.05)*.6+room*.8)+t*.35*SUNC*max(dot(n,-S),0.)*sunAt(vW)*.5;gl_FragColor=vec4(c,1.);}`,
  }));
  scene.add(seal);

  /* dust that only shows where a shaft of sun crosses it */
  const R = rand(77), N = lite ? 260 : 700, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) dp.set([(R() - .5) * 7, .3 + R() * 4.6, -4 - R() * 13.6], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: LIGHT + `uniform float uPx;varying float vA;void main(){vec3 p=position;p+=.12*vec3(sin(uTime*.21+p.z*3.),sin(uTime*.17+p.x*5.),cos(uTime*.13+p.y*4.));vec4 m=viewMatrix*vec4(p,1.);float d=-m.z;gl_Position=projectionMatrix*m;gl_PointSize=clamp(.007*uPx/d,1.,7.);vA=sunAt(p)*smoothstep(.2,.9,d)*exp(-d*.12);}`,
    fragmentShader: `varying float vA;void main(){float a=smoothstep(.5,.1,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(1.,.78,.5)*a*vA*1.1,1.);}`,
  })); dust.frustumCulled = false; scene.add(dust);

  /* the gold line arrives, crosses the page and leaves through the window */
  const line = thread([[1.7, 3.1, 1], [1.0, 2.3, -3], [.25, 1.25, -6.2], [.05, .86, -9], [0, .785, -11.2], [0, .772, -12.5], [0, .772, -13.2], [0, .95, -14.6], [.15, 2.2, -16.6], [.26, 3.0, -18.4], [.3, 3.4, -22]], .0045);
  scene.add(line.mesh);

  const move = shot([
    [0, [.9, 2.75, 1.2], [0, 2.5, -18], 50],
    [.20, [.62, 2.2, -4.0], [.02, 1.9, -18], 46],
    [.40, [.10, 1.36, -10.6], [0, .80, -13.4], 42],
    [.50, [0, 1.50, -12.56], [0, .765, -12.85], 40],
    [.74, [0, 1.47, -12.58], [0, .765, -12.86], 40],
    [.86, [.06, 1.75, -14.2], [.22, 2.6, -18.5], 50],
    [1, [.285, 2.98, -17.86], [.36, 3.35, -21], 62]]);
  return {
    scene, cam, dust, U,
    update(t, time) {
      U.uTime.value = time; U.uWork.value = t;
      SU.uDone.value = smooth(.44, .635, t);
      const down = smooth(.625, .665, t), off = smooth(.685, .75, t), lift = 1 - down + off;
      SU.uSeal.value = t > .664 ? 1 : 0;
      const sx = PG.x + (735 / 1024 - .5) * PG.w + lift * .16, sz = PG.z + (1215 / 1448 - .5) * PG.h - .003 + lift * .05;
      seal.position.set(sx, PG.y + .002 + lift * .30, sz); seal.rotation.z = -lift * .35; seal.visible = t > .55 && t < .8;
      SU.uSealAt.value.set(sx + lift * .05, sz + lift * .10, seal.visible ? .8 : 0, seal.visible ? .05 + lift * .05 : .0001);
      line.set(t < .6 ? smooth(0, .42, t) * .50 : .50 + smooth(.72, .95, t) * .50, 1 - smooth(.43, .49, t) * (1 - smooth(.71, .77, t)));
      return move(cam, t);
    },
  };
}
