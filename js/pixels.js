// Fonte e desenhos, todos escritos ponto a ponto.

const GLYPHS = {
  A: '.#.|#.#|###|#.#|#.#', B: '##.|#.#|##.|#.#|##.', C: '.##|#..|#..|#..|.##',
  D: '##.|#.#|#.#|#.#|##.', E: '###|#..|##.|#..|###', F: '###|#..|##.|#..|#..',
  G: '.##|#..|#.#|#.#|.##', H: '#.#|#.#|###|#.#|#.#', I: '#|#|#|#|#',
  J: '..#|..#|..#|#.#|.#.', K: '#.#|#.#|##.|#.#|#.#', L: '#..|#..|#..|#..|###',
  M: '#...#|##.##|#.#.#|#...#|#...#', N: '#..#|##.#|#.##|#..#|#..#',
  O: '.#.|#.#|#.#|#.#|.#.', P: '##.|#.#|##.|#..|#..', Q: '.#..|#.#.|#.#.|#.#.|.###',
  R: '##.|#.#|##.|#.#|#.#', S: '.##|#..|.#.|..#|##.', T: '###|.#.|.#.|.#.|.#.',
  U: '#.#|#.#|#.#|#.#|###', V: '#.#|#.#|#.#|#.#|.#.', W: '#...#|#...#|#.#.#|##.##|#...#',
  X: '#.#|#.#|.#.|#.#|#.#', Y: '#.#|#.#|.#.|.#.|.#.', Z: '###|..#|.#.|#..|###',
  0: '###|#.#|#.#|#.#|###', 1: '.#|##|.#|.#|.#', 2: '###|..#|###|#..|###',
  3: '###|..#|.##|..#|###', 4: '#.#|#.#|###|..#|..#', 5: '###|#..|###|..#|###',
  6: '###|#..|###|#.#|###', 7: '###|..#|..#|.#.|.#.', 8: '###|#.#|###|#.#|###',
  9: '###|#.#|###|..#|###', ' ': '..|..|..|..|..', '!': '#|#|#|.|#', ':': '.|#|.|#|.',
  '-': '...|...|###|...|...', '<': '..#|.##|###|.##|..#', '>': '#..|##.|###|##.|#..',
};

const ACCENTS = {
  '\u0301': (x, w) => [[x + (w >> 1), -1], [x + (w >> 1) + 1, -2]],
  '\u0303': (x, w) => [[x, -1], [x + 1, -2], [x + w - 1, -2]],
  '\u0302': (x, w) => [[x + (w >> 1), -2], [x, -1], [x + w - 1, -1]],
  '\u0327': (x, w) => [[x + (w >> 1), 5]],
};

const rowsOf = (art) => (art.includes('|') ? art.split('|') : [art]);

// Lista de pontos [x, y] do texto. Acentos ficam nas linhas -2 e -1.
export function textPoints(text) {
  const points = [];
  let x = 0;
  let last = { x: 0, w: 3 };
  for (const ch of text.toUpperCase().normalize('NFD')) {
    if (ACCENTS[ch]) {
      points.push(...ACCENTS[ch](last.x, last.w));
      continue;
    }
    const rows = rowsOf(GLYPHS[ch] ?? GLYPHS['-']);
    rows.forEach((row, y) => [...row].forEach((c, i) => c === '#' && points.push([x + i, y])));
    last = { x, w: rows[0].length };
    x += rows[0].length + 1;
  }
  return { points, width: x - 1 };
}

export const textWidth = (text) => textPoints(text).width;

// Desenha com uma função plot(x, y). Serve para o visor e para a carcaça.
export function drawText(plot, text, x, y, scale = 1) {
  for (const [px, py] of textPoints(text).points) {
    for (let j = 0; j < scale; j++) {
      for (let i = 0; i < scale; i++) plot(x + px * scale + i, y + py * scale + j);
    }
  }
}

export function drawSprite(plot, rows, x, y) {
  rows.forEach((row, j) => [...row].forEach((c, i) => c === '#' && plot(x + i, y + j)));
}

export const FOOD = ['.#.', '#.#', '.#.'];

// Bichos-bônus, 7x4.
export const CRITTERS = [
  ['.##....', '.#####.', '#######', '..#..#.'], // rato
  ['#..#..#', '.#####.', '.#.#.#.', '#..#..#'], // aranha
  ['#..###.', '####.##', '#######', '#..###.'], // peixe
  ['..###..', '.#.#.#.', '#######', '.#...#.'], // tartaruga
  ['.#...#.', '#######', '#.###.#', '..#.#..'], // caranguejo
];

export const ARROWS = {
  up: ['...#...', '..###..', '.#####.', '#######'],
  down: ['#######', '.#####.', '..###..', '...#...'],
  left: ['...#', '..##', '.###', '####', '.###', '..##', '...#'],
  right: ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
};
