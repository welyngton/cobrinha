// O aparelho: calcula o layout e desenha carcaça e teclas em pixel art.
// Tudo é medido em "pontos", do mesmo tamanho dos pontos do visor.

import { LCD_W, LCD_H } from './lcd.js';
import { drawText, drawSprite, textWidth, ARROWS, CRITTERS, FOOD } from './pixels.js';

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const ramp = (...colors) => colors.map(hex);

const BODY = ramp('#0f1a33', '#182a4d', '#223b69', '#2f4f87', '#4469a6', '#6d92c7');
const BEZEL = ramp('#05070c', '#0b0f18', '#141a26', '#1f2735', '#323c4e');
const KEYCAP = ramp('#5d6a7e', '#8793a6', '#aeb8c6', '#cbd3dd', '#e4e9ef', '#fbfcfd');
const DESK = [hex('#d98e4a'), hex('#cf8341')];
const DESK_SHADOW = hex('#9c5c2b');
const LABEL = hex('#16233f');
const BRAND = hex('#b9c6da');

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

class Art {
  constructor(canvas, w, h) {
    canvas.width = w;
    canvas.height = h;
    this.ctx = canvas.getContext('2d');
    this.img = this.ctx.createImageData(w, h);
    this.w = w;
    this.h = h;
  }

  set(x, y, [r, g, b], a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.img.data.set([r, g, b, a], (y * this.w + x) * 4);
  }

  pen(color) {
    return (x, y) => this.set(x, y, color);
  }

  // Retângulo arredondado com relevo, sombreado por pontilhado.
  slab(x0, y0, w, h, { r, tones, base, bevel, depth, fall = 0 }) {
    const cx = w / 2;
    const cy = h / 2;
    const rad = Math.min(r, cx, cy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - cx;
        const py = y + 0.5 - cy;
        const qx = Math.abs(px) - (cx - rad);
        const qy = Math.abs(py) - (cy - rad);
        const inside = rad - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
        if (inside < 0.2) continue;
        let nx = Math.max(qx, 0);
        let ny = Math.max(qy, 0);
        if (!nx && !ny) {
          if (qx > qy) nx = 1;
          else ny = 1;
        }
        const len = Math.hypot(nx, ny);
        const light = (-Math.sign(px) * nx * 0.6 - Math.sign(py) * ny) / len;
        const edge = inside < bevel ? 1 - inside / bevel : 0;
        const tone = base + light * depth * edge - fall * (y / h);
        const step = Math.floor(tone + bayer(x0 + x, y0 + y));
        this.set(x0 + x, y0 + y, tones[Math.max(0, Math.min(tones.length - 1, step))]);
      }
    }
  }

  done() {
    this.ctx.putImageData(this.img, 0, 0);
  }
}

const KEYS = {
  menu: { text: 'MENU' },
  pause: { text: 'PAUSA' },
  k1: { text: '1' }, k2: { text: '2', arrow: 'up' }, k3: { text: '3' },
  k4: { text: '4', arrow: 'left' }, k5: { text: 'OK' }, k6: { text: '6', arrow: 'right' },
  k7: { text: '7' }, k8: { text: '8', arrow: 'down' }, k9: { text: '9' },
};
const PAD = [['k1', 'k2', 'k3'], ['k4', 'k5', 'k6'], ['k7', 'k8', 'k9']];

const BEZEL_W = LCD_W + 8;
const BEZEL_H = LCD_H + 13;

// Devolve posições em pontos e o tamanho do ponto em pixels físicos.
export function layout({ width, height, dpr, touch, inset }) {
  const usableH = height - inset.top - inset.bottom;
  const usableW = width - inset.left - inset.right;
  const wide = touch && usableW > usableH * 1.15;
  const need = wide ? { w: BEZEL_W + 96, h: BEZEL_H + 4 } : { w: BEZEL_W + 2, h: touch ? 146 : 160 };
  const dot = Math.max(1, Math.floor(Math.min((usableW * dpr) / need.w, (usableH * dpr) / need.h)));
  const unit = dot / dpr;
  const W = Math.ceil(width / unit);
  const H = Math.ceil(height / unit);
  const area = {
    x: Math.ceil(inset.left / unit),
    y: Math.ceil(inset.top / unit),
    w: Math.floor(usableW / unit),
    h: Math.floor(usableH / unit),
  };
  const plan = wide ? wideLayout(area) : tallLayout(area);
  // Sem sobra visível em volta, a carcaça ocupa a tela toda.
  const b = plan.body;
  if (b.w >= area.w - 6) Object.assign(b, { x: -12, w: W + 24, bleedX: true });
  if (b.h >= area.h - 4 && (b.bleedX || wide)) Object.assign(b, { y: -12, h: H + 24 });
  return { ...plan, dot, unit, W, H, wide };
}

function tallLayout(area) {
  const bodyW = area.w < 112 ? area.w : 106;
  const bodyH = area.w < 112 ? area.h : Math.min(area.h - 6, 186);
  const x = area.x + Math.floor((area.w - bodyW) / 2);
  const y = area.y + Math.floor((area.h - bodyH) / 2);
  let spare = bodyH - 146;
  const take = (max, share = 1) => {
    const n = Math.max(0, Math.min(max, Math.floor(spare * share)));
    spare -= n;
    return n;
  };
  const keyH = 14 + Math.floor(take(15, 0.6) / 3);
  const top = 2 + take(14, 0.6);
  const softH = 11 + take(2);
  const gap = 3 + take(8, 0.5);
  const rowGap = 2 + Math.floor(take(4, 0.5) / 2);
  const bezel = { x: x + Math.floor((bodyW - BEZEL_W) / 2), y: y + top + Math.floor(spare / 3), w: BEZEL_W, h: BEZEL_H };
  const keys = {};
  const padW = BEZEL_W - 2;
  const px = bezel.x + 1;
  let ky = bezel.y + bezel.h + gap;
  keys.menu = { x: px, y: ky, w: 36, h: softH };
  keys.pause = { x: px + padW - 36, y: ky, w: 36, h: softH };
  ky += softH + 2;
  const keyW = Math.floor((padW - 4) / 3);
  PAD.forEach((row, j) => row.forEach((id, i) => {
    keys[id] = { x: px + i * (keyW + 2), y: ky + j * (keyH + rowGap), w: keyW, h: keyH };
  }));
  return { body: { x, y, w: bodyW, h: bodyH }, bezel, keys, speaker: bezel.y - y >= 10 };
}

function wideLayout(area) {
  const bezel = {
    x: area.x + Math.floor((area.w - BEZEL_W) / 2),
    y: area.y + Math.floor((area.h - BEZEL_H) / 2),
    w: BEZEL_W,
    h: BEZEL_H,
  };
  const side = Math.floor((area.w - BEZEL_W) / 2);
  const size = Math.min(20, Math.floor((side - 6) / 3));
  const pad = size * 3 + 2;
  const mid = bezel.y + Math.floor(BEZEL_H / 2);
  const left = area.x + Math.floor((side - pad) / 2);
  const keys = {};
  PAD.forEach((row, j) => row.forEach((id, i) => {
    if (id === 'k5') return;
    keys[id] = { x: left + i * (size + 1), y: mid - Math.floor(pad / 2) + j * (size + 1), w: size, h: size };
  }));
  const right = area.x + area.w - side + Math.floor((side - 36) / 2);
  keys.pause = { x: right, y: mid - 34, w: 36, h: 13 };
  keys.k5 = { x: right + 2, y: mid - 16, w: 32, h: 32 };
  keys.menu = { x: right, y: mid + 21, w: 36, h: 13 };
  return { body: { x: area.x, y: area.y, w: area.w, h: area.h }, bezel, keys, speaker: false };
}

export function drawScene(canvas, plan) {
  const { W, H, body, bezel } = plan;
  const art = new Art(canvas, W, H);
  // Mesa: xadrez discreto com os bichos do jogo.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) art.set(x, y, DESK[1]);
  for (let ty = 0; ty * 14 < H; ty++) {
    for (let tx = 0; tx * 18 < W; tx++) {
      const sprite = (tx + ty) % 2 ? CRITTERS[(tx * 2 + ty) % CRITTERS.length] : FOOD;
      drawSprite(art.pen(DESK[0]), sprite, tx * 18 + 5, ty * 14 + 5);
    }
  }
  if (body.x > 0) {
    const shadow = [DESK_SHADOW];
    art.slab(body.x + 4, body.y + 5, body.w, body.h, { r: 22, tones: shadow, base: 0, bevel: 1, depth: 0 });
  }
  art.slab(body.x, body.y, body.w, body.h, { r: 22, tones: BODY, base: 3, bevel: 8, depth: 2.4, fall: 0.9 });
  if (plan.speaker) {
    const cx = body.x + Math.floor(body.w / 2);
    const sy = Math.floor((Math.max(body.y, 0) + bezel.y) / 2);
    for (let i = -3; i <= 3; i++) {
      for (let j = -1; j <= 1; j++) art.set(cx + i * 3, sy + j, BODY[0]);
    }
  }
  art.slab(bezel.x, bezel.y, bezel.w, bezel.h, { r: 7, tones: BEZEL, base: 2, bevel: 3, depth: -1.8 });
  const brand = 'COBRINHA';
  drawText(art.pen(BRAND), brand, bezel.x + Math.floor((bezel.w - textWidth(brand)) / 2), bezel.y + LCD_H + 6);

  // Dicas de teclado na mesa, quando sobra espaço ao lado.
  const room = body.x;
  if (!plan.wide && room > 62) {
    const tips = [['SETAS', 'MOVER'], ['ENTER', 'OK'], ['P', 'PAUSA'], ['ESC', 'MENU'], ['M', 'SOM']];
    const x = Math.max(6, room - 66);
    let y = Math.floor(H / 2) - tips.length * 7;
    for (const [key, what] of tips) {
      const w = textWidth(key) + 6;
      art.slab(x + 26 - w, y, w, 11, { r: 2, tones: KEYCAP, base: 3.4, bevel: 2, depth: 2 });
      drawText(art.pen(LABEL), key, x + 29 - w, y + 3);
      drawText(art.pen(hex('#4a2810')), what, x + 30, y + 3);
      y += 14;
    }
  }
  art.done();
}

export function drawKey(canvas, id, { w, h }, pressed) {
  const art = new Art(canvas, w, h);
  const { text, arrow } = KEYS[id];
  const compact = arrow && w < 20;
  const dy = pressed ? 1 : 0;
  art.slab(0, 0, w, h, { r: 7, tones: [BODY[0]], base: 0, bevel: 1, depth: 0 });
  art.slab(0, dy, w, h - 1, {
    r: 7, tones: KEYCAP, base: pressed ? 2.4 : 3.6, bevel: 4, depth: pressed ? -1.4 : 2, fall: 0.8,
  });
  const pen = art.pen(LABEL);
  const scale = id === 'k5' ? 2 : 1;
  const tw = textWidth(text) * scale;
  const cy = Math.floor((h - 1) / 2) + dy;
  if (compact) {
    const sprite = ARROWS[arrow];
    drawSprite(pen, sprite, Math.floor((w - sprite[0].length) / 2), cy - Math.floor(sprite.length / 2));
  } else if (arrow) {
    const sprite = ARROWS[arrow];
    const aw = sprite[0].length;
    const ah = sprite.length;
    const total = tw + 3 + aw;
    const x = Math.floor((w - total) / 2);
    drawText(pen, text, x, cy - 2);
    drawSprite(pen, sprite, x + tw + 3, cy - Math.floor(ah / 2));
  } else {
    drawText(pen, text, Math.floor((w - tw) / 2), cy - Math.floor((5 * scale) / 2), scale);
  }
  art.done();
}
