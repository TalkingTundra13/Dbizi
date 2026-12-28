// Modo de bajos recursos: se decide al arrancar, porque cambia lo que se carga en memoria.
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const saved = get('ligero');
// sin elección previa, se activa solo en móviles con poca memoria o muy pocos núcleos
export const LOW = saved ? saved === '1' : (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 3;
export const chosen = !!saved;
// dentro de la app oficial la página no puede recargarse sola: se lo pide a la app
export const reload = () => window.Bicis3D?.reload ? window.Bicis3D.reload() : location.reload();
export function setLow(on) { try { localStorage.setItem('ligero', on ? '1' : '0'); } catch { } reload(); }
