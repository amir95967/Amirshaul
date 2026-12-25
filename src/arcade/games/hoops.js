// Three-point contest: five spots, a clock, and a ring that does not always stand still.
import { COLOURS, Glide, Kit, Sparks, THREE, clamp, flick, from, mat, mix, rng, smooth, tag } from '../stage.js';
import { crown, palm, shade, tree } from '../../game/kit.js';
import { breathe, ground } from '../../game/mats.js';
import { BALL, Flight, HIGH, RING, STEP, perfect } from '../sim/hoops.js';
import { Crowd } from '../../game/people.js';

const DAY = { top: '#4a7db8', low: '#f6d3a4', soil: '#9c8767', sun: '#ffd09a', power: 6.2, dir: from(-140, 36), env: 1.5, cloud: 0.55, haze: 0.0052, hazeC: '#d9c4a6', glow: 0.3, lit: 0.5, disc: 1 };
const DUSK = { top: '#27407e', low: '#f0a578', soil: '#3a3340', sun: '#ffb27a', power: 3.6, dir: from(-120, 18), env: 2.2, cloud: 0.7, haze: 0.0044, hazeC: '#a97f7c', glow: 0.4, lit: 1.8, disc: 1.2, dusk: 1 };
const NIGHT = { top: '#0a1130', low: '#4a3a56', soil: '#0c0d14', sun: '#a9bcff', power: 1.1, dir: from(-34, 48), env: 1.1, cloud: 0.5, haze: 0.0056, hazeC: '#2a2338', glow: 0.05, lit: 2.7, disc: 0, dusk: 1 };
const SEA = { top: '#3f78b8', low: '#ffd9a8', soil: '#4a4038', sun: '#ffd29a', power: 5.4, dir: from(150, 26), env: 1.5, cloud: 0.9, haze: 0.0042, hazeC: '#e0c4a4', glow: 0.35, lit: 0.6, disc: 1.3 };
const HALL = { top: '#05070b', low: '#16161c', soil: '#07090c', sun: '#fff2e0', power: 3.4, dir: from(-160, 74), env: 1.25, cloud: 0, haze: 0.003, hazeC: '#101117', glow: 0, lit: 1, disc: 0, room: 1 };
// kind: how forgiving a swipe is, half the width of the perfect zone; goal: what one, two and three stars take
const STAGES = [
  { light: DAY, place: 'yard', far: 6.75, kind: 0.32, time: 95, goal: [10, 22, 36] },
  { light: DUSK, place: 'yard', far: 7.9, kind: 0.28, time: 92, goal: [10, 22, 36] },
  { light: NIGHT, place: 'yard', far: 6.75, kind: 0.3, time: 95, slide: 1.05, goal: [9, 18, 28] },
  { light: SEA, place: 'beach', far: 6.75, kind: 0.28, time: 95, wind: 0.62, goal: [9, 18, 28] },
  { light: NIGHT, place: 'yard', far: 7.2, kind: 0.25, time: 70, goal: [10, 21, 34] },
  { light: HALL, place: 'hall', far: 7.24, kind: 0.23, time: 84, slide: 0.75, goal: [11, 21, 32] },
];
const SPOTS = [-1.28, -0.64, 0, 0.64, 1.28, 0.64, 0, -0.64, -1.28]; // where one stands, as angles around the ring: there and back
const EACH = 4;
const PACE = 1.9; // screens a second: a natural flick

export default class Hoops {
  constructor(stage, shell) { Object.assign(this, { stage, shell, way: true, cap: 110 }); }

  async load() {
    const { stage } = this;
    stage.outdoors('hoops0', DAY);
    stage.shadows(11, 60);
    await stage.load(['concrete', 'asphalt', 'shikun', 'stone', 'tower', 'paint', 'metal', 'leaf', 'palm', 'bark', 'court', 'brick', 'crowd', 'wood', 'sand', 'pavers']);
    this.balls = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(BALL, 36, 24), breathe(new THREE.MeshStandardMaterial({ map: leather(), bumpMap: null, roughness: 0.62, color: '#ffffff' }))); m.castShadow = true; m.visible = false; stage.scene.add(m); return m; });
    this.mine = new THREE.Mesh(this.balls[0].geometry, this.balls[0].material.clone());
    breathe(this.mine.material);
    this.mine.castShadow = true;
    stage.scene.add(this.mine);
    this.sparks = new Sparks(stage.scene, 90);
    this.smoke = new Sparks(stage.scene, 60, { soft: stage.camera });
    this.hoop();
    this.arrow();
    this.amir = await stage.man('college');
    this.crowd = new Crowd(stage.scene, 4);
    this.court(0);
    if (stage.level) this.folk();
  }

  async folk() {
    const say = ['talk', 'phone_text', 'idle', 'talk'];
    await Promise.all([1, 0, 4, 5].map(async (i, n) => {
      const m = await this.crowd.man(i);
      if (!m) return;
      const clip = m.moves.animations.find((a) => a.name === say[n]) || m.moves.animations[0];
      m.mixer.clipAction(clip).play();
      m.mixer.setTime(n * 1.3);
      // Behind the ring, where nobody stands between the eye and the ball.
      m.root.position.set([-6.6, -5.7, 5.9, 6.9][n], 0, [-1.5, -2, -1.9, -1.3][n]);
      m.root.rotation.y = [0.95, 0.5, -0.5, -1][n];
      m.root.visible = true;
      (this.men ??= []).push(m);
    }));
  }

  /* ---- where it is played ---- */
  court(n) {
    const o = STAGES[n];
    this.o = o;
    const { stage } = this;
    if (this.made === `${o.place}${o.light.top}`) { this.lines(o); return; }
    this.made = `${o.place}${o.light.top}`;
    stage.outdoors(`hoops${n}`, o.light);
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => m.geometry?.dispose()); }
    const k = new Kit();
    const r = rng(31 + n);
    const hall = o.place === 'hall';
    const night = o.light === NIGHT;
    if (hall) this.arena(k, r); else {
      k.quad('concrete', 0, 0, 5.2, 17, 15.4, { rx: -Math.PI / 2, c: '#3f7f9c' });
      k.quad('concrete', 0, 0.004, 2.55, 4.9, 6.2, { rx: -Math.PI / 2, c: '#d8703f' });
      k.quad(o.place === 'beach' ? 'sand' : 'asphalt', 0, -0.03, 0, 160, 160, { rx: -Math.PI / 2, c: o.place === 'beach' ? '#e8d2a6' : '#a9a49c' });
      // The fence of every such court
      const post = (x, z) => k.cyl('metal', x, 2, z, 0.045, 4, { c: '#5d6b70', n: 8 });
      for (let x = -9; x <= 9.01; x += 3) { post(x, -3.4); post(x, 14); }
      for (let z = -3.4; z <= 14.1; z += 2.9) { post(-9, z); post(9, z); }
      for (const y of [0.1, 3.95]) { for (const z of [-3.4, 14]) k.cyl('metal', 0, y, z, 0.035, 18, { rz: Math.PI / 2, c: '#5d6b70', n: 7 }); for (const x of [-9, 9]) k.cyl('metal', x, y, 5.3, 0.035, 17.4, { rx: Math.PI / 2, c: '#5d6b70', n: 7 }); }
      // A bench, a bin, a place to drink
      for (const x of [-7.9, 7.9]) { k.box('wood', x, 0.45, 5.6, 0.42, 0.07, 2.2, { c: '#c79a62' }); k.box('wood', x + Math.sign(x) * 0.22, 0.8, 5.6, 0.06, 0.4, 2.2, { c: '#c79a62' }); for (const z of [4.7, 6.5]) k.box('metal', x, 0.22, z, 0.36, 0.44, 0.06, { c: '#3a3f45' }); shade(k, x, -5.6, 1.2, 2.8); }
      k.cyl('paint', -8.2, 0.45, 8.4, 0.26, 0.9, { c: '#2f7a4a', n: 18 });
      if (night || o.light === DUSK) for (const [x, z] of [[-8.6, -3], [8.6, -3], [-8.6, 9], [8.6, 9]]) { k.cyl('metal', x, 4.4, z, 0.09, 8.8, { c: '#6a7076', n: 10 }); k.box('gloss', x * 0.955, 8.7, z * 0.97, 1.3, 0.4, 0.3, { ry: Math.atan2(-x, 5 - z), rx: 0.5, c: '#2b2f34' }); k.box('glow', x * 0.94, 8.62, z * 0.96 + 0.06, 1.15, 0.3, 0.06, { ry: Math.atan2(-x, 5 - z), rx: 0.5, c: '#fff1d6', glow: 11, b: 0 }); }
      this.around(k, r, o);
    }
    this.world = stage.add(k);
    if (!hall) this.world.add(...this.fence());
    if (o.place === 'beach') { const w = new THREE.Mesh(new THREE.PlaneGeometry(500, 260), ground('water')); const uv = w.geometry.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 22); w.rotation.x = -Math.PI / 2; w.position.set(0, -0.02, -150); this.world.add(w); }
    // Lamps for the dark: what they give is a real light with a shadow
    this.lamps ??= [new THREE.SpotLight('#ffeccc', 0, 30, 0.85, 0.7, 1.2), new THREE.SpotLight('#ffeccc', 0, 30, 0.85, 0.7, 1.2)];
    this.lamps.forEach((l, i) => { l.position.set(i ? 8 : -8, 9, 6); l.target.position.set(0, 1, 2); l.castShadow = i === 0 && stage.level > 0; l.shadow.mapSize.setScalar(1024); l.shadow.bias = -0.0006; l.intensity = night ? 170 : hall ? 120 : o.light === DUSK ? 60 : 0; if (!l.parent) stage.scene.add(l, l.target); });
    for (const m of this.men || []) m.root.visible = !hall;
    stage.focus(0, 0, 4);
    this.lines(o);
  }

  around(k, r, o) {
    const beach = o.place === 'beach';
    if (!beach) {
      const wall = [[-22, -20, 'shikun'], [-4, -24, 'shikun'], [15, -21, 'stone'], [-30, 2, 'shikun'], [31, 0, 'shikun'], [-28, 24, 'stone'], [28, 26, 'shikun'], [0, 40, 'shikun']];
      for (const [x, z, kind] of wall) { const w = 15 + r() * 4; const h = 11 + Math.floor(r() * 3) * 3; const ry = Math.abs(x) > 25 ? Math.PI / 2 : 0; k.box(kind, x, h / 2, z, w, h, 11, { ry, c: ['#e9e2d2', '#d9d2c4', '#efe6d4', '#e2d3bd'][Math.floor(r() * 4)], grime: 0.3 }); k.box('concrete', x, h + 0.3, z, ry ? 11.4 : w + 0.4, 0.8, ry ? w + 0.4 : 11.4, { c: '#cfc8ba' }); for (let q = -1; q <= 1; q += 1) k.cyl('paint', x + (ry ? 0 : q * 4), h + 1.5, z + (ry ? q * 4 : 0), 0.4, 1.3, { c: '#eceae4', n: 10 }); }
      for (let i = 0; i < 16; i += 1) { const a = r() * 6.28; const d = 70 + r() * 90; const h = 30 + r() * 70; k.box('tower', Math.sin(a) * d, h / 2, 4 - Math.cos(a) * d, 16, h, 15, { ry: r() * 1.5, c: '#c9d2da' }); }
      for (const [x, z] of [[-11.5, -6], [-5, -8.5], [5.5, -8], [12, -5], [-12.5, 6], [12.8, 9]]) tree(k, r, x, 0, z, { h: 3.2 + r(), w: 2.2, tall: 1.8, cards: 44, tint: '#9fb487' });
      for (let i = 0; i < 12; i += 1) crown(k, r, -8.4 + i * 1.55, 0.35, -4.4, 0.7, 0.5, 14, '#8fa07a', 0, 0.8);
    } else {
      for (const [x, z] of [[-11, -6], [-6.5, -8], [6, -7.5], [11.5, -6], [-12, 5], [12.4, 7], [-13, 13], [13, 1]]) palm(k, r, x, 0, z, 6 + r() * 3);
      for (let i = 0; i < 7; i += 1) { const x = -16 + i * 5.4; const z = -13 - r() * 4; k.cyl('paint', x, 1.1, z, 0.03, 2.2, { c: '#f3f0e8', n: 7 }); k.shape('canvas', new THREE.ConeGeometry(1.35, 0.5, 8, 1, true), x, 2.25, z, { c: ['#e4442e', '#ffc926', '#2a63b8', '#f4f4f0'][i % 4] }); k.box('canvas', x + 0.9, 0.25, z + 0.4, 0.6, 0.08, 1.7, { c: '#f4f4f0', rx: 0.1 }); }
      for (let i = 0; i < 9; i += 1) { const a = 2.3 + r() * 1.7; const d = 60 + r() * 60; const h = 24 + r() * 46; k.box(r() < 0.5 ? 'tower' : 'shikun', Math.sin(a) * d, h / 2, 4 - Math.cos(a) * d, 15, h, 13, { ry: r(), c: '#dcd6ca' }); }
    }
  }

  arena(k, r) {
    k.quad('court', 0, 0, 5.4, 15.4, 17, { rx: -Math.PI / 2 });
    k.quad('paint', 0, -0.01, 6, 23, 26, { rx: -Math.PI / 2, c: '#1b2a4a' });
    k.quad('paint', 0, 0.004, 2.55, 4.9, 6.2, { rx: -Math.PI / 2, c: '#c42b2f' });
    // Stands on every side, going up into the dark
    const stand = (x, z, ry, w) => { for (let i = 0; i < 5; i += 1) { const d = 1.4 + i * 2.7; k.quad('crowd', x + Math.sin(ry) * -d, 1.6 + i * 2.35, z + Math.cos(ry) * -d, w, 3.1, { ry, rx: -0.42, uv: [w / 13, 0.98], c: i > 3 ? '#8d8d96' : '#ffffff', glow: 0.95 - i * 0.1 }); } k.box('paint', x, 0.55, z, w, 1.1, 0.16, { ry, c: '#101319' }); k.box('glow', x + Math.sin(ry) * 0.1, 0.62, z + Math.cos(ry) * 0.1, w, 0.55, 0.03, { ry, c: '#ffc926', glow: 1.25, b: 0 }); };
    stand(0, -6.4, 0, 26); stand(0, 19, Math.PI, 26); stand(-11.6, 6, Math.PI / 2, 27); stand(11.6, 6, -Math.PI / 2, 27);
    for (const x of [-7, -2.4, 2.4, 7]) for (const z of [0, 6, 12]) { k.box('metal', x, 13.2, z, 2.6, 0.2, 0.7, { c: '#22252a' }); k.box('glow', x, 13.06, z, 2.3, 0.05, 0.5, { c: '#fff6e8', glow: 13, b: 0 }); }
    k.box('paint', 0, 9.6, 5.4, 5, 2.6, 5, { c: '#0d0e12' });
    this.cube ??= [0, 1, 2, 3].map((i) => { const m = this.stage.sign(['ליגת העל', 'שלשות'], 4.7, 2.3, { px: 256, bg: '#101218', fg: '#ffc926', sizes: [110, 84], lit: 1.7 }); const a = (i * Math.PI) / 2; m.position.set(Math.sin(a) * 2.53, 9.6, 5.4 + Math.cos(a) * 2.53); m.rotation.y = a; this.stage.scene.add(m); return m; });
    if (r() > 2) k.box('paint', 0, 0, 0, 1, 1, 1);
  }

  fence() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#8fa0a6'; g.lineWidth = 3.4;
    g.beginPath(); for (const o of [-64, 0, 64]) { g.moveTo(o, 0); g.lineTo(o + 64, 64); g.moveTo(o + 64, 0); g.lineTo(o, 64); } g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
    this.wire ??= breathe(new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }));
    return [[0, -3.4, 0, 18], [0, 14, 0, 18], [-9, 5.3, Math.PI / 2, 17.4], [9, 5.3, Math.PI / 2, 17.4]].map(([x, z, ry, w]) => { const g2 = new THREE.PlaneGeometry(w, 3.9); const uv = g2.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * w * 7, uv.getY(i) * 27); const m = new THREE.Mesh(g2, this.wire); m.position.set(x, 2, z); m.rotation.y = ry; return m; });
  }

  // The painted lines, with the arc at the distance of this stage.
  lines(o) {
    if (this.paint) { this.stage.scene.remove(this.paint); this.paint.traverse((m) => m.geometry?.dispose()); }
    const k = new Kit();
    const c = '#f6f3ea';
    const y = 0.008;
    k.shape('mark', new THREE.RingGeometry(o.far - 0.32, o.far - 0.26, 70, 1, Math.PI * 1.02, Math.PI * 0.96), 0, y, 0, { rx: -Math.PI / 2, c, uv: [3, 3] });
    for (const x of [-2.45, 2.45]) k.quad('mark', x, y, 2.55, 0.06, 6.2, { rx: -Math.PI / 2, c });
    k.quad('mark', 0, y, 5.65, 4.96, 0.06, { rx: -Math.PI / 2, c });
    k.shape('mark', new THREE.RingGeometry(1.77, 1.83, 48), 0, y, 5.65, { rx: -Math.PI / 2, c, uv: [2, 2] });
    k.quad('mark', 0, y, -0.55, 15, 0.06, { rx: -Math.PI / 2, c });
    for (const x of [-7.4, 7.4]) k.quad('mark', x, y, 6, 0.06, 13, { rx: -Math.PI / 2, c });
    for (const a of SPOTS.slice(0, 5)) k.shape('mark', new THREE.CircleGeometry(0.34, 30), Math.sin(a) * o.far, y + 0.002, Math.cos(a) * o.far, { rx: -Math.PI / 2, c: '#ffc926' });
    this.paint = this.stage.add(k);
  }

  hoop() {
    const { stage } = this;
    const k = new Kit();
    // What moves: board, ring, net
    k.box('gloss', 0, 3.435, -0.4, 1.83, 1.07, 0.035, { c: '#e9eef0', b: 0.01 });
    for (const [x, y, w, h] of [[0, 3.95, 1.83, 0.05], [0, 2.92, 1.83, 0.05], [-0.89, 3.435, 0.05, 1.07], [0.89, 3.435, 0.05, 1.07], [0, 3.6, 0.63, 0.045], [0, 3.17, 0.63, 0.045], [-0.29, 3.385, 0.045, 0.47], [0.29, 3.385, 0.045, 0.47]]) k.box('paint', x, y, -0.378, w, h, 0.012, { c: '#d8432f', b: 0 });
    k.box('rubber', 0, 2.89, -0.4, 1.86, 0.05, 0.06, { c: '#1c1d20' });
    k.shape('gloss', new THREE.TorusGeometry(RING, 0.0095, 10, 44), 0, HIGH, 0, { rx: Math.PI / 2, c: '#f0561d' });
    k.box('gloss', 0, HIGH - 0.02, -0.3, 0.16, 0.03, 0.16, { c: '#f0561d' });
    k.box('metal', 0, 3.2, -0.62, 0.16, 0.5, 0.36, { c: '#4b5157' });
    this.top = stage.add(k);
    const p = new Kit();
    p.tube('metal', [[0, 0, -1.7], [0, 2.2, -1.72], [0, 3.05, -1.5], [0, 3.25, -0.78]], 0.09, { c: '#33404a', n: 14, steps: 26 });
    p.box('paint', 0, 0.9, -1.7, 0.42, 1.8, 0.4, { c: '#c42b2f', b: 0.08 });
    p.box('metal', 0, 3.26, -0.82, 2.9, 0.09, 0.09, { c: '#33404a' });
    stage.add(p);
    // The net: 12 threads, 6 knots each
    this.net = { n: 12, m: 6, p: [], o: [] };
    const { net } = this;
    for (let j = 0; j < net.m; j += 1) for (let i = 0; i < net.n; i += 1) { const a = ((i + (j % 2) * 0.5) / net.n) * Math.PI * 2; const q = RING * [1, 0.86, 0.72, 0.62, 0.56, 0.56][j]; const v = [Math.cos(a) * q, HIGH - j * 0.085, Math.sin(a) * q]; net.p.push(new THREE.Vector3(...v)); net.o.push(new THREE.Vector3(...v)); }
    net.links = [];
    for (let j = 0; j < net.m - 1; j += 1) for (let i = 0; i < net.n; i += 1) for (const s of j % 2 ? [0, 1] : [0, -1]) net.links.push([j * net.n + i, (j + 1) * net.n + ((i + s + net.n) % net.n)]);
    for (let i = 0; i < net.n; i += 1) net.links.push([(net.m - 1) * net.n + i, (net.m - 1) * net.n + ((i + 1) % net.n)]);
    net.len = net.links.map(([a, b]) => net.p[a].distanceTo(net.p[b]));
    net.was = net.p.map((v) => v.clone());
    net.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 5), breathe(new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.9 })), net.links.length);
    net.mesh.frustumCulled = false;
    net.mesh.castShadow = true;
    stage.scene.add(net.mesh);
  }

  // The net swings and is pulled along by a ball that goes through.
  sway(dt, hx) {
    const { net } = this;
    const h = Math.min(dt, 0.02);
    net.p.forEach((v, i) => {
      if (i < net.n) { v.set(net.o[i].x + hx, net.o[i].y, net.o[i].z); return; }
      const w = net.was[i];
      const x = v.x + (v.x - w.x) * 0.965 + this.gust * h * h * 0.4;
      const y = v.y + (v.y - w.y) * 0.965 - 6 * h * h;
      const z = v.z + (v.z - w.z) * 0.965;
      w.copy(v);
      v.set(x, y, z);
      // Keeps its bell shape
      v.x += (net.o[i].x + hx - v.x) * 0.05; v.z += (net.o[i].z - v.z) * 0.05;
      for (const f of this.air) { if (f.y > HIGH + 0.1 || f.y < HIGH - 0.7) continue; const dx = v.x - f.x; const dz = v.z - f.z; const dy = v.y - f.y; const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < BALL + 0.012 && d > 1e-5) { const q = (BALL + 0.012 - d) / d; v.x += dx * q; v.y += dy * q; v.z += dz * q; } }
    });
    for (let k = 0; k < 3; k += 1) net.links.forEach(([a, b], i) => { const p = net.p[a]; const q = net.p[b]; const d = v3.subVectors(q, p); const l = d.length() || 1e-6; const e = ((l - net.len[i]) / l) * 0.5; d.multiplyScalar(e); if (a >= net.n) { p.add(d); q.sub(d); } else q.sub(d.multiplyScalar(2)); });
    net.links.forEach(([a, b], i) => { const p = net.p[a]; const q = net.p[b]; v3.subVectors(q, p); const l = v3.length(); q4.setFromUnitVectors(UP, v3.multiplyScalar(1 / l)); m4.compose(v2.addVectors(p, q).multiplyScalar(0.5), q4, sc.set(1, l, 1)); net.mesh.setMatrixAt(i, m4); });
    net.mesh.instanceMatrix.needsUpdate = true;
  }

  arrow() {
    const s = new THREE.Shape([[0, 0.09], [0.46, 0.09], [0.46, 0.24], [0.86, 0], [0.46, -0.24], [0.46, -0.09], [0, -0.09]].map(([x, y]) => new THREE.Vector2(x, y)));
    this.vane = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#3fd0ff', side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    this.vane.position.set(0, 4.5, -0.3);
    this.vane.visible = false;
    this.stage.scene.add(this.vane);
  }

  /* ---- the contest ---- */
  show(n) { this.set = null; this.menu = 0.001; this.court(n); this.spot = 2; this.air = []; this.gust = 0; this.t = 0; this.balls.forEach((b) => { b.visible = false; }); this.amir.root.visible = true; this.mine.visible = true; for (const c of this.cube || []) c.visible = this.o.place === 'hall'; this.vane.visible = false; }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.court(set.level);
    for (const c of this.cube || []) c.visible = this.o.place === 'hall';
    this.dice = rng(set.seed);
    this.spot = 0;
    this.left = EACH;
    this.score = 0;
    this.made_ = 0;
    this.shots = 0;
    this.run = 0;
    this.best = 0;
    this.time = this.o.time;
    this.t = 0;
    this.air = [];
    this.next = 0;
    this.walk = 0;
    this.phase = 'wait';
    this.over = 0;
    this.gust = 0;
    this.eye = null;
    for (const t of this.tags || []) t.removeFromParent();
    this.others = set.players.filter((p) => !p.me).map((p) => ({ i: p.i, score: 0, shots: 0, tag: tag(this.stage.scene, p.name, COLOURS[p.i]) }));
    this.tags = this.others.map((q) => q.tag);
    this.tags.forEach((t) => { t.visible = false; t.scale.multiplyScalar(0.8); });
    this.amir.root.position.set(2.5, 0, -1.5);
    this.amir.root.rotation.y = Math.PI + 0.1;
    this.amir.root.visible = true;
    this.balls.forEach((b) => { b.visible = false; b.material.color.set('#ffffff'); });
  }

  go() { this.phase = 'play'; if (this.set.level === 0) this.shell.hint('החליקו למעלה כדי לזרוק'); }

  // Where the ring is at a moment.
  ring(t) { const a = this.o.slide || 0; return { x: Math.sin(t * 0.95) * a, vx: Math.cos(t * 0.95) * 0.95 * a }; }

  get place() { const a = SPOTS[this.spot]; return [Math.sin(a) * this.o.far, Math.cos(a) * this.o.far]; }

  down(t) { if (this.phase === 'play' && this.walk <= 0) this.drag = t; }

  move(t) { if (this.drag === t) t.now = (t.y0 - t.y) / this.stage.H; }

  up(t, lost) {
    if (this.drag !== t) return;
    this.drag = null;
    if (lost || !this.free) return;
    const { b, up, far } = flick(t, this.stage.H);
    if (up < 0.3 || far < 0.05) { this.shell.hint(far < 0.05 ? 'מחליקים מהכדור למעלה, אל הסל' : 'מהר יותר: מהירות ההחלקה היא הכוח'); return; }
    this.shell.hint('');
    const z = t.path.find((p) => p[1] <= t.y0 - this.stage.H * 0.02) || t.path[0];
    this.throw(Math.log(up / PACE), Math.atan2(b[0] - z[0], Math.max(6, z[1] - b[1])));
  }

  get free() { return this.phase === 'play' && this.walk <= 0 && this.left > 0 && this.t > this.next; }

  key(code) { if ((code === 'Space' || code === 'ArrowUp') && this.free) this.power = 0; }

  keyUp(code) { if ((code === 'Space' || code === 'ArrowUp') && this.power !== undefined) { const p = this.power; this.power = undefined; if (this.free) this.throw((p - 0.7) * 2.4, ((this.shell.keys.has('ArrowRight') ? 1 : 0) - (this.shell.keys.has('ArrowLeft') ? 1 : 0)) * 0.12); } }

  // e: how much stronger or weaker than a perfect flick; side: its angle on the screen
  throw(e, side) {
    const { o } = this;
    const soft = (v, k) => (Math.abs(v) <= k ? v * 0.02 : Math.sign(v) * (k * 0.02 + (Math.abs(v) - k)));
    const [x, z] = this.place;
    const hand = [x * 0.965, 2.12, z * 0.965];
    const rough = perfect(hand, 0);
    // With a ring that moves, most of the way to where it will be is done for the player: the rest is timing.
    const at = this.ring(this.t + rough.time);
    const aim = perfect(hand, at.x * 0.8);
    const v = aim.v * (1 + clamp(soft(e, o.kind) * 0.12, -0.16, 0.16));
    const turn = aim.turn - clamp(soft(side, 0.075) * 0.26, -0.16, 0.16);
    const f = new Flight(hand, [Math.sin(turn) * Math.cos(aim.up) * v, Math.sin(aim.up) * v, Math.cos(turn) * Math.cos(aim.up) * v], at);
    f.money = this.left === 1;
    f.fire = this.run >= 3;
    f.power = e;
    f.side = side;
    f.mesh = this.balls[this.shots % 6];
    f.mesh.visible = true;
    f.mesh.material.color.set(f.money ? '#ffd23a' : '#ffffff');
    f.axis = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    this.air.push(f);
    this.shots += 1;
    this.left -= 1;
    this.next = this.t + 0.5;
    this.shell.hint('');
    this.shell.sound.play('lane');
    if (!this.left) this.walk = this.spot < SPOTS.length - 1 ? 1.15 : 0;
  }

  tick(dt, live) {
    const { stage, shell } = this;
    stage.sky.step(dt, 0);
    for (const m of this.men || []) if (m.root.visible) m.mixer.update(dt);
    if (this.menu) { this.menu += dt; this.t += dt; const h = this.ring(this.t); this.top.position.x = h.x; this.top.children.forEach((m) => { m.matrixAutoUpdate = true; m.updateMatrix(); }); this.sway(dt, h.x); this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0, menu: true }); this.look(dt); return; }
    if (!this.set) return;
    this.t += dt;
    if (live && this.phase === 'play') {
      this.time = Math.max(0, this.time - dt);
      if (this.power !== undefined) this.power = Math.min(1.15, this.power + dt * 0.95);
      if (this.walk > 0) { this.walk -= dt; if (this.walk < 0.6 && !this.left) { this.spot += 1; this.left = EACH; } }
      if ((this.time <= 0 || (this.spot === SPOTS.length - 1 && !this.left)) && !this.air.some((f) => !f.over && !f.in)) { this.phase = 'end'; this.over = 0; if (this.time <= 0) { shell.toast('נגמר הזמן'); shell.sound.play('caught'); } }
      // The wind turns every few seconds.
      if (this.o.wind) { const q = Math.floor(this.t / 9); if (q !== this.blow) { this.blow = q; this.to = (this.dice() < 0.5 ? -1 : 1) * this.o.wind * (0.45 + this.dice() * 0.55); } this.gust += (this.to - this.gust) * Math.min(1, dt * 1.5); }
    }
    if (this.phase === 'end') { this.over += dt; if (this.over > 1.3 && this.over < 50) { this.over = 99; this.finish(); } }
    const h = this.ring(this.t);
    this.top.position.x = h.x;
    this.top.children.forEach((m) => { m.matrixAutoUpdate = true; m.updateMatrix(); });
    for (const f of this.air) this.fly(f, dt);
    this.air = this.air.filter((f) => { if (f.gone) f.mesh.visible = false; return !f.gone; });
    this.sway(dt, h.x);
    this.vane.visible = !!this.o.wind;
    if (this.o.wind) { this.vane.position.x = h.x - Math.sign(this.gust) * 0.4; this.vane.rotation.y = this.gust < 0 ? Math.PI : 0; this.vane.scale.setScalar(0.5 + Math.abs(this.gust) * 1.1); }
    this.amir.animate(dt, { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: this.run >= 3 && this.t - (this.joy || -9) < 2 ? 'win' : 'run', t: 0, menu: !(this.run >= 3 && this.t - (this.joy || -9) < 2) });
    this.sparks.step(dt);
    this.smoke.step(dt);
    this.friends(dt);
    this.look(dt);
    this.hud();
  }

  fly(f, dt) {
    f.past = (f.past || 0) + dt;
    const was = f.in;
    while (f.past > STEP) { f.past -= STEP; const h = this.ring(this.t); f.hoop = h; f.step(f.ghost ? 0 : this.gust); }
    f.mesh.position.set(f.x, f.y, f.z);
    f.mesh.rotateOnWorldAxis(f.axis, -dt * 9);
    if (f.fire && !f.over && Math.random() < dt * 50) this.sparks.burst(f, 2, ['#ffb53a', '#ff5a1a', '#ffe08a'], { v: 0.7, up: 0.4, g: -1.4, life: 0.4, size: 0.09 });
    if (f.ghost) return;
    for (; (f.heard ||= 0) < f.hits.length; f.heard += 1) { const [what, v] = f.hits[f.heard]; this.noise(what, v); }
    if (f.in && !was) this.scored(f);
    if (f.over && !f.in && !f.told) { f.told = true; if (this.run >= 3) this.shell.toast('האש כבתה'); this.run = 0; const w = f.power; const k = this.o.kind; this.shell.pop(Math.abs(f.side) > 0.17 && Math.abs(w) < k * 1.3 ? (f.side > 0 ? 'ימינה מדי' : 'שמאלה מדי') : w > k ? 'חזק מדי' : w < -k ? 'חלש מדי' : 'כמעט'); }
  }

  noise(what, v) { const s = this.shell.sound; if (!s.ctx || s.muted) return; const t = s.ctx.currentTime; const k = clamp(v / 6, 0.05, 1); if (what === 'rim') { s.tone('triangle', 420, 380, t, 0.22, 0.4 * k); s.tone('sine', 1130, 1080, t, 0.16, 0.18 * k); } else if (what === 'board') { s.tone('sine', 190, 110, t, 0.12, 0.7 * k); s.hiss(900, 400, 1, t, 0.07, 0.4 * k); } else if (what === 'net') s.hiss(5200, 1900, 0.8, t, 0.24, 0.75); else s.tone('sine', 120, 62, t, 0.12, 0.8 * k); }

  scored(f) {
    this.run += 1;
    this.best = Math.max(this.best, this.run);
    const gain = (f.money ? 2 : 1) + (f.fire ? 1 : 0);
    this.score += gain;
    this.made_ += 1;
    this.shell.post({ s: this.score, k: gain });
    this.shell.sound.play(f.fire || f.money ? 'skill' : 'coin', this.run * 4);
    this.shell.buzz(15);
    if (this.run === 3) { this.shell.pop('בוער!', 'big'); this.shell.sound.play('ai'); this.joy = this.t; } else if (f.money) this.shell.pop('כדור זהב: 2', 'big'); else this.shell.pop(f.clean ? 'רק רשת' : `${gain}+`, f.clean ? 'near' : '');
    if (this.run > 3) this.joy = this.t;
    this.sparks.burst({ x: f.x, y: HIGH - 0.35, z: 0 }, f.fire ? 26 : 8, f.fire ? ['#ffb53a', '#ff5a1a', '#ffe08a'] : ['#ffc926', '#ffffff'], { v: 1.6, up: 0.6, g: 5, life: 0.7, size: 0.045 });
  }

  finish() {
    const s = this.score;
    const [a, b, c] = this.o.goal;
    const stars = s >= c ? 3 : s >= b ? 2 : s >= a ? 1 : 0;
    this.shell.finish({ ok: stars > 0, stars, points: s * 52, title: stars === 3 ? 'אי אפשר לעצור אתכם' : stars ? `${s} נקודות` : 'הסל לא היה לצדכם', note: stars ? (stars < 3 ? `שלושה כוכבים מתחילים ב־${c}.` : 'ברצף של שלוש ומעלה כל סל שווה יותר.') : `צריך לפחות ${a} כדי לעבור.`, lines: [['קליעות', `${this.made_} מתוך ${this.shots}`], ['רצף', this.best], ['נשאר על השעון', `${Math.ceil(this.time)}`]], v: s + this.time / 1000, text: `${s} נקודות` });
  }

  look(dt) {
    const { camera, tall } = this.stage;
    camera.up.set(0, 1, 0);
    const hx = this.top.position.x;
    if (this.menu) {
      const a = 0.25 + Math.sin(this.menu * 0.15) * 0.14;
      this.amir.root.position.set(0.1, 0, 2.6);
      this.amir.root.rotation.y = Math.PI + a;
      const d = tall ? 4.9 : 4.4;
      camera.position.set(Math.sin(a) * d + 0.1, 1.15, 2.6 + Math.cos(a) * d);
      camera.lookAt(0.1, tall ? 1.5 : 1.38, 2.4);
      camera.fov = this.stage.fov(46, 32);
      this.mine.position.set(0.52, 0.12, 3.05);
      return;
    }
    const [x, z] = this.place;
    const a = Math.atan2(x, z);
    const back = tall ? 1.45 : 1.25;
    v2.set(Math.sin(a) * (this.o.far + back), tall ? 2 : 1.95, Math.cos(a) * (this.o.far + back));
    if (!this.eye) { this.eye = { p: v2.clone(), a }; this.glide = [new Glide(v2.x), new Glide(v2.y), new Glide(v2.z)]; }
    this.eye.p.set(this.glide[0].to(v2.x, 0.42, dt), this.glide[1].to(v2.y, 0.42, dt), this.glide[2].to(v2.z, 0.42, dt));
    camera.position.copy(this.eye.p);
    this.follow = mix(this.follow || 0, hx * 0.35, Math.min(1, dt * 5));
    camera.lookAt(this.follow, tall ? 2.42 : 2.35, 0);
    camera.fov = this.stage.fov(tall ? 58 : 44, 25);
    // The ball in hand, low in the picture; it goes up with the finger.
    const shown = this.phase !== 'end' && this.left > 0 && this.t > (this.next || 0) - 0.18 && this.walk <= 0;
    this.mine.visible = shown;
    if (shown) {
      const up = clamp((this.drag?.now || 0) * 1.5 + (this.power || 0) * 0.3, 0, 0.5);
      const rise = smooth((this.next || 0) - 0.18, (this.next || 0) + 0.02, this.t);
      camera.updateMatrixWorld();
      // All of it is seen, right above the lower edge.
      const deep = tall ? 1.75 : 2.05;
      const half = Math.tan((camera.fov * Math.PI) / 360) * deep;
      v3.set(this.drag ? ((this.drag.x - this.drag.x0) / this.stage.W) * 0.5 : 0, -half + 0.21 - (1 - rise) * 0.5 + up * 0.8, -deep).applyMatrix4(camera.matrixWorld);
      this.mine.position.copy(v3);
      this.mine.rotation.set(this.t * 0.4, 0.6, 0.2);
      this.mine.material.color.set(this.left === 1 ? '#ffd23a' : '#ffffff');
    }
  }

  hud() {
    const { shell, set } = this;
    const zone = this.power === undefined ? '' : ` · <b>${this.power < 0.7 - this.o.kind / 2.4 ? 'עוד...' : this.power > 0.7 + this.o.kind / 2.4 ? 'יותר מדי' : 'עכשיו!'}</b>`;
    shell.hud({ score: this.score, sub: this.run >= 3 ? 'בוער! כל סל +1' : `${this.left} כדורים בעמדה`, goal: `<b>${Math.floor(Math.ceil(this.time) / 60)}:${String(Math.ceil(this.time) % 60).padStart(2, '0')}</b> · עמדה ${this.spot + 1} מתוך ${SPOTS.length}${zone}`, bar: 1 - this.time / this.o.time });
    if (!set.solo) shell.board([[set.me, this.score], ...this.others.map((q) => [q.i, q.score])].sort((a, b) => b[1] - a[1]));
  }

  /* ---- friends throw at the same ring ---- */
  at() { const f = this.air.findLast?.((q) => !q.over) || this.air.at(-1); return [this.score, this.shots, this.spot, f ? f.x : 0, f ? f.y : -1, f ? f.z : 0, this.time]; }

  moves(i, a) { const o = this.others?.find((q) => q.i === i); if (!o || a.length < 7) return; o.score = a[0]; o.shots = a[1]; o.spot = a[2]; o.to = a.slice(3, 6); o.time = a[6]; }

  fact(i, e) { const o = this.others?.find((q) => q.i === i); if (o && Number.isFinite(e.s)) o.score = e.s; }

  friends(dt) {
    this.others.forEach((o, n) => {
      const m = this.balls[6 + n];
      const seen = !!o.to && o.to[1] > 0;
      m.visible = seen;
      o.tag.visible = seen;
      if (!seen) return;
      m.material.color.set(COLOURS[o.i]);
      v3.set(...o.to);
      if (!o.p || o.p.distanceTo(v3) > 4) o.p = v3.clone(); else o.p.lerp(v3, Math.min(1, dt * 11));
      m.position.copy(o.p);
      m.rotation.x += dt * 8;
      o.tag.position.copy(o.p).setY(o.p.y + 0.36);
    });
  }

  watch(i) { const o = this.others?.find((q) => q.i === i); if (o) { this.spot = clamp(o.spot || 0, 0, SPOTS.length - 1); this.left = 0; this.phase = 'watch'; } }

  bot(skill = 0.9) {
    let wait = 0;
    return () => {
      if (!this.free) { wait = 0; return; }
      wait += 1;
      if (wait < 28) return;
      const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      const e = g() * (0.62 - skill * 0.42);
      // Leans against the wind
      const push = (0.5 * this.gust * 1.45) / this.o.far;
      this.throw(e, g() * (0.22 - skill * 0.16) - (push / 0.26 + Math.sign(push) * 0.075) * Math.cos(SPOTS[this.spot]) * (Math.abs(push) > 0.012 ? 1 : 0));
    };
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const sc = new THREE.Vector3();

let skin;
function leather() {
  if (skin) return skin;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#c8642a'; g.fillRect(0, 0, 1024, 512);
  const r = rng(8);
  for (let i = 0; i < 15000; i += 1) { g.fillStyle = r() < 0.5 ? 'rgba(80,30,8,.22)' : 'rgba(255,190,130,.16)'; g.fillRect(r() * 1024, r() * 512, 2.4, 2.4); }
  g.strokeStyle = '#1c120c'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(0, 256); g.lineTo(1024, 256); for (const x of [0, 512, 1024]) { g.moveTo(x, 0); g.lineTo(x, 512); } g.stroke();
  for (const x of [256, 768]) { g.beginPath(); g.ellipse(x, 256, 128, 176, 0, 0, 7); g.stroke(); }
  skin = new THREE.CanvasTexture(c);
  skin.colorSpace = THREE.SRGBColorSpace;
  skin.anisotropy = 4;
  return skin;
}
export { mat };
