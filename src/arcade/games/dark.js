// The server hall after the power has gone: a lamp, a maze of racks, and something made of cables.
import { COLOURS, seat, Kit, Sparks, THREE, air, clamp, from, mat, mix, rng, smooth, tag } from '../stage.js';
import { count } from '../list.js';
import { breathe } from '../../game/mats.js';
import { Monster } from '../../game/monster.js';
import { Crowd } from '../../game/people.js';
import { Hum } from '../noise.js';
import { amir, face, other } from '../bodies.js';
import { CELL, FIX, Hunter, LEVELS, Maze, REACH, RUN, WALK } from '../sim/dark.js';

const BLACK = { top: '#020304', low: '#05070a', soil: '#020203', sun: '#ffffff', power: 0, dir: from(20, 60), env: 0.6, cloud: 0, haze: 0.05, hazeC: '#020305', glow: 0, lit: 0.8, disc: 0, room: 1 };
const RED = { ...BLACK, hazeC: '#050203', env: 0.46 };
const LIVES = 3;
const HIGH = 3.25;
const EYE = 1.63;
const FREE = 2.6; // seconds to untangle a friend
const REST = 25; // seconds until one who was caught gets out by himself
const STAND = { pitch: 1, bend: 5, nod: -4, hipL: 3, hipR: 3, kneeL: 5, kneeR: 5, outL: 4, outR: 4, armL: 6, wideL: 9, elbL: 18, armR: 52, wideR: 6, elbR: 46, inR: 10 };
const LAID = { pitch: -84, bend: 8, nod: 12, y: -0.78, hipL: 20, hipR: 34, kneeL: 40, kneeR: 58, outL: 10, outR: 12, armL: 20, armR: 40, wideL: 56, wideR: 48, elbL: 40, elbR: 60 };
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const metres = (d) => `${Math.max(1, Math.round(d))} מ׳`;

export default class Dark {
  constructor(stage, shell) {
    Object.assign(this, { stage, shell, stick: 'left', cap: 70, built: -1, people: [] });
    this.pads = [{ id: 'act', label: 'תיקון', side: 'r', gauge: true }, { id: 'run', label: 'ריצה', side: 'r', x: 100 }, { id: 'lamp', label: 'פנס דולק', side: 'r', y: 100 }];
    this.hum = new Hum(shell.sound, 'buzz');
    this.crawl = new Hum(shell.sound, 'roll');
    const view = document.querySelector('#view');
    document.addEventListener('mousemove', (e) => { if (document.pointerLockElement === view && shell.mode === 'run') this.turn(e.movementX * 0.0023, e.movementY * 0.0021); });
    // Escape frees the mouse without telling the page, so that is taken as a wish to stop.
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== view && shell.mode === 'run' && !this.end && !this.letGo) shell.pause(); this.letGo = false; });
  }

  async load() {
    const { stage } = this;
    stage.outdoors('dark', BLACK);
    stage.sky.sun.castShadow = false;
    stage.sky.sun.visible = false;
    await stage.load(['rack', 'tiles', 'concrete', 'metal', 'paint', 'brick', 'canvas']);
    this.crowd = new Crowd(stage.scene, 3);
    this.amir = await amir(stage, 'kali');
    this.lamp = new THREE.SpotLight('#fff1d8', 0, 30, 0.6, 0.7, 0.5);
    this.lamp.castShadow = stage.level > 0;
    this.lamp.shadow.mapSize.setScalar(stage.level === 2 ? 1536 : 768);
    this.lamp.shadow.camera.near = 0.25;
    this.lamp.shadow.bias = -0.0008;
    this.lamp.shadow.normalBias = 0.02;
    stage.scene.add(this.lamp, this.lamp.target);
    this.alarm = new THREE.PointLight('#ff2a18', 0, 9, 1.3);
    this.way = null;
    this.gate = new THREE.PointLight('#38ff86', 0, 12, 1.2);
    stage.scene.add(this.alarm, this.gate);
    this.monsters = [0, 1].map(() => { const m = new Monster(); m.root.scale.setScalar(0.74); m.light = new THREE.PointLight('#ff3018', 0, 7, 1.5); m.root.add(m.light); m.light.position.set(0, 0.6, -1.6); stage.scene.add(m.root); m.root.visible = false; return m; });
    this.sparks = new Sparks(stage.scene, 80);
    this.torch();
    this.motes();
    this.hall(0);
  }

  // What he holds in his hand
  torch() {
    const k = new Kit();
    k.cyl('gloss', 0, 0, -0.02, 0.021, 0.2, { rx: Math.PI / 2, c: '#17191d', n: 18 });
    k.cyl('gloss', 0, 0, -0.145, 0.034, 0.06, { rx: Math.PI / 2, top: 0.024, c: '#d9a514', n: 22 });
    k.cyl('glow', 0, 0, -0.177, 0.027, 0.005, { rx: Math.PI / 2, c: '#fff6e2', glow: 2.4, n: 22 });
    this.held = new THREE.Group();
    for (const m of k.meshes()) { m.castShadow = false; m.frustumCulled = false; this.held.add(m); }
    this.stage.scene.add(this.held);
  }

  motes() {
    const n = [60, 140, 260][this.stage.level];
    const a = new Float32Array(n * 3);
    const r = rng(6);
    for (let i = 0; i < n * 3; i += 1) a[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { eye: { value: new THREE.Vector3() }, way: { value: new THREE.Vector3() }, t: { value: 0 }, on: { value: 1 } },
      vertexShader: 'uniform vec3 eye, way; uniform float t; varying float a; void main(){ vec3 b = vec3(4., 1.6, 4.); vec3 p = position * b * 2. + vec3(sin(t * .21 + position.y * 9.), t * .05, cos(t * .17 + position.x * 9.)) * .5; p = mod(p - eye + b, b * 2.) - b; float d = length(p); a = smoothstep(.86, .97, dot(p / max(d, .01), way)) * smoothstep(4.2, 1., d) * smoothstep(.3, .8, d); vec4 m = viewMatrix * vec4(p + eye, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(5., .009 * projectionMatrix[1][1] * 420. / -m.z); }',
      fragmentShader: 'uniform float on; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .94, .82) * smoothstep(.5, .1, d) * a * .5 * on, 1.); }',
    }));
    this.dust.frustumCulled = false;
    this.stage.scene.add(this.dust);
  }

  /* ---- the hall ---- */
  hall(n) {
    if (this.built === n) return;
    this.built = n;
    const { stage } = this;
    const M = new Maze(n);
    this.M = M;
    stage.outdoors(n > 3 ? 'dark2' : 'dark', n > 3 ? RED : BLACK);
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => m.geometry?.dispose()); }
    this.world = new THREE.Group();
    stage.scene.add(this.world);
    const r = rng(200 + n);
    const block = 5;
    for (let bj = 0; bj < M.h; bj += block) for (let bi = 0; bi < M.w; bi += block) {
      const k = new Kit();
      for (let j = bj; j < Math.min(M.h, bj + block); j += 1) for (let i = bi; i < Math.min(M.w, bi + block); i += 1) this.piece(k, M, i, j, r);
      if (k.parts.size) stage.add(k, this.world);
    }
    this.servers = M.servers.map((s) => this.server(s));
    this.door(M);
    this.cells = (this.cells || []).slice(0, 0);
    for (const c of M.power) { const k = new Kit(); k.box('gloss', 0, 0.09, 0, 0.22, 0.13, 0.13, { c: '#ffc926', b: 0.02 }); k.box('glow', 0, 0.165, 0, 0.12, 0.015, 0.06, { c: '#7dff9a', glow: 5, b: 0 }); k.box('chrome', 0.13, 0.09, 0, 0.03, 0.05, 0.05, { c: '#d8dde0' }); const g = stage.add(k, this.world); const [x, z] = M.mid(c); g.position.set(x, 0, z); this.cells.push({ x, z, g, c }); }
  }

  piece(k, M, i, j, r) {
    const x = M.x(i);
    const z = M.z(j);
    const edge = i === 0 || j === 0 || i === M.w - 1 || j === M.h - 1;
    if (!M.g[j * M.w + i]) {
      k.quad('tiles', x, 0, z, CELL, CELL, { rx: -Math.PI / 2, uv: [1, 1], c: '#8b9097' });
      k.quad('metal', x, HIGH, z, CELL, CELL, { rx: Math.PI / 2, uv: [1, 1], c: '#23272c' });
      // Dead lamps, trays and loose cables under the ceiling
      if ((i + j) % 3 === 0) { k.box('metal', x, HIGH - 0.06, z, 1.3, 0.09, 0.34, { c: '#3a4047' }); k.box('gloss', x, HIGH - 0.115, z, 1.18, 0.02, 0.24, { c: '#101316' }); }
      if (r() < 0.32) { const a = r() * 6; const y = HIGH - 0.5 - r() * 1.1; k.tube('rubber', [[x - 0.9, HIGH, z + Math.sin(a) * 0.8], [x - 0.3, y + 0.25, z + 0.1], [x + 0.2, y, z - 0.1], [x + 0.9, HIGH, z - Math.sin(a) * 0.8]], 0.018 + r() * 0.014, { c: ['#0d0e10', '#8c1d13', '#c08a00', '#1c3f7a'][Math.floor(r() * 4)], n: 6, steps: 20 }); }
      if (r() < 0.1) { const s = r() < 0.5 ? -1 : 1; k.box('canvas', x + s * 0.8, 0.22, z + 0.7, 0.62, 0.44, 0.46, { ry: r(), c: '#9a7a52', b: 0.01 }); }
      if (r() < 0.16) k.tube('rubber', [[x - 1, 0.02, z - 0.6], [x - 0.3, 0.02, z + 0.4 * r()], [x + 0.3, 0.02, z - 0.3], [x + 1.1, 0.02, z + 0.7]], 0.02, { c: '#0d0e10', n: 6, steps: 20 });
      return;
    }
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && i + a < M.w && j + b >= 0 && j + b < M.h && !M.g[(j + b) * M.w + i + a]);
    if (!near.length) return;
    if (edge) {
      if (M.exit.i === i && M.exit.j === j) return;
      k.box('concrete', x, HIGH / 2, z, CELL, HIGH, CELL, { c: '#777d83', b: 0, grime: 0.4 });
      for (const [a, b] of near) { k.box('paint', x + a * (CELL / 2 + 0.01), 0.9, z + b * (CELL / 2 + 0.01), b ? CELL : 0.03, 0.14, a ? CELL : 0.03, { c: '#c79a12', b: 0 }); if (r() < 0.3) k.box('metal', x + a * (CELL / 2 + 0.09), 1.7, z + b * (CELL / 2 + 0.09), b ? 0.6 : 0.18, 0.8, a ? 0.6 : 0.18, { c: '#575e66', b: 0.02 }); }
      return;
    }
    k.box('rack', x, 1.13, z, CELL - 0.04, 2.26, CELL - 0.04, { b: 0.02, fit: [1, 1], c: '#d6dade' });
    k.box('metal', x, 2.33, z, CELL - 0.1, 0.12, CELL - 0.1, { c: '#1b1e22' });
    if (r() < 0.6) k.box('metal', x, 2.86, z, r() < 0.5 ? CELL : 0.4, 0.1, 0.4, { c: '#2b3036' });
    for (const [a, b] of near) { k.box('metal', x + a * (CELL / 2), 1.13, z + b * (CELL / 2), a ? 0.05 : 0.07, 2.24, b ? 0.05 : 0.07, { c: '#0f1114', b: 0 }); k.quad('shade', x + a * (CELL / 2 + 0.35), 0.012, z + b * (CELL / 2 + 0.35), CELL + 0.5, CELL + 0.5, { rx: -Math.PI / 2, uv: [1, 1] }); }
  }

  // A rack that has gone wrong: a screen in red, wires hanging out
  server(s) {
    const { stage, M } = this;
    const g = new THREE.Group();
    const ry = Math.atan2(s.di, s.dj);
    g.position.set(M.x(s.i) + s.di * (CELL / 2), 0, M.z(s.j) + s.dj * (CELL / 2));
    g.rotation.y = ry;
    const k = new Kit();
    k.box('metal', 0, 1.13, 0.02, 1.16, 2.2, 0.08, { c: '#0c0d10', b: 0.02 });
    k.box('gloss', 0, 1.5, 0.075, 0.82, 0.5, 0.05, { c: '#050607', b: 0.02 });
    for (let q = 0; q < 6; q += 1) k.box('metal', 0, 0.28 + q * 0.13, 0.07, 1, 0.1, 0.05, { c: '#2a2e34', b: 0.01 });
    for (let q = 0; q < 6; q += 1) { const x = -0.4 + q * 0.16; k.tube('rubber', [[x, 1.1, 0.08], [x + 0.05, 0.9, 0.24], [x - 0.06, 0.6, 0.27 + (q % 3) * 0.05], [x + 0.1, 0.12, 0.2 + (q % 2) * 0.12]], 0.013, { c: ['#c08a00', '#8c1d13', '#1c3f7a'][q % 3], n: 6, steps: 18 }); }
    stage.add(k, g);
    const face0 = (words, bg, fg) => { const m = stage.sign([words], 0.78, 0.46, { px: 170, bg, fg, sizes: [96], lit: 1.6 }); m.position.set(0, 1.5, 0.104); g.add(m); return m; };
    const bad = face0('תקלה', '#7a0b06', '#ffffff');
    const good = face0('תקין', '#0d6b34', '#ffffff');
    good.visible = false;
    const lights = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.1, 0.03), new THREE.MeshBasicMaterial({ color: '#ff2a18' }));
    lights.position.set(-0.55, 1.13, 0.08);
    const lights2 = lights.clone();
    lights2.position.x = 0.55;
    g.add(lights, lights2);
    this.world.add(g);
    return { ...s, g, bad, good, lights: lights.material, x: g.position.x + s.di * 0.5, z: g.position.z + s.dj * 0.5, fixed: false };
  }

  door(M) {
    const { stage } = this;
    const x = M.x(M.exit.i);
    const z = M.z(M.exit.j) - CELL / 2 + 0.2;
    const k = new Kit();
    for (const e of [-1, 1]) k.box('concrete', x + e * 1.08, HIGH / 2, z + 0.4, 0.34, HIGH, 1.2, { c: '#7b8187', b: 0 });
    k.box('concrete', x, HIGH - 0.4, z + 0.4, CELL, 0.8, 1.2, { c: '#7b8187', b: 0 });
    k.box('concrete', x, HIGH / 2, z + 2.4, 5, HIGH, 0.2, { c: '#9aa0a5', b: 0 });
    k.quad('tiles', x, 0, z + 1.2, 2, 3, { rx: -Math.PI / 2, c: '#aeb4ba' });
    stage.add(k, this.world);
    const leaf = new Kit();
    leaf.box('metal', 0, 1.2, 0, 1.84, 2.4, 0.09, { c: '#6b737b', b: 0.02 });
    leaf.box('paint', 0, 1.2, -0.05, 1.5, 0.32, 0.02, { c: '#c79a12', b: 0 });
    leaf.box('chrome', 0.66, 1.1, -0.09, 0.05, 0.3, 0.05, { c: '#d8dde0' });
    this.leaf = stage.add(leaf, this.world);
    this.leaf.position.set(x, 0, z);
    this.leaf.userData.x = x;
    const words = stage.sign(['יציאה'], 1.1, 0.34, { px: 120, bg: '#0c3f22', fg: '#eafff0', sizes: [88], lit: 1 });
    words.position.set(x, 2.68, z - 0.24);
    words.rotation.y = Math.PI;
    this.world.add(words);
    this.exitSign = words;
    this.out = { x, z: z - 0.7 };
    this.gate.position.set(x, 2.3, z - 0.9);
  }

  /* ---- a round ---- */
  show(n) {
    this.set = null;
    this.hall(n);
    this.menu = 0.001;
    for (const p of this.people) this.drop(p);
    this.people = [];
    this.amir.show(true);
    const [x, z] = this.M.mid(this.M.w + 1);
    this.at0 = { x, z };
    this.held.visible = false;
  }

  drop(p) { p.tag?.removeFromParent(); p.cone?.removeFromParent(); if (p.who) p.who.show(false); }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.hall(set.level);
    this.o = LEVELS[set.level];
    this.amir.show(false);
    for (const p of this.people) this.drop(p);
    const { M } = this;
    this.r = rng(set.seed);
    const [x, z] = M.mid(M.w + 1);
    // Shoulder to shoulder, all looking along the first passage
    const yaw = M.g[M.w + 2] ? Math.PI : -Math.PI / 2;
    const row = set.players.map((_, k, all) => (k - (all.length - 1) / 2) * 0.48);
    this.people = set.players.map((u) => { const p = { i: u.i, me: set.solo || u.me, x: x + (yaw === Math.PI ? row[u.i] : 0), z: z + (yaw === Math.PI ? 0 : row[u.i]), yaw, pitch: 0, lit: true, noise: 0, down: false, out: false, fixes: 0, freed: 0, caught: 0, v: 0 }; if (!p.me) { p.tag = tag(this.stage.scene, u.name, COLOURS[u.i]); this.friend(p); } return p; });
    this.me = this.people.find((p) => p.me);
    this.eye = this.me;
    this.hunters = Array.from({ length: M.o.hunters }, (_, k) => new Hunter(M, k, rng(set.seed + 11 + k)));
    this.stamina = 1;
    this.power = 1;
    this.lives = LIVES;
    this.work = 0;
    this.end = null;
    this.over = 0;
    this.time = 0;
    this.bobbing = 0;
    this.scare = 0;
    this.opened = 0;
    this.pulse = 0;
    this.known = new Set();
    this.servers.forEach((s) => { s.fixed = false; s.bad.visible = true; s.good.visible = false; });
    for (const c of this.cells) { c.gone = false; c.g.visible = true; }
    this.map();
    this.held.visible = true;
    if (set.solo && matchMedia('(pointer: fine)').matches) this.lock();
  }

  lock() { try { const p = document.querySelector('#view').requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* dragging works as well */ } }

  friend(p) {
    this.friends ??= new Map();
    const cast = [1, 3, 4, 6][seat(p.i)];
    if (!this.friends.has(cast)) this.friends.set(cast, other(this.stage, this.crowd, cast, COLOURS[p.i]));
    this.friends.get(cast).then((w) => { if (w && this.people.includes(p)) { p.who = w; w.show(true); } });
    // The light of his lamp, seen from outside
    const g = new THREE.ConeGeometry(1.5, 6, 26, 1, true).translate(0, -3, 0).rotateX(Math.PI / 2);
    const c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i += 1) c.fill(1 - Math.min(1, Math.abs(g.attributes.position.getZ(i)) / 6), i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    p.cone = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#4a4232', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.stage.scene.add(p.cone);
  }

  go() { this.time = 0; if (this.set.level === 0) this.shell.hint(this.shell.fingers ? 'השרתים המקולקלים מהבהבים באדום. לכו לפי המרחק שלמעלה' : 'עכבר להסתכל, WASD ללכת. השרתים המקולקלים מהבהבים באדום'); }

  turn(a, b) { const p = this.me; if (!p || p.down || this.scare > 0) return; p.yaw -= a; p.pitch = clamp(p.pitch - b, -1.15, 1.15); }

  down(t) { if (t.type === 'mouse' && this.set) this.lock(); }

  move(t) { if (document.pointerLockElement) return; const k = t.type === 'mouse' ? 0.0042 : 0.0062; this.turn(-t.dx * k * (t.type === 'mouse' ? 1 : -1), -t.dy * k * (t.type === 'mouse' ? 1 : -1) * 0.8); }

  key(code) { if (code === 'KeyF') this.toggle(); }

  press(id) { if (id === 'lamp') this.toggle(); }

  // Off is for hiding, so it is said out loud: whoever only wants light should not end up in the dark.
  toggle() {
    const p = this.me;
    if (!p) return;
    if (!p.lit && this.power <= 0) { this.shell.toast('הסוללה נגמרה'); return; }
    p.lit = !p.lit;
    this.shell.sound.play('lane');
    this.shell.toast(p.lit ? 'הפנס דולק' : 'הפנס כבוי<b>קשה יותר לראות אתכם</b>');
    this.shell.label('lamp', p.lit ? 'פנס דולק' : 'פנס כבוי');
  }

  /* ---- each moment ---- */
  tick(dt, live) {
    const { stage, shell } = this;
    stage.sky.step(dt, 0);
    if (shell.sound.music) shell.sound.music.gain.value = 0; // here it is quiet
    this.sparks.step(dt);
    if (this.menu) { this.menu += dt; this.idle(dt); return; }
    if (!this.set) return;
    const { me } = this;
    if (live && !this.end) {
      this.time += dt;
      this.walk(me, dt);
      this.hands(me, dt);
      this.hunt(dt);
      this.rules(dt);
    }
    if (this.end) { this.over += dt; if (this.over > 1.7 && !this.told) { this.told = true; this.letGo = true; document.exitPointerLock?.(); shell.finish(this.end); } }
    for (const p of this.people) if (!p.me) this.drift(p, dt);
    this.beasts(dt);
    this.view(dt);
    this.lights(dt);
    this.noises(dt);
    this.hud();
  }

  walk(p, dt) {
    const { shell, M } = this;
    const { keys } = shell;
    if (p.down || this.scare > 0) { p.noise = 0; p.v = 0; return; }
    const st = shell.stick;
    let f;
    let s;
    if (this.robot) [f, s] = this.robot.go; else if (st) { s = st[0]; f = -st[1]; } else {
      f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (shell.axis?.[1] || 0);
      s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + (shell.axis?.[0] || 0);
      p.yaw += ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * dt * 2.3 - (shell.axis?.[2] || 0) * dt * 2.6;
      p.pitch = clamp(p.pitch - (shell.axis?.[3] || 0) * dt * 1.8, -1.1, 1.1);
    }
    const l = Math.hypot(f, s);
    if (l > 1) { f /= l; s /= l; }
    const want = this.robot ? this.robot.run : shell.held.has('run') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (this.stamina <= 0) this.tired = true;
    if (this.stamina > 0.35) this.tired = false;
    const run = want && l > 0.3 && !this.tired;
    this.stamina = clamp(this.stamina + (run ? -dt / 5.5 : dt / 7), 0, 1);
    const v = (run ? RUN : WALK) * (f < 0 ? 0.75 : 1);
    p.v += (v * Math.min(1, l) - p.v) * Math.min(1, dt * 9);
    if (l > 0.02) { this.dir = [(-Math.sin(p.yaw) * f + Math.cos(p.yaw) * s) / Math.max(0.3, Math.hypot(f, s)), (-Math.cos(p.yaw) * f - Math.sin(p.yaw) * s) / Math.max(0.3, Math.hypot(f, s))]; }
    if (p.v > 0.05 && this.dir) M.slide(p, this.dir[0] * p.v * dt, this.dir[1] * p.v * dt, 0.36);
    p.noise = p.v > 3.3 ? 2 : p.v > 0.6 ? 1 : 0;
    this.bobbing += p.v * dt;
    if (Math.floor(this.bobbing / 1.45) !== this.trod) { this.trod = Math.floor(this.bobbing / 1.45); if (p.v > 0.6) this.step(run ? 0.34 : 0.17); }
    // A weak lamp drinks its battery.
    if (this.o.weak) {
      if (p.lit) this.power = Math.max(0, this.power - dt / this.o.weak);
      if (this.power <= 0) p.lit = false;
      for (const c of this.cells) if (!c.gone && Math.hypot(c.x - p.x, c.z - p.z) < 0.95) { c.gone = true; c.g.visible = false; this.power = 1; p.lit = true; shell.sound.play('skill'); shell.pop('סוללה חדשה'); }
    }
  }

  step(v) { const s = this.shell.sound; if (!s.ctx || s.muted) return; const t = s.ctx.currentTime; s.hiss(260 + Math.random() * 90, 120, 0.9, t, 0.09, v); s.tone('sine', 92, 58, t, 0.07, v * 0.8); }

  // Repairing, and untangling a friend
  hands(p, dt) {
    const { shell } = this;
    const on = this.robot ? this.robot.act : shell.held.has('act') || shell.keys.has('KeyE') || shell.keys.has('Space');
    const s = !p.down && this.servers.find((q) => !q.fixed && Math.hypot(q.x - p.x, q.z - p.z) < REACH - 0.35);
    const mate = !p.down && this.people.find((q) => !q.me && q.down && Math.hypot(q.x - p.x, q.z - p.z) < 1.7);
    const it = mate || s;
    if (it !== this.at1) { this.at1 = it; this.work = 0; const e = document.querySelector('#pad-act'); if (e) e.firstChild.textContent = mate ? 'לשחרר' : 'תיקון'; }
    if (!it) { if (this.near) { this.near = false; shell.hint(''); shell.gauge('act', 0); } return; }
    this.near = true;
    if (on) {
      this.work += dt / (mate ? FREE : FIX);
      p.noise = Math.max(p.noise, 1.5);
      if (Math.random() < dt * 14 && s && !mate) { v1.set(s.g.position.x + s.di * 0.12 + (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.5, s.g.position.z + s.dj * 0.12 + (Math.random() - 0.5) * 0.4); this.sparks.burst(v1, 3, ['#ffd98a', '#ffffff'], { v: 2.2, up: 0.6, life: 0.4, size: 0.03 }); if (Math.random() < 0.35) shell.sound.play('lane'); }
      if (this.work >= 1) { this.work = 0; if (mate) { mate.down = false; p.freed += 1; shell.post({ t: 'free', i: mate.i }); shell.pop('שוחרר!', 'big'); shell.sound.play('help'); } else { p.fixes += 1; this.fix(s.k); shell.post({ t: 'fix', k: s.k }); shell.pop('תוקן!', 'big'); } shell.hint(''); this.near = false; this.at1 = null; }
    } else this.work = Math.max(0, this.work - dt * 0.5);
    shell.gauge('act', this.work);
    const key = this.shell.fingers ? 'את הכפתור' : 'E';
    if (this.near) shell.hint(this.work > 0.02 ? `${mate ? 'משחררים' : 'מתקנים'}... ${Math.round(this.work * 100)}%` : mate ? `מחזיקים ${key} כדי לשחרר את ${shell.nameOf(mate.i)}` : `מחזיקים ${key} כדי לתקן`);
  }

  fix(k) {
    const s = this.servers[k];
    if (!s || s.fixed) return;
    s.fixed = true;
    s.bad.visible = false; s.good.visible = true;
    this.shell.sound.play('medal');
    v1.set(s.x, 1.4, s.z);
    this.sparks.burst(v1, 26, ['#7dff9a', '#ffffff'], { v: 4, up: 2, g: 4, life: 0.8, size: 0.05 });
    const left = this.left;
    this.shell.toast(left ? `נשארו <b>${left}</b>` : 'הדלת נפתחה<b>לרוץ ליציאה!</b>', 'ch', left ? 1700 : 2600);
    this.drawMap();
  }

  get left() { return this.servers.filter((s) => !s.fixed).length; }

  // One of the players moves the monsters for all.
  hunt(dt) {
    if (!this.shell.boss) { for (const h of this.hunters) if (h.to2) { h.x += (h.to2.x - h.x) * Math.min(1, dt * 8); h.z += (h.to2.z - h.z) * Math.min(1, dt * 8); let e = (h.to2.yaw - h.yaw) % 6.2832; if (e > Math.PI) e -= 6.2832; if (e < -Math.PI) e += 6.2832; h.yaw += e * Math.min(1, dt * 8); h.mode = h.to2.mode; } } else {
      const prey = this.people.map((p) => ({ x: p.x, z: p.z, lit: p.lit, noise: p.noise, down: p.down || p.out || p.safe > 0 || (!p.me && this.shell.gone(p.i)) }));
      const n = Math.max(1, Math.ceil(dt / 0.04));
      for (let q = 0; q < n; q += 1) for (const h of this.hunters) h.step((dt / n) * (this.left ? 1 : 1.12), prey);
    }
    // Everybody decides for himself whether he has been touched.
    const { me } = this;
    me.safe = Math.max(0, (me.safe || 0) - dt);
    if (!me.down && !me.out && !(me.safe > 0) && !(this.scare > 0)) for (const h of this.hunters) if (h.mode !== 'away' && Math.hypot(h.x - me.x, h.z - me.z) < 1.12 && this.M.sees(h.x, h.z, me.x, me.z)) { this.grab(h); break; }
  }

  grab(h) {
    const { me, shell } = this;
    me.caught += 1;
    this.scare = 1.35;
    this.by = h;
    this.work = 0;
    shell.hint('');
    shell.sound.play('caught');
    shell.sound.play('smash');
    shell.buzz([80, 50, 160]);
    shell.post({ t: 'grab', i: me.i, k: this.hunters.indexOf(h) });
  }

  // One try less, from the door. False when none is left.
  again() {
    const { me, shell } = this;
    this.lives -= 1;
    if (this.lives <= 0) { this.finish(false); return false; }
    [me.x, me.z] = this.M.mid(this.M.w + 1); me.pitch = 0; me.safe = 3; this.stamina = 1; if (this.o.weak) this.power = Math.max(this.power, 0.5); me.lit = true;
    shell.toast(`התעוררתם בכניסה<b>${this.lives === 1 ? 'ניסיון אחרון' : `נשארו ${this.lives} ניסיונות`}</b>`, 'ch', 2300);
    return true;
  }

  rules(dt) {
    const { me, shell, set } = this;
    // Whoever is left without friends goes on like one who came alone.
    this.alone = set.solo || this.people.every((p) => p.me || shell.gone(p.i));
    if (this.alone && me.down) { me.down = false; this.wasDown = false; shell.hint(''); if (!this.again()) return; }
    if (this.scare > 0) {
      this.scare -= dt;
      if (this.scare <= 0) {
        shell.cut();
        this.by?.leave();
        if (this.alone) { if (!this.again()) return; } else { me.down = true; me.wait = REST; }
      }
    }
    if (me.down) { me.wait -= dt; shell.hint(`הכבלים עטפו אתכם. חבר יכול לשחרר, או לחכות ${Math.ceil(Math.max(0, me.wait))} שניות`); if (me.wait <= 0) { me.down = false; me.safe = 3; shell.hint(''); shell.post({ t: 'free', i: me.i }); } this.wasDown = true; } else if (this.wasDown) { this.wasDown = false; me.safe = 3; shell.hint(''); }
    // Out through the door
    if (!this.left) { this.opened = Math.min(1, this.opened + dt * 0.7); if (!me.down && !me.out && Math.hypot(this.out.x - me.x, this.out.z - me.z) < 1.25) { me.out = true; shell.post({ t: 'out', i: me.i }); this.finish(true); return; } }
    if (!this.alone && this.people.every((p) => p.down || p.out || (!p.me && shell.gone(p.i))) && !this.people.some((p) => p.out)) this.finish(false);
    if (Math.floor(this.time * 4) !== this.drew) { this.drew = Math.floor(this.time * 4); this.drawMap(); }
  }

  finish(ok) {
    const { me, set, shell } = this;
    const quick = Math.round(clamp((this.o.par * 1.5 - this.time) / (this.o.par * 1.5), 0, 1) * 500);
    const n = this.servers.length;
    const done = n - this.left;
    const points = Math.min(3000, done * 190 + (ok ? 400 + quick + (set.solo ? (this.lives - 1) * 170 : 150) : 0) + me.freed * 100);
    const stars = !ok ? 0 : !me.caught && this.time < this.o.par * 1.15 ? 3 : me.caught < 2 ? 2 : 1;
    const t = `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`;
    this.end = { ok, stars, points, title: ok ? (stars === 3 ? 'בלי להשאיר עקבות' : 'יצאתם!') : set.solo ? 'הכבלים ניצחו' : 'כולם נתפסו', note: ok ? (set.level === 5 ? 'כל השרתים דולקים. אפשר ללכת הביתה.' : 'קומה אחת פחות. הבאה חשוכה יותר.') : 'פנס כבוי והליכה שקטה: ככה הוא מתקשה למצוא אתכם.', lines: [['שרתים', `${done} מתוך ${n}`], ['זמן', t], ['נתפסתם', me.caught]], v: me.fixes * 100 + me.freed * 80 + (ok ? 150 : 0) - me.caught * 25, text: `${count(me.fixes, 'תיקון אחד', 'תיקונים')}${me.freed ? `, ${count(me.freed, 'שחרור אחד', 'שחרורים')}` : ''}` };
    this.told = false;
    this.over = ok ? 0.4 : 0;
    shell.hint('');
    if (ok) shell.sound.play('win');
  }

  /* ---- what is seen ---- */
  beasts(dt) {
    this.monsters.forEach((m, k) => {
      const h = this.hunters?.[k];
      m.root.visible = !!h;
      m.light.intensity = 0;
      if (!h) return;
      const d = Math.hypot(h.x - this.eye.x, h.z - this.eye.z);
      m.root.visible = d < 24;
      if (!m.root.visible) return;
      let { x, z } = h;
      let y = 1.12 + Math.abs(Math.sin(this.stage.clock * 4.4 + k)) * 0.12;
      if (this.scare > 0 && h === this.by) { const e = this.me; const f = 1.62; x = e.x - Math.sin(e.yaw) * f; z = e.z - Math.cos(e.yaw) * f; y = 1.34; m.root.rotation.y = e.yaw + Math.PI; } else m.root.rotation.y = h.yaw + Math.PI;
      m.root.position.set(x, y, z);
      m.animate(this.stage.clock * (h.mode === 'chase' ? 1.5 : 0.8), dt, h.mode === 'chase' || this.scare > 0 ? 0.75 : 0.05);
      m.light.intensity = this.scare > 0 && h === this.by ? 1.2 : h.mode === 'chase' ? 7 : 3;
    });
  }

  view(dt) {
    const { camera } = this.stage;
    const p = this.eye;
    camera.up.set(0, 1, 0);
    const run = p.v > 3.3;
    const bob = p.me ? Math.min(1, p.v / 2.4) : 0;
    let y = EYE + Math.sin((this.bobbing / 1.45) * Math.PI * 2) * 0.034 * bob * (run ? 1.6 : 1);
    this.lie = (this.lie || 0) + ((p.down ? 1 : 0) - (this.lie || 0)) * Math.min(1, dt * 4);
    y = mix(y, 0.35, this.lie);
    let yaw = p.yaw;
    let pitch = p.pitch || 0;
    let roll = Math.sin((this.bobbing / 2.9) * Math.PI * 2) * 0.007 * bob + this.lie * 1.1;
    let x = p.x;
    let z = p.z;
    if (this.scare > 0 && p.me) { const j = 0.05; yaw += (Math.random() - 0.5) * j; pitch = mix(pitch, 0.02, 0.3) + (Math.random() - 0.5) * j; roll += (Math.random() - 0.5) * j; }
    if (!p.me) { // over a friend's shoulder
      x += Math.sin(yaw) * 0.9 + Math.cos(yaw) * 0.35; z += Math.cos(yaw) * 0.9 - Math.sin(yaw) * 0.35; y = 1.85;
      if (this.M.g[this.M.cell(x, z)]) { x = p.x; z = p.z; }
    }
    camera.position.set(x, y, z);
    camera.rotation.set(pitch, yaw, roll, 'YXZ');
    camera.near = 0.06;
    this.wide = (this.wide || 0) + ((run ? 1 : 0) - (this.wide || 0)) * Math.min(1, dt * 5);
    camera.fov = this.stage.fov(66 + this.wide * 7, 58);
    const l = this.stage.lens?.out.uniforms;
    if (l) l.rush.value = this.scare > 0 ? 0.8 : 0;
    // The hand with the lamp follows a little late.
    this.lag ??= { a: yaw, b: pitch };
    let e = (yaw - this.lag.a) % 6.2832; if (e > Math.PI) e -= 6.2832; if (e < -Math.PI) e += 6.2832;
    this.lag.a += e * Math.min(1, dt * 11);
    this.lag.b += (pitch - this.lag.b) * Math.min(1, dt * 11);
    this.held.visible = p.me && !p.down && !this.end;
    const sway = Math.sin((this.bobbing / 2.9) * Math.PI * 2) * 0.012 * bob;
    this.held.position.set(0.2 + sway, -0.19 + Math.abs(sway) * 0.7 - (run ? 0.03 : 0), -0.42).applyQuaternion(camera.quaternion).add(camera.position);
    this.held.rotation.set(this.lag.b + 0.05, this.lag.a + 0.06, 0, 'YXZ');
    for (const q of this.people) this.body(q, dt);
  }

  body(p, dt) {
    if (p.me) return;
    const w = p.who;
    const by = Math.hypot(p.x - this.eye.x, p.z - this.eye.z);
    // One who stands on one's toes would only hide the hall.
    const show = !p.out && !(this.eye === p) && !this.shell.gone(p.i) && (p.down || by > 0.9);
    if (p.cone) { p.cone.material.opacity = smooth(1.3, 5, by); p.cone.visible = show && p.lit && !p.down && by > 1.3; p.cone.position.set(p.x - Math.sin(p.yaw) * 0.45, 1.25, p.z - Math.cos(p.yaw) * 0.45); p.cone.rotation.set(p.pitch || 0, p.yaw, 0, 'YXZ'); }
    if (p.tag) { p.tag.visible = show; p.tag.position.set(p.x, p.down ? 1 : 2.15, p.z); const d = this.stage.camera.position.distanceTo(p.tag.position); const z = clamp(d * 0.07, 0.35, 1.2); p.tag.scale.set(1.3 * z, 0.34 * z, 1); }
    if (!w) return;
    w.show(show);
    if (!show) return;
    w.root.position.set(p.x, 0, p.z);
    face(w.root, -Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    p.step = (p.step || 0) + p.v * dt * 0.68;
    const c = Math.sin(p.step * 6.283);
    const k = Math.min(1, p.v / 3);
    w.to(p.down ? LAID : STAND, Math.min(1, dt * 8), p.down ? null : { hipL: c * 30 * k + 6 * k, hipR: -c * 30 * k + 6 * k, kneeL: (18 - c * 22) * k, kneeR: (18 + c * 22) * k, armL: -c * 24 * k });
  }

  lights(dt) {
    const { camera } = this.stage;
    const p = this.eye;
    const on = p.lit && !p.down && !(this.end && !this.end.ok);
    // It flickers when they are near, and when the battery is almost gone.
    let near = 99;
    for (const h of this.hunters || []) near = Math.min(near, Math.hypot(h.x - p.x, h.z - p.z));
    const bad = (near < 7 ? 0.35 : 0) + (this.o?.weak && this.power < 0.22 ? 0.5 : 0);
    if (Math.random() < dt * 9 * bad) this.blink = 0.04 + Math.random() * 0.1;
    this.blink = Math.max(0, (this.blink || 0) - dt);
    const full = this.o?.weak ? 0.45 + 0.55 * smooth(0, 0.5, this.power) : 1;
    const want = on ? 46 * full * (this.blink > 0 ? 0.12 : 1) : 0;
    this.lamp.intensity += (want - this.lamp.intensity) * Math.min(1, dt * 40);
    v1.set(0.17, -0.17, -0.66).applyQuaternion(camera.quaternion);
    this.lamp.position.copy(camera.position).add(p.me ? v1 : v1.multiplyScalar(0.2));
    const a = p.me ? this.lag?.a ?? p.yaw : p.yaw;
    const b = p.me ? this.lag?.b ?? 0 : p.pitch || 0;
    v2.set(-Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
    this.lamp.target.position.copy(this.lamp.position).addScaledVector(v2, 8);
    this.lamp.target.updateMatrixWorld();
    const u = this.dust.material.uniforms;
    u.eye.value.copy(camera.position); u.way.value.copy(v2); u.t.value = this.stage.clock; u.on.value = this.lamp.intensity / 46;
    // The nearest broken server throws its red light into the passage.
    let best = null;
    let d = 1e9;
    for (const s of this.servers) { const flick = s.fixed ? 1 : Math.sin(this.stage.clock * 9 + s.k) > -0.3 ? 1 : 0.2; s.lights.color.set(s.fixed ? '#25e070' : '#ff2414').multiplyScalar(s.fixed ? 2.2 : 3.6 * flick); s.bad.material.color.setScalar(1.7 * flick); const e = Math.hypot(s.x - p.x, s.z - p.z) + (s.fixed ? 30 : 0); if (e < d) { d = e; best = s; best.flick = flick; } }
    if (best) { this.alarm.color.set(best.fixed ? '#30ff80' : '#ff2414'); this.alarm.position.set(best.x + best.di * 0.35, 1.5, best.z + best.dj * 0.35); this.alarm.intensity = (best.fixed ? 5 : 9) * best.flick; }
    const open = this.set && !this.left;
    this.gate.intensity = open ? 14 : 1.2;
    this.gate.color.set(open ? '#38ff86' : '#ff5a30');
    this.exitSign.material.color.setScalar(open ? 2.6 : 0.35);
    this.leaf.position.x = this.leaf.userData.x + smooth(0, 1, this.opened || 0) * 1.75;
    air.uAir.value = open ? 0.036 : 0.05;
    if (this.scene0 !== open) { this.scene0 = open; this.stage.scene.environmentIntensity = open ? 0.66 : this.built > 3 ? 0.46 : 0.6; }
  }

  noises(dt) {
    const { sound } = this.shell;
    if (this.shell.mode !== 'run' && this.shell.mode !== 'watch') { this.hum.quiet(); this.crawl.quiet(); return; }
    let near = 99;
    let mad = false;
    for (const h of this.hunters) { const d = Math.hypot(h.x - this.eye.x, h.z - this.eye.z); if (d < near) near = d; if (h.mode === 'chase') mad = true; }
    const k = smooth(16, 2, near);
    this.hum.set(38 + (mad ? 16 : 0) + Math.sin(this.stage.clock * 7) * 3, k * k * 0.16);
    this.crawl.set(150 + k * 200, 0.02 + k * 0.12 * (0.6 + 0.4 * Math.sin(this.stage.clock * 6)));
    // A heart that knows before he does
    this.pulse += dt * mix(0.9, 2.5, Math.max(k, mad ? 0.75 : 0));
    if (this.pulse > 1) { this.pulse -= 1; if (sound.ctx && !sound.muted && k > 0.08) { const t = sound.ctx.currentTime; sound.tone('sine', 62, 40, t, 0.12, 0.6 * k + 0.1); sound.tone('sine', 56, 36, t + 0.17, 0.12, 0.4 * k + 0.05); } }
    // Broken servers call.
    this.beep = (this.beep || 0) + dt;
    if (this.beep > 1.5) { this.beep = 0; let d = 99; for (const s of this.servers) if (!s.fixed) d = Math.min(d, Math.hypot(s.x - this.eye.x, s.z - this.eye.z)); const v = smooth(13, 1, d) * 0.16; if (v > 0.01 && sound.ctx && !sound.muted) { const t = sound.ctx.currentTime; sound.tone('square', 1180, 1180, t, 0.07, v); sound.tone('square', 880, 880, t + 0.11, 0.09, v); } }
  }

  // A plan of the part that has been walked through
  map() {
    const { M } = this;
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', `0 0 ${M.w} ${M.h}`);
    el.setAttribute('class', 'map plan');
    el.innerHTML = '<g class="floor"></g><g class="marks"></g><g class="men"></g>';
    document.querySelector('#extra').replaceChildren(el);
    this.plan = el;
    this.known = new Set();
    this.drawMap();
  }

  drawMap() {
    const { M, plan, me } = this;
    if (!plan) return;
    const here = M.near(me.x, me.z);
    let more = false;
    for (const c of M.cells) if (!this.known.has(c)) { const [x, z] = M.mid(c); const d = Math.hypot(x - me.x, z - me.z); if (c === here || (d < 7.5 && M.sees(me.x, me.z, x, z))) { this.known.add(c); more = true; const q = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); q.setAttribute('x', c % M.w); q.setAttribute('y', Math.floor(c / M.w)); q.setAttribute('width', 1.02); q.setAttribute('height', 1.02); plan.children[0].append(q); } }
    void more;
    const at = (x, z) => [(x / CELL + M.w / 2).toFixed(2), (z / CELL + M.h / 2).toFixed(2)];
    plan.children[1].innerHTML = this.servers.filter((s) => this.known.has(s.cell)).map((s) => `<rect x="${s.i + 0.1}" y="${s.j + 0.1}" width=".8" height=".8" fill="${s.fixed ? '#30d070' : '#ff3b28'}"/>`).join('') + (this.known.has(M.exit.cell) || !this.left ? `<rect x="${M.exit.i}" y="${M.exit.j}" width="1" height="1" fill="${this.left ? '#8a8f95' : '#30ff80'}"/>` : '');
    plan.children[2].innerHTML = this.people.filter((p) => !p.out).map((p) => { const [x, y] = at(p.x, p.z); return p.me ? `<path d="M0-.95L.62.6 0 .25-.62.6z" fill="#ffc926" transform="translate(${x} ${y}) rotate(${((-p.yaw * 180) / Math.PI).toFixed(0)})"/>` : `<circle cx="${x}" cy="${y}" r=".5" fill="${COLOURS[p.i]}" opacity="${p.down ? 0.5 : 1}"/>`; }).join('');
  }

  // On the start screen: him, his lamp, and two red eyes further down.
  idle(dt) {
    const { camera, tall } = this.stage;
    const { x, z } = this.at0;
    const p = this.amir;
    const free = !this.M.g[this.M.w + 2];
    // Along the first passage
    const dx = free ? 1 : 0;
    const dz = free ? 0 : 1;
    const px = x + dx * 0.4;
    const pz = z + dz * 0.4;
    p.root.position.set(px, 0, pz);
    face(p.root, -dx + dz * 0.25, 0, -dz + dx * 0.25);
    p.to(STAND, 1, { look: Math.sin(this.menu * 0.7) * 12, nod: Math.sin(this.menu * 0.9) * 2 });
    const d = tall ? 3 : 2.6;
    camera.up.set(0, 1, 0);
    camera.position.set(px - dx * d * 0.62, 1.5, pz - dz * d * 0.62);
    // The camera has the wall behind it, so it looks with a wide angle.
    camera.lookAt(px + dx, tall ? 1.18 : 1.1, pz + dz);
    camera.near = 0.06;
    camera.fov = this.stage.fov(tall ? 74 : 62, 46);
    this.lamp.intensity = 11;
    this.lamp.position.set(px - dx * 1.5 + dz * 0.8, 1.9, pz - dz * 1.5 - dx * 0.8);
    this.lamp.target.position.set(px + dx * 2, 1.1, pz + dz * 2);
    this.lamp.target.updateMatrixWorld();
    p.root.updateMatrixWorld(true);
    p.bone('Bip01_R_Hand').getWorldPosition(this.held.position);
    this.held.position.y -= 0.02;
    this.held.rotation.set(-0.25, Math.atan2(dx, dz) + 0.3, 0, 'YXZ');
    this.held.visible = true;
    this.gate.intensity = 0;
    this.opened = 0;
    this.leaf.position.x = this.leaf.userData.x;
    const m = this.monsters[0];
    this.monsters[1].root.visible = false;
    m.root.visible = true;
    m.root.position.set(px + dx * 3.6 + dz * 0.35, 1.25 + Math.sin(this.menu * 1.7) * 0.08, pz + dz * 3.6 - dx * 0.35);
    m.root.rotation.y = Math.atan2(-dx, -dz) + Math.PI;
    m.animate(this.menu * 0.8, dt, 0.35);
    m.light.intensity = 6;
    this.alarm.intensity = 5 + Math.sin(this.menu * 7) * 2;
    this.alarm.color.set('#ff2414');
    this.alarm.position.set(px + dx * 1.6 - dz * 0.7, 1.7, pz + dz * 1.6 + dx * 0.7);
    for (const s of this.servers) s.lights.color.set('#ff2414').multiplyScalar(2);
    air.uAir.value = 0.05;
    this.dust.material.uniforms.on.value = 0;
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0;
  }

  hud() {
    const { me, shell, set } = this;
    const n = this.servers.length;
    let d = 1e9;
    if (this.left) { for (const s of this.servers) if (!s.fixed) d = Math.min(d, Math.hypot(s.x - me.x, s.z - me.z)); } else d = Math.hypot(this.out.x - me.x, this.out.z - me.z);
    const more = [this.o.weak ? `סוללה ${Math.round(this.power * 100)}%` : '', this.alone ? `ניסיונות ${this.lives}` : ''].filter(Boolean).join(' · ');
    shell.hud({ score: `${n - this.left}/${n}`, sub: this.tired ? 'בלי אוויר' : 'שרתים', goal: `${this.left ? 'השרת הקרוב' : '<b>היציאה</b>'}: <b>${metres(d)}</b>${more ? ` · ${more}` : ''}` });
    if (!set.solo) shell.board(this.people.map((p) => [p.i, p.out ? 'בחוץ' : p.down ? 'תפוס' : p.fixes]));
  }

  /* ---- friends ---- */
  at() {
    const p = this.me;
    const list = [p.x, p.z, p.yaw % 6.2832, p.pitch, p.v, (p.lit ? 1 : 0) + (p.down || this.scare > 0 ? 2 : 0) + (p.out ? 4 : 0), p.noise];
    if (this.shell.boss) for (const h of this.hunters) list.push(h.x, h.z, h.yaw % 6.2832, ['roam', 'hear', 'chase', 'away'].indexOf(h.mode));
    return list;
  }

  moves(i, a) {
    const p = this.people.find((q) => q.i === i);
    if (!p || p.me || a.length < 7) return;
    p.to = { x: a[0], z: a[1], yaw: a[2], pitch: a[3] };
    p.v = clamp(a[4], 0, 6); p.lit = !!(a[5] & 1); p.out = !!(a[5] & 4) || p.out; p.noise = clamp(a[6], 0, 2);
    if (this.shell.room?.boss === i && a.length >= 7 + this.hunters.length * 4) this.hunters.forEach((h, k) => { const [x, z, yaw, m] = a.slice(7 + k * 4, 11 + k * 4); h.to2 = { x, z, yaw, mode: ['roam', 'hear', 'chase', 'away'][m] || 'roam' }; });
  }

  drift(p, dt) {
    if (!p.to) return;
    const f = Math.min(1, dt * 10);
    p.x += (p.to.x - p.x) * f; p.z += (p.to.z - p.z) * f; p.pitch += (p.to.pitch - p.pitch) * f;
    let e = (p.to.yaw - p.yaw) % 6.2832; if (e > Math.PI) e -= 6.2832; if (e < -Math.PI) e += 6.2832;
    p.yaw += e * f;
  }

  fact(i, e) {
    const p = this.people.find((q) => q.i === i);
    if (!p) return;
    if (e.t === 'fix') { if (!this.servers[e.k]?.fixed) p.fixes += 1; this.fix(e.k); } else if (e.t === 'grab') { p.down = true; p.caught += 1; this.hunters[e.k]?.leave(); this.shell.toast(`${this.shell.nameOf(i)} נתפס`, '', 1900); } else if (e.t === 'free') { const q = this.people.find((u) => u.i === e.i); if (q) { q.down = false; if (q.me) this.shell.pop('שוחררתם!', 'big'); } if (e.i !== i) p.freed += 1; } else if (e.t === 'out') { p.out = true; this.shell.toast(`${this.shell.nameOf(i)} בחוץ`, '', 1700); }
  }

  watch(i) { const p = this.people.find((q) => q.i === i); if (p) this.eye = p; }

  hush() { this.hum.quiet(); this.crawl.quiet(); this.letGo = true; document.exitPointerLock?.(); setTimeout(() => { this.letGo = false; }, 300); }

  pose() { const c = this.stage.camera; const was = [c.position.clone(), c.rotation.clone(), c.fov]; const o = this.menu; this.amir.show(true); this.at0 ??= {}; [this.at0.x, this.at0.z] = this.M.mid(this.M.w + 1); this.menu = 1; this.idle(0.016); this.lamp.intensity = 11; this.menu = o; return () => { this.amir.show(false); c.position.copy(was[0]); c.rotation.copy(was[1]); c.fov = was[2]; }; }

  // Knows the way, and runs when it has to
  bot(skill = 0.9) {
    this.robot = { go: [0, 0], run: false, act: false };
    let flee = 0;
    return () => {
      const { me, M, robot } = this;
      if (!me || me.down || this.end) return;
      const here = M.near(me.x, me.z);
      let h0 = null;
      let d0 = 1e9;
      for (const h of this.hunters) { const d = Math.hypot(h.x - me.x, h.z - me.z); if (d < d0) { d0 = d; h0 = h; } }
      if (h0 && h0.mode === 'chase' && d0 < 5 + skill * 4 && M.sees(me.x, me.z, h0.x, h0.z)) flee = 100;
      flee -= 1;
      const f0 = M.field(here);
      let to;
      const mate = this.people.find((q) => !q.me && q.down);
      if (flee > 0) { const hf = M.field(M.near(h0.x, h0.z)); let b = -1e9; for (const c of M.cells) if (f0[c] < 9) { const v = hf[c] - f0[c] * 0.9 + (hf[c] > f0[c] ? 0 : -20); if (v > b) { b = v; to = c; } } } else { const all = mate ? [M.near(mate.x, mate.z)] : this.left ? this.servers.filter((s) => !s.fixed).map((s) => s.cell) : [M.exit.cell]; const k = this.set.solo ? 0 : this.me.i % all.length; to = [...all].sort((a, b) => f0[a] - f0[b])[Math.min(k, all.length - 1)]; }
      robot.act = flee <= 0 && (mate ? Math.hypot(mate.x - me.x, mate.z - me.z) < 1.5 : this.servers.some((s) => !s.fixed && Math.hypot(s.x - me.x, s.z - me.z) < REACH - 0.4));
      robot.run = flee > 0;
      const f = M.field(to);
      let next = here;
      for (const q of [1, -1, M.w, -M.w]) if (f[here + q] < f[next] && !M.g[here + q]) next = here + q;
      let [gx, gz] = M.mid(next);
      if (next === here && !this.left) { gx = this.out.x; gz = this.out.z; } else if (next === here && !mate) { const s = this.servers.find((q) => !q.fixed && q.cell === here); if (s) { gx = s.x; gz = s.z; } }
      const a = Math.atan2(-(gx - me.x), -(gz - me.z));
      const far = Math.hypot(gx - me.x, gz - me.z);
      let e = (a - me.yaw) % 6.2832; if (e > Math.PI) e -= 6.2832; if (e < -Math.PI) e += 6.2832;
      me.yaw += clamp(e, -0.16, 0.16);
      robot.go = far > 0.12 && !robot.act ? [Math.cos(e), -Math.sin(e)] : [0, 0];
    };
  }
}
export { breathe, mat };
