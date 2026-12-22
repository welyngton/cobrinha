// O visor: uma matriz de pontos acesos ou apagados e o desenho de cada tela.

import { COLS, ROWS } from './engine.js';
import { drawSnake } from './snake.js';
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
    // Camada fina: cada ponto do visor vira 2x2. Só a cobra usa.
    this.fine = new Uint8Array(LCD_W * LCD_H * 4);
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

  clear() {
    this.dots.fill(0);
    this.fine.fill(0);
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
    this.paintFine(COLORS.shadow, Math.max(1, Math.round(dot / 5)));
    paint(COLORS.ink, 1, 0);
    this.paintFine(COLORS.ink, 0);
  }

  paintFine(color, shift) {
    const { ctx, dot, fine } = this;
    const edge = (k) => Math.round((k * dot) / 2);
    ctx.fillStyle = color;
    for (let y = 0; y < LCD_H * 2; y++) {
      for (let x = 0; x < LCD_W * 2; x++) {
        if (!fine[y * LCD_W * 2 + x]) continue;
        ctx.fillRect(edge(x) + shift, edge(y) + shift, edge(x + 1) - edge(x), edge(y + 1) - edge(y));
      }
    }
  }

  // ---- telas ----

  menu({ items, selected, record, frame }) {
    this.clear();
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
    const parts = Array.from({ length }, (_, i) => ({ x: headAt - i, y: 0, fat: i > 0 && headAt - i === foodAt }));
    this.snake({ parts, dir: { x: 1, y: 0 }, hungry: headAt + 1 === foodAt, steps: frame }, y);
  }

  play(game, { hideSnake = false } = {}) {
    this.clear();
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
    this.snake({ parts: game.snake, dir: game.dir, hungry, steps: game.steps, wrap: game.maze.wrap });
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

  snake(options, originY = FIELD_Y) {
    const ox = FIELD_X * 2;
    const oy = originY * 2;
    const width = LCD_W * 2;
    drawSnake((x, y, v) => {
      const px = ox + x;
      const py = oy + y;
      // Não invade a borda do campo.
      if (px >= 2 && px < width - 2 && py >= oy - 2 && py < LCD_H * 2 - 2) this.fine[py * width + px] = v;
    }, options);
  }

  box(lines) {
    const w = Math.max(...lines.map(textWidth)) + 10;
    const h = lines.length * 9 + 5;
    const x = Math.floor((LCD_W - w) / 2);
    const y = Math.floor((LCD_H + 8 - h) / 2);
    this.rect(x - 1, y - 1, w + 2, h + 2, 0);
    for (let j = (y - 1) * 2; j < (y + h + 1) * 2; j++) {
      this.fine.fill(0, j * LCD_W * 2 + (x - 1) * 2, j * LCD_W * 2 + (x + w + 1) * 2);
    }
    this.rect(x, y, w, h);
    this.rect(x + 1, y + 1, w - 2, h - 2, 0);
    lines.forEach((line, i) => this.center(line, y + 5 + i * 9));
  }

  gameOver({ score, record, isRecord, won, blink }) {
    this.clear();
    this.rect(0, 0, LCD_W, 13);
    this.center(won ? 'VOCÊ ZEROU!' : 'FIM DE JOGO', 5, { plot: this.off });
    this.center(String(score), 21, { scale: 3 });
    if (!isRecord) this.center(`RECORDE ${record}`, 45);
    else if (blink) this.center('NOVO RECORDE!', 45);
    this.center('OK: DE NOVO', 58);
  }
}

