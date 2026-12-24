// Penalties: once at the spot, once between the posts.
import { COLOURS, Kit, Sparks, THREE, clamp, from, mat, mix, rng, smooth } from '../stage.js';
import { count } from '../list.js';
import { breathe } from '../../game/mats.js';
import { Body, Crowd, pose } from '../../game/people.js';
import { stand } from '../stands.js';
import { BALL, SPOT, TALL, WIDE, ballAt, guess, hands, inside, kick, post, saved } from '../sim/penalty.js';

const DAY = { top: '#3f74b6', low: '#dfe6ea', soil: '#5c6f4a', sun: '#fff0d8', power: 6, dir: from(-140, 44), env: 1.35, cloud: 0.6, haze: 0.0036, hazeC: '#cdd8de', glow: 0.25, lit: 0.2, disc: 1 };
const EVE = { top: '#27407e', low: '#f0a578', soil: '#3a4030', sun: '#ffb981', power: 4.6, dir: from(120, 17), env: 2, cloud: 0.7, haze: 0.0036, hazeC: '#b08a7c', glow: 0.35, lit: 1.2, disc: 1.2, dusk: 1 };
const NIGHT = { top: '#070b1e', low: '#1d2036', soil: '#0d120c', sun: '#eaf0ff', power: 5.2, dir: from(-150, 58), env: 1.15, cloud: 0.3, haze: 0.0028, hazeC: '#161a2a', glow: 0.02, lit: 2, disc: 0, dusk: 1 };
// wise: the keeper; hard: how fast the rival shoots; sly: how often he waits to see where the keeper goes
const STAGES = [
  { light: DAY, wise: 0.05, hard: 0.2, sly: 0, rows: 0, shirt: '#e8df3a' },
  { light: DAY, wise: 0.22, hard: 0.36, sly: 0.1, rows: 4, shirt: '#59d0ff' },
  { light: EVE, wise: 0.4, hard: 0.46, sly: 0.3, rows: 5, shirt: '#ff9a3a' },
  { light: EVE, wise: 0.52, hard: 0.62, sly: 0.4, rows: 6, shirt: '#8dff6a' },
  { light: NIGHT, wise: 0.66, hard: 0.72, sly: 0.55, rows: 8, shirt: '#ff5a8a' },
  { light: NIGHT, wise: 0.82, hard: 0.84, sly: 0.7, rows: 8, shirt: '#f2f2ea' },
];
const TEAM = ['השכונה', 'החוף', 'ההר', 'הצפון', 'הדרום', 'נבחרת העולם'];
const RUNUP = 1.05;
const TURN = 14; // seconds to make up one's mind

// Poses, by the names of the joints
const READY = { bend: 22, nod: -14, pitch: 4, hipL: 34, hipR: 34, outL: 14, outR: 14, kneeL: 46, kneeR: 46, footL: 12, footR: 12, armL: 34, armR: 34, wideL: 42, wideR: 42, elbL: 46, elbR: 46, y: -0.14 };
const LOAD = { pitch: -6, bend: -6, twist: -22, yaw: -12, hipL: 22, kneeL: 24, footL: 4, hipR: -46, kneeR: 82, footR: -28, armL: 62, wideL: 62, elbL: 20, armR: -36, wideR: 24, elbR: 28, nod: 8 };
const HIT = { pitch: -10, bend: 14, twist: 14, yaw: 8, hipL: 8, kneeL: 16, footL: 2, hipR: 52, kneeR: 14, footR: -38, armL: -30, wideL: 58, elbL: 24, armR: 40, wideR: 34, elbR: 30, nod: 14 };
const PAST = { pitch: -8, bend: 20, twist: 24, yaw: 12, hipL: -4, kneeL: 12, footL: -14, hipR: 92, kneeR: 22, footR: -30, armL: -44, wideL: 44, elbL: 30, armR: 66, wideR: 30, elbR: 36, nod: 2, y: 0.05 };
const STAND = { hipL: 3, hipR: 3, kneeL: 5, kneeR: 5, armL: 4, armR: 4, wideL: 9, wideR: 9, elbL: 14, elbR: 14 };
const SAD = { bend: 26, nod: 34, armL: 26, armR: 26, wideL: 34, wideR: 34, elbL: 118, elbR: 118, inL: 40, inR: 40, hipL: 4, hipR: 4, kneeL: 8, kneeR: 8 };
const JOY = { bend: -10, nod: -18, armL: 164, armR: 164, wideL: 28, wideR: 28, elbL: 12, elbR: 12, hipL: 4, hipR: 4, kneeL: 6, kneeR: 6 };
// Towards his left (+1) or right (−1): the lower arm and leg lead.
const dive = (side, high) => ({ roll: side * (74 - high * 22), bend: 4, side: side * -10, nod: -6, look: side * 10, hipL: side > 0 ? 12 : 46, hipR: side > 0 ? 46 : 12, kneeL: side > 0 ? 16 : 70, kneeR: side > 0 ? 70 : 16, footL: -30, footR: -30, armL: 168, armR: 168, wideL: side > 0 ? 12 : 26, wideR: side > 0 ? 26 : 12, elbL: 10, elbR: 14 });
const JUMP = { bend: -4, nod: -20, armL: 176, armR: 176, wideL: 8, wideR: 8, elbL: 8, elbR: 8, hipL: 14, hipR: -6, kneeL: 24, kneeR: 30, footL: -30, footR: -34 };
const p = {};
const q = {};

// Somebody who can be given poses: Amir, or one of the others.
class Man {
  constructor(root, act, scale = 1) { this.root = root; this.act = act; this.now = pose(STAND); this.scale = scale; }

  to(o, k) { const w = o instanceof Float32Array ? o : (cache.get(o) || (cache.set(o, pose(o)), cache.get(o))); for (let i = 0; i < w.length; i += 1) this.now[i] += (w[i] - this.now[i]) * k; this.act(this.now); }
}
const cache = new Map();

export default class Penalty {
  constructor(stage, shell) { Object.assign(this, { stage, shell, cap: 200 }); }

  async load() {
    const { stage } = this;
    stage.outdoors('pen0', DAY);
    stage.shadows(12, 80);
    await stage.load(['pitch', 'crowd', 'concrete', 'paint', 'metal', 'leaf', 'bark', 'shikun', 'tower']);
    this.amir = await stage.man('school');
    this.crowd = new Crowd(stage.scene, 3);
    const [a, b] = await Promise.all([this.crowd.man(4), this.crowd.man(6)]);
    const wrap = (m) => { m.root.visible = true; m.root.scale.setScalar(1.05); const body = new Body(m.root.children[0]); body.settle(); return new Man(m.root, (v) => body.apply(v)); };
    this.rival = wrap(a); // keeps the goal against us
    this.other = wrap(b); // shoots at us
    this.shirts = [];
    a.root.traverse((o) => { if (o.material && /body/.test(o.material.name)) this.shirts.push(o.material); });
    this.me = new Man(this.amir.root, (v) => this.amir.act(v));
    this.gloves(this.rival.root, '#ff6a1f');
    this.gloves(this.me.root, '#ffc926');
    this.things();
    this.field(0);
  }

  gloves(root, c) {
    const m = breathe(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    this.mitts ??= [];
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (!/^Bip01_[LR]_Hand$/.test(o.name)) return; const g = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m); g.scale.set(0.105, 0.05, 0.075); g.position.set(0.085, 0, 0); g.castShadow = true; g.frustumCulled = false; g.userData.root = root; o.add(g); this.mitts.push(g); });
  }

  things() {
    const { stage } = this;
    const { scene } = stage;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 34, 24), breathe(new THREE.MeshStandardMaterial({ map: football(), roughness: 0.34 })));
    this.ball.castShadow = true;
    scene.add(this.ball);
    const k = new Kit();
    for (const x of [-1, 1]) k.cyl('gloss', x * (WIDE + 0.06), TALL / 2, 0, 0.06, TALL, { c: '#f6f6f2', n: 18 });
    k.cyl('gloss', 0, TALL + 0.06, 0, 0.06, WIDE * 2 + 0.24, { rz: Math.PI / 2, c: '#f6f6f2', n: 18 });
    for (const x of [-1, 1]) { k.tube('metal', [[x * (WIDE + 0.06), TALL, -0.05], [x * (WIDE + 0.06), TALL + 0.02, -1.1], [x * (WIDE + 0.06), 1.2, -2.1], [x * (WIDE + 0.06), 0, -2.3]], 0.03, { c: '#c9ced4', n: 8, steps: 22 }); }
    stage.add(k);
    // The net gives way where the ball strikes it.
    const t = netting();
    const m = breathe(new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
    const sheet = (w, h, nx, ny, at) => { const g = new THREE.PlaneGeometry(w, h, nx, ny); const v = g.attributes.position; const uv = g.attributes.uv; for (let i = 0; i < v.count; i += 1) { uv.setXY(i, (v.getX(i) + w) * 7, (v.getY(i) + h) * 7); const o = at(v.getX(i), v.getY(i)); v.setXYZ(i, ...o); } g.computeVertexNormals(); const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.receiveShadow = true; scene.add(s); return s; };
    const slope = (y) => -2.25 + (y / TALL) ** 2 * 1.1;
    this.net = sheet(WIDE * 2 + 0.1, TALL, 30, 12, (x, y) => [x, y + TALL / 2, slope(y + TALL / 2)]);
    sheet(WIDE * 2 + 0.1, 1.15, 20, 4, (x, y) => [x, TALL + 0.02, -0.575 + y]);
    for (const e of [-1, 1]) sheet(2.3, TALL, 8, 8, (x, y) => { const h = y + TALL / 2; const z = slope(h) * (x / 2.3 + 0.5); return [e * (WIDE + 0.05), h, z]; });
    this.rest = this.net.geometry.attributes.position.array.slice();
    this.hitAt = null;
    // The mark where a kick is aimed
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.19, 30), new THREE.MeshBasicMaterial({ color: '#ffc926', transparent: true, opacity: 0.95, depthTest: false }));
    this.mark.renderOrder = 8;
    this.mark.visible = false;
    scene.add(this.mark);
    this.sparks = new Sparks(scene, 160);
  }

  field(n) {
    if (this.made === n) return;
    this.made = n;
    const o = STAGES[n];
    this.o = o;
    const { stage } = this;
    stage.outdoors(`pen${n}`, o.light);
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => m.geometry?.dispose()); }
    const k = new Kit();
    // Mown in stripes
    for (let i = 0; i < 12; i += 1) k.quad('pitch', 0, 0, -3 + i * 5.5 + 2.75 - 3, 90, 5.5, { rx: -Math.PI / 2, c: i % 2 ? '#d9e6c8' : '#b4c99e' });
    k.quad('pitch', 0, -0.03, 10, 260, 260, { rx: -Math.PI / 2, c: '#a9bd94' });
    const c = '#f7f7f2';
    const y = 0.012;
    const across = (x, z, w) => k.quad('mark', x, y, z, w, 0.12, { rx: -Math.PI / 2, c });
    const along = (x, z, l) => k.quad('mark', x, y, z, 0.12, l, { rx: -Math.PI / 2, c });
    across(0, 0, 68); across(0, 5.5, 18.32); across(0, 16.5, 40.32); across(0, 52, 68);
    for (const x of [-9.16, 9.16]) along(x, 2.75, 5.5);
    for (const x of [-20.16, 20.16]) along(x, 8.25, 16.5);
    k.shape('mark', new THREE.CircleGeometry(0.13, 20), 0, y, SPOT, { rx: -Math.PI / 2, c });
    k.shape('mark', new THREE.RingGeometry(9.09, 9.21, 60, 1, -Math.PI + 0.926, Math.PI - 1.852), 0, y, SPOT, { rx: -Math.PI / 2, c, uv: [2, 2] });
    k.shape('mark', new THREE.RingGeometry(9.09, 9.21, 70), 0, y, 52, { rx: -Math.PI / 2, c, uv: [2, 2] });
    if (o.rows) {
      const night = o.light === NIGHT;
      const bright = night ? 1.05 : 0.9;
      const s = { rows: o.rows, bright, roof: o.rows > 5 };
      stand(k, 0, -8.5, 0, 74, s); stand(k, 0, 66, Math.PI, 74, { ...s, board: '#3fd0ff' }); stand(k, -38, 28, Math.PI / 2, 78, s); stand(k, 38, 28, -Math.PI / 2, 78, s);
      for (const [x, z] of [[-42, -14], [42, -14], [-42, 70], [42, 70]]) { k.cyl('metal', x, 15, z, 0.5, 30, { top: 0.3, c: '#8d939a', n: 10 }); k.box('metal', x * 0.98, 31, z, 6, 3.6, 0.5, { ry: Math.atan2(-x, 28 - z), c: '#3a3f46' }); if (o.light !== DAY) for (let i = 0; i < 12; i += 1) { const a = Math.atan2(-x, 28 - z); const u = ((i % 4) - 1.5) * 1.35; k.box('glow', x * 0.98 + Math.cos(a) * u + Math.sin(a) * 0.32, 30 + Math.floor(i / 4) * 1.05, z - Math.sin(a) * u + Math.cos(a) * 0.32, 0.95, 0.75, 0.06, { ry: a, c: '#f4f8ff', glow: 16, b: 0 }); } }
    } else {
      const r = rng(7);
      for (let i = 0; i < 26; i += 1) { const a = -1.9 + (i / 25) * 3.8 + Math.PI; k.box('shikun', Math.sin(a) * (58 + r() * 26), 7, 20 + Math.cos(a) * (52 + r() * 26), 14, 14 + r() * 8, 11, { ry: a, c: ['#e9e2d2', '#d9d2c4', '#efe6d4'][i % 3] }); }
      for (let i = 0; i < 30; i += 1) { const x = -44 + i * 3; k.box('metal', x, 1.3, -13, 0.08, 2.6, 0.08, { c: '#7d868c', b: 0 }); }
      k.box('metal', 0, 2.6, -13, 88, 0.07, 0.07, { c: '#7d868c', b: 0 }); k.box('metal', 0, 1.3, -13, 88, 0.05, 0.05, { c: '#7d868c', b: 0 });
      for (const x of [-12, -4, 4, 12]) { k.box('concrete', x, 0.35, -10.4, 6.6, 0.7, 0.9, { c: '#c9c4ba' }); }
    }
    this.world = stage.add(k, stage.scene, { cast: true });
    this.world.children.forEach((m) => { if (['crowd', 'concrete', 'metal'].includes(m.material.name)) m.castShadow = false; });
    // What is written behind the goal
    const words = o.rows ? [['פנדלים', '#ffc926'], [TEAM[n], '#ffffff'], ['יאללה אמיר', '#ffc926'], ['5 מול 5', '#ffffff']] : [];
    this.signs ??= [];
    for (const s of this.signs) s.removeFromParent();
    this.signs = words.map(([t, fg], i) => { const m = stage.sign([t], 8.6, 0.86, { px: 128, bg: '#121418', fg, sizes: [96], lit: o.light === DAY ? 1 : 1.4 }); m.position.set(-13.5 + i * 9, 0.52, -8.4); this.world.add(m); return m; });
    for (const m of this.shirts) m.color.set(o.shirt);
    stage.focus(0, 0, 6);
    if (stage.lens) stage.lens.out.uniforms.rush.value = 0;
  }

  /* ---- a match ---- */
  show(n) { this.set = null; this.menu = 0.001; this.field(n); this.phase = 'menu'; this.place(); this.ball.position.set(0.45, BALL, SPOT - 0.4); this.dressed(true); }

  // Only a keeper wears gloves.
  dressed(on) { for (const g of this.mitts) if (g.userData.root === this.me.root) g.visible = on; }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.field(set.level);
    this.dice = rng(set.seed);
    this.n = 0;
    this.score = {};
    this.goals = {};
    this.stops = {};
    this.marks = {};
    this.past = [];
    this.extra = 0;
    this.ended = 0;
    const many = set.solo ? 2 : set.players.length;
    this.many = many;
    this.each = set.solo ? 5 : [0, 0, 5, 4, 4][many];
    for (let i = 0; i < many; i += 1) { this.goals[i] = 0; this.stops[i] = 0; this.marks[i] = []; }
    this.later = new Map();
    this.phase = 'wait';
    this.setup();
  }

  go() { this.phase = 'aim'; this.time = 0; this.advise(); }

  get self() { return this.set.solo ? 0 : this.set.me; }

  // Whose foot and whose hands in kick number n
  who(n) { const { many } = this; const k = n % many; const round = Math.floor(n / many); return { kicker: k, keeper: many === 2 ? 1 - k : (k + 1 + (round % (many - 1))) % many }; }

  setup() {
    const w = this.who(this.n);
    Object.assign(this, w);
    this.role = w.kicker === this.self ? 'kick' : w.keeper === this.self ? 'keep' : 'see';
    this.shot = null;
    this.dive = null;
    this.result = null;
    this.t = 0;
    this.drag = null;
    this.hitAt = null;
    this.place();
    this.dressed(this.role === 'keep');
    this.eye = null;
    this.ball.position.set(0, BALL, SPOT);
    this.ball.rotation.set(0.4, 0.2, 0);
    this.sly = this.dice() < this.o.sly;
    this.aimAt = null;
    this.bend = 0;
    if (this.set.solo && this.role === 'keep') { // the rival has made up his mind, more or less
      const r = this.dice;
      const x = (r() < 0.12 ? 0.5 : 1.5 + r() * 1.75) * (r() < 0.5 ? -1 : 1);
      this.plan = { x, y: r() < 0.62 ? 0.25 + r() * 0.8 : 1.2 + r() * 1, hard: clamp(this.o.hard + (r() - 0.5) * 0.16, 0, 1), bend: (r() - 0.5) * 0.5, luck: [r() * 2 - 1, r() * 2 - 1], wait: 1.1 + r() * 1.3 };
    }
  }

  // Who stands where: Amir is always the one who plays here.
  place() {
    const mineKeeps = this.role === 'keep';
    this.kickMan = this.role === 'keep' ? this.other : this.me;
    this.keepMan = mineKeeps ? this.me : this.rival;
    this.other.root.visible = this.phase !== 'menu' && mineKeeps;
    this.rival.root.visible = !mineKeeps;
    this.me.root.visible = true;
    this.kickMan.root.position.set(-1.7, 0, SPOT + 3.4);
    this.kickMan.root.rotation.y = 0.46 + (this.kickMan === this.me ? 0 : Math.PI);
    this.keepMan.root.position.set(0, 0, 0.35);
    this.keepMan.root.rotation.y = this.keepMan === this.me ? Math.PI : 0;
    this.kickMan.to(STAND, 1);
    this.keepMan.to(READY, 1);
  }

  advise() {
    const s = this.set.level === 0 && this.n < 2;
    this.shell.hint(!s ? '' : this.role === 'kick' ? 'החליקו אל הפינה שבחרתם. מהר יותר, חזק יותר' : this.role === 'keep' ? 'החליקו לכיוון הזינוק ברגע הבעיטה' : '');
    if (this.role === 'see') this.shell.toast(`${this.shell.nameOf(this.kicker)} נגד ${this.shell.nameOf(this.keeper)}`);
  }

  /* ---- the finger ---- */
  onGoal(x, y) {
    const { camera, W, H } = this.stage;
    ray.setFromCamera(v2.set((x / W) * 2 - 1, 1 - (y / H) * 2), camera);
    const { origin: a, direction: d } = ray.ray;
    if (Math.abs(d.z) < 1e-4) return null;
    const k = -a.z / d.z;
    return k > 0 ? [a.x + d.x * k, a.y + d.y * k] : null;
  }

  down(t) { if ((this.role === 'kick' && this.phase === 'aim') || (this.role === 'keep' && !this.dive && /aim|run|fly/.test(this.phase))) this.drag = t; }

  move(t) {
    if (this.drag !== t) return;
    if (this.role === 'kick') { const g = this.onGoal(t.x, t.y); this.aimAt = g && t.y0 - t.y > this.stage.H * 0.03 ? [clamp(g[0], -4.4, 4.4), clamp(g[1], 0.12, 3.1)] : null; return; }
    // In goal the dive starts as soon as the finger has said where to.
    const dx = t.x - t.x0;
    const dy = t.y0 - t.y;
    if (Math.hypot(dx, dy) > Math.min(this.stage.W, this.stage.H) * 0.13) { this.drag = null; this.leap(dx, dy); }
  }

  up(t, lost) {
    if (this.drag !== t) return;
    this.drag = null;
    if (lost) return;
    if (this.role === 'keep') { this.leap(t.x - t.x0, t.y0 - t.y); return; }
    if (this.role !== 'kick' || this.phase !== 'aim') return;
    const g = this.onGoal(t.x, t.y);
    const now = performance.now();
    const late = t.path.filter((v) => now - v[2] < 200);
    const l = (t.y0 - t.y) / this.stage.H;
    if (!g || l < 0.06 || late.length < 2) { this.aimAt = null; return; }
    const ms = Math.max(16, late.at(-1)[2] - late[0][2]);
    const speed = Math.hypot(late.at(-1)[0] - late[0][0], late.at(-1)[1] - late[0][1]) / this.stage.H / (ms / 1000);
    // How much the way of the finger bows to one side
    const mid = t.path[Math.floor(t.path.length / 2)];
    const bow = ((mid[0] - t.x0) * (t.y - t.y0) - (mid[1] - t.y0) * (t.x - t.x0)) / (Math.hypot(t.x - t.x0, t.y - t.y0) ** 2 || 1);
    this.shoot({ x: clamp(g[0], -4.4, 4.4), y: clamp(g[1], 0.12, 3.1), hard: clamp((speed - 0.5) / 2.6, 0.12, 1), bend: clamp(bow * 3.2, -1, 1) });
  }

  key(code) {
    const { keys } = this.shell;
    if (this.role === 'keep') { const side = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0); if (side || code === 'ArrowUp' || code === 'Space') this.leap(side * 100, keys.has('ArrowDown') ? 10 : 60); return; }
    if (this.role === 'kick' && this.phase === 'aim' && code === 'Space') this.load2 = 0.0001;
  }

  keyUp(code) { if (code === 'Space' && this.load2 && this.role === 'kick' && this.phase === 'aim') { const a = this.aimAt || [0, 1]; this.shoot({ x: a[0], y: a[1], hard: clamp(this.load2, 0.15, 1), bend: 0 }); } this.load2 = 0; }

  shoot(s) {
    if (this.phase !== 'aim') return;
    this.shell.hint('');
    const luck = [Math.random() * 2 - 1, Math.random() * 2 - 1];
    const shot = kick(s, luck);
    if (!this.set.solo) this.shell.post({ t: 'kick', n: this.n, s: [shot.x, shot.y, shot.time, shot.bend].map((v) => +v.toFixed(3)) });
    this.strike(shot);
  }

  strike(shot) { this.shot = shot; this.phase = 'run'; this.t = -RUNUP - (this.role === 'kick' && !this.set.solo ? 0.25 : 0); this.aimAt = null; if (this.set.solo && this.role === 'kick') this.dive = guess(shot, this.o.wise, this.dice, this.set.level > 1 ? this.past : []); }

  leap(dx, dy) {
    if (this.dive || !/aim|run|fly/.test(this.phase)) return;
    const l = Math.hypot(dx, dy) || 1;
    const side = Math.abs(dx) < l * 0.3 ? 0 : Math.sign(dx);
    const up = clamp(dy / l, -0.4, 1);
    // From behind the goal, right on the screen is his right.
    const x = side * mix(3, 1.7, clamp(up, 0, 1) ** 2);
    this.dive = { x, y: clamp(0.5 + up * 1.75, 0.3, 2.35), at: this.phase === 'aim' ? -9 : this.t };
    if (!this.set.solo) this.shell.post({ t: 'dive', n: this.n, d: [this.dive.x, this.dive.y, Math.max(-3, this.dive.at)] });
    this.shell.hint('');
    this.shell.sound.play('turn');
    if (this.phase === 'aim') this.early = true;
  }

  /* ---- each moment ---- */
  tick(dt, live) {
    const { stage } = this;
    stage.sky.step(dt, 0);
    this.sparks.step(dt);
    this.wave(dt);
    if (this.menu) { this.menu += dt; this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0, menu: true }); this.look(dt); return; }
    if (!this.set) return;
    if (live) {
      if (this.phase === 'aim') {
        this.time += dt;
        if (this.role === 'kick') {
          if (this.load2) { this.load2 = Math.min(1, this.load2 + dt * 0.8); const s = (this.shell.keys.has('ArrowRight') ? 1 : 0) - (this.shell.keys.has('ArrowLeft') ? 1 : 0); const u = (this.shell.keys.has('ArrowUp') ? 1 : 0) - (this.shell.keys.has('ArrowDown') ? 1 : 0); this.aimAt = this.aimAt || [0, 1]; this.aimAt[0] = clamp(this.aimAt[0] + s * dt * 5, -4, 4); this.aimAt[1] = clamp(this.aimAt[1] + u * dt * 3, 0.12, 2.9); }
          if (this.time > TURN) this.shoot({ x: 0, y: 1, hard: 0.2, bend: 0 });
        } else if (this.set.solo) { if (this.time > this.plan.wait) this.strike(kick(this.sly && this.dive?.at < -5 ? { ...this.plan, x: -Math.sign(this.dive.x || 1) * Math.abs(this.plan.x) } : this.plan, this.plan.luck)); } else if (this.shell.gone(this.kicker) && this.shell.boss) { this.shell.post({ t: 'skip', n: this.n }); this.skip(); }
        const wait = this.later.get(this.n);
        if (wait) { this.later.delete(this.n); for (const [i, e] of wait) this.fact(i, e); }
      } else if (this.phase === 'run' || this.phase === 'fly') {
        // Without word from the keeper's side the ball takes its time.
        const hold = !this.set.solo && this.role !== 'keep' && !this.result && this.t > this.shot.time * 0.72;
        this.held = hold ? (this.held || 0) + dt : 0;
        this.t += dt * (hold ? 0.16 : 1);
        if (this.t >= 0 && this.phase === 'run') { this.phase = 'fly'; this.thump(); }
        if (this.phase === 'fly' && this.t >= this.shot.time) this.arrive();
      } else if (this.phase === 'after') { this.wait += dt; if (this.wait > 2.2) this.next(); }
      if (this.ended) { this.ended += dt; if (this.ended > 1.4 && this.ended < 50) { this.ended = 99; this.finish(); } }
    }
    this.bodies(dt);
    this.fly(dt);
    this.look(dt);
    this.mark.visible = this.role === 'kick' && this.phase === 'aim' && !!this.aimAt;
    if (this.mark.visible) { this.mark.position.set(this.aimAt[0], this.aimAt[1], 0.02); const bad = Math.abs(this.aimAt[0]) > WIDE - 0.1 || this.aimAt[1] > TALL - 0.1; this.mark.material.color.set(bad ? '#ff4a36' : '#ffc926'); this.mark.scale.setScalar(1 + (this.load2 || 0) * 0.9); }
    this.hud();
  }

  thump() { const s = this.shell.sound; this.shell.buzz(20); if (!s.ctx || s.muted) return; const t = s.ctx.currentTime; s.tone('sine', 150, 48, t, 0.14, 0.95); s.hiss(1500, 400, 0.8, t, 0.06, 0.5); }

  roar(v) { const s = this.shell.sound; if (!s.ctx || s.muted || !this.o.rows) return; const t = s.ctx.currentTime; for (let i = 0; i < 5; i += 1) s.hiss(500 + i * 170, 700 + i * 200, 0.5, t + i * 0.12, 0.49, 0.2 * v); }

  // The ball is at the line: whoever keeps the goal has the last word.
  arrive() {
    if (this.result) { this.settle(this.result); return; }
    if (this.set.solo || this.role === 'keep') {
      const r = { goal: inside(this.shot) && !saved(this.shot, this.dive), post: post(this.shot), out: !inside(this.shot) };
      if (!this.set.solo) this.shell.post({ t: 'res', n: this.n, g: r.goal ? 1 : 0, o: r.out ? 1 : 0, p: r.post ? 1 : 0 });
      this.settle(r);
    } else if (this.held > 3 || this.shell.gone(this.keeper)) this.settle({ goal: inside(this.shot), post: post(this.shot), out: !inside(this.shot) });
  }

  settle(r) {
    const { shell, kicker, keeper } = this;
    this.result = r;
    this.phase = 'after';
    this.wait = 0;
    this.marks[kicker].push(r.goal);
    if (r.goal) this.goals[kicker] += 1; else if (!r.out) this.stops[keeper] += 1;
    if (kicker === this.self) this.past.push(this.shot.x);
    const mine = this.role === 'kick' ? r.goal : this.role === 'keep' ? !r.goal : null;
    shell.pop(r.goal ? 'גול!' : r.post ? 'קורה!' : r.out ? 'החוצה' : 'הצלה!', 'big');
    if (mine) { shell.sound.play('medal'); this.roar(1); } else if (mine === false) shell.sound.play('stumble'); else shell.sound.play('help');
    if (r.goal) { this.hitAt = { x: this.shot.x, y: this.shot.y, t: 0, v: 1.35 - this.shot.time }; if (mine) { shell.flash(); this.sparks.burst({ x: this.shot.x, y: 1.6, z: 0.5 }, 60, ['#ffc926', '#ffffff', '#3fd0ff', '#ff6fb5'], { v: 5, up: 4, g: 6, life: 1.4, size: 0.06 }); } } else if (!r.out) { ballAt(this.shot, this.shot.time, p); this.sparks.burst(p, 8, ['#ffffff'], { v: 2, up: 1, life: 0.3, size: 0.05 }); this.back = { x: (Math.random() - 0.5) * 3 + Math.sign(this.shot.x) * 2.4, y: 2.4 + Math.random() * 1.6, z: 3.6 + Math.random() * 2 }; } else if (r.post) this.back = { x: Math.sign(this.shot.x) * -1.5, y: 1.4, z: 5.5 };
    this.from = { x: this.shot.x, y: this.shot.y };
    if (!this.set.solo && this.role === 'see') return;
  }

  skip() { this.marks[this.kicker].push(false); this.phase = 'after'; this.wait = 1; this.result = { out: true }; this.shot ??= null; }

  // Anything left to decide?
  over() {
    const { many, each } = this;
    const total = each * many;
    if (this.set.solo) {
      const k = (i) => Math.ceil((this.n - i) / 2); // kicks taken so far by each side
      const left = [Math.max(0, each - k(0)), Math.max(0, each - k(1))];
      const [a, b] = [this.goals[0], this.goals[1]];
      if (this.n < total) return a > b + left[1] || b > a + left[0];
      return this.n % 2 === 0 && (a !== b || this.n >= total + 10);
    }
    return this.n >= total;
  }

  next() {
    this.n += 1;
    if (this.over()) { if (!this.ended) { this.ended = 0.001; this.phase = 'end'; } return; }
    if (this.set.solo && this.n === this.each * 2) this.shell.toast('שוויון<b>עכשיו כל בעיטה קובעת</b>', 'ch', 2200);
    this.setup();
    this.phase = 'aim';
    this.time = 0;
    this.advise();
  }

  finish() {
    const me = this.self;
    const g = this.goals[me];
    const s = this.stops[me];
    if (!this.set.solo) { this.shell.finish({ ok: true, stars: 1, points: Math.min(2600, g * 200 + s * 250), v: g + s + g / 100, text: `${count(g, 'שער אחד', 'שערים')}, ${count(s, 'הצלה אחת', 'הצלות')}`, title: '', lines: [] }); return; }
    const o = this.goals[1];
    const ok = g > o;
    const stars = !ok ? 0 : g - o >= 3 ? 3 : g - o === 2 ? 2 : 1;
    this.shell.finish({ ok, stars, points: Math.min(2600, g * 200 + s * 250 + (ok ? 500 : 0)), title: ok ? `ניצחון ${g}:${o}` : g === o ? `תיקו ${g}:${o}` : `${TEAM[this.set.level]} ניצחו ${o}:${g}`, note: ok ? (this.set.level === 5 ? 'אלופי העולם. באמת.' : `הלאה: ${TEAM[this.set.level + 1]}.`) : 'בשער: לחכות לבעיטה ורק אז לזנק.', lines: [['שערים', g], ['הצלות', s], ['ספגתם', o]], v: g, text: `${g}` });
  }

  /* ---- bodies ---- */
  bodies(dt) {
    const { kickMan: k, keepMan: g } = this;
    const quick = Math.min(1, dt * 14);
    const mine = k === this.me;
    // The one who shoots
    if (this.phase === 'run' || (this.phase === 'fly' && this.t < 0.6) || (this.phase === 'after' && this.wait < 0.5)) {
      const u = clamp((this.t + RUNUP) / RUNUP, 0, 1);
      const w = this.phase === 'after' ? 1 : u;
      const x = mix(-1.7, -0.3, w);
      const z = mix(SPOT + 3.4, SPOT + 0.24, w) - (this.t > 0 ? Math.min(0.5, this.t * 1.4) : 0);
      k.root.position.set(x, 0, z);
      k.root.rotation.y = mix(0.46, 0.1, w) + (mine ? 0 : Math.PI);
      if (u < 0.8) { if (mine) { this.amir.animate(dt, { speed: 7, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0 }); this.me.now.set(this.amir.p); } else { this.step = (this.step || 0) + dt * 2.1; const c = Math.sin(this.step * 6.283); k.to({ pitch: 6, bend: 9, hipL: 22 + c * 40, hipR: 22 - c * 40, kneeL: 46 - c * 34, kneeR: 46 + c * 34, armL: -c * 40, armR: c * 40, elbL: 86, elbR: 86, wideL: 9, wideR: 9 }, quick); } } else if (this.t < -0.05) k.to(LOAD, Math.min(1, dt * 22)); else if (this.t < 0.07) k.to(HIT, Math.min(1, dt * 34)); else k.to(PAST, Math.min(1, dt * 16));
    } else if (this.phase === 'after' || this.phase === 'end') k.to(this.result?.goal ? JOY : SAD, Math.min(1, dt * 5)); else k.to(STAND, quick);
    // The one between the posts
    const d = this.dive;
    const t = this.phase === 'after' ? (this.shot ? this.shot.time + this.wait : 9) : this.phase === 'aim' ? 9 : this.t;
    if (d && t >= d.at && /run|fly|after|aim/.test(this.phase)) {
      const h = hands(d, t, q);
      const side = Math.sign(d.x) * (g === this.me ? -1 : -1);
      const lie = Math.abs(d.x) > 0.9;
      const high = clamp((d.y - 0.3) / 2, 0, 1);
      const down = smooth(1.05, 1.5, (t - d.at) / 0.62);
      // Feet stay behind, hands go ahead: the hips are about two thirds of the way.
      const reach = lie ? 1.62 : 0;
      g.root.position.x = h.x - Math.sign(d.x) * reach * h.k * (lie ? 0.78 : 0);
      g.root.position.y = lie ? Math.max(-0.62, (h.y - 0.92) * h.k * (1 - down) * 0.75 - down * 0.62 * (1 - h.k * 0) - (1 - high) * 0.34 * h.k) : (d.y > 1.7 ? Math.sin(clamp((t - d.at) / 0.8, 0, 1) * Math.PI) * 0.42 : 0);
      g.to(lie ? (side > 0 ? DIVES[high > 0.55 ? 1 : 0] : DIVES[high > 0.55 ? 3 : 2]) : d.y > 1.3 ? JUMP : READY, Math.min(1, dt * 15));
    } else if ((this.phase === 'after' && this.wait > 0.4) || this.phase === 'end') { g.to(this.result?.goal ? SAD : JOY, Math.min(1, dt * 5)); } else { const s = Math.sin(this.stage.clock * 5); g.root.position.set(s * 0.12, 0, 0.35); g.to(READY, quick); }
  }

  fly(dt) {
    const { ball, shot } = this;
    if (this.phase === 'fly') {
      ballAt(shot, this.t, p);
      ball.position.set(p.x, p.y, p.z);
      ball.rotation.x -= dt * 22; ball.rotation.z -= dt * shot.bend * 14;
    } else if (this.phase === 'after' && shot) {
      const t = this.wait;
      const r = this.result;
      if (r.goal) { const deep = 1.75 + (1.3 - shot.time) * 0.25; const k = 1 - Math.exp(-t * 11); ball.position.set(this.from.x, Math.max(BALL, this.from.y - Math.max(0, t - 0.12) ** 2 * 4.9), -deep * k + Math.max(0, t - 0.25) * 0.1); ball.rotation.x -= dt * Math.max(0, 12 - t * 14); } else if (this.back) { const b = this.back; ball.position.set(this.from.x + b.x * t, Math.max(BALL, this.from.y + b.y * t - 4.9 * t * t), 0.1 + b.z * t); ball.rotation.x += dt * 9; } else { ballAt(shot, shot.time + t, p); ball.position.set(p.x, Math.max(BALL, this.from.y + (this.from.y / shot.time) * 0.4 * t - 4.9 * t * t), Math.max(-7.8, p.z)); ball.rotation.x -= dt * 16; }
    } else if (this.phase === 'aim' || this.phase === 'run' || this.phase === 'wait') { ball.position.set(0, BALL, SPOT); this.back = null; }
  }

  wave(dt) {
    const h = this.hitAt;
    if (!h) { if (this.flat) return; this.flat = true; this.net.geometry.attributes.position.array.set(this.rest); this.net.geometry.attributes.position.needsUpdate = true; return; }
    this.flat = false;
    h.t += dt;
    const a = this.net.geometry.attributes.position;
    const s = (h.v * 0.95 * Math.exp(-h.t * 2.4) * Math.cos(h.t * 9) + 0.12 * Math.exp(-h.t)) * smooth(0, 0.09, h.t);
    for (let i = 0; i < a.count; i += 1) { const x = this.rest[i * 3] - h.x; const y = this.rest[i * 3 + 1] - h.y; a.array[i * 3 + 2] = this.rest[i * 3 + 2] - s * Math.exp(-(x * x + y * y) * 1.15); }
    a.needsUpdate = true;
    if (h.t > 3) this.hitAt = null;
  }

  look(dt) {
    const { camera, tall } = this.stage;
    camera.up.set(0, 1, 0);
    if (this.menu) {
      const a = 0.2 + Math.sin(this.menu * 0.15) * 0.12;
      this.me.root.position.set(0, 0, SPOT);
      this.me.root.rotation.y = Math.PI + a;
      this.rival.root.position.set(0, 0, 0.3); this.rival.root.rotation.y = 0; this.rival.to(READY, 1);
      const d = tall ? 5 : 4.2;
      camera.position.set(Math.sin(a) * d, 1.25, SPOT + Math.cos(a) * d);
      camera.lookAt(0, tall ? 1.15 : 1.02, SPOT);
      camera.fov = this.stage.fov(40, 28);
      return;
    }
    let from;
    let to;
    let fov;
    if (this.role === 'keep') { from = [0, tall ? 2.35 : 2.05, tall ? -3.6 : -3.3]; to = [0, tall ? 1.2 : 1.15, 6]; fov = this.stage.fov(tall ? 62 : 52, 62); } else { const push = this.phase === 'fly' || this.phase === 'after' ? smooth(0, 0.8, this.phase === 'after' ? 1 : this.t) : 0; from = [tall ? 0.5 : 0.95, tall ? 2.15 : 1.75, SPOT + (tall ? 5.4 : 4.4) - push * 2.4]; to = [0, tall ? 1.3 : 1.2, 0]; fov = this.stage.fov(tall ? 46 : 36, 33); }
    // Between the posts one looks through the net from behind, so it is left out.
    this.net.visible = this.role !== 'keep' || this.phase === 'after';
    this.eye ??= { p: new THREE.Vector3(...from), t: new THREE.Vector3(...to), f: fov };
    const k = Math.min(1, dt * 5);
    this.eye.p.lerp(v3.set(...from), k);
    this.eye.t.lerp(v3.set(...to), k);
    this.eye.f += (fov - this.eye.f) * k;
    camera.position.copy(this.eye.p);
    camera.lookAt(this.eye.t);
    camera.fov = this.eye.f;
  }

  hud() {
    const { shell, set } = this;
    const me = this.self;
    const dots = (l) => l.slice(-6).map((g) => (g ? '●' : '○')).join('');
    const role = { kick: '<b>אתם בועטים</b>', keep: '<b>אתם בשער</b>', see: 'צופים' }[this.role];
    const left = this.phase === 'aim' && this.role === 'kick' && this.time > TURN - 6 ? ` · ${Math.ceil(TURN - this.time)}` : '';
    if (set.solo) { shell.hud({ score: `${this.goals[0]}:${this.goals[1]}`, sub: `נגד ${TEAM[set.level]}`, goal: `${role}${left}` }); shell.board([[0, dots(this.marks[0]) || '–'], [1, `${dots(this.marks[1]) || '–'} ${TEAM[set.level]}`]]); } else { shell.hud({ score: this.goals[me] + this.stops[me], sub: 'שערים והצלות', goal: `${role}${left} · ${Math.min(this.n + 1, this.each * this.many)} מתוך ${this.each * this.many}` }); shell.board(set.players.map((u) => [u.i, this.goals[u.i] + this.stops[u.i]])); }
  }

  /* ---- friends ---- */
  at() { return [this.n, this.phase === 'aim' ? 0 : 1]; }

  moves() { /* everything that matters arrives as a fact */ }

  // What comes before its time is kept: the next kick, or the first one when the other side has begun a moment earlier.
  fact(i, e) {
    if (e.n < this.n || (e.n === this.n && this.phase === 'after')) return;
    if (e.n > this.n || this.phase === 'wait') { this.later.set(e.n, [...(this.later.get(e.n) || []), [i, e]]); return; }
    if (e.t === 'kick' && i === this.kicker && this.phase === 'aim' && Array.isArray(e.s)) { const [x, y, time, bend] = e.s.map(Number); this.strike({ x: clamp(x, -9, 9), y: clamp(y, BALL, 6), time: clamp(time, 0.4, 1), bend: clamp(bend, -1.5, 1.5) }); } else if (e.t === 'dive' && i === this.keeper && Array.isArray(e.d)) this.dive = { x: clamp(e.d[0], -3.2, 3.2), y: clamp(e.d[1], 0.2, 2.5), at: clamp(e.d[2], -9, 1.5) }; else if (e.t === 'res' && i === this.keeper) this.result = { goal: e.g === 1, out: e.o === 1, post: e.p === 1 }; else if (e.t === 'skip') this.skip();
  }

  bot(skill = 0.9) {
    let wait = 0;
    return () => {
      wait += 1;
      if (this.phase !== 'aim' && this.role === 'kick') { wait = 0; return; }
      if (this.role === 'kick' && wait > 35) { wait = 0; this.shoot({ x: (Math.random() < 0.5 ? -1 : 1) * (2.1 + Math.random() * 1.15), y: 0.3 + Math.random() * 1.7, hard: 0.45 + Math.random() * 0.35, bend: 0 }); }
      if (this.role === 'keep' && this.phase === 'fly' && !this.dive && this.t > 0.03 + (1 - skill) * 0.2) { const ok = Math.random() < 0.35 + skill * 0.55; const s = ok ? Math.sign(this.shot.x) : -Math.sign(this.shot.x); this.leap(Math.abs(this.shot.x) < 0.8 && ok ? 0 : s * 100, (this.shot.y - 0.5) * 60); }
    };
  }
}
const DIVES = [dive(1, 0.1), dive(1, 0.85), dive(-1, 0.1), dive(-1, 0.85)];
const ray = new THREE.Raycaster();
const v2 = new THREE.Vector2();
const v3 = new THREE.Vector3();

function football() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 512, 256);
  // Pentagons at the corners of an icosahedron, drawn point by point so that they are right on the ball
  const f = (1 + Math.sqrt(5)) / 2;
  const tops = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) tops.push([0, a, b], [a, b, 0], [b, 0, a]);
  tops.forEach((v) => { const l = Math.hypot(...v); v.forEach((_, i) => { v[i] /= l; }); });
  const d = g.getImageData(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 1) for (let x = 0; x < 512; x += 1) {
    const th = (y / 256) * Math.PI;
    const ph = (x / 512) * Math.PI * 2;
    const v = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    const s = tops.map((t) => t[0] * v[0] + t[1] * v[1] + t[2] * v[2]).sort((a, b) => b - a);
    const i = (y * 512 + x) * 4;
    if (s[0] > 0.945) { d.data[i] = 26; d.data[i + 1] = 27; d.data[i + 2] = 31; } else if (s[0] - s[1] < 0.012 || Math.abs(s[0] - 0.945) < 0.004) { d.data[i] = 178; d.data[i + 1] = 180; d.data[i + 2] = 182; }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function netting() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#f4f4f0'; g.lineWidth = 7;
  g.strokeRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export { COLOURS, mat };
