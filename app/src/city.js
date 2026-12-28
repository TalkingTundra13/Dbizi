// La ciudad: relieve, mar, calles, edificios y árboles, con estética de dibujo.
import * as THREE from 'three';
import C from './city.json';
import { LOW } from './perf.js';

export const INK = '#1c1646';
const VE = 1.15, W = C.x1 - C.x0, D = C.z1 - C.z0;
const cx = W / (C.gw - 1), cz = D / (C.gh - 1);
// x = zona a despejar, y = z, z = intensidad
export const focus = { value: new THREE.Vector3(0, 0, 0) };
export const time = { value: 0 };
// luz, noche, nieve y color de los árboles según la hora, el tiempo y la época
export const env = { amb: { value: new THREE.Vector3(1, 1, 1) }, night: { value: 0 }, snow: { value: 0 }, season: { value: new THREE.Vector4(0, 0, 0, 0) } };

export const limits = [C.x0 + 150, C.z0 + 150, C.x1 - 150, C.z1 - 150];
// niebla del borde: empieza un poco antes del límite y a 2 km ya no se ve nada
export const MIST = `float mist(vec2 p){ vec2 a=vec2(${C.x0.toFixed(1)},${C.z0.toFixed(1)})-p, b=p-vec2(${C.x1.toFixed(1)},${C.z1.toFixed(1)}); vec2 m=max(a,b); float o=max(m.x,m.y); if(o>0.) o=length(max(m,0.)); return smoothstep(-900.,1000.,o); } const vec3 FOG=vec3(.90,.95,.98);`;
export const toWorld = (lat, lon) => [(lon - C.lon0) * C.kx, -(lat - C.lat0) * C.ky];

export function height(x, z) {
  const fx = Math.min(Math.max((x - C.x0) / cx, 0), C.gw - 1.001), fz = Math.min(Math.max((z - C.z0) / cz, 0), C.gh - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * C.gw + i, h = C.h;
  const a = h[k], b = h[k + 1], c = h[k + C.gw], d = h[k + C.gw + 1];
  // misma diagonal que la malla del terreno
  const r = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  return r * 0.1 * VE;
}

function ring(o, s = 0) {
  const r = []; let x = 0, y = 0;
  for (let i = s; i < o.length; i += 2) { x += o[i]; y += o[i + 1]; r.push([x / 2 + C.x0, y / 2 + C.z0]); }
  return r;
}
function item(rings, close) {
  const p = new Path2D(); let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const r of rings) {
    r.forEach(([x, y], i) => { i ? p.lineTo(x, y) : p.moveTo(x, y); a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); });
    if (close) p.closePath();
  }
  return { p, a, b, c, d };
}
const poly = {};
for (const k of ['land', 'wood', 'grass', 'beach', 'pitch', 'ind', 'plaza', 'lake', 'soon']) poly[k] = C[k].map(g => item(g.map(r => ring(r)), true));
// ¿está dentro de la zona «Próximamente»?
const soonRings = C.soon.map(g => ring(g[0]));
export const isSoon = (x, z) => soonRings.some(q => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; });
export const roads = C.roads.map(r => { const q = ring(r, 2); return { k: r[0], w: r[1] / 2, q, ...item([q], false) }; });
const buildings = C.b.map(b => { const q = ring(b, 2); return { h: b[0] / 2, k: b[1], q, ...item([q], true) }; });
// sombra dura de cómic: la huella desplazada
const SX = 0.45, SZ = 0.32;
for (const b of buildings) {
  const s = new Path2D(), dx = b.h * SX, dz = b.h * SZ;
  b.q.forEach(([x, z], i) => {
    const n = b.q[(i + 1) % b.q.length];
    const w = (n[0] - x) * dz - (n[1] - z) * dx; // todos los cuadriláteros con el mismo sentido
    const v = [[x, z], n, [n[0] + dx, n[1] + dz], [x + dx, z + dz]]; if (w < 0) v.reverse();
    v.forEach((p, j) => j ? s.lineTo(...p) : s.moveTo(...p)); s.closePath();
  });
  b.s = s;
}

const ROAD = { 0: ['#fffaf0', 0], 1: ['#ffd9e8', .7], 2: ['#ffffff', .9], 3: ['#ffffff', 1.1], 4: ['#ffe27a', 1.3], 5: ['#ffb74a', 1.5], 6: ['#ff6b8a', 0], 7: ['#5b5490', 0] };
function paint(ctx, rx, rz, rw, rh, detail) {
  const { width: w, height: h } = ctx.canvas, s = w / rw, m = 40;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
  ctx.setTransform(s, 0, 0, h / rh, -rx * s, -rz * h / rh);
  ctx.lineJoin = ctx.lineCap = 'round';
  const vis = l => l.filter(i => i.c > rx - m && i.a < rx + rw + m && i.d > rz - m && i.b < rz + rh + m);
  const land = vis(poly.land);
  const st = (l, c, lw) => { ctx.strokeStyle = c; ctx.lineWidth = lw; l.forEach(i => ctx.stroke(i.p)); };
  const fl = (l, c) => { ctx.fillStyle = c; l.forEach(i => ctx.fill(i.p, 'evenodd')); };
  st(land, '#8ff0ee', 62); st(land, '#ffffff', 24);
  fl(land, '#ffeecb');
  fl(vis(poly.ind), '#e9dcff');
  const g = vis(poly.grass), wd = vis(poly.wood); fl(g, '#b6ec5e'); fl(wd, '#55c868'); if (detail) { st(g, '#8fd13f', .8); }
  st(land, INK, detail ? 1.4 : 3);
  const lk = vis(poly.lake); st(lk, '#ffffff', 5); fl(lk, '#22c7e3'); st(lk, INK, detail ? 1 : 2);
  const be = vis(poly.beach); fl(be, '#ffd34f'); st(be, '#ffb52e', 2);
  fl(vis(poly.plaza), '#ffd9e8');
  const pi = vis(poly.pitch); fl(pi, '#2fd08a'); st(pi, '#ffffff', 1.2);
  const rd = vis(roads);
  const min = detail ? 0 : 1;
  for (const r of rd) if (r.k >= min && ROAD[r.k][1]) { ctx.strokeStyle = r.k >= 4 ? '#d9753b' : '#c9a98a'; ctx.lineWidth = r.w + ROAD[r.k][1] * (detail ? 1 : 2.4); ctx.stroke(r.p); }
  for (const r of rd) if (r.k >= min) { ctx.strokeStyle = ROAD[r.k][0]; ctx.lineWidth = r.k === 7 ? 3 : r.w; ctx.stroke(r.p); }
  if (detail) {
    ctx.setLineDash([3, 4]); ctx.lineCap = 'butt';
    for (const r of rd) if (r.k >= 2 && r.k <= 5) { ctx.strokeStyle = r.k >= 4 ? '#fff' : '#d8d2ee'; ctx.lineWidth = .35; ctx.stroke(r.p); }
    ctx.setLineDash([]);
  }
  const b = vis(buildings);
  ctx.fillStyle = 'rgba(60,30,120,.26)';
  for (const i of b) ctx.fill(i.s, 'nonzero');
  fl(b, '#e8c9a8');
  const so = vis(poly.soon); fl(so, 'rgba(18,11,56,.8)');
  ctx.setLineDash([26, 20]); st(so, '#ffd21f', detail ? 3 : 7); ctx.setLineDash([]);
}

const tileVS = `varying vec2 vUv; varying vec3 vN; varying vec2 vP; void main(){ vUv=uv; vN=normal; vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const tileFS = `uniform sampler2D map, det; uniform vec4 rect; uniform vec3 amb; uniform float snow; varying vec2 vUv; varying vec3 vN; varying vec2 vP; ${MIST}
void main(){ vec4 c=texture2D(map,vUv); vec2 d=(vP-rect.xy)/rect.zw;
 if(rect.z>0.&&d.x>.01&&d.y>.01&&d.x<.99&&d.y<.99) c=texture2D(det,vec2(d.x,1.-d.y));
 if(c.a<.5) discard;
 float l=dot(normalize(vN),normalize(vec3(-.55,.75,-.35)));
 float s=l<.42?.80:(l<.60?.91:1.0);
 gl_FragColor=vec4(mix(mix(c.rgb/c.a,vec3(.97,.98,1.),snow*.62)*mix(vec3(.82,.80,1.06),vec3(1.),(s-.7)/.3),FOG,mist(vP))*amb,1.); }`;

export function buildCity(scene, big) {
  const NX = 3, NZ = 3, px = LOW ? 1024 : big ? 3072 : 2048, DT = LOW ? 1024 : 2048;
  const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = LOW ? 1 : 4; return t; };
  const once = (t, c) => { t.onUpdate = () => { c.width = c.height = 1; }; return t; }; // una vez en la gráfica, el lienzo sobra: libera más de 100 MB
  // --- parche de detalle alrededor de la estación enfocada
  const dc = document.createElement('canvas'); dc.width = dc.height = DT;
  const dctx = dc.getContext('2d', { willReadFrequently: true }), det = tex(dc), rect = { value: new THREE.Vector4(0, 0, 0, 0) };
  const setDetail = (x, z) => {
    const R = 420; if (rect.value.z && Math.hypot(rect.value.x + R / 2 - x, rect.value.y + R / 2 - z) < 60) return;
    paint(dctx, x - R / 2, z - R / 2, R, R, true); rect.value.set(x - R / 2, z - R / 2, R, R); det.needsUpdate = true;
  };
  // --- terreno
  const nrm = (i, j) => {
    const h = (a, b) => C.h[Math.min(Math.max(b, 0), C.gh - 1) * C.gw + Math.min(Math.max(a, 0), C.gw - 1)] * .1 * VE;
    return new THREE.Vector3((h(i - 1, j) - h(i + 1, j)) / cx / 2, 1, (h(i, j - 1) - h(i, j + 1)) / cz / 2).normalize();
  };
  for (let tj = 0; tj < NZ; tj++) for (let ti = 0; ti < NX; ti++) {
    const i0 = Math.round(ti * (C.gw - 1) / NX), i1 = Math.round((ti + 1) * (C.gw - 1) / NX), j0 = Math.round(tj * (C.gh - 1) / NZ), j1 = Math.round((tj + 1) * (C.gh - 1) / NZ);
    const c = document.createElement('canvas'); c.width = c.height = px;
    paint(c.getContext('2d', { willReadFrequently: true }), C.x0 + i0 * cx, C.z0 + j0 * cz, (i1 - i0) * cx, (j1 - j0) * cz, false);
    const P = [], U = [], N = [], I = [], n = i1 - i0 + 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      P.push(C.x0 + i * cx, C.h[j * C.gw + i] * .1 * VE, C.z0 + j * cz); U.push((i - i0) / (i1 - i0), 1 - (j - j0) / (j1 - j0)); N.push(...nrm(i, j));
      if (i < i1 && j < j1) { const a = (j - j0) * n + i - i0; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    scene.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: once(tex(c), c) }, det: { value: det }, rect, amb: env.amb, snow: env.snow }, vertexShader: tileVS, fragmentShader: tileFS })));
  }
  // --- canto de la maqueta
  const bp = [], bc = [], side = (i, j, i2, j2) => {
    const a = [C.x0 + i * cx, C.h[j * C.gw + i] * .1 * VE, C.z0 + j * cz], b = [C.x0 + i2 * cx, C.h[j2 * C.gw + i2] * .1 * VE, C.z0 + j2 * cz], sea = a[1] < 1.5 && b[1] < 1.5;
    if (sea) a[1] = b[1] = 0;
    const band = (t0, t1, col) => { const y = (p, t) => p[1] * (1 - t) - 60 * t, k = new THREE.Color().set(col); for (const [p, t] of [[a, t0], [a, t1], [b, t0], [b, t0], [a, t1], [b, t1]]) { bp.push(p[0], y(p, t), p[2]); bc.push(k.r, k.g, k.b); } };
    if (!sea) band(0, 1, '#a4d65a');
  };
  for (let i = 0; i < C.gw - 1; i++) { side(i, 0, i + 1, 0); side(i, C.gh - 1, i + 1, C.gh - 1); }
  for (let j = 0; j < C.gh - 1; j++) { side(0, j, 0, j + 1); side(C.gw - 1, j, C.gw - 1, j + 1); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  const edge = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); scene.add(new THREE.Mesh(sg, edge));
  // --- edificios
  const WALL = ['#fff3d6', '#ffd9a0', '#ffb59e', '#ffd0dc', '#fbe58a', '#c9ecff', '#e4d4ff', '#ffe9ef', '#c8f2d4'], ROOF = ['#ff7a59', '#f2603f', '#ff9361', '#e9553f', '#ff8a7a', '#7d6fd6'];
  const hx = s => { const v = parseInt(s.slice(1), 16); return [v >> 16, v >> 8 & 255, v & 255]; };
  const NCX = 6, NCZ = 6, chunks = Array.from({ length: NCX * NCZ }, () => ({ P: [], N: [], K: [], U: [], M: [], LP: [], LV: [], LM: [] }));
  buildings.forEach((b, n) => {
    const mx = (b.a + b.c) / 2, mz = (b.b + b.d) / 2, base = height(mx, mz), q = b.q, rad = Math.hypot(b.c - b.a, b.d - b.b) * .38;
    const ch = chunks[Math.min(NCZ - 1, Math.max(0, (mz - C.z0) / D * NCZ | 0)) * NCX + Math.min(NCX - 1, Math.max(0, (mx - C.x0) / W * NCX | 0))];
    const so = isSoon(mx, mz), dk = c => so ? [c[0] * .24 + 14 | 0, c[1] * .2 + 10 | 0, c[2] * .32 + 42 | 0] : c;
    const w = dk(hx(b.k === 1 ? '#8ff3ff' : b.k === 2 ? '#fff0c9' : WALL[(n * 7 + (n >> 3)) % WALL.length])), r = dk(hx(b.k === 1 ? '#d8fdff' : b.k === 3 ? '#8fd8e8' : ROOF[(n * 5 + (n >> 2)) % ROOF.length]));
    const v = (x, z, y, nx, ny, nz, k, u) => { ch.P.push(x, base, z); ch.N.push(nx * 127, ny * 127, nz * 127); ch.K.push(...k, b.k === 1 ? 128 : so ? 200 : 255); ch.U.push(u, y); ch.M.push(mx, mz, rad); };
    const ln = (x, z, y) => { if (LOW) return; ch.LP.push(x, base, z); ch.LV.push(y); ch.LM.push(mx, mz, rad); };
    let ar = 0; q.forEach((p, i) => { const s = q[(i + 1) % q.length]; ar += p[0] * s[1] - s[0] * p[1]; }); const sg = ar > 0 ? 1 : -1;
    q.forEach((p, i) => {
      const s = q[(i + 1) % q.length], L = Math.hypot(s[0] - p[0], s[1] - p[1]) || 1, nx = (s[1] - p[1]) / L * sg, nz = -(s[0] - p[0]) / L * sg, uw = Math.max(1, Math.round(L / 3.4));
      const A = [p[0], p[1], 0], B = [s[0], s[1], uw];
      for (const [e, y] of [[A, -5], [B, -5], [A, b.h], [A, b.h], [B, -5], [B, b.h]]) v(e[0], e[1], y, nx, 0, nz, w, e[2]);
      ln(p[0], p[1], b.h); ln(s[0], s[1], b.h); ln(p[0], p[1], 0); ln(p[0], p[1], b.h);
    });
    const vs = q.map(p => new THREE.Vector2(...p));
    for (const f of THREE.ShapeUtils.triangulateShape(vs, [])) for (const i of f) v(q[i][0], q[i][1], b.h, 0, 1, 0, r, -1);
  });
  const squash = `uniform vec3 uF; float sq(vec3 c){ return mix(1.,smoothstep(34.,80.,distance(c.xy,uF.xy)-c.z),uF.z); }`;
  const bm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uF: focus, amb: env.amb, night: env.night, snow: env.snow }, vertexShader: `${squash} attribute vec4 col; attribute vec3 mid; varying vec4 vC; varying vec3 vN; varying vec2 vU;
    void main(){ vC=col; vN=normal; vU=uv; vec3 p=position; float k=sq(mid); p.y+=uv.y*k-(1.-k)*9.; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 amb; uniform float night, snow; varying vec4 vC; varying vec3 vN; varying vec2 vU; void main(){ vec3 c=vC.rgb, em=vec3(0.); float ek=0.; if(vU.x<0.&&vC.a>.9) c=mix(c,vec3(.97,.98,1.),snow*.8); float l=dot(normalize(vN),normalize(vec3(-.6,.7,.45)));
      if(vU.x>=0.){ c*= l>.35?vec3(1.):(l>-.1?vec3(.90,.86,.96):vec3(.74,.68,.90));
        if(vC.a>${LOW ? '9.' : '.7'}){ vec2 f=vec2(fract(vU.x),fract(vU.y/3.1)); float d=max(fwidth(vU.x),fwidth(vU.y/3.1)); float k=smoothstep(.45,.12,d);
          vec2 q=abs(f-vec2(.5,.52)); float o=step(q.x,.27)*step(q.y,.34)*step(0.,vU.y), i=step(q.x,.2)*step(q.y,.28)*step(0.,vU.y);
          vec3 g=mix(vec3(.36,.78,.96),vec3(.86,.98,1.),step(.62,f.x*.6+f.y*.7)); if(vC.a<.9){ float n=fract(sin(dot(floor(vec2(vU.x,vU.y/3.1)),vec2(12.9,78.2)))*43758.5); g=n>.62?vec3(1.,.80,.30):vec3(.13,.10,.30); } if(vC.a>.9&&night>.02){ float n=fract(sin(dot(floor(vec2(vU.x,vU.y/3.1)),vec2(12.9,78.2))+c.r*7.)*43758.5); ek=step(.52,n)*i*k*night; em=vec3(1.,.80,.34); g=mix(g,vec3(.30,.36,.62),night); } c=mix(c,mix(c*.62,g,i),o*k); }
        else if(vC.a<.6){ c=mix(c,vec3(1.),.35*step(.86,fract(vU.x*1.2+vU.y*.2))); } }
      gl_FragColor=vec4(mix(c*amb,em,ek),1.); }` });
  const lineOp = { value: .5 };
  const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uF: focus, o: lineOp }, vertexShader: `${squash} attribute float v; attribute vec3 mid; void main(){ vec3 p=position; float k=sq(mid); p.y+=v*k-(1.-k)*9.; vec4 m=modelViewMatrix*vec4(p,1.); m.xyz*=.9992; gl_Position=projectionMatrix*m; }`, fragmentShader: `uniform float o; void main(){ gl_FragColor=vec4(.11,.086,.275,o);} ` });
  for (const c of chunks) if (c.P.length) {
    const g = new THREE.BufferGeometry(), f = (k, A, n, z) => g.setAttribute(k, new THREE.BufferAttribute(new A(c[z]), n, A !== Float32Array));
    f('position', Float32Array, 3, 'P'); f('normal', Int8Array, 3, 'N'); f('col', Uint8Array, 4, 'K'); f('uv', Float32Array, 2, 'U'); f('mid', Float32Array, 3, 'M');
    g.computeBoundingSphere(); g.boundingSphere.radius += 80; scene.add(new THREE.Mesh(g, bm));
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(c.LP, 3)); e.setAttribute('v', new THREE.Float32BufferAttribute(c.LV, 1)); e.setAttribute('mid', new THREE.Float32BufferAttribute(c.LM, 3));
    if (c.LP.length) { e.computeBoundingSphere(); e.boundingSphere.radius += 80; scene.add(new THREE.LineSegments(e, lm)); }
  }

  // --- árboles
  const tp = [], tn = [], tc = [];
  const add = (g, col) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); tp.push(...g.attributes.position.array); tn.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) tc.push(...col); };
  add(new THREE.CylinderGeometry(.7, .9, 5, 5, 1, true).translate(0, 2, 0), [.55, .3, .2]); add(new THREE.IcosahedronGeometry(4.6, 0).scale(1, 1.15, 1).translate(0, 8.4, 0), [1, 1, 1]);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(tn, 3)); tg.setAttribute('tc', new THREE.Float32BufferAttribute(tc, 3));
  const tm = new THREE.ShaderMaterial({ uniforms: { uF: focus, amb: env.amb, snow: env.snow, sea: env.season }, vertexShader: `${squash} uniform vec4 sea; uniform float snow; attribute vec3 tc; attribute vec3 ic; varying vec3 vC; varying float l; void main(){ vC=tc.r>.9?ic:tc; if(tc.r>.9){ float hh=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,4.1414)))*43758.5453); float lum=dot(ic,vec3(.3,.6,.1)); if(hh<sea.w) vC=sea.rgb*(.55+lum*.7); if(normal.y>.25) vC=mix(vC,vec3(.97,.98,1.),snow*.85); } l=dot(normalize(normal),normalize(vec3(-.6,.7,.45)));
    vec4 o=instanceMatrix*vec4(0.,0.,0.,1.); vec4 p=instanceMatrix*vec4(position,1.); p.xyz=mix(o.xyz,p.xyz,smoothstep(.3,.9,sq(vec3(o.xz,0.)))); gl_Position=projectionMatrix*modelViewMatrix*p; }`,
    fragmentShader: `uniform vec3 amb; varying vec3 vC; varying float l; void main(){ gl_FragColor=vec4(vC*(l>.45?vec3(1.12):(l>-.05?vec3(.93):vec3(.70,.72,.86)))*amb,1.);} ` });
  const G = [[.24, .74, .36], [.36, .82, .34], [.16, .64, .42], [.55, .86, .28], [.12, .58, .38]], tb = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < C.trees.length; i += LOW ? 8 : 2) tb[Math.min(3, C.trees[i] / W * 4 | 0) + 4 * Math.min(1, C.trees[i + 1] / D * 2 | 0)].push(C.trees[i] + C.x0, C.trees[i + 1] + C.z0);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const l of tb) {
    const n = l.length / 2; if (!n) continue; const g = tg.clone(), k = new Float32Array(n * 3), im = new THREE.InstancedMesh(g, tm, n);
    for (let i = 0; i < n; i++) { const x = l[i * 2], z = l[i * 2 + 1], s = .75 + (i * 37 % 100) / 130; m4.compose(new THREE.Vector3(x, height(x, z) - .5, z), qt.setFromAxisAngle(up, i), new THREE.Vector3(s, s * (.9 + (i * 13 % 10) / 25), s)); im.setMatrixAt(i, m4); const q = isSoon(x, z) ? .3 : 1; k.set(G[i * 7 % 5].map((v, j) => v * q + (q < 1 ? [.03, .02, .14][j] : 0)), i * 3); }
    g.setAttribute('ic', new THREE.InstancedBufferAttribute(k, 3)); im.computeBoundingSphere(); scene.add(im);
  }
  return { setDetail, lineOp, edge };
}

// Posición y orientación de una estación respecto a la calle más cercana, y ruta para salir pedaleando.
const rideable = roads.filter(r => r.k >= 1 && r.k <= 4);
export function siteOf(x, z) {
  let best = { d: 1e9 };
  for (const r of rideable) {
    if (x < r.a - 90 || x > r.c + 90 || z < r.b - 90 || z > r.d + 90) continue;
    for (let i = 0; i + 1 < r.q.length; i++) {
      const [ax, az] = r.q[i], [bx, bz] = r.q[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z) + (r.k === 1 ? 6 : 0);
      if (d < best.d) best = { d, r, i, px, pz, ux: dx / Math.sqrt(L), uz: dz / Math.sqrt(L) };
    }
  }
  if (best.d > 1e8) best = { px: x, pz: z + 12, ux: 1, uz: 0, r: null };
  const { px, pz } = best; let { ux, uz } = best, nx = uz, nz = -ux;
  if ((px - x) * nx + (pz - z) * nz < 0) { nx = -nx; nz = -nz; }
  const gap = Math.max(11, Math.min(20, Math.hypot(px - x, pz - z)));
  const path = [[px, pz]];
  if (best.r) {
    let q = best.r.q, i = best.i + 1, dir = 1, len = 0; const seen = new Set([best.r]);
    while (len < 130) {
      const p = q[i];
      if (!p) {
        const e = path[path.length - 1], b4 = path[path.length - 2] || [px - ux, pz - uz]; let nb = null, sc = -.3;
        for (const r of rideable) if (!seen.has(r)) for (const end of [0, r.q.length - 1]) if (Math.hypot(r.q[end][0] - e[0], r.q[end][1] - e[1]) < 2) {
          const o = r.q[end ? end - 1 : 1], c = ((o[0] - e[0]) * (e[0] - b4[0]) + (o[1] - e[1]) * (e[1] - b4[1])) / (Math.hypot(o[0] - e[0], o[1] - e[1]) * Math.hypot(e[0] - b4[0], e[1] - b4[1]) || 1);
          if (c > sc) { sc = c; nb = [r, end]; }
        }
        if (!nb) break; seen.add(nb[0]); q = nb[0].q; dir = nb[1] ? -1 : 1; i = nb[1] ? q.length - 2 : 1; continue;
      }
      const e = path[path.length - 1], l = Math.hypot(p[0] - e[0], p[1] - e[1]); if (l > 1) { path.push(p); len += l; } i += dir;
    }
    if (path.length < 2) path.push([px + ux * 60, pz + uz * 60]);
  } else path.push([px + 60, pz]);
  return { x: px - nx * gap, z: pz - nz * gap, ux, uz, nx, nz, path };
}
