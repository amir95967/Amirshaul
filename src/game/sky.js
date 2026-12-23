// The time of day in each chapter: sky, sun, haze and what shiny things reflect.
import * as THREE from 'three';
import { air, FILES, mat } from './mats.js';

const deg = Math.PI / 180;
const from = (az, el) => new THREE.Vector3(Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg), -Math.cos(az * deg) * Math.cos(el * deg));

// az 0 is straight ahead at the start; lit: how bright windows and screens are
export const LIGHT = {
  // Late afternoon in Holon
  school: { top: '#4a7db8', low: '#f6d3a4', soil: '#9c8767', sun: '#ffd09a', power: 6.6, dir: from(-27, 37), env: 1.55, cloud: 0.55, haze: 0.0062, hazeC: '#d9c4a6', glow: 0.34, lit: 0.55, disc: 1 },
  // Noon in the desert
  army: { top: '#2a68b4', low: '#ead9bb', soil: '#b08f5e', sun: '#fff0d6', power: 5.8, dir: from(-48, 44), env: 1.15, cloud: 0.18, haze: 0.0088, hazeC: '#e6d2ad', glow: 0.25, lit: 0, disc: 1 },
  // Blue hour on campus
  college: { top: '#1f3570', low: '#b3939d', soil: '#23293a', sun: '#b8c6ff', power: 1.7, dir: from(32, 40), env: 2.3, cloud: 0.6, haze: 0.0066, hazeC: '#66628a', glow: 0.18, lit: 2.1, disc: 0, dusk: 1 },
  // A clear working morning among the towers
  matrix: { top: '#5a8cc6', low: '#e3e9ec', soil: '#8c9298', sun: '#fff1da', power: 6.4, dir: from(24, 46), env: 1.4, cloud: 0.55, haze: 0.0046, hazeC: '#cfdae1', glow: 0.3, lit: 0.12, disc: 1 },
  // Inside the server hall
  kali: { top: '#05070b', low: '#131b26', soil: '#07090c', sun: '#cfe0ff', power: 2.6, dir: from(-14, 70), env: 1.1, cloud: 0, haze: 0.0098, hazeC: '#111a26', glow: 0.0, lit: 3.4, disc: 0, room: 1 },
  // Sunrise over the sea
  next: { top: '#3f78b8', low: '#ffb06a', soil: '#2a4650', sun: '#ffb469', power: 5.4, dir: from(-9, 13), env: 1.15, cloud: 0.8, haze: 0.0036, hazeC: '#eab487', glow: 0.3, lit: 1, disc: 1.6 },
};

const VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }';
const FRAG = `
varying vec3 vDir; uniform vec3 top, low, soil, sunC, dir; uniform vec2 turn; uniform float cloud, disc, dusk, time, env; uniform sampler2D clouds;
void main(){
  vec3 d = normalize(vDir); float h = d.y; float s = max(dot(d, dir), 0.);
  vec3 c = mix(low, top, pow(clamp(h * 1.25 + .02, 0., 1.), .5));
  c = mix(c, low * vec3(.9, .72, .85), dusk * exp(-abs(h) * 7.) * .35);
  c += sunC * (pow(s, 9.) * .2 + pow(s, 90.) * .5) * max(disc, dusk * .4);
  if (h > .015 && cloud > 0.) {
    mat2 tw = mat2(turn.x, turn.y, -turn.y, turn.x); vec2 uv = tw * d.xz / (h + .16) * .13; vec3 k = texture2D(clouds, uv + time * .0011).rgb;
    vec2 to = tw * normalize(dir.xz + 1e-4) * .012; float shade = texture2D(clouds, uv + to + time * .0011).g;
    float a = smoothstep(.62 - cloud * .55, 1.05 - cloud * .3, k.r) * smoothstep(.015, .16, h) * .92;
    vec3 lit = mix(vec3(1.), sunC, .55) * (1.12 - shade * .75) + sunC * pow(s, 6.) * .7 * (1. - k.r * .6);
    vec3 dim = mix(top, low, .55) * .75; vec3 cc = mix(dim, lit * (dusk > .5 ? .34 : 1.05), clamp(1.15 - shade * .95, 0., 1.));
    c = mix(c, cc, a);
  }
  if (dusk > .5 && h > .1) { vec3 q = floor(d * 190.); float n = fract(sin(dot(q, vec3(12.9, 78.2, 37.7))) * 43758.5); c += step(.9982, n) * (h - .1) * 1.6; }
  c += sunC * smoothstep(.99955, .99985, s) * 28. * disc;
  c = mix(c, soil, smoothstep(.0, -.05, h));
  gl_FragColor = vec4(min(c, vec3(env > .5 ? 14. : 40.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const uniforms = (l, clouds) => ({
  top: { value: new THREE.Color(l.top) }, low: { value: new THREE.Color(l.low) }, soil: { value: new THREE.Color(l.soil) }, sunC: { value: new THREE.Color(l.sun) },
  dir: { value: l.dir.clone() }, cloud: { value: l.cloud }, disc: { value: l.disc }, dusk: { value: l.dusk || 0 }, time: { value: 0 }, env: { value: 0 }, clouds: { value: clouds }, turn: { value: new THREE.Vector2(1, 0) },
});

// What the server hall looks like to a polished surface: dark, with rows of lamps overhead.
function room() {
  const s = new THREE.Scene();
  const box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  box(22, 12, 60, 0, 3, 0, '#0b0f15');
  for (let z = -27; z <= 27; z += 6) { box(7, 0.1, 0.7, 0, 8.6, z, '#dbe8ff', 16); for (const x of [-10.6, 10.6]) box(0.1, 5, 2.6, x, 2.5, z, z % 4 ? '#1d3550' : '#4a3608', 1.4); }
  return s;
}

export class Sky {
  constructor(gl, scene, { shadow = 2048 } = {}) {
    this.gl = gl;
    this.scene = scene;
    this.clouds = new THREE.TextureLoader().load(`${FILES}clouds.webp`, () => { this.envs.clear(); this.stale = true; });
    this.clouds.wrapS = THREE.RepeatWrapping;
    this.clouds.wrapT = THREE.RepeatWrapping;
    this.u = uniforms(LIGHT.school, this.clouds);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 1);
    this.sun.castShadow = shadow > 0;
    const c = this.sun.shadow.camera;
    c.left = -26; c.right = 26; c.top = 26; c.bottom = -26; c.near = 1; c.far = 150;
    this.sun.shadow.mapSize.set(shadow || 512, shadow || 512);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.2;
    scene.add(this.sun, this.sun.target);
    this.pmrem = new THREE.PMREMGenerator(gl);
    this.envs = new Map();
    this.base = LIGHT.school.dir.clone();
    this.dir = this.base.clone();
    this.to = LIGHT.school;
    this.levels = { env: 1, haze: 0, glow: 0, lit: 0, power: 1 };
  }

  env(id) {
    if (this.envs.has(id)) return this.envs.get(id);
    const l = LIGHT[id];
    const s = l.room ? room() : new THREE.Scene();
    if (!l.room) {
      const u = uniforms(l, this.clouds);
      u.env.value = 1;
      u.disc.value = l.disc * 0.25;
      // Light that has bounced around a street is less blue than the sky it came from.
      const g = u.top.value.r * 0.3 + u.top.value.g * 0.5 + u.top.value.b * 0.2;
      u.top.value.lerp(new THREE.Color(g, g, g), l.dusk ? 0.25 : 0.55);
      const m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FRAG, side: THREE.BackSide }));
      s.add(m);
    }
    const old = this.gl.toneMapping;
    this.gl.toneMapping = THREE.NoToneMapping;
    const t = this.pmrem.fromScene(s, 0.02, 0.1, 100).texture;
    this.gl.toneMapping = old;
    s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.envs.set(id, t);
    return t;
  }

  set(id, now) {
    this.to = LIGHT[id];
    this.id = id;
    if (now) this.step(1, 0, true);
    this.scene.environment = this.env(id);
  }

  // The light keeps its place relative to the road, so every stretch is lit the way it was composed.
  step(dt, yaw, snap) {
    const l = this.to;
    const f = snap ? 1 : 1 - Math.exp(-dt * 5);
    if (this.stale && this.id) { this.stale = false; this.scene.environment = this.env(this.id); }
    const { u } = this;
    tone.set(l.top); u.top.value.lerp(tone, f);
    tone.set(l.low); u.low.value.lerp(tone, f);
    tone.set(l.soil); u.soil.value.lerp(tone, f);
    tone.set(l.sun); u.sunC.value.lerp(tone, f);
    this.base.lerp(l.dir, f).normalize();
    this.dir.copy(this.base).applyAxisAngle(UP, yaw);
    this.scene.environmentRotation.y = yaw;
    u.dir.value.copy(this.dir);
    u.turn.value.set(Math.cos(yaw), Math.sin(yaw));
    for (const [k, v] of [['cloud', l.cloud], ['disc', l.disc], ['dusk', l.dusk || 0]]) u[k].value += (v - u[k].value) * f;
    u.time.value += dt;
    const v = this.levels;
    for (const k of Object.keys(v)) v[k] += (l[k] - v[k]) * f;
    this.sun.color.copy(u.sunC.value);
    this.sun.intensity = v.power;
    this.scene.environmentIntensity = v.env;
    tone.set(l.hazeC); air.uAirColour.value.lerp(tone, f);
    air.uAirSun.value.copy(u.sunC.value).multiplyScalar(v.glow);
    air.uAirDir.value.copy(this.dir);
    air.uAir.value = v.haze;
    air.uTime.value += dt;
    for (const n of ['shikun', 'stone', 'tower', 'rack']) mat(n).emissiveIntensity = v.lit;
  }

  // Keeps the shadow map around the runner, moving in whole texels so edges do not crawl.
  follow(x, z, fx, fz) {
    const cx = x + fx * 13;
    const cz = z + fz * 13;
    const step = 52 / this.sun.shadow.mapSize.x;
    right.crossVectors(this.dir, UP).normalize();
    up.crossVectors(right, this.dir).normalize();
    at.set(cx, 0, cz);
    const a = Math.round(at.dot(right) / step) * step;
    const b = Math.round(at.dot(up) / step) * step;
    const c = at.dot(this.dir);
    at.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(this.dir, c);
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(this.dir, 70);
    this.sun.target.updateMatrixWorld();
  }
}
const tone = new THREE.Color();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const at = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
