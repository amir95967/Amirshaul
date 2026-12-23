// The lens: film-like colour, glow around bright things, a touch of vignette.
import * as THREE from 'three';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const u = (v) => ({ value: v });

export class Lens {
  constructor(gl, samples = 4) {
    this.gl = gl;
    this.samples = samples;
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.Camera();
    this.down = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float cut;
      vec3 s(vec2 o){ vec3 c = min(texture2D(t, v + o * px).rgb, vec3(24.)); return c; }
      void main(){ vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1.)) + s(vec2(1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.))) * .1875;
        if (cut > 0.) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut * 2.2, b); } gl_FragColor = vec4(c, 1.); }`, { t: u(null), px: u(new THREE.Vector2()), cut: u(0) });
    this.up = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); c += texture2D(t, v + vec2(float(x), float(y)) * px).rgb * w; } gl_FragColor = vec4(c / 16., 1.); }`, { t: u(null), px: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.out = pass(`varying vec2 v; uniform sampler2D t, glow; uniform float power, rush, time, flash; uniform vec2 px;
      vec3 film(vec3 x){ mat3 a = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); mat3 b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        x = a * (x * 1.05 / .6); x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .432951) + .238081); return clamp(b * x, 0., 1.); }
      void main(){ vec2 o = v - vec2(.5, .56); vec3 c = texture2D(t, v).rgb;
        if (rush > .01) { float k = dot(o, o) * rush; vec3 s = c; for (int i = 1; i < 6; i++) s += texture2D(t, v - o * k * float(i) * .03).rgb; c = s / 6.; }
        c += texture2D(glow, v).rgb * power; c = film(c);
        c = pow(c, vec3(1. / 2.2)); float g = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(g), c, 1.09); c = mix(c, c * c * (3. - 2. * c), .22);
        c *= 1. - dot(v - .5, v - .5) * .52; c = mix(c, vec3(1., .97, .9), flash);
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022; gl_FragColor = vec4(c, 1.); }`, { t: u(null), glow: u(null), power: u(0.09), rush: u(0), time: u(0), flash: u(0), px: u(new THREE.Vector2()) });
  }

  size(w, h) {
    this.main.setSize(w, h);
    let a = w;
    let b = h;
    for (const m of this.mips) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); }
  }

  run(material, target) {
    this.quad.material = material;
    this.gl.setRenderTarget(target);
    this.gl.render(this.scene, this.cam);
  }

  render(scene, camera) {
    const { gl, main, mips, down, up, out } = this;
    const auto = gl.autoClear;
    gl.setRenderTarget(main);
    gl.render(scene, camera);
    gl.autoClear = false;
    let src = main;
    if (!this.lite) mips.forEach((m, i) => {
      down.uniforms.t.value = src.texture;
      down.uniforms.px.value.set(1 / src.width, 1 / src.height);
      down.uniforms.cut.value = i ? 0 : 1.15;
      this.run(down, m);
      src = m;
    });
    for (let i = this.lite ? 0 : mips.length - 1; i > 0; i -= 1) {
      up.uniforms.t.value = mips[i].texture;
      up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height);
      this.run(up, mips[i - 1]);
    }
    out.uniforms.t.value = main.texture;
    out.uniforms.glow.value = mips[0].texture;
    out.uniforms.power.value = this.lite ? 0 : 0.09;
    this.run(out, null);
    gl.autoClear = auto;
  }

  // Same picture without the glow and with rougher edges: cheaper, and nothing has to be prepared again.
  simple(on) {
    this.lite = on;
    const { width, height } = this.main;
    this.main.dispose();
    this.main = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: on ? 0 : this.samples });
  }

  dispose() { this.main.dispose(); this.mips.forEach((m) => m.dispose()); }
}
