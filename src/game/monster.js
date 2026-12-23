// What chases him: a living tangle of network cables around a switch that has gone bad.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { breathe, mat } from './mats.js';
import { rng } from './track.js';

const CABLE = ['#d99c00', '#d99c00', '#0c0d0f', '#101214', '#1a1c1f', '#8b9096', '#173f7d', '#8c1d13'];

function plug(k, x, y, z, o = {}) {
  // RJ45: clear body, gold contacts, a coloured boot
  k.box('gloss', x, y, z, 0.2, 0.15, 0.34, { c: '#cfd8dc', b: 0.02, ...o });
  for (let q = 0; q < 6; q += 1) k.box('chrome', x - 0.06 + q * 0.024, y + 0.078, z + 0.1, 0.012, 0.01, 0.11, { c: '#f3c14b', b: 0 });
}

export class Monster {
  constructor() {
    this.root = new THREE.Group();
    const body = new THREE.Group();
    body.rotation.y = Math.PI; // built facing +z, runs towards -z
    this.root.add(body);
    const r = rng(77);
    this.balls = [0, 1, 2].map((n) => {
      const k = new Kit();
      for (let q = 0; q < 17; q += 1) {
        const pts = [];
        const a = r() * 7;
        const tilt = r() * 3;
        const m = 7 + Math.floor(r() * 4);
        for (let i = 0; i < m; i += 1) {
          const t = (i / m) * Math.PI * 2;
          const rad = 0.72 + r() * 0.5;
          const p = new THREE.Vector3(Math.cos(t + a) * rad, Math.sin(t + a) * rad, (r() - 0.5) * 1.1).applyEuler(new THREE.Euler(tilt, a * 2, tilt * 2));
          pts.push([p.x, p.y, p.z]);
        }
        k.tube('rubber', pts, 0.034 + r() * 0.03, { closed: true, steps: 56, n: 6, c: CABLE[Math.floor(r() * CABLE.length)] });
      }
      const g = new THREE.Group();
      k.meshes().forEach((x) => g.add(x));
      g.userData.w = [(n - 1) * 1.1 + 0.5, 0.9 - n * 0.7, 0.6 * (n - 1)];
      body.add(g);
      return g;
    });
    // The face: a rack switch, its ports lit red, its mouth one big empty socket.
    const f = new Kit();
    f.box('metal', 0, 0.35, 0.62, 1.7, 0.62, 0.8, { c: '#33383f', b: 0.04 });
    for (const y of [0.22, 0.48]) for (let q = 0; q < 8; q += 1) f.box('gloss', -0.7 + q * 0.2, y, 1.02, 0.15, 0.16, 0.03, { c: '#050506', b: 0.01 });
    f.box('gloss', 0, -0.42, 0.66, 1.05, 0.72, 0.7, { c: '#c7d2d6', b: 0.06 });
    f.box('gloss', 0, -0.44, 0.98, 0.84, 0.5, 0.1, { c: '#030304', b: 0.02 });
    for (let q = 0; q < 8; q += 1) f.box('chrome', -0.34 + q * 0.097, -0.26, 1.04, 0.05, 0.2, 0.05, { c: '#f3c14b', b: 0.01 });
    f.meshes().forEach((x) => body.add(x));
    const e = new Kit();
    for (const s of [-1, 1]) { e.box('glow', s * 0.42, 0.5, 1.06, 0.42, 0.13, 0.04, { c: '#ff2a12', glow: 9, rz: -s * 0.32, b: 0.03 }); }
    for (let q = 0; q < 8; q += 1) e.box('glow', -0.7 + q * 0.2, 0.33, 1.045, 0.05, 0.03, 0.02, { c: q % 3 ? '#ffb400' : '#ff3b1f', glow: 5, b: 0 });
    this.eyes = new THREE.Group();
    e.meshes().forEach((x) => this.eyes.add(x));
    body.add(this.eyes);

    // Arms: loose cables that whip about, moved on the graphics chip.
    this.u = { uWhip: { value: 0 }, uReach: { value: 0 } };
    const whip = breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
    const air = whip.onBeforeCompile;
    whip.onBeforeCompile = (s) => {
      air(s);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 along; uniform float uWhip, uReach;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { float k = along.x * along.x; float p = along.y;
            transformed.x += sin(uWhip * 5.2 + p * 3.1 - along.x * 4.2) * k * .75;
            transformed.y += cos(uWhip * 4.3 + p * 2.3 - along.x * 3.6) * k * .7 + uReach * k * .4;
            transformed.z += sin(uWhip * 3.7 + p * 5.) * k * .4 + uReach * k * 1.3; }`);
    };
    whip.customProgramCacheKey = () => 'whip';
    const k = new Kit();
    const along = [];
    for (let q = 0; q < 10; q += 1) {
      const a = (q / 10) * Math.PI * 2 + 0.2;
      const L = 1.5 + r() * 0.7;
      const c = CABLE[q % CABLE.length];
      const pts = [0, 1, 2, 3, 4].map((i) => [Math.cos(a) * (0.6 + (i / 4) * L), Math.sin(a) * (0.6 + (i / 4) * L * 0.8) + 0.1, 0.25 + (i / 4) * 0.7 - (i === 2 ? 0.25 : 0)]);
      const before = k.part('rubber').p.length / 3;
      k.tube('rubber', pts, 0.062, { c, steps: 22, n: 7 });
      const n = k.part('rubber').p.length / 3 - before;
      for (let i = 0; i < n; i += 1) along.push(Math.floor(i / 8) / 22, q);
      const end = pts[4];
      const tip = new Kit();
      plug(tip, end[0], end[1], end[2] + 0.16);
      for (const name of tip.parts.keys()) {
        const s = tip.parts.get(name);
        const t = k.part('rubber');
        const base = t.p.length / 3;
        t.p.push(...s.p); t.n.push(...s.n); t.t.push(...s.t); t.c.push(...s.c); t.i.push(...s.i.map((v) => v + base));
        for (let i = 0; i < s.p.length / 3; i += 1) along.push(1, q);
      }
    }
    const g = k.geometry('rubber');
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 2));
    const arms = new THREE.Mesh(g, whip);
    arms.castShadow = true;
    arms.frustumCulled = false;
    body.add(arms);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), mat('shade'));
    this.shadow.rotation.x = -Math.PI / 2;
  }

  animate(t, dt, reach) {
    this.u.uWhip.value = t;
    this.u.uReach.value += (reach - this.u.uReach.value) * Math.min(1, dt * 6);
    this.balls.forEach((b) => { const [x, y, z] = b.userData.w; b.rotation.set(t * x, t * y, t * z); });
    const p = 1 + Math.sin(t * 9) * 0.03;
    this.eyes.scale.set(p, p, 1);
  }
}
