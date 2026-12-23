// Turns many simple shapes into one mesh with flat, poster-like colour and ink outlines.
// Shading is baked into the colours, so nothing on screen needs a light.
import * as THREE from 'three';

export const INK = '#151515';
const LIGHT = new THREE.Vector3(0.42, 0.82, 0.46).normalize();
const shapes = {};

function shape(name, geo, smooth = false) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const soft = smooth ? g.attributes.normal.array.slice() : null;
  g.computeVertexNormals();
  shapes[name] = { pos: g.attributes.position.array, nor: g.attributes.normal.array, soft, n: g.attributes.position.count };
}

shape('box', new THREE.BoxGeometry(1, 1, 1));
shape('cyl', new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
shape('taper', new THREE.CylinderGeometry(0.5, 0.36, 1, 12));
shape('cone', new THREE.ConeGeometry(0.5, 1, 9));
shape('ball', new THREE.IcosahedronGeometry(0.5, 1));
shape('orb', new THREE.IcosahedronGeometry(0.5, 2));
shape('dome', new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2));
shape('quad', new THREE.PlaneGeometry(1, 1));
shape('ring', new THREE.TorusGeometry(0.5, 0.1, 6, 18), true);
shape('arc', new THREE.TorusGeometry(0.5, 0.07, 6, 12, Math.PI), true);
shape('knotA', new THREE.TorusKnotGeometry(0.62, 0.15, 88, 7, 2, 3), true);
shape('knotB', new THREE.TorusKnotGeometry(0.66, 0.13, 88, 7, 3, 4), true);
{
  // Tent: a ridge along z
  const v = [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0, 0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0, 0.5, -0.5]];
  const f = [[0, 1, 2], [4, 3, 5], [1, 4, 5], [1, 5, 2], [3, 0, 2], [3, 2, 5], [3, 4, 1], [3, 1, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3));
  shape('prism', g);
}

const colours = new Map();
const rgb = (hex) => {
  if (!colours.has(hex)) { const c = new THREE.Color(hex); colours.set(hex, [c.r, c.g, c.b]); }
  return colours.get(hex);
};

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

export class Builder {
  constructor(size = 6000) { this.cap = size; this.n = 0; this.pos = new Float32Array(size * 3); this.col = new Float32Array(size * 3); }

  room(extra) {
    if (this.n + extra <= this.cap) return;
    this.cap = Math.max(this.cap * 2, this.n + extra);
    for (const k of ['pos', 'col']) { const a = new Float32Array(this.cap * 3); a.set(this[k]); this[k] = a; }
  }

  // o: rx ry rz rotation, line outline width (0 for none), flat keeps the exact colour
  add(name, hex, x, y, z, sx, sy, sz, o = {}) {
    const s = shapes[name];
    const line = o.line ?? 0.05;
    Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0));
    M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz));
    const e = M.elements;
    this.room(s.n * 2);
    const c = rgb(hex);
    const warm = c[0] > 0.8 && c[2] < 0.1 && c[1] > 0.3;
    let i = this.n * 3;
    const { pos, col } = this;
    for (let v = 0; v < s.n * 3; v += 3) {
      const a = s.pos[v];
      const b = s.pos[v + 1];
      const d = s.pos[v + 2];
      pos[i] = e[0] * a + e[4] * b + e[8] * d + e[12];
      pos[i + 1] = e[1] * a + e[5] * b + e[9] * d + e[13];
      pos[i + 2] = e[2] * a + e[6] * b + e[10] * d + e[14];
      let k = 1;
      if (!o.flat) {
        P.set(s.nor[v] / sx, s.nor[v + 1] / sy, s.nor[v + 2] / (sz || 1)).applyQuaternion(Q).normalize();
        const t = P.dot(LIGHT);
        k = t > 0.62 ? 1 : t > 0.3 ? 0.88 : t > -0.1 ? 0.74 : 0.58;
      }
      // Yellow turns to orange in the shade, not to mud.
      col[i] = c[0] * (warm ? k ** 0.45 : k); col[i + 1] = c[1] * (warm ? k ** 1.05 : k); col[i + 2] = c[2] * k;
      i += 3;
    }
    this.n += s.n;

    if (line > 0 && name !== 'quad') {
      const ink = rgb(o.ink || INK);
      i = this.n * 3;
      if (!s.soft) { M.compose(P.set(x, y, z), Q, S.set(sx + line * 2, sy + line * 2, sz + line * 2)); }
      // Same shape, a little bigger, turned inside out: only its rim is ever seen.
      for (let t = 0; t < s.n; t += 3) {
        for (const w of [0, 2, 1]) {
          const v = (t + w) * 3;
          let a = s.pos[v];
          let b = s.pos[v + 1];
          let d = s.pos[v + 2];
          if (s.soft) { a += (s.soft[v] * line) / sx; b += (s.soft[v + 1] * line) / sy; d += (s.soft[v + 2] * line) / sz; }
          pos[i] = e[0] * a + e[4] * b + e[8] * d + e[12];
          pos[i + 1] = e[1] * a + e[5] * b + e[9] * d + e[13];
          pos[i + 2] = e[2] * a + e[6] * b + e[10] * d + e[14];
          col[i] = ink[0]; col[i + 1] = ink[1]; col[i + 2] = ink[2];
          i += 3;
        }
      }
      this.n += s.n;
    }
    return this;
  }

  box(hex, x, y, z, w, h, d, o) { return this.add('box', hex, x, y, z, w, h, d, o); }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.n * 3), 3));
    g.computeBoundingSphere();
    return g;
  }
}

export const paint = new THREE.MeshBasicMaterial({ vertexColors: true });
export const make = (fn, material = paint) => { const b = new Builder(2000); fn(b); return new THREE.Mesh(b.geometry(), material); };

const FONT = 'NSH, "Noto Sans Hebrew", Arial, sans-serif';

// A sign drawn with the site's own lettering.
export function sign(lines, { w = 512, h = 256, bg = '#ffc926', fg = INK, border = 14, sizes = [], radius = 26 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (bg) {
    g.fillStyle = INK;
    g.beginPath(); g.roundRect(0, 0, w, h, radius); g.fill();
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(border, border, w - border * 2, h - border * 2, Math.max(2, radius - border)); g.fill();
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  const total = lines.reduce((n, _, i) => n + (sizes[i] ?? h * 0.5), 0);
  let y = h / 2 - total / 2;
  lines.forEach((t, i) => {
    let size = sizes[i] ?? h * 0.5;
    y += size / 2;
    const slot = size;
    g.font = `900 ${size}px ${FONT}`;
    if ('fontStretch' in g) g.fontStretch = 'extra-condensed';
    while (g.measureText(t).width > w - border * 2 - 30 && size > 10) { size -= 2; g.font = `900 ${size}px ${FONT}`; }
    g.fillText(t, w / 2, y + size * 0.04);
    y += slot / 2;
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: !bg || radius > 2 });
}

export const plane = new THREE.PlaneGeometry(1, 1);
