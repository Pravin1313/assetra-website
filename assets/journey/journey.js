/* One continuous shot, driven by scroll: Manhattan 5:30 PM > orbit > the Ahmedabad hall > Manhattan 6:42 AM.
   Loads the city first, everything else once the first frame is up. Draws only while it is on screen. */
import * as THREE from '../vendor/three/three.module.min.js';
import { NOISE, clamp, smooth, lerp } from './common.js';
import { makeCity } from './city.js';
import { makeEarth, NY, AMD } from './earth.js';
import { makeHall, LIGHT } from './hall.js';

const HERE = new URL('.', import.meta.url);
export const CUT = [.235, .47, .80];                       // where one place hands over to the next
const CLOCK = [[0, 17.5], [.235, 18.4], [.47, 22.5], [.60, 26], [.80, 30.2], [1, 30.7]];   // New York hours
export const clockAt = p => { for (let i = 1; i < CLOCK.length; i++) if (p <= CLOCK[i][0]) return lerp(CLOCK[i - 1][1], CLOCK[i][1], (p - CLOCK[i - 1][0]) / (CLOCK[i][0] - CLOCK[i - 1][0])); return 30.7; };

const FULL = `varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export function start(root, { onProgress } = {}) {
  const stage = root.querySelector('.jr-stage'), canvas = root.querySelector('canvas');
  const phone = matchMedia('(max-width: 899px)').matches, lite = phone || (navigator.hardwareConcurrency || 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true; renderer.setClearColor(0x05070f, 1);
  const gl = renderer.getContext(), hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: phone ? 2 : 4 }), qa = rt(), qb = rt(), ea = rt(), eb = rt();

  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quadScene = new THREE.Scene(); quad.frustumCulled = false; quadScene.add(quad);
  const run = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };

  const bright = pass(`uniform sampler2D t;uniform vec2 px;varying vec2 vU;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.)*px;vec3 s=min(texture2D(t,vU+o).rgb,vec3(14.));c+=s/(1.+max(s.r,max(s.g,s.b))*.12);}c*.25;float l=max(c.r,max(c.g,c.b))*.25;gl_FragColor=vec4(c*.25*smoothstep(.55,1.9,l),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  const shafts = pass(NOISE + LIGHT + `uniform vec3 uCam;uniform mat4 uInv;uniform float uK;varying vec2 vU;void main(){
    vec4 f=uInv*vec4(vU*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uCam);vec3 iv=1./d;vec3 a=(vec3(-4.4,0.,-18.)-uCam)*iv,b=(vec3(4.4,6.5,4.)-uCam)*iv;vec3 m=max(a,b);float T=min(m.x,min(m.y,m.z));
    if(d.y<0.){float k=(.76-uCam.y)/d.y;vec3 h=uCam+d*k;if(k>0.&&abs(h.x)<.86&&h.z<-4.4&&h.z>-13.9)T=min(T,k);}
    if(T<=0.){gl_FragColor=vec4(0.);return;}float n=22.,st=T/n,o=hash(gl_FragCoord.xy+fract(uTime)*7.),s=0.;for(float i=0.;i<n;i++){vec3 p=uCam+d*(i+o)*st;float t=(p.z+18.1)/S.z;vec2 q=p.xy-S.xy*t;s+=hole(q,.05+t*.012)*(.75+.5*vnoise(p.xz*1.3+p.y+uTime*.05));}
    float c=dot(d,-S),ph=.32+1.5*pow(max(c,0.),6.);gl_FragColor=vec4(vec3(1.,.77,.49)*s*st*ph*.030*uK,1.);}`,
    { uJali: { value: null }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uK: { value: 1 } });
  shafts.blending = THREE.AdditiveBlending; shafts.transparent = true;
  const blur = pass(`uniform sampler2D t;uniform vec2 d;varying vec2 vU;void main(){vec3 c=texture2D(t,vU).rgb*.227;c+=(texture2D(t,vU+d*1.385).rgb+texture2D(t,vU-d*1.385).rgb)*.316;c+=(texture2D(t,vU+d*3.231).rgb+texture2D(t,vU-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, d: { value: new THREE.Vector2() } });
  const final = pass(NOISE + `uniform sampler2D t,b1,b2;uniform float uExp,uVeil,uTime,uAspect;uniform vec3 uVeilA,uVeilB;varying vec2 vU;
    vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec3 c=texture2D(t,vU).rgb+texture2D(b1,vU).rgb*.55+texture2D(b2,vU).rgb*.6;c*=uExp;
      if(uVeil>.001){vec2 q=(vU-.5)*vec2(uAspect,1.);float r=length(q),a=atan(q.y,q.x);float z=log(r+.08)*1.5-uVeil*2.6;float n=fbm(vec2(a*1.6+4.,z*1.2))*.55+fbm(q*(3.-uVeil*1.8)+uVeil*3.)*.6;float k=smoothstep(1.02-uVeil*1.25,1.42-uVeil*1.25,n+.30);k=max(k,smoothstep(.72,1.,uVeil));c=mix(c,mix(uVeilA,uVeilB,smoothstep(.2,.9,n)),k);}
      c=tone(c*.82);c=pow(c,vec3(1./2.2));vec2 v=vU-.5;c*=1.-dot(v,v)*.42;c+=(hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018;gl_FragColor=vec4(c,1.);}`,
    { t: { value: main.texture }, b1: { value: qa.texture }, b2: { value: ea.texture }, uExp: { value: 1 }, uVeil: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uVeilA: { value: new THREE.Color() }, uVeilB: { value: new THREE.Color() } });

  /* ---- size, with a resolution that follows what the machine can draw */
  let W = 0, H = 0, scale = 1; const cap = Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.5);
  function size() {
    W = stage.clientWidth; H = stage.clientHeight; const w = Math.max(2, Math.round(W * cap * scale)), h = Math.max(2, Math.round(H * cap * scale));
    renderer.setSize(w, h, false); main.setSize(w, h); qa.setSize(w >> 2, h >> 2); qb.setSize(w >> 2, h >> 2); ea.setSize(w >> 3, h >> 3); eb.setSize(w >> 3, h >> 3); bright.uniforms.px.value.set(1 / w, 1 / h);
  }

  /* ---- the places */
  const city = makeCity({ lite }); let earth = null, hall = null;
  const tl = new THREE.TextureLoader(), load = (f, o = {}) => tl.loadAsync(new URL(f, HERE).href).then(t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; Object.assign(t, o); renderer.initTexture(t); return t; });
  const rep = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 };
  const loadEarth = async () => { const [night, day] = await Promise.all([load(phone ? 'earth-night-2k.webp' : 'earth-night.webp', { anisotropy: 8 }), load(phone ? 'earth-day-2k.webp' : 'earth-day.webp', { anisotropy: 8 })]); const e = makeEarth({ night, day, lite }); await renderer.compileAsync(e.scene, e.cam); earth = e; };
  const loadHall = async () => {
    const [pack, jali, depth, light, sun, wall, floor, wood] = await Promise.all([fetch(new URL('hall.pack', HERE)).then(r => { if (!r.ok) throw new Error('hall ' + r.status); return r.arrayBuffer(); }),
      load('jali.webp'), load('jali-depth.webp', { generateMipmaps: false, minFilter: THREE.LinearFilter }), load('hall-light.webp', { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter }), load('hall-sun.webp', { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter }), load('wall.webp', rep), load('floor.webp', rep), load('wood.webp', rep)]);
    if (document.fonts) await document.fonts.load('700 40px "Anek Latin"').catch(() => {});
    const h = await makeHall({ pack, tex: { jali, depth, light, sun, wall, floor, wood }, lite }); await renderer.compileAsync(h.scene, h.cam); shafts.uniforms.uJali.value = jali; hall = h;
  };

  const COL = { night: [[.006, .010, .028], [.045, .060, .13]], haze: [[.42, .36, .32], [1.2, .92, .66]], sun: [[2.2, 1.5, .85], [3.4, 2.7, 1.9]] };
  const bump = (p, c, a, b) => p < c ? smooth(c - a, c, p) : 1 - smooth(c, c + b, p);
  const tags = [...root.querySelectorAll('[data-pin]')].map(el => ({ el, at: el.dataset.pin === 'ny' ? NY : AMD })), v3 = new THREE.Vector3();

  /* sx, sy: where the subject sits in the frame, so the words have their own side */
  function lens(cam, fov, sx, sy) {
    const a = W / H; cam.aspect = a; cam.fov = a < 1 ? 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.32) * 180 / Math.PI : fov; cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -sx; cam.projectionMatrix.elements[9] = -sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
  }

  function draw(p, time, rush) {
    const a = W / H, tall = a < 1, f = final.uniforms; let act = p < CUT[0] ? 0 : p < CUT[1] ? 1 : p < CUT[2] ? 2 : 3, cur, fov, sx = 0, sy = 0, exp = 1;
    let veil = Math.max(bump(p, CUT[0], .035, .028), bump(p, CUT[1], .028, .030), bump(p, CUT[2], .022, .045)), col = p < (CUT[0] + CUT[1]) / 2 ? COL.night : p < .64 ? COL.haze : COL.sun;
    if (act === 0 || act === 3 || (act === 1 && !earth) || (act === 2 && !hall)) {
      const dawn = act === 3; if (act === 1 || act === 2) veil = 1;
      fov = city.update(dawn ? (p - CUT[2]) / (1 - CUT[2]) : Math.min(p / CUT[0], 1), dawn, time, rush); cur = city;
      sx = tall ? 0 : dawn ? .20 : .24 * (1 - smooth(.14, .22, p)); sy = tall ? (dawn ? .10 : .16) * (dawn ? 1 : 1 - smooth(.14, .22, p)) : 0; exp = dawn ? .86 : 1.22;
      city.lamps.material.uniforms.uPx.value = main.height;
    } else if (act === 1) { const t = (p - CUT[0]) / (CUT[1] - CUT[0]); fov = earth.update(t, time, a); cur = earth; sx = tall ? 0 : .26 * (1 - smooth(.8, 1, t)); sy = tall ? .22 * (1 - smooth(.8, 1, t)) : -.06; exp = 1.25; }
    else { const t = (p - CUT[1]) / (CUT[2] - CUT[1]); fov = hall.update(t, time); cur = hall; const out = 1 - smooth(.74, .88, t); sx = tall ? 0 : lerp(.14, .34, smooth(.3, .5, t)) * out; sy = tall ? lerp(.12, .30, smooth(.3, .5, t)) * out : 0; exp = lerp(1.18, .98, smooth(.3, .5, t)); hall.dust.material.uniforms.uPx.value = main.height; }
    lens(cur.cam, fov, sx, sy);
    renderer.setRenderTarget(main); renderer.render(cur.scene, cur.cam);
    bright.uniforms.t.value = main.texture; run(bright, qa);
    if (cur === hall) { const u = shafts.uniforms; u.uTime.value = time; u.uCam.value.copy(cur.cam.position); u.uInv.value.copy(cur.cam.matrixWorld).multiply(cur.cam.projectionMatrixInverse); renderer.autoClear = false; run(shafts, qa); renderer.autoClear = true; }
    const B = (src, dst, x, y) => { blur.uniforms.t.value = src.texture; blur.uniforms.d.value.set(x, y); run(blur, dst); };
    B(qa, qb, 1 / qa.width, 0); B(qb, qa, 0, 1 / qa.height); for (const s of [1.2, 2.4, 4.2]) { B(s === 1.2 ? qa : ea, eb, s / ea.width, 0); B(eb, ea, 0, s / ea.height); }
    f.uExp.value = exp; f.uVeil.value = veil; f.uTime.value = time; f.uAspect.value = a; f.uVeilA.value.setRGB(...col[0]); f.uVeilB.value.setRGB(...col[1]); run(final, null);
    for (const { el, at } of tags) {
      let on = cur === earth && veil < .25; if (on) { v3.copy(at); on = v3.dot(earth.cam.position) > 1.02; v3.project(earth.cam); const x = (v3.x * .5 + .5) * W, y = (-v3.y * .5 + .5) * H; on = on && x > 8 && x < W - 60 && y > 70 && y < H - 40 && !(tall ? y > H * .56 : x < W * .40); if (on) { el.classList.toggle('flip', x > W - 190); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
      el.classList.toggle('on', on);
    }
  }

  /* ---- scroll drives p; a short ease keeps wheel steps smooth without feeling late */
  let want = 0, cur = 0, seen = true, raf = 0, last = 0, rush = 0, idle = 0, slow = 0, count = 0, odd = false, frozen = false;
  const read = () => { const r = root.getBoundingClientRect(); want = clamp(-r.top / Math.max(1, r.height - H)); };
  function loop(now) {
    raf = 0; if (!seen || document.hidden || frozen) return; const dt = Math.min(.1, (now - last) / 1000 || .016); last = now; read();
    const before = cur; cur += (want - cur) * (1 - Math.exp(-dt * 10)); if (Math.abs(want - cur) < 1e-5) cur = want;
    const v = Math.abs(cur - before) / dt; rush += (clamp(v * 3.2) - rush) * (1 - Math.exp(-dt * 4)); idle = v > 1e-4 ? 0 : idle + dt;
    odd = !odd; if (!(idle > 1.2 && odd)) { draw(cur, now / 1000 % 1000, rush); onProgress && onProgress(cur); }
    if (idle < .5) { count++; slow += dt; if (count === 40) { const ms = slow / count * 1000; if (ms > 24 && scale > .5) { scale = Math.max(.5, scale * .84); size(); } else if (ms < 13 && scale < 1 && ms > 0) { scale = Math.min(1, scale * 1.06); size(); } count = slow = 0; } }
    raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf && seen && !frozen) { last = performance.now(); count = slow = 0; raf = requestAnimationFrame(loop); } };
  size(); read(); cur = want;
  new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }, { rootMargin: '10% 0px' }).observe(stage);
  document.addEventListener('visibilitychange', wake);
  let rz = 0; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (stage.clientWidth !== W || Math.abs(stage.clientHeight - H) > 1) { size(); wake(); } }, 80); }).observe(stage);

  const ready = renderer.compileAsync(city.scene, city.cam).then(() => { read(); cur = want; draw(cur, 0, 0); onProgress && onProgress(cur); root.classList.add('jr--ready'); wake();
    const all = Promise.all([loadEarth(), loadHall()]); all.catch(e => console.error('journey', e)); return all; });
  return { ready, get p() { return cur; }, still(p, time = 12, r = 0) { frozen = true; size(); draw(p, time, r); onProgress && onProgress(p); } };
}
