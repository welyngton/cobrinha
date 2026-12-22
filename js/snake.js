// Desenho da cobra: corpo ondulado com escamas, cabeça com olhos e língua,
// rabo afinando. Trabalha em pontos finos, com 8 por casa do campo.

import { COLS, ROWS } from './engine.js';

const CELL = 8;
const CENTER = 3;
const SAMPLES = 8;
const BODY_R = 2.6;
const TAIL_CELLS = 2.5;

// Desenhos virados para a direita; giram conforme a direção.
const HEAD = [
  '..####...',
  '.#######.',
  '####..##.',
  '#########',
  '####..##.',
  '.#######.',
  '..####...',
];
const HEAD_OPEN = [
  '..######.',
  '.########',
  '###..##..',
  '######...',
  '###..##..',
  '.########',
  '..######.',
];
const TONGUE = [[5, 0], [6, 0], [7, -1], [7, 1]];
const SCALE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

const mod = (v, n) => ((v % n) + n) % n;
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Desfaz o salto de quem atravessou a borda, para o traçado ficar contínuo.
function unroll(parts) {
  const out = [{ x: parts[0].x, y: parts[0].y }];
  for (let i = 1; i < parts.length; i++) {
    let dx = parts[i].x - parts[i - 1].x;
    let dy = parts[i].y - parts[i - 1].y;
    if (Math.abs(dx) > 1) dx = -Math.sign(dx);
    if (Math.abs(dy) > 1) dy = -Math.sign(dy);
    out.push({ x: out[i - 1].x + dx, y: out[i - 1].y + dy });
  }
  return out;
}

export function drawSnake(plot, { parts, dir, hungry, steps, wrap = false }) {
  const cells = unroll(parts);
  const last = cells.length - 1;

  const toDots = (p) => {
    const x = wrap ? mod(p.x + 0.5, COLS) - 0.5 : p.x;
    const y = wrap ? mod(p.y + 0.5, ROWS) - 0.5 : p.y;
    return { x: x * CELL + CENTER, y: y * CELL + CENTER };
  };

  // Ponto do corpo a "at" casas da cabeça, com curva suave nas esquinas.
  const bodyAt = (at) => {
    const i = Math.min(last, Math.round(at));
    const t = at - i + 0.5;
    const from = i > 0 ? mid(cells[i - 1], cells[i]) : cells[0];
    const to = i < last ? mid(cells[i], cells[i + 1]) : cells[i];
    const c = cells[i];
    const x = (1 - t) ** 2 * from.x + 2 * t * (1 - t) * c.x + t * t * to.x;
    const y = (1 - t) ** 2 * from.y + 2 * t * (1 - t) * c.y + t * t * to.y;
    const tx = from.x - to.x;
    const ty = from.y - to.y;
    const len = Math.hypot(tx, ty) || 1;
    // A onda fica parada no chão e a cobra desliza por ela.
    const wave = Math.sin(((steps - at) * Math.PI) / 2) * Math.min(1, at) * 0.16;
    return { x: x - (ty / len) * wave, y: y + (tx / len) * wave };
  };

  const stamp = (center, r) => {
    const n = Math.ceil(r);
    const cx = Math.round(center.x);
    const cy = Math.round(center.y);
    for (let y = cy - n; y <= cy + n; y++) {
      for (let x = cx - n; x <= cx + n; x++) {
        if (Math.hypot(x - center.x, y - center.y) <= r) plot(x, y, 1);
      }
    }
  };

  const radiusAt = (at) => {
    const toTip = last - at;
    const taper = Math.min(1, toTip / Math.min(TAIL_CELLS, last));
    const bulge = parts[Math.round(at)]?.fat ? 1 - Math.abs(at - Math.round(at)) : 0;
    return 0.6 + (BODY_R - 0.6) * taper + bulge;
  };

  for (let k = last * SAMPLES; k >= 0; k--) stamp(toDots(bodyAt(k / SAMPLES)), radiusAt(k / SAMPLES));

  for (let i = 1; i < last; i++) {
    if (radiusAt(i) < 2.2) continue;
    const c = toDots(bodyAt(i));
    for (const [dx, dy] of SCALE) plot(Math.round(c.x) + dx, Math.round(c.y) + dy, 0);
  }

  const h = toDots(cells[0]);
  // (a, b): a para a frente, b para o lado.
  const turned = (a, b, v) => plot(h.x + a * dir.x - b * dir.y, h.y + a * dir.y + b * dir.x, v);
  (hungry ? HEAD_OPEN : HEAD).forEach((row, j) => {
    [...row].forEach((c, i) => turned(i - 4, j - 3, c === '#' ? 1 : 0));
  });
  if (!hungry && steps % 4 < 2) for (const [a, b] of TONGUE) turned(a, b, 1);
}
