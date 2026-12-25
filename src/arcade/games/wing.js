// A wingsuit in a canyon: rings, rock on both sides, and points for nerve.
import { COLOURS, seat, Sparks, THREE, air, clamp, from, mat, mix, puff, rng, smooth, tag } from '../stage.js';
import { count } from '../list.js';
import { Kit, crown } from '../../game/kit.js';
import { breathe, ground } from '../../game/mats.js';
import { Crowd } from '../../game/people.js';
import { Hum } from '../noise.js';
import { amir, face, helmet, other } from '../bodies.js';
import { Canyon, Flyer } from '../sim/wing.js';

const DAY = { top: '#2f6fbe', low: '#f0d9b8', soil: '#dcb994', sun: '#ffe9c6', power: 6, dir: from(-48, 40), env: 1.15, cloud: 0.45, haze: 0.0021, hazeC: '#e2c6a4', glow: 0.3, lit: 0, disc: 1.2 };
const NOON = { ...DAY, top: '#1f62b8', dir: from(35, 58), power: 6.4, cloud: 0.3 };
const RED = { top: '#3a4a92', low: '#ff9a5a', soil: '#d58058', sun: '#ff9a4e', power: 5.6, dir: from(-24, 15), env: 1.5, cloud: 0.75, haze: 0.0028, hazeC: '#e08a62', glow: 0.5, lit: 0, disc: 1.6, dusk: 1 };
const FOG = { top: '#a9b8c4', low: '#d9d6ce', soil: '#cbc4ba', sun: '#fff0dc', power: 2.6, dir: from(-40, 34), env: 1.5, cloud: 1, haze: 0.0092, hazeC: '#cfcbc4', glow: 0.25, lit: 0, disc: 0.2 };
const SLOT = { ...DAY, top: '#2a6cc4', dir: from(-70, 62), power: 6.8, env: 1.0, haze: 0.0026, hazeC: '#d99a72' };
const NIGHT = { top: '#070c22', low: '#26304e', soil: '#161c30', sun: '#a9c0ff', power: 2.3, dir: from(38, 46), env: 1.6, cloud: 0.35, haze: 0.0036, hazeC: '#161c30', glow: 0.05, lit: 0, disc: 0.4, dusk: 1 };
const LIGHTS = [DAY, NOON, RED, FOG, SLOT, NIGHT];
const ROCK = ['#ffffff', '#ffe6d2', '#ffc2a2', '#f2ebe4', '#ffcaa8', '#c3cbe0'];
const NEED = [0.3, 0.35, 0.4, 0.4, 0.45, 0.45]; // the share of rings a stage asks for
const CHUTES = 3;

const FLY = { pitch: 84, bend: -9, nod: -46, y: 0, hipL: -4, hipR: -4, kneeL: 9, kneeR: 9, footL: -46, footR: -46, outL: 17, outR: 17, armL: -5, armR: -5, wideL: 58, wideR: 58, elbL: 7, elbR: 7 };
const DIVE = { ...FLY, pitch: 90, nod: -34, wideL: 36, wideR: 36, outL: 9, outR: 9, kneeL: 4, kneeR: 4, armL: -14, armR: -14 };
const FLARE = { ...FLY, pitch: 68, bend: -4, nod: -36, wideL: 70, wideR: 70, outL: 22, outR: 22, armL: 8, armR: 8, elbL: 16, elbR: 16 };
const HANG = { pitch: 6, bend: 4, nod: -6, hipL: 34, hipR: 28, kneeL: 40, kneeR: 34, footL: -20, footR: -20, outL: 6, outR: 6, armL: 160, armR: 160, wideL: 20, wideR: 20, elbL: 30, elbR: 30 };
const STAND = { pitch: 1, bend: 4, nod: -3, hipL: 3, hipR: 3, kneeL: 5, kneeR: 5, outL: 7, outR: 7, armL: 6, armR: 6, wideL: 30, wideR: 30, elbL: 12, elbR: 12 };
const CROUCH = { pitch: 14, bend: 26, nod: -18, hipL: 62, hipR: 62, kneeL: 82, kneeR: 82, outL: 8, outR: 8, armL: -34, armR: -34, wideL: 44, wideR: 44, elbL: 10, elbR: 10, y: -0.24 };
const HIP = 0.98; // how high the hips are on a standing person; in the air he turns around them
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const qq = new THREE.Quaternion();
const tint = new THREE.Color();

export default class Wing {
  constructor(stage, shell) {
    Object.assign(this, { stage, shell, way: true, stick: 'any', cap: 60, flyers: [], built: -1 });
    this.wind = new Hum(shell.sound, 'wind');
    this.low = new Hum(shell.sound, 'roll');
  }

  async load() {
    const { stage } = this;
    stage.outdoors('wing0', DAY);
    stage.shadows(44, 260);
    await stage.load(['strata', 'dirt', 'sand', 'rock', 'leaf', 'bark', 'paint', 'metal', 'canvas']);
    ground('water');
    this.crowd = new Crowd(stage.scene, 3);
    this.amir = await amir(stage, 'future');
    this.suit(this.amir, '#ffc926');
    this.dust = new Sparks(stage.scene, 80, { soft: stage.camera });
    this.sparks = new Sparks(stage.scene, 110);
    this.streaks();
    this.hoop = new THREE.TorusGeometry(1, 0.045, 12, 64);
    this.canopy = parachute();
    this.canopy.visible = false;
    stage.scene.add(this.canopy);
    if (stage.level) { this.lamp = new THREE.SpotLight('#dfe8ff', 0, 130, 0.5, 0.75, 1); this.lamp.castShadow = false; stage.scene.add(this.lamp, this.lamp.target); }
    this.canyon(0);
  }

  // Helmet, and cloth between the arms, the body and the legs
  suit(p, colour) {
    p.fit('Bip01_Head', (k) => helmet(k, colour));
    p.model.position.y = -HIP;
    const n = 7;
    const make = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * n * 3), 3));
      const col = new Float32Array(n * n * 3);
      const a = new THREE.Color(colour);
      const b = new THREE.Color('#17191e');
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) { const c = i > n - 3 || (i + j) % 4 === 3 ? a : b; col.set([c.r, c.g, c.b], (i * n + j) * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const idx = [];
      for (let i = 0; i < n - 1; i += 1) for (let j = 0; j < n - 1; j += 1) { const q = i * n + j; idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n); }
      g.setIndex(idx);
      const m = new THREE.Mesh(g, this.cloth ??= breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide })));
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      p.root.add(m);
      return m;
    };
    p.sails = [make(), make(), make()];
  }

  // Stretches the cloth between where the joints are now.
  sail(p, full, time) {
    const at = (name) => p.at(name, new THREE.Vector3());
    const [hl, hr, sl, sr, tl, tr, kl, kr, fl, fr] = ['Bip01_L_Hand', 'Bip01_R_Hand', 'Bip01_L_UpperArm', 'Bip01_R_UpperArm', 'Bip01_L_Thigh', 'Bip01_R_Thigh', 'Bip01_L_Calf', 'Bip01_R_Calf', 'Bip01_L_Foot', 'Bip01_R_Foot'].map(at);
    // i runs from the body outwards, j from the front edge backwards
    const sheet = (m, a, b, c, d, puffed) => {
      const pos = m.geometry.attributes.position;
      const n = 7;
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
        const u = i / (n - 1);
        const w = j / (n - 1);
        v1.lerpVectors(a, b, u);
        v2.lerpVectors(d, c, u);
        v1.lerp(v2, w);
        v1.y += Math.sin(u * Math.PI) * Math.sin(w * Math.PI) * puffed + Math.sin(time * 31 + i * 1.3 + j * 2.1) * 0.006 * full * u;
        pos.setXYZ(i * n + j, v1.x, v1.y, v1.z);
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
    };
    const [L, R, M] = p.sails;
    sheet(L, sl, hl, kl.clone().lerp(hl, 0.16), tl.clone().lerp(kl, 0.55), 0.1 * full);
    sheet(R, sr, hr, kr.clone().lerp(hr, 0.16), tr.clone().lerp(kr, 0.55), 0.1 * full);
    sheet(M, tl, tr, fr, fl, 0.07 * full);
  }

  /* ---- the canyon ---- */
  canyon(n) {
    if (this.built === n) return;
    this.built = n;
    const { stage } = this;
    const C = new Canyon(n);
    this.C = C;
    stage.outdoors(`wing${n}`, LIGHTS[n]);
    if (this.world) { stage.scene.remove(this.world); this.world.traverse((m) => { if (!m.userData.keep) m.geometry?.dispose(); }); }
    this.world = new THREE.Group();
    stage.scene.add(this.world);
    this.walls(C, n);
    this.things(C, n);
    this.rings(C, n);
    this.night = !!C.o.night;
  }

  walls(C, n) {
    const fine = [5, 3.6, 2.8][this.stage.level];
    const tall = C.o.rim;
    const up = [0, 1.2, 3];
    for (let h = 3 + fine * 1.3; h < tall; h += fine * 1.3) up.push(h);
    up.push(tall);
    const rock = new THREE.Color(ROCK[n]);
    // One slice across: from the plain on the left, down the wall, over the floor, up again
    const slice = (s, out) => {
      const y = C.bottom(s);
      let i = 0;
      const put = (x, h, u, shade, kind) => { out[i] = [x, y + h, u, shade, kind]; i += 1; };
      const top = (e) => { const x = C.wall(s, e, tall); const bump = (d) => tall + 2.5 * Math.sin(s / 41 + d * 0.13 + e) + d * 0.045; return [[x + e * 220, bump(220) + 12, 0], [x + e * 90, bump(90) + 3, 0], [x + e * 34, bump(34), 0], [x + e * 9, tall + 0.8, 0]]; };
      for (const [x, h] of top(-1)) put(x, h, x / 15, 1, 0);
      for (let k = up.length - 1; k >= 0; k -= 1) put(C.wall(s, -1, up[k]), up[k], up[k] / 15, mix(0.5, 1, smooth(0, 38, up[k])), 0);
      const a = C.wall(s, -1, 0);
      const b = C.wall(s, 1, 0);
      const bed = C.mid(s) + 4 * Math.sin(s / 29);
      for (let k = 1; k < 10; k += 1) { const x = mix(a, b, k / 10); const d = Math.abs(x - bed); put(x, -1.7 * smooth(5.5, 1.5, d) + 0.35 * Math.sin(x * 0.9 + s * 0.3), x / 7, 0.72, 1); }
      for (let k = 0; k < up.length; k += 1) put(C.wall(s, 1, up[k]), up[k], up[k] / 15, mix(0.5, 1, smooth(0, 38, up[k])), 0);
      for (const [x, h] of top(1).reverse()) put(x, h, x / 15, 1, 0);
      return i;
    };
    const step = fine;
    const span = 84;
    const A = [];
    const B = [];
    const D = [];
    for (let from0 = -110; from0 < C.long + 560; from0 += span) {
      const rows = Math.round(span / step);
      const N = slice(from0, A);
      const p = new Float32Array((rows + 1) * N * 3);
      const nn = new Float32Array((rows + 1) * N * 3);
      const uv = new Float32Array((rows + 1) * N * 2);
      const col = new Float32Array((rows + 1) * N * 3);
      const stone = [];
      const soil = [];
      for (let r = 0; r <= rows; r += 1) {
        const s = from0 + (r / rows) * span;
        slice(s, A); slice(s - 1.2, B); slice(s + 1.2, D);
        for (let j = 0; j < N; j += 1) {
          const q = r * N + j;
          const [x, y, u, shade, kind] = A[j];
          p.set([x, y, -s], q * 3);
          const l = A[Math.max(0, j - 1)];
          const m = A[Math.min(N - 1, j + 1)];
          // along the slice, and down the canyon
          v1.set(m[0] - l[0], m[1] - l[1], 0);
          v2.set(D[j][0] - B[j][0], D[j][1] - B[j][1], -2.4);
          v1.crossVectors(v1, v2).normalize();
          if (v1.y < 0 && j < 4) v1.negate();
          nn.set([-v1.x, -v1.y, -v1.z], q * 3);
          if (nn[q * 3 + 1] < -0.6) nn.set([v1.x, v1.y, v1.z], q * 3);
          uv.set(kind ? [x / 7, s / 7] : [s / 15, j < 4 || j >= N - 4 ? x / 15 : u], q * 2);
          const f = shade * (0.9 + 0.1 * Math.sin(s / 19 + j));
          col.set(kind ? [f, f * 0.95, f * 0.88] : [f * rock.r, f * rock.g, f * rock.b], q * 3);
          if (r < rows && j < N - 1) (kind && A[j + 1][4] ? soil : stone).push(q, q + N, q + 1, q + 1, q + N, q + N + 1);
        }
      }
      for (const [idx, name] of [[stone, 'strata'], [soil, 'sand']]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, this.both(name));
        m.receiveShadow = true;
        m.castShadow = name === 'strata' && this.stage.level > 0;
        this.world.add(m);
      }
      // The river
      const w = new THREE.PlaneGeometry(9, span, 1, 12).rotateX(-Math.PI / 2);
      const wp = w.attributes.position;
      const wu = w.attributes.uv;
      for (let i = 0; i < wp.count; i += 1) { const s = from0 + span / 2 - wp.getZ(i); wu.setXY(i, wp.getX(i) / 7, s / 7); wp.setXYZ(i, C.mid(s) + 4 * Math.sin(s / 29) + wp.getX(i), C.bottom(s) - 0.75, -s); }
      w.computeVertexNormals();
      const river = new THREE.Mesh(w, ground('water'));
      river.receiveShadow = true;
      this.world.add(river);
    }
  }

  // The same stone, seen from both sides: the rim is thin in places
  both(name) { this.twins ??= new Map(); if (!this.twins.has(name)) { const src = mat(name); const m = breathe(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide })); m.name = name; m.normalScale.setScalar(1.25); this.twins.set(name, m); } return this.twins.get(name); }

  things(C, n) {
    const { stage } = this;
    const rock = new THREE.Color(ROCK[n]);
    const paint = (g) => { const p = g.attributes.position; const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 1) { const f = 0.78 + 0.22 * Math.sin(p.getY(i) * 0.7); c.set([rock.r * f, rock.g * f, rock.b * f], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    for (const q of C.posts) {
      const g = new THREE.CylinderGeometry(q.r * 0.72, q.r * 1.04, q.h + 6, 26, 30);
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < p.count; i += 1) { const y = p.getY(i); const a = Math.atan2(p.getZ(i), p.getX(i)); const f = 1 + 0.07 * Math.sin(a * 3 + y * 0.13 + q.s) + 0.06 * Math.sin(y * 0.75) + 0.05 * Math.sin(a * 7 + y * 0.4); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); uv.setXY(i, (a / 6.283) * (q.r * 6) / 15, y / 15); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(paint(g), this.both('strata'));
      m.position.set(q.x, C.bottom(q.s) + q.h / 2 - 3, -q.s);
      m.castShadow = true; m.receiveShadow = true;
      this.world.add(m);
    }
    for (const a of C.arches) {
      const R = C.span(a);
      const H = a.high + a.r;
      const g = new THREE.TorusGeometry(1, 1, 22, 72, Math.PI);
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      const par = g.parameters;
      for (let i = 0; i < p.count; i += 1) {
        const j = Math.floor(i / (par.tubularSegments + 1));
        const k = i % (par.tubularSegments + 1);
        const t = (k / par.tubularSegments) * Math.PI;
        const b = (j / par.radialSegments) * Math.PI * 2;
        const r = a.r * (1 + 0.1 * Math.sin(t * 9 + b * 2 + a.s) + 0.08 * Math.sin(b * 3 + t * 17) + 0.35 * Math.abs(Math.cos(t)) ** 3);
        const nx = Math.cos(t);
        const ny = Math.sin(t);
        p.setXYZ(i, nx * R + nx * Math.cos(b) * r, ny * H + ny * Math.cos(b) * r - 1, Math.sin(b) * r);
        uv.setXY(i, (b * a.r) / 15, (ny * H + Math.cos(b) * r) / 15);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(paint(g), this.both('strata'));
      m.position.set(C.mid(a.s), C.bottom(a.s), -a.s);
      m.castShadow = true; m.receiveShadow = true;
      this.world.add(m);
    }
    // Bushes and stones on the floor
    const r = rng(90 + n);
    this.bush ??= (() => { const k = new Kit(); crown(k, rng(5), 0, 0.9, 0, 1.3, 0.9, 26, '#ffffff', 0, 1.2); return k.geometry('leaf'); })();
    this.stone ??= (() => { const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const f = 1 + 0.2 * Math.sin(p.getX(i) * 4 + 1) * Math.cos(p.getZ(i) * 3.4) + 0.12 * Math.sin(p.getY(i) * 6); p.setXYZ(i, p.getX(i) * f * 1.2, p.getY(i) * f * 0.8, p.getZ(i) * f); } g.computeVertexNormals(); const c = new Float32Array(p.count * 3).fill(0.85); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })();
    const green = ['#7f8a4e', '#6d7f4a', '#98935a'];
    for (let a = 0; a < C.long + 300; a += 300) for (const [g, m, many] of [[this.bush, mat('leaf'), stage.level ? 46 : 20], [this.stone, this.both('strata'), stage.level ? 34 : 14]]) {
      const im = new THREE.InstancedMesh(g, m, many);
      for (let i = 0; i < many; i += 1) {
        const s = a + r() * 300;
        const e = r() < 0.5 ? -1 : 1;
        const x = mix(C.mid(s), C.wall(s, e, 1), 0.35 + r() * 0.62);
        const z = g === this.bush ? 0.7 + r() * 1.5 : 0.5 + r() ** 3 * 3.6;
        m4.compose(v1.set(x, C.bottom(s) - 0.1, -s), qq.setFromAxisAngle(UP, r() * 6), v2.set(z, z * (0.8 + r() * 0.5), z));
        im.setMatrixAt(i, m4);
        im.setColorAt(i, g === this.bush ? tint.set(green[i % 3]) : tint.set(ROCK[n]).multiplyScalar(0.7 + r() * 0.4));
      }
      im.castShadow = true; im.receiveShadow = true; im.userData.keep = true;
      im.computeBoundingSphere();
      this.world.add(im);
    }
  }

  rings(C) {
    const glow = C.o.night ? 5 : 2.6;
    this.loops = C.rings.map((q, i) => {
      const m = new THREE.Mesh(this.hoop, breathe(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc926').multiplyScalar(glow), transparent: true })));
      m.scale.set(q.r, q.r, q.r * 1.3);
      const next = C.rings[i + 1];
      const before = C.rings[i - 1] || { s: q.s - 80, x: C.mid(q.s - 80), h: q.h };
      m.position.set(q.x, C.bottom(q.s) + q.h, -q.s);
      const to = next || { s: q.s + 80, x: C.mid(q.s + 80) };
      m.rotation.y = -Math.atan2(to.x - before.x, to.s - before.s) * 0.8;
      m.userData.keep = true;
      this.world.add(m);
      return m;
    });
  }

  // Thin lines of rushing air
  streaks() {
    const n = [40, 90, 150][this.stage.level];
    const a = new Float32Array(n * 6);
    const r = rng(3);
    for (let i = 0; i < n; i += 1) { const t = r() * 6.28; const d = 4 + r() * 13; const z = r() * 60; a.set([Math.cos(t) * d, Math.sin(t) * d, z, Math.cos(t) * d, Math.sin(t) * d, z + 2.2], i * 6); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    this.lines.frustumCulled = false;
    this.stage.scene.add(this.lines);
  }

  /* ---- a flight ---- */
  clear() { for (const k of this.flyers) { if (k.who !== this.amir) k.who?.show(false); k.tag?.removeFromParent(); } this.flyers = []; this.dust.clear(); this.sparks.clear(); }

  show(n) {
    this.set = null;
    this.canyon(n);
    this.clear();
    this.menu = 0.001;
    this.canopy.visible = false;
    this.me = new Flyer(this.C);
    this.me.who = this.amir;
    this.me.s = 150; this.me.x = this.C.mid(150); this.me.y = this.C.bottom(150) + 58;
    this.lines.material.opacity = 0;
    this.light(true);
  }

  begin(set) {
    this.set = set;
    this.menu = 0;
    this.canyon(set.level);
    this.clear();
    this.on = false;
    this.end = null;
    this.over = 0;
    this.intro = 0;
    this.cam = null;
    this.shake = 0;
    this.white = 0;
    this.canopy.visible = false;
    this.flown = 0;
    const many = set.solo ? 1 : set.players.length;
    for (const u of set.solo ? [{ i: 0, me: true }] : set.players) {
      const mine = set.solo || u.me;
      const k = new Flyer(this.C, many > 1 ? (u.i - (many - 1) / 2) * 6 : 0);
      k.n = u.i;
      k.far = !mine;
      if (mine) { this.me = k; k.who = this.amir; } else { k.tag = tag(this.stage.scene, u.name, COLOURS[u.i]); this.friend(k); }
      this.flyers.push(k);
    }
    this.ledge(many);
    this.eye = this.me;
    this.loops.forEach((m) => { m.visible = true; });
    this.light(true);
  }

  friend(k) {
    this.friends ??= new Map();
    const cast = [1, 3, 4, 6][seat(k.n)];
    if (!this.friends.has(cast)) this.friends.set(cast, other(this.stage, this.crowd, cast, COLOURS[k.n]).then((p) => { if (p) this.suit(p, COLOURS[k.n]); return p; }));
    this.friends.get(cast).then((p) => { if (p && this.flyers.includes(k)) { k.who = p; p.show(true); } });
  }

  go() { this.on = true; }

  // What they all stand on until the start: a tower of rock with room for everybody, and a boulder for each.
  ledge(many) {
    const { C, stage, me } = this;
    this.tower?.traverse((m) => { if (m.own) m.geometry.dispose(); });
    if (this.tower) stage.scene.remove(this.tower);
    this.tower = new THREE.Group();
    if (this.rock) this.rock.visible = false;
    const rock = new THREE.Color(ROCK[this.set.level]);
    const x = C.mid(0);
    const top = me.y - 0.95;
    const tall = top - C.bottom(0) + 5;
    const g = new THREE.CylinderGeometry(2.6, 6, tall, 36, 34);
    const p = g.attributes.position;
    const { uv } = g.attributes;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) {
      const y = p.getY(i);
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const f = 1 + 0.07 * Math.sin(a * 3 + y * 0.21) + 0.06 * Math.sin(y * 0.8) + 0.05 * Math.sin(a * 7 + y * 0.4);
      const wide = Math.cos(a) * (many - 1) * 3;
      p.setX(i, p.getX(i) * f + (Math.hypot(p.getX(i), p.getZ(i)) > 0.1 ? wide : 0));
      p.setZ(i, p.getZ(i) * f);
      uv.setXY(i, (a / 6.283) * 2.4, y / 15);
      const d = 0.78 + 0.22 * Math.sin(y * 0.7);
      c.set([rock.r * d, rock.g * d, rock.b * d], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.both('strata'));
    m.own = true;
    m.position.set(x, top - tall / 2, 0);
    this.tower.add(m);
    for (const k of this.flyers) {
      const b = new THREE.Mesh(this.stone, this.both('strata'));
      b.scale.set(2.2, 1.5, 2.2);
      b.rotation.y = k.n * 1.9;
      b.position.set(k.x, me.y - 1.52, 0);
      this.tower.add(b);
    }
    this.tower.traverse((q) => { q.castShadow = true; q.receiveShadow = true; });
    stage.scene.add(this.tower);
  }

  tick(dt, live) {
    const { stage, shell, me } = this;
    if (!me) return;
    stage.sky.step(dt, 0);
    this.dust.step(dt);
    this.sparks.step(dt);
    if (this.menu) { this.menu += dt; this.idle(); return; }
    if (!this.set) return;
    if (this.on) this.flown += dt;
    if (this.tower) this.tower.visible = me.s < 260;
    if (live && !this.end) {
      const st = shell.stick;
      const { keys } = shell;
      const a = this.robot ? this.robot[0] : st ? st[0] : shell.steer();
      const up = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
      const b = this.robot ? this.robot[1] : st ? st[1] : shell.axis?.[1] ? shell.axis[1] : -up;
      this.put = [(this.put?.[0] || 0) + (a - (this.put?.[0] || 0)) * Math.min(1, dt * 12), (this.put?.[1] || 0) + (b - (this.put?.[1] || 0)) * Math.min(1, dt * 10)];
      const n = Math.ceil(dt / 0.014);
      for (let i = 0; i < n; i += 1) me.step(dt / n, this.put[0], this.put[1]);
      this.happen();
    } else if (this.end) {
      this.over += dt;
      if (this.end.ok) {
        // Under the big canopy, down to the plain
        me.v += (9 - me.v) * Math.min(1, dt * 1.6);
        me.b += (0.32 - me.b) * Math.min(1, dt * 2);
        me.roll *= Math.exp(-dt * 3);
        me.a *= Math.exp(-dt);
        me.s += me.v * dt; me.x += Math.sin(me.a) * me.v * dt; me.y = Math.max(this.C.bottom(me.s) + 3, me.y - 3.4 * dt);
      }
      if (this.over > 2.6 && !this.told) { this.told = true; shell.finish(this.end); }
    }
    for (const k of this.flyers) { if (k.far && live) this.drift(k, dt); this.body(k, dt); }
    this.look(dt);
    this.loops.forEach((m, i) => { const far = this.C.rings[i].s - me.s; m.visible = i >= me.ring && far < 520; if (!m.visible) return; const next = i === me.ring; m.material.color.set(next ? '#ffc926' : '#ffffff').multiplyScalar((this.night ? 4 : 2.2) * (next ? 1 : 0.5)); m.material.opacity = next ? 1 : 0.6; const z = this.C.rings[i].r * (next ? 1 + Math.sin(stage.clock * 6) * 0.02 : 1); m.scale.set(z, z, z * 1.3); });
    const run = shell.mode === 'run' || shell.mode === 'watch';
    const near = smooth(14, 1, me.gap);
    if (run && !this.end) { this.wind.set(280 + me.v * 26, 0.03 + (me.v / 60) ** 2 * 0.2); this.low.set(90 + near * 160, near * 0.3); } else { this.wind.set(320, run ? 0.03 : 0); this.low.quiet(); }
    if (run && near > 0.35 && !this.end) this.shake = Math.max(this.shake, near * 0.25);
    this.hud();
  }

  happen() {
    const { me, shell } = this;
    for (const [what, a, p, c] of me.news.splice(0)) {
      if (what === 'ring') { const q = this.C.rings[me.ring - 1]; v1.set(q.x, this.C.bottom(q.s) + q.h, -q.s); this.sparks.burst(v1, 16, ['#ffc926', '#ffffff'], { v: 9, spread: q.r, up: 1, dz: -me.v * 0.55, g: 3, life: 0.7, size: 0.22 }); shell.pop(c ? `באמצע! +${p}` : a > 2 ? `+${p} · ${a} ברצף` : `+${p}`, c || a > 5 ? 'big' : ''); shell.sound.play(a > 5 ? 'help' : 'coin'); } else if (what === 'miss') { shell.pop('פספוס'); shell.sound.play('land'); } else if (what === 'near') { shell.pop(`${p < 3 ? 'מטורף' : 'קרוב לסלע'} · ${p.toFixed(1)} מ׳`, 'big'); shell.sound.play('close', 3); } else if (what === 'hit') {
        this.white = 1; this.cam = null; shell.flash(); shell.sound.play('smash'); shell.buzz(90); this.shake = 1;
        const left = CHUTES - a;
        shell.toast(left > 0 || !this.set.solo ? `מצנח חירום<b>${this.set.solo ? (left === 1 ? 'נשאר עוד אחד' : `נשארו ${left}`) : 'ממשיכים מהטבעת האחרונה'}</b>` : 'המצנח האחרון', 'ch', 1700);
        v1.set(me.x, me.y, -me.s); this.dust.burst(v1, 16, ['#d9a27c', '#c98a66'], { v: 6, up: 1, g: 2, life: 1, size: 2, grow: 2 });
        if (this.set.solo && a > CHUTES) { this.finish(false); return; }
      }
    }
    if (me.done) this.finish(true);
  }

  finish(home) {
    const { me, set, shell, C } = this;
    const share = me.got / C.rings.length;
    const ok = home && share >= NEED[set.level];
    const points = Math.min(4200, Math.round(me.points + (home ? 250 : 0)) * (ok ? 1 : 0.6));
    const stars = !ok ? 0 : share >= 0.9 && !me.hits ? 3 : share >= 0.68 ? 2 : 1;
    this.end = { ok, stars, points: Math.round(points), title: !home ? 'נגמרו המצנחים' : !ok ? 'מעט מדי טבעות' : stars === 3 ? 'טיסה מושלמת' : 'נחתתם', note: !home ? 'להתיישר לפני הפנייה הבאה, ולצלול רק כשהדרך פנויה.' : !ok ? `השלב הזה דורש ${Math.ceil(NEED[set.level] * C.rings.length)} טבעות.` : stars === 3 ? 'הסלעים מבקשים שתחזרו מחר.' : 'כמעט כל הטבעות בלי פגיעה: שלושה כוכבים.', lines: [['טבעות', `${me.got} מתוך ${C.rings.length}`], ['קרבה לסלע', Math.round(me.close)], ['מצנחי חירום', me.hits]], v: Math.round(me.points) - me.hits * 60, text: `${count(me.got, 'טבעת אחת', 'טבעות')}, ${Math.round(me.points)} נק׳` };
    this.told = false;
    this.over = 0;
    me.done = true;
    if (home) { this.canopy.visible = true; this.open = 0; shell.sound.play('jet'); shell.toast(ok ? 'יצאתם מהקניון!' : 'יצאתם מהקניון', 'ch', 2300); } else { this.canopy.visible = true; this.open = 0; }
  }

  /* ---- figures ---- */
  body(k, dt) {
    const p = k.who;
    if (!p) return;
    const done = k === this.me && this.end;
    p.root.position.set(k.x, k.y, -k.s);
    // Standing on the rock, then off it with a leap
    const stand = done ? 0 : 1 - smooth(0.05, 0.6, this.flown);
    p.root.position.y += stand * (HIP - 0.38) + (stand && stand < 1 ? Math.sin(stand * Math.PI) * 0.35 : 0);
    if (!this.on) {
      face(p.root, Math.sin(k.a), 0, -Math.cos(k.a));
      const ready = smooth(2.2, 2.9, this.intro);
      p.to(ready > 0.5 ? CROUCH : STAND, Math.min(1, dt * 7), { nod: Math.sin(this.stage.clock * 0.9 + k.n) * 2, wideL: Math.sin(this.stage.clock * 0.7 + k.n) * 3, wideR: Math.sin(this.stage.clock * 0.7 + k.n) * 3 });
      p.root.updateMatrixWorld(true);
      this.sail(p, 0.5, this.stage.clock);
      this.name(k);
      return;
    }
    if (done) face(p.root, Math.sin(k.a), 0, -Math.cos(k.a)); else {
      const b = k.b * 0.55;
      const c = Math.cos(b);
      const fx = Math.sin(k.a) * c;
      const fz = -Math.cos(k.a) * c;
      // Leans into the turn, the back towards the outside.
      const l = k.roll * 0.95;
      face(p.root, fx, -Math.sin(b), fz, Math.cos(k.a) * Math.sin(l), Math.cos(l), Math.sin(k.a) * Math.sin(l));
    }
    const dive = k === this.me ? this.put?.[1] || 0 : clamp((k.b - 0.36) * 3, -1, 1);
    const l = k.roll;
    p.to(done ? HANG : dive > 0.25 ? DIVE : dive < -0.25 ? FLARE : FLY, Math.min(1, dt * 6), done ? null : { wideL: l * 9, wideR: -l * 9, twist: -l * 8, look: -l * 14, y: Math.sin(this.stage.clock * 2.1) * 0.012 });
    p.root.updateMatrixWorld(true);
    this.sail(p, done ? 0.15 : 1, this.stage.clock);
    if (done && this.canopy.visible) {
      this.open = Math.min(1, this.open + dt * 1.5);
      const e = 1 - (1 - this.open) ** 3;
      this.canopy.position.set(k.x, k.y + 0.35, -k.s);
      this.canopy.rotation.set(Math.sin(this.stage.clock * 1.4) * 0.05, -k.a, Math.sin(this.stage.clock * 1.1) * 0.07);
      this.canopy.scale.set(0.15 + 0.85 * e, 0.3 + 0.7 * e, 0.2 + 0.8 * e);
    }
    this.name(k);
  }

  name(k) {
    const p = k.who;
    if (k.tag) { k.tag.position.set(k.x, k.y + 1.6 + (this.on ? 0 : 0.9), -k.s); const d = this.stage.camera.position.distanceTo(k.tag.position); const z = clamp(d * 0.06, 0.5, 5); k.tag.scale.set(1.3 * z, 0.34 * z, 1); k.tag.visible = k !== this.eye && k.s > -this.stage.camera.position.z && d < 260; p.show(Math.abs(k.s - this.eye.s) < 320); }
  }

  look(dt) {
    const { stage, C } = this;
    const { camera, tall } = stage;
    const k = this.eye;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (!this.on || (this.end && this.over > 0.3)) {
      // From the front: before the start, and under the canopy
      this.intro += dt;
      const t = this.on ? 0 : smooth(0.9, 2.9, this.intro);
      const a = k.a + (this.on ? 2.4 : mix(0.5, Math.PI, t));
      const d = this.on ? 11 : mix(4.2, tall ? 7.6 : 5.8, t);
      v1.set(k.x + Math.sin(a) * d, k.y + (this.on ? 2.2 : mix(0.7, tall ? 2.12 : 1.67, t)), -k.s - Math.cos(a) * d);
      const f = this.on ? Math.min(1, dt * 3) : 1;
      camera.position.lerp(v1, f);
      camera.up.set(0, 1, 0);
      stage.look(k.x, k.y + (this.on ? 2.4 : mix(0.6, 0.3, t)), -k.s - (this.on ? 0 : t * 6), f);
      camera.fov += (stage.fov(this.on ? 58 : mix(50, 58, t), mix(40, 50, t)) - camera.fov) * f;
      this.cam = null;
      this.lines.material.opacity = 0;
      if (stage.lens) stage.lens.out.uniforms.rush.value = 0;
      stage.focus(k.x, k.y - 12, -k.s - 12);
      this.light();
      return;
    }
    const cam = (this.cam ??= { a: k.a, b: k.b, r: 0, x: k.x, y: k.y });
    cam.a += (k.a - cam.a) * Math.min(1, dt * 4.2);
    cam.b += (k.b - cam.b) * Math.min(1, dt * 3);
    cam.r += (k.roll * 0.36 - cam.r) * Math.min(1, dt * 4);
    const d = (tall ? 8.4 : 6.6) + (k.v - 30) * 0.035;
    const c = Math.cos(cam.b);
    const fx = Math.sin(cam.a) * c;
    const fz = -Math.cos(cam.a) * c;
    const j = this.shake * 0.3 + (k.v / 60) ** 3 * 0.03;
    camera.position.set(k.x - fx * d + (Math.random() - 0.5) * j, k.y + Math.sin(cam.b) * d + (tall ? 2 : 1.55) + (Math.random() - 0.5) * j, -k.s - fz * d);
    // Never inside the rock
    const cs = -camera.position.z;
    const h = Math.max(2, camera.position.y - C.bottom(cs));
    camera.position.x = clamp(camera.position.x, C.wall(cs, -1, h) + 1.4, C.wall(cs, 1, h) - 1.4);
    camera.position.y = Math.max(camera.position.y, C.bottom(cs) + 1.5);
    camera.up.set(0, 1, 0);
    stage.look(k.x + fx * 14, k.y - Math.sin(cam.b) * 14 + 1.2, -k.s + fz * 14, this.follow = Math.min(1, this.white ? 1 : this.flown * 1.2));
    camera.rotateZ(-cam.r);
    camera.fov = stage.fov(58 + smooth(28, 62, k.v) * 20, 50);
    if (stage.lens) stage.lens.out.uniforms.rush.value = stage.level > 1 ? smooth(34, 62, k.v) * 0.5 : 0;
    this.lines.position.copy(camera.position);
    this.lines.quaternion.copy(camera.quaternion);
    this.lines.translateZ(-55 + ((stage.clock * k.v * 1.5) % 30));
    this.lines.material.opacity = smooth(30, 60, k.v) * 0.3;
    stage.focus(k.x + fx * 22, k.y - 18, -k.s + fz * 22);
    this.light();
  }

  // The lamp on the helmet, for the night
  light(off) {
    if (!this.lamp) return;
    const k = this.eye || this.me;
    this.lamp.intensity = this.night && !off ? 900 : 0;
    if (!this.night || !k) return;
    this.lamp.position.set(k.x, k.y + 0.6, -k.s - 1);
    this.lamp.target.position.set(k.x + Math.sin(k.a) * 40, k.y - Math.sin(k.b) * 34, -k.s - Math.cos(k.a) * 40);
    this.lamp.target.updateMatrixWorld();
  }

  // On the start screen he stands on a rock above it all.
  idle() {
    const { camera, tall } = this.stage;
    const { me, C } = this;
    const p = this.amir;
    if (!this.rock) { const g = this.stone; this.rock = new THREE.Mesh(g, this.both('strata')); this.rock.scale.set(2.6, 1.5, 2.6); this.rock.castShadow = true; this.rock.receiveShadow = true; this.stage.scene.add(this.rock); }
    this.rock.visible = true;
    this.rock.position.set(me.x, me.y - 1.52, -me.s);
    p.root.position.set(me.x, me.y + HIP - 0.38, -me.s);
    face(p.root, Math.sin(-0.4), 0, Math.cos(-0.4));
    p.to(STAND, 1, { nod: Math.sin(this.menu * 0.8) * 2, wideL: Math.sin(this.menu * 0.6) * 3, wideR: Math.sin(this.menu * 0.6) * 3 });
    p.root.updateMatrixWorld(true);
    this.sail(p, 0.5, this.menu);
    const a = Math.sin(this.menu * 0.13) * 0.16 + 0.1;
    const d = tall ? 5.2 : 4.3;
    camera.up.set(0, 1, 0);
    camera.position.set(me.x + Math.sin(a) * d, me.y + 1.5, -me.s + Math.cos(a) * d);
    camera.lookAt(me.x, me.y + (tall ? 0.7 : 0.62), -me.s);
    camera.fov = this.stage.fov(44, 30);
    if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0;
    this.stage.focus(me.x, me.y - 14, -me.s - 6);
    void C;
  }

  hud() {
    const { me, shell, C, set } = this;
    const need = Math.ceil(NEED[set.level] * C.rings.length);
    const near = this.on && me.gap < 11 && !this.end;
    shell.hud({ score: Math.round(me.points), sub: near ? `סלע ${Math.max(0, me.gap).toFixed(0)} מ׳` : `${this.on ? Math.round(me.v * 3.6) : 0} קמ״ש`, goal: `<b>${me.got}</b>/${C.rings.length} טבעות${me.got < need && !(set.solo && this.stage.tall) ? ` · צריך ${need}` : ''}${set.solo ? ` · ${Math.max(0, CHUTES - me.hits)} מצנחים` : ''}`, bar: me.s / C.long, others: this.flyers.filter((k) => k.far).map((k) => [k.n, k.s / C.long]) });
    if (!set.solo) shell.board([...this.flyers].sort((a, b) => b.points - a.points).map((k) => [k.n, Math.round(k.points)]));
  }

  /* ---- friends ---- */
  at() { const m = this.me; return [m.s, m.x, m.y, m.a, m.b, m.v, m.roll, m.points, m.done ? 1 : 0]; }

  moves(i, a) {
    const k = this.flyers.find((q) => q.n === i);
    if (!k?.far || a.length < 9) return;
    k.to = { s: a[0] + a[5] * 0.06, x: a[1], y: a[2], a: a[3], b: a[4], r: a[6] };
    if (Math.abs(k.to.s - k.s) > 50 || !k.seen) { k.s = k.to.s; k.x = k.to.x; k.y = k.to.y; k.seen = true; }
    k.v = clamp(a[5], 0, 80); k.points = a[7]; k.done = a[8] === 1;
  }

  drift(k, dt) {
    if (!k.to) return;
    const f = Math.min(1, dt * 8);
    const go = k.v * Math.cos(k.to.b) * dt;
    if (!k.done) { k.to.s += Math.cos(k.to.a) * go; k.to.x += Math.sin(k.to.a) * go; k.to.y -= Math.sin(k.to.b) * k.v * dt; }
    k.s += (k.done ? 0 : Math.cos(k.a) * go) + (k.to.s - k.s) * f * 0.5; k.x += (k.to.x - k.x) * f; k.y += (k.to.y - k.y) * f;
    k.a += (k.to.a - k.a) * f; k.b += (k.to.b - k.b) * f; k.roll += (k.to.r - k.roll) * f;
    k.gap = 30;
  }

  watch(i) { const k = this.flyers.find((q) => q.n === i); if (k && this.eye !== k) { this.eye = k; this.cam = null; this.over = 0; } }

  hush() { this.wind.quiet(); this.low.quiet(); if (this.stage.lens) this.stage.lens.out.uniforms.rush.value = 0; }

  pose() { const c = this.stage.camera; const was = [c.position.clone(), c.quaternion.clone(), c.fov]; const o = [this.me, this.menu, this.canopy.visible]; this.canopy.visible = false; this.me = new Flyer(this.C); this.me.s = 150; this.me.x = this.C.mid(150); this.me.y = this.C.bottom(150) + 58; this.menu = 1; this.idle(); [this.me, this.menu] = o; return () => { [, , this.canopy.visible] = o; c.position.copy(was[0]); c.quaternion.copy(was[1]); c.fov = was[2]; }; }

  bot(skill = 0.9) { this.robot = [0, 0]; return () => { if (this.me && !this.me.done) this.robot = this.me.mind(skill); }; }
}

// A square canopy in cells, with its lines
function parachute() {
  const g = new THREE.Group();
  const n = 9;
  const p = [];
  const col = [];
  const idx = [];
  const y = new THREE.Color('#ffc926');
  const b = new THREE.Color('#1a1c20');
  const at = (u, w, out) => { const a = (u - 0.5) * 1.5; out.set(Math.sin(a) * 6.2, 1.6 + Math.cos(a) * 5.4, (w - 0.5) * 3 + 0.2); out.y += Math.sin(w * Math.PI) * 0.45 - w * 0.5; return out; };
  for (let c = 0; c < n; c += 1) {
    const k = c % 2 ? b : y;
    for (let i = 0; i <= 4; i += 1) for (let j = 0; j <= 6; j += 1) { at((c + i / 4) / n, j / 6, v1); v1.y += Math.sin((i / 4) * Math.PI) * 0.22; p.push(v1.x, v1.y, v1.z); col.push(k.r, k.g, k.b); }
    const o = c * 35;
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 6; j += 1) { const q = o + i * 7 + j; idx.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); }
  }
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.setIndex(idx);
  s.computeVertexNormals();
  const m = new THREE.Mesh(s, breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })));
  m.castShadow = true;
  m.frustumCulled = false;
  const l = [];
  for (let c = 0; c <= n; c += 1) for (const w of [0.08, 0.5, 0.92]) { at(c / n, w, v1); l.push(v1.x, v1.y, v1.z, v1.x < 0 ? -0.22 : 0.22, 0.5, 0); }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l, 3)), new THREE.LineBasicMaterial({ color: '#e8e4da', transparent: true, opacity: 0.8 }));
  lines.frustumCulled = false;
  g.add(m, lines);
  return g;
}
export { air, puff };
