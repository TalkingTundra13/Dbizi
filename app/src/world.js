// Decorado alrededor de la ciudad: 45 km de costa y montes reales que se pierden en el cielo.
import * as THREE from 'three';
import WD from './world.json';
import C from './city.json';
import { LOW } from './perf.js';
import { env, time, height, toWorld, MIST } from './city.js';

const { ax, az, h } = WD, nx = ax.length, nz = az.length, VE = 1.15;
const inside = (x, z) => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1;
const cell = (a, v) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
export function surface(x, z) { // altura del suelo en cualquier punto
  if (inside(x, z)) return height(x, z); if (x <= ax[0] || x >= ax[nx - 1] || z <= az[0] || z >= az[nz - 1]) return 2;
  const i = cell(ax, x), j = cell(az, z), u = (x - ax[i]) / (ax[i + 1] - ax[i]), v = (z - az[j]) / (az[j + 1] - az[j]), k = j * nx + i;
  return ((h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * v) * VE;
}
export const TOWNS = [['Errenteria', 43.311, -1.9, 1000], ['Oiartzun', 43.3, -1.86, 700], ['Irun', 43.337, -1.789, 1500], ['Hondarribia', 43.366, -1.797, 800], ['Hendaia', 43.36, -1.772, 1000], ['Donibane Lohizune', 43.387, -1.66, 1200], ['Biarritz', 43.478, -1.555, 1900], ['Baiona', 43.49, -1.475, 1900], ['Orio', 43.277, -2.126, 480], ['Zarautz', 43.282, -2.17, 950], ['Getaria', 43.302, -2.204, 330], ['Zumaia', 43.295, -2.255, 600], ['Deba', 43.293, -2.353, 420], ['Tolosa', 43.135, -2.078, 900], ['Andoain', 43.22, -2.022, 700], ['Azpeitia', 43.183, -2.265, 750], ['Eibar', 43.184, -2.472, 850], ['Beasain', 43.05, -2.2, 800], ['Lesaka', 43.247, -1.704, 420], ['Elizondo', 43.145, -1.515, 420]];
const HAZE = `uniform vec2 hz; varying vec3 vq;\n#define vd length(vq)\n float haze(){ return 1.-smoothstep(hz.x,hz.y,vd); }`;
export function buildWorld(scene) {
  const hz = { value: new THREE.Vector2(12000, 34000) }, g0 = new THREE.Group(); scene.add(g0);
  const mat = (vs, fs, u = {}, o = {}) => new THREE.ShaderMaterial({ transparent: true, uniforms: { hz, amb: env.amb, snow: env.snow, night: env.night, t: time, ...u }, vertexShader: vs, fragmentShader: `uniform vec3 amb; uniform float snow,night,t; ${MIST} ${HAZE}${fs}`, ...o });
  const put = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; g0.add(o); return o; };
  const VS = `varying vec3 vq; varying vec2 p; void main(){ p=position.xz; vec4 m=modelViewMatrix*vec4(position,1.); vq=m.xyz; gl_Position=projectionMatrix*m; }`;
  // mar cercano, con olas
  const x0 = ax[0], x1 = ax[nx - 1], z0 = az[0], z1 = az[nz - 1], W = x1 - x0, D = z1 - z0;
  put(new THREE.PlaneGeometry(W, D, 8, 8).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), mat(VS, `varying vec2 p; float h(vec2 a){return fract(sin(dot(a,vec2(12.9,78.2)))*43758.5);}
    void main(){ vec3 c=vec3(.13,.78,.89); float b=sin(p.x*.004+sin(p.y*.006+t*.15))+sin(p.y*.007-t*.1); c=mix(c,vec3(.07,.68,.86),step(.5,b)*smoothstep(26000.,9000.,vd));
     ${LOW ? 'gl_FragColor=vec4(mix(c,FOG,mist(p))*amb,haze()); return;' : ''}
     vec2 s=vec2(150.,62.); vec2 q=p; q.x+=t*6.; float r=floor(q.y/s.y); q.x+=h(vec2(r,3.))*s.x; vec2 id=vec2(floor(q.x/s.x),r); vec2 f=(fract(q/s)-.5)*s;
     float w=22.+14.*h(id); float y=f.y-6.*abs(sin(f.x*.11)); float a=step(abs(f.x),w*(.6+.4*sin(t+h(id)*6.3)))*step(.45,h(id+7.));
     float aa=max(fwidth(f.y),.4); float l=(1.-smoothstep(2.,2.+aa,abs(y)))*a*smoothstep(14.,3.,aa); c=mix(c,vec3(1.),l*.9); gl_FragColor=vec4(mix(c,FOG,mist(p))*amb,haze()); }`), -2);
  // costa y pueblos: rojo = tierra, rojo+verde = pueblo, verde = espuma, azul = agua clara
  const cv = document.createElement('canvas'), N = LOW ? 1024 : 2048; cv.width = cv.height = N; const c = cv.getContext('2d', { willReadFrequently: true }); c.setTransform(N / W, 0, 0, N / D, -x0 * N / W, -z0 * N / D);
  const land = new Path2D(); for (const g of WD.near) for (const r of g) { let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; i ? land.lineTo(x * 10, y * 10) : land.moveTo(x * 10, y * 10); } land.closePath(); }
  c.lineJoin = 'round'; c.strokeStyle = '#0000ff'; c.lineWidth = 420; c.stroke(land); c.strokeStyle = '#00ff00'; c.lineWidth = 190; c.stroke(land); c.fillStyle = '#ff0000'; c.fill(land, 'evenodd');
  c.save(); c.clip(land, 'evenodd'); c.fillStyle = '#ffff00'; for (const [, la, lo, r] of TOWNS) { const [x, z] = toWorld(la, lo); c.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.283, q = r * (.78 + .3 * Math.abs(Math.sin(i * 2.7 + la * 99))); c.lineTo(x + Math.cos(a) * q, z + Math.sin(a) * q); } c.fill(); } c.restore();
  const tex = new THREE.CanvasTexture(cv); tex.onUpdate = () => { cv.width = cv.height = 1; }; tex.anisotropy = 4;
  const V = [], I = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = ax[i], z = az[j], e = x >= C.x0 - 1 && x <= C.x1 + 1 && z >= C.z0 - 1 && z <= C.z1 + 1; V.push(x, e ? height(x, z) : h[j * nx + i] * VE, z); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { if (inside((ax[i] + ax[i + 1]) / 2, (az[j] + az[j + 1]) / 2)) continue; const a = j * nx + i; I.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); rg.setIndex(I); rg.computeVertexNormals();
  put(rg, mat(`varying vec3 vq; varying vec3 q, n; void main(){ q=position; n=normal; vec4 m=modelViewMatrix*vec4(position,1.); vq=m.xyz; gl_Position=projectionMatrix*m; }`, `varying vec3 q, n; uniform sampler2D map; uniform vec4 box, sea;
    float h(vec2 a){return fract(sin(dot(a,vec2(12.9898,78.233)))*43758.5453);} float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
    void main(){ vec4 m=texture2D(map,vec2((q.x-box.x)/box.z,1.-(q.z-box.y)/box.w)); if(m.a<.5) discard; m.rgb/=m.a; vec3 c;
      if(m.r<.5) c=m.g>.5?vec3(1.):vec3(.56,.94,.93);
      else { float a=${LOW ? 'ns(q.xz/900.), b=ns(q.xz/620.+40.)' : 'ns(q.xz/900.)*.6+ns(q.xz/330.)*.4, b=ns(q.xz/620.+40.)'}; c=vec3(.714,.925,.369); if(b>.47&&q.y<340.) c=vec3(1.,.933,.796); if(a>.56-q.y/1500.) c=mix(vec3(.333,.784,.408),sea.rgb*.9,sea.w*.35*step(.6,h(floor(q.xz/260.))));
        if(m.g>.5){ vec2 k=q.xz/85.,i=floor(k),f=abs(fract(k)-.5); c=vec3(1.,.933,.796); float s=h(i); if(max(f.x,f.y)<.36&&s>.18) c=s>.8?vec3(.49,.435,.84):(s>.5?vec3(1.,.48,.35):vec3(.95,.38,.25)); if(night>.02&&s>.55&&max(f.x,f.y)<.2){ gl_FragColor=vec4(mix(mix(c*amb,vec3(1.,.8,.35),night*.85),FOG*amb,mist(q.xz)),haze()); return; } }
        vec2 e=min(q.xz-box.xy,box.xy+box.zw-q.xz); c=mix(vec3(.714,.925,.369),c,smoothstep(0.,9000.,min(e.x,e.y))*smoothstep(420000.,110000.,vd)); c=mix(c,vec3(.97,.98,1.),snow*.62);
        float l=dot(normalize(n),normalize(vec3(-.55,.75,-.35))); c*=l<.42?vec3(.80,.79,.92):(l<.60?vec3(.91,.90,.97):vec3(1.)); }
      gl_FragColor=vec4(mix(c,FOG,mist(q.xz))*amb,haze()); }`, { map: { value: tex }, box: { value: new THREE.Vector4(x0, z0, W, D) }, sea: env.season }), -1);
  return { tick(dist) { hz.value.set(Math.max(12000, dist * 2.6), Math.max(34000, dist * 6)); return hz.value.y; } };
}
