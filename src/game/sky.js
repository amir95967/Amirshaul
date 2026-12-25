// The time of day in each chapter: sky, sun, haze and what shiny things reflect.
import * as THREE from 'three';
import { air, FILES, mat, WEB } from './mats.js';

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
  // Above the clouds of another world
  space: { top: '#04050b', low: '#070914', soil: '#04050b', sun: '#fff3e0', power: 5.6, dir: from(-70, 40), env: 1.5, cloud: 0, haze: 0.0004, hazeC: '#0a0d18', glow: 0, lit: 0, disc: 1, space: 1 },
  // Thirty metres down, at noon
  sea: { top: '#4fd6e6', low: '#0f6f8c', soil: '#0c5068', sun: '#d6fbff', power: 3.4, dir: from(-24, 64), env: 1.35, cloud: 0, haze: 0.0155, hazeC: '#0f6a86', glow: 0.22, lit: 0, disc: 0, sea: 1 },
  // A night in the city of tomorrow
  future: { top: '#0b0a20', low: '#4b1c5c', soil: '#0b0913', sun: '#9fb8ff', power: 1.5, dir: from(-30, 52), env: 1.25, cloud: 0.4, haze: 0.0066, hazeC: '#2c1640', glow: 0.05, lit: 3, disc: 0, dusk: 1, room: 2 },
};

const VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }';
const FRAG = `
varying vec3 vDir; uniform vec3 top, low, soil, sunC, dir; uniform vec2 turn; uniform float cloud, disc, dusk, time, env, space, sea; uniform sampler2D clouds;
${WEB}
float dice(vec3 q){ return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 heavens(vec3 r, vec3 sun){
  vec3 k = texture2D(clouds, r.xy * .42 + r.z * .23).rgb, k2 = texture2D(clouds, r.yx * .9 - r.z * .4).rgb;
  float band = exp(-pow(dot(r, normalize(vec3(.42, .8, .3))) * 2.7, 2.));
  vec3 c = vec3(.004, .006, .015) + band * (k.r * vec3(.07, .075, .13) + k.r * k2.r * vec3(.2, .09, .15)) + pow(k2.b * k.b, 2.) * vec3(.012, .05, .075);
  for (int i = 0; i < 2; i++) { vec3 q = r * (i == 0 ? 74. : 150.); vec3 f = floor(q); float n = dice(f); float far = length(q - f - .5); c += step(i == 0 ? .985 : .955, n) * smoothstep(.34, .02, far) * mix(vec3(1., .82, .62), vec3(.7, .85, 1.), dice(f + 7.)) * (i == 0 ? 3.2 : 1.1) * (.4 + band); }
  // The planet the bridge circles
  vec3 at = normalize(vec3(.4, .1, -.9)); float R = .4; float b = dot(r, at); float q = b * b - 1. + R * R;
  if (q > 0. && b > 0.) {
    vec3 n = (r * (b - sqrt(q)) - at) / R; float day = smoothstep(-.12, .5, dot(n, sun));
    vec2 uv = vec2(atan(n.x, n.z) * .32 + time * .0016, n.y * .55); float land = texture2D(clouds, uv * .55 + .3).b; float fine = texture2D(clouds, uv * 2.1).r;
    vec3 g = mix(vec3(.015, .07, .2), mix(vec3(.09, .16, .05), vec3(.34, .25, .13), fine), smoothstep(.42, .55, land + fine * .12)); float wet = 1. - smoothstep(.42, .52, land);
    g += wet * pow(max(dot(reflect(-sun, n), -r), 0.), 26.) * vec3(1.2, 1.05, .8);
    float cl = smoothstep(.3, .85, texture2D(clouds, uv * 1.15 + time * .0009).r); g = mix(g, vec3(.82, .86, .9), cl * .88);
    float rim = pow(1. - max(dot(n, -r), 0.), 3.);
    vec3 night = vec3(1., .62, .25) * smoothstep(.62, .9, fine) * step(.5, land) * .5 * (1. - cl);
    c = g * day * 2.1 + night * (1. - day) * .5 + rim * vec3(.25, .55, 1.) * (day * 1.7 + .05);
  } else if (b > 0.) c += vec3(.22, .5, 1.) * exp(-(sqrt(1. - b * b) - R) * 34.) * smoothstep(-.5, .7, dot(normalize(r - at * b), sun)) * 1.1;
  // A small moon on the other side
  vec3 mo = normalize(vec3(-.55, .42, -.72)); float mb = dot(r, mo); float mq = mb * mb - 1. + .0042; if (mq > 0. && mb > 0.) { vec3 n = (r * (mb - sqrt(mq)) - mo) / .0648; c = vec3(.5, .48, .45) * (.55 + texture2D(clouds, n.xy * .4).g * .6) * smoothstep(-.05, .6, dot(n, sun)) * 1.8; }
  return c;
}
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
  if (dusk > .5 && h > .1 && space < .5) { vec3 q = floor(d * 190.); float n = fract(sin(dot(q, vec3(12.9, 78.2, 37.7))) * 43758.5); c += step(.9982, n) * (h - .1) * 1.6; }
  mat2 way = mat2(turn.x, turn.y, -turn.y, turn.x);
  if (sea > .01) {
    vec2 uv = way * d.xz / (max(h, 0.) + .16); float w = web(mod(uv * 2.6, 6.28318) - 250., time * .5);
    vec3 b = mix(low, top, pow(clamp(h, 0., 1.), .85)); b += top * w * smoothstep(.1, .5, h) * .9 + sunC * (pow(s, 5.) * .55 + pow(s, 40.) * 1.6);
    vec3 a = normalize(cross(dir, vec3(0., 1., .1))); float an = atan(dot(d, a), dot(d, cross(a, dir))); b += top * (.5 + .5 * sin(an * 23. + time * .5)) * (.5 + .5 * sin(an * 11. - time * .33)) * pow(s, 2.) * smoothstep(0., .4, h) * .35;
    c = mix(c, b, sea);
  }
  if (space > .01) { vec2 g = way * d.xz; vec2 l = way * dir.xz; c = mix(c, heavens(vec3(g.x, h, g.y), vec3(l.x, dir.y, l.y)), space); }
  c += sunC * smoothstep(.99955, .99985, s) * 28. * disc + sunC * space * (pow(s, 700.) * 3. + pow(s, 60.) * .1);
  c = mix(c, soil, smoothstep(.0, -.05, h) * (1. - space));
  gl_FragColor = vec4(min(c, vec3(env > .5 ? 14. : 40.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const uniforms = (l, clouds) => ({
  top: { value: new THREE.Color(l.top) }, low: { value: new THREE.Color(l.low) }, soil: { value: new THREE.Color(l.soil) }, sunC: { value: new THREE.Color(l.sun) },
  dir: { value: l.dir.clone() }, cloud: { value: l.cloud }, disc: { value: l.disc }, dusk: { value: l.dusk || 0 }, time: { value: 0 }, env: { value: 0 }, space: { value: l.space || 0 }, sea: { value: l.sea || 0 }, clouds: { value: clouds }, turn: { value: new THREE.Vector2(1, 0) },
});

// What the server hall looks like to a polished surface: dark, with rows of lamps overhead.
function room(kind) {
  const s = new THREE.Scene();
  const box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  if (kind === 2) {
    // A street between lit towers
    box(26, 60, 90, 0, 26, 0, '#0d0a18');
    for (let z = -40; z <= 40; z += 8) for (const [x, c] of [[-12.6, '#27d3ff'], [12.6, '#ff3fb4']]) { box(0.2, 34, 0.7, x, 18, z, c, 7); box(0.2, 5, 4.4, x, 5 + ((z + 40) % 24), z + 3.5, z % 16 ? '#ffd9a0' : c, 1.5); }
    box(26, 0.2, 90, 0, 50, 0, '#3a1c52', 1.6);
    return s;
  }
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
    const s = l.room ? room(l.room) : new THREE.Scene();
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

  // After the browser took the picture away and gave it back: the light has to be made again.
  relight() { this.pmrem = new THREE.PMREMGenerator(this.gl); this.envs.clear(); this.stale = true; }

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
    for (const [k, v] of [['cloud', l.cloud], ['disc', l.disc], ['dusk', l.dusk || 0], ['space', l.space || 0], ['sea', l.sea || 0]]) u[k].value += (v - u[k].value) * f;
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
    air.uSea.value = u.sea.value;
    for (const n of ['shikun', 'stone', 'tower', 'rack', 'neon']) mat(n).emissiveIntensity = v.lit;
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
