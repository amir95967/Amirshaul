// What every game stands on: the picture, the light, the clock and the pace of the machine it runs on.
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Lens } from '../game/post.js';
import { Sky, LIGHT } from '../game/sky.js';
import { air, load, mat, ready, setSharpness } from '../game/mats.js';
import { Kit, letters, plane } from '../game/kit.js';
import { Runner } from '../game/people.js';
import { carry, guard, under } from '../game/care.js';

export { THREE, Kit, LIGHT, air, letters, mat, plane };
const DEV = import.meta.env.DEV;
const query = new URLSearchParams(location.search);
export const deg = Math.PI / 180;
export const from = (az, el) => new THREE.Vector3(Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg), -Math.cos(az * deg) * Math.cos(el * deg));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const rng = (seed) => { let a = (Math.floor(seed) * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// A colour belongs to a player for as long as the room lives. COLOURS goes by the place in the present stage,
// and seat(i) is the player's own number, whatever his place is.
export const PALETTE = ['#ffc926', '#3fd0ff', '#ff6fb5', '#6fe07a'];
export const COLOURS = [...PALETTE];
const seats = [0, 1, 2, 3];
export const seat = (i) => seats[i] ?? i;
export const dye = (c = []) => [...c, ...[0, 1, 2, 3].filter((x) => !c.includes(x))].forEach((s, i) => { seats[i] = s; COLOURS[i] = PALETTE[s]; });
export const ART = '/race/3/';

// How much this machine can carry: 0 light, 1 middle, 2 everything.
const asked = /^[012]$/.test(query.get('q'));
function guess() {
  if (asked) return Number(query.get('q'));
  if ((navigator.deviceMemory || 8) < 4) return 0;
  return matchMedia('(pointer: coarse)').matches ? 1 : 2;
}
// Steps down one at a time: fewer pixels, no glow, fewer still. A step that does not help is taken back.
const DOWN = [[1, false], [0.84, false], [0.84, true], [0.7, true], [0.58, true]];

export const able = () => carry(guess(), asked);

export class Stage {
  // level: what able() found
  constructor(view, level, poster) {
    this.view = view;
    this.level = level;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.make(view);
    const { gl } = this;
    setSharpness(Math.min(gl.capabilities.getMaxAnisotropy(), [2, 4, 8][level]), level);
    if (level > 0) this.lens = new Lens(gl, level === 2 ? 4 : 2);
    this.scale = 1;
    this.rung = 0;
    this.mean = 16;
    this.slow = 0;
    this.beat = 16.7;
    this.clock = 0;
    this.still = DEV && location.hash.includes('still');
    this.jobs = [];
    this.models = new Map();
    this.pulse();
    this.size();
    addEventListener('resize', () => { this.size(); this.onSize?.(); if (this.idle) this.draw(); });
    guard(view, { poster, hold: () => this.onLost?.(), back: () => this.again(), anew: () => this.anew(poster) });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    this.pump = setInterval(() => { while (this.prep()); }, 30);
  }

  /* ---- light ---- */
  // Under the open sky. A game may bring a time of day of its own.
  outdoors(id, light) {
    if (light) LIGHT[id] = light;
    if (!this.sky) { this.sky = new Sky(this.gl, this.scene, { shadow: [1024, 1536, 2048][this.level] }); this.reach = 26; }
    this.sky.set(id, true);
    this.sky.dome.visible = true;
    return this.sky;
  }

  // Inside: what shiny things reflect comes from a photographed room.
  async indoors(name, power = 1, rot = 0) {
    this.within = [name, power, rot];
    this.envs ??= new Map();
    if (!this.envs.has(name)) {
      const t = await new EXRLoader().loadAsync(`${ART}${name}.exr`);
      t.mapping = THREE.EquirectangularReflectionMapping;
      const p = new THREE.PMREMGenerator(this.gl);
      this.envs.set(name, p.fromEquirectangular(t).texture);
      t.dispose();
      p.dispose();
    }
    this.scene.environment = this.envs.get(name);
    this.scene.environmentIntensity = power;
    this.scene.environmentRotation.y = rot;
    this.scene.background ??= new THREE.Color('#050607');
  }

  make(canvas) {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: this.level === 0, powerPreference: 'high-performance', stencil: false });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl = gl;
  }

  again() { this.relight(); this.size(); this.draw(); this.wake(); }

  // The browser did not give the picture back: a new, light one takes its place, and the game goes on.
  anew(poster) {
    const canvas = under(this.view);
    const old = this.gl;
    this.level = 0;
    try { this.make(canvas); } catch (e) { canvas.remove(); this.gl = old; throw e; }
    this.lens = null;
    if (this.sky) { this.sky.gl = this.gl; const { shadow } = this.sky.sun; shadow.mapSize.setScalar(1024); shadow.map = null; }
    guard(canvas, { poster, hold: () => this.onLost?.(), back: () => this.again() });
    this.again();
  }

  relight() { this.sky?.relight(); if (this.within) { this.envs.clear(); this.indoors(this.within[0], this.scene.environmentIntensity, this.within[2]).catch(() => {}); } }

  haze(colour, much, sunny = '#000000') { air.uAirColour.value.set(colour); air.uAir.value = much; air.uAirSun.value.set(sunny); }

  // Half the width of ground that carries sharp shadows.
  shadows(half, far = 150) { const c = this.sky.sun.shadow.camera; this.reach = half; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.far = far; c.updateProjectionMatrix(); }

  // Keeps the shadows around a point, moving in whole texels so that edges do not crawl.
  focus(x, y, z) {
    const { sun, dir } = this.sky;
    const step = (this.reach * 2) / sun.shadow.mapSize.x;
    side.crossVectors(dir, UP).normalize();
    top.crossVectors(side, dir).normalize();
    at.set(x, y, z);
    const a = Math.round(at.dot(side) / step) * step;
    const b = Math.round(at.dot(top) / step) * step;
    const c = at.dot(dir);
    at.set(0, 0, 0).addScaledVector(side, a).addScaledVector(top, b).addScaledVector(dir, c);
    sun.target.position.copy(at);
    sun.position.copy(at).addScaledVector(dir, sun.shadow.camera.far * 0.47);
    sun.target.updateMatrixWorld();
  }

  /* ---- things ---- */
  load(names) { return load(names); }

  add(kit, to = this.scene, o) { const g = new THREE.Group(); for (const m of kit.meshes(o)) { m.matrixAutoUpdate = false; g.add(m); } to.add(g); return g; }

  async man(look) { const r = new Runner(); r.root.scale.setScalar(1.06); await r.dress(look); this.scene.add(r.root); return r; }

  model(name) { if (!this.models.has(name)) this.models.set(name, new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${ART}${name}.glb`)); return this.models.get(name); }

  // A sheet with words, lit from within when `lit` is above 1.
  sign(lines, w, h, o = {}) {
    const k = o.px || 200;
    const map = letters(lines, { w: Math.round((k * w) / h), h: k, ...o });
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, transparent: !o.bg || !!o.radius, side: o.side ?? THREE.FrontSide }));
    m.material.color.setScalar(o.lit ?? 1);
    m.scale.set(w, h, 1);
    return m;
  }

  // Makes everything in the scene known to the graphics chip before it is first seen.
  async rehearse() {
    while (this.prep());
    this.camera.updateMatrixWorld();
    const { gl, scene, camera, lens } = this;
    gl.setRenderTarget(lens ? lens.main : null);
    const all = gl.compileAsync(scene, camera).catch(() => {});
    gl.setRenderTarget(null);
    await Promise.race([all, new Promise((ok) => { setTimeout(ok, 6000); })]);
    this.draw();
    clearInterval(this.pump);
  }

  /* ---- the picture ---- */
  // shift moves the middle of the picture aside, to where a menu leaves room.
  draw() {
    const { camera, W, H } = this;
    const [a, b] = this.shift || [0, 0];
    if (a || b) camera.setViewOffset(W, H, a * W, b * H, W, H); else if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix(); if (this.sky?.dome.visible) this.sky.dome.position.copy(this.camera.position); if (this.lens) this.lens.render(this.scene, this.camera); else this.gl.render(this.scene, this.camera);
  }

  prep() {
    const job = ready.shift() || this.jobs.shift();
    if (!job) return false;
    const t = job();
    if (t?.isTexture) this.gl.initTexture(t);
    return true;
  }

  start(tick) { this.tick = tick; this.last = performance.now(); this.wake(); }

  // Hidden, or no longer drawn by the browser although it does not say so
  get asleep() { return document.hidden || (!this.still && !this.idle && performance.now() - (this.framed || 0) > 700); }

  wake() { if (!this.raf && !this.still && this.tick) { this.last = performance.now(); this.raf = requestAnimationFrame((n) => this.loop(n)); } }

  loop(now) {
    this.raf = 0;
    if (document.hidden) return;
    this.framed = performance.now();
    const took = Math.min(250, now - this.last || 16);
    this.last = now;
    this.step(Math.min(0.05, took / 1000));
    if (!this.idle) { this.draw(); this.prep(); this.settle(took); }
    this.raf = requestAnimationFrame((n) => this.loop(n));
  }

  step(dt) {
    this.clock += dt;
    if (this.lens) this.lens.out.uniforms.time.value = this.clock % 10;
    this.tick(dt);
  }

  // Some browsers draw 30 pictures a second by choice, to save power. Only what is slower than that counts as slow.
  pulse() {
    const t = [];
    let before = 0;
    const f = (now) => {
      if (before) t.push(now - before);
      before = now;
      if (t.length < 50) { requestAnimationFrame(f); return; }
      t.sort((a, b) => a - b);
      this.beat = clamp(t[12], 6, 34);
    };
    requestAnimationFrame(f);
  }

  setRung(n) {
    this.rung = n;
    const [s, lite] = DOWN[n];
    this.scale = s;
    if (this.lens && !!this.lens.lite !== lite) this.lens.simple(lite);
    this.size();
  }

  settle(ms) {
    this.mean += (ms - this.mean) * 0.05;
    if (this.settled) return;
    if (this.trial) {
      this.trial.n += 1;
      if (this.trial.n < 75) return;
      const { mean: was, from: old, last } = this.trial;
      this.trial = null;
      if (this.mean > was * (last ? 0.85 : 0.94)) {
        // Not the picture's fault, or a step too small to tell: one try all the way down settles it.
        if (last) { this.setRung(old); this.settled = true; } else { this.trial = { mean: was, from: old, last: true, n: 0 }; this.setRung(DOWN.length - 1); }
        return;
      }
      if (last) { this.settled = true; return; }
    }
    this.slow = ms > Math.max(21, this.beat * 1.3) ? this.slow + 1 : Math.max(0, this.slow - 0.6);
    if (this.slow > 36 && this.rung < DOWN.length - 1) { this.slow = 0; this.trial = { mean: this.mean, from: this.rung, n: 0 }; this.setRung(this.rung + 1); }
  }

  size() {
    this.W = innerWidth;
    this.H = innerHeight;
    this.tall = this.W < this.H;
    const most = [0.75e6, 1.35e6, 2.7e6][this.level];
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (this.W * this.H))) * this.scale;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(this.W, this.H, false);
    this.lens?.size(Math.round(this.W * ratio), Math.round(this.H * ratio));
    this.camera.aspect = this.W / this.H;
    this.camera.updateProjectionMatrix();
  }

  // Looks at a point; with k below 1 the eye travels there instead of jumping.
  look(x, y, z, k = 1) { (this.mark ??= new THREE.Vector3(x, y, z)).lerp(at.set(x, y, z), k); this.camera.lookAt(this.mark); }

  // The angle of view for a wide screen, opened up on a narrow one so that `wide` degrees still fit across.
  fov(v, wide = 34) { const a = this.camera.aspect; return Math.max(v, (Math.atan(Math.tan((wide * deg) / 2) / a) * 2) / deg); }
}
const UP = new THREE.Vector3(0, 1, 0);
const side = new THREE.Vector3();
const top = new THREE.Vector3();
const at = new THREE.Vector3();

// Follows a value with a soft start and a soft stop, however far it is.
export class Glide {
  constructor(v) { this.v = v; this.s = 0; }

  to(x, time, dt) {
    if (!(dt > 0)) return this.v;
    const w = 2 / time;
    const q = w * dt;
    const e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q);
    const d = this.v - x;
    const t = (this.s + w * d) * dt;
    this.s = (this.s - w * t) * e;
    this.v = x + (d + t) * e;
    return this.v;
  }
}

// How a finger or a mouse left the glass: from where to where, and how fast (heights of the screen in a second).
// A drag that came in one jump, as from a very slow page, still counts as a swipe of ordinary speed.
export function flick(t, H, span = 170) {
  const now = performance.now();
  let late = t.path.filter((p) => now - p[2] < span);
  const few = t.path.length <= 3;
  if (few || late.length < 2) late = [[t.x0, t.y0, t.t0], [t.x, t.y, now]];
  const [a, b] = [late[0], late.at(-1)];
  const ms = few ? clamp(b[2] - a[2], 170, 320) : Math.max(14, b[2] - a[2]);
  return { a, b, up: (a[1] - b[1]) / H / (ms / 1000), fast: Math.hypot(b[0] - a[0], b[1] - a[1]) / H / (ms / 1000), far: (t.y0 - t.y) / H };
}

// Short-lived bright or dusty specks, all in one draw.
export class Sparks {
  constructor(scene, max, { size = 1, glow = true, geo, soft } = {}) {
    // soft: puffs that always face this camera
    this.soft = soft;
    this.m = new THREE.InstancedMesh(geo || (soft ? plane : new THREE.IcosahedronGeometry(0.5, 0)), soft ? new THREE.MeshBasicMaterial({ map: puff(), transparent: true, depthWrite: false, opacity: 0.34 }) : glow ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ roughness: 1 }), max);
    this.m.frustumCulled = false;
    this.m.count = 0;
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max;
    this.size = size;
    this.list = [];
    scene.add(this.m);
    this.m.setColorAt(0, tint.set('#fff'));
  }

  // o: { v: speed, up, life, size, g: gravity, spread }
  burst(p, n, colours, o = {}) {
    for (let i = 0; i < n; i += 1) {
      if (this.list.length >= this.max) this.list.shift();
      const s = o.v ?? 4;
      const sp = o.spread ?? 0;
      this.list.push({ x: p.x + (Math.random() - 0.5) * sp, y: p.y + (Math.random() - 0.5) * sp * 0.5, z: p.z + (Math.random() - 0.5) * sp, vx: (Math.random() - 0.5) * s + (o.dx || 0), vy: Math.random() * s * 0.7 + (o.up || 0), vz: (Math.random() - 0.5) * s + (o.dz || 0), t: 0, life: (o.life || 0.6) * (0.6 + Math.random() * 0.6), s: (o.size || 0.1) * (0.6 + Math.random() * 0.8), c: colours[Math.floor(Math.random() * colours.length)], g: o.g ?? 9, grow: o.grow || 0 });
    }
  }

  step(dt) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const b = this.list[i];
      b.t += dt;
      if (b.t > b.life) { this.list.splice(i, 1); continue; }
      b.vy -= b.g * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const k = 1 - b.t / b.life;
      const s = b.s * (b.grow ? (1 + b.t * b.grow) * Math.min(1, k * 3) : k) * this.size;
      if (this.soft) m4.compose(spot.set(b.x, b.y, b.z), this.soft.quaternion, wide.set(s, s, s)); else m4.makeScale(s, s, s).setPosition(b.x, b.y, b.z);
      this.m.setMatrixAt(n, m4);
      this.m.setColorAt(n, tint.set(b.c));
      n += 1;
    }
    this.m.count = n;
    if (n) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }

  clear() { this.list.length = 0; this.m.count = 0; }
}
const spot = new THREE.Vector3();
const wide = new THREE.Vector3();
let cloud;
export function puff() {
  if (cloud) return cloud;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.45, 'rgba(255,255,255,.5)'); f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  cloud = new THREE.CanvasTexture(c);
  return cloud;
}
const m4 = new THREE.Matrix4();
const tint = new THREE.Color();

// A name above somebody's head.
export function tag(scene, name, colour) {
  const map = letters([name], { w: 420, h: 110, bg: '#141517', fg: colour, sizes: [74], radius: 34, border: 7, edge: colour, stretch: false });
  const t = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  t.scale.set(1.3, 0.34, 1);
  t.renderOrder = 9;
  scene.add(t);
  return t;
}
