/* The handoff, from orbit. Night lights and surface: NASA Black Marble / Blue Marble (public domain). */
import * as THREE from '../vendor/three/three.module.min.js';
import { NOISE, clamp, lerp, smooth, thread } from './common.js';

const D = Math.PI / 180;
const ll = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D)).multiplyScalar(r);
export const NY = ll(40.7, -74), AMD = ll(23.03, 72.58);

export function makeEarth({ night, day, lite }) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .01, 60);
  const U = { uNight: { value: night }, uDay: { value: day }, uSun: { value: ll(-23.2, 132) }, uTime: { value: 0 } };
  const vs = `varying vec3 vP;varying vec2 vUv;void main(){vP=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, lite ? 96 : 160, lite ? 64 : 110), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vs,
    fragmentShader: NOISE + `uniform sampler2D uNight,uDay;uniform vec3 uSun;uniform float uTime;varying vec3 vP;varying vec2 vUv;void main(){
      vec3 n=normalize(vP),V=normalize(cameraPosition-vP);float l=dot(n,uSun);float dayk=smoothstep(-.10,.22,l);
      vec3 d=texture2D(uDay,vUv).rgb;d=d*d;vec3 t=texture2D(uNight,vUv).rgb;float lum=max(t.r-.10,0.);
      float water=smoothstep(.02,.0,d.r-d.b*.55);vec3 H=normalize(V+uSun);
      vec2 c=vUv*vec2(16.,9.);float cl=smoothstep(.50,.82,fbm(c+fbm(c*1.9+uTime*.006)*1.5));
      vec3 lit=mix(d*1.5+vec3(.004,.010,.022),vec3(.86),cl*.62)*max(l,0.)*2.2+vec3(1.,.8,.55)*water*pow(max(dot(n,H),0.),70.)*1.2*(1.-cl);
      vec3 dusk=vec3(1.,.36,.13)*exp(-pow((l-.03)/.055,2.))*.055;
      vec3 dark=vec3(.0035,.007,.018)+d*vec3(.018,.03,.06)+vec3(1.,.66,.30)*(pow(lum,1.45)*4.6)*(1.-cl*.55);
      float rim=pow(1.-max(dot(n,V),0.),3.2);vec3 air=mix(vec3(.03,.08,.22),vec3(.30,.55,1.),smoothstep(-.25,.35,l))*rim*mix(.35,1.5,smoothstep(-.2,.3,l));
      gl_FragColor=vec4(mix(dark,lit,dayk)+dusk+air,1.);}`,
  })));
  const air = new THREE.Mesh(new THREE.SphereGeometry(1.045, 96, 64), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vs, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun;varying vec3 vP;void main(){vec3 V=normalize(vP-cameraPosition);float b=length(cross(cameraPosition,V));float h=clamp((b-1.)/.045,0.,1.);
      vec3 n=normalize(cameraPosition+V*dot(-cameraPosition,V));float l=dot(n,uSun);float a=pow(1.-h,3.2);
      vec3 c=mix(vec3(.05,.11,.30),vec3(.35,.62,1.),smoothstep(-.2,.3,l))+vec3(1.3,.42,.10)*exp(-pow((l+.02)/.11,2.));
      gl_FragColor=vec4(c*a*mix(.30,1.7,smoothstep(-.3,.15,l)),1.);}`,
  }));
  scene.add(air);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, vertexShader: vs,
    fragmentShader: NOISE + `varying vec3 vP;void main(){vec3 d=normalize(vP);vec3 c=vec3(.0012,.0022,.006);for(int i=0;i<2;i++){float k=i==0?70.:130.;vec2 g=vec2(atan(d.x,d.z)*k*sqrt(1.-d.y*d.y*.8),d.y*k);vec2 id=floor(g);float h=hash(id+float(i)*40.);
      vec2 o=vec2(hash(id+3.),hash(id+7.))*.6+.2;c+=vec3(.8,.88,1.)*step(.955,h)*exp(-dot(fract(g)-o,fract(g)-o)*90.)*pow(hash(id+11.),4.)*2.4;}gl_FragColor=vec4(c,1.);}`,
  }));
  scene.add(sky);

  /* great-circle arc, lifted off the surface */
  const w = NY.angleTo(AMD), pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, p = NY.clone().multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(AMD, Math.sin(t * w)).divideScalar(Math.sin(w)); pts.push(p.multiplyScalar(1.002 + .115 * Math.sin(Math.PI * t)).toArray()); }
  const line = thread(pts, .0024, 300); scene.add(line.mesh);
  const pin = p => { const m = new THREE.Mesh(new THREE.SphereGeometry(.0065, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.75, .55) })); m.position.copy(p).multiplyScalar(1.002); scene.add(m); return m; };
  pin(NY); const pinB = pin(AMD);

  const v = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
  return {
    scene, cam,
    update(t, time, aspect) {
      U.uTime.value = time;
      const e = smooth(.10, .80, t), dive = smooth(.80, 1, t);
      const lon = lerp(-62, 64, e), lat = lerp(28, 20, e) + 14 * Math.sin(Math.PI * e), wide = aspect < .8 ? 1.75 : 1;
      let r = lerp(1.62, 1.95, Math.sin(Math.PI * clamp(e)) * .8 + .2) * (wide > 1 ? 1.32 : 1); r = lerp(r, 1.10, dive * dive);
      ll(lerp(lat, 21, dive), lerp(lon, 70, dive), r).toArray().forEach((x, i) => cam.position.setComponent(i, x));
      /* look past the point below so the curve of the horizon stays in frame */
      up.copy(cam.position).normalize(); side.set(0, 1, 0).cross(up).normalize();
      v.copy(up).cross(side).normalize(); // north
      const tilt = lerp(.56, .0, dive) * (wide > 1 ? .6 : 1);
      cam.up.copy(v); cam.lookAt(v.clone().multiplyScalar(tilt).addScaledVector(side, lerp(.10, 0, dive)));
      line.set(smooth(.10, .74, t) * 1.0, 1);
      pinB.visible = t > .55;
      return lerp(40, 58, dive);
    },
  };
}
