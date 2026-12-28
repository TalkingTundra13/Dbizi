// Gestos de un mapa de móvil: el punto que tocas se queda bajo el dedo.
// Un dedo: mover (con inercia). Dos dedos: acercar, girar y mover. Dos dedos arriba/abajo: inclinar. Doble toque: acercar.
import * as THREE from 'three';

export function touchMap({ cam, ctl, size, bounds, min, max, onGrab, onTap, onZoom }) {
  const P = new Map(), ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), UP = new THREE.Vector3(0, 1, 0), vel = new THREE.Vector3();
  let mode = '', start = null, moved = false, lastMove = 0, tap = null, mute = 0, rot = 0;
  const dist = () => cam.position.distanceTo(ctl.target);
  function ground(x, y) {
    const [w, h] = size(); cam.updateMatrixWorld(); ray.setFromCamera(new THREE.Vector2(x / w * 2 - 1, 1 - y / h * 2), cam); plane.constant = -ctl.target.y;
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3()); return p && p.distanceTo(cam.position) < dist() * 5 ? p : null; // cerca del horizonte no se agarra
  }
  function shift(d) {
    const m = dist() * .35; if (d.length() > m) d.setLength(m); d.y = 0;
    const x = THREE.MathUtils.clamp(ctl.target.x + d.x, bounds[0], bounds[2]) - ctl.target.x, z = THREE.MathUtils.clamp(ctl.target.z + d.z, bounds[1], bounds[3]) - ctl.target.z;
    ctl.target.x += x; ctl.target.z += z; cam.position.x += x; cam.position.z += z; return d;
  }
  // sin punto agarrable se mueve en proporción a la pantalla
  function drag(x0, y0, x1, y1) {
    const a = ground(x0, y0), b = ground(x1, y1); if (a && b) return shift(a.sub(b));
    const k = 2 * Math.tan(cam.fov * Math.PI / 360) * dist() / size()[1], f = ctl.target.clone().sub(cam.position).setY(0).normalize(), r = f.clone().cross(UP);
    return shift(r.multiplyScalar(-(x1 - x0) * k).add(f.multiplyScalar((y1 - y0) * k * 1.5)));
  }
  const look = () => cam.lookAt(ctl.target);
  function around(M, s, ang) {
    s = THREE.MathUtils.clamp(dist() * s, Math.min(dist(), min()), max) / dist(); const f = v => v.sub(M).multiplyScalar(s).applyAxisAngle(UP, ang).add(M);
    f(ctl.target); f(cam.position); look();
  }
  function tilt(dy) {
    const o = new THREE.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)); o.phi = THREE.MathUtils.clamp(o.phi - dy * .006, .12, 1.28); cam.position.setFromSpherical(o).add(ctl.target); look();
  }
  const mine = e => e.pointerType === 'touch' && e.target.closest?.('#gl,#labels');
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.isPrimary && P.size) { P.clear(); mode = ''; } // un gesto que se quedó a medias no estorba al siguiente
    if (!mine(e) && !(P.size && e.pointerType === 'touch')) return; e.stopPropagation(); if (P.size >= 2) return; onGrab(); // un tercer dedo o la palma no cuentan vel.set(0, 0, 0);
    P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) { moved = false; mode = ''; start = { x: e.clientX, y: e.clientY, t: performance.now() }; } else { moved = true; mode = ''; rot = 0; start = [...P.values()].map(p => ({ ...p })); }
  }, true);
  addEventListener('pointermove', e => {
    const p = P.get(e.pointerId); if (!p) return; e.stopPropagation(); const now = performance.now(), x = e.clientX, y = e.clientY;
    if (P.size === 1) {
      if (!moved) { if (Math.hypot(x - start.x, y - start.y) < 9) return; moved = true; p.x = x; p.y = y; lastMove = now; return; }
      const d = drag(p.x, p.y, x, y), dt = Math.max(4, now - lastMove) / 1000; vel.lerp(d.clone().divideScalar(dt), .35).clampLength(0, dist() * 2.2); lastMove = now;
    } else if (P.size === 2) {
      const q = [...P.entries()].find(([k]) => k !== e.pointerId)[1], ids = [...P.keys()], i = ids.indexOf(e.pointerId), s = start[i], o = start[1 - i];
      if (!mode) { // decidir la intención con los primeros píxeles
        const a = [x - s.x, y - s.y], b = [q.x - o.x, q.y - o.y], sp = Math.abs(Math.hypot(x - q.x, y - q.y) - Math.hypot(s.x - o.x, s.y - o.y));
        if (Math.abs(a[1]) > 8 && Math.abs(b[1]) > 8 && a[1] * b[1] > 0 && Math.abs(a[0]) < Math.abs(a[1]) && Math.abs(b[0]) < Math.abs(b[1]) && sp < 14) mode = 'tilt';
        else if (sp > 14 || Math.hypot(...a) + Math.hypot(...b) > 44) mode = 'pinch';
      }
      if (mode === 'tilt') tilt((y - p.y) / 2);
      if (mode === 'pinch') {
        const L0 = Math.hypot(p.x - q.x, p.y - q.y), L1 = Math.hypot(x - q.x, y - q.y), A = Math.atan2(y - q.y, x - q.x) - Math.atan2(p.y - q.y, p.x - q.x), da = Math.atan2(Math.sin(A), Math.cos(A));
        const turned = Math.abs(rot) > .14; rot += da; const mx = (x + q.x) / 2, my = (y + q.y) / 2; drag((p.x + q.x) / 2, (p.y + q.y) / 2, mx, my);
        if (L1 > 20) around(ground(mx, my) || ctl.target.clone(), L0 / L1, turned ? da : 0);
      }
    }
    p.x = x; p.y = y; onGrab();
  }, true);
  const end = e => {
    if (!P.has(e.pointerId)) return; e.stopPropagation(); P.delete(e.pointerId); const now = performance.now(); onGrab();
    if (P.size) { moved = true; mode = ''; vel.set(0, 0, 0); lastMove = now; return; }
    if (moved || e.type === 'pointercancel') { mute = now + 400; if (now - lastMove > 70) vel.set(0, 0, 0); return; }
    vel.set(0, 0, 0); if (now - start.t > 450 || e.target.closest('.mk')) return;
    if (tap && now - tap.t < 300 && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 40) { tap = null; const g = ground(e.clientX, e.clientY); if (g) onZoom(g); } else { tap = { x: e.clientX, y: e.clientY, t: now }; onTap(e.clientX, e.clientY); }
  };
  addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  addEventListener('click', e => { if (performance.now() < mute && e.target.closest?.('#gl,#labels')) { e.stopPropagation(); e.preventDefault(); } }, true); // arrastrar sobre una estación no la abre
  return dt => { // inercia
    if (P.size || vel.lengthSq() < 1) return; shift(vel.clone().multiplyScalar(dt)); vel.multiplyScalar(Math.exp(-dt * 4.5)); if (vel.length() < dist() * .01) vel.set(0, 0, 0);
  };
}
