// Billiards: turns, one point for every ball. Alone against the regular of the club, or up to four around the table.
import { COLOURS, Kit, Sparks, THREE, clamp, mat, mix, rng, smooth, turnTo } from '../stage.js';
import { breathe } from '../../game/mats.js';
import { R, STEP, Table, force } from '../sim/pool.js';

// wise: how well the rival plays, 0..1
const STAGES = [
  { n: 5, solo: 14, cloth: '#1f7a4a' },
  { n: 9, wise: 0.25, cloth: '#1c6f9c' },
  { n: 15, wise: 0.45, cloth: '#1f7a4a' },
  { n: 9, wise: 0.5, tight: 0.86, cloth: '#8d2436' },
  { n: 9, wise: 0.62, len: 2.84, wid: 1.42, cloth: '#1c6f9c' },
  { n: 15, wise: 0.82, cloth: '#33363f' },
];
const RIVALS = ['', 'מוטי', 'סיגל', 'ויקטור', 'לאה', 'האלוף'];
const TINT = ['#f4efe2', '#f2b90d', '#1b3f9c', '#c9201f', '#4b2a7b', '#e2631b', '#126b3c', '#7d1b26', '#141416'];
const CLOCK = 30;

export default class Pool {
  constructor(stage, shell) {
    Object.assign(this, { stage, shell, cap: 600, angle: Math.PI, pull: 0, spin: 0, low: false });
    this.pads = [{ id: 'spin', label: 'מרכז', side: 'l', all: true }, { id: 'eye', label: 'מבט', side: 'l', x: 100, all: true }, { id: 'hit', label: 'מכה', side: 'r', all: true, gauge: true }];
  }

  async load() {
    const { stage } = this;
    await Promise.all([stage.indoors('lobby', 0.62, 0.4), stage.load(['felt', 'oak', 'brick', 'canvas', 'paint', 'wood'])]);
    stage.haze('#0a0807', 0.004);
    mat('oak').roughness = 0.75;
    this.room();
    this.balls = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), breathe(new THREE.MeshStandardMaterial({ map: skin(i), roughness: 0.07, metalness: 0, envMapIntensity: 1.5 }))); m.castShadow = true; m.receiveShadow = true; stage.scene.add(m); return m; });
    this.cueStick();
    this.lines();
    this.amir = await stage.man('kali');
    this.sparks = new Sparks(stage.scene, 60);
    this.table(STAGES[0]);
  }

  room() {
    const { stage } = this;
    const k = new Kit();
    k.quad('wood', 0, -0.82, 0, 12, 12, { rx: -Math.PI / 2, uv: [8, 8], c: '#6b4a34' });
    k.box('brick', 0, 1, -4.4, 12, 3.8, 0.2, { c: '#7a5a50' });
    for (const s of [-1, 1]) k.box('brick', s * 4.4, 1, 0, 0.2, 3.8, 9, { c: '#7a5a50' });
    // The bar at the back
    k.box('oak', 0, -0.3, -3.5, 5.4, 1.05, 0.5, { c: '#c9b8a8' });
    k.box('gloss', 0, 0.24, -3.45, 5.6, 0.05, 0.62, { c: '#15100c' });
    for (const y of [0.75, 1.2, 1.65]) { k.box('oak', 0, y, -4.2, 4.6, 0.04, 0.24, { c: '#b8a898' }); k.box('glow', 0, y - 0.03, -4.28, 4.5, 0.02, 0.02, { c: '#ffb45a', glow: 5, b: 0 }); }
    const r = rng(5);
    for (const y of [0.77, 1.22, 1.67]) for (let x = -2.1; x < 2.2; x += 0.13 + r() * 0.06) { const c = ['#7a3b12', '#1c4a2a', '#c9d6d8', '#8a1c1c', '#c98a1c', '#20355c'][Math.floor(r() * 6)]; const h = 0.16 + r() * 0.1; k.cyl('gloss', x, y + h / 2, -4.2, 0.036, h, { c, n: 10 }); k.cyl('gloss', x, y + h + 0.03, -4.2, 0.013, 0.07, { c, n: 8 }); }
    for (const x of [-1.8, -0.6, 0.6, 1.8]) { k.cyl('metal', x, -0.5, -2.85, 0.03, 0.62, { n: 8, c: '#6a6e74' }); k.cyl('canvas', x, -0.17, -2.85, 0.19, 0.09, { c: '#7d1f22', n: 20 }); }
    // Cues in their rack
    k.box('oak', -4.25, 0.6, -1.4, 0.06, 1.3, 0.9, { c: '#c9b8a8' });
    for (let i = 0; i < 6; i += 1) k.cyl('wood', -4.18, 0.45, -1.75 + i * 0.14, 0.014, 1.45, { top: 0.007, n: 8, c: '#e2b87c' });
    stage.add(k);
    const sign = stage.sign(['ביליארד'], 2.4, 0.62, { px: 200, bg: '', fg: '#ff5a3c', sizes: [150], lit: 2.6 });
    sign.position.set(0, 2.2, -4.27);
    stage.scene.add(sign);
    // The lamp over the table: three shades on a bar
    const l = new Kit();
    l.box('metal', 0, 1.72, 0, 0.04, 0.04, 1.7, { c: '#8a7348' });
    for (const z of [-0.62, 0, 0.62]) { l.shape('gloss', new THREE.CylinderGeometry(0.05, 0.2, 0.17, 26, 1, true), 0, 1.6, z, { c: '#0d3a26' }); l.cyl('glow', 0, 1.535, z, 0.13, 0.02, { c: '#ffe6bd', glow: 11, n: 22 }); }
    for (const z of [-0.75, 0.75]) l.cyl('metal', 0, 2.2, z, 0.008, 1, { n: 6, c: '#8a7348' });
    l.box('paint', 0, 2.75, 0, 12, 0.1, 12, { c: '#141210' });
    this.lamp = stage.add(l);
    this.lights = [-0.62, 0.62].map((z) => { const s = new THREE.SpotLight('#ffe9c8', 11, 6, 0.98, 0.65, 1.3); s.position.set(0, 1.62, z); s.target.position.set(0, 0, z * 1.1); s.castShadow = true; s.shadow.mapSize.setScalar([512, 1024, 2048][stage.level]); s.shadow.camera.near = 0.4; s.shadow.camera.far = 3; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.004; s.shadow.radius = 3; stage.scene.add(s, s.target); return s; });
    const back = new THREE.PointLight('#ff9d4d', 5, 7, 1.4);
    back.position.set(0, 1.5, -3.2);
    stage.scene.add(back);
  }

  // The table itself: cloth, cushions, rails and pockets for the size of this stage.
  table(o) {
    const { stage } = this;
    if (this.wood) { stage.scene.remove(this.wood); this.wood.traverse((m) => m.geometry?.dispose()); }
    const t = new Table(o);
    const L = t.len / 2;
    const W = t.wid / 2;
    const k = new Kit();
    // The bed, with a hole under every pocket
    const bed = new THREE.Shape();
    bed.moveTo(-W - 0.1, -L - 0.1); bed.lineTo(W + 0.1, -L - 0.1); bed.lineTo(W + 0.1, L + 0.1); bed.lineTo(-W - 0.1, L + 0.1);
    for (const p of t.pockets) { const h = new THREE.Path(); h.absarc(p.x, p.z, 0.052, 0, Math.PI * 2, true); bed.holes.push(h); }
    k.shape('felt', new THREE.ShapeGeometry(bed, 20), 0, 0, 0, { rx: -Math.PI / 2, uv: [2.5, 2.5], c: o.cloth });
    for (const p of t.pockets) { k.shape('rubber', new THREE.CylinderGeometry(0.054, 0.045, 0.14, 24, 1, true), p.x, -0.07, p.z, { s: [-1, 1, 1], c: '#0b0b0c' }); k.cyl('rubber', p.x, -0.14, p.z, 0.05, 0.01, { c: '#050505', n: 20 }); }
    for (const p of t.rails) {
      const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, z)));
      k.shape('felt', new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), 0, 0.037, 0, { rx: Math.PI / 2, c: o.cloth, uv: [2, 2] });
      // The slanted side under the nose
      k.shape('felt', new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x * (Math.abs(x) > W * 0.99 && Math.abs(x) < W + 0.001 ? 1.012 : 1), z * (Math.abs(z) > L * 0.99 && Math.abs(z) < L + 0.001 ? 1.007 : 1)))), { depth: 0.026, bevelEnabled: false }), 0, 0.026, 0, { rx: Math.PI / 2, c: shade(o.cloth, 0.7) });
    }
    const e = 0.045;
    const w = 0.15;
    const y = 0.0;
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const a = 0.088; const b = L - 0.055; k.box('oak', x * (W + e + w / 2), y, z * ((a + b) / 2), w, 0.09, b - a, { b: 0.014 }); }
    for (const z of [-1, 1]) k.box('oak', 0, y, z * (L + e + w / 2), W * 2 - 0.11, 0.09, w, { b: 0.014 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.box('oak', x * (W + e + w / 2 + 0.012), y - 0.012, z * (L + e + w / 2 + 0.012), w + 0.05, 0.075, w + 0.05, { b: 0.03 });
      k.shape('rubber', new THREE.RingGeometry(0.05, 0.1, 30), x * (W + 0.016), 0.034, z * (L + 0.016), { rx: -Math.PI / 2, c: '#101010' });
      k.shape('chrome', new THREE.TorusGeometry(0.06, 0.009, 8, 28), x * (W + 0.016), 0.04, z * (L + 0.016), { rx: Math.PI / 2, c: '#b58d4a', s: [1, 1, 0.8] });
    }
    for (const x of [-1, 1]) { k.box('oak', x * (W + e + w / 2 + 0.028), y - 0.006, 0, w - 0.02, 0.078, 0.19, { b: 0.01 }); k.shape('chrome', new THREE.TorusGeometry(0.056, 0.01, 8, 26), x * (W + 0.034), 0.041, 0, { rx: Math.PI / 2, c: '#b58d4a', s: [1, 1, 0.8] }); }
    // Sights along the rails
    for (const x of [-1, 1]) for (const q of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) k.cyl('gloss', x * (W + e + w / 2), y + 0.0455, q * L, 0.006, 0.002, { c: '#efe6d0', n: 12 });
    for (const z of [-1, 1]) for (const q of [-0.5, 0, 0.5]) k.cyl('gloss', q * W, y + 0.0455, z * (L + e + w / 2), 0.006, 0.002, { c: '#efe6d0', n: 12 });
    // What carries it
    k.box('oak', 0, -0.17, 0, W * 2 + 0.3, 0.25, L * 2 + 0.3, { b: 0.02, c: '#b9a698' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('oak', x * (W - 0.05), -0.55, z * (L - 0.15), 0.17, 0.54, 0.17, { b: 0.03, c: '#b9a698' });
    this.wood = stage.add(k);
    this.wood.children.forEach((m) => { m.receiveShadow = true; });
    this.t = t;
    this.spread = L / 1.12;
    this.lights.forEach((l, i) => { l.position.z = (i ? 0.62 : -0.62) * this.spread; l.target.position.z = l.position.z * 1.1; l.intensity = 11 * this.spread; });
  }

  cueStick() {
    const k = new Kit();
    // From the tip backwards, along +z
    k.cyl('gloss', 0, 0, 0.012, 0.0063, 0.02, { rx: Math.PI / 2, c: '#2f6ea8', n: 12 });
    k.cyl('gloss', 0, 0, 0.034, 0.0066, 0.025, { rx: Math.PI / 2, c: '#f2ecdc', n: 12 });
    k.shape('wood', new THREE.CylinderGeometry(0.0066, 0.0105, 0.72, 14), 0, 0, 0.405, { rx: -Math.PI / 2, c: '#f0cf9a' });
    k.shape('gloss', new THREE.CylinderGeometry(0.0105, 0.0145, 0.66, 14), 0, 0, 1.095, { rx: -Math.PI / 2, c: '#1a1214' });
    for (const z of [0.78, 0.8, 1.02, 1.3]) k.cyl('chrome', 0, 0, z, 0.0134 - (1.1 - z) * 0.005, 0.008, { rx: Math.PI / 2, c: '#d9b26a', n: 14 });
    this.cue = this.stage.add(k);
  }

  lines() {
    const { scene } = this.stage;
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false });
    this.way = undefined;
    this.guide = [0, 1, 2].map((i) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), i === 1 ? new THREE.MeshBasicMaterial({ color: '#ffc926', transparent: true, opacity: 0.9, depthWrite: false }) : m); q.renderOrder = 3; scene.add(q); return q; });
    this.ghost = new THREE.Mesh(new THREE.RingGeometry(R * 0.9, R, 32).rotateX(-Math.PI / 2), m);
    this.ghost.renderOrder = 3;
    scene.add(this.ghost);
  }

  line(q, x0, z0, x1, z1, w) { const l = Math.hypot(x1 - x0, z1 - z0); q.visible = l > 0.004; q.position.set((x0 + x1) / 2, 0.0025, (z0 + z1) / 2); q.scale.set(w, 1, Math.max(0.001, l)); q.rotation.y = Math.atan2(x1 - x0, z1 - z0); }

  /* ---- a game ---- */
  setup(o, seed) {
    this.table(o);
    this.dice = rng(seed);
    this.t.rack(o.n, this.dice);
    this.balls.forEach((m) => { m.visible = false; m.quaternion.setFromEuler(new THREE.Euler(this.dice() * 6, this.dice() * 6, 0)); });
    for (const b of this.t.balls) { const m = this.balls[b.i]; m.visible = true; m.position.set(b.x, R, b.z); }
    this.sunk = [];
    this.angle = Math.PI;
    this.rolling = false;
  }

  show(n) { this.set = null; this.o = STAGES[n]; this.setup(this.o, 4 + n); this.menu = 0.001; this.cam = null; }

  begin(set) {
    this.set = set;
    this.o = STAGES[set.level];
    this.menu = 0;
    this.cam = null;
    this.setup(this.o, set.seed);
    this.score = {};
    this.run = 0;
    this.most = 0;
    this.shotsLeft = this.o.solo || 0;
    if (set.solo) { this.order = this.o.wise ? [0, 1] : [0]; this.names = { 0: 'אתם', 1: RIVALS[set.level] }; } else {
      // Whoever starts moves on from stage to stage.
      const n = set.players.length;
      this.order = Array.from({ length: n }, (_, i) => (i + set.level) % n);
      if (this.o.solo) this.shotsLeft = 0;
    }
    for (const i of this.order) this.score[i] = 0;
    this.turn = 0; // counts every shot of the game
    this.who = this.order[0];
    this.later = new Map();
    this.hand = false;
    this.phase = 'wait';
    this.over = null;
    this.slider();
    this.setSpin(0);
    this.hud();
  }

  go() { this.next(true); }

  get mine() { return this.who === (this.set?.solo ? 0 : this.set?.me) && this.phase === 'aim'; }

  // Somebody's turn begins.
  next(first) {
    this.phase = 'aim';
    this.time = CLOCK;
    this.pull = 0;
    if (!this.t.cue.in) { this.t.spot(); this.hand = true; this.put(this.t.cue, true); }
    const left = this.t.balls.some((b, i) => i && b.in);
    if (!left || (this.o.solo && this.set.solo && this.shotsLeft <= 0)) { this.end(); return; }
    if (this.mine) {
      if (!first && !this.set.solo) { this.shell.toast('תורכם'); this.shell.sound.play('say'); }
      const s = this.t.shots()[0];
      if (s && !first) this.angle = Math.atan2(s.dx, s.dz) + 0.12;
      if (first && this.set.level === 0) this.shell.hint('גררו על השולחן כדי לכוון. למכה: משכו את המקל שבצד, או החזיקו את כפתור המכה');
    } else if (this.set.solo) this.plan();
    const wait = this.later.get(this.turn);
    if (wait) { this.later.delete(this.turn); this.heard(wait); }
  }

  shoot(power, dx = Math.sin(this.angle), dz = Math.cos(this.angle), spin = this.spin) {
    if (this.phase !== 'aim') return;
    const v = 0.35 + power ** 1.5 * 6.2;
    if (!this.set.solo && this.who === this.set.me) this.shell.post({ t: 'shot', n: this.turn, x: +dx.toFixed(6), z: +dz.toFixed(6), v: +v.toFixed(4), s: spin, b: this.t.save() });
    this.strike(dx, dz, v, spin);
  }

  strike(dx, dz, v, spin) {
    this.shell.hint('');
    this.phase = 'swing';
    this.swing = 0;
    this.next_ = { dx, dz, v, spin };
    this.angle = Math.atan2(dx, dz);
    this.pull = Math.max(this.pull, clamp((Math.max(0, v - 0.35) / 6.2) ** 0.667, 0.05, 1));
    this.hand = false;
  }

  // All balls are at rest.
  rest() {
    const { t, shell } = this;
    const sunk = t.potted.filter((i) => i);
    const white = t.potted.includes(0);
    const { who } = this;
    this.score[who] += sunk.length;
    if (white) this.score[who] = Math.max(0, this.score[who] - 1);
    const me = who === (this.set.solo ? 0 : this.set.me);
    if (me && sunk.length && !white) { this.run += sunk.length; this.most = Math.max(this.most, this.run); } else if (me) this.run = 0;
    if (this.o.solo && this.set.solo) this.shotsLeft -= 1;
    if (white) { shell.toast(`הלבן נכנס<b>${me ? 'מינוס נקודה' : 'הכדור ביד'}</b>`, 'ch', 2000); if (me) shell.sound.play('stumble'); } else if (sunk.length > 1) shell.pop(`${sunk.length} במכה!`, 'big'); else if (me && this.run > 2) shell.pop(`${this.run} ברצף`);
    // The shooter's own count of the table is the one that holds.
    if (!this.set.solo && me) shell.post({ t: 'rest', n: this.turn, b: t.save(), s: this.score[who] });
    this.turn += 1;
    if (!sunk.length || white) this.pass();
    this.next();
  }

  pass() { const k = this.order.indexOf(this.who); for (let q = 1; q <= this.order.length; q += 1) { const i = this.order[(k + q) % this.order.length]; if (this.set.solo || i === this.set.me || !this.shell.gone(i)) { this.who = i; return; } } }

  end() {
    if (this.over) return;
    this.phase = 'end';
    this.over = 0.001;
  }

  finish() {
    const { set, o } = this;
    const me = set.solo ? 0 : set.me;
    const s = this.score[me];
    const rival = Math.max(0, ...this.order.filter((i) => i !== me).map((i) => this.score[i]));
    // Counted when the balls have come to rest, together with the score.
    if (this.phase !== 'roll' || this.stay === undefined) this.stay = this.t.balls.filter((b, i) => i && b.in).length;
    const left = this.stay;
    const alone = set.solo && o.solo;
    const ok = alone ? !left : set.solo ? s > rival : true;
    const gap = (s - rival) / o.n;
    const stars = !ok ? 0 : alone ? (this.shotsLeft >= 7 ? 3 : this.shotsLeft >= 4 ? 2 : 1) : gap >= 0.55 ? 3 : gap >= 0.25 ? 2 : 1;
    const points = Math.round((s / o.n) * 1500 + (ok ? 800 : 0) + Math.min(6, this.most) * 100 + (alone && ok ? this.shotsLeft * 50 : 0));
    this.shell.finish({ ok, stars, points, title: ok ? (alone ? 'השולחן נקי' : `ניצחון ${s}:${rival}`) : alone ? 'נגמרו המכות' : s === rival ? `תיקו ${s}:${rival}` : `${this.names?.[1] || ''} לקח ${rival}:${s}`, note: ok ? (alone ? `נשארו ${this.shotsLeft} מכות.` : 'השולחן שלכם.') : alone ? 'צריך לרוקן את השולחן לפני שהמכות נגמרות.' : 'צריך להכניס יותר כדורים מהיריב.', lines: [['כדורים', `${s} מתוך ${o.n}`], ['רצף', this.most]], v: s, text: `${s} ${s === 1 ? 'כדור' : 'כדורים'}` });
  }

  /* ---- the rival ---- */
  plan() {
    const { t, o, dice } = this;
    const list = t.shots();
    const pick = list[Math.min(list.length - 1, Math.floor(dice() * (1.15 - o.wise) * 3))];
    let dx;
    let dz;
    let v;
    if (pick) { ({ dx, dz } = pick); v = force(pick) * (0.95 + dice() * 0.25); } else { const c = t.cue; const near = t.balls.filter((b, i) => i && b.in).sort((a, b) => (a.x - c.x) ** 2 + (a.z - c.z) ** 2 - (b.x - c.x) ** 2 - (b.z - c.z) ** 2)[0]; const l = Math.hypot(near.x - c.x, near.z - c.z); dx = (near.x - c.x) / l; dz = (near.z - c.z) / l; v = 2.4 + dice() * 2; }
    if (this.turn === 0) v = 6;
    const wild = (dice() + dice() + dice() - 1.5) * 0.075 * (1 - o.wise) ** 1.4;
    const a = Math.atan2(dx, dz) + wild;
    this.think = { a, v, t: 0, from: this.angle, long: 1.1 + dice() * 0.9 };
  }

  /* ---- the hands ---- */
  slider() {
    const el = document.createElement('div');
    el.className = 'pull';
    el.innerHTML = '<i></i><b></b><span>כוח</span>';
    const at = (e) => { const r = el.getBoundingClientRect(); return clamp((e.clientY - r.top - 34) / (r.height - 60), 0, 1); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!this.mine) return; try { el.setPointerCapture(e.pointerId); } catch { /* made up in a test */ } this.pulling = true; this.pull = at(e); });
    el.addEventListener('pointermove', (e) => { if (this.pulling) this.pull = at(e); });
    const off = (e) => { if (!this.pulling) return; this.pulling = false; if (e.type === 'pointercancel') { this.pull = 0; return; } if (this.pull > 0.06 && this.mine) this.shoot(this.pull); else this.pull = 0; };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    document.querySelector('#extra').replaceChildren(el);
    this.bar2 = el;
  }

  setSpin(s) { this.spin = s; const b = document.querySelector('#pad-spin'); if (b) b.textContent = { 0: 'מכה במרכז', 1: 'מכה למעלה', '-1': 'מכה למטה' }[s]; }

  release(id) { if (id === 'hit') { if (this.load2 && this.pull < 0.3) this.pull = 0.45; this.keyUp('Space'); } }

  press(id) { if (id === 'hit') this.key('Space'); if (id === 'spin') this.setSpin(this.spin === 0 ? 1 : this.spin === 1 ? -1 : 0); if (id === 'eye') { this.low = !this.low; } }

  // Where on the cloth the finger is.
  spotOf(t) {
    const { camera, W, H } = this.stage;
    ray.setFromCamera(v2.set((t.x / W) * 2 - 1, 1 - (t.y / H) * 2), camera);
    const { origin: a, direction: d } = ray.ray;
    const k = (R - a.y) / d.y;
    return [a.x + d.x * k, a.z + d.z * k];
  }

  down(t) {
    if (!this.mine) return;
    const [x, z] = this.spotOf(t);
    const c = this.t.cue;
    if (this.hand && Math.hypot(x - c.x, z - c.z) < 0.09) t.carry = true;
    t.a = Math.atan2(x - c.x, z - c.z);
    t.was = this.angle;
    t.far = Math.hypot(x - c.x, z - c.z);
  }

  move(t) {
    if (!this.mine || t.a === undefined) return;
    const [x, z] = this.spotOf(t);
    const c = this.t.cue;
    if (t.carry) { this.t.spot(x, z); this.put(this.t.cue, true); return; }
    if (this.low) { this.angle = t.was - ((t.x - t.x0) / this.stage.W) * 1.1; return; }
    // The line turns with the finger, so that it never covers what one aims at.
    if (Math.hypot(t.x - t.x0, t.y - t.y0) > 5) this.angle = t.was + turnTo(t.a, Math.atan2(x - c.x, z - c.z));
  }

  // A short tap points straight at a place.
  up(t) { if (!this.mine || t.carry || this.low || performance.now() - t.t0 > 260 || Math.hypot(t.x - t.x0, t.y - t.y0) > 8) return; const [x, z] = this.spotOf(t); this.angle = Math.atan2(x - this.t.cue.x, z - this.t.cue.z); }

  key(code) { if (code === 'KeyE') this.press('spin'); if (code === 'KeyF') this.press('eye'); if ((code === 'Space' || code === 'ArrowUp') && this.mine) this.load2 = true; }

  keyUp(code) { if ((code === 'Space' || code === 'ArrowUp') && this.load2) { this.load2 = false; if (this.mine && this.pull > 0.06) this.shoot(this.pull); else this.pull = 0; } }

  /* ---- each moment ---- */
  tick(dt, live) {
    const { t, shell } = this;
    if (this.menu) { this.menu += dt; this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0, menu: true }); this.draw(dt); this.look(dt); return; }
    if (!this.set) return;
    if (live) {
      if (this.phase === 'aim') {
        if (this.mine) {
          const s = (shell.keys.has('ArrowRight') ? 1 : 0) - (shell.keys.has('ArrowLeft') ? 1 : 0) + (shell.axis?.[0] || 0);
          this.hold = s ? (this.hold || 0) + dt : 0;
          this.angle -= s * dt * (0.06 + Math.min(1.2, this.hold ** 2 * 0.7));
          if (this.load2) this.pull = Math.min(1, this.pull + dt * 0.7);
          if (!this.set.solo) { this.time -= dt; if (this.time <= 0) { this.shell.post({ t: 'pass', n: this.turn }); this.shell.toast('נגמר הזמן'); this.turn += 1; this.pass(); this.next(); } }
        } else if (this.think) {
          const k = this.think;
          k.t += dt;
          this.angle = k.from + turnTo(k.from, k.a) * smooth(0, k.long * 0.7, k.t);
          this.pull = smooth(k.long * 0.7, k.long, k.t) * clamp((Math.max(0, k.v - 0.35) / 6.2) ** 0.667, 0.1, 1);
          if (k.t > k.long) { this.think = null; this.strike(Math.sin(k.a), Math.cos(k.a), Math.min(6.5, k.v), 0); }
        } else if (!this.set.solo) {
          // The one whose turn it is has left the table.
          if (shell.gone(this.who) && shell.boss) { shell.post({ t: 'pass', n: this.turn }); this.turn += 1; this.pass(); this.next(); }
        }
      }
      if (this.phase === 'swing') { this.swing += dt; if (this.swing > 0.085) { const k = this.next_; t.hit(k.dx, k.dz, k.v, k.spin); this.phase = 'roll'; this.heardKnocks = 0; this.left = 0; this.click(k.v * 0.5, 900); this.pull = 0; } }
      if (this.phase === 'roll') {
        this.left += dt;
        let n = 0;
        while (this.left > STEP && n < 30 && !t.still) { t.step(); this.left -= STEP; n += 1; }
        if (n === 30) this.left = 0;
        const { knocks } = t;
        for (; this.heardKnocks < knocks.length; this.heardKnocks += 1) { const k = knocks[this.heardKnocks]; if (Math.abs(k) > 0.05) { if (k > 0) this.click(k, 1500); else this.click(-k, 260); } }
        while (this.sunk.length < t.potted.length) { const i = t.potted[this.sunk.length]; this.sunk.push(i); this.drop(t.balls.find((b) => b.i === i)); }
        if (t.still) { this.sunk = []; this.rest(); }
      }
      if (this.over) { this.over += dt; if (this.over > 1.2 && this.over < 9) { this.over = 9; this.finish(); } }
    }
    this.sparks.step(dt);
    this.draw(dt);
    this.look(dt);
    this.hud();
  }

  click(v, f) { const s = this.shell.sound; if (!s.ctx || s.muted) return; const t = s.ctx.currentTime; const k = clamp(v / 4, 0.02, 1); s.tone('triangle', f * (1 + Math.random() * 0.1), f * 0.8, t, 0.035, 0.5 * k); s.hiss(f * 2, f, 2, t, 0.03, 0.35 * k); }

  drop(b) { const p = this.t.pockets[b.pocket]; const m = this.balls[b.i]; this.falls ??= []; this.falls.push({ m, p, t: 0 }); this.shell.sound.play('land'); if (b.i) this.shell.sound.play('coin', this.run * 4); this.sparks.burst({ x: p.x, y: 0.03, z: p.z }, 8, [TINT[b.i % 8 || 8], '#ffffff'], { v: 0.5, up: 0.7, g: 3, life: 0.5, size: 0.012 }); }

  // Rolls a ball's picture along with its way.
  put(b, now) {
    const m = this.balls[b.i];
    if (!b.in) return;
    const dx = b.x - m.position.x;
    const dz = b.z - m.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-6 && !now) { axis.set(dz / d, 0, -dx / d); q4.setFromAxisAngle(axis, d / R); m.quaternion.premultiply(q4); }
    m.visible = true;
    m.position.set(b.x, R, b.z);
  }

  draw(dt) {
    const { t } = this;
    for (const b of t.balls) this.put(b);
    for (const f of this.falls || []) { f.t += dt; f.m.position.x += (f.p.x - f.m.position.x) * Math.min(1, dt * 14); f.m.position.z += (f.p.z - f.m.position.z) * Math.min(1, dt * 14); f.m.position.y = R - f.t * f.t * 5; if (f.t > 0.24) f.m.visible = false; }
    if (this.falls) this.falls = this.falls.filter((f) => f.t < 0.24);
    const aim = this.phase === 'aim' || this.phase === 'swing' || this.menu;
    const dx = Math.sin(this.angle);
    const dz = Math.cos(this.angle);
    const c = t.cue;
    this.cue.visible = !!aim && c.in;
    if (this.cue.visible) {
      const back = this.phase === 'swing' ? mix(0.03 + this.pull * 0.26, -0.01, this.swing / 0.085) : 0.018 + this.pull * 0.26;
      const h = R + this.spin * 0.011;
      this.cue.position.set(c.x - dx * (R + back), h + 0.004, c.z - dz * (R + back));
      this.cue.rotation.set(0, this.angle + Math.PI, 0, 'YXZ');
      this.cue.rotateX(0.055);
    }
    const show = this.phase === 'aim' && !this.menu;
    this.guide.forEach((q) => { q.visible = false; });
    this.ghost.visible = false;
    if (show && c.in) {
      const a = t.aim(dx, dz);
      const w = this.stage.tall ? 0.0055 : 0.0045;
      this.line(this.guide[0], c.x + dx * R, c.z + dz * R, a.x - dx * R, a.z - dz * R, w);
      this.ghost.visible = true;
      this.ghost.position.set(a.x, 0.003, a.z);
      if (a.ball) {
        const nx = (a.ball.x - a.x) / (2 * R);
        const nz = (a.ball.z - a.z) / (2 * R);
        const k = nx * dx + nz * dz;
        const long = (this.set?.solo ? [0.6, 0.42, 0.34, 0.3, 0.3, 0.22][this.set.level] : 0.34) * (0.35 + k * 0.65);
        this.line(this.guide[1], a.ball.x + nx * R, a.ball.z + nz * R, a.ball.x + nx * (R + long), a.ball.z + nz * (R + long), w * 1.2);
        const tx = dx - nx * k;
        const tz = dz - nz * k;
        const l = Math.hypot(tx, tz);
        if (l > 0.05) this.line(this.guide[2], a.x + (tx / l) * R, a.z + (tz / l) * R, a.x + (tx / l) * (R + long * 0.5 * l), a.z + (tz / l) * (R + long * 0.5 * l), w);
      }
    }
    if (this.bar2) { this.bar2.hidden = !(this.mine && show); this.bar2.style.setProperty('--p', this.pull.toFixed(3)); }
  }

  look(dt) {
    const { camera, tall } = this.stage;
    const { t } = this;
    this.amir.root.visible = !!this.menu;
    this.lamp.visible = !!this.menu || this.low;
    if (this.menu) {
      const a = Math.sin(this.menu * 0.14) * 0.12;
      this.amir.root.position.set(tall ? 0.32 : 0.2, -0.82, -t.len / 2 - 0.75);
      this.amir.root.rotation.y = Math.PI + 0.1;
      camera.position.set(Math.sin(a) * 2 + (tall ? 0.1 : -0.25), tall ? 1.1 : 0.95, tall ? 2.3 : 2.55);
      camera.lookAt(tall ? 0.2 : 0, tall ? 0.3 : 0.16, -0.7);
      camera.fov = this.stage.fov(38, 27);
      this.cam = null;
      return;
    }
    const c = t.cue;
    let px;
    let py;
    let pz;
    let lx;
    let ly = 0;
    let lz;
    let fov;
    let up = 0;
    if (this.low && (this.phase === 'aim' || this.phase === 'swing')) {
      const dx = Math.sin(this.angle);
      const dz = Math.cos(this.angle);
      px = c.x - dx * 0.95; py = 0.42; pz = c.z - dz * 0.95; lx = c.x + dx * 0.55; lz = c.z + dz * 0.55; ly = 0.02; fov = tall ? 62 : 44;
    } else {
      // The whole table from above, a little from one end, the way it is seen on television
      const L = t.len / 2 + 0.24;
      const W = t.wid / 2 + 0.24;
      const a = camera.aspect;
      if (tall) { const v = 40; const h = Math.max(L / Math.tan((v / 2) * 0.01745) * 1.12, W / (Math.tan((v / 2) * 0.01745) * a) * 1.22); fov = v; px = 0.1; py = h; pz = 0.42; lx = 0.1; lz = 0.02 + h * 0.012; } else { const v = 34; const h = Math.max(W / Math.tan((v / 2) * 0.01745) * 1.2, L / (Math.tan((v / 2) * 0.01745) * a) * 1.22); fov = v; px = -h * 0.42; py = h * 0.9; pz = 0; lx = -0.02; lz = 0; up = 1; }
    }
    this.cam ??= { p: new THREE.Vector3(px, py, pz), l: new THREE.Vector3(lx, ly, lz), f: fov, u: up };
    const k = Math.min(1, dt * 5);
    const { cam } = this;
    cam.p.lerp(v3.set(px, py, pz), k);
    cam.l.lerp(v3.set(lx, ly, lz), k);
    cam.f += (fov - cam.f) * k;
    camera.position.copy(cam.p);
    if (!this.low && cam.p.y > 1) camera.up.set(up ? 1 : 0, 0, up ? 0 : -1); else camera.up.set(0, 1, 0);
    camera.lookAt(cam.l);
    camera.up.set(0, 1, 0);
    camera.fov = cam.f;
  }

  hud() {
    const { shell, set, o } = this;
    const me = set.solo ? 0 : set.me;
    // Counted when the balls have come to rest, together with the score.
    if (this.phase !== 'roll' || this.stay === undefined) this.stay = this.t.balls.filter((b, i) => i && b.in).length;
    const left = this.stay;
    const turn = this.who === me ? (set.solo ? 'התור שלכם' : `התור שלכם · ${Math.ceil(Math.max(0, this.time ?? CLOCK))}`) : `התור של ${set.solo ? this.names[1] : shell.nameOf(this.who)}`;
    shell.hud({ score: this.score[me], sub: `נכנסו · ${left} על השולחן`, goal: o.solo && set.solo ? `עוד <b>${Math.max(0, this.shotsLeft)}</b> מכות` : this.who === me ? `<b>${turn}</b>` : turn });
    if (set.solo) { if (o.wise) shell.board([[0, this.score[0]], [1, `${this.score[1]} · ${this.names[1]}`]]); } else shell.board(this.order.map((i) => [i, this.score[i]]));
  }

  /* ---- friends around the table ---- */
  at() { const c = this.t.cue; return this.mine ? [this.turn, this.angle, this.pull, c.x, c.z, this.hand ? 1 : 0] : null; }

  moves(i, a) {
    if (i !== this.who || a[0] !== this.turn || this.phase !== 'aim') return;
    this.angle += turnTo(this.angle, a[1]) * 0.6;
    this.pull = clamp(a[2], 0, 1);
    if (a[5]) { const c = this.t.cue; c.x = clamp(a[3], -2, 2); c.z = clamp(a[4], -2, 2); this.put(c, true); }
  }

  fact(i, e) {
    if (e.t === 'rest') { this.truth(i, e); return; }
    if (e.n !== this.turn || this.phase !== 'aim') { if (e.n >= this.turn) this.later.set(e.n, { ...e, i }); return; }
    this.heard({ ...e, i });
  }

  heard(e) {
    if (e.t === 'pass') { this.turn += 1; this.pass(); this.next(); return; }
    if (e.t !== 'shot' || e.i !== this.who) return;
    if (Array.isArray(e.b)) this.t.load(e.b);
    const l = Math.hypot(e.x, e.z) || 1;
    this.strike(e.x / l, e.z / l, clamp(e.v, 0.1, 7), e.s === 1 || e.s === -1 ? e.s : 0);
  }

  // Where the balls lie after a shot, by the one who made it. Said while they may still be rolling here.
  truth(i, e) {
    if (!Array.isArray(e.b)) return;
    if (e.n === this.turn && this.phase !== 'aim') { this.sure = { ...e, i }; const { rest } = Pool.prototype; this.rest = () => { delete this.rest; this.fix(this.sure); rest.call(this); }; } else if (e.n === this.turn - 1 && this.phase === 'aim') { const was = this.t.save(); if (JSON.stringify(was) !== JSON.stringify(e.b)) { this.t.load(e.b); this.score[i] = e.s; for (const b of this.t.balls) { this.balls[b.i].visible = b.in; this.put(b, true); } } }
  }

  fix(e) { const { t } = this; const had = new Set(t.balls.filter((b) => b.in).map((b) => b.i)); t.load(e.b); const now = new Set(t.balls.filter((b) => b.in).map((b) => b.i)); for (const i of had) if (!now.has(i) && !t.potted.includes(i)) t.potted.push(i); t.potted = t.potted.filter((i) => !now.has(i)); for (const b of t.balls) { this.balls[b.i].visible = b.in; this.put(b, true); } }

  bot(skill = 0.9) {
    let wait = 0;
    return () => {
      if (!this.mine) { wait = 0; return; }
      wait += 1;
      if (wait < 25) return;
      wait = 0;
      const s = this.t.shots()[0];
      const e = (Math.random() + Math.random() - 1) * 0.04 * (1 - skill);
      if (s) { const a = Math.atan2(s.dx, s.dz) + e; this.angle = a; this.shoot(clamp((Math.max(0, Math.min(6.5, this.turn ? force(s) : 6.4) - 0.35) / 6.2) ** 0.667, 0.05, 1)); } else { this.angle = Math.random() * 6.28; this.shoot(0.6); }
    };
  }
}
const ray = new THREE.Raycaster();
const v2 = new THREE.Vector2();
const v3 = new THREE.Vector3();
const axis = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const shade = (c, k) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

// A ball's colour, its stripe and its number.
function skin(i) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const tint = TINT[i > 8 ? i - 8 : i];
  g.fillStyle = i > 8 || !i ? TINT[0] : tint;
  g.fillRect(0, 0, 512, 256);
  if (i > 8) { g.fillStyle = tint; g.fillRect(0, 66, 512, 124); }
  if (i) for (const x of [128, 384]) { g.fillStyle = TINT[0]; g.beginPath(); g.ellipse(x, 128, 34, 34, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = '900 42px NSH, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), x, 131); } else { g.fillStyle = '#c9201f'; for (const [x, y] of [[64, 128], [192, 128], [320, 128], [448, 128]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export { COLOURS };
