// Cars at night: closed circuits through the city, drifting for nitro, five rivals or three friends.
import { COLOURS, Kit, Sparks, THREE, air, clamp, from, mat, mix, plane, rng, smooth, tag } from '../stage.js';
import { HALF, Road, WALL, board, build, sea } from '../road.js';
import { Car, carShape } from '../cars.js';
import { Hum } from '../noise.js';

const DUSK = { top: '#27407e', low: '#f0a578', soil: '#3a3340', sun: '#ffb27a', power: 3.6, dir: from(28, 20), env: 2.5, cloud: 0.7, haze: 0.0032, hazeC: '#a97f7c', glow: 0.4, lit: 1.6, disc: 1.2, dusk: 1 };
const COAST = { top: '#3f78b8', low: '#ffb06a', soil: '#4a4038', sun: '#ffb469', power: 5.2, dir: from(-62, 14), env: 1.2, cloud: 0.75, haze: 0.0026, hazeC: '#e6b48c', glow: 0.35, lit: 0.8, disc: 1.5 };
const NIGHT = { top: '#0a1130', low: '#4a3a56', soil: '#0c0d14', sun: '#a9bcff', power: 1.7, dir: from(-34, 48), env: 1.7, cloud: 0.5, haze: 0.0036, hazeC: '#2a2338', glow: 0.05, lit: 2.7, disc: 0, dusk: 1 };
const RAIN = { ...NIGHT, top: '#0d1424', low: '#3b4152', env: 1.3, cloud: 1, haze: 0.0058, hazeC: '#2b3140', lit: 3 };
const DEEP = { ...NIGHT, top: '#050716', low: '#1d1a36', power: 1.1, env: 1.15, haze: 0.0042, hazeC: '#12111f', lit: 2.4 };
// ai: how fast the rivals dare to go, and how hard they hold the road
const STAGES = [
  { map: 'ring', laps: 3, light: DUSK, lamp: '#ffc27a', ai: [50, 23] },
  { map: 'coast', laps: 3, light: COAST, sea: true, ai: [51, 25], high: 0.3 },
  { map: 'towers', laps: 3, light: NIGHT, lamp: '#cfe0ff', ai: [51, 23.5], high: 0.75 },
  { map: 'ring', back: true, laps: 4, light: RAIN, wet: true, lamp: '#ffc27a', ai: [51, 21] },
  { map: 'towers', back: true, laps: 3, light: DEEP, lamp: '#ff9a5a', ai: [52, 24.5], high: 0.7 },
  { map: 'final', laps: 4, light: NIGHT, lamp: '#cfe0ff', ai: [53, 25.5], high: 0.6 },
];
const TOP = 58;
const NAMES = ['נועה', 'עידן', 'שיר', 'רון', 'מאיה'];
const PAINT = ['#d8202a', '#e8eaec', '#1d5fd0', '#1b1d20', '#f07a1a'];
const PLACE = [2000, 1400, 1000, 700, 450, 250];
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const p = {};
const q = {};
const v3 = new THREE.Vector3();

export default class Drive {
  constructor(stage, shell) {
    Object.assign(this, { stage, shell, way: true, sides: true, cap: 45, cars: [], built: -1 });
    this.pads = [{ id: 'left', label: 'שמאלה', side: 'l', arrow: -1 }, { id: 'right', label: 'ימינה', side: 'r', arrow: 1 }, { id: 'drift', label: 'דריפט', side: 'r', y: 100 }, { id: 'nitro', label: 'ניטרו', side: 'l', y: 100, gauge: true }];
    this.engine = new Hum(shell.sound, 'engine');
    this.wind = new Hum(shell.sound, 'wind');
  }

  async load() {
    const { stage } = this;
    stage.outdoors('drive', STAGES[0].light);
    stage.shadows(34, 170);
    const [near, far] = await Promise.all([stage.level ? stage.model('car') : stage.model('car-far'), stage.model('car-far'), stage.load(['asphalt', 'wet', 'concrete', 'dirt', 'sand', 'shikun', 'stone', 'tower', 'paint', 'metal', 'leaf', 'palm', 'bark'])]);
    this.near = carShape(near);
    this.farther = carShape(far);
    this.sparks = new Sparks(stage.scene, 90, { glow: true });
    this.smoke = new Sparks(stage.scene, 120, { soft: stage.camera });
    // Black marks the tyres leave behind
    this.skid = new THREE.InstancedMesh(plane.clone().rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#08080a', transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 260);
    this.skid.frustumCulled = false;
    this.skid.count = 0;
    stage.scene.add(this.skid);
    this.skids = 0;
    if (stage.level) { this.beam = new THREE.SpotLight('#e8f0ff', 0, 95, 0.44, 0.7, 1.1); this.beam.castShadow = false; stage.scene.add(this.beam, this.beam.target); }
    if (stage.level === 2 || stage.level === 1) this.rain();
    mat('wet').opacity = 0.66;
    this.board(0);
  }

  rain() {
    const n = [0, 420, 900][this.stage.level];
    const g = new THREE.BufferGeometry();
    const a = new Float32Array(n * 6);
    const r = rng(4);
    for (let i = 0; i < n; i += 1) { const x = (r() - 0.5) * 34; const y = r() * 16; const z = (r() - 0.5) * 34; a.set([x, y, z, x, y + 0.55, z], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.drops = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b9c8dc', transparent: true, opacity: 0.32, depthWrite: false }));
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.stage.scene.add(this.drops);
  }

  // The circuit of a stage; it is made once and kept until another is needed.
  board(n) {
    if (this.built === n) return;
    this.built = n;
    const { stage } = this;
    const o = STAGES[n];
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => { m.geometry?.dispose(); if (m.material?.map?.isCanvasTexture && m.material.type === 'MeshBasicMaterial' && !m.material.name) { m.material.map.dispose(); m.material.dispose(); } }); }
    this.road = new Road(o.map, { back: o.back, flat: o.wet });
    this.world = new THREE.Group();
    for (const [k, far] of build(this.road, { ...o, rich: stage.level, seed: 11 + n, soil: o.sea ? '#c9b695' : undefined })) {
      const g = stage.add(k, this.world);
      board(k, g);
      if (far?.parts.size) for (const m of far.meshes({ cast: false })) { if (m.material.name === 'jelly') m.material = pool(); m.renderOrder = 2; g.add(m); }
      // A street after rain shows the city upside down.
      if (o.wet && stage.level && far) { const up = new THREE.Group(); for (const m of g.children) if (!['wet', 'mark', 'shade'].includes(m.material.name) && m.material !== pool()) { const c = new THREE.Mesh(m.geometry, m.material); c.scale.copy(m.scale); c.position.copy(m.position); c.rotation.copy(m.rotation); c.castShadow = false; up.add(c); } up.scale.y = -1; up.position.y = -0.06; this.world.add(up); }
    }
    if (o.sea) this.world.add(sea(this.road));
    stage.scene.add(this.world);
    stage.outdoors(`drive${n}`, o.light);
    this.wet = o.wet;
    this.grip = o.wet ? 23 : 30;
    this.map();
  }

  // The little map in the corner.
  map() {
    const { x, z } = this.road;
    const [a, b, c, d] = [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)];
    this.view = { x: a, z: c, k: 100 / Math.max(b - a, d - c) };
    const at = (i) => `${((x[i] - a) * this.view.k + 6).toFixed(1)},${((z[i] - c) * this.view.k + 6).toFixed(1)}`;
    this.path = Array.from({ length: Math.ceil(x.length / 6) }, (_, i) => at(i * 6)).join(' ');
    this.span = [(b - a) * this.view.k + 12, (d - c) * this.view.k + 12];
  }

  show(n) {
    this.board(n);
    this.clear();
    this.me = this.car(0, { s: 30, x: -1.6, colour: '#ffc926', near: true });
    this.car(1, { s: 39, x: 2.4, colour: PAINT[0] });
    this.car(2, { s: 20, x: 2.6, colour: PAINT[2] });
    this.menu = true;
    this.t = 0;
    for (const c of this.cars) this.put(c, 0.016);
  }

  clear() { for (const c of this.cars) { this.stage.scene.remove(c.body.root); c.tag?.removeFromParent(); } this.cars = []; this.sparks.clear(); this.smoke.clear(); this.skid.count = 0; this.skids = 0; }

  car(i, o) {
    const c = { i, s: 0, x: 0, psi: 0, phi: 0, v: 0, yaw: 0, nitro: 0.35, burn: 0, lap: 1, steer: 0, drift: false, done: 0, ...o };
    c.body = new Car(o.near ? this.near : this.farther, o.colour);
    this.stage.scene.add(c.body.root);
    this.cars.push(c);
    return c;
  }

  begin(set) {
    const o = STAGES[set.level];
    this.set = set;
    this.o = o;
    this.board(set.level);
    this.clear();
    this.menu = false;
    this.t = 0;
    this.end = null;
    this.laps = o.laps;
    this.goal = this.road.L * o.laps;
    this.slide = 0;
    this.over = 0;
    const grid = (n) => ({ s: -7 - n * 7.5, x: n % 2 ? 2.7 : -2.7 });
    const many = set.solo ? 6 : set.players.length;
    const mine = set.solo ? 5 : set.me;
    if (set.solo) for (let n = 0; n < 5; n += 1) { const r = rng(set.seed + n); this.car(n + 1, { ...grid(n), colour: PAINT[n], name: NAMES[n], ai: { top: o.ai[0] * (0.955 + (4 - n) * 0.017 + r() * 0.012), grip: o.ai[1] * (0.94 + r() * 0.1), lane: 0, r, wait: 0 } }); }
    else for (const u of set.players) if (!u.me) this.car(u.i, { ...grid(u.i), colour: COLOURS[u.i], name: u.name, far: true, tag: tag(this.stage.scene, u.name, COLOURS[u.i]) });
    this.me = this.car(set.solo ? 0 : set.me, { ...grid(mine), colour: set.solo ? '#ffc926' : COLOURS[set.me], near: true });
    this.many = many;
    this.eye = this.me;
    this.cam = null;
    if (!this.stage.tall || this.stage.H > 600) this.shell.hud({});
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', `0 0 ${this.span[0]} ${this.span[1]}`);
    el.setAttribute('class', 'map');
    el.innerHTML = `<polyline points="${this.path}"/>${this.cars.map((c) => `<circle data-i="${c.i}" r="${c === this.me ? 5 : 4}" fill="${c.colour}"/>`).join('')}`;
    document.querySelector('#extra').replaceChildren(el);
    this.dots = new Map([...el.querySelectorAll('circle')].map((d) => [Number(d.dataset.i), d]));
    this.hud();
  }

  go() { this.t = 0; this.me.v = 4; }

  key(code) { if (/Shift|KeyN/.test(code)) this.fire(); }

  press(id) { if (id === 'nitro') this.fire(); }

  fire() { const { me } = this; if (this.end || me.nitro < 0.3 || me.burn > 0) return; me.burn = me.nitro * 3.2; me.full = me.burn; this.shell.sound.play('jet'); }

  /* ---- a car that somebody drives ---- */
  drive(c, dt, steer, drift, brake, gas = true) {
    const { road } = this;
    // Pushed from the front or standing on a hill it may roll back a little, but never below nothing.
    c.v = Math.max(0, c.v);
    road.at(c.s, p);
    c.steer += (steer - c.steer) * Math.min(1, dt * 9);
    const burn = c.burn > 0;
    if (burn) { c.burn -= dt; c.nitro = Math.max(0, (c.burn / c.full) * c.nitro); if (c.burn <= 0) c.nitro = 0; }
    const top = TOP + (burn ? 17 : 0) + (c.draft || 0) * 5;
    const slip = c.psi - c.phi;
    if (gas && !brake) c.v += (c.v < top ? 15.5 * (1 - (c.v / top) ** 2.2) + (burn ? 13 : 0) : -9) * dt;
    if (brake) c.v = Math.max(0, c.v - 34 * dt);
    c.v -= Math.abs(slip) * c.v * 0.1 * dt + (drift ? 2.4 * dt : 0);
    // How fast it can turn at this speed
    const most = Math.min(2, this.grip / Math.max(9, c.v)) * (drift ? 1.55 : 1);
    // Hands off the wheel, the car half follows the road by itself.
    const lazy = Math.abs(c.steer) < 0.08 ? p.k * c.v * 0.62 - c.phi * 1.3 : 0;
    c.yaw += (c.steer * most + lazy - c.yaw) * Math.min(1, dt * 9);
    const fwd = (c.v * Math.cos(c.phi)) / Math.max(0.3, 1 - p.k * c.x);
    c.psi += (c.yaw - p.k * fwd) * dt;
    c.phi += ((c.psi - c.phi) * (drift ? 2.5 : 9) - p.k * fwd) * dt + 0;
    c.psi = clamp(c.psi, -1.15, 1.15);
    c.phi = clamp(c.phi, -0.9, 0.9);
    c.s += fwd * dt;
    c.x += c.v * Math.sin(c.phi) * dt;
    c.up = p.up;
    c.v -= p.up * 9.8 * dt * 0.7;
    c.drift = drift && Math.abs(slip) > 0.13 && c.v > 14;
    const wall = WALL - 1.12;
    if (Math.abs(c.x) > wall) {
      const e = Math.sign(c.x);
      c.x = wall * e;
      const hit = c.v * Math.sin(c.phi) * e;
      if (hit > 0) { c.v -= Math.min(c.v * 0.45, hit * 0.85); c.phi *= -0.22; c.psi = c.psi * e > 0 ? c.psi * 0.25 : c.psi; if (hit > 2) this.scrape(c, e, hit); }
    }
  }

  scrape(c, e, hit) {
    road3(this, c, e * 1.05, 0.5, v3);
    this.sparks.burst(v3, Math.min(16, 4 + hit), ['#ffd98a', '#ff9a3a', '#ffffff'], { v: 7, up: 2, life: 0.45, size: 0.09 });
    if (c !== this.me) return;
    if (this.t - (this.bang || -9) > 0.4) { this.shell.sound.play(hit > 7 ? 'smash' : 'land'); if (hit > 5) this.shell.buzz(30); }
    this.bang = this.t;
    this.shake = Math.min(1, hit / 14);
  }

  /* ---- a rival with a will of its own ---- */
  mind(c, dt) {
    const { road, me } = this;
    const a = c.ai;
    const lead = clamp((me.s - c.s) / 260, -1, 1);
    const top = a.top * (1 + lead * 0.075);
    let safe = 99;
    for (let d = 0; d < 80; d += 8) { road.at(c.s + d, q); const k = Math.max(0.0018, Math.abs(q.k)); safe = Math.min(safe, Math.sqrt((a.grip * 1.25) / k + 2 * 17 * d)); }
    const want = Math.min(top, safe);
    c.v += clamp((want - c.v) * 3, -26, 15 * (1 - (c.v / (top + 7)) ** 2) + 1) * dt;
    const bend = road.sharp(c.s + c.v * 0.55, 34);
    a.wait -= dt;
    if (a.wait < 0) { a.wait = 1.2 + a.r() * 2.4; a.lane = (a.r() - 0.5) * 5; }
    let to = clamp(bend * 300, -4.8, 4.8) + a.lane * (1 - Math.min(1, Math.abs(bend) * 60));
    for (const o of this.cars) if (o !== c) { const d = o.s - c.s; if (d > 1 && d < 16 && Math.abs(o.x - to) < 2.4 && o.v < c.v + 3) to = o.x + (o.x > 0 ? -3.1 : 3.1); }
    to = clamp(to, -WALL + 1.6, WALL - 1.6);
    const side = clamp((to - c.x) * 1.7, -6.5, 6.5);
    c.side = (c.side || 0) + (side - (c.side || 0)) * Math.min(1, dt * 3.4);
    c.x += c.side * dt;
    road.at(c.s, q);
    c.phi = Math.atan2(c.side, Math.max(8, c.v));
    c.psi += (c.phi + clamp(q.k * c.v * 0.22, -0.3, 0.3) - c.psi) * Math.min(1, dt * 6);
    c.steer = clamp(q.k * 26 + c.side * 0.05, -1, 1);
    c.drift = Math.abs(q.k) > 0.016 && c.v > 24;
    c.s += (c.v / Math.max(0.3, 1 - q.k * c.x)) * dt;
  }

  touch(a, b) {
    const ds = b.s - a.s;
    const dx = b.x - a.x;
    if (Math.abs(ds) > 4.5 || Math.abs(dx) > 2.12) return;
    const mine = a === this.me || b === this.me;
    const soft = b.far || a.far;
    if (Math.abs(dx) / 2.12 > Math.abs(ds) / 4.5) {
      const push = (2.12 - Math.abs(dx)) * (dx >= 0 ? 1 : -1);
      if (!a.far) a.x -= push * (soft ? 1 : 0.5);
      if (!b.far) b.x += push * (soft ? 1 : 0.5);
      if (!a.far && !a.ai) { a.phi -= Math.sign(push) * 0.05; }
      if (b.ai) b.side = Math.sign(push) * 2.4;
    } else {
      const [back, front] = ds > 0 ? [a, b] : [b, a];
      const gap = 4.5 - Math.abs(ds);
      const dv = back.v - front.v;
      if (!back.far) { back.s -= gap * (soft ? 1 : 0.5); if (dv > 0) back.v = Math.max(0, back.v - dv * 0.6 - 0.4); }
      if (!front.far) { front.s += gap * (soft ? 1 : 0.5); if (dv > 0) front.v += dv * 0.42; }
    }
    if (mine && this.t - (this.bang || -9) > 0.35) { this.bang = this.t; this.shell.sound.play('smash'); this.shell.buzz(20); this.shake = 0.35; road3(this, this.me, Math.sign((a === this.me ? dx : -dx) || 1) * 1.1, 0.6, v3); this.sparks.burst(v3, 7, ['#ffd98a', '#ff9a3a'], { v: 6, up: 2, life: 0.4, size: 0.08 }); }
  }

  /* ---- each moment ---- */
  tick(dt, live) {
    const { me, stage, shell } = this;
    if (!me) return;
    stage.sky.step(dt, 0);
    if (this.menu) { this.t += dt; this.idle(); for (const c of this.cars) this.put(c, dt); return; }
    if (live) {
      this.t += dt;
      const n = Math.ceil(dt / 0.012);
      const h = dt / n;
      const steer = this.robot ? this.robot.steer : shell.steer();
      const drift = this.robot ? this.robot.drift : shell.held.has('drift') || shell.keys.has('Space');
      const brake = this.robot ? this.robot.brake : shell.keys.has('ArrowDown') || shell.keys.has('KeyS');
      for (let i = 0; i < n; i += 1) {
        if (this.end) { this.drive(me, h, clamp(-me.x * 0.15 - me.phi * 2 + road1(this, me) * 26, -1, 1), false, me.v > 30, me.v < 26); } else this.drive(me, h, steer, drift, brake);
        for (const c of this.cars) { if (c.ai) this.mind(c, h); else if (c.far) { c.s += c.v * h; c.x += (c.dx || 0) * h; } }
        for (let a = 0; a < this.cars.length; a += 1) for (let b = a + 1; b < this.cars.length; b += 1) this.touch(this.cars[a], this.cars[b]);
      }
      // Air behind another car pulls; so does nerve.
      let draft = 0;
      for (const c of this.cars) if (c !== me) { const d = c.s - me.s; if (d > 4 && d < 24 && Math.abs(c.x - me.x) < 1.7) draft = Math.max(draft, 1 - d / 24); }
      me.draft = mix(me.draft || 0, draft, Math.min(1, dt * 3));
      if (me.burn <= 0) me.nitro = Math.min(1, me.nitro + (me.drift ? 0.17 * dt : 0) + me.draft * 0.13 * dt + 0.012 * dt);
      if (me.drift) { this.slide += me.v * Math.abs(me.psi - me.phi) * dt; this.held = (this.held || 0) + dt; if (this.held > 1.1 && !this.said) { this.said = true; shell.pop('דריפט!'); } } else { this.held = 0; this.said = false; }
      for (const c of this.cars) { const lap = Math.floor(c.s / this.road.L) + 1; if (c === me && lap > c.lap && lap <= this.laps) { shell.toast(lap === this.laps ? 'הקפה אחרונה!' : `הקפה ${lap}`); shell.sound.play('skill'); } c.lap = Math.max(1, lap); if (c.s >= this.goal && !c.done) { c.done = c === me ? shell.time(this.t) : this.t; if (c === me) this.home(); } }
      if (this.end) { this.over += dt; if (this.over > 2.2 && !this.told) { this.told = true; shell.finish(this.end); } }
    } else if (!this.set) return;
    for (const c of this.cars) this.put(c, dt, live);
    this.view3(dt);
    this.sparks.step(dt);
    this.smoke.step(dt);
    this.hud();
    const rev = (me.v % 14) / 14;
    const on = shell.mode === 'run';
    if (on) this.engine.set(46 + rev * 52 + me.v * 0.62 + (me.burn > 0 ? 16 : 0), 0.085); else this.engine.quiet();
    if (on) this.wind.set(300 + me.v * 22, 0.02 + (me.v / 60) ** 2 * 0.12 + (me.drift ? 0.2 : 0)); else this.wind.quiet();
  }

  get order() { return [...this.cars].sort((a, b) => (a.done && b.done ? a.done - b.done : b.done ? 1 : a.done ? -1 : b.s - a.s)); }

  home() {
    const place = this.order.indexOf(this.me) + 1;
    const t = this.me.done;
    const slide = Math.min(500, Math.round(this.slide * 0.55));
    const par = (this.goal / this.o.ai[0]) * 1.12;
    const quick = Math.round(clamp((par - t) / par, 0, 0.14) * 5000);
    const points = PLACE[place - 1] + slide + quick;
    this.end = { ok: place <= 3, stars: Math.max(1, 4 - place), points, title: place === 1 ? 'מקום ראשון!' : place <= 3 ? `מקום ${place}` : 'לא הגעתם לפודיום', note: place === 1 ? 'כולם רואים רק את האורות האחוריים שלכם.' : place <= 3 ? 'עברתם שלב. מקום ראשון שווה שלושה כוכבים.' : 'צריך לסיים בין שלושת הראשונים.', lines: [['מקום', `${place} מתוך ${this.many}`], ['זמן', clock(t)], ['דריפטים', slide]], v: -t, text: clock(t) };
    this.told = false;
    this.over = 0;
    this.shell.toast(place === 1 ? 'ראשונים!' : `סיום! מקום ${place}`, 'ch', 2400);
    this.shell.sound.play('chapter');
  }

  put(c, dt, live) {
    const { body } = c;
    this.road.place(c.s, c.x, p);
    const h = p.h + c.psi;
    body.root.position.set(p.x, p.y + 0.075, p.z);
    body.root.rotation.set(0, Math.PI - h, 0, 'YXZ');
    body.root.rotation.x = -Math.atan(p.up) * Math.cos(c.psi);
    const slip = c.psi - c.phi;
    const acc = (c.v - (c.was ?? c.v)) / Math.max(dt, 0.001);
    c.was = c.v;
    body.pose(dt, { v: c.v, steer: c.steer - slip * 1.6, lean: clamp((c.yaw || p.k * c.v) * c.v * 0.03, -1.6, 1.6), push: clamp(acc / 14, -1.6, 1.2), brake: acc < -9 && c.v > 3, nitro: c.burn > 0 ? 1 : 0 });
    if (live && c.drift && this.stage.level && Math.random() < dt * 34) { for (const x of [-0.95, 0.95]) { road3(this, c, x, 0.15, v3, -1.5); this.smoke.burst(v3, 1, this.wet ? ['#8f9bb0'] : ['#b9b6b2', '#d2d0cc'], { v: 1.4, up: 0.7, g: -0.6, life: 0.8, size: 0.45, grow: 3.6 }); } }
    if (live && c === this.me && c.drift && !this.wet) { const m = this.skid; for (const x of [-0.95, 0.95]) { road3(this, c, x, 0.1, v3, -1.4); m4.makeRotationY(-h).setPosition(v3.x, p.y + 0.09, v3.z).scale(sc.set(0.24, 1, Math.max(0.5, c.v * dt * 1.3))); m.setMatrixAt(this.skids % 260, m4); this.skids += 1; } m.count = Math.min(260, this.skids); m.instanceMatrix.needsUpdate = true; }
    if (c.tag) { c.tag.position.set(p.x, p.y + 2.3, p.z); c.tag.visible = c !== this.eye; }
  }

  // Behind the car, a little late in the bends.
  view3(dt) {
    const c = this.eye;
    const { camera } = this.stage;
    this.road.place(c.s, c.x, p);
    const want = p.h + c.phi * 0.55 + c.psi * 0.2;
    this.cam ??= { h: want, y: p.y, d: 6.6, x: p.x, z: p.z };
    const cam = this.cam;
    let d = want - cam.h;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    cam.h += d * Math.min(1, dt * 6.5);
    cam.y += (p.y - cam.y) * Math.min(1, dt * 7);
    cam.d += (6.1 + ((cam.v ?? c.v) / 60) * 0.9 + (c.burn > 0 ? 1 : 0) - cam.d) * Math.min(1, dt * 3);
    const fx = Math.sin(cam.h);
    const fz = -Math.cos(cam.h);
    this.shake = Math.max(0, (this.shake || 0) - dt * 2.4);
    const j = this.shake * 0.16 + (c.v / 60) ** 2 * 0.008 + (c.burn > 0 ? 0.014 : 0);
    const tall = this.stage.tall ? 1.35 : 1;
    camera.position.set(p.x - fx * cam.d * tall + (Math.random() - 0.5) * j, cam.y + 2.25 * tall + (Math.random() - 0.5) * j, p.z - fz * cam.d * tall);
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x + fx * 9, cam.y + 0.85, p.z + fz * 9);
    camera.rotateZ(clamp(-(c.yaw || 0) * 0.035, -0.06, 0.06));
    // The angle opens with the speed, but never jumps with a bump.
    cam.v = (cam.v ?? c.v) + (c.v - (cam.v ?? c.v)) * Math.min(1, dt * 3.2);
    camera.fov = this.stage.fov(56 + smooth(20, 75, cam.v) * 17, 44);
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = this.stage.level > 1 ? smooth(30, 75, c.v) * 0.42 + (c.burn > 0 ? 0.35 : 0) : 0;
    this.stage.focus(p.x + fx * 16, p.y, p.z + fz * 16);
    this.lights(p.x, p.y, p.z, p.h + c.psi);
    if (this.drops) { this.drops.visible = !!this.wet; if (this.wet) { this.drops.position.set(camera.position.x + fx * 8, cam.y - ((this.t * 26) % 8) + 1, camera.position.z + fz * 8); } }
    air.uTime.value += 0;
  }

  lights(x, y, z, h) {
    if (!this.beam) return;
    const dark = this.o?.lamp || this.menu;
    this.beam.intensity = dark ? 460 : 0;
    this.beam.position.set(x + Math.sin(h) * 1.6, y + 0.95, z - Math.cos(h) * 1.6);
    this.beam.target.position.set(x + Math.sin(h) * 26, y + 0.1, z - Math.cos(h) * 26);
    this.beam.target.updateMatrixWorld();
  }

  // Before a race the camera walks around the cars.
  idle() {
    const { camera } = this.stage;
    const tall = this.stage.tall;
    this.road.place(this.me.s, this.me.x, p);
    const a = p.h + Math.PI + (tall ? 0.62 : -0.62) + Math.sin(this.t * 0.16) * 0.22 + Math.PI;
    const d = tall ? 7.4 : 7;
    camera.position.set(p.x + Math.sin(a) * d, p.y + 1.25, p.z - Math.cos(a) * d);
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x, p.y + 0.7, p.z);
    camera.fov = this.stage.fov(44, 44);
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0;
    this.stage.focus(p.x, p.y, p.z);
    this.o = STAGES[this.built];
    this.lights(p.x, p.y, p.z, p.h);
    // For the picture on the start screen the car stands under a light of its own.
    if (this.o.lamp && this.built > 0) {
      const { scene } = this.stage;
      scene.environmentIntensity = Math.max(scene.environmentIntensity, 3.1);
      if (this.beam) { this.beam.intensity = 95; this.beam.position.set(camera.position.x + Math.cos(a) * 3.5, p.y + 5.2, camera.position.z + Math.sin(a) * 3.5); this.beam.target.position.set(p.x, p.y + 0.4, p.z); }
    }
    if (this.drops) this.drops.visible = false;
  }

  hud() {
    const { me, shell } = this;
    const place = this.order.indexOf(me) + 1;
    shell.hud({ score: Math.round(me.v * 3.75), sub: 'קמ״ש', goal: `<b>מקום ${place}</b> · הקפה ${Math.min(this.laps, me.lap)} מתוך ${this.laps}`, bar: me.s / this.goal, others: this.cars.filter((c) => c.far).map((c) => [c.i, c.s / this.goal]) });
    shell.gauge('nitro', me.nitro);
    if (!this.set.solo) shell.board(this.order.map((c) => [c.i, c.done ? clock(c.done) : `${Math.max(0, Math.floor((c.s / this.goal) * 100))}%`]));
    for (const c of this.cars) { const d = this.dots?.get(c.i); if (!d) continue; this.road.at(c.s, p); d.setAttribute('cx', (p.x - this.view.x) * this.view.k + 6); d.setAttribute('cy', (p.z - this.view.z) * this.view.k + 6); }
  }

  /* ---- friends ---- */
  at() { const { me } = this; return [me.s, me.x, me.psi, me.v, me.phi, (me.drift ? 1 : 0) + (me.burn > 0 ? 2 : 0), me.done, me.steer]; }

  moves(i, a) {
    const c = this.cars.find((k) => k.i === i);
    if (!c || !c.far || a.length < 8) return;
    const ahead = 0.06; // on the way
    const s = a[0] + a[3] * ahead;
    c.s += (s - c.s) * (Math.abs(s - c.s) > 25 ? 1 : 0.35);
    c.dx = Math.sin(a[4]) * a[3] + (a[1] - c.x) * 2;
    c.x += (a[1] - c.x) * 0.35;
    c.psi = a[2]; c.phi = a[4]; c.v = clamp(a[3], 0, 90); c.drift = !!(a[5] & 1); c.burn = a[5] & 2 ? 1 : 0; c.steer = a[7];
    if (a[6] && !c.done) c.done = a[6];
  }

  watch(i) { const c = this.cars.find((k) => k.i === i); if (c && this.eye !== c) { this.eye = c; this.cam = null; } }

  hush() { this.engine.quiet(); this.wind.quiet(); if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0; }

  // For a picture to share: the car from the front.
  pose() { const c = this.stage.camera; const was = [c.position.clone(), c.quaternion.clone(), c.fov]; this.me.v = 20; const t = this.t; this.t = 0; this.idle(); this.t = t; return () => { c.position.copy(was[0]); c.quaternion.copy(was[1]); c.fov = was[2]; }; }

  // Drives by itself, for testing. skill 0..1
  bot(skill = 0.9) {
    this.robot = { steer: 0, drift: false, brake: false };
    return () => {
      const { me, road } = this;
      if (!me || this.end) return;
      const bend = road.sharp(me.s + me.v * 0.45, 40);
      const here = road.sharp(me.s + me.v * 0.12, 6);
      const to = clamp(bend * 240, -4.4, 4.4);
      const want = clamp((to - me.x) * 0.05, -0.32, 0.32);
      const most = Math.min(2, this.grip / Math.max(9, me.v));
      this.robot.steer = clamp((here * me.v) / most + (want - me.phi) * 3.2, -1, 1) * (0.7 + skill * 0.3);
      const safe = Math.sqrt((this.grip * 1.35) / Math.max(0.002, Math.abs(bend)));
      this.robot.drift = Math.abs(bend) > 0.013 && me.v > safe * 0.95;
      this.robot.brake = me.v > safe * 1.28;
      if (me.nitro > 0.6 && Math.abs(bend) < 0.006) this.fire();
    };
  }
}
const m4 = new THREE.Matrix4();
const sc = new THREE.Vector3();
const road1 = (g, c) => { g.road.at(c.s, q); return q.k; };
// A point on a car: across, up, along.
function road3(g, c, x, y, out, z = 0) { g.road.place(c.s, c.x, q); const h = q.h + c.psi; return out.set(q.x + Math.cos(h) * x + Math.sin(h) * z, q.y + y, q.z + Math.sin(h) * x - Math.cos(h) * z); }

// The light a street lamp leaves on the ground.
let puddle;
function pool() {
  if (puddle) return puddle;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, 'rgb(255,255,255)'); f.addColorStop(0.25, 'rgb(150,150,150)'); f.addColorStop(0.6, 'rgb(38,38,38)'); f.addColorStop(1, 'rgb(0,0,0)');
  g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  puddle = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, name: 'pool' });
  puddle.map.name = 'pool';
  return puddle;
}
export { HALF, Kit, mat };
