// People who can be put into any pose: Amir in the clothes of the day, and others in a colour of their own.
import { THREE, Kit } from './stage.js';
import { Body, pose } from '../game/people.js';

const poses = new Map();
export const asPose = (o) => { if (o instanceof Float32Array) return o; if (!poses.has(o)) poses.set(o, pose(o)); return poses.get(o); };
const M = new THREE.Matrix4();

// `root` looks along −z, whoever is inside.
export class Person {
  constructor(scene, model, body) {
    this.root = new THREE.Group();
    this.model = model;
    this.body = body;
    this.now = pose({});
    this.extra = pose({});
    scene.add(this.root);
  }

  // Goes towards a pose; `add` is put on top without being remembered.
  to(o, k = 1, add = null) {
    const w = asPose(o);
    const { now, extra } = this;
    for (let i = 0; i < w.length; i += 1) now[i] += (w[i] - now[i]) * k;
    if (add) { extra.set(now); const a = pose(add); for (let i = 0; i < a.length; i += 1) extra[i] += a[i]; this.body.apply(extra); } else this.body.apply(now);
  }

  bone(name) { return this.body.b[name]; }

  // Where a joint is, as seen from `root`.
  at(name, out) { return this.root.worldToLocal(this.bone(name).getWorldPosition(out)); }

  // Hangs something on a joint. It is drawn for a person who stands upright at the origin, face towards +z.
  fit(bone, draw) {
    const { b, rest } = this.body;
    const was = [];
    for (const o of Object.values(b)) { const r = rest.get(o); was.push([o, o.quaternion.clone(), o.position.clone()]); o.quaternion.copy(r.q); o.position.copy(r.p); }
    this.body.root.updateWorldMatrix(true, true);
    const k = new Kit();
    draw(k);
    const g = new THREE.Group();
    for (const m of k.meshes()) { m.frustumCulled = false; g.add(m); }
    this.body.root.add(g);
    g.updateMatrixWorld(true);
    b[bone].attach(g);
    for (const [o, q, p] of was) { o.quaternion.copy(q); o.position.copy(p); }
    return g;
  }

  tint(c) { this.model.traverse((o) => { if (o.material && /body/.test(o.material.name)) o.material.color.set(c); }); return this; }

  show(on) { this.root.visible = on; }
}

export async function amir(stage, look) {
  const r = await stage.man(look);
  r.root.removeFromParent();
  const p = new Person(stage.scene, r.root, r.wear.body);
  p.root.add(r.root);
  p.runner = r;
  return p;
}

export async function other(stage, crowd, i, colour) {
  const m = await crowd.man(i);
  if (!m) return null;
  m.root.removeFromParent();
  m.root.visible = true;
  m.root.scale.setScalar(1.05);
  m.root.rotation.y = Math.PI;
  const body = new Body(m.root.children[0]);
  body.settle();
  const p = new Person(stage.scene, m.root, body);
  p.root.add(m.root);
  if (colour) p.tint(colour);
  return p;
}

// Stands a figure on a slope: forwards along (fx, fy, fz), upright as far as `up` says.
const f = new THREE.Vector3();
const u = new THREE.Vector3();
const s = new THREE.Vector3();
export function face(o, fx, fy, fz, ux = 0, uy = 1, uz = 0) {
  f.set(-fx, -fy, -fz).normalize();
  s.set(ux, uy, uz).cross(f).normalize();
  u.copy(f).cross(s);
  o.quaternion.setFromRotationMatrix(M.makeBasis(s, u, f));
}

// A helmet with goggles, for a person who stands upright at the origin
export function helmet(k, colour) {
  k.shape('gloss', new THREE.SphereGeometry(0.124, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 1.722, 0.008, { s: [0.94, 1.02, 1.12], rx: -0.16, c: colour });
  k.shape('gloss', new THREE.TorusGeometry(0.121, 0.009, 8, 34), 0, 1.705, 0.004, { s: [0.95, 1.12, 1], rx: Math.PI / 2 - 0.16, c: '#17191d' });
  for (const e of [-1, 1]) k.ball('gloss', e * 0.103, 1.668, 0.0, 0.026, 0.044, 0.036, { c: '#17191d', n: 14 });
  const rim = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2; const c = Math.cos(a); const n = Math.sin(a); const x = 0.078 * Math.sign(c) * Math.abs(c) ** 0.6; return [x, 1.695 + 0.036 * Math.sign(n) * Math.abs(n) ** 0.7, 0.15 - x * x * 6]; });
  k.tube('rubber', rim, 0.009, { closed: true, steps: 78, n: 8, c: '#17191d' });
  k.shape('chrome', new THREE.SphereGeometry(0.1, 24, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.28), 0, 1.695, 0.048, { s: [0.92, 1.05, 1], ry: 0, c: '#ff9d3c' });
  k.tube('rubber', [[-0.084, 1.7, 0.1], [-0.12, 1.71, 0.02], [-0.09, 1.72, -0.1], [0, 1.725, -0.136], [0.09, 1.72, -0.1], [0.12, 1.71, 0.02], [0.084, 1.7, 0.1]], 0.011, { c: '#17191d', n: 7, steps: 48 });
}
