import { Game, MAZES, DIRS, TICK_MS } from './engine.js';
import { Lcd, LCD_W, LCD_H, MENU_Y, MENU_STEP } from './lcd.js';
import { layout, drawScene, drawKey } from './handset.js';
import { Sound } from './sound.js';

const $ = (sel) => document.querySelector(sel);
const lcd = new Lcd($('#lcd'));
const sound = new Sound();
const announcer = $('#status');
const buttons = new Map([...document.querySelectorAll('[data-key]')].map((b) => [b.dataset.key, b]));

// ---- preferências e recordes ----

const STORE = 'cobrinha';
const saved = { level: 3, maze: 0, sound: true, records: {} };
try {
  Object.assign(saved, JSON.parse(localStorage.getItem(STORE)));
} catch {
  // Navegação privada ou dado inválido: segue com o padrão.
}
if (!TICK_MS[saved.level - 1]) saved.level = 3;
if (!MAZES[saved.maze]) saved.maze = 0;
saved.records ??= {};
sound.enabled = saved.sound;

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // Sem armazenamento, o recorde vale só até fechar a página.
  }
}

const record = () => saved.records[MAZES[saved.maze].id] ?? 0;

// ---- estado ----

let screen = 'menu'; // menu | play | paused | dying | over
let selected = 0;
let game = null;
let isRecord = false;
let clock = 0; // tempo acumulado na tela atual
let frame = 0; // quadro das animações
let dirty = true;

const MENU = [
  { label: 'JOGAR' },
  {
    label: 'NÍVEL',
    value: () => String(saved.level),
    change: (d) => (saved.level = ((saved.level - 1 + d + TICK_MS.length) % TICK_MS.length) + 1),
  },
  {
    label: 'CAMPO',
    value: () => MAZES[saved.maze].name,
    change: (d) => (saved.maze = (saved.maze + d + MAZES.length) % MAZES.length),
  },
  { label: 'SOM', value: () => (saved.sound ? 'SIM' : 'NÃO'), change: () => toggleSound() },
];

function go(next, message) {
  screen = next;
  clock = 0;
  frame = 0;
  dirty = true;
  if (message) announcer.textContent = message;
}

function toggleSound() {
  saved.sound = !saved.sound;
  sound.enabled = saved.sound;
  save();
  dirty = true;
}

function start() {
  game = new Game({ maze: MAZES[saved.maze], level: saved.level });
  sound.play('start');
  go('play', 'Jogo iniciado');
}

function finish() {
  isRecord = game.score > record();
  if (isRecord) {
    saved.records[MAZES[saved.maze].id] = game.score;
    save();
    sound.play('record');
  }
  go('over', `Fim de jogo. ${game.score} pontos.${isRecord ? ' Novo recorde!' : ''}`);
}

function pause() {
  if (screen === 'play') go('paused', 'Pausa');
}

function changeItem(d) {
  const item = MENU[selected];
  if (!item.change) return;
  item.change(d);
  save();
  sound.play('key');
  announcer.textContent = `${item.label} ${item.value()}`;
  dirty = true;
}

// ---- comandos ----

const DIAGONAL = { k1: [-1, -1], k3: [1, -1], k7: [-1, 1], k9: [1, 1] };
const ARROW = { k2: 'up', k4: 'left', k6: 'right', k8: 'down' };

function press(key) {
  sound.unlock();
  if (key === 'menu') {
    if (screen === 'dying') return;
    sound.play('key');
    if (screen !== 'menu') go('menu', 'Menu');
  } else if (key === 'pause') {
    if (screen === 'play') pause();
    else if (screen === 'paused') go('play', 'Jogo retomado');
  } else if (key === 'k5') {
    confirm();
  } else if (DIAGONAL[key]) {
    if (screen === 'play') game.turnDiagonal(...DIAGONAL[key]);
  } else if (ARROW[key]) {
    direct(ARROW[key]);
  }
}

function direct(name) {
  if (screen === 'play') {
    game.turn(DIRS[name]);
  } else if (screen === 'paused') {
    game.turn(DIRS[name]);
    go('play', 'Jogo retomado');
  } else if (screen === 'menu') {
    const d = DIRS[name];
    if (d.x) return changeItem(d.x);
    selected = (selected + d.y + MENU.length) % MENU.length;
    sound.play('key');
    const item = MENU[selected];
    announcer.textContent = `${item.label} ${item.value?.() ?? ''}`;
    dirty = true;
  }
}

function confirm() {
  if (screen === 'menu') {
    if (selected === 0) start();
    else changeItem(1);
  } else if (screen === 'play') {
    pause();
  } else if (screen === 'paused') {
    go('play', 'Jogo retomado');
  } else if (screen === 'over' && clock > 400) {
    start();
  }
}

// Teclado. No teclado numérico o 8 fica em cima; nos números de cima vale o do celular.
const KEYBOARD = {
  ArrowUp: 'k2', ArrowDown: 'k8', ArrowLeft: 'k4', ArrowRight: 'k6',
  KeyW: 'k2', KeyS: 'k8', KeyA: 'k4', KeyD: 'k6',
  Digit1: 'k1', Digit2: 'k2', Digit3: 'k3', Digit4: 'k4', Digit5: 'k5',
  Digit6: 'k6', Digit7: 'k7', Digit8: 'k8', Digit9: 'k9',
  Numpad7: 'k1', Numpad8: 'k2', Numpad9: 'k3', Numpad4: 'k4', Numpad5: 'k5',
  Numpad6: 'k6', Numpad1: 'k7', Numpad2: 'k8', Numpad3: 'k9',
  Enter: 'k5', NumpadEnter: 'k5', Space: 'k5', KeyP: 'pause', Escape: 'menu',
};

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM' && !e.repeat) {
    sound.unlock();
    toggleSound();
    return;
  }
  const focused = document.activeElement?.dataset?.key;
  const activates = e.code === 'Enter' || e.code === 'Space';
  const key = activates && focused ? focused : KEYBOARD[e.code];
  if (!key) return;
  e.preventDefault();
  if (e.repeat) return;
  paintKey(key, true);
  press(key);
});
addEventListener('keyup', () => buttons.forEach((_, key) => paintKey(key, false)));

// Toque e mouse. O dedo pode escorregar de uma tecla para outra sem levantar.
const held = new Map();

function hold(id, key) {
  const before = held.get(id);
  if (before === key) return;
  if (before) paintKey(before, false);
  held.set(id, key);
  if (!key) return;
  paintKey(key, true);
  press(key);
}

$('#keys').addEventListener('pointerdown', (e) => {
  const key = e.target.closest('[data-key]')?.dataset.key;
  if (!key || e.button !== 0) return;
  e.preventDefault();
  e.target.releasePointerCapture?.(e.pointerId);
  hold(e.pointerId, key);
});
addEventListener('pointermove', (e) => {
  if (!held.has(e.pointerId)) return;
  const key = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-key]')?.dataset.key;
  // Escorregar só vale para direções, para não abrir o menu sem querer.
  hold(e.pointerId, key && (ARROW[key] || DIAGONAL[key]) ? key : held.get(e.pointerId));
});
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, (e) => {
    if (!held.has(e.pointerId)) return;
    hold(e.pointerId, null);
    held.delete(e.pointerId);
  });
}
// Leitores de tela disparam click sem pointerdown.
$('#keys').addEventListener('click', (e) => {
  const key = e.target.closest('[data-key]')?.dataset.key;
  if (key && e.detail === 0) press(key);
});

// Deslizar em qualquer lugar fora das teclas vira a cobra; tocar no visor confirma.
let swipe = null;
const SWIPE_PX = 22;

$('#stage').addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-key]') || e.button !== 0) return;
  e.preventDefault();
  sound.unlock();
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, onLcd: e.target === lcd.canvas };
});
addEventListener('pointermove', (e) => {
  if (swipe?.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
  const flat = Math.abs(dx) > Math.abs(dy);
  const name = flat ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  // Cada trecho do gesto conta, então dá para fazer curvas sem soltar o dedo.
  if (screen === 'play' || !swipe.moved) direct(name);
  Object.assign(swipe, { x: e.clientX, y: e.clientY, moved: true });
});
addEventListener('pointerup', (e) => {
  if (swipe?.id !== e.pointerId) return;
  if (!swipe.moved && swipe.onLcd) tapLcd(e.clientY);
  swipe = null;
});
addEventListener('pointercancel', () => (swipe = null));

function tapLcd(clientY) {
  if (screen === 'menu') {
    const box = lcd.canvas.getBoundingClientRect();
    const y = ((clientY - box.top) / box.height) * LCD_H;
    const i = Math.floor((y - MENU_Y + 2) / MENU_STEP);
    if (!MENU[i]) return;
    selected = i;
    dirty = true;
  }
  confirm();
}

addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('blur', pause);

// ---- layout ----

let plan = null;
const painted = new Map();

function paintKey(key, down) {
  const button = buttons.get(key);
  if (!button || painted.get(key) === down) return;
  painted.set(key, down);
  drawKey(button.firstElementChild, key, plan.keys[key], down);
}

function arrange() {
  const css = getComputedStyle($('#stage'));
  const inset = Object.fromEntries(
    ['top', 'right', 'bottom', 'left'].map((s) => [s, parseFloat(css.getPropertyValue(`padding-${s}`)) || 0]),
  );
  const dpr = window.devicePixelRatio || 1;
  plan = layout({
    width: innerWidth,
    height: innerHeight,
    dpr,
    touch: matchMedia('(any-pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches,
    inset,
  });
  const place = (el, { x, y, w, h }) => {
    el.style.left = `${x * plan.unit}px`;
    el.style.top = `${y * plan.unit}px`;
    el.style.width = `${w * plan.unit}px`;
    el.style.height = `${h * plan.unit}px`;
  };
  const scene = $('#scene');
  drawScene(scene, plan);
  place(scene, { x: 0, y: 0, w: plan.W, h: plan.H });
  lcd.resize(plan.dot);
  place(lcd.canvas, { x: plan.bezel.x + 4, y: plan.bezel.y + 4, w: LCD_W, h: LCD_H });
  painted.clear();
  buttons.forEach((button, key) => {
    place(button, plan.keys[key]);
    paintKey(key, false);
  });
  dirty = true;
}

addEventListener('resize', arrange);
arrange();

// ---- laço principal ----

const EVERY = { menu: 160, dying: 140, over: 350 };

function advance(dt) {
  clock += dt;
  if (screen === 'play') {
    const tick = TICK_MS[game.level - 1];
    while (screen === 'play' && clock >= tick) {
      clock -= tick;
      tickGame();
    }
    return;
  }
  const every = EVERY[screen];
  if (every && Math.floor(clock / every) !== frame) {
    frame = Math.floor(clock / every);
    dirty = true;
    if (screen === 'dying' && frame >= 8) finish();
  }
}

function tickGame() {
  const hadBonus = !!game.bonus;
  const event = game.step();
  dirty = true;
  if (event === 'eat') sound.play(game.bonus && !hadBonus ? 'spawn' : 'eat');
  if (event === 'bonus') sound.play('bonus');
  if (event === 'die') {
    sound.play('die');
    go('dying');
  }
  if (event === 'win') finish();
}

function draw() {
  if (screen === 'menu') {
    const items = MENU.map(({ label, value }) => ({ label, value: value?.() }));
    lcd.menu({ items, selected, record: record(), frame });
  } else if (screen === 'over') {
    lcd.gameOver({ score: game.score, record: record(), isRecord, won: game.won, blink: frame % 2 === 0 });
  } else {
    lcd.play(game, { hideSnake: screen === 'dying' && frame % 2 === 1 });
    if (screen === 'paused') lcd.box(['PAUSA', 'OK: SEGUIR']);
  }
  lcd.flush();
}

let last = performance.now();
function loop(now) {
  // Um travamento do navegador não pode virar vários passos de uma vez.
  advance(Math.min(now - last, 250));
  last = now;
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
