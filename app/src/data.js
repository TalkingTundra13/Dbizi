// Datos en vivo del GBFS oficial del servicio de San Sebastián y detección de quién coge o deja una bici.
const BASE = 'https://sansebastian.publicbikesystem.net/ube/gbfs/v1/es/';
const get = async f => { const r = await fetch(BASE + f, { cache: 'no-store', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
const GAP = 180000; // tras una pausa larga, los cambios ya no son «en directo»

export const fixCity = s => String(s ?? '').replace(/Donostia\s*[\/-]\s*San Sebasti[aá]n/gi, 'San Sebastián').replace(/San Sebasti[aá]n\s*[\/-]\s*Donostia/gi, 'San Sebastián').replace(/Donostia/gi, 'San Sebastián');
const SMALL = new Set(['de', 'del', 'la', 'el', 'y', 'eta']);
export function pretty(s) {
  s = fixCity(s).replace(/^\s*\d+\s*[-–—]\s*/, '').replace(/\s*\/\s*/g, ' / ').replace(/\s*-\s*/g, '-').trim();
  return s.toLowerCase().split(/(?<=[\s\-/.])/).map((w, i) => i && SMALL.has(w.trim()) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join('').replace(/\bIi\b/g, 'II').replace('S.Frantz', 'S. Frantz');
}
// Une station_information (nombre, sitio) con station_status (bicis y huecos)
export function parse(info, status) {
  const by = new Map(status.data.stations.map(s => [s.station_id, s]));
  return info.data.stations.filter(i => by.has(i.station_id) && by.get(i.station_id).is_installed !== 0).map(i => {
    const s = by.get(i.station_id), t = s.num_bikes_available_types || {}, total = Math.max(0, s.num_bikes_available | 0), e = Math.min(total, t.ebike | 0);
    return { id: i.station_id, name: pretty(i.name), addr: pretty(i.address), lat: i.lat, lon: i.lon, n: total - e, e, total, empty: Math.max(0, s.num_docks_available | 0), open: !!s.is_renting && s.status === 'IN_SERVICE' };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
// Compara dos fotos de la red y devuelve un movimiento por estación y tipo
export function diff(a, b) {
  const old = new Map(a.map(s => [s.id, s])), ev = [];
  for (const s of b) {
    const o = old.get(s.id); if (!o) continue;
    const d = s.total - o.total; if (!d) continue;
    const kinds = [], dn = s.n - o.n, de = s.e - o.e, g = Math.sign(d);
    for (let i = 0; i < Math.abs(d); i++) kinds.push(i < Math.max(0, de * g) ? 'e' : i - Math.max(0, de * g) < Math.max(0, dn * g) ? 'n' : 'n');
    ev.push({ id: s.id, type: d < 0 ? 'take' : 'return', count: Math.abs(d), kinds, at: Date.now() });
  }
  return ev;
}
export function start({ onData, onStatus }) {
  let last = null, lastAt = 0, info = null, infoAt = 0, timer, busy = false;
  try { const c = JSON.parse(localStorage.getItem('bicis2')); if (c) { last = c.s; lastAt = c.t; onData(c.s, [], c.t); } } catch { }
  async function tick() {
    clearTimeout(timer); if (busy || document.hidden) return; busy = true; let wait = 15;
    try {
      const [st, inf] = await Promise.all([get('station_status'), !info || Date.now() - infoAt > 3600e3 ? get('station_information') : null]);
      if (inf) { info = inf; infoAt = Date.now(); }
      const at = st.last_updated * 1000; wait = Math.min(30, Math.max(8, (st.ttl | 0) + 1)); // se consulta justo cuando caduca la copia
      if (at > lastAt || !last) { // una respuesta más vieja daría movimientos falsos
        const s = parse(info, st), ev = last && at - lastAt < GAP ? diff(last, s) : [];
        last = s; lastAt = at; try { localStorage.setItem('bicis2', JSON.stringify({ s, t: at })); } catch { }
        onData(s, ev, at);
      }
      onStatus(true);
    } catch (e) { console.warn('GBFS', e); onStatus(false); }
    busy = false; timer = setTimeout(tick, wait * 1000);
  }
  document.addEventListener('visibilitychange', () => document.hidden || tick());
  window.addEventListener('online', tick); tick();
}
