// Every surface in the game: measured-looking maps, shared by all pieces of the road.
import * as THREE from 'three';

export const FILES = '/race/1/';
// How many metres one picture covers.
export const METRES = { asphalt: 4.5, pavers: 3, concrete: 4, sand: 7, dirt: 7.2, shikun: 9, stone: 9, tower: 12, rack: 2.4, tiles: 2.4, floor: 2.4, canvas: 2.5, paint: 2.2, metal: 2.2, wood: 1.5, brick: 1.7, grass: 3.5, bark: 1, hull: 4, rock: 1, neon: 12, wet: 4.5, lane: 1.05, oak: 0.6, court: 1.7, felt: 0.4, turf: 0.7, pitch: 3, snow: 9, strata: 15 };

// t map set, r roughness, m metal, n how deep the relief is, e lit parts
const DEFS = {
  asphalt: { t: 'asphalt', n: 1.1 },
  pavers: { t: 'pavers' },
  concrete: { t: 'concrete' },
  sand: { t: 'sand' },
  dirt: { t: 'dirt' },
  grass: { t: 'grass' },
  shikun: { t: 'shikun', e: 1 },
  stone: { t: 'stone', e: 1 },
  tower: { t: 'tower', e: 1 },
  rack: { t: 'rack', e: 1 },
  tiles: { t: 'tiles' },
  canvas: { t: 'canvas', side: THREE.DoubleSide },
  paint: { t: 'paint' },
  metal: { t: 'paint', m: 0.9, r: 0.8, k: 1 },
  wood: { t: 'wood' },
  brick: { t: 'brick' },
  bark: { t: 'wood', n: 1.6 },
  gloss: { r: 0.16, m: 0 },
  chrome: { r: 0.14, m: 1 },
  rubber: { r: 0.42, m: 0 },
  coral: { r: 0.5, m: 0 },
  glass: { r: 0.04, m: 0.9 },
  sign: { r: 0.45, m: 0, glow: 0.22 },
  floor: { t: 'tiles', see: 0.8 },
  hull: { t: 'hull' },
  rock: { t: 'rock', n: 1.3 },
  neon: { t: 'neon', e: 1 },
  lane: { t: 'lane', m: 0, k: 1 },
  oak: { t: 'oak', m: 0, k: 1 },
  court: { t: 'court', m: 0, k: 1 },
  felt: { t: 'felt', n: 0.5, m: 0, k: 1 },
  turf: { t: 'turf', m: 0, k: 1 },
  pitch: { t: 'pitch', m: 0, k: 1 },
  snow: { t: 'snow', m: 0, k: 1 },
  strata: { t: 'strata', m: 0, k: 1 },
  crowd: { pic: 'crowd_c', r: 1 },
  // A street after rain: the city shows through it
  wet: { t: 'asphalt', see: 0.9, r: 0.42, n: 0.8 },
  leaf: { pic: 'leaves_c', cut: 0.42, side: THREE.DoubleSide, r: 0.72 },
  bloom: { pic: 'bloom_c', cut: 0.42, side: THREE.DoubleSide, r: 0.8, self: 0.42 },
  weed: { pic: 'weed_c', cut: 0.42, side: THREE.DoubleSide, r: 0.7, self: 0.16 },
  palm: { pic: 'palm_c', cut: 0.4, side: THREE.DoubleSide, r: 0.6 },
};

const mats = new Map();
const texs = new Map();
const waiting = new Map();

/* Air: haze that thickens with distance and warms up towards the sun. */
export const air = {
  uAirColour: { value: new THREE.Color('#d8c8a8') },
  uAirSun: { value: new THREE.Color('#ffd7a0') },
  uAirDir: { value: new THREE.Vector3(0, 0.4, -1) },
  uAir: { value: 0.0085 },
  uHoles: { value: Array.from({ length: 6 }, () => new THREE.Vector4(9e3, 9e3, 9e3, 9e3)) },
  uTime: { value: 0 },
  uSea: { value: 0 }, // 1 under water: a net of light moves over everything
};
// The net of light that small waves throw on the ground.
export const WEB = `float web(vec2 p, float t) { vec2 i = p; float c = 1.; for (int n = 0; n < 3; n++) { float q = t * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(q - i.x) + sin(q + i.y), sin(q - i.y) + cos(q + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + q) / .0055), p.y / (cos(i.y + q) / .0055))); } c = 1.17 - pow(c / 3., 1.4); return min(2.5, pow(abs(c), 8.)); }`;
export function breathe(m, { holes = false, sway = false, add = false } = {}) {
  m.fog = false;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAir;${holes ? 'varying vec2 vFloor;' : ''}uniform float uTime;`)
      .replace('#include <project_vertex>', `${sway ? 'transformed.xz += sin(uTime * 1.6 + position.x * .7 + position.y * 1.3 + position.z * .5) * .035;' : ''}\n#include <project_vertex>\nvAir = transpose(mat3(viewMatrix)) * mvPosition.xyz;${holes ? '\nvFloor = (modelMatrix * vec4(transformed, 1.)).xz;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAir; uniform vec3 uAirColour, uAirSun, uAirDir; uniform float uAir, uSea, uTime;\n${WEB}\n${holes ? 'varying vec2 vFloor; uniform vec4 uHoles[6];' : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${holes ? 'for (int i = 0; i < 6; i++) { vec4 h = uHoles[i]; if (vFloor.x > h.x && vFloor.x < h.z && vFloor.y > h.y && vFloor.y < h.w) discard; }' : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { float far = length(vAir); vec3 way = vAir / max(far, .001);
          float haze = 1. - exp(-pow(far * uAir, 1.55));
          if (uSea > .01) { vec3 w = vAir + cameraPosition; gl_FragColor.rgb *= 1. + web(mod(w.xz * 1.15 + w.y * .4, 6.28318) - 250., uTime * .55) * uSea * exp(-far * .035); }
          vec3 tone = uAirColour + uAirSun * pow(max(dot(way, uAirDir), 0.), 7.);
          gl_FragColor.rgb = ${add ? 'gl_FragColor.rgb * (1. - haze)' : 'mix(gl_FragColor.rgb, tone, haze)'}; }`);
  };
  m.customProgramCacheKey = () => `air${holes}${sway}${add}`;
  return m;
}

const blank = (v) => {
  const c = document.createElement('canvas');
  c.width = 1; c.height = 1;
  const g = c.getContext('2d');
  g.fillStyle = v;
  g.fillRect(0, 0, 1, 1);
  return c;
};
const EMPTY = { c: '#8a8a88', n: '#8080ff', m: '#ffd900', e: '#000000' };

let sharp = 4;
let tier = 2;
export const setSharpness = (aniso, level) => { sharp = aniso; tier = level; };
// Relief maps can be smaller than colour without anyone noticing on a phone.
const shrinkOf = (file) => (tier === 2 ? 1 : tier === 0 ? 0.5 : /_(n|e)$/.test(file) ? 0.5 : 1);

function picture(file, kind) {
  if (texs.has(file)) return texs.get(file);
  const t = new THREE.Texture(blank(EMPTY[kind]));
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = sharp;
  t.flipY = false;
  if (kind === 'c' || kind === 'e') t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  texs.set(file, t);
  return t;
}

async function bitmap(file) {
  const res = await fetch(`${FILES + file}.webp`);
  if (!res.ok) throw new Error(file);
  const opts = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const blob = await res.blob();
  const shrink = shrinkOf(file);
  if (shrink < 1) {
    const full = await createImageBitmap(blob);
    const small = await createImageBitmap(full, { ...opts, resizeWidth: full.width * shrink, resizeHeight: full.height * shrink, resizeQuality: 'medium' });
    full.close();
    return small;
  }
  return createImageBitmap(blob, opts);
}

// Loads what a material needs. Uploads happen one at a time through `ready`, between frames.
export const ready = [];
export function load(names) {
  return Promise.all(names.map((name) => {
    if (waiting.has(name)) return waiting.get(name);
    const d = DEFS[name];
    mat(name);
    const files = d?.t ? [[`${d.t}_c`, 'c'], [`${d.t}_n`, 'n'], [`${d.t}_m`, 'm'], ...(d.e ? [[`${d.t}_e`, 'e']] : [])] : d?.pic ? [[d.pic, 'c']] : [];
    const job = Promise.all(files.map(async ([f]) => {
      const key = `file:${f}`;
      if (!waiting.has(key)) waiting.set(key, bitmap(f).then((img) => new Promise((ok) => { ready.push(() => { const t = texs.get(f); t.dispose(); t.image = img; t.needsUpdate = true; ok(t); return t; }); })));
      return waiting.get(key);
    })).catch(() => { waiting.delete(name); files.forEach(([f]) => waiting.delete(`file:${f}`)); });
    waiting.set(name, job);
    return job;
  }));
}

export function mat(name) {
  if (mats.has(name)) return mats.get(name);
  let m;
  if (name === 'glow') {
    m = breathe(new THREE.MeshBasicMaterial({ vertexColors: true }));
  } else if (name === 'shade') {
    // A soft dark patch under things that touch the ground.
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const f = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    f.addColorStop(0, 'rgba(0,0,0,.62)'); f.addColorStop(0.55, 'rgba(0,0,0,.32)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  } else if (name === 'ray') {
    // A beam of light: bright in the middle, gone at the edges.
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const d = g.createImageData(64, 128);
    for (let y = 0; y < 128; y += 1) for (let x = 0; x < 64; x += 1) { const a = Math.sin((x / 63) * Math.PI) ** 2 * Math.sin((y / 127) * Math.PI) ** 0.8 * 255; const i = (y * 64 + x) * 4; d.data[i] = a; d.data[i + 1] = a; d.data[i + 2] = a; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    m = breathe(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), { add: true });
  } else if (name === 'jelly') {
    m = breathe(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), { add: true });
  } else if (name === 'mark') {
    // Road paint, worn through in places by the asphalt's own pattern.
    m = breathe(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, transparent: true, depthWrite: false, alphaMap: wear(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  } else {
    const d = DEFS[name];
    const o = { vertexColors: true, roughness: d.r ?? 1, metalness: d.m ?? (d.t ? 1 : 0), side: d.side ?? THREE.FrontSide };
    if (d.t) {
      o.map = picture(`${d.t}_c`, 'c');
      o.normalMap = picture(`${d.t}_n`, 'n');
      const orm = picture(`${d.t}_m`, 'm');
      o.roughnessMap = orm;
      o.aoMap = orm;
      if (!d.k) o.metalnessMap = orm;
      if (d.e) { o.emissiveMap = picture(`${d.t}_e`, 'e'); o.emissive = new THREE.Color(1, 1, 1); o.emissiveIntensity = 0; }
    }
    if (d.pic) { o.map = picture(d.pic, 'c'); if (d.cut) o.alphaTest = d.cut; }
    if (d.self) { o.emissiveMap = o.map; o.emissive = new THREE.Color(1, 1, 1); o.emissiveIntensity = d.self; }
    if (d.see) { o.transparent = true; o.opacity = d.see; o.envMapIntensity = 0.7; }
    m = breathe(new THREE.MeshStandardMaterial(o), { sway: d.cut > 0 && name !== 'palm' || name === 'palm' });
    if (d.n) m.normalScale.set(d.n, d.n);
  }
  m.name = name;
  mats.set(name, m);
  return m;
}
// Takes chapters already run out of the graphics memory. If they are needed again they go back by themselves.
export function release(keep) {
  const used = new Set(keep.flatMap((n) => files(n)));
  for (const [f, t] of texs) if (!used.has(f) && t.image?.width > 1) t.dispose();
}
const files = (name) => { const d = DEFS[name]; return d?.t ? ['c', 'n', 'm', 'e'].map((k) => `${d.t}_${k}`) : d?.pic ? [d.pic] : [name]; };

let worn;
function wear() {
  if (worn) return worn;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, 128, 128);
  let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 900; i += 1) { g.fillStyle = r() < 0.7 ? `rgba(20,20,20,${0.2 + r() * 0.6})` : 'rgba(255,255,255,.5)'; g.fillRect(r() * 128, r() * 128, 1 + r() * 3, 1 + r() * 3); }
  worn = new THREE.CanvasTexture(c);
  worn.wrapS = THREE.RepeatWrapping; worn.wrapT = THREE.RepeatWrapping;
  return worn;
}

// Ground materials do not share the road's: they are cut open where the road has a pit.
const grounds = new Map();
export function ground(name) {
  if (grounds.has(name)) return grounds.get(name);
  let m;
  if (name === 'water') {
    const n = picture('water_n', 'n');
    m = breathe(new THREE.MeshStandardMaterial({ color: '#0d3b46', roughness: 0.13, metalness: 0.1, normalMap: n }), { holes: false });
    m.normalScale.set(0.55, 0.55);
    if (!waiting.has('file:water_n')) waiting.set('file:water_n', bitmap('water_n').then((img) => { ready.push(() => { n.dispose(); n.image = img; n.needsUpdate = true; return n; }); }).catch(() => {}));
  } else if (name === 'black') {
    m = breathe(new THREE.MeshStandardMaterial({ color: '#0a0c0f', roughness: 0.9 }), { holes: true });
  } else {
    const src = mat(name);
    m = breathe(new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, roughness: 1, metalness: 0 }), { holes: true });
  }
  grounds.set(name, m);
  return m;
}
