/* Manhattan avenue at blue hour and at sunrise. No image files: the facades, sky and street are drawn in the shaders. */
import * as THREE from '../vendor/three/three.module.min.js';
import { NOISE, rand, shot, smooth, lerp, thread } from './common.js';

const SKY = /* glsl */`
uniform float uDawn,uTime;uniform vec3 uSun;
vec3 sky(vec3 d){
  float h=max(d.y,0.);float az=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uSun.x,0.,uSun.z))),0.);
  vec3 n=mix(vec3(.008,.017,.055),vec3(.026,.060,.170),exp(-h*3.2));
  n+=vec3(.085,.060,.125)*exp(-h*7.)*(.35+.65*az*az)+vec3(1.10,.36,.085)*exp(-h*13.)*pow(az,18.);
  vec3 m=mix(vec3(.125,.17,.27),vec3(.30,.33,.40),exp(-h*3.));
  m+=vec3(.52,.25,.09)*exp(-h*6.)*(.2+.8*az*az*az);
  float s=max(dot(d,uSun),0.);m+=vec3(1.1,.48,.15)*pow(s,40.)*.7+vec3(2.6,1.4,.6)*pow(s,700.);
  return mix(n,m,uDawn);}
vec3 fogc(vec3 d){return sky(normalize(vec3(d.x,.035,d.z)))*mix(.50,.74,uDawn);}
`;
const FOG = /* glsl */`
vec3 fog(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);
  float k=1.-exp(-l*mix(.00052,.00072,uDawn)*mix(1.,1.7*exp(-max(w.y,0.)/80.)+.30,uDawn));return mix(c,fogc(d/l),k);}
`;

const FACADE_V = /* glsl */`
attribute vec3 aBase,aSize;attribute vec4 aSeed;varying vec3 vW,vL,vN;flat varying vec4 vS;flat varying vec3 vSz;
void main(){vN=normal;vS=aSeed;vSz=aSize;vL=(position+vec3(0,.5,0))*aSize;vW=vL+aBase;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;
const FACADE_F = NOISE + SKY + FOG + /* glsl */`
uniform float uLit;varying vec3 vW,vL,vN;flat varying vec4 vS;flat varying vec3 vSz;
/* what is behind one lit window: a box room with a ceiling light, seen in perspective */
vec3 room(vec2 f,vec3 rd,vec2 cell,float r){
  vec3 o=vec3(f.x*cell.x,f.y*cell.y,0.),b=vec3(cell.x,cell.y,5.5);vec3 iv=1./(rd+1e-4);
  vec3 t=max((vec3(0.)-o)*iv,(b-o)*iv);float m=min(t.x,min(t.y,t.z));vec3 p=(o+rd*m)/b;
  float up=p.y;vec3 c=vec3(.42)+.35*up;
  if(m==t.y&&rd.y>0.)c=vec3(.55)+3.2*step(.35,fract(p.z*2.6))*step(.22,p.x)*step(p.x,.78);
  else if(m==t.y)c=vec3(.13);
  else if(m==t.z)c*=.55+.7*step(.5,hash(floor(p.xy*vec2(5.,3.))+r*91.));
  return c*(1.-.45*p.z);}
void main(){
  vec3 V=normalize(vW-cameraPosition);vec3 col;vec3 up=sky(vec3(0,1,0));
  float hue=vS.w;vec3 alb=hue<.42?mix(vec3(.36,.31,.25),vec3(.45,.40,.33),vS.x):hue<.7?mix(vec3(.24,.12,.085),vec3(.33,.19,.13),vS.x):vec3(.13,.145,.17);
  float occ=mix(.45,1.,smoothstep(0.,70.,vW.y));
  vec3 toSun=normalize(vec3(uSun.x,0.,uSun.z));
  if(vN.y>.5){float n=fbm(vW.xz*.35);col=vec3(.10)*(.6+n)*(up*2.2+sky(normalize(vec3(0,.25,-1)))*.6);}
  else{
    vec2 q=vec2(abs(vN.x)>.5?vL.z*-sign(vN.x):vL.x*sign(vN.z),vL.y);
    float st=vS.y;float fh=mix(3.3,4.1,vS.x);float bw=st<.33?mix(2.2,3.,vS.x):st<.66?1.5:3.4;
    vec2 cell=vec2(bw,fh),c=q/cell,id=floor(c),f=fract(c),aa=max(fwidth(c),1e-4);
    vec2 lo=st<.33?vec2(.27,.24):st<.66?vec2(.05,.24):vec2(.12,.18),hi=st<.33?vec2(.73,.78):st<.66?vec2(.95,.94):vec2(.88,.88);
    vec2 e=smoothstep(lo-aa*.7,lo+aa*.7,f)*(1.-smoothstep(hi-aa*.7,hi+aa*.7,f));float win=e.x*e.y;
    float far=smoothstep(.35,1.1,max(aa.x,aa.y)),mean=(hi.x-lo.x)*(hi.y-lo.y);win=mix(win,mean,far);
    float edge=step(1.6,vSz.y-vL.y);win*=edge;
    /* sash bars */ float bar=st<.66?0.:smoothstep(.03+aa.x,.03,abs(fract(f.x*2.)-.5)*0.+abs(f.x-.5));float sash=st<.33?smoothstep(.022+aa.y,.022,abs(f.y-.52)):0.;win*=1.-max(bar,sash)*(1.-far)*.85;
    /* tenants: some whole floors work late, most rooms do not */
    float fl=hash(vec2(id.y,vS.z*77.)),r=hash(id+vS.zz*131.);float pr=clamp(vS.z*.62*(fl>.78?1.9:.55),0.,.92)*uLit;
    float on=smoothstep(pr+.015,pr-.015,r);
    vec3 tint=mix(vec3(1.,.50,.17),vec3(1.,.72,.40),hash(id.yx+3.7));if(st>.33&&st<.66)tint=mix(tint,vec3(.78,.92,1.),.42);
    vec3 T=abs(vN.x)>.5?vec3(V.z*-sign(vN.x),V.y,-V.x*sign(vN.x)):vec3(V.x*sign(vN.z),V.y,-V.z*sign(vN.z));
    vec3 inside=far<.6?room((f-lo)/(hi-lo),T,cell,r):vec3(.6);inside=mix(inside,vec3(.62),far);
    float blind=step(.62,hash(id+9.1))*step(1.-hash(id+5.3)*.8,f.y);inside=mix(inside,vec3(.85),blind*(1.-far)*.8);
    float power=.16+.95*pow(hash(id*1.7+vS.z),3.);
    float lit=mix(on,clamp(pr,0.,1.)*.75,far);
    vec3 R=reflect(V,vN);R.y=abs(R.y)*.9+.02;float fr=.05+.95*pow(1.-max(dot(-V,vN),0.),5.);
    vec3 glass=sky(normalize(R))*min(fr*1.1+.05,.85)*occ+up*.015;
    vec3 emit=tint*inside*power*lit*mix(1.35,.75,uDawn);
    /* masonry: sky light, the glow at the end of the avenue, the street below */
    float grain=(.80+.34*vnoise(q*vec2(1.3,.5)+vS.z*40.))*(1.-.30*smoothstep(.10,.0,f.y)*(1.-far))*(1.+.35*smoothstep(.90,1.,fract(vL.y/(fh*9.))));
    grain*=mix(1.,.86,smoothstep(.4,.9,fbm(q*vec2(.6,.05)+vS.z*9.)));float pier=st>.66?mix(1.,.72,smoothstep(.0,.13,min(f.x,1.-f.x))):1.;
    float horizon=max(dot(vN,toSun)*.6+.5,0.);
    vec3 amb=up*1.5*occ+sky(normalize(vec3(toSun.x,.06,toSun.z)))*horizon*horizon*.55*occ+vec3(.62,.30,.115)*exp(-vW.y/17.)*mix(.42,.10,uDawn);
    float sunl=max(dot(vN,uSun),0.)*uDawn*smoothstep(52.,96.,vW.y+24.*vnoise(vW.xz*.02));
    vec3 wall=alb*grain*pier*(amb+vec3(5.2,2.7,1.1)*sunl);
    col=mix(wall,glass+emit+vec3(2.4,1.25,.5)*sunl*.25,win);
    /* shopfronts */
    if(vW.y<6.2){vec2 s=vec2(q.x/7.5,vW.y/6.2);float k=hash(vec2(floor(s.x),vS.z*53.)),sx=fract(s.x);float pane=smoothstep(.03,.05,sx)*smoothstep(.97,.95,sx)*step(.08,s.y)*step(s.y,.66);
      vec3 sc=k<.55?vec3(1.,.70,.38):k<.8?vec3(1.,.88,.72):vec3(.75,.88,1.);float open=step(.18,hash(vec2(floor(s.x)+4.,vS.z)));
      vec3 sh=sc*(.5+.9*vnoise(vec2(q.x*2.2,vW.y*1.4)))*open*mix(1.5,.35,uDawn);float sign_=step(.70,s.y)*step(s.y,.84)*step(.15,sx)*step(sx,.85)*step(.45,k);
      col=mix(wall*.6,sh,pane)+sc*sign_*mix(1.1,.2,uDawn)*open;}
    /* parapet and cornice shade */
    col*=1.-.45*smoothstep(3.2,1.6,vSz.y-vL.y)*step(1.6,vSz.y-vL.y);
  }
  gl_FragColor=vec4(fog(col,vW),1.);}`;

const GROUND_F = NOISE + SKY + FOG + /* glsl */`
varying vec3 vW;
void main(){vec3 d=vW-cameraPosition;float dist=length(d);vec3 V=d/dist;vec2 p=vW.xz;
  float ax=abs(p.x),road=1.-smoothstep(11.,11.15,ax);float cz=mod(p.y+9.,88.)-9.;float cross_=1.-smoothstep(9.,9.15,abs(cz));float asphalt=max(road,cross_);
  float n=fbm(p*1.7),wet=.55+.45*smoothstep(.30,.70,fbm(p*vec2(.5,.035)+3.));
  vec3 alb=mix(vec3(.17,.165,.16)*(.8+.4*n),vec3(.030,.032,.036)*(.7+.7*n),asphalt);
  float aa=fwidth(p.x)+.02,az=fwidth(p.y)+.02;
  float lanes=0.;for(int i=-1;i<=1;i++){float x=float(i)*3.6;lanes+=(1.-smoothstep(.07,.07+aa,abs(p.x-x)))*(i==0?1.:step(.55,fract(p.y/9.)));}
  float zebra=step(abs(abs(cz)-11.6),1.6)*step(ax,10.6)*smoothstep(.45-.1,.55,abs(fract(p.x/1.25)-.5)*2.);
  float paint=clamp(lanes*road*(1.-step(abs(cz),13.6))+zebra*.8,0.,1.)*exp(-dist*.004);alb=mix(alb,vec3(.5),paint*.75);
  float side=sign(p.x);float blk=floor(p.y/7.5);
  float sf=exp(-max(16.-ax,0.)*.22)*(1.-cross_);vec3 shop=mix(vec3(1.,.62,.28),vec3(1.,.82,.6),hash(vec2(blk,side)))*(.35+.9*vnoise(vec2(p.y*.13,side*9.)));
  vec3 lamp=vec3(1.,.55,.22)*exp(-pow(length(vec2(ax-12.,mod(p.y+20.,40.)-20.))/7.5,2.));
  vec3 light=sky(vec3(0,1,0))*1.3+(shop*sf*1.3+lamp*.9+vec3(.5,.24,.10)*.22)*mix(1.,.16,uDawn);
  vec3 col=alb*light;
  /* wet film: the sky at the end of the avenue, and the shopfronts pulled long */
  vec3 R=reflect(V,vec3(0,1,0));float fr=.03+.97*pow(1.-max(-V.y,0.),5.);
  vec3 rf=sky(normalize(vec3(R.x*.5,R.y+.02,R.z)));float open_=smoothstep(.30,.05,abs(R.x/(-R.z+.001)));
  col+=rf*fr*mix(.35,1.,wet)*asphalt*mix(.25,1.,open_);
  col+=shop*mix(1.,.2,uDawn)*asphalt*wet*.16*exp(-max(13.-ax,0.)*.12);
  gl_FragColor=vec4(fog(col,vW),1.);}`;

export function makeCity({ lite }) {
  const scene = new THREE.Scene(), R = rand(20261);
  const U = { uDawn: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uLit: { value: 1 }, uRush: { value: 0 } };

  /* ---- buildings */
  const base = [], size = [], seed = [], tanks = [], beacons = [];
  const put = (x, y, z, w, h, d, s) => { base.push(x, y, z); size.push(w, h, d); seed.push(...s); };
  const building = (x, z, w, d, h, near) => {
    const s = [R(), R(), .25 + R() * .75, R()];
    if (h > 95 && R() < .75) { // setbacks, the way 1916 zoning made them
      const a = h * (.42 + R() * .2), b = h * (.72 + R() * .12);
      put(x, 0, z, w, a, d, s); put(x, a, z, w * .78, b - a, d * .8, s); put(x, b, z, w * .52, h - b, d * .56, s);
      if (h > 170) { put(x, h, z, w * .16, h * .13, w * .16, s); beacons.push([x, h * 1.14, z]); }
    } else {
      put(x, 0, z, w, h, d, s); put(x + (R() - .5) * w * .3, h, z + (R() - .5) * d * .3, w * .3, 4 + R() * 4, d * .28, s);
      if (near && h < 95) tanks.push([x + (R() - .5) * w * .5, h, z + (R() - .3) * d * .5]);
    }
  };
  const rows = lite ? 20 : 30, wings = lite ? 3 : 5;
  for (let b = 0; b < rows; b++) for (const side of [-1, 1]) {
    const z0 = -b * 88 - 9;            // blocks are 70 m, streets 18 m
    for (let c = 0; c < wings; c++) {
      let z = z0; const x0 = 16 + c * 74;
      const parts = c ? 2 : 3;
      for (let k = 0; k < parts; k++) {
        const d = 70 / parts, w = c ? 50 : 32 + R() * 12;
        let h = 48 + Math.pow(R(), 2.1) * 170 + (c ? R() * 40 : 0); if (b < 2 && c === 0) h = 84 + R() * 70; if (b < 2 && c === 1) h = 100 + R() * 110; if (b === 0 && c > 1) h = 40 + R() * 70;
        building(side * (x0 + w / 2), z - d / 2, w, d - .4, h, b < 9 && c < 2); z -= d;
      }
    }
  }
  // the landmark, a little off the axis so the sky at the end of the avenue stays open
  { const s = [.2, .8, .9, .2], x = 58, z = -930; [[62, 120, 62], [48, 110, 48], [36, 70, 36], [20, 26, 20], [7, 60, 7]].reduce((y, [w, h, d]) => (put(x, y, z, w, h, d, s), y + h), 0); beacons.push([x, 390, z]); }
  const box = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal);
  g.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(base), 3));
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
  g.instanceCount = base.length / 3;
  const facades = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: FACADE_V, fragmentShader: FACADE_F }));
  facades.frustumCulled = false; scene.add(facades);

  /* ---- rooftop water tanks */
  const tank = new THREE.LatheGeometry([[0, 0], [.25, 0], [.25, 3], [2.1, 3], [2.0, 7], [2.3, 7.1], [0, 9]].map(p => new THREE.Vector2(...p)), 12);
  const tm = new THREE.InstancedMesh(tank, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW,vN;void main(){vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + SKY + FOG + `varying vec3 vW,vN;void main(){vec3 n=normalize(vN);vec3 c=vec3(.10,.065,.045)*(.7+.5*vnoise(vec2(atan(n.x,n.z)*14.,vW.y*.3)))*(sky(vec3(0,1,0))*1.6+sky(normalize(vec3(uSun.x,.06,uSun.z)))*pow(max(dot(n,normalize(vec3(uSun.x,0.,uSun.z)))*.6+.5,0.),2.)*1.4);gl_FragColor=vec4(fog(c,vW),1.);}`,
  }), tanks.length);
  tanks.forEach((t, i) => tm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...t))); tm.frustumCulled = false; scene.add(tm);

  /* ---- street and sky */
  const plane = new THREE.PlaneGeometry(900, 3200).rotateX(-Math.PI / 2).translate(0, 0, -1300);
  scene.add(new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: GROUND_F })));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*10.,1.);gl_Position=p.xyww;}`,
    fragmentShader: NOISE + SKY + `varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=sky(vec3(d.x,max(d.y,.0),d.z));
      vec2 q=d.xz/(max(d.y,0.)+.10);float cl=smoothstep(.46,.78,fbm(q*vec2(.55,1.5)+vec2(uTime*.004,3.)))*smoothstep(.0,.09,d.y);
      float az=max(dot(d,uSun),0.);vec3 lit=mix(vec3(.10,.085,.15)+vec3(.85,.27,.13)*pow(az,5.),vec3(.62,.50,.52)+vec3(1.4,.72,.32)*pow(az,6.),uDawn);
      c=mix(c,lit,cl*mix(.62,.55,uDawn));
      float s=dot(d,uSun);c+=vec3(26.,15.,6.5)*smoothstep(.99955,.99978,s)*uDawn;
      vec2 g=vec2(atan(d.x,d.z)*90.,d.y*150.);float st=step(.9965,hash(floor(g)))*(1.-smoothstep(.0,.35,length(fract(g)-.5)));c+=vec3(.7,.8,1.)*st*smoothstep(.22,.6,d.y)*(1.-uDawn)*(1.-cl);
      gl_FragColor=vec4(c,1.);}`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);

  /* ---- traffic as a long exposure: head lamps come, tail lamps go */
  const lane = [], q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const [x, dir] of [[-9.2, 1], [-5.6, 1], [-2, 1], [2, -1], [5.6, -1], [9.2, -1]]) for (const o of [-.72, .72]) lane.push([x + o, .75, .16, dir, 1]);
  for (const [x, dir] of [[-7.4, 1], [-2.6, 1], [2.6, -1], [7.4, -1]]) lane.push([x, .06, 3.4, dir, .10]);
  const lg = new THREE.InstancedBufferGeometry(); lg.index = q.index; lg.setAttribute('position', q.attributes.position); lg.setAttribute('uv', q.attributes.uv);
  lg.setAttribute('aL', new THREE.InstancedBufferAttribute(new Float32Array(lane.flatMap(l => l.slice(0, 4))), 4));
  lg.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(lane.map(l => l[4])), 1)); lg.instanceCount = lane.length;
  const trails = new THREE.Mesh(lg, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aL;attribute float aG;varying vec3 vW;varying vec4 vI;varying float vX;void main(){vX=uv.x*2.-1.;vI=vec4(floor(aL.x/3.6+.5),aL.w,aG,aL.x);
      vec3 w=vec3(0,aL.y,position.z*2300.-1060.);float d=max(length(vec2(w.y-cameraPosition.y,60.)),length(w-cameraPosition)*.0);w.x=aL.x+position.x*aL.z;vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: NOISE + SKY + `uniform float uRush;varying vec3 vW;varying vec4 vI;varying float vX;void main(){
      float d=length(vW-cameraPosition),dir=vI.y;float z=vW.z*dir*-1.+uTime*13.*1.;float L=mix(46.,120.,uRush);float c=z/L+hash(vec2(vI.x,dir))*17.;
      float id=floor(c),f=fract(c);float has=step(.30,hash(vec2(id,vI.x*3.+dir)));float len=mix(.16,.75,uRush);
      float s=has*smoothstep(1.-len,1.,f)*smoothstep(1.,.992,f);float a=pow(max(1.-abs(vX),0.),vI.z<.5?1.6:.6);
      float aaf=clamp(.16/(d*.0011),0.,1.);float g=vI.z<.5?1.:mix(1.,aaf,.8);
      vec3 k=dir>0.?vec3(1.,.84,.62)*5.:vec3(1.,.07,.03)*4.6;
      gl_FragColor=vec4(k*s*a*g*vI.z*exp(-d*.0011)*mix(1.35,.4,uDawn),1.);}`,
  }));
  trails.frustumCulled = false; scene.add(trails);

  /* ---- street lamps, signals down the avenue, tower beacons */
  const pts = [], pc = [];
  for (let z = 20; z > -1500; z -= 40) for (const s of [-1, 1]) { pts.push(s * 12, 8.6, z); pc.push(0, R(), 0); }
  for (let b = 0; b < 18; b++) for (const x of [-10.5, 0, 10.5]) { pts.push(x, 6.2, -b * 88 - 10); pc.push(1, b, 0); }
  beacons.forEach(p => { pts.push(...p); pc.push(2, R(), 0); });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); pg.setAttribute('aK', new THREE.Float32BufferAttribute(pc, 3));
  const lamps = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uPx,uTime,uDawn;attribute vec3 aK;varying vec3 vC;void main(){vec4 m=viewMatrix*vec4(position,1.);float d=-m.z;gl_Position=projectionMatrix*m;
      float r=aK.x<.5?2.2:aK.x<1.5?1.5:3.4;gl_PointSize=clamp(r*uPx/d,2.2,90.);vec3 sig=mix(vec3(.10,1.,.55),vec3(1.,.10,.05),step(.62,fract(uTime*.03-aK.y*.05)));
      vC=(aK.x<.5?vec3(1.,.58,.24)*1.5:aK.x<1.5?sig*2.2:vec3(1.,.06,.04)*2.*(.4+.6*step(.5,fract(uTime*.6+aK.y))))*mix(1.,.3,uDawn)*exp(-d*.0009)*smoothstep(1.,14.,d);}`,
    fragmentShader: `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=max(1.-r,0.);gl_FragColor=vec4(vC*(pow(a,3.)*.55+smoothstep(.34,.12,r)),1.);}`,
  }));
  lamps.frustumCulled = false; scene.add(lamps);

  /* ---- the work leaves a lit window and runs up the avenue */
  const line = thread([[16.4, 66, -40], [12, 65, -50], [4, 50, -110], [0, 28, -220], [-1, 24, -330], [0, 40, -470], [0, 130, -700], [0, 420, -1050], [0, 900, -1400]], .22, 260, 150);
  scene.add(line.mesh);

  const cam = new THREE.PerspectiveCamera(45, 1, .5, 4200);
  const dusk = shot([
    [0, [-7, 118, 118], [2, 88, -300], 42],
    [.30, [-4, 96, 44], [1, 62, -330], 46],
    [.60, [0, 34, -130], [0, 26, -480], 62],
    [.80, [0, 30, -330], [0, 74, -640], 70],
    [1, [0, 150, -560], [0, 560, -980], 74]]);
  const dawn = shot([
    [0, [0, 30, -40], [0, 44, -400], 64],
    [.45, [0, 92, 40], [2, 88, -420], 50],
    [1, [-5, 128, 96], [4, 104, -420], 42]]);

  return {
    scene, cam, lamps,
    /* t runs 0..1 through this act; dawnAct picks which end of the night it is */
    update(t, dawnAct, time, rush) {
      U.uDawn.value = dawnAct ? 1 : 0; U.uTime.value = time; U.uRush.value = dawnAct ? .15 : Math.max(rush, smooth(.3, .7, t));
      const el = dawnAct ? lerp(.030, .085, t) : -.03;
      U.uSun.value.set(dawnAct ? .055 : .02, el, -1).normalize();
      U.uLit.value = dawnAct ? .42 : lerp(1, .55, smooth(0, .6, t));
      line.set(dawnAct ? 0 : smooth(.10, .95, t) * 1.0, 1);
      return (dawnAct ? dawn : dusk)(cam, t);
    },
  };
}
