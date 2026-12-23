// The runner (Amir) and the thing behind him: a monster made of tangled network cables.
import * as THREE from 'three';
import { Builder, make, paint, INK } from './build.js';

const SKIN = '#e0a27c';
const HAIR = '#1b1a1c';
const Y = '#ffc926';
const PI = Math.PI;
const tint = (hex) => new THREE.MeshBasicMaterial({ vertexColors: true, color: hex });
const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const L = 0.035;

export class Runner {
  constructor() {
    this.root = new THREE.Group();
    this.shirt = tint('#ffffff');
    this.pants = tint('#2f5fb3');
    this.bagPaint = tint('#e4442e');
    this.body = joint(this.root, 0, 0.98, 0);

    this.body.add(make((b) => {
      b.add('taper', '#ffffff', 0, 0.36, 0, 0.74, 0.74, 0.42, { line: L });
      b.add('orb', '#ffffff', 0, 0.66, 0, 0.78, 0.28, 0.42, { line: 0 });
    }, this.shirt));
    this.body.add(make((b) => b.add('cyl', '#ffffff', 0, -0.02, 0, 0.56, 0.24, 0.38, { line: L }), this.pants));

    this.head = joint(this.body, 0, 0.8, 0);
    this.head.add(make((b) => {
      b.add('cyl', SKIN, 0, 0.02, 0, 0.24, 0.24, 0.24, { line: 0 });
      b.add('ring', Y, 0, -0.04, -0.03, 0.34, 0.34, 0.24, { rx: PI / 2 - 0.25, line: 0 });
      b.add('orb', SKIN, 0, 0.36, 0, 0.55, 0.64, 0.56, { line: L });
      for (const s of [-1, 1]) {
        b.add('ball', SKIN, s * 0.29, 0.35, 0.01, 0.12, 0.18, 0.13, { line: 0.02 });
        b.add('orb', '#ffffff', s * 0.115, 0.4, -0.235, 0.14, 0.12, 0.09, { line: 0 });
        b.add('orb', '#5a3418', s * 0.11, 0.4, -0.272, 0.075, 0.085, 0.05, { line: 0 });
        b.box(HAIR, s * 0.12, 0.5, -0.262, 0.17, 0.045, 0.06, { rz: s * 0.12, line: 0 });
        b.box(HAIR, s * 0.262, 0.36, -0.07, 0.04, 0.2, 0.12, { line: 0 });
      }
      b.add('ball', '#d2906a', 0, 0.33, -0.3, 0.1, 0.13, 0.1, { line: 0 });
      // Beard
      b.add('orb', HAIR, 0, 0.17, -0.06, 0.52, 0.34, 0.46, { line: 0 });
      b.add('orb', SKIN, 0, 0.29, -0.13, 0.4, 0.2, 0.36, { line: 0 });
      b.box(HAIR, 0, 0.262, -0.29, 0.2, 0.035, 0.05, { line: 0 });
      b.box('#c4756a', 0, 0.215, -0.288, 0.13, 0.035, 0.05, { line: 0 });
      // Hair: faded at the sides and back, full and swept up on top
      b.add('orb', '#3b3634', 0, 0.42, 0.055, 0.575, 0.46, 0.53, { line: 0 });
      b.add('orb', HAIR, 0, 0.565, 0.04, 0.58, 0.38, 0.55, { line: 0.02 });
      b.add('orb', HAIR, 0, 0.66, -0.02, 0.54, 0.3, 0.5, { line: 0.02 });
      b.box(HAIR, 0, 0.71, -0.13, 0.46, 0.17, 0.3, { rx: 0.22, line: 0.03 });
      b.box('#2e2c30', 0.11, 0.785, -0.13, 0.2, 0.09, 0.27, { rx: 0.3, rz: -0.12, line: 0.02 });
      b.box('#242227', -0.12, 0.775, -0.1, 0.21, 0.08, 0.29, { rx: 0.26, rz: 0.1, line: 0.02 });
    }));

    this.bag = make((b) => {
      b.add('box', '#ffffff', 0, 0.36, 0.32, 0.52, 0.6, 0.26, { line: L });
      b.add('box', '#ffffff', 0, 0.24, 0.48, 0.38, 0.28, 0.1, { line: 0.025 });
      for (const s of [-1, 1]) b.add('box', '#ffffff', s * 0.24, 0.42, -0.2, 0.08, 0.5, 0.05, { line: 0.02 });
    }, this.bagPaint);
    this.body.add(this.bag);

    this.arms = [-1, 1].map((s) => {
      const up = joint(this.body, s * 0.43, 0.62, 0);
      up.add(make((b) => b.add('cyl', '#ffffff', 0, -0.13, 0, 0.23, 0.32, 0.25, { line: L }), this.shirt));
      up.add(make((b) => b.add('cyl', SKIN, 0, -0.3, 0, 0.16, 0.22, 0.17, { line: L })));
      const low = joint(up, 0, -0.38, 0);
      low.add(make((b) => {
        b.add('cyl', SKIN, 0, -0.14, 0, 0.145, 0.34, 0.15, { line: L });
        b.add('ball', SKIN, 0, -0.36, 0, 0.18, 0.2, 0.18, { line: L });
        if (s < 0) b.box(INK, 0, -0.25, 0, 0.18, 0.07, 0.18, { line: 0 });
      }));
      return { up, low, s };
    });
    this.legs = [-1, 1].map((s) => {
      const up = joint(this.body, s * 0.16, -0.1, 0);
      up.add(make((b) => b.add('cyl', '#ffffff', 0, -0.2, 0, 0.25, 0.48, 0.27, { line: L }), this.pants));
      const low = joint(up, 0, -0.42, 0);
      low.add(make((b) => b.add('cyl', '#ffffff', 0, -0.17, 0, 0.2, 0.4, 0.21, { line: L }), this.pants));
      low.add(make((b) => {
        b.box(Y, 0, -0.38, -0.07, 0.22, 0.16, 0.42, { line: L });
        b.box('#ffffff', 0, -0.46, -0.07, 0.24, 0.05, 0.45, { line: 0.02 });
      }));
      return { up, low, s };
    });

    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.32, depthWrite: false }));
    this.shadow.rotation.x = -PI / 2;
    this.shadow.renderOrder = 1;
    this.phase = 0;
    this.pose = { run: 0, air: 0, slide: 0, lean: 0, fall: 0 };
  }

  dress(c) {
    this.shirt.color.set(c.shirt);
    this.pants.color.set(c.pants);
    this.bag.visible = !!c.bag;
    if (c.bag) this.bagPaint.color.set(c.bag);
  }

  // s: { speed, y, slide, lean, state, t }
  animate(dt, s) {
    const p = this.pose;
    const to = (k, v, r) => { p[k] += (v - p[k]) * Math.min(1, dt * r); };
    const down = s.state === 'caught' || s.state === 'wall' || s.state === 'fell';
    to('run', s.speed > 0.5 && !down ? 1 : 0, 9);
    to('air', s.y > 0.05 ? 1 : 0, 16);
    to('slide', s.slide > 0 && s.y < 0.3 ? 1 : 0, 20);
    to('lean', s.lean, 11);
    to('fall', down ? 1 : 0, 7);
    this.phase += dt * (5.2 + s.speed * 0.62);
    const w = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const run = p.run * (1 - p.air) * (1 - p.slide);
    const idle = (1 - p.run) * (1 - p.fall);
    const sway = Math.sin(s.t * 2.1);

    this.body.position.y = 0.98 + Math.abs(c) * 0.09 * run - p.slide * 0.62 + sway * 0.012 * idle - p.fall * 0.62;
    this.body.rotation.x = -0.2 * run + p.slide * 1.22 - p.air * 0.12 + p.fall * 1.35;
    this.body.rotation.z = -p.lean * 0.3 + w * 0.03 * run;
    this.body.rotation.y = w * 0.12 * run;
    this.head.rotation.x = 0.16 * run - p.slide * 0.75 + p.air * 0.1;
    this.head.rotation.y = -w * 0.1 * run + sway * 0.16 * idle;

    for (const { up, low, s: k } of this.legs) {
      const a = k * w;
      const lift = Math.max(0, k * c);
      up.rotation.x = a * 1.05 * run + p.air * (k > 0 ? 1.25 : 0.25) + p.slide * (k > 0 ? 0.42 : 0.12) + 0.12 * run - p.fall * 0.5 * k;
      low.rotation.x = -(0.25 + lift * 1.5) * run - p.air * (k > 0 ? 1.5 : 0.9) - p.slide * (k > 0 ? 0.6 : 0.05) - p.fall * 0.6;
    }
    for (const { up, low, s: k } of this.arms) {
      const a = -k * w;
      up.rotation.x = a * 1.05 * run - p.air * 2.2 * (k > 0 ? 0.75 : 1) * -1 - p.slide * 0.9 + sway * 0.05 * idle;
      up.rotation.z = k * (0.12 + p.air * 0.75 + p.slide * 0.5 + p.fall * 1.2 + idle * 0.05);
      low.rotation.x = 1.35 * run + p.air * 0.5 + 0.12 * idle;
    }
  }
}

export class Monster {
  constructor() {
    this.root = new THREE.Group();
    const spin = (name, hex, scale) => { const m = make((b) => b.add(name, hex, 0, 0, 0, scale, scale, scale, { line: 0.07 })); this.root.add(m); return m; };
    this.knots = [spin('knotA', Y, 1.75), spin('knotB', '#ffffff', 1.6), spin('knotA', '#e4442e', 1.35)];
    this.face = new THREE.Group();
    this.face.add(make((b) => {
      b.add('orb', INK, 0, 0, 0.35, 1.9, 1.9, 1.7, { line: 0 });
      for (const s of [-1, 1]) {
        b.add('orb', '#ffffff', s * 0.42, 0.5, -0.72, 0.72, 0.8, 0.5, { line: 0.05 });
        b.add('orb', INK, s * 0.34, 0.46, -0.95, 0.28, 0.34, 0.14, { line: 0 });
        b.box(INK, s * 0.45, 0.98, -0.86, 0.85, 0.2, 0.22, { rz: s * 0.42, line: 0 });
      }
      // The mouth is a network socket, with gold pins for teeth
      b.box('#dde0de', 0, -0.42, -0.72, 1.5, 0.92, 0.3, { line: 0.06 });
      b.box('#000000', 0, -0.4, -0.86, 1.2, 0.62, 0.06, { line: 0 });
      for (let q = 0; q < 8; q += 1) b.box(Y, -0.49 + q * 0.14, -0.2, -0.9, 0.075, 0.24, 0.06, { line: 0 });
    }));
    this.root.add(this.face);
    // Arms: cables with a plug at the end
    this.arms = [-1, 1].map((s) => {
      const chain = [];
      let at = joint(this.root, s * 1, 0.1, -0.2);
      for (let q = 0; q < 5; q += 1) {
        at.add(make((b) => b.add('cyl', s < 0 ? Y : '#ffffff', 0, 0, -0.24, 0.24, 0.56, 0.24, { rx: PI / 2, line: 0.05 })));
        chain.push(at);
        at = joint(at, 0, 0, -0.48);
      }
      at.add(make((b) => {
        b.box('#eef1ef', 0, 0, -0.26, 0.5, 0.36, 0.6, { line: 0.05 });
        for (let q = 0; q < 5; q += 1) b.box(Y, -0.17 + q * 0.085, 0.1, -0.5, 0.045, 0.18, 0.16, { line: 0 });
      }));
      return { chain, s };
    });
    this.root.scale.setScalar(1.12);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
    this.shadow.rotation.x = -PI / 2;
  }

  animate(t, grab = 0) {
    this.knots.forEach((k, i) => { k.rotation.set(t * (1.6 + i * 0.5), t * (1.1 - i * 0.7), t * 0.4 * i); });
    this.face.rotation.z = Math.sin(t * 5) * 0.07;
    this.face.position.y = Math.sin(t * 9) * 0.06;
    for (const { chain, s } of this.arms) chain.forEach((j, i) => {
      j.rotation.y = s * (0.34 - i * 0.2) + Math.sin(t * 6 + i * 0.9 + s) * 0.16 * (1 - grab);
      j.rotation.x = (i === 0 ? 0.7 : -0.16) + Math.sin(t * 7 + i + s) * 0.12 - grab * 0.12;
    });
  }
}

export function coinGeometry() {
  const b = new Builder(1200);
  b.add('cyl', Y, 0, 0, 0, 0.72, 0.15, 0.72, { rx: PI / 2, line: 0.05 });
  for (const s of [-1, 1]) {
    b.box('#ffffff', 0, 0.03, s * 0.09, 0.3, 0.26, 0.02, { line: 0 });
    b.box('#ffffff', 0, -0.13, s * 0.09, 0.16, 0.1, 0.02, { line: 0 });
  }
  return b.geometry();
}

export { paint };
