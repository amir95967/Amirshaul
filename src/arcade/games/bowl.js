// Bowling: ten pins that really fall. The physics runs at 120 steps a second.
import RAPIER from '@dimforge/rapier3d-compat';
import { COLOURS, Glide, PALETTE, seat, Kit, Sparks, THREE, clamp, flick, mat, mix, plane, rng, smooth, tag } from '../stage.js';
import { breathe } from '../../game/mats.js';
import { Hum } from '../noise.js';

const FAR = -18.29; // the first pin
const GAP = 0.3048;
const SIDE = 0.525; // half a lane
const GUTTER = 0.24;
const BALL = 0.1085;
const NEXT = 2.35; // from one lane to the next
const SPOTS = [];
for (let r = 0; r < 4; r += 1) for (let i = 0; i <= r; i += 1) SPOTS.push([(i - r / 2) * GAP, FAR - r * GAP * 0.866]);
const FULL = 1023;
const LEAVES = [[7, 8, 9], [2, 4, 5], [6, 3], [1, 3, 4, 6], [9, 5, 8], [6, 9]];
// goal: what one star, two and three take
const STAGES = [
  { frames: 5, rails: true, goal: [35, 60, 85], colour: '#ffc926' },
  { spares: true, frames: 6, goal: [40, 70, 100], colour: '#3fd0ff' },
  { frames: 6, half: 0.37, goal: [40, 70, 100], colour: '#ff6fb5' },
  { frames: 6, sway: 0.3, goal: [40, 70, 100], colour: '#8f7bff' },
  { frames: 7, mass: 2.3, goal: [50, 80, 115], colour: '#6fe07a' },
  { frames: 10, goal: [80, 120, 160], colour: '#ff5a3c' },
];
const PIN = [[0, 0], [0.0255, 0], [0.036, 0.012], [0.05, 0.055], [0.0585, 0.1], [0.0605, 0.12], [0.058, 0.15], [0.0445, 0.195], [0.0305, 0.225], [0.024, 0.248], [0.0235, 0.262], [0.0265, 0.29], [0.0315, 0.32], [0.0323, 0.34], [0.029, 0.36], [0.02, 0.375], [0, 0.381]];
const MID = 0.145; // the height of a pin's own middle

// The score as everybody knows it. rolls: one list per round
export function tally(frames, many) {
  const flat = [];
  const first = [];
  frames.forEach((f) => { first.push(flat.length); flat.push(...f); });
  let total = 0;
  const out = [];
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    const a = first[i];
    const last = i === many - 1;
    let s = f.reduce((x, y) => x + y, 0);
    if (!last) { if (f[0] === 10) s += (flat[a + 1] || 0) + (flat[a + 2] || 0); else if (f.length > 1 && s === 10) s += flat[a + 2] || 0; }
    total += s;
    out.push(total);
  }
  return { total, out };
}

class Alley {
  constructor(o) {
    const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.w = w;
    w.timestep = 1 / 120;
    const half = o.half || SIDE;
    this.half = half;
    const wall = (x, y, z, a, b, c, f = 0.3, e = 0.2) => w.createCollider(RAPIER.ColliderDesc.cuboid(a, b, c).setTranslation(x, y, z).setFriction(f).setRestitution(e));
    wall(0, -0.2, -8.2, half, 0.2, 9.4, 0.12, 0.1); // lane
    wall(0, -0.2, -18.55, SIDE, 0.2, 0.95, 0.35, 0.3); // the deck the pins stand on
    for (const s of [-1, 1]) {
      const g = SIDE + GUTTER - half;
      wall(s * (half + g / 2), -0.3, -8.2, g / 2, 0.21, 9.4, 0.2);
      wall(s * (SIDE + GUTTER / 2), -0.3, -18.55, GUTTER / 2, 0.21, 0.95, 0.2);
      wall(s * (SIDE + GUTTER + 0.1), 0.1, -8.6, 0.1, 0.2, 9.8, 0.2);
      wall(s * (SIDE + GUTTER + 0.1), 0.5, -18.9, 0.1, 0.8, 1.6, 0.25, 0.45);
      if (o.rails) wall(s * (half + 0.05), 0.06, -8.6, 0.04, 0.14, 9, 0.05, 0.6);
    }
    wall(0, -0.55, -20.6, 1.1, 0.1, 1.2, 1, 0);
    wall(0, 0.4, -21.3, 1.1, 1, 0.1, 0.6, 0.05);
    wall(0, 1.5, -19.2, 1.1, 0.1, 1.8, 0.3, 0.1);
    this.ball = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, BALL, 0).setCcdEnabled(true).setAngularDamping(0.05).setLinearDamping(0.01));
    const m = o.mass || 6.4;
    w.createCollider(RAPIER.ColliderDesc.ball(BALL).setMass(m).setFriction(0.18).setRestitution(0.08), this.ball);
    this.ball.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    const hull = (from, to) => { const p = []; for (const [r, y] of PIN) if (y >= from && y <= to && r > 0) for (let i = 0; i < 10; i += 1) p.push(Math.cos(i * 0.628) * r, y - MID, Math.sin(i * 0.628) * r); return new Float32Array(p); };
    const low = hull(0, 0.262);
    const high = hull(0.225, 0.376);
    this.pins = SPOTS.map(() => {
      const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(true).setAngularDamping(0.45).setLinearDamping(0.05));
      w.createCollider(RAPIER.ColliderDesc.convexHull(low).setMass(1.18).setFriction(0.34).setRestitution(0.52), b);
      w.createCollider(RAPIER.ColliderDesc.convexHull(high).setMass(0.36).setFriction(0.34).setRestitution(0.5), b);
      return b;
    });
    this.o = o;
    this.up = 0;
    this.t = 0;
    this.rack(FULL);
  }

  // Puts pins up. Those that stand keep the place they were moved to.
  rack(mask, keep) {
    this.up = mask;
    this.pins.forEach((b, i) => {
      const on = mask & (1 << i);
      const p = b.translation();
      const [x, z] = SPOTS[i];
      b.setEnabled(!!on);
      b.setTranslation({ x: keep && on ? clamp(p.x, x - 0.15, x + 0.15) : x, y: on ? MID : -5, z: keep && on ? clamp(p.z, z - 0.15, z + 0.15) : z }, true);
      b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.sleep();
    });
    this.home = this.pins.map((b) => b.translation().x);
    this.loose = !this.o.sway;
  }

  hold(x) { const { ball } = this; ball.setBodyType(RAPIER.RigidBodyType.Fixed, true); ball.setTranslation({ x, y: BALL, z: 0 }, true); ball.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); this.live = false; }

  roll({ x, v, a, spin }) {
    const { ball } = this;
    ball.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    ball.setTranslation({ x, y: BALL + 0.002, z: 0 }, true);
    ball.setLinvel({ x: Math.sin(a) * v, y: 0, z: -Math.cos(a) * v }, true);
    ball.setAngvel({ x: (-v / BALL) * 0.6, y: 0, z: -spin * 14 }, true);
    this.spin = spin;
    this.live = true;
    this.t = 0;
    this.hits = 0;
  }

  // Where a rack that slides from side to side is at a moment.
  shift(t) { return this.o.sway ? Math.sin(t * 1.15) * this.o.sway : 0; }

  step(clock) {
    const p = this.ball.translation();
    if (this.live) {
      this.t += 1 / 120;
      const k = p.z < -0.5 && p.z > FAR + 0.3 && Math.abs(p.x) < this.half && p.y > BALL - 0.02 ? smooth(-5, -15, p.z) : 0;
      // The dry end of the lane lets a spinning ball bite.
      if (k) this.ball.applyImpulse({ x: this.spin * k * this.ball.mass() * 1.95 * this.w.timestep, y: 0, z: 0 }, true);
      if (!this.loose && p.z < FAR + 1) { this.loose = true; const v = (this.shift(clock + 0.01) - this.shift(clock)) * 100 * 0.35; this.pins.forEach((b, i) => { if (this.up & (1 << i)) b.setLinvel({ x: v * 0.3, y: 0, z: 0 }, true); }); }
    }
    if (!this.loose) { const x = this.shift(clock); this.pins.forEach((b, i) => { if (this.up & (1 << i)) { b.setTranslation({ x: this.home[i] + x, y: MID, z: b.translation().z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); } }); }
    this.w.step();
  }

  // Which pins still stand.
  standing() {
    let m = 0;
    this.pins.forEach((b, i) => { if (!(this.up & (1 << i))) return; const q = b.rotation(); const p = b.translation(); const up = 1 - 2 * (q.x * q.x + q.z * q.z); if (up > 0.86 && p.y > MID - 0.04 && p.y < MID + 0.1) m |= 1 << i; });
    return m;
  }

  get still() { return this.pins.every((b, i) => { if (!(this.up & (1 << i)) || b.isSleeping()) return true; const v = b.linvel(); const w = b.angvel(); return b.translation().y < -0.2 || v.x * v.x + v.y * v.y + v.z * v.z + (w.x * w.x + w.y * w.y + w.z * w.z) * 0.02 < 0.004; }); }

  free() { this.w.free(); }
}
const bits = (m) => { let n = 0; for (; m; m &= m - 1) n += 1; return n; };

export default class Bowl {
  constructor(stage, shell) { Object.assign(this, { stage, shell, cap: 150, clock: 0, pads: [{ id: 'throw', label: 'זריקה', side: 'r', gauge: true, all: true }] }); this.rumble = new Hum(shell.sound, 'roll'); }

  async load() {
    const { stage } = this;
    await Promise.all([RAPIER.init(), stage.indoors('hall', 0.55), stage.load(['lane', 'oak', 'paint', 'metal', 'canvas'])]);
    stage.haze('#07080c', 0.006);
    stage.scene.background = new THREE.Color('#050507');
    const lane = mat('lane');
    lane.transparent = stage.level > 0;
    lane.opacity = stage.level ? 0.9 : 1;
    lane.roughness = 0.5;
    this.room();
    this.things();
    this.amir = await stage.man('college');
    this.sparks = new Sparks(stage.scene, 80);
    this.alley = new Alley(STAGES[0]);
  }

  /* ---- the hall ---- */
  room() {
    const { stage } = this;
    const k = new Kit(); // seen in the polished floor as well
    const f = new Kit();
    const lanes = [-3, -2, -1, 0, 1, 2, 3];
    for (const n of lanes) {
      const x = n * NEXT;
      if (n) f.quad('lane', x, 0, -9.3, SIDE * 2, 18.6, { rx: -Math.PI / 2, uv: [1, 18.6] });
      f.quad('lane', x, 0.001, -18.55, SIDE * 2, 1.9, { rx: -Math.PI / 2, uv: [1, 1.9] });
      // Arrows and dots that help to aim
      for (let i = -3; i <= 3; i += 1) f.shape('mark', new THREE.ConeGeometry(0.035, 0.16, 3), x + i * 0.13, 0.002, -4.6 + Math.abs(i) * -0.0 - (3 - Math.abs(i)) * 0.24, { rx: -Math.PI / 2, s: [1, 1, 0.02], c: '#3a1a08' });
      for (let i = -3; i <= 3; i += 1) if (i) f.cyl('mark', x + i * 0.13, 0.002, -2.1, 0.014, 0.002, { c: '#3a1a08', n: 10 });
      f.box('gloss', x, -0.001, 0.05, SIDE * 2, 0.006, 0.05, { c: '#121212', b: 0 });
      for (const s of [-1, 1]) {
        if (n) this.gutter(f, x + s * (SIDE + GUTTER / 2), GUTTER);
        // Between two lanes: a flat cover with a strip of light
        f.box('gloss', x + s * (NEXT / 2 - 0.2), 0.01, -9.2, 0.4, 0.09, 18.8, { c: '#15161a', b: 0.02 });
        k.box('gloss', x + s * (NEXT / 2 - 0.04), 0.6, -19, 0.1, 1.4, 1.9, { c: '#1c1e23', b: 0.01 });
      }
      f.box('glow', x + NEXT / 2, 0.062, -9.2, 0.035, 0.012, 18.4, { c: '#ff8a1e', glow: 2.4, b: 0 });
      // The dark pit, and the light above the pins
      k.box('paint', x, 0.6, -20.7, NEXT, 2.6, 0.1, { c: '#0b0b0d', b: 0 });
      k.box('paint', x, -0.4, -20, NEXT, 0.1, 1.5, { c: '#0b0b0d', b: 0 });
      k.box('glow', x, 1.18, -18.3, 1.05, 0.03, 0.12, { c: '#fff2dc', glow: 9, b: 0 });
      // Rails for the ceiling lamps
      k.box('glow', x, 3.92, -7, 0.06, 0.03, 9, { c: '#cfe0ff', glow: 3.2, b: 0 });
      k.box('glow', x, 3.92, 4.5, 0.06, 0.03, 5, { c: '#ffd9a6', glow: 3, b: 0 });
    }
    // The long board over the pins
    k.box('paint', 0, 2.05, -17.95, NEXT * 7, 1.75, 0.16, { c: '#121317', b: 0 });
    k.box('glow', 0, 1.2, -17.86, NEXT * 7, 0.04, 0.03, { c: '#ffc926', glow: 5, b: 0 });
    k.box('glow', 0, 2.92, -17.86, NEXT * 7, 0.04, 0.03, { c: '#ffc926', glow: 5, b: 0 });
    k.box('paint', 0, 4.05, -7, 24, 0.12, 30, { c: '#0c0d10', b: 0 });
    k.box('paint', 0, 3.5, -17.9, 24, 1.2, 0.1, { c: '#0c0d10', b: 0 });
    for (const s of [-1, 1]) {
      k.box('brick', s * 8.4, 2, -7, 0.2, 4.2, 30, { c: '#5a4a48' });
      for (let z = -16; z < 7; z += 3.2) { k.box('glow', s * 8.27, 2, z, 0.02, 3, 0.05, { c: z % 2 ? '#ff4fa0' : '#ff8a1e', glow: 4, b: 0 }); }
    }
    // Where the players stand and sit
    f.quad('oak', 0, -0.002, 4.6, 17, 9.1, { rx: -Math.PI / 2, uv: [17 / 0.6, 9.1 / 0.6] });
    for (const n of [-1.5, 1.5]) {
      const x = n * NEXT;
      k.box('gloss', x, 0.32, 1.7, 0.62, 0.5, 1.7, { c: '#1b1d22', b: 0.12 });
      k.box('metal', x, 0.6, 1.7, 0.42, 0.05, 1.5, { c: '#8d949c', b: 0.02 });
      k.box('glow', x, 0.12, 1.7, 0.64, 0.02, 1.72, { c: '#ffc926', glow: 3, b: 0 });
      ['#c21f2c', '#1c4fc4', '#1f9a5a', '#e9a512', '#6b2bb0'].forEach((c, i) => k.ball('gloss', x + (i % 2 ? 0.1 : -0.1), 0.71, 1.1 + i * 0.3, BALL, BALL, BALL, { c, n: 22 }));
      k.box('gloss', x, 2.95, -0.2, 2.1, 1.15, 0.07, { c: '#0c0d10', b: 0.03 });
      for (const q of [-0.6, 0.6]) k.cyl('metal', x + q, 3.75, -0.2, 0.02, 0.6, { n: 6, c: '#5c6167' });
    }
    for (const x of [-5.6, -2.4, 2.4, 5.6]) { k.box('canvas', x, 0.26, 6.6, 2, 0.4, 0.75, { c: '#c0392b', b: 0.1 }); k.box('canvas', x, 0.72, 6.95, 2, 0.7, 0.18, { c: '#c0392b', b: 0.08 }); }
    this.f = stage.add(f);
    this.k = stage.add(k);
    this.under(this.k);
    // Pictures over the pins
    const sign = stage.sign(['סטרייק', 'באולינג · תל אביב'], 7.6, 1.5, { px: 230, bg: '', fg: '#ffc926', sizes: [170, 46], lit: 2.1 });
    sign.position.set(0, 2.06, -17.86);
    stage.scene.add(sign);
    for (const s of [-1, 1]) { const m = stage.sign(['X  X  X'], 3.2, 1, { px: 200, bg: '', fg: '#ff4fa0', sizes: [150], lit: 2 }); m.position.set(s * 5.8, 2.06, -17.86); stage.scene.add(m); }
    const warm = new THREE.SpotLight('#fff0dc', 95, 14, 0.62, 0.6, 1.4);
    warm.position.set(0, 3.9, -14.6); warm.target.position.set(0, 0, -18.7);
    const over = new THREE.SpotLight('#dfe8ff', 120, 16, 0.75, 0.8, 1.5);
    over.position.set(0.6, 3.8, 2.4); over.target.position.set(0, 0, -1.6);
    for (const l of [warm, over]) { l.castShadow = true; l.shadow.mapSize.setScalar([512, 1024, 1024][stage.level]); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.01; l.shadow.camera.near = 0.5; l.shadow.camera.far = 14; stage.scene.add(l, l.target); }
    const mid = new THREE.PointLight('#ffd9b0', 16, 14, 1.4);
    mid.position.set(0, 3.4, -8);
    stage.scene.add(mid);
  }

  // Half a pipe beside the lane.
  gutter(k, x, w) {
    const a = k.part('gloss');
    const n = 8;
    const base = a.p.length / 3;
    for (let i = 0; i <= n; i += 1) { const t = Math.PI * (i / n); const nx = Math.cos(t); const ny = Math.sin(t); for (const z of [0, -18.6]) { a.p.push(x - (nx * w) / 2, -0.005 - ny * 0.085, z); a.n.push(nx * 0.8, ny, 0); a.t.push(0, 0); a.c.push(0.028, 0.03, 0.038); } }
    for (let i = 0; i < n; i += 1) { const q = base + i * 2; a.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }

  // The same things once more below the floor, for its polish.
  under(g) {
    if (!this.stage.level) return;
    const up = new THREE.Group();
    for (const m of g.children) { const c = new THREE.Mesh(m.geometry, m.material); c.position.copy(m.position); c.scale.copy(m.scale); c.rotation.copy(m.rotation); up.add(c); }
    up.scale.y = -1;
    this.stage.scene.add(up);
  }

  things() {
    const { scene } = this.stage;
    // Pins: 10 for each of the four who may play, and the same below the floor
    const line = new THREE.SplineCurve(PIN.map(([r, y]) => new THREE.Vector2(r, y - MID)));
    const turned = (up, round) => new THREE.LatheGeometry(line.getPoints(up).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), round);
    const lathe = turned(...[[20, 14], [30, 20], [44, 28]][this.stage.level]);
    const c = [];
    const { position } = lathe.attributes;
    for (let i = 0; i < position.count; i += 1) { const y = position.getY(i) + MID; const red = (y > 0.243 && y < 0.254) || (y > 0.262 && y < 0.273); c.push(...(red ? [0.72, 0.02, 0.03] : y < 0.012 ? [0.4, 0.38, 0.34] : [0.93, 0.91, 0.86])); }
    lathe.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const skin = breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0 }));
    this.pins = new THREE.InstancedMesh(lathe, skin, 70);
    this.pins.castShadow = true; this.pins.receiveShadow = true; this.pins.frustumCulled = false;
    scene.add(this.pins);
    this.balls = PALETTE.map((colour, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(BALL, 40, 28), breathe(new THREE.MeshStandardMaterial({ map: marble(colour, i), roughness: 0.08, metalness: 0.05, envMapIntensity: 2.2 }))); m.castShadow = true; m.visible = false; scene.add(m); return m; });
    if (this.stage.level) {
      const g = new THREE.Group();
      this.pins2 = new THREE.InstancedMesh(turned(18, 12), skin, 70); // only seen in the shine of the floor
      this.pins2.instanceMatrix = this.pins.instanceMatrix;
      this.pins2.frustumCulled = false;
      this.ball2 = new THREE.Mesh(this.balls[0].geometry, this.balls[0].material);
      g.add(this.pins2, this.ball2);
      g.scale.y = -1;
      scene.add(g);
    }
    // The bar that sweeps the fallen away
    const b = new Kit();
    b.box('gloss', 0, 0.1, 0, SIDE * 2 + GUTTER * 1.6, 0.2, 0.05, { c: '#ffc926', b: 0.01 });
    for (const s of [-1, 1]) b.box('metal', s * 0.68, 0.7, 0.02, 0.05, 1.2, 0.05, { c: '#777d85' });
    this.bar = this.stage.add(b);
    this.bar.visible = false;
    // Dots ahead of the ball
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.016, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc926', transparent: true, opacity: 0.85, depthWrite: false }), 14);
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    scene.add(this.dots);
    // The two screens above the players
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 560;
    this.paper = cv.getContext('2d');
    this.screen = new THREE.CanvasTexture(cv);
    this.screen.colorSpace = THREE.SRGBColorSpace;
    for (const n of [-1.5, 1.5]) { const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: this.screen })); m.scale.set(2, 1.08, 1); m.position.set(n * NEXT, 2.95, -0.16); scene.add(m); }
  }

  // The lane of this stage: how wide it is, with rails or without.
  lane(o) {
    if (this.mine) { this.stage.scene.remove(this.mine); this.mine.traverse((m) => m.geometry?.dispose()); }
    const k = new Kit();
    const half = o.half || SIDE;
    k.quad('lane', 0, 0, -8.8, half * 2, 17.6, { rx: -Math.PI / 2, uv: [half / SIDE, 17.6] });
    const g = SIDE + GUTTER - half;
    for (const s of [-1, 1]) {
      this.gutter(k, s * (half + g / 2), g);
      if (o.rails) { for (const y of [0.09, 0.19]) k.cyl('chrome', s * (half + 0.04), y, -8.9, 0.018, 17.6, { rx: Math.PI / 2, n: 10, c: o.colour }); for (let z = -0.6; z > -17.6; z -= 2.1) k.cyl('metal', s * (half + 0.06), 0.06, z, 0.014, 0.24, { n: 8, c: '#7d838a' }); }
    }
    this.mine = this.stage.add(k);
  }

  /* ---- playing ---- */
  show(n) { this.set = null; this.o = STAGES[n]; this.lane(this.o); this.start(this.o); this.balls[0].visible = true; this.x = 0.12; this.phase = 'menu'; this.at0 = 0; this.paperwork(); this.bar.visible = false; }

  start(o) { this.alley.free(); this.alley = new Alley(o); this.alley.hold(0); this.x = 0; this.clock = 0; this.past = 0; }

  begin(set) {
    this.set = set;
    this.o = STAGES[set.level];
    this.lane(this.o);
    this.start(this.o);
    this.frames = [];
    this.n = 0;
    this.pts = 0;
    this.strikes = 0;
    this.spares = 0;
    this.dice = rng(set.seed);
    this.others = set.players.filter((p) => !p.me).map((p, i) => ({ i: p.i, name: p.name, lane: [-1, 1, 2][i], mask: FULL, score: 0, frame: 1, ball: null, tag: tag(this.stage.scene, p.name, COLOURS[p.i]) }));
    for (const c of this.tags || []) c.removeFromParent();
    this.tags = this.others.map((q) => q.tag);
    for (const q of this.others) { q.tag.position.set(q.lane * NEXT, 1.55, -15); q.tag.scale.multiplyScalar(1.7); }
    this.balls.forEach((b) => { b.visible = false; });
    this.mineBall = this.balls[set.solo ? 0 : seat(set.me)];
    if (this.ball2) this.ball2.material = this.mineBall.material;
    this.mineBall.visible = true;
    this.phase = 'wait';
    this.over = null;
    this.frame();
  }

  go() { this.phase = 'aim'; if (!this.last) this.shell.hint('גררו את הכדור לצדדים, ואז החליקו קדימה כדי לזרוק'); else this.shell.hint(''); }

  // A new round: all the pins, or the ones left for a spare.
  frame() {
    this.roll = [];
    const mask = this.o.spares ? LEAVES[(this.n + Math.floor(this.dice() * 6)) % 6].reduce((m, i) => m | (1 << i), 0) : FULL;
    this.alley.rack(mask);
    this.left = mask;
    this.alley.hold(this.x);
    this.paperwork();
  }

  get score() { return this.o.spares ? this.pts : tally(this.frames.concat(this.roll.length ? [this.roll] : []), this.o.frames).total; }

  // A swipe becomes a throw.
  down(t) { if (this.phase === 'aim') { this.drag = t; t.from = this.x; } }

  move(t) {
    if (this.phase !== 'aim' || this.drag !== t) return;
    const dy = t.y0 - t.y;
    // Up to the moment it goes forward, the ball follows the finger sideways.
    if (dy < this.stage.H * 0.05) this.x = clamp(t.from + ((t.x - t.x0) / this.stage.W) * (this.stage.tall ? 1.35 : 2.7), -this.reach, this.reach); else t.fixed = true;
  }

  get reach() { return (this.o.half || SIDE) - BALL - 0.01; }

  up(t, lost) {
    if (this.drag !== t) return;
    this.drag = null;
    if (lost || this.phase !== 'aim') return;
    const { a, b, up, far } = flick(t, this.stage.H, 140);
    // Any push forward throws, a slow one too. Only a ball that was not pushed stays.
    if (far < 0.045 || up < -0.1) { if (Math.hypot(t.x - t.x0, t.y - t.y0) < 9) this.shell.hint('החליקו קדימה כדי לזרוק, או לחצו על זריקה'); return; }
    const z = t.path.find((p) => p[1] <= t.y0 - this.stage.H * 0.02) || t.path[0];
    const whole = Math.atan2(b[0] - z[0], Math.max(8, z[1] - b[1]));
    const end = Math.atan2(b[0] - a[0], Math.max(8, a[1] - b[1]));
    this.throw({ x: this.x, v: clamp(5.8 + Math.max(0, up) * 1.7, 6, 10.6), a: clamp(whole * 0.13, -0.075, 0.075), spin: clamp((end - whole) * 2.4, -1, 1) });
  }

  key(code) {
    if (this.phase !== 'aim') return;
    if (code === 'Space' || code === 'ArrowUp') { this.power = 0; this.turn = 0; }
  }

  // A short press throws at a medium speed; the longer it is held, the harder.
  keyUp(code) { if ((code === 'Space' || code === 'ArrowUp') && this.power !== undefined && this.phase === 'aim') { this.throw({ x: this.x, v: 7 + this.power * 3.6, a: (this.turn || 0) * 0.05, spin: (this.turn || 0) * -0.35 }); } this.power = undefined; }

  press(id) { if (id === 'throw') this.key('Space'); }

  release(id) { if (id === 'throw') this.keyUp('Space'); }

  throw(o) {
    this.x = o.x;
    this.alley.roll(o);
    this.phase = 'roll';
    this.wait = 0;
    this.shell.hint('');
    this.shell.sound.play('land');
    this.last = o;
    this.quiet = 0;
    this.bang = 0;
  }

  tick(dt, live) {
    const { alley, shell } = this;
    this.past += dt;
    let n = 0;
    while (this.past > 1 / 120 && n < 8) { this.past -= 1 / 120; this.clock += 1 / 120; alley.step(this.clock); n += 1; }
    if (this.past > 0.05) this.past = 0;
    this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0, menu: true });
    if (this.phase === 'menu') { this.draw(dt); this.look(dt); return; }
    if (live && this.phase === 'aim') {
      const s = (shell.keys.has('ArrowRight') ? 1 : 0) - (shell.keys.has('ArrowLeft') ? 1 : 0) + (shell.axis?.[0] || 0);
      if (this.power !== undefined) { this.power = Math.min(1, this.power + dt * 1.1); this.turn = clamp((this.turn || 0) + s * dt * 1.6, -1, 1); } else this.x = clamp(this.x + s * dt * 0.5, -this.reach, this.reach);
      alley.hold(this.x);
      this.auto?.();
    }
    if (this.phase === 'roll') {
      this.wait += dt;
      const p = alley.ball.translation();
      const v = alley.ball.linvel();
      const speed = Math.hypot(v.x, v.z);
      if (p.y > -0.05 && p.z > FAR - 1.4) this.rumble.set(130 + speed * 24, 0.12 + speed * 0.018); else this.rumble.quiet();
      // Every pin that starts to move is heard.
      let moving = 0;
      alley.pins.forEach((b, i) => { if (alley.up & (1 << i)) { const w = b.linvel(); if (Math.hypot(w.x, w.y, w.z) > 0.7) moving += 1; } });
      if (moving > this.bang) { for (let i = this.bang; i < Math.min(moving, this.bang + 3); i += 1) this.clack(0.5 + Math.random() * 0.5, i * 0.02); if (!this.bang) { shell.buzz(25); this.crash = this.wait; } this.bang = moving; }
      const past = p.z < FAR - 1.3 || p.y < -0.25 || (speed < 0.1 && this.wait > 1);
      if (past || this.wait > 9) { this.quiet += dt; if ((this.quiet > 0.75 && alley.still && this.wait > 1.6) || this.quiet > 3.4) this.count(); }
    } else this.rumble.quiet();
    if (this.phase === 'sweep') { this.wait += dt; if (this.wait > 1.15 && !this.swept) { this.swept = true; if (this.fresh) this.frame(); else { alley.rack(this.left, true); alley.hold(this.x); } } if (this.wait > 1.9) { this.bar.visible = false; if (this.over) { if (this.wait > 2.6) this.finish(); } else this.phase = 'aim'; } }
    this.draw(dt);
    this.look(dt);
    this.sparks.step(dt);
    if (this.set) this.hud();
  }

  clack(vol, wait = 0) { const s = this.shell.sound; if (!s.ctx || s.muted) return; const t = s.ctx.currentTime + wait; const f = 780 + Math.random() * 700; s.tone('triangle', f, f * 0.55, t, 0.07, 0.3 * vol); s.hiss(2600 + Math.random() * 1500, 900, 1.3, t, 0.09, 0.42 * vol); }

  // The throw is over: count what fell.
  count() {
    const { alley, shell } = this;
    const stand = alley.standing();
    const fell = bits(this.left) - bits(stand);
    const first = !this.roll.length;
    this.left = stand;
    this.roll.push(fell);
    const sum = this.roll.reduce((a, b) => a + b, 0);
    const lastFrame = this.n === this.o.frames - 1;
    let done;
    if (this.o.spares) {
      done = true;
      const all = !stand;
      this.pts += all ? 20 : fell * 3;
      if (all) { this.spares += 1; this.cheer('ספייר!', 1); } else shell.toast(fell ? `${fell} נפלו` : 'החטאה');
    } else {
      const ten = lastFrame && this.roll.length < 3 && (this.roll[0] === 10 || (this.roll.length === 2 && sum === 10));
      const strike = fell === 10 && (first || (lastFrame && (this.roll.at(-2) === 10 || (this.roll.length === 3 && this.roll[0] + this.roll[1] === 10))));
      if (strike) { this.strikes += 1; this.cheer(this.strikes > 1 && this.streak ? ['סטרייק!', 'דאבל!', 'טורקי!'][Math.min(2, this.streak)] : 'סטרייק!', 2); this.streak = (this.streak || 0) + 1; } else if (!first && !stand) { this.spares += 1; this.streak = 0; this.cheer('ספייר!', 1); } else { if (fell || !first) this.streak = 0; shell.toast(fell ? (fell === 1 ? 'פין אחד' : `${fell} פינים`) : Math.abs(this.last.x) > 9 ? '' : 'לתעלה...'); }
      done = lastFrame ? !(this.roll.length < 2 || ten) : strike || this.roll.length === 2;
      if (!done && !stand) this.reset = true;
    }
    this.fresh = done || (!stand && !this.o.spares);
    if (done) { if (!this.o.spares) this.frames.push(this.roll); this.n += 1; const roll = this.roll; this.roll = []; this.shell.post({ f: this.n, r: roll, s: this.score }); }
    if (this.n >= this.o.frames) this.over = true;
    this.phase = 'sweep';
    this.wait = 0;
    this.swept = false;
    this.bar.visible = true;
    if (this.fresh && !done) { const keep = this.roll; this.frame = (() => { const f = Bowl.prototype.frame; return () => { f.call(this); this.roll = keep; delete this.frame; }; })(); }
    this.paperwork();
  }

  cheer(text, k) {
    this.shell.pop(text, 'big');
    this.shell.sound.play(k > 1 ? 'medal' : 'help');
    if (k > 1) this.shell.flash();
    for (const s of [-1, 1]) this.sparks.burst({ x: s * 0.9, y: 0.5, z: -17.2 }, 16 * k, ['#ffc926', '#ff4fa0', '#3fd0ff', '#ffffff'], { v: 3, up: 3.6, life: 1.4, size: 0.035, g: 5 });
  }

  finish() {
    const s = this.score;
    const [a, b, c] = this.o.goal;
    const stars = s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0;
    this.phase = 'end';
    this.shell.finish({ ok: stars > 0, stars, points: s * 10, title: stars === 3 ? 'משחק של אלופים' : stars ? 'עברתם שלב' : 'כמעט', note: stars ? (stars < 3 ? `שלושה כוכבים מתחילים ב־${c}.` : 'הבעלים מבקש לבדוק את הכדור.') : `צריך לפחות ${a} כדי לעבור.`, lines: [['תוצאה', s], ['סטרייקים', this.strikes], ['ספיירים', this.spares]], v: s, text: `${s}` });
  }

  // The pins that are standing, as seen from above: from here to the end of the lane they are small.
  chart() {
    const box = document.querySelector('#extra');
    if (!this.map?.isConnected) {
      this.map = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.map.setAttribute('viewBox', '0 0 100 92');
      this.map.setAttribute('class', 'pinmap');
      const z0 = Math.min(...SPOTS.map((q) => q[1]));
      const k = 76 / (Math.max(...SPOTS.map((q) => q[0])) - Math.min(...SPOTS.map((q) => q[0])));
      this.map.innerHTML = SPOTS.map(([x, z]) => `<circle cx="${(50 + x * k).toFixed(1)}" cy="${(13 + (z - z0) * k).toFixed(1)}" r="9" />`).join('');
      box.replaceChildren(this.map);
      this.mapped = -1;
    }
    if (this.mapped === this.left) return;
    this.mapped = this.left;
    [...this.map.children].forEach((c, i) => c.classList.toggle('down', !(this.left & (1 << i))));
  }

  hud() {
    const { o } = this;
    this.chart();
    this.shell.hud({ score: this.score, sub: 'נקודות', goal: `סיבוב <b>${Math.min(o.frames, this.n + 1)}</b> מתוך ${o.frames}${o.spares ? ` · להפיל <b>${bits(this.left)}</b>` : this.roll.length ? ` · זריקה ${this.roll.length + 1}` : ''}` });
    this.shell.gauge('throw', this.power || 0);
    if (!this.set.solo) this.shell.board([[this.set.me, this.score], ...this.others.map((q) => [q.i, `${q.score} · ${Math.min(o.frames, q.frame)}/${o.frames}`])]);
  }

  // The screens above the lane.
  paperwork() {
    const g = this.paper;
    const W = 1024;
    g.fillStyle = '#0d0e12'; g.fillRect(0, 0, W, 560);
    g.fillStyle = this.o?.colour || '#ffc926'; g.fillRect(0, 0, W, 92);
    g.fillStyle = '#121212'; g.font = '900 62px NSH, Arial'; g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle';
    g.fillText(this.set ? this.shell.info.levels[this.set.level][0] : 'סטרייק', W / 2, 50);
    const many = this.o?.frames || 10;
    const cols = Math.min(5, many);
    const rows = Math.ceil(many / cols);
    const cw = (W - 40) / cols;
    const ch = 430 / rows;
    const fr = this.set && !this.o.spares ? this.frames.concat(this.roll?.length ? [this.roll] : []) : [];
    const sums = fr.length ? tally(fr, many).out : [];
    for (let i = 0; i < many; i += 1) {
      const x = 20 + (cols - 1 - (i % cols)) * cw;
      const y = 112 + Math.floor(i / cols) * ch;
      g.fillStyle = this.set && i === this.n ? '#33363f' : '#1b1d24';
      g.beginPath(); g.roundRect(x + 5, y + 4, cw - 10, ch - 10, 14); g.fill();
      g.fillStyle = '#8f95a1'; g.font = '700 28px NSH, Arial'; g.fillText(String(i + 1), x + cw - 34, y + 32);
      const f = fr[i];
      if (f) { g.direction = 'ltr'; g.fillStyle = '#fff'; g.font = '900 46px NSH, Arial'; g.fillText(f.map((v, q) => (v === 10 && (q === 0 || i === many - 1) ? 'X' : q && f[q - 1] + v === 10 && f[q - 1] !== 10 ? '/' : v || '–')).join(' '), x + cw / 2, y + ch * 0.36); g.fillStyle = '#ffc926'; g.font = '900 56px NSH, Arial'; g.fillText(String(sums[i]), x + cw / 2, y + ch * 0.72); g.direction = 'rtl'; }
    }
    if (this.set && this.o.spares) { g.fillStyle = '#ffc926'; g.font = '900 190px NSH, Arial'; g.fillText(String(this.pts), W / 2, 330); }
    this.screen.needsUpdate = true;
  }

  /* ---- the picture ---- */
  draw(dt) {
    const { alley, pins } = this;
    let n = 0;
    const sweep = this.phase === 'sweep' ? this.wait : -1;
    alley.pins.forEach((b, i) => {
      if (!(alley.up & (1 << i))) return;
      const p = b.translation();
      const r = b.rotation();
      let { y, z } = p;
      const stays = this.left & (1 << i);
      if (sweep >= 0 && !this.swept) { if (stays && !this.fresh) y += smooth(0, 0.35, sweep) * 0.62; else z -= smooth(0.45, 1.1, sweep) * 1.9; if (z < -19.6) return; }
      m4.compose(v3.set(p.x, y, z), q4.set(r.x, r.y, r.z, r.w), one);
      pins.setMatrixAt(n, m4); n += 1;
    });
    if (sweep >= 0) {
      const z = FAR + 0.55 - smooth(0.4, 1.05, sweep) * 1.9 + smooth(1.2, 1.7, sweep) * 1.9;
      const y = 0.9 - smooth(0, 0.35, sweep) * 0.88 + smooth(1.5, 1.9, sweep) * 0.9;
      this.bar.position.set(0, y, z);
      // The new ones come down from above.
      if (this.swept && sweep < 1.85) { const h = (1 - smooth(1.15, 1.75, sweep)) * 0.7; for (let i = 0; i < n; i += 1) { pins.getMatrixAt(i, m4); m4.elements[13] += h; pins.setMatrixAt(i, m4); } }
    }
    const lanes = this.others?.length && this.set ? this.others.map((o) => [o.lane, o.mask]) : [];
    for (const l of [-3, -2, -1, 1, 2, 3]) { const mask = lanes.find((o) => o[0] === l)?.[1] ?? FULL; SPOTS.forEach(([x, z], i) => { if (mask & (1 << i)) { m4.makeTranslation(x + l * NEXT, MID, z); pins.setMatrixAt(n, m4); n += 1; } }); }
    pins.count = n;
    pins.instanceMatrix.needsUpdate = true;
    if (this.pins2) this.pins2.count = n;
    const p = alley.ball.translation();
    const r = alley.ball.rotation();
    const b = this.set ? this.mineBall : this.balls[0];
    b.position.set(p.x, p.y, p.z);
    b.quaternion.set(r.x, r.y, r.z, r.w);
    if (this.ball2) { this.ball2.position.copy(b.position); this.ball2.quaternion.copy(b.quaternion); this.ball2.visible = b.visible && p.z > -17.6 && p.y > 0; }
    for (const o of this.set ? this.others : []) { const m = this.balls[seat(o.i)]; m.visible = !!o.ball && o.ball[1] > -19.8; if (m.visible) { o.z = o.z === undefined || Math.abs(o.z - o.ball[1]) > 4 ? o.ball[1] : o.z + (o.ball[1] - o.z) * Math.min(1, dt * 10); m.position.set(o.lane * NEXT + o.ball[0], BALL, o.z); m.rotation.x = o.z / BALL; } }
    // Where it is going to go
    const aim = this.phase === 'aim' && !this.robotic;
    this.dots.visible = aim;
    if (aim) { const t = this.drag; const a = t?.fixed ? clamp(Math.atan2(t.x - t.x0, Math.max(8, t.y0 - t.y)) * 0.13, -0.075, 0.075) : (this.turn || 0) * 0.05; for (let i = 0; i < 14; i += 1) { const z = -0.5 - i * 0.42 - ((this.clock * 0.5) % 0.42); m4.makeTranslation(this.x + Math.sin(a) * -z, 0.004, z); this.dots.setMatrixAt(i, m4); } this.dots.instanceMatrix.needsUpdate = true; }
  }

  look(dt) {
    const { camera } = this.stage;
    const { tall } = this.stage;
    const { amir } = this;
    camera.up.set(0, 1, 0);
    if (this.phase === 'menu') {
      this.at0 += dt;
      amir.root.visible = true;
      amir.root.position.set(tall ? 0.42 : 0.95, 0, 0.75);
      amir.root.rotation.y = Math.PI + (tall ? -0.2 : -0.35) ;
      camera.position.set(-0.55 + Math.sin(this.at0 * 0.3) * 0.12, 1.42, tall ? 4.3 : 3.9);
      camera.lookAt(tall ? 0.15 : 0.35, tall ? 1.22 : 1, 0);
      camera.fov = this.stage.fov(40, 26);
      this.eye = null;
      return;
    }
    amir.root.visible = false;
    const p = this.alley.ball.translation();
    const rolling = this.phase === 'roll';
    const home = tall ? 2.7 : 2.95;
    const z = rolling ? clamp(p.z + 2.7, -14.6, home) : this.phase === 'sweep' && this.wait < 1.1 ? -14.6 : home;
    const y = rolling || z < 0 ? mix(1.5, 1.02, clamp(-z / 14, 0, 1)) : 1.5;
    if (!this.eye) { this.eye = new THREE.Vector3(this.x * 0.6, y, z); this.glide = [new Glide(this.eye.x), new Glide(y), new Glide(z)]; }
    const soft = rolling ? 0.34 : 0.62;
    this.eye.set(this.glide[0].to(rolling ? p.x * 0.5 : this.x * 0.6, 0.4, dt), this.glide[1].to(y, soft, dt), this.glide[2].to(z, soft, dt));
    camera.position.copy(this.eye);
    if (this.phase === 'roll' && this.crash && this.wait - this.crash < 0.3) camera.position.y += (Math.random() - 0.5) * 0.02;
    camera.lookAt(this.eye.x * 0.6, mix(tall ? 0.1 : 0.05, 0.3, clamp(-this.eye.z / 12, 0, 1)), Math.max(FAR - 0.4, this.eye.z - (tall ? 6.4 : 8)));
    camera.fov = this.stage.fov(tall ? 58 : 46, 17);
  }

  /* ---- friends on the lanes beside ---- */
  at() { const p = this.alley.ball.translation(); return [this.phase === 'roll' ? 1 : 0, p.x, p.z, this.score, this.n + 1, this.swept === false && this.phase === 'sweep' ? this.left : this.phase === 'roll' ? this.alley.standing() : this.alley.up]; }

  moves(i, a) { const o = this.others?.find((q) => q.i === i); if (!o || a.length < 6) return; o.ball = [a[1], a[2]]; o.score = a[3]; o.frame = a[4]; o.mask = a[5] & FULL; }

  fact(i, e) { const o = this.others?.find((q) => q.i === i); if (!o) return; if (Number.isFinite(e.s)) o.score = e.s; if (Array.isArray(e.r) && e.r[0] === 10) this.shell.toast(`סטרייק של ${this.shell.nameOf(i)}`); }

  watch(i) { const o = this.others?.find((q) => q.i === i); if (!o) return; this.phase = 'watch'; const { camera } = this.stage; this.look = () => { const x = o.lane * NEXT; camera.position.set(x, 1.3, -11.5); camera.lookAt(x, 0.2, FAR); camera.fov = this.stage.fov(46, 24); if (this.shell.mode !== 'watch') delete this.look; }; }

  hush() { this.rumble.quiet(); }

  bot(skill = 0.9) {
    this.robotic = true;
    let wait = 0;
    return () => {
      if (this.phase !== 'aim') { wait = 0; return; }
      wait += 1;
      if (wait < 20) return;
      const e = () => (Math.random() - 0.5) * (1.25 - skill);
      // At the pocket, or at the middle of what is left.
      const list = SPOTS.filter((_, i) => this.left & (1 << i));
      const mid = list.length === 10 ? 0.055 : list.sort((a, b) => b[1] - a[1])[0][0];
      const eta = 18 / 8.4;
      const to = clamp(mid + this.alley.shift(this.clock + eta) + e() * 0.3, -0.5, 0.5);
      const x = clamp(-to * 0.2 + e() * 0.1, -this.reach, this.reach);
      this.throw({ x, v: 8.4 + e() * 1.5, a: Math.atan2(to - x, 18.2), spin: 0 });
    };
  }
}
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);

// Clouds of colour inside the ball, and three holes for the fingers.
function marble(colour, seed) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const r = rng(seed + 3);
  g.fillStyle = colour; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 90; i += 1) { g.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.22)'; g.lineWidth = 3 + r() * 16; g.beginPath(); let x = r() * 512; let y = r() * 256; g.moveTo(x, y); for (let q = 0; q < 4; q += 1) { x += (r() - 0.5) * 130; y += (r() - 0.5) * 80; g.quadraticCurveTo(x + (r() - 0.5) * 60, y, x, y); } g.stroke(); }
  g.fillStyle = '#0b0b0c';
  for (const [x, y] of [[240, 96], [262, 96], [251, 122]]) { g.beginPath(); g.ellipse(x, y, 7.5, 6, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
