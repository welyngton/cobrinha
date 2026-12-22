// O visor: uma matriz de pontos acesos ou apagados e o desenho de cada tela.

import { COLS, ROWS } from './engine.js';
import { drawText, drawSprite, textWidth, FOOD, CRITTERS } from './pixels.js';

export const LCD_W = 83;
export const LCD_H = 67;
const CELL = 4;
const FIELD_X = 2;
const FIELD_Y = 10;
export const MENU_Y = 25;
export const MENU_STEP = 9;

const COLORS = { back: '#a3bf3c', grid: '#9ab536', shadow: '#87a02c', ink: '#1d2a10' };

export class Lcd {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dots = new Uint8Array(LCD_W * LCD_H);
    this.dot = 1;
    this.on = (x, y) => this.set(x, y, 1);
    this.off = (x, y) => this.set(x, y, 0);
  }

  resize(dot) {
    this.dot = dot;
    this.canvas.width = LCD_W * dot;
    this.canvas.height = LCD_H * dot;
  }

  set(x, y, v) {
    if (x >= 0 && y >= 0 && x < LCD_W && y < LCD_H) this.dots[y * LCD_W + x] = v;
  }

  rect(x, y, w, h, v = 1) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v);
  }

  text(str, x, y, { scale = 1, plot = this.on } = {}) {
    drawText(plot, str, x, y, scale);
  }

  center(str, y, opts = {}) {
    const w = textWidth(str) * (opts.scale ?? 1);
    this.text(str, Math.floor((LCD_W - w) / 2), y, opts);
  }

  // Passa a matriz para a tela, com a grade e a sombra de um LCD antigo.
  flush() {
    const { ctx, dot, dots } = this;
    const gap = dot >= 4 ? Math.max(1, Math.round(dot / 9)) : 0;
    const size = dot - gap;
    const drop = Math.max(1, Math.round(dot / 3));
    ctx.fillStyle = COLORS.back;
    ctx.fillRect(0, 0, LCD_W * dot, LCD_H * dot);
    const paint = (color, wanted, shift) => {
      ctx.fillStyle = color;
      for (let y = 0; y < LCD_H; y++) {
        for (let x = 0; x < LCD_W; x++) {
          if (dots[y * LCD_W + x] === wanted) ctx.fillRect(x * dot + shift, y * dot + shift, size, size);
        }
      }
    };
    if (gap) paint(COLORS.grid, 0, 0);
    paint(COLORS.shadow, 1, drop);
    paint(COLORS.ink, 1, 0);
  }

  // ---- telas ----

  menu({ items, selected, record, frame }) {
    this.dots.fill(0);
    this.center('COBRINHA', 3, { scale: 2 });
    this.wanderer(frame);
    items.forEach(({ label, value }, i) => {
      const y = MENU_Y + i * MENU_STEP;
      const active = i === selected;
      if (active) this.rect(1, y - 2, LCD_W - 2, 9);
      const plot = active ? this.off : this.on;
      this.text(label, 4, y, { plot });
      if (value === undefined) return;
      const str = active ? `< ${value} >` : value;
      this.text(str, LCD_W - 4 - textWidth(str), y, { plot });
    });
    this.center(`RECORDE ${record}`, 61);
  }

  // Cobrinha que atravessa o menu atrás da comida.
  wanderer(frame) {
    const y = 17;
    const span = COLS + 12;
    const headAt = frame % span;
    const foodAt = 15;
    if (headAt < foodAt) drawSprite(this.on, FOOD, FIELD_X + foodAt * CELL, y);
    const length = headAt < foodAt ? 6 : 7;
    const snake = Array.from({ length }, (_, i) => ({ x: headAt - i, y: 0, fat: i > 0 && headAt - i === foodAt }));
    this.snake(snake, { x: 1, y: 0 }, headAt + 1 === foodAt, y);
  }

  play(game, { hideSnake = false } = {}) {
    this.dots.fill(0);
    this.text(String(game.score).padStart(4, '0'), 1, 1);
    if (game.bonus) {
      const left = String(game.bonus.ttl).padStart(2, '0');
      const x = LCD_W - 1 - textWidth(left);
      this.text(left, x, 1);
      drawSprite(this.on, CRITTERS[game.bonus.kind], x - 9, 1);
    }
    // Borda cheia mata; borda pontilhada deixa atravessar.
    const solid = !game.maze.wrap;
    for (let x = 0; x < LCD_W; x++) {
      if (solid || x % 2 === 0) {
        this.set(x, 8, 1);
        this.set(x, LCD_H - 1, 1);
      }
    }
    for (let y = 8; y < LCD_H; y++) {
      if (solid || y % 2 === 0) {
        this.set(0, y, 1);
        this.set(LCD_W - 1, y, 1);
      }
    }
    this.walls(game);
    if (game.food) this.cell(FOOD, game.food);
    if (game.bonus) this.cell(CRITTERS[game.bonus.kind], game.bonus);
    if (hideSnake) return;
    const next = game.ahead();
    const hungry =
      !!next && ((game.food && game.food.x === next.x && game.food.y === next.y) || game.onBonus(next));
    this.snake(game.snake, game.dir, hungry);
  }

  cell(sprite, { x, y }) {
    drawSprite(this.on, sprite, FIELD_X + x * CELL, FIELD_Y + y * CELL);
  }

  walls(game) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!game.isWall(x, y)) continue;
        const px = FIELD_X + x * CELL;
        const py = FIELD_Y + y * CELL;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2 === 0) this.set(px + i, py + j, 1);
      }
    }
  }

  snake(parts, dir, hungry, originY = FIELD_Y) {
    parts.forEach((part, i) => {
      const x = FIELD_X + part.x * CELL;
      const y = originY + part.y * CELL;
      const tail = i === parts.length - 1 && i > 0;
      if (tail) this.set(x + 1, y + 1, 1);
      else this.rect(x, y, 3, 3);
      // Escama: um furo em anéis alternados.
      if (i > 0 && !tail && !part.fat && i % 2 === 0) this.set(x + 1, y + 1, 0);
      if (i > 0) this.link(part, parts[i - 1], originY, tail);
      if (part.fat && i > 0) {
        for (const [dx, dy] of [[1, -1], [1, 3], [-1, 1], [3, 1]]) this.set(x + dx, y + dy, 1);
      }
    });
    this.head(parts[0], dir, hungry, originY);
  }

  // Preenche o espaço entre um pedaço e o seguinte, inclusive na volta da tela.
  link(from, to, originY, thin) {
    let dx = to.x - from.x;
    let dy = to.y - from.y;
    if (Math.abs(dx) > 1) dx = -Math.sign(dx);
    if (Math.abs(dy) > 1) dy = -Math.sign(dy);
    const x = FIELD_X + from.x * CELL;
    const y = originY + from.y * CELL;
    if (thin) {
      for (let k = 1; k <= 2; k++) this.set(x + 1 + dx * k, y + 1 + dy * k, 1);
      return;
    }
    const edge = { x: dx > 0 ? 3 : -1, y: dy > 0 ? 3 : -1 };
    for (let k = 0; k < 3; k++) this.set(x + (dx ? edge.x : k), y + (dy ? edge.y : k), 1);
  }

  head(part, dir, hungry, originY) {
    const x = FIELD_X + part.x * CELL + 1;
    const y = originY + part.y * CELL + 1;
    // Eixo lateral: o olho fica sempre do lado de cima ou da esquerda.
    const side = dir.x ? { x: 0, y: -1 } : { x: -1, y: 0 };
    this.set(x + side.x, y + side.y, 0);
    if (hungry) {
      this.set(x + dir.x, y + dir.y, 0);
      this.set(x + dir.x * 2 + side.x, y + dir.y * 2 + side.y, 1);
      this.set(x + dir.x * 2 - side.x, y + dir.y * 2 - side.y, 1);
    }
  }

  box(lines) {
    const w = Math.max(...lines.map(textWidth)) + 10;
    const h = lines.length * 9 + 5;
    const x = Math.floor((LCD_W - w) / 2);
    const y = Math.floor((LCD_H + 8 - h) / 2);
    this.rect(x - 1, y - 1, w + 2, h + 2, 0);
    this.rect(x, y, w, h);
    this.rect(x + 1, y + 1, w - 2, h - 2, 0);
    lines.forEach((line, i) => this.center(line, y + 5 + i * 9));
  }

  gameOver({ score, record, isRecord, won, blink }) {
    this.dots.fill(0);
    this.rect(0, 0, LCD_W, 13);
    this.center(won ? 'VOCÊ ZEROU!' : 'FIM DE JOGO', 5, { plot: this.off });
    this.center(String(score), 21, { scale: 3 });
    if (!isRecord) this.center(`RECORDE ${record}`, 45);
    else if (blink) this.center('NOVO RECORDE!', 45);
    this.center('OK: DE NOVO', 58);
  }
}

