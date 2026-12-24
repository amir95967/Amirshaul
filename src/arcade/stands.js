// Rows of people around a field.
export function stand(k, x, z, ry, w, { rows = 6, first = 1.6, back = 1.6, rise = 2.35, deep = 2.7, bright = 1, board = '#ffc926', roof = false } = {}) {
  const sx = Math.sin(ry);
  const cz = Math.cos(ry);
  for (let i = 0; i < rows; i += 1) { const d = back + i * deep; k.quad('crowd', x - sx * d, first + i * rise, z - cz * d, w, 3.1, { ry, rx: -0.42, uv: [w / 13, 0.98], glow: (1 - i * 0.08) * bright }); }
  k.box('concrete', x - sx * 0.6, 0.62, z - cz * 0.6, w, 1.24, 0.3, { ry, c: '#8d9094' });
  if (board) { k.box('paint', x, 0.5, z, w, 1, 0.1, { ry, c: '#14161a' }); k.box('glow', x + sx * 0.06, 0.5, z + cz * 0.06, w, 0.9, 0.02, { ry, c: board, glow: 0.9, b: 0 }); }
  const d = back + rows * deep;
  k.box('concrete', x - sx * (d + 0.6), (first + rows * rise) / 2, z - cz * (d + 0.6), w, first + rows * rise + 1, 0.5, { ry, c: '#6d7075' });
  if (roof) { k.box('metal', x - sx * (d * 0.62), first + rows * rise + 3.4, z - cz * (d * 0.62), w, 0.3, d * 1.05, { ry, c: '#c9ced4' }); for (let q = -w / 2 + 3; q < w / 2; q += 9) k.cyl('metal', x - sx * (d + 0.2) + cz * q, (first + rows * rise + 3.4) / 2, z - cz * (d + 0.2) - sx * q, 0.16, first + rows * rise + 3.4, { c: '#aab0b6', n: 8 }); }
}
