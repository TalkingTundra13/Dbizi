import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { crearMundo, crearEstaciones, U } from './mundo.js';
const $ = i => document.getElementById(i), movil = matchMedia('(pointer:coarse)').matches, quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z), estrecho = () => innerWidth <= 760, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

// ---------- datos en vivo
const API = 'https://api.citybik.es/v2/networks/dbizi', PBSC = 'https://sansebastian.publicbikesystem.net/customer/gbfs/v2/es/station_status';
const ELEC = new Set(['BOOST', 'EFIT', 'COSMO', 'ASTRO']);
const pide = async u => { const c = new AbortController(), t = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal, cache: 'no-store' }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
// CityBikes: total de bicis y huecos. Para dBizi siempre dice 0 eléctricas, por eso el desglose sale del feed de PBSC
const leeCB = async () => new Map((await pide(API)).network.stations.map(s => [String(s.extra.uid), { m: s.free_bikes ?? 0, e: 0, h: s.empty_slots ?? 0, r: 0, ok: s.extra.renting !== false, total: 1, t: Date.parse(s.extra.last_updated + 'Z') }]));
const leeP = async () => new Map((await pide(PBSC)).data.stations.map(s => { const e = (s.vehicle_types_available || []).filter(v => ELEC.has(v.vehicle_type_id)).reduce((a, v) => a + v.count, 0); return [String(s.station_id), { m: Math.max(0, s.num_bikes_available - e), e, h: s.num_docks_available, r: (s.num_bikes_disabled || 0) + (s.num_docks_disabled || 0), ok: s.is_installed && s.is_renting, dev: s.is_returning, t: s.last_reported * 1000 }]; }));

const FICH = ['terreno', 'entorno', 'edificios', 'suelo', 'arboles', 'estaciones'];
async function cargar() {
  const inc = $('datos-estaciones'), D = {}; let n = 0; // la versión de un solo archivo trae los datos dentro, comprimidos
  await Promise.all(FICH.map(async f => { if (inc) { const b = await (await fetch('data:application/octet-stream;base64,' + $('datos-' + f).textContent.trim())).blob(); D[f] = JSON.parse(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).text()); } else { const r = await fetch(`./${f}.json`); if (!r.ok) throw Error(f); D[f] = await r.json(); } $('barra').style.width = ++n / FICH.length * 80 + '%'; }));
  return D;
}
const bonito = n => { let s = n.replace(/^\s*\d+\s*[-–]\s*/, '').trim(); return s.toLowerCase().replace(/(^|[\s\-/(.])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()).replace(/ (Y|De|Del|La) (?=\S)/g, a => a.toLowerCase()).replace(/\bIi\b/g, 'II').replace(/\s*\/\s*/g, ' / '); };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function main() {
  const D = await cargar(); $('cargat').textContent = 'Levantando 12.600 edificios…'; $('barra').style.width = '90%'; await new Promise(r => setTimeout(r, 50));
  const cv = $('c'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); let dpr = Math.min(devicePixelRatio, movil ? 1.5 : 2);
  R.setPixelRatio(dpr); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
  const E = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 1, 42000), sol = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); sol.castShadow = true; sol.shadow.mapSize.setScalar(movil ? 2048 : 4096); sol.shadow.bias = -.0004; sol.shadow.normalBias = .6; E.add(sol, sol.target, hemi); E.fog = new THREE.FogExp2('#fff', .00006);
  const M = crearMundo(D, movil); E.add(M.g); const S = crearEstaciones(M, movil); E.add(S.g);
  const C = new MapControls(cam, cv); Object.assign(C, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.45, minDistance: 14, maxDistance: 11000, zoomToCursor: true, screenSpacePanning: false });

  // ---------- luz según la hora real de Donostia
  const rad = Math.PI / 180, lat = 43.31 * rad, mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k), S01 = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  let luzM = 'r', sucio = true;
  const luz = () => {
    const f = new Date(), dia0 = (f - Date.UTC(f.getUTCFullYear(), 0, 0)) / 864e5; let h = f.getUTCHours() + f.getUTCMinutes() / 60, de = -23.44 * Math.cos(2 * Math.PI * (dia0 + 10) / 365) * rad; if (luzM === 'd') { h = 9.5; de = 18 * rad; } if (luzM === 'n') h = 23;
    const Hh = (h - .13 - 12) * 15 * rad, d = V(-Math.cos(de) * Math.sin(Hh), Math.sin(lat) * Math.sin(de) + Math.cos(lat) * Math.cos(de) * Math.cos(Hh), -(Math.sin(de) * Math.cos(lat) - Math.cos(de) * Math.cos(Hh) * Math.sin(lat)));
    const a = Math.asin(d.y) / rad, dia = S01(-7, 14, a), oro = S01(-9, 1, a) * (1 - S01(4, 20, a)), noche = 1 - S01(-7, 3, a), n = a > -1;
    U.uSun.value.copy(d); U.uNight.value = noche; U.uZen.value.copy(mix('#081430', '#2f74b8', dia)); U.uHor.value.copy(mix('#182c4a', '#b9d6e2', dia)).lerp(new THREE.Color('#f0a06a'), oro * .5); U.uSunC.value.copy(mix('#ff8a3c', '#fff0d8', S01(2, 24, a))).multiplyScalar(S01(-4, 6, a)).lerp(new THREE.Color('#5d7090'), noche * .6);
    sol.userData.d = n ? d : V(.45, .75, -.4).normalize(); sol.color.copy(n ? mix('#ff9a55', '#fff1dc', S01(0, 22, a)) : new THREE.Color('#8fb0e6')); sol.intensity = n ? 3.6 * S01(-1, 9, a) : .6;
    hemi.color.copy(U.uZen.value).lerp(U.uHor.value, .6); hemi.groundColor.copy(mix('#1a2230', '#a99c86', dia)); hemi.intensity = 1.5 + .2 * dia; E.fog.color.copy(U.uHor.value); M.luzM.emissiveIntensity = noche * 3; R.toneMappingExposure = .94 + noche * .5; M.verano(luzM !== 'n' && dia > .8 && f.getMonth() > 4 && f.getMonth() < 9); sucio = true;
  };
  const sombra = () => { const ob = pie ? cam.position : C.target, dd = pie ? 170 : Math.max(120, Math.min(1700, cam.position.distanceTo(C.target) * .85)), s = sol.shadow.camera, tx = dd * 16 / sol.shadow.mapSize.x, ox = Math.round(ob.x / tx) * tx, oz = Math.round(ob.z / tx) * tx; sol.target.position.set(ox, 5, oz); sol.position.copy(sol.target.position).addScaledVector(sol.userData.d, 3500); s.left = s.bottom = -dd; s.right = s.top = dd; s.near = 900; s.far = 6500; s.updateProjectionMatrix(); sol.target.updateMatrixWorld(); R.shadowMap.needsUpdate = true; };

  // ---------- cámara: el panel tapa parte de la pantalla, así que se centra en lo que queda libre
  let vuelo = null, pie = false, plano = false, calor = false;
  const marco = () => { const w = innerWidth, h = innerHeight; if (pie) cam.clearViewOffset(); else if (estrecho()) { const t = $('pan').offsetHeight; cam.setViewOffset(w, h, 0, t / 2, w, h); } else cam.setViewOffset(w, h, -194, 0, w, h); };
  const volar = (p, o, s = 2.2) => { vuelo = { p0: cam.position.clone(), o0: C.target.clone(), p1: p, o1: o, t: 0, s: quieto ? .01 : s, alto: plano ? 0 : Math.min(500, cam.position.distanceTo(p) * .12) }; };
  const inicio = () => { const k = estrecho() ? 1.5 : 1; if (plano) return [V(500, 6600 * k, 1700.01), V(500, 0, 1700)]; return [V(-1500, 2300 * k, 1150 + 2900 * k), V(-1000, 0, 1150)]; };
  const irA = (x, z, d = 60) => { const y = M.suelo(x, z); if (plano) return volar(V(x, y + Math.max(170, d * 3), z + .01), V(x, y, z)); const k = V(cam.position.x - C.target.x, 0, cam.position.z - C.target.z).normalize(); volar(V(x + k.x * d, y + d * .85, z + k.z * d), V(x, y + 1, z)); };
  { const [p, o] = inicio(); cam.position.copy(p).multiplyScalar(1.35); C.target.copy(o); C.update(); volar(p, o, 3); }

  const ponPlano = v => { plano = v; $('b2d').setAttribute('aria-pressed', v); C.enableRotate = !v; const t = C.target.clone(), d = cam.position.distanceTo(t); C.maxPolarAngle = 1.45; volar(v ? V(t.x, t.y + d, t.z + .01) : V(t.x, t.y + d * .62, t.z + d * .78), t, 1.3); };
  // ---------- estado
  let datos = new Map(), modo = 'b', sel = null, yo = null, ultimo = 0, caida = false, soloCB = false; const val = d => modo === 'h' ? d.h : d.m + d.e;
  M.est.forEach(e => { e.nb = bonito(e.n); e.k = norm(e.nb + ' ' + e.d + ' ' + e.n); const b = e.b = el('button', '', '·'); b.tabIndex = -1; b.onclick = () => elige(e); $('pins').append(b); e.v = V(e.x, 0, e.z); });
  const hace = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`; };
  const metros = d => d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km', dist = (e, p) => Math.hypot(e.x - p.x, e.z - p.z);
  const estado = () => { const p = $('viva'); if (caida || !datos.size) { p.className = caida ? 'mal' : ''; $('vivat').textContent = caida ? (datos.size ? `Sin conexión. Últimos datos, ${hace(ultimo)}` : 'No llegan los datos. Reintentando…') : 'Conectando con las estaciones…'; return; } let b = 0, h = 0; datos.forEach(d => { b += d.m + d.e; h += d.h; }); p.className = 'ok'; $('vivat').textContent = `En vivo: ${b} bicis, ${h} huecos, ${hace(ultimo)}`; if (sel) $('ult').textContent = datos.get(sel.id) ? `La estación informó ${hace(datos.get(sel.id).t)}.` : ''; };
  const pintaPins = () => M.est.forEach(e => { const d = datos.get(e.id); e.b.textContent = d ? val(d) : '·'; e.b.classList.remove('nada', 'poco', 'bien', 'sin'); e.b.classList.add(S.nivel(d, modo)); e.b.title = e.nb; });
  const lista = () => {
    const q = norm($('q').value.trim()), p = yo || { x: C.target.x, z: C.target.z }; let l = M.est.filter(e => !q || q.split(/\s+/).every(w => e.k.includes(w))); l.forEach(e => e.dd = dist(e, p)); l.sort((a, b) => a.dd - b.dd);
    if (yo && !q) l = l.filter(e => { const d = datos.get(e.id); return !d || val(d) > 0; });
    const top = $('lis').scrollTop; $('lis').replaceChildren(...l.map(e => { const d = datos.get(e.id), b = el('button'), c = el('span'); c.append(el('b', '', e.nb), el('small', '', !d ? 'Sin datos' : !d.ok ? 'Fuera de servicio' : d.total ? `${d.m} bicis, ${d.h} huecos` : `${d.m} ${d.m === 1 ? 'mecánica' : 'mecánicas'}, ${d.e} ${d.e === 1 ? 'eléctrica' : 'eléctricas'}, ${d.h} ${d.h === 1 ? 'hueco' : 'huecos'}`)); b.append(el('span', 'n ' + S.nivel(d, modo), d ? val(d) : '·'), c, el('small', '', yo ? metros(e.dd) : '')); b.onclick = () => elige(e); return b; }));
    if (!l.length) $('lis').append(el('p', '', 'Ninguna estación con ese nombre.')); $('lis').scrollTop = top;
  };
  const ficha = () => {
    const e = sel; $('fic').hidden = !e; $('lis').hidden = !!e; $('bus').hidden = !!e; if (!e) return; const d = datos.get(e.id); $('fn').textContent = e.nb; $('fd').textContent = e.d + (yo ? ', a ' + metros(dist(e, yo)) : '') + (d && !d.ok ? '. Fuera de servicio' : '');
    const c = d ? (d.total ? [[d.m, 'bicis'], [d.h, 'huecos']] : [[d.m, d.m === 1 ? 'mecánica' : 'mecánicas'], [d.e, d.e === 1 ? 'eléctrica' : 'eléctricas'], [d.h, d.h === 1 ? 'hueco' : 'huecos']]) : [['·', 'sin datos']]; $('cif').replaceChildren(...c.map(([n, t]) => { const x = el('div'); x.append(el('b', '', n), t); return x; }));
    $('bdes').disabled = false; $('ir').href = `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}&travelmode=walking`; estado();
  };
  const elige = e => { if (sel) sel.b.classList.remove('sel'); sel = e; $('des').hidden = true; if (e) { e.b.classList.add('sel'); irA(e.x, e.z, 26); } ficha(); marco(); };
  const aviso = t => { $('avi').textContent = t; $('avi').hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => $('avi').hidden = true, 6000); };
  const resumen = () => { let b = 0, h = 0; datos.forEach(d => { b += !(d.m + d.e); h += !d.h; }); $('leyt').textContent = modo === 'h' ? 'Dónde hay más huecos' : 'Dónde hay más bicis'; $('leyr').textContent = datos.size ? `${b} ${b === 1 ? 'estación' : 'estaciones'} sin bicis, ${h} sin huecos` : 'Esperando datos'; };
  const pinta = () => { S.calor(datos, modo); resumen(); S.pon(datos, modo); pintaPins(); if (sel) ficha(); else lista(); estado(); sucio = true; };

  let cb = null, tCB = 0, ocup = false;
  const refresca = async () => {
    if (ocup) return; ocup = true; const pr = [leeP()]; if (Date.now() - tCB > 58000) { tCB = Date.now(); pr.push(leeCB()); }
    const [p, c] = await Promise.allSettled(pr); ocup = false; if (c?.status === 'fulfilled') cb = c.value; if (p.status === 'rejected' && c?.status !== 'fulfilled') { caida = caida || !!c || Date.now() - ultimo > 75000; estado(); return; }
    const nu = new Map(cb && (p.status === 'fulfilled' || c) ? cb : datos); if (p.status === 'fulfilled') p.value.forEach((v, k) => nu.set(k, v)); caida = false; ultimo = p.status === 'fulfilled' || c ? Date.now() : ultimo;
    const cam_ = []; if (datos.size) M.est.forEach(e => { const a = datos.get(e.id), b = nu.get(e.id); if (a && b && !a.total && !b.total && a.m + a.e !== b.m + b.e) { cam_.push([e, b.m + b.e - a.m - a.e]); e.b.classList.remove('cam'); void e.b.offsetWidth; e.b.classList.add('cam'); } }); datos = nu; pinta();
    if (cam_.length) { const [e, n] = cam_[0], a = Math.abs(n), t = a === 1 ? 'una bici' : a + ' bicis'; aviso(`${e.nb}: ${n > 0 ? (a > 1 ? 'llegan ' : 'llega ') : (a > 1 ? 'salen ' : 'sale ')}${t}` + (cam_.length > 1 ? ` y ${cam_.length - 1} ${cam_.length > 2 ? 'cambios' : 'cambio'} más` : '')); }
  };
  S.pon(datos, modo); refresca(); setInterval(() => { if (!document.hidden) refresca(); }, 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresca(); }); setInterval(estado, 1000);

  // ---------- controles
  const ponModo = m => { modo = m; $('mb').setAttribute('aria-pressed', m === 'b'); $('mh').setAttribute('aria-pressed', m === 'h'); pinta(); }; $('mb').onclick = () => ponModo('b'); $('mh').onclick = () => ponModo('h');
  $('vol').onclick = () => { elige(null); lista(); const d = 420; if (plano) return irA(C.target.x, C.target.z, 420); const k = V(cam.position.x - C.target.x, 0, cam.position.z - C.target.z).normalize(); volar(V(C.target.x + k.x * d, d, C.target.z + k.z * d), C.target.clone(), 1.5); };
  $('q').oninput = lista; $('q').onkeydown = e => { if (e.key === 'Enter') $('lis').querySelector('button')?.click(); }; $('bdes').onclick = () => { $('des').hidden = !$('des').hidden; marco(); if (!$('des').hidden) $('des').scrollIntoView({ block: 'nearest' }); };
  if (/Android/i.test(navigator.userAgent)) $('ios').hidden = true; else if (/iPhone|iPad/i.test(navigator.userAgent)) $('and').hidden = true;
  let punto = null; $('cerca').onclick = () => { if (!navigator.geolocation) return aviso('Este navegador no da la ubicación.'); aviso('Buscando tu ubicación…'); navigator.geolocation.getCurrentPosition(g => { const x = (g.coords.longitude + 1.9735) * 111320 * Math.cos(43.3235 * rad), z = -(g.coords.latitude - 43.3235) * 111100; if (Math.abs(x) > 9000 || Math.abs(z) > 9000) return aviso('Estás fuera de Donostia: no hay estaciones cerca.'); yo = { x, z }; punto ??= E.add(new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), new THREE.MeshBasicMaterial({ color: '#0a5bd3' }))).children.at(-1); punto.position.set(x, M.suelo(x, z) + 4, z); $('avi').hidden = true; $('q').value = ''; lista(); irA(x, z, 260); }, e => aviso(e.code === 1 ? 'No has dado permiso para ver tu ubicación.' : 'No he podido encontrar tu ubicación.'), { enableHighAccuracy: true, timeout: 12000 }); };
  $('b2d').onclick = () => ponPlano(!plano); $('bcal').onclick = () => { calor = !calor; $('bcal').setAttribute('aria-pressed', calor); $('ley').hidden = !calor; };
  $('bini').onclick = () => { if (sel) elige(null); lista(); volar(...inicio()); }; $('bnorte').onclick = () => { const d = Math.hypot(cam.position.x - C.target.x, cam.position.z - C.target.z); volar(V(C.target.x, cam.position.y, C.target.z + d), C.target.clone(), 1); };
  $('bmenu').onclick = () => $('menu').hidden = !$('menu').hidden; $('luz').onchange = e => { luzM = e.target.value; luz(); }; $('som').onchange = e => { sol.castShadow = e.target.checked; sucio = true; };

  // ---------- a pie de calle
  const T = new Set(), an = { y: 0, p: 0 }; let joy = [0, 0], tc = 0, su = [0, 0];
  const calleCerca = (x, z) => { let m = 1e9, r = null; for (const o of M.vias) { if (!o.n || /taxi/i.test(o.n)) continue; const b = o.bx; if (b[0] > x + 200 || b[2] < x - 200 || b[1] > z + 200 || b[3] < z - 200) continue; for (let i = 0; i + 3 < o.p.length; i += 2) { const a = o.p[i], c = o.p[i + 1], ux = o.p[i + 2] - a, uz = o.p[i + 3] - c, l = ux * ux + uz * uz || 1, k = Math.max(0, Math.min(1, ((x - a) * ux + (z - c) * uz) / l)), d = Math.hypot(x - a - ux * k, z - c - uz * k); if (d < m) { m = d; r = o.n; } } } return r; };
  const andar = v => { pie = v; vuelo = null; C.enabled = !v; if (v && plano) { plano = false; $('b2d').setAttribute('aria-pressed', false); C.enableRotate = true; } $('ley').hidden = v || !calor; for (const i of ['pan', 'her']) $(i).hidden = v; $('menu').hidden = true; $('calle').hidden = !v; $('joy').hidden = !(v && movil); cam.fov = v ? 66 : 42; cam.near = v ? .15 : 1; if (v) { const e = sel; let d = 7; const nx = -Math.sin(e.a), nz = Math.cos(e.a), s = [1, -1].find(q => !M.edificioEn(e.x + nx * d * q, e.z + nz * d * q)) || 1; const u = Math.min(0, 2.5 - e.c * .39); cam.position.set(e.x + nx * d * s + Math.cos(e.a) * u, 0, e.z + nz * d * s + Math.sin(e.a) * u); if (M.edificioEn(cam.position.x, cam.position.z)) cam.position.set(e.x + nx * d * s, 0, e.z + nz * d * s); cam.position.y = M.suelo(cam.position.x, cam.position.z) + 1.7; an.y = Math.atan2(-nx * s, -nz * s); an.p = -.08; tc = 0; cv.focus(); if (!movil) aviso('Flechas o WASD para andar, arrastra para mirar'); } else if (sel) { C.target.set(sel.x, sel.y, sel.z); irA(sel.x, sel.z, 26); } marco(); cam.updateProjectionMatrix(); sucio = true; };
  $('pie').onclick = () => andar(true); $('sal').onclick = () => andar(false);
  addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === 'Escape') { if (pie) andar(false); else if (sel) $('vol').click(); } if (pie && /^(Arrow|[wasdWASD]$|Shift)/.test(e.key)) { T.add(e.key.toLowerCase()); e.preventDefault(); } }); addEventListener('keyup', e => T.delete(e.key.toLowerCase())); addEventListener('blur', () => T.clear());
  { const j = $('joy'), k = j.firstElementChild, f = e => { const r = j.getBoundingClientRect(); let x = (e.clientX - r.left) / 58 - 1, y = (e.clientY - r.top) / 58 - 1; const l = Math.max(1, Math.hypot(x, y)); joy = [x / l, y / l]; k.style.transform = `translate(${joy[0] * 34}px,${joy[1] * 34}px)`; }; j.onpointerdown = e => { j.setPointerCapture(e.pointerId); f(e); }; j.onpointermove = e => j.hasPointerCapture(e.pointerId) && f(e); j.onpointerup = j.onpointercancel = () => { joy = [0, 0]; k.style.transform = ''; }; }
  let pd = null; cv.addEventListener('pointerdown', e => { pd = { x: e.clientX, y: e.clientY, id: e.pointerId }; vuelo = null; $('menu').hidden = true; $('q').blur(); if (pie) cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (!pd || pd.id !== e.pointerId || !pie) return; an.y += (e.clientX - pd.x) * .0042; an.p = Math.max(-1.2, Math.min(1.3, an.p + (e.clientY - pd.y) * .0036)); pd.x = e.clientX; pd.y = e.clientY; }); for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => pd = null);
  C.addEventListener('end', () => { if (!sel && !yo) lista(); });

  // ---------- bucle
  const talla = () => { cam.aspect = innerWidth / innerHeight; R.setSize(innerWidth, innerHeight, false); marco(); cam.updateProjectionMatrix(); sucio = true; }; addEventListener('resize', talla); luz(); setInterval(luz, 60000); lista(); talla();
  const pv = V(), pins = () => { const w = innerWidth, h = innerHeight; M.est.forEach(e => { const lej = cam.position.distanceTo(e.v); e.v.y = e.y + (pie || plano || calor || lej < 260 ? 3.4 : e.hc); pv.copy(e.v).project(cam); const ve = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1 && (!pie || lej < 260); e.b.style.visibility = ve ? 'visible' : 'hidden'; if (ve) { e.b.style.transform = `translate(${(pv.x * .5 + .5) * w | 0}px,${(.5 - pv.y * .5) * h | 0}px) translate(-50%,-100%)`; e.b.style.zIndex = 9000 - lej | 0; } }); };
  let ant = performance.now(), t = 0, cuad = 0, lento = 0; const sx = V();
  const tick = ah => {
    const br = (ah - ant) / 1000, dt = Math.min(.05, br); ant = ah; t += dt; U.uT.value = quieto ? 0 : t;
    if (vuelo) { const v = vuelo; v.t = Math.min(1, v.t + br / v.s); const k = v.t < .5 ? 4 * v.t ** 3 : 1 - (-2 * v.t + 2) ** 3 / 2; cam.position.lerpVectors(v.p0, v.p1, k); cam.position.y += Math.sin(k * Math.PI) * v.alto; C.target.lerpVectors(v.o0, v.o1, k); if (v.t >= 1) { vuelo = null; if (!sel && !yo) lista(); } }
    if (pie) {
      const f = (T.has('w') || T.has('arrowup')) - (T.has('s') || T.has('arrowdown')) - joy[1], l = T.has('d') - T.has('a') + joy[0], v = T.has('shift') ? 9 : 4.2; an.y -= (T.has('arrowright') - T.has('arrowleft')) * dt * 1.7; su[0] += (f * v - su[0]) * Math.min(1, dt * 9); su[1] += (l * v - su[1]) * Math.min(1, dt * 9);
      const s = Math.sin(an.y), k = Math.cos(an.y), mx = (s * su[0] - k * su[1]) * dt, mz = (k * su[0] + s * su[1]) * dt, p = cam.position, ok = (x, z) => ![[.45, 0], [-.45, 0], [0, .45], [0, -.45]].some(([a, b]) => M.edificioEn(x + a, z + b)) && M.suelo(x, z) > .15; if (ok(p.x + mx, p.z)) p.x += mx; if (ok(p.x, p.z + mz)) p.z += mz; p.y += (M.suelo(p.x, p.z) + 1.7 - p.y) * Math.min(1, dt * 10); cam.lookAt(p.x + s * Math.cos(an.p), p.y + Math.sin(an.p), p.z + k * Math.cos(an.p)); if ((tc -= dt) < 0) { tc = .5; $('callen').textContent = calleCerca(p.x, p.z) || 'Donostia'; }
    } else { C.target.x = Math.max(-4500, Math.min(5000, C.target.x)); C.target.z = Math.max(-1100, Math.min(4500, C.target.z)); C.update(); const m = M.suelo(cam.position.x, cam.position.z) + 3; if (cam.position.y < m) cam.position.y = m; $('bru').style.transform = `rotate(${Math.atan2(cam.position.x - C.target.x, cam.position.z - C.target.z) / rad}deg)`; }
    const ob = pie ? cam.position : C.target, D_ = pie ? 0 : cam.position.distanceTo(C.target); const qc = calor && !pie ? 1 : 0; U.uCal.value += (qc - U.uCal.value) * Math.min(1, dt * 6); S.op(pie || plano ? 0 : S01(150, 420, D_) * (1 - U.uCal.value)); if (!vuelo && D_ < 1500) M.ventana(ob.x, ob.z);
    M.cielo.position.copy(cam.position); M.mar.position.set(cam.position.x, 0, cam.position.z); if (!quieto || cuad < 2) M.anima(dt, t);
    if (sucio || sx.distanceToSquared(cam.position) > (pie ? 100 : Math.max(100, (D_ * .06) ** 2))) { sombra(); sx.copy(cam.position); sucio = false; }
    R.render(E, cam); pins(); if (++cuad > 40) { lento = lento * .95 + br * .05; if (lento > .034 && dpr > .8) { dpr *= .8; R.setPixelRatio(dpr); talla(); lento = 0; cuad = 0; } } if (!window.__alto) requestAnimationFrame(tick);
  };
  window.__app = { cam, C, R, M, S, tick, elige, andar, refresca, ponPlano, est: M.est, get datos() { return datos; }, ponLuz: v => { luzM = v; luz(); }, info: () => R.info.render, ponHora() { }, tras: () => { vuelo = null; } };
  $('barra').style.width = '100%'; requestAnimationFrame(h => { ant = h; tick(h); $('carga').style.opacity = 0; setTimeout(() => $('carga').remove(), 650); });
}
main().catch(e => { console.error(e); $('cargat').textContent = /webgl/i.test(e.message) ? 'Este navegador no puede mostrar 3D. Prueba con otro.' : 'No se ha podido cargar la ciudad. Recarga la página.'; });
