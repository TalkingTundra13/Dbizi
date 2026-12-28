// Construye la ciudad 3D a partir de los JSON de datos. Unidades: metros. x = este, z = sur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const U = { // uniformes compartidos por todos los materiales
  uT: { value: 0 }, uNight: { value: 0 }, uFocus: { value: 1 }, uSel: { value: -1 },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uLuz: { value: null }, uCalor: { value: null }, uCal: { value: 0 }, uA: { value: new THREE.Vector4() }
};
const V3 = THREE.Vector3, C = s => new THREE.Color(s);
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const pares = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
const dentro = (ps, x, z) => { let c = false; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) { const [a, b] = ps[i], [d, e] = ps[j]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };

const RUIDO = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08;}`;

export function crearMundo(D, movil) {
  const g = new THREE.Group(), M = { g };
  // ---------- relieve
  const T = D.terreno[0], filas = D.terreno.slice(1), W = (T.nx - 1) * T.s, Hh = (T.nz - 1) * T.s;
  U.uA.value.set(T.x0, T.z0, W, Hh); const cc0 = document.createElement('canvas'); cc0.width = 512; cc0.height = Math.round(512 * Hh / W); M.calor = new THREE.CanvasTexture(cc0); M.calor.flipY = false; M.calor.colorSpace = THREE.SRGBColorSpace; U.uCalor.value = M.calor;
  const H = new Float32Array(T.nx * T.nz), cm = new Uint8Array(T.nx * T.nz * 4);
  filas.forEach((r, i) => r.h.forEach((v, j) => { const k = i * T.nx + j; H[k] = v; cm[k * 4] = r.c[j]; cm[k * 4 + 1] = Math.min(255, r.b[j]); cm[k * 4 + 3] = 255; }));
  const alt = (x, z) => {
    const a = Math.min(T.nx - 1.001, Math.max(0, (x - T.x0) / T.s)), b = Math.min(T.nz - 1.001, Math.max(0, (z - T.z0) / T.s));
    const i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * T.nx + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + T.nx] * (1 - u) + H[k + T.nx + 1] * u) * v;
  };
  const S = D.suelo, vias = S.filter(o => o.k === 'via'), usos = S.filter(o => o.k === 'uso'), aguas = S.filter(o => o.k === 'agua'), puentes = S.filter(o => o.k === 'puente').map(o => ({ ...o, q: pares(o.p) }));
  const est = D.estaciones, cercaEst = (x, z, d) => est.some(e => Math.abs(e.x - x) < d && Math.abs(e.z - z) < d);
  const tabl = S.filter(o => o.k === 'tablero').map(o => { const q = pares(o.p); return { q, w: o.w, y: Math.max(alt(...q[0]), alt(...q.at(-1))) + .35, bb: [Math.min(...q.map(p => p[0])) - 9, Math.min(...q.map(p => p[1])) - 9, Math.max(...q.map(p => p[0])) + 9, Math.max(...q.map(p => p[1])) + 9] }; });
  const enTab = (x, z) => tabl.find(t => x > t.bb[0] && x < t.bb[2] && z > t.bb[1] && z < t.bb[3] && t.q.some((a, i) => { const b = t.q[i + 1]; if (!b) return 0; const ux = b[0] - a[0], uz = b[1] - a[1], l = ux * ux + uz * uz || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / l)); return Math.hypot(x - a[0] - ux * k, z - a[1] - uz * k) < t.w / 2; }));
  const TAB = 6.1; // cota del tablero de los puentes
  const enPuente = (x, z) => puentes.some(p => dentro(p.q, x, z));
  const suelo = (x, z) => { if (enPuente(x, z)) return TAB; const t = enTab(x, z); return t ? t.y : alt(x, z); };
  const mojado = (x, z) => aguas.some(a => dentro(a.q ??= pares(a.p[0]), x, z) && !a.p.slice(1).some(h => dentro(pares(h), x, z)));
  Object.assign(M, { alt, suelo, vias, enPuente, est });

  // ---------- pintura del suelo
  const COL = { garden: '#93a765', grass: '#9cb06a', park: '#93aa62', village_green: '#9cb06a', flowerbed: '#a8a05f', recreation_ground: '#b9b08e', meadow: '#a7b56f', farmland: '#b3b27a', wood: '#5f7d48', forest: '#5f7d48', scrub: '#83985a', shrubbery: '#83985a', heath: '#8f9a63', grassland: '#a2b26c', bare_rock: '#a59b88', shingle: '#b5aa95', pedestrian: '#d8cbb6', plaza: '#dccfb9', pitch: '#5f9a78', playground: '#d9a066', track: '#c06a4a', school: '#cfc6b4', cemetery: '#b7b9a0', grave_yard: '#b7b9a0', beach: '#ead7ab', breakwater: '#a89e8c', agua: '#5fa9b0' };
  const caja2 = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
  S.forEach(o => { if (o.k !== 'puente') o.bx = caja2(o.k === 'agua' ? o.p[0] : o.p); }); D.edificios.forEach(o => o.bx = caja2(o.p[0])); const trenes = S.filter(o => o.k === 'tren'), viasT = vias, usosT = usos, aguasT = aguas;
  const pinta = (w, X, Z, WW, HH, det, t0) => {
    const ve = o => o.bx[2] > X - 25 && o.bx[0] < X + WW + 25 && o.bx[3] > Z - 25 && o.bx[1] < Z + HH + 25, vias = viasT.filter(ve), usos = usosT.filter(ve), aguas = aguasT.filter(ve);
    const cv = t0 ? t0.image : document.createElement('canvas'); cv.width = w; cv.height = Math.round(w * HH / WW);
    const c = cv.getContext('2d'), k = w / WW; c.setTransform(k, 0, 0, k, -X * k, -Z * k); c.lineJoin = 'round';
    const tra = (p, cierra) => { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); if (cierra) c.closePath(); };
    c.fillStyle = '#9aa96c'; c.fillRect(X, Z, WW, HH);
    const casa = new Path2D(); D.edificios.filter(ve).forEach(o => o.p.forEach(r => { casa.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) casa.lineTo(r[i], r[i + 1]); casa.closePath(); }));
    c.strokeStyle = c.fillStyle = '#c9c0af'; c.lineWidth = 30; c.stroke(casa); c.fill(casa);
    usos.forEach(o => { c.fillStyle = COL[o.c] || '#c9c0af'; c.beginPath(); tra(o.p, 1); c.fill(); if (det && o.c === 'pitch') { c.strokeStyle = '#ffffffb0'; c.lineWidth = .25; c.stroke(); } });
    if (det) { c.save(); c.shadowColor = 'rgba(40,32,30,.75)'; c.shadowBlur = 5 * k; c.fillStyle = '#8d8577'; c.fill(casa); c.restore(); }
    const peat = { footway: 1, pedestrian: 1, cycleway: 1, path: 1, steps: 1, track: 1 }, via = (f, color, extra) => { c.strokeStyle = color; vias.filter(f).forEach(o => { c.lineWidth = o.w + extra; c.beginPath(); tra(o.p); c.stroke(); }); };
    c.lineCap = 'round';
    via(o => peat[o.c] && o.s !== 'crosswalk' && o.c !== 'cycleway', '#ddd3c0', 0);
    via(o => o.c === 'steps', '#b9ad99', 0);
    via(o => !peat[o.c], '#d9d0c0', 5); via(o => !peat[o.c], '#b5aea2', .5);
    via(o => !peat[o.c], '#6f7075', 0);
    via(o => o.c === 'cycleway' && o.s !== 'crosswalk', '#b5604a', 0);
    if (det) {
      c.lineCap = 'butt'; c.setLineDash([2.5, 4]); c.strokeStyle = '#f1ede2b0'; c.lineWidth = .18;
      vias.filter(o => /secondary|tertiary/.test(o.c)).forEach(o => { c.beginPath(); tra(o.p); c.stroke(); });
      c.setLineDash([.5, .5]); c.strokeStyle = '#f5f2ea'; c.lineWidth = 3.4;
      vias.filter(o => o.s === 'crosswalk').forEach(o => { c.beginPath(); tra(o.p); c.stroke(); }); c.setLineDash([]);
    }
    trenes.filter(ve).forEach(o => { c.lineCap = 'butt'; c.strokeStyle = '#857b70'; c.lineWidth = 5; c.beginPath(); tra(o.p); c.stroke(); if (det) { c.strokeStyle = '#5d554d'; c.setLineDash([.3, .5]); c.lineWidth = 2.4; c.stroke(); c.setLineDash([]); } c.strokeStyle = '#4b4744'; c.lineWidth = .35; c.stroke(); });
    if (det) { // nombres de calle sobre el asfalto
      const mejor = {}; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 4.6px "Sofia Sans Condensed",sans-serif';
      vias.filter(o => o.n && !/^GR|saihes/.test(o.n)).forEach(o => { for (let i = 0; i + 3 < o.p.length; i += 2) { const [a, b, d, e] = o.p.slice(i, i + 4), l = Math.hypot(d - a, e - b), x = (a + d) / 2, z = (b + e) / 2; if (x < X || x > X + WW || z < Z || z > Z + HH) continue; if (!mejor[o.n] || mejor[o.n].l < l) mejor[o.n] = { l, x, z, r: Math.atan2(e - b, d - a) }; } });
      Object.entries(mejor).forEach(([n, m]) => { if (m.l < 12) return; let r = m.r; if (r > Math.PI / 2) r -= Math.PI; if (r < -Math.PI / 2) r += Math.PI; c.save(); c.translate(m.x, m.z); c.rotate(r); c.fillStyle = '#fffdf5e8'; c.fillText(n.toUpperCase().replace(' KALEA', ' K.'), 0, .2, m.l * 1.5); c.restore(); });
    }
    // el agua se recorta: ahí el terreno es transparente. Fuera del borde del dato, igual
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    aguas.forEach(a => { c.beginPath(); a.p.forEach(r => tra(r, 1)); c.fill('evenodd'); });
    if (t0) { t0.needsUpdate = true; return t0; } const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const LV = 1150, NV = 2048, GB = [-LV / 2, -LV / 2, LV, LV], uG = { value: new THREE.Vector4(...GB) };
  M.ventana = (x, z) => { if (Math.hypot(x - GB[0] - LV / 2, z - GB[1] - LV / 2) < 230) return; GB[0] = x - LV / 2; GB[1] = z - LV / 2; pinta(NV, ...GB, 1, tGros); uG.value.set(...GB); };
  const tCiudad = pinta(4096, T.x0, T.z0, W, Hh, 0), tGros = pinta(NV, ...GB, 1);
  { // luz de farolas (rojo) y máscara del barrio (verde)
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.round(2048 * Hh / W);
    const c = cv.getContext('2d'), k = 2048 / W; c.setTransform(k, 0, 0, k, -T.x0 * k, -T.z0 * k); c.fillStyle = '#000'; c.fillRect(T.x0, T.z0, W, Hh); c.globalCompositeOperation = 'lighter';
    
    const foco = (x, z, r, a) => { const q = c.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, `rgba(255,0,0,${a})`); q.addColorStop(.35, `rgba(255,0,0,${a * .35})`); q.addColorStop(1, 'rgba(255,0,0,0)'); c.fillStyle = q; c.fillRect(x - r, z - r, 2 * r, 2 * r); };
    const F = D.arboles[2].p; for (let i = 0; i < F.length; i += 2) foco(F[i], F[i + 1], 18, .7);
    M.farolas = [];
    vias.filter(o => !/path|steps|track|footway|motorway/.test(o.c)).forEach((o, q) => { let d = 14; for (let i = 0; i + 3 < o.p.length; i += 2) { const [a, b, e, f] = o.p.slice(i, i + 4), l = Math.hypot(e - a, f - b); while (d < l) { const s = (Math.round(d) % 2 ? 1 : -1) * (o.w / 2 + 1), x = a + (e - a) * d / l - (f - b) / l * s, z = b + (f - b) * d / l + (e - a) / l * s; foco(x, z, 16, .5); if (cercaEst(x, z, 130)) M.farolas.push([x, z]); d += 30; } d -= l; } });
    const t = new THREE.CanvasTexture(cv); t.flipY = false; U.uLuz.value = t;
  }
  // ---------- malla del terreno
  {
    const pos = [], idx = []; for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) pos.push(T.x0 + i * T.s, H[j * T.nx + i], T.z0 + j * T.s);
    for (let j = 0; j < T.nz - 1; j++) for (let i = 0; i < T.nx - 1; i++) { const a = j * T.nx + i; idx.push(a, a + T.nx, a + 1, a + 1, a + T.nx, a + T.nx + 1); }
    const borde = []; for (let i = 0; i < T.nx; i++) borde.push(i); for (let j = 1; j < T.nz; j++) borde.push(j * T.nx + T.nx - 1); for (let i = T.nx - 2; i >= 0; i--) borde.push((T.nz - 1) * T.nx + i); for (let j = T.nz - 2; j >= 0; j--) borde.push(j * T.nx);
    const b0 = pos.length / 3; borde.forEach(a => pos.push(pos[a * 3], pos[a * 3 + 1] - 45, pos[a * 3 + 2]));
    for (let i = 0; i < borde.length - 1; i++) idx.push(borde[i], borde[i + 1], b0 + i, borde[i + 1], b0 + i + 1, b0 + i);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { tC: { value: tCiudad }, tG: { value: tGros }, uG });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;uniform sampler2D tC,tG,uLuz,uCalor;uniform vec4 uG,uA;uniform float uNight,uFocus,uCal;' + RUIDO)
        .replace('#include <map_fragment>', `
        vec2 ua=(vP.xz-uA.xy)/uA.zw,ug=(vP.xz-uG.xy)/uG.zw; vec4 a=texture2D(tC,ua),b=texture2D(tG,ug);
        vec4 q=(ug.x>.002&&ug.y>.002&&ug.x<.998&&ug.y<.998)?b:a; if(q.a<.5)discard; q.rgb/=max(q.a,.01);
        vec4 lz=texture2D(uLuz,ua); float en=max(uFocus,lz.g);
        float verde=smoothstep(.0,.12,q.g-max(q.r,q.b)); float n=fbm(vP.xz*.35)*.6+fbm(vP.xz*.03)*.4;
        q.rgb*=mix(.93+.14*n,.55+.85*n,verde);
        float pen=1.-normalize(vNormal).y*0.; 
        vec3 maq=mix(vec3(.80,.775,.73),vec3(dot(q.rgb,vec3(.33)))*vec3(1.5,1.48,1.4),.55); maq=mix(maq,q.rgb*vec3(1.05,1.02,1.),verde*.75);
        q.rgb=mix(maq,q.rgb,en);
        if(vP.y<1.6) q.rgb*=mix(.62,1.,smoothstep(.1,1.5,vP.y));
        vec4 ca=texture2D(uCalor,(vP.xz-uA.xy)/uA.zw);q.rgb=mix(q.rgb,vec3(dot(q.rgb,vec3(.33)))*.75+.2,uCal*.85);q.rgb=mix(q.rgb,ca.rgb/max(ca.a,.01),ca.a*uCal*.86);
        diffuseColor.rgb=q.rgb;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=q.rgb*vec3(1.,.66,.34)*lz.r*uNight*1.25*(1.-uCal*.7)+q.rgb*uCal*.3;');
    };
    const me = new THREE.Mesh(geo, m); me.receiveShadow = true; g.add(me); M.terreno = me;
  }
  { // muros de ribera
    const pos = [], P = (...v) => pos.push(...v);
    aguas.forEach(a => a.p.forEach(r => { const q = pares(r); for (let i = 0; i < q.length - 1; i++) { const [x, z] = q[i], [u, v] = q[i + 1]; if (Math.max(x, u) < T.x0 || Math.min(x, u) > T.x0 + W || Math.max(z, v) > T.z0 + Hh || Math.min(z, v) < T.z0) continue; const L = Math.hypot(u - x, v - z), n = Math.ceil(L / 10); for (let k = 0; k < n; k++) { const f = k / n, e = (k + 1) / n, x1 = x + (u - x) * f, z1 = z + (v - z) * f, x2 = x + (u - x) * e, z2 = z + (v - z) * e, h1 = alt(x1, z1) + .05, h2 = alt(x2, z2) + .05; P(x1, -3, z1, x2, -3, z2, x2, h2, z2, x1, -3, z1, x2, h2, z2, x1, h1, z1); } } }));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#a4957d', roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; g.add(m);
  }
  { // montes y ciudad lejana
    const E = D.entorno[0], R = D.entorno.slice(1), pos = [], col = [], idx = [], c = C(), v1 = C('#c3bbab'), v2 = C('#7d9458'), v3 = C('#5b7845');
    const fuera = (x, z) => x < T.x0 || x > T.x0 + W || z < T.z0 || z > T.z0 + Hh;
    R.forEach((r, j) => r.forEach((h, i) => { const x = E.x0 + i * E.s, z = E.z0 + j * E.s; pos.push(x, h - (fuera(x, z) ? 0 : 60), z); const k = hash(i * 31 + j * 7); h < 28 ? c.copy(v1).lerp(v2, k * .5) : c.copy(v2).lerp(v3, Math.min(1, k * .7 + h / 300)); col.push(c.r, c.g, c.b); }));
    for (let j = 0; j < E.nz - 1; j++) for (let i = 0; i < E.nx - 1; i++) { const a = j * E.nx + i; if ([a, a + 1, a + E.nx, a + E.nx + 1].every(k => pos[k * 3 + 1] <= -12)) continue; idx.push(a, a + E.nx, a + 1, a + 1, a + E.nx, a + E.nx + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  }

  // ---------- edificios
  const esKursaal = o => /^Kursaal|^Sala Kubo/.test(o.n || '');
  const celda = 40, malla = new Map(), clave = (x, z) => Math.floor(x / celda) + ',' + Math.floor(z / celda);
  D.edificios.forEach((o, i) => { o.i = i; o.q = o.p.map(pares); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; o.q[0].forEach(([x, z]) => { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); }); o.bb = [a, b, c, d]; o.cx = (a + c) / 2; o.cz = (b + d) / 2; for (let x = Math.floor(a / celda); x <= Math.floor(c / celda); x++) for (let z = Math.floor(b / celda); z <= Math.floor(d / celda); z++) { const k = x + ',' + z; (malla.get(k) || malla.set(k, []).get(k)).push(o); } });
  const edificioEn = (x, z, no) => (malla.get(clave(x, z)) || []).find(o => o !== no && !o.e && x >= o.bb[0] && x <= o.bb[2] && z >= o.bb[1] && z <= o.bb[3] && dentro(o.q[0], x, z) && !o.q.slice(1).some(h => dentro(h, x, z)));
  M.edificioEn = edificioEn;
  const FACH = ['#e8d9b8', '#dcc59a', '#efe6d2', '#d9b98a', '#e3cfae', '#c9a77c', '#f2eee3', '#d8cfc0', '#cdb693', '#b98a68', '#e6dcc6', '#dfc9a4'].map(C);
  const TEJA = ['#a9573a', '#b5654a', '#9c4f37', '#b8704f', '#a86247'].map(C), PLANO = ['#b9b2a6', '#a39d94', '#c4bbaa', '#8f8c88', '#ab7358'].map(C), PIZ = C('#565b66');
  const TS = 900, tes = new Map(); let w, r; const usaT = (x, z) => { const k = Math.floor(x / TS) + ',' + Math.floor(z / TS); let t = tes.get(k); if (!t) tes.set(k, t = [{ p: [], n: [], c: [], a: [], b: [] }, { p: [], c: [], b: [] }]);[w, r] = t; }; const blq = (f, d) => D.edificios.find(e => f.test(e.n || '')) || d;
  const quad = (A, B, Bt, At, nx, ny, nz, col, u, v, L, HH, seed, st, gr, id) => { // A,B abajo; At,Bt arriba
    for (const [P, uu, vv] of [[A, u[0], v[0]], [At, u[0], v[1]], [Bt, u[1], v[1]], [A, u[0], v[0]], [Bt, u[1], v[1]], [B, u[1], v[0]]]) { w.p.push(...P); w.n.push(nx, ny, nz); w.c.push(col.r, col.g, col.b); w.a.push(uu, vv, L, HH); w.b.push(seed, st, gr, id); }
  };
  const muro = (x, z, u, v, y0, y1, yc, col, seed, st, gr, id, dx = 0, dz = 0) => { const L = Math.hypot(u - x, v - z); if (L < .05) return; quad([x, y0, z], [u, y0, v], [u + dx, y1, v + dz], [x + dx, y1, z + dz], (v - z) / L, 0, -(u - x) / L, col, [0, L], [y0 - yc, y1 - yc], L, y1 - yc, seed, st, gr, id); };
  const tejado = (anillos, col, gr, id, hz) => { // anillos: listas [x,z,y]
    const vs = anillos.map(a => { a = a.filter((p, i) => { const q = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .02; }); return a.map(p => Object.assign(new THREE.Vector2(p[0], p[1]), { h: p[2] })); }).filter(a => a.length > 2);
    if (!vs.length) return; const cont = vs[0], hs = vs.slice(1); if (THREE.ShapeUtils.isClockWise(cont)) cont.reverse(); hs.forEach(h => THREE.ShapeUtils.isClockWise(h) || h.reverse());
    const all = [cont, ...hs].flat(); THREE.ShapeUtils.triangulateShape(cont, hs).forEach(([a, b, c]) => { for (const k of [a, c, b]) { const p = all[k]; r.p.push(p.x, p.h ?? hz, p.y); r.c.push(col.r, col.g, col.b); r.b.push(hash(id), hz, gr, id); } });
  };
  const caja = (cx, cz, a, l, f, y0, y1, yc, col, st, gr, id, top = 1) => { const ca = Math.cos(a), sa = Math.sin(a), q = [[-l / 2, -f / 2], [l / 2, -f / 2], [l / 2, f / 2], [-l / 2, f / 2]].map(([x, z]) => [cx + x * ca - z * sa, cz + x * sa + z * ca]); q.forEach((p, i) => { const n = q[(i + 1) % 4]; muro(p[0], p[1], n[0], n[1], y0, y1, yc, col, .5, st, gr, id); }); if (top) tejado([q.map(p => [...p, y1])], col, gr, id, y1); return q; };
  const punta = (q, y0, y1, col, gr, id) => { const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cz = q.reduce((s, p) => s + p[1], 0) / q.length; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; for (const [x, y, z] of [[...[p[0], y0, p[1]]], [cx, y1, cz], [n[0], y0, n[1]]]) { r.p.push(x, y, z); r.c.push(col.r, col.g, col.b); r.b.push(.5, y0, gr, id); } }); };
  const blanco = C('#f7f3ea');
  D.edificios.forEach(o => {
    usaT(o.cx, o.cz); const s = hash(o.i), gr = o.g && !movil, id = o.i; if (esKursaal(o)) { if (o.n === 'Kursaal jauregia') { o.t = 9; o.r = null; } else return; }
    const yc = o.t - o.h, publico = /school|church|sports|industrial|train|civic|roof|garage|shed|retail/.test(o.c || '') || o.h < 5.5;
    let st = o.n === 'Kursaal jauregia' ? 2 : /roof/.test(o.c || '') || o.h < 4 ? 2 : publico ? 1 : 0;
    const col = o.fc ? C(o.fc) : o.n === 'Kursaal jauregia' ? C('#8f8d86') : /church/.test(o.c || '') || /eliza|parrokia/.test(o.n || '') ? C('#cdb58c') : FACH[(s * 997 | 0) % FACH.length].clone().multiplyScalar(.94 + hash(id + 9) * .1);
    const cub = !!o.rs, rh = cub ? Math.min(o.rh, o.h * .6) : 0, y1 = o.t - rh;
    const tj = o.rc ? C(o.rc) : o.r ? (hash(id + 3) < .16 ? PIZ : TEJA[(s * 331 | 0) % 5]) : PLANO[(s * 331 | 0) % 5];
    o.q.forEach((an, ri) => an.forEach((p, i) => {
      const n = an[(i + 1) % an.length], L = Math.hypot(n[0] - p[0], n[1] - p[1]); if (L < .1) return;
      const nx = (n[1] - p[1]) / L, nz = -(n[0] - p[0]) / L, ex = !(L > 1.5 && edificioEn((p[0] + n[0]) / 2 + nx * .8, (p[1] + n[1]) / 2 + nz * .8, o));
      muro(p[0], p[1], n[0], n[1], o.y, y1, yc, col, s, ex ? st : 2, gr, id);
      if (!gr || !ex || ri || st || o.h < 9 || o.b) return;
      // cornisas y miradores: relieve real en fachada
      const banda = (ya, yb, f, cc) => { const a = [p[0] + nx * f, p[1] + nz * f], b = [n[0] + nx * f, n[1] + nz * f]; quad([a[0], ya, a[1]], [b[0], ya, b[1]], [b[0], yb, b[1]], [a[0], yb, a[1]], nx, 0, nz, cc, [0, L], [0, 1], L, 1, s, 2, gr, id); quad([a[0], yb, a[1]], [b[0], yb, b[1]], [n[0], yb, n[1]], [p[0], yb, p[1]], 0, 1, 0, cc, [0, L], [0, 1], L, 1, s, 2, gr, id); quad([p[0], ya, p[1]], [n[0], ya, n[1]], [b[0], ya, b[1]], [a[0], ya, a[1]], 0, -1, 0, cc, [0, L], [0, 1], L, 1, s, 2, gr, id); };
      const claro = col.clone().lerp(blanco, .45); banda(o.t - .45, o.t + .12, .7, claro); if (L > 6) banda(yc + 4.0, yc + 4.25, .25, claro);
      const nb = Math.max(1, Math.floor(L / 2.9)), bw = L / nb; if (nb < 3 || hash(id + 5) < .25) return;
      const paso = 3 + (hash(id + 6) * 3 | 0), pl = Math.floor((o.h - 4.2 + .4) / 3.15); if (pl < 3) return;
      for (let k = 1; k < nb - (nb > 3 ? 1 : 0); k += paso) { const m = (k + .5) * bw / L, cx = p[0] + (n[0] - p[0]) * m + nx * .55, cz = p[1] + (n[1] - p[1]) * m + nz * .55; caja(cx, cz, Math.atan2(n[1] - p[1], n[0] - p[0]), Math.min(2.6, bw * .92), 1.1, yc + 4.2, yc + 4.2 + (pl - 1) * 3.15, yc + 4.2, blanco, 3, gr, id); }
    }));
    if (o.r && !cub) {
      const enc = a => { const q = []; for (let i = 0; i < a.length; i += 3) q.push([a[i], a[i + 1], o.t + a[i + 2]]); return q; };
      o.r.s.forEach(p => tejado(p.map(enc), tj, gr, id, o.t)); o.r.i.forEach(p => tejado(p.map(enc), tj, gr, id, o.t));
      if (o.r.m) { const m = enc(o.r.m); m.forEach((p, i) => { const n = m[(i + 1) % m.length]; if (p[2] - o.t < .1 && n[2] - o.t < .1) return; const L = Math.hypot(n[0] - p[0], n[1] - p[1]); if (L < .05) return; quad([p[0], o.t, p[1]], [n[0], o.t, n[1]], [n[0], n[2], n[1]], [p[0], p[2], p[1]], (n[1] - p[1]) / L, 0, -(n[0] - p[0]) / L, col, [0, L], [0, 1], L, 1, s, 2, gr, id); }); }
    } else if (cub) {
      const cx = o.q[0].reduce((q, p) => q + p[0], 0) / o.q[0].length, cz = o.q[0].reduce((q, p) => q + p[1], 0) / o.q[0].length, N = /dome|onion|round/.test(o.rs) ? 5 : 1; let pr = o.q[0].map(p => [...p]);
      for (let k = 1; k <= N; k++) { const f = N > 1 ? Math.cos(k / N * Math.PI / 2) : 0, ya = y1 + rh * (N > 1 ? Math.sin((k - 1) / N * Math.PI / 2) : 0), yb = y1 + rh * (N > 1 ? Math.sin(k / N * Math.PI / 2) : 1), nu = o.q[0].map(p => [cx + (p[0] - cx) * f, cz + (p[1] - cz) * f]); pr.forEach((p, i) => { const j = (i + 1) % pr.length, tri = [[p, ya], [nu[i], yb], [nu[j], yb], [p, ya], [nu[j], yb], [pr[j], ya]]; tri.forEach(([q, y]) => { r.p.push(q[0], y, q[1]); r.c.push(tj.r, tj.g, tj.b); r.b.push(.5, y1, gr, id); }); }); pr = nu; }
    } else tejado(o.q.map(a => a.map(p => [...p, o.t])), o.n === 'Kursaal jauregia' ? C('#b9b2a3') : tj, gr, id, o.t);
  });
  usaT(-430, -110); { // Kursaal: los dos cubos de vidrio, ligeramente inclinados
    const cubo = (n, dx, dz) => { const o = D.edificios.find(e => e.n === n), c = C('#dfe9e6'); o.q[0].forEach((p, i) => { const q = o.q[0][(i + 1) % 4]; muro(p[0], p[1], q[0], q[1], 4, o.t, 4, c, .3, 4, 1, o.i, dx, dz); }); tejado([o.q[0].map(p => [p[0] + dx, p[1] + dz, o.t])], C('#cfd8d5'), 1, o.i, o.t); };
    cubo('Kursaal Auditorium', -1.6, -2.4); cubo('Kursaaleko Kamara aretoa', 2, -1.4);
    // torre y aguja de San Ignacio (altura aproximada)
    usaT(-134, -18); const si = D.edificios.find(e => /Ignazio Lo/.test(e.n || '')), pd = C('#cdb58c'), a = Math.PI / 4, q = caja(-134, -18, a, 8, 8, 3, 32, 4, pd, 2, 1, si.i); punta(q, 32, 54, C('#8f8a80'), 1, si.i);
    q.forEach(p => { const m = caja(p[0], p[1], a, 1.3, 1.3, 3, 34, 4, pd, 2, 1, si.i); punta(m, 34, 38, pd, 1, si.i); });
  }
  const geoDe = (o, attrs) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); b.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(o.c.map(v => Math.min(255, Math.round(v * 255)))), 3, true)); if (o.n) b.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(o.n.map(v => Math.round(v * 127))), 3, true)); else b.computeVertexNormals(); attrs.forEach(([n, k]) => b.setAttribute(n, new THREE.Float32BufferAttribute(o[k], 4))); return b; };
  const mM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
  mM.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW,aB;varying vec4 vW;flat varying vec4 vB;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW;vB=aB;vP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vW;flat varying vec4 vB;varying vec3 vP;uniform float uNight,uFocus,uSel,uT,uCal;uniform sampler2D uLuz,uCalor;uniform vec4 uA;uniform vec3 uHor;' + RUIDO + `
      float bx(vec2 p,vec2 h,float a){vec2 d=abs(p)-h;return (1.-smoothstep(-a,a,d.x))*(1.-smoothstep(-a,a,d.y));}`)
      .replace('#include <color_fragment>', `
      vec3 wc=vColor.rgb,em=vec3(0.);float vid=0.,st=vB.y,L=vW.z,HH=vW.w,y=vW.y,aa=max(.02,length(fwidth(vW.xy))*.6),lej=smoothstep(.9,3.2,aa);
      wc*=.95+.1*fbm(vP.xz*.4+vP.y*.5);
      if(st>3.5){ // vidrio acanalado del Kursaal
        float k=smoothstep(.5,.1,aa);float f=fract(y/.62);wc*=mix(1.,.82+.3*sin(f*3.14159),k);float j=fract(vW.x/2.5);wc*=1.-.25*k*step(j,.03);vid=.55;
        float g=.55+.45*vn(vec2(vW.x*.06,y*.09)+uT*.05);em=mix(vec3(.75,.9,1.),vec3(1.,.88,.7),.5+.5*sin(uT*.1+vB.w))*g*(.34+.16*sin(f*3.14159)*k)*(1.-.5*k*step(j,.03))*mix(1.25,.7,y/HH);
      }else if(st<1.5||st>2.5){
        bool mir=st>2.5; float gf=mir?0.:4.2,fh=3.15,n=max(1.,floor(L/(mir?1.3:(st>.5?3.6:2.9)))),bw=L/n,fx=vW.x/bw,ci=floor(fx),cx=(fract(fx)-.5)*bw,fy=(y-gf)/fh,ro=floor(fy),cy=(fy-ro)*fh;
        float hs=h21(vec2(ci*1.7+vB.w*.37,ro*3.1+vB.x*91.)),hc=h21(vec2(ci+vB.w,7.3));vec3 vi=mix(vec3(.13,.18,.22),vec3(.30,.38,.42),hs);
        if(y>gf&&(ro+1.)*fh+gf<HH+.5&&(L>1.8||mir)){
          vec2 hw=mir?vec2(bw*.5-.09,1.05):vec2(min(.62,bw*.3),st>.5?.85:1.12);vec2 c=vec2(cx,cy-(mir?1.75:1.45));
          float ve=bx(c,hw,aa),ma=bx(c,hw+.17,aa);
          wc=mix(wc,mix(wc,vec3(1.),.55),(ma-ve)*(1.-lej));
          float per=step(c.y,hw.y-hw.y*2.*floor(h21(vec2(hs,ci))*3.)*.28);vec3 in_=mix(vec3(.84,.82,.76),vi,per);
          in_=mix(in_,vec3(.9),(1.-lej)*(1.-smoothstep(.03,.03+aa,abs(c.x)))*.8);
          float cob=mir?.62:.26; wc=mix(mix(wc,in_,ve),mix(wc,vec3(.25,.29,.32),cob),lej);
          vid=mix(ve*per,cob,lej)*.8; float on=step(hs,.42)*step(.05,hs); em=vec3(1.,.72,.40)*mix(ve*mix(.35,1.,per)*on,cob*.38,lej)*1.15;
          if(!mir&&st<.5&&hc<.62){float ba=bx(vec2(cx,cy-.52),vec2(min(1.05,bw*.46),.5),aa),bar=mix(step(.55,fract(cx*7.)),.45,smoothstep(.03,.12,aa));bar=max(bar,step(.93,cy)*step(cy,1.04));wc=mix(wc,vec3(.12,.13,.14),ba*bar*(1.-lej*.7));wc*=1.-.35*bx(vec2(cx,cy+.02),vec2(min(1.15,bw*.48),.12),aa);}
          if(mir)wc=mix(wc,vec3(.95,.93,.88),step(cy,.62)*(1.-lej));
        }else if(y<gf&&y>-.2&&L>3.&&st<.5&&HH>8.){ // bajos comerciales
          float t=h21(vec2(ci,vB.x*57.));float lo=bx(vec2(cx,y-1.55),vec2(bw*.5-.22,1.35),aa);vec3 to=t<.25?vec3(.62,.16,.12):t<.45?vec3(.09,.28,.33):t<.6?vec3(.85,.79,.66):t<.72?vec3(.12,.24,.16):vec3(.2);
          wc=mix(wc*.86,mix(vec3(.10,.12,.13),vec3(.33,.3,.26),hc*.6),lo);float ro2=bx(vec2(cx,y-3.3),vec2(bw*.5-.1,.3),aa);wc=mix(wc,to,ro2*step(t,.85));vid=lo*.7;em=vec3(1.,.80,.52)*lo*step(.35,t)*1.3+to*ro2*step(t,.5)*.9;
        }
        if(y<.7&&!mir)wc*=.8;
      }
      float en=max(uFocus,vB.z);vec3 maq=vec3(.86,.84,.79)*mix(1.,dot(wc,vec3(.4))/.75,.32);wc=mix(maq,wc,en);em*=mix(.45,1.,en);
      if(abs(vB.w-uSel)<.5)wc=mix(wc,vec3(1.,.36,.16),.5);
      vec4 ca=texture2D(uCalor,(vP.xz-uA.xy)/uA.zw);wc=mix(wc,vec3(dot(wc,vec3(.33)))*.6+.35,uCal*.85);wc=mix(wc,ca.rgb/max(ca.a,.01),ca.a*uCal*.7);
      diffuseColor.rgb=wc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.12,vid*(1.-lej*.6));')
      .replace('#include <emissivemap_fragment>', `float lz=texture2D(uLuz,(vP.xz-uA.xy)/uA.zw).r;totalEmissiveRadiance+=(em+wc*vec3(1.,.62,.3)*lz*.55*exp(-max(y,0.)*.16)*step(st,3.5))*uNight+uHor*vid*.16*(1.-uNight);`);
  };
  
  const mR = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide });
  mR.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB;flat varying vec4 vB;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=aB;vP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec4 vB;varying vec3 vP;uniform float uFocus,uSel,uCal;uniform sampler2D uCalor;uniform vec4 uA;' + RUIDO)
      .replace('#include <color_fragment>', `vec3 wc=vColor.rgb*(.82+.36*fbm(vP.xz*.55));float d=smoothstep(.25,.05,fwidth(vP.x)+fwidth(vP.z));wc*=1.-.12*d*step(.5,fract((vP.x+vP.z)*1.6));
      float en=max(uFocus,vB.z);wc=mix(vec3(.83,.80,.75)*mix(1.,dot(wc,vec3(.4))/.45,.18),wc,en);if(abs(vB.w-uSel)<.5)wc=mix(wc,vec3(1.,.36,.16),.55);vec4 ca=texture2D(uCalor,(vP.xz-uA.xy)/uA.zw);wc=mix(wc,vec3(dot(wc,vec3(.33)))*.6+.45,uCal*.85);wc=mix(wc,ca.rgb/max(ca.a,.01),ca.a*uCal*.8);diffuseColor.rgb=wc;`);
  };
  M.picar = []; for (const [a, b] of tes.values()) for (const m of [new THREE.Mesh(geoDe(a, [['aW', 'a'], ['aB', 'b']]), mM), new THREE.Mesh(geoDe(b, [['aB', 'b']]), mR)]) { m.castShadow = m.receiveShadow = true; g.add(m); M.picar.push(m); } tes.clear();

  // ---------- puentes
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, ...o }), luzM = new THREE.MeshStandardMaterial({ color: '#fdf6e4', emissive: '#ffe2a8', emissiveIntensity: 0 }); M.luzM = luzM;
  const mTab = std('#a9a499', { side: THREE.DoubleSide });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  tabl.forEach(t => { const pos = [], n = t.q.length, bd = t.q.map((p, i) => { const a = t.q[Math.max(0, i - 1)], b = t.q[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l * t.w / 2, z = (b[0] - a[0]) / l * t.w / 2; return [[p[0] + x, p[1] + z], [p[0] - x, p[1] - z]]; }), Q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < n - 1; i++) { const [a, b] = bd[i], [c, d] = bd[i + 1], P = (p, y) => [p[0], y, p[1]]; Q(P(a, t.y), P(c, t.y), P(d, t.y), P(b, t.y)); Q(P(a, t.y - 1.2), P(c, t.y - 1.2), P(c, t.y + .9), P(a, t.y + .9)); Q(P(b, t.y - 1.2), P(d, t.y - 1.2), P(d, t.y + .9), P(b, t.y + .9)); Q(P(a, t.y - 1.2), P(b, t.y - 1.2), P(d, t.y - 1.2), P(c, t.y - 1.2)); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.computeVertexNormals(); add(ge, mTab); });
  puentes.forEach(b => {
    let L = 0, a = 0; b.q.forEach(p => b.q.forEach(q => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > L) { L = d; } }));
    const cx = b.q.reduce((s, p) => s + p[0], 0) / b.q.length, cz = b.q.reduce((s, p) => s + p[1], 0) / b.q.length; let mejor = 1e9; // eje: orientación de mínima anchura
    const anc = t => { let m = 1e9, M2 = -1e9; b.q.forEach(p => { const v = -(p[0] - cx) * Math.sin(t) + (p[1] - cz) * Math.cos(t); m = Math.min(m, v); M2 = Math.max(M2, v); }); return M2 - m; };
    for (let t = 0; t < Math.PI; t += .01) if (anc(t) < mejor) { mejor = anc(t); a = t; }
    const an = mejor - 3, l = anc(a + Math.PI / 2) + 5, pt = (u, v) => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)];
    const sh = new THREE.Shape(); sh.moveTo(-l / 2, -3); sh.lineTo(-l / 2, 0); sh.lineTo(l / 2, 0); sh.lineTo(l / 2, -3 - 4); const N = 3, lu = (l - 8) / N;
    sh.lineTo(l / 2 - 3, -8); for (let i = N - 1; i >= 0; i--) { const x0 = -l / 2 + 4 + i * lu; sh.lineTo(x0 + lu - 1.4, -8); sh.lineTo(x0 + lu - 1.4, -5.6); sh.quadraticCurveTo(x0 + lu / 2, .6 - 2.6, x0 + 1.4, -5.6); sh.lineTo(x0 + 1.4, -8); } sh.lineTo(-l / 2, -8);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: an, bevelEnabled: false, curveSegments: 14 }); geo.translate(0, 0, -an / 2); const m = add(geo, std('#cdbd9e'), cx, TAB - .02, cz); m.rotation.y = -a;
    const cal = add(new THREE.PlaneGeometry(l, an - 9).rotateX(-Math.PI / 2), std('#6f7075'), cx, TAB + .03, cz); cal.rotation.y = -a; cal.castShadow = false;
    for (const s of [-1, 1]) { const ba = add(new THREE.BoxGeometry(l, 1, .45), std('#d9cbb0'), ...((p) => [p[0], TAB + .5, p[1]])(pt(0, s * (an / 2 - .3)))); ba.rotation.y = -a; }
    const col = (u, v, f) => { const [x, z] = pt(u, v); f(x, z); };
    if (/Zurriola/.test(b.n)) for (const u of [-l * .27, 0, l * .27]) for (const s of [-1, 1]) col(u, s * (an / 2 + .2), (x, z) => { // farolas art déco
      add(new THREE.CylinderGeometry(1.1, 1.5, 9, 8), std('#efe8d6'), x, TAB + 4.5, z); add(new THREE.CylinderGeometry(1.5, 1.1, 1, 8), std('#5f8f86'), x, TAB + 9.4, z); add(new THREE.SphereGeometry(1.75, 20, 14), luzM, x, TAB + 11.4, z); add(new THREE.CylinderGeometry(.5, 1.2, 1.2, 8), std('#5f8f86'), x, TAB + 13.4, z); });
    else if (/Kristina/.test(b.n)) for (const u of [-l / 2 + 7, l / 2 - 7]) for (const s of [-1, 1]) col(u, s * (an / 2 - .5), (x, z) => { add(new THREE.BoxGeometry(3.4, 5, 3.4), std('#e9dfc9'), x, TAB + 2.5, z).rotation.y = -a; add(new THREE.CylinderGeometry(.7, 1.3, 12, 4), std('#f3ecdc'), x, TAB + 11, z).rotation.y = -a + Math.PI / 4; add(new THREE.SphereGeometry(.9, 10, 8), std('#c9a24b', { metalness: .6, roughness: .35 }), x, TAB + 17.6, z); });
    else for (const u of [-.4, -.2, 0, .2, .4]) for (const s of [-1, 1]) col(u * l, s * (an / 2 - .4), (x, z) => { add(new THREE.CylinderGeometry(.12, .2, 5, 6), std('#3c5a4c'), x, TAB + 2.5, z); add(new THREE.SphereGeometry(.5, 10, 8), luzM, x, TAB + 5.3, z); });
  });

  // ---------- vegetación, rocas, farolas
  const inst = (geo, mat, lista, f, sombra = true) => { const m = new THREE.InstancedMesh(geo, mat, lista.length), o = new THREE.Object3D(); lista.forEach((e, i) => { o.rotation.set(0, 0, 0); o.scale.setScalar(1); const c = f(o, e, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (c) m.setColorAt(i, c); }); m.castShadow = sombra; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
  const pinto = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; const q = C(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.r, q.g, q.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const copa = (d, r0, y, sy) => { const q = new THREE.IcosahedronGeometry(r0, d); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash(Math.round(p.getX(i) * 9) + Math.round(p.getY(i) * 9) * 17 + Math.round(p.getZ(i) * 9) * 31) - .5) * .35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sy, p.getZ(i) * k); } q.computeVertexNormals(); return q.translate(0, y, 0); };
  const matA = std('#fff', { vertexColors: true, roughness: 1 }), verdes = ['#7f9c4a', '#6f8f45', '#8ca552', '#64853f', '#93a259'].map(C), bosque = ['#56733b', '#4a6a36', '#667f41', '#3f6035', '#5e7a45'].map(C);
  const arb = mergeGeometries([pinto(new THREE.CylinderGeometry(.13, .2, 3, 5, 1, true).translate(0, 1.5, 0), '#8a7a62'), pinto(copa(movil ? 0 : 1, 2.1, 4.6, .95), '#fff')]), pino = pinto(copa(0, 3.2, 4, 1.15), '#fff');
  const lee = p => pares(p);
  inst(arb, matA, lee(D.arboles[0].p), (o, [x, z], i) => { o.position.set(x, alt(x, z), z); o.scale.setScalar(.8 + hash(i) * .6); o.rotation.y = i; return verdes[i % 5]; });
  inst(pino, matA, lee(D.arboles[1].p).filter((_, i) => !movil || i % 2), (o, [x, z], i) => { o.position.set(x, alt(x, z) - .5, z); o.scale.setScalar(.75 + hash(i) * .9); o.rotation.y = i; return bosque[i % 5]; });
  const roca = []; usos.filter(o => o.c === 'breakwater').forEach(o => { const q = pares(o.p); for (let i = 0; i < q.length - 1; i++) { const l = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); for (let d = 0; d < l; d += 3) roca.push([q[i][0] + (q[i + 1][0] - q[i][0]) * d / l, q[i][1] + (q[i + 1][1] - q[i][1]) * d / l]); } });
  usos.filter(o => o.c === 'bare_rock').forEach(o => { const q = pares(o.p); for (let i = 0; i < q.length; i += 2) roca.push(q[i]); });
  inst(new THREE.DodecahedronGeometry(1.6, 0), std('#93897a', { flatShading: true }), roca.flatMap((p, i) => [p, [p[0] + hash(i) * 5 - 2.5, p[1] + hash(i + 50) * 5 - 2.5]]), (o, [x, z], i) => { o.position.set(x, hash(i + 3) * 2.2 - .3, z); o.rotation.set(i, i * 2, i * 3); o.scale.set(.8 + hash(i), .7 + hash(i + 1) * .6, .8 + hash(i + 2)); });
  const pie = M.farolas.filter(([x, z]) => !enPuente(x, z) && !edificioEn(x, z));
  inst(new THREE.CylinderGeometry(.07, .11, 6, 5).translate(0, 3, 0), std('#3f4a4a'), pie, (o, [x, z]) => { o.position.set(x, alt(x, z), z); }, false);
  inst(new THREE.SphereGeometry(.28, 8, 6), luzM, pie, (o, [x, z]) => { o.position.set(x, alt(x, z) + 6.1, z); }, false);

  // ---------- playa: sombrillas, toallas y surfistas
  const arena = pares(usos.find(o => o.c === 'beach' && dentro(pares(o.p), -150, -290))?.p || usos.find(o => o.c === 'beach').p), so = [];
  for (let i = 0; so.length < 170 && i < 9000; i++) { const x = -560 + hash(i) * 730, z = -480 + hash(i + 9999) * 330, h = alt(x, z); if (dentro(arena, x, z) && h > .7 && h < 2.7) so.push([x, z]); }
  const cs = ['#f2542d', '#f7f3ea', '#0e7c86', '#f5b82e', '#e8e2d2', '#d63a4a', '#3a86c8'].map(C);
  const s1 = inst(mergeGeometries([new THREE.ConeGeometry(1.25, .55, 9).translate(0, 2.1, 0), new THREE.CylinderGeometry(.04, .04, 2, 4).translate(0, 1, 0)]), std('#fff', { side: THREE.DoubleSide }), so, (o, [x, z], i) => { o.position.set(x, alt(x, z), z); o.rotation.z = hash(i) * .25; return cs[i % 7]; });
  const s2 = inst(new THREE.BoxGeometry(.9, .05, 1.9), std('#fff'), so.flatMap(([x, z], i) => [[x + 1.4, z + .6], [x - 1.2, z + hash(i) * 2]]), (o, [x, z], i) => { o.position.set(x, alt(x, z) + .06, z); o.rotation.y = hash(i) * .6 - .4; return cs[(i * 3) % 7]; }, false);
  M.verano = v => { s1.visible = s2.visible = v; };
  const surf = []; for (let i = 0; surf.length < 26 && i < 4000; i++) { const x = -520 + hash(i + 77) * 620, z = -620 + hash(i + 555) * 330, k = (Math.round((z - T.z0) / T.s) * T.nx + Math.round((x - T.x0) / T.s)) * 4; if (cm[k] > 20 && cm[k + 1] > 35 && cm[k + 1] < 85) surf.push([x, z, hash(i)]); }
  const gs = mergeGeometries([pinto(new THREE.CapsuleGeometry(.28, 1.9, 2, 6).rotateX(Math.PI / 2).scale(1, .25, 1), '#fbf6e6'), pinto(new THREE.CapsuleGeometry(.24, .7, 3, 7).translate(0, .75, -.2), '#1d2a30'), pinto(new THREE.SphereGeometry(.17, 7, 6).translate(0, 1.5, -.2), '#c99a78')]);
  const mS = inst(gs, matA, surf, () => { }, false);

  // ---------- tráfico, paseantes y tren
  const rutas = (f, min) => vias.filter(f).map(o => { const q = pares(o.p); let L = 0; const d = [0]; for (let i = 1; i < q.length; i++) d.push(L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); return { q, d, L }; }).filter(o => o.L > min && o.q.some(p => p[0] > -3600 && p[0] < 1600 && p[1] < 2600));
  const enRuta = (o, t, lado) => { let i = 1; while (i < o.d.length - 1 && o.d[i] < t) i++; const [a, b] = o.q[i - 1], [c, d] = o.q[i], l = o.d[i] - o.d[i - 1] || 1, f = (t - o.d[i - 1]) / l, ux = (c - a) / l, uz = (d - b) / l; return [a + (c - a) * f - uz * lado, b + (d - b) * f + ux * lado, Math.atan2(ux, uz)]; };
  const agentes = (R, n, geo, mat, v0, lado, tam) => {
    const ex = new Map(); R.forEach((o, i) => [[o.q[0], 1], [o.q.at(-1), -1]].forEach(([p, s]) => { const k = p.map(Math.round).join(); (ex.get(k) || ex.set(k, []).get(k)).push([i, s]); }));
    const total = R.reduce((s, o) => s + o.L, 0), A = []; for (let i = 0; i < n; i++) { let d = hash(i * 3.7) * total, k = 0; while (d > R[k].L) d -= R[k++].L; A.push({ r: k, t: d, s: hash(i + 4) < .5 ? 1 : -1, v: v0 * (.75 + hash(i + 8) * .5), y: null }); }
    const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(); m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, tam.c[i % tam.c.length]); g.add(m);
    return dt => { A.forEach((a, i) => { const q = R[a.r]; a.t += a.v * dt * a.s; if (a.t > q.L || a.t < 0) { const p = a.s > 0 ? q.q.at(-1) : q.q[0], op = (ex.get(p.map(Math.round).join()) || []).filter(e => e[0] !== a.r); if (op.length) { const [k, s] = op[Math.random() * op.length | 0]; a.r = k; a.s = s; a.t = s > 0 ? 0 : R[k].L; } else { a.s *= -1; a.t = Math.max(0, Math.min(q.L, a.t)); } } const [x, z, an] = enRuta(R[a.r], a.t, lado * a.s * (tam.j ? hash(i) * 2 - 1 : 1)); const y = suelo(x, z); a.y = a.y == null ? y : a.y + (y - a.y) * Math.min(1, dt * 6); o.position.set(x, a.y + .05, z); o.rotation.y = an + (a.s < 0 ? Math.PI : 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; };
  };
  const coche = mergeGeometries([pinto(new THREE.BoxGeometry(1.75, .75, 4.2).translate(0, .62, 0), '#fff'), pinto(new THREE.BoxGeometry(1.5, .6, 2.2).translate(0, 1.25, -.2), '#39444c'), pinto(new THREE.BoxGeometry(1.4, .06, 1.7).translate(0, 1.58, -.2), '#fff'), ...[[-.8, 1.3], [.8, 1.3], [-.8, -1.3], [.8, -1.3]].map(([x, z]) => pinto(new THREE.BoxGeometry(.25, .62, .62).translate(x, .31, z), '#1b1c1e'))]);
  const persona = mergeGeometries([pinto(new THREE.CapsuleGeometry(.2, .55, 3, 6).translate(0, 1.12, 0), '#fff'), pinto(new THREE.BoxGeometry(.3, .8, .22).translate(0, .4, 0), '#3b4350'), pinto(new THREE.SphereGeometry(.15, 7, 6).translate(0, 1.68, 0), '#c99a78')]);
  const cc = ['#e9e9e6', '#2b2f33', '#8d959b', '#b3312a', '#2c4f73', '#f3f1ea', '#5a5f63', '#c9ccc9'].map(C);
  const mover = [
    agentes(rutas(o => /secondary|tertiary|residential|living/.test(o.c), 25), movil ? 90 : 260, coche, matA, 7.5, -1.7, { c: cc }),
    agentes(rutas(o => /pedestrian|footway/.test(o.c), 18), movil ? 120 : 420, persona, matA, 1.3, 1.6, { c: cs.concat(cc), j: 1 })];
  { // tren de cercanías por la vía del borde sur
    const o = S.filter(o => o.k === 'tren' && o.l > 4000).sort((a, b) => b.p.length - a.p.length)[0], q = pares(o.p); let L = 0; const d = [0]; for (let i = 1; i < q.length; i++) d.push(L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const R = { q, d, L };
    const gv = mergeGeometries([pinto(new THREE.BoxGeometry(2.9, 2.6, 19).translate(0, 2.2, 0), '#f1f0ec'), pinto(new THREE.BoxGeometry(2.95, .8, 17.5).translate(0, 2.6, 0), '#28323a'), pinto(new THREE.BoxGeometry(2.96, .45, 19.02).translate(0, 1.15, 0), '#c8202f'), pinto(new THREE.BoxGeometry(2.3, .5, 15).translate(0, 3.7, 0), '#9a9d9f'), pinto(new THREE.BoxGeometry(2.2, .9, 16).translate(0, .5, 0), '#2a2a2a')]);
    const m = new THREE.InstancedMesh(gv, matA, 4), ob = new THREE.Object3D(); m.frustumCulled = false; for (let i = 0; i < 4; i++) m.setColorAt(i, C('#fff')); g.add(m); let t = L * .55;
    mover.push(dt => { t += 17 * dt; if (t > L + 500) t = 0; for (let i = 0; i < 4; i++) { const u = t - i * 20, v = u > 0 && u < L; const [x, z, an] = enRuta(R, Math.max(0, Math.min(L, u)), 0); ob.position.set(x, alt(x, z) + .1, z); ob.rotation.y = an; ob.scale.setScalar(v ? 1 : .001); ob.updateMatrix(); m.setMatrixAt(i, ob.matrix); } m.instanceMatrix.needsUpdate = true; });
  }
  const os = new THREE.Object3D();
  M.anima = (dt, t) => { mover.forEach(f => f(dt)); surf.forEach(([x, z, h], i) => { os.position.set(x + Math.sin(t * .1 + h * 9) * 5, .12 + Math.sin(t * .9 + x * .1) * .22, z + Math.cos(t * .13 + h * 7) * 4); os.rotation.set(Math.sin(t + h * 9) * .08, Math.PI + h * 1.2, 0); os.updateMatrix(); mS.setMatrixAt(i, os.matrix); }); mS.instanceMatrix.needsUpdate = true; };

  // ---------- mar y río
  const tm = new THREE.DataTexture(cm, T.nx, T.nz); tm.magFilter = tm.minFilter = THREE.LinearFilter; tm.needsUpdate = true;
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(44000, 44000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...U, tM: { value: tm }, uFog: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
    fragmentShader: `varying vec3 vP;uniform float uT,uNight;uniform vec3 uSun,uSunC,uZen,uHor;uniform vec4 uA;uniform sampler2D tM,uLuz;${RUIDO}
    float ola(vec2 p){return fbm(p*.045+vec2(uT*.10,uT*.13))*1.6+fbm(p*.16-vec2(uT*.22,-uT*.12))*.5;}
    void main(){vec2 u=(vP.xz-uA.xy)/uA.zw;bool in_=u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.;vec4 m=in_?texture2D(tM,u):vec4(1.);float c=m.r*255.,b=m.g*255.;
      vec3 V=cameraPosition-vP;float D=length(V);V/=D;float e=.6,fd=1./(1.+D*.0012);
      float h0=ola(vP.xz),hx=ola(vP.xz+vec2(e,0.)),hz=ola(vP.xz+vec2(0.,e));
      vec2 pe=vec2(h0-hx,h0-hz)/e*.55*fd; if(!in_||c>240.)pe*=1.25;
      // oleaje que rompe en la Zurriola
      float mz=smoothstep(-20.,20.,vP.x+478.-vP.z*.2),rio=in_&&vP.x>-700.&&b>250.?smoothstep(-420.,-60.,vP.z):0.,cal=step(vP.x,-1000.);mz*=step(vP.x,700.)*step(vP.z,60.);float ori=max(mz,cal);float zo=smoothstep(150.,60.,b)*step(b,250.)*mz,f=b/27.+uT*.16+fbm(vP.xz*.012)*1.4,w=fract(f),cr=smoothstep(.0,.10,w)*smoothstep(.42,.12,w),ro=fbm(vP.xz*.03+floor(f)*7.3);
      float esp=zo*cr*smoothstep(.40,.62,ro+.18*smoothstep(80.,15.,b))*(.55+.6*fbm(vP.xz*.55+uT*.2));
      esp+=smoothstep(11.,0.,b)*(.35+.65*fbm(vP.xz*.4-uT*.3))*step(b,250.)*max(mz,cal*.6)*.9;
      float ri=smoothstep(5.,.5,c)*step(20.,b);esp+=ri*.55*fbm(vP.xz*.5+uT*.25);
      vec3 N=normalize(vec3(pe.x,1.,pe.y+zo*cr*.22));
      float dia=clamp(dot(uHor,vec3(.4)),0.,1.);vec3 hondo=vec3(.012,.115,.175),bajo=vec3(.10,.42,.42);
      vec3 ag=mix(hondo,bajo,max(smoothstep(170.,5.,b)*ori*.95,smoothstep(26.,0.,c)*.35));ag=mix(ag,vec3(.42,.46,.36),smoothstep(16.,0.,b)*.55*ori);ag=mix(ag,vec3(.06,.20,.19),.45*rio);
      ag+=bajo*zo*cr*.18;ag*=.05+1.1*dia*(1.-.7*uNight);
      float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);F=min(F,.72);vec3 R=reflect(-V,N);vec3 ci=mix(uHor,uZen,pow(clamp(R.y,0.,1.),.5));
      vec3 co=mix(ag,ci,F);float sp=pow(max(dot(R,normalize(uSun)),0.),220.);co+=uSunC*sp*2.2;
      co=mix(co,vec3(.96,.98,.97)*(.05+1.*dia*(1.-.6*uNight)),clamp(esp,0.,1.));
      if(in_&&uNight>.01){float l=0.;for(int i=1;i<5;i++)l+=texture2D(uLuz,(vP.xz-V.xz*float(i)*11.+pe*60.-uA.xy)/uA.zw).r;co+=vec3(1.,.62,.28)*l*.13*uNight;}
      float fo=1.-exp(-pow(D*.00011,1.6));co=mix(co,uHor,fo);gl_FragColor=vec4(co,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); g.add(mar); M.mar = mar;

  // ---------- cielo
  const cielo = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;uniform float uT,uNight;uniform vec3 uSun,uSunC,uZen,uHor;${RUIDO}
    void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 s=normalize(uSun);vec3 co=mix(uHor,uZen,pow(y,.45));float k=max(dot(d,s),0.);
      co+=uSunC*(pow(k,900.)*4.+pow(k,40.)*.16+pow(k,6.)*.10)*smoothstep(-.12,.05,s.y);
      if(d.y>.02){vec2 p=d.xz/(d.y+.12);float n=fbm(p*1.1+uT*.004)+.35*fbm(p*4.+uT*.01);float q=smoothstep(.66,1.0,n)*smoothstep(.02,.22,d.y);vec3 nu=mix(uHor*1.05+uSunC*.13,vec3(dot(uZen,vec3(.4))),.25);co=mix(co,nu,q*.62);
        vec2 gp=d.xz/(d.y+.4)*150.,g=floor(gp);co+=step(.9965,h21(g))*smoothstep(.32,.05,length(fract(gp)-.5))*uNight*uNight*(1.-q)*h21(g+3.);}
      gl_FragColor=vec4(co,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); cielo.renderOrder = -1; g.add(cielo); M.cielo = cielo;
  return M;
}

// ---------- estaciones: poste, anclajes, bicis y columna de disponibilidad
export function crearEstaciones(M, movil) {
  const g = new THREE.Group(), pinta = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; const q = C(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.r, q.g, q.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const tubo = (a, b, r = .028) => { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), q = new THREE.CylinderGeometry(r, r, d.length(), 5); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); return q.translate(...A.add(B).multiplyScalar(.5).toArray()); };
  const rueda = z => pinta(new THREE.TorusGeometry(.32, .03, 5, 16).rotateY(Math.PI / 2).translate(0, .35, z), '#20262a');
  const bici = el => mergeGeometries([rueda(-.53), rueda(.53), ...[[[0, .35, -.53], [0, .33, -.02]], [[0, .33, -.02], [0, .88, -.22]], [[0, .35, -.53], [0, .72, -.17]]].map(([a, b]) => pinta(tubo(a, b), '#e9eef0')), pinta(tubo([0, .33, -.02], [0, .78, .38], .055), '#fff'), pinta(tubo([0, .35, .53], [0, 1.02, .34]), '#e9eef0'), pinta(tubo([-.27, 1.06, .3], [.27, 1.06, .3], .02), '#20262a'), pinta(new THREE.BoxGeometry(.15, .06, .27).translate(0, .92, -.24), '#20262a'), pinta(new THREE.BoxGeometry(.3, .2, .26).translate(0, .88, .58), '#39444a'), pinta(new THREE.BoxGeometry(.09, .03, .55).translate(0, .7, -.53), '#fff'), ...(el ? [pinta(new THREE.BoxGeometry(.11, .2, .34).translate(0, .5, .1), '#20262a')] : [])]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }), CAP = M.est.reduce((s, e) => s + Math.max(30, e.c + 8), 0);
  const im = (geo, m, n) => { const q = new THREE.InstancedMesh(geo, m, n); q.frustumCulled = false; q.castShadow = !movil; q.receiveShadow = true; g.add(q); return q; };
  const mec = im(bici(0), mat, CAP), ele = im(bici(1), mat, CAP), anc = im(mergeGeometries([pinta(new THREE.BoxGeometry(.2, .78, .24).translate(0, .39, 1.02), '#5d666b'), pinta(new THREE.BoxGeometry(.6, .06, 1.1).translate(0, .03, .75), '#8c9499')]), mat, CAP);
  const tot = im(mergeGeometries([pinta(new THREE.BoxGeometry(.75, 2.3, .3).translate(0, 1.15, 0), '#f4f7f6'), pinta(new THREE.BoxGeometry(.6, .9, .34).translate(0, 1.55, 0), '#0a5bd3')]), mat, M.est.length);
  const cm = new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }), col = im(new THREE.CylinderGeometry(1, 1, 1, 20, 1).translate(0, .5, 0), cm, M.est.length); col.castShadow = col.receiveShadow = false; col.renderOrder = 3;
  mec.setColorAt(0, C('#fff')); ele.setColorAt(0, C('#fff')); const o = new THREE.Object3D(), blanco = C('#fff'), azulM = C('#1f7ae0'), verdeE = C('#20a862');
  [anc, tot].forEach(m => { for (let i = 0; i < m.count; i++) m.setColorAt(i, blanco); });
  M.est.forEach((e, i) => { // orientada según la calle más próxima y fuera de los edificios
    let m = 1e9, a = 0; for (const v of M.vias) { if (/motorway|steps/.test(v.c)) continue; const b = v.bx; if (b[0] > e.x + 40 || b[2] < e.x - 40 || b[1] > e.z + 40 || b[3] < e.z - 40) continue; for (let k = 0; k + 3 < v.p.length; k += 2) { const x = v.p[k], z = v.p[k + 1], ux = v.p[k + 2] - x, uz = v.p[k + 3] - z, l = ux * ux + uz * uz || 1, f = Math.max(0, Math.min(1, ((e.x - x) * ux + (e.z - z) * uz) / l)), d = Math.hypot(e.x - x - ux * f, e.z - z - uz * f) - (/footway|path/.test(v.c) ? -6 : 0); if (d < m) { m = d; a = Math.atan2(uz, ux); } } }
    { const nx = -Math.sin(a), nz = Math.cos(a), L = (e.c / 2) * .78 + 1.6, choca = d => { for (let u = -L; u <= L; u += 1.5) for (const v of [-1.3, 1.6]) if (M.edificioEn(e.x + Math.cos(a) * u + nx * (d + v), e.z + Math.sin(a) * u + nz * (d + v))) return 1; }; for (let d = 0; d < 14; d += .7) { const s = [d, -d].find(q => !choca(q)); if (s != null) { e.x += nx * s; e.z += nz * s; break; } } }
    e.a = a; e.y = M.suelo(e.x, e.z) + .06; o.position.set(e.x - Math.cos(a) * ((e.c / 2) * .78 + 1.2), e.y, e.z - Math.sin(a) * ((e.c / 2) * .78 + 1.2)); o.rotation.set(0, -a, 0); o.scale.setScalar(1); o.updateMatrix(); tot.setMatrixAt(i, o.matrix); });
  // datos: Map id -> {m, e, h, ok}. modo: 'b' bicis, 'h' huecos. dist: cuánto se ven las columnas (0..1)
  const COL = { nada: C('#d4351c'), poco: C('#f39b13'), bien: C('#1d9e5b'), sin: C('#8a979b') };
  const nivel = (d, modo) => { if (!d || !d.ok) return 'sin'; const n = modo === 'h' ? d.h : d.m + d.e; return n === 0 ? 'nada' : n < 4 ? 'poco' : 'bien'; };
  const pon = (datos, modo) => {
    let a = 0, b = 0, c = 0; M.est.forEach((e, i) => {
      const d = datos.get(e.id), n = d ? d.m + d.e + d.h + d.r : e.c, ca = Math.cos(e.a), sa = Math.sin(e.a);
      for (let k = 0; k < Math.min(n, 40) && c < CAP; k++) { const u = (k - (n - 1) / 2) * .78; o.position.set(e.x + ca * u, e.y, e.z + sa * u); o.rotation.set(0, -e.a, 0); o.scale.setScalar(1); o.updateMatrix(); anc.setMatrixAt(c++, o.matrix); if (!d) continue; if (k < d.m) { mec.setMatrixAt(a, o.matrix); mec.setColorAt(a++, azulM); } else if (k < d.m + d.e) { ele.setMatrixAt(b, o.matrix); ele.setColorAt(b++, verdeE); } }
      const v = d ? (modo === 'h' ? d.h : d.m + d.e) : 0; e.hc = 14 + v * 7; o.position.set(e.x, e.y, e.z); o.rotation.set(0, 0, 0); o.scale.set(9, e.hc, 9); o.updateMatrix(); col.setMatrixAt(i, o.matrix); col.setColorAt(i, COL[nivel(d, modo)]);
    }); mec.count = a; ele.count = b; anc.count = c; [mec, ele, anc, col, tot].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  };
  // mapa de calor: suma de campanas de 260 m, una por estación, de amarillo pálido (pocas) a azul oscuro (muchas)
  const RAMPA = [[255, 247, 188], [161, 218, 180], [65, 182, 196], [34, 94, 168], [18, 30, 92]];
  const calor = (datos, modo) => { const cv = M.calor.image, c = cv.getContext('2d'), w = cv.width, h = cv.height, [X, Z, W, H] = U.uA.value.toArray(), v = new Float32Array(w * h), k = w / W, s2 = 2 * (260 * k) ** 2, r = Math.ceil(1100 * k); let mx = 0;
    M.est.forEach(e => { const d = datos.get(e.id), n = d ? (modo === 'h' ? d.h : d.m + d.e) : 0; if (!n) return; const cx = (e.x - X) * k, cz = (e.z - Z) * k; for (let j = Math.max(0, cz - r | 0); j < Math.min(h, cz + r); j++) for (let i = Math.max(0, cx - r | 0); i < Math.min(w, cx + r); i++) v[j * w + i] += n * Math.exp(-((i - cx) ** 2 + (j - cz) ** 2) / s2); });
    for (const q of v) if (q > mx) mx = q; const im = c.createImageData(w, h); for (let i = 0; i < v.length; i++) { const t = Math.sqrt(Math.max(0, v[i] - .12) / (mx || 1)), f = Math.min(3.999, t * 4), a = f | 0, u = f - a; for (let q = 0; q < 3; q++) im.data[i * 4 + q] = RAMPA[a][q] * (1 - u) + RAMPA[a + 1][q] * u; im.data[i * 4 + 3] = 255 * Math.min(1, t * 3.2); } c.putImageData(im, 0, 0); M.calor.needsUpdate = true; };
  const op = k => { cm.opacity = .8 * k; col.visible = k > .02; };
  return { g, pon, op, calor, nivel, col };
}
