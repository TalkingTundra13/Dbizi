// Bicis, personas y la estación detallada, más las animaciones de coger y devolver.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height } from './city.js';
import { LOW } from './perf.js';

const ink = new THREE.Color('#1c1646'), SC = 2.2, SP = .8;
const grad = new THREE.DataTexture(new Uint8Array([130, 205, 255]), 3, 1, THREE.RedFormat); grad.needsUpdate = true;
const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: grad, ...o });
const hull = new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide });
hull.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * .022;'); };
const thin = new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide }); thin.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * .013;'); }; thin.customProgramCacheKey = () => 'fino';
const solid = (g, c, out = true) => { const m = new THREE.Mesh(g, toon({ color: c })); if (out) m.add(new THREE.Mesh(g, hull)); return m; };
const tube = (a, b, r, s = 6) => { a = new THREE.Vector3(...a); b = new THREE.Vector3(...b); const d = b.clone().sub(a); return new THREE.CylinderGeometry(r, r, d.length(), s).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a.add(b).multiplyScalar(.5)); };
const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

// Bici mirando a +x, ruedas en x=±.55
const R = .34;
const BLK = '#23233a', GRY = '#aab0c0', WHT = '#ffffff';
const box = (w, h, d, x, y, z, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), disc = (q, h, x, y, z) => new THREE.CylinderGeometry(q, q, h, 14).rotateX(Math.PI / 2).translate(x, y, z);
const arc = (q, th, from, to, x, sz = 1.7) => new THREE.TorusGeometry(q, th, 5, 14, to - from).rotateZ(from).scale(1, 1, sz).translate(x, R, 0);
const wheelG = mergeGeometries([paint(new THREE.TorusGeometry(R - .025, .034, 6, 22), BLK), paint(new THREE.TorusGeometry(R - .062, .017, 5, 22), GRY), ...[0, 1, 2, 3].map(i => paint(tube([-R + .07, 0, 0], [R - .07, 0, 0], .006, 4).rotateZ(i * Math.PI / 4), GRY)), ...[-1, 1].map(i => paint(box(.022, .085, .03, i * .2, 0, 0), '#ff8a1f')), paint(disc(.045, .1, 0, 0, 0), GRY)]);
// panel blanco del guardabarros, visto por los dos lados
const skirt = (from, to, x, q0 = .245) => [1, -1].map(k => { const n = 12, v = [], at = (q, a) => [x + Math.cos(a) * q, R + Math.sin(a) * q, k * .062]; for (let i = 0; i < n; i++) { const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n, A = at(q0, a), B = at(.4, a), D = at(q0, b), E = at(.4, b); v.push(...(k > 0 ? [A, B, E, A, E, D] : [A, E, B, A, D, E]).flat()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 2 ? k : 0), 3)); return paint(g, WHT); });
// lo que lleva el color de la bici: cuadro bajo, tapa de la consola y una marca en los paneles
const frameG = mergeGeometries([
  ...[[[-.12, .31, 0], [.41, .7, 0], .078], [[-.12, .3, 0], [-.215, .68, 0], .058], [[-.52, .355, .045], [-.08, .33, .045], .032], [[-.52, .355, -.045], [-.08, .33, -.045], .032], [[-.5, .43, .04], [.08, .445, .03], .034], [[-.5, .43, -.04], [.08, .445, -.03], .034]].map(t => paint(tube(...t), WHT)),
  paint(box(.03, .17, .2, .7, 1, 0, -.12), WHT), paint(box(.12, .02, .17, .56, 1.1, 0, -.12), WHT), ...[1, -1].flatMap(k => [paint(disc(.055, .012, -.72, .6, k * .064), WHT), paint(disc(.045, .012, .41, .62, k * .064), WHT)])]);
// el resto, igual en las dos
const partsG = mergeGeometries([
  arc(R + .055, .022, .5, 3.25, -.55), arc(R + .055, .022, 1.05, 3.05, .55), tube([.42, .66, 0], [.37, 1, 0], .046), tube([.37, 1, 0], [.31, 1.06, 0], .03), tube([.31, 1.06, -.25], [.31, 1.06, .25], .021),
  ...[1, -1].flatMap(k => [tube([.31, 1.06, k * .24], [.2, 1.07, k * .29], .027), tube([.44, .7, k * .05], [.55, R, k * .06], .022)]),
  box(.19, .22, .23, .59, .985, 0, -.12), tube([.42, .84, 0], [.6, .88, 0], .03), new THREE.SphereGeometry(.13, 10, 6).scale(1.3, .38, .85).translate(-.27, .865, 0), disc(.125, .05, -.12, .3, .05), box(.4, .1, .03, -.33, .325, .055)].map(g => paint(g, BLK)).concat(
  [tube([-.215, .66, 0], [-.255, .85, 0], .024), box(.07, .05, .07, .52, .74, 0), box(.012, .07, .1, .692, .9, 0)].map(g => paint(g, GRY)), skirt(1.35, 3.05, -.55), skirt(1.5, 2.95, .55, .27)));
const motorG = mergeGeometries([paint(disc(.14, .17, -.1, .32, 0), BLK), paint(disc(.07, .185, -.1, .32, 0), GRY), paint(box(.34, .075, .09, .12, .5, 0, .635), BLK)]);
const withWheels = g => mergeGeometries([g, wheelG.clone().translate(-.55, R, 0), wheelG.clone().translate(.55, R, 0)]);
const dockedG = withWheels(partsG);
const crankG = mergeGeometries([paint(tube([0, 0, .1], [0, -.16, .1], .018, 4), GRY), paint(tube([0, 0, -.1], [0, .16, -.1], .018, 4), GRY), paint(new THREE.BoxGeometry(.13, .03, .1).translate(0, -.16, .15), BLK), paint(new THREE.BoxGeometry(.13, .03, .1).translate(0, .16, -.15), BLK)]);
export const KIND = { n: '#1f6fb8', e: '#3cc04a' };

function makeBike(kind) {
  const g = new THREE.Group(), m = toon({ vertexColors: true, color: KIND[kind] }), dark = toon({ vertexColors: true });
  const part = (geo, mat) => { const o = new THREE.Mesh(geo, mat); o.add(new THREE.Mesh(geo, thin)); g.add(o); return o; };
  part(frameG, m); part(partsG, dark); if (kind === 'e') part(motorG, dark); g.w1 = part(wheelG, dark); g.w2 = part(wheelG, dark); g.cr = part(crankG, dark);
  g.w1.position.set(-.55, R, 0); g.w2.position.set(.55, R, 0); g.cr.position.set(-.12, .3, 0); g.roll = 0;
  g.spin = d => { g.roll += d; g.w1.rotation.z = g.w2.rotation.z = -g.roll / R; g.cr.rotation.z = -g.roll * 1.5; };
  return g;
}

const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
const pick = a => a[Math.random() * a.length | 0];
export const party = { hat: false };
function makePerson() {
  const skin = pick(['#ffd2ac', '#f1b184', '#c98254', '#8d5534']), shirt = pick(['#ffd21f', '#3f8cff', '#ff7ab8', '#9b5cff', '#ff8a2b']), pants = pick(['#2f3fa8', '#3b2f63', '#0e8f9b']), hair = pick(['#3a2318', '#7a3f1d', '#f2b632', '#e2553a', '#241c2e']);
  const g = new THREE.Group(), hip = new THREE.Group(); g.add(hip); g.hip = hip; hip.position.y = .86;
  const torso = new THREE.Group(); hip.add(torso); g.torso = torso;
  const b = solid(cap(.17, .28), shirt); b.scale.set(.85, 1, 1.1); b.position.y = .26; torso.add(b);
  const bag = solid(new THREE.BoxGeometry(.14, .32, .27), pick(['#ff4d6d', '#12c98c', '#5d4fa8'])); bag.position.set(-.2, .3, 0); torso.add(bag);
  const head = new THREE.Group(); head.position.y = .72; torso.add(head); g.head = head;
  head.add(solid(new THREE.SphereGeometry(.23, 16, 12), skin));
  const h = solid(new THREE.SphereGeometry(.245, 16, 10, 0, 6.3, 0, 1.55), hair); h.rotation.z = .42; h.position.set(-.015, .03, 0); head.add(h);
  if (Math.random() < .5) { const p = solid(new THREE.SphereGeometry(.1, 8, 8), hair); p.position.set(-.26, .1, 0); head.add(p); }
  if (party.hat) { const c = solid(new THREE.ConeGeometry(.21, .38, 12).translate(0, .19, 0), '#ff4d6d'), w = solid(new THREE.TorusGeometry(.2, .05, 6, 14).rotateX(Math.PI / 2), '#ffffff'), b = solid(new THREE.SphereGeometry(.065, 8, 6), '#ffffff'); c.position.set(-.05, .13, 0); c.rotation.z = .25; b.position.y = .4; c.add(w, b); head.add(c); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.034, 8, 8), new THREE.MeshBasicMaterial({ color: ink })); e.scale.set(.5, 1.3, 1); e.position.set(.213, .02, s * .085); head.add(e); const c = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff8b8b' })); c.scale.set(.3, .7, 1); c.position.set(.192, -.06, s * .135); head.add(c); }
  const sm = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 5, 10, Math.PI), new THREE.MeshBasicMaterial({ color: ink })); sm.rotation.set(0, Math.PI / 2, Math.PI); sm.position.set(.222, -.06, 0); head.add(sm);
  const limb = (l1, l2, r, c1, c2, end) => { const a = new THREE.Group(), k = new THREE.Group(); const m1 = solid(cap(r, l1 - r), c1), m2 = solid(cap(r * .92, l2 - r), c2); m1.position.y = -l1 / 2; m2.position.y = -l2 / 2; a.add(m1, k); k.position.y = -l1; k.add(m2, end); end.position.y = -l2; a.k = k; a.l = [l1, l2]; return a; };
  g.legs = [1, -1].map(s => { const f = solid(new THREE.SphereGeometry(.085, 8, 6).scale(1.55, .75, 1).translate(.05, 0, 0), '#ffffff'); const l = limb(.4, .4, .078, pants, pants, f); l.position.set(0, .02, s * .1); hip.add(l); return l; });
  g.arms = [1, -1].map(s => { const f = solid(new THREE.SphereGeometry(.065, 8, 6), skin), l = limb(.27, .27, .056, shirt, skin, f); l.position.set(0, .46, s * .235); torso.add(l); return l; });
  return g;
}
// cinemática inversa de dos huesos en el plano de la marcha
function reach(l, x, y, bend) {
  const [a, b] = l.l, c = Math.min(Math.hypot(x, y), a + b - .003), base = Math.atan2(x, -y);
  l.rotation.z = base + bend * Math.acos(Math.min(1, Math.max(-1, (a * a + c * c - b * b) / (2 * a * c)))); l.k.rotation.z = -bend * (Math.PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - c * c) / (2 * a * b)))));
}
function walk(p, ph, amp = 1) {
  p.hip.position.set(0, .86 + Math.abs(Math.cos(ph)) * .035 * amp, 0); p.torso.rotation.z = -.05; p.head.rotation.z = 0;
  p.legs.forEach((l, i) => { const f = ph + i * Math.PI; l.rotation.z = Math.sin(f) * .55 * amp; l.k.rotation.z = -Math.max(0, Math.cos(f)) * .9 * amp; });
  p.arms.forEach((l, i) => { l.rotation.z = -Math.sin(ph + i * Math.PI) * .5 * amp; l.k.rotation.z = .35; });
}
function hands(p, x, y) { // manos al manillar, en coordenadas de la persona
  p.arms.forEach(l => { const v = new THREE.Vector3(x - p.hip.position.x, y - p.hip.position.y, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -p.torso.rotation.z); reach(l, v.x, v.y - l.position.y, -1); });
}
function ride(p, bike) {
  p.hip.position.set(-.27, .97, 0); p.torso.rotation.z = -.3; p.head.rotation.z = .25;
  p.legs.forEach((l, i) => { const a = bike.cr.rotation.z, s = i ? 1 : -1; reach(l, -.12 - s * Math.sin(a) * .16 + .27 - .03, .3 + s * Math.cos(a) * .16 + .07 - .97 - .02, 1); });
  hands(p, .3, 1.07);
}
const cl = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))), ez = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Rack {
  constructor(scene) { this.root = new THREE.Group(); this.root.scale.setScalar(SC); this.root.visible = false; scene.add(this.root); this.acts = []; this.grow = 1; }
  show(st) { // st: {id, site, occ:[null|'n'|'e']}
    this.st = st; this.clearActs(); this.root.clear(); const { site: s, occ } = st, n = occ.length, w = (n * SP + 1.6) / 2;
    let y = -9; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) y = Math.max(y, height(s.x + s.ux * a * w * SC + s.nx * b * 3.6, s.z + s.uz * a * w * SC + s.nz * b * 3.6)); y += .35;
    // ejes locales: x a lo largo de la calle, z hacia la calle
    const flip = s.ux * s.nz - s.uz * s.nx < 0 ? -1 : 1; const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(s.ux * flip, 0, s.uz * flip), new THREE.Vector3(0, 1, 0), new THREE.Vector3(s.nx, 0, s.nz));
    this.root.quaternion.setFromRotationMatrix(m); this.root.position.set(s.x, y, s.z); this.root.visible = true; this.root.updateMatrixWorld(true);
    const rr = (w, d, r) => { const p = new THREE.Shape(); p.moveTo(-w + r, -d); p.lineTo(w - r, -d); p.quadraticCurveTo(w, -d, w, -d + r); p.lineTo(w, d - r); p.quadraticCurveTo(w, d, w - r, d); p.lineTo(-w + r, d); p.quadraticCurveTo(-w, d, -w, d - r); p.lineTo(-w, -d + r); p.quadraticCurveTo(-w, -d, -w + r, -d); return p; };
    const slab = (w, d, h, y, c) => { const o = solid(new THREE.ExtrudeGeometry(rr(w, d, .5), { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2), c); o.position.y = y - h; this.root.add(o); };
    slab(w + .25, 1.65, 3, -.08, '#ffffff'); slab(w, 1.45, .3, 0, '#7a5cff');
    const D = new THREE.Object3D(), inst = (g, mat, k, edge = hull) => { const a = new THREE.InstancedMesh(g, mat, k), b = new THREE.InstancedMesh(g, edge, k); b.instanceMatrix = a.instanceMatrix; a.frustumCulled = b.frustumCulled = false; this.root.add(a); if (!LOW) this.root.add(b); return a; };
    this.sx = i => (i - (n - 1) / 2) * SP;
    const post = inst(paintPost(), toon({ vertexColors: true }), n); this.lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial(), n); this.lamp.frustumCulled = false; this.root.add(this.lamp);
    for (let i = 0; i < n; i++) { D.scale.setScalar(1); D.rotation.set(0, 0, 0); D.position.set(this.sx(i), 0, -1.05); D.updateMatrix(); post.setMatrixAt(i, D.matrix); D.position.y = .86; D.updateMatrix(); this.lamp.setMatrixAt(i, D.matrix); }
    const q = Math.max(1, n); this.bikes = inst(frameG, toon({ vertexColors: true }), q, thin); this.rest = inst(dockedG, toon({ vertexColors: true }), q, thin); this.motors = inst(motorG, toon({ vertexColors: true }), q, thin); this.refresh(); this.grow = 0;
    // tótem
    const t = solid(new THREE.BoxGeometry(.6, 2, .22).translate(0, 1, 0), '#ffd21f'), sc = solid(new THREE.BoxGeometry(.42, .5, .05).translate(0, 1.5, .12), '#8ff3ff'); t.position.set(-w + .45, 0, -.9); t.add(sc); this.root.add(t);
    // ruta en coordenadas locales
    const loc = ([x, z]) => this.root.worldToLocal(new THREE.Vector3(x, height(x, z) + .25, z)); this.route = s.path.map(loc);
    if (this.route[1].x < this.route[0].x) this.dir = -1; else this.dir = 1;
  }
  refresh(skip = -1) {
    const D = new THREE.Object3D(), c = new THREE.Color();
    this.st.occ.forEach((k, i) => { const on = k && i !== skip; D.position.set(this.sx(i), 0, 0); D.rotation.y = Math.PI / 2; D.scale.setScalar(on ? 1 : 0); D.updateMatrix(); this.bikes.setMatrixAt(i, D.matrix); this.rest.setMatrixAt(i, D.matrix); D.scale.setScalar(on && k === 'e' ? 1 : 0); D.updateMatrix(); this.motors.setMatrixAt(i, D.matrix); this.bikes.setColorAt(i, c.set(KIND[k] || '#fff')); this.lamp.setColorAt(i, c.set(on ? '#ff4d6d' : '#7dff8a')); });
    this.rest.instanceMatrix.needsUpdate = this.motors.instanceMatrix.needsUpdate = this.bikes.instanceMatrix.needsUpdate = this.bikes.instanceColor.needsUpdate = this.lamp.instanceColor.needsUpdate = true;
  }
  hide() { this.clearActs(); this.root.visible = false; this.st = null; }
  clearActs() { for (const a of this.acts) { this.root.remove(a.p, a.b); a.done(); } this.acts = []; }
  slotPos(i) { return this.root.localToWorld(new THREE.Vector3(this.sx(i), 1, .6)); }
  // type: 'take' | 'return'
  play(type, slot, kind, say) {
    return new Promise(done => {
      const p = makePerson(), b = makeBike(kind), x = this.sx(slot), curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0, 1.9), new THREE.Vector3(x + this.dir * 1.3, 0, 2.7), ...this.route.map((q, i) => i ? q : q.clone().add(new THREE.Vector3(x + this.dir * 4 - q.x, 0, 0))).filter((q, i) => !i || (q.x - x) * this.dir > 5 || i > 2)], false, 'centripetal');
      const L = Math.min(curve.getLength(), 52); this.root.add(p, b);
      const a = { p, b, t: 0, type, slot, kind, x, curve, L, full: curve.getLength(), said: {}, say, done: () => { if (!a.end) { a.end = 1; done(); } } }; this.acts.push(a); this.pose(a, 0);
      if (type === 'take') { this.st.occ[slot] = null; this.refresh(); } 
    });
  }
  pose(a, dt) {
    const { p, b, x, curve } = a, H = Math.PI / 2, take = a.type === 'take', T = 7.1, RT = a.L / 5 + 1; a.dur = T + RT; a.t += dt;
    const t = take ? a.t : a.dur - a.t; // la devolución recorre las mismas poses al revés
    const once = (k, c, m) => { if (c && !a.said[k]) { a.said[k] = 1; a.say(m, a); } };
    const side = .42, s0 = [x + (x > 0 ? -5.5 : 5.5), 3.4], s1 = [x + side, 2.1];
    p.scale.setScalar(ez(cl(t, 0, .4))); b.scale.setScalar(1);
    if (t < 4) {
      b.position.set(x, 0, 0); b.rotation.set(0, H, 0);
      if (t < 2.8) { const k = t / 2.8; p.position.set(mix(s0[0], s1[0], k), 0, mix(s0[1], s1[1], k)); p.rotation.y = Math.atan2(-(s1[1] - s0[1]), s1[0] - s0[0]) + (take ? 0 : Math.PI); walk(p, t * 9); }
      else { const k = ez(cl(t, 2.8, 3.4)); p.position.set(s1[0], 0, mix(s1[1], .1, k)); p.rotation.y = turn(Math.atan2(-(s1[1] - s0[1]), s1[0] - s0[0]), H, cl(t, 2.8, 3.05)); walk(p, t * 9, k < 1 ? 1 : 0); if (t > 3.4) { p.torso.rotation.z = -.25 * cl(t, 3.4, 3.8); hands(p, .3, 1.07); } }
      if (!take && t < 1.4) { p.arms[0].rotation.z = 2.7 + Math.sin(a.t * 14) * .3; p.arms[0].k.rotation.z = .3; }
    } else if (t < T) {
      const back = ez(cl(t, 4, 5.4)), rot = ez(cl(t, 5.2, 6.2)), hop = cl(t, 6.2, 6.9), tan = curve.getTangentAt(.004), yaw = turn(H, Math.atan2(-tan.z, tan.x), rot), z = back * 1.9;
      b.position.set(x, 0, z); b.rotation.set(0, yaw, 0); b.spin((take ? -1 : 1) * (z - (a.pz ?? z)) * (take ? 1 : -1)); a.pz = z;
      const sd = mix(side, 0, ez(hop)), al = mix(-.1, 0, hop); p.rotation.y = yaw;
      p.position.set(x + Math.cos(yaw) * al + Math.sin(yaw) * sd, Math.sin(hop * Math.PI) * .32, z - Math.sin(yaw) * al + Math.cos(yaw) * sd);
      if (hop < .6) { walk(p, t * 9, t < 6.2 ? .7 : 0); p.torso.rotation.z = -.2; hands(p, .38, 1.07); } else ride(p, b);
    } else {
      const r = t - T, d = Math.min(a.L, r < 1.5 ? r * r / 3 * 5 : (r - .75) * 5), u = Math.min(.999, d / a.full), q = curve.getPointAt(u), g = curve.getTangentAt(Math.max(.004, u)), yaw = Math.atan2(-g.z, g.x) + (take ? 0 : 0);
      b.spin(Math.abs(d - (a.pd ?? d))); a.pd = d; for (const o of [b, p]) { o.position.copy(q); o.rotation.set(0, take ? yaw : yaw + Math.PI * ez(cl(t, T + .25, T + .9)), 0); }
      b.rotation.z = p.rotation.z = 0; ride(p, b); const s = 1 - ez(cl(t, a.dur - .7, a.dur)); b.scale.setScalar(Math.max(.001, s)); p.scale.setScalar(Math.max(.001, s));
      if (take && r > 1.2 && r < 3) { p.arms[0].rotation.z = 2.6 + Math.sin(t * 13) * .35; p.arms[0].k.rotation.z = .2; }
    }
    if (take) { once('c', t > 3.9, '¡Clic!'); once('r', t > T + 1.2, '¡Ring, ring!'); } else { once('r', a.t > 1.2, '¡Ring, ring!'); once('c', t < 4, '¡Clac!'); }
    a.at = b.getWorldPosition(new THREE.Vector3()); a.pp = p.getWorldPosition(new THREE.Vector3());
    if (t > 2.6 && t < 4) a.at = a.pp.clone();
    if (!take && t < 4) b.visible = t > 0;
  }
  update(dt) {
    if (!this.st) return; this.grow = Math.min(1, this.grow + dt * 2.2); const g = this.grow, e = 1 + 2.7 * (g - 1) ** 3 + 1.7 * (g - 1) ** 2; this.root.scale.set(SC, SC * Math.max(.01, e), SC);
    for (const a of [...this.acts]) { this.pose(a, dt); if (a.t >= a.dur) { this.root.remove(a.p, a.b); this.acts.splice(this.acts.indexOf(a), 1); if (a.type === 'return') { this.st.occ[a.slot] = a.kind; this.refresh(); } a.done(); } }
  }
}
function paintPost() { return mergeGeometries([paint(new THREE.BoxGeometry(.2, .8, .16).translate(0, .4, 0), '#ffffff'), paint(new THREE.BoxGeometry(.1, .1, .3).translate(0, .45, .15), '#5d4fa8')]); }

// Decorado: nubes, veleros y monumentos
export function decor(scene, toWorld) {
  const put = (o, lat, lon, s = 1, dy = 0) => { const [x, z] = toWorld(lat, lon); o.position.set(x, height(x, z) + dy, z); o.scale.setScalar(s); scene.add(o); return o; };
  const clouds = [], boats = [];
  for (let i = 0; i < (LOW ? 5 : 22); i++) { const g = new THREE.Group(); for (let j = 0; j < 5; j++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(80 + (j * 37 % 50), 2), new THREE.MeshBasicMaterial({ color: j % 2 ? '#ffffff' : '#eafcff', transparent: true })); m.position.set((j - 2) * 95, (j * 53 % 40) - 10, (j * 71 % 60) - 30); m.scale.y = .6; g.add(m); } g.position.set(-5400 + (i * 2311 % 10800), 760 + (i * 97 % 260), -2900 + (i * 3373 % 9000)); scene.add(g); clouds.push(g); }
  [[43.3185, -1.9925], [43.3195, -1.996], [43.3172, -1.9965], [43.327, -2.002], [43.331, -1.985], [43.3325, -1.972], [43.3305, -2.012]].forEach(([a, b], i) => { const g = new THREE.Group(), h = solid(new THREE.SphereGeometry(3, 10, 6, 0, 6.3, 1.57, 1.57).scale(2, .8, .8), ['#ff4d6d', '#ffffff', '#ffd21f'][i % 3]); h.position.y = 1.6; const s = new THREE.Shape([[0, 0], [0, 13], [6, 0]].map(p => new THREE.Vector2(...p))), v = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#fff', side: 2 })), v2 = new THREE.Mesh(new THREE.ShapeGeometry(s).scale(-.7, .8, 1), new THREE.MeshBasicMaterial({ color: ['#ffd21f', '#ff8a2b', '#7a5cff'][i % 3], side: 2 })); v.position.set(.3, 2.6, 0); v2.position.set(-.3, 2.6, 0); g.add(h, v, v2); put(g, a, b, 3.2); g.position.y = 0; g.rotation.y = i * 1.7; boats.push(g); });
  const box = (w, h, d, c, y) => { const m = solid(new THREE.BoxGeometry(w, h, d), c); m.position.y = y + h / 2; return m; };
  const urg = new THREE.Group(), st = solid(new THREE.CapsuleGeometry(2.4, 8, 3, 10), '#ffffff'), hd = solid(new THREE.SphereGeometry(2, 12, 10), '#ffffff'); st.position.y = 21; hd.position.y = 29; urg.add(box(18, 9, 14, '#ffe0a8', 0), box(9, 7, 9, '#ffd0dc', 9), st, hd); put(urg, 43.3239, -1.9892, 1.7, -1);
  const ig = new THREE.Group(), rf = solid(new THREE.ConeGeometry(7, 8, 4).rotateY(Math.PI / 4), '#ff4d6d'); rf.position.y = 40; ig.add(box(9, 30, 9, '#fff0c9', 0), box(11, 6, 11, '#ffd21f', 30), rf); put(ig, 43.3213, -2.0082, 1.7, -2);
  const bp = new THREE.Group(), sp = solid(new THREE.ConeGeometry(5, 34, 6), '#7d6fd6'); sp.position.y = 57; bp.add(box(9, 40, 9, '#fff0c9', 0), sp); put(bp, 43.3170, -1.9812, 1);
  return (t, dist, w) => { clouds.forEach((c, i) => { c.position.x += .05 + w.wind * .012; if (c.position.x > 5200) c.position.x = -5200; const o = Math.min(.92, Math.max(0, (dist - 3200) / 1500)) * (dist < 60000 ? 1 : 0); c.visible = o > 0 && i < clouds.length * w.cloud; if (c.visible) c.children.forEach((m, j) => { m.material.opacity = o; m.material.color.setRGB(w.amb.x * (j % 2 ? 1 : .94), w.amb.y * (j % 2 ? 1 : .97), Math.min(1, w.amb.z + .04), THREE.SRGBColorSpace); }); }); boats.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.3 + i) * .07; b.position.y = Math.sin(t + i) * .5; }); };
}
