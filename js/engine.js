// Regras do jogo. Não toca em DOM, então roda igual no navegador e nos testes.

export const COLS = 20;
export const ROWS = 14;
export const START_LENGTH = 5;
export const FOODS_PER_BONUS = 5;
export const BONUS_TICKS = 35;
export const BONUS_KINDS = 5;

// Intervalo entre passos, em ms, para os níveis 1 a 9.
export const TICK_MS = [300, 250, 210, 175, 145, 120, 98, 80, 64];

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const EMPTY = Array(ROWS).fill('.'.repeat(COLS));

// '#' é parede. Com wrap, a cobra sai de um lado da tela e volta pelo outro.
export const MAZES = [
  { id: 'livre', name: 'LIVRE', wrap: true, map: EMPTY },
  { id: 'caixa', name: 'CAIXA', wrap: false, map: EMPTY },
  {
    id: 'tunel',
    name: 'TÚNEL',
    wrap: true,
    map: [
      '######........######',
      '#..................#',
      '#..................#',
      '....................',
      '....................',
      '.....##########.....',
      '....................',
      '....................',
      '.....##########.....',
      '....................',
      '....................',
      '#..................#',
      '#..................#',
      '######........######',
    ],
  },
  {
    id: 'moinho',
    name: 'MOINHO',
    wrap: true,
    map: [
      '..............#.....',
      '..............#.....',
      '..............#.....',
      '..............#.....',
      '########......#.....',
      '..............#.....',
      '....................',
      '....................',
      '.....#..............',
      '.....#......########',
      '.....#..............',
      '.....#..............',
      '.....#..............',
      '.....#..............',
    ],
  },
  {
    id: 'quartos',
    name: 'QUARTOS',
    wrap: true,
    map: [
      '..........#.........',
      '..........#.........',
      '..........#.........',
      '....................',
      '....................',
      '..........#.........',
      '..........#.........',
      '####..#########..###',
      '..........#.........',
      '..........#.........',
      '....................',
      '....................',
      '..........#.........',
      '..........#.........',
    ],
  },
];

const same = (a, b) => a.x === b.x && a.y === b.y;

export class Game {
  constructor({ maze = MAZES[0], level = 1, rng = Math.random } = {}) {
    this.maze = maze;
    this.level = level;
    this.rng = rng;
    this.dir = DIRS.right;
    this.queue = [];
    // A cabeça é o primeiro item. "fat" marca o pedaço que engoliu comida.
    this.snake = Array.from({ length: START_LENGTH }, (_, i) => ({
      x: START_LENGTH - i,
      y: 3,
      fat: false,
    }));
    this.score = 0;
    this.eaten = 0;
    this.steps = 0;
    this.bonus = null;
    this.grace = false;
    this.over = false;
    this.won = false;
    this.food = this.pickFood();
  }

  isWall(x, y) {
    return this.maze.map[y][x] === '#';
  }

  isFree(x, y) {
    return (
      !this.isWall(x, y) &&
      !this.snake.some((s) => s.x === x && s.y === y) &&
      !(this.food && this.food.x === x && this.food.y === y) &&
      !this.onBonus({ x, y })
    );
  }

  onBonus(p) {
    const b = this.bonus;
    return !!b && p.y === b.y && (p.x === b.x || p.x === b.x + 1);
  }

  pick(list) {
    return list.length ? list[Math.floor(this.rng() * list.length)] : null;
  }

  pickFood() {
    const free = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) if (this.isFree(x, y)) free.push({ x, y });
    }
    return this.pick(free);
  }

  // O bicho ocupa duas casas lado a lado.
  pickBonus() {
    const free = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS - 1; x++) {
        if (this.isFree(x, y) && this.isFree(x + 1, y)) free.push({ x, y });
      }
    }
    const spot = this.pick(free);
    if (!spot) return null;
    return { ...spot, ttl: BONUS_TICKS, kind: Math.floor(this.rng() * BONUS_KINDS) };
  }

  // Guarda até duas curvas, para que toques rápidos não se percam.
  turn(dir) {
    const last = this.queue.at(-1) ?? this.dir;
    const sameAxis = (dir.x !== 0) === (last.x !== 0);
    if (sameAxis || this.queue.length >= 2) return false;
    this.queue.push(dir);
    return true;
  }

  // Teclas 1, 3, 7 e 9: usam a parte da diagonal que vira a cobra.
  turnDiagonal(x, y) {
    const last = this.queue.at(-1) ?? this.dir;
    return this.turn(last.x !== 0 ? { x: 0, y } : { x, y: 0 });
  }

  ahead() {
    const head = this.snake[0];
    let x = head.x + this.dir.x;
    let y = head.y + this.dir.y;
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) {
      if (!this.maze.wrap) return null;
      x = (x + COLS) % COLS;
      y = (y + ROWS) % ROWS;
    }
    return { x, y };
  }

  blocked(p) {
    if (!p || this.isWall(p.x, p.y)) return true;
    // A ponta do rabo sai do lugar neste mesmo passo.
    return this.snake.slice(0, -1).some((s) => same(s, p));
  }

  // Avança um passo e devolve o que aconteceu.
  step() {
    if (this.over) return 'over';
    if (this.queue.length) this.dir = this.queue.shift();

    const next = this.ahead();
    if (this.blocked(next)) {
      // Um passo de tolerância para ainda dar tempo de virar.
      if (!this.grace) {
        this.grace = true;
        return 'grace';
      }
      this.over = true;
      return 'die';
    }
    this.grace = false;
    this.steps++;

    const ateFood = !!this.food && same(next, this.food);
    const ateBonus = this.onBonus(next);
    this.snake.unshift({ ...next, fat: ateFood || ateBonus });
    if (!ateFood) this.snake.pop();

    if (ateBonus) {
      this.score += this.level * 5 + this.bonus.ttl;
      this.bonus = null;
      return 'bonus';
    }
    if (this.bonus && --this.bonus.ttl <= 0) this.bonus = null;
    if (!ateFood) return 'move';

    this.score += this.level;
    this.eaten++;
    this.food = null;
    this.food = this.pickFood();
    if (!this.food && !this.bonus) {
      this.over = true;
      this.won = true;
      return 'win';
    }
    if (this.eaten % FOODS_PER_BONUS === 0 && !this.bonus) this.bonus = this.pickBonus();
    return 'eat';
  }
}
