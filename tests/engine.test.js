import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAZES, DIRS, COLS, ROWS, START_LENGTH, BONUS_TICKS } from '../js/engine.js';

const byId = (id) => MAZES.find((m) => m.id === id);
const newGame = (opts = {}) => {
  const g = new Game({ rng: () => 0.999, ...opts });
  return g;
};
const place = (g, cells, dir) => {
  g.snake = cells.map(([x, y]) => ({ x, y, fat: false }));
  g.dir = dir;
};

test('anda para a direita no início', () => {
  const g = newGame();
  const { x, y } = g.snake[0];
  assert.equal(g.step(), 'move');
  assert.deepEqual([g.snake[0].x, g.snake[0].y], [x + 1, y]);
  assert.equal(g.snake.length, START_LENGTH);
});

test('ignora meia-volta e guarda duas curvas rápidas', () => {
  const g = newGame();
  assert.equal(g.turn(DIRS.left), false);
  assert.equal(g.turn(DIRS.down), true);
  assert.equal(g.turn(DIRS.left), true);
  assert.equal(g.turn(DIRS.up), false);
  g.step();
  assert.equal(g.dir, DIRS.down);
  g.step();
  assert.equal(g.dir, DIRS.left);
});

test('teclas de canto viram conforme o sentido', () => {
  const g = newGame();
  g.turnDiagonal(-1, 1);
  g.turnDiagonal(-1, 1);
  assert.deepEqual(g.queue, [{ x: 0, y: 1 }, { x: -1, y: 0 }]);
});

test('comer aumenta a cobra e soma o nível', () => {
  const g = newGame({ level: 4 });
  g.food = { x: g.snake[0].x + 1, y: g.snake[0].y };
  assert.equal(g.step(), 'eat');
  assert.equal(g.score, 4);
  assert.equal(g.snake.length, START_LENGTH + 1);
});

test('campo livre atravessa a borda', () => {
  const g = newGame();
  place(g, [[COLS - 1, 5], [COLS - 2, 5]], DIRS.right);
  g.step();
  assert.equal(g.snake[0].x, 0);
});

test('caixa mata na borda depois de um passo de tolerância', () => {
  const g = newGame({ maze: byId('caixa') });
  place(g, [[COLS - 1, 5], [COLS - 2, 5]], DIRS.right);
  assert.equal(g.step(), 'grace');
  assert.equal(g.step(), 'die');
  assert.equal(g.over, true);
});

test('a tolerância permite escapar virando', () => {
  const g = newGame({ maze: byId('caixa') });
  place(g, [[COLS - 1, 5], [COLS - 2, 5]], DIRS.right);
  g.step();
  g.turn(DIRS.down);
  assert.equal(g.step(), 'move');
});

test('morre ao bater no corpo, mas pode seguir a ponta do rabo', () => {
  const g = newGame();
  place(g, [[5, 5], [5, 6], [6, 6], [6, 5]], DIRS.right);
  assert.equal(g.step(), 'move');
  place(g, [[5, 5], [5, 6], [6, 6], [6, 5], [6, 4]], DIRS.right);
  g.step();
  assert.equal(g.step(), 'die');
});

test('bicho aparece a cada cinco comidas, some com o tempo e vale mais', () => {
  const g = newGame({ level: 2 });
  for (let i = 0; i < 5; i++) {
    g.food = { x: (g.snake[0].x + 1) % COLS, y: g.snake[0].y };
    g.step();
  }
  assert.ok(g.bonus);
  g.food = { x: 0, y: 0 };
  g.bonus = { x: (g.snake[0].x + 1) % COLS, y: g.snake[0].y, ttl: BONUS_TICKS, kind: 0 };
  assert.equal(g.step(), 'bonus');
  assert.equal(g.score, 10 + 10 + BONUS_TICKS);
  g.bonus = { x: 0, y: 12, ttl: 1, kind: 0 };
  g.step();
  assert.equal(g.bonus, null);
});

for (const maze of MAZES) {
  test(`campo ${maze.name}: tamanho certo, início seguro e tudo alcançável`, () => {
    assert.equal(maze.map.length, ROWS);
    assert.ok(maze.map.every((r) => r.length === COLS));
    const g = newGame({ maze });
    for (const s of g.snake) assert.equal(g.isWall(s.x, s.y), false);
    for (let i = 0; i < 8; i++) {
      g.food = { x: 0, y: ROWS - 2 };
      assert.equal(g.step(), 'move');
    }
    const seen = new Set();
    const todo = [[5, 3]];
    while (todo.length) {
      const [x, y] = todo.pop();
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS || g.isWall(x, y) || seen.has(y * COLS + x)) continue;
      seen.add(y * COLS + x);
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    const open = maze.map.join('').split('').filter((c) => c === '.').length;
    assert.equal(seen.size, open);
  });
}
