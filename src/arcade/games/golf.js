// Miniature golf between water heaters and aerials, on the roofs of Tel Aviv.
import { COLOURS, Glide, Kit, Sparks, THREE, clamp, from, mat, mix, rng, smooth, tag, turnTo } from '../stage.js';
import { count } from '../list.js';
import { crown, shade } from '../../game/kit.js';
import { breathe } from '../../game/mats.js';
import { CUP, Course, HOLES, R, STEP } from '../sim/golf.js';

const DAY = { top: '#4a7db8', low: '#f3dcb8', soil: '#a89b86', sun: '#ffe0b0', power: 6.2, dir: from(-38, 42), env: 1.4, cloud: 0.5, haze: 0.0042, hazeC: '#dccfb8', glow: 0.3, lit: 0.3, disc: 1 };
const NOON = { ...DAY, top: '#2f74c0', low: '#dfe6e6', sun: '#fff3dc', power: 6.4, dir: from(30, 58), cloud: 0.25, hazeC: '#d2dbe0' };
const HIGH = { ...DAY, top: '#4482c4', low: '#e9e2d4', dir: from(52, 34), cloud: 0.8, haze: 0.003 };
const WIND = { ...DAY, top: '#5b86b4', low: '#d9dcdc', power: 5, dir: from(-60, 40), cloud: 1, hazeC: '#c9ced0' };
const SET = { top: '#3b5c9c', low: '#ff9f62', soil: '#6d5448', sun: '#ffb06a', power: 5.8, dir: from(-24, 17), env: 2, cloud: 0.8, haze: 0.0036, hazeC: '#e6a47c', glow: 0.4, lit: 1.3, disc: 1.5 };
const NIGHT = { top: '#0c1438', low: '#5a4468', soil: '#14131c', sun: '#b8c6ff', power: 2, dir: from(-30, 50), env: 1.7, cloud: 0.5, haze: 0.0036, hazeC: '#332a48', glow: 0.08, lit: 2.7, disc: 0, dusk: 1 };
const STAGES = [{ light: DAY, up: 9, turf: '#7fbf4e' }, { light: NOON, up: 12, turf: '#5fb45a' }, { light: HIGH, up: 34, turf: '#7fbf4e' }, { light: WIND, up: 15, turf: '#58a866' }, { light: SET, up: 20, turf: '#7dbb4a' }, { light: NIGHT, up: 62, turf: '#4fae6a', night: true }];
const MOST = 8; // strokes before a hole is given up

export default class Golf {
  constructor(stage, shell) { Object.assign(this, { stage, shell, cap: 240, quick: false }); this.pads = [{ id: 'eye', label: 'מבט', side: 'r', all: true }]; }

  async load() {
    const { stage } = this;
    stage.outdoors('golf0', DAY);
    stage.shadows(11, 60);
    await stage.load(['turf', 'concrete', 'stone', 'shikun', 'tower', 'wood', 'paint', 'metal', 'sand', 'pavers', 'bark', 'leaf', 'brick', 'canvas']);
    const ball = new THREE.SphereGeometry(R, 26, 18);
    this.balls = COLOURS.map((c) => { const m = new THREE.Mesh(ball, breathe(new THREE.MeshStandardMaterial({ color: '#fbfaf4', roughness: 0.25, emissive: c, emissiveIntensity: 0 }))); m.castShadow = true; m.visible = false; stage.scene.add(m); return m; });
    this.lamp = new THREE.PointLight('#ffdca8', 0, 26, 1.1);
    stage.scene.add(this.lamp);
    this.arrow = this.pointer();
    this.amir = await stage.man('college');
    this.sparks = new Sparks(stage.scene, 90);
    this.hole(0);
  }

  pointer() {
    const s = new THREE.Shape([[0, 1], [0.052, 0.86], [0.02, 0.86], [0.012, 0.05], [-0.012, 0.05], [-0.02, 0.86], [-0.052, 0.86]].map(([x, y]) => new THREE.Vector2(x, y)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc926', transparent: true, opacity: 0.92, depthTest: false }));
    m.renderOrder = 8;
    m.visible = false;
    this.stage.scene.add(m);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.09, 30).rotateX(-Math.PI / 2), m.material);
    this.ring.renderOrder = 8;
    this.stage.scene.add(this.ring);
    return m;
  }

  /* ---- the roof of one hole ---- */
  hole(n) {
    const { stage } = this;
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => m.geometry?.dispose()); }
    this.n = n;
    const st = Math.floor(n / 3);
    const o = STAGES[st];
    this.o = o;
    if (this.lit !== st) { this.lit = st; stage.outdoors(`golf${st}`, o.light); }
    this.course = new Course(n);
    this.turning = null;
    this.face = undefined;
    this.eye = null;
    this.rise = 0;
    const { h, walls } = this.course;
    const r = rng(n * 7 + 3);
    const k = new Kit();
    const far = new Kit();
    const xs = h.floor.flatMap((f) => [f[0], f[2]]);
    const zs = h.floor.flatMap((f) => [f[1], f[3]]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    this.box = [x0, x1, z0, z1];
    const base = -0.16;
    // The grass, with a hole cut for the cup
    for (const f of h.floor) {
      const [a, b, c, d, y, y2, way] = f;
      const w = c - a;
      const l = d - b;
      const s = new THREE.Shape([[a, -b], [a, -d], [c, -d], [c, -b]].map(([x, z]) => new THREE.Vector2(x, z)));
      const [cx, cz] = h.cup;
      if (cx > a && cx < c && cz > b && cz < d) { const p = new THREE.Path(); p.absarc(cx, -cz, CUP, 0, Math.PI * 2, true); s.holes.push(p); }
      const g = new THREE.ShapeGeometry(s, 28);
      g.rotateX(-Math.PI / 2);
      if (y2 !== undefined) { const q = g.attributes.position; for (let i = 0; i < q.count; i += 1) q.setY(i, way === 'z' ? ((y2 - y) * (q.getZ(i) - b)) / l : ((y2 - y) * (q.getX(i) - a)) / w); g.computeVertexNormals(); }
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / 0.7, uv.getY(i) / 0.7);
      k.shape('turf', g, 0, y, 0, { c: o.turf });
      // What carries it
      const top = Math.min(y, y2 ?? y);
      if (h.deep) far.box('concrete', (a + c) / 2, top - 7.03, (b + d) / 2, w + 0.34, 14, l + (y2 === undefined ? 0.34 : 0), { c: '#d8d2c6', b: 0.01 });
      else k.box('concrete', (a + c) / 2, (base + top) / 2 - 0.02, (b + d) / 2, w, top - base + 0.02, l, { c: '#cfc8ba', b: 0 });
      if (y2 !== undefined) for (const e of [0, 1]) { // the sides of a ramp
        const hi = Math.max(y, y2);
        const p = way === 'z' ? [[b, y], [d, y2], [d, top], [b, top]] : [[a, y], [c, y2], [c, top], [a, top]];
        const q = new THREE.Shape(p.map(([u, v]) => new THREE.Vector2(way === 'z' ? -u : u, v)));
        k.shape('concrete', new THREE.ShapeGeometry(q), way === 'z' ? (e ? c + 0.001 : a - 0.001) : 0, 0, way === 'z' ? 0 : e ? d + 0.001 : b - 0.001, { ry: way === 'z' ? Math.PI / 2 : 0, c: '#cfc8ba', uv: [0.25, 0.25] });
        k.shape('concrete', new THREE.ShapeGeometry(new THREE.Shape(p.map(([u, v]) => new THREE.Vector2(way === 'z' ? u : -u, v)))), way === 'z' ? (e ? c + 0.001 : a - 0.001) : 0, 0, way === 'z' ? 0 : e ? d + 0.001 : b - 0.001, { ry: way === 'z' ? -Math.PI / 2 : Math.PI, c: '#cfc8ba', uv: [0.25, 0.25] });
        if (hi < 0) break;
      }
    }
    // Painted planks around it
    for (const w of walls) {
      const f = h.floor[w.f];
      const l = Math.hypot(w.x1 - w.x0, w.z1 - w.z0);
      const c = Math.floor((w.x0 + w.z0) * 3) % 2 ? '#f4f1e8' : '#f4f1e8';
      const at = (x, z) => this.course.ground(clamp(x, f[0], f[2]), clamp(z, f[1], f[3]))?.y ?? f[4];
      const yA = mix(f[4], f[5] ?? f[4], f[6] === 'z' ? (w.z0 - f[1]) / (f[3] - f[1]) : f[6] === 'x' ? (w.x0 - f[0]) / (f[2] - f[0]) : 0);
      const yB = mix(f[4], f[5] ?? f[4], f[6] === 'z' ? (w.z1 - f[1]) / (f[3] - f[1]) : f[6] === 'x' ? (w.x1 - f[0]) / (f[2] - f[0]) : 0);
      const tilt = Math.atan2(yB - yA, l);
      const px = (w.x0 + w.x1) / 2 + (w.axis === 0 ? w.dir * 0.045 : 0);
      const pz = (w.z0 + w.z1) / 2 + (w.axis === 1 ? w.dir * 0.045 : 0);
      const y = (yA + yB) / 2 + 0.035;
      if (w.axis === 0) k.box('wood', px, y, pz, 0.09, 0.2, Math.hypot(l, yB - yA) + 0.09, { rx: -tilt, c, b: 0.012, m: 1 }); else k.box('wood', px, y, pz, Math.hypot(l, yB - yA) + 0.09, 0.2, 0.09, { rz: tilt, c, b: 0.012, m: 1 });
      if (!at) break;
    }
    for (const [a, b, c, d] of h.sand || []) k.quad('sand', (a + c) / 2, 0.004, (b + d) / 2, c - a, d - b, { rx: -Math.PI / 2, c: '#f0d9a8' });
    // What stands in the way
    for (const [x, z, q] of h.post || []) { const y = this.course.ground(x, z).y; if (q > 0.14) { k.cyl('paint', x, y + 0.42, z, q, 0.84, { c: '#efece2', n: 22 }); k.ball('paint', x, y + 0.84, z, q, q * 0.4, q, { c: '#efece2', n: 20 }); k.cyl('metal', x, y + 0.02, z, q * 1.02, 0.05, { c: '#8d9298', n: 22 }); } else { k.cyl('metal', x, y + 0.7, z, 0.035, 1.4, { c: '#9aa0a6', n: 10 }); k.cyl('rubber', x, y + 0.09, z, q, 0.18, { c: '#c9342c', n: 20 }); for (let i = 0; i < 4; i += 1) k.box('metal', x, y + 0.95 + i * 0.14, z, 0.62 - i * 0.09, 0.014, 0.014, { c: '#b9bec4', b: 0 }); } }
    for (const [x, z, w, d] of h.box || []) { if (w > d * 2.4) { k.box('brick', x, 0.13, z, w, 0.26, d, { c: '#d9b8a4' }); k.box('stone', x, 0.27, z, w + 0.05, 0.04, d + 0.05, { c: '#e6ddca' }); } else { k.box('concrete', x, 0.05, z, w, 0.1, d, { c: '#b9b3a7' }); k.cyl('paint', x, 0.62, z, d * 0.34, w * 0.92, { rz: Math.PI / 2, c: '#efece2', n: 24 }); for (const e of [-1, 1]) k.box('metal', x + e * w * 0.34, 0.24, z, 0.05, 0.34, d * 0.7, { c: '#8d9298' }); } }
    // The cup and its flag
    const [cx, cz] = h.cup;
    const cy = this.course.ground(cx, cz).y;
    k.shape('paint', new THREE.CylinderGeometry(CUP, CUP, 0.14, 28, 1, true), cx, cy - 0.07, cz, { s: [-1, 1, 1], c: '#f6f4ec' });
    k.cyl('paint', cx, cy - 0.13, cz, CUP, 0.01, { c: '#26221c', n: 24 });
    k.shape('paint', new THREE.TorusGeometry(CUP, 0.006, 6, 30), cx, cy + 0.001, cz, { rx: Math.PI / 2, c: '#f6f4ec' });
    this.roof(k, far, r, h, o, [x0, x1, z0, z1], base);
    this.city(far, r, o);
    this.world = new THREE.Group();
    stage.add(k, this.world);
    for (const m of far.meshes({ cast: h.deep })) { m.matrixAutoUpdate = false; this.world.add(m); }
    // Flag, blades and boxes that move
    const flag = new Kit();
    flag.cyl('paint', 0, 0.55, 0, 0.011, 1.1, { c: '#f6f4ec', n: 8 });
    this.flag = stage.add(flag, this.world);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22, 10, 1).translate(0.17, 0, 0), breathe(new THREE.MeshStandardMaterial({ color: '#ffc926', roughness: 0.8, side: THREE.DoubleSide })));
    cloth.position.y = 0.98;
    cloth.castShadow = true;
    this.flag.add(cloth);
    this.cloth = cloth;
    this.flag.position.set(cx, cy - 0.1, cz);
    this.moving = this.course.movers().map((m) => {
      const q = new Kit();
      if (m.spin) { q.box('paint', 0, 0.12, 0, m.w, 0.13, 0.075, { c: '#e4442e' }); for (const e of [-1, 1]) q.box('paint', e * m.w * 0.36, 0.12, 0, m.w * 0.1, 0.135, 0.08, { c: '#ffffff' }); q.cyl('metal', 0, 0.16, 0, 0.07, 0.34, { c: '#777d84', n: 16 }); q.ball('metal', 0, 0.34, 0, 0.08, 0.05, 0.08, { c: '#777d84' }); } else { q.box('paint', 0, 0.16, 0, m.w, 0.3, m.d, { c: '#ffc926', b: 0.02 }); for (let i = -2; i <= 2; i += 1) if (m.w > m.d) q.box('paint', i * m.w * 0.18, 0.16, 0, m.w * 0.07, 0.31, m.d + 0.01, { c: '#141414', b: 0 }); else q.box('paint', 0, 0.16, i * m.d * 0.18, m.w + 0.01, 0.31, m.d * 0.07, { c: '#141414', b: 0 }); }
      const g = stage.add(q, this.world);
      g.position.y = this.course.ground(m.x, m.z)?.y ?? 0;
      return g;
    });
    stage.scene.add(this.world);
    const p = this.course.ball;
    this.view = undefined;
    this.at0 = Math.atan2((h.floor[1]?.[0] ?? cx) - 0, 0);
    this.amir.root.position.set(clamp(cx + 0.75, x0 - 3, x1 + 0.9), base + (h.deep ? cy + 0.16 : 0.16 + cy), cz - 0.45);
    this.stand(cx, cz, cy, base);
    this.lamp.intensity = o.night ? 34 : 0;
    this.lamp.position.set((x0 + x1) / 2, 4.4, (z0 + z1) / 2);
    stage.focus((x0 + x1) / 2, 0, (z0 + z1) / 2);
    stage.shadows(Math.max(6.5, Math.hypot(x1 - x0, z1 - z0) / 2 + 1.5), 70);
    this.put(this.balls[0], p);
  }

  // A place for Amir to watch from: on the roof beside the cup, off the grass.
  stand(cx, cz, cy, base) {
    const { h } = this.course;
    for (const [dx, dz] of [[0, -1.3], [1.4, -0.6], [-1.4, -0.6], [1.7, 0.3], [-1.7, 0.3], [0, -2]]) {
      const x = cx + dx;
      const z = cz + dz;
      const near = h.floor.some(([a, b, c, d]) => x > a - 0.35 && x < c + 0.35 && z > b - 0.35 && z < d + 0.35);
      if (near) continue;
      this.amir.root.position.set(x, h.deep ? cy : base + 0.02, z);
      this.amir.root.rotation.y = Math.atan2(-(0 - x), -(0 - z));
      if (h.deep) this.perch = [x, cy, z]; else this.perch = null;
      return;
    }
  }

  // The roof around the grass, with everything roofs here have on them.
  roof(k, far, r, h, o, [x0, x1, z0, z1], base) {
    if (h.deep) {
      if (this.perch) { /* set again below */ }
      const [cx, cz] = h.cup;
      const cy = this.course.ground(cx, cz).y;
      // A small terrace for the one who watches
      far.box('concrete', cx, cy - 7.03, z0 - 1.25, 3.4, 14, 1.9, { c: '#d8d2c6', b: 0.01 });
      far.box('concrete', cx, cy + 0.2, z0 - 2.12, 3.4, 0.5, 0.14, { c: '#e6e0d4' });
      return;
    }
    const [a, b, c, d] = [x0 - 3.4, z0 - 3.2, x1 + 3.4, z1 + 2.6];
    const w = c - a;
    const l = d - b;
    const mx = (a + c) / 2;
    const mz = (b + d) / 2;
    k.box('concrete', mx, base - 0.1, mz, w, 0.2, l, { c: o.night ? '#a9a7a6' : '#ece7db', b: 0 });
    for (const [x, z, s, t] of [[mx, b, w, 0.22], [mx, d, w, 0.22], [a, mz, 0.22, l], [c, mz, 0.22, l]]) { k.box('stone', x, base + 0.42, z, s + 0.2, 0.86, t + 0.2, { c: '#e2dac8' }); k.box('concrete', x, base + 0.88, z, s + 0.32, 0.07, t + 0.32, { c: '#f3eee2' }); }
    far.box('shikun', mx, base - 6.2, mz, w + 0.3, 12, l + 0.3, { c: '#e6ddca' });
    // Places around the course
    const free = (x, z, q) => !h.floor.some(([p0, q0, p1, q1]) => x > p0 - q && x < p1 + q && z > q0 - q && z < q1 + q);
    const used = [];
    const put = (q, fn, tries = 30) => { for (let i = 0; i < tries; i += 1) { const x = a + 0.7 + r() * (w - 1.4); const z = b + 0.7 + r() * (l - 1.4); if (free(x, z, q) && z < z1 - 0.4 && used.every(([u, v, e]) => (u - x) ** 2 + (v - z) ** 2 > (e + q) ** 2)) { used.push([x, z, q]); fn(x, z); return; } } };
    for (let i = 0; i < 3; i += 1) put(0.95, (x, z) => {
      k.box('metal', x, base + 0.35, z, 1.5, 0.05, 0.06, { c: '#9aa0a6' });
      for (const e of [-0.6, 0.6]) k.box('metal', x + e, base + 0.55, z - 0.1, 0.05, 1.1, 0.05, { c: '#9aa0a6' });
      k.cyl('paint', x, base + 1.25, z - 0.12, 0.27, 1.45, { rz: Math.PI / 2, c: '#f1efe8', n: 22 });
      k.box('gloss', x, base + 0.62, z + 0.42, 1.5, 0.05, 1.1, { rx: 0.75, c: '#0f1d2c', b: 0.01 });
      for (const e of [-0.77, 0.77]) k.box('metal', x + e, base + 0.62, z + 0.42, 0.04, 0.07, 1.12, { rx: 0.75, c: '#c4c8cc', b: 0 });
      shade(k, x, -z, 2.4, 2, base + 0.004);
    });
    for (let i = 0; i < 2; i += 1) put(0.7, (x, z) => { k.box('paint', x, base + 0.38, z, 0.9, 0.7, 0.36, { c: '#e6e6e2' }); k.shape('rubber', new THREE.CylinderGeometry(0.27, 0.27, 0.02, 26), x - 0.12, base + 0.4, z + 0.18, { rx: Math.PI / 2, c: '#1c1e21' }); for (let q = -2; q <= 2; q += 1) k.box('metal', x - 0.12, base + 0.4 + q * 0.09, z + 0.195, 0.5, 0.012, 0.012, { c: '#c9ccd0', b: 0 }); shade(k, x, -z, 1.5, 1, base + 0.004); });
    put(0.5, (x, z) => { k.cyl('metal', x, base + 1.7, z, 0.025, 3.4, { c: '#9aa0a6', n: 8 }); for (let i = 0; i < 6; i += 1) k.box('metal', x, base + 2.3 + i * 0.17, z, 1.05 - i * 0.12, 0.016, 0.016, { c: '#b9bec4', b: 0 }); });
    put(0.8, (x, z) => { for (const e of [-0.9, 0.9]) k.cyl('metal', x + e, base + 0.95, z, 0.024, 1.9, { c: '#9aa0a6', n: 8 }); for (const q of [0, 0.18]) k.tube('rubber', [[x - 0.9, base + 1.85, z + q], [x, base + 1.8, z + q], [x + 0.9, base + 1.85, z + q]], 0.005, { c: '#eee', n: 5 }); ['#d8432f', '#f4f4f0', '#2a63b8', '#ffc926'].forEach((c2, i) => k.box('canvas', x - 0.62 + i * 0.42, base + 1.5, z, 0.32, 0.56, 0.02, { c: c2, b: 0, rx: (r() - 0.5) * 0.3 })); });
    for (let i = 0; i < 4; i += 1) put(0.42, (x, z) => { k.cyl('brick', x, base + 0.17, z, 0.2, 0.34, { top: 0.26, c: '#d98a62', n: 16 }); k.cyl('bark', x, base + 0.5, z, 0.02, 0.5, { c: '#8b7762', n: 7 }); crown(k, r, x, base + 0.85, z, 0.3, 0.3, 26, ['#a4b98a', '#8fa07a', '#c9d49a'][i % 3], i % 2, 0.36); }); 
    // The room of the stairs
    const sx = c - 1.2;
    const sz = b + 1.2;
    if (free(sx, sz, 1.3)) { k.box('stone', sx, base + 1.15, sz, 2, 2.3, 2, { c: '#eee6d4' }); k.box('concrete', sx, base + 2.34, sz, 2.3, 0.14, 2.3, { c: '#d9d3c6' }); k.box('paint', sx - 1.01, base + 0.95, sz, 0.05, 1.8, 0.8, { c: '#2d6a8a' }); }
    if (o.night) for (const [x, z] of [[a, b], [c, b], [a, d], [c, d], [a, mz], [c, mz]]) { k.cyl('metal', x, base + 1.7, z, 0.025, 1.8, { c: '#777d84', n: 8 }); k.ball('glow', x, base + 2.62, z, 0.09, 0.09, 0.09, { c: '#ffd9a0', glow: 9, n: 12 }); }
    if (o.night) { const lamps = [[a, b], [c, b], [c, d], [a, d], [a, b]]; for (let i = 0; i < 4; i += 1) { const [p, q] = [lamps[i], lamps[i + 1]]; const pts = Array.from({ length: 7 }, (_, n) => { const t = n / 6; return [mix(p[0], q[0], t), base + 2.5 - Math.sin(t * Math.PI) * 0.5, mix(p[1], q[1], t)]; }); k.tube('rubber', pts, 0.008, { c: '#111', n: 5 }); for (let n = 0; n < 16; n += 1) { const t = (n + 0.5) / 16; k.ball('glow', mix(p[0], q[0], t), base + 2.45 - Math.sin(t * Math.PI) * 0.5, mix(p[1], q[1], t), 0.035, 0.045, 0.035, { c: ['#ffc926', '#ff6a4a', '#6fe07a', '#3fd0ff'][n % 4], glow: 5, n: 8 }); } } }
  }

  // Houses all around, their roofs mostly below this one.
  city(k, r, o) {
    const [x0, x1, z0, z1] = this.box;
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    k.quad('pavers', mx, -o.up - 0.2, mz, 700, 700, { rx: -Math.PI / 2, c: '#8d8980' });
    const rich = [70, 110, 150][this.stage.level];
    for (let i = 0; i < rich; i += 1) {
      const a = r() * Math.PI * 2;
      const d = 18 + Math.sqrt(r()) * 190;
      const x = mx + Math.sin(a) * d;
      const z = mz - Math.cos(a) * d;
      const near = d < 45;
      const tall = !near && r() < 0.34;
      const h = tall ? o.up + 12 + r() * 70 : Math.max(4, o.up * (near ? 0.35 : 0.6) + r() * o.up * (near ? 0.45 : 0.7));
      const w = tall ? 14 + r() * 10 : 9 + r() * 7;
      if (Math.abs(x - mx) < (x1 - x0) / 2 + 5 + w / 2 && Math.abs(z - mz) < (z1 - z0) / 2 + 5 + w / 2) continue;
      const kind = tall ? 'tower' : r() < 0.6 ? 'shikun' : 'stone';
      const ry = Math.floor(r() * 4) * 0.4;
      k.box(kind, x, h / 2 - o.up - 0.2, z, w, h, w * (0.7 + r() * 0.4), { ry, c: tall ? '#c9d2da' : ['#e9e2d2', '#d9d2c4', '#efe6d4', '#e2d3bd'][i % 4], b: 0.05, u: Math.floor(r() * 9) * 3 });
      if (!tall && d < 90) { const y = h - o.up - 0.2; k.box('concrete', x, y + 0.3, z, w + 0.2, 0.5, w * 0.8, { ry, c: '#d8d2c4' }); for (let q = 0; q < 3; q += 1) { const px = x + (r() - 0.5) * w * 0.6; const pz = z + (r() - 0.5) * w * 0.4; k.cyl('paint', px, y + 1.3, pz, 0.35, 1.2, { c: '#eeebe4', n: 10 }); k.quad('gloss', px, y + 0.95, pz + 0.8, 1.3, 1.2, { rx: -0.8, c: '#16222e' }); } }
    }
  }

  /* ---- playing ---- */
  show(n) { this.set = null; this.menu = 0.001; this.hole(n * 3); this.balls.forEach((b, i) => { b.visible = i === 0; }); this.amir.root.visible = true; }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.scores = [];
    this.points = 0;
    this.strokes = 0;
    for (const t of this.tags || []) t.removeFromParent();
    this.others = set.players.filter((p) => !p.me).map((p) => ({ i: p.i, h: -1, total: 0, tag: tag(this.stage.scene, p.name, COLOURS[p.i]) }));
    this.tags = this.others.map((q) => q.tag);
    this.tags.forEach((t) => { t.visible = false; t.scale.multiplyScalar(0.42); });
    this.balls.forEach((b, i) => { b.visible = false; b.material.emissive.set(COLOURS[i]); });
    this.ball = this.balls[set.solo ? 0 : set.me];
    this.ball.visible = true;
    this.ball.material.emissive.set(set.solo ? '#ffffff' : COLOURS[set.me]);
    this.ball.material.emissiveIntensity = set.solo ? 0.16 : 0.35;
    this.start(set.level * 3);
    this.phase = 'wait';
  }

  start(n) { if (this.shell.started && n % 3) this.shell.cut(); if (this.n !== n || this.course.state !== 'ready' || this.strokes) this.hole(n); this.strokes = 0; this.phase = 'play'; this.high = false; this.intro = 1; this.shell.hud({ goal: this.goal }); }

  go() { this.phase = 'play'; if (this.set.level === 0) this.shell.hint('משכו מהכדור אחורה ושחררו'); }

  get goal() { return `גומה <b>${this.n + 1}</b> · פאר ${HOLES[this.n].par}`; }

  // Pulling back anywhere on the screen aims; the further, the harder.
  down(t) { if (this.phase === 'play' && this.course.state === 'ready') this.drag = t; }

  move() { /* read in tick */ }

  up(t, lost) {
    if (this.drag !== t) return;
    this.drag = null;
    const p = this.power(t);
    if (lost || !p || this.phase !== 'play') return;
    this.putt(p.a, p.v);
  }

  power(t) {
    const dx = t.x - t.x0;
    const dy = t.y - t.y0;
    const l = Math.hypot(dx, dy);
    if (l < 14) return null;
    const most = Math.min(this.stage.W, this.stage.H) * 0.42;
    const k = clamp((l - 10) / most, 0, 1);
    // Away from the pull, as seen by the camera
    const a = this.look0 + Math.atan2(-dx, dy);
    return { a, v: 0.35 + k ** 1.35 * 6.3, k };
  }

  putt(a, v) { this.strokes += 1; this.shell.hint(''); this.course.putt(Math.sin(a) * v, Math.cos(a) * v); this.hits = 0; this.tock(700, 0.3 + v * 0.06); this.shell.buzz(12); }

  tock(f, v) { const s = this.shell.sound; if (!s.ctx || s.muted) return; const t = s.ctx.currentTime; s.tone('triangle', f, f * 0.6, t, 0.05, 0.5 * v); s.hiss(f * 3, f, 1.5, t, 0.04, 0.4 * v); }

  press(id) { if (id === 'eye') this.high = !this.high; }

  key(code) { if (code === 'KeyF' || code === 'KeyV') this.press('eye'); }

  tick(dt, live) {
    const { course, stage, shell } = this;
    stage.sky.step(dt, 0);
    this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: this.phase === 'in' ? 'win' : 'run', t: 0, menu: this.phase !== 'in' });
    this.left = Math.min(0.1, (this.left || 0) + dt);
    while (this.left > STEP) { course.step(); this.left -= STEP; }
    this.movers(dt);
    if (this.menu) { this.menu += dt; this.put(this.balls[0], course.ball); this.arrow.visible = false; this.ring.visible = false; this.camera(dt); return; }
    if (!this.set) return;
    this.put(this.ball, course.ball);
    if (live && this.phase === 'play') {
      if (course.bumps) for (; this.hits < course.bumps.length; this.hits += 1) this.tock(380, clamp(course.bumps[this.hits] / 5, 0.05, 1));
      if (course.state === 'in') this.sink();
      else if (course.state === 'lost') { this.strokes += 1; shell.toast('נפל מהגג<b>עוד חבטה</b>', 'ch', 1800); shell.sound.play('stumble'); course.back(); } else if (course.state === 'ready' && this.strokes >= MOST) this.sink(true);
    }
    if (this.phase === 'in') { this.wait += dt; if (this.wait < 0.35) this.ball.position.y -= this.wait * 0.3; if (this.wait > 1.9) this.after(); }
    this.pointing();
    this.friends(dt);
    this.sparks.step(dt);
    this.camera(dt);
    shell.hud({ score: this.strokes, sub: this.strokes === 1 ? 'חבטה' : 'חבטות', goal: this.goal });
    if (!this.set.solo) shell.board([[this.set.me, count(this.total, 'חבטה אחת', 'חבטות')], ...this.others.map((q) => [q.i, `${count(q.total, 'חבטה אחת', 'חבטות')} · גומה ${Math.max(1, q.h % 3 + 1)}`])]);
  }

  get total() { return this.scores.reduce((a, b) => a + b, 0) + (/^(in|end|watch)$/.test(this.phase) ? 0 : this.strokes); }

  sink(gave) {
    const { par, cup } = HOLES[this.n];
    const s = this.strokes;
    this.phase = 'in';
    this.wait = 0;
    this.scores.push(s);
    this.points += gave ? 0 : s === 1 ? 900 : clamp(500 + (par - s) * 150, 100, 800);
    this.shell.post({ h: this.n, s });
    if (gave) { this.shell.toast('שמונה חבטות. ממשיכים'); this.shell.sound.play('stumble'); return; }
    this.shell.pop(s === 1 ? 'גומה באחת!' : { '-2': 'שניים מתחת לפאר!', '-1': 'אחת מתחת לפאר', 0: 'פאר', 1: 'אחת מעל', 2: 'שתיים מעל' }[s - par] || (s < par ? 'מדהים!' : `${s} חבטות`), s <= par ? 'big' : '');
    this.shell.sound.play(s === 1 ? 'win' : s <= par ? 'medal' : 'help');
    if (s === 1) this.shell.flash();
    const y = this.course.ground(...cup).y;
    this.sparks.burst({ x: cup[0], y: y + 0.1, z: cup[1] }, s <= par ? 50 : 18, ['#ffc926', '#ff6fb5', '#3fd0ff', '#ffffff'], { v: 1.4, up: 2.3, g: 4.5, life: 1.1, size: 0.03 });
  }

  after() {
    if (this.n % 3 < 2) { this.start(this.n + 1); return; }
    this.phase = 'end';
    const pars = [0, 1, 2].reduce((a, i) => a + HOLES[this.set.level * 3 + i].par, 0);
    const s = this.scores.reduce((a, b) => a + b, 0);
    const ok = s <= pars + 4;
    const stars = !ok ? 0 : s < pars ? 3 : s <= pars + 1 ? 2 : 1;
    this.shell.finish({ ok, stars, points: this.points, title: s < pars ? `${pars - s} מתחת לפאר` : s === pars ? 'בדיוק פאר' : `${s - pars} מעל הפאר`, note: ok ? (stars === 3 ? 'השכנים מוחאים כפיים מהחלון.' : 'מתחת לפאר שווה שלושה כוכבים.') : `כדי לעבור צריך עד ${pars + 4} חבטות.`, lines: [['חבטות', s], ['פאר', pars], ['לפי גומה', this.scores.join(' · ')]], v: -s * 100 + this.points / 100, text: count(s, 'חבטה אחת', 'חבטות') });
  }

  /* ---- the picture ---- */
  put(m, b) {
    const dx = b.x - m.position.x;
    const dz = b.z - m.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-6 && d < 0.5) { axis.set(dz / d, 0, -dx / d); q4.setFromAxisAngle(axis, d / R); m.quaternion.premultiply(q4); }
    m.position.set(b.x, b.y + R, b.z);
  }

  movers(dt) {
    this.course.movers().forEach((m, i) => { const g = this.moving[i]; g.position.x = m.x; g.position.z = m.z; g.rotation.y = -m.a; });
    this.breeze = (this.breeze || 0) + dt * (this.o === STAGES[3] ? 2.2 : 1.2);
    const p = this.cloth.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); p.setZ(i, Math.sin(this.breeze * 5 - x * 16) * x * 0.13); }
    p.needsUpdate = true;
    // The flag makes way for a ball that is close.
    const b = this.course.ball;
    const [cx, cz] = this.course.h.cup;
    const near = !this.menu && Math.hypot(b.x - cx, b.z - cz) < 1.1;
    this.raise = (this.raise || 0) + ((near ? 1 : 0) - (this.raise || 0)) * Math.min(1, dt * 5);
    this.flag.position.y = this.course.ground(cx, cz).y - 0.1 + this.raise * 0.55;
  }

  pointing() {
    const { course, drag } = this;
    const ready = this.phase === 'play' && course.state === 'ready';
    const b = course.ball;
    this.ring.visible = ready && !drag;
    if (ready) { this.ring.position.set(b.x, b.y + 0.006, b.z); this.ring.scale.setScalar(1 + Math.sin(this.breeze * 4) * 0.12); }
    const p = ready && drag ? this.power(drag) : null;
    this.arrow.visible = !!p;
    if (!p) return;
    this.arrow.position.set(b.x, b.y + 0.012, b.z);
    this.arrow.rotation.y = p.a + Math.PI;
    this.arrow.scale.set(1 + p.k, 1, 0.25 + p.k * 2.2);
    this.arrow.material.color.setHSL(0.13 - p.k * 0.13, 1, 0.56);
  }

  camera(dt) {
    const { camera, tall } = this.stage;
    const { course } = this;
    const { h, ball: b } = course;
    const [x0, x1, z0, z1] = this.box;
    camera.up.set(0, 1, 0);
    if (this.menu) {
      const [cx, cz] = h.cup;
      const y = course.ground(cx, cz).y;
      const a = 0.06 + Math.sin(this.menu * 0.16) * 0.12;
      const d = tall ? 4.3 : 3.5;
      const p = this.amir.root.position;
      camera.position.set(p.x + Math.sin(a) * d, y + 1.35, p.z + Math.cos(a) * d);
      camera.lookAt((p.x * 2 + cx) / 3, y + (tall ? 0.95 : 0.82), (p.z * 2 + cz) / 3);
      camera.fov = this.stage.fov(40, 27);
      this.amir.root.rotation.y = a + Math.PI;
      return;
    }
    // Behind the ball, looking the way it should go: to the next floor, or to the cup
    if (course.state === 'ready' || this.face === undefined || this.phase !== 'play') {
      const at = (x, z) => h.floor.findIndex(([a, c, d, e]) => x >= a && x <= d && z >= c && z <= e);
      const here = at(b.x, b.z);
      const goal = at(...h.cup);
      let to = h.cup;
      if (here >= 0 && here < goal && Math.abs(h.cup[0] - b.x) > 1.6) { const n = h.floor[here + 1]; to = [(n[0] + n[2]) / 2, (n[1] + n[3]) / 2]; }
      if (Math.hypot(to[0] - b.x, to[1] - b.z) > 0.25) this.face = Math.atan2(to[0] - b.x, to[1] - b.z);
    }
    // Turns with a soft start and a soft stop; on a new hole it begins right away the right way.
    this.face ??= 0;
    if (!this.turning) this.turning = new Glide(this.face);
    if (!this.drag) this.turning.to(this.turning.v + turnTo(this.turning.v, this.face), 0.75, dt);
    this.look0 = this.turning.v;
    const a = this.look0;
    this.lift = (this.lift || 0) + ((this.high ? 1 : 0) - (this.lift || 0)) * Math.min(1, dt * 4);
    // Once the ball is in, the eye goes up to whoever is dancing by the flag.
    this.rise = (this.rise || 0) + ((/^(in|end)$/.test(this.phase) ? 1 : 0) - (this.rise || 0)) * Math.min(1, dt * 3);
    // Before the first putt of a hole the camera comes from the cup back to the ball.
    if (this.intro > 0 && (this.shell.started || this.n % 3)) this.intro = Math.max(0, this.intro - dt / 1.8);
    const k = smooth(0, 1, this.intro) * (this.drag ? 0 : 1);
    const stand = Math.max(this.rise, k * 1.5);
    const far = mix(tall ? 2.5 : 2.3, tall ? 5.4 : 4.6, this.lift) + stand * 0.9;
    const up = mix(tall ? 1.75 : 1.35, tall ? 7.6 : 5.6, this.lift);
    this.eye ??= new THREE.Vector3(b.x, b.y, b.z);
    this.eye.lerp(v3.set(b.x, Math.max(b.y, -0.4), b.z), Math.min(1, dt * 6));
    const ex = mix(this.eye.x, h.cup[0], k);
    const ez = mix(this.eye.z, h.cup[1], k);
    const ey = mix(this.eye.y, course.ground(...h.cup).y, k);
    camera.position.set(ex - Math.sin(a) * far, ey + up, ez - Math.cos(a) * far);
    camera.lookAt(ex + Math.sin(a) * mix(1.5, 1, this.lift), ey + 0.1 + stand * 0.6, ez + Math.cos(a) * mix(1.5, 1, this.lift));
    camera.fov = this.stage.fov(tall ? 58 : 48, 32);
    if (x1 < x0 || z1 < z0) camera.fov = 50;
  }

  /* ---- friends on the same roof ---- */
  friends(dt) {
    for (const o of this.others) {
      const m = this.balls[o.i];
      const seen = o.h === this.n && !!o.at;
      m.visible = seen;
      o.tag.visible = seen;
      if (!seen) continue;
      o.x += (o.at[0] - o.x) * Math.min(1, dt * 10); o.y += (o.at[1] - o.y) * Math.min(1, dt * 12); o.z += (o.at[2] - o.z) * Math.min(1, dt * 10);
      this.put(m, o);
      m.material.emissiveIntensity = 0.35;
      o.tag.position.set(o.x, o.y + 0.28, o.z);
    }
  }

  at() { const b = this.course.ball; return [this.n, b.x, b.y, b.z, this.total]; }

  moves(i, a) { const o = this.others?.find((q) => q.i === i); if (!o || a.length < 5) return; if (o.h !== a[0] || !o.at) { o.x = a[1]; o.y = a[2]; o.z = a[3]; } o.h = a[0]; o.at = [a[1], a[2], a[3]]; o.total = a[4]; }

  fact(i, e) { if (e.s === 1) this.shell.toast(`גומה באחת של ${this.shell.nameOf(i)}!`); }

  watch(i) {
    const o = this.others?.find((q) => q.i === i);
    if (!o || o.h < 0) return;
    if (this.n !== o.h) { this.shell.cut(); this.hole(o.h); this.phase = 'watch'; this.ball.visible = false; }
    if (o.at) { Object.assign(this.course.ball, { x: o.at[0], y: o.at[1], z: o.at[2] }); this.course.state = 'ready'; }
  }

  bot(skill = 0.9) {
    let wait = 0;
    return () => {
      if (this.phase !== 'play' || this.course.state !== 'ready') { wait = 0; return; }
      wait += 1;
      if (wait < 20) return;
      const b = this.course.best(Math.round(20 + skill * 60));
      const e = (Math.random() - 0.5) * 0.16 * (1 - skill);
      this.putt(b.a + e, b.v * (1 + e));
    };
  }
}
const axis = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const v3 = new THREE.Vector3();
export { mat };
