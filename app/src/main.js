import '@fontsource-variable/grandstander/wght.css';
import './style.css';
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { buildCity, env, focus, time, height, toWorld, siteOf, limits } from './city.js';
import { Rack, decor, party } from './actors.js';
import { start } from './data.js';
import { touchMap } from './touch.js';
import { createSky } from './sky.js';
import { LOW, chosen, setLow, reload } from './perf.js';
import { buildWorld, surface } from './world.js';

const $ = s => document.querySelector(s), el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e; };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Dentro de la app oficial solo se usa el mapa: fichas, menús y sesión son los suyos.
const host = window.Bicis3D || (import.meta.env.DEV && location.hash === '#oficial' ? new Proxy({}, { get: (_, k) => k === 'systemDark' ? undefined : k === 'pos' ? () => new URLSearchParams(location.search).get('pos') || '' : (...a) => (window.calls ??= []).push([k, ...a]) }) : undefined), embed = !!host || location.hash === '#oficial';
if (embed) document.documentElement.classList.add('embed');
const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
await0();
function await0() { requestAnimationFrame(() => setTimeout(boot, 30)); } // deja pintar la pantalla de carga

function boot() {
  const rnd = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: !LOW, alpha: true, powerPreference: LOW ? 'low-power' : 'high-performance' });
  $('#gl').addEventListener('webglcontextlost', () => setTimeout(reload, 400)); // si el móvil recupera la gráfica, se vuelve a dibujar
  rnd.setPixelRatio(LOW ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, touch ? 1.75 : 2)); document.documentElement.classList.toggle('low', LOW);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 10, 30000);
  const hemi = new THREE.HemisphereLight('#ffffff', '#b9a5ff', 1.9); scene.add(hemi); const sun = new THREE.DirectionalLight('#fff4d6', 2.1); sun.position.set(-.55, .8, .5); scene.add(sun);
  const city = buildCity(scene, !touch), world = buildWorld(scene), rack = new Rack(scene), tickDecor = decor(scene, toWorld);
  const FAR = 6200; // altura máxima
  const ctl = new MapControls(cam, $('#gl')); Object.assign(ctl, { enableDamping: true, dampingFactor: .09, minDistance: 22, maxDistance: FAR, maxPolarAngle: 1.3, zoomToCursor: true, zoomSpeed: 1.4 });

  // --- cámara
  let W, H, shift = 0, lastTouch = -1e9, fly = null;
  const size = () => { W = innerWidth; H = innerHeight; rnd.setSize(W, H, false); cam.aspect = W / H; lens(); };
  // en pantallas de ordenador la lista está siempre a la vista, a la izquierda, y el mapa se centra en lo que queda
  const wideQ = matchMedia('(min-width:1000px) and (min-height:560px)'); let wide = !embed && wideQ.matches;
  const lens = () => { cam.setViewOffset(W, H, wide ? -215 : 0, wide ? 0 : H * shift, W, H); };
  addEventListener('resize', size); size();
  const homePose = () => { const [x, z] = toWorld(43.3165, -1.985), d = Math.min(FAR, Math.max(4200, 4300 / Math.min(1, cam.aspect * 1.05))); return { t: new THREE.Vector3(x, 0, z), d, pol: .82, az: -.18 }; };
  const pose = () => { const s = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)); return { t: ctl.target.clone(), d: s.radius, pol: s.phi, az: s.theta }; };
  const put = p => { ctl.target.copy(p.t); cam.position.setFromSpherical(new THREE.Spherical(p.d, p.pol, p.az)).add(p.t); cam.lookAt(p.t); };
  function flyTo(to, ms = 1900) {
    if (calm) ms = 1; return new Promise(res => { fly?.res(false); const a = pose(); to.az = a.az + Math.atan2(Math.sin(to.az - a.az), Math.cos(to.az - a.az)); fly = { a, b: to, t: 0, ms, res, arc: Math.min(1.2, a.t.distanceTo(to.t) / 2500) }; });
  }
  put(homePose());
  const grab = () => { lastTouch = performance.now(); fly?.res(false); fly = null; follow = null; ret = null; };
  // tocar la fila de bicis abre el desbloqueo; tocar fuera cierra la ficha
  const onRack = (x, y) => {
    if (!active || !near()) return false; const r = new THREE.Raycaster(); cam.updateMatrixWorld(); r.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam);
    const w = active.occ.length * .4 + 1.2; return r.ray.applyMatrix4(rack.root.matrixWorld.clone().invert()).intersectsBox(new THREE.Box3(new THREE.Vector3(-w, -.3, -1.9), new THREE.Vector3(w, 1.7, 2)));
  };
  const unlock = () => { if (!active) return; if (!active.d.total) { const p = rack.root.position.clone(); p.y += 9; say('No quedan bicis aquí', () => p, true, 2200); return; } host?.unlock(); };
  const tapGround = (x, y) => { if (onRack(x, y)) { if (sel !== active) select(active, false); if (embed) unlock(); return; } if (embed) { sel = null; drawDock(); } };
  ctl.addEventListener('start', grab);
  const glide = touchMap({ cam, ctl, size: () => [W, H], bounds: limits, min: () => active && Math.hypot(ctl.target.x - rack.root.position.x, ctl.target.z - rack.root.position.z) < 70 ? 34 : 150, max: FAR, onGrab: grab, onTap: tapGround, onZoom: g => { const p = pose(); flyTo({ t: g.setY(p.t.y), d: Math.max(60, p.d * .45), pol: p.pol, az: p.az }, 450); } });

  // el mapa no sale de la zona de San Sebastián y Lasarte: cuanto más lejos se mira, menos margen para moverse
  function keepIn() {
    const d = cam.position.distanceTo(ctl.target), t = ctl.target, fit = (v, a, b, m) => { m = Math.min(m, (b - a) / 2); return THREE.MathUtils.clamp(v, a + m, b - m); };
    const x = fit(t.x, limits[0], limits[2], d * .36 * cam.aspect) - t.x, z = fit(t.z, limits[1], limits[3], d * .26) - t.z; t.x += x; t.z += z; cam.position.x += x; cam.position.z += z;
  }

  // --- rótulos
  const LB = [['Parte Vieja', 43.3238, -1.9842], ['Centro', 43.3186, -1.9825], ['Gros', 43.3236, -1.9725], ['Egia', 43.3178, -1.9685], ['Amara', 43.3065, -1.9765], ['Antiguo', 43.3105, -2.007], ['Aiete', 43.3025, -1.991], ['Intxaurrondo', 43.3155, -1.9545], ['Altza', 43.3165, -1.931], ['La Concha', 43.3178, -1.9925, 'sea'], ['Ondarreta', 43.3178, -2.0035, 'sea'], ['Zurriola', 43.3275, -1.977, 'sea'], ['Urgull', 43.3248, -1.9905, 'hill'], ['Igeldo', 43.3215, -2.0115, 'hill'], ['Santa Clara', 43.3225, -1.9995, 'hill'], ['Ulia', 43.3315, -1.953, 'hill'], ['Anoeta', 43.3013, -1.9735], ['Igara', 43.3015, -2.0125], ['Añorga', 43.2868, -2.0015], ['Errekalde', 43.2806, -2.0060], ['Zubieta', 43.2695, -2.0365], ['Martutene', 43.2965, -1.9545], ['Astigarraga', 43.2815, -1.9485], ['Hernani', 43.2665, -1.9755], ['Lasarte-Oria', 43.2660, -2.0170, 'soon']]
    .map(l => [...l.slice(0, 3), l[3] || '', l[3] === 'soon' ? 0 : 700, 26000]).concat(
    [])
    .map(([n, a, b, c, lo, hi]) => { const e = el('div', 'lb ' + (c || ''), $('#labels')); e.textContent = e.dataset.t = n; if (c === 'soon') el('small', '', e).textContent = 'Próximamente'; const [x, z] = toWorld(a, b); return { e, lo, hi, p: new THREE.Vector3(x, surface(x, z) + 45, z), w: n.length * 9 + 10, h: c === 'soon' ? 58 : 20 }; });

  // --- estaciones
  let list = [], byId = new Map(), sel = null, active = null, ret = null, follow = null, moves = [], online = null, stamp = 0, following = !calm;
  let kind = 't'; const val = d => kind === 'n' ? d.n : kind === 'e' ? d.e : kind === 'h' ? d.empty : d.total;
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, detail = d => `${pl(d.n, 'normal', 'normales')}, ${pl(d.e, 'eléctrica', 'eléctricas')}, ${pl(d.empty, 'hueco', 'huecos')}`;
  const pin = st => { const v = val(st.d); st.e.firstChild.firstChild.textContent = v; st.e.style.setProperty('--c', col(v)); };
  const col = n => n === 0 ? '#cfc8e6' : n < 4 ? '#ffb03d' : '#3fe08f';
  function sync(st) { // ajusta los huecos dibujados a los datos
    const cap = Math.max(1, st.d.total + st.d.empty); let o = st.occ;
    if (!o || o.length !== cap) { o = st.occ = Array(cap).fill(null); }
    for (const k of ['n', 'e']) { let have = o.filter(v => v === k).length, want = st.d[k]; while (have > want) { const i = o.map((v, i) => v === k ? i : -1).filter(i => i >= 0); o[i[Math.random() * i.length | 0]] = null; have--; } }
    for (const k of ['n', 'e']) { let have = o.filter(v => v === k).length, want = st.d[k]; while (have < want) { const i = o.map((v, i) => v ? -1 : i).filter(i => i >= 0); if (!i.length) break; o[i[Math.random() * i.length | 0]] = k; have++; } }
  }
  // en la app oficial solo se animan los movimientos a menos de 500 m de ti (o del centro del mapa si no hay ubicación)
  let mePos = null; const RADIUS = 500;
  const away = st => { const c = mePos || ctl.target; return Math.hypot(st.x - c.x, st.z - c.z); };
  function onData(s, ev, at) {
    stamp = at; const before = new Map([...byId].map(([k, v]) => [k, v.occ]));
    for (const d of s) {
      let st = byId.get(d.id);
      if (!st) { const [x, z] = toWorld(d.lat, d.lon); st = { id: d.id, x, z, p: new THREE.Vector3(x, height(x, z) + 14, z) }; const b = st.e = el('button', 'mk', $('#labels')); b.innerHTML = '<b><span></span></b><i class="tt"><u></u><small></small></i>'; b.onclick = () => select(st); byId.set(d.id, st); }
      const ch = st.d && st.d.total !== d.total; st.d = d; pin(st); st.e.setAttribute('aria-label', `${d.name}, ${d.total} bicis`); st.e.lastChild.firstChild.textContent = d.name; st.e.lastChild.lastChild.textContent = detail(d);
      if (ch) { st.e.classList.remove('bump'); void st.e.offsetWidth; st.e.classList.add('bump'); }
    }
    const ids = new Set(s.map(d => d.id)); for (const [k, v] of byId) if (!ids.has(k)) { v.e.remove(); byId.delete(k); }
    list = [...byId.values()]; moves.unshift(...ev); if (embed) ev = ev.filter(e => byId.has(e.id) && away(byId.get(e.id)) <= RADIUS); const evIds = new Set(ev.map(e => e.id));
    // las estaciones con movimiento pendiente conservan la foto anterior hasta su animación
    for (const st of list) if (!evIds.has(st.id) && !queue.some(q => q.id === st.id) && playing?.id !== st.id) { sync(st); }
    for (const e of ev) { if (!before.get(e.id)) sync(byId.get(e.id)); queue.push(e); }
    moves.length = Math.min(moves.length, 60); if (queue.length > 6) for (const q of queue.splice(0, queue.length - 6)) if (!queue.some(o => o.id === q.id)) sync(byId.get(q.id));
    if (active && !playing && !evIds.has(active.id)) { rack.st.occ.length === active.occ.length && rack.st.occ === active.occ ? rack.refresh() : show(active, true); }
    drawDock(); if (!$('#sheet').hidden) drawList(); pump();
  }
  const show = (st, force) => { if (active === st && !force) return; st.site ??= siteOf(st.x, st.z); if (!st.occ) sync(st); active = st; rack.show({ site: st.site, occ: st.occ }); focus.value.set(st.site.x, st.site.z, focus.value.z * .2); city.setDetail(st.site.x, st.site.z); };
  const framing = (st, d, pt) => { const s = st.site, wide = Math.min(1, cam.aspect); return { t: pt || new THREE.Vector3(s.x + s.nx * 5, rack.root.position.y + 2, s.z + s.nz * 5), d: d || Math.min(118, 62 / wide), pol: 1.02, az: Math.atan2(s.nx, s.nz) + .42 }; };
  function select(st, move = true) { lastTouch = performance.now(); ret = null; sel = st; if (!embed) layer(); show(st); closeSheet(); drawDock(); if (move) flyTo(framing(st)); if (embed && st.d.total) setTimeout(() => { if (sel === st) say('¡Toca las bicis!', () => rack.root.position.clone().add(new THREE.Vector3(0, 9, 0)), true, 3200); }, 2100); }
  function home() { sel = null; ret = null; drawDock(); return flyTo(homePose()); }

  // --- cola de movimientos animados
  const queue = []; let playing = null, frame = 0;
  const pops = [];
  function say(txt, get, y = true, ms = 1500) { const e = el('div', 'pop' + (y ? ' y' : ''), $('#pops')), q = el('span', '', e); q.textContent = txt; q.style.animationDuration = ms + 'ms'; pops.push({ e, get, end: performance.now() + ms }); }
  async function pump(force) {
    if (playing || !queue.length) return;
    const idle = performance.now() - lastTouch > (embed ? 20000 : 7000) && (wide || $('#sheet').hidden);
    let i = force ? queue.findIndex(q => q === force) : queue.findIndex(q => q.id === active?.id && near());
    const roam = i < 0 && following && idle && !sel; if (i < 0 && roam) i = 0;
    if (i < 0) { // sin animar: se conserva en la lista y se actualiza la estación
      while (queue.length > 4) { const q = queue.shift(); if (!queue.some(o => o.id === q.id)) sync(byId.get(q.id)); } drawDock(); return;
    }
    const ev = queue.splice(i, 1)[0], st = byId.get(ev.id); if (!st) return pump(); playing = ev;
    if (roam && !ret) ret = pose(); if (!st.occ) sync(st);
    show(st); const occ = st.occ, n = Math.min(ev.count, 4); drawDock();
    const slots = []; for (let k = 0; k < n; k++) { const kd = ev.kinds[k]; let c = occ.map((v, i) => (ev.type === 'take' ? v === kd : !v) && !slots.some(s => s.i === i) ? i : -1).filter(i => i >= 0); if (!c.length && ev.type === 'take') c = occ.map((v, i) => v && !slots.some(s => s.i === i) ? i : -1).filter(i => i >= 0); if (!c.length) break; const m = (occ.length - 1) / 2; c.sort((a, b) => Math.abs(a - m) - Math.abs(b - m)); const i = c[Math.min(c.length - 1, Math.random() * 5 | 0)]; slots.push({ i, kd: ev.type === 'take' ? occ[i] : kd }); }
    if (slots.length) {
      const pt = rack.slotPos(slots[0].i), d = Math.min(46, Math.max(24, 19 / Math.min(1, cam.aspect))), fr = framing(st, d, pt);
      const still = embed && sel === st; // con la ficha abierta la cámara no se mueve
      if (ev.type === 'take' && !still) await flyTo(fr, 2100);
      if (active !== st) { sync(st); playing = null; drawDock(); return; } // el usuario se ha ido a otra estación
      const jobs = slots.map((s, k) => new Promise(r => setTimeout(() => { const j = rack.play(ev.type, s.i, s.kd, (m, a) => say(m, () => a.pp.clone().add(new THREE.Vector3(0, 5, 0)))); if (!k && !still && (!fly || ev.type === 'return')) follow = { a: rack.acts.at(-1), type: ev.type, pt }; j.then(r); }, k * 1700)));
      if (ev.type === 'return' && !still) { flyTo(fr, 2100); }
      const head = () => rack.root.position.clone().add(new THREE.Vector3(0, 13, 0));
      setTimeout(() => say((ev.type === 'take' ? '−' : '+') + ev.count + (ev.count > 1 ? ' bicis' : ' bici'), head, false, 1500), ev.type === 'take' ? 4300 : 6000);
      await Promise.all(jobs); follow = null; if (active === st) focus.value.set(st.site.x, st.site.z, focus.value.z); if (active !== st) { sync(st); playing = null; drawDock(); return; }
    }
    sync(st); if (active === st) rack.refresh();
    playing = null; drawDock();
    if (queue.length) return pump();
    await new Promise(r => setTimeout(r, 1200)); if (ret && !playing && !queue.length && !sel) { const r = ret; ret = null; flyTo(r, 2200); }
  }
  setInterval(() => pump(), 1500);
  const near = () => active && cam.position.distanceTo(rack.root.position) < 320;

  // --- interfaz
  const phrase = e => { const n = byId.get(e.id)?.d.name || 'una estación', c = e.count; return e.type === 'take' ? (c > 1 ? `Han cogido ${c} bicis en ${n}` : `Alguien ha cogido una bici en ${n}`) : (c > 1 ? `Han devuelto ${c} bicis en ${n}` : `Alguien ha devuelto una bici en ${n}`); };
  const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${s / 60 | 0} min` : `hace ${s / 3600 | 0} h`; };
  const cell = (n, t, c) => `<div style="--c:${c}"><strong>${n}</strong>${t}</div>`;
  const ic = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
  const MENU = `<div class="menu"><button data-tab="viaje">${ic('<circle cx="6" cy="16.5" r="3.7"/><circle cx="18" cy="16.5" r="3.7"/><path d="M6 16.5 9.5 9h6l2.5 7.5M9.5 9l3 7.500 3.500-7.500M15 6h2.500"/>'.replaceAll('500', '5'))}<b>Viaje</b></button><button data-tab="info">${ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5M12 7.6v.2"/>')}<b>Info</b></button><button data-tab="cuenta">${ic('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>'.replaceAll('700', '7').replaceAll('500', '5'))}<b>Cuenta</b></button><button class="go" data-tab="desbloquear" aria-label="Escanear el código QR de una bici">${ic('<path d="M3.5 8V5.500a2 2 0 0 1 2-2H8M16 3.500h2.500a2 2 0 0 1 2 2V8M20.500 16v2.500a2 2 0 0 1-2 2H16M8 20.500H5.500a2 2 0 0 1-2-2V16"/><path d="M8 8h3v3H8zM14.500 8.200h1.500M8.200 14.500v1.500M13.500 13.500h2.500v2.500"/>'.replaceAll('500', '5').replaceAll('200', '2'))}<b>Escanear QR</b></button></div>`;
  let dockKey = '';
  function drawDock() {
    let h; const here = playing && playing.id === sel?.id;
    if (sel) {
      const d = sel.d, same = d.addr.toLowerCase() === d.name.toLowerCase() || !d.addr;
      h = `<div class="card"><button class="x" data-a="x" aria-label="Cerrar"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button><h2>${esc(d.name)}</h2><p class="ad">${same ? 'San Sebastián' : esc(d.addr)}${d.open ? '' : ' · Fuera de servicio'}</p><div class="nums">${cell(d.n, 'Normales', '#a8d0fa')}${cell(d.e, 'Eléctricas', '#9deb9f')}${cell(d.empty, 'Huecos', '#e3dcff')}</div>${embed ? `${here ? `<p class="tip">${esc(phrase(playing))}</p>` : ''}<div class="two"><button class="btn go" data-a="unlock" ${d.total ? '' : 'disabled'}>${d.total ? 'Desbloquear' : 'Sin bicis'}</button><button class="btn w" data-a="info">Más datos</button></div></div>` : ''}<div class="row" ${embed ? 'hidden' : ''}><p>${here ? esc(phrase(playing)) : 'Si alguien coge una bici, lo verás aquí.'}</p></div></div>`;
    } else {
      const s = list.reduce((a, x) => [a[0] + x.d.n, a[1] + x.d.e, a[2] + x.d.empty], [0, 0, 0]), pend = !playing && queue[0], last = moves[0];
      const nr = mePos && inCity() && [...list].filter(x => x.d.total).sort((a, b) => away(a) - away(b))[0], far = nr && away(nr);
      const msg = playing ? phrase(playing) : pend ? phrase(pend) : nr ? `La más cercana: ${nr.d.name}, a ${far < 950 ? Math.round(far / 10) * 10 + ' m' : (far / 1000).toFixed(1).replace('.', ',') + ' km'}` : last ? `${phrase(last)}, <span data-ago="${last.at}">${ago(last.at)}</span>` : list.length ? embed ? 'Esperando a que alguien coja una bici cerca de ti…' : 'Esperando a que alguien coja una bici…' : online === false ? 'No hay conexión. Lo intento otra vez enseguida.' : 'Cargando las bicis…';
      h = `<div class="card"><div class="nums">${cell(list.length ? s[0] : '–', 'Normales', '#a8d0fa')}${cell(list.length ? s[1] : '–', 'Eléctricas', '#9deb9f')}${cell(list.length ? s[2] : '–', 'Huecos', '#e3dcff')}</div><div class="row"><p>${last && !playing && !pend && !nr ? msg : esc(msg)}</p>${pend ? '<button class="btn" data-a="see">Verlo</button>' : nr && !playing ? `<button class="btn" data-a="near" data-id="${nr.id}">Ir</button>` : ''}</div></div>`;
    }
    if (embed && !sel) h += MENU;
    if (h !== dockKey) { dockKey = h; $('#dock').innerHTML = h; shift = sel ? .13 : .06; lens(); }
  }
  $('#dock').onclick = e => { const go = e.target.closest('[data-tab]')?.dataset.tab; if (go) return go === 'desbloquear' ? host?.unlock() : go === 'info' ? openInfo() : host?.tab(go); const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'x') { home(); unlayer(); } if (a === 'near') { const st = byId.get(e.target.closest('[data-id]').dataset.id); if (st) select(st); } if (a === 'unlock') unlock(); if (a === 'info' && sel) host?.tap(sel.d.lat, sel.d.lon); if (a === 'see' && queue[0]) { if (!sel) ret = pose(); pump(queue[0]); } };
  // información del mapa: explica los pines, las bicis y los botones que de verdad se ven
  const PINS = [[7, 'Hay bicis de sobra', 'El número dice cuántas hay ahora'], [2, 'Quedan pocas', 'Entre una y tres'], [0, 'No quedan bicis', 'Pero puedes devolver la tuya']];
  let noche = false; function openInfo() {
    const svg = id => $(id + ' svg').outerHTML, line = (a, b, c) => `<div class="ln">${a}<p><b>${b}</b>${c ? `<small>${c}</small>` : ''}</p></div>`;
    $('#info').innerHTML = `<div class="ih"><h2>Información</h2><button data-i="x" aria-label="Cerrar">${ic('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div><div class="is"><div class="card"><h3>Las estaciones</h3>${PINS.map(([n, b, c]) => line(`<i class="pn" style="--c:${col(n)}"><s>${n}</s></i>`, b, c)).join('')}${line('<i class="pt"></i>', 'Punto pequeño', 'Hay otra estación muy cerca: acércate para verla')}</div><div class="card"><h3>Las bicis</h3><div class="nums"><div style="--c:#a8d0fa">Azul<br>Normal</div><div style="--c:#9deb9f">Verde<br>Eléctrica</div><div style="--c:#e3dcff">Hueco<br>Libre</div></div></div><div class="card"><h3>Los botones</h3>${[['#bList', 'Buscar una estación'], ['#bHome', 'Ver toda la ciudad'], ['#bMe', 'Ir a donde estás'], ['#bFollow', 'Seguir los movimientos en directo'], ['#bDark', 'Claro, oscuro o negro puro'], ['#bLow', 'Bajos recursos, si va lento']].map(([i, t]) => line(`<i class="bt">${svg(i)}</i>`, t)).join('')}</div><div class="card"><h3>Moverte por el mapa</h3><p class="tx">Un dedo lo mueve. Dos dedos acercan y giran, y si los subes o bajas a la vez lo inclinan. Un doble toque acerca. Los controles se encogen mientras lo mueves.</p></div>${embed ? '<button class="btn" data-i="of">Ayuda oficial del servicio</button>' : ''}</div>`;
    $('#info').hidden = false; host?.night?.(false); $('#dock').style.visibility = 'hidden';
  }
  $('#info').onclick = e => { const a = e.target.closest('[data-i]')?.dataset.i; if (!a) return; $('#info').hidden = true; host?.night?.(noche); $('#dock').style.visibility = ''; if (a === 'of') host?.tab('info'); };
  let noteT; const note = txt => { const n = $('#note'); n.textContent = txt; n.hidden = false; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; clearTimeout(noteT); noteT = setTimeout(() => n.hidden = true, 2600); };
  $('#city').onclick = () => note('Próximamente para más ciudades');
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { } };
  // modo: 0 claro, 1 oscuro morado (el normal), 2 negro puro
  let mode = 0; function setDark(m, save) { mode = +m; const on = mode > 0, c = document.documentElement.classList; c.toggle('dark', on); c.toggle('negro', mode === 2); $('#bDark').setAttribute('aria-pressed', on); $('#bDark').setAttribute('aria-label', ['Modo claro. Pulsa para el oscuro', 'Modo oscuro morado. Pulsa para negro puro', 'Modo negro puro. Pulsa para el claro'][mode]); $('meta[name=theme-color]').content = ['#7fe3f0', '#17113a', '#000000'][mode]; if (save) store('oscuro', mode); if (host?.modo) host.modo(mode); else host?.dark?.(on); }
  const pref = matchMedia('(prefers-color-scheme:dark)'), saved = store('oscuro'); setDark(saved ? +saved : (host?.systemDark ? !!host.systemDark() : pref.matches));
  pref.addEventListener('change', e => { if (!store('oscuro')) setDark(e.matches); });
  $('#bLow').setAttribute('aria-pressed', LOW); $('#bLow').onclick = () => { note(LOW ? 'Volviendo al modo completo…' : 'Activando bajos recursos…'); setTimeout(() => setLow(!LOW), 700); };
  $('#bDark').onclick = () => { setDark((mode + 1) % 3, true); note(['Modo claro', 'Modo oscuro', 'Negro puro'][mode]); };
  let tab = 's';
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function drawList() {
    const q = norm($('#q').value.trim()), L = $('#list'); $('#q').parentElement.style.display = '';
    if (tab === 'm') { L.innerHTML = moves.length ? moves.map(m => `<button class="it" data-id="${m.id}"><em style="--c:${m.type === 'take' ? '#ff8fa3' : '#8df0c8'}">${m.type === 'take' ? '−' : '+'}${m.count}</em><span>${esc(byId.get(m.id)?.d.name || '')}<small>${m.type === 'take' ? 'Cogida' : 'Devuelta'}${m.count > 1 ? 's' : ''} ${ago(m.at)}</small></span></button>`).join('') : '<p class="emp">Aún no se ha movido ninguna bici desde que abriste la app. Se comprueba cada pocos segundos.</p>'; return; }
    const r = list.filter(s => !q || norm(s.d.name + ' ' + s.d.addr).includes(q)).sort((a, b) => (kind === 't' ? 0 : val(b.d) - val(a.d)) || a.d.name.localeCompare(b.d.name, 'es'));
    L.innerHTML = r.map(s => `<button class="it${s === sel ? ' on' : ''}" data-id="${s.id}"><em style="--c:${col(val(s.d))}">${val(s.d)}</em><span>${esc(s.d.name)}<small>${wide ? detail(s.d) : `${pl(s.d.e, 'eléctrica', 'eléctricas')}, ${pl(s.d.empty, 'hueco', 'huecos')}`}</small></span></button>`).join('') || '<p class="emp">Ninguna estación se llama así. Prueba con el nombre de la calle.</p>';
  }
  const closeSheet = () => { if (wide) return drawList(); $('#sheet').hidden = true; $('#q').blur(); $('#dock').style.visibility = ''; };
  $('#bList').onclick = () => { if (!embed) layer(); $('#sheet').hidden = false; $('#dock').style.visibility = 'hidden'; drawList(); }; $('#bClose').onclick = () => { closeSheet(); if (!sel) unlayer(); }; $('#q').oninput = () => { if (tab === 'm') setTab('s'); drawList(); };
  const setTab = t => { tab = t; document.querySelectorAll('#seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === t)); }; $('#seg').onclick = e => { const b = e.target.closest('button'); if (b) { setTab(b.dataset.s); drawList(); } };
  $('#list').onclick = e => { const b = e.target.closest('[data-id]'); if (b && byId.has(b.dataset.id)) select(byId.get(b.dataset.id)); };
  $('#bHome').onclick = () => { closeSheet(); home(); unlayer(); };
  $('#bFollow').setAttribute('aria-pressed', following); $('#bFollow').onclick = () => { following = !following; $('#bFollow').setAttribute('aria-pressed', following); if (following) lastTouch = -1e9; };
  // botón atrás de Android: primero cierra lo que esté abierto
  const layer = () => { if (!history.state?.l) history.pushState({ l: 1 }, ''); }, unlayer = () => { if (history.state?.l) history.back(); };
  // ordenador: panel fijo, filtro por tipo y atajos de teclado
  const setKind = k => { kind = k; document.querySelectorAll('#kind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); list.forEach(pin); if (tab === 'm') setTab('s'); drawList(); $('#list').scrollTop = 0; };
  $('#kind').onclick = e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.k); };
  const setWide = () => { wide = !embed && wideQ.matches; document.documentElement.classList.toggle('wide', wide); $('#dock').style.visibility = ''; $('#sheet').hidden = !wide; if (wide) drawList(); else if (kind !== 't') { setKind('t'); } lens(); };
  wideQ.addEventListener('change', setWide); setWide();
  new ResizeObserver(() => document.documentElement.style.setProperty('--dock', $('#dock').offsetHeight + 'px')).observe($('#dock'));
  for (const t of ['wheel', 'pointerdown', 'input']) $('#sheet').addEventListener(t, () => lastTouch = Math.max(lastTouch, performance.now()), { passive: true });
  addEventListener('keydown', e => { if (!wide) return; const typing = document.activeElement === $('#q'); if (e.key === '/' && !typing) { e.preventDefault(); $('#q').focus(); } if (e.key === 'Escape') { if (typing && $('#q').value) { $('#q').value = ''; drawList(); } else { $('#q').blur(); if (sel) { home(); unlayer(); drawList(); } } } if (e.key === 'Enter' && typing) $('#list .it')?.click(); });
  addEventListener('popstate', () => { if (!wide && !$('#sheet').hidden) closeSheet(); else if (sel) home(); });
  setInterval(() => { const l = $('#live'); l.classList.toggle('off', online === false); l.lastChild.textContent = online === null ? 'Conectando…' : online ? `En directo, ${ago(stamp)}` : stamp ? `Sin conexión, datos de ${ago(stamp)}` : 'Sin conexión'; document.querySelectorAll('[data-ago]').forEach(e => e.textContent = ago(+e.dataset.ago)); }, 1000);

  // --- tu posición: punto azul, círculo de 100 m y vista inicial
  const me = el('div', 'me', $('#labels')), START = 100; let zone = null, opened = false;
  const inCity = () => mePos && mePos.x > limits[0] && mePos.x < limits[2] && mePos.z > limits[1] && mePos.z < limits[3];
  const mePose = () => ({ t: mePos.clone(), d: START * 1.3 / (Math.tan(cam.fov * Math.PI / 360) * Math.min(1, cam.aspect)), pol: .72, az: -.18 }); // 100 m a cada lado
  function setMe(lat, lon) {
    const [x, z] = toWorld(lat, lon); if (mePos && Math.hypot(mePos.x - x, mePos.z - z) < 4) return; mePos = new THREE.Vector3(x, surface(x, z) + 3, z);
    if (zone) { scene.remove(zone); zone.geometry.dispose(); } const v = [], n = 48; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + .58) / n * 6.2832, q = (r, k) => { const X = x + Math.cos(k) * r, Z = z + Math.sin(k) * r; return [X, surface(X, Z) + 2.5, Z]; }; v.push(...q(START, a), ...q(START + 3.5, a), ...q(START, b), ...q(START, b), ...q(START + 3.5, a), ...q(START + 3.5, b)); }
    zone = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)), new THREE.MeshBasicMaterial({ color: '#2f7bff', side: THREE.DoubleSide, transparent: true, opacity: .85, depthTest: false })); zone.renderOrder = 4; scene.add(zone);
    $('#bMe').hidden = false; drawDock(); if (!opened) { opened = true; if (inCity() && !sel && lastTouch < 0) { ret = null; frame < 2 ? put(mePose()) : flyTo(mePose(), 1600); lastTouch = performance.now(); } }
  }
  $('#bMe').hidden = !embed; $('#bMe').onclick = () => { closeSheet(); if (!mePos) { opened = false; lastTouch = -1e9; host?.locate(); return; } lastTouch = performance.now(); sel = null; ret = null; drawDock(); flyTo(mePose()); };
  const p0 = host?.pos?.(); if (typeof p0 === 'string' && p0) setMe(...p0.split(',').map(Number));
  if (!embed && navigator.geolocation) navigator.geolocation.watchPosition(p => setMe(p.coords.latitude, p.coords.longitude), () => { }, { enableHighAccuracy: true, maximumAge: 15000 });

  // --- puente con la app oficial
  if (embed) {
    window.oficial = {
      inset(t, b) { const s = document.documentElement.style; s.setProperty('--safe-area-inset-top', t + 'px'); s.setProperty('--safe-area-inset-bottom', b + 'px'); },
      me: setMe,
    };
    // recorrido de un viaje, dibujado como una cinta sobre el terreno
    let way = null;
    window.oficial.route = pts => {
      if (way) { scene.remove(way); way = null; } if (!pts || pts.length < 2) return;
      const q = pts.map(([a, b]) => { const [x, z] = toWorld(a, b); return new THREE.Vector3(x, height(x, z) + 7, z); }), c = new THREE.CatmullRomCurve3(q, false, 'centripetal'), box = new THREE.Box3().setFromPoints(q), sz = box.getSize(new THREE.Vector3()), R = Math.max(4, Math.max(sz.x, sz.z) / 130), n = Math.min(900, q.length * 6);
      way = new THREE.Group(); way.add(new THREE.Mesh(new THREE.TubeGeometry(c, n, R * 1.7, 6), new THREE.MeshBasicMaterial({ color: '#1c1646', side: THREE.BackSide })), new THREE.Mesh(new THREE.TubeGeometry(c, n, R, 6), new THREE.MeshBasicMaterial({ color: '#ffd21f' }))); scene.add(way);
      sel = null; ret = null; drawDock(); flyTo({ t: box.getCenter(new THREE.Vector3()), d: Math.max(420, Math.max(sz.x / Math.min(1, cam.aspect), sz.z) * 1.9), pol: .7, az: 0 });
    };
  }

  // --- bucle
  const v = new THREE.Vector3(), project = p => { v.copy(p).project(cam); return v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 ? [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H] : null; };
  const tm = new THREE.Timer(), seenCam = new THREE.Vector3(); let moving = 0, wasMov = false;
  function marks(dist) {
    const full = [], hit = (x, y, w, h, l) => l.some(r => Math.abs(r[0] - x) < (r[2] + w) / 2 && Math.abs(r[1] - y) < (r[3] + h) / 2);
    const pr = [...list].sort((a, b) => (b === sel) - (a === sel) || b.d.total - a.d.total);
    for (const s of pr) { const p = s.xy; if (!p) continue; const c = p[1] - 27, on = s === sel || !hit(p[0], c, 37, 40, full); if (on) full.push([p[0], c, 37, 40]); s.e.classList.toggle('dot', !on); s.e.classList.toggle('sel', s === sel); }
    for (const l of LB) l.on = !!l.xy && dist > l.lo && dist < l.hi && !hit(l.xy[0], l.xy[1], l.w, l.h, full) && (full.push([l.xy[0], l.xy[1], l.w, l.h]), true);
  }
  let step = 0; if (import.meta.env.DEV) window.__ = { me: setMe, rnd, cam, ctl, rack, onData, get list() { return list; }, select, flyTo, pose, run(sec) { const n = sec * 30 | 0; for (let i = 0; i < n; i++) { step = 1 / 30; body(0); } step = 0; } };
  // bajos recursos: 30 imágenes por segundo mientras se usa y 12 en reposo
  let drawn = 0, slow = 0, count = 0, since = 0;
  function loop(ms) {
    requestAnimationFrame(loop);
    if (LOW) { const busy = fly || playing || rack.acts.length || pops.length || performance.now() - lastTouch < 2500; if (ms - drawn < (busy ? 31 : 80)) return; drawn = ms; }
    else if (!chosen && slow < 3 && !document.hidden) { count++; if (!since) { since = ms; count = 0; } else if (ms - since > 4000) { slow = count / (ms - since) * 1000 < 22 ? slow + 1 : 0; since = ms; count = 0; if (slow === 3) note('¿Va lento? Prueba el botón de la batería'); } }
    body(ms);
  }
  function body(ms) {
    if (!step) tm.update(ms); const dt = step || Math.min(LOW ? .1 : .05, tm.getDelta()); time.value += dt; frame++;
    if (fly) { const f = fly; f.t = Math.min(1, f.t + dt * 1000 / f.ms); const k = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), a = f.a, b = f.b; put({ t: a.t.clone().lerp(b.t, k), d: Math.exp(Math.log(a.d) * (1 - k) + Math.log(b.d) * k + Math.sin(k * Math.PI) * f.arc * (a.d < 900 && b.d < 900 ? 1.6 : 0)), pol: a.pol + (b.pol - a.pol) * k, az: a.az + (b.az - a.az) * k }); if (f.t >= 1) { fly = null; f.res(true); } }
    else {
      if (follow?.a.at) { const g = follow.a.at.clone(); g.y += 2; const d = g.sub(ctl.target).multiplyScalar(1 - Math.exp(-dt * 2.2)); ctl.target.add(d); cam.position.add(d); const c = 1 - Math.exp(-dt * 6); focus.value.x += (follow.a.at.x - focus.value.x) * c; focus.value.y += (follow.a.at.z - focus.value.y) * c; }
      glide(dt); ctl.update(); keepIn(); const gy = surface(cam.position.x, cam.position.z) + 6; if (cam.position.y < gy) cam.position.y = gy;
      if (!follow && frame % 5 === 0) { const ty = surface(ctl.target.x, ctl.target.z), k = (ty - ctl.target.y) * .1; if (ctl.target.distanceTo(cam.position) < 1500 && !sel) { ctl.target.y += k; cam.position.y += k; } }
    }
    // mientras mueves el mapa con el dedo, los controles se encogen para dejarlo ver
    const now2 = performance.now(), step2 = Math.hypot(cam.position.x - seenCam.x, cam.position.y - seenCam.y, cam.position.z - seenCam.z); seenCam.copy(cam.position);
    if (!fly && !follow && !wide && now2 - lastTouch < 1500 && step2 > cam.position.distanceTo(ctl.target) * .0015) moving = now2 + 550;
    const mov = now2 < moving && !fly; if (mov !== wasMov) { wasMov = mov; document.documentElement.classList.toggle('mov', mov); }
    const dist = cam.position.distanceTo(ctl.target); cam.near = Math.max(1, dist * .06); cam.far = world.tick(dist) * 1.3; cam.updateProjectionMatrix();
    if (!fly && !playing && frame % 30 === 0 && dist < 380) { let b = null, m = 130; for (const s of list) { const d = Math.hypot(s.x - ctl.target.x, s.z - ctl.target.z); if (d < m) { m = d; b = s; } } if (b && b !== active) show(b); }
    const want = active && cam.position.distanceTo(rack.root.position) < 420 ? 1 : 0; focus.value.z += (want - focus.value.z) * (1 - Math.exp(-dt * 5)); rack.root.visible = !!active && cam.position.distanceTo(rack.root.position) < 1400;
    city.lineOp.value = THREE.MathUtils.clamp(1.05 - Math.log10(Math.max(100, dist) / 100) * .52, .13, .85);
    const wx = sky.tick(dt, time.value, cam.aspect, rnd.getPixelRatio(), dist); city.edge.color.setRGB(env.amb.value.x, env.amb.value.y, Math.min(1, env.amb.value.z)); rack.update(dt); tickDecor(time.value, dist, wx); cam.updateMatrixWorld(); rnd.render(scene, cam);
    for (const s of list) s.xy = project(s.p); for (const l of LB) l.xy = dist > l.lo && dist < l.hi ? project(l.p) : null;
    { const p = mePos && project(mePos); me.style.display = p ? 'block' : 'none'; if (p) me.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; if (zone) zone.visible = dist < 1500; }
    if (frame % 9 === 1) marks(dist);
    for (const s of list) { const hide = !s.xy || (s === active && near()); s.e.style.display = hide ? 'none' : ''; if (!hide) { s.e.style.transform = `translate(${s.xy[0].toFixed(1)}px,${s.xy[1].toFixed(1)}px)`; s.e.style.zIndex = s === sel ? 9999 : s.xy[1] | 0; } }
    for (const l of LB) { l.e.style.display = l.on && l.xy ? '' : 'none'; if (l.on && l.xy) l.e.style.transform = `translate(${l.xy[0].toFixed(1)}px,${l.xy[1].toFixed(1)}px) translate(-50%,-50%)`; }
    for (let i = pops.length; i--;) { const p = pops[i]; if (performance.now() > p.end) { p.e.remove(); pops.splice(i, 1); continue; } v.copy(p.get()).project(cam); p.e.style.transform = `translate(${THREE.MathUtils.clamp((v.x + 1) / 2 * W, 80, W - 80)}px,${THREE.MathUtils.clamp((1 - v.y) / 2 * H, 60, H)}px)`; }
  }
  const sky = createSky({ scene, hemi, sun, calm, onChange: w => { party.hat = w.cal.fest === 'navidad'; noche = w.night; host?.night?.(noche && $('#info').hidden); } }); if (import.meta.env.DEV) window.__.sky = sky;
  drawDock(); start({ onData, onStatus: (ok) => { online = ok; if (!list.length) drawDock(); } });
  requestAnimationFrame(loop); setTimeout(() => { $('#load').classList.add('ok'); host?.ready(); }, 350);
}
