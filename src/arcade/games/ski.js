// Down the mountain between the gates, with the snow coming after.
import { COLOURS, Kit, Sparks, THREE, air, clamp, from, mat, mix, plane, rng, smooth, tag } from '../stage.js';
import { crown } from '../../game/kit.js';
import { breathe } from '../../game/mats.js';
import { Crowd } from '../../game/people.js';
import { Hum } from '../noise.js';
import { amir, face, other } from '../bodies.js';
import { CRACK, RAMP, Skier, Slope } from '../sim/ski.js';

const MORNING = { top: '#2f6fc0', low: '#dcebf6', soil: '#b9cbdc', sun: '#fff0d6', power: 5.2, dir: from(-52, 30), env: 0.95, cloud: 0.42, haze: 0.0017, hazeC: '#c3d8ea', glow: 0.25, lit: 0, disc: 1.2 };
const NOON = { ...MORNING, top: '#1f5fb8', dir: from(46, 42), power: 5.6, cloud: 0.25 };
const STORM = { top: '#7e8fa2', low: '#c3ced8', soil: '#aab8c6', sun: '#dbe6f2', power: 1.5, dir: from(-30, 52), env: 1.45, cloud: 1, haze: 0.0125, hazeC: '#b7c4d1', glow: 0.05, lit: 0, disc: 0 };
const ICE = { ...MORNING, top: '#1a58ad', low: '#c9e6f5', dir: from(-120, 34), power: 5, env: 1.05, cloud: 0.6 };
const ALP = { top: '#2a3f7c', low: '#ffb287', soil: '#7f86ad', sun: '#ffa873', power: 4.4, dir: from(58, 12), env: 1.5, cloud: 0.6, haze: 0.0021, hazeC: '#c79a9c', glow: 0.4, lit: 0, disc: 1.4, dusk: 1 };
const LIGHTS = [MORNING, NOON, { ...MORNING, dir: from(38, 26), cloud: 0.6 }, STORM, ICE, ALP];

const GLIDE = { pitch: 12, bend: 26, nod: -26, y: -0.12, hipL: 48, hipR: 48, kneeL: 60, kneeR: 60, footL: 24, footR: 24, outL: 5, outR: 5, armL: 30, armR: 30, wideL: 34, wideR: 34, elbL: 62, elbR: 62, inL: 6, inR: 6 };
const TUCK = { pitch: 36, bend: 36, nod: -58, y: -0.31, hipL: 98, hipR: 98, kneeL: 102, kneeR: 102, footL: 40, footR: 40, outL: 5, outR: 5, armL: 72, armR: 72, wideL: 8, wideR: 8, elbL: 92, elbR: 92, inL: 22, inR: 22 };
const JUMP = { pitch: 22, bend: 22, nod: -34, y: 0, hipL: 74, hipR: 66, kneeL: 84, kneeR: 76, footL: 30, footR: 30, outL: 6, outR: 6, armL: 34, armR: 20, wideL: 74, wideR: 70, elbL: 24, elbR: 28 };
const ROLL = { pitch: 40, bend: 46, nod: 30, y: -0.3, hipL: 96, hipR: 70, kneeL: 104, kneeR: 84, footL: 6, footR: 0, outL: 18, outR: 10, armL: 86, armR: 30, wideL: 46, wideR: 74, elbL: 70, elbR: 40, twist: 16 };
const STAND = { pitch: 2, bend: 6, nod: -4, hipL: 10, hipR: 10, kneeL: 14, kneeR: 14, footL: 6, footR: 6, outL: 5, outR: 5, armL: 20, armR: 20, wideL: 20, wideR: 20, elbL: 58, elbR: 58 };
const WAVE = { ...STAND, armR: 168, wideR: 24, elbR: 24, nod: -10 };
const v3 = new THREE.Vector3();
const w3 = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const qq = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export default class Ski {
  constructor(stage, shell) {
    Object.assign(this, { stage, shell, way: true, sides: true, cap: 60, slopes: new Map(), skiers: [], built: -1 });
    this.wind = new Hum(shell.sound, 'wind');
    this.thunder = new Hum(shell.sound, 'roll');
  }

  async load() {
    const { stage } = this;
    stage.outdoors('ski0', MORNING);
    stage.shadows(30, 170);
    await stage.load(['snow', 'rock', 'paint', 'metal', 'leaf', 'bark', 'canvas', 'wood']);
    this.crowd = new Crowd(stage.scene, 3);
    this.amir = await amir(stage, 'future');
    this.equip(this.amir, '#f3c21c');
    this.powder = new Sparks(stage.scene, stage.level ? 260 : 110, { soft: stage.camera });
    this.powder.m.material = new THREE.MeshBasicMaterial({ map: cloud(), transparent: true, depthWrite: false, opacity: 0.62 });
    this.lumps = new Sparks(stage.scene, 60, { glow: false });
    this.tracks();
    this.flakes();
    this.wall();
    this.peaks();
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 4), new THREE.MeshBasicMaterial({ color: '#ffc926' }));
    this.arrow.rotation.x = Math.PI;
    stage.scene.add(this.arrow);
    this.hill(0);
  }

  // Helmet, goggles, skis and poles
  equip(p, colour) {
    p.fit('Bip01_Head', (k) => {
      k.shape('gloss', new THREE.SphereGeometry(0.124, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 1.722, 0.008, { s: [0.94, 1.02, 1.12], rx: -0.16, c: colour });
      k.shape('gloss', new THREE.TorusGeometry(0.121, 0.009, 8, 34), 0, 1.705, 0.004, { s: [0.95, 1.12, 1], rx: Math.PI / 2 - 0.16, c: '#17191d' });
      for (const e of [-1, 1]) k.ball('gloss', e * 0.103, 1.668, 0.0, 0.026, 0.044, 0.036, { c: '#17191d', n: 14 });
      const rim = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2; const c = Math.cos(a); const n = Math.sin(a); const x = 0.078 * Math.sign(c) * Math.abs(c) ** 0.6; return [x, 1.695 + 0.036 * Math.sign(n) * Math.abs(n) ** 0.7, 0.15 - x * x * 6]; });
      k.tube('rubber', rim, 0.009, { closed: true, steps: 78, n: 8, c: '#17191d' });
      k.shape('chrome', new THREE.SphereGeometry(0.1, 24, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.28), 0, 1.695, 0.048, { s: [0.92, 1.05, 1], ry: 0, c: '#ff9d3c' });
      k.tube('rubber', [[-0.084, 1.7, 0.1], [-0.12, 1.71, 0.02], [-0.09, 1.72, -0.1], [0, 1.725, -0.136], [0.09, 1.72, -0.1], [0.12, 1.71, 0.02], [0.084, 1.7, 0.1]], 0.011, { c: '#17191d', n: 7, steps: 48 });
    });
    const make = (draw) => { const k = new Kit(); draw(k); const g = new THREE.Group(); for (const m of k.meshes()) { m.frustumCulled = false; g.add(m); } p.root.add(g); return g; };
    p.skis = [0, 1].map(() => make((k) => {
      k.box('gloss', 0, 0.012, 0, 0.082, 0.016, 1.42, { c: colour, b: 0.005 });
      k.box('gloss', 0, 0.022, 0.06, 0.05, 0.012, 0.9, { c: '#17191d', b: 0.004 });
      for (let i = 0; i < 6; i += 1) { const a = i / 6; k.box('gloss', 0, 0.014 + a * a * 0.115, -0.7 - a * 0.23, 0.08 - a * 0.026, 0.014, 0.05, { rx: a * 0.75, c: colour, b: 0.003 }); }
      k.box('gloss', 0, 0.06, 0.12, 0.1, 0.09, 0.31, { c: '#22252b', b: 0.03 });
      k.box('gloss', 0, 0.15, 0.17, 0.105, 0.17, 0.17, { c: '#22252b', b: 0.04 });
      for (const y of [0.09, 0.14, 0.2]) k.box('chrome', 0.056, y, 0.13, 0.012, 0.016, 0.07, { c: '#dfe4e8', b: 0.004 });
    }));
    p.poles = [0, 1].map(() => make((k) => { k.cyl('chrome', 0, -0.5, 0, 0.007, 1.1, { c: '#d6dce2', n: 8 }); k.cyl('rubber', 0, 0.02, 0, 0.016, 0.13, { c: '#17191d', n: 10 }); k.cyl('gloss', 0, -0.97, 0, 0.045, 0.012, { c: colour, n: 14 }); }));
  }

  /* ---- the mountain ---- */
  slope(n) { if (!this.slopes.has(n)) this.slopes.set(n, new Slope(n, n * 13 + 5)); return this.slopes.get(n); }

  hill(n) {
    if (this.built === n) return;
    this.built = n;
    const { stage } = this;
    const S = this.slope(n);
    this.S = S;
    stage.outdoors(`ski${n}`, LIGHTS[n]);
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => { if (!m.userData.keep) m.geometry?.dispose(); }); }
    this.world = new THREE.Group();
    stage.scene.add(this.world);
    this.ground(S);
    this.forest(S);
    this.course(S, n);
    this.storm = !!S.o.storm;
    this.snowfall.visible = this.storm || n === 5;
    this.snowfall.material.opacity = this.storm ? 0.85 : 0.5;
  }

  ground(S) {
    const { o } = S;
    const fine = this.stage.level ? 1.5 : 2.4;
    const xs = [];
    for (let x = 0; x < o.half + 5; x += fine) xs.push(x);
    for (let x = o.half + 5, d = fine; x < 74; d *= 1.32, x += d) xs.push(x);
    xs.push(92);
    const cols = [...xs.slice(1).reverse().map((v) => -v), ...xs];
    const C = cols.length;
    const m = mat('snow');
    const hit = (s) => S.cracks.find((c) => s > c.s && s < c.s + CRACK);
    const e = 0.7;
    for (let a = -270; a < S.long + 400; a += 60) {
      let rows = [];
      for (let s = a; s < a + 60.01; s += fine) rows.push([s, 0]);
      if (rows.at(-1)[0] < a + 60) rows.push([a + 60, 0]);
      for (const c of S.cracks) if (c.s > a - CRACK && c.s < a + 60) { rows = rows.filter(([s]) => s <= c.s - 0.3 || s >= c.s + CRACK + 0.3); for (const [s, d] of [[c.s, 0], [c.s + 0.05, 1], [c.s + CRACK / 2, 1.5], [c.s + CRACK - 0.05, 1], [c.s + CRACK, 0]]) if (s >= a && s <= a + 60) rows.push([s, d]); rows.sort((p, q) => p[0] - q[0]); }
      const R = rows.length;
      const p = new Float32Array(R * C * 3);
      const nn = new Float32Array(R * C * 3);
      const uv = new Float32Array(R * C * 2);
      const col = new Float32Array(R * C * 3);
      const idx = [];
      rows.forEach(([s, d], i) => cols.forEach((x, j) => {
        const k = (i * C + j);
        const edge = d ? smooth(o.half + 24, o.half + 12, Math.abs(x)) : 0;
        const y = S.land(s, x) - d * 11 * edge;
        p.set([x + (d ? Math.sin(x * 1.7) * 0.3 : 0), y, -s], k * 3);
        if (d && edge > 0.2) nn.set([0, 0.25, hit(s) && d === 1 && s < hit(s).s + 1 ? -1 : 1], k * 3);
        else { const sx = (S.land(s, x + e) - S.land(s, x - e)) / (2 * e); const ss = (S.land(s + e, x) - S.land(s - e, x)) / (2 * e); const l = Math.hypot(sx, 1, ss); nn.set([-sx / l, 1 / l, ss / l], k * 3); }
        uv.set([x / 9, s / 9], k * 2);
        const worn = 0.94 + 0.06 * Math.sin(s * 0.7 + x) * Math.sin(x * 0.9);
        const deep = d ? edge : 0;
        col.set([mix(worn, 0.16, deep), mix(worn, 0.42, deep), mix(1, 0.72, deep)], k * 3);
      }));
      for (let i = 0; i < R - 1; i += 1) for (let j = 0; j < C - 1; j += 1) { const b = i * C + j; idx.push(b, b + 1, b + C, b + 1, b + C + 1, b + C); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true;
      this.world.add(mesh);
    }
  }

  forest(S) {
    this.pine ??= pine();
    this.stone ??= boulder();
    const span = 180;
    const q = new THREE.Quaternion();
    for (const [kind, geo, material] of [['tree', this.pine, this.pine.userData.mat], ['rock', this.stone, this.stone.userData.mat]]) {
      for (let a = -60; a < S.long + 420; a += span) {
        const list = S.things.filter((t, i) => t.k === kind && t.s >= a && t.s < a + span && (this.stage.level || i % 2 || Math.abs(t.x) < S.o.half + 1));
        if (!list.length) continue;
        const m = new THREE.InstancedMesh(geo, material, list.length);
        list.forEach((t, i) => { const r = (t.s * 7.13) % 6.28; const z = t.z * (kind === 'tree' ? 1 + (Math.abs(t.x) > S.o.half ? 0.25 : 0) : 1.1); m4.compose(v3.set(t.x, S.land(t.s, t.x) - 0.12, -t.s), q.setFromAxisAngle(UP, r), w3.set(z, z * (kind === 'tree' ? 0.9 + ((t.s * 3.1) % 0.4) : 1), z)); m.setMatrixAt(i, m4); });
        m.castShadow = true; m.receiveShadow = kind === 'rock'; m.userData.keep = true;
        m.computeBoundingSphere();
        this.world.add(m);
      }
    }
  }

  course(S, n) {
    const k = new Kit();
    const { stage } = this;
    const flag = (s, x, c, wide) => {
      const y = S.land(s, x);
      for (const e of [-0.42, 0.42]) k.cyl('gloss', x + e * wide, y + 0.85, -s, 0.022, 1.9, { c, n: 8 });
      k.box('canvas', x, y + 1.12, -s, 0.84 * wide, 0.62, 0.014, { c, b: 0 });
      k.box('canvas', x, y + 1.12, -s, 0.86 * wide, 0.1, 0.018, { c: '#f4f6f8', b: 0 });
    };
    for (const g of S.gates) { const c = g.c ? '#1f63d8' : '#e0262c'; flag(g.s, g.x - g.w / 2, c, 1); flag(g.s, g.x + g.w / 2, c, 1); }
    // Jumps: a wedge of packed snow with blue lines
    for (const q of S.ramps) this.wedge(S, q);
    // Nets along the edges, start hut and finish
    const net = (a, b, e) => { for (let s = a; s < b; s += 6) { const x = e * (S.o.half + 1.6); const y = S.land(s, x); k.cyl('gloss', x, y + 0.6, -s, 0.03, 1.5, { c: '#e0262c', n: 6 }); const y2 = S.land(s + 6, x); k.box('canvas', x, (y + y2) / 2 + 0.72, -s - 3, 0.02, 0.09, 6.02, { rx: Math.atan2(y2 - y, 6) * 1, c: '#e0262c', b: 0 }); k.box('canvas', x, (y + y2) / 2 + 1.16, -s - 3, 0.02, 0.05, 6.02, { rx: Math.atan2(y2 - y, 6), c: '#e0262c', b: 0 }); } };
    net(-6, 48, -1); net(-6, 48, 1); net(S.long - 72, S.long + 70, -1); net(S.long - 72, S.long + 70, 1);
    const arch = (s, c, words) => {
      const w = 9.5;
      const y = S.land(s, 0);
      for (const e of [-1, 1]) { k.box('paint', e * w, S.land(s, e * w) + 2.6, -s, 0.9, 6.4, 0.9, { c, b: 0.2 }); }
      k.box('paint', 0, y + 5.7, -s, w * 2 + 0.9, 1.5, 0.9, { c, b: 0.25 });
      const t = stage.sign([words], 9, 1.2, { px: 128, bg: '', fg: '#141517', sizes: [118], lit: 1 });
      t.position.set(0, y + 5.7, -s + 0.47);
      this.world.add(t);
    };
    arch(S.long, '#ffc926', 'סיום');
    k.box('mark', 0, S.land(S.long, 0) + 0.03, -S.long, 18, 0.01, 0.8, { c: '#e0262c', b: 0 });
    // A way station at the bottom
    const y = S.land(S.long + 86, -14);
    k.box('wood', -17, y + 2, -S.long - 92, 13, 5, 8, { c: '#b98a5a' });
    for (const e of [-1, 1]) k.box('snow', -17, y + 6.1, -S.long - 92 + e * 2.6, 15, 0.7, 6.6, { rx: e * 0.62, c: '#ffffff', b: 0.2 });
    for (let i = 0; i < 4; i += 1) k.box('glow', -21.4 + i * 3, y + 2.2, -S.long - 87.96, 1.5, 1.4, 0.06, { c: '#ffc98a', glow: n === 5 || n === 3 ? 4 : 1.6, b: 0 });
    this.lift(k, S);
    stage.add(k, this.world);
  }

  wedge(S, q) {
    const n = 10;
    const across = 8;
    const p = [];
    const col = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= n; i += 1) for (let j = 0; j <= across; j += 1) { const s = q.s + (i / n) * RAMP; const x = q.x + ((j / across) * 2 - 1) * q.w; const u = i / n; p.push(x, S.land(s, x) + q.h * u * u + 0.03, -s); const line = j === 0 || j === across || i === n; col.push(...(line ? [0.1, 0.32, 0.85] : [0.93, 0.96, 1])); uv.push(x / 9, s / 9); }
    for (let i = 0; i < n; i += 1) for (let j = 0; j < across; j += 1) { const b = i * (across + 1) + j; const c = b + across + 1; idx.push(b, b + 1, c, b + 1, c + 1, c); }
    const top = p.length / 3;
    // The lip and the sides
    const wall = (a, b) => { const k = p.length / 3; for (const v of [a, b]) { p.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); p.push(p[v * 3], S.land(-p[v * 3 + 2], p[v * 3]) - 0.4, p[v * 3 + 2]); for (let e = 0; e < 2; e += 1) { col.push(0.55, 0.7, 0.92); uv.push(0, e); } } idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k, k + 2, k + 1, k + 2, k + 3, k + 1); };
    for (let j = 0; j < across; j += 1) wall(top - across - 1 + j, top - across + j);
    for (let i = 0; i < n; i += 1) { wall(i * (across + 1), (i + 1) * (across + 1)); wall(i * (across + 1) + across, (i + 1) * (across + 1) + across); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat('snow'));
    m.receiveShadow = true; m.castShadow = true;
    this.world.add(m);
  }

  // A chairlift beside the slope
  lift(k, S) {
    const x = -(S.o.half + 9);
    let last = null;
    for (let s = 20; s < S.long + 100; s += 92) {
      const y = S.land(s, x) + 11;
      k.cyl('metal', x, y - 6, -s, 0.3, 13, { top: 0.2, c: '#8c969e', n: 10 });
      k.box('metal', x, y + 0.3, -s, 4.6, 0.3, 0.4, { c: '#8c969e' });
      if (last) for (const e of [-1, 1]) {
        const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => [x + e * 2.1, mix(last.y, y, t) + 0.2 - Math.sin(t * Math.PI) * 1.6, -mix(last.s, s, t)]);
        k.tube('rubber', pts, 0.035, { c: '#23262b', n: 5, steps: 12 });
        for (const t of [0.22, 0.52, 0.82]) { const cy = mix(last.y, y, t) + 0.2 - Math.sin(t * Math.PI) * 1.6; const cz = -mix(last.s, s, t); k.cyl('metal', x + e * 2.1, cy - 1, cz, 0.03, 2, { c: '#5d666d', n: 6 }); k.box('paint', x + e * 2.1, cy - 2, cz, 1.7, 0.09, 0.5, { c: '#e0262c' }); k.box('paint', x + e * 2.1, cy - 1.65, cz + 0.24, 1.7, 0.6, 0.06, { c: '#e0262c' }); }
      }
      last = { s, y };
    }
  }

  // Far ridges that keep their distance.
  peaks() {
    this.far = new THREE.Group();
    const m = breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: false }));
    const r = rng(9);
    for (let i = 0; i < 15; i += 1) {
      const a = -Math.PI * 0.62 + (i / 14) * Math.PI * 1.24 + (r() - 0.5) * 0.1;
      const d = 560 + r() * 200;
      const h = 150 + r() * 190;
      const n = 46;
      const w = 210 + r() * 120;
      const g = new THREE.PlaneGeometry(w * 2, w * 2, n, n).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const c = new Float32Array(p.count * 3);
      const f = [r() * 9, r() * 9, r() * 9];
      const ridge = (x, z) => { let v = 0; let k = 1; for (let o = 0; o < 5; o += 1) { v += (1 - Math.abs(Math.sin(x * 0.014 * k + f[0] * k + Math.sin(z * 0.011 * k + f[1]) * 1.4) * Math.cos(z * 0.013 * k + f[2] - x * 0.006 * k))) / k; k *= 2.03; } return v / 1.94; };
      for (let q = 0; q < p.count; q += 1) { const x = p.getX(q); const z = p.getZ(q); const e = Math.max(0, 1 - Math.hypot(x, z) / w); p.setY(q, h * e ** 1.05 * (0.35 + ridge(x, z) * 0.9)); }
      g.computeVertexNormals();
      const nn = g.attributes.normal;
      for (let q = 0; q < p.count; q += 1) { const s = smooth(0.52, 0.74, nn.getY(q) + (r() - 0.5) * 0.12); c.set([mix(0.24, 0.92, s), mix(0.26, 0.95, s), mix(0.31, 1, s)], q * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      const t = new THREE.Mesh(g, m);
      t.position.set(Math.sin(a) * d, -130, -Math.cos(a) * d);
      t.frustumCulled = true;
      this.far.add(t);
    }
    this.stage.scene.add(this.far);
  }

  flakes() {
    const n = [300, 700, 1300][this.stage.level];
    const a = new Float32Array(n * 3);
    const r = rng(3);
    for (let i = 0; i < n * 3; i += 1) a[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.gone = { value: new THREE.Vector3() };
    this.snowfall = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { eye: { value: new THREE.Vector3() }, gone: this.gone, opacity: { value: 0.8 } },
      vertexShader: 'uniform vec3 eye, gone; varying float a; void main(){ vec3 b = vec3(26., 16., 30.); vec3 p = position * b * 2. + gone; p = mod(p - eye + b, b * 2.) - b; a = smoothstep(30., 18., length(p)) * smoothstep(.6, 2.5, length(p)); vec4 m = viewMatrix * vec4(p + eye, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(9., (.035 + position.x * .03) * projectionMatrix[1][1] * 420. / -m.z); }',
      fragmentShader: 'uniform float opacity; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.), smoothstep(.5, .1, d) * a * opacity); }',
    }));
    this.snowfall.frustumCulled = false;
    this.snowfall.visible = false;
    this.stage.scene.add(this.snowfall);
  }

  tracks() {
    this.lines = new THREE.InstancedMesh(plane.clone().rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7f9cc0', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 420);
    this.lines.frustumCulled = false;
    this.lines.count = 0;
    this.lined = 0;
    this.stage.scene.add(this.lines);
  }

  /* ---- the avalanche: a wall of clouds that keep rising and falling over ---- */
  wall() {
    const n = [46, 84, 130][this.stage.level];
    const m = breathe(new THREE.MeshBasicMaterial({ map: cloud(), transparent: true, depthWrite: false }));
    this.front = new THREE.InstancedMesh(plane, m, n);
    this.front.frustumCulled = false;
    this.front.setColorAt(0, new THREE.Color('#fff'));
    this.front.renderOrder = 4;
    const r = rng(8);
    this.puffs = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5) / n) * 2 - 1, t: r(), d: 0.8 + r() * 0.7, z: 0.7 + r() * 0.8, a: r() * 6.28, h: r() }));
    this.stage.scene.add(this.front);
  }

  roll(dt, tail) {
    const { S, stage } = this;
    const { camera } = stage;
    const wide = S.o.half + 20;
    const c = new THREE.Color();
    const dim = this.built === 5 ? [1, 0.78, 0.74] : this.built === 3 ? [0.82, 0.87, 0.93] : [1, 1, 1];
    // Far ones first, so that they lie over one another as they should.
    const list = this.puffs.map((u) => { u.t += dt / u.d; if (u.t > 1) { u.t -= 1; u.a = Math.random() * 6.28; } const x = u.x * wide; const arm = (Math.abs(u.x) ** 2.2) * 24; const s = tail + arm - 2 - u.t * 15 - u.h * 8; const size = (4.5 + u.t * 11) * u.z; const y = S.land(s, x) + size * 0.2 + Math.sin(u.t * 2.2) * 6.5 * u.z; return { u, x, y, z: -s, size, far: (camera.position.z + s) ** 2 + (camera.position.x - x) ** 2 }; }).sort((a, b) => b.far - a.far);
    list.forEach((k, i) => {
      qq.setFromAxisAngle(v3.set(0, 0, 1), k.u.a + k.u.t * 0.7);
      m4.compose(w3.set(k.x, k.y, k.z), qq.premultiply(camera.quaternion), v3.set(k.size, k.size, k.size));
      this.front.setMatrixAt(i, m4);
      const l = 0.72 + 0.34 * Math.min(1, k.u.t * 1.6);
      this.front.setColorAt(i, c.setRGB(l * dim[0], l * dim[1], l * 1.04 * dim[2]));
    });
    this.front.instanceMatrix.needsUpdate = true;
    this.front.instanceColor.needsUpdate = true;
  }

  /* ---- a run ---- */
  clear() { for (const k of this.skiers) { if (k.who !== this.amir) k.who?.show(false); k.tag?.removeFromParent(); } this.skiers = []; this.powder.clear(); this.lumps.clear(); this.lines.count = 0; this.lined = 0; }

  show(n) {
    this.set = null;
    this.hill(n);
    this.clear();
    this.menu = 0.001;
    this.me = new Skier(this.S);
    this.me.who = this.amir;
    this.me.s = 52;
    this.me.y = this.S.high(52, 0);
    this.arrow.visible = false;
  }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.hill(set.level);
    this.clear();
    this.on = false;
    this.end = null;
    this.over = 0;
    this.intro = 0;
    this.view = null;
    this.said = 0;
    const many = set.solo ? 1 : set.players.length;
    for (const u of set.solo ? [{ i: 0, me: true }] : set.players) {
      const mine = set.solo || u.me;
      const k = new Skier(this.S, many > 1 ? (u.i - (many - 1) / 2) * 3 : 0);
      k.n = u.i;
      k.far = !mine;
      if (mine) { this.me = k; k.who = this.amir; } else { k.tag = tag(this.stage.scene, u.name, COLOURS[u.i]); this.friend(k); }
      this.skiers.push(k);
    }
    this.eye = this.me;
    this.arrow.visible = true;
  }

  // Somebody else on skis; the figure is fetched the first time it is needed.
  friend(k) {
    this.friends ??= new Map();
    const cast = [1, 3, 4, 6][k.n];
    if (!this.friends.has(cast)) this.friends.set(cast, other(this.stage, this.crowd, cast, COLOURS[k.n]).then((p) => { if (p) this.equip(p, COLOURS[k.n]); return p; }));
    this.friends.get(cast).then((p) => { if (p && this.skiers.includes(k)) { k.who = p; p.show(true); p.now.set(this.amir.now); } });
  }

  go() { this.on = true; }

  tick(dt, live) {
    const { stage, shell, me } = this;
    if (!me) return;
    stage.sky.step(dt, 0);
    this.powder.step(dt);
    this.lumps.step(dt);
    this.snowfall.material.uniforms.eye.value.copy(stage.camera.position);
    this.gone.value.x += dt * (this.storm ? 7 : 1.2); this.gone.value.y -= dt * (this.storm ? 5 : 2.2);
    if (this.menu) { this.menu += dt; this.roll(dt, me.s - 95); this.idle(dt); this.far.position.set(0, me.y, -me.s); return; }
    if (!this.set) return;
    if (live && !this.end) {
      const steer = this.robot ? this.robot[0] : shell.steer();
      const tuck = this.robot ? this.robot[1] : shell.keys.has('ArrowDown') || shell.keys.has('KeyS') || shell.keys.has('Space') || shell.touches.size > 1;
      this.steer = (this.steer || 0) + (steer - (this.steer || 0)) * Math.min(1, dt * 14);
      this.low = tuck;
      const n = Math.ceil(dt / 0.012);
      for (let i = 0; i < n; i += 1) me.step(dt / n, this.steer, tuck);
      this.happen();
    } else if (this.end) {
      // Slowing down behind the line, or lying under the snow
      this.over += dt;
      if (this.end.ok) { me.v = Math.max(0, me.v - 13 * dt); me.a += (0.9 * Math.sign(me.a || 1) - me.a) * Math.min(1, dt * 1.6); me.s += me.v * Math.cos(me.a) * dt; me.x += me.v * Math.sin(me.a) * dt * 0.6; me.y = this.S.high(me.s, me.x); if (me.v > 3) this.spray(me, 3, 1.5); } else me.tail = Math.min(me.s + 8, me.tail + 20 * dt);
      if (this.over > 2 && !this.told) { this.told = true; shell.finish(this.end); }
    }
    for (const k of this.skiers) { if (k.far && live) this.drift(k, dt); this.body(k, dt); }
    this.look(dt);
    const e = this.eye;
    const tail = e.tail ?? -110;
    this.roll(dt, this.on ? tail : -72 - 62 * (1 - smooth(0, 2.6, this.intro)));
    const gap = Math.max(0, e.s - tail);
    const near = smooth(70, 8, gap);
    air.uAir.value += near * 0.006;
    this.far.position.set(0, e.y, -e.s);
    if (shell.mode === 'run') { this.wind.set(260 + e.v * 24, 0.015 + (e.v / 40) ** 2 * 0.13 + (e.on && Math.abs(this.steer || 0) > 0.4 && e.v > 8 ? 0.05 : 0)); this.thunder.set(70 + near * 60, 0.05 + near * 0.34); } else { this.wind.quiet(); this.thunder.quiet(); }
    const g = this.S.gates[me.gate];
    this.arrow.visible = !!g && !this.end;
    if (g) { this.arrow.position.set(g.x, this.S.land(g.s, g.x) + 3.1 + Math.sin(stage.clock * 5) * 0.18, -g.s); this.arrow.rotation.y += dt * 2.4; const z = clamp((g.s - me.s) / 26, 0.8, 2.6); this.arrow.scale.setScalar(z); this.arrow.position.y += (z - 0.8) * 0.5; }
    this.hud(gap);
  }

  happen() {
    const { me, shell } = this;
    for (const [what, a, p] of me.news.splice(0)) {
      if (what === 'gate') { shell.pop(a > 2 ? `+${p} · ${a} ברצף` : `+${p}`, a > 5 ? 'big' : ''); shell.sound.play(a > 5 ? 'help' : 'coin'); } else if (what === 'miss') { shell.pop('פספוס'); shell.sound.play('land'); } else if (what === 'jump') { shell.pop(`${a.toFixed(1)} שניות באוויר +${p}`, 'big'); shell.sound.play('skill'); this.spray(me, 14, 3); shell.buzz(20); } else if (what === 'land') { if (a > 0.25) this.spray(me, 5, 2); } else if (what === 'crash') { shell.toast({ tree: 'עץ!', rock: 'סלע!', crack: 'לתוך הסדק!' }[a]); shell.sound.play('smash'); shell.buzz(60); this.shake = 1; this.spray(me, 26, 5); v3.set(me.x, me.y + 0.6, -me.s); this.lumps.burst(v3, 10, ['#f4f8ff', '#dfe9f6'], { v: 6, up: 3, dz: -4, life: 0.9, size: 0.22 }); }
    }
    if (!me.done) return;
    const share = me.got / this.S.gates.length;
    const missed = this.S.gates.length - me.got;
    const { set } = this;
    if (me.over === 'home') {
      const spare = Math.round(Math.min(165, me.lead) * 1.8);
      const points = Math.min(4300, me.points + spare);
      const stars = share >= 0.88 && !me.crashes ? 3 : share >= 0.6 ? 2 : 1;
      const t = me.t + missed * 2;
      this.end = { ok: true, stars, points, title: stars === 3 ? 'ירידה מושלמת' : 'למטה, בשלום', note: stars === 3 ? 'המפולת עוד מחפשת אתכם.' : 'בלי נפילות ועם כמעט כל השערים: שלושה כוכבים.', lines: [['שערים', `${me.got} מתוך ${this.S.gates.length}`], ['קפיצות', me.jumps], ['זמן', clock(me.t)]], v: 1e5 - t, text: missed && !set.solo ? `${clock(t)} כולל ${missed * 2} שניות על שערים` : clock(t) };
      shell.toast('סיום!', 'ch', 2200);
      shell.sound.play('chapter');
    } else {
      this.end = { ok: false, stars: 0, points: Math.min(4300, Math.round(me.points * 0.6)), title: 'המפולת תפסה אתכם', note: 'ידיים מהמקשים: ישר זה הכי מהיר. לפנות מוקדם ובעדינות.', lines: [['הגעתם עד', `${Math.round((me.s / this.S.long) * 100)}%`], ['שערים', me.got], ['נפילות', me.crashes || 0]], v: me.s, text: `${Math.round(me.s)} מ׳` };
      shell.sound.play('roar');
      this.shake = 1;
      shell.buzz(120);
    }
    this.told = false;
    this.over = 0;
  }

  // Snow thrown up by the skis
  spray(k, n, v = 2) { if (!this.stage.level) n = Math.ceil(n / 2); v3.set(k.x, k.y + 0.12, -k.s + 0.4); this.powder.burst(v3, n, ['#ffffff', '#eef5ff'], { v: v * 1.2, up: v * 0.55, dx: -Math.sin(k.a) * v * 1.6 + Math.sign(k.a || 1) * 0, dz: -k.v * 0.35, g: 5, life: 0.75, size: 0.55, grow: 3, spread: 0.6 }); }

  /* ---- figures ---- */
  body(k, dt) {
    const p = k.who;
    if (!p) return;
    const { S } = this;
    const e = 0.6;
    const c = Math.cos(k.a);
    const n = Math.sin(k.a);
    const y1 = S.high(k.s + c * e, k.x + n * e);
    const y0 = S.high(k.s - c * e, k.x - n * e);
    const fly = !k.on;
    k.tilt = (k.tilt ?? 0) + ((fly ? clamp(k.vy / Math.max(6, k.v), -0.7, 0.35) * 0.7 : clamp((y1 - y0) / (2 * e), -0.8, 0.5)) - (k.tilt ?? 0)) * Math.min(1, dt * (fly ? 3 : 14));
    p.root.position.set(k.x, k.y, -k.s);
    const lean = k.v < 4 && this.end ? 0 : clamp(k.a * 0.55 + ((k.a - (k.was ?? k.a)) / Math.max(dt, 1e-3)) * 0.16, -0.62, 0.62);
    k.was = k.a;
    k.lean = (k.lean || 0) + (lean - (k.lean || 0)) * Math.min(1, dt * 8);
    const down = k.fall > 0;
    // Upright is somewhere between straight up and square to the snow.
    face(p.root, n, k.tilt, -c, 0, 1, -k.tilt * 0.35);
    if (down) { const t = 1.35 - k.fall; p.root.rotateY(Math.min(1, t / 0.9) * 6.28 * 0.5); p.root.rotateX(-Math.min(1, t / 0.95) * 6.28); p.root.position.y += Math.sin(Math.min(1, t / 0.95) * Math.PI) * 0.9 + 0.12; if (t < 0.9 && Math.random() < dt * 40) this.spray(k, 2, 2.4); }
    const l = k.lean * (180 / Math.PI);
    const stop = this.end?.ok && k === this.me && k.v < 1;
    p.to(down ? ROLL : stop ? WAVE : fly ? JUMP : k.tuck || (k === this.me && this.low && !this.end) ? TUCK : GLIDE, Math.min(1, dt * (down ? 14 : 8)), down ? null : { roll: -l * 0.95, side: l * 0.42, yaw: -l * 0.25, twist: l * 0.3, hipL: l * 0.3, hipR: -l * 0.3, kneeL: l * 0.5, kneeR: -l * 0.5, wideL: Math.max(0, -l) * 0.6, wideR: Math.max(0, l) * 0.6, y: fly ? 0 : Math.sin(k.s * 1.9) * 0.008 * Math.min(1, k.v / 15) });
    p.root.updateMatrixWorld(true);
    ['L', 'R'].forEach((s, i) => {
      p.at(`Bip01_${s}_Foot`, v3);
      const ski = p.skis[i];
      const flat = !fly && !down;
      ski.position.set(v3.x, flat ? 0.0 : v3.y - 0.1, v3.z - 0.1);
      ski.rotation.set(flat ? 0 : down ? (i ? 0.5 : -0.3) : 0.12, i ? -0.03 : 0.03, flat ? -k.lean * 0.7 : 0);
      p.at(`Bip01_${s}_Hand`, v3);
      const pole = p.poles[i];
      pole.position.copy(v3);
      const tucked = p.now[24] > 80; // elbows bent: the poles lie back under the arms
      w3.set((i ? 1 : -1) * (tucked ? 0.05 : 0.2), tucked ? 0.12 : 0.62, tucked ? -1 : -0.75).normalize();
      pole.quaternion.setFromUnitVectors(UP, w3);
    });
    // Ski lines
    if (k.on && !down && k.v > 2) { k.path = (k.path || 0) + k.v * dt; if (k.path > 0.7) { const l2 = k.path; k.path = 0; for (const x of [-0.13, 0.13]) { v3.set(k.x + c * x - n * 0.3, 0, -k.s + n * x + c * 0.5); v3.y = S.high(-v3.z, v3.x) + 0.02; qq.copy(p.root.quaternion); m4.compose(v3, qq, w3.set(0.09, 1, l2 * 1.15)); this.lines.setMatrixAt(this.lined % 420, m4); this.lined += 1; } this.lines.count = Math.min(420, this.lined); this.lines.instanceMatrix.needsUpdate = true; } }
    if (k.on && !down && Math.abs(k.a) > 0.22 && k.v > 7 && Math.random() < dt * 60 * Math.min(1, Math.abs(k.lean) * 2.4)) this.spray(k, 1, 1 + k.v * 0.06);
    if (k.tag) { k.tag.position.set(k.x, k.y + 2.5, -k.s); const d = this.stage.camera.position.distanceTo(k.tag.position); const z = clamp(d * 0.06, 0.5, 3); k.tag.scale.set(1.3 * z, 0.34 * z, 1); k.tag.visible = k !== this.eye && -this.stage.camera.position.z < k.s; }
  }

  look(dt) {
    const { camera, tall } = this.stage;
    const { S } = this;
    const k = this.eye;
    camera.up.set(0, 1, 0);
    if (!this.on) {
      // The mountain wakes up behind him; then the camera comes round.
      this.intro += dt;
      const t = smooth(1.5, 2.7, this.intro);
      const a = mix(0.35, Math.PI, t);
      const d = mix(4.6, tall ? 7 : 5.8, t);
      const cx = k.x + Math.sin(a) * d * (t < 1 ? 1 : 0);
      const cs = k.s + Math.cos(a) * d;
      camera.position.set(cx, Math.max(S.land(cs, cx) + 0.9, k.y + mix(0.9, 2.5, t)), -cs);
      camera.lookAt(mix(k.x, k.x, t), mix(k.y + 2.6, k.y + 0.4, t), -mix(k.s - 5, k.s + 7, t));
      camera.fov = this.stage.fov(mix(52, 58, t), 44);
      this.view = { x: k.x, h: camera.position.y - k.y, a: 0 };
      this.stage.focus(k.x, k.y, -k.s);
      return;
    }
    if (this.end && this.over > 0.2) {
      // Round to the front for the end
      const t = smooth(0.2, 1.6, this.over);
      const a = Math.PI + t * 2.5;
      const d = 6.2;
      const cx = k.x + Math.sin(a) * d;
      const cs = k.s + Math.cos(a) * d;
      const y = Math.max(S.land(cs, cx) + 0.8, k.y + mix(2.3, 1.3, t));
      camera.position.lerp(v3.set(cx, y, -cs), Math.min(1, dt * 6));
      camera.lookAt(k.x, k.y + 1.1, -k.s);
      this.stage.focus(k.x, k.y, -k.s);
      return;
    }
    const v = (this.view ??= { x: k.x, h: 2.5, a: 0 });
    v.x += (k.x - v.x) * Math.min(1, dt * 7);
    v.a += (k.a * 0.4 - v.a) * Math.min(1, dt * 3.4);
    const d = (tall ? 7.4 : 5.9) + k.v * 0.03;
    const cx = v.x - Math.sin(v.a) * d;
    const cs = k.s - Math.cos(v.a) * d;
    const want = Math.max(S.high(cs, cx) + 1.25, k.y + (tall ? 3 : 2.35)) - k.y;
    v.h += (want - v.h) * Math.min(1, dt * 7);
    this.shake = Math.max(0, (this.shake || 0) - dt * 2.2);
    const near = smooth(60, 5, k.s - (k.tail ?? -110));
    const j = this.shake * 0.22 + (k.v / 36) ** 2 * 0.012 + near * 0.05;
    camera.position.set(cx + (Math.random() - 0.5) * j, k.y + v.h + (Math.random() - 0.5) * j, -cs);
    camera.lookAt(k.x + Math.sin(v.a) * 9, k.y + (S.land(k.s + 9, k.x) - S.land(k.s, k.x)) * 0.75 + 0.95, -k.s - 9);
    camera.rotateZ(-k.lean * 0.12);
    camera.fov = this.stage.fov(55 + smooth(12, 36, k.v) * 15, 46);
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = this.stage.level > 1 ? smooth(18, 38, k.v) * 0.42 : 0;
    this.stage.focus(k.x, k.y - 2, -k.s - 12);
  }

  idle(dt) {
    const { camera, tall } = this.stage;
    const { me, S } = this;
    const p = this.amir;
    me.a = 0.5; me.v = 0; me.on = true; me.fall = 0; me.lean = 0;
    p.root.position.set(0, me.y, -me.s);
    face(p.root, Math.sin(-0.35), 0, Math.cos(-0.35) * 1, 0, 1, 0);
    p.to(STAND, 1, { nod: Math.sin(this.menu * 0.9) * 2, twist: Math.sin(this.menu * 0.5) * 3 });
    p.root.updateMatrixWorld(true);
    ['L', 'R'].forEach((s, i) => { p.at(`Bip01_${s}_Foot`, v3); p.skis[i].position.set(v3.x, 0, v3.z - 0.1); p.skis[i].rotation.set(0, i ? -0.05 : 0.05, 0); p.at(`Bip01_${s}_Hand`, v3); p.poles[i].position.copy(v3); p.poles[i].quaternion.setFromUnitVectors(UP, w3.set((i ? 1 : -1) * 0.18, 1, 0.02).normalize()); });
    const a = Math.sin(this.menu * 0.14) * 0.16 + 0.12;
    const d = tall ? 5.4 : 4.5;
    const cs = me.s - Math.cos(a) * d;
    const cx = Math.sin(a) * d;
    camera.up.set(0, 1, 0);
    camera.position.set(cx, Math.max(S.land(cs, cx) + 0.7, me.y + 1.55), -cs);
    camera.lookAt(0, me.y + (tall ? 1.1 : 1.0), -me.s);
    camera.fov = this.stage.fov(44, 30);
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0;
    this.stage.focus(0, me.y, -me.s);
    void dt;
  }

  hud(gap) {
    const { me, shell, S, set } = this;
    const near = gap < 45;
    shell.hud({ score: Math.round(me.v * 3.6), sub: 'קמ״ש', goal: this.end ? '' : `${near ? '<b>' : ''}מפולת ${Math.round(gap)} מ׳${near ? '</b>' : ''} · ${me.got}/${S.gates.length} שערים`, bar: me.s / S.long, others: this.skiers.filter((k) => k.far).map((k) => [k.n, k.s / S.long]) });
    if (near && !this.end && this.stage.clock - this.said > 1.4) { this.said = this.stage.clock; shell.buzz(25); }
    if (!set.solo) shell.board([...this.skiers].sort((a, b) => (b.end ? 1e4 - b.end : b.s) - (a.end ? 1e4 - a.end : a.s)).map((k) => [k.n, k.end ? clock(k.end) : k.lost ? 'במפולת' : `${Math.max(0, Math.floor((k.s / S.long) * 100))}%`]));
  }

  /* ---- friends ---- */
  at() { const m = this.me; return [m.s, m.x, m.a, m.v, m.y, (m.fall > 0 ? 1 : 0) + (m.on ? 2 : 0) + (this.low ? 4 : 0) + (m.over === 'snow' ? 8 : 0), m.over === 'home' ? m.t : 0, m.tail]; }

  moves(i, a) {
    const k = this.skiers.find((q) => q.n === i);
    if (!k?.far || a.length < 8) return;
    k.to = { s: a[0] + Math.cos(a[2]) * a[3] * 0.06, x: a[1], y: a[4], a: a[2] };
    if (Math.abs(k.to.s - k.s) > 30) { k.s = k.to.s; k.x = k.to.x; k.y = k.to.y; }
    k.v = clamp(a[3], 0, 60);
    const f = a[5];
    if (f & 1 && !(k.fall > 0)) k.fall = 1.35; else if (!(f & 1)) k.fall = 0;
    k.on = !!(f & 2); k.tuck = !!(f & 4); k.lost = !!(f & 8);
    if (a[6]) k.end = a[6];
    k.tail = a[7];
  }

  drift(k, dt) {
    k.t += dt;
    if (k.fall > 0) k.fall = Math.max(0.01, k.fall - dt);
    if (!k.to) return;
    const f = Math.min(1, dt * 9);
    k.to.s += Math.cos(k.to.a) * k.v * dt; k.to.x += Math.sin(k.to.a) * k.v * dt;
    k.s += Math.cos(k.a) * k.v * dt + (k.to.s - k.s) * f * 0.5; k.x += (k.to.x - k.x) * f; k.a += (k.to.a - k.a) * f;
    const y = this.S.high(k.s, k.x);
    k.vy = k.on ? 0 : -2;
    k.y = k.on ? y : Math.max(y, k.y + (k.to.y - k.y) * f);
  }

  watch(i) { const k = this.skiers.find((q) => q.n === i); if (k && this.eye !== k) { this.eye = k; this.view = null; this.end && (this.over = 0); this.on = true; } }

  hush() { this.wind.quiet(); this.thunder.quiet(); if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0; }

  pose() { const c = this.stage.camera; const was = [c.position.clone(), c.quaternion.clone(), c.fov]; const o = [this.me, this.menu]; this.me = new Skier(this.S); this.me.s = 52; this.me.y = this.S.high(52, 0); this.menu = 1; this.roll(0.01, -40); this.idle(0.016); [this.me, this.menu] = o; return () => { c.position.copy(was[0]); c.quaternion.copy(was[1]); c.fov = was[2]; }; }

  bot(skill = 0.9) { this.robot = [0, false]; return () => { if (this.me && !this.me.done) { const [a, t] = this.me.mind(skill); this.robot = [clamp(a + (Math.random() - 0.5) * (1 - skill) * 1.6, -1, 1), skill > 0.4 && t]; } }; }
}
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// A fir under snow
function pine() {
  const k = new Kit();
  const r = rng(12);
  k.cyl('leaf', 0, 0.7, 0, 0.17, 1.6, { top: 0.12, c: '#5a4634', n: 8 });
  const c = new THREE.Color();
  const p = [];
  const col = [];
  const nn = [];
  const idx = [];
  const tier = (y, rad, h, white) => {
    const n = 13;
    const base = p.length / 3;
    const turn = r() * 6;
    p.push(0, y + h, 0); nn.push(0, 1, 0); c.set(white ? '#ffffff' : '#2d4a37'); col.push(c.r, c.g, c.b);
    for (let i = 0; i <= n; i += 1) { const a = (i / n) * Math.PI * 2 + turn; const q = rad * (i % 2 ? 0.76 : 1) * (0.92 + ((i * 7) % 5) * 0.035); const dy = (i % 2 ? 0.1 : -0.12) * rad; p.push(Math.sin(a) * q, y + dy, Math.cos(a) * q); nn.push(Math.sin(a) * 0.7, 0.7, Math.cos(a) * 0.7); c.set(white ? '#e8f1fb' : '#14271d'); col.push(c.r, c.g, c.b); if (i < n) idx.push(base, base + 1 + i, base + 2 + i); }
    // Dark underneath
    if (!white) { const m = p.length / 3; p.push(0, y + h * 0.3, 0); nn.push(0, -1, 0); col.push(0.01, 0.02, 0.015); for (let i = 0; i < n; i += 1) idx.push(m, base + 2 + i, base + 1 + i); }
  };
  for (let i = 0; i < 7; i += 1) { const f = i / 6; const y = 1 + f * 4.1; const rad = 1.55 * (1 - f * 0.82); tier(y, rad, 1.35 - f * 0.35, false); tier(y + 0.1, rad * 0.83, 1.36 - f * 0.34, true); }
  const g = new THREE.BufferGeometry();
  const t = k.geometry('leaf');
  const add = (name, list) => [...t.attributes[name].array, ...list];
  const off = t.attributes.position.count;
  g.setAttribute('position', new THREE.Float32BufferAttribute(add('position', p), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(add('normal', nn), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(add('color', col), 3));
  g.setIndex([...t.index.array, ...idx.map((v) => v + off)]);
  const m = breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  // A tree right in front of the camera gives way.
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float d = length(vAir); if (d < 9. && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) > (d - 5.) / 4.) discard; }'); };
  m.customProgramCacheKey = () => 'pine';
  g.userData.mat = m;
  return g;
}

function boulder() {
  const g = new THREE.IcosahedronGeometry(0.75, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const f = 1 + 0.2 * Math.sin(x * 4 + 1) * Math.cos(z * 3.4) + 0.13 * Math.sin(y * 7 + z * 5); p.setXYZ(i, x * f * 1.15, Math.max(-0.2, y * f * 0.95), z * f); }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) { const s = smooth(0.45, 0.72, n.getY(i)); c.set([mix(0.42, 1.9, s), mix(0.41, 1.95, s), mix(0.42, 2.05, s)], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const src = mat('rock');
  g.userData.mat = breathe(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, vertexColors: true, roughness: 0.95 }));
  return g;
}

// One billow of snow: bright above, blue in its folds.
let billow;
function cloud() {
  if (billow) return billow;
  const n = 128;
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const g = c.getContext('2d');
  const r = rng(21);
  for (let i = 0; i < 90; i += 1) {
    const a = r() * 6.28;
    const d = r() ** 0.6 * 38;
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d * 0.9;
    const s = 9 + r() * 17 * (1 - d / 60);
    const f = g.createRadialGradient(x - s * 0.25, y - s * 0.35, 0, x, y, s);
    const l = Math.round(205 + 50 * (1 - y / 128) + r() * 12);
    f.addColorStop(0, `rgba(${Math.min(255, l + 10)},${Math.min(255, l + 14)},255,.55)`); f.addColorStop(0.6, `rgba(${l - 28},${l - 18},${Math.min(255, l + 2)},.26)`); f.addColorStop(1, `rgba(${l - 40},${l - 26},${l},0)`);
    g.fillStyle = f; g.fillRect(0, 0, n, n);
  }
  billow = new THREE.CanvasTexture(c);
  billow.colorSpace = THREE.SRGBColorSpace;
  return billow;
}
export { crown, air, one };
