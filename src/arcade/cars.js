// The car: one body for everybody, in few draws, with lamps that answer the brakes.
import { THREE } from './stage.js';
import { breathe, mat } from '../game/mats.js';

const LOOK = { dark: ['#17181a', 0.55, 0.25], chrome: ['#c9ced4', 0.22, 1], rim: ['#aab0b8', 0.28, 0.95], tyre: ['#0f0f10', 0.85, 0] };
const std = (o) => breathe(new THREE.MeshStandardMaterial(o));
const shared = {};
const material = (kind) => (shared[kind] ??= { glass: () => std({ color: '#05070a', roughness: 0.05, metalness: 0.85 }), trim: () => std({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), wheel: () => std({ vertexColors: true, roughness: 0.5, metalness: 0.6 }), head: () => breathe(new THREE.MeshBasicMaterial({ color: new THREE.Color('#eaf3ff').multiplyScalar(7) })) }[kind]());

// Several parts become one shape, each keeping its colour.
function merge(parts, { colours, mid } = {}) {
  const p = [];
  const n = [];
  const c = [];
  const ix = [];
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const col = new THREE.Color();
  for (const m of parts) {
    const base = p.length / 3;
    const { position, normal } = m.geometry.attributes;
    nm.getNormalMatrix(m.matrixWorld);
    col.set(colours ? LOOK[m.material.name]?.[0] || '#222' : '#fff');
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
      if (mid) v.sub(mid);
      p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      n.push(v.x, v.y, v.z);
      if (colours) c.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < m.geometry.index.count; i += 1) ix.push(base + m.geometry.index.getX(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  if (colours) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(ix);
  g.computeBoundingSphere();
  return g;
}

export function carShape(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const groups = { paint: [], glass: [], trim: [], head: [], tail: [] };
  const wheels = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let top = o;
    while (top && !/^wheel/.test(top.name)) top = top.parent;
    if (top) { (wheels[top.name] ??= { at: new THREE.Vector3().setFromMatrixPosition(top.matrixWorld), parts: [] }).parts.push(o); return; }
    const k = o.material.name;
    groups[k === 'paint' ? 'paint' : k === 'glass' ? 'glass' : k === 'head' ? 'head' : k === 'tail' ? 'tail' : 'trim'].push(o);
  });
  return {
    body: Object.fromEntries(Object.entries(groups).filter(([, l]) => l.length).map(([k, l]) => [k, merge(l, { colours: k === 'trim' })])),
    wheels: Object.entries(wheels).map(([name, w]) => ({ front: /Front/.test(name), left: w.at.x > 0, at: w.at, geo: merge(w.parts, { colours: true, mid: w.at }) })),
  };
}

export class Car {
  constructor(shape, colour) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.paint = std({ color: colour, roughness: 0.2, metalness: 0.55, envMapIntensity: 1.35 });
    this.tail = breathe(new THREE.MeshBasicMaterial({ color: '#ff1a12' }));
    for (const [k, g] of Object.entries(shape.body)) {
      const m = new THREE.Mesh(g, k === 'paint' ? this.paint : k === 'tail' ? this.tail : material(k));
      m.castShadow = k !== 'head' && k !== 'tail';
      m.receiveShadow = m.castShadow;
      this.body.add(m);
    }
    this.wheels = shape.wheels.map((w) => { const g = new THREE.Group(); const m = new THREE.Mesh(w.geo, material('wheel')); m.castShadow = true; g.position.copy(w.at); g.add(m); this.root.add(g); return { g, m, front: w.front }; });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.2), mat('shade'));
    s.rotation.x = -Math.PI / 2;
    s.position.set(0, 0.05, 0.2);
    s.renderOrder = 1;
    this.root.add(s);
    this.fire = [];
    for (const x of [-0.42, 0.42]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.5, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5ab8ff').multiplyScalar(5), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.position.set(x, 0.42, -2.5); f.visible = false; this.root.add(f); this.fire.push(f); }
    this.spin = 0;
    this.roll = 0;
    this.nose = 0;
  }

  colour(c) { this.paint.color.set(c); }

  // steer −1..1, v metres a second, lean the push sideways, push the push forwards
  pose(dt, { v, steer = 0, lean = 0, push = 0, brake = false, nitro = 0 }) {
    this.spin = (this.spin + (v * dt) / 0.36) % (Math.PI * 2);
    for (const w of this.wheels) { w.m.rotation.x = this.spin; if (w.front) w.g.rotation.y += (-steer * 0.42 - w.g.rotation.y) * Math.min(1, dt * 12); }
    this.roll += (lean * 0.05 - this.roll) * Math.min(1, dt * 7);
    this.nose += (push * 0.022 - this.nose) * Math.min(1, dt * 6);
    this.body.rotation.z = this.roll;
    this.body.rotation.x = -this.nose;
    this.body.position.y = Math.sin(this.spin * 0.7) * 0.004;
    this.tail.color.set('#ff1a12').multiplyScalar(brake ? 11 : 3.2);
    for (const f of this.fire) { f.visible = nitro > 0; if (nitro > 0) { const k = 0.7 + Math.random() * 0.6; f.scale.set(k, k * nitro, k); f.position.z = -2.45 - 0.7 * k * nitro; } }
  }
}
