import * as THREE from '../vendor/three/three.module.min.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* A camera move: keys are [p, [x,y,z], [lookX,lookY,lookZ], fov]. Monotone cubics, so the camera never swings past a key. */
export function shot(keys) {
  const n = keys.length, t = keys.map(k => k[0]), V = keys.map(k => [...k[1], ...k[2], k[3]]);
  const M = V.map((_, i) => V[0].map((_, c) => {
    if (i === 0 || i === n - 1) return 0;
    const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i], d0 = (V[i][c] - V[i - 1][c]) / h0, d1 = (V[i + 1][c] - V[i][c]) / h1;
    return d0 * d1 <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  }));
  M[0] = V[0].map((v, c) => .8 * (V[1][c] - v) / (t[1] - t[0])); M[n - 1] = V[n - 1].map((v, c) => .6 * (v - V[n - 2][c]) / (t[n - 1] - t[n - 2]));
  const o = new Array(7);
  return (cam, p) => {
    p = clamp(p, t[0], t[n - 1]); let i = 0; while (i < n - 2 && p > t[i + 1]) i++;
    const h = t[i + 1] - t[i], s = (p - t[i]) / h, s2 = s * s, s3 = s2 * s;
    for (let c = 0; c < 7; c++) o[c] = (2 * s3 - 3 * s2 + 1) * V[i][c] + (s3 - 2 * s2 + s) * h * M[i][c] + (3 * s2 - 2 * s3) * V[i + 1][c] + (s3 - s2) * h * M[i + 1][c];
    cam.position.set(o[0], o[1], o[2]); cam.lookAt(o[3], o[4], o[5]); return o[6];
  };
}

export const NOISE = /* glsl */`
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return s;}
`;

/* the gold line that carries the work from one end of the night to the other */
export function thread(points, radius, segments = 260, near = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uHead: { value: 0 }, uTail: { value: 1 }, uGain: { value: 1 }, uNear: { value: near } },
    vertexShader: `varying float vT,vD;void main(){vT=uv.x;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float uHead,uTail,uGain,uNear;varying float vT,vD;void main(){
      float d=uHead-vT;if(d<0.||d>uTail)discard;float f=1.-d/uTail;
      float a=.12+.88*pow(f,3.)+3.*exp(-d*90.);a*=smoothstep(uNear*.25,uNear+.0001,vD);gl_FragColor=vec4(vec3(1.,.60,.17)*a*2.6*uGain,a);}`,
  });
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 6), mat);
  mesh.frustumCulled = false;
  return { mesh, curve, set(head, gain = 1) { mat.uniforms.uHead.value = head; mat.uniforms.uGain.value = gain; mesh.visible = head > 0 && gain > 0; } };
}
