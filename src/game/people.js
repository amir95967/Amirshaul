// Amir himself, the people along the way, and how a body runs, jumps, slides and falls.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { breathe, FILES } from './mats.js';
import { Kit } from './kit.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const files = new Map();
const fetchModel = (name) => {
  if (!files.has(name)) files.set(name, loader.loadAsync(`${FILES + name}.glb`).catch((e) => { files.delete(name); throw e; }));
  return files.get(name);
};
const R = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

function finish(m, { face = false } = {}) {
  const n = breathe(new THREE.MeshStandardMaterial({
    map: m.map, normalMap: m.normalMap, ...(m.emissiveMap ? { emissiveMap: m.emissiveMap, emissive: '#ffffff', emissiveIntensity: 2.6 } : {}), roughness: face ? 0.58 : 0.86, metalness: 0, alphaTest: m.alphaTest, side: m.side, name: m.name,
  }));
  if (/hair|opac/.test(m.name)) { n.alphaTest = 0.4; n.side = THREE.DoubleSide; n.roughness = 0.62; }
  if (n.map) n.map.anisotropy = 4;
  n.normalScale.setScalar(face ? 0.7 : 1);
  return n;
}

/* ------------------------------------------------------------- poses -- */
// A pose is a short list of joint angles in degrees. Flexing is always positive.
const NAMES = [
  'pitch', 'yaw', 'roll', 'y', 'z', // the whole body, from the hips
  'bend', 'twist', 'side', // spine
  'nod', 'look', // head
  'hipL', 'hipR', 'outL', 'outR', 'kneeL', 'kneeR', 'footL', 'footR', 'toeL', 'toeR',
  'armL', 'armR', 'wideL', 'wideR', 'elbL', 'elbR', 'inL', 'inR',
  'spin', // around the body's own length
];
const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const pose = (o = {}) => { const a = new Float32Array(NAMES.length); for (const k of Object.keys(o)) a[I[k]] = o[k]; return a; };

// Sprinting, by the share of the stride since that foot landed.
const CYCLE = {
  hip: [[0, 40], [0.08, 32], [0.2, 6], [0.32, -14], [0.42, -24], [0.52, -10], [0.64, 28], [0.76, 62], [0.86, 68], [0.94, 54], [1, 40]],
  knee: [[0, 20], [0.08, 36], [0.2, 40], [0.3, 24], [0.38, 14], [0.48, 52], [0.58, 104], [0.66, 118], [0.76, 100], [0.86, 60], [0.95, 24], [1, 20]],
  foot: [[0, 4], [0.1, 18], [0.2, 23], [0.3, 0], [0.4, -28], [0.5, -26], [0.62, -4], [0.8, 6], [1, 4]],
  toe: [[0, 0], [0.24, 0], [0.36, 32], [0.46, 6], [0.6, 0], [1, 0]],
};
function curve(keys, t) {
  t -= Math.floor(t);
  let i = 0;
  while (keys[i + 1][0] < t) i += 1;
  const n = keys.length - 1;
  const p1 = keys[i];
  const p2 = keys[i + 1];
  const p0 = i ? keys[i - 1] : [keys[n - 1][0] - 1, keys[n - 1][1]];
  const p3 = i + 2 <= n ? keys[i + 2] : [keys[1][0] + 1, keys[1][1]];
  const h = p2[0] - p1[0];
  const u = (t - p1[0]) / h;
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h;
  const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[1] + (u3 - u2) * m2;
}
const TAU = Math.PI * 2;

function sprint(t, out, k = 1) {
  const set = (n, v) => { out[I[n]] = v; };
  for (const [s, ph] of [['L', t], ['R', t + 0.5]]) {
    set(`hip${s}`, curve(CYCLE.hip, ph) * (0.7 + 0.3 * k));
    set(`knee${s}`, curve(CYCLE.knee, ph) * (0.75 + 0.25 * k));
    set(`foot${s}`, curve(CYCLE.foot, ph));
    set(`toe${s}`, curve(CYCLE.toe, ph));
    const a = Math.cos(TAU * (ph - 0.34));
    set(`arm${s}`, -6 + 44 * a * k);
    set(`elb${s}`, 88 + 18 * a);
    set(`in${s}`, 14 + 16 * a);
    set(`wide${s}`, 9 - 4 * a);
    set(`out${s}`, 0);
  }
  const w = Math.cos(TAU * (t - 0.84));
  set('yaw', -8 * w); set('twist', 21 * w); set('look', -12 * w);
  set('roll', 3 * Math.sin(TAU * (t + 0.05))); set('side', -3.5 * Math.sin(TAU * (t + 0.05)));
  set('pitch', 6); set('bend', 9 + 2 * Math.cos(TAU * 2 * t)); set('nod', -11);
  set('y', -0.045 * Math.cos(TAU * 2 * (t - 0.2))); set('z', 0);
  return out;
}

// In space: long slow strides that hardly touch the deck, arms out for balance.
function drift(t, out, k) {
  sprint(t, out, k * 0.72);
  for (const s of ['L', 'R']) { out[I[`wide${s}`]] += 26; out[I[`elb${s}`]] -= 34; out[I[`knee${s}`]] *= 0.82; out[I[`out${s}`]] = 4; }
  out[I.pitch] = 11;
  out[I.bend] = 6;
  out[I.y] = 0.2 + 0.055 * Math.sin(TAU * t * 2);
  return out;
}

// Front crawl: the arms go round one after the other, the legs flutter, the body rolls with the stroke.
function crawl(t, out) {
  const set = (n, v) => { out[I[n]] = v; };
  for (const [s, ph] of [['L', t], ['R', t + 0.5]]) {
    const a = ph - Math.floor(ph);
    set(`arm${s}`, 180 - 360 * a);
    set(`elb${s}`, 16 + 62 * Math.max(0, Math.sin(TAU * (a - 0.5))) + 26 * Math.max(0, Math.sin(TAU * a)));
    set(`wide${s}`, 12); set(`in${s}`, 10);
    const f = TAU * (t * 3 + (s === 'L' ? 0 : 0.5));
    set(`hip${s}`, 3 + 21 * Math.sin(f)); set(`knee${s}`, 15 + 15 * Math.sin(f - 1.3)); set(`foot${s}`, -50 + 8 * Math.sin(f - 2)); set(`toe${s}`, -8); set(`out${s}`, 4);
  }
  set('pitch', 78); set('yaw', 0); set('roll', 0); set('spin', 24 * Math.sin(TAU * (t + 0.1))); set('twist', 0); set('side', 0);
  set('bend', -7); set('nod', -52); set('look', 0);
  set('y', -0.26 + 0.03 * Math.sin(TAU * t * 2)); set('z', -0.1);
  return out;
}
const RISE = pose({ pitch: 48, bend: -14, nod: -34, y: -0.12, hipL: -8, hipR: -4, kneeL: 12, kneeR: 20, footL: -56, footR: -52, armL: 172, armR: 168, elbL: 8, elbR: 12, wideL: 6, wideR: 6 });
const SINK = pose({ pitch: 98, bend: -4, nod: -58, y: -0.2, hipL: 6, hipR: -10, kneeL: 24, kneeR: 10, footL: -52, footR: -56, armL: 168, armR: 150, elbL: 14, elbR: 22, wideL: 10, wideR: 12 });
const DIVE = pose({ pitch: 90, bend: -4, nod: -60, y: -0.58, hipL: 2, hipR: -4, kneeL: 12, kneeR: 20, footL: -56, footR: -52, armL: 174, armR: 174, elbL: 6, elbR: 6, wideL: -4, wideR: -4 });
const HOVER = pose({ pitch: 16, bend: 12, nod: -14, y: 0.08, hipL: 52, kneeL: 78, footL: -20, hipR: 8, kneeR: 64, footR: -34, armL: -34, armR: -40, elbL: 26, elbR: 22, wideL: 42, wideR: 42 });

const LEAP = pose({ pitch: 5, bend: 10, nod: -8, y: 0.06, hipL: 88, kneeL: 96, footL: -6, hipR: -26, kneeR: 58, footR: -34, armL: -46, elbL: 74, wideL: 26, armR: 104, elbR: 62, inR: 14, wideR: 14, yaw: -7, twist: 16 });
const LAND = pose({ pitch: 9, bend: 15, nod: -14, y: 0.02, hipL: 58, kneeL: 34, footL: 8, hipR: 4, kneeR: 66, footR: -14, armL: 34, elbL: 58, wideL: 46, armR: 30, elbR: 58, wideR: 46 });
const SLIDE = pose({ pitch: -54, bend: 14, nod: 30, y: -0.6, z: -0.12, hipL: 38, kneeL: 7, footL: -10, hipR: 62, kneeR: 106, outR: 12, footR: -8, armL: 62, elbL: 34, wideL: 30, armR: -20, elbR: 44, wideR: 38, side: 7, twist: -14, look: 10 });
const FALL = pose({ pitch: 74, bend: 8, nod: -46, y: -0.7, z: 0.18, hipL: 8, kneeL: 26, footL: -30, hipR: 30, kneeR: 74, footR: -30, armL: 128, elbL: 46, wideL: 22, armR: 104, elbR: 74, wideR: 30, twist: 8 });
const CRASH = pose({ pitch: -66, bend: 26, nod: 24, y: -0.7, z: -0.5, hipL: 62, kneeL: 54, hipR: 44, kneeR: 78, outL: 12, outR: 10, armL: 10, elbL: 40, wideL: 62, armR: -8, elbR: 46, wideR: 58 });
const CHEER = { armL: 158, armR: 162, wideL: 24, wideR: 20, elbL: 18, elbR: 26, inL: 0, inR: 0, bend: -4, nod: -10, pitch: 1, twist: 0 };

/* The joints of the model, and how to turn them in plain body directions. */
export class Body {
  constructor(root) {
    this.b = {};
    root.updateMatrixWorld(true);
    const inv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    root.traverse((o) => { if (/^Bip01/.test(o.name)) this.b[o.name] = o; });
    this.rest = new Map();
    for (const o of Object.values(this.b)) {
      const p = o.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
      this.rest.set(o, { a: p.clone().invert(), b: p.multiply(o.quaternion), q: o.quaternion.clone(), p: o.position.clone() });
    }
    // How far each arm hangs away from the body in the resting shape.
    this.drop = {};
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      const u = this.b[`Bip01_${s}_UpperArm`].getWorldPosition(new THREE.Vector3());
      const f = this.b[`Bip01_${s}_Forearm`].getWorldPosition(new THREE.Vector3());
      const a = Math.atan2(Math.abs(f.x - u.x), u.y - f.y);
      this.drop[s] = new THREE.Quaternion().setFromAxisAngle(Z, k * a);
    }
    // His neck is shorter than the model's.
    const top = this.rest.get(this.b.Bip01_Head);
    this.b.Bip01_Head.position.multiplyScalar(0.72);
    top.p.copy(this.b.Bip01_Head.position);
    this.hips = this.b.Bip01_Pelvis;
    this.root = root;
    this.low = 0;
  }

  // Turns a joint by `q` (body directions) from rest; `mix` below 1 keeps some of what is there.
  turn(name, q, mix = 1) {
    const o = this.b[name];
    if (!o) return;
    const r = this.rest.get(o);
    q1.copy(r.a).multiply(q).multiply(r.b);
    if (mix >= 1) o.quaternion.copy(q1); else o.quaternion.slerp(q1, mix);
  }

  apply(p, mix = 1) {
    const g = (n) => p[I[n]] * R;
    const { drop } = this;
    q0.setFromEuler(e0.set(g('pitch'), g('yaw'), g('roll'), 'YXZ'));
    if (p[I.spin]) q0.multiply(q2.setFromAxisAngle(UP, g('spin')));
    this.turn('Bip01_Pelvis', q0, mix);
    const hp = this.rest.get(this.hips).p;
    v0.set(hp.x, hp.y + this.low + p[I.y], hp.z + p[I.z]);
    if (mix >= 1) this.hips.position.copy(v0); else this.hips.position.lerp(v0, mix);
    // Spine: shared by three joints so it bends like a back, not like a hinge.
    q0.setFromEuler(e0.set(g('bend') * 0.5, g('twist') * 0.5, g('side') * 0.5, 'YXZ'));
    this.turn('Bip01_Spine1', q0, mix);
    this.turn('Bip01_Spine2', q0, mix);
    q0.setFromEuler(e0.set(g('nod') * 0.45, g('look') * 0.45, 0, 'YXZ'));
    this.turn('Bip01_Neck', q0, mix);
    q0.setFromEuler(e0.set(g('nod') * 0.55, g('look') * 0.55, 0, 'YXZ'));
    this.turn('Bip01_Head', q0, mix);
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      q0.setFromEuler(e0.set(-g(`hip${s}`), 0, k * g(`out${s}`), 'XYZ'));
      this.turn(`Bip01_${s}_Thigh`, q0, mix);
      this.turn(`Bip01_${s}_Calf`, q0.setFromAxisAngle(X, g(`knee${s}`)), mix);
      this.turn(`Bip01_${s}_Foot`, q0.setFromAxisAngle(X, -g(`foot${s}`)), mix);
      this.turn(`Bip01_${s}_Toe0`, q0.setFromAxisAngle(X, -g(`toe${s}`)), mix);
      q0.setFromEuler(e0.set(-g(`arm${s}`), 0, k * g(`wide${s}`), 'XYZ')).multiply(drop[s]);
      this.turn(`Bip01_${s}_Clavicle`, q2.setFromEuler(e0.set(0, -k * g(`arm${s}`) * 0.12, 0)), mix);
      this.turn(`Bip01_${s}_UpperArm`, q0, mix);
      q0.setFromEuler(e0.set(-g(`elb${s}`), 0, -k * g(`in${s}`), 'ZXY'));
      q2.copy(drop[s]).invert().multiply(q0).multiply(drop[s]);
      this.turn(`Bip01_${s}_Forearm`, q2, mix);
    }
  }

  // Lowers the hips until the standing foot meets the ground in the middle of a step.
  settle() {
    this.low = 0;
    const p = sprint(0.2, pose());
    p[I.y] = 0;
    this.apply(p);
    this.root.updateMatrixWorld(true);
    const base = this.root.getWorldPosition(new THREE.Vector3()).y;
    const y = this.b.Bip01_L_Toe0.getWorldPosition(v0).y - base;
    this.low = -y / this.root.getWorldScale(v0).y + 0.045;
  }
}
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const e0 = new THREE.Euler();
const v0 = new THREE.Vector3();

/* -------------------------------------------------------------- Amir -- */
// The white bracelets he always wears, and the chain when the collar is open enough to show it.
const pearl = breathe(new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.35 }));
const gold = breathe(new THREE.MeshStandardMaterial({ color: '#d9b26a', roughness: 0.28, metalness: 1 }));
function jewels(root, bones, id) {
  if (id === 'space' || id === 'future') return; // under the sleeves
  root.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const a = bones[`Bip01_${s}_Forearm`];
    const f = a.getWorldPosition(new THREE.Vector3());
    const h = bones[`Bip01_${s}_Hand`].getWorldPosition(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.0335, 0.0034, 6, 22), pearl);
    m.position.lerpVectors(f, h, 0.93);
    m.quaternion.setFromUnitVectors(Z, h.sub(f).normalize());
    m.scale.set(1.05, 0.92, 1);
    root.add(m);
    m.updateMatrixWorld(true);
    a.attach(m);
  }
  if (id !== 'school') return;
  const pts = Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * TAU; const k = (0.5 + 0.5 * Math.cos(t)) ** 1.4; return new THREE.Vector3(0.083 * Math.sin(t) * (1 - 0.1 * k), 1.545 - 0.052 * k, -0.012 + 0.074 * Math.cos(t) + 0.024 * k); });
  const chain = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.0021, 5, true), gold);
  root.add(chain);
  chain.updateMatrixWorld(true);
  bones.Bip01_Spine2.attach(chain);
}

const headless = (scene) => { const out = []; scene.traverse((o) => { if (o.isSkinnedMesh) out.push(o); }); return out; };

/* What goes over the clothes: helmet and pack in space, mask, tank and fins under water, light lines in the city. */
const bubble = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n, e; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 n, e; void main(){ float r = pow(1. - abs(dot(normalize(n), normalize(e))), 2.4); vec3 h = normalize(vec3(-.45, .75, .5)); float s = pow(max(dot(reflect(-normalize(e), normalize(n)), h), 0.), 60.); gl_FragColor = vec4(vec3(.62, .82, 1.) * r * .75 + vec3(1.) * s * 1.6, 1.); }',
});
function hang(root, bone, meshes) {
  for (const m of meshes) { m.castShadow = true; root.add(m); m.updateMatrixWorld(true); bone.attach(m); m.frustumCulled = false; }
}
function gear(root, bones, id) {
  root.updateMatrixWorld(true);
  const head = bones.Bip01_Head;
  const back = bones.Bip01_Spine2;
  if (id === 'space') {
    const h = new Kit();
    h.shape('gloss', new THREE.TorusGeometry(0.152, 0.03, 10, 36), 0, 1.492, 0.012, { rx: Math.PI / 2 - 0.12, c: '#e9e8e4' });
    h.shape('metal', new THREE.TorusGeometry(0.163, 0.012, 8, 36), 0, 1.52, 0.012, { rx: Math.PI / 2 - 0.12, c: '#f0641e' });
    for (const s of [-1, 1]) { h.cyl('gloss', s * 0.196, 1.69, 0.0, 0.045, 0.03, { rz: Math.PI / 2, c: '#e9e8e4', n: 18 }); h.box('glow', s * 0.2, 1.745, 0.05, 0.03, 0.03, 0.05, { c: '#dff0ff', glow: 5, b: 0.008 }); }
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.2, 36, 26), bubble);
    glass.position.set(0, 1.685, 0.022);
    glass.scale.set(1, 1.04, 1.06);
    glass.renderOrder = 6;
    hang(root, head, [...h.meshes(), glass]);
    glass.castShadow = false;
    const b = new Kit();
    b.box('paint', 0, 1.27, -0.27, 0.42, 0.56, 0.2, { c: '#f1f0ec', b: 0.05 });
    b.box('paint', 0, 1.6, -0.25, 0.3, 0.09, 0.13, { c: '#c9ccd0', b: 0.03 });
    b.box('paint', 0, 1.27, -0.375, 0.26, 0.34, 0.03, { c: '#34383e', b: 0.012 });
    b.box('glow', 0, 1.39, -0.394, 0.18, 0.03, 0.006, { c: '#ffb400', glow: 5, b: 0 });
    for (const [x, c] of [[-0.06, '#49e08a'], [0, '#49e08a'], [0.06, '#ff4a36']]) b.box('glow', x, 1.32, -0.394, 0.028, 0.028, 0.006, { c, glow: 5, b: 0 });
    for (const s of [-1, 1]) {
      b.cyl('gloss', s * 0.17, 1.02, -0.29, 0.05, 0.1, { c: '#f0641e', top: 0.036, n: 16 });
      b.cyl('metal', s * 0.17, 0.955, -0.29, 0.055, 0.05, { c: '#33373c', top: 0.038, n: 16 });
      b.tube('rubber', [[s * 0.16, 1.5, -0.26], [s * 0.24, 1.56, -0.1], [s * 0.18, 1.46, 0.1], [s * 0.1, 1.36, 0.15]], 0.016, { c: s < 0 ? '#c5261b' : '#2b62b8', n: 8, steps: 18 });
    }
    hang(root, back, b.meshes());
  }
  if (id === 'sea') {
    const h = new Kit();
    // The mask follows the face: a yellow frame, a black skirt behind it, a strap around the back of the head
    const rim = (k, back) => Array.from({ length: 28 }, (_, q) => { const a = (q / 28) * TAU; const c = Math.cos(a); const n = Math.sin(a); const x = 0.076 * k * Math.sign(c) * Math.abs(c) ** 0.62; const y = 0.04 * k * Math.sign(n) * Math.abs(n) ** 0.7; const dip = n < 0 ? Math.max(0, 1 - Math.abs(x) / 0.026) * 0.012 : 0; return [x + 0.004, 1.688 + y + dip, 0.153 - back - x * x * 6.2]; });
    h.tube('gloss', rim(1, 0), 0.0072, { closed: true, steps: 84, n: 8, c: '#ffbe14' });
    h.tube('rubber', rim(1.02, 0.014), 0.0105, { closed: true, steps: 84, n: 8, c: '#101113' });
    h.tube('rubber', rim(1.04, 0.029), 0.0085, { closed: true, steps: 84, n: 8, c: '#101113' });
    h.ball('rubber', 0.002, 1.655, 0.142, 0.021, 0.026, 0.021, { c: '#101113', n: 14 });
    h.tube('rubber', [[-0.076, 1.69, 0.098], [-0.092, 1.697, 0.045], [-0.09, 1.705, -0.02], [-0.06, 1.71, -0.082], [0.004, 1.712, -0.1], [0.07, 1.71, -0.082], [0.102, 1.705, -0.02], [0.104, 1.697, 0.045], [0.084, 1.69, 0.098]], 0.0085, { c: '#101113', n: 8, steps: 60 });
    const edge = rim(0.97, 0.001);
    const pane = new THREE.BufferGeometry();
    pane.setAttribute('position', new THREE.Float32BufferAttribute([0.004, 1.69, 0.156, ...edge.flat()], 3));
    pane.setIndex(edge.flatMap((_, q) => [0, q + 1, ((q + 1) % edge.length) + 1]));
    pane.computeVertexNormals();
    const lens = new THREE.Mesh(pane, breathe(new THREE.MeshStandardMaterial({ color: '#8fe6ff', roughness: 0.03, metalness: 0.6, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })));
    lens.renderOrder = 6;
    hang(root, head, [...h.meshes(), lens]);
    const b = new Kit();
    b.cyl('gloss', 0, 1.24, -0.215, 0.088, 0.46, { c: '#ffbe14', n: 24 });
    b.ball('gloss', 0, 1.47, -0.215, 0.088, 0.06, 0.088, { c: '#ffbe14', n: 20 });
    b.ball('gloss', 0, 1.01, -0.215, 0.09, 0.05, 0.09, { c: '#17191c', n: 20 });
    b.cyl('chrome', 0, 1.545, -0.215, 0.022, 0.07, { c: '#cfd6da', n: 12 });
    b.box('chrome', 0, 1.575, -0.215, 0.11, 0.03, 0.04, { c: '#cfd6da', b: 0.01 });
    b.box('paint', 0, 1.24, -0.15, 0.27, 0.36, 0.05, { c: '#1a1c20', b: 0.02 });
    for (const y of [1.12, 1.36]) b.shape('rubber', new THREE.TorusGeometry(0.093, 0.009, 6, 26), 0, y, -0.215, { rx: Math.PI / 2, c: '#15171a' });
    b.tube('rubber', [[0.04, 1.57, -0.21], [0.2, 1.58, -0.1], [0.2, 1.5, 0.08], [0.08, 1.42, 0.15]], 0.011, { c: '#15171a', n: 7, steps: 18 });
    b.box('gloss', 0.075, 1.405, 0.155, 0.05, 0.05, 0.04, { c: '#ffbe14', b: 0.015 });
    b.shape('rubber', new THREE.TorusGeometry(0.077, 0.014, 8, 28), 0, 1.525, -0.008, { rx: Math.PI / 2 - 0.2, c: '#15171a' });
    hang(root, back, b.meshes());
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const f = new Kit();
      f.box('gloss', k * 0.137, 0.035, 0.09, 0.115, 0.075, 0.2, { c: '#17191c', b: 0.03, ry: k * 0.16 });
      f.box('gloss', k * 0.178, 0.028, 0.33, 0.21, 0.02, 0.38, { c: '#ffbe14', b: 0.008, ry: k * 0.16 });
      for (const q of [-0.07, 0, 0.07]) f.box('gloss', k * 0.178 + q, 0.042, 0.33, 0.012, 0.012, 0.36, { c: '#d99c00', b: 0, ry: k * 0.16 });
      hang(root, bones[`Bip01_${s}_Foot`], f.meshes());
    }
  }
}

/* Things from the wardrobe. They sit on the head in the clothes of every day; a helmet or a mask takes their place. */
export const HATS = {
  cap(k) {
    const c = '#8d8565';
    k.shape('canvas', new THREE.SphereGeometry(0.108, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 1.728, 0.018, { s: [0.93, 0.98, 1.12], rx: 0.1, c });
    k.shape('canvas', new THREE.CylinderGeometry(0.105, 0.105, 0.03, 26, 1, true), 0, 1.722, 0.018, { s: [0.95, 1, 1.13], rx: 0.1, c });
    const brim = new THREE.CylinderGeometry(0.098, 0.105, 0.011, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
    k.shape('canvas', brim, 0, 1.715, 0.085, { s: [0.95, 1, 1.18], rx: 0.2, c: '#7d7658' });
    k.ball('canvas', 0, 1.835, 0.01, 0.01, 0.006, 0.01, { c, n: 8 });
  },
  shades(k) {
    for (const s of [-1, 1]) { k.box('gloss', s * 0.034, 1.69, 0.128, 0.054, 0.036, 0.012, { c: '#0a0a0c', b: 0.012, ry: s * 0.16 }); k.box('gloss', s * 0.068, 1.697, 0.066, 0.006, 0.01, 0.125, { c: '#141416', b: 0.002 }); }
    k.box('gloss', 0, 1.697, 0.134, 0.022, 0.008, 0.008, { c: '#141416', b: 0.002 });
  },
  crown(k) {
    k.shape('chrome', new THREE.CylinderGeometry(0.098, 0.092, 0.036, 30, 1, true), 0, 1.778, 0.012, { s: [0.88, 1, 1.02], c: '#ffc34a' });
    for (let q = 0; q < 9; q += 1) { const a = (q / 9) * Math.PI * 2; k.cyl('chrome', Math.sin(a) * 0.085, 1.818, 0.012 + Math.cos(a) * 0.098, 0.016, 0.055, { top: 0.002, c: '#ffc34a', n: 6 }); k.ball('glow', Math.sin(a) * 0.085, 1.85, 0.012 + Math.cos(a) * 0.098, 0.007, 0.007, 0.007, { c: q % 3 ? '#ffffff' : '#ff3b30', glow: 3, n: 7 }); }
  },
  phones(k) {
    k.shape('gloss', new THREE.TorusGeometry(0.104, 0.011, 8, 28, Math.PI), 0, 1.71, 0.004, { s: [0.92, 1.18, 1], c: '#1b1d21' });
    for (const s of [-1, 1]) { k.cyl('gloss', s * 0.094, 1.68, 0.004, 0.036, 0.034, { rz: Math.PI / 2, c: '#ffbe14', n: 20 }); k.cyl('rubber', s * 0.08, 1.68, 0.004, 0.038, 0.02, { rz: Math.PI / 2, c: '#1b1d21', n: 20 }); }
  },
};

export class Runner {
  constructor() {
    this.root = new THREE.Group();
    this.turn = new THREE.Group();
    this.turn.rotation.y = Math.PI; // the model faces the other way
    this.root.add(this.turn);
    this.looks = new Map();
    this.wear = null;
    this.phase = Math.random();
    this.w = { run: 0, air: 0, slide: 0, fall: 0, crash: 0, cheer: 0, hurt: 0 };
    this.lean = 0;
    this.p = pose();
    this.stride = pose();
    this.tint = null;
  }

  // The same head on every body: it is bound to each outfit's own skeleton.
  async outfit(id) {
    if (this.looks.has(id)) return this.looks.get(id);
    const job = (async () => {
      const [g, h, moves] = await Promise.all([fetchModel(`amir-${id}`), fetchModel('amir-head'), fetchModel('move-male')]);
      const root = clone(g.scene);
      const bones = {};
      root.traverse((o) => { if (/^Bip01/.test(o.name)) bones[o.name] = o; });
      for (const m of headless(root)) { m.material = finish(m.material); if (this.tint) m.material.color.set(this.tint); this.trim(m); }
      for (const src of headless(h.scene)) {
        const m = new THREE.SkinnedMesh(src.geometry, finish(src.material, { face: src.material.name === 'face' }));
        m.bind(new THREE.Skeleton(src.skeleton.bones.map((b) => bones[b.name]), src.skeleton.boneInverses), src.bindMatrix);
        root.add(m);
        this.trim(m);
      }
      jewels(root, bones, id);
      gear(root, bones, id);
      // Hats are fitted on the resting shape, before the neck is set and the body moves.
      root.updateMatrixWorld(true);
      const top = new Map();
      const plain = id !== 'space' && id !== 'sea';
      for (const h of Object.keys(HATS)) if (plain) { const k = new Kit(); HATS[h](k); const g2 = new THREE.Group(); k.meshes().forEach((m) => { m.frustumCulled = false; g2.add(m); }); root.add(g2); g2.updateMatrixWorld(true); bones.Bip01_Head.attach(g2); g2.visible = false; top.set(h, g2); }
      const body = new Body(root);
      body.settle();
      const mixer = new THREE.AnimationMixer(root);
      const clip = (n) => { const a = mixer.clipAction(moves.animations.find((c) => c.name === n)); a.play(); a.weight = 0; return a; };
      const idle = clip('idle');
      const wave = clip('wave');
      idle.weight = 1;
      mixer.setTime(0.01);
      return { root, body, mixer, idle, wave, top, t: 0 };
    })();
    this.looks.set(id, job);
    job.catch(() => this.looks.delete(id));
    return job;
  }

  // On his feet again, as if nothing had happened.
  rise() { for (const k of Object.keys(this.w)) this.w[k] = 0; this.lean = 0; this.last = null; }

  // A pose of one's own, by the names above; mix below 1 goes towards it.
  act(o, mix = 1) { this.wear?.body.apply(o instanceof Float32Array ? o : pose(o), mix); }

  // What he wears on his head: a key of HATS, or nothing.
  hat(name = this.cap) { this.cap = name; for (const [k, g] of this.wear?.top || []) g.visible = k === name; }

  trim(m) {
    if (this.spirit) { m.material.transparent = true; m.material.opacity = 0.42; m.material.color.set('#9fd6ff'); m.material.emissive?.set('#2a6ea8'); m.material.emissiveIntensity = 0.7; m.renderOrder = 7; m.castShadow = false; m.frustumCulled = false; return; }
    m.castShadow = true; m.receiveShadow = true;
    m.frustumCulled = false;
  }

  async dress(id) {
    this.want = id;
    const look = await this.outfit(id).catch(() => null);
    if (!look || this.want !== id) return;
    if (this.wear && this.wear !== look) { this.turn.remove(this.wear.root); this.wear.root.traverse((o) => { if (o.material && /body/.test(o.material.name)) { o.material.map?.dispose(); o.material.normalMap?.dispose(); } }); }
    this.wear = look;
    this.turn.add(look.root);
    this.hat();
    this.animate(0, this.last || { speed: 0, y: 0, vy: 0, slide: 0, lean: 0, state: 'run', t: 0, menu: true });
  }

  // s: { speed, y, vy, slide, lean, state, hurt, menu, style: run | drift | swim }
  animate(dt, s) {
    this.last = s;
    if (!this.wear) return;
    const { w, p } = this;
    const { body, mixer, idle, wave } = this.wear;
    const to = (k, v, r) => { w[k] += (v - w[k]) * (dt ? Math.min(1, dt * r) : 1); };
    const down = s.state === 'caught' || s.state === 'fell' || s.state === 'wall';
    to('run', s.menu ? 0 : 1, 5);
    to('air', s.y > 0.05 ? 1 : 0, 15);
    to('slide', s.slide > 0 && s.y < 0.4 ? 1 : 0, 17);
    to('fall', s.state === 'caught' ? 1 : 0, 7);
    to('crash', s.state === 'wall' ? 1 : 0, 9);
    to('cheer', s.state === 'win' ? 1 : 0, 5);
    to('hurt', s.hurt > 0.35 ? 1 : 0, 10);
    this.lean += (s.lean - this.lean) * Math.min(1, dt * 10);

    if (w.run < 0.999) {
      this.wear.t += dt;
      // Standing at the start: breathing, and now and then a wave to whoever is looking.
      const c = this.wear.t % 12;
      const k = Math.min(1, Math.max(0, Math.min(c - 1.2, 3.6 - c) * 3));
      wave.weight = k;
      idle.weight = 1 - k;
      if (c < 1.2) wave.time = 0;
      mixer.update(dt);
    }
    if (w.run > 0.001) {
      const swim = s.style === 'swim';
      const space = s.style === 'drift';
      this.phase += dt * (down ? 0 : swim ? 0.72 + s.speed * 0.022 : (1.45 + Math.min(s.speed, 24) * 0.062) * (space ? 0.62 : 1));
      const k = Math.min(1, Math.max(0.35, s.speed / 12));
      if (swim) crawl(this.phase, this.stride); else if (space) drift(this.phase, this.stride, k); else sprint(this.phase, this.stride, k);
      p.set(this.stride);
      if (w.cheer > 0.01) for (const n of Object.keys(CHEER)) p[I[n]] += (CHEER[n] - p[I[n]]) * w.cheer;
      if (w.hurt > 0.01) {
        const q = Math.sin(this.phase * TAU * 2) * w.hurt;
        p[I.bend] += 20 * w.hurt; p[I.nod] -= 14 * w.hurt; p[I.side] += 12 * q; p[I.armL] += 40 * w.hurt; p[I.armR] += 22 * w.hurt; p[I.wideL] += 40 * w.hurt; p[I.wideR] += 46 * w.hurt; p[I.elbL] -= 34 * w.hurt; p[I.elbR] -= 40 * w.hurt;
      }
      const fallen = Math.min(1, Math.max(0, 0.5 - (s.vy || 0) / 16));
      const [up, dn, low] = swim ? [RISE, SINK, DIVE] : space ? [HOVER, LAND, SLIDE] : [LEAP, LAND, SLIDE];
      for (let i = 0; i < p.length; i += 1) p[i] += (up[i] + (dn[i] - up[i]) * fallen - p[i]) * w.air;
      for (const [k2, q] of [['slide', low], ['fall', FALL], ['crash', CRASH]]) if (w[k2] > 0.001) for (let i = 0; i < p.length; i += 1) p[i] += (q[i] - p[i]) * w[k2];
      if (s.state === 'fell') { p[I.armL] = 150; p[I.armR] = 140 + 20 * Math.sin(s.t * 20); p[I.wideL] = 30; p[I.wideR] = 36; }
      const l = this.lean;
      p[I.roll] -= l * 13; p[I.side] += l * 5; p[I.yaw] -= l * 11; p[I.look] += l * 6;
      body.apply(p, w.run);
    }
  }
}

/* ---------------------------------------------------- people around -- */
const FOLK = ['f', 'm', 'f', 'm', 'm', 'f', 'm'];
// Who belongs where, and what they do there.
const CAST = {
  school: [[0, 'walk'], [6, 'walk'], [2, 'talk'], [3, 'talk'], [1, 'phone_text']],
  college: [[1, 'talk'], [0, 'talk'], [6, 'phone_text'], [2, 'walk'], [3, 'idle']],
  matrix: [[5, 'walk'], [4, 'walk'], [0, 'phone_text'], [3, 'talk'], [2, 'talk']],
  kali: [[4, 'talk'], [5, 'talk'], [3, 'phone_text'], [0, 'idle']],
};

export class Crowd {
  constructor(scene, max) { this.scene = scene; this.max = max; this.men = new Map(); this.spots = []; }

  async man(i) {
    if (!this.men.has(i)) {
      this.men.set(i, (async () => {
        const [g, moves] = await Promise.all([fetchModel(`man-${i}`), fetchModel(FOLK[i] === 'f' ? 'move-female' : 'move-male')]);
        for (const m of headless(g.scene)) { m.material = finish(m.material, { face: /head/.test(m.material.name) }); m.frustumCulled = false; m.castShadow = true; }
        const root = new THREE.Group();
        root.add(g.scene);
        root.visible = false;
        this.scene.add(root);
        return { root, mixer: new THREE.AnimationMixer(g.scene), moves, busy: null };
      })().catch(() => { this.men.delete(i); return null; }));
    }
    return this.men.get(i);
  }

  // Called when a stretch of road appears; places a few people on its pavement.
  async place(seg, id, group, r, span) {
    const cast = CAST[id];
    if (!cast || !span || !this.max) return;
    const list = cast.slice(0, this.max);
    const spots = list.map((c, n) => ({ c, s: r() < 0.5 ? -1 : 1, d: 20 + ((n + 0.3 + r() * 0.4) * (seg.len - 34)) / list.length, x: span[0] + r() * (span[1] - span[0]), away: r() < 0.5 }));
    for (const q of spots) {
      if (q.s === seg.turn && q.d > seg.len - 16) continue;
      const m = await this.man(q.c[0]);
      if (!m || m.busy || !group.parent) continue;
      m.busy = seg.id;
      m.mixer.stopAllAction();
      const clip = m.moves.animations.find((a) => a.name === q.c[1]) || m.moves.animations[0];
      m.mixer.clipAction(clip).reset().play();
      m.mixer.setTime(r() * 3);
      m.root.position.set(q.s * q.x, id === 'kali' ? 0 : 0.15, -q.d);
      m.walk = q.c[1] === 'walk' ? (q.away ? -1.25 : 1.25) : 0;
      m.root.rotation.y = m.walk ? (q.away ? Math.PI : 0) : -q.s * (Math.PI / 2 + (r() - 0.5));
      m.root.visible = true;
      group.add(m.root);
      this.spots.push(m);
    }
  }

  drop(id) { this.spots = this.spots.filter((m) => { if (m.busy !== id) return true; m.busy = null; m.root.removeFromParent(); return false; }); }

  step(dt, eye) {
    for (const m of this.spots) {
      if (m.walk) m.root.position.z += m.walk * dt;
      m.root.getWorldPosition(v0);
      const far = v0.distanceToSquared(eye);
      m.root.visible = far < 4200;
      if (m.root.visible) m.mixer.update(dt);
    }
  }
}
export const warm = fetchModel;
