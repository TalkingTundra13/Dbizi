// El cielo de San Sebastián: hora real, tiempo que hace y época del año.
import * as THREE from 'three';
import { LOW } from './perf.js';
import { env, roads, height, isSoon, toWorld } from './city.js';

const LAT = 43.318, LON = -1.981;
const API = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,temperature_2m,cloud_cover,wind_speed_10m&timezone=Europe%2FMadrid&forecast_days=1`;

// altura del sol en grados: así la noche llega a su hora aunque no haya conexión
export function sunAlt(d = new Date()) {
  const r = Math.PI / 180, n = d / 864e5 - 10957.5, L = 280.46 + .9856474 * n, g = (357.528 + .9856003 * n) * r, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), h = (280.46061837 + 360.98564736629 * n + LON) * r - ra;
  return Math.asin(Math.sin(LAT * r) * Math.sin(dec) + Math.cos(LAT * r) * Math.cos(dec) * Math.cos(h)) / r;
}
const local = d => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', month: 'numeric', day: 'numeric', year: 'numeric', hour: 'numeric', weekday: 'short', hour12: false }).formatToParts(d).map(x => [x.type, x.value])); return { m: +p.month, d: +p.day, y: +p.year, h: +p.hour % 24 }; };
export function calendar(date = new Date()) {
  const { m, d, y, h } = local(date), k = m * 100 + d;
  const season = k >= 320 && k < 621 ? 'primavera' : k >= 621 && k < 923 ? 'verano' : k >= 923 && k < 1221 ? 'otoño' : 'invierno';
  // Semana Grande: del sábado anterior al 15 de agosto al siguiente
  const a = new Date(Date.UTC(y, 7, 15)), big0 = 815 - ((a.getUTCDay() + 1) % 7 || 7);
  const fest = k >= 1208 || k <= 106 ? 'navidad' : k === 120 ? 'tamborrada' : k >= big0 && k <= big0 + 7 ? 'semana grande' : '';
  const fireworks = (k === 1231 && h >= 23) || (k === 101 && h < 2) || (fest === 'semana grande' && h >= 22);
  return { season, fest, fireworks };
}
export function kind(code) {
  if (code >= 95) return 'tormenta'; if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'nieve';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'lluvia'; if (code === 45 || code === 48) return 'niebla';
  return code === 3 ? 'nublado' : code === 2 ? 'nubes' : 'despejado';
}
const NAME = { tormenta: 'Tormenta', nieve: 'Nieve', lluvia: 'Lluvia', niebla: 'Niebla', nublado: 'Nublado', nubes: 'Nubes y claros', despejado: 'Despejado' };
const I = { sol: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M18.7 5.300l-1.4 1.400M6.7 17.300l-1.4 1.4"/>', luna: '<path d="M19.5 14.500A8 8 0 0 1 9.5 4.500a8 8 0 1 0 10 10z"/>', nube: '<path d="M7 18.500a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.6 1 3.6 3.6 0 0 1-.3 7z"/>', lluvia: '<path d="M7 14a3.8 3.8 0 0 1-.3-7.5 5.5 5.5 0 0 1 10.6 1A3.3 3.3 0 0 1 17 14zM8 17.500l-1 3M12.5 17.500l-1 3M17 17.500l-1 3"/>', tormenta: '<path d="M7 13.500a3.8 3.8 0 0 1-.3-7.5 5.5 5.5 0 0 1 10.6 1 3.3 3.3 0 0 1-.3 6.500M13 11l-3 5h4l-3 5"/>', nieve: '<path d="M12 3v18M4.2 7.500l15.6 9M19.8 7.500l-15.6 9"/>', niebla: '<path d="M4 8h13M7 12h13M4 16h11"/>' };
const icon = (k, night) => `<svg viewBox="0 0 24 24">${{ despejado: night ? I.luna : I.sol, nubes: I.nube, nublado: I.nube }[k] || I[k]}</svg>`;

// color de la luz sobre el mapa
const LIGHT = { despejado: [1, 1, 1], nubes: [.97, .97, .99], nublado: [.85, .87, .93], niebla: [.92, .94, .97], lluvia: [.70, .75, .87], nieve: [.90, .94, 1.02], tormenta: [.52, .55, .72] };
const SKY = { dia: { despejado: ['#5fd0f5', '#b9f3ee', '#ffe9c9'], nubes: ['#6fcdee', '#bfeaf0', '#fbeed8'], nublado: ['#93b4cc', '#bfd2de', '#dfe3e6'], niebla: ['#c3d3de', '#dbe5ea', '#eef1f2'], lluvia: ['#5f7f9f', '#86a3ba', '#a9bccb'], nieve: ['#a9c4dc', '#d3e3f0', '#f3f8fc'], tormenta: ['#2f3560', '#4d5685', '#7a7fa6'] }, ocaso: ['#5b4bb0', '#ff8f7a', '#ffd08a'], noche: ['#0c0a33', '#1f1b5e', '#3d3590'], nocheGris: ['#11122f', '#23264f', '#3a3f6b'] };

export function createSky({ scene, hemi, sun, calm, onChange }) {
  const $ = s => document.querySelector(s), root = document.documentElement;
  const S = { code: 0, temp: null, cloud: 10, wind: 8, alt: sunAlt(), cal: calendar(), known: false }, amb = new THREE.Vector3(1, 1, 1);
  let K = 'despejado', force = null, wet = 0, snow = 0, bolt = 4, flash = 0, night = 0;

  // --- farolas y luces de Navidad
  const P = [], CO = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const r of LOW ? [] : roads) { if (r.k < 2 || r.k > 5) continue; let acc = rnd() * 60; for (let i = 0; i + 1 < r.q.length; i++) { const [ax, az] = r.q[i], [bx, bz] = r.q[i + 1], L = Math.hypot(bx - ax, bz - az); for (; acc < L; acc += 62) { const t = acc / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (isSoon(x, z)) continue; P.push(x, height(x, z) + 7, z); CO.push(rnd()); } acc -= L; } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('h', new THREE.Float32BufferAttribute(CO, 1));
  const lm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { n: { value: 0 }, xmas: { value: 0 }, t: { value: 0 }, px: { value: 1 } },
    vertexShader: `attribute float h; uniform float n,xmas,t,px; varying vec3 c; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(26000./-m.z,4.5,46.)*px; vec3 w=vec3(1.,.78,.36); vec3 f=h<.25?vec3(1.,.25,.35):h<.5?vec3(.25,1.,.55):h<.75?vec3(.35,.6,1.):vec3(1.,.8,.3); c=mix(w,f*(.6+.4*sin(t*2.5+h*40.)),xmas)*n; }`,
    fragmentShader: `varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(c*(a*a*.75+step(d,.22)*.6),1.); }` });
  const lamps = new THREE.Points(lg, lm); lamps.frustumCulled = false; lamps.visible = false; scene.add(lamps);

  // --- lluvia y nieve, dibujadas sobre la pantalla
  const N = LOW ? 130 : 420, RP = [], RS = []; for (let i = 0; i < N; i++) { const a = rnd(), b = rnd(), c = rnd(); for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [-1, 1], [1, 0], [1, 1]]) { RP.push(x, y, 0); RS.push(a, b, c); } }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3)); rg.setAttribute('s', new THREE.Float32BufferAttribute(RS, 3));
  const rm = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: 0 }, wet: { value: 0 }, snow: { value: 0 }, slant: { value: .12 }, asp: { value: 1 } },
    vertexShader: `attribute vec3 s; uniform float t,wet,snow,slant,asp; varying vec2 u; varying float o; void main(){ float sn=step(.5,snow); float sp=mix(2.6+s.z*1.6,.22+s.z*.25,sn); float y=1.15-fract(s.y+t*sp*.5)*2.3; float x=s.x*2.6-1.3;
      float len=mix(.07+.07*s.z,.0,sn), w=mix(.0022+.0016*s.z,.007+.009*s.z,sn); vec2 p=vec2(x,y); x-=0.; p.x+=mix(-(1.15-y)*slant,sin(t*.8+s.x*30.)*.05-(1.15-y)*slant*.6,sn); u=position.xy; 
      if(sn>.5) p+=vec2(position.x*w/asp,(position.y*2.-1.)*w); else p+=vec2(position.x*w/asp+position.y*len*slant,position.y*len); o=step(s.x*.999+.0005,max(wet,snow)*1.2); gl_Position=vec4(p,0.,1.); if(o<.5) gl_Position=vec4(2.,2.,0.,1.); }`,
    fragmentShader: `uniform float snow; varying vec2 u; void main(){ if(snow>.5){ if(length(vec2(u.x,u.y*2.-1.))>1.) discard; gl_FragColor=vec4(1.,1.,1.,.95); } else gl_FragColor=vec4(.86,.95,1.,.25+.55*(1.-u.y)); }` });
  const drops = new THREE.Mesh(rg, rm); drops.frustumCulled = false; drops.renderOrder = 99; drops.visible = false; scene.add(drops);

  // --- fuegos artificiales sobre la bahía
  const fw = []; let nextFw = 1; const [fx, fz] = toWorld(43.3195, -1.9935);
  function boom() { const n = 90, p = new Float32Array(n * 3), g = new THREE.BufferGeometry(), v = []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), s = 150 + Math.random() * 40; v.push(Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.PointsMaterial({ size: 26, color: ['#ff4d6d', '#ffd21f', '#12c98c', '#8f7bff', '#ff9a3d', '#7fe3f0'][Math.random() * 6 | 0], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), o = new THREE.Points(g, m); o.position.set(fx + (Math.random() - .5) * 900, 420 + Math.random() * 260, fz + (Math.random() - .5) * 500); o.frustumCulled = false; scene.add(o); fw.push({ o, v, t: 0 }); }

  function paintSky() {
    const day = S.alt > 6, dusk = S.alt > -6 && !day, grey = ['nublado', 'niebla', 'lluvia', 'nieve', 'tormenta'].includes(K);
    const c = day ? SKY.dia[K] : dusk ? (grey ? SKY.dia[K] : SKY.ocaso) : grey ? SKY.nocheGris : SKY.noche;
    root.style.setProperty('--s1', c[0]); root.style.setProperty('--s2', c[1]); root.style.setProperty('--s3', c[2]);
    root.dataset.astro = grey ? '' : S.alt > -4 ? 'sol' : 'luna'; root.dataset.night = !day && !dusk ? '1' : ''; root.dataset.fog = K === 'niebla' ? '1' : '';
    const w = $('#wx'); if (w) { w.hidden = !S.known; w.innerHTML = `${icon(K, S.alt < -2)}<b>${S.temp == null ? '' : Math.round(S.temp) + '° '}${NAME[K]}</b>`; }
    const sn = { primavera: [1, .62, .80, .22], verano: [0, 0, 0, 0], 'otoño': [1, .55, .16, .72], invierno: [.70, .56, .44, .34] }[S.cal.season]; env.season.value.set(...sn);
    lm.uniforms.xmas.value = S.cal.fest === 'navidad' ? 1 : 0; onChange?.({ ...S, kind: K, night: !day && !dusk });
  }
  async function load() {
    S.alt = sunAlt(); S.cal = calendar();
    if (!force) try {
      const r = await fetch(API, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); const c = (await r.json()).current;
      Object.assign(S, { code: c.weather_code, temp: c.temperature_2m, cloud: c.cloud_cover, wind: c.wind_speed_10m, known: true, at: Date.now() }); try { localStorage.setItem('tiempo', JSON.stringify(S)); } catch { }
    } catch (e) { console.warn('Open-Meteo', e); if (!S.known || Date.now() - S.at > 36e5) try { const o = JSON.parse(localStorage.getItem('tiempo')); if (o && Date.now() - o.at < 36e5) Object.assign(S, { code: o.code, temp: o.temp, cloud: o.cloud, wind: o.wind, known: true, at: o.at }); else { S.known = false; S.code = 0; } } catch { } }
    K = kind(S.code); paintSky();
  }
  load(); setInterval(() => document.hidden || load(), 10 * 60e3); setInterval(() => { if (!force) { S.alt = sunAlt(); S.cal = calendar(); paintSky(); } }, 60e3);
  document.addEventListener('visibilitychange', () => document.hidden || Date.now() - (S.at || 0) < 5 * 60e3 || load());

  function strike() { // rayo de cómic; sin destellos si se ha pedido menos movimiento
    if (calm) return; flash = 1; const b = document.createElement('div'); b.className = 'bolt'; b.style.left = 12 + Math.random() * 70 + '%'; b.innerHTML = '<svg viewBox="0 0 60 150"><path d="M34 3 8 72h20L14 147 54 58H33L50 3z"/></svg>'; $('#sky').append(b); setTimeout(() => b.remove(), 520);
  }
  const tgt = new THREE.Vector3();
  function tick(dt, t, asp, px, dist) {
    const a = S.alt, nt = THREE.MathUtils.smoothstep(-a, -1, 7), dusk = Math.max(0, 1 - Math.abs(a - 1) / 6), l = LIGHT[K], q = Math.min(1, dt * 1.2);
    tgt.set(...l).multiply(new THREE.Vector3(1, 1 - .16 * dusk * (1 - nt), 1 - .2 * dusk * (1 - nt))).lerp(new THREE.Vector3(.27 * (.6 + .4 * l[0]), .30 * (.6 + .4 * l[1]), .60 * (.7 + .3 * l[2])), nt);
    amb.lerp(tgt, q); night += (nt - night) * q; flash = Math.max(0, flash - dt * 3.5);
    env.amb.value.copy(amb).addScalar(flash * .55); env.night.value = night; const w = K === 'lluvia' ? (S.code === 51 || S.code === 80 || S.code === 61 ? .45 : .8) : K === 'tormenta' ? 1 : 0;
    wet += (w - wet) * q; snow += ((K === 'nieve' ? 1 : 0) - snow) * q; env.snow.value = snow;
    const m = (amb.x + amb.y) / 2; hemi.intensity = 1.9 * (.3 + .7 * m) + flash; sun.intensity = 2.1 * m;
    lamps.visible = night > .03 && dist < 45000; lm.uniforms.n.value = night * THREE.MathUtils.clamp(2.2 - Math.log10(Math.max(300, dist) / 300) * 1.15, .55, 1.6); lm.uniforms.t.value = t; lm.uniforms.px.value = px;
    drops.visible = wet > .03 || snow > .03; rm.uniforms.t.value = t; rm.uniforms.wet.value = wet; rm.uniforms.snow.value = snow; rm.uniforms.asp.value = asp; rm.uniforms.slant.value = Math.min(.5, .06 + S.wind / 110);
    if (K === 'tormenta' && (bolt -= dt) < 0) { strike(); bolt = 5 + Math.random() * 8; }
    if (S.cal.fireworks && !LOW && night > .5 && !calm && (nextFw -= dt) < 0) { boom(); nextFw = .5 + Math.random() * 1.4; }
    for (let i = fw.length; i--;) { const f = fw[i]; f.t += dt; const p = f.o.geometry.attributes.position, k = 1 - Math.exp(-f.t * 2.2); for (let j = 0; j < p.count; j++) p.setXYZ(j, f.v[j * 3] * k, f.v[j * 3 + 1] * k - 45 * f.t * f.t, f.v[j * 3 + 2] * k); p.needsUpdate = true; f.o.material.opacity = Math.max(0, 1 - f.t / 2.1); if (f.t > 2.1) { scene.remove(f.o); f.o.geometry.dispose(); f.o.material.dispose(); fw.splice(i, 1); } }
    return { cloud: K === 'despejado' ? .25 : K === 'nubes' ? .6 : 1, amb: env.amb.value, wind: S.wind };
  }
  return { tick, boom, state: S, set(o) { force = o; Object.assign(S, { known: true, temp: 14 }, o); if (o.date) { S.alt = sunAlt(o.date); S.cal = calendar(o.date); } K = kind(S.code); paintSky(); } };
}
